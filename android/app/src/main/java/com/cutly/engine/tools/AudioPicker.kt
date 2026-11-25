package com.cutly.engine.tools

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import com.cutly.engine.media.MediaProbe
import java.io.File

/**
 * Audio tool: Android's built-in file picker for sound files (no library). The picked file is
 * copied into app storage so the project keeps working after the picker's permission ends.
 */
object AudioPicker {
    const val REQUEST_CODE = 4711

    data class Picked(val uri: String, val name: String, val durationMs: Long)

    fun intent(): Intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "audio/*"
    }

    /** Copies the chosen file; call off the main thread. */
    fun import(ctx: Context, source: Uri): Picked {
        val name = displayName(ctx, source) ?: "Audio"
        val ext = name.substringAfterLast('.', "m4a").take(5)
        val out = File(ctx.filesDir, "audio").apply { mkdirs() }.let { File(it, "audio_${System.currentTimeMillis()}.$ext") }
        ctx.contentResolver.openInputStream(source).use { input ->
            requireNotNull(input) { "Can't open that file" }
            out.outputStream().use { input.copyTo(it) }
        }
        val fileUri = Uri.fromFile(out)
        val duration = MediaProbe.durationMs(ctx, fileUri) ?: run {
            out.delete()
            error("That file isn't a supported audio file")
        }
        return Picked(fileUri.toString(), name.substringBeforeLast('.'), duration)
    }

    fun resultUri(resultCode: Int, data: Intent?): Uri? = if (resultCode == Activity.RESULT_OK) data?.data else null

    private fun displayName(ctx: Context, uri: Uri): String? = runCatching {
        ctx.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) c.getString(0) else null
        }
    }.getOrNull()
}
