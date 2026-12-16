package com.yardbrowser.android

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import java.io.File

/**
 * Site icons for Quick access, tabs, history and bookmarks. Each site's own
 * icon is fetched once from that site (never from a third party) and kept in
 * the app's folder. Private tabs only use icons already kept.
 * Until an icon is there, the coloured letter shows.
 */
object SiteIcons {
    private const val SIZE = 96
    private const val RETRY_MS = 7L * 24 * 3600 * 1000
    private val mem = LruCache<String, Bitmap>(160)
    private val waiting = HashMap<String, MutableList<(Bitmap) -> Unit>>()

    private fun key(host: String) = host.lowercase().removePrefix("www.").removePrefix("m.")
    private fun dir(ctx: Context) = File(ctx.filesDir, "icons").apply { mkdirs() }
    private fun safe(k: String) = k.replace(Regex("[^a-z0-9.-]"), "_")

    /** Calls back on the main thread with the site's icon, when there is one. */
    fun get(ctx: Context, host: String, allowNet: Boolean, cb: (Bitmap) -> Unit) {
        val k = key(host)
        if (k.isEmpty() || !k.contains('.')) return
        mem.get(k)?.let { cb(it); return }
        synchronized(waiting) {
            waiting[k]?.let { it += cb; return }
            waiting[k] = mutableListOf(cb)
        }
        val app = ctx.applicationContext
        Io.bg.execute {
            val f = File(dir(app), safe(k) + ".png")
            val miss = File(dir(app), safe(k) + ".none")
            var bmp: Bitmap? = if (f.exists()) BitmapFactory.decodeFile(f.path) else null
            val triedLately = miss.exists() && System.currentTimeMillis() - miss.lastModified() < RETRY_MS
            if (bmp == null && allowNet && !triedLately) {
                bmp = fetch(k)
                if (bmp != null) runCatching { f.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }; miss.delete() }
                else runCatching { miss.writeText("") ; miss.setLastModified(System.currentTimeMillis()) }
            }
            val cbs = synchronized(waiting) { waiting.remove(k) } ?: emptyList()
            val found = bmp
            if (found != null) {
                mem.put(k, found)
                Net.ui { cbs.forEach { it(found) } }
            }
        }
    }

    private fun decode(bytes: ByteArray?): Bitmap? {
        if (bytes == null || bytes.isEmpty()) return null
        val b = runCatching { BitmapFactory.decodeByteArray(bytes, 0, bytes.size) }.getOrNull() ?: return null
        if (b.width < 16 || b.height < 16) return null
        return if (b.width == SIZE && b.height == SIZE) b else Bitmap.createScaledBitmap(b, SIZE, SIZE, true)
    }

    /** The site's touch icon, then the icon its home page names, then favicon.ico. */
    private fun fetch(host: String): Bitmap? {
        for (h in listOf(host, "www.$host").distinct()) {
            decode(Net.bytes("https://$h/apple-touch-icon.png", 400_000, 6000))?.let { return it }
            val page = Net.bytes("https://$h/", 400_000, 6000)?.toString(Charsets.UTF_8)
            if (page != null) {
                for (href in iconLinks(page)) {
                    val u = runCatching { java.net.URL(java.net.URL("https://$h/"), href).toString() }.getOrNull() ?: continue
                    if (!u.startsWith("https://") || u.endsWith(".svg")) continue
                    decode(Net.bytes(u, 400_000, 6000))?.let { return it }
                }
            }
            decode(Net.bytes("https://$h/favicon.ico", 400_000, 6000))?.let { return it }
            if (page != null) break
        }
        return null
    }

    /** <link rel="icon" href="…"> in a page, the largest first. */
    internal fun iconLinks(html: String): List<String> {
        val head = html.take(200_000)
        val out = mutableListOf<Pair<Int, String>>()
        Regex("<link\\b[^>]*>", RegexOption.IGNORE_CASE).findAll(head).forEach { m ->
            val tag = m.value
            val rel = Regex("rel\\s*=\\s*[\"']?([^\"'>]+)", RegexOption.IGNORE_CASE).find(tag)?.groupValues?.get(1)?.lowercase() ?: return@forEach
            if (!rel.contains("icon") || rel.contains("mask")) return@forEach
            val href = Regex("href\\s*=\\s*[\"']([^\"']+)", RegexOption.IGNORE_CASE).find(tag)?.groupValues?.get(1) ?: return@forEach
            val size = Regex("sizes\\s*=\\s*[\"']?(\\d+)", RegexOption.IGNORE_CASE).find(tag)?.groupValues?.get(1)?.toIntOrNull()
                ?: if (rel.contains("apple")) 180 else 32
            out += size to href.replace("&amp;", "&")
        }
        return out.sortedByDescending { it.first }.map { it.second }
    }

    /**
     * Puts a letter badge in a frame with room for the site's icon; the icon
     * replaces the letter when it arrives. The frame takes the letter's place and size.
     */
    fun badge(ctx: Context, url: String?, letter: TextView, iconPx: Int, allowNet: Boolean): View {
        val frame = FrameLayout(ctx)
        frame.layoutParams = letter.layoutParams
        frame.background = letter.background
        letter.background = null
        frame.elevation = letter.elevation; letter.elevation = 0f
        frame.addView(letter, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        val host = url?.let { hostOf(it) } ?: ""
        if (host.isNotEmpty()) {
            val img = ImageView(ctx).apply { visibility = View.GONE; scaleType = ImageView.ScaleType.FIT_CENTER }
            frame.addView(img, FrameLayout.LayoutParams(iconPx, iconPx, Gravity.CENTER))
            get(ctx, host, allowNet) { b ->
                img.setImageBitmap(b); img.visibility = View.VISIBLE
                letter.visibility = View.INVISIBLE
            }
        }
        return frame
    }
}
