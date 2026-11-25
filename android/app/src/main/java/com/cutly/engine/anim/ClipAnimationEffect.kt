package com.cutly.engine.anim

import android.content.Context
import android.opengl.GLES20
import android.opengl.Matrix
import androidx.annotation.OptIn
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram

/**
 * In / Out / Combo animation for a clip WITHOUT a background (the clip is already placed on a
 * black canvas-size frame). Clips with a background animate inside ClipCanvasEffect instead,
 * so the background stays still.
 */
@OptIn(UnstableApi::class)
class ClipAnimationEffect(private val animation: ClipAnimation, private val clock: AnimClock) : GlEffect {
    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
        ClipAnimationShaderProgram(animation, clock, useHdr)
}

@OptIn(UnstableApi::class)
internal class ClipAnimationShaderProgram(
    private val animation: ClipAnimation,
    private val clock: AnimClock,
    useHdr: Boolean,
) : BaseGlShaderProgram(useHdr, /* texturePoolCapacity= */ 1) {

    private val program = GlProgram(AnimShaders.VERTEX, AnimShaders.FRAGMENT)
    private var w = 0
    private var h = 0

    override fun configure(inputWidth: Int, inputHeight: Int): Size {
        w = inputWidth
        h = inputHeight
        return Size(w, h)
    }

    override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
        try {
            val f = animation.at(clock.localMs(presentationTimeUs), clock.clipDurationMs)
            GLES20.glClearColor(0f, 0f, 0f, 1f)
            GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
            AnimShaders.draw(program, inputTexId, AnimShaders.matrix(f, w, h, w / 2f, h / 2f), f, w, h)
            GlUtil.checkGlError()
        } catch (e: Exception) {
            throw VideoFrameProcessingException(e, presentationTimeUs)
        }
    }

    override fun release() {
        super.release()
        try {
            program.delete()
        } catch (e: GlUtil.GlException) {
            throw VideoFrameProcessingException(e)
        }
    }
}

/** Shared GL bits: also used by ClipCanvasShaderProgram to draw an animated clip over its background. */
@OptIn(UnstableApi::class)
internal object AnimShaders {
    private val QUAD = floatArrayOf(-1f, -1f, 0f, 1f, 1f, -1f, 0f, 1f, -1f, 1f, 0f, 1f, 1f, 1f, 0f, 1f)
    /** Blur radius at full strength, as a fraction of the frame's short side. */
    private const val MAX_BLUR = 0.03f

    /**
     * NDC matrix for a quad of half-size (halfW, halfH) px on a (outW x outH) frame, with the
     * animation applied: translate(dx, dy) · pixels→NDC · rotate · scale.
     */
    fun matrix(f: ClipAnimation.Frame, outW: Int, outH: Int, halfW: Float, halfH: Float, base: (FloatArray) -> Unit = {}): FloatArray {
        val m = FloatArray(16).also { Matrix.setIdentityM(it, 0) }
        Matrix.translateM(m, 0, f.dx, f.dy, 0f)
        base(m) // extra placement before the pixel space (e.g. the Ratio tool's x / y)
        Matrix.scaleM(m, 0, 2f / outW, 2f / outH, 1f)
        Matrix.rotateM(m, 0, f.rotation, 0f, 0f, 1f)
        Matrix.scaleM(m, 0, f.scale * halfW, f.scale * halfH, 1f)
        return m
    }

    fun draw(program: GlProgram, texId: Int, transform: FloatArray, f: ClipAnimation.Frame, texW: Int, texH: Int) {
        program.use()
        program.setBufferAttribute("aFramePosition", QUAD, 4)
        program.setSamplerTexIdUniform("uTex", texId, 0)
        program.setFloatsUniform("uTransform", transform)
        program.setFloatUniform("uAlpha", f.alpha.coerceIn(0f, 1f))
        val r = f.blur.coerceIn(0f, 1f) * MAX_BLUR * minOf(texW, texH)
        program.setFloatsUniform("uBlur", floatArrayOf(r / texW.coerceAtLeast(1), r / texH.coerceAtLeast(1)))
        val fc = f.flashColor
        program.setFloatsUniform("uFlash", floatArrayOf(android.graphics.Color.red(fc) / 255f, android.graphics.Color.green(fc) / 255f, android.graphics.Color.blue(fc) / 255f, f.flash.coerceIn(0f, 1f)))
        program.bindAttributesAndUniforms()
        if (f.alpha < 1f) {
            GLES20.glEnable(GLES20.GL_BLEND)
            GLES20.glBlendFunc(GLES20.GL_SRC_ALPHA, GLES20.GL_ONE_MINUS_SRC_ALPHA)
        }
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
        GLES20.glDisable(GLES20.GL_BLEND)
    }

    const val VERTEX = """
        attribute vec4 aFramePosition;
        uniform mat4 uTransform;
        varying vec2 vTexCoord;
        void main() {
          gl_Position = uTransform * aFramePosition;
          vTexCoord = aFramePosition.xy * 0.5 + 0.5;
        }
    """

    // Sharp copy, or a 13-tap disk blur when uBlur > 0; uFlash mixes a flash colour in. Alpha fades the clip over what is behind it.
    const val FRAGMENT = """
        precision mediump float;
        uniform sampler2D uTex;
        uniform float uAlpha;
        uniform vec2 uBlur;
        uniform vec4 uFlash; // rgb + amount
        varying vec2 vTexCoord;
        void main() {
          vec3 c = texture2D(uTex, vTexCoord).rgb;
          if (uBlur.x > 0.0) {
            c *= 0.2;
            c += texture2D(uTex, vTexCoord + vec2( 1.0,  0.0) * uBlur).rgb * 0.1;
            c += texture2D(uTex, vTexCoord + vec2(-1.0,  0.0) * uBlur).rgb * 0.1;
            c += texture2D(uTex, vTexCoord + vec2( 0.0,  1.0) * uBlur).rgb * 0.1;
            c += texture2D(uTex, vTexCoord + vec2( 0.0, -1.0) * uBlur).rgb * 0.1;
            c += texture2D(uTex, vTexCoord + vec2( 0.7,  0.7) * uBlur).rgb * 0.05;
            c += texture2D(uTex, vTexCoord + vec2(-0.7,  0.7) * uBlur).rgb * 0.05;
            c += texture2D(uTex, vTexCoord + vec2( 0.7, -0.7) * uBlur).rgb * 0.05;
            c += texture2D(uTex, vTexCoord + vec2(-0.7, -0.7) * uBlur).rgb * 0.05;
            c += texture2D(uTex, vTexCoord + vec2( 0.5,  0.0) * uBlur).rgb * 0.05;
            c += texture2D(uTex, vTexCoord + vec2(-0.5,  0.0) * uBlur).rgb * 0.05;
            c += texture2D(uTex, vTexCoord + vec2( 0.0,  0.5) * uBlur).rgb * 0.05;
            c += texture2D(uTex, vTexCoord + vec2( 0.0, -0.5) * uBlur).rgb * 0.05;
          }
          c = mix(c, uFlash.rgb, uFlash.a);
          gl_FragColor = vec4(c, uAlpha);
        }
    """
}
