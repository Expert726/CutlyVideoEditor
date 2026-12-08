package com.cutly.engine.composition

import android.content.Context
import android.graphics.Color
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.Presentation
import androidx.media3.effect.ScaleAndRotateTransformation
import androidx.media3.effect.SpeedChangeEffect
import androidx.media3.effect.TextureOverlay
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.SonicAudioProcessor
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import com.cutly.engine.anim.AnimClock
import com.cutly.engine.anim.ClipAnimation
import com.cutly.engine.anim.ClipAnimationEffect
import com.cutly.engine.anim.CameraBlurEffect
import com.cutly.engine.effects.ClipFxEffect
import com.cutly.engine.transition.ClipTransition
import com.cutly.engine.transition.PrevFrameLoader
import com.cutly.engine.transition.PrevFrameSource
import com.cutly.engine.transition.TransitionEffect
import com.cutly.engine.anim.MotionBlurEffect
import com.cutly.engine.audio.ClipAudioFx
import com.cutly.engine.background.ClipBackground
import com.cutly.engine.pip.PipLayers
import androidx.media3.common.util.Size
import com.cutly.engine.background.ClipCanvasEffect
import com.cutly.engine.effects.ClipColorEffect
import com.cutly.engine.text.TextAnimation
import com.cutly.engine.text.TextStyleSpec
import com.google.common.collect.ImmutableList
import org.json.JSONObject
import com.cutly.engine.media.MediaProbe
import com.cutly.engine.sticker.TimedStickerOverlay
import com.cutly.engine.text.TimedTextOverlay

/**
 * Turns our project JSON (src/core/project/types.ts) into a Media3 Composition.
 * Used by export (and later by the preview player, so both show the same thing).
 */
@OptIn(UnstableApi::class)
object CompositionBuilder {

    data class OutputSize(val width: Int, val height: Int)

