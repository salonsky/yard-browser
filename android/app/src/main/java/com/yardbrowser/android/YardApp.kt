package com.yardbrowser.android

import android.app.Application
import android.graphics.Bitmap
import org.json.JSONArray
import org.json.JSONObject
import org.mozilla.geckoview.ContentBlocking
import org.mozilla.geckoview.GeckoRuntime
import org.mozilla.geckoview.GeckoRuntimeSettings
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.GeckoSessionSettings

/** One open tab. */
class Tab(val id: Long, val private: Boolean, val session: GeckoSession) {
    var url: String = ""
    var title: String = ""
    var progress = 100
    var loading = false
    var secure = false
    var canBack = false
    var canForward = false
    /** Showing Yard's start page instead of a website. */
    var home = true
    /** The tab that opened this one (a link that opens a new window). */
    var parent: Long? = null
    var desktop = false
    var thumb: Bitmap? = null
    var state: GeckoSession.SessionState? = null
    /** Ask Yard: the question and the AI site it went to. The address bar shows the question while the tab stays there. */
    var askedHost: String? = null
    var askedText: String? = null
    /** A page has opened here (false for a tab opened only to fetch a file). */
    var opened = false
    /** When the page last stopped working, to avoid reloading it over and over. */
    var crashedAt = 0L
}

/**
 * Holds the browser engine and the open tabs, so they survive the screen
 * being rebuilt (turning the phone, changing the theme).
 */
class YardApp : Application() {
    lateinit var prefs: Prefs; private set
    lateinit var history: History; private set
    lateinit var bookmarks: Bookmarks; private set
    lateinit var shortcuts: ShortcutStore; private set
    lateinit var downloads: Downloads; private set
    private var rt: GeckoRuntime? = null

    val tabs = mutableListOf<Tab>()
    var current: Tab? = null
    private var nextId = 1L
    var restored = false
    /** Private tabs are locked until the person unlocks them. */
    var privateLocked = false

    override fun onCreate() {
        super.onCreate()
        app = this
    }

    /** Called from the screen, never from the engine's own helper processes. */
    fun start() {
        if (::prefs.isInitialized) return
        YardData.load(this)
        prefs = Prefs(this)
        history = History(this)
        bookmarks = Bookmarks(this)
        ShortcutLib.load(this)
        shortcuts = ShortcutStore(this)
        downloads = Downloads(this)
    }

    val runtime: GeckoRuntime
        get() = rt ?: GeckoRuntime.create(this, runtimeSettings()).also { rt = it }

    private fun runtimeSettings(): GeckoRuntimeSettings =
        GeckoRuntimeSettings.Builder()
            .contentBlocking(
                ContentBlocking.Settings.Builder()
                    .antiTracking(trackingLevel())
                    .enhancedTrackingProtectionLevel(if (prefs.strictTracking) ContentBlocking.EtpLevel.STRICT else ContentBlocking.EtpLevel.DEFAULT)
                    .strictSocialTrackingProtection(prefs.strictTracking)
                    .safeBrowsing(ContentBlocking.SafeBrowsing.DEFAULT)
                    .cookieBehavior(ContentBlocking.CookieBehavior.ACCEPT_FIRST_PARTY_AND_ISOLATE_OTHERS)
                    .cookieBehaviorPrivateMode(ContentBlocking.CookieBehavior.ACCEPT_FIRST_PARTY_AND_ISOLATE_OTHERS)
                    .build()
            )
            .allowInsecureConnections(if (prefs.httpsOnly) GeckoRuntimeSettings.HTTPS_ONLY else GeckoRuntimeSettings.HTTPS_ONLY_PRIVATE)
            .preferredColorScheme(colorScheme())
            .globalPrivacyControlEnabled(true)
            .aboutConfigEnabled(false)
            .consoleOutput(BuildConfigFlags.debug)
            .build()

    private fun trackingLevel() =
        if (prefs.strictTracking) ContentBlocking.AntiTracking.STRICT else ContentBlocking.AntiTracking.DEFAULT

    fun colorScheme() = when (prefs.theme) {
        "dark" -> GeckoRuntimeSettings.COLOR_SCHEME_DARK
        "light" -> GeckoRuntimeSettings.COLOR_SCHEME_LIGHT
        else -> GeckoRuntimeSettings.COLOR_SCHEME_SYSTEM
    }

    /** Settings changed: tell the engine. */
    fun applySettings() {
        val r = rt ?: return
        r.settings.setPreferredColorScheme(colorScheme())
        r.settings.setAllowInsecureConnections(if (prefs.httpsOnly) GeckoRuntimeSettings.HTTPS_ONLY else GeckoRuntimeSettings.HTTPS_ONLY_PRIVATE)
        r.settings.contentBlocking.setAntiTracking(trackingLevel())
        r.settings.contentBlocking.setEnhancedTrackingProtectionLevel(if (prefs.strictTracking) ContentBlocking.EtpLevel.STRICT else ContentBlocking.EtpLevel.DEFAULT)
        r.settings.contentBlocking.setStrictSocialTrackingProtection(prefs.strictTracking)
    }

    /** A new tab. open=false for a tab the engine opens itself (window.open). */
    fun newSession(private: Boolean, desktop: Boolean = false): GeckoSession =
        GeckoSession(
            GeckoSessionSettings.Builder()
                .usePrivateMode(private)
                .userAgentMode(if (desktop) GeckoSessionSettings.USER_AGENT_MODE_DESKTOP else GeckoSessionSettings.USER_AGENT_MODE_MOBILE)
                .viewportMode(if (desktop) GeckoSessionSettings.VIEWPORT_MODE_DESKTOP else GeckoSessionSettings.VIEWPORT_MODE_MOBILE)
                .suspendMediaWhenInactive(false)
                .build()
        )

    fun makeTab(private: Boolean, session: GeckoSession = newSession(private)): Tab = Tab(nextId++, private, session)

    // ---- remembering tabs between launches (private tabs never are)

    fun saveTabs() {
        if (!::prefs.isInitialized) return
        val a = JSONArray()
        tabs.filter { !it.private }.forEach { t ->
            a.put(
                JSONObject().put("url", t.url).put("title", t.title).put("home", t.home).put("desktop", t.desktop)
                    .put("state", t.state?.toString() ?: JSONObject.NULL)
            )
        }
        val cur = tabs.filter { !it.private }.indexOf(current)
        Io.write(this, "tabs.json", JSONObject().put("tabs", a).put("current", cur).toString())
    }

    data class SavedTab(val url: String, val title: String, val home: Boolean, val desktop: Boolean, val state: String?)

    fun savedTabs(): Pair<List<SavedTab>, Int> {
        val s = Io.read(this, "tabs.json") ?: return Pair(emptyList(), 0)
        return runCatching {
            val j = JSONObject(s)
            val a = j.getJSONArray("tabs")
            Pair((0 until a.length()).map { i ->
                a.getJSONObject(i).let {
                    SavedTab(it.optString("url"), it.optString("title"), it.optBoolean("home"), it.optBoolean("desktop"),
                        if (it.isNull("state")) null else it.optString("state"))
                }
            }, j.optInt("current", 0))
        }.getOrDefault(Pair(emptyList(), 0))
    }

    companion object {
        lateinit var app: YardApp; private set
    }
}

object BuildConfigFlags {
    val debug: Boolean get() = (YardApp.app.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0
}
