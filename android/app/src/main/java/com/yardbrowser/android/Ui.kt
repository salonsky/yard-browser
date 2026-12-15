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

/**
 * Yard design tokens: warm porcelain (light), midnight (dark) and amethyst
 * (private). Accent colours are chosen to stay readable: antique gold on
 * light backgrounds, champagne gold on dark ones (contrast checked).
 */
class Palette(val dark: Boolean, val private: Boolean = false) {
    private fun pick(light: Long, dark: Long, priv: Long) = (if (private) priv else if (this.dark) dark else light).toInt()

    val bg = pick(0xFFF4F1EB, 0xFF101620, 0xFF161324)
    val frame = bg
    val surface = pick(0xFFFFFDFA, 0xFF1A2330, 0xFF211D32)
    val surface2 = pick(0xFFEDE5D8, 0xFF283140, 0xFF342947)
    val soft = surface2
    val line = pick(0x1A192A40, 0x14FFFFFF, 0x17FFFFFF)
    val text = pick(0xFF182332, 0xFFF4F2ED, 0xFFF5F1FF)
    val muted = pick(0xFF5E6875, 0xFFA9B4C4, 0xFFB6ADC9)
    val faint = pick(0xFF646E7A, 0xFF7F8A9A, 0xFF8C83A3)
    /** Accent for text and icons (readable on bg and surface). */
    val accent = pick(0xFF896326, 0xFFE1C28B, 0xFFC6ADFF)
    val gold = accent
    val champagne = 0xFFD9B77B.toInt()
    val goldSoft = pick(0x26896326, 0x33E1C28B, 0x33C6ADFF).toInt()
    val navy = 0xFF142134.toInt()
    val onNavy = 0xFFF5F1E9.toInt()
    val onNavyGold = 0xFFE1C28B.toInt()
    val danger = pick(0xFFB5442F, 0xFFE58A7B, 0xFFF0A0B0)
    val privateTint = pick(0xFF6B57A8, 0xFFB7A0F5, 0xFFC6ADFF)
    /** The main button: navy with champagne text, lavender in private. */
    val primary = pick(0xFF142134, 0xFFE1C28B, 0xFFC7B1F7)
    val onPrimary = pick(0xFFF4E1BF, 0xFF101620, 0xFF241A37)

    companion object {
        fun isDark(ctx: Context, theme: String) = when (theme) {
            "dark" -> true
            "light" -> false
            else -> (ctx.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
        }
        fun of(ctx: Context, theme: String, private: Boolean = false): Palette = Palette(isDark(ctx, theme), private)
    }
}

/** True when the phone is set to remove animations. */
fun Context.reduceMotion(): Boolean =
    android.provider.Settings.Global.getFloat(contentResolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f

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

/** Yard's mark: the gold Y on a navy rounded square. */
fun Context.brandmark(pal: Palette, size: Int = 45, radius: Int = 15): ImageView = ImageView(this).apply {
    setImageResource(R.drawable.ic_y)
    imageTintList = ColorStateList.valueOf(pal.onNavyGold)
    background = round(pal.navy, dp(radius).toFloat())
    val pad = dp(size) / 6
    setPadding(pad, pad, pad, pad)
    layoutParams = LinearLayout.LayoutParams(dp(size), dp(size))
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
}

/** Small spaced capitals above a title ("YARD SEARCH"). */
fun Context.eyebrow(text: String, color: Int): TextView = TextView(this).apply {
    this.text = text.uppercase()
    setTextColor(color)
    setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f)
    typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
    letterSpacing = 0.15f
}

/** A rounded pill button, filled when selected. */
fun Context.pill(text: String, pal: Palette, selected: Boolean, onClick: () -> Unit): TextView = TextView(this).apply {
    this.text = text
    setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
    setTextColor(if (selected) pal.accent else pal.muted)
    if (selected) typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
    gravity = Gravity.CENTER
    minHeight = dp(36)
    setPadding(dp(14), 0, dp(14), 0)
    background = ripple(this@pill, pal, round(if (selected) pal.soft else pal.surface, dp(20).toFloat(), dp(1), if (selected) pal.accent else pal.line), dp(20).toFloat())
    contentDescription = text
    isSelected = selected
    setOnClickListener { onClick() }
}

/** Section title with an optional action on the right ("Quick access   Edit"). */
fun Context.sectionHead(title: String, pal: Palette, action: String? = null, onAction: (() -> Unit)? = null): LinearLayout {
    val r = row(label(title, pal, 15f, pal.text, bold = true).apply { layoutParams = lp(0, WRAP, 1f) })
    if (action != null) r.addView(label(action, pal, 13f, pal.accent, bold = true).apply {
        setPadding(dp(12), dp(10), dp(4), dp(10))
        background = ripple(this@sectionHead, pal, null, dp(16).toFloat())
        setOnClickListener { onAction?.invoke() }
    })
    r.layoutParams = lp(MATCH, WRAP).apply { topMargin = dp(22); bottomMargin = dp(8) }
    return r
}

/** A row that also notices a sideways swipe (used by the Yard bar to change tabs). */
class SwipeBar(ctx: Context, private val onSwipe: (Int) -> Unit) : LinearLayout(ctx) {
    private var downX = 0f
    private var downY = 0f
    private var swiping = false
    private val slop = ctx.dp(36)

