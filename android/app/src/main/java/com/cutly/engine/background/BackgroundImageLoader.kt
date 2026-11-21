package com.cutly.engine.background

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import java.io.InputStream

/** Decodes a background picture (asset:///, file://, content://) at most [maxSide] px, EXIF-rotated. */
object BackgroundImageLoader {

    fun load(ctx: Context, uriString: String, maxSide: Int): Bitmap? = runCatching {
        val uri = Uri.parse(uriString)
        fun open(): InputStream = when (uri.scheme) {
            "asset" -> ctx.assets.open(uri.path.orEmpty().removePrefix("/"))
            "file", null -> java.io.File(uri.path ?: uriString).inputStream()
            else -> ctx.contentResolver.openInputStream(uri)!!
        }
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        open().use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxSide) sample *= 2
        val bmp = open().use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
            ?: return null
        val degrees = open().use {
            when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90
                ExifInterface.ORIENTATION_ROTATE_180 -> 180
                ExifInterface.ORIENTATION_ROTATE_270 -> 270
                else -> 0
            }
        }
        if (degrees == 0) bmp
        else Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, Matrix().apply { postRotate(degrees.toFloat()) }, true)
    }.getOrNull()
}
