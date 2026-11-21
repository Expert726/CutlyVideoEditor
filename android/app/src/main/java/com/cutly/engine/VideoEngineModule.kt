package com.cutly.engine

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.annotation.OptIn
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultAssetLoaderFactory
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.TransformationRequest
import androidx.media3.transformer.Transformer
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONObject
import java.io.File

/**
 * JS: VideoEngine.export(projectJson) -> Promise<outputPath>
 * Rejects with a code from [ErrorCode] (+ BUSY, CANCELLED, EXPORT_SETUP); userInfo.clipIndex if known.
 * Emits "VideoEngineProgress" { progress: 0..100 } while exporting.
 * Media3 Transformer must be created and used on a Looper thread, so everything runs on main.
 */
@OptIn(UnstableApi::class)
class VideoEngineModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {

    override fun getName() = "VideoEngine"

    private val main = Handler(Looper.getMainLooper())
    private var transformer: Transformer? = null
    private var pending: Promise? = null
    private val thumbExecutor = java.util.concurrent.Executors.newSingleThreadExecutor()

    private val progressTick = object : Runnable {
        private val holder = ProgressHolder()
        override fun run() {
            val t = transformer ?: return
            if (t.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) emitProgress(holder.progress)
            main.postDelayed(this, 250)
        }
    }

    @ReactMethod
    fun export(projectJson: String, promise: Promise) {
        main.post {
            if (transformer != null) {
                promise.reject("BUSY", "An export is already running")
                return@post
            }
            val startedAt = SystemClock.elapsedRealtime()
            try {
                val project = JSONObject(projectJson)
                val outDir = File(ctx.cacheDir, "exports").apply { mkdirs() }
                // Finished exports were already copied to the gallery: free the space.
                outDir.listFiles()?.forEach { it.delete() }

                ExportPreflight.check(ctx, project, outDir)
                val composition = CompositionBuilder.build(ctx, project)
                val out = File(outDir, "cutly_${System.currentTimeMillis()}.mp4")
                ExportLogger.start(ctx, project)

                val t = Transformer.Builder(ctx)
                    .setVideoMimeType(MimeTypes.VIDEO_H264)
                    .setAudioMimeType(MimeTypes.AUDIO_AAC)
                    .setAssetLoaderFactory(DefaultAssetLoaderFactory(ctx, PhotoLoader.create(ctx)))
                    .addListener(object : Transformer.Listener {
                        override fun onCompleted(composition: Composition, result: ExportResult) {
                            ExportLogger.done(project, result, SystemClock.elapsedRealtime() - startedAt)
                            finish()
                            emitProgress(100)
                            promise.resolve(out.absolutePath)
                        }

                        override fun onError(composition: Composition, result: ExportResult, e: ExportException) {
                            finish()
                            out.delete()
                            fail(promise, ExportErrors.fromExportException(e), startedAt)
                        }

                        override fun onFallbackApplied(
                            composition: Composition,
                            original: TransformationRequest,
                            fallback: TransformationRequest,
                        ) = ExportLogger.fallback(original, fallback)
                    })
                    .build()

                transformer = t
                pending = promise
                t.start(composition, out.absolutePath)
                main.post(progressTick)
            } catch (e: EngineError) {
                finish()
                fail(promise, e, startedAt)
            } catch (e: Exception) {
                finish()
                fail(promise, EngineError("EXPORT_SETUP", e.message ?: e.toString(), cause = e), startedAt)
            }
        }
    }

    @ReactMethod
    fun cancel() {
        main.post {
            transformer?.cancel()
            pending?.reject("CANCELLED", "Export cancelled")
            finish()
        }
    }

    /**
     * Timeline thumbnails: `count` small JPGs evenly spread over [startMs, endMs] of the source.
     * Resolves with file:// paths (cached in <cache>/thumbs). Runs off the main thread.
     */
    @ReactMethod
    fun getThumbnails(uri: String, startMs: Double, endMs: Double, count: Double, heightPx: Double, promise: Promise) {
        thumbExecutor.execute {
            try {
                val paths = ThumbnailGenerator.generate(ctx, uri, startMs.toLong(), endMs.toLong(), count.toInt(), heightPx.toInt())
                promise.resolve(Arguments.createArray().apply { paths.forEach { pushString(it) } })
            } catch (e: Exception) {
                promise.reject(ErrorCode.FILE_MISSING, e.message, e)
            }
        }
    }

    /** Copies a picked photo into app storage for use as a clip background. Resolves with a file:// uri. */
    @ReactMethod
    fun importBackgroundImage(uri: String, promise: Promise) {
        thumbExecutor.execute {
            try {
                promise.resolve(com.cutly.engine.background.BackgroundImageStore.import(ctx, uri))
            } catch (e: Exception) {
                promise.reject(ErrorCode.FILE_MISSING, e.message, e)
            }
        }
    }

    // Required by NativeEventEmitter on the JS side.
    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Double) {}

    private fun fail(promise: Promise, err: EngineError, startedAt: Long) {
        ExportLogger.failed(err, SystemClock.elapsedRealtime() - startedAt)
        val info = Arguments.createMap().apply { err.clipIndex?.let { putInt("clipIndex", it) } }
        promise.reject(err.code, err.message, err, info)
    }

    private fun finish() {
        main.removeCallbacks(progressTick)
        transformer = null
        pending = null
    }

    private fun emitProgress(p: Int) {
        ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("VideoEngineProgress", Arguments.createMap().apply { putInt("progress", p) })
    }
}
