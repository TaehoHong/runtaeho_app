package com.runtaeho.wear

import android.graphics.*
import android.graphics.drawable.Drawable
import android.os.SystemClock
import com.runtaeho.watchsync.AvatarSheet

/** Draw directly from one decoded sheet. Schedule only the next visible frame. */
class RunAvatarDrawable(val sheet: Bitmap) : Drawable(), Runnable {
    enum class Motion(val first: Int, val durationMs: Long, val steps: Int = AvatarSheet.FRAMES) {
        IDLE(0, 2560), MOVE(12, 640, 8), FINISH(24, 1280)
    }
    private val source = Rect()
    private val paint = Paint()
    private var motion = Motion.IDLE
    private var started = SystemClock.uptimeMillis()
    private var playing = false

    fun play(next: Motion) {
        if (motion != next) {
            motion = next
            started = SystemClock.uptimeMillis()
        }
        playing = true
        invalidateSelf()
    }

    fun stop() {
        playing = false
        unscheduleSelf(this)
    }

    override fun run() = invalidateSelf()

    override fun draw(canvas: Canvas) {
        val elapsed = (SystemClock.uptimeMillis() - started).coerceAtLeast(0)
        val phase = if (motion == Motion.FINISH) elapsed.coerceAtMost(motion.durationMs - 1) else elapsed % motion.durationMs
        val step = (phase * motion.steps / motion.durationMs).toInt()
        // Round up to the first cell containing this step in the 12-cell block.
        val frame = motion.first + (step * AvatarSheet.FRAMES + motion.steps - 1) / motion.steps
        val x = frame % AvatarSheet.COLUMNS * AvatarSheet.CELL
        val y = frame / AvatarSheet.COLUMNS * AvatarSheet.CELL
        source.set(x, y, x + AvatarSheet.CELL, y + AvatarSheet.CELL)
        canvas.drawBitmap(sheet, source, bounds, paint)
        if (playing && (motion != Motion.FINISH || elapsed < motion.durationMs)) {
            unscheduleSelf(this)
            val nextFrame = elapsed * motion.steps / motion.durationMs + 1
            scheduleSelf(this, started + (nextFrame * motion.durationMs + motion.steps - 1) / motion.steps)
        }
    }

    override fun setAlpha(alpha: Int) { paint.alpha = alpha }
    override fun setColorFilter(filter: ColorFilter?) { paint.colorFilter = filter }
    @Deprecated("Required by Drawable")
    override fun getOpacity() = PixelFormat.TRANSLUCENT
}
