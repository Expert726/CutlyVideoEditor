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
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.min

/**
 * Clip.cameraBlur: blur that follows how fast the clip's own animation moves, like a real camera
 * shutter. The speed comes from the animation itself ([ClipAnimation.at] a few ms apart), so it
 * works the same in preview and export.
 *  - radial: streaks out from the clip centre while it zooms (strength ∝ zoom speed)
 *  - directional: streaks along the movement of a pan / orbit / shake (∝ move speed)
 * Runs after the clip is placed + animated (output-size frame).
 */
@OptIn(UnstableApi::class)
class CameraBlurEffect(
    private val radial: Boolean,
    private val intensity: Float,
    private val animation: ClipAnimation,
    private val clock: AnimClock,
) : GlEffect {

    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram = Program(useHdr)

    companion object {
        /** null = none (or nothing moves, so there is nothing to blur). */
        fun parse(clip: JSONObject, animation: ClipAnimation?, clock: AnimClock?): CameraBlurEffect? {
            val o = clip.optJSONObject("cameraBlur") ?: return null
            if (animation == null || clock == null) return null
            val intensity = o.optDouble("intensity", 0.5).toFloat().coerceIn(0f, 1f)
            if (intensity <= 0f) return null
            return CameraBlurEffect(o.optString("type") == "radial", intensity, animation, clock)
        }

        /** Shutter: how much of a second of motion one frame smears (≈ 180° shutter at 30 fps, exaggerated). */
        private const val SHUTTER_S = 0.25f
        private const val MAX_RADIAL = 0.16f
        private const val MAX_SHIFT = 0.05f
        private const val HALF_STEP_MS = 16L

        private const val VERTEX = """
            attribute vec4 aFramePosition;
            varying vec2 vUv;
            void main() { gl_Position = aFramePosition; vUv = aFramePosition.xy * 0.5 + 0.5; }
        """

        // uMode 1 = radial (uVec.xy = centre, uAmount = zoom smear), 0 = directional (uVec = smear in uv).
        private const val FRAGMENT = """
            precision mediump float;
            uniform sampler2D uTex;
            uniform float uMode;
            uniform vec2 uVec;
            uniform float uAmount;
            varying vec2 vUv;
            vec2 mirror(vec2 uv) { return 1.0 - abs(1.0 - mod(uv, 2.0)); }
            void main() {
              vec3 s = vec3(0.0);
              for (int i = 0; i < 14; i++) {
                float f = float(i) / 13.0 - 0.5;
                vec2 uv = uMode > 0.5 ? uVec + (vUv - uVec) * (1.0 + f * uAmount) : vUv + uVec * f;
                s += texture2D(uTex, mirror(uv)).rgb;
              }
              gl_FragColor = vec4(s / 14.0, 1.0);
            }
        """
    }

    private inner class Program(useHdr: Boolean) : BaseGlShaderProgram(useHdr, /* texturePoolCapacity= */ 1) {
        private val copyProgram = GlProgram(VERTEX, "precision mediump float; uniform sampler2D uTex; varying vec2 vUv; void main() { gl_FragColor = texture2D(uTex, vUv); }")
        private val blurProgram = GlProgram(VERTEX, FRAGMENT)
        private var w = 0
        private var h = 0

        override fun configure(inputWidth: Int, inputHeight: Int): Size {
            w = inputWidth
            h = inputHeight
            return Size(w, h)
        }

        override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
            try {
                val local = clock.localMs(presentationTimeUs)
                val dur = clock.clipDurationMs
                val a = animation.at((local - HALF_STEP_MS).coerceAtLeast(0), dur)
                val b = animation.at((local + HALF_STEP_MS).coerceAtMost(dur), dur)
                val dt = 2 * HALF_STEP_MS / 1000f
                val pr: GlProgram
                if (radial) {
                    // Relative zoom speed (1/s) → how far samples spread along the radius.
                    val zoomSpeed = abs(b.scale - a.scale) / ((a.scale + b.scale) / 2f).coerceAtLeast(0.05f) / dt
                    val amount = min(MAX_RADIAL, zoomSpeed * SHUTTER_S * 1.6f) * intensity
                    pr = if (amount < 0.002f) copyProgram else blurProgram
                    if (pr === blurProgram) {
                        pr.use()
                        pr.setFloatUniform("uMode", 1f)
                        // Clip centre on screen (dx / dy are NDC, 2 = frame).
                        val cx = 0.5f + (a.dx + b.dx) / 4f
                        val cy = 0.5f + (a.dy + b.dy) / 4f
                        pr.setFloatsUniform("uVec", floatArrayOf(cx, cy))
                        pr.setFloatUniform("uAmount", amount)
                    }
                } else {
                    // Move speed in uv/s (NDC / 2), plus rotation turned into a sideways move at the edge.
                    var vx = (b.dx - a.dx) / 2f / dt
                    var vy = (b.dy - a.dy) / 2f / dt
                    val rot = (b.rotation - a.rotation) / dt * (Math.PI.toFloat() / 180f) * 0.35f
                    vx += -rot * 0.5f
                    vy += rot * 0.5f * (w.toFloat() / h.coerceAtLeast(1))
                    var sx = vx * SHUTTER_S * 2f * intensity
                    var sy = vy * SHUTTER_S * 2f * intensity
                    val len = hypot(sx, sy)
                    if (len > MAX_SHIFT * intensity.coerceAtLeast(0.3f)) {
                        val k = MAX_SHIFT * intensity.coerceAtLeast(0.3f) / len
                        sx *= k
                        sy *= k
                    }
                    pr = if (hypot(sx, sy) < 0.0015f) copyProgram else blurProgram
                    if (pr === blurProgram) {
                        pr.use()
                        pr.setFloatUniform("uMode", 0f)
                        pr.setFloatsUniform("uVec", floatArrayOf(sx, sy))
                        pr.setFloatUniform("uAmount", 0f)
                    }
                }
                pr.use()
                pr.setBufferAttribute("aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE)
                pr.setSamplerTexIdUniform("uTex", inputTexId, 0)
                pr.bindAttributesAndUniforms()
                GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
                GlUtil.checkGlError()
            } catch (e: Exception) {
                throw VideoFrameProcessingException(e, presentationTimeUs)
            }
        }

        override fun release() {
            super.release()
            try {
                copyProgram.delete()
                blurProgram.delete()
            } catch (e: GlUtil.GlException) {
                throw VideoFrameProcessingException(e)
            }
        }
    }
}
