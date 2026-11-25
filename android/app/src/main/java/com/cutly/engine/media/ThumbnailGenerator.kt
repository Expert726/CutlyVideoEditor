package com.cutly.engine.media

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.media.ExifInterface
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest

/**
 * Small JPG thumbnails for the timeline, cached in <cache>/thumbs and keyed by uri + time + height,
 * so scrolling / re-opening the editor never decodes the same frame twice.
 * Runs on a background thread (called from VideoEngineModule).
 */
object ThumbnailGenerator {

    private const val JPEG_QUALITY = 70

    /** Returns `count` file:// paths for frames evenly spread over [startMs, endMs] of the source. */
    fun generate(ctx: Context, uriString: String, startMs: Long, endMs: Long, count: Int, heightPx: Int): List<String> {
        val dir = File(ctx.cacheDir, "thumbs").apply { mkdirs() }
        val uri = Uri.parse(uriString)
        val n = count.coerceIn(1, 60)
        val h = heightPx.coerceIn(16, 512)
        val isImage = isImage(ctx, uri)

        if (isImage) {
            val file = File(dir, key(uriString, -1, h) + ".jpg")
            if (!file.exists()) decodeImage(ctx, uri, h)?.let { save(it, file) }
            return List(n) { "file://${file.absolutePath}" }
        }

        val times = (0 until n).map { i -> startMs + ((endMs - startMs) * (i + 0.5) / n).toLong() }
        val files = times.map { t -> File(dir, key(uriString, t, h) + ".jpg") }
        if (files.all { it.exists() }) return files.map { "file://${it.absolutePath}" }

        val r = MediaMetadataRetriever()
        try {
            if (uri.scheme == "asset") {
                ctx.assets.openFd(uri.path.orEmpty().removePrefix("/")).use { r.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
            } else {
                r.setDataSource(ctx, uri)
            }
            times.forEachIndexed { i, t ->
                val f = files[i]
                if (f.exists()) return@forEachIndexed
                frameAt(r, t, h)?.let { save(it, f) }
            }
        } finally {
            runCatching { r.release() }
        }
        // A frame that failed to decode falls back to its neighbour so the strip has no holes.
        val ok = files.filter { it.exists() }
        return files.map { f -> "file://${(if (f.exists()) f else ok.firstOrNull() ?: f).absolutePath}" }
    }

    private fun isImage(ctx: Context, uri: Uri): Boolean {
        val mime = if (uri.scheme == "content") ctx.contentResolver.getType(uri) else null
        if (mime != null) return mime.startsWith("image/")
        val ext = uri.lastPathSegment.orEmpty().substringAfterLast('.', "").lowercase()
        return ext in setOf("jpg", "jpeg", "png", "webp", "heic", "heif", "gif", "bmp")
    }

    private fun frameAt(r: MediaMetadataRetriever, ms: Long, h: Int): Bitmap? {
        val us = ms * 1000
        val opt = MediaMetadataRetriever.OPTION_CLOSEST_SYNC
        return if (Build.VERSION.SDK_INT >= 27) {
            r.getScaledFrameAtTime(us, opt, h * 4, h)
        } else {
            r.getFrameAtTime(us, opt)?.let { scale(it, h) }
        }
    }

    private fun decodeImage(ctx: Context, uri: Uri, h: Int): Bitmap? = runCatching {
        fun open() = if (uri.scheme == "asset") ctx.assets.open(uri.path.orEmpty().removePrefix("/"))
        else ctx.contentResolver.openInputStream(uri)!!
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        open().use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (minOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= h) sample *= 2
        val bmp = open().use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
            ?: return null
        val rotation = open().use { exifRotation(ExifInterface(it)) }
        val rotated = if (rotation == 0) bmp else Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, Matrix().apply { postRotate(rotation.toFloat()) }, true)
        scale(rotated, h)
    }.getOrNull()

    private fun exifRotation(e: ExifInterface): Int = when (e.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
        ExifInterface.ORIENTATION_ROTATE_90, ExifInterface.ORIENTATION_TRANSPOSE -> 90
        ExifInterface.ORIENTATION_ROTATE_180, ExifInterface.ORIENTATION_FLIP_VERTICAL -> 180
        ExifInterface.ORIENTATION_ROTATE_270, ExifInterface.ORIENTATION_TRANSVERSE -> 270
        else -> 0
    }

    private fun scale(b: Bitmap, h: Int): Bitmap {
        if (b.height <= h) return b
        val w = (b.width.toLong() * h / b.height).toInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(b, w, h, true)
    }

    private fun save(b: Bitmap, f: File) {
        val tmp = File(f.parentFile, f.name + ".tmp")
        FileOutputStream(tmp).use { b.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, it) }
        tmp.renameTo(f)
    }

    private fun key(uri: String, ms: Long, h: Int): String {
        val d = MessageDigest.getInstance("SHA-1").digest("$uri|$ms|$h".toByteArray())
        return d.joinToString("") { "%02x".format(it) }.take(24)
    }
}
