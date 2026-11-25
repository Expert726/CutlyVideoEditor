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
 * Whole-clip look effects (Clip.fx in the project JSON; keep in sync with CLIP_FX_IDS):
 *  - beatPulse: zoom punch + brightness kick on every beat of `bpm`. Uses TIMELINE time, so the
 *    beat stays in step with the music across clips.
 *  - rgbSplit: animated chromatic aberration.
 *  - vhs: tape wobble, tracking band, chroma bleed, scanlines, noise, lifted blacks.
 */
@OptIn(UnstableApi::class)
class ClipFxEffect(private val id: String, private val intensity: Float, private val bpm: Float) : GlEffect {

    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram = Program(useHdr)

    companion object {
        private val IDS = setOf("beatPulse", "rgbSplit", "vhs")

        fun parse(clip: JSONObject): ClipFxEffect? {
            val fx = clip.optJSONObject("fx") ?: return null
            val id = fx.optString("id").takeIf { it in IDS } ?: return null
            return ClipFxEffect(
                id,
                fx.optDouble("intensity", 0.6).toFloat().coerceIn(0f, 1f),
                fx.optDouble("bpm", 120.0).toFloat().coerceIn(40f, 220f),
            )
        }

        private const val VERTEX = """
            attribute vec4 aFramePosition;
            varying vec2 vUv;
            void main() { gl_Position = aFramePosition; vUv = aFramePosition.xy * 0.5 + 0.5; }
        """

        private const val HEADER = """
            #ifdef GL_FRAGMENT_PRECISION_HIGH
            precision highp float;
            #else
            precision mediump float;
            #endif
            uniform sampler2D uTex;
            uniform float uT;
            uniform float uI;
            uniform float uBpm;
            uniform vec2 uRes;
            varying vec2 vUv;
            vec2 mirror(vec2 uv) { return 1.0 - abs(1.0 - mod(uv, 2.0)); }
            vec3 S(vec2 uv) { return texture2D(uTex, mirror(uv)).rgb; }
            float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        """

        private val BODIES = mapOf(
            "beatPulse" to """
                void main() {
                  float phase = fract(uT * uBpm / 60.0);
                  float kick = exp(-phase * 7.0);
                  float zoom = 1.0 + uI * 0.08 * kick;
                  vec3 c = S(0.5 + (vUv - 0.5) / zoom);
                  c *= 1.0 + uI * 0.12 * exp(-phase * 12.0);
                  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
                }
            """,
            "rgbSplit" to """
                void main() {
                  float amt = uI * 0.014 * (0.65 + 0.35 * sin(uT * 5.0));
                  vec2 d = (vUv - 0.5) * amt * 2.0 + vec2(amt * 0.5, 0.0);
                  gl_FragColor = vec4(S(vUv + d).r, S(vUv).g, S(vUv - d).b, 1.0);
                }
            """,
            "vhs" to """
                void main() {
                  float f = floor(uT * 30.0);
                  vec2 uv = vUv;
                  uv.x += (hash(vec2(floor(uv.y * 240.0), f)) - 0.5) * 0.004 * uI;
                  float band = fract(uT * 0.23);
                  float inBand = 1.0 - smoothstep(0.0, 0.035, abs(uv.y - band));
                  uv.x += inBand * 0.025 * uI * (hash(vec2(f, 3.0)) - 0.3);
                  float bleed = 0.005 * uI;
                  vec3 c = vec3(S(uv + vec2(bleed, 0.0)).r, S(uv).g, S(uv - vec2(bleed, 0.0)).b);
                  c *= 0.9 + 0.1 * sin(vUv.y * uRes.y * 3.14159);
                  c += (hash(vUv * uRes + f) - 0.5) * 0.1 * uI;
                  c += inBand * 0.12 * uI;
                  float l = dot(c, vec3(0.299, 0.587, 0.114));
                  c = mix(vec3(l), c, 1.0 - 0.15 * uI) * (1.0 - 0.06 * uI) + 0.04 * uI;
                  vec2 q = vUv - 0.5;
                  c *= 1.0 - dot(q, q) * 0.6 * uI;
                  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
                }
            """,
        )
    }

    private inner class Program(useHdr: Boolean) : BaseGlShaderProgram(useHdr, /* texturePoolCapacity= */ 1) {
        private val program = GlProgram(VERTEX, HEADER + BODIES.getValue(id))
        private var w = 0
        private var h = 0

        override fun configure(inputWidth: Int, inputHeight: Int): Size {
            w = inputWidth
            h = inputHeight
            return Size(w, h)
        }

        override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
            try {
                program.use()
                program.setBufferAttribute("aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE)
                program.setSamplerTexIdUniform("uTex", inputTexId, 0)
                set("uT", presentationTimeUs / 1_000_000f)
                set("uI", intensity)
                set("uBpm", bpm)
                if (program.getUniformLocation("uRes") >= 0) program.setFloatsUniform("uRes", floatArrayOf(w.toFloat(), h.toFloat()))
                program.bindAttributesAndUniforms()
                GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
                GlUtil.checkGlError()
            } catch (e: Exception) {
                throw VideoFrameProcessingException(e, presentationTimeUs)
            }
        }

        private fun set(name: String, v: Float) { if (program.getUniformLocation(name) >= 0) program.setFloatUniform(name, v) }

        override fun release() {
            super.release()
            try { program.delete() } catch (e: GlUtil.GlException) { throw VideoFrameProcessingException(e) }
        }
    }
}
