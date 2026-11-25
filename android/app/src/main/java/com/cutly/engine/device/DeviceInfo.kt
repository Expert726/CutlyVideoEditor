package com.cutly.engine.device

import android.content.Context
import android.media.MediaCodecList
import android.media.MediaFormat
import android.os.StatFs
import java.io.File

/** What this phone can do: H.264 encode sizes (Export), storage + Cutly cache (low storage sheet). */
object DeviceInfo {

    /**
     * Largest export short side (from [candidates]) that a hardware/software H.264 encoder on this
     * phone accepts at 30 fps, in portrait OR landscape (9:16 and 16:9 frames).
     */
    fun maxEncodeShortSide(candidates: IntArray = intArrayOf(2160, 1440, 1080, 720, 480, 360, 270)): Int {
        val caps = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
            .filter { it.isEncoder && it.supportedTypes.any { t -> t.equals(MediaFormat.MIMETYPE_VIDEO_AVC, true) } }
            .mapNotNull { runCatching { it.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC).videoCapabilities }.getOrNull() }
        for (s in candidates) {
            val long = s * 16 / 9 - (s * 16 / 9) % 2
            if (caps.any { v ->
                    runCatching { v.areSizeAndRateSupported(s, long, 30.0) || v.areSizeAndRateSupported(long, s, 30.0) }.getOrDefault(false)
                }) return s
        }
        return 720
    }

    /** Free bytes on the disk exports are written to (app cache; same check as ExportPreflight). */
    fun freeBytes(ctx: Context): Long = StatFs(ctx.cacheDir.absolutePath).availableBytes

    /** Cache Cutly can safely delete: thumbnails, temp files, cached downloads. Never drafts or user files. */
    private fun cacheDirs(ctx: Context): List<File> = listOfNotNull(
        ctx.cacheDir,
        ctx.externalCacheDir,
        File(ctx.filesDir, "downloads/music"),
        File(ctx.filesDir, "downloads/stickers"),
    )

    fun cacheBytes(ctx: Context): Long = cacheDirs(ctx).sumOf { size(it) }

    /** Deletes the cache folders' contents; returns bytes freed. */
    fun clearCache(ctx: Context): Long {
        var freed = 0L
        for (dir in cacheDirs(ctx)) dir.listFiles()?.forEach { f ->
            val n = size(f)
            if (f.deleteRecursively()) freed += n
        }
        return freed
    }

    private fun size(f: File): Long = if (!f.exists()) 0 else if (f.isFile) f.length() else (f.listFiles()?.sumOf { size(it) } ?: 0)
}
