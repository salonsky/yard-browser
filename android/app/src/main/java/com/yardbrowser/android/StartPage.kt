package com.yardbrowser.android

import android.annotation.SuppressLint
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.drawable.GradientDrawable
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.Calendar

/**
 * Yard's home dashboard: a greeting, Yard Search, your quick-access sites,
 * weather, money and services for your country, and the local brief.
 * Each section can be turned off in Settings › Start page.
 */
@SuppressLint("ViewConstructor")
class StartPage(private val act: MainActivity, private val private: Boolean) : ScrollView(act) {
    private val pal = act.pal
    private val app = act.app
    private val body = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
    private val tiles = GridLayout(act).apply { columnCount = 4 }
    private val money = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL }
    private val moneyBox = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
    private val weatherBox = FrameLayout(act)
    private val newsBox = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
    private val newsHead = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
    /** "Today" strip at the top: the newest headlines, so people know the news is further down. */
    private val brief = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; visibility = View.GONE }
    private var briefStories: List<Story> = emptyList()
    private var briefIndex = 0
    private val briefTick = Runnable { rotateBrief() }
    private val countryLine = TextView(act)
    private var newsAt = 0L
    private var newsCountry = ""
    private var loadingNews = false
    /** Fresh stories that arrived while you were reading further down; shown when you're back at the top. */
    private var pendingNews: List<Story>? = null
    private var weatherAt = 0L
    private var weatherCity = ""

    init {
        setBackgroundColor(pal.bg)
        isFillViewport = true
        val side = act.dp(20)
        body.setPadding(side, act.dp(14), side, act.dp(28))
        addView(body, flp(MATCH, WRAP))
        if (private) buildPrivate() else build()
    }

    private fun greeting(): String {
        val h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        return when { h < 12 -> "Good morning."; h < 17 -> "Good afternoon."; else -> "Good evening." }
    }

    /** The navy card with soft gold rings: Yard Search's front door. */
    private inner class Rings : View(act) {
        private val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = act.dp(1).toFloat() }
        override fun onDraw(c: Canvas) {
            val cx = width - act.dp(40).toFloat(); val cy = act.dp(4).toFloat()
            listOf(110 to 0x30, 128 to 0x16, 148 to 0x10, 168 to 0x0B).forEach { (r, a) ->
                p.color = (a shl 24) or 0xCBB27D
                c.drawCircle(cx, cy, act.dp(r).toFloat(), p)
            }
        }
    }

    private fun hero(): View {
        val card = FrameLayout(act)
        card.background = round(pal.navy, act.dp(23).toFloat())
        card.clipToOutline = true
        card.addView(Rings(), flp(MATCH, MATCH))
        val search = act.row(
            act.icon(R.drawable.ic_search, pal, pal.onNavyGold, 18).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(10) },
            act.label("Search, ask or explore", pal, 14f, 0xFFE0D9CB.toInt()).apply { layoutParams = lp(0, WRAP, 1f) },
            act.icon(R.drawable.ic_arrow, pal, pal.onNavyGold, 16),
        ).apply {
            setPadding(act.dp(14), 0, act.dp(14), 0)
            background = ripple(act, pal, round(0x1AFFFFFF, act.dp(14).toFloat(), act.dp(1), 0x3DFFFFFF), act.dp(14).toFloat())
            contentDescription = "Search, ask or explore"
            setOnClickListener { act.openSearch("") }
        }
        val inner = act.column(
            act.eyebrow("✧   Yard Search", pal.onNavyGold),
            act.label("What are you\ncurious about?", pal, 23f, pal.onNavy, lines = 2).apply {
                setLineSpacing(0f, 1.08f); layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(10); bottomMargin = act.dp(16) }
            },
            search.apply { layoutParams = lp(MATCH, act.dp(48)) },
        )
        inner.setPadding(act.dp(18), act.dp(18), act.dp(18), act.dp(18))
        card.addView(inner, flp(MATCH, WRAP))
        card.elevation = act.dp(3).toFloat()
        return card
    }

    private fun build() {
        val c = YardData.country(app.prefs.country)
        countryLine.apply {
            text = "YARD / ${c.name.uppercase()}"
            setTextColor(pal.accent); textSize = 10f; letterSpacing = 0.15f
            typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.BOLD)
        }
        val head = act.row(
            act.brandmark(pal).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(12) },
            act.column(
                countryLine,
                act.label(greeting(), pal, 25f, pal.text, bold = true).apply { letterSpacing = -0.02f },
                act.label("Make the web yours.", pal, 13f, pal.muted),
            ),
        )
        body.addView(head, lp(MATCH, WRAP).apply { topMargin = act.dp(4); bottomMargin = act.dp(18) })
        body.addView(brief, lp(MATCH, WRAP).apply { bottomMargin = act.dp(14) })
        body.addView(hero(), lp(MATCH, WRAP))
        body.addView(act.sectionHead("Quick access", pal, "Edit") { editTiles() })
        body.addView(tiles, lp(MATCH, WRAP))
        body.addView(weatherBox, lp(MATCH, WRAP).apply { topMargin = act.dp(20) })
        moneyBox.addView(act.sectionHead("Money & services", pal))
        moneyBox.addView(HorizontalScrollView(act).apply { isHorizontalScrollBarEnabled = false; addView(money) })
        body.addView(moneyBox)
        newsHead.addView(act.sectionHead("Local brief", pal, "Refresh") { refreshNews(force = true) })
        body.addView(newsHead, lp(MATCH, WRAP))
        body.addView(newsBox, lp(MATCH, WRAP))
        body.addView(act.label("Yard Browser · made for the Caribbean", pal, 12f, pal.muted).apply {
            gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(28) }
        })
    }

    private fun privCard(icon: Int, text: String): View = act.row(
        act.icon(icon, pal, pal.accent, 20).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(12) },
        act.label(text, pal, 14f, pal.text, lines = 0).apply { layoutParams = lp(0, WRAP, 1f) },
    ).apply {
        setPadding(act.dp(16), act.dp(14), act.dp(16), act.dp(14))
        background = round(pal.surface, act.dp(18).toFloat(), act.dp(1), pal.line)
        layoutParams = lp(MATCH, WRAP).apply { bottomMargin = act.dp(10) }
    }

    private fun buildPrivate() {
        body.addView(ImageView(act).apply {
            setImageResource(R.drawable.ic_private); imageTintList = android.content.res.ColorStateList.valueOf(pal.accent)
            background = round(pal.soft, act.dp(27).toFloat(), act.dp(1), 0x4DA58CF4)
            val p = act.dp(19); setPadding(p, p, p, p)
            layoutParams = lp(act.dp(82), act.dp(82)).apply { gravity = Gravity.CENTER_HORIZONTAL; topMargin = act.dp(30) }
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        })
        body.addView(act.eyebrow("Yard / Private space", pal.accent).apply {
            gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(18) }
        })
        body.addView(act.label("Browse privately.", pal, 30f, pal.text, bold = true).apply {
            gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(6) }
        })
        body.addView(act.label("A separate space for the things you'd rather not keep in your everyday browsing.", pal, 14f, pal.muted, lines = 0).apply {
            gravity = Gravity.CENTER_HORIZONTAL; setLineSpacing(0f, 1.25f)
            layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(8); bottomMargin = act.dp(22) }
        })
        body.addView(privCard(R.drawable.ic_history, "Pages, searches and cookies from private tabs are removed when you close them. Downloads and bookmarks you make are kept."))
        body.addView(privCard(R.drawable.ic_spark, "No history, personal suggestions or search suggestions are used here."))
        body.addView(privCard(R.drawable.ic_shield, "Private doesn't make you invisible: websites, your internet provider, school or work can still see what you visit."))
        body.addView(act.label("Start a private search", pal, 15f, pal.onPrimary, bold = true).apply {
            gravity = Gravity.CENTER
            background = ripple(act, pal, round(pal.primary, act.dp(15).toFloat()), act.dp(15).toFloat())
            layoutParams = lp(MATCH, act.dp(52)).apply { topMargin = act.dp(8) }
            contentDescription = "Start a private search"
            setOnClickListener { act.openSearch("") }
        })
        body.addView(act.label("Return to normal browsing", pal, 14f, pal.muted).apply {
            gravity = Gravity.CENTER
            setPadding(0, act.dp(14), 0, act.dp(14))
            setOnClickListener { act.backToNormal() }
        }, lp(MATCH, WRAP))
    }

    /** Called each time the start page is shown. */
    fun refresh() {
        if (private) return
        countryLine.text = "YARD / ${YardData.country(app.prefs.country).name.uppercase()}"
        drawTiles()
        drawMoney()
        refreshWeather()
        refreshNews(force = false)
    }

    // ---- quick access

    private fun tileSites(): List<Pair<String, String>> {
        val c = YardData.country(app.prefs.country)
        val defaults = mutableListOf(
            "https://www.youtube.com/" to "YouTube", "https://web.whatsapp.com/" to "WhatsApp",
            "https://www.facebook.com/" to "Facebook", "https://mail.google.com/" to "Gmail",
        )
        c.news.firstOrNull()?.let { n -> defaults.add("https://" + hostOf(n.url) + "/" to n.name) }
        val top = app.history.top(8).map { it.url to (it.title.ifBlank { hostOf(it.url) }) }
        val hidden = app.prefs.hiddenSites
        val seen = HashSet<String>()
        fun key(u: String) = hostOf(u).removePrefix("www.").removePrefix("m.")
        return (app.prefs.pins + top + defaults).filter { key(it.first) !in hidden && seen.add(key(it.first)) }.take(7)
    }

    private fun drawTiles() {
        tiles.removeAllViews()
        val w = (resources.displayMetrics.widthPixels - act.dp(40)) / 4
        tileSites().forEach { (url, name) -> tiles.addView(tile(url, name, w)) }
        tiles.addView(tile(null, "Add", w))
    }

    private fun tile(url: String?, name: String, w: Int): View {
        val host = url?.let { hostOf(it).removePrefix("www.").removePrefix("m.") } ?: ""
        val letter = if (url == null) "+" else (host.firstOrNull() ?: '?').uppercaseChar().toString()
        val box = TextView(act).apply {
            text = letter; gravity = Gravity.CENTER; setTextColor(brandColour(host)); textSize = 19f
            typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.BOLD)
            background = round(pal.surface, act.dp(15).toFloat(), act.dp(1), pal.line)
            elevation = act.dp(1).toFloat()
            layoutParams = LinearLayout.LayoutParams(act.dp(50), act.dp(50)).apply { gravity = Gravity.CENTER_HORIZONTAL }
        }
        val short = name.split(" - ", " | ", " – ").first().trim().take(16)
        val mark = SiteIcons.badge(act, url, box, act.dp(28), allowNet = !pal.private)
        val t = act.column(mark, act.label(short, pal, 11f, pal.muted).apply {
            gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(6) }
        })
        t.setPadding(0, act.dp(6), 0, act.dp(8))
        t.background = ripple(act, pal)
        t.layoutParams = GridLayout.LayoutParams().apply { width = w }
        t.contentDescription = if (url == null) "Add a site to Quick access" else short
        t.setOnClickListener { if (url == null) addTile() else act.open(url) }
        if (url != null) t.setOnLongClickListener { removeTile(url, short); true }
        return t
    }

    /** Well-known sites keep their own colour (readable in light and dark). */
    private fun brandColour(host: String): Int {
        val light = !pal.dark && !pal.private
        return when {
            host.startsWith("facebook.") -> if (light) 0xFF1764D2.toInt() else 0xFF5B9BF5.toInt()
            host.startsWith("youtube.") -> if (light) 0xFFC4302B.toInt() else 0xFFF06A63.toInt()
            host.startsWith("web.whatsapp.") || host.startsWith("whatsapp.") -> if (light) 0xFF128C4A.toInt() else 0xFF4FD08A.toInt()
            host.startsWith("mail.google.") || host.startsWith("gmail.") -> if (light) 0xFFC5221F.toInt() else 0xFFF07A6E.toInt()
            host.startsWith("instagram.") -> if (light) 0xFFC13584.toInt() else 0xFFF07AC0.toInt()
            host.startsWith("outlook.") -> if (light) 0xFF0F6CBD.toInt() else 0xFF5AA7F0.toInt()
            else -> pal.accent
        }
    }

    private fun addTile() {
        fun field(hint: String, type: Int) = EditText(act).apply {
            this.hint = hint; setSingleLine(true); inputType = type; setTextColor(pal.text); setHintTextColor(pal.muted)
        }
        val name = field("Name (e.g. My bank)", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS)
        val addr = field("Address (e.g. republictt.com)", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)
        val box = act.column(name, addr).apply { setPadding(act.dp(20), act.dp(8), act.dp(20), 0) }
        act.dialog().setTitle("Add to Quick access").setView(box)
            .setPositiveButton("Add") { _, _ ->
                val raw = addr.text.toString().trim()
                val url = if (raw.startsWith("http")) raw else if (raw.contains('.') && !raw.contains(' ')) "https://$raw" else ""
                if (url.isEmpty()) { act.notify("That doesn't look like a web address."); return@setPositiveButton }
                val n = name.text.toString().trim().ifBlank { hostOf(url).removePrefix("www.") }
                val key = hostOf(url).removePrefix("www.").removePrefix("m.")
                app.prefs.pins = listOf(url to n) + app.prefs.pins.filter { hostOf(it.first).removePrefix("www.").removePrefix("m.") != key }
                app.prefs.hiddenSites = app.prefs.hiddenSites - key
                drawTiles()
            }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    private fun removeTile(url: String, name: String) {
        val key = hostOf(url).removePrefix("www.").removePrefix("m.")
        app.prefs.pins = app.prefs.pins.filter { hostOf(it.first).removePrefix("www.").removePrefix("m.") != key }
        app.prefs.hiddenSites = app.prefs.hiddenSites + key
        drawTiles()
        act.notify("Removed $name from Quick access", "Undo") {
            app.prefs.hiddenSites = app.prefs.hiddenSites - key
            drawTiles()
        }
    }

    private fun editTiles() {
        val sites = tileSites()
        val names = sites.map { it.second.split(" - ", " | ").first().take(30) }.toTypedArray()
        val keep = BooleanArray(sites.size) { true }
        act.dialog().setTitle("Quick access")
            .setMultiChoiceItems(names, keep) { _, i, on -> keep[i] = on }
            .setPositiveButton("Save") { _, _ ->
                sites.forEachIndexed { i, (u, _) ->
                    val key = hostOf(u).removePrefix("www.").removePrefix("m.")
                    if (!keep[i]) {
                        app.prefs.hiddenSites = app.prefs.hiddenSites + key
                        app.prefs.pins = app.prefs.pins.filter { hostOf(it.first).removePrefix("www.").removePrefix("m.") != key }
                    }
                }
                drawTiles()
            }
            .setNeutralButton("Add a site") { _, _ -> addTile() }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    // ---- money and services

    private fun drawMoney() {
        money.removeAllViews()
        val c = YardData.country(app.prefs.country)
        val items = c.banks.map { it.name to it.url }.toMutableList()
        app.prefs.customBank.takeIf { it.startsWith("https://") }?.let { items.add(0, ("Your bank" to it)) }
        if (c.wipay) items.add("WiPay" to "https://wipaycaribbean.com/")
        moneyBox.visibility = if (app.prefs.showMoney && items.isNotEmpty()) View.VISIBLE else View.GONE
        items.forEach { (name, url) ->
            money.addView(act.row(
                act.icon(R.drawable.ic_money, pal, pal.accent, 18).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(8) },
                act.label(name, pal, 14f),
            ).apply {
                setPadding(act.dp(14), act.dp(10), act.dp(16), act.dp(10))
                background = ripple(act, pal, round(pal.surface, act.dp(20).toFloat(), act.dp(1), pal.line), act.dp(20).toFloat())
                layoutParams = lp(WRAP, WRAP).apply { marginEnd = act.dp(8) }
                contentDescription = name
                setOnClickListener { act.open(url) }
            })
        }
    }

    // ---- weather

    private fun refreshWeather() {
        val city = YardData.city(app.prefs.city)
        if (!app.prefs.showWeather || city == null) { weatherBox.visibility = View.GONE; return }
        weatherBox.visibility = View.VISIBLE
        if (city.id == weatherCity && System.currentTimeMillis() - weatherAt < 30 * 60_000) return
        weatherCity = city.id; weatherAt = System.currentTimeMillis()
        if (weatherBox.childCount == 0) drawWeather(city, null)
        Io.bg.execute {
            val w = WeatherNow.fetch(city)
            Net.ui { if (w != null) drawWeather(city, w) else weatherAt = 0 }
        }
    }

    private fun drawWeather(city: City, w: Weather?) {
        weatherBox.removeAllViews()
        val left = act.column(
            act.label(city.name, pal, 13f, pal.muted),
            act.label(if (w == null) "—" else "${w.temp}°", pal, 34f, pal.text).apply { letterSpacing = -0.06f },
        ).apply { layoutParams = lp(0, WRAP, 1f) }
        val right = act.column(
            act.label(if (w == null) "Loading weather…" else WeatherNow.describe(w.code), pal, 15f, pal.text).apply { gravity = Gravity.END },
            act.label(if (w == null) "" else "High ${w.high}° · Low ${w.low}°", pal, 13f, pal.muted).apply { gravity = Gravity.END },
            act.label(if (w == null) "" else "Rain chance ${w.rain}%", pal, 13f, if ((w?.rain ?: 0) >= 60) pal.accent else pal.muted).apply { gravity = Gravity.END },
        )
        val card = act.row(left, right)
        card.setPadding(act.dp(18), act.dp(14), act.dp(18), act.dp(14))
        card.background = ripple(act, pal, round(pal.surface, act.dp(18).toFloat(), act.dp(1), pal.line), act.dp(18).toFloat())
        card.setOnClickListener { act.open(YardData.searchUrl("weather ${city.name}", app.prefs.engine, YardData.country(app.prefs.country), false)) }
        weatherBox.addView(card, flp(MATCH, WRAP))
    }

    // ---- news

    fun refreshNews(force: Boolean) {
        val code = app.prefs.country
        val c = YardData.country(code)
        val on = app.prefs.showNews && c.news.isNotEmpty()
        newsHead.visibility = if (on) View.VISIBLE else View.GONE
        if (!on) { brief.visibility = View.GONE; removeCallbacks(briefTick) }
        newsBox.visibility = if (on) View.VISIBLE else View.GONE
        if (!on) return
        if (newsCountry != code) {
            // Saved stories show at once; fresh ones replace them.
            val (saved, at) = News.saved(act, code)
            newsCountry = code; newsAt = at
            drawNews(saved, fromSave = true)
        }
        if (loadingNews || (!force && System.currentTimeMillis() - newsAt < 15 * 60_000)) return
        loadingNews = true
        if (newsBox.childCount == 0) newsBox.addView(act.label("Getting the latest stories…", pal, 14f, pal.muted))
        Io.bg.execute {
            val list = News.fetch(c)
            Net.ui {
                loadingNews = false
                if (list.isNotEmpty()) {
                    newsAt = System.currentTimeMillis()
                    News.save(act, code, list)
                    if (code == app.prefs.country) {
                        // Don't swap the stories under someone who is reading them.
                        if (!force && scrollY > act.dp(40) && newsBox.childCount > 1) pendingNews = list
                        else { pendingNews = null; drawNews(list, fromSave = false) }
                    }
                    Io.bg.execute { Pictures.trim(act) }
                } else if (newsBox.childCount <= 1) {
                    newsBox.removeAllViews()
                    newsBox.addView(act.label("Couldn't get the news right now. Check your connection and tap Refresh.", pal, 14f, pal.muted, lines = 0))
                }
            }
        }
    }

    private fun drawNews(list: List<Story>, fromSave: Boolean) {
        if (list.isEmpty()) return
        newsBox.removeAllViews()
        if (!private) setBrief(list)
        val lead = list.firstOrNull { it.image.isNotEmpty() } ?: list.first()
        newsBox.addView(leadCard(lead))
        list.filter { it !== lead }.forEach { newsBox.addView(storyRow(it)) }
    }

    // ---- the "Today" strip at the top of the page

    private fun setBrief(list: List<Story>) {
        briefStories = list.sortedByDescending { it.date }.take(3)
        briefIndex = 0
        removeCallbacks(briefTick)
        if (briefStories.isEmpty()) { brief.visibility = View.GONE; return }
        drawBrief(animate = false)
        // The top three headlines take turns, unless the phone asks for less motion.
        if (briefStories.size > 1 && !act.reduceMotion()) postDelayed(briefTick, 6000)
    }

    private fun rotateBrief() {
        if (!isAttachedToWindow || briefStories.size < 2) return
        briefIndex = (briefIndex + 1) % briefStories.size
        drawBrief(animate = true)
        postDelayed(briefTick, 6000)
    }

    private fun drawBrief(animate: Boolean) {
        val s = briefStories[briefIndex]
        brief.removeAllViews()
        val thumb = ImageView(act).apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
            background = round(pal.soft, act.dp(12).toFloat())
            clipToOutline = true
            layoutParams = lp(act.dp(52), act.dp(52)).apply { marginEnd = act.dp(12) }
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        if (s.image.isNotEmpty()) Pictures.load(act, s.image, act.dp(104)) { b -> if (b != null) thumb.setImageBitmap(b) }
        else thumb.setImageResource(R.drawable.ic_news_small).also { thumb.imageTintList = android.content.res.ColorStateList.valueOf(pal.accent); thumb.setPadding(act.dp(14), act.dp(14), act.dp(14), act.dp(14)) }
        val texts = act.column(
            act.eyebrow(listOf("Today", s.source, ago(s.date)).filter { it.isNotBlank() }.joinToString(" · "), pal.accent).apply { maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END },
            act.label(s.title, pal, 14f, pal.text, bold = true, lines = 2).apply { layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(3) } },
        ).apply { layoutParams = lp(0, WRAP, 1f) }
        val more = act.column(
            act.icon(R.drawable.ic_chevron, pal, pal.accent, 18).apply { rotation = 90f; (layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL },
            act.label("More news", pal, 11f, pal.accent, bold = true).apply { gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(WRAP, WRAP) },
        ).apply {
            gravity = Gravity.CENTER
            setPadding(act.dp(10), act.dp(6), act.dp(4), act.dp(6))
            background = ripple(act, pal, null, act.dp(14).toFloat())
            contentDescription = "Go to all local news"
            setOnClickListener { smoothScrollTo(0, newsHead.top - act.dp(8)) }
        }
        brief.addView(thumb); brief.addView(texts); brief.addView(more)
        brief.setPadding(act.dp(10), act.dp(10), act.dp(8), act.dp(10))
        brief.background = ripple(act, pal, round(pal.surface, act.dp(18).toFloat(), act.dp(1), pal.line), act.dp(18).toFloat())
        brief.elevation = act.dp(1).toFloat()
        brief.contentDescription = "Top story: ${s.title}"
        brief.setOnClickListener { act.open(s.link) }
        brief.visibility = View.VISIBLE
        if (animate) { texts.alpha = 0f; thumb.alpha = 0f; texts.animate().alpha(1f).setDuration(350).start(); thumb.animate().alpha(1f).setDuration(350).start() }
    }

    override fun onScrollChanged(l: Int, t: Int, oldl: Int, oldt: Int) {
        super.onScrollChanged(l, t, oldl, oldt)
        if (t <= act.dp(8)) pendingNews?.let { pendingNews = null; drawNews(it, fromSave = false) }
    }

    override fun onDetachedFromWindow() {
        removeCallbacks(briefTick)
        super.onDetachedFromWindow()
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        if (briefStories.size > 1 && !act.reduceMotion()) { removeCallbacks(briefTick); postDelayed(briefTick, 6000) }
    }

    private fun meta(s: Story) = listOf(s.source, ago(s.date)).filter { it.isNotBlank() }.joinToString(" · ")

    private fun leadCard(s: Story): View {
        val card = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
        val r = act.dp(18).toFloat()
        card.background = ripple(act, pal, round(pal.surface, r, act.dp(1), pal.line), r)
        card.clipToOutline = true
        if (s.image.isNotEmpty()) {
            val w = resources.displayMetrics.widthPixels - act.dp(36)
            val img = ImageView(act).apply {
                scaleType = ImageView.ScaleType.CENTER_CROP
                background = GradientDrawable().apply { setColor(pal.surface2); cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f) }
                clipToOutline = true
                layoutParams = lp(MATCH, (w * 9) / 16)
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            card.addView(img)
            Pictures.load(act, s.image, w) { b -> if (b != null) img.setImageBitmap(b) }
        }
        val text = act.column(
            act.label(s.title, pal, 18f, pal.text, lines = 3).apply { setLineSpacing(0f, 1.15f) },
            act.label(meta(s), pal, 12f, pal.muted).apply { layoutParams = lp(WRAP, WRAP).apply { topMargin = act.dp(6) } },
        )
        text.setPadding(act.dp(16), act.dp(12), act.dp(16), act.dp(14))
        card.addView(text)
        card.layoutParams = lp(MATCH, WRAP).apply { bottomMargin = act.dp(10) }
        card.setOnClickListener { act.open(s.link) }
        return card
    }

    private fun storyRow(s: Story): View {
        val text = act.column(
            act.label(s.title, pal, 15f, pal.text, lines = 3),
            act.label(meta(s), pal, 12f, pal.muted).apply { layoutParams = lp(WRAP, WRAP).apply { topMargin = act.dp(4) } },
        ).apply { layoutParams = lp(0, WRAP, 1f) }
        val row = act.row(text)
        if (s.image.isNotEmpty()) {
            val img = ImageView(act).apply {
                scaleType = ImageView.ScaleType.CENTER_CROP
                background = round(pal.surface2, act.dp(12).toFloat())
                clipToOutline = true
                layoutParams = lp(act.dp(88), act.dp(66)).apply { marginStart = act.dp(12) }
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            row.addView(img)
            Pictures.load(act, s.image, act.dp(176)) { b -> if (b != null) img.setImageBitmap(b) }
        }
        row.setPadding(act.dp(14), act.dp(12), act.dp(12), act.dp(12))
        row.background = ripple(act, pal, round(pal.surface, act.dp(16).toFloat(), act.dp(1), pal.line), act.dp(16).toFloat())
        row.layoutParams = lp(MATCH, WRAP).apply { bottomMargin = act.dp(8) }
        row.setOnClickListener { act.open(s.link) }
        return row
    }
}
