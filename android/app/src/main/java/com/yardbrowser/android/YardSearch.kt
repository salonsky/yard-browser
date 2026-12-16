package com.yardbrowser.android

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView

/**
 * Yard Search on Android: one place for addresses, web search, your open
 * tabs, bookmarks and history, instant sums, actions for the page you're on,
 * and Ask Yard. Local matches show at once; the search engine's suggestions
 * follow a moment later and never hold up opening a page.
 */
class YardSearch(private val act: MainActivity, prefill: String, private var filter: String) {
    private val pal = act.pal
    private val app = act.app
    private val tab = app.current
    private val private = tab?.private == true
    private val handler = Handler(Looper.getMainLooper())
    private var seq = 0
    private var firstAction: (() -> Unit)? = null
    /** Where the search engine's suggestions go: always the last thing in the list, so nothing jumps when they arrive. */
    private var suggestBox: LinearLayout? = null
    /** The last suggestions, shown at once while new ones load (only those that still fit what's typed). */
    private var lastSuggest: Pair<String, List<String>>? = null
    private val chipRow = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL }
    private val list = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
    private val input = EditText(act)
    val root: View

    private val filters = if (private) listOf("Web", "Tabs") else listOf("All", "Web", "Ask Yard", "Tabs", "History", "Saved")

    init {
        if (filter !in filters) filter = filters.first()
        val close = act.iconButton(R.drawable.ic_close, pal, "Close search", pal.muted) { act.closePanel() }
        val head = act.row(
            act.brandmark(pal, 34, 11).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(10) },
            act.column(
                act.eyebrow(if (private) "Private search" else "Yard", pal.accent),
                act.label("Yard Search", pal, 19f, pal.text, bold = true),
            ).apply { layoutParams = lp(0, WRAP, 1f) },
            close,
        )
        head.setPadding(act.dp(18), act.dp(10), act.dp(8), act.dp(10))

        input.apply {
            setText(prefill)
            setSelectAllOnFocus(true)
            hint = if (private) "Search privately or type an address" else "Search, ask or type an address"
            background = null
            setSingleLine(true)
            textSize = 16f
            setTextColor(pal.text); setHintTextColor(pal.faint)
            imeOptions = EditorInfo.IME_ACTION_GO or EditorInfo.IME_FLAG_NO_EXTRACT_UI
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            layoutParams = lp(0, act.dp(48), 1f)
            contentDescription = "Search, ask or type an address"
            setOnEditorActionListener { _, action, ev ->
                if (action == EditorInfo.IME_ACTION_GO || (ev?.keyCode == KeyEvent.KEYCODE_ENTER && ev.action == KeyEvent.ACTION_DOWN)) { go(); true } else false
            }
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun afterTextChanged(s: Editable?) { draw() }
            })
        }
        val send = act.iconButton(R.drawable.ic_send, pal, "Go", pal.onPrimary) { go() }.apply {
            background = round(pal.primary, act.dp(20).toFloat())
            layoutParams = lp(act.dp(40), act.dp(40))
            setPadding(act.dp(9), act.dp(9), act.dp(9), act.dp(9))
        }
        val box = act.row(
            act.icon(R.drawable.ic_search, pal, pal.accent, 20).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(10) },
            input, send,
        ).apply {
            setPadding(act.dp(14), 0, act.dp(5), 0)
            background = round(pal.surface, act.dp(18).toFloat(), act.dp(1.5), pal.accent)
        }
        val chips = HorizontalScrollView(act).apply { isHorizontalScrollBarEnabled = false; addView(chipRow); clipToPadding = false; setPadding(act.dp(18), 0, act.dp(18), 0) }
        val scroll = ScrollView(act).apply { addView(list); isFillViewport = true }
        list.setPadding(act.dp(12), 0, act.dp(12), act.dp(24))
        root = LinearLayout(act).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(pal.bg)
            isClickable = true
            addView(head, lp(MATCH, WRAP))
            addView(box, lp(MATCH, act.dp(54)).apply { setMargins(act.dp(16), 0, act.dp(16), 0) })
            addView(chips, lp(MATCH, WRAP).apply { topMargin = act.dp(14); bottomMargin = act.dp(6) })
            addView(scroll, lp(MATCH, 0, 1f))
        }
        drawChips()
        draw()
    }

    fun focus() {
        input.requestFocus()
        input.selectAll()
        handler.postDelayed({
            (act.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).showSoftInput(input, InputMethodManager.SHOW_IMPLICIT)
        }, 80)
    }

    private fun drawChips() {
        chipRow.removeAllViews()
        filters.forEach { f ->
            chipRow.addView(act.pill(f, pal, f == filter) { filter = f; drawChips(); draw() }, lp(WRAP, WRAP).apply { marginEnd = act.dp(6) })
        }
    }

    // ---- what the typed words are

    private fun query() = input.text.toString().trim()
    private fun looksLikeQuestion(q: String) =
        Regex("^(why|what|how|when|who|where|which|explain|compare|summari[sz]e|should|can|is|are|does|do)\\b", RegexOption.IGNORE_CASE).containsMatchIn(q) ||
            q.endsWith("?") || q.split(Regex("\\s+")).size >= 6
    private fun engine() = YardData.engine(app.prefs.engine)
    private fun askEngine() = YardData.engine(app.prefs.askEngine)
    /** The name shown for Ask Yard: with Auto, the site picked for this question and why. */
    private fun askName(q: String): String {
        val e = askEngine()
        if (!e.auto) return e.name
        val p = YardData.smartPick(q)
        return "${YardData.engine(p.engineId).name} (${p.reason})"
    }
    private fun country() = YardData.country(app.prefs.country)

    // ---- actions

    private fun done() { act.hideKeyboardFrom(input); act.closePanel() }
    private fun openUrl(url: String) { done(); act.open(url) }
    private fun web(q: String) { openUrl(YardData.searchUrl(q, app.prefs.engine, country())) }
    private fun ask(q: String) { done(); act.open(YardData.searchUrl(q, app.prefs.askEngine, country(), false), q.trim()) }

    /** Enter / Go does what the first row says. */
    private fun go() {
        val q = query()
        if (q.isEmpty()) return
        val a = firstAction
        if (a != null) a() else web(q)
    }

    // ---- drawing the results

    private fun heading(text: String) {
        list.addView(act.label(text.uppercase(), pal, 11f, pal.muted, bold = true).apply {
            letterSpacing = 0.12f; setPadding(act.dp(8), act.dp(16), 0, act.dp(6))
        })
    }

    private fun row(icon: Int, title: String, sub: String?, trail: Int? = R.drawable.ic_arrow, tint: Int = pal.accent, into: LinearLayout = list, onClick: () -> Unit) {
        val first = firstAction == null && into === list
        if (first) firstAction = onClick
        val ri = act.icon(icon, pal, tint, 20).apply {
            background = round(pal.surface, act.dp(11).toFloat(), act.dp(1), pal.line)
            setPadding(act.dp(8), act.dp(8), act.dp(8), act.dp(8))
            layoutParams = lp(act.dp(38), act.dp(38)).apply { marginEnd = act.dp(12) }
        }
        val texts = act.column(act.label(title, pal, 15f, pal.text, lines = 2)).apply { layoutParams = lp(0, WRAP, 1f) }
        if (!sub.isNullOrBlank()) texts.addView(act.label(sub, pal, 12f, pal.muted))
        val r = act.row(ri, texts)
        if (trail != null) r.addView(act.icon(trail, pal, pal.faint, 16))
        r.minimumHeight = act.dp(58)
        r.setPadding(act.dp(8), act.dp(8), act.dp(10), act.dp(8))
        // The row Enter would open is gently highlighted.
        r.background = ripple(act, pal, if (first && query().isNotEmpty()) round(pal.soft, act.dp(14).toFloat()) else null, act.dp(14).toFloat())
        r.contentDescription = listOfNotNull(title, sub).joinToString(", ")
        r.setOnClickListener { onClick() }
        into.addView(r)
    }

    private fun hint(text: String) {
        list.addView(act.row(
            act.icon(R.drawable.ic_shield, pal, pal.muted, 15).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(8) },
            act.label(text, pal, 12f, pal.muted, lines = 0).apply { layoutParams = lp(0, WRAP, 1f) },
        ).apply { setPadding(act.dp(8), act.dp(16), act.dp(8), act.dp(8)) })
    }

    private fun answerCard(result: String, expr: String) {
        val copy = act.label("Copy", pal, 13f, pal.accent, bold = true).apply {
            setPadding(act.dp(14), act.dp(8), act.dp(14), act.dp(8))
            background = ripple(act, pal, round(pal.soft, act.dp(10).toFloat()), act.dp(10).toFloat())
            setOnClickListener { act.copy(result.replace(",", "")); act.notify("Copied $result") }
        }
        val card = act.column(
            act.eyebrow("✧  Yard answer", pal.accent),
            act.label(result, pal, 30f, pal.text).apply { setPadding(0, act.dp(8), 0, act.dp(2)); setTextIsSelectable(true) },
            act.label(expr, pal, 13f, pal.muted),
            act.row(copy).apply { setPadding(0, act.dp(12), 0, 0) },
        )
        card.setPadding(act.dp(18), act.dp(16), act.dp(18), act.dp(16))
        card.background = round(pal.surface, act.dp(22).toFloat(), act.dp(1), pal.line)
        card.contentDescription = "$expr equals $result"
        list.addView(card, lp(MATCH, WRAP).apply { setMargins(act.dp(4), act.dp(8), act.dp(4), act.dp(4)) })
    }

    private fun draw() {
        list.removeAllViews()
        firstAction = null
        suggestBox = null
        val mySeq = ++seq
        val q = query()
        if (q.isEmpty()) { drawEmpty(); return }

        val url = YardData.resolveInput(q, app.prefs.engine, country()) ?: ""
        val isAddress = url.isNotEmpty() && !url.startsWith(engine().url + "?")
        val sum = Calc.evaluate(q)
        val question = looksLikeQuestion(q)
        val ql = q.lowercase()

        val tabs = app.tabs.filter { it.private == private && it !== tab && !it.home && (it.title.contains(q, true) || it.url.contains(q, true)) }
        val marks = if (private) emptyList() else app.bookmarks.search(q, 6)
        val visits = if (private) emptyList() else app.history.search(q, 8).filter { v -> marks.none { it.url == v.url } }

        when (filter) {
            "Tabs" -> {
                val all = if (tabs.isEmpty() && q.isEmpty()) app.tabs.filter { it.private == private } else tabs
                if (all.isEmpty()) hint("No open tabs match “$q”.")
                all.forEach { t -> row(R.drawable.ic_tabs, t.title.ifBlank { prettyUrl(t.url) }, "Switch to this tab · " + prettyUrl(t.url)) { done(); act.select(t) } }
                return
            }
            "History" -> {
                if (visits.isEmpty()) hint("Nothing in your history matches “$q”.")
                visits.forEach { v -> row(R.drawable.ic_history, v.title.ifBlank { prettyUrl(v.url) }, prettyUrl(v.url) + " · " + ago(v.at)) { openUrl(v.url) } }
                return
            }
            "Saved" -> {
                if (marks.isEmpty()) hint("No bookmarks match “$q”.")
                marks.forEach { m -> row(R.drawable.ic_bookmark, m.title, prettyUrl(m.url)) { openUrl(m.url) } }
                return
            }
            "Ask Yard" -> {
                row(R.drawable.ic_spark, q, "Ask Yard · ${askName(q)}") { ask(q) }
                hint(if (askEngine().auto) "Auto picks Claude, ChatGPT or Perplexity for each question and opens it with your question. Change it in Settings › Search." else "Ask Yard opens ${askEngine().name}, which reads the question you type. Change it in Settings › Search.")
                suggestionsLater(mySeq, q, asQuestions = true)
                return
            }
            "Web" -> {
                if (isAddress) row(R.drawable.ic_globe, prettyUrl(url), "Open this site") { openUrl(url) }
                row(R.drawable.ic_search, q, "Search with ${engine().name}") { web(q) }
                if (private) hint("Private: nothing you type here is kept, and search suggestions are off.")
                else suggestionsLater(mySeq, q, asQuestions = false)
                return
            }
        }

        // All: the most likely thing first.
        // Yard Shortcuts: "reply to a customer thanks for coming", or "/" to list them.
        val scs = ShortcutLib.match(q, app.shortcuts.all)
        if (scs.isNotEmpty()) {
            heading("Yard Shortcuts")
            scs.take(if (q.startsWith("/")) 20 else 4).forEach { (sc, text) ->
                val site = if (sc.ai == "auto") "Auto" else YardData.engine(sc.ai).name
                if (text != null && text.isNotBlank()) row(R.drawable.ic_send, sc.name, "Use with “${text.take(40)}” · $site") { done(); act.runShortcut(sc, text) }
                else row(R.drawable.ic_send, sc.name, "Shortcut · $site") { done(); Panels(act).useShortcut(sc) }
            }
            if (q.startsWith("/")) return
        } else if (q == "/") {
            row(R.drawable.ic_send, "Yard Shortcuts", "You have none yet. Tap to add one.") { done(); Panels(act).shortcuts() }
            return
        }
        if (sum != null) answerCard(Calc.format(sum), q)
        if (isAddress) row(R.drawable.ic_globe, prettyUrl(url), "Open this site") { openUrl(url) }
        else knownSite(ql)?.let { (site, name) -> row(R.drawable.ic_globe, site, "Open $name") { openUrl("https://$site/") } }

        val top = (tabs.map { Triple(it.url, it.title, "tab") } + marks.map { Triple(it.url, it.title, "saved") } + visits.map { Triple(it.url, it.title, "history") })
            .firstOrNull { (u, t, _) ->
                val h = hostOf(u).removePrefix("www.").removePrefix("m.")
                h.startsWith(ql) || t.lowercase().startsWith(ql)
            }
        if (top != null && !isAddress) {
            heading("Top match")
            val (u, t, kind) = top
            val tabMatch = tabs.firstOrNull { it.url == u }
            when (kind) {
                "tab" -> row(R.drawable.ic_tabs, t.ifBlank { prettyUrl(u) }, "Switch to this tab · " + prettyUrl(u)) { done(); tabMatch?.let { act.select(it) } }
                "saved" -> row(R.drawable.ic_bookmark, t.ifBlank { prettyUrl(u) }, "Bookmark · " + prettyUrl(u)) { openUrl(u) }
                else -> row(R.drawable.ic_history, t.ifBlank { prettyUrl(u) }, prettyUrl(u)) { openUrl(u) }
            }
        }

        val askRow = { withHeading: Boolean ->
            if (withHeading) heading("Ask Yard")
            row(R.drawable.ic_spark, q, "Ask Yard · ${askName(q)}") { ask(q) }
        }
        if (question && !private && sum == null) askRow(true)

        val otherTabs = tabs.filter { it.url != top?.first }.take(2)
        if (otherTabs.isNotEmpty()) {
            heading("Open tabs")
            otherTabs.forEach { t -> row(R.drawable.ic_tabs, t.title.ifBlank { prettyUrl(t.url) }, "Switch to this tab") { done(); act.select(t) } }
        }
        val otherMarks = marks.filter { it.url != top?.first }.take(3)
        if (otherMarks.isNotEmpty()) {
            heading("Bookmarks")
            otherMarks.forEach { m -> row(R.drawable.ic_bookmark, m.title, prettyUrl(m.url)) { openUrl(m.url) } }
        }
        val otherVisits = visits.filter { it.url != top?.first }.take(3)
        if (otherVisits.isNotEmpty()) {
            heading("History")
            otherVisits.forEach { v -> row(R.drawable.ic_history, v.title.ifBlank { prettyUrl(v.url) }, prettyUrl(v.url)) { openUrl(v.url) } }
        }

        heading("Search the web")
        row(R.drawable.ic_search, q, "Search with ${engine().name}") { web(q) }
        // Ask Yard comes before the suggestions, which load last, so it never moves.
        if (!question && !private && sum == null && q.length > 2) askRow(false)
        if (private) hint("Private: no history or personal suggestions, and nothing you type here is kept.")
        else suggestionsLater(mySeq, q, asQuestions = false)
    }

    /**
     * Well-known sites, so "yout" offers youtube.com even before there's any
     * history: popular sites plus the banks and news of your country.
     */
    private fun knownSite(ql: String): Pair<String, String>? {
        if (ql.length < 2 || ql.contains(' ')) return null
        val c = country()
        val sites = listOf(
            "youtube.com" to "YouTube", "google.com" to "Google", "facebook.com" to "Facebook", "instagram.com" to "Instagram",
            "web.whatsapp.com" to "WhatsApp", "mail.google.com" to "Gmail", "gmail.com" to "Gmail", "tiktok.com" to "TikTok",
            "netflix.com" to "Netflix", "amazon.com" to "Amazon", "wikipedia.org" to "Wikipedia", "x.com" to "X",
            "outlook.com" to "Outlook", "linkedin.com" to "LinkedIn", "chatgpt.com" to "ChatGPT", "claude.ai" to "Claude",
            "perplexity.ai" to "Perplexity", "spotify.com" to "Spotify", "ebay.com" to "eBay", "paypal.com" to "PayPal",
        ) + c.banks.map { hostOf(it.url).removePrefix("www.") to it.name } + c.news.map { hostOf(it.url).removePrefix("www.") to it.name }
        return sites.firstOrNull { (h, n) -> h.startsWith(ql) || h.removePrefix("web.").removePrefix("mail.").startsWith(ql) || n.lowercase().startsWith(ql) }
    }

    /** The search engine's suggestions, added when they arrive (old ones are dropped). */
    private fun suggestionsLater(mySeq: Int, q: String, asQuestions: Boolean) {
        if (q.length < 2) return
        val box = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
        list.addView(box, lp(MATCH, WRAP))
        suggestBox = box
        fun fill(words: List<String>) {
            box.removeAllViews()
            words.filter { !it.equals(q, true) }.take(5).forEach { s ->
                if (asQuestions) row(R.drawable.ic_spark, s, "Ask Yard", into = box) { ask(s) }
                else row(R.drawable.ic_search, s, null, R.drawable.ic_arrow, pal.muted, into = box) { web(s) }
            }
        }
        // Keep last time's suggestions that still fit, so the list doesn't empty and refill on every letter.
        lastSuggest?.let { (oldQ, old) -> if (q.startsWith(oldQ, true)) fill(old.filter { it.startsWith(q, true) }) }
        handler.postDelayed({
            if (mySeq != seq) return@postDelayed
            val e = engine()
            Io.bg.execute {
                val got = Net.suggestions(e, q)
                Net.ui {
                    if (mySeq != seq || !root.isAttachedToWindow || suggestBox !== box) return@ui
                    if (got.isNotEmpty()) lastSuggest = q to got
                    fill(got)
                }
            }
        }, 150)
    }

    private fun drawEmpty() {
        val t = tab
        if (filter == "Tabs") {
            app.tabs.filter { it.private == private }.forEach { x ->
                row(R.drawable.ic_tabs, if (x.home) "Start page" else x.title.ifBlank { prettyUrl(x.url) }, if (x === t) "This tab" else prettyUrl(x.url)) { done(); act.select(x) }
            }
            return
        }
        if (filter == "History") {
            if (app.history.all.isEmpty()) hint("Pages you visit show here. Private tabs are never kept.")
            app.history.all.take(30).forEach { v -> row(R.drawable.ic_history, v.title.ifBlank { prettyUrl(v.url) }, prettyUrl(v.url) + " · " + ago(v.at)) { openUrl(v.url) } }
            return
        }
        if (filter == "Saved") {
            if (app.bookmarks.all.isEmpty()) hint("No bookmarks yet. On any page, open More and tap Bookmark.")
            app.bookmarks.all.take(50).forEach { m -> row(R.drawable.ic_bookmark, m.title, prettyUrl(m.url)) { openUrl(m.url) } }
            return
        }
        if (filter == "Ask Yard") {
            hint(if (askEngine().auto) "Type a question. Ask Yard picks the best of Claude, ChatGPT and Perplexity for it." else "Type a question. Ask Yard opens ${askEngine().name} for an answer with sources.")
            return
        }
        // Actions for the page you're on.
        if (t != null && !t.home && t.url.startsWith("http")) {
            heading("This page")
            row(R.drawable.ic_find, "Find in page", null, null) { done(); act.openFind() }
            row(R.drawable.ic_share, "Share", prettyUrl(t.url), null) { done(); act.share(t.title, t.url) }
            row(R.drawable.ic_copy, "Copy link", null, null) { act.copy(t.url); done(); act.notify("Link copied") }
            val marked = app.bookmarks.has(t.url)
            row(R.drawable.ic_star, if (marked) "Remove bookmark" else "Bookmark this page", null, null) {
                done(); act.notify(if (app.bookmarks.toggle(t.url, t.title)) "Bookmarked" else "Bookmark removed")
            }
            row(R.drawable.ic_desktop, if (t.desktop) "Mobile site" else "Desktop site", null, null) { done(); act.toggleDesktop(t) }
        }
        if (private) {
            hint("Private search: no history or personal suggestions. Type an address or search the web.")
            return
        }
        heading("Start anywhere")
        row(R.drawable.ic_spark, "Ask a question", "Get an answer with sources", R.drawable.ic_chevron) { filter = "Ask Yard"; drawChips(); draw(); focus() }
        row(R.drawable.ic_history, "Find a page you visited", "Search your history", R.drawable.ic_chevron) { filter = "History"; drawChips(); draw(); focus() }
        row(R.drawable.ic_tabs, "Find an open tab", "Switch without starting over", R.drawable.ic_chevron) { filter = "Tabs"; drawChips(); draw() }
        val recent = app.history.all.take(4)
        if (recent.isNotEmpty()) {
            heading("Recent")
            recent.forEach { v -> row(R.drawable.ic_history, v.title.ifBlank { prettyUrl(v.url) }, prettyUrl(v.url)) { openUrl(v.url) } }
        }
        heading("Try a quick sum")
        row(R.drawable.ic_calc, "15% of 4,500", "Answers instantly, no internet needed", null) { input.setText("15% of 4500"); input.setSelection(input.text.length) }
        firstAction = null
    }
}
