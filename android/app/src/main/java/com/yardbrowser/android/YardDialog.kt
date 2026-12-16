package com.yardbrowser.android

import android.app.AlertDialog
import android.content.Context
import android.graphics.Typeface
import android.graphics.drawable.InsetDrawable
import android.widget.Button
import android.widget.TextView

/**
 * Yard's own look for every pop-up (long-press menu, site permission
 * questions, site info, website alerts): Yard's colours, rounded corners,
 * gold buttons, instead of Android's plain grey box.
 */
class YardDialogBuilder(ctx: Context, private val pal: Palette) : AlertDialog.Builder(
    ctx, if (pal.dark || pal.private) android.R.style.Theme_Material_Dialog_Alert else android.R.style.Theme_Material_Light_Dialog_Alert
) {
    override fun create(): AlertDialog {
        val d = super.create()
        val ctx = d.context
        fun dp(v: Int) = (v * ctx.resources.displayMetrics.density).toInt()
        d.window?.setBackgroundDrawable(InsetDrawable(round(pal.surface, dp(26).toFloat(), dp(1), pal.line), dp(18), dp(24), dp(18), dp(24)))
        d.setOnShowListener { style(d) }
        return d
    }

    private fun style(d: AlertDialog) {
        val res = d.context.resources
        d.findViewById<TextView>(res.getIdentifier("alertTitle", "id", "android"))?.apply {
            setTextColor(pal.text); textSize = 19f; typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        }
        d.findViewById<TextView>(android.R.id.message)?.apply { setTextColor(pal.muted); textSize = 15f; setLineSpacing(0f, 1.15f) }
        d.listView?.apply { divider = null; selector = ripple(context, pal) }
        fun btn(b: Button?, color: Int, bold: Boolean) = b?.apply {
            setTextColor(color); isAllCaps = false; textSize = 15f
            typeface = Typeface.create("sans-serif-medium", if (bold) Typeface.BOLD else Typeface.NORMAL)
        }
        btn(d.getButton(AlertDialog.BUTTON_POSITIVE), pal.accent, true)
        btn(d.getButton(AlertDialog.BUTTON_NEGATIVE), pal.muted, false)
        btn(d.getButton(AlertDialog.BUTTON_NEUTRAL), pal.accent, false)
    }
}
