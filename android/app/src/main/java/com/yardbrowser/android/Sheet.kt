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

/** The menu that slides up from the bottom. */
class Sheet(private val act: MainActivity) {
    private val pal = act.pal
    private val dialog = Dialog(act)
    private val body = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
    private val grid = GridLayout(act).apply { columnCount = 4 }

    init {
        val r = act.dp(26).toFloat()
        body.background = android.graphics.drawable.GradientDrawable().apply {
            setColor(pal.surface); cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
            setStroke(act.dp(1), pal.line)
        }
        body.setPadding(act.dp(12), act.dp(10), act.dp(12), act.dp(18))
        body.addView(View(act).apply {
            background = round(pal.line, act.dp(3).toFloat())
            layoutParams = lp(act.dp(40), act.dp(5)).apply { gravity = Gravity.CENTER_HORIZONTAL; bottomMargin = act.dp(10) }
        })
    }

    fun header(title: String, sub: String, action: String, on: Boolean, onAction: () -> Unit) {
        val texts = act.column(act.label(title, pal, 16f, pal.text, bold = true), act.label(sub, pal, 13f, pal.faint)).apply { layoutParams = lp(0, WRAP, 1f) }
        val star = act.row(
            act.icon(R.drawable.ic_star, pal, if (on) pal.gold else pal.muted, 20).apply { (layoutParams as LinearLayout.LayoutParams).marginEnd = act.dp(6) },
            act.label(action, pal, 14f, if (on) pal.gold else pal.text),
        ).apply {
            setPadding(act.dp(12), act.dp(8), act.dp(14), act.dp(8))
            background = ripple(act, pal, round(if (on) pal.goldSoft else pal.surface2, act.dp(18).toFloat()), act.dp(18).toFloat())
            setOnClickListener { dialog.dismiss(); onAction() }
        }
        val h = act.row(texts, star)
        h.setPadding(act.dp(8), act.dp(4), act.dp(4), act.dp(12))
        body.addView(h)
        body.addView(View(act).apply { setBackgroundColor(pal.line) }, lp(MATCH, act.dp(1)).apply { bottomMargin = act.dp(8) })
    }

    fun item(icon: Int, text: String, on: Boolean = false, onClick: () -> Unit) {
        val w = (act.resources.displayMetrics.widthPixels - act.dp(24)) / 4
        val v = act.column(
            act.icon(icon, pal, if (on) pal.gold else pal.text, 24).apply { (layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL },
            act.label(text, pal, 12f, if (on) pal.gold else pal.muted, lines = 2).apply {
                gravity = Gravity.CENTER_HORIZONTAL; layoutParams = lp(MATCH, WRAP).apply { topMargin = act.dp(8) }
            },
        )
        v.setPadding(act.dp(4), act.dp(14), act.dp(4), act.dp(10))
        v.background = ripple(act, pal, null, act.dp(16).toFloat())
        v.contentDescription = text
        v.layoutParams = GridLayout.LayoutParams().apply { width = w }
        v.setOnClickListener { dialog.dismiss(); onClick() }
        grid.addView(v)
    }

    fun show() {
        body.addView(grid)
        dialog.setContentView(body)
        val basePad = act.dp(18)
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(body) { v, insets ->
            val nav = insets.getInsets(androidx.core.view.WindowInsetsCompat.Type.navigationBars())
            v.setPadding(v.paddingLeft, v.paddingTop, v.paddingRight, basePad + nav.bottom)
            insets
        }
        dialog.window?.apply {
            setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            setGravity(Gravity.BOTTOM)
            addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
            setDimAmount(0.45f)
            attributes = attributes.apply { windowAnimations = android.R.style.Animation_InputMethod }
        }
        dialog.show()
    }
}
