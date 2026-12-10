package com.yardbrowser.android

import android.content.Context
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/** Yard Signature colours, dark and light. */
class Palette(val dark: Boolean) {
    val bg = if (dark) 0xFF090C12.toInt() else 0xFFF3EFE6.toInt()
    val frame = if (dark) 0xFF0E131C.toInt() else 0xFFE9E3D6.toInt()
    val surface = if (dark) 0xFF141B29.toInt() else 0xFFFFFFFF.toInt()
    val surface2 = if (dark) 0xFF1C2433.toInt() else 0xFFF1ECE2.toInt()
    val line = if (dark) 0xFF2B3442.toInt() else 0xFFDCD4C4.toInt()
    val text = if (dark) 0xFFF5F4F0.toInt() else 0xFF141B29.toInt()
    val muted = if (dark) 0xFFB5BFCE.toInt() else 0xFF5B6576.toInt()
    val faint = if (dark) 0xFF7D8798.toInt() else 0xFF8A919D.toInt()
    val gold = if (dark) 0xFFDCC18D.toInt() else 0xFFA07C43.toInt()
    val goldSoft = if (dark) 0x33DCC18D else 0x26A07C43
    val danger = if (dark) 0xFFE58A7B.toInt() else 0xFFB5442F.toInt()
    val privateTint = if (dark) 0xFF8E7CC3.toInt() else 0xFF6B57A8.toInt()

    companion object {
        fun of(ctx: Context, theme: String): Palette = Palette(
            when (theme) {
                "dark" -> true
                "light" -> false
                else -> (ctx.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
            }
        )
    }
}

fun Context.dp(v: Number): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

fun round(color: Int, radius: Float, stroke: Int = 0, strokeColor: Int = 0): GradientDrawable =
    GradientDrawable().apply {
        setColor(color); cornerRadius = radius
        if (stroke > 0) setStroke(stroke, strokeColor)
    }

/** A tappable background with a soft ripple. */
fun ripple(ctx: Context, pal: Palette, base: GradientDrawable? = null, radius: Float = ctx.dp(12).toFloat()): RippleDrawable =
    RippleDrawable(ColorStateList.valueOf(pal.goldSoft), base, round(Color.WHITE, radius))

fun Context.label(text: CharSequence, pal: Palette, size: Float = 15f, color: Int = pal.text, bold: Boolean = false, lines: Int = 1): TextView =
    TextView(this).apply {
        this.text = text
        setTextColor(color)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
        if (bold) typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        if (lines > 0) { maxLines = lines; ellipsize = TextUtils.TruncateAt.END }
    }

fun Context.icon(res: Int, pal: Palette, color: Int = pal.text, size: Int = 24): ImageView =
    ImageView(this).apply {
        setImageResource(res)
        imageTintList = ColorStateList.valueOf(color)
        layoutParams = LinearLayout.LayoutParams(dp(size), dp(size))
    }

/** A round icon button. */
fun Context.iconButton(res: Int, pal: Palette, desc: String, color: Int = pal.text, onClick: (View) -> Unit): ImageView =
    ImageView(this).apply {
        setImageResource(res)
        imageTintList = ColorStateList.valueOf(color)
        contentDescription = desc
        tooltipText = desc
        val pad = dp(11)
        setPadding(pad, pad, pad, pad)
        background = RippleDrawable(ColorStateList.valueOf(pal.goldSoft), null, round(Color.WHITE, dp(24).toFloat()))
        layoutParams = LinearLayout.LayoutParams(dp(46), dp(46))
        setOnClickListener(onClick)
    }

fun Context.row(vararg kids: View, gravity: Int = Gravity.CENTER_VERTICAL): LinearLayout =
    LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; this.gravity = gravity; kids.forEach { addView(it) } }

fun Context.column(vararg kids: View): LinearLayout =
    LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; kids.forEach { addView(it) } }

fun lp(w: Int, h: Int, weight: Float = 0f) = LinearLayout.LayoutParams(w, h, weight)
const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT
fun flp(w: Int, h: Int, gravity: Int = Gravity.NO_GRAVITY) = FrameLayout.LayoutParams(w, h, gravity)

fun View.margins(l: Int = 0, t: Int = 0, r: Int = 0, b: Int = 0): View {
    (layoutParams as? ViewGroup.MarginLayoutParams)?.setMargins(l, t, r, b)
    return this
}

/** "5 min ago", "2 h ago", "3 days ago" */
fun ago(at: Long): String {
    if (at <= 0) return ""
    val m = (System.currentTimeMillis() - at) / 60000
    return when {
        m < 1 -> "just now"
        m < 60 -> "$m min ago"
        m < 60 * 24 -> "${m / 60} h ago"
        m < 60 * 24 * 2 -> "yesterday"
        else -> "${m / (60 * 24)} days ago"
    }
}

fun prettyUrl(url: String): String =
    url.removePrefix("https://").removePrefix("http://").removePrefix("www.").trimEnd('/')
