package com.yardbrowser.android

import android.content.Context
import android.content.SharedPreferences

/** The person's settings. */
class Prefs(ctx: Context) {
    private val p: SharedPreferences = ctx.getSharedPreferences("yard", Context.MODE_PRIVATE)

    var country: String
        get() = p.getString("country", null) ?: YardData.guessCountry().also { country = it }
        set(v) { p.edit().putString("country", v).apply() }
    var engine: String
        get() = p.getString("engine", YardData.defaultEngine)!!
        set(v) { p.edit().putString("engine", v).apply() }
    /** "system", "dark" or "light" */
    var theme: String
        get() = p.getString("theme", "system")!!
        set(v) { p.edit().putString("theme", v).apply() }
    var city: String?
        get() = p.getString("city", null)?.takeIf { c -> YardData.city(c)?.country == country } ?: YardData.country(country).city
        set(v) { p.edit().putString("city", v).apply() }
    var strictTracking: Boolean
        get() = p.getBoolean("strictTracking", true)
        set(v) { p.edit().putBoolean("strictTracking", v).apply() }
    /** Secure connections only, in every tab (private tabs always). */
    var httpsOnly: Boolean
        get() = p.getBoolean("httpsOnly", false)
        set(v) { p.edit().putBoolean("httpsOnly", v).apply() }
    var showNews: Boolean
        get() = p.getBoolean("showNews", true)
        set(v) { p.edit().putBoolean("showNews", v).apply() }
    var showWeather: Boolean
        get() = p.getBoolean("showWeather", true)
        set(v) { p.edit().putBoolean("showWeather", v).apply() }
    var showMoney: Boolean
        get() = p.getBoolean("showMoney", true)
        set(v) { p.edit().putBoolean("showMoney", v).apply() }
    var customBank: String
        get() = p.getString("customBank", "")!!
        set(v) { p.edit().putString("customBank", v).apply() }
    /** Where Ask Yard sends questions (an AI search engine). */
    var askEngine: String
        get() = p.getString("askEngine", null)?.takeIf { id -> YardData.engines.any { it.id == id && it.ai } }
            ?: (if (YardData.engine(engine).ai) engine else "perplexity")
        set(v) { p.edit().putString("askEngine", v).apply() }
    /** Quick access sites the person added ("url|name" per line) and ones they hid. */
    var pins: List<Pair<String, String>>
        get() = p.getString("pins", "")!!.lines().filter { it.contains('|') }.map { it.substringBefore('|') to it.substringAfter('|') }
        set(v) { p.edit().putString("pins", v.joinToString("\n") { "${it.first}|${it.second.replace("\n", " ")}" }).apply() }
    var hiddenSites: Set<String>
        get() = p.getStringSet("hiddenSites", emptySet())!!
        set(v) { p.edit().putStringSet("hiddenSites", v).apply() }
    /** Private tabs lock when you leave them; fingerprint, face or phone PIN opens them. */
    var lockPrivate: Boolean
        get() = p.getBoolean("lockPrivate", true)
        set(v) { p.edit().putBoolean("lockPrivate", v).apply() }
    /** Scrolling down a page hides the address bar and shrinks the Yard bar. */
    var hideBars: Boolean
        get() = p.getBoolean("hideBars", true)
        set(v) { p.edit().putBoolean("hideBars", v).apply() }
    var welcomed: Boolean
        get() = p.getBoolean("welcomed", false)
        set(v) { p.edit().putBoolean("welcomed", v).apply() }
}