    /** True when the project has video overlays: the preview then needs a multi-input player. */
    fun hasVideoOverlays(p: JSONObject): Boolean = PipLayers.hasVideo(p.optJSONObject("tracks")?.optJSONArray("overlays"))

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
            val prev = if (i > 0) clips.getJSONObject(i - 1) else null
            clipItem(ctx, c, prev, fps, resize, size, timelineMs, lengthMs, i).also { timelineMs += lengthMs }
        }
        val projectLengthMs = timelineMs
        // Declaring audio + video makes Media3 insert silence for photos / videos without sound,
        // so a photo + video mix exports. (Media3 1.11 replaced experimentalSetForceAudioTrack with this.)
        val mainSequence = EditedMediaItemSequence.withAudioAndVideoFrom(videoItems)
        // Video picture-in-picture: clock + PiP layers go BEFORE the main video (see PipLayers).
        val pip = PipLayers.build(ctx, tracks.optJSONArray("overlays"), Size(size.width, size.height), fps, projectLengthMs)
        val sequences = (pip?.sequences ?: emptyList()).toMutableList()
        val mainIndex = sequences.size
        sequences += mainSequence

        // 2) Audio items (music, extracted audio): each is its own sequence, mixed with the clips.
        //    A gap before the item puts it at its startMs; clipping = its trim inside the file.
        val audio = tracks.optJSONArray("audio")
        if (audio != null) for (i in 0 until audio.length()) {
            audioItem(ctx, audio.getJSONObject(i), projectLengthMs)?.let { sequences += it }
        }

        // 3) Effects on the whole timeline: text overlays (timestamps are on the output timeline).
        // (layer, overlay): drawn in layer order, higher layer on top (src/core/project/projectEdits.ts).
        val layered = mutableListOf<Pair<Int, TextureOverlay>>()
        val texts = tracks.optJSONArray("text")
        if (texts != null) for (i in 0 until texts.length()) {
            val t = texts.getJSONObject(i)
            if (t.optBoolean("hidden", false)) continue // TextItem.hidden: kept in the project, not drawn
            layered += t.optInt("layer", 0) to TimedTextOverlay(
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
                animation = TextAnimation.parse(t.optJSONObject("animation")),
            )
        }
        val stickers = tracks.optJSONArray("stickers")
        if (stickers != null) for (i in 0 until stickers.length()) {
            val s = stickers.getJSONObject(i)
            layered += s.optInt("layer", 0) to TimedStickerOverlay(
                ctx, s.getString("src"), s.getLong("startMs"), s.getLong("endMs"),
                s.optDouble("x", 0.0).toFloat(), s.optDouble("y", 0.0).toFloat(),
                s.optDouble("scale", 1.0).toFloat(), s.optDouble("rotation", 0.0).toFloat(), s.optDouble("opacity", 1.0).toFloat(),
                outScale = minOf(size.width, size.height) / 1080f,
            )
        }
        val overlays = layered.sortedBy { it.first }.map { it.second } // stable: same layer keeps list order
        val effects =
            if (overlays.isEmpty()) Effects.EMPTY
            else Effects(emptyList(), listOf<Effect>(OverlayEffect(ImmutableList.copyOf(overlays))))

        return Composition.Builder(sequences)
            .setEffects(effects)
            .apply { if (pip != null) setVideoCompositorSettings(pip.compositorSettings(mainIndex)) }
            // Output is H.264 SDR. Phones record HDR (HLG / HDR10) more and more; tone-map it with
            // OpenGL (works on every API level) so HDR + SDR clips can be mixed in one export.
            .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
            .build()
    }

    private fun audioItem(ctx: Context, a: JSONObject, timelineMs: Long): EditedMediaItemSequence? {
        val uri = Uri.parse(a.getString("uri"))
        val fileMs = MediaProbe.durationMs(ctx, uri) ?: return null
        val srcStart = a.optLong("sourceStartMs", 0).coerceIn(0, fileMs)
        // Never play past the end of the video.
        val startMs = a.optLong("startMs", 0).coerceAtLeast(0)
        if (startMs >= timelineMs) return null
        val srcEnd = a.optLong("sourceEndMs", fileMs).coerceIn(srcStart, fileMs).coerceAtMost(srcStart + (timelineMs - startMs))
        if (srcEnd - srcStart < 50) return null
        val fx = mutableListOf<AudioProcessor>()
        val fadeIn = a.optLong("fadeInMs", 0)
        val fadeOut = a.optLong("fadeOutMs", 0)
        if (fadeIn > 0 || fadeOut > 0) fx += ClipAudioFx.Fades(fadeIn, fadeOut, srcEnd - srcStart, srcStart)
        val volume = a.optDouble("volume", 1.0).toFloat().coerceIn(0f, 10f)
        if (volume != 1f) fx += ClipAudioFx.volume(volume)
        val media = MediaItem.Builder().setUri(uri)
            .setClippingConfiguration(MediaItem.ClippingConfiguration.Builder().setStartPositionMs(srcStart).setEndPositionMs(srcEnd).build())
            .build()
        val item = EditedMediaItem.Builder(media)
            .setRemoveVideo(true)
            .setDurationUs(fileMs * 1000)
            .setEffects(Effects(fx, emptyList()))
            .build()
        val seq = EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_AUDIO))
        if (startMs > 0) seq.addGap(startMs * 1000)
        return seq.addItem(item).build()
    }


    /** Same as clipLengthMs() in src/core/project/types.ts. */
    private fun clipLengthMs(c: JSONObject): Long {
        val len = (c.getLong("endMs") - c.optLong("startMs", 0)).coerceAtLeast(0)
        if (c.optString("kind") != "video") return len
        return (len / c.optDouble("speed", 1.0).coerceIn(0.25, 4.0)).toLong()
    }

    private fun clipItem(ctx: Context, c: JSONObject, prev: JSONObject?, fps: Int, resize: Effect, size: OutputSize, timelineStartMs: Long, lengthMs: Long, index: Int): EditedMediaItem {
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
        // Filters / Adjust / Mask (project JSON v2): null when the clip has none.
        ClipColorEffect.parse(c)?.let { videoEffects += it }
        val opacity = c.optDouble("opacity", 1.0).toFloat().coerceIn(0f, 1f)
        val animation = ClipAnimation.parse(c.optJSONObject("animation"), opacity)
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
        // Camera blur follows the animation's zoom / move speed, on the placed + animated frame.
        CameraBlurEffect.parse(c, animation, clock)?.let { videoEffects += it }
        val motionBlur = c.optDouble("motionBlur", 0.0).toFloat().coerceIn(0f, 1f)
        if (motionBlur > 0f) videoEffects += MotionBlurEffect(motionBlur)
        // Look effect (beat pulse / RGB split / VHS), then the transition from the previous clip LAST,
        // so it works on the finished frame. Its frozen frame is fetched in the background now.
        ClipFxEffect.parse(c)?.let { videoEffects += it }
        if (prev != null) ClipTransition.parse(c.optJSONObject("transition"), lengthMs)?.let { tr ->
            val src = PrevFrameSource(prev.getString("uri"), prev.optString("kind") == "video", prev.optLong("endMs", 0))
            val frame = PrevFrameLoader.prefetch(ctx, src, minOf(1280, maxOf(size.width, size.height)))
            val prevFit = prev.optJSONObject("background") == null
            videoEffects += TransitionEffect(tr, AnimClock(timelineStartMs * 1000, lengthMs, "transition$index"), frame, prevFit)
        }
        val audioEffects = mutableListOf<AudioProcessor>()
        if (speed != 1f) audioEffects += SonicAudioProcessor().apply {
            setSpeed(speed)
            // A speed change normally keeps pitch. Opting out makes pitch follow the rate.
            setPitch(if (keepPitch) 1f else speed)
        }
        if (c.optString("kind") == "video") {
            if (c.optBoolean("denoise", false)) audioEffects += ClipAudioFx.Denoise()
            ClipAudioFx.effect(c.optString("audioEffect"))?.let { audioEffects += it }
            // Volume: 1 = 100% (0..10 = 0..1000%). Extract audio / Unlink moved the sound to an
            // audio item, so the clip itself is silent. Photos have no sound (Media3 inserts silence).
            val volume = if (c.optBoolean("audioDetached", false)) 0f else c.optDouble("volume", 1.0).toFloat().coerceIn(0f, 10f)
            if (volume != 1f) audioEffects += ClipAudioFx.volume(volume)
        }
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
            // Portrait ratios: the width is the short side ("1080p" 4:5 = 1080x1350).
            "4:5" -> OutputSize(short, even(short * 5 / 4))
            "16:9" -> OutputSize(long, short)
            "3:4" -> OutputSize(short, even(short * 4 / 3))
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
