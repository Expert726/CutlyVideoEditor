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
import org.json.JSONObject

/**
 * Filters + Adjust + Mask for one clip, in one GL pass (same in preview and export).
 * Project JSON v2: `effect` (filter id), `effectStrength` 0..1, `adjust` values -1..1 (0 = neutral).
 * Filter ids must match CLIP_EFFECT_IDS in src/core/project/types.ts.
 */
@OptIn(UnstableApi::class)
class ClipColorEffect(private val s: Settings) : GlEffect {
    data class Settings(
        val effect: String = "",
        val strength: Float = 1f,
        val brightness: Float = 0f,
        val contrast: Float = 0f,
        val saturation: Float = 0f,
        val warmth: Float = 0f,
        val highlights: Float = 0f,
        val shadows: Float = 0f,
        val vignette: Float = 0f,
        val sharpen: Float = 0f,
        val mask: String = "",
    ) {
        val isNoOp get() = (effect.isEmpty() || strength <= 0f) && brightness == 0f && contrast == 0f && saturation == 0f &&
            warmth == 0f && highlights == 0f && shadows == 0f && vignette == 0f && sharpen == 0f && mask.isEmpty()
    }

    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram = ClipColorShaderProgram(s, useHdr)

    companion object {
        private val FILTERS = setOf("natural", "warm", "cool", "film", "vivid", "bw", "fade", "golden", "moody")
        private val MASKS = setOf("circle", "rounded", "diamond")

        /** Reads a clip's JSON; null when nothing would change the picture. */
        fun parse(c: JSONObject): ClipColorEffect? {
            val a = c.optJSONObject("adjust")
            fun adj(k: String) = a?.optDouble(k, 0.0)?.toFloat()?.coerceIn(-1f, 1f) ?: 0f
            val s = Settings(
                effect = c.optString("effect").takeIf { it in FILTERS } ?: "",
                strength = c.optDouble("effectStrength", 1.0).toFloat().coerceIn(0f, 1f),
                brightness = adj("brightness"), contrast = adj("contrast"), saturation = adj("saturation"),
                warmth = adj("warmth"), highlights = adj("highlights"), shadows = adj("shadows"),
                vignette = adj("vignette"), sharpen = adj("sharpen"),
                mask = c.optString("mask").takeIf { it in MASKS } ?: "",
            )
            return if (s.isNoOp) null else ClipColorEffect(s)
        }
    }
}

@OptIn(UnstableApi::class)
private class ClipColorShaderProgram(private val s: ClipColorEffect.Settings, useHdr: Boolean) :
    BaseGlShaderProgram(useHdr, /* texturePoolCapacity= */ 1) {
    private val program = GlProgram(VERTEX, FRAGMENT)
    private var w = 1
    private var h = 1

    override fun configure(inputWidth: Int, inputHeight: Int): Size {
        w = inputWidth
        h = inputHeight
        return Size(inputWidth, inputHeight)
    }

    override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
        try {
            program.use()
            program.setBufferAttribute("aFramePosition", QUAD, 4)
            program.setSamplerTexIdUniform("uTex", inputTexId, 0)
            program.setIntUniform("uEffect", effectCode(s.effect))
            program.setFloatUniform("uStrength", s.strength)
            program.setFloatsUniform("uAdj1", floatArrayOf(s.brightness, s.contrast, s.saturation, s.warmth))
            program.setFloatsUniform("uAdj2", floatArrayOf(s.highlights, s.shadows, s.vignette, s.sharpen))
            program.setFloatsUniform("uTexel", floatArrayOf(1f / w, 1f / h))
            program.setIntUniform("uMask", maskCode(s.mask))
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
        "natural" -> 1; "warm" -> 2; "cool" -> 3; "film" -> 4; "vivid" -> 5
        "bw" -> 6; "fade" -> 7; "golden" -> 8; "moody" -> 9; else -> 0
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
          uniform float uStrength;
          uniform vec4 uAdj1; // brightness, contrast, saturation, warmth   (-1..1)
          uniform vec4 uAdj2; // highlights, shadows, vignette, sharpen      (-1..1)
          uniform vec2 uTexel;
          uniform int uMask;
          varying vec2 vTexCoord;
          float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
          vec3 sat(vec3 c, float amount) { return mix(vec3(luma(c)), c, amount); }
          vec3 con(vec3 c, float amount) { return (c - .5) * amount + .5; }

          vec3 filter(vec3 c, int id) {
            if (id == 1) return sat(con(c, 1.06), 1.05) * vec3(1.02, 1.0, .98);              // natural
            if (id == 2) return sat(c * vec3(1.10, 1.01, .91), 1.10);                        // warm
            if (id == 3) return sat(c * vec3(.91, 1.02, 1.11), 1.06);                        // cool
            if (id == 4) { vec3 f = sat(con(c, .9), .85); f = mix(vec3(.05, .08, .07), f, .93); return f * vec3(1.0, 1.03, .97); } // film
            if (id == 5) return sat(con(c, 1.16), 1.35);                                      // vivid
            if (id == 6) return vec3(con(vec3(luma(c)), 1.1));                               // b&w
            if (id == 7) return sat(c * .85 + .12, .75);                                      // fade
            if (id == 8) return sat(c * vec3(1.12, 1.03, .85), 1.1);                         // golden
            if (id == 9) return sat(con(c, 1.12), .8) * vec3(.92, .97, 1.06) * .95;          // moody
            return c;
          }

          void main() {
            vec3 c = texture2D(uTex, vTexCoord).rgb;
            // Sharpen (+) / soften (-): unsharp mask from the 4 neighbours.
            if (uAdj2.w != 0.0) {
              vec3 n = texture2D(uTex, vTexCoord + vec2(uTexel.x, 0.)).rgb + texture2D(uTex, vTexCoord - vec2(uTexel.x, 0.)).rgb
                     + texture2D(uTex, vTexCoord + vec2(0., uTexel.y)).rgb + texture2D(uTex, vTexCoord - vec2(0., uTexel.y)).rgb;
              c = c + (c - n * .25) * uAdj2.w * 1.5;
            }
            if (uEffect != 0) c = mix(c, filter(c, uEffect), uStrength);
            // Adjust
            c += uAdj1.x * .25;                                         // brightness
            c = con(c, 1. + uAdj1.y * (uAdj1.y > 0. ? .8 : .6));         // contrast
            c = sat(c, 1. + uAdj1.z);                                    // saturation
            c *= vec3(1. + uAdj1.w * .10, 1. + uAdj1.w * .02, 1. - uAdj1.w * .10); // warmth
            float l = luma(c);
            c += uAdj2.x * .25 * smoothstep(.5, 1., l);                  // highlights
            c += uAdj2.y * .25 * (1. - smoothstep(0., .5, l));           // shadows
            float d = distance(vTexCoord, vec2(.5));
            c *= 1. - uAdj2.z * smoothstep(.3, .75, d) * .6;             // vignette (+ darker, - lighter edges)
            // Mask (shape crop)
            vec2 p = vTexCoord - .5;
            float keep = 1.0;
            if (uMask == 1) keep = step(length(p * 2.0), 1.0);
            else if (uMask == 2) { vec2 q = abs(p * 2.0) - vec2(.78); keep = 1.0 - step(.0, length(max(q, .0)) + min(max(q.x, q.y), .0) - .22); }
            else if (uMask == 3) keep = step(abs(p.x) + abs(p.y), .5);
            gl_FragColor = vec4(clamp(c * keep, 0.0, 1.0), 1.0);
          }
        """
    }
}
