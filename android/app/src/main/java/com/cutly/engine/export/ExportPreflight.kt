package com.cutly.engine.export

import android.content.Context
import android.net.Uri
import android.os.StatFs
import org.json.JSONObject
import java.io.File
import com.cutly.engine.composition.CompositionBuilder

/**
 * Checks done before an export starts, so the user gets a clear message instead of a
 * codec error halfway through: every file still exists, and there is enough free storage.
 */
object ExportPreflight {

    private const val SAFETY_MARGIN_BYTES = 50L * 1024 * 1024

    /** Throws [EngineError] if something is wrong. */
    fun check(ctx: Context, p: JSONObject, outDir: File, checkSpace: Boolean = true) {
        val tracks = p.getJSONObject("tracks")
        val clips = tracks.getJSONArray("video")
        for (i in 0 until clips.length()) {
            val uri = clips.getJSONObject(i).getString("uri")
            if (!canOpen(ctx, uri)) throw EngineError(ErrorCode.FILE_MISSING, "Clip ${i + 1} not found: $uri", clipIndex = i)
        }
        val audio = tracks.optJSONArray("audio")
        if (audio != null) for (i in 0 until audio.length()) {
            val uri = audio.getJSONObject(i).getString("uri")
            if (!canOpen(ctx, uri)) throw EngineError(ErrorCode.FILE_MISSING, "Audio ${i + 1} not found: $uri")
        }

        // The file is written to app cache, then copied into the gallery (usually the same disk),
        // so we need room for it twice.
        if (!checkSpace) return // user chose "Export anyway" on the low-storage sheet
        val needed = estimateOutputBytes(p) * 2 + SAFETY_MARGIN_BYTES
        val free = StatFs(outDir.absolutePath).availableBytes
        if (free < needed) {
            throw EngineError(ErrorCode.NO_SPACE, "Need ~${needed / 1_048_576} MB, free ${free / 1_048_576} MB")
        }
    }

    /** Rough output size: generous H.264 bitrate (0.2 bits per pixel per frame) + 128 kbps audio. */
    fun estimateOutputBytes(p: JSONObject): Long {
        val size = CompositionBuilder.outputSize(p)
        val fps = p.getJSONObject("export").optInt("fps", 30)
        val videoBps = size.width.toLong() * size.height * fps * 2 / 10
        val bytesPerSec = (videoBps + 128_000) / 8
        return bytesPerSec * timelineLengthMs(p) / 1000
    }

    /** Sum of clip lengths on the timeline (same math as projectLengthMs in src/core/project/types.ts). */
    fun timelineLengthMs(p: JSONObject): Long {
        val clips = p.getJSONObject("tracks").getJSONArray("video")
        var total = 0L
        for (i in 0 until clips.length()) {
            val c = clips.getJSONObject(i)
            val len = c.getLong("endMs") - c.optLong("startMs", 0)
            val speed = c.optDouble("speed", 1.0).takeIf { it > 0 } ?: 1.0
            total += (len.coerceAtLeast(0) / speed).toLong()
        }
        return total
    }

    /** Also used by checkMedia (missing files when a draft opens). */

    fun canOpen(ctx: Context, uriString: String): Boolean = runCatching {
        val uri = Uri.parse(uriString)
        when (uri.scheme) {
            "content" -> ctx.contentResolver.openAssetFileDescriptor(uri, "r")?.use { true } ?: false
            "asset" -> ctx.assets.open(uri.path.orEmpty().removePrefix("/")).use { true }
            "file", null -> File(uri.path ?: uriString).let { it.isFile && it.canRead() }
            else -> true // other schemes: let Media3 try
        }
    }.getOrDefault(false)
}
