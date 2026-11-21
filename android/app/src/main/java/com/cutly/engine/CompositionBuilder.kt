package com.cutly.engine

import android.content.Context
import android.graphics.Color
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.Presentation
import androidx.media3.effect.ScaleAndRotateTransformation
import androidx.media3.effect.SpeedChangeEffect
import androidx.media3.effect.TextureOverlay
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.ChannelMixingAudioProcessor
import androidx.media3.common.audio.ChannelMixingMatrix
import androidx.media3.common.audio.SonicAudioProcessor
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import com.cutly.engine.anim.AnimClock
import com.cutly.engine.anim.ClipAnimation
import com.cutly.engine.anim.ClipAnimationEffect
import com.cutly.engine.background.ClipBackground
import com.cutly.engine.background.ClipCanvasEffect
import com.cutly.engine.effects.ClipColorEffect
import com.cutly.engine.text.TextStyleSpec
import com.google.common.collect.ImmutableList
import org.json.JSONObject

/**
 * Turns our project JSON (src/types/project.ts) into a Media3 Composition.
 * Used by export (and later by the preview player, so both show the same thing).
 */
@OptIn(UnstableApi::class)
object CompositionBuilder {

    data class OutputSize(val width: Int, val height: Int)

    /**
     * @param previewShortSide if set, render smaller than the export (for the preview player on
     *   low-end phones). Text is scaled by the same factor so the preview looks like the export.
     */
    fun build(ctx: Context, p: JSONObject, previewShortSide: Int? = null): Composition {
        val exp = p.getJSONObject("export")
        val fps = exp.optInt("fps", 30)
        val exportSize = outputSize(p)
        val size = if (previewShortSide == null) exportSize else outputSize(p, previewShortSide)
        val textScale = minOf(size.width, size.height).toFloat() / minOf(exportSize.width, exportSize.height)
        val tracks = p.getJSONObject("tracks")

        // 1) Main video track: clips play one after another.
        //    Every clip starts with Fit presentation. Its saved transform then moves / zooms /
        //    rotates it in that canvas, identically for CompositionPlayer and Transformer.
        val clips = tracks.getJSONArray("video")
        require(clips.length() > 0) { "Project has no clips" }
        val resize = Presentation.createForWidthAndHeight(size.width, size.height, Presentation.LAYOUT_SCALE_TO_FIT)
        // Each clip's start on the output timeline (after speed): animations need "time inside the clip".
        var timelineMs = 0L
        val videoItems = (0 until clips.length()).map { i ->
            val c = clips.getJSONObject(i)
            val lengthMs = clipLengthMs(c)
            clipItem(ctx, c, fps, resize, size, timelineMs, lengthMs, i).also { timelineMs += lengthMs }
        }
        // Declaring audio + video makes Media3 insert silence for photos / videos without sound,
        // so a photo + video mix exports. (Media3 1.11 replaced experimentalSetForceAudioTrack with this.)
        val sequences = mutableListOf(EditedMediaItemSequence.withAudioAndVideoFrom(videoItems))

        // 2) Background audio (each audio item = its own sequence, mixed with clip audio).
        // NOTE: startMs offset for audio is a Phase 2 task (needs a gap/silence item before it).
        val audio = tracks.optJSONArray("audio")
        if (audio != null) for (i in 0 until audio.length()) {
            val a = audio.getJSONObject(i)
            val uri = Uri.parse(a.getString("uri"))
            val item = EditedMediaItem.Builder(MediaItem.fromUri(uri))
                .setRemoveVideo(true)
                .apply { MediaProbe.durationMs(ctx, uri)?.let { setDurationUs(it * 1000) } }
                .build()
            sequences += EditedMediaItemSequence.withAudioFrom(listOf(item))
        }

        // 3) Effects on the whole timeline: text overlays (timestamps are on the output timeline).
        val overlays = mutableListOf<TextureOverlay>()
        val texts = tracks.optJSONArray("text")
        if (texts != null) for (i in 0 until texts.length()) {
            val t = texts.getJSONObject(i)
            overlays += TimedTextOverlay(
                ctx = ctx,
                text = t.getString("text"),
                startUs = t.getLong("startMs") * 1000,
                endUs = t.getLong("endMs") * 1000,
                sizePx1080 = t.optDouble("sizePx", 64.0).toFloat(),
                color = runCatching { Color.parseColor(t.optString("color", "#FFFFFF")) }.getOrDefault(Color.WHITE),
                x = t.optDouble("x", 0.0).toFloat(),
                y = t.optDouble("y", 0.0).toFloat(),
                rotationCw = t.optDouble("rotation", 0.0).toFloat(),
                style = TextStyleSpec.parse(t.optJSONObject("style")),
                // sizes in the JSON are px at a 1080 short side; preview / 720p scale them
                scale = minOf(size.width, size.height) / 1080f,
            )
        }
        val stickers = tracks.optJSONArray("stickers")
        if (stickers != null) for (i in 0 until stickers.length()) {
            val s = stickers.getJSONObject(i)
            overlays += TimedStickerOverlay(
                ctx, s.getString("src"), s.getLong("startMs"), s.getLong("endMs"),
                s.optDouble("x", 0.0).toFloat(), s.optDouble("y", 0.0).toFloat(),
                s.optDouble("scale", 1.0).toFloat(), s.optDouble("rotation", 0.0).toFloat(), s.optDouble("opacity", 1.0).toFloat(),
            )
        }
        val effects =
            if (overlays.isEmpty()) Effects.EMPTY
            else Effects(emptyList(), listOf<Effect>(OverlayEffect(ImmutableList.copyOf(overlays))))

        return Composition.Builder(sequences)
            .setEffects(effects)
            // Output is H.264 SDR. Phones record HDR (HLG / HDR10) more and more; tone-map it with
            // OpenGL (works on every API level) so HDR + SDR clips can be mixed in one export.
            .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
            .build()
    }

