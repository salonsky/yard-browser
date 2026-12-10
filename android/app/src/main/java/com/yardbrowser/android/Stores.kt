package com.yardbrowser.android

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/** Small lists kept as JSON files in the app's private folder. */
object Io {
    val bg = Executors.newFixedThreadPool(4)
    private val writer = Executors.newSingleThreadExecutor()

    fun read(ctx: Context, name: String): String? =
        runCatching { File(ctx.filesDir, name).takeIf { it.exists() }?.readText() }.getOrNull()

    fun write(ctx: Context, name: String, text: String) {
        val dir = ctx.filesDir
        writer.execute {
            runCatching {
                val tmp = File(dir, "$name.tmp")
                tmp.writeText(text)
                tmp.renameTo(File(dir, name))
            }
        }
    }
}

data class Visit(val url: String, var title: String, var at: Long, var count: Int)
data class Mark(val url: String, var title: String, val at: Long)
data class Download(val name: String, val uri: String, val mime: String, val at: Long, val size: Long)

class History(private val ctx: Context) {
    private val list = mutableListOf<Visit>()
    init {
        Io.read(ctx, "history.json")?.let { s ->
            runCatching {
                val a = JSONArray(s)
                for (i in 0 until a.length()) a.getJSONObject(i).let {
                    list.add(Visit(it.getString("u"), it.optString("t"), it.getLong("a"), it.optInt("c", 1)))
                }
            }
        }
    }
    val all: List<Visit> get() = list

    fun add(url: String, title: String?) {
        if (!url.startsWith("http")) return
        val v = list.firstOrNull { it.url == url }
        if (v != null) {
            v.at = System.currentTimeMillis(); v.count++
            if (!title.isNullOrBlank()) v.title = title
            list.remove(v); list.add(0, v)
        } else list.add(0, Visit(url, title ?: "", System.currentTimeMillis(), 1))
        if (list.size > 3000) list.subList(3000, list.size).clear()
        save()
    }

    fun title(url: String, title: String?) {
        if (title.isNullOrBlank()) return
        list.firstOrNull { it.url == url }?.let { it.title = title; save() }
    }

    fun remove(url: String) { list.removeAll { it.url == url }; save() }
    fun clear() { list.clear(); save() }

    fun search(q: String, max: Int = 6): List<Visit> {
        val t = q.trim().lowercase()
        if (t.isEmpty()) return emptyList()
        return list.asSequence()
            .filter { it.url.lowercase().contains(t) || it.title.lowercase().contains(t) }
            .sortedByDescending { it.count * 2 + (if (hostOf(it.url).startsWith(t) || hostOf(it.url).removePrefix("www.").startsWith(t)) 20 else 0) }
            .take(max).toList()
    }

    /** Most-visited sites, one per site. */
    fun top(max: Int): List<Visit> {
        val seen = HashSet<String>()
        return list.sortedByDescending { it.count }.filter { seen.add(hostOf(it.url)) }.take(max)
    }

    private fun save() {
        val a = JSONArray()
        list.forEach { a.put(JSONObject().put("u", it.url).put("t", it.title).put("a", it.at).put("c", it.count)) }
        Io.write(ctx, "history.json", a.toString())
    }
}

class Bookmarks(private val ctx: Context) {
    private val list = mutableListOf<Mark>()
    init {
        Io.read(ctx, "bookmarks.json")?.let { s ->
            runCatching {
                val a = JSONArray(s)
                for (i in 0 until a.length()) a.getJSONObject(i).let { list.add(Mark(it.getString("u"), it.optString("t"), it.optLong("a"))) }
            }
        }
    }
    val all: List<Mark> get() = list
    fun has(url: String?) = url != null && list.any { it.url == url }
    fun toggle(url: String, title: String): Boolean {
        val had = has(url)
        if (had) list.removeAll { it.url == url } else list.add(0, Mark(url, title.ifBlank { url }, System.currentTimeMillis()))
        save(); return !had
    }
    fun remove(url: String) { list.removeAll { it.url == url }; save() }
    fun search(q: String, max: Int = 4): List<Mark> {
        val t = q.trim().lowercase()
        if (t.isEmpty()) return emptyList()
        return list.filter { it.url.lowercase().contains(t) || it.title.lowercase().contains(t) }.take(max)
    }
    private fun save() {
        val a = JSONArray()
        list.forEach { a.put(JSONObject().put("u", it.url).put("t", it.title).put("a", it.at)) }
        Io.write(ctx, "bookmarks.json", a.toString())
    }
}

class Downloads(private val ctx: Context) {
    private val list = mutableListOf<Download>()
    init {
        Io.read(ctx, "downloads.json")?.let { s ->
            runCatching {
                val a = JSONArray(s)
                for (i in 0 until a.length()) a.getJSONObject(i).let {
                    list.add(Download(it.getString("n"), it.getString("u"), it.optString("m"), it.optLong("a"), it.optLong("s")))
                }
            }
        }
    }
    val all: List<Download> get() = list
    fun add(d: Download) { list.add(0, d); if (list.size > 300) list.removeAt(list.size - 1); save() }
    fun remove(uri: String) { list.removeAll { it.uri == uri }; save() }
    fun clear() { list.clear(); save() }
    private fun save() {
        val a = JSONArray()
        list.forEach { a.put(JSONObject().put("n", it.name).put("u", it.uri).put("m", it.mime).put("a", it.at).put("s", it.size)) }
        Io.write(ctx, "downloads.json", a.toString())
    }
}

fun hostOf(url: String): String = runCatching { android.net.Uri.parse(url).host ?: "" }.getOrDefault("").lowercase()
