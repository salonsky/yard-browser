package com.yardbrowser.android

import android.content.Context
import org.json.JSONObject
import java.net.URLEncoder
import java.util.Locale
import java.util.TimeZone

data class Bank(val id: String, val name: String, val url: String)
data class NewsSource(val name: String, val url: String)
data class City(val id: String, val country: String, val name: String, val lat: Double, val lon: Double)
data class Engine(val id: String, val name: String, val url: String, val suggest: String, val ai: Boolean, val auto: Boolean = false)
/** What Smart Ask chose for a question and why. */
data class SmartPick(val engineId: String, val job: String, val reason: String)
private class SmartRule(val engineId: String, val job: String, val reason: String, val re: Regex?)

class Country(
    val code: String, val name: String, val short: String, val currency: String?,
    val city: String?, val wipay: Boolean, val banks: List<Bank>, val news: List<NewsSource>,
    val places: Regex?, val nameRe: Regex?,
)

/**
 * The same country, city and search-engine lists as the desktop app
 * (assets/yard-data.json is made from the desktop files by
 * tools/android-data.js).
 */
object YardData {
    lateinit var countries: List<Country>; private set
    lateinit var cities: List<City>; private set
    lateinit var engines: List<Engine>; private set
    private var smartRules: List<SmartRule> = emptyList()
    private var smartLong: SmartRule? = null
    private var smartFallback: SmartRule? = null
    private var smartMaxChars = 400
    private var smartMaxLines = 3
    lateinit var zones: Map<String, String>; private set
    var defaultEngine = "brave"; private set
    private var loaded = false

    private val NEAR = Regex("\\b(near me|nearby|close to me|open now|deliver(y|s)? to)\\b", RegexOption.IGNORE_CASE)

    fun load(ctx: Context) {
        if (loaded) return
        val j = JSONObject(ctx.assets.open("yard-data.json").bufferedReader().use { it.readText() })
        fun re(s: String): Regex? = if (s.isBlank()) null else runCatching { Regex(s, RegexOption.IGNORE_CASE) }.getOrNull()
        val cs = j.getJSONArray("countries")
        countries = (0 until cs.length()).map { i ->
            val c = cs.getJSONObject(i)
            val banks = c.optJSONArray("banks")
            val news = c.optJSONArray("news")
            Country(
                code = c.getString("code"), name = c.getString("name"), short = c.optString("short", c.getString("name")),
                currency = c.optString("currency").takeIf { it.isNotBlank() && it != "null" },
                city = c.optString("city").takeIf { it.isNotBlank() && it != "null" },
                wipay = c.optBoolean("wipay"),
                banks = if (banks == null) emptyList() else (0 until banks.length()).map { k ->
                    banks.getJSONObject(k).let { Bank(it.getString("id"), it.getString("name"), it.getString("url")) }
                },
                news = if (news == null) emptyList() else (0 until news.length()).map { k ->
                    news.getJSONObject(k).let { NewsSource(it.getString("name"), it.getString("url")) }
                },
                places = re(c.optString("places")), nameRe = re(c.optString("nameRe")),
            )
        }
        val ci = j.getJSONArray("cities")
        cities = (0 until ci.length()).map { i ->
            ci.getJSONObject(i).let { City(it.getString("id"), it.getString("country"), it.getString("name"), it.getDouble("lat"), it.getDouble("lon")) }
        }
        val en = j.getJSONArray("engines")
        engines = (0 until en.length()).map { i ->
            en.getJSONObject(i).let { Engine(it.getString("id"), it.getString("name"), it.getString("url"), it.getString("suggest"), it.optBoolean("ai"), it.optBoolean("auto")) }
        }
        j.optJSONObject("router")?.let { r ->
            smartMaxChars = r.optInt("maxChars", 400); smartMaxLines = r.optInt("maxLines", 3)
            fun rule(o: org.json.JSONObject) = SmartRule(o.getString("engine"), o.getString("job"), o.getString("reason"), o.optString("re").takeIf { it.isNotEmpty() }?.let { Regex(it, RegexOption.IGNORE_CASE) })
            val rs = r.getJSONArray("rules")
            smartRules = (0 until rs.length()).map { rule(rs.getJSONObject(it)) }
            smartLong = rule(r.getJSONObject("long")); smartFallback = rule(r.getJSONObject("fallback"))
        }
        val z = j.getJSONObject("zones")
        zones = z.keys().asSequence().associateWith { z.getString(it) }
        defaultEngine = j.optString("defaultEngine", "brave")
        loaded = true
    }

    fun country(code: String?): Country = countries.firstOrNull { it.code == code } ?: countries.first()
    fun engine(id: String?): Engine = engines.firstOrNull { it.id == id } ?: engines.first { it.id == defaultEngine }
    fun city(id: String?): City? = cities.firstOrNull { it.id == id }

    /** Best guess: a Caribbean time zone, then the phone's country, then T&T. */
    fun guessCountry(): String {
        zones[TimeZone.getDefault().id]?.let { return it }
        val lc = Locale.getDefault().country.uppercase()
        if (countries.any { it.code == lc } && lc != "US") return lc
        return "TT"
    }

    fun isLocal(text: String, c: Country): Boolean = NEAR.containsMatchIn(text) || (c.places?.containsMatchIn(text) ?: false)

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8").replace("+", "%20")

    /** Smart Ask: the site that suits this question (same rules as the desktop app's router.js). */
    fun smartPick(text: String): SmartPick {
        val long = text.length > smartMaxChars || text.lines().count { it.isNotBlank() } > smartMaxLines
        val r = (if (long) smartLong else smartRules.firstOrNull { it.re?.containsMatchIn(text) == true } ?: smartFallback)
            ?: return SmartPick("chatgpt", "quick", "quick question")
        return SmartPick(r.engineId, r.job, r.reason)
    }

    fun searchUrl(text: String, engineId: String, country: Country, local: Boolean = isLocal(text, country)): String {
        val e = engine(engineId).let { if (it.auto) engine(smartPick(text).engineId) else it }
        var q = text
        var extra = ""
        if (local && !e.ai && Regex("^[A-Z]{2}$").matches(country.code)) {
            when (e.id) {
                "google" -> extra = "&gl=${country.code.lowercase()}"
                "bing" -> extra = "&cc=${country.code}"
                else -> if (country.nameRe?.containsMatchIn(q) != true) q = "$q ${country.name}"
            }
        }
        return "${e.url}?q=${enc(q)}$extra"
    }

    private val IP_OR_LOCAL = Regex("^(localhost|\\d{1,3}(\\.\\d{1,3}){3})(:\\d+)?([/?#].*)?$", RegexOption.IGNORE_CASE)
    private val DOMAIN = Regex("^[^\\s/:?#]+\\.[a-z]{2,}(:\\d+)?([/?#].*)?$", RegexOption.IGNORE_CASE)

    /**
     * Typed text → address to load. Only http(s) pages open from typed text;
     * anything else (file:, javascript:, data: …) is searched instead.
     */
    fun resolveInput(raw: String, engineId: String, country: Country): String? {
        val text = raw.trim()
        if (text.isEmpty()) return null
        if (Regex("^https?://", RegexOption.IGNORE_CASE).containsMatchIn(text)) return text
        if (IP_OR_LOCAL.matches(text)) return "http://$text"
        if (!text.contains(Regex("\\s")) && DOMAIN.matches(text)) return "https://$text"
        return searchUrl(text, engineId, country)
    }
}