    /** Scales every channel by [gain]; matrices for mono … 5.1 so any source format works. */
    private fun volumeProcessor(gain: Float) = ChannelMixingAudioProcessor().apply {
        for (n in 1..6) putChannelMixingMatrix(ChannelMixingMatrix.createForConstantGain(n, n).scaleBy(gain))
    }

    /** Same as clipLengthMs() in src/types/project.ts. */
    private fun clipLengthMs(c: JSONObject): Long {
        val len = (c.getLong("endMs") - c.optLong("startMs", 0)).coerceAtLeast(0)
        if (c.optString("kind") != "video") return len
        return (len / c.optDouble("speed", 1.0).coerceIn(0.25, 4.0)).toLong()
    }

    private fun clipItem(ctx: Context, c: JSONObject, fps: Int, resize: Effect, size: OutputSize, timelineStartMs: Long, lengthMs: Long, index: Int): EditedMediaItem {
        val uri = Uri.parse(c.getString("uri"))
        val start = c.optLong("startMs", 0)
        val end = c.getLong("endMs")
        val transform = c.optJSONObject("transform")
        val scale = transform?.optDouble("scale", 1.0)?.toFloat() ?: 1f
        val x = transform?.optDouble("x", 0.0)?.toFloat() ?: 0f
        val y = transform?.optDouble("y", 0.0)?.toFloat() ?: 0f
        val rotation = transform?.optInt("rotation", 0)?.toFloat() ?: 0f
        val flipX = transform?.optBoolean("flipX", false) ?: false
        val speed = if (c.optString("kind") == "video") c.optDouble("speed", 1.0).toFloat().coerceIn(.25f, 4f) else 1f
        val keepPitch = c.optBoolean("keepPitch", true)
        val videoEffects = mutableListOf<Effect>()
        // Speed first: every effect after it sees output (sped-up) timestamps, which animations need.
        if (speed != 1f) videoEffects += SpeedChangeEffect(speed)
        // Apply the grade before canvas placement so a chosen background remains a background.
        val effect = c.optString("effect").takeIf { it in setOf("mono", "sepia", "vivid", "warm", "cool", "vintage") } ?: ""
        val adjust = c.optJSONObject("adjust")
        val brightness = adjust?.optDouble("brightness", 0.0)?.toFloat()?.coerceIn(-1f, 1f) ?: 0f
        val contrast = adjust?.optDouble("contrast", 1.0)?.toFloat()?.coerceIn(0f, 2f) ?: 1f
        val saturation = adjust?.optDouble("saturation", 1.0)?.toFloat()?.coerceIn(0f, 2f) ?: 1f
        val mask = c.optString("mask").takeIf { it in setOf("circle", "rounded", "diamond") } ?: ""
        if (effect.isNotEmpty() || brightness != 0f || contrast != 1f || saturation != 1f || mask.isNotEmpty())
            videoEffects += ClipColorEffect(effect, brightness, contrast, saturation, mask)
        val animation = ClipAnimation.parse(c.optJSONObject("animation"))
        val clock = animation?.let { AnimClock(timelineStartMs * 1000, lengthMs, "clip$index") }
        val background = ClipBackground.parse(c.optJSONObject("background"))
        if (background != null) {
            // Blur / colour / picture behind the clip: one custom pass places the clip AND draws the
            // background (and animates the clip, so the background stays still).
            videoEffects += ClipCanvasEffect(ctx.applicationContext, size.width, size.height, scale, x, y, rotation, flipX, background, animation, clock)
        } else {
            videoEffects += resize
            if (scale != 1f || rotation != 0f || flipX) videoEffects += ScaleAndRotateTransformation.Builder().setScale(if (flipX) -scale else scale, scale).setRotationDegrees(rotation).build()
            if (x != 0f || y != 0f) videoEffects += FrameTranslationTransformation(x, y)
            if (animation != null && clock != null) videoEffects += ClipAnimationEffect(animation, clock)
        }
        val audioEffects = mutableListOf<AudioProcessor>()
        if (speed != 1f) audioEffects += SonicAudioProcessor().apply {
            setSpeed(speed)
            // A speed change normally keeps pitch. Opting out makes pitch follow the rate.
            setPitch(if (keepPitch) 1f else speed)
        }
        // Volume: 1 = 100% (0..10 = 0..1000%). Photos have no sound (Media3 inserts silence).
        val volume = if (c.optString("kind") == "video") c.optDouble("volume", 1.0).toFloat().coerceIn(0f, 10f) else 1f
        if (volume != 1f) audioEffects += volumeProcessor(volume)
        val effects = Effects(audioEffects, videoEffects)
        return if (c.getString("kind") == "image") {
            val media = MediaItem.Builder().setUri(uri).setImageDurationMs(end - start).build()
            EditedMediaItem.Builder(media).setFrameRate(fps).setEffects(effects).build()
        } else {
            val clipping = MediaItem.ClippingConfiguration.Builder().setStartPositionMs(start)
            // endMs can be 0 if the picker didn't report a duration: then play to the end of the file.
            if (end > start) clipping.setEndPositionMs(end)
            val media = MediaItem.Builder().setUri(uri).setClippingConfiguration(clipping.build()).build()
            // The preview player (CompositionPlayer) needs the source length up front.
            val sourceMs = c.optLong("sourceDurationMs", 0).takeIf { it > 0 } ?: MediaProbe.durationMs(ctx, uri)
            EditedMediaItem.Builder(media)
                .setEffects(effects)
                .apply { if (sourceMs != null) setDurationUs(sourceMs * 1000) }
                .build()
        }
    }

