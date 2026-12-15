package com.yardbrowser.android

import android.annotation.SuppressLint
import android.content.Context
import android.view.MotionEvent
import org.mozilla.geckoview.GeckoView
import org.mozilla.geckoview.PanZoomController

/**
 * The page view, which also notices a pull down from the very top of a page
 * (pull to reload). The engine tells us at the start of each touch whether
 * the page itself could still scroll up; only when it can't does a pull count,
 * so maps, chats and boxes that scroll inside a page are never reloaded by
 * mistake.
 */
class YardGeckoView(ctx: Context) : GeckoView(ctx) {
    /** Called while pulling (distance in pixels, 0 when let go) and once more on release. */
    var onPull: ((distance: Float, released: Boolean) -> Unit)? = null

    private var canPull = false
    private var downY = 0f
    private var pulling = false

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(ev: MotionEvent): Boolean {
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                canPull = false; pulling = false; downY = ev.y
                // The engine gets the touch here (once), and answers whether
                // the page is already at its top.
                onTouchEventForDetailResult(ev).accept({ r ->
                    if (r == null) return@accept
                    val handled = r.handledResult() == PanZoomController.INPUT_RESULT_HANDLED ||
                        r.handledResult() == PanZoomController.INPUT_RESULT_UNHANDLED
                    val atTop = (r.scrollableDirections() and PanZoomController.SCROLLABLE_FLAG_TOP) == 0
                    val vertical = (r.overscrollDirections() and PanZoomController.OVERSCROLL_FLAG_VERTICAL) != 0
                    canPull = handled && atTop && vertical
                }, { _ -> })
                return true
            }
            MotionEvent.ACTION_POINTER_DOWN -> { canPull = false; if (pulling) { pulling = false; onPull?.invoke(0f, false) } }
            MotionEvent.ACTION_MOVE -> if (canPull && ev.pointerCount == 1) {
                val d = ev.y - downY
                if (d > 0) { pulling = true; onPull?.invoke(d, false) }
                else if (pulling) { pulling = false; onPull?.invoke(0f, false) }
                if (d < 0) canPull = false
            }
            MotionEvent.ACTION_UP -> if (pulling) { pulling = false; onPull?.invoke(ev.y - downY, true) }
            MotionEvent.ACTION_CANCEL -> if (pulling) { pulling = false; onPull?.invoke(0f, false) }
        }
        return super.onTouchEvent(ev)
    }
}
