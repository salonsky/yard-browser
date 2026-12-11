package com.yardbrowser.android

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** Yard's own small web requests: news feeds, pictures, weather, suggestions. */
object Net {
    private val main = Handler(Looper.getMainLooper())
    /** Asks as the Firefox engine Yard runs on (some sites refuse unknown browsers). */
    private val UA: String by lazy {
        runCatching { org.mozilla.geckoview.GeckoSession.getDefaultUserAgent() }.getOrNull()
            ?: "Mozilla/5.0 (Android 14; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0"
    }

    fun ui(block: () -> Unit) = main.post(block)

    fun bytes(url: String, max: Int = 3_000_000, timeout: Int = 9000): ByteArray? {
        if (!url.startsWith("https://")) return null
        var c: HttpURLConnection? = null
        return try {
            var target = URL(url)
            var hops = 0
            while (true) {
                c = (target.openConnection() as HttpURLConnection).apply {
                    connectTimeout = timeout; readTimeout = timeout
                    instanceFollowRedirects = false
                    setRequestProperty("User-Agent", UA)
                    setRequestProperty("Accept", "application/json, application/xml, text/xml, image/*, */*;q=0.8")
                }
                val code = c.responseCode
                if (code in 300..399 && hops < 4) {
                    val loc = c.getHeaderField("Location") ?: return null
                    target = URL(target, loc)
                    if (target.protocol != "https") return null
                    c.disconnect(); hops++; continue
                }
                if (code !in 200..299) return null
                break
            }
            c!!.inputStream.use { input ->
                val out = java.io.ByteArrayOutputStream()
                val buf = ByteArray(16384)
                while (true) {
                    val n = input.read(buf); if (n < 0) break
                    out.write(buf, 0, n)
                    if (out.size() > max) return null
                }
                out.toByteArray()
            }
        } catch (_: Exception) { null } finally { c?.disconnect() }
    }

    fun text(url: String): String? = bytes(url)?.toString(Charsets.UTF_8)

    /** Search suggestions (OpenSearch format: ["typed", ["one", "two"]]). */
    fun suggestions(engine: Engine, q: String): List<String> {
        fun from(url: String): List<String> {
            val s = text(url + java.net.URLEncoder.encode(q, "UTF-8")) ?: return emptyList()
            return runCatching {
                val a = JSONArray(s).getJSONArray(1)
                (0 until minOf(a.length(), 6)).map { a.getString(it) }
            }.getOrDefault(emptyList())
        }
        // If the chosen engine says no, DuckDuckGo's suggestions stand in.
        return from(engine.suggest).ifEmpty {
            if (engine.suggest.contains("duckduckgo")) emptyList() else from("https://ac.duckduckgo.com/ac/?type=list&q=")
        }
    }
}

/** Pictures for the news, kept in memory and on disk so they show instantly. */
object Pictures {
    private val mem = object : LruCache<String, Bitmap>(24 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }

    private fun file(ctx: Context, url: String): File {
        val h = MessageDigest.getInstance("SHA-1").digest(url.toByteArray()).joinToString("") { "%02x".format(it) }
        return File(File(ctx.cacheDir, "pictures").apply { mkdirs() }, h)
    }

    fun load(ctx: Context, url: String, width: Int, done: (Bitmap?) -> Unit) {
        mem.get(url)?.let { done(it); return }
        Io.bg.execute {
            val f = file(ctx, url)
            var data = if (f.exists()) runCatching { f.readBytes() }.getOrNull() else null
            if (data == null) {
                data = Net.bytes(url, 6_000_000)
                if (data != null) runCatching { f.writeBytes(data) }
            }
            val bmp = data?.let { decode(it, width) }
            if (bmp != null) mem.put(url, bmp)
            Net.ui { done(bmp) }
        }
    }

    private fun decode(data: ByteArray, width: Int): Bitmap? = runCatching {
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(data, 0, data.size, o)
        var s = 1
        while (o.outWidth / (s * 2) >= width) s *= 2
        BitmapFactory.decodeByteArray(data, 0, data.size, BitmapFactory.Options().apply { inSampleSize = s })
    }.getOrNull()

