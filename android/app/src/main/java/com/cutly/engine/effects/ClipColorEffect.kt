package com.cutly.engine.effects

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

/** Small, dependency-free colour grades used by the Effects tool. */
@OptIn(UnstableApi::class)
class ClipColorEffect(private val id: String, private val brightness: Float = 0f, private val contrast: Float = 1f, private val saturation: Float = 1f, private val mask: String = "") : GlEffect {
    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
        ClipColorShaderProgram(id, brightness, contrast, saturation, mask, useHdr)
}

@OptIn(UnstableApi::class)
private class ClipColorShaderProgram(private val id: String, private val brightness: Float, private val contrast: Float, private val saturation: Float, private val mask: String, useHdr: Boolean) :
    BaseGlShaderProgram(useHdr, /* texturePoolCapacity= */ 1) {
    private val program = GlProgram(VERTEX, FRAGMENT)

    override fun configure(inputWidth: Int, inputHeight: Int) = Size(inputWidth, inputHeight)

    override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
        try {
            program.use()
            program.setBufferAttribute("aFramePosition", QUAD, 4)
            program.setSamplerTexIdUniform("uTex", inputTexId, 0)
            program.setIntUniform("uEffect", effectCode(id))
            program.setFloatUniform("uBrightness", brightness)
            program.setFloatUniform("uContrast", contrast)
            program.setFloatUniform("uSaturation", saturation)
            program.setIntUniform("uMask", maskCode(mask))
            program.bindAttributesAndUniforms()
            GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
            GlUtil.checkGlError()
        } catch (e: Exception) {
            throw VideoFrameProcessingException(e, presentationTimeUs)
        }
    }

    override fun release() {
        super.release()
        try { program.delete() } catch (e: GlUtil.GlException) { throw VideoFrameProcessingException(e) }
    }

    private fun effectCode(value: String) = when (value) {
        "mono" -> 1
        "sepia" -> 2
        "vivid" -> 3
        "warm" -> 4
        "cool" -> 5
        "vintage" -> 6
        else -> 0
    }
    private fun maskCode(value: String) = when (value) { "circle" -> 1; "rounded" -> 2; "diamond" -> 3; else -> 0 }

    companion object {
        private val QUAD = floatArrayOf(-1f, -1f, 0f, 1f, 1f, -1f, 0f, 1f, -1f, 1f, 0f, 1f, 1f, 1f, 0f, 1f)
        private const val VERTEX = """
          attribute vec4 aFramePosition;
          varying vec2 vTexCoord;
          void main() { gl_Position = aFramePosition; vTexCoord = aFramePosition.xy * 0.5 + 0.5; }
        """
        private const val FRAGMENT = """
          precision mediump float;
          uniform sampler2D uTex;
          uniform int uEffect;
          uniform float uBrightness;
          uniform float uContrast;
          uniform float uSaturation;
          uniform int uMask;
          varying vec2 vTexCoord;
          vec3 sat(vec3 c, float amount) { float l = dot(c, vec3(.299, .587, .114)); return mix(vec3(l), c, amount); }
          void main() {
            vec3 c = texture2D(uTex, vTexCoord).rgb;
            if (uEffect == 1) { float l = dot(c, vec3(.299, .587, .114)); c = vec3(l); }
            else if (uEffect == 2) c = vec3(dot(c, vec3(.393,.769,.189)), dot(c, vec3(.349,.686,.168)), dot(c, vec3(.272,.534,.131)));
            else if (uEffect == 3) c = sat((c - .5) * 1.16 + .5, 1.35);
            else if (uEffect == 4) c = sat(c * vec3(1.10, 1.01, .91), 1.10);
            else if (uEffect == 5) c = sat(c * vec3(.91, 1.02, 1.11), 1.06);
            else if (uEffect == 6) { c = sat((c - .5) * .88 + .5, .72) * vec3(1.08, 1.01, .88); float d = distance(vTexCoord, vec2(.5)); c *= 1.0 - smoothstep(.35, .72, d) * .28; }
            c = sat((c - .5) * uContrast + .5 + uBrightness, uSaturation);
            vec2 p = vTexCoord - .5;
            float keep = 1.0;
            if (uMask == 1) keep = step(length(p * 2.0), 1.0);
            else if (uMask == 2) { vec2 q = abs(p * 2.0) - vec2(.78); keep = 1.0 - step(.0, length(max(q, .0)) + min(max(q.x, q.y), .0) - .22); }
            else if (uMask == 3) keep = step(abs(p.x) + abs(p.y), .5);
            c *= keep;
            gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
          }
        """
    }
}
