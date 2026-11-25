package com.cutly.engine.text

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.text.StaticLayout
import android.text.TextPaint
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max

/**
 * Draws a text item into a bitmap: optional box, shadow, outline, fill.
 * StaticLayout does line breaks on '\n', alignment, Arabic/Urdu shaping and right-to-left.
 * [scale] = output short side / 1080 (all JSON sizes are px at 1080).
 */
object TextBitmapRenderer {

    fun render(ctx: Context, text: String, sizePx1080: Float, color: Int, s: TextStyleSpec, scale: Float): Bitmap {
        val size = max(1f, sizePx1080 * scale)
        val strokeW = s.strokeWidthPx * scale
        val shadowBlur = s.shadowBlurPx * scale
        val shadowDx = s.shadowDx * scale
        val shadowDy = s.shadowDy * scale
        val content = text.ifEmpty { " " }

        val fill = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = size
            typeface = FontCache.get(ctx, s.font)
            this.color = color
            letterSpacing = s.letterSpacing // the outline paint copies this
        }
        val outline = TextPaint(fill).apply {
            style = Paint.Style.STROKE
            strokeWidth = strokeW * 2 // centred on the glyph edge: the outer half shows
            strokeJoin = Paint.Join.ROUND
            this.color = s.strokeColor
        }

        val width = max(1, ceil(content.split('\n').maxOf { fill.measureText(it) }).toInt())
        val fillLayout = layout(content, fill, width, s)
        val outlineLayout = if (strokeW > 0f) layout(content, outline, width, s) else null

        val padX = if (s.boxColor != null) size * 0.4f else 0f
        val padY = if (s.boxColor != null) size * 0.2f else 0f
        val shadowExtent = if (shadowBlur > 0f || shadowDx != 0f || shadowDy != 0f) shadowBlur * 2 + max(abs(shadowDx), abs(shadowDy)) else 0f
        val margin = ceil(max(strokeW, shadowExtent)) + 2f

        val bw = ceil(width + 2 * (padX + margin)).toInt()
        val bh = ceil(fillLayout.height + 2 * (padY + margin)).toInt()
        val bmp = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)

        s.boxColor?.let {
            val r = size * 0.25f
            canvas.drawRoundRect(RectF(margin, margin, bw - margin, bh - margin), r, r, Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = it })
        }

        canvas.translate(margin + padX, margin + padY)
        // Shadow goes on the bottom-most layer (outline if there is one, else the fill).
        val shadowPaint = if (outlineLayout != null) outline else fill
        if (shadowExtent > 0f) shadowPaint.setShadowLayer(max(0.5f, shadowBlur), shadowDx, shadowDy, s.shadowColor)
        outlineLayout?.draw(canvas)
        fillLayout.draw(canvas)
        return bmp
    }

    private fun layout(text: String, paint: TextPaint, width: Int, s: TextStyleSpec): StaticLayout =
        StaticLayout.Builder.obtain(text, 0, text.length, paint, width)
            .setAlignment(s.align)
            .setIncludePad(false)
            .build()
}
