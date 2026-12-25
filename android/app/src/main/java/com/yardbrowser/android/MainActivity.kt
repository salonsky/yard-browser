package com.yardbrowser.android

import android.app.AlertDialog
import android.app.DownloadManager
import android.app.SearchManager
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.Bitmap
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.MimeTypeMap
import android.webkit.URLUtil
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.mozilla.geckoview.AllowOrDeny
import org.mozilla.geckoview.BasicSelectionActionDelegate
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.GeckoSession.ContentDelegate
import org.mozilla.geckoview.GeckoSession.HistoryDelegate
import org.mozilla.geckoview.GeckoSession.NavigationDelegate
import org.mozilla.geckoview.GeckoSession.PermissionDelegate
import org.mozilla.geckoview.GeckoSession.ProgressDelegate
import org.mozilla.geckoview.GeckoSessionSettings
import org.mozilla.geckoview.GeckoView
import org.mozilla.geckoview.WebRequestError
import org.mozilla.geckoview.WebResponse
import java.net.URLEncoder

class MainActivity : androidx.fragment.app.FragmentActivity() {
    val app: YardApp get() = YardApp.app
    lateinit var pal: Palette; private set

    private val handler = Handler(Looper.getMainLooper())
    private lateinit var root: FrameLayout
    private lateinit var main: LinearLayout
    private lateinit var topBar: LinearLayout
    private lateinit var capsule: LinearLayout
    private lateinit var leadIcon: ImageView
    private lateinit var address: TextView
    private lateinit var trailBtn: ImageView
    private lateinit var progress: View
    private lateinit var content: FrameLayout
    lateinit var gecko: YardGeckoView; private set
    private lateinit var area: FrameLayout
    private lateinit var pullChip: ImageView
    private var pullArmed = false
    private lateinit var bottomBar: SwipeBar
    private lateinit var backBtn: View
    private lateinit var tabsBtn: TextView
    private lateinit var findBar: LinearLayout
    private lateinit var findText: EditText
    private lateinit var findCount: TextView
    private lateinit var notice: LinearLayout
    private var startPage: StartPage? = null
    private var privateStart: StartPage? = null
    private var panel: View? = null
    private var fullScreen = false

    // Scrolling down a page tucks the address bar away and makes the Yard bar
    // smaller, so the page gets more room. Scrolling up brings them back.
    private var barsSmall = false
    /** How far the address bar has slid up (0 = fully shown, -topH = hidden). */
    private var barOffset = 0f
    private var barAnim: android.animation.ValueAnimator? = null
    private val topH get() = dp(64)
    /** Called when the tabs screen should show a fresh picture of this tab. */
    var thumbReady: (() -> Unit)? = null
    private var lastScrollY = 0
    private var scrollRun = 0
    private var scrollQuietUntil = 0L
    private var touchLastY = 0f
    private val barLabels = mutableListOf<View>()
    private lateinit var yMark: ImageView
    private val prompts by lazy { Prompts(this) }

