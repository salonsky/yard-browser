package com.yardbrowser.android

import android.app.Dialog
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.GridLayout
import android.widget.LinearLayout
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

/** "Your browser": the controls sheet that slides up from More. */
class Sheet(private val act: MainActivity, title: String = "Your browser") {
    private val pal = act.pal
    private val dialog = Dialog(act)
    private val body = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
    private val strip = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL }
    private val grid = GridLayout(act).apply { columnCount = 3 }

    init {
        val r = act.dp(28).toFloat()
        body.background = android.graphics.drawable.GradientDrawable().apply {
            setColor(pal.surface); cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
        }
        body.setPadding(act.dp(18), act.dp(12), act.dp(18), act.dp(22))
        body.addView(View(act).apply {
            background = round(pal.faint, act.dp(3).toFloat())
            alpha = 0.6f
            layoutParams = lp(act.dp(36), act.dp(4)).apply { gravity = Gravity.CENTER_HORIZONTAL; bottomMargin = act.dp(10) }
        })
        body.addView(act.row(
            act.label(title, pal, 19f, pal.text, bold = true).apply { layoutParams = lp(0, WRAP, 1f) },
            act.iconButton(R.drawable.ic_close, pal, "Close menu", pal.muted) { dialog.dismiss() },
        ))
    }

    /** The page you're on, with its bookmark button. */
    fun header(title: String, sub: String, action: String, on: Boolean, onAction: () -> Unit) {
        val texts = act.column(act.label(title, pal, 15f, pal.text, bold = true), act.label(sub, pal, 12f, pal.muted)).apply { layoutParams = lp(0, WRAP, 1f) }
        val star = act.row(
            act.icon(R.drawable.ic_star, pal, pal.accent, 18).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(6) },
            act.label(action, pal, 13f, pal.accent, bold = true),
        ).apply {
            setPadding(act.dp(12), act.dp(8), act.dp(14), act.dp(8))
            background = ripple(act, pal, round(if (on) pal.goldSoft else pal.bg, act.dp(18).toFloat(), act.dp(1), pal.line), act.dp(18).toFloat())
            contentDescription = if (on) "Remove bookmark" else "Bookmark this page"
            setOnClickListener { dialog.dismiss(); onAction() }
        }
        val h = act.row(texts, star)
        h.setPadding(act.dp(14), act.dp(12), act.dp(10), act.dp(12))
        h.background = round(pal.bg, act.dp(18).toFloat(), act.dp(1), pal.line)
        body.addView(h, lp(MATCH, WRAP).apply { topMargin = act.dp(10) })
    }

    /** Small round buttons for the page (Forward, Reload, Find, Copy link, Share). */
    fun quick(icon: Int, text: String, enabled: Boolean = true, onClick: () -> Unit) {
        val b = act.iconButton(icon, pal, text, if (enabled) pal.text else pal.faint) { dialog.dismiss(); onClick() }
        b.isEnabled = enabled
        b.background = ripple(act, pal, round(pal.bg, act.dp(23).toFloat(), act.dp(1), pal.line), act.dp(23).toFloat())
        strip.addView(act.column(b, act.label(text, pal, 11f, pal.muted).apply { gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(4) } }).apply {
            gravity = Gravity.CENTER_HORIZONTAL
            (b.layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL
        }, lp(0, WRAP, 1f))
    }

    fun item(icon: Int, text: String, on: Boolean = false, onClick: () -> Unit) {
        val w = (act.resources.displayMetrics.widthPixels - act.dp(36)) / 3
        val v = act.column(
            act.icon(icon, pal, pal.accent, 22).apply { (layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL },
            act.label(text, pal, 12f, if (on) pal.accent else pal.text, lines = 2).apply {
                gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(8) }
            },
        )
        v.setPadding(act.dp(4), act.dp(14), act.dp(4), act.dp(12))
        v.background = ripple(act, pal, round(if (on) pal.goldSoft else pal.bg, act.dp(15).toFloat(), act.dp(1), if (on) pal.accent else pal.line), act.dp(15).toFloat())
        v.contentDescription = text
        v.layoutParams = GridLayout.LayoutParams().apply { width = w - act.dp(8); setMargins(act.dp(4), act.dp(4), act.dp(4), act.dp(4)) }
        v.setOnClickListener { dialog.dismiss(); onClick() }
        grid.addView(v)
    }

    fun show() {
        if (strip.childCount > 0) body.addView(strip, lp(MATCH, WRAP).apply { topMargin = act.dp(14) })
        body.addView(grid, lp(MATCH, WRAP).apply { topMargin = act.dp(12) })
        body.addView(act.row(
            act.icon(R.drawable.ic_shield, pal, pal.muted, 14).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(8) },
            act.label(if (pal.private) "Private tab: pages and searches here aren't kept." else "Strict tracking protection is on.", pal, 12f, pal.muted),
        ).apply { setPadding(act.dp(6), act.dp(14), 0, 0) })
        dialog.setContentView(body)
        val basePad = act.dp(22)
        ViewCompat.setOnApplyWindowInsetsListener(body) { v, insets ->
            val nav = insets.getInsets(WindowInsetsCompat.Type.navigationBars())
            v.setPadding(v.paddingLeft, v.paddingTop, v.paddingRight, basePad + nav.bottom)
            insets
        }
        dialog.window?.apply {
            setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            setGravity(Gravity.BOTTOM)
            addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
            setDimAmount(0.45f)
            attributes = attributes.apply { windowAnimations = if (act.reduceMotion()) 0 else android.R.style.Animation_InputMethod }
        }
        dialog.show()
    }
}
