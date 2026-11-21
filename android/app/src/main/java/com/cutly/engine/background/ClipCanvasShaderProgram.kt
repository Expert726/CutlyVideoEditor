package com.cutly.engine.background

import android.content.Context
import android.graphics.Color
import android.opengl.GLES20
import android.opengl.Matrix
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import com.cutly.engine.anim.AnimShaders
import kotlin.math.abs
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * GL side of [ClipCanvasEffect]. Per frame:
 *  1. background into the output:   colour = clear · picture = cover-cropped texture ·
 *     blur = clip cover-cropped, halved n times (cheap box filter), 9-tap Gaussian H+V at that
 *     tiny size, then upscaled with linear filtering (blur cost does not grow with output size)
 *  2. the clip on top with its transform.
 * The background is skipped when the clip covers the whole frame.
 */
@OptIn(UnstableApi::class)
internal class ClipCanvasShaderProgram(
    private val appContext: Context,
    private val p: ClipCanvasEffect,
    useHdr: Boolean,
) : BaseGlShaderProgram(useHdr, /* texturePoolCapacity= */ 1) {

    private val copy = GlProgram(VERTEX, FRAGMENT_COPY)
    private val blur = GlProgram(VERTEX, FRAGMENT_BLUR)
    private val animated = if (p.animation != null) GlProgram(AnimShaders.VERTEX, AnimShaders.FRAGMENT) else null
    private var inputW = 0
    private var inputH = 0

    // Blur chain: levels[i] is the frame at 1 / 2^(i+1) size; tmp is for the horizontal pass.
    private val levelTex = mutableListOf<Int>()
    private val levelFbo = mutableListOf<Int>()
    private val levelSize = mutableListOf<Size>()
    private var tmpTex = 0
    private var tmpFbo = 0
    private var blurSigmaSmall = 0f

    private var pictureTex = 0
    private var pictureAspect = 1f

    override fun configure(inputWidth: Int, inputHeight: Int): Size {
        inputW = inputWidth
        inputH = inputHeight
        when (val bg = p.background) {
            is ClipBackground.Blur -> if (levelTex.isEmpty()) createBlurChain(bg.level)
            is ClipBackground.Picture -> if (pictureTex == 0) loadPicture(bg.uri)
            is ClipBackground.Solid -> Unit
        }
        return Size(p.outWidth, p.outHeight)
    }

    override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
        try {
            val outFbo = IntArray(1).also { GLES20.glGetIntegerv(GLES20.GL_FRAMEBUFFER_BINDING, it, 0) }[0]
            val clock = p.animClock
            val anim = if (p.animation != null && clock != null) p.animation.at(clock.localMs(presentationTimeUs), clock.clipDurationMs) else null
            val moving = anim != null && !anim.isIdentity
            if (moving || !clipCoversFrame()) drawBackground(inputTexId, outFbo)
            GlUtil.focusFramebufferUsingCurrentContext(outFbo, p.outWidth, p.outHeight)
            if (moving && animated != null) {
                // Same placement as clipMatrix(), plus the animation's move / zoom / turn / fade / blur.
                val (fw, fh) = fitSize()
                val f = anim!!.copy(rotation = anim.rotation + p.rotationDegrees, scale = anim.scale * p.scale)
                val m = AnimShaders.matrix(f, p.outWidth, p.outHeight, fw / 2f, fh / 2f) { Matrix.translateM(it, 0, p.x, p.y, 0f); if (p.flipX) Matrix.scaleM(it, 0, -1f, 1f, 1f) }
                AnimShaders.draw(animated, inputTexId, m, anim, inputW, inputH)
            } else {
                draw(copy, inputTexId, clipMatrix(), FULL_UV)
            }
            GlUtil.checkGlError()
        } catch (e: Exception) {
            throw VideoFrameProcessingException(e, presentationTimeUs)
        }
    }

    // ---- background ----

    private fun drawBackground(inputTexId: Int, outFbo: Int) {
        val outAspect = p.outWidth.toFloat() / p.outHeight
        when (val bg = p.background) {
            is ClipBackground.Solid -> {
                GlUtil.focusFramebufferUsingCurrentContext(outFbo, p.outWidth, p.outHeight)
                GLES20.glClearColor(Color.red(bg.argb) / 255f, Color.green(bg.argb) / 255f, Color.blue(bg.argb) / 255f, 1f)
                GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
            }
            is ClipBackground.Picture -> {
                GlUtil.focusFramebufferUsingCurrentContext(outFbo, p.outWidth, p.outHeight)
                GLES20.glClearColor(0f, 0f, 0f, 1f)
                GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
                // Bitmaps are uploaded top row first: flip V.
                if (pictureTex != 0) draw(copy, pictureTex, IDENTITY, flipV(coverUv(pictureAspect, outAspect)))
            }
            is ClipBackground.Blur -> {
                // 1) cover-crop + halve down to the smallest level (each halving averages 2x2 px).
                for (i in levelTex.indices) {
                    GlUtil.focusFramebufferUsingCurrentContext(levelFbo[i], levelSize[i].width, levelSize[i].height)
                    if (i == 0) draw(copy, inputTexId, IDENTITY, coverUv(inputW.toFloat() / inputH, outAspect))
                    else draw(copy, levelTex[i - 1], IDENTITY, FULL_UV)
                }
                // 2) separable Gaussian at the small size.
                val last = levelTex.lastIndex
                val s = levelSize[last]
                val spacing = blurSigmaSmall / 2f // 9 taps at ±4 spacings = ±2 sigma
                GlUtil.focusFramebufferUsingCurrentContext(tmpFbo, s.width, s.height)
                blur.use()
                blur.setFloatsUniform("uStep", floatArrayOf(spacing / s.width, 0f))
                draw(blur, levelTex[last], IDENTITY, FULL_UV)
                GlUtil.focusFramebufferUsingCurrentContext(levelFbo[last], s.width, s.height)
                blur.setFloatsUniform("uStep", floatArrayOf(0f, spacing / s.height))
                draw(blur, tmpTex, IDENTITY, FULL_UV)
                // 3) upscale (linear filtering smooths it further).
                GlUtil.focusFramebufferUsingCurrentContext(outFbo, p.outWidth, p.outHeight)
                draw(copy, levelTex[last], IDENTITY, FULL_UV)
            }
        }
    }

    private fun createBlurChain(level: Int) {
        val shortSide = min(p.outWidth, p.outHeight).toFloat()
        val sigma = ClipBackground.BLUR_SIGMA_1080[level - 1] * shortSide / 1080f
        // Halve until the remaining sigma is ~2-3.5 px: cheap and still smooth.
        val halvings = (ln(sigma / 2f) / ln(2f)).toInt().coerceIn(1, 5)
        blurSigmaSmall = sigma / (1 shl halvings)
        var w = p.outWidth
        var h = p.outHeight
        repeat(halvings) {
            w = max(4, w / 2)
            h = max(4, h / 2)
            val tex = newTexture(w, h)
            levelTex += tex
            levelFbo += GlUtil.createFboForTexture(tex)
            levelSize += Size(w, h)
        }
        tmpTex = newTexture(w, h)
        tmpFbo = GlUtil.createFboForTexture(tmpTex)
    }

    private fun loadPicture(uri: String) {
        val maxSide = max(p.outWidth, p.outHeight)
        val bmp = BackgroundImageLoader.load(appContext, uri, maxSide)
        if (bmp == null) {
            Log.w("Cutly", "background picture could not be loaded: $uri")
            return
        }
        pictureAspect = bmp.width.toFloat() / bmp.height
        pictureTex = GlUtil.createTexture(bmp)
        setLinear(pictureTex)
        bmp.recycle()
    }

    // ---- clip placement ----

    /** Fit size of the input inside the output, in output pixels. */
    private fun fitSize(): Pair<Float, Float> {
        val src = inputW.toFloat() / inputH
        val dst = p.outWidth.toFloat() / p.outHeight
        return if (src > dst) p.outWidth.toFloat() to p.outWidth / src else p.outHeight * src to p.outHeight.toFloat()
    }

    /** NDC = translate(x, y) · pixelsToNdc · rotate · scale · (unit quad → fit size). */
    private fun clipMatrix(): FloatArray {
        val (fw, fh) = fitSize()
        val m = FloatArray(16).also { Matrix.setIdentityM(it, 0) }
        Matrix.translateM(m, 0, p.x, p.y, 0f)
        Matrix.scaleM(m, 0, 2f / p.outWidth, 2f / p.outHeight, 1f)
        Matrix.rotateM(m, 0, p.rotationDegrees, 0f, 0f, 1f)
        Matrix.scaleM(m, 0, (if (p.flipX) -1f else 1f) * p.scale * fw / 2f, p.scale * fh / 2f, 1f)
        return m
    }

    private fun clipCoversFrame(): Boolean {
        val turns = p.rotationDegrees / 90f
        if (abs(turns - turns.roundToInt()) > 0.001f) return false // free rotation never covers exactly
        val quarterTurns = ((turns.roundToInt() % 4) + 4) % 4
        val (fw, fh) = fitSize()
        val (w, h) = if (quarterTurns % 2 == 0) fw to fh else fh to fw
        val halfX = p.scale * w / p.outWidth // half extent in NDC
        val halfY = p.scale * h / p.outHeight
        val eps = 0.002f
        return halfX - abs(p.x) >= 1f - eps && halfY - abs(p.y) >= 1f - eps
    }

    // ---- GL helpers ----

    private fun draw(program: GlProgram, texId: Int, transform: FloatArray, uv: FloatArray) {
        program.use()
        program.setBufferAttribute("aFramePosition", QUAD, 4)
        program.setSamplerTexIdUniform("uTex", texId, 0)
        program.setFloatsUniform("uTransform", transform)
        program.setFloatsUniform("uUvRect", uv)
        program.bindAttributesAndUniforms()
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    }

    private fun newTexture(w: Int, h: Int): Int = GlUtil.createTexture(w, h, false).also { setLinear(it) }

    private fun setLinear(tex: Int) {
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
    }

    override fun release() {
        super.release()
        try {
            copy.delete()
            animated?.delete()
            blur.delete()
            (levelTex + tmpTex + pictureTex).filter { it != 0 }.forEach { GlUtil.deleteTexture(it) }
            (levelFbo + tmpFbo).filter { it != 0 }.forEach { GlUtil.deleteFbo(it) }
        } catch (e: GlUtil.GlException) {
            throw VideoFrameProcessingException(e)
        }
    }

    private companion object {
        val QUAD = floatArrayOf(-1f, -1f, 0f, 1f, 1f, -1f, 0f, 1f, -1f, 1f, 0f, 1f, 1f, 1f, 0f, 1f)
        val IDENTITY = FloatArray(16).also { Matrix.setIdentityM(it, 0) }
        /** u0, v0, du, dv */
        val FULL_UV = floatArrayOf(0f, 0f, 1f, 1f)

        /** UV window that crops a source of aspect [src] to fill a destination of aspect [dst]. */
        fun coverUv(src: Float, dst: Float): FloatArray =
            if (src > dst) {
                val f = dst / src
                floatArrayOf((1f - f) / 2f, 0f, f, 1f)
            } else {
                val f = src / dst
                floatArrayOf(0f, (1f - f) / 2f, 1f, f)
            }

        fun flipV(uv: FloatArray) = floatArrayOf(uv[0], uv[1] + uv[3], uv[2], -uv[3])

        const val VERTEX = """
            attribute vec4 aFramePosition;
            uniform mat4 uTransform;
            uniform vec4 uUvRect;
            varying vec2 vTexCoord;
            void main() {
              gl_Position = uTransform * aFramePosition;
              vTexCoord = uUvRect.xy + (aFramePosition.xy * 0.5 + 0.5) * uUvRect.zw;
            }
        """

        const val FRAGMENT_COPY = """
            precision mediump float;
            uniform sampler2D uTex;
            varying vec2 vTexCoord;
            void main() {
              gl_FragColor = vec4(texture2D(uTex, vTexCoord).rgb, 1.0);
            }
        """

        // 9-tap Gaussian, weights exp(-k^2/8) normalised (taps at ±4 spacings = ±2 sigma).
        const val FRAGMENT_BLUR = """
            precision mediump float;
            uniform sampler2D uTex;
            uniform vec2 uStep;
            varying vec2 vTexCoord;
            void main() {
              vec3 c = texture2D(uTex, vTexCoord).rgb * 0.2042;
              c += (texture2D(uTex, vTexCoord + uStep).rgb + texture2D(uTex, vTexCoord - uStep).rgb) * 0.1802;
              c += (texture2D(uTex, vTexCoord + 2.0 * uStep).rgb + texture2D(uTex, vTexCoord - 2.0 * uStep).rgb) * 0.1238;
              c += (texture2D(uTex, vTexCoord + 3.0 * uStep).rgb + texture2D(uTex, vTexCoord - 3.0 * uStep).rgb) * 0.0663;
              c += (texture2D(uTex, vTexCoord + 4.0 * uStep).rgb + texture2D(uTex, vTexCoord - 4.0 * uStep).rgb) * 0.0276;
              gl_FragColor = vec4(c, 1.0);
            }
        """
    }
}
