package com.cutly.engine.storage

import android.content.Context
import org.json.JSONObject
import java.io.File

/**
 * Drafts: one project JSON per file in <files>/drafts/<id>.json (src/core/project/types.ts → Project).
 * Writes go to a temp file first and are then renamed, so a crash never leaves half a project.
 */
object DraftStore {
    data class Summary(
        val id: String,
        val name: String,
        val updatedAt: Long,
        val durationMs: Long,
        val ratio: String,
        val clipCount: Int,
        /** Media + time (inside that file) for the cover thumbnail; null when there are no clips. */
        val coverUri: String?,
        val coverKind: String?,
        val coverSourceMs: Long,
        val coverSourceDurationMs: Long,
    )

    private fun dir(ctx: Context) = File(ctx.filesDir, "drafts").apply { mkdirs() }

    /** Only safe ids become file names. */
    private fun file(ctx: Context, id: String): File {
        require(id.matches(Regex("[A-Za-z0-9_-]{1,64}"))) { "Bad draft id" }
        return File(dir(ctx), "$id.json")
    }

    fun save(ctx: Context, projectJson: String) {
        val id = JSONObject(projectJson).getString("id")
        val target = file(ctx, id)
        val tmp = File(target.parentFile, "$id.json.tmp")
        tmp.writeText(projectJson)
        if (!tmp.renameTo(target)) {
            target.delete()
            check(tmp.renameTo(target)) { "Could not save draft" }
        }
    }

    fun load(ctx: Context, id: String): String = file(ctx, id).readText()

    fun delete(ctx: Context, id: String) {
        file(ctx, id).delete()
    }

    /** Newest first. Broken files are skipped (never crash the Home screen). */
    fun list(ctx: Context): List<Summary> =
        (dir(ctx).listFiles { f -> f.name.endsWith(".json") } ?: emptyArray())
            .mapNotNull { f -> runCatching { summary(JSONObject(f.readText())) }.getOrNull() }
            .sortedByDescending { it.updatedAt }

    private fun summary(p: JSONObject): Summary {
        val clips = p.getJSONObject("tracks").getJSONArray("video")
        var total = 0L
        val starts = LongArray(clips.length())
        for (i in 0 until clips.length()) {
            val c = clips.getJSONObject(i)
            starts[i] = total
            val len = (c.getLong("endMs") - c.optLong("startMs", 0)).coerceAtLeast(0)
            total += if (c.optString("kind") == "video") (len / c.optDouble("speed", 1.0).coerceIn(0.25, 4.0)).toLong() else len
        }
        val coverMs = p.optLong("coverMs", 0).coerceIn(0, maxOf(0, total - 1))
        var coverIdx = (0 until clips.length()).lastOrNull { starts[it] <= coverMs } ?: -1
        if (coverIdx < 0 && clips.length() > 0) coverIdx = 0
        val cover = if (coverIdx >= 0) clips.getJSONObject(coverIdx) else null
        val speed = cover?.takeIf { it.optString("kind") == "video" }?.optDouble("speed", 1.0) ?: 1.0
        return Summary(
            id = p.getString("id"),
            name = p.optString("name", "Untitled"),
            updatedAt = p.optLong("updatedAt", 0),
            durationMs = total,
            ratio = p.optString("ratio", "9:16"),
            clipCount = clips.length(),
            coverUri = cover?.getString("uri"),
            coverKind = cover?.optString("kind"),
            coverSourceMs = cover?.let { it.optLong("startMs", 0) + ((coverMs - starts[coverIdx]) * speed).toLong() } ?: 0,
            coverSourceDurationMs = cover?.optLong("sourceDurationMs", 0) ?: 0,
        )
    }
}
