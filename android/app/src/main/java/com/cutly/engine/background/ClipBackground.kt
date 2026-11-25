package com.cutly.engine.background

import org.json.JSONObject

/**
 * Clip.background from the project JSON (src/core/project/types.ts → ClipBackground).
 * Missing / "black" = old behaviour (black bars), rendered without the custom shader.
 */
sealed class ClipBackground {
    /** Blur strength 1..5 (default 3). */
    data class Blur(val level: Int) : ClipBackground()
    data class Solid(val argb: Int) : ClipBackground()
    data class Picture(val uri: String) : ClipBackground()

    companion object {
        /** Gaussian sigma in px at a 1080 px short side, per blur level 1..5. */
        val BLUR_SIGMA_1080 = floatArrayOf(8f, 16f, 28f, 44f, 64f)

        /** null = black (no background effect needed). */
        fun parse(json: JSONObject?): ClipBackground? {
            if (json == null) return null
            return when (json.optString("type", "black")) {
                "blur" -> Blur(json.optInt("blur", 3).coerceIn(1, 5))
                "color" -> runCatching { Solid(android.graphics.Color.parseColor(json.optString("color", "#000000"))) }.getOrNull()
                "image" -> json.optString("imageUri").takeIf { it.isNotEmpty() }?.let { Picture(it) }
                else -> null
            }
        }
    }
}
