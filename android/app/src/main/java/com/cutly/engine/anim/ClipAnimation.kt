package com.cutly.engine.anim

import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/**
 * Clip.animation from the project JSON (src/core/project/types.ts → ClipAnimation):
 * In / Out presets with a duration, or one Combo preset that runs for the whole clip; optional
 * custom Motion (scale / pan from → to, on top of In / Out / Combo) and a colour Flash at the clip start.
 * [at] turns "time inside the clip" into how the clip is drawn on that frame.
 * Keep the preset list in sync with ANIM_IDS / COMBO_IDS in src/core/project/types.ts.
 */
class ClipAnimation(
    private val inId: String?,
    private val inMs: Long,
    private val outId: String?,
    private val outMs: Long,
    private val comboId: String?,
    /** Clip opacity (Opacity tool), applied on every frame. 1 = opaque. */
    private val opacity: Float = 1f,
    /** Custom keyframed move over the whole clip (ClipAnimation.motion), on top of the preset. */
    private val motion: Motion? = null,
    /** Colour flash at the start of the clip (ClipAnimation.flash); 0 = none. */
    private val flashMs: Long = 0,
    private val flashColor: Int = Color.WHITE,
) {
    /** from → to over the clip. panX / panY are fractions of the frame (+x right, +y up). */
    data class Motion(
        val scale: Pair<Float, Float>,
        val panX: Pair<Float, Float>,
        val panY: Pair<Float, Float>,
        val ease: String,
    )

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
        /** 0..1 mix of [flashColor] over the clip. */
        val flash: Float = 0f,
        val flashColor: Int = Color.WHITE,
    ) {
        val isIdentity get() = dx == 0f && dy == 0f && scale == 1f && rotation == 0f && alpha >= 1f && blur <= 0f && flash <= 0f
    }

    fun at(localMs: Long, clipMs: Long): Frame {
        var f = presetAt(localMs, clipMs)
        if (motion != null) {
            val p = localMs.toFloat() / clipMs.coerceAtLeast(1)
            val e = when (motion.ease) { "linear" -> p.coerceIn(0f, 1f); "out" -> easeOut(p); else -> easeInOut(p) }
            fun lerp(r: Pair<Float, Float>) = r.first + (r.second - r.first) * e
            f = f.copy(scale = f.scale * lerp(motion.scale), dx = f.dx + 2f * lerp(motion.panX), dy = f.dy + 2f * lerp(motion.panY))
        }
        if (flashMs > 0 && localMs < flashMs) {
            f = f.copy(flash = 1f - easeOut(localMs.toFloat() / flashMs), flashColor = flashColor)
        }
        return if (opacity >= 1f) f else f.copy(alpha = f.alpha * opacity)
    }

    private fun presetAt(localMs: Long, clipMs: Long): Frame {
        if (comboId != null) return combo(comboId, localMs.toFloat(), clipMs.coerceAtLeast(1).toFloat())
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
        fun parse(json: JSONObject?, opacity: Float = 1f): ClipAnimation? {
            val o = opacity.coerceIn(0f, 1f)
            if (json == null) return if (o < 1f) ClipAnimation(null, 500, null, 500, null, o) else null
            val inObj = json.optJSONObject("in")
            val outObj = json.optJSONObject("out")
            val motion = parseMotion(json.optJSONObject("motion"))
            val combo = json.optJSONObject("combo")?.optString("id")?.takeIf { it.isNotEmpty() }
            val inId = inObj?.optString("id")?.takeIf { it.isNotEmpty() }
            val outId = outObj?.optString("id")?.takeIf { it.isNotEmpty() }
            val flash = json.optJSONObject("flash")
            val flashMs = flash?.optLong("durationMs", 0)?.coerceIn(0, 2000) ?: 0
            val flashColor = flash?.optString("color")?.takeIf { it.isNotEmpty() }?.let { runCatching { Color.parseColor(it) }.getOrNull() } ?: Color.WHITE
            if (combo == null && inId == null && outId == null && motion == null && flashMs == 0L) {
                return if (o < 1f) ClipAnimation(null, 500, null, 500, null, o) else null
            }
            return ClipAnimation(
                inId = if (combo != null) null else inId,
                inMs = (inObj?.optLong("durationMs", 500) ?: 500).coerceIn(100, MAX_DURATION_MS),
                outId = if (combo != null) null else outId,
                outMs = (outObj?.optLong("durationMs", 500) ?: 500).coerceIn(100, MAX_DURATION_MS),
                comboId = combo,
                opacity = o,
                motion = motion,
                flashMs = flashMs,
                flashColor = flashColor,
            )
        }

        private fun range(a: JSONArray?, default: Float, min: Float, max: Float): Pair<Float, Float> {
            if (a == null || a.length() < 2) return default to default
            return a.optDouble(0, default.toDouble()).toFloat().coerceIn(min, max) to a.optDouble(1, default.toDouble()).toFloat().coerceIn(min, max)
        }

        private fun parseMotion(m: JSONObject?): Motion? {
            if (m == null) return null
            return Motion(
                scale = range(m.optJSONArray("scale"), 1f, 0.1f, 5f),
                panX = range(m.optJSONArray("panX"), 0f, -1f, 1f),
                panY = range(m.optJSONArray("panY"), 0f, -1f, 1f),
                ease = m.optString("ease", "inOut"),
            )
        }

        private fun easeOut(p: Float) = 1f - (1f - p.coerceIn(0f, 1f)).pow(3)
        private fun easeInOut(p: Float): Float { val t = p.coerceIn(0f, 1f); return t * t * (3f - 2f * t) }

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

        private fun combo(id: String, t: Float, clipMs: Float): Frame = when (id) {
            // Slow push-in over the whole clip (Ken Burns), and a slow sideways drift with a slight zoom.
            "kenBurns" -> Frame(scale = 1f + 0.14f * easeInOut(t / clipMs))
            "drift" -> Frame(scale = 1.12f, dx = 0.08f - 0.16f * easeInOut(t / clipMs))
            "pendulum" -> Frame(rotation = 10f * wave(t, 1600f))
            "wobble" -> Frame(scale = 1f + 0.04f * wave(t, 500f), rotation = 3f * wave(t, 700f))
            "pulse" -> Frame(scale = 1f + 0.08f * (0.5f - 0.5f * cos(2f * PI.toFloat() * t / 900f)))
            // Slow circle with a slight tilt, zoomed in so the edges never show.
            "orbit" -> Frame(scale = 1.08f, dx = 0.03f * cos(2f * PI.toFloat() * t / 2400f), dy = 0.03f * sin(2f * PI.toFloat() * t / 2400f), rotation = 1.5f * wave(t, 2400f))
            "shake" -> Frame(dx = 0.025f * wave(t, 110f), dy = 0.02f * wave(t, 150f))
            else -> IDENTITY
        }
    }
}
