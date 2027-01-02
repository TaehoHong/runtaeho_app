package com.runtaeho.wear

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.*
import android.os.SystemClock
import android.view.View

/** Reuse the three countdown digits without carrying a hold across sessions or interruptions. */
internal class FinishHold {
    private var session: String? = null
    private var startedAt = 0L

    fun begin(id: String, now: Long) {
        session = id
        startedAt = now
    }

    fun cancel() { session = null }

    fun advance(id: String?, now: Long): Int? {
        if (session == null || session != id) {
            cancel()
            return null
        }
        val remaining = RunCountdown.digit(now - startedAt)
        if (remaining == 0) cancel()
        return remaining
    }
}

internal object RunCountdown {
    fun digit(elapsedMs: Long) = (3L - elapsedMs / 1000).coerceAtLeast(0).toInt()

    fun scale(elapsedMs: Long, animated: Boolean): Float {
        if (!animated) return 1f
        val phase = elapsedMs % 1000
        val intro = (1f - phase / 230f).coerceAtLeast(0f)
        val outro = ((phase - 860) / 140f).coerceAtLeast(0f)
        return 1f + .12f * intro * intro * intro - .10f * outro * outro
    }
}

@SuppressLint("ViewConstructor") // Created only by RunActivity with a per-start completion callback.
internal class RunCountdownView(context: Context, accent: Int, private val onComplete: () -> Unit) :
    View(context), Runnable {
    // Centered Cafe24PROUP outlines from the approved countdown artwork.
    private val digits = arrayOf(
        glyph(312, 794, -138, 844, -138, -364, -312, -344, -312, -744, 312, -844),
        glyph(118, -149, 118, -457, -152, -427, -152, -263, -602, -213, -602, -635, -326, -665,
            -326, -783, 202, -841, 202, -707, 560, -745, 560, -73, 272, -41, 272, 217,
            -152, 265, -152, 427, 602, 343, 602, 707, -602, 841, -602, 173, -294, 141,
            -294, -103),
        glyph(139, -209, 139, -457, -131, -427, -131, -283, -581, -233, -581, -635, -305, -665,
            -305, -783, 223, -841, 223, -707, 581, -745, 581, -125, 293, -93, 293, 43,
            581, 13, 581, 635, 245, 671, 245, 783, -283, 841, -283, 711, -581, 745,
            -581, 365, -131, 315, -131, 449, 131, 419, 131, 175, -273, 221, -273, -163)
    )
    private val gradient = LinearGradient(0f, 1f, .93f, 0f,
        intArrayOf(accent, Color.rgb(119, 255, 173), Color.rgb(196, 255, 132)),
        floatArrayOf(0f, .53f, 1f), Shader.TileMode.CLAMP)
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = gradient }
    private val bounds = RectF()
    private var digit = 0
    private var zoom = 1f
    private var startedAt = 0L

    init {
        setBackgroundColor(Color.rgb(3, 4, 4))
        keepScreenOn = true
        accessibilityLiveRegion = ACCESSIBILITY_LIVE_REGION_POLITE
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        startedAt = SystemClock.uptimeMillis()
        run()
    }

    override fun onDetachedFromWindow() {
        removeCallbacks(this)
        super.onDetachedFromWindow()
    }

    override fun run() {
        val elapsed = SystemClock.uptimeMillis() - startedAt
        val next = RunCountdown.digit(elapsed)
        if (next == 0) {
            onComplete()
            return
        }
        if (digit != next) {
            digit = next
            contentDescription = "${digit}초"
            digits[digit - 1].computeBounds(bounds, true)
            gradient.setLocalMatrix(Matrix().apply {
                setRectToRect(RectF(0f, 0f, 1f, 1f), bounds, Matrix.ScaleToFit.FILL)
            })
        }
        val animated = ValueAnimator.areAnimatorsEnabled()
        zoom = RunCountdown.scale(elapsed, animated)
        invalidate()
        val phase = elapsed % 1000
        if (animated && (phase < 230 || phase >= 860)) postOnAnimation(this)
        else postDelayed(this, (if (animated) 860 else 1000) - phase)
    }

    override fun onDraw(canvas: Canvas) {
        val scale = width * .64f * zoom / bounds.height()
        canvas.translate(width / 2f, height / 2f)
        canvas.scale(scale, scale)
        canvas.drawPath(digits[digit - 1], paint)
    }

    private fun glyph(vararg points: Int) = Path().apply {
        moveTo(points[0].toFloat(), points[1].toFloat())
        for (i in 2 until points.size step 2) lineTo(points[i].toFloat(), points[i + 1].toFloat())
        close()
    }
}