    // ---- launching

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        app.start()
        pal = Palette.of(this, app.prefs.theme, app.current?.private == true)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        buildUi()
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { goBackSomewhere() }
        })
        app.runtime // start the engine
        // Tabs already open (the screen was rebuilt) get this screen's helpers.
        app.tabs.forEach { attach(it) }
        if (!app.restored) {
            app.restored = true
            restoreTabs()
        }
        if (app.tabs.isEmpty()) newTab(private = false, select = true)
        else select(app.current ?: app.tabs.last())
        if (savedInstanceState == null) handleIntent(intent)
        if (!app.prefs.welcomed) handler.postDelayed({ welcome() }, 600)
    }

    /** "Same as phone" follows the phone switching between light and dark. */
    override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
        super.onConfigurationChanged(newConfig)
        if (app.prefs.theme == "system" && Palette.isDark(this, "system") != pal.dark) recreate()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    override fun onStop() {
        super.onStop()
        // Leaving Yard locks the private tabs.
        if (!isChangingConfigurations) lockPrivateNow()
    }

    override fun onStart() {
        super.onStart()
        if (app.privateLocked && app.current?.private == true) {
            showLockCover()
            app.current?.let { t -> unlockPrivate { select(t) } }
        }
    }

    override fun onPause() {
        super.onPause()
        app.saveTabs()
    }

    override fun onResume() {
        super.onResume()
        if (app.current?.home == true) currentStart()?.refresh()
    }

    override fun onDestroy() {
        gecko.releaseSession()
        super.onDestroy()
    }

    /** Links from other apps, searches and shared text. */
    private fun handleIntent(i: Intent?) {
        i ?: return
        when (i.action) {
            Intent.ACTION_VIEW -> i.dataString?.takeIf { it.startsWith("http://") || it.startsWith("https://") }?.let { url ->
                val t = newTab(private = false, select = true, url = url)
                t.parent = FROM_APP
            }
            Intent.ACTION_WEB_SEARCH -> i.getStringExtra(SearchManager.QUERY)?.let { q -> newTab(false, true, url = resolve(q)) }
            Intent.ACTION_SEND -> i.getStringExtra(Intent.EXTRA_TEXT)?.let { text ->
                val link = Regex("https?://\\S+").find(text)?.value
                newTab(false, true, url = link ?: resolve(text))
            }
        }
    }

    private fun restoreTabs() {
        val (saved, cur) = app.savedTabs()
        saved.forEach { s ->
            val t = app.makeTab(false, app.newSession(false, s.desktop))
            t.url = s.url; t.title = s.title; t.home = s.home || s.url.isBlank(); t.desktop = s.desktop
            app.tabs.add(t)
            attach(t)
            t.session.open(app.runtime)
            val state = s.state?.let { runCatching { GeckoSession.SessionState.fromString(it) }.getOrNull() }
            if (state != null) t.session.restoreState(state) else if (!t.home && s.url.startsWith("http")) t.session.loadUri(s.url)
        }
        app.current = app.tabs.filter { !it.private }.getOrNull(cur) ?: app.tabs.lastOrNull()
    }

    // ---- building the screen

    private fun buildUi() {
        barLabels.clear(); barsSmall = false
        barAnim?.cancel(); barAnim = null
        root = FrameLayout(this).apply { setBackgroundColor(pal.bg) }
        main = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

        // The address: a button that opens Yard Search.
        leadIcon = icon(R.drawable.ic_search, pal, pal.accent, 18).apply {
            (layoutParams as LinearLayout.LayoutParams).apply { marginStart = dp(14); marginEnd = dp(10) }
            setOnClickListener { showSiteInfo() }
        }
        address = TextView(this).apply {
            textSize = 14f
            setTextColor(pal.text); setHintTextColor(pal.muted)
            hint = "Search or type an address"
            isSingleLine = true
            ellipsize = android.text.TextUtils.TruncateAt.END
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = lp(0, MATCH, 1f)
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        trailBtn = iconButton(R.drawable.ic_reload, pal, "Reload", pal.muted) { onTrailButton() }.apply {
            layoutParams = lp(dp(44), dp(44))
        }
        capsule = row(leadIcon, address, trailBtn).apply {
            background = ripple(this@MainActivity, pal, round(pal.surface, dp(16).toFloat(), dp(1), pal.line), dp(16).toFloat())
            elevation = dp(1).toFloat()
            layoutParams = lp(0, dp(48), 1f)
            contentDescription = "Search or type an address"
            setOnClickListener { openSearch(app.current?.takeIf { !it.home }?.url ?: "") }
        }
        topBar = row(capsule).apply {
            setPadding(dp(14), dp(8), dp(14), dp(8))
            setBackgroundColor(pal.bg)
        }
        // The address bar sits over the top of the page area and slides away
        // while you read, so the page itself never moves or resizes.
        area = FrameLayout(this)

        // Page area: the page sits on a rounded card, like the desktop app.
        // Watches the finger on the page (without taking it), so the bars make room
        // even on sites that scroll a box inside the page rather than the page itself.
        content = object : FrameLayout(this) {
            override fun dispatchTouchEvent(e: android.view.MotionEvent): Boolean { pageTouched(e); return super.dispatchTouchEvent(e) }
        }.apply { clipToOutline = true }
        gecko = YardGeckoView(this).apply { onPull = { d, released -> pulled(d, released) } }
        content.addView(gecko, flp(MATCH, MATCH))
        progress = View(this).apply { setBackgroundColor(pal.accent); visibility = View.GONE }
        content.addView(progress, flp(0, dp(2), Gravity.TOP or Gravity.START))
        area.addView(content, flp(MATCH, MATCH))
        cardStyle()
        area.addView(topBar, flp(MATCH, topH, Gravity.TOP))
        // Pull down at the top of a page to reload it.
        pullChip = ImageView(this).apply {
            setImageResource(R.drawable.ic_reload)
            imageTintList = android.content.res.ColorStateList.valueOf(pal.accent)
            background = round(pal.surface, dp(20).toFloat(), dp(1), pal.line)
            elevation = dp(4).toFloat()
            setPadding(dp(9), dp(9), dp(9), dp(9))
            alpha = 0f; visibility = View.GONE
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        area.addView(pullChip, flp(dp(40), dp(40), Gravity.TOP or Gravity.CENTER_HORIZONTAL))
        main.addView(area, lp(MATCH, 0, 1f))
        gecko.setDynamicToolbarMaxHeight(topH)
        applyBarOffset(0f)

        // Find in page
        findText = EditText(this).apply {
            hint = "Find in page"; setSingleLine(true); textSize = 15f; background = null
            setTextColor(pal.text); setHintTextColor(pal.muted)
            imeOptions = EditorInfo.IME_ACTION_SEARCH
            layoutParams = lp(0, MATCH, 1f)
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun afterTextChanged(s: Editable?) { find(s?.toString() ?: "", false) }
            })
            setOnEditorActionListener { _, _, _ -> find(text.toString(), false); true }
        }
        findCount = label("", pal, 13f, pal.muted).apply { setPadding(dp(8), 0, dp(4), 0) }
        findBar = row(
            findText, findCount,
            iconButton(R.drawable.ic_back, pal, "Previous") { find(findText.text.toString(), true) }.apply { rotation = 90f },
            iconButton(R.drawable.ic_back, pal, "Next") { find(findText.text.toString(), false) }.apply { rotation = -90f },
            iconButton(R.drawable.ic_close, pal, "Close") { closeFind() },
        ).apply {
            setPadding(dp(16), 0, dp(4), 0)
            background = round(pal.surface, dp(24).toFloat(), dp(1), pal.line)
            visibility = View.GONE
        }
        main.addView(findBar, lp(MATCH, dp(50)).apply { setMargins(dp(8), dp(6), dp(8), 0) })

        // The Yard bar: Back, Home, the Y (Yard Search), Tabs, More.
        // Swipe sideways on it to move between tabs.
        backBtn = navItem(R.drawable.ic_back, "Back", "Back") { goBackSomewhere() }
        val homeBtn = navItem(R.drawable.ic_home, "Home", "Start page") { goHome() }
        yMark = brandmark(pal, 50, 17).apply {
            if (pal.private) { background = round(0xFF30283F.toInt(), dp(17).toFloat(), dp(1), pal.accent); imageTintList = android.content.res.ColorStateList.valueOf(pal.accent) }
            elevation = dp(4).toFloat()
        }
        val yBtn = column(yMark, label("Search", pal, 10f, pal.accent, bold = true).apply {
            gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = dp(2) }
            barLabels += this
        }).apply {
            gravity = Gravity.CENTER_HORIZONTAL
            contentDescription = "Yard Search"
            isClickable = true
            setOnClickListener { v -> v.performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY); openSearch("") }
            setOnLongClickListener { openSearch("", if (app.current?.private == true) "Web" else "Ask Yard"); true }
        }
        (yMark.layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL
        tabsBtn = TextView(this).apply {
            gravity = Gravity.CENTER; textSize = 11f; setTextColor(pal.muted)
            typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.BOLD)
            background = round(0, dp(6).toFloat(), dp(2), pal.muted)
            layoutParams = lp(dp(22), dp(22)).apply { gravity = Gravity.CENTER_HORIZONTAL }
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        val tabsItem = column(tabsBtn, label("Tabs", pal, 10f, pal.muted).apply {
            gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = dp(3) }
            barLabels += this
        }).apply {
            // The same size as the other buttons, so it stays level with them when the labels go.
            gravity = Gravity.CENTER
            minimumHeight = dp(48)
            setPadding(0, dp(4), 0, dp(2))
            background = ripple(this@MainActivity, pal, null, dp(16).toFloat())
            contentDescription = "Tabs"
            setOnClickListener { showTabs() }
            setOnLongClickListener { v -> v.performHapticFeedback(android.view.HapticFeedbackConstants.LONG_PRESS); tabsQuickSheet(); true }
        }
        val menuBtn = navItem(R.drawable.ic_dots, "More", "Menu") { showMenu() }
        bottomBar = SwipeBar(this) { dir -> swipeTabs(dir) }.apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.BOTTOM
            setBackgroundColor(pal.bg)
            clipChildren = false
            setPadding(dp(8), dp(6), dp(8), dp(4))
            listOf<View>(backBtn, homeBtn, yBtn, tabsItem, menuBtn).forEach { v -> addView(v, lp(0, WRAP, 1f)) }
            // Tapping the small bar (between the buttons) brings the full bars back.
            setOnClickListener { setBarsSmall(false) }
        }
        main.clipChildren = false
        main.addView(View(this).apply { setBackgroundColor(pal.line) }, lp(MATCH, dp(1)).apply { topMargin = dp(8) })
        main.addView(bottomBar, lp(MATCH, WRAP))

        // A short message above the bottom bar ("Downloaded …  Open").
        notice = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(18), dp(10), dp(8), dp(10))
            background = round(pal.navy, dp(16).toFloat())
            elevation = dp(6).toFloat()
            visibility = View.GONE
        }

        root.addView(main, flp(MATCH, MATCH))
        root.addView(notice, flp(MATCH, WRAP, Gravity.BOTTOM).apply { setMargins(dp(14), 0, dp(14), dp(86)) })
        barOffset = 0f
        setContentView(root)

        // Room for the phone's status bar, navigation bar and keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            if (fullScreen) v.setPadding(0, 0, 0, 0)
            else v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            insets
        }
        val ctl = WindowCompat.getInsetsController(window, root)
        ctl.isAppearanceLightStatusBars = !pal.dark && !pal.private
        ctl.isAppearanceLightNavigationBars = !pal.dark && !pal.private
    }

    /** One item of the Yard bar: icon with a small label under it. */
    private fun navItem(res: Int, text: String, desc: String, onClick: () -> Unit): LinearLayout =
        column(
            icon(res, pal, pal.muted, 22).apply { (layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL },
            label(text, pal, 10f, pal.muted).apply { gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = dp(3) }; barLabels += this },
        ).apply {
            gravity = Gravity.CENTER
            minimumHeight = dp(48)
            setPadding(0, dp(4), 0, dp(2))
            background = ripple(this@MainActivity, pal, null, dp(16).toFloat())
            contentDescription = desc
            setOnClickListener { onClick() }
        }

    /** Swiping the Yard bar moves to the next or previous tab of the same kind. */
    private fun swipeTabs(dir: Int) {
        val t = app.current ?: return
        val same = app.tabs.filter { it.private == t.private }
        if (same.size < 2) return
        val i = same.indexOf(t)
        val next = same[(i + dir + same.size) % same.size]
        bottomBar.performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY)
        select(next)
        notify(if (next.home) "Start page" else next.title.ifBlank { prettyUrl(next.url) })
    }

    /** Long-press on Tabs: quick new tab, private tab or close this tab. */
    private fun tabsQuickSheet() {
        val t = app.current
        val items = mutableListOf("New tab" to { newTab(false, true); Unit }, "New private tab" to { newTab(true, true); Unit })
        if (t != null) items += "Close this tab" to { closeTab(t) }
        dialog().setItems(items.map { it.first }.toTypedArray()) { _, i -> items[i].second() }.show()
    }

    /** The start page sits below the address bar (which never hides there). */
    private fun startLp() = flp(MATCH, MATCH).apply { topMargin = topH }

    /** The page card: rounded with a thin edge, or edge to edge for full-screen video. */
    private fun cardStyle() {
        val full = fullScreen
        content.background = if (full) null else round(pal.bg, dp(16).toFloat(), dp(1), pal.line)
        (content.layoutParams as? FrameLayout.LayoutParams)?.let { it.setMargins(if (full) 0 else dp(8), 0, if (full) 0 else dp(8), 0); content.layoutParams = it }
    }

    /** Places the address bar t pixels up (0 = shown) and tells the engine how much of the page it covers. */
    private fun applyBarOffset(t: Float) {
        barOffset = t
        val room = if (fullScreen) 0f else topH + t
        topBar.translationY = t
        gecko.translationY = room
        progress.translationY = room
        // Where a site's own bottom bar goes. The engine counts the way the address bar has
        // moved: 0 = fully shown, minus its whole height = fully hidden. (The other way round,
        // YouTube's bar floats in the middle of the page.)
        gecko.setVerticalClipping(if (fullScreen) 0 else t.toInt())
        if (pullChip.visibility != View.VISIBLE) pullChip.translationY = room
    }

    private fun slideBar(to: Float, animate: Boolean) {
        barAnim?.cancel(); barAnim = null
        if (!animate || reduceMotion()) { applyBarOffset(to); return }
        barAnim = android.animation.ValueAnimator.ofFloat(barOffset, to).apply {
            duration = 180
            interpolator = android.view.animation.DecelerateInterpolator()
            addUpdateListener { applyBarOffset(it.animatedValue as Float) }
            start()
        }
    }

    // ---- pull down to reload

    private fun pulled(d: Float, released: Boolean) {
        val t = app.current ?: return
        if (t.home || fullScreen || panel != null || findBar.visibility == View.VISIBLE) return
        val trigger = dp(64).toFloat()
        val shown = minOf(d * 0.5f, dp(96).toFloat())
        val base = topH + barOffset
        if (released) {
            pullArmed = false
            if (shown >= trigger) {
                t.session.reload()
                pullChip.animate().rotationBy(360f).alpha(0f).setDuration(420).withEndAction { pullChip.visibility = View.GONE; pullChip.rotation = 0f }.start()
            } else hidePull(base)
            return
        }
        if (shown <= 0f) { hidePull(base); return }
        if (pullChip.visibility != View.VISIBLE) { pullChip.animate().cancel(); pullChip.visibility = View.VISIBLE }
        pullChip.translationY = base - dp(44) + shown
        pullChip.alpha = minOf(1f, shown / trigger)
        pullChip.rotation = shown * 2.5f
        val armed = shown >= trigger
        if (armed && !pullArmed) pullChip.performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY)
        pullArmed = armed
    }

    private fun hidePull(base: Float) {
        pullArmed = false
        if (pullChip.visibility != View.VISIBLE) return
        pullChip.animate().alpha(0f).translationY(base - dp(44)).setDuration(160).withEndAction { pullChip.visibility = View.GONE }.start()
    }

    /** Opens Yard Search; on a page it starts with that page's actions. */
    fun openSearch(prefill: String, filter: String = "All") {
        val s = YardSearch(this, if (prefill.startsWith("resource://")) "" else prefill, filter)
        showPanel(s.root)
        s.focus()
    }

    fun hideKeyboardFrom(v: View) {
        (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(v.windowToken, 0)
    }

    private fun currentStart(): StartPage? = if (app.current?.private == true) privateStart else startPage

    // ---- tabs

    fun newTab(private: Boolean, select: Boolean, url: String? = null, session: GeckoSession? = null): Tab {
        // While private tabs are locked, opening a new one asks to unlock first (see select).
        val t = app.makeTab(private, session ?: app.newSession(private))
        app.tabs.add(t)
        attach(t)
        if (session == null) t.session.open(app.runtime)
        if (url != null) { t.home = false; t.url = url; t.session.loadUri(url) }
        if (select) select(t)
        updateTabCount()
        return t
    }

    fun select(t: Tab, tries: Int = 0) {
        val prev = app.current
        // Locked private tabs open only after fingerprint, face or phone PIN.
        if (t.private && app.privateLocked && tries == 0) { unlockPrivate { select(t) }; return }
        // Leaving the private tabs for a normal one locks them.
        if (prev != null && prev.private && !t.private) lockPrivateNow()
        if (prev != null && prev !== t && !prev.home) capture(prev)
        if (prev !== t) { lastScrollY = 0; scrollRun = 0; setBarsSmall(false, animate = false) }
        app.current = t
        // Private tabs have their own colours: rebuild the screen in them.
        if (t.private != pal.private) restyle(t.private)
        if (!t.session.isOpen) {
            // A tab the engine opens itself is ready a moment later.
            if (tries < 40) handler.postDelayed({ if (app.current === t) select(t, tries + 1) }, 25)
            return
        }
        if (gecko.session !== t.session) {
            gecko.releaseSession()
            gecko.setSession(t.session)
        }
        t.session.setActive(true)
        app.tabs.filter { it !== t }.forEach { runCatching { it.session.setActive(false) } }
        showPageOrHome()
        refreshBars()
        updateTabCount()
        secureScreen(t.private)
    }

    // ---- locking private tabs

    private fun lockReady(): Boolean =
        androidx.biometric.BiometricManager.from(this).canAuthenticate(LOCK_AUTH) == androidx.biometric.BiometricManager.BIOMETRIC_SUCCESS

    /** Locks the private tabs (when the setting is on and there are any). */
    fun lockPrivateNow() {
        if (app.prefs.lockPrivate && app.tabs.any { it.private } && lockReady()) app.privateLocked = true
    }

    /** Asks for fingerprint, face or the phone's PIN, then carries on. */
    fun unlockPrivate(then: () -> Unit) {
        if (!app.privateLocked || !app.tabs.any { it.private }) { app.privateLocked = false; then(); return }
        if (!lockReady()) {
            // The phone has no screen lock any more: nothing to unlock with.
            app.privateLocked = false
            notify("Set a screen lock on your phone to keep private tabs locked.")
            then(); return
        }
        val prompt = androidx.biometric.BiometricPrompt(this, androidx.core.content.ContextCompat.getMainExecutor(this),
            object : androidx.biometric.BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: androidx.biometric.BiometricPrompt.AuthenticationResult) {
                    app.privateLocked = false
                    hideLockCover()
                    then()
                }
            })
        prompt.authenticate(
            androidx.biometric.BiometricPrompt.PromptInfo.Builder()
                .setTitle("Unlock private tabs")
                .setSubtitle("Use your fingerprint, face or phone PIN")
                .setAllowedAuthenticators(LOCK_AUTH)
                .build()
        )
    }

    /** Keeps private pages out of screenshots and the recent-apps preview. */
    private fun secureScreen(on: Boolean) {
        if (on) window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
        else window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
    }

    private var lockCover: View? = null

    /** Covers a private tab that was locked while Yard was in the background. */
    private fun showLockCover() {
        if (lockCover != null) return
        val unlock = label("Unlock", pal, 15f, pal.onPrimary, bold = true).apply {
            gravity = Gravity.CENTER
            background = ripple(this@MainActivity, pal, round(pal.primary, dp(15).toFloat()), dp(15).toFloat())
            layoutParams = lp(MATCH, dp(52)).apply { topMargin = dp(22) }
            contentDescription = "Unlock private tabs"
            setOnClickListener { app.current?.let { t -> unlockPrivate { select(t) } } }
        }
        val leave = label("Go to normal tabs", pal, 14f, pal.muted).apply {
            gravity = Gravity.CENTER; setPadding(0, dp(14), 0, dp(14))
            setOnClickListener { hideLockCover(); backToNormal() }
        }
        val box = column(
            icon(R.drawable.ic_lock, pal, pal.accent, 44).apply { (layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL },
            label("Private tabs are locked", pal, 22f, pal.text, bold = true).apply { gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = dp(16) } },
            label("Use your fingerprint, face or phone PIN to open them.", pal, 14f, pal.muted, lines = 0).apply { gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = dp(6) } },
            unlock, leave,
        ).apply { setPadding(dp(32), 0, dp(32), 0); gravity = Gravity.CENTER_VERTICAL }
        val cover = FrameLayout(this).apply {
            setBackgroundColor(pal.bg)
            isClickable = true
            addView(box, flp(MATCH, WRAP, Gravity.CENTER))
        }
        lockCover = cover
        root.addView(cover, flp(MATCH, MATCH))
    }

    private fun hideLockCover() {
        lockCover?.let { root.removeView(it) }
        lockCover = null
    }

    private fun restyle(private: Boolean) {
        pal = Palette.of(this, app.prefs.theme, private)
        gecko.releaseSession()
        startPage = null; privateStart = null; panel = null
        buildUi()
        // A cover in the new colours fades away while the page is drawn again,
        // so switching between normal and private tabs doesn't flash.
        if (!reduceMotion()) {
            val cover = View(this).apply { setBackgroundColor(pal.bg) }
            root.addView(cover, flp(MATCH, MATCH))
            cover.animate().alpha(0f).setStartDelay(120).setDuration(220).withEndAction { root.removeView(cover) }.start()
        }
    }

    fun closeTab(t: Tab) {
        val i = app.tabs.indexOf(t)
        if (i < 0) return
        app.tabs.removeAt(i)
        if (app.tabs.none { it.private }) app.privateLocked = false
        if (gecko.session === t.session) gecko.releaseSession()
        t.session.close()
        if (app.current === t) {
            val parent = app.tabs.firstOrNull { it.id == t.parent }
            val next = parent ?: app.tabs.filter { it.private == t.private }.getOrNull(minOf(i, app.tabs.size - 1))
                ?: app.tabs.lastOrNull()
            app.current = null
            if (next != null) select(next) else newTab(false, true)
        }
        updateTabCount()
        app.saveTabs()
    }

    private fun updateTabCount() {
        val priv = app.current?.private == true
        val n = app.tabs.count { it.private == priv }
        tabsBtn.text = if (n > 99) ":D" else n.toString()
        val c = if (priv) pal.accent else pal.muted
        tabsBtn.background = round(0, dp(6).toFloat(), dp(2), c)
        tabsBtn.setTextColor(c)
    }

    private fun capture(t: Tab, done: () -> Unit = {}) {
        if (gecko.session !== t.session || t.home) { done(); return }
        runCatching {
            gecko.capturePixels().accept({ b: Bitmap? ->
                if (b != null && b.width > 0) t.thumb = runCatching {
                    val w = dp(220)
                    val scaled = Bitmap.createScaledBitmap(b, w, maxOf(1, b.height * w / b.width), true)
                    val h = minOf(scaled.height, dp(300))
                    if (scaled.height > h) Bitmap.createBitmap(scaled, 0, 0, w, h) else scaled
                }.getOrNull()
                done()
            }, { _ -> done() })
        }.onFailure { done() }
    }

    /** Shows the start page or the website for the current tab. */
    private fun showPageOrHome() {
        val t = app.current ?: return
        if (t.home) {
            val sp = if (t.private) (privateStart ?: StartPage(this, true).also { privateStart = it; content.addView(it, 1, startLp()) })
            else (startPage ?: StartPage(this, false).also { startPage = it; content.addView(it, 1, startLp()) })
            sp.visibility = View.VISIBLE
            sp.refresh()
            (if (t.private) startPage else privateStart)?.visibility = View.GONE
            gecko.visibility = View.INVISIBLE
        } else {
            startPage?.visibility = View.GONE
            privateStart?.visibility = View.GONE
            gecko.visibility = View.VISIBLE
        }
    }

    /** From the private space back to the last normal tab (or a new one). */
    fun backToNormal() {
        closePanel()
        val t = app.tabs.lastOrNull { !it.private }
        if (t != null) select(t) else newTab(false, true)
    }

    fun goHome() {
        val t = app.current ?: return
        closePanel()
        t.home = true
        setBarsSmall(false)
        showPageOrHome(); refreshBars()
        startPage?.scrollTo(0, 0)
    }

    // ---- opening pages

    fun resolve(text: String): String =
        YardData.resolveInput(text, app.prefs.engine, YardData.country(app.prefs.country)) ?: ""

    /** Opens a page in the current tab. */
    fun open(url: String, question: String? = null) {
        val t = app.current ?: return
        closePanel()
        t.askedText = question
        t.askedHost = question?.let { Uri.parse(url).host }
        t.home = false
        t.url = url
        t.session.loadUri(url)
        showPageOrHome(); refreshBars()
    }

    fun focusAddress() { openSearch("") }

    private fun hideKeyboard() { hideKeyboardFrom(root) }

    private fun onTrailButton() {
        val t = app.current ?: return
        when {
            t.home -> openSearch("")
            t.loading -> t.session.stop()
            else -> t.session.reload()
        }
    }

    private fun refreshTrail() {
        val t = app.current
        val (res, desc) = when {
            t == null || t.home -> R.drawable.ic_search to "Search"
            t.loading -> R.drawable.ic_close to "Stop"
            else -> R.drawable.ic_reload to "Reload"
        }
        trailBtn.setImageResource(res); trailBtn.contentDescription = desc; trailBtn.tooltipText = desc
    }

    /** Updates the address, lock, progress and back/forward to match the tab. */
    fun refreshBars() {
        val t = app.current ?: return
        address.text = if (t.home) "" else askedText(t) ?: displayUrl(t.url)
        address.hint = if (t.private) "Search privately or type an address" else "Search or type an address"
        val (res, color) = when {
            t.home && t.private -> R.drawable.ic_private to pal.accent
            t.home -> R.drawable.ic_search to pal.accent
            t.url.startsWith("https://") && t.secure -> R.drawable.ic_lock to pal.accent
            t.url.startsWith("http://") -> R.drawable.ic_warn to pal.danger
            else -> R.drawable.ic_globe to pal.muted
        }
        leadIcon.setImageResource(res)
        leadIcon.imageTintList = android.content.res.ColorStateList.valueOf(color)
        leadIcon.contentDescription = if (res == R.drawable.ic_lock) "Secure connection" else if (res == R.drawable.ic_warn) "Not secure" else null
        val showProgress = t.loading && !t.home
        progress.visibility = if (showProgress) View.VISIBLE else View.GONE
        if (showProgress) {
            progress.layoutParams = (progress.layoutParams as FrameLayout.LayoutParams).apply {
                width = (content.width * maxOf(5, t.progress) / 100)
            }
            progress.requestLayout()
        }
        backBtn.alpha = if (t.canBack || !t.home || t.parent != null) 1f else 0.4f
        refreshTrail()
        updateTabCount()
    }

    /** The Ask Yard question, while the tab is still on the AI site it opened (claude.ai/new?q= becomes claude.ai/chat/…). */
    private fun askedText(t: Tab): String? {
        val q = t.askedText ?: return null
        if (Uri.parse(t.url).host == t.askedHost) return q
        t.askedText = null; t.askedHost = null
        return null
    }

    private fun displayUrl(url: String): String {
        if (url.startsWith("resource://android/assets/error.html")) {
            return Uri.parse(url).getQueryParameter("url") ?: url
        }
        val e = YardData.engines.firstOrNull { url.startsWith(it.url + "?") }
        if (e != null) Uri.parse(url).getQueryParameter("q")?.let { return it }
        return prettyUrl(url)
    }

    // ---- back button

    private fun goBackSomewhere() {
        val t = app.current
        when {
            fullScreen -> t?.session?.exitFullScreen()
            panel != null -> closePanel()
            findBar.visibility == View.VISIBLE -> closeFind()
            t == null -> finish()
            t.home && t.canBack && t.url.isNotBlank() -> { t.home = false; showPageOrHome(); refreshBars() }
            !t.home && t.canBack -> t.session.goBack()
            t.parent == FROM_APP -> { closeTab(t); moveTaskToBack(true) }
            t.parent != null -> closeTab(t)
            !t.home -> goHome()
            else -> moveTaskToBack(true)
        }
    }

    // ---- the engine's messages for each tab

    private fun attach(t: Tab) {
        val s = t.session
        s.progressDelegate = object : ProgressDelegate {
            override fun onPageStart(session: GeckoSession, url: String) {
                t.loading = true; t.progress = 5
                if (app.current === t) refreshBars()
            }
            override fun onPageStop(session: GeckoSession, success: Boolean) {
                t.loading = false; t.progress = 100
                if (app.current === t) refreshBars()
            }
            override fun onProgressChange(session: GeckoSession, p: Int) {
                t.progress = p
                if (app.current === t) refreshBars()
            }
            override fun onSecurityChange(session: GeckoSession, info: ProgressDelegate.SecurityInformation) {
                t.secure = info.isSecure
                if (app.current === t) refreshBars()
            }
            override fun onSessionStateChange(session: GeckoSession, state: GeckoSession.SessionState) {
                t.state = state
                if (!t.private) scheduleSave()
            }
        }
        s.navigationDelegate = object : NavigationDelegate {
            override fun onLocationChange(session: GeckoSession, url: String?, perms: MutableList<PermissionDelegate.ContentPermission>, hasUserGesture: Boolean) {
                if (url == null || url == "about:blank") return
                t.opened = true
                t.url = url
                if (!url.startsWith("resource://")) t.home = false
                if (app.current === t) { lastScrollY = 0; scrollRun = 0; setBarsSmall(false); showPageOrHome(); refreshBars() }
            }
            override fun onCanGoBack(session: GeckoSession, canGoBack: Boolean) { t.canBack = canGoBack; if (app.current === t) refreshBars() }
            override fun onCanGoForward(session: GeckoSession, canGoForward: Boolean) { t.canForward = canGoForward; if (app.current === t) refreshBars() }
            override fun onLoadRequest(session: GeckoSession, request: NavigationDelegate.LoadRequest): GeckoResult<AllowOrDeny>? {
                val scheme = Uri.parse(request.uri).scheme?.lowercase() ?: return null
                if (scheme in WEB_SCHEMES) return null
                openOutside(request.uri, session)
                return GeckoResult.deny()
            }
            override fun onNewSession(session: GeckoSession, uri: String): GeckoResult<GeckoSession>? {
                val ns = app.newSession(t.private, t.desktop)
                val nt = newTab(t.private, select = false, session = ns)
                nt.home = false; nt.url = uri; nt.parent = t.id; nt.desktop = t.desktop
                handler.post { select(nt) }
                return GeckoResult.fromValue(ns)
            }
            override fun onLoadError(session: GeckoSession, uri: String?, error: WebRequestError): GeckoResult<String>? =
                GeckoResult.fromValue(errorPage(uri ?: "", error))
        }
        s.contentDelegate = object : ContentDelegate {
            override fun onTitleChange(session: GeckoSession, title: String?) {
                t.title = title ?: ""
                if (!t.private) app.history.title(t.url, title)
            }
            override fun onFullScreen(session: GeckoSession, full: Boolean) { setFullScreen(full) }
            override fun onCloseRequest(session: GeckoSession) { closeTab(t) }
            override fun onExternalResponse(session: GeckoSession, response: WebResponse) {
                saveDownload(response)
                // A tab opened only to fetch a file would stay behind empty.
                if (!t.opened && t.parent != null) handler.post { if (t in app.tabs && app.tabs.size > 1) closeTab(t) }
            }
            override fun onContextMenu(session: GeckoSession, screenX: Int, screenY: Int, element: ContentDelegate.ContextElement) {
                showContextMenu(t, element)
            }
            override fun onCrash(session: GeckoSession) { recover(t) }
            override fun onKill(session: GeckoSession) { recover(t) }
        }
        s.scrollDelegate = object : GeckoSession.ScrollDelegate {
            override fun onScrollChanged(session: GeckoSession, scrollX: Int, scrollY: Int) {
                if (app.current === t) pageScrolled(scrollY)
            }
        }
        s.permissionDelegate = Permissions(t)
        s.promptDelegate = prompts
        s.historyDelegate = object : HistoryDelegate {
            override fun onVisited(session: GeckoSession, url: String, lastVisitedURL: String?, flags: Int): GeckoResult<Boolean>? {
                if (t.private) return GeckoResult.fromValue(false)
                if ((flags and HistoryDelegate.VISIT_TOP_LEVEL) == 0) return GeckoResult.fromValue(false)
                if ((flags and (HistoryDelegate.VISIT_REDIRECT_SOURCE or HistoryDelegate.VISIT_REDIRECT_SOURCE_PERMANENT or HistoryDelegate.VISIT_UNRECOVERABLE_ERROR)) != 0) return GeckoResult.fromValue(false)
                app.history.add(url, t.title.takeIf { t.url == url })
                return GeckoResult.fromValue(true)
            }
        }
        s.selectionActionDelegate = BasicSelectionActionDelegate(this)
    }

    /** A tab's page process stopped: start it again where it was. */
    private fun recover(t: Tab) {
        handler.post {
            val i = app.tabs.indexOf(t)
            if (i < 0) return@post
            val wasCurrent = app.current === t
            if (gecko.session === t.session) gecko.releaseSession()
            runCatching { t.session.close() }
            // Twice within half a minute: the page itself is the problem, so stop reloading it.
            val now = android.os.SystemClock.elapsedRealtime()
            val again = wasCurrent && t.crashedAt != 0L && now - t.crashedAt < 30_000
            val nt = app.makeTab(t.private, app.newSession(t.private, t.desktop)).also {
                it.url = t.url; it.title = t.title; it.home = t.home; it.parent = t.parent; it.desktop = t.desktop; it.state = t.state
                it.crashedAt = now; it.opened = t.opened
            }
            app.tabs[i] = nt
            attach(nt)
            nt.session.open(app.runtime)
            val st = t.state
            if (again) nt.session.loadUri("resource://android/assets/error.html?title=" + URLEncoder.encode("This page keeps crashing", "UTF-8") +
                "&msg=" + URLEncoder.encode("Something on the page isn't working. Trying again, or closing a few other tabs, may help.", "UTF-8") +
                "&url=" + URLEncoder.encode(t.url, "UTF-8") + "&dark=${if (pal.dark) 1 else 0}&retry=1")
            else if (st != null) nt.session.restoreState(st) else if (nt.url.startsWith("http")) nt.session.loadUri(nt.url)
            if (wasCurrent) { app.current = null; select(nt); if (!again) notify("The page stopped working, so Yard reloaded it.") }
        }
    }

    private val saveRunnable = Runnable { app.saveTabs() }
    private fun scheduleSave() { handler.removeCallbacks(saveRunnable); handler.postDelayed(saveRunnable, 1500) }

    /** tel:, mailto:, WhatsApp and other app links open in their apps. */
    private fun openOutside(uri: String, session: GeckoSession) {
        try {
            val intent = if (uri.startsWith("intent:", true)) {
                Intent.parseUri(uri, Intent.URI_INTENT_SCHEME).apply {
                    component = null; selector = null
                    addCategory(Intent.CATEGORY_BROWSABLE)
                }
            } else Intent(Intent.ACTION_VIEW, Uri.parse(uri)).addCategory(Intent.CATEGORY_BROWSABLE)
            if (uri.startsWith("javascript:", true) || uri.startsWith("file:", true) || uri.startsWith("content:", true)) return
            try {
                startActivity(intent)
            } catch (_: ActivityNotFoundException) {
                val fallback = intent.getStringExtra("browser_fallback_url")
                if (fallback != null && (fallback.startsWith("https://") || fallback.startsWith("http://"))) session.loadUri(fallback)
                else intent.`package`?.let { pkg -> runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$pkg"))) } }
                    ?: notify("No app on this phone can open that link.")
            }
        } catch (_: Exception) {
            notify("No app on this phone can open that link.")
        }
    }

    private fun errorPage(uri: String, e: WebRequestError): String {
        val host = hostOf(uri).removePrefix("www.").ifBlank { uri.take(60) }
        val (title, msg) = when {
            e.code == WebRequestError.ERROR_UNKNOWN_HOST -> "Can't find $host" to "Check the address for typos, or check that you're connected to the internet."
            e.code == WebRequestError.ERROR_OFFLINE -> "You're offline" to "Connect to Wi-Fi or mobile data and try again."
            e.code == WebRequestError.ERROR_NET_TIMEOUT -> "$host is taking too long" to "The site may be busy or your connection is slow. Try again in a moment."
            e.code == WebRequestError.ERROR_CONNECTION_REFUSED -> "$host isn't answering" to "The site may be down right now. Try again later."
            e.code == WebRequestError.ERROR_HTTPS_ONLY -> "$host has no secure connection" to "Secure connections only is on, so Yard didn't open this page. You can turn it off in Settings › Privacy (private tabs always use it)."
            e.category == WebRequestError.ERROR_CATEGORY_SAFEBROWSING -> "Dangerous site blocked" to "$host has been reported for stealing information or harming devices. Yard didn't open it."
            e.category == WebRequestError.ERROR_CATEGORY_SECURITY -> "This connection isn't safe" to "$host's security certificate couldn't be trusted, so someone could be pretending to be the site. Yard didn't open it."
            e.category == WebRequestError.ERROR_CATEGORY_NETWORK -> "Couldn't reach $host" to "Check your connection and try again."
            else -> "This page couldn't open" to "Something went wrong opening $host."
        }
        fun q(s: String) = URLEncoder.encode(s, "UTF-8")
        return "resource://android/assets/error.html?title=${q(title)}&msg=${q(msg)}&url=${q(uri)}&dark=${if (pal.dark) 1 else 0}" +
            "&retry=${if (e.category == WebRequestError.ERROR_CATEGORY_SAFEBROWSING || e.category == WebRequestError.ERROR_CATEGORY_SECURITY) 0 else 1}"
    }

    // ---- bars that make room while you scroll

    /** Back at the top of the page: full bars again. */
    private fun pageScrolled(y: Int) {
        // Only when coming back up: at the start of a scroll, a slow phone reports
        // "still at the top" just after the bars have made room.
        val cameBack = lastScrollY > 8 && y <= 8
        lastScrollY = y
        if (cameBack) setBarsSmall(false)
    }

    /** Finger moving up the page (reading on): make room. Moving down: bring the bars back. */
    private fun pageTouched(e: android.view.MotionEvent) {
        when (e.actionMasked) {
            android.view.MotionEvent.ACTION_DOWN -> { touchLastY = e.rawY; scrollRun = 0 }
            android.view.MotionEvent.ACTION_POINTER_DOWN -> scrollRun = 0
            android.view.MotionEvent.ACTION_MOVE -> {
                if (e.pointerCount > 1) return   // pinching to zoom
                if (gecko.shouldPinOnScreen()) return   // dragging something on the page
                val d = (touchLastY - e.rawY).toInt()
                touchLastY = e.rawY
                // The page moves under the finger while the bars change; ignore that jolt.
                if (android.os.SystemClock.uptimeMillis() < scrollQuietUntil || d == 0) return
                if ((d > 0) != (scrollRun > 0)) scrollRun = 0
                scrollRun += d
                if (scrollRun > dp(40)) setBarsSmall(true)
                else if (scrollRun < -dp(40)) setBarsSmall(false)
            }
        }
    }

    fun setBarsSmall(small: Boolean, animate: Boolean = true) {
        if (small == barsSmall || !::topBar.isInitialized) return
        if (small) {
            val t = app.current
            if (!app.prefs.hideBars || fullScreen || t == null || t.home || findBar.visibility == View.VISIBLE) return
        }
        barsSmall = small
        scrollRun = 0
        scrollQuietUntil = android.os.SystemClock.uptimeMillis() + 450
        if (animate && !reduceMotion()) {
            android.transition.TransitionManager.beginDelayedTransition(bottomBar,
                android.transition.AutoTransition().apply { duration = 180 })
        }
        slideBar(if (small) -topH.toFloat() else 0f, animate)
        barLabels.forEach { it.visibility = if (small) View.GONE else View.VISIBLE }
        val m = dp(if (small) 36 else 50)
        yMark.layoutParams = (yMark.layoutParams as LinearLayout.LayoutParams).apply { width = m; height = m }
        val pad = m / 6
        yMark.setPadding(pad, pad, pad, pad)
        bottomBar.gravity = if (small) Gravity.CENTER_VERTICAL else Gravity.BOTTOM // the smaller Y stays level too
        bottomBar.setPadding(dp(8), dp(if (small) 3 else 6), dp(8), dp(if (small) 2 else 4))
    }

    // ---- full screen video

    private fun setFullScreen(full: Boolean) {
        fullScreen = full
        if (barsSmall) setBarsSmall(false, animate = false)
        val ctl = WindowCompat.getInsetsController(window, root)
        if (full) {
            topBar.visibility = View.GONE; bottomBar.visibility = View.GONE
            ctl.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            ctl.hide(WindowInsetsCompat.Type.systemBars())
        } else {
            topBar.visibility = View.VISIBLE; bottomBar.visibility = View.VISIBLE
            ctl.show(WindowInsetsCompat.Type.systemBars())
        }
        // The same card as before the video, every time.
        cardStyle()
        gecko.setDynamicToolbarMaxHeight(if (full) 0 else topH)
        applyBarOffset(0f)
        ViewCompat.requestApplyInsets(root)
    }

    // ---- site permissions (location, camera, microphone …)

    private var pendingAndroid: PermissionDelegate.Callback? = null
    private val askAndroid = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { res ->
        val cb = pendingAndroid; pendingAndroid = null
        if (res.values.all { it }) cb?.grant() else cb?.reject()
    }

    private inner class Permissions(private val t: Tab) : PermissionDelegate {
        override fun onAndroidPermissionsRequest(session: GeckoSession, permissions: Array<out String>?, callback: PermissionDelegate.Callback) {
            if (permissions.isNullOrEmpty()) { callback.grant(); return }
            pendingAndroid?.reject()
            pendingAndroid = callback
            askAndroid.launch(arrayOf(*permissions))
        }

        override fun onContentPermissionRequest(session: GeckoSession, perm: PermissionDelegate.ContentPermission): GeckoResult<Int>? {
            val host = hostOf(perm.uri).removePrefix("www.")
            val what = when (perm.permission) {
                PermissionDelegate.PERMISSION_GEOLOCATION -> "know your location"
                PermissionDelegate.PERMISSION_MEDIA_KEY_SYSTEM_ACCESS -> "play protected video (DRM)"
                PermissionDelegate.PERMISSION_STORAGE_ACCESS -> "use its cookies on this site (often needed for sign-in)"
                PermissionDelegate.PERMISSION_PERSISTENT_STORAGE -> return GeckoResult.fromValue(PermissionDelegate.ContentPermission.VALUE_ALLOW)
                PermissionDelegate.PERMISSION_AUTOPLAY_INAUDIBLE -> return GeckoResult.fromValue(PermissionDelegate.ContentPermission.VALUE_ALLOW)
                PermissionDelegate.PERMISSION_AUTOPLAY_AUDIBLE -> return GeckoResult.fromValue(PermissionDelegate.ContentPermission.VALUE_DENY)
                // Web notifications come in a later version.
                else -> return GeckoResult.fromValue(PermissionDelegate.ContentPermission.VALUE_DENY)
            }
            val res = GeckoResult<Int>()
            ask("$host wants to $what", "Allow", "Block", { res.complete(PermissionDelegate.ContentPermission.VALUE_ALLOW) }) {
                res.complete(PermissionDelegate.ContentPermission.VALUE_DENY)
            }
            return res
        }

        override fun onMediaPermissionRequest(session: GeckoSession, uri: String, video: Array<out PermissionDelegate.MediaSource>?, audio: Array<out PermissionDelegate.MediaSource>?, callback: PermissionDelegate.MediaCallback) {
            val host = hostOf(uri).removePrefix("www.")
            val v: PermissionDelegate.MediaSource? = video?.firstOrNull { it.source == PermissionDelegate.MediaSource.SOURCE_CAMERA } ?: video?.firstOrNull()
            val a: PermissionDelegate.MediaSource? = audio?.firstOrNull()
            val what = listOfNotNull(if (v != null) "camera" else null, if (a != null) "microphone" else null).joinToString(" and ")
            if (what.isEmpty()) { callback.reject(); return }
            ask("$host wants to use your $what", "Allow", "Block", { callback.grant(v, a) }) { callback.reject() }
        }
    }

    private fun ask(title: String, yes: String, no: String, onYes: () -> Unit, onNo: () -> Unit) {
        var answered = false
        dialog().setTitle(title)
            .setPositiveButton(yes) { _, _ -> answered = true; onYes() }
            .setNegativeButton(no) { _, _ -> answered = true; onNo() }
            .setOnDismissListener { if (!answered) onNo() }
            .show()
    }

    fun dialog(): AlertDialog.Builder = YardDialogBuilder(this, pal)

    // ---- files

    private var pickCallback: ((Array<Uri>?) -> Unit)? = null
    private val picker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val cb = pickCallback; pickCallback = null
        val data = r.data
        if (r.resultCode != RESULT_OK || data == null) { cb?.invoke(null); return@registerForActivityResult }
        val clip = data.clipData
        val uris = if (clip != null) Array(clip.itemCount) { clip.getItemAt(it).uri } else data.data?.let { arrayOf(it) }
        cb?.invoke(uris)
    }

    fun pickFiles(mimes: Array<String>, multiple: Boolean, done: (Array<Uri>?) -> Unit) {
        pickCallback?.invoke(null)
        pickCallback = done
        val types = mimes.mapNotNull { m ->
            when {
                m.contains('/') -> m
                m.startsWith(".") -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(m.removePrefix("."))
                else -> null
            }
        }.distinct()
        val i = Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = if (types.size == 1) types[0] else "*/*"
            if (types.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, types.toTypedArray())
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple)
        }
        try { picker.launch(Intent.createChooser(i, "Choose a file")) } catch (_: Exception) { pickCallback = null; done(null) }
    }

    /** Saves a download to the phone's Downloads folder. */
    private fun saveDownload(r: WebResponse) {
        fun header(name: String) = r.headers.entries.firstOrNull { it.key.equals(name, true) }?.value
        val mime = header("Content-Type")?.substringBefore(';')?.trim()?.ifBlank { null } ?: "application/octet-stream"
        val name = URLUtil.guessFileName(r.uri, header("Content-Disposition"), mime).replace(Regex("[\\\\/:*?\"<>|]"), "_")
        val body = r.body
        if (Build.VERSION.SDK_INT >= 29 && body != null) {
            notify("Downloading $name…")
            Io.bg.execute {
                var uri: Uri? = null
                var size = 0L
                val ok = runCatching {
                    val cv = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, name)
                        put(MediaStore.Downloads.MIME_TYPE, mime)
                        put(MediaStore.Downloads.IS_PENDING, 1)
                    }
                    uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv)
                    contentResolver.openOutputStream(uri!!)!!.use { out -> body.use { size = it.copyTo(out) } }
                    contentResolver.update(uri!!, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
                }.isSuccess
                Net.ui {
                    val u = uri
                    if (ok && u != null) {
                        app.downloads.add(Download(name, u.toString(), mime, System.currentTimeMillis(), size))
                        notify("Downloaded $name", "Open") { openDownload(u.toString(), mime) }
                    } else {
                        u?.let { runCatching { contentResolver.delete(it, null, null) } }
                        notify("Couldn't download $name.")
                    }
                }
            }
        } else if (r.uri.startsWith("http")) {
            runCatching { body?.close() }
            downloadUrl(r.uri, name, mime)
        } else notify("Couldn't download $name.")
    }

    /** Downloads with the phone's own download manager (links and pictures). */
    fun downloadUrl(url: String, nameIn: String? = null, mimeIn: String? = null) {
        val mime = mimeIn ?: MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(url))
        val name = nameIn ?: URLUtil.guessFileName(url, null, mime)
        runCatching {
            val req = DownloadManager.Request(Uri.parse(url))
                .setTitle(name)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
                .addRequestHeader("User-Agent", "Mozilla/5.0 (Linux; Android) YardBrowser/Android")
            if (mime != null) req.setMimeType(mime)
            (getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(req)
            app.downloads.add(Download(name, url, mime ?: "", System.currentTimeMillis(), 0))
            notify("Downloading $name… (see your notifications)")
        }.onFailure { notify("Couldn't download $name.") }
    }

    fun openDownload(uri: String, mime: String) {
        if (uri.startsWith("http")) {
            runCatching { startActivity(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS)) }
            return
        }
        try {
            startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(Uri.parse(uri), mime.ifBlank { "*/*" })
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: Exception) {
            notify("No app on this phone can open this file.")
        }
    }

    // ---- long-press on links and pictures

    private fun showContextMenu(t: Tab, el: ContentDelegate.ContextElement) {
        val link = el.linkUri
        val src = el.srcUri
        val items = mutableListOf<Pair<String, () -> Unit>>()
        if (link != null && link.startsWith("http")) {
            items += "Open in new tab" to { newTab(t.private, select = false, url = link).parent = t.id; notify("Opened in a new tab", "Switch") { app.tabs.lastOrNull()?.let { select(it) } } }
            if (!t.private) items += "Open in private tab" to { newTab(true, select = true, url = link) }
            items += "Copy link" to { copy(link) }
            items += "Share link" to { share(el.title ?: "", link) }
            items += "Download link" to { downloadUrl(link) }
        }
        if (src != null && src.startsWith("http") && el.type == ContentDelegate.ContextElement.TYPE_IMAGE) {
            items += "Open picture in new tab" to { newTab(t.private, select = true, url = src).parent = t.id }
            items += "Download picture" to { downloadUrl(src) }
            items += "Copy picture address" to { copy(src) }
        }
        if (items.isEmpty()) return
        val title = prettyUrl(link ?: src ?: "").take(90)
        dialog().setTitle(title).setItems(items.map { it.first }.toTypedArray()) { _, i -> items[i].second() }.show()
    }

    /** Opens the shortcut's AI with the instruction, the examples and the text filled in. */
    fun runShortcut(sc: Shortcut, input: String) {
        val prompt = ShortcutLib.prompt(sc, input)
        val e = ShortcutLib.engineFor(sc, prompt)
        val url = "${e.url}?q=" + java.net.URLEncoder.encode(prompt, "UTF-8").replace("+", "%20")
        val priv = app.current?.private == true
        if (url.length > 6000) {
            // Too long for a link: copy it and open the site to paste it in.
            copy(prompt)
            newTab(priv, true, url = e.url)
            notify("“${sc.name}” is copied. Tap the message box on ${e.name}, paste, then send.")
            return
        }
        val t = newTab(priv, true, url = url)
        t.askedText = sc.name + (if (input.isNotBlank()) ": " + input.trim().replace(Regex("\\s+"), " ").take(60) else "")
        t.askedHost = Uri.parse(url).host
        refreshBars()
    }

    fun copy(text: String) {
        (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("link", text))
        if (Build.VERSION.SDK_INT < 33) notify("Copied")
    }

    fun share(title: String, text: String) {
        val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
        if (title.isNotBlank()) i.putExtra(Intent.EXTRA_SUBJECT, title)
        runCatching { startActivity(Intent.createChooser(i, "Share")) }
    }

    // ---- short messages

    private val hideNotice = Runnable { notice.visibility = View.GONE }

    fun notify(text: String, action: String? = null, onAction: (() -> Unit)? = null) {
        notice.removeAllViews()
        notice.addView(label(text, pal, 14f, pal.onNavy, lines = 2).apply { layoutParams = lp(0, WRAP, 1f) })
        if (action != null) notice.addView(label(action, pal, 14f, pal.onNavyGold, bold = true).apply {
            setPadding(dp(14), dp(8), dp(12), dp(8))
            setOnClickListener { notice.visibility = View.GONE; onAction?.invoke() }
        })
        (notice.layoutParams as? FrameLayout.LayoutParams)?.let {
            it.bottomMargin = if (bottomBar.visibility == View.VISIBLE && bottomBar.height > 0) bottomBar.height + dp(12) else dp(16)
            notice.layoutParams = it
        }
        notice.visibility = View.VISIBLE
        handler.removeCallbacks(hideNotice)
        handler.postDelayed(hideNotice, if (action != null) 6000 else 3500)
    }

    // ---- find in page

    fun openFind() {
        val t = app.current ?: return
        if (t.home) return
        setBarsSmall(false)
        findBar.visibility = View.VISIBLE
        findText.requestFocus()
        (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).showSoftInput(findText, InputMethodManager.SHOW_IMPLICIT)
    }

    private fun find(text: String, backwards: Boolean) {
        val t = app.current ?: return
        if (text.isEmpty()) { t.session.finder.clear(); findCount.text = ""; return }
        t.session.finder.find(text, if (backwards) GeckoSession.FINDER_FIND_BACKWARDS else 0).accept({ r ->
            findCount.text = if (r == null || r.total == 0) "0/0" else "${r.current}/${r.total}"
        }, { _ -> })
    }

    private fun closeFind() {
        app.current?.session?.finder?.clear()
        findBar.visibility = View.GONE
        findText.setText("")
        (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(findText.windowToken, 0)
    }

    // ---- menu

    private fun showMenu() {
        val t = app.current ?: return
        val sheet = Sheet(this)
        val page = !t.home && t.url.startsWith("http")
        if (page) {
            val marked = app.bookmarks.has(t.url)
            sheet.header(t.title.ifBlank { hostOf(t.url) }, prettyUrl(t.url), if (marked) "Saved" else "Bookmark", marked) {
                val now = app.bookmarks.toggle(t.url, t.title)
                notify(if (now) "Bookmarked" else "Bookmark removed")
            }
            sheet.quick(R.drawable.ic_forward, "Forward", t.canForward) { t.session.goForward() }
            sheet.quick(R.drawable.ic_reload, "Reload") { t.session.reload() }
            sheet.quick(R.drawable.ic_find, "Find") { openFind() }
            sheet.quick(R.drawable.ic_copy, "Copy link") { copy(t.url); notify("Link copied") }
            sheet.quick(R.drawable.ic_share, "Share") { share(t.title, t.url) }
        }
        sheet.item(R.drawable.ic_plus, "New tab") { newTab(false, true) }
        sheet.item(R.drawable.ic_private, "Private tab") { newTab(true, true) }
        sheet.item(R.drawable.ic_bookmark, "Bookmarks") { Panels(this).bookmarks() }
        sheet.item(R.drawable.ic_history, "History") { Panels(this).history() }
        sheet.item(R.drawable.ic_download, "Downloads") { Panels(this).downloads() }
        sheet.item(R.drawable.ic_settings, "Settings") { Panels(this).settings() }
        sheet.item(R.drawable.ic_moon, "Appearance") { Panels(this).pickTheme() }
        sheet.item(R.drawable.ic_send, "Shortcuts") { Panels(this).shortcuts() }
        sheet.item(R.drawable.ic_spark, "What Yard can do") { newTab(false, true, url = "https://yardbrowser.com/features") }
        if (page) {
            sheet.item(R.drawable.ic_camera, "Screenshot") { Screenshot.take(this, t) }
            sheet.item(R.drawable.ic_desktop, if (t.desktop) "Mobile site" else "Desktop site", t.desktop) { toggleDesktop(t) }
            sheet.item(R.drawable.ic_home, "Add to Home screen") { addShortcut(t) }
        } else {
            sheet.item(R.drawable.ic_y, "Yard Search") { openSearch("") }
            sheet.item(R.drawable.ic_home, "Home") { goHome() }
        }
        sheet.show()
    }

    fun toggleDesktop(t: Tab) {
        t.desktop = !t.desktop
        t.session.settings.userAgentMode = if (t.desktop) GeckoSessionSettings.USER_AGENT_MODE_DESKTOP else GeckoSessionSettings.USER_AGENT_MODE_MOBILE
        t.session.settings.viewportMode = if (t.desktop) GeckoSessionSettings.VIEWPORT_MODE_DESKTOP else GeckoSessionSettings.VIEWPORT_MODE_MOBILE
        t.session.reload()
    }

    /** Puts a shortcut to the page on the phone's home screen. */
    fun addShortcut(t: Tab) {
        val sm = getSystemService(ShortcutManager::class.java)
        if (sm == null || !sm.isRequestPinShortcutSupported) { notify("Your home screen doesn't allow shortcuts."); return }
        val label = t.title.ifBlank { hostOf(t.url) }.take(24)
        val info = ShortcutInfo.Builder(this, "page-" + t.url.hashCode())
            .setShortLabel(label)
            .setIcon(Icon.createWithResource(this, R.mipmap.ic_launcher))
            .setIntent(Intent(Intent.ACTION_VIEW, Uri.parse(t.url), this, MainActivity::class.java))
            .build()
        sm.requestPinShortcut(info, null)
    }

    private fun showSiteInfo() {
        val t = app.current ?: return
        if (t.home || !t.url.startsWith("http")) { focusAddress(); return }
        val host = hostOf(t.url)
        val secure = t.url.startsWith("https://") && t.secure
        dialog().setTitle(host)
            .setMessage(
                if (secure) "Connection is secure. Information you send to this site (like passwords or card numbers) is private on the way there."
                else "Connection is not secure. Don't enter passwords or card numbers on this page."
            )
            .setPositiveButton(android.R.string.ok, null)
            .setNeutralButton("Copy link") { _, _ -> copy(t.url); notify("Link copied") }
            .show()
    }

    // ---- panels (tabs, history, settings …)

    fun showPanel(v: View, animate: Boolean = true) {
        closePanel(animate = false)
        hideKeyboard()
        panel = v
        root.addView(v, flp(MATCH, MATCH))
        if (animate && !reduceMotion()) {
            v.alpha = 0f; v.translationY = dp(24).toFloat()
            v.animate().alpha(1f).translationY(0f).setDuration(160).start()
        }
    }

    fun closePanel(animate: Boolean = true) {
        val v = panel ?: return
        panel = null
        thumbReady = null
        if (animate && !reduceMotion()) {
            v.isEnabled = false
            v.animate().cancel()
            v.animate().alpha(0f).translationY(dp(16).toFloat()).setDuration(140)
                .withEndAction { (v.parent as? android.view.ViewGroup)?.removeView(v) }.start()
        } else (v.parent as? android.view.ViewGroup)?.removeView(v)
        if (app.current?.home == true) currentStart()?.refresh()
    }

    /** Whether this panel is the one showing. */
    fun isShowing(v: View) = panel === v

    private fun showTabs() {
        val t = app.current
        Panels(this).tabs()
        if (t != null && !t.home) capture(t) { thumbReady?.invoke() }
    }

    /** Settings changed: rebuild the screen in the new look; tabs stay open. */
    fun settingsChanged(rebuild: Boolean) {
        app.applySettings()
        startPage?.let { content.removeView(it) }; startPage = null
        if (rebuild) recreate() else showPageOrHome()
    }

    private fun welcome() {
        app.prefs.welcomed = true
        val c = YardData.country(app.prefs.country)
        notify("Welcome to Yard. News, weather and banks are set for ${c.short}.", "Change") { Panels(this).settings() }
    }

    companion object {
        /** parent value for a tab opened from another app's link. */
        const val FROM_APP = -1L
        /** Fingerprint or face, or the phone's PIN, pattern or password. */
        const val LOCK_AUTH = androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK or
            androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
        val WEB_SCHEMES = setOf("http", "https", "about", "data", "blob", "javascript", "resource", "moz-extension", "view-source", "chrome")
    }
}