    private fun track(e: android.view.MotionEvent) {
        when (e.actionMasked) {
            android.view.MotionEvent.ACTION_DOWN -> { downX = e.x; downY = e.y; swiping = false }
            android.view.MotionEvent.ACTION_MOVE -> {
                val dx = kotlin.math.abs(e.x - downX); val dy = kotlin.math.abs(e.y - downY)
                if (!swiping && dx > slop && dx > dy * 2) swiping = true
            }
        }
    }

    override fun onInterceptTouchEvent(e: android.view.MotionEvent): Boolean { track(e); return swiping }

    @android.annotation.SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: android.view.MotionEvent): Boolean {
        track(e)
        if ((e.actionMasked == android.view.MotionEvent.ACTION_UP) && swiping) {
            swiping = false
            onSwipe(if (e.x < downX) 1 else -1)
        }
        if (e.actionMasked == android.view.MotionEvent.ACTION_CANCEL) swiping = false
        return true
    }
}

/** A card you can swipe sideways to dismiss (tabs). Taps still open it. */
class SwipeCard(ctx: Context, private val onAway: () -> Unit) : LinearLayout(ctx) {
    private var downX = 0f
    private var downY = 0f
    private var swiping = false
    private var cancelled = false
    private val slop = ctx.dp(24)

    init { orientation = VERTICAL }

    private fun track(e: android.view.MotionEvent) {
        when (e.actionMasked) {
            android.view.MotionEvent.ACTION_DOWN -> { downX = e.rawX; downY = e.rawY; swiping = false; cancelled = false }
            android.view.MotionEvent.ACTION_MOVE -> {
                val dx = kotlin.math.abs(e.rawX - downX); val dy = kotlin.math.abs(e.rawY - downY)
                if (!swiping && dx > slop && dx > dy * 2) { swiping = true; parent?.requestDisallowInterceptTouchEvent(true) }
            }
        }
    }

    override fun onInterceptTouchEvent(e: android.view.MotionEvent): Boolean { track(e); return swiping }

    @android.annotation.SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: android.view.MotionEvent): Boolean {
        track(e)
        if (!swiping) return super.onTouchEvent(e)
        if (!cancelled) {
            // No tap after a swipe.
            val c = android.view.MotionEvent.obtain(e); c.action = android.view.MotionEvent.ACTION_CANCEL
            super.onTouchEvent(c); c.recycle(); cancelled = true; isPressed = false
        }
        val dx = e.rawX - downX
        when (e.actionMasked) {
            android.view.MotionEvent.ACTION_MOVE -> {
                translationX = dx
                alpha = 1f - minOf(0.8f, kotlin.math.abs(dx) / maxOf(1, width))
            }
            android.view.MotionEvent.ACTION_UP, android.view.MotionEvent.ACTION_CANCEL -> {
                swiping = false
                if (e.actionMasked == android.view.MotionEvent.ACTION_UP && kotlin.math.abs(dx) > width * 0.35f) {
                    animate().translationX(if (dx > 0) width * 1.2f else -width * 1.2f).alpha(0f).setDuration(150)
                        .withEndAction { onAway() }.start()
                } else animate().translationX(0f).alpha(1f).setDuration(150).start()
            }
        }
        return true
    }
}
