package com.cutly.engine.anim

import android.content.Context
import android.opengl.GLES20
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
 * Motion blur tool: each output frame = mix(current frame, previous output), so moving things
 * leave a short trail. [amount] 0..1 (0 = off). The trail is cleared after a seek.
 */
@OptIn(UnstableApi::class)
class MotionBlurEffect(private val amount: Float) : GlEffect {
    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram = MotionBlurProgram(amount, useHdr)
}

@OptIn(UnstableApi::class)
private class MotionBlurProgram(amount: Float, useHdr: Boolean) : BaseGlShaderProgram(useHdr, /* texturePoolCapacity= */ 1) {
    /** Weight of the previous frames: 0.35 (light) … 0.8 (strong). */
    private val keep = 0.35f + 0.45f * amount.coerceIn(0f, 1f)
    private val program = GlProgram(VERTEX, FRAGMENT)
    private val tex = IntArray(2)
    private val fbo = IntArray(2)
    private var cur = 0
    private var hasHistory = false
    private var w = 0
    private var h = 0

    override fun configure(inputWidth: Int, inputHeight: Int): Size {
        if (inputWidth != w || inputHeight != h) {
            deleteTargets()
            w = inputWidth
            h = inputHeight
            for (i in 0..1) {
                tex[i] = GlUtil.createTexture(w, h, false)
                fbo[i] = GlUtil.createFboForTexture(tex[i])
            }
            hasHistory = false
        }
        return Size(w, h)
    }

    override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
        try {
            val outFbo = IntArray(1).also { GLES20.glGetIntegerv(GLES20.GL_FRAMEBUFFER_BINDING, it, 0) }[0]
            val prev = 1 - cur
            // 1) history[cur] = mix(input, history[prev])
            GlUtil.focusFramebufferUsingCurrentContext(fbo[cur], w, h)
            draw(inputTexId, tex[prev], if (hasHistory) keep else 0f)
            // 2) output = history[cur]
            GlUtil.focusFramebufferUsingCurrentContext(outFbo, w, h)
            draw(tex[cur], tex[cur], 0f)
            hasHistory = true
            cur = prev
            GlUtil.checkGlError()
        } catch (e: Exception) {
            throw VideoFrameProcessingException(e, presentationTimeUs)
        }
    }

    private fun draw(currentTex: Int, historyTex: Int, keep: Float) {
        program.use()
        program.setBufferAttribute("aFramePosition", QUAD, 4)
        program.setSamplerTexIdUniform("uCurrent", currentTex, 0)
        program.setSamplerTexIdUniform("uHistory", historyTex, 1)
        program.setFloatUniform("uKeep", keep)
        program.bindAttributesAndUniforms()
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    }

    override fun flush() {
        hasHistory = false // a seek: don't smear the old position into the new one
        super.flush()
    }

    override fun release() {
        super.release()
        try {
            program.delete()
            deleteTargets()
        } catch (e: GlUtil.GlException) {
            throw VideoFrameProcessingException(e)
        }
    }

    private fun deleteTargets() {
        for (i in 0..1) {
            if (fbo[i] != 0) GlUtil.deleteFbo(fbo[i])
            if (tex[i] != 0) GlUtil.deleteTexture(tex[i])
            fbo[i] = 0; tex[i] = 0
        }
    }

    private companion object {
        val QUAD = floatArrayOf(-1f, -1f, 0f, 1f, 1f, -1f, 0f, 1f, -1f, 1f, 0f, 1f, 1f, 1f, 0f, 1f)
        const val VERTEX = """
            attribute vec4 aFramePosition;
            varying vec2 vTexCoord;
            void main() {
              gl_Position = aFramePosition;
              vTexCoord = aFramePosition.xy * 0.5 + 0.5;
            }
        """
        const val FRAGMENT = """
            precision mediump float;
            uniform sampler2D uCurrent;
            uniform sampler2D uHistory;
            uniform float uKeep;
            varying vec2 vTexCoord;
            void main() {
              vec3 c = texture2D(uCurrent, vTexCoord).rgb;
              vec3 h = texture2D(uHistory, vTexCoord).rgb;
              gl_FragColor = vec4(mix(c, h, uKeep), 1.0);
            }
        """
    }
}
