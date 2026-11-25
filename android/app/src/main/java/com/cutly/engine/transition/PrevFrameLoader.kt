package com.cutly.engine.transition

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.util.Log
import com.cutly.engine.background.BackgroundImageLoader
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.TimeUnit
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * The previous clip's last frame for a transition.
 * [prefetch] runs when the composition is built: it grabs the frame on a background thread and
 * caches it as a small JPEG. [decode] runs on the GL thread when the transition starts and only
 * decodes that JPEG (a few ms), so the preview doesn't hitch and only one bitmap is in memory.
 */
object PrevFrameLoader {
    private val io = Executors.newSingleThreadExecutor { r -> Thread(r, "cutly-transition-frames").apply { isDaemon = true } }

    fun prefetch(ctx: Context, src: PrevFrameSource, maxSide: Int): Future<File?> {
        val app = ctx.applicationContext
        return io.submit<File?> {
            val dir = File(app.cacheDir, "transition-frames").apply { mkdirs() }
            val out = File(dir, "f_${(src.uri + "|" + src.sourceMs + "|" + src.isVideo + "|" + maxSide).hashCode().toUInt()}.jpg")
            if (out.length() > 0) return@submit out
            val bmp = grab(app, src, maxSide) ?: return@submit null
            runCatching { FileOutputStream(out).use { bmp.compress(Bitmap.CompressFormat.JPEG, 90, it) } }
            bmp.recycle()
            out.takeIf { it.length() > 0 }
        }
    }

    /** Waits for [frame] (normally ready long before) and decodes it. null = no frame: the transition is skipped. */
    fun decode(frame: Future<File?>): Bitmap? = runCatching {
        frame.get(8, TimeUnit.SECONDS)?.let { BitmapFactory.decodeFile(it.absolutePath) }
    }.onFailure { Log.w("Cutly", "transition: previous frame not ready", it) }.getOrNull()

    private fun grab(ctx: Context, src: PrevFrameSource, maxSide: Int): Bitmap? = runCatching {
        if (!src.isVideo) return@runCatching BackgroundImageLoader.load(ctx, src.uri, maxSide)
        val r = MediaMetadataRetriever()
        try {
            val uri = Uri.parse(src.uri)
            if (uri.scheme == "asset") ctx.assets.openFd(uri.path.orEmpty().removePrefix("/")).use { r.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
            else r.setDataSource(ctx, uri)
            // A frame just before the trim end (the end itself can be past the last frame).
            val us = (src.sourceMs - 40).coerceAtLeast(0) * 1000
            val w = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 0
            val h = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 0
            val k = if (w > 0 && h > 0) minOf(1f, maxSide.toFloat() / max(w, h)) else 1f
            val bmp = if (Build.VERSION.SDK_INT >= 27 && k < 1f) {
                // Fits inside the box keeping the aspect; the retriever applies the rotation.
                r.getScaledFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST, (w * k).roundToInt(), (h * k).roundToInt())
            } else {
                r.getFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST)
            } ?: return@runCatching null
            val s = minOf(1f, maxSide.toFloat() / max(bmp.width, bmp.height))
            if (s < 1f) Bitmap.createScaledBitmap(bmp, (bmp.width * s).roundToInt().coerceAtLeast(1), (bmp.height * s).roundToInt().coerceAtLeast(1), true).also { bmp.recycle() } else bmp
        } finally {
            runCatching { r.release() }
        }
    }.onFailure { Log.w("Cutly", "transition: previous frame unavailable (${src.uri})", it) }.getOrNull()
}
