package com.runtaeho.watchsync

import android.graphics.Bitmap
import android.graphics.BitmapFactory

object AvatarSheet {
    const val CELL = 128
    const val COLUMNS = 4
    const val FRAMES = 12
    const val MAX_BYTES = 4 * 1024 * 1024

    fun decode(bytes: ByteArray): Bitmap {
        require(bytes.size <= MAX_BYTES)
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        require(bounds.outMimeType == "image/png" && bounds.outWidth == CELL * COLUMNS &&
            bounds.outHeight == CELL * FRAMES * 3 / COLUMNS) { "Invalid avatar sheet" }
        return requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size))
    }
}
