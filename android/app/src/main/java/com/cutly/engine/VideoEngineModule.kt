package com.cutly.engine

import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.Composition
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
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
 * Emits "VideoEngineProgress" { progress: 0..100 } while exporting.
 * Media3 Transformer must be created and used on a Looper thread, so everything runs on main.
 */
@OptIn(UnstableApi::class)
class VideoEngineModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {

    override fun getName() = "VideoEngine"

    private val main = Handler(Looper.getMainLooper())
    private var transformer: Transformer? = null
    private var pending: Promise? = null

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
            try {
                val project = JSONObject(projectJson)
                val composition = CompositionBuilder.build(project)
                val outDir = File(ctx.cacheDir, "exports").apply { mkdirs() }
                val out = File(outDir, "cutly_${System.currentTimeMillis()}.mp4")

                val t = Transformer.Builder(ctx)
                    .setVideoMimeType(MimeTypes.VIDEO_H264)
                    .setAudioMimeType(MimeTypes.AUDIO_AAC)
                    .addListener(object : Transformer.Listener {
                        override fun onCompleted(composition: Composition, result: ExportResult) {
                            finish()
                            emitProgress(100)
                            promise.resolve(out.absolutePath)
                        }

                        override fun onError(composition: Composition, result: ExportResult, e: ExportException) {
                            finish()
                            out.delete()
                            promise.reject("EXPORT_FAILED", "${e.errorCodeName}: ${e.message}", e)
                        }
                    })
                    .build()

                transformer = t
                pending = promise
                t.start(composition, out.absolutePath)
                main.post(progressTick)
            } catch (e: Exception) {
                finish()
                promise.reject("EXPORT_SETUP", e.message, e)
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

    // Required by NativeEventEmitter on the JS side.
    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Double) {}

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
