package com.cutly.engine

import android.graphics.Color
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.Presentation
import androidx.media3.effect.TextureOverlay
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import com.google.common.collect.ImmutableList
import org.json.JSONObject

/** Turns our project JSON (src/types/project.ts) into a Media3 Composition. */
@OptIn(UnstableApi::class)
object CompositionBuilder {

    fun build(p: JSONObject): Composition {
        val exp = p.getJSONObject("export")
        val fps = exp.optInt("fps", 30)
        val (w, h) = size(p.optString("ratio", "9:16"), exp.optInt("height", 1080))
        val tracks = p.getJSONObject("tracks")

        // 1) Main video track: clips play one after another.
        val clips = tracks.getJSONArray("video")
        require(clips.length() > 0) { "Project has no clips" }
        val videoItems = (0 until clips.length()).map { i -> clipItem(clips.getJSONObject(i), fps) }
        val sequences = mutableListOf(EditedMediaItemSequence(videoItems))

        // 2) Background audio (each audio item = its own sequence, mixed with clip audio).
        // NOTE: startMs offset for audio is a Phase 2 task (needs a gap/silence item before it).
        val audio = tracks.optJSONArray("audio")
        if (audio != null) for (i in 0 until audio.length()) {
            val a = audio.getJSONObject(i)
            val item = EditedMediaItem.Builder(MediaItem.fromUri(Uri.parse(a.getString("uri"))))
                .setRemoveVideo(true)
                .build()
            sequences += EditedMediaItemSequence(listOf(item))
        }

        // 3) Effects on the final video: resize to output size + text overlays.
        val overlays = mutableListOf<TextureOverlay>()
        val texts = tracks.optJSONArray("text")
        if (texts != null) for (i in 0 until texts.length()) {
            val t = texts.getJSONObject(i)
            overlays += TimedTextOverlay(
                text = t.getString("text"),
                startUs = t.getLong("startMs") * 1000,
                endUs = t.getLong("endMs") * 1000,
                sizePx = t.optInt("sizePx", 64),
                color = runCatching { Color.parseColor(t.optString("color", "#FFFFFF")) }.getOrDefault(Color.WHITE),
                x = t.optDouble("x", 0.0).toFloat(),
                y = t.optDouble("y", 0.0).toFloat(),
            )
        }
        val videoEffects = mutableListOf<Effect>(
            Presentation.createForWidthAndHeight(w, h, Presentation.LAYOUT_SCALE_TO_FIT)
        )
        if (overlays.isNotEmpty()) videoEffects += OverlayEffect(ImmutableList.copyOf(overlays))

        return Composition.Builder(sequences)
            .setEffects(Effects(emptyList(), videoEffects))
            // Photos have no audio. Without this, a photo + video mix can fail to export.
            // (If your Media3 version renamed it, search the Composition.Builder docs for "ForceAudioTrack".)
            .experimentalSetForceAudioTrack(true)
            .build()
    }

    private fun clipItem(c: JSONObject, fps: Int): EditedMediaItem {
        val uri = Uri.parse(c.getString("uri"))
        val start = c.optLong("startMs", 0)
        val end = c.getLong("endMs")
        return if (c.getString("kind") == "image") {
            val media = MediaItem.Builder().setUri(uri).setImageDurationMs(end - start).build()
            EditedMediaItem.Builder(media).setFrameRate(fps).build()
        } else {
            val media = MediaItem.Builder()
                .setUri(uri)
                .setClippingConfiguration(
                    MediaItem.ClippingConfiguration.Builder()
                        .setStartPositionMs(start)
                        .setEndPositionMs(end)
                        .build()
                )
                .build()
            EditedMediaItem.Builder(media).build()
        }
    }

    /** Even-numbered output size for a ratio and target height (shorter side for landscape). */
    private fun size(ratio: String, height: Int): Pair<Int, Int> {
        fun even(n: Int) = n - (n % 2)
        return when (ratio) {
            "1:1" -> height to height
            "16:9" -> even(height * 16 / 9) to height
            else -> even(height * 9 / 16) to height // 9:16
        }
    }
}
