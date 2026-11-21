package com.cutly.engine.background

import android.content.Context
import android.graphics.Bitmap
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest

/**
 * Copies a picked photo into app storage (<files>/backgrounds) so the project keeps working after
 * the picker's temporary content:// permission is gone. Downsampled to <= 2048 px, JPEG.
 * The same source always maps to the same file (no duplicates).
 */
object BackgroundImageStore {
    private const val MAX_SIDE = 2048

    /** Returns a file:// uri, or throws if the photo can't be read. */
    fun import(ctx: Context, sourceUri: String): String {
        val dir = File(ctx.filesDir, "backgrounds").apply { mkdirs() }
        val name = MessageDigest.getInstance("SHA-1").digest(sourceUri.toByteArray()).joinToString("") { "%02x".format(it) }.take(20)
        val out = File(dir, "$name.jpg")
        if (!out.exists()) {
            val bmp = BackgroundImageLoader.load(ctx, sourceUri, MAX_SIDE) ?: error("Could not read photo: $sourceUri")
            val tmp = File(dir, "$name.tmp")
            FileOutputStream(tmp).use { bmp.compress(Bitmap.CompressFormat.JPEG, 88, it) }
            bmp.recycle()
            tmp.renameTo(out)
        }
        return "file://${out.absolutePath}"
    }
}
