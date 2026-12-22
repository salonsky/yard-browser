package com.yardbrowser.android

import android.content.ClipData
import android.content.ContentValues
import android.content.Intent
import android.graphics.Bitmap
import android.os.Build
import android.provider.MediaStore
import android.widget.ImageView
import androidx.core.content.FileProvider
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Yard screenshots on Android: a picture of the page (never Yard's own bars),
 * then share it to WhatsApp and other apps, or save it to Photos.
 * Private tabs can't be captured, the same as Android's own screenshots.
 */
object Screenshot {

    fun take(act: MainActivity, t: Tab) {
        if (t.private) { act.notify("Screenshots are off in private tabs."); return }
        if (t.home || !t.url.startsWith("http")) { act.notify("Open a website first."); return }
        if (act.gecko.session !== t.session) return
        runCatching {
            act.gecko.capturePixels().accept({ b: Bitmap? ->
                if (b == null || b.width == 0) act.notify("Yard couldn't capture this page.")
                else show(act, t, b)
            }, { _ -> act.notify("Yard couldn't capture this page.") })
        }.onFailure { act.notify("Yard couldn't capture this page.") }
    }

    private fun fileName(): String =
        "Yard screenshot " + SimpleDateFormat("yyyy-MM-dd 'at' HH.mm.ss", Locale.US).format(Date()) + ".png"

    private fun show(act: MainActivity, t: Tab, b: Bitmap) {
        val dm = act.resources.displayMetrics
        val preview = ImageView(act).apply {
            adjustViewBounds = true
            maxHeight = (dm.heightPixels * 0.55).toInt()
            scaleType = ImageView.ScaleType.FIT_CENTER
            setImageBitmap(b)
            val pad = (12 * dm.density).toInt()
            setPadding(pad, pad, pad, 0)
            contentDescription = "Screenshot of ${t.title.ifBlank { t.url }}"
        }
        val name = fileName()
        act.dialog()
            .setTitle("Screenshot")
            .setView(preview)
            .setPositiveButton("Share") { _, _ -> share(act, b, name) }
            .setNeutralButton("Save to Photos") { _, _ -> save(act, b, name) }
            .setNegativeButton("Close", null)
            .show()
    }

    private fun share(act: MainActivity, b: Bitmap, name: String) {
        Io.bg.execute {
            val uri = runCatching {
                val dir = File(act.cacheDir, "shots").apply { mkdirs() }
                dir.listFiles()?.forEach { if (System.currentTimeMillis() - it.lastModified() > 86_400_000L) it.delete() }
                val f = File(dir, name)
                f.outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
                FileProvider.getUriForFile(act, act.packageName + ".shots", f)
            }.getOrNull()
            Net.ui {
                if (uri == null) { act.notify("Yard couldn't share that picture."); return@ui }
                val i = Intent(Intent.ACTION_SEND).setType("image/png")
                    .putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                i.clipData = ClipData.newRawUri(name, uri)
                runCatching { act.startActivity(Intent.createChooser(i, "Share screenshot")) }
            }
        }
    }

    private fun save(act: MainActivity, b: Bitmap, name: String) {
        if (Build.VERSION.SDK_INT < 29) { share(act, b, name); return }
        Io.bg.execute {
            val ok = runCatching {
                val cv = ContentValues().apply {
                    put(MediaStore.Images.Media.DISPLAY_NAME, name)
                    put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                    put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Yard")
                    put(MediaStore.Images.Media.IS_PENDING, 1)
                }
                val uri = act.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv)!!
                act.contentResolver.openOutputStream(uri)!!.use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
                act.contentResolver.update(uri, ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }, null, null)
            }.isSuccess
            Net.ui { act.notify(if (ok) "Saved to Photos (Pictures › Yard)" else "Yard couldn't save that picture.") }
        }
    }
}
