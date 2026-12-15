package app.orin.data

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.io.ByteArrayOutputStream

/** The longest side an uploaded event photo keeps. */
const val MAX_IMAGE_SIDE = 1920

/** The largest an event photo may be after shrinking. The storage bucket allows 5 MB. */
const val MAX_IMAGE_BYTES = 5 * 1024 * 1024

/** Power-of-two decode step that keeps the image at or above [maxSide] on its longest side. */
fun sampleSize(width: Int, height: Int, maxSide: Int = MAX_IMAGE_SIDE): Int {
    var s = 1
    val longest = maxOf(width, height)
    while (longest / (s * 2) >= maxSide) s *= 2
    return s
}

/** Final size after scaling so the longest side is at most [maxSide]. Never scales up. */
fun fitWithin(width: Int, height: Int, maxSide: Int = MAX_IMAGE_SIDE): Pair<Int, Int> {
    val longest = maxOf(width, height)
    if (longest <= maxSide) return width to height
    val k = maxSide.toDouble() / longest
    return maxOf(1, Math.round(width * k).toInt()) to maxOf(1, Math.round(height * k).toInt())
}

/** Decodes a picked photo, scales it down and re-encodes it as a JPEG. Returns null when it is not an image. */
fun shrinkImage(source: ByteArray, quality: Int = 82): ByteArray? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(source, 0, source.size, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    val opts = BitmapFactory.Options().apply { inSampleSize = sampleSize(bounds.outWidth, bounds.outHeight) }
    val decoded = BitmapFactory.decodeByteArray(source, 0, source.size, opts) ?: return null
    val (w, h) = fitWithin(decoded.width, decoded.height)
    val scaled = if (w == decoded.width && h == decoded.height) decoded else Bitmap.createScaledBitmap(decoded, w, h, true)
    val out = ByteArrayOutputStream()
    scaled.compress(Bitmap.CompressFormat.JPEG, quality, out)
    if (scaled !== decoded) scaled.recycle()
    decoded.recycle()
    return out.toByteArray()
}
