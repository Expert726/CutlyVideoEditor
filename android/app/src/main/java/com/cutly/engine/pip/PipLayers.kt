package com.cutly.engine.pip

import android.content.Context
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.OverlaySettings
import androidx.media3.common.VideoCompositorSettings
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.effect.StaticOverlaySettings
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import com.cutly.engine.audio.ClipAudioFx
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt
import com.cutly.engine.media.MediaProbe

/**
 * Video picture-in-picture (Overlay tool), drawn by Media3's video compositor.
 *
 * Media3 draws sequence 0 (the "primary", which also drives timing) ON TOP and the last video
 * sequence at the bottom. So the sequences are ordered:
 *   0      clock: a tiny image lasting the whole timeline, always invisible (alpha 0)
 *   1..n   one sequence per PiP layer, highest layer first (gaps between its clips)
 *   n+1    the main video (bottom)
 * Each PiP layer is only visible while one of its clips plays (alpha 0 during gaps, so whatever
 * Media3 draws for a gap never shows). Texts / stickers stay whole-frame effects on top.
 */
@OptIn(UnstableApi::class)
class PipLayers private constructor(
    /** Clock + PiP layer sequences, in draw order (main video goes after these). */
    val sequences: List<EditedMediaItemSequence>,
    private val windows: List<List<Window>>,
    private val output: Size,
) {
    private class Window(val startUs: Long, val endUs: Long, val settings: OverlaySettings)

    /** Compositor settings; [mainIndex] = index of the main video sequence. */
    fun compositorSettings(mainIndex: Int): VideoCompositorSettings = object : VideoCompositorSettings {
        override fun getOutputSize(inputSizes: List<Size>): Size = output

        override fun getOverlaySettings(inputId: Int, presentationTimeUs: Long): OverlaySettings = when {
            inputId == 0 -> HIDDEN
            inputId in 1..windows.size ->
                windows[inputId - 1].firstOrNull { presentationTimeUs >= it.startUs && presentationTimeUs < it.endUs }?.settings ?: HIDDEN
            else -> FULL // main video (already canvas-sized)
        }
    }

    companion object {
        private val HIDDEN: OverlaySettings = StaticOverlaySettings.Builder().setAlphaScale(0f).build()
        private val FULL: OverlaySettings = StaticOverlaySettings.Builder().build()
        private const val CLOCK = "asset:///pip/carrier.png"

        /** Video overlay items (src/core/project/types.ts → OverlayItem), or an empty array. */
        fun hasVideo(overlays: JSONArray?): Boolean {
            if (overlays == null) return false
            for (i in 0 until overlays.length()) if (overlays.optJSONObject(i)?.optString("kind") == "video") return true
            return false
        }

        /** null when the project has no video overlays (then the normal single-sequence path is used). */
        fun build(ctx: Context, overlays: JSONArray?, out: Size, fps: Int, timelineMs: Long): PipLayers? {
            if (!hasVideo(overlays) || timelineMs <= 0) return null
            val items = (0 until overlays!!.length()).mapNotNull { overlays.optJSONObject(it) }
                .filter { it.optString("kind") == "video" }
            val byLayer = items.groupBy { it.optInt("layer", 0) }.toSortedMap(compareByDescending { it })

            val clock = EditedMediaItem.Builder(MediaItem.Builder().setUri(CLOCK).setImageDurationMs(timelineMs).build())
                .setFrameRate(fps)
                .build()
            val sequences = mutableListOf(EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_VIDEO)).addItem(clock).build())
            val windows = mutableListOf<List<Window>>()

            for ((_, layerItems) in byLayer) {
                val seq = EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_AUDIO, C.TRACK_TYPE_VIDEO))
                val wins = mutableListOf<Window>()
                var cursorMs = 0L
                for (o in layerItems.sortedBy { it.optLong("startMs") }) {
                    val start = o.optLong("startMs").coerceAtLeast(cursorMs) // rows never overlap; be safe anyway
                    if (start >= timelineMs) continue
                    val srcStart = o.optLong("sourceStartMs", 0)
                    val srcEnd = o.optLong("sourceEndMs").coerceAtMost(srcStart + (timelineMs - start))
                    if (srcEnd - srcStart < 100) continue
                    if (start > cursorMs) seq.addGap((start - cursorMs) * 1000)
                    seq.addItem(item(ctx, o, srcStart, srcEnd, out))
                    wins += Window(start * 1000, (start + srcEnd - srcStart) * 1000, placement(o))
                    cursorMs = start + srcEnd - srcStart
                }
                if (wins.isEmpty()) continue
                sequences += seq.build()
                windows += wins
            }
            if (windows.isEmpty()) return null
            return PipLayers(sequences, windows, out)
        }

        /** The overlay clip, resized to its on-screen size (so the compositor draws it 1:1). */
        private fun item(ctx: Context, o: JSONObject, srcStart: Long, srcEnd: Long, out: Size): EditedMediaItem {
            val (w, h) = pixelSize(o, out)
            val audio = mutableListOf<AudioProcessor>()
            val volume = o.optDouble("volume", 1.0).toFloat().coerceIn(0f, 10f)
            if (volume != 1f) audio += ClipAudioFx.volume(volume)
            val uri = Uri.parse(o.getString("uri"))
            val media = MediaItem.Builder().setUri(uri)
                .setClippingConfiguration(MediaItem.ClippingConfiguration.Builder().setStartPositionMs(srcStart).setEndPositionMs(srcEnd).build())
                .build()
            val sourceMs = o.optLong("sourceDurationMs", 0).takeIf { it > 0 } ?: com.cutly.engine.media.MediaProbe.durationMs(ctx, uri)
            return EditedMediaItem.Builder(media)
                .setEffects(Effects(audio, listOf(Presentation.createForWidthAndHeight(w, h, Presentation.LAYOUT_SCALE_TO_FIT))))
                .apply { if (sourceMs != null) setDurationUs(sourceMs * 1000) }
                .build()
        }

        /** Width = scale × canvas width; height from the video's shape. Even numbers for the encoder. */
        private fun pixelSize(o: JSONObject, out: Size): Pair<Int, Int> {
            val aspect = o.optDouble("sourceAspectRatio", 16.0 / 9.0).takeIf { it > 0 } ?: (16.0 / 9.0)
            val w = (o.optDouble("scale", 0.5).coerceIn(0.05, 3.0) * out.width).roundToInt()
            val h = (w / aspect).roundToInt()
            return even(w) to even(h)
        }

        private fun even(n: Int) = (n - n % 2).coerceAtLeast(2)

        private fun placement(o: JSONObject): OverlaySettings = StaticOverlaySettings.Builder()
            // x, y are the overlay's centre in -1..1 (y up) — same space as text and stickers.
            .setBackgroundFrameAnchor(o.optDouble("x", 0.0).toFloat().coerceIn(-1f, 1f), o.optDouble("y", 0.0).toFloat().coerceIn(-1f, 1f))
            .setOverlayFrameAnchor(0f, 0f)
            .setRotationDegrees(-o.optDouble("rotation", 0.0).toFloat()) // JSON clockwise, Media3 counter-clockwise
            .setAlphaScale(o.optDouble("opacity", 1.0).toFloat().coerceIn(0f, 1f))
            .build()
    }
}
