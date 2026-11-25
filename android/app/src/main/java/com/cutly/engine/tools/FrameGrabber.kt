package com.cutly.engine.tools

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import java.io.File
import java.io.FileOutputStream
import kotlin.math.min

/** Freeze tool: saves one video frame as a JPEG in app storage (so drafts keep working). */
object FrameGrabber {
    data class Result(val uri: String, val aspect: Double)

    fun grab(ctx: Context, uriString: String, sourceMs: Long): Result {
        val r = MediaMetadataRetriever()
        try {
            val uri = Uri.parse(uriString)
            if (uri.scheme == "asset") ctx.assets.openFd(uri.path.orEmpty().removePrefix("/")).use { r.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
            else r.setDataSource(ctx, uri)
            var bmp = r.getFrameAtTime(sourceMs * 1000, MediaMetadataRetriever.OPTION_CLOSEST) ?: error("Can't read that frame")
            // Keep memory and file size sane: short side at most 1080.
            val k = min(1f, 1080f / min(bmp.width, bmp.height))
            if (k < 1f) bmp = Bitmap.createScaledBitmap(bmp, (bmp.width * k).toInt(), (bmp.height * k).toInt(), true)
            val out = File(ctx.filesDir, "frames").apply { mkdirs() }.let { File(it, "freeze_${System.currentTimeMillis()}.jpg") }
            FileOutputStream(out).use { bmp.compress(Bitmap.CompressFormat.JPEG, 92, it) }
            val aspect = bmp.width.toDouble() / bmp.height
            bmp.recycle()
            return Result("file://${out.absolutePath}", aspect)
        } finally {
            runCatching { r.release() }
        }
    }
}
