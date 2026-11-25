package com.cutly.engine.text

import android.content.Context
import android.graphics.Bitmap
import androidx.annotation.OptIn
import androidx.media3.common.OverlaySettings
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.StaticOverlaySettings
import com.cutly.engine.text.TextAnimation
import com.cutly.engine.text.TextBitmapRenderer
import com.cutly.engine.text.TextStyleSpec

/**
 * A text item on the output timeline, visible only between startUs and endUs.
 * x, y are -1..1 (0,0 = centre, y = 1 is top) = where the text's centre goes, like the project JSON.
 * The bitmap is drawn once (font, colour, box, outline, shadow, alignment); visibility is just
 * opacity, so nothing is re-uploaded per frame. Preview and export both use this class.
 */
@OptIn(UnstableApi::class)
class TimedTextOverlay(
    ctx: Context,
    text: String,
    private val startUs: Long,
    private val endUs: Long,
    sizePx1080: Float,
    color: Int,
    private val x: Float,
    private val y: Float,
    /** Clockwise degrees (project JSON). Media3 rotates counter-clockwise, hence the minus. */
    private val rotationCw: Float,
    style: TextStyleSpec,
    /** Output short side / 1080. */
    scale: Float,
    private val animateIn: Boolean = false,
    /** In / Out / Loop (TextItem.animation); null = static. */
    private val animation: TextAnimation? = null,
) : BitmapOverlay() {

    private val bitmap: Bitmap = TextBitmapRenderer.render(ctx, text, sizePx1080, color, style, scale)
    private val lengthMs = ((endUs - startUs) / 1000).coerceAtLeast(1)

    // Typewriter / wipe: the text bitmap cut at REVEAL_STEPS widths (from the right for RTL text).
    private val rtl = text.any { Character.getDirectionality(it).let { d -> d == Character.DIRECTIONALITY_RIGHT_TO_LEFT || d == Character.DIRECTIONALITY_RIGHT_TO_LEFT_ARABIC } }
    private val reveals: Array<Bitmap?> = arrayOfNulls(REVEAL_STEPS)
    private fun revealed(share: Float): Bitmap {
        val step = (share * REVEAL_STEPS).toInt().coerceIn(1, REVEAL_STEPS)
        if (step == REVEAL_STEPS) return bitmap
        return reveals[step] ?: Bitmap.createBitmap(bitmap.width, bitmap.height, Bitmap.Config.ARGB_8888).also { out ->
            val w = (bitmap.width * step / REVEAL_STEPS.toFloat()).toInt().coerceAtLeast(1)
            val src = if (rtl) android.graphics.Rect(bitmap.width - w, 0, bitmap.width, bitmap.height) else android.graphics.Rect(0, 0, w, bitmap.height)
            android.graphics.Canvas(out).drawBitmap(bitmap, src, src, null) // same size: position stays fixed
            reveals[step] = out
        }
    }
    private var lastReveal = 1f

    private fun settings(alpha: Float, yOffset: Float = 0f): OverlaySettings = StaticOverlaySettings.Builder()
        .setBackgroundFrameAnchor(x, y + yOffset)
        .setOverlayFrameAnchor(0f, 0f)
        .setRotationDegrees(-rotationCw)
        .setAlphaScale(alpha)
        .build()

    private val shown = settings(1f)
    private val hidden = settings(0f)
    private val hiddenAbove = settings(0f, -0.12f)

    override fun getBitmap(presentationTimeUs: Long): Bitmap {
        val a = animation ?: return bitmap
        if (!a.usesReveal || presentationTimeUs !in startUs..endUs) return bitmap
        lastReveal = a.at((presentationTimeUs - startUs) / 1000, lengthMs).reveal
        return if (lastReveal >= 1f) bitmap else revealed(lastReveal)
    }

    override fun getOverlaySettings(presentationTimeUs: Long): OverlaySettings {
        animation?.let { a ->
            if (presentationTimeUs !in startUs..endUs) return hidden
            val f = a.at((presentationTimeUs - startUs) / 1000, lengthMs)
            return StaticOverlaySettings.Builder()
                .setBackgroundFrameAnchor(x + f.dx, y + f.dy)
                .setOverlayFrameAnchor(0f, 0f)
                .setScale(f.scale, f.scale)
                .setRotationDegrees(-rotationCw + f.rotation)
                .setAlphaScale(f.alpha.coerceIn(0f, 1f))
                .build()
        }
        if (presentationTimeUs !in startUs..endUs) return if (animateIn) hiddenAbove else hidden
        if (!animateIn) return shown

        val progress = ((presentationTimeUs - startUs).toFloat() / ENTRANCE_DURATION_US).coerceIn(0f, 1f)
        if (progress >= 1f) return shown
        val eased = 1f - (1f - progress) * (1f - progress) * (1f - progress)
        return settings(eased, -0.12f * (1f - eased))
    }

    private companion object {
        const val ENTRANCE_DURATION_US = 650_000f
        const val REVEAL_STEPS = 24
    }
}
