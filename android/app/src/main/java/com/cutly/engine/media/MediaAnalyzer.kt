package com.cutly.engine.media

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import com.cutly.engine.background.BackgroundImageLoader
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Looks at one small frame of a photo / video (≈160 px; videos: the middle frame) and describes
 * it, so the Magic filter can suggest looks that suit it. Offline, ~30–80 ms.
 * All values are 0..1 except [warmth] (-1 cool .. 1 warm).
 */
object MediaAnalyzer {
    data class Stats(
        val brightness: Float,
        /** Spread of brightness (std dev): low = flat / hazy, high = punchy. */
        val contrast: Float,
        /** Average colourfulness (HSV saturation). */
        val saturation: Float,
        /** Red vs blue balance. */
        val warmth: Float,
        /** Share of pixels that look like sky / sea, greenery, skin. */
        val sky: Float,
        val green: Float,
        val skin: Float,
    )

    private const val SIZE = 160

    fun analyze(ctx: Context, uriString: String, isVideo: Boolean): Stats {
        val bmp = (if (isVideo) videoFrame(ctx, uriString) else BackgroundImageLoader.load(ctx, uriString, SIZE))
            ?: error("Couldn't read this media")
        try {
            return measure(bmp)
        } finally {
            bmp.recycle()
        }
    }

    private fun videoFrame(ctx: Context, uriString: String): Bitmap? {
        val r = MediaMetadataRetriever()
        try {
            val uri = Uri.parse(uriString)
            if (uri.scheme == "asset") ctx.assets.openFd(uri.path.orEmpty().removePrefix("/")).use { r.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
            else r.setDataSource(ctx, uri)
            val mid = (r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L) * 500 // µs, middle
            return if (Build.VERSION.SDK_INT >= 27) r.getScaledFrameAtTime(mid, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, SIZE, SIZE)
            else r.getFrameAtTime(mid, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
        } finally {
            runCatching { r.release() }
        }
    }

    private fun measure(src: Bitmap): Stats {
        // Work on at most SIZE px on the long side.
        val k = min(1f, SIZE.toFloat() / max(src.width, src.height))
        val bmp = if (k < 1f) Bitmap.createScaledBitmap(src, max(1, (src.width * k).roundToInt()), max(1, (src.height * k).roundToInt()), true) else src
        val w = bmp.width
        val h = bmp.height
        val px = IntArray(w * h).also { bmp.getPixels(it, 0, w, 0, 0, w, h) }
        if (bmp !== src) bmp.recycle()

        var sumY = 0.0
        var sumY2 = 0.0
        var sumS = 0.0
        var sumWarm = 0.0
        var sky = 0
        var green = 0
        var skin = 0
        for (c in px) {
            val r = (c shr 16 and 0xFF) / 255f
            val g = (c shr 8 and 0xFF) / 255f
            val b = (c and 0xFF) / 255f
            val y = 0.299f * r + 0.587f * g + 0.114f * b
            val mx = max(r, max(g, b))
            val mn = min(r, min(g, b))
            sumY += y
            sumY2 += y * y
            sumS += if (mx > 0f) (mx - mn) / mx else 0f
            sumWarm += r - b
            if (b > r + 0.08f && b >= g - 0.02f && y > 0.3f) sky++
            if (g > r + 0.04f && g > b + 0.02f) green++
            // Skin: classic YCbCr range (works across skin tones, ignores brightness).
            val cb = 128 - 37.797f * r - 74.203f * g + 112f * b
            val cr = 128 + 112f * r - 93.786f * g - 18.214f * b
            if (cb in 77f..127f && cr in 135f..172f && y > 0.15f) skin++
        }
        val n = px.size.coerceAtLeast(1).toDouble()
        val mean = sumY / n
        return Stats(
            brightness = mean.toFloat(),
            contrast = sqrt((sumY2 / n - mean * mean).coerceAtLeast(0.0)).toFloat(),
            saturation = (sumS / n).toFloat(),
            warmth = (sumWarm / n).toFloat().coerceIn(-1f, 1f),
            sky = (sky / n).toFloat(),
            green = (green / n).toFloat(),
            skin = (skin / n).toFloat(),
        )
    }
}