    fun trim(ctx: Context) {
        val dir = File(ctx.cacheDir, "pictures")
        val files = dir.listFiles() ?: return
        if (files.size > 120) files.sortedBy { it.lastModified() }.take(files.size - 120).forEach { it.delete() }
    }
}

data class Story(val title: String, val link: String, val date: Long, val image: String, val source: String)

/** Local headlines read from the news sites' own RSS feeds (same as desktop). */
object News {
    private val ENT = mapOf("amp" to "&", "lt" to "<", "gt" to ">", "quot" to "\"", "apos" to "'", "nbsp" to " ", "hellip" to "…",
        "ndash" to "–", "mdash" to "—", "rsquo" to "’", "lsquo" to "‘", "rdquo" to "”", "ldquo" to "“")

    fun decode(s: String): String = s
        .replace(Regex("<!\\[CDATA\\[([\\s\\S]*?)]]>"), "$1")
        .replace(Regex("<[^>]+>"), "")
        .replace(Regex("&#(\\d+);")) { m -> runCatching { String(Character.toChars(m.groupValues[1].toInt())) }.getOrDefault("") }
        .replace(Regex("&#x([0-9a-fA-F]+);")) { m -> runCatching { String(Character.toChars(m.groupValues[1].toInt(16))) }.getOrDefault("") }
        .replace(Regex("&([a-zA-Z]+);")) { m -> ENT[m.groupValues[1].lowercase()] ?: m.value }
        .replace(Regex("\\s+"), " ").trim()

    private fun tag(b: String, name: String): String =
        Regex("<$name\\b[^>]*>([\\s\\S]*?)</$name>", RegexOption.IGNORE_CASE).find(b)?.groupValues?.get(1) ?: ""

    private fun imageOf(b: String): String {
        fun attr(re: String) = Regex(re, RegexOption.IGNORE_CASE).find(b)?.groupValues?.get(1) ?: ""
        val c = mutableListOf(
            attr("<media:content\\b[^>]*?url=[\"']([^\"']+)[\"'][^>]*?(?:medium=[\"']image[\"']|type=[\"']image/[^\"']+[\"'])"),
            attr("<media:content\\b[^>]*?(?:medium=[\"']image[\"']|type=[\"']image/[^\"']+[\"'])[^>]*?url=[\"']([^\"']+)[\"']"),
            attr("<media:thumbnail\\b[^>]*?url=[\"']([^\"']+)[\"']"),
            attr("<enclosure\\b[^>]*?url=[\"']([^\"']+)[\"'][^>]*?type=[\"']image/[^\"']+[\"']"),
            attr("<enclosure\\b[^>]*?type=[\"']image/[^\"']+[\"'][^>]*?url=[\"']([^\"']+)[\"']"),
            attr("<media:content\\b[^>]*?url=[\"']([^\"']+\\.(?:jpe?g|png|webp)(?:\\?[^\"']*)?)[\"']"),
        )
        val body = (tag(b, "content:encoded") + tag(b, "description") + tag(b, "content"))
            .replace(Regex("<!\\[CDATA\\[|]]>"), "").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&amp;", "&")
        for (m in Regex("<img\\b[^>]*>", RegexOption.IGNORE_CASE).findAll(body)) {
            if (Regex("\\b(width|height)=[\"']?1[\"'\\s>]", RegexOption.IGNORE_CASE).containsMatchIn(m.value)) continue
            val src = Regex("\\bsrc=[\"']([^\"']+)[\"']", RegexOption.IGNORE_CASE).find(m.value)?.groupValues?.get(1)
            if (src != null) { c.add(src); break }
        }
        return c.map { it.replace("&amp;", "&").trim() }.firstOrNull { it.startsWith("https://") }?.take(1000) ?: ""
    }

    private val DATE_FORMATS = listOf("EEE, dd MMM yyyy HH:mm:ss Z", "EEE, dd MMM yyyy HH:mm:ss zzz", "yyyy-MM-dd'T'HH:mm:ssXXX", "yyyy-MM-dd'T'HH:mm:ss.SSSXXX")
    private fun parseDate(s: String): Long {
        for (f in DATE_FORMATS) {
            runCatching { return java.text.SimpleDateFormat(f, java.util.Locale.US).parse(s)!!.time }
        }
        return 0
    }

