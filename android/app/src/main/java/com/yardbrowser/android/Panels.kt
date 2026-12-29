package com.yardbrowser.android

import android.app.role.RoleManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.view.Gravity
import android.view.View
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import org.mozilla.geckoview.StorageController

/** Full-screen pages: tabs, bookmarks, history, downloads, settings. */
class Panels(private val act: MainActivity) {
    private val pal = act.pal
    private val app = act.app

    private class Page(val root: LinearLayout, val list: LinearLayout, val actions: LinearLayout, val scroll: ScrollView)

    private fun page(title: String): Page {
        val actions = act.row()
        val head = act.row(
            act.iconButton(R.drawable.ic_back, pal, "Back") { act.closePanel() },
            act.label(title, pal, 20f, pal.text).apply { layoutParams = lp(0, WRAP, 1f); setPadding(act.dp(6), 0, 0, 0) },
            actions,
        ).apply { setPadding(act.dp(6), act.dp(6), act.dp(6), act.dp(6)) }
        val list = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; setPadding(act.dp(12), act.dp(4), act.dp(12), act.dp(24)) }
        val scroll = ScrollView(act).apply { addView(list); isFillViewport = true }
        val root = LinearLayout(act).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(pal.bg)
            isClickable = true
            addView(head, lp(MATCH, WRAP))
            addView(scroll, lp(MATCH, 0, 1f))
        }
        return Page(root, list, actions, scroll)
    }

    private fun textAction(p: Page, text: String, color: Int = pal.accent, on: () -> Unit) {
        p.actions.addView(act.label(text, pal, 14f, color, bold = true).apply {
            setPadding(act.dp(12), act.dp(10), act.dp(12), act.dp(10))
            background = ripple(act, pal, null, act.dp(18).toFloat())
            setOnClickListener { on() }
        })
    }

    private fun empty(p: Page, text: String) {
        p.list.addView(act.label(text, pal, 15f, pal.muted, lines = 0).apply {
            gravity = Gravity.CENTER_HORIZONTAL; setPadding(act.dp(24), act.dp(60), act.dp(24), 0)
        }, lp(MATCH, WRAP))
    }

    private fun item(icon: Int?, letterOf: String?, title: String, sub: String?, onClick: () -> Unit, onRemove: (() -> Unit)? = null): View {
        val lead: View = if (letterOf != null) TextView(act).apply {
            text = (hostOf(letterOf).removePrefix("www.").firstOrNull() ?: '•').uppercaseChar().toString()
            gravity = Gravity.CENTER; setTextColor(pal.accent); textSize = 15f
            background = round(pal.surface2, act.dp(12).toFloat())
            layoutParams = lp(act.dp(38), act.dp(38)).apply { marginEnd = act.dp(14) }
        } else act.icon(icon ?: R.drawable.ic_globe, pal, pal.muted, 22).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(14) }
        val texts = act.column(act.label(title, pal, 15f)).apply { layoutParams = lp(0, WRAP, 1f) }
        if (!sub.isNullOrBlank()) texts.addView(act.label(sub, pal, 12f, pal.muted))
        val r = act.row(if (lead is TextView && letterOf != null) SiteIcons.badge(act, letterOf, lead, act.dp(22), allowNet = !pal.private) else lead, texts)
        if (onRemove != null) r.addView(act.iconButton(R.drawable.ic_close, pal, "Remove", pal.muted) { onRemove() })
        r.setPadding(act.dp(12), act.dp(10), act.dp(4), act.dp(10))
        r.background = ripple(act, pal)
        r.setOnClickListener { onClick() }
        return r
    }

    private fun search(p: Page, hint: String, on: (String) -> Unit): EditText {
        val f = EditText(act).apply {
            this.hint = hint; setSingleLine(true); textSize = 15f
            setTextColor(pal.text); setHintTextColor(pal.muted)
            background = round(pal.surface, act.dp(22).toFloat(), act.dp(1), pal.line)
            setPadding(act.dp(18), 0, act.dp(18), 0)
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun afterTextChanged(s: Editable?) { on(s?.toString() ?: "") }
            })
        }
        p.root.addView(f, 1, lp(MATCH, act.dp(46)).apply { setMargins(act.dp(16), 0, act.dp(16), act.dp(8)) })
        return f
    }

    // ---- tabs

    private var tabsScroll: ScrollView? = null

    /** Draws the tabs screen again in place (after closing a tab), keeping where you were. */
    private fun redrawTabs(showPrivate: Boolean) {
        val y = tabsScroll?.scrollY ?: 0
        act.closePanel(animate = false)
        tabs(showPrivate, y, animate = false)
    }

    fun tabs(showPrivate: Boolean = app.current?.private == true, scrollTo: Int = 0, animate: Boolean = true) {
        val p = page("Your tabs")
        tabsScroll = p.scroll
        p.actions.addView(act.iconButton(R.drawable.ic_plus, pal, "New tab", pal.accent) { act.closePanel(); act.newTab(showPrivate, true) })
        val normal = app.tabs.filter { !it.private }
        val priv = app.tabs.filter { it.private }
        val chips = act.row(
            act.pill("Normal · ${normal.size}", pal, !showPrivate) { act.closePanel(animate = false); tabs(false, animate = false) },
            act.pill("Private · ${priv.size}", pal, showPrivate) { act.closePanel(animate = false); tabs(true, animate = false) },
        )
        (chips.getChildAt(0).layoutParams as? LinearLayout.LayoutParams)?.marginEnd = act.dp(8)
        p.list.addView(chips, lp(MATCH, WRAP).apply { setMargins(act.dp(4), act.dp(4), 0, act.dp(8)) })
        p.list.addView(act.label(if (showPrivate) "A separate private session. Nothing here is kept after you close it. Swipe a tab sideways to close it." else "Swipe a tab sideways to close it. Swipe the bottom bar to move between tabs.", pal, 13f, pal.muted, lines = 0).apply {
            setPadding(act.dp(6), 0, act.dp(6), act.dp(6))
        })
        val list = if (showPrivate) priv else normal
        if (showPrivate && app.privateLocked && priv.isNotEmpty()) {
            // Locked: the private tabs aren't shown until unlocked.
            p.list.addView(act.column(
                act.icon(R.drawable.ic_lock, pal, pal.accent, 36).apply { (layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL },
                act.label("${priv.size} private ${if (priv.size == 1) "tab is" else "tabs are"} locked", pal, 17f, pal.text, bold = true).apply {
                    gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(12) }
                },
                act.label("Unlock", pal, 15f, pal.onPrimary, bold = true).apply {
                    gravity = Gravity.CENTER
                    background = ripple(act, pal, round(pal.primary, act.dp(15).toFloat()), act.dp(15).toFloat())
                    layoutParams = lp(MATCH, act.dp(50)).apply { topMargin = act.dp(18) }
                    contentDescription = "Unlock private tabs"
                    setOnClickListener { act.unlockPrivate { act.closePanel(animate = false); tabs(true, animate = false) } }
                },
            ).apply {
                setPadding(act.dp(24), act.dp(28), act.dp(24), act.dp(24))
                background = round(pal.surface, act.dp(20).toFloat(), act.dp(1), pal.line)
            }, lp(MATCH, WRAP).apply { setMargins(act.dp(4), act.dp(10), act.dp(4), 0) })
            act.showPanel(p.root, animate)
            return
        }
        val grid = GridLayout(act).apply { columnCount = 2 }
        val w = (act.resources.displayMetrics.widthPixels - act.dp(24)) / 2
        list.forEach { t -> grid.addView(tabCard(t, w)) }
        grid.addView(newTabCard(showPrivate, w))
        p.list.addView(grid)
        if (list.size > 1) p.list.addView(act.label(if (showPrivate) "Close all private tabs" else "Close all tabs", pal, 14f, pal.danger).apply {
            gravity = Gravity.CENTER_HORIZONTAL; setPadding(0, act.dp(18), 0, act.dp(18))
            setOnClickListener {
                act.dialog().setTitle("Close ${list.size} tabs?")
                    .setPositiveButton("Close all") { _, _ -> list.forEach { act.closeTab(it) }; act.closePanel() }
                    .setNegativeButton(android.R.string.cancel, null).show()
            }
        }, lp(MATCH, WRAP))
        act.showPanel(p.root, animate)
        if (scrollTo > 0) p.scroll.post { p.scroll.scrollTo(0, scrollTo) }
        // The picture of the current tab arrives a moment after the screen opens.
        val root = p.root
        act.thumbReady = { if (act.isShowing(root)) redrawTabs(showPrivate) }
    }

    private fun newTabCard(private: Boolean, w: Int): View {
        val preview = FrameLayout(act).apply {
            background = round(pal.soft, act.dp(14).toFloat())
            addView(ImageView(act).apply {
                setImageResource(R.drawable.ic_plus); imageTintList = android.content.res.ColorStateList.valueOf(pal.accent)
            }, flp(act.dp(36), act.dp(36), Gravity.CENTER))
        }
        val card = act.column(preview, act.label(if (private) "New private tab" else "New tab", pal, 13f, pal.text, bold = true).apply { setPadding(act.dp(10), act.dp(10), act.dp(10), act.dp(4)) })
        preview.layoutParams = lp(MATCH, act.dp(140))
        card.setPadding(act.dp(6), act.dp(6), act.dp(6), act.dp(6))
        card.background = ripple(act, pal, round(pal.surface, act.dp(18).toFloat(), act.dp(1), pal.line), act.dp(18).toFloat())
        card.layoutParams = GridLayout.LayoutParams().apply { width = w - act.dp(8); setMargins(act.dp(4), act.dp(4), act.dp(4), act.dp(4)) }
        card.contentDescription = if (private) "New private tab" else "New tab"
        card.setOnClickListener { act.closePanel(); act.newTab(private, true) }
        return card
    }

    fun pickTheme() {
        val themes = listOf("system" to "Same as phone", "dark" to "Dark", "light" to "Light")
        pick("Appearance", themes.map { it.second }, themes.indexOfFirst { it.first == app.prefs.theme }) { i ->
            app.prefs.theme = themes[i].first; act.settingsChanged(true)
        }
    }

    private fun tabCard(t: Tab, w: Int): View {
        val cur = t === app.current
        val thumb = FrameLayout(act).apply { background = round(pal.soft, act.dp(14).toFloat()); clipToOutline = true }
        val bmp = t.thumb
        if (!t.home && bmp != null) thumb.addView(ImageView(act).apply { setImageBitmap(bmp); scaleType = ImageView.ScaleType.CENTER_CROP }, flp(MATCH, MATCH))
        else {
            val letter = if (t.home) "" else (hostOf(t.url).removePrefix("www.").firstOrNull() ?: ' ').uppercaseChar().toString()
            if (letter.isBlank()) thumb.addView(ImageView(act).apply {
                setImageResource(if (t.private) R.drawable.ic_private else R.drawable.ic_y)
                imageTintList = android.content.res.ColorStateList.valueOf(pal.accent)
            }, flp(act.dp(40), act.dp(40), Gravity.CENTER))
            else {
                val tv = TextView(act).apply {
                    text = letter; textSize = 34f; setTextColor(pal.accent); gravity = Gravity.CENTER
                    typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.BOLD)
                    layoutParams = flp(MATCH, MATCH)
                }
                thumb.addView(SiteIcons.badge(act, t.url, tv, act.dp(48), allowNet = !t.private))
            }
        }
        val closeIt = {
            act.closeTab(t)
            redrawTabs(t.private && app.tabs.any { it.private })
        }
        val close = act.iconButton(R.drawable.ic_close, pal, "Close tab", pal.text) { closeIt() }.apply {
            background = ripple(act, pal, round(pal.surface, act.dp(16).toFloat()), act.dp(16).toFloat())
            setPadding(act.dp(7), act.dp(7), act.dp(7), act.dp(7))
        }
        thumb.addView(close, flp(act.dp(32), act.dp(32), Gravity.END or Gravity.TOP).apply { setMargins(0, act.dp(6), act.dp(6), 0) })
        val title = act.label(if (t.home) (if (t.private) "Private start page" else "Start page") else t.title.ifBlank { prettyUrl(t.url) }, pal, 13f, pal.text, bold = true).apply {
            setPadding(act.dp(10), act.dp(10), act.dp(10), act.dp(4))
        }
        val card = SwipeCard(act) { closeIt() }.apply { addView(thumb); addView(title) }
        thumb.layoutParams = lp(MATCH, act.dp(140))
        card.setPadding(act.dp(6), act.dp(6), act.dp(6), act.dp(6))
        card.background = ripple(act, pal, round(pal.surface, act.dp(18).toFloat(), act.dp(if (cur) 2 else 1), if (cur) pal.accent else pal.line), act.dp(18).toFloat())
        card.layoutParams = GridLayout.LayoutParams().apply { width = w - act.dp(8); setMargins(act.dp(4), act.dp(4), act.dp(4), act.dp(4)) }
        card.contentDescription = (if (cur) "Current tab: " else "") + title.text
        card.setOnClickListener { act.closePanel(); act.select(t) }
        return card
    }

    // ---- bookmarks, history, downloads

    fun bookmarks() {
        val p = page("Bookmarks")
        fun draw(q: String) {
            p.list.removeAllViews()
            val list = if (q.isBlank()) app.bookmarks.all else app.bookmarks.search(q, 500)
            if (list.isEmpty()) empty(p, if (q.isBlank()) "No bookmarks yet. Open a page, tap the menu, then Bookmark." else "No matches.")
            list.forEach { m ->
                p.list.addView(item(null, m.url, m.title, prettyUrl(m.url), { act.closePanel(); act.open(m.url) }) {
                    app.bookmarks.remove(m.url); draw(q)
                })
            }
        }
        if (app.bookmarks.all.size > 8) search(p, "Search bookmarks") { draw(it) }
        draw("")
        act.showPanel(p.root)
    }

    fun history() {
        val p = page("History")
        textAction(p, "Clear", pal.danger) {
            act.dialog().setTitle("Clear all history?").setMessage("Pages you visited are removed from this phone. Cookies and sign-ins stay (clear them in Settings).")
                .setPositiveButton("Clear") { _, _ -> app.history.clear(); act.closePanel(); history() }
                .setNegativeButton(android.R.string.cancel, null).show()
        }
        fun draw(q: String) {
            p.list.removeAllViews()
            val list = if (q.isBlank()) app.history.all.take(300) else app.history.search(q, 300)
            if (list.isEmpty()) { empty(p, if (q.isBlank()) "Pages you visit show here. Private tabs are never kept." else "No matches."); return }
            var day = ""
            list.forEach { v ->
                val d = dayName(v.at)
                if (d != day) {
                    day = d
                    p.list.addView(act.label(d.uppercase(), pal, 12f, pal.muted, bold = true).apply {
                        letterSpacing = 0.1f; setPadding(act.dp(12), act.dp(16), 0, act.dp(6))
                    })
                }
                p.list.addView(item(null, v.url, v.title.ifBlank { prettyUrl(v.url) }, prettyUrl(v.url), { act.closePanel(); act.open(v.url) }) {
                    app.history.remove(v.url); draw(q)
                })
            }
        }
        search(p, "Search history") { draw(it) }
        draw("")
        act.showPanel(p.root)
    }

    private fun dayName(at: Long): String {
        val c = java.util.Calendar.getInstance()
        val today = c.get(java.util.Calendar.DAY_OF_YEAR) to c.get(java.util.Calendar.YEAR)
        c.add(java.util.Calendar.DAY_OF_YEAR, -1)
        val yday = c.get(java.util.Calendar.DAY_OF_YEAR) to c.get(java.util.Calendar.YEAR)
        c.timeInMillis = at
        val d = c.get(java.util.Calendar.DAY_OF_YEAR) to c.get(java.util.Calendar.YEAR)
        return when (d) {
            today -> "Today"
            yday -> "Yesterday"
            else -> java.text.SimpleDateFormat("EEEE d MMMM", java.util.Locale.getDefault()).format(java.util.Date(at))
        }
    }

    fun downloads() {
        val p = page("Downloads")
        if (app.downloads.all.isNotEmpty()) textAction(p, "Clear list", pal.muted) { app.downloads.clear(); act.closePanel(); downloads() }
        if (app.downloads.all.isEmpty()) empty(p, "Files you download show here. They're saved in your phone's Downloads folder.")
        app.downloads.all.forEach { d ->
            val size = if (d.size > 0) android.text.format.Formatter.formatShortFileSize(act, d.size) + " · " else ""
            p.list.addView(item(R.drawable.ic_download, null, d.name, size + ago(d.at), { act.openDownload(d.uri, d.mime) }) {
                removeDownload(d)
            })
        }
        p.list.addView(act.label("Open the Downloads folder", pal, 14f, pal.accent).apply {
            gravity = Gravity.CENTER_HORIZONTAL; setPadding(0, act.dp(20), 0, act.dp(20))
            setOnClickListener { runCatching { act.startActivity(Intent(android.app.DownloadManager.ACTION_VIEW_DOWNLOADS)) } }
        }, lp(MATCH, WRAP))
        act.showPanel(p.root)
    }

    /** Off the list only, or off the phone too: always asks, because a phone has no recycle bin for this. */
    private fun removeDownload(d: Download) {
        fun offList() { app.downloads.remove(d.uri); act.closePanel(); downloads() }
        if (!d.uri.startsWith("content://")) { offList(); return }
        act.dialog()
            .setTitle("Remove ${d.name}?")
            .setMessage("Delete the file from your phone, or only take it off this list?")
            .setPositiveButton("Delete file") { _, _ ->
                Io.bg.execute {
                    // Already gone (deleted in another app) counts as done.
                    val ok = runCatching { act.contentResolver.delete(android.net.Uri.parse(d.uri), null, null) }.isSuccess
                    Net.ui { if (ok) { offList(); act.notify("File deleted") } else act.notify("Yard couldn't delete that file. Try your phone's Files app.") }
                }
            }
            .setNeutralButton("Only this list") { _, _ -> offList() }
            .setNegativeButton("Cancel", null)
            .show()
    }

    // ---- settings

    private fun section(p: Page, title: String) {
        p.list.addView(act.label(title.uppercase(), pal, 12f, pal.muted, bold = true).apply {
            letterSpacing = 0.12f; setPadding(act.dp(12), act.dp(22), 0, act.dp(8))
        })
    }

    private fun choiceRow(p: Page, title: String, value: String, onClick: () -> Unit) {
        val texts = act.column(act.label(title, pal, 15f), act.label(value, pal, 13f, pal.accent)).apply { layoutParams = lp(0, WRAP, 1f) }
        p.list.addView(act.row(texts, act.icon(R.drawable.ic_chevron, pal, pal.muted, 18)).apply {
            setPadding(act.dp(14), act.dp(12), act.dp(14), act.dp(12))
            background = ripple(act, pal)
            setOnClickListener { onClick() }
        })
    }

    @Suppress("DEPRECATION")
    private fun toggleRow(p: Page, title: String, sub: String?, value: Boolean, onChange: (Boolean) -> Unit) {
        val texts = act.column(act.label(title, pal, 15f)).apply { layoutParams = lp(0, WRAP, 1f) }
        if (sub != null) texts.addView(act.label(sub, pal, 12f, pal.muted, lines = 0))
        val sw = Switch(act).apply {
            isChecked = value
            thumbTintList = android.content.res.ColorStateList(arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()), intArrayOf(pal.accent, pal.muted))
            trackTintList = android.content.res.ColorStateList(arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()), intArrayOf(pal.goldSoft, pal.line))
            setOnCheckedChangeListener { _, on -> onChange(on) }
            contentDescription = title
        }
        p.list.addView(act.row(texts, sw).apply {
            setPadding(act.dp(14), act.dp(12), act.dp(10), act.dp(12))
            background = ripple(act, pal)
            setOnClickListener { sw.toggle() }
        })
    }

    private fun pick(title: String, names: List<String>, current: Int, done: (Int) -> Unit) {
        act.dialog().setTitle(title).setSingleChoiceItems(names.toTypedArray(), current) { d, i -> d.dismiss(); done(i) }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    fun settings() {
        val p = page("Settings")
        val prefs = app.prefs
        val country = YardData.country(prefs.country)

        section(p, "Your place")
        choiceRow(p, "Country", country.name) {
            val list = YardData.countries
            pick("Your country", list.map { it.name }, list.indexOf(country)) { i ->
                prefs.country = list[i].code
                prefs.city = list[i].city
                act.closePanel(); act.settingsChanged(false); settings()
            }
        }
        val cities = YardData.cities.filter { it.country == country.code }
        if (cities.isNotEmpty()) choiceRow(p, "Weather for", YardData.city(prefs.city)?.name ?: "—") {
            pick("Weather for", cities.map { it.name }, cities.indexOfFirst { it.id == prefs.city }) { i ->
                prefs.city = cities[i].id; act.closePanel(); act.settingsChanged(false); settings()
            }
        }

        section(p, "Search")
        choiceRow(p, "Search with", YardData.engine(prefs.engine).name) {
            val list = YardData.engines.filter { !it.auto }
            pick("Search with", list.map { if (it.ai) "${it.name} (AI answers)" else it.name }, list.indexOfFirst { it.id == prefs.engine }) { i ->
                prefs.engine = list[i].id; act.closePanel(); settings()
            }
        }
        val askList = YardData.engines.filter { it.ai }
        choiceRow(p, "Ask Yard with", YardData.engine(prefs.askEngine).name) {
            pick("Ask Yard with", askList.map { it.name }, askList.indexOfFirst { it.id == prefs.askEngine }) { i ->
                prefs.askEngine = askList[i].id; act.closePanel(); settings()
            }
        }

        section(p, "Look")
        val themes = listOf("system" to "Same as phone", "dark" to "Dark", "light" to "Light")
        choiceRow(p, "Appearance", themes.first { it.first == prefs.theme }.second) { act.closePanel(); pickTheme() }
        toggleRow(p, "More room while scrolling", "Scrolling down a page hides the address bar and makes the bottom bar smaller. Scroll up to bring them back.", prefs.hideBars) {
            prefs.hideBars = it
            if (!it) act.setBarsSmall(false)
        }

        section(p, "Start page")
        toggleRow(p, "Local news", "Headlines from ${country.short} news sites, with pictures", prefs.showNews) { prefs.showNews = it; act.settingsChanged(false) }
        toggleRow(p, "Weather", null, prefs.showWeather) { prefs.showWeather = it; act.settingsChanged(false) }
        toggleRow(p, "Bank shortcuts", "Quick links to banks in ${country.short}", prefs.showMoney) { prefs.showMoney = it; act.settingsChanged(false) }
        choiceRow(p, "Your bank's website", prefs.customBank.ifBlank { "Not set" }) {
            val f = EditText(act).apply {
                setText(prefs.customBank.ifBlank { "https://" }); setSingleLine(true)
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
                setTextColor(pal.text)
            }
            val box = FrameLayout(act).apply { setPadding(act.dp(20), act.dp(8), act.dp(20), 0); addView(f) }
            act.dialog().setTitle("Your bank's website").setMessage("Shown first in Bank shortcuts. It must start with https://").setView(box)
                .setPositiveButton("Save") { _, _ ->
                    val v = f.text.toString().trim()
                    prefs.customBank = if (v.startsWith("https://") && v.length > 12) v else ""
                    act.closePanel(); act.settingsChanged(false); settings()
                }
                .setNeutralButton("Remove") { _, _ -> prefs.customBank = ""; act.closePanel(); settings() }
                .setNegativeButton(android.R.string.cancel, null).show()
        }

        section(p, "Privacy")
        toggleRow(p, "Strict tracking protection", "Blocks trackers, cookies that follow you between sites, and hidden crypto-mining. Turn off if a site doesn't work.", prefs.strictTracking) {
            prefs.strictTracking = it; act.settingsChanged(false)
        }
        toggleRow(p, "Secure connections only", "Only open sites that use https. Private tabs always do.", prefs.httpsOnly) {
            prefs.httpsOnly = it; act.settingsChanged(false)
        }
        toggleRow(p, "Lock private tabs", "When you leave your private tabs, they lock. Open them again with your fingerprint, face or phone PIN.", prefs.lockPrivate) {
            prefs.lockPrivate = it
            if (!it) app.privateLocked = false
        }
        choiceRow(p, "Clear browsing data", "History, cookies, saved site data, cache") { clearData() }

        section(p, "Yard")
        choiceRow(p, "Make Yard your default browser", "Links from other apps open in Yard") { makeDefault() }
        val version = runCatching { act.packageManager.getPackageInfo(act.packageName, 0).versionName }.getOrNull() ?: ""
        val engine = runCatching { org.mozilla.geckoview.BuildConfig.MOZ_APP_VERSION }.getOrDefault("")
        choiceRow(p, "Privacy policy", "yardbrowser.com/privacy") { act.closePanel(); act.newTab(false, true, url = "https://yardbrowser.com/privacy") }
        choiceRow(p, "Source code", "Free software under the GPL-3.0 licence") { act.closePanel(); act.newTab(false, true, url = "https://github.com/salonsky/yard-browser") }
        p.list.addView(act.label("Yard Browser $version · Firefox engine $engine", pal, 12f, pal.muted).apply {
            gravity = Gravity.CENTER_HORIZONTAL; setPadding(0, act.dp(24), 0, act.dp(8))
        }, lp(MATCH, WRAP))
        act.showPanel(p.root)
    }

    private fun clearData() {
        val names = arrayOf("History", "Cookies and site sign-ins", "Saved site data", "Cached pictures and files", "Downloads list (files stay)", "Site permissions")
        val checked = booleanArrayOf(true, false, false, true, false, false)
        act.dialog().setTitle("Clear browsing data")
            .setMultiChoiceItems(names, checked) { _, i, on -> checked[i] = on }
            .setPositiveButton("Clear") { _, _ ->
                if (checked[0]) app.history.clear()
                if (checked[4]) app.downloads.clear()
                var flags = 0L
                if (checked[1]) flags = flags or StorageController.ClearFlags.COOKIES or StorageController.ClearFlags.AUTH_SESSIONS
                if (checked[2]) flags = flags or StorageController.ClearFlags.SITE_DATA
                if (checked[3]) flags = flags or StorageController.ClearFlags.ALL_CACHES
                if (checked[5]) flags = flags or StorageController.ClearFlags.PERMISSIONS
                if (flags != 0L) app.runtime.storageController.clearData(flags)
                if (checked[3]) act.cacheDir.resolve("pictures").deleteRecursively()
                act.notify("Cleared")
            }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    private fun makeDefault() {
        if (Build.VERSION.SDK_INT >= 29) {
            val rm = act.getSystemService(RoleManager::class.java)
            if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_BROWSER)) {
                if (rm.isRoleHeld(RoleManager.ROLE_BROWSER)) { act.notify("Yard is already your default browser"); return }
                runCatching { act.startActivityForResult(rm.createRequestRoleIntent(RoleManager.ROLE_BROWSER), 7) }.onSuccess { return }
            }
        }
        runCatching { act.startActivity(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)) }
            .onFailure { runCatching { act.startActivity(Intent(Settings.ACTION_SETTINGS)) } }
    }

    // ---- Yard Shortcuts

    fun shortcuts() {
        val p = page("Shortcuts")
        textAction(p, "New") { editShortcut(null) { shortcuts() } }
        p.list.addView(act.label("Save an instruction once, with examples of how you write. Use it again in one step: Yard opens the AI with everything filled in, using your own account there.", pal, 13f, pal.muted, lines = 0).apply {
            setPadding(act.dp(12), act.dp(4), act.dp(12), act.dp(6))
        })
        val mine = app.shortcuts.all
        if (mine.isNotEmpty()) {
            section(p, "Your shortcuts")
            mine.forEach { sc ->
                p.list.addView(item(R.drawable.ic_send, null, sc.name, ShortcutLib.AI_NAMES[ShortcutLib.AIS.indexOf(sc.ai).coerceAtLeast(0)], {
                    act.dialog().setTitle(sc.name).setItems(arrayOf("Use", "Edit", "Delete")) { _, i ->
                        when (i) {
                            0 -> useShortcut(sc)
                            1 -> editShortcut(sc) { shortcuts() }
                            else -> { app.shortcuts.remove(sc.id); shortcuts(); act.notify("Deleted ${sc.name}", "Undo") { app.shortcuts.put(sc); shortcuts() } }
                        }
                    }.show()
                }))
            }
            p.list.addView(act.label("In the address bar, type a shortcut's name and your text, or / to see them all.", pal, 12f, pal.muted, lines = 0).apply {
                setPadding(act.dp(12), act.dp(10), act.dp(12), 0)
            })
        }
        val left = ShortcutLib.starters.filter { !app.shortcuts.has(it.name) }
        if (left.isNotEmpty()) {
            section(p, "Ready-made, tap to add")
            left.forEach { st ->
                p.list.addView(item(R.drawable.ic_plus, null, st.name, st.instruction.take(80) + "…", {
                    editShortcut(st.copy(id = ShortcutLib.make(st.name, st.instruction, "", st.ai)!!.id), isNew = true) { shortcuts() }
                }))
            }
        }
        section(p, "Make one with AI")
        p.list.addView(item(R.drawable.ic_spark, null, "Help me write a shortcut", "Opens Claude to help you word it, then paste it here", {
            act.closePanel()
            act.newTab(app.current?.private == true, true, url = "https://claude.ai/new?q=" + java.net.URLEncoder.encode(HELP, "UTF-8").replace("+", "%20"))
        }))
        act.showPanel(p.root)
    }

    private val HELP = listOf(
        "Help me make a \"Yard Shortcut\": a saved instruction that my browser sends to an AI with some text I give it.",
        "Ask me what I want it to do. Ask me up to 3 short questions if you need to. Then give me:",
        "1. A short name (under 6 words).",
        "2. The instruction, written to the AI, in a few clear sentences.",
        "Keep everything plain and short so I can paste it into Yard.",
    ).joinToString("\n")

    private fun box(hint: String, lines: Int, text: String, max: Int) = EditText(act).apply {
        this.hint = hint; setText(text); textSize = 15f
        setTextColor(pal.text); setHintTextColor(pal.muted)
        if (lines == 1) setSingleLine(true) else { minLines = 2; maxLines = lines; isSingleLine = false
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES }
        filters = arrayOf(android.text.InputFilter.LengthFilter(max))
    }

    /** Make a new shortcut (sc = null), finish adding a ready-made one, or change one. */
    private fun editShortcut(sc: Shortcut?, isNew: Boolean = sc == null, after: () -> Unit) {
        if (isNew && app.shortcuts.full) { act.notify("You have the most shortcuts Yard keeps (${ShortcutLib.maxCount}). Delete one first."); return }
        val name = box("Name, e.g. Reply to a customer", 1, sc?.name ?: "", ShortcutLib.maxName)
        val ins = box("What should the AI do?", 6, sc?.instruction ?: "", ShortcutLib.maxInstruction)
        val ex = box("Examples of how you write (optional): paste 2 or 3 of your own messages", 6, sc?.examples ?: "", ShortcutLib.maxExamples)
        var ai = ShortcutLib.AIS.indexOf(sc?.ai ?: "auto").coerceAtLeast(0)
        val aiRow = act.label("Opens in: ${ShortcutLib.AI_NAMES[ai]}", pal, 14f, pal.accent).apply {
            setPadding(0, act.dp(14), 0, act.dp(6))
        }
        aiRow.setOnClickListener {
            pick("Opens in", ShortcutLib.AI_NAMES, ai) { i -> ai = i; aiRow.text = "Opens in: ${ShortcutLib.AI_NAMES[i]}" }
        }
        val form = act.column(name, ins, ex, aiRow).apply { setPadding(act.dp(20), act.dp(8), act.dp(20), 0) }
        val scroll = ScrollView(act).apply { addView(form) }
        act.dialog().setTitle(if (isNew) "New shortcut" else "Edit shortcut").setView(scroll)
            .setPositiveButton("Save") { _, _ ->
                val made = ShortcutLib.make(name.text.toString(), ins.text.toString(), ex.text.toString(), ShortcutLib.AIS[ai], sc?.id)
                if (made == null) { act.notify("A shortcut needs a name and an instruction."); return@setPositiveButton }
                app.shortcuts.put(made)
                act.notify("Saved ${made.name}")
                after()
            }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    /** Ask for the text (a customer's message, the details …) and open the AI. */
    fun useShortcut(sc: Shortcut) {
        val text = box("Paste or type the text, e.g. the customer's message", 8, "", ShortcutLib.maxInput)
        val e = if (sc.ai == "auto") "the best AI" else YardData.engine(sc.ai).name
        val wrap = act.column(text).apply { setPadding(act.dp(20), act.dp(8), act.dp(20), 0) }
        act.dialog().setTitle(sc.name).setView(wrap)
            .setPositiveButton("Open $e") { _, _ -> act.closePanel(); act.runShortcut(sc, text.text.toString()) }
            .setNegativeButton(android.R.string.cancel, null).show()
        text.requestFocus()
    }
}
