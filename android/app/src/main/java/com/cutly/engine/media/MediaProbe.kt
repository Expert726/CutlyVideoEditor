package com.cutly.engine.media

import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri

/** Reads facts about a media file (duration, …) without decoding it. */
object MediaProbe {

    /** Duration in ms, or null if it can't be read. Supports content://, file:// and asset:///. */
    fun durationMs(ctx: Context, uri: Uri): Long? {
        return withRetriever(ctx, uri) { r -> r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()?.takeIf { it > 0 } }
    }

    private fun <T> withRetriever(ctx: Context, uri: Uri, read: (MediaMetadataRetriever) -> T?): T? {
        val r = MediaMetadataRetriever()
        return try {
            if (uri.scheme == "asset") ctx.assets.openFd(uri.path.orEmpty().removePrefix("/")).use { r.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
            else r.setDataSource(ctx, uri)
            read(r)
        } catch (e: Exception) {
            null
        } finally {
            runCatching { r.release() }
        }
    }
}
