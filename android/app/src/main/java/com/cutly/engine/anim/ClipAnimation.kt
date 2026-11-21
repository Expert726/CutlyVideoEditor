package com.cutly.engine.anim

import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/**
 * Clip.animation from the project JSON (src/types/project.ts → ClipAnimation):
 * In / Out presets with a duration, or one Combo preset that runs for the whole clip.
 * [at] turns "time inside the clip" into how the clip is drawn on that frame.
 * Keep the preset list in sync with ANIM_IDS / COMBO_IDS in src/types/project.ts.
 */
class ClipAnimation(
    private val inId: String?,
    private val inMs: Long,
    private val outId: String?,
    private val outMs: Long,
    private val comboId: String?,
) {
    /** How the clip is drawn on one frame. Offsets are in NDC (2 = one frame width / height). */
    data class Frame(
        val dx: Float = 0f,
        val dy: Float = 0f,
        val scale: Float = 1f,
        /** Counter-clockwise degrees (same as Media3 / the Ratio tool). */
        val rotation: Float = 0f,
        /** 0..1, over what is behind the clip. */
        val alpha: Float = 1f,
        /** 0..1 blur strength. */
        val blur: Float = 0f,
    ) {
        val isIdentity get() = dx == 0f && dy == 0f && scale == 1f && rotation == 0f && alpha >= 1f && blur <= 0f
    }

    fun at(localMs: Long, clipMs: Long): Frame {
        if (comboId != null) return combo(comboId, localMs.toFloat())
        val dur = clipMs.coerceAtLeast(1)
        // In and Out may not overlap: each gets at most half the clip.
        val inLen = min(inMs, dur / 2).coerceAtLeast(1)
        val outLen = min(outMs, dur / 2).coerceAtLeast(1)
        if (inId != null && localMs < inLen) return preset(inId, localMs.toFloat() / inLen, entering = true)
        if (outId != null && localMs > dur - outLen) return preset(outId, (dur - localMs).toFloat() / outLen, entering = false)
        return IDENTITY
    }

    companion object {
        val IDENTITY = Frame()
        private const val MAX_DURATION_MS = 10_000L

        /** null = no animation. */
        fun parse(json: JSONObject?): ClipAnimation? {
            if (json == null) return null
            val inObj = json.optJSONObject("in")
            val outObj = json.optJSONObject("out")
            val combo = json.optJSONObject("combo")?.optString("id")?.takeIf { it.isNotEmpty() }
            val inId = inObj?.optString("id")?.takeIf { it.isNotEmpty() }
            val outId = outObj?.optString("id")?.takeIf { it.isNotEmpty() }
            if (combo == null && inId == null && outId == null) return null
            return ClipAnimation(
                inId = if (combo != null) null else inId,
                inMs = (inObj?.optLong("durationMs", 500) ?: 500).coerceIn(100, MAX_DURATION_MS),
                outId = if (combo != null) null else outId,
                outMs = (outObj?.optLong("durationMs", 500) ?: 500).coerceIn(100, MAX_DURATION_MS),
                comboId = combo,
            )
        }

        private fun easeOut(p: Float) = 1f - (1f - p.coerceIn(0f, 1f)).pow(3)

        /**
         * p = 0 → hidden / off screen, 1 = normal. In runs p 0→1, Out runs p 1→0.
         * Slides name the direction of motion: "slideLeft" enters from the right and leaves to the left.
         */
        private fun preset(id: String, p: Float, entering: Boolean): Frame {
            val e = easeOut(p)
            val away = 1f - e // 1 = fully away, 0 = in place
            val dir = if (entering) 1f else -1f
            return when (id) {
                "fade" -> Frame(alpha = e)
                "zoomIn" -> Frame(scale = 0.6f + 0.4f * e, alpha = e)
                "zoomOut" -> Frame(scale = 1.4f - 0.4f * e, alpha = e)
                "slideLeft" -> Frame(dx = 2f * away * dir)
                "slideRight" -> Frame(dx = -2f * away * dir)
                "slideUp" -> Frame(dy = -2f * away * dir)
                "slideDown" -> Frame(dy = 2f * away * dir)
                "rotate" -> Frame(rotation = 90f * away * dir, scale = 0.5f + 0.5f * e, alpha = e)
                "blur" -> Frame(blur = away, alpha = 0.3f + 0.7f * e)
                else -> IDENTITY
            }
        }

        private fun wave(t: Float, periodMs: Float) = sin(2f * PI.toFloat() * t / periodMs)

        private fun combo(id: String, t: Float): Frame = when (id) {
            "pendulum" -> Frame(rotation = 10f * wave(t, 1600f))
            "wobble" -> Frame(scale = 1f + 0.04f * wave(t, 500f), rotation = 3f * wave(t, 700f))
            "pulse" -> Frame(scale = 1f + 0.08f * (0.5f - 0.5f * cos(2f * PI.toFloat() * t / 900f)))
            "shake" -> Frame(dx = 0.025f * wave(t, 110f), dy = 0.02f * wave(t, 150f))
            else -> IDENTITY
        }
    }
}
