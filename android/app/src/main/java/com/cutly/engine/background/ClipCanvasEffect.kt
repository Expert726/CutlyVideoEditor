package com.cutly.engine.background

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram

/**
 * Places a clip on the canvas (Fit → scale → rotate → move, same maths as the Ratio tool's
 * Presentation + ScaleAndRotateTransformation + FrameTranslationTransformation chain) and fills
 * the uncovered area with the clip's background (blur / colour / picture) in one GL pass.
 * Used by both export and preview through CompositionBuilder. Only used when background != black.
 */
@OptIn(UnstableApi::class)
class ClipCanvasEffect(
    private val appContext: Context,
    val outWidth: Int,
    val outHeight: Int,
    val scale: Float,
    /** Normalised output offset (NDC, -1..1 spans the frame), like FrameTranslationTransformation. */
    val x: Float,
    val y: Float,
    /** Counter-clockwise degrees, like ScaleAndRotateTransformation. */
    val rotationDegrees: Float,
    val flipX: Boolean = false,
    val background: ClipBackground,
    /** In / Out / Combo animation of the clip (the background stays still). */
    val animation: com.cutly.engine.anim.ClipAnimation? = null,
    val animClock: com.cutly.engine.anim.AnimClock? = null,
) : GlEffect {
    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
        ClipCanvasShaderProgram(appContext, this, useHdr)
}
