package com.cutly.engine.text

import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/**
 * TextItem.animation (src/core/project/types.ts → TextAnimation): In / Out presets with a duration and
 * an optional Loop that runs while the text is on screen. Same maths in preview and export.
 * Keep the ids in sync with TEXT_ANIM_IDS / TEXT_LOOP_IDS.
 */
class TextAnimation(
    private val inId: String?,
    private val inMs: Long,
    private val outId: String?,
    private val outMs: Long,
    private val loopId: String?,
) {
    /** One frame: offsets in NDC (2 = frame width/height), counter-clockwise degrees, reveal 0..1. */
    data class Frame(
        val dx: Float = 0f,
        val dy: Float = 0f,
        val scale: Float = 1f,
        val rotation: Float = 0f,
        val alpha: Float = 1f,
        /** Typewriter / wipe: share of the text shown (1 = all). */
        val reveal: Float = 1f,
    )

    val usesReveal = inId == "typewriter" || inId == "wipe" || outId == "typewriter" || outId == "wipe"

    fun at(localMs: Long, lengthMs: Long): Frame {
        val len = lengthMs.coerceAtLeast(1)
        val inLen = min(inMs, len / 2).coerceAtLeast(1)
        val outLen = min(outMs, len / 2).coerceAtLeast(1)
        var f = Frame()
        if (inId != null && localMs < inLen) f = preset(inId, localMs.toFloat() / inLen, entering = true)
        else if (outId != null && localMs > len - outLen) f = preset(outId, (len - localMs).toFloat() / outLen, entering = false)
        if (loopId != null) f = loop(loopId, localMs.toFloat(), f)
        return f
    }

    companion object {
        private const val MAX_MS = 5_000L

        fun parse(json: JSONObject?): TextAnimation? {
            if (json == null) return null
            val i = json.optJSONObject("in")
            val o = json.optJSONObject("out")
            val inId = i?.optString("id")?.takeIf { it.isNotEmpty() }
            val outId = o?.optString("id")?.takeIf { it.isNotEmpty() }
            val loopId = json.optJSONObject("loop")?.optString("id")?.takeIf { it.isNotEmpty() }
            if (inId == null && outId == null && loopId == null) return null
            return TextAnimation(
                inId, (i?.optLong("durationMs", 600) ?: 600).coerceIn(100, MAX_MS),
                outId, (o?.optLong("durationMs", 400) ?: 400).coerceIn(100, MAX_MS),
                loopId,
            )
        }

        private fun easeOut(p: Float) = 1f - (1f - p.coerceIn(0f, 1f)).pow(3)

        /** Overshoot: goes a bit past 1, then settles (pop / drop). */
        private fun backOut(p: Float): Float {
            val t = p.coerceIn(0f, 1f) - 1f
            val s = 1.9f
            return t * t * ((s + 1f) * t + s) + 1f
        }

        /** Bounce at the end (drop). */
        private fun bounceOut(p: Float): Float {
            val t = p.coerceIn(0f, 1f)
            val n = 7.5625f
            val d = 2.75f
            return when {
                t < 1f / d -> n * t * t
                t < 2f / d -> n * (t - 1.5f / d).let { it * it } + 0.75f
                t < 2.5f / d -> n * (t - 2.25f / d).let { it * it } + 0.9375f
                else -> n * (t - 2.625f / d).let { it * it } + 0.984375f
            }
        }

        /** p: 0 = hidden / away, 1 = in place. Out runs p 1 → 0, so slides leave the other way. */
        private fun preset(id: String, p: Float, entering: Boolean): Frame {
            val e = easeOut(p)
            val away = 1f - e
            val dir = if (entering) 1f else -1f
            return when (id) {
                "fade" -> Frame(alpha = e)
                "pop" -> Frame(scale = if (entering) 0.3f + 0.7f * backOut(p) else 0.6f + 0.4f * e, alpha = e.coerceAtMost(1f))
                "drop" -> if (entering) Frame(dy = 0.35f * (1f - bounceOut(p)), alpha = (p * 3f).coerceAtMost(1f)) else Frame(dy = -0.3f * away, alpha = e)
                "slideUp" -> Frame(dy = -0.25f * away * dir, alpha = e)
                "slideDown" -> Frame(dy = 0.25f * away * dir, alpha = e)
                "slideLeft" -> Frame(dx = 0.5f * away * dir, alpha = e)
                "slideRight" -> Frame(dx = -0.5f * away * dir, alpha = e)
                "zoomOut" -> Frame(scale = 1.8f - 0.8f * e, alpha = e)
                "rotateIn" -> Frame(rotation = 25f * away * dir, scale = 0.6f + 0.4f * e, alpha = e)
                "typewriter", "wipe" -> Frame(reveal = if (id == "typewriter") p.coerceIn(0f, 1f) else e, alpha = if (id == "wipe") 1f else 1f)
                else -> Frame()
            }
        }

        private fun wave(t: Float, periodMs: Float) = sin(2f * PI.toFloat() * t / periodMs)

        private fun loop(id: String, t: Float, f: Frame): Frame = when (id) {
            "pulse" -> f.copy(scale = f.scale * (1f + 0.05f * (0.5f - 0.5f * cos(2f * PI.toFloat() * t / 1100f))))
            "float" -> f.copy(dy = f.dy + 0.012f * wave(t, 2400f))
            "wobble" -> f.copy(rotation = f.rotation + 3f * wave(t, 900f))
            "shake" -> f.copy(dx = f.dx + 0.006f * wave(t, 90f), dy = f.dy + 0.004f * wave(t, 130f))
            "breathe" -> f.copy(alpha = f.alpha * (0.78f + 0.22f * (0.5f + 0.5f * cos(2f * PI.toFloat() * t / 2600f))))
            else -> f
        }
    }
}
