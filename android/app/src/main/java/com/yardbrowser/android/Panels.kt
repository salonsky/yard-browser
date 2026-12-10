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

    private class Page(val root: LinearLayout, val list: LinearLayout, val actions: LinearLayout)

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
        return Page(root, list, actions)
    }

    private fun textAction(p: Page, text: String, color: Int = pal.gold, on: () -> Unit) {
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
            gravity = Gravity.CENTER; setTextColor(pal.gold); textSize = 15f
            background = round(pal.surface2, act.dp(12).toFloat())
            layoutParams = lp(act.dp(38), act.dp(38)).apply { marginEnd = act.dp(14) }
        } else act.icon(icon ?: R.drawable.ic_globe, pal, pal.muted, 22).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(14) }
        val texts = act.column(act.label(title, pal, 15f)).apply { layoutParams = lp(0, WRAP, 1f) }
        if (!sub.isNullOrBlank()) texts.addView(act.label(sub, pal, 12f, pal.faint))
        val r = act.row(lead, texts)
        if (onRemove != null) r.addView(act.iconButton(R.drawable.ic_close, pal, "Remove", pal.faint) { onRemove() })
        r.setPadding(act.dp(12), act.dp(10), act.dp(4), act.dp(10))
        r.background = ripple(act, pal)
        r.setOnClickListener { onClick() }
        return r
    }

    private fun search(p: Page, hint: String, on: (String) -> Unit): EditText {
        val f = EditText(act).apply {
            this.hint = hint; setSingleLine(true); textSize = 15f
            setTextColor(pal.text); setHintTextColor(pal.faint)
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

    fun tabs(showPrivate: Boolean = app.current?.private == true) {
        val p = page(if (showPrivate) "Private tabs" else "Tabs")
        textAction(p, if (showPrivate) "Tabs" else "Private") { tabs(!showPrivate) }
        p.actions.addView(act.iconButton(R.drawable.ic_plus, pal, "New tab", pal.gold) { act.closePanel(); act.newTab(showPrivate, true) })
        val list = app.tabs.filter { it.private == showPrivate }
        if (list.isEmpty()) empty(p, if (showPrivate) "No private tabs open. Tap + to open one." else "No tabs open.")
        val grid = GridLayout(act).apply { columnCount = 2 }
        val w = (act.resources.displayMetrics.widthPixels - act.dp(24)) / 2
        list.forEach { t -> grid.addView(tabCard(t, w)) }
        p.list.addView(grid)
        if (list.size > 1) p.list.addView(act.label(if (showPrivate) "Close all private tabs" else "Close all tabs", pal, 14f, pal.danger).apply {
            gravity = Gravity.CENTER_HORIZONTAL; setPadding(0, act.dp(18), 0, act.dp(18))
            setOnClickListener {
                act.dialog().setTitle("Close ${list.size} tabs?")
                    .setPositiveButton("Close all") { _, _ -> list.forEach { act.closeTab(it) }; act.closePanel() }
                    .setNegativeButton(android.R.string.cancel, null).show()
            }
        }, lp(MATCH, WRAP))
        act.showPanel(p.root)
    }

    private fun tabCard(t: Tab, w: Int): View {
        val cur = t === app.current
        val thumbH = act.dp(150)
        val thumb = FrameLayout(act).apply {
            background = round(pal.surface2, act.dp(14).toFloat()); clipToOutline = true
        }
        val bmp = t.thumb
        if (!t.home && bmp != null) thumb.addView(ImageView(act).apply { setImageBitmap(bmp); scaleType = ImageView.ScaleType.CENTER_CROP }, flp(MATCH, MATCH))
        else thumb.addView(ImageView(act).apply {
            setImageResource(if (t.private) R.drawable.ic_private else R.drawable.ic_yorb)
            imageTintList = android.content.res.ColorStateList.valueOf(if (t.private) pal.privateTint else pal.gold)
        }, flp(act.dp(40), act.dp(40), Gravity.CENTER))
        val title = act.label(if (t.home) (if (t.private) "Private start page" else "Start page") else t.title.ifBlank { prettyUrl(t.url) }, pal, 13f, pal.text).apply {
            layoutParams = lp(0, WRAP, 1f)
        }
        val close = act.iconButton(R.drawable.ic_close, pal, "Close tab", pal.muted) {
            act.closeTab(t)
            act.closePanel()
            if (app.tabs.any { it.private == t.private }) tabs(t.private) else tabs(false)
        }.apply { layoutParams = lp(act.dp(36), act.dp(36)); setPadding(act.dp(8), act.dp(8), act.dp(8), act.dp(8)) }
        val card = act.column(act.row(title, close).apply { setPadding(act.dp(10), 0, 0, 0) }, thumb)
        thumb.layoutParams = lp(MATCH, thumbH)
        card.setPadding(act.dp(6), act.dp(2), act.dp(6), act.dp(6))
        card.background = ripple(act, pal, round(pal.surface, act.dp(18).toFloat(), act.dp(if (cur) 2 else 1), if (cur) pal.gold else pal.line), act.dp(18).toFloat())
        card.layoutParams = GridLayout.LayoutParams().apply { width = w - act.dp(8); setMargins(act.dp(4), act.dp(4), act.dp(4), act.dp(4)) }
        card.contentDescription = title.text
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
                    p.list.addView(act.label(d.uppercase(), pal, 12f, pal.faint, bold = true).apply {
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
                app.downloads.remove(d.uri); act.closePanel(); downloads()
            })
        }
        p.list.addView(act.label("Open the Downloads folder", pal, 14f, pal.gold).apply {
            gravity = Gravity.CENTER_HORIZONTAL; setPadding(0, act.dp(20), 0, act.dp(20))
            setOnClickListener { runCatching { act.startActivity(Intent(android.app.DownloadManager.ACTION_VIEW_DOWNLOADS)) } }
        }, lp(MATCH, WRAP))
        act.showPanel(p.root)
    }

    // ---- settings

    private fun section(p: Page, title: String) {
        p.list.addView(act.label(title.uppercase(), pal, 12f, pal.faint, bold = true).apply {
            letterSpacing = 0.12f; setPadding(act.dp(12), act.dp(22), 0, act.dp(8))
        })
    }

    private fun choiceRow(p: Page, title: String, value: String, onClick: () -> Unit) {
        val texts = act.column(act.label(title, pal, 15f), act.label(value, pal, 13f, pal.gold)).apply { layoutParams = lp(0, WRAP, 1f) }
        p.list.addView(act.row(texts, act.icon(R.drawable.ic_chevron, pal, pal.faint, 18)).apply {
            setPadding(act.dp(14), act.dp(12), act.dp(14), act.dp(12))
            background = ripple(act, pal)
            setOnClickListener { onClick() }
        })
    }

    @Suppress("DEPRECATION")
    private fun toggleRow(p: Page, title: String, sub: String?, value: Boolean, onChange: (Boolean) -> Unit) {
        val texts = act.column(act.label(title, pal, 15f)).apply { layoutParams = lp(0, WRAP, 1f) }
        if (sub != null) texts.addView(act.label(sub, pal, 12f, pal.faint, lines = 0))
        val sw = Switch(act).apply {
            isChecked = value
            thumbTintList = android.content.res.ColorStateList(arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()), intArrayOf(pal.gold, pal.muted))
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
            val list = YardData.engines
            pick("Search with", list.map { if (it.ai) "${it.name} (AI answers)" else it.name }, list.indexOfFirst { it.id == prefs.engine }) { i ->
                prefs.engine = list[i].id; act.closePanel(); settings()
            }
        }

        section(p, "Look")
        val themes = listOf("system" to "Same as phone", "dark" to "Dark", "light" to "Light")
        choiceRow(p, "Theme", themes.first { it.first == prefs.theme }.second) {
            pick("Theme", themes.map { it.second }, themes.indexOfFirst { it.first == prefs.theme }) { i ->
                prefs.theme = themes[i].first; act.closePanel(); act.settingsChanged(true)
            }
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
        choiceRow(p, "Clear browsing data", "History, cookies, saved site data, cache") { clearData() }

        section(p, "Yard")
        choiceRow(p, "Make Yard your default browser", "Links from other apps open in Yard") { makeDefault() }
        val version = runCatching { act.packageManager.getPackageInfo(act.packageName, 0).versionName }.getOrNull() ?: ""
        val engine = runCatching { org.mozilla.geckoview.BuildConfig.MOZ_APP_VERSION }.getOrDefault("")
        choiceRow(p, "Privacy policy", "yardbrowser.com/privacy") { act.closePanel(); act.newTab(false, true, url = "https://yardbrowser.com/privacy") }
        choiceRow(p, "Source code", "Free software under the GPL-3.0 licence") { act.closePanel(); act.newTab(false, true, url = "https://github.com/salonsky/yard-browser") }
        p.list.addView(act.label("Yard Browser $version · Firefox engine $engine", pal, 12f, pal.faint).apply {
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
}
