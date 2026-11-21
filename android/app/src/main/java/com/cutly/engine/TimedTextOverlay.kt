package com.cutly.engine

import android.content.Context
import android.graphics.Bitmap
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.StaticOverlaySettings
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
) : BitmapOverlay() {

    private val bitmap: Bitmap = TextBitmapRenderer.render(ctx, text, sizePx1080, color, style, scale)

    private fun settings(alpha: Float) = StaticOverlaySettings.Builder()
        .setBackgroundFrameAnchor(x, y)
        .setOverlayFrameAnchor(0f, 0f)
        .setRotationDegrees(-rotationCw)
        .setAlphaScale(alpha)
        .build()

    private val shown = settings(1f)
    private val hidden = settings(0f)

    override fun getBitmap(presentationTimeUs: Long): Bitmap = bitmap

    override fun getOverlaySettings(presentationTimeUs: Long) =
        if (presentationTimeUs in startUs..endUs) shown else hidden
}
