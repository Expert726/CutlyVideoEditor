package com.cutly.engine.transition

import android.graphics.Color
import org.json.JSONObject

/**
 * Clip.transition from the project JSON (src/core/project/types.ts → ClipTransition): how a clip
 * enters from the previous one. Keep the id list in sync with TRANSITION_IDS.
 */
data class ClipTransition(
    val id: String,
    val durationMs: Long,
    val color: Int,
    /** Direction the picture moves (whip), as a unit vector in texture space. */
    val dirX: Float,
    val dirY: Float,
    val shards: Int,
    val gravity: Float,
    val spin: Float,
    val spread: Float,
    val seed: Int,
) {
    companion object {
        val IDS = setOf("flash", "shatter", "glitch", "whip", "zoomBlur", "spin", "lightLeak", "filmBurn", "slice")

        /** null = hard cut. [clipMs] limits the transition to half the clip. */
        fun parse(json: JSONObject?, clipMs: Long): ClipTransition? {
            val id = json?.optString("id")?.takeIf { it in IDS } ?: return null
            val defaultColor = if (id == "lightLeak") Color.rgb(255, 170, 90) else Color.WHITE
            val color = json.optString("color").takeIf { it.isNotEmpty() }?.let { runCatching { Color.parseColor(it) }.getOrNull() } ?: defaultColor
            // Sampling uv + dir moves the picture towards -dir: "left" = picture moves left.
            val (dx, dy) = when (json.optString("direction", "left")) {
                "right" -> -1f to 0f
                "up" -> 0f to -1f
                "down" -> 0f to 1f
                else -> 1f to 0f
            }
            return ClipTransition(
                id = id,
                durationMs = json.optLong("durationMs", 600).coerceIn(100, 3000).coerceAtMost((clipMs / 2).coerceAtLeast(100)),
                color = color,
                dirX = dx,
                dirY = dy,
                shards = json.optInt("shards", 36).coerceIn(8, 160),
                gravity = json.optDouble("gravity", 0.65).toFloat().coerceIn(0f, 2f),
                spin = json.optDouble("spin", 100.0).toFloat().coerceIn(-720f, 720f),
                spread = json.optDouble("spread", 0.9).toFloat().coerceIn(0f, 3f),
                seed = json.optInt("seed", 42),
            )
        }
    }
}

/** Where the previous clip's last frame comes from (frozen under / over the transition). */
data class PrevFrameSource(val uri: String, val isVideo: Boolean, val sourceMs: Long)
