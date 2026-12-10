package com.yardbrowser.android

import android.annotation.SuppressLint
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.Calendar

/** Yard's start page: search, your sites, bank shortcuts, weather and local news. */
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
    private val newsHead = LinearLayout(act)
    private var newsAt = 0L
    private var newsCountry = ""
    private var loadingNews = false
    private var weatherAt = 0L
    private var weatherCity = ""

    init {
        setBackgroundColor(pal.bg)
        isFillViewport = true
        val side = act.dp(18)
        body.setPadding(side, act.dp(28), side, act.dp(28))
        addView(body, flp(MATCH, WRAP))
        if (private) buildPrivate() else build()
    }

    private fun heading(text: String, action: String? = null, onAction: (() -> Unit)? = null): View {
        val r = act.row(act.label(text.uppercase(), pal, 12f, pal.faint, bold = true).apply { letterSpacing = 0.12f; layoutParams = lp(0, WRAP, 1f) })
        if (action != null) r.addView(act.label(action, pal, 13f, pal.gold).apply {
            setPadding(act.dp(10), act.dp(6), act.dp(4), act.dp(6))
            setOnClickListener { onAction?.invoke() }
        })
        r.layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(26); bottomMargin = act.dp(10) }
        return r
    }

    private fun searchCapsule(hint: String): View {
        val cap = act.row(
            act.icon(R.drawable.ic_search, pal, pal.gold, 22).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(12) },
            act.label(hint, pal, 16f, pal.faint).apply { layoutParams = lp(0, WRAP, 1f) },
        )
        cap.setPadding(act.dp(18), 0, act.dp(18), 0)
        cap.background = ripple(act, pal, round(pal.surface, act.dp(28).toFloat(), act.dp(1), pal.line), act.dp(28).toFloat())
        cap.layoutParams = lp(MATCH, act.dp(56)).apply { topMargin = act.dp(22) }
        cap.contentDescription = hint
        cap.setOnClickListener { act.focusAddress() }
        return cap
    }

    private fun mark(): View = ImageView(act).apply {
        setImageResource(R.drawable.ic_launcher_foreground)
        background = round(0xFF141A28.toInt(), act.dp(22).toFloat(), act.dp(1), 0x47D9B77C)
        layoutParams = lp(act.dp(64), act.dp(64)).apply { gravity = Gravity.CENTER_HORIZONTAL }
        contentDescription = "Yard"
    }

    private fun greeting(): String {
        val h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        return when { h < 12 -> "Good morning"; h < 17 -> "Good afternoon"; else -> "Good evening" }
    }

    private fun build() {
        body.addView(mark())
        body.addView(act.label(greeting(), pal, 24f, pal.text).apply {
            gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(14) }
        })
        body.addView(searchCapsule("Search or type an address"))
        body.addView(tiles, lp(MATCH, WRAP).apply { topMargin = act.dp(22) })
        moneyBox.addView(heading("Money"))
        moneyBox.addView(HorizontalScrollView(act).apply { isHorizontalScrollBarEnabled = false; addView(money) })
        body.addView(moneyBox)
        body.addView(weatherBox, lp(MATCH, WRAP).apply { topMargin = act.dp(24) })
        newsHead.addView(heading("Local news", "Refresh") { refreshNews(force = true) }, lp(MATCH, WRAP))
        body.addView(newsHead, lp(MATCH, WRAP))
        body.addView(newsBox, lp(MATCH, WRAP))
        body.addView(act.label("Yard Browser · made for the Caribbean", pal, 12f, pal.faint).apply {
            gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(30) }
        })
    }

    private fun buildPrivate() {
        body.addView(ImageView(act).apply {
            setImageResource(R.drawable.ic_private); imageTintList = android.content.res.ColorStateList.valueOf(pal.privateTint)
            layoutParams = lp(act.dp(56), act.dp(56)).apply { gravity = Gravity.CENTER_HORIZONTAL; topMargin = act.dp(30) }
        })
        body.addView(act.label("Private tab", pal, 24f, pal.text).apply {
            gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(12) }
        })
        body.addView(act.label(
            "Yard won't keep the pages you visit, what you search, or cookies from this tab once you close it. " +
                "Downloads and bookmarks you make are kept. Your internet provider, school or work can still see the sites you visit.",
            pal, 14f, pal.muted, lines = 0,
        ).apply { gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(10) }; setLineSpacing(0f, 1.25f) })
        body.addView(searchCapsule("Search privately"))
    }

    /** Called each time the start page is shown. */
    fun refresh() {
        if (private) return
        drawTiles()
        drawMoney()
        refreshWeather()
        refreshNews(force = false)
    }

    // ---- your sites

    private fun drawTiles() {
        tiles.removeAllViews()
        val c = YardData.country(app.prefs.country)
        val defaults = mutableListOf(
            "https://www.youtube.com/" to "YouTube", "https://web.whatsapp.com/" to "WhatsApp",
            "https://www.facebook.com/" to "Facebook", "https://mail.google.com/" to "Gmail",
        )
        c.news.firstOrNull()?.let { n -> runCatching { defaults.add("https://" + hostOf(n.url) + "/" to n.name) } }
        val top = app.history.top(8).map { it.url to (it.title.ifBlank { hostOf(it.url) }) }
        val seen = HashSet<String>()
        val list = (top + defaults).filter { seen.add(hostOf(it.first).removePrefix("www.").removePrefix("m.")) }.take(8)
        val w = (resources.displayMetrics.widthPixels - act.dp(36)) / 4
        list.forEach { (url, name) -> tiles.addView(tile(url, name, w)) }
    }

    private fun tile(url: String, name: String, w: Int): View {
        val host = hostOf(url).removePrefix("www.").removePrefix("m.")
        val letter = (host.firstOrNull() ?: '?').uppercaseChar().toString()
        val circle = TextView(act).apply {
            text = letter; gravity = Gravity.CENTER; setTextColor(pal.gold); textSize = 20f
            background = round(pal.surface, act.dp(18).toFloat(), act.dp(1), pal.line)
            layoutParams = LinearLayout.LayoutParams(act.dp(54), act.dp(54)).apply { gravity = Gravity.CENTER_HORIZONTAL }
        }
        val short = name.split(" - ", " | ", " – ").first().trim().take(18)
        val t = act.column(circle, act.label(short, pal, 12f, pal.muted).apply {
            gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(6) }
        })
        t.setPadding(0, act.dp(6), 0, act.dp(8))
        t.background = ripple(act, pal)
        t.layoutParams = GridLayout.LayoutParams().apply { width = w }
        t.contentDescription = short
        t.setOnClickListener { act.open(url) }
        return t
    }

    // ---- bank shortcuts

    private fun drawMoney() {
        money.removeAllViews()
        val c = YardData.country(app.prefs.country)
        val items = c.banks.map { it.name to it.url }.toMutableList()
        app.prefs.customBank.takeIf { it.startsWith("https://") }?.let { items.add(0, ("Your bank" to it)) }
        if (c.wipay) items.add("WiPay" to "https://wipaycaribbean.com/")
        moneyBox.visibility = if (app.prefs.showMoney && items.isNotEmpty()) View.VISIBLE else View.GONE
        items.forEach { (name, url) ->
            money.addView(act.row(
                act.icon(R.drawable.ic_money, pal, pal.gold, 18).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(8) },
                act.label(name, pal, 14f),
            ).apply {
                setPadding(act.dp(14), act.dp(10), act.dp(16), act.dp(10))
                background = ripple(act, pal, round(pal.surface, act.dp(20).toFloat(), act.dp(1), pal.line), act.dp(20).toFloat())
                layoutParams = lp(WRAP, WRAP).apply { marginEnd = act.dp(8) }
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
            act.label(city.name, pal, 13f, pal.faint),
            act.label(if (w == null) "—" else "${w.temp}°", pal, 34f, pal.text),
        ).apply { layoutParams = lp(0, WRAP, 1f) }
        val right = act.column(
            act.label(if (w == null) "Loading weather…" else WeatherNow.describe(w.code), pal, 15f, pal.text).apply { gravity = Gravity.END },
            act.label(if (w == null) "" else "High ${w.high}° · Low ${w.low}°", pal, 13f, pal.muted).apply { gravity = Gravity.END },
            act.label(if (w == null) "" else "Rain chance ${w.rain}%", pal, 13f, if ((w?.rain ?: 0) >= 60) pal.gold else pal.muted).apply { gravity = Gravity.END },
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
                    if (code == app.prefs.country) drawNews(list, fromSave = false)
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
        val lead = list.firstOrNull { it.image.isNotEmpty() } ?: list.first()
        newsBox.addView(leadCard(lead))
        list.filter { it !== lead }.forEach { newsBox.addView(storyRow(it)) }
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
            act.label(meta(s), pal, 12f, pal.faint).apply { layoutParams = lp(WRAP, WRAP).apply { topMargin = act.dp(6) } },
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
            act.label(meta(s), pal, 12f, pal.faint).apply { layoutParams = lp(WRAP, WRAP).apply { topMargin = act.dp(4) } },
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