    /**
     * Output size. `export.height` (720 / 1080) is the SHORT side, like "1080p" in every editor:
     * 9:16 @1080 = 1080x1920, 16:9 @1080 = 1920x1080, 1:1 @1080 = 1080x1080.
     */
    fun outputSize(p: JSONObject, shortSide: Int? = null): OutputSize {
        val short = even(shortSide ?: p.getJSONObject("export").optInt("height", 1080))
        val long = even(short * 16 / 9)
        return when (p.optString("ratio", "9:16")) {
            "1:1" -> OutputSize(short, short)
            "4:5" -> OutputSize(even(short * 4 / 5), short)
            "16:9" -> OutputSize(long, short)
            "3:4" -> OutputSize(even(short * 3 / 4), short)
            "original" -> {
                val first = p.getJSONObject("tracks").getJSONArray("video").optJSONObject(0)
                val aspect = first?.optDouble("sourceAspectRatio", 9.0 / 16.0)?.takeIf { it > 0 } ?: 9.0 / 16.0
                if (aspect >= 1.0) OutputSize(even((short * aspect).toInt()), short) else OutputSize(short, even((short / aspect).toInt()))
            }
            else -> OutputSize(short, long) // 9:16
        }
    }

    private fun even(n: Int) = n - (n % 2)
}
