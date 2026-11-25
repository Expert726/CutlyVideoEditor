package com.cutly.engine.preview

import android.annotation.SuppressLint
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.SurfaceView
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.image.BitmapFactoryImageDecoder
import androidx.media3.transformer.CompositionPlayer
import com.cutly.engine.composition.CompositionBuilder
import androidx.media3.effect.MultipleInputVideoGraph
import com.cutly.engine.export.ExportPreflight
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import org.json.JSONObject

/**
 * Live preview of the project: Media3 CompositionPlayer drawing into a SurfaceView.
 * Uses the same CompositionBuilder as export, so preview == export (just smaller).
 * Everything runs on the main thread (Fabric calls props / commands on it).
 */
@SuppressLint("ViewConstructor")
@OptIn(UnstableApi::class)
class CutlyPreviewView(private val reactContext: ThemedReactContext) :
    FrameLayout(reactContext), LifecycleEventListener {

    companion object {
        private const val TAG = "Cutly"
        /** Preview renders at 540x960 (9:16): plenty for a phone-sized preview, light on low-end GPUs. */
        private const val PREVIEW_SHORT_SIDE = 540
        /** Photos are decoded at most this big for preview. */
        private const val PREVIEW_MAX_IMAGE_PX = 1280
        private const val POSITION_INTERVAL_MS = 100L
    }

    private val surfaceView = SurfaceView(reactContext)
    private val main = Handler(Looper.getMainLooper())
    private var player: CompositionPlayer? = null
    private var projectJson: String? = null
    private var timelineMs = 0L
    private var pendingSeekMs: Long? = null
    private var released = false

    init {
        addView(surfaceView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        reactContext.addLifecycleEventListener(this)
    }

    // ---- props / commands (called by CutlyPreviewManager) ----

    fun setProject(json: String?) {
        if (released || json == null || json == projectJson) return
        projectJson = json
        try {
            val p = JSONObject(json)
            timelineMs = ExportPreflight.timelineLengthMs(p)
            if (p.getJSONObject("tracks").getJSONArray("video").length() == 0) {
                releasePlayer() // nothing to show
                emitPosition()
                return
            }
            val composition = CompositionBuilder.build(reactContext, p, previewShortSide = PREVIEW_SHORT_SIDE)
            // Frames are rendered at the composition size. Pin the surface buffer to that size and let
            // the SurfaceView scale it to the view; otherwise a ratio change or a resized view leaves
            // the frame drawn into a corner of a differently sized buffer.
            val size = CompositionBuilder.outputSize(p, PREVIEW_SHORT_SIDE)
            surfaceView.holder.setFixedSize(size.width, size.height)
            // Rebuild the player when video overlays appear / disappear (graph type is fixed per player).
            val multi = CompositionBuilder.hasVideoOverlays(p)
            if (player != null && multi != multiInput) {
                pendingSeekMs = pendingSeekMs ?: player?.currentPosition
                releasePlayer()
            }
            val pl = player ?: createPlayer(multi)
            // Keep the current position (clamped to the new length) when the project changes.
            val pos = (pendingSeekMs ?: pl.currentPosition).coerceIn(0L, (timelineMs - 1).coerceAtLeast(0L))
            pendingSeekMs = null
            val wasPlaying = pl.playWhenReady
            pl.setComposition(composition, pos)
            pl.prepare()
            pl.playWhenReady = wasPlaying
            emitPosition()
        } catch (e: Exception) {
            Log.e(TAG, "preview: could not build composition", e)
            emitError(e.message ?: e.toString())
        }
    }

    fun play() {
        val pl = player ?: return
        if (pl.playbackState == Player.STATE_ENDED) pl.seekTo(0)
        pl.play()
    }

    fun pause() {
        player?.pause()
    }

    fun seekTo(ms: Long) {
        val pl = player
        if (pl == null) {
            pendingSeekMs = ms // applied when the project arrives
        } else {
            pl.seekTo(ms.coerceIn(0L, (timelineMs - 1).coerceAtLeast(0L)))
            emitPosition()
        }
    }

    fun setScrubbing(enabled: Boolean) {
        player?.setScrubbingModeEnabled(enabled)
    }

    /** Called when the view is removed (Editor closed) or the Activity is destroyed. */
    fun release() {
        if (released) return
        released = true
        releasePlayer()
        reactContext.removeLifecycleEventListener(this)
    }

    // ---- player ----

    /** True while the player was built for several video sequences (video overlays). */
    private var multiInput = false

    private fun createPlayer(multi: Boolean = false): CompositionPlayer {
        multiInput = multi
        val pl = CompositionPlayer.Builder(reactContext)
            .setImageDecoderFactory(BitmapFactoryImageDecoder.Factory(reactContext).setMaxOutputSize(PREVIEW_MAX_IMAGE_PX))
            // Video overlays = several video sequences composited; the default graph takes only one.
            .apply { if (multi) setVideoGraphFactory(MultipleInputVideoGraph.Factory()) }
            .build()
        pl.addListener(listener)
        pl.setVideoSurfaceView(surfaceView)
        player = pl
        return pl
    }

    private fun releasePlayer() {
        main.removeCallbacks(ticker)
        player?.let {
            it.removeListener(listener)
            it.release()
        }
        player = null
    }

    private val ticker = object : Runnable {
        override fun run() {
            emitPosition()
            if (player?.isPlaying == true) main.postDelayed(this, POSITION_INTERVAL_MS)
        }
    }

    private val listener = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            Log.d(TAG, "preview: playing=$isPlaying at ${player?.currentPosition}ms")
            main.removeCallbacks(ticker)
            if (isPlaying) main.post(ticker) else emitPosition()
        }

        override fun onPlaybackStateChanged(state: Int) {
            Log.d(TAG, "preview: state=$state at ${player?.currentPosition}ms")
            if (state == Player.STATE_ENDED) emit("topEnded", positionMap())
        }

        override fun onPlayerError(error: PlaybackException) {
            Log.e(TAG, "preview: player error ${error.errorCodeName}", error)
            emitError("${error.errorCodeName}: ${error.message}")
        }
    }

    // ---- events to JS ----

    private fun positionMap(): WritableMap = Arguments.createMap().apply {
        val pl = player
        val dur = pl?.duration?.takeIf { it != C.TIME_UNSET } ?: timelineMs
        putInt("positionMs", (pl?.currentPosition ?: 0L).coerceAtMost(dur).toInt())
        putInt("durationMs", dur.toInt())
        putBoolean("playing", pl?.isPlaying == true)
    }

    private fun emitPosition() = emit("topPosition", positionMap())

    private fun emitError(message: String) = emit("topPreviewError", Arguments.createMap().apply { putString("message", message) })

    private fun emit(name: String, data: WritableMap) {
        if (released || id == NO_ID) return
        val dispatcher = UIManagerHelper.getEventDispatcherForReactTag(reactContext, id) ?: return
        dispatcher.dispatchEvent(PreviewEvent(UIManagerHelper.getSurfaceId(reactContext), id, name, data))
    }

    // ---- app lifecycle ----

    override fun onHostResume() {}
    override fun onHostPause() = pause()
    override fun onHostDestroy() = release()

    // ---- layout: React Native sizes this view but never measures native children, do it here ----

    override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
        val w = right - left
        val h = bottom - top
        surfaceView.measure(MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY))
        surfaceView.layout(0, 0, w, h)
    }

    private val relayout = Runnable {
        measure(MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY))
        layout(left, top, right, bottom)
    }

    override fun requestLayout() {
        super.requestLayout()
        @Suppress("SENSELESS_COMPARISON") // called from the super constructor before fields exist
        if (main != null) post(relayout)
    }
}