    fun parse(xml: String, source: String): List<Story> {
        val blocks = Regex("<item\\b[\\s\\S]*?</item>", RegexOption.IGNORE_CASE).findAll(xml).map { it.value }.toList()
            .ifEmpty { Regex("<entry\\b[\\s\\S]*?</entry>", RegexOption.IGNORE_CASE).findAll(xml).map { it.value }.toList() }
        return blocks.take(30).mapNotNull { b ->
            val title = decode(tag(b, "title"))
            var link = decode(tag(b, "link"))
            if (link.isEmpty()) link = Regex("<link\\b[^>]*href=[\"']([^\"']+)[\"']", RegexOption.IGNORE_CASE).find(b)?.groupValues?.get(1) ?: ""
            val date = parseDate(decode(tag(b, "pubDate").ifEmpty { tag(b, "published") }.ifEmpty { tag(b, "updated") }.ifEmpty { tag(b, "dc:date") }))
            if (title.isNotEmpty() && link.startsWith("http")) Story(title.take(200), link, date, imageOf(b), source) else null
        }
    }

    /** Newest first, a few per source so one site can't fill the list. */
    fun fetch(country: Country, max: Int = 8, perSource: Int = 3): List<Story> {
        val all = country.news.flatMap { src -> Net.text(src.url)?.let { parse(it, src.name).take(perSource) } ?: emptyList() }
        val seen = HashSet<String>()
        return all.sortedByDescending { it.date }.filter { seen.add(it.title.lowercase()) }.take(max)
    }

    fun save(ctx: Context, country: String, list: List<Story>) {
        val a = JSONArray()
        list.forEach { a.put(JSONObject().put("t", it.title).put("l", it.link).put("d", it.date).put("i", it.image).put("s", it.source)) }
        Io.write(ctx, "news.json", JSONObject().put("country", country).put("at", System.currentTimeMillis()).put("items", a).toString())
    }

    /** Saved stories (shown at once on launch) and when they were fetched. */
    fun saved(ctx: Context, country: String): Pair<List<Story>, Long> {
        val s = Io.read(ctx, "news.json") ?: return Pair(emptyList(), 0)
        return runCatching {
            val j = JSONObject(s)
            if (j.optString("country") != country) return Pair(emptyList(), 0)
            val a = j.getJSONArray("items")
            Pair((0 until a.length()).map { i -> a.getJSONObject(i).let { Story(it.getString("t"), it.getString("l"), it.optLong("d"), it.optString("i"), it.optString("s")) } }, j.optLong("at"))
        }.getOrDefault(Pair(emptyList(), 0))
    }
}

data class Weather(val temp: Int, val feels: Int, val code: Int, val high: Int, val low: Int, val rain: Int)

object WeatherNow {
    fun fetch(c: City): Weather? {
        val s = Net.text("https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}" +
            "&current=temperature_2m,weather_code,apparent_temperature&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=auto") ?: return null
        return runCatching {
            val j = JSONObject(s)
            val cur = j.getJSONObject("current")
            val d = j.getJSONObject("daily")
            Weather(
                Math.round(cur.getDouble("temperature_2m")).toInt(), Math.round(cur.getDouble("apparent_temperature")).toInt(),
                cur.getInt("weather_code"),
                Math.round(d.getJSONArray("temperature_2m_max").getDouble(0)).toInt(),
                Math.round(d.getJSONArray("temperature_2m_min").getDouble(0)).toInt(),
                d.getJSONArray("precipitation_probability_max").optInt(0, 0),
            )
        }.getOrNull()
    }

    fun describe(code: Int): String = when (code) {
        0 -> "Clear sky"; 1 -> "Mostly clear"; 2 -> "Partly cloudy"; 3 -> "Cloudy"
        45, 48 -> "Fog"; 51, 53, 55, 56, 57 -> "Drizzle"
        61, 63, 66 -> "Rain"; 65, 67 -> "Heavy rain"; 80, 81 -> "Showers"; 82 -> "Heavy showers"
        95, 96, 99 -> "Thunderstorms"; 71, 73, 75, 77, 85, 86 -> "Snow"
        else -> "—"
    }
}
