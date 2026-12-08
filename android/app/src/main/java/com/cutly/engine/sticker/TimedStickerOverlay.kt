package com.cutly.engine.sticker

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.StaticOverlaySettings

/** A bounded-time PNG sticker. Animated WebP support is added on top of this shared overlay API. */
@OptIn(UnstableApi::class)
class TimedStickerOverlay(ctx: Context, src: String, startMs: Long, endMs: Long, x: Float, y: Float, scale: Float, rotation: Float, opacity: Float,
    /** Output short side / 1080: the picture is drawn at its pixel size, so smaller outputs (preview 540, 720p) shrink it like text does. */
    outScale: Float = 1f,
) : BitmapOverlay() {
    private val startUs = startMs * 1000
    private val endUs = endMs * 1000
    private val bitmap = decode(ctx, Uri.parse(src)) ?: EMPTY
    private val settings = StaticOverlaySettings.Builder()
        .setBackgroundFrameAnchor(x, y)
        .setOverlayFrameAnchor(0f, 0f)
        .setScale(scale * outScale, scale * outScale)
        .setRotationDegrees(rotation)
        .setAlphaScale(opacity.coerceIn(0f, 1f))
        .build()

    override fun getBitmap(presentationTimeUs: Long): Bitmap = if (presentationTimeUs in startUs until endUs) bitmap else EMPTY
    override fun getOverlaySettings(presentationTimeUs: Long) = settings

    private fun decode(ctx: Context, uri: Uri): Bitmap? = runCatching {
        val stream = if (uri.scheme == "asset") ctx.assets.open(uri.path.orEmpty().removePrefix("/")) else ctx.contentResolver.openInputStream(uri)
        stream?.use { BitmapFactory.decodeStream(it) }
    }.getOrNull()

    companion object { private val EMPTY = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888) }
}
