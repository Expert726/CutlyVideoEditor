package com.cutly.engine.text

import android.graphics.Color
import android.text.Layout
import org.json.JSONObject

/** TextItem.style from the project JSON (src/core/project/types.ts → TextStyle). Sizes are px at 1080. */
data class TextStyleSpec(
    val font: String = "default",
    val align: Layout.Alignment = Layout.Alignment.ALIGN_CENTER,
    val boxColor: Int? = null,
    val strokeColor: Int = Color.BLACK,
    val strokeWidthPx: Float = 0f,
    val shadowColor: Int = Color.BLACK,
    val shadowBlurPx: Float = 0f,
    val shadowDx: Float = 0f,
    val shadowDy: Float = 0f,
    /** Letter spacing in em (0.25 = wide, for subtitles). */
    val letterSpacing: Float = 0f,
) {
    companion object {
        fun parse(json: JSONObject?): TextStyleSpec {
            if (json == null) return TextStyleSpec()
            fun color(s: String?, fallback: Int) = runCatching { Color.parseColor(s) }.getOrDefault(fallback)
            val bg = json.optJSONObject("background")
            val stroke = json.optJSONObject("stroke")
            val shadow = json.optJSONObject("shadow")
            return TextStyleSpec(
                font = json.optString("font", "default"),
                letterSpacing = json.optDouble("letterSpacing", 0.0).toFloat().coerceIn(-0.1f, 1f),
                align = when (json.optString("align", "center")) {
                    "left" -> Layout.Alignment.ALIGN_NORMAL
                    "right" -> Layout.Alignment.ALIGN_OPPOSITE
                    else -> Layout.Alignment.ALIGN_CENTER
                },
                boxColor = bg?.let {
                    val c = color(it.optString("color"), Color.BLACK)
                    val a = (it.optDouble("opacity", 0.6).coerceIn(0.0, 1.0) * 255).toInt()
                    Color.argb(a, Color.red(c), Color.green(c), Color.blue(c))
                },
                strokeColor = color(stroke?.optString("color"), Color.BLACK),
                strokeWidthPx = stroke?.optDouble("widthPx", 0.0)?.toFloat() ?: 0f,
                shadowColor = color(shadow?.optString("color"), Color.BLACK),
                shadowBlurPx = shadow?.optDouble("blurPx", 0.0)?.toFloat() ?: 0f,
                shadowDx = shadow?.optDouble("dx", 0.0)?.toFloat() ?: 0f,
                shadowDy = shadow?.optDouble("dy", 0.0)?.toFloat() ?: 0f,
            )
        }
    }
}
