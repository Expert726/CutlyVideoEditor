package com.cutly.engine.tools

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import com.cutly.engine.media.MediaProbe
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** Voiceover recording (Music → Voiceover). One take at a time, AAC in <files>/voiceover. */
object VoiceRecorder {
    private var recorder: MediaRecorder? = null
    private var file: File? = null
    private var startedAt = 0L

    fun start(ctx: Context) {
        stopQuietly()
        val out = File(ctx.filesDir, "voiceover").apply { mkdirs() }.let { File(it, "voice_${System.currentTimeMillis()}.m4a") }
        val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(ctx) else @Suppress("DEPRECATION") MediaRecorder()
        r.setAudioSource(MediaRecorder.AudioSource.MIC)
        r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        r.setAudioSamplingRate(44_100)
        r.setAudioEncodingBitRate(128_000)
        r.setOutputFile(out.absolutePath)
        r.prepare()
        r.start()
        recorder = r
        file = out
        startedAt = System.currentTimeMillis()
    }

    /** Returns (file:// uri, durationMs), or null when the take was too short to keep. */
    fun stop(ctx: Context): Pair<String, Long>? {
        val r = recorder ?: return null
        val f = file
        recorder = null
        file = null
        val ok = runCatching { r.stop() }.isSuccess // throws when stopped right after start
        r.release()
        if (!ok || f == null) {
            f?.delete()
            return null
        }
        val uri = Uri.fromFile(f)
        val ms = MediaProbe.durationMs(ctx, uri) ?: (System.currentTimeMillis() - startedAt)
        return uri.toString() to ms
    }

    fun cancel() = stopQuietly()

    private fun stopQuietly() {
        recorder?.let { runCatching { it.stop() }; it.release() }
        recorder = null
        file?.delete()
        file = null
    }
}

/** Plays a catalog track (or any file) so the user can hear it before tapping Use. */
object PreviewPlayer {
    private var player: MediaPlayer? = null

    fun play(ctx: Context, uri: String, onDone: () -> Unit) {
        stop()
        val p = MediaPlayer()
        p.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
        p.setDataSource(ctx, Uri.parse(uri))
        p.setOnCompletionListener { stop(); onDone() }
        p.setOnPreparedListener { it.start() }
        p.prepareAsync() // works for local files and http(s) streams
        player = p
    }

    fun stop() {
        player?.let { runCatching { it.stop() }; it.release() }
        player = null
    }
}

/** Downloads catalog files (music, sticker packs) into <files>/<folder>, cached by URL. */
object Downloader {
    /** Files already in <files>/downloads/<folder>, newest first (e.g. "My stickers"). */
    fun list(ctx: Context, folder: String): List<String> {
        require(folder.matches(Regex("[a-z0-9_-]{1,32}"))) { "Bad folder" }
        return (File(ctx.filesDir, "downloads/$folder").listFiles { f -> !f.name.endsWith(".part") } ?: emptyArray())
            .sortedByDescending { it.lastModified() }
            .map { Uri.fromFile(it).toString() }
    }

    /** Returns the local file:// uri. Already-downloaded URLs return immediately. */
    fun download(ctx: Context, url: String, folder: String, onProgress: (Int) -> Unit, isCancelled: () -> Boolean): String {
        require(folder.matches(Regex("[a-z0-9_-]{1,32}"))) { "Bad folder" }
        val dir = File(ctx.filesDir, "downloads/$folder").apply { mkdirs() }
        val ext = url.substringAfterLast('.', "bin").substringBefore('?').take(5)
        val name = MessageDigest.getInstance("SHA-1").digest(url.toByteArray()).joinToString("") { "%02x".format(it) }.take(24)
        val out = File(dir, "$name.$ext")
        if (out.exists() && out.length() > 0) return Uri.fromFile(out).toString()
        val tmp = File(dir, "$name.part")
        // Local files (e.g. "My stickers" from the gallery): copy byte-for-byte (keeps PNG transparency).
        val src = Uri.parse(url)
        if (src.scheme == "content" || src.scheme == "file") {
            val mime = ctx.contentResolver.getType(src) ?: ""
            val localExt = when {
                mime.endsWith("png") -> "png"; mime.endsWith("webp") -> "webp"; mime.endsWith("gif") -> "gif"
                mime.contains("jpeg") || mime.endsWith("jpg") -> "jpg"; else -> ext
            }
            val local = File(dir, "$name.$localExt")
            if (local.exists() && local.length() > 0) return Uri.fromFile(local).toString()
            ctx.contentResolver.openInputStream(src).use { input ->
                requireNotNull(input) { "Can't open that file" }
                tmp.outputStream().use { input.copyTo(it) }
            }
            check(tmp.renameTo(local)) { "Could not save file" }
            onProgress(100)
            return Uri.fromFile(local).toString()
        }
        val conn = (URL(url).openConnection() as HttpURLConnection).apply { connectTimeout = 15_000; readTimeout = 30_000 }
        try {
            check(conn.responseCode in 200..299) { "Download failed (${conn.responseCode})" }
            val total = conn.contentLengthLong
            var done = 0L
            var lastPct = -1
            conn.inputStream.use { input ->
                tmp.outputStream().use { output ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        if (isCancelled()) error("cancelled")
                        val n = input.read(buf)
                        if (n < 0) break
                        output.write(buf, 0, n)
                        done += n
                        val pct = if (total > 0) (done * 100 / total).toInt() else -1
                        if (pct != lastPct) { lastPct = pct; onProgress(pct) }
                    }
                }
            }
            check(tmp.renameTo(out)) { "Could not save download" }
            return Uri.fromFile(out).toString()
        } catch (e: Exception) {
            tmp.delete()
            throw e
        } finally {
            conn.disconnect()
        }
    }
}
