package com.cutly.engine.composition

import android.graphics.Matrix
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.MatrixTransformation

/** Canvas-relative translation applied after Presentation and scale/rotation. */
@OptIn(UnstableApi::class)
class FrameTranslationTransformation(private val x: Float, private val y: Float) : MatrixTransformation {
    override fun getMatrix(presentationTimeUs: Long): Matrix = Matrix().apply {
        // Media3 matrix transformations use normalized output coordinates.
        postTranslate(x, y)
    }
}
