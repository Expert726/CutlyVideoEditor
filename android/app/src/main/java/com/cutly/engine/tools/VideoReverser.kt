package com.cutly.engine.tools

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Paint
import android.graphics.Rect
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import android.net.Uri
import android.os.Build
import android.util.Log
import java.io.File
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Reverse tool: writes the trimmed part of a video backwards into a new MP4 (no sound — reversed
 * speech is noise; the clip's audio is dropped). Frames are fetched from the end in small batches
 * so memory stays low on 3–4 GB phones; output is H.264 Baseline, short side ≤ 720 px.
 */
object VideoReverser {
    data class Result(val uri: String, val durationMs: Long, val aspect: Double)

    private const val MAX_SHORT_SIDE = 720
    private const val BATCH_BYTES = 48L * 1024 * 1024

    fun reverse(ctx: Context, uriString: String, startMs: Long, endMs: Long, onProgress: (Int) -> Unit, isCancelled: () -> Boolean): Result {
        val r = MediaMetadataRetriever()
        val uri = Uri.parse(uriString)
        if (uri.scheme == "asset") ctx.assets.openFd(uri.path.orEmpty().removePrefix("/")).use { r.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
        else r.setDataSource(ctx, uri)

        val out = File(ctx.filesDir, "reversed").apply { mkdirs() }.let { File(it, "rev_${System.currentTimeMillis()}.mp4") }
        var encoder: MediaCodec? = null
        var muxer: MediaMuxer? = null
        try {
            val durationMs = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: error("Can't read video length")
            val frameCount = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_FRAME_COUNT)?.toIntOrNull()
            val fps = if (frameCount != null && frameCount > 0) (frameCount * 1000.0 / durationMs).coerceIn(10.0, 60.0) else 30.0
            val from = startMs.coerceIn(0, durationMs)
            val to = (if (endMs > from) endMs else durationMs).coerceIn(from, durationMs)
            val firstIdx = (from * fps / 1000).toInt()
            val lastIdx = min(((to * fps / 1000).toInt()), (frameCount ?: Int.MAX_VALUE)) - 1 // inclusive
            val total = (lastIdx - firstIdx + 1).coerceAtLeast(1)

            // Output size from the first frame (frames come out already rotated upright).
            val probe = frameAt(r, lastIdx, fps) ?: error("Can't read video frames")
            val scale = min(1.0, MAX_SHORT_SIDE.toDouble() / min(probe.width, probe.height))
            val w = even((probe.width * scale).roundToInt())
            val h = even((probe.height * scale).roundToInt())
            val batch = (BATCH_BYTES / (probe.width.toLong() * probe.height * 4)).toInt().coerceIn(1, 12)
            probe.recycle()

            val format = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, w, h).apply {
                setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
                setInteger(MediaFormat.KEY_BIT_RATE, (w * h * fps * 0.15).toInt().coerceIn(1_000_000, 12_000_000))
                setInteger(MediaFormat.KEY_FRAME_RATE, fps.roundToInt())
                setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1)
                // Baseline = no B-frames, so output order = presentation order (we set the times).
                setInteger(MediaFormat.KEY_PROFILE, MediaCodecInfo.CodecProfileLevel.AVCProfileBaseline)
            }
            val enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC).also { encoder = it }
            enc.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            val surface = enc.createInputSurface()
            enc.start()
            val mux = MediaMuxer(out.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4).also { muxer = it }
            val drainer = Drainer(enc, mux, (1_000_000 / fps).toLong())

            val paint = Paint(Paint.FILTER_BITMAP_FLAG)
            val dst = Rect(0, 0, w, h)
            var done = 0
            var end = lastIdx
            while (end >= firstIdx) {
                if (isCancelled()) error("cancelled")
                val start = max(firstIdx, end - batch + 1)
                val frames = framesAt(r, start, end - start + 1, fps)
                for (bmp in frames.asReversed()) {
                    val canvas = if (Build.VERSION.SDK_INT >= 23) surface.lockHardwareCanvas() else surface.lockCanvas(null)
                    canvas.drawBitmap(bmp, null, dst, paint)
                    surface.unlockCanvasAndPost(canvas)
                    bmp.recycle()
                    drainer.drain(endOfStream = false)
                    done++
                    onProgress((done * 100 / total).coerceIn(0, 99))
                }
                end = start - 1
            }
            enc.signalEndOfInputStream()
            drainer.drain(endOfStream = true)
            Log.d("Cutly", "reverse: $done frames ${w}x$h @${"%.1f".format(fps)}fps -> ${out.name}")
            onProgress(100)
            return Result("file://${out.absolutePath}", (done * 1000 / fps).toLong(), w.toDouble() / h)
        } catch (e: Exception) {
            out.delete()
            throw e
        } finally {
            runCatching { encoder?.stop() }
            runCatching { encoder?.release() }
            runCatching { muxer?.stop() }
            runCatching { muxer?.release() }
            runCatching { r.release() }
        }
    }

    private fun even(n: Int) = max(2, n - n % 2)

    private fun frameAt(r: MediaMetadataRetriever, index: Int, fps: Double): Bitmap? =
        if (Build.VERSION.SDK_INT >= 28) runCatching { r.getFrameAtIndex(index) }.getOrNull()
        else r.getFrameAtTime((index * 1_000_000 / fps).toLong(), MediaMetadataRetriever.OPTION_CLOSEST)

    /** Frames [start, start+count) in order. Android 9+: one sequential decode; older: one by one. */
    private fun framesAt(r: MediaMetadataRetriever, start: Int, count: Int, fps: Double): List<Bitmap> =
        if (Build.VERSION.SDK_INT >= 28) runCatching { r.getFramesAtIndex(start, count) }.getOrNull()
            ?: (start until start + count).mapNotNull { frameAt(r, it, fps) }
        else (start until start + count).mapNotNull { frameAt(r, it, fps) }

    /** Moves encoded frames to the muxer, stamping evenly spaced presentation times. */
    private class Drainer(private val enc: MediaCodec, private val mux: MediaMuxer, private val frameUs: Long) {
        private val info = MediaCodec.BufferInfo()
        private var track = -1
        private var written = 0L

        fun drain(endOfStream: Boolean) {
            while (true) {
                val idx = enc.dequeueOutputBuffer(info, if (endOfStream) 10_000 else 0)
                when {
                    idx == MediaCodec.INFO_TRY_AGAIN_LATER -> if (!endOfStream) return
                    idx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                        track = mux.addTrack(enc.outputFormat)
                        mux.start()
                    }
                    idx >= 0 -> {
                        val buf = enc.getOutputBuffer(idx)
                        if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) info.size = 0
                        if (info.size > 0 && buf != null && track >= 0) {
                            info.presentationTimeUs = written * frameUs
                            written++
                            mux.writeSampleData(track, buf, info)
                        }
                        enc.releaseOutputBuffer(idx, false)
                        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
                    }
                }
            }
        }
    }
}
