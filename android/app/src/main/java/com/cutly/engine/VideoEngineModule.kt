package com.cutly.engine

import android.app.Activity
import android.content.Intent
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
import com.cutly.engine.tools.AudioPicker
import com.cutly.engine.tools.Downloader
import com.cutly.engine.tools.PreviewPlayer
import com.cutly.engine.tools.VoiceRecorder
import com.cutly.engine.tools.FrameGrabber
import com.cutly.engine.tools.VideoReverser
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONObject
import java.io.File
import com.cutly.engine.composition.CompositionBuilder
import com.cutly.engine.export.EngineError
import com.cutly.engine.export.ErrorCode
import com.cutly.engine.export.ExportErrors
import com.cutly.engine.export.ExportLogger
import com.cutly.engine.export.ExportPreflight
import com.cutly.engine.media.PhotoLoader
import com.cutly.engine.media.ThumbnailGenerator
import com.cutly.engine.storage.DraftStore
import com.cutly.engine.storage.SettingsStore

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
    // Long tools (reverse) get their own thread so thumbnails keep loading meanwhile.
    private val toolExecutor = java.util.concurrent.Executors.newSingleThreadExecutor()
    @Volatile private var reverseCancelled = false
    private var audioPromise: Promise? = null

    private val activityListener = object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
            if (requestCode != AudioPicker.REQUEST_CODE) return
            val promise = audioPromise ?: return
            audioPromise = null
            val uri = AudioPicker.resultUri(resultCode, data)
            if (uri == null) {
                promise.resolve(null) // cancelled
                return
            }
            thumbExecutor.execute {
                try {
                    val picked = AudioPicker.import(ctx, uri)
                    promise.resolve(Arguments.createMap().apply {
                        putString("uri", picked.uri)
                        putString("name", picked.name)
                        putDouble("durationMs", picked.durationMs.toDouble())
                    })
                } catch (e: Exception) {
                    promise.reject(ErrorCode.FILE_MISSING, e.message, e)
                }
            }
        }
    }

    init {
        ctx.addActivityEventListener(activityListener)
    }

    /** Audio tool: system file picker for sound files. Resolves { uri, name, durationMs } or null if cancelled. */
    @ReactMethod
    fun pickAudio(promise: Promise) {
        val activity = ctx.currentActivity
        if (activity == null) {
            promise.reject(ErrorCode.FILE_MISSING, "No screen to open the picker from")
            return
        }
        audioPromise?.resolve(null)
        audioPromise = promise
        activity.startActivityForResult(AudioPicker.intent(), AudioPicker.REQUEST_CODE)
    }

    /**
     * Reverse tool: writes [startMs, endMs] of the video backwards to a new silent MP4.
     * Emits "VideoEngineReverseProgress" { progress }. Resolves { uri, durationMs, aspect }.
     */
    @ReactMethod
    fun reverseClip(uri: String, startMs: Double, endMs: Double, promise: Promise) {
        reverseCancelled = false
        toolExecutor.execute {
            try {
                val res = VideoReverser.reverse(ctx, uri, startMs.toLong(), endMs.toLong(), { p ->
                    ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                        .emit("VideoEngineReverseProgress", Arguments.createMap().apply { putInt("progress", p) })
                }, { reverseCancelled })
                promise.resolve(Arguments.createMap().apply {
                    putString("uri", res.uri)
                    putDouble("durationMs", res.durationMs.toDouble())
                    putDouble("aspect", res.aspect)
                })
            } catch (e: Exception) {
                promise.reject(if (reverseCancelled) "CANCELLED" else ErrorCode.FILE_MISSING, e.message, e)
            }
        }
    }

    @ReactMethod
    fun cancelReverse() {
        reverseCancelled = true
    }

    /** Freeze tool: saves the frame at [sourceMs] of the video as a JPEG. Resolves { uri, aspect }. */
    @ReactMethod
    fun grabFrame(uri: String, sourceMs: Double, promise: Promise) {
        thumbExecutor.execute {
            try {
                val res = FrameGrabber.grab(ctx, uri, sourceMs.toLong())
                promise.resolve(Arguments.createMap().apply {
                    putString("uri", res.uri)
                    putDouble("aspect", res.aspect)
                })
            } catch (e: Exception) {
                promise.reject(ErrorCode.FILE_MISSING, e.message, e)
            }
        }
    }

    private val progressTick = object : Runnable {
        private val holder = ProgressHolder()
        override fun run() {
            val t = transformer ?: return
            if (t.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) emitProgress(holder.progress)
            main.postDelayed(this, 250)
        }
    }

    @ReactMethod
    fun export(projectJson: String, promise: Promise) = runExport(projectJson, promise, checkSpace = true)

    /** Same as export, without the free-storage check ("Export anyway" on the low-storage sheet). */
    @ReactMethod
    fun exportIgnoringSpace(projectJson: String, promise: Promise) = runExport(projectJson, promise, checkSpace = false)

    private fun runExport(projectJson: String, promise: Promise, checkSpace: Boolean) {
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

                ExportPreflight.check(ctx, project, outDir, checkSpace)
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

    /**
     * Magic filter: describes one small frame of a photo / video (brightness, contrast,
     * saturation, warmth, sky / green / skin share). See media/MediaAnalyzer.
     */
    @ReactMethod
    fun analyzeMedia(uri: String, isVideo: Boolean, promise: Promise) {
        thumbExecutor.execute {
            try {
                val s = com.cutly.engine.media.MediaAnalyzer.analyze(ctx, uri, isVideo)
                promise.resolve(Arguments.createMap().apply {
                    putDouble("brightness", s.brightness.toDouble())
                    putDouble("contrast", s.contrast.toDouble())
                    putDouble("saturation", s.saturation.toDouble())
                    putDouble("warmth", s.warmth.toDouble())
                    putDouble("sky", s.sky.toDouble())
                    putDouble("green", s.green.toDouble())
                    putDouble("skin", s.skin.toDouble())
                })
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

    /** Cuts the person out of [photoUri] and puts them on [backgroundUri] (1080x1920 JPEG). Resolves with a file:// uri. */
    @ReactMethod
    fun removeBackground(photoUri: String, backgroundUri: String, promise: Promise) {
        thumbExecutor.execute {
            try {
                promise.resolve(com.cutly.engine.background.BackgroundRemover.cutout(ctx, photoUri, backgroundUri))
            } catch (e: Throwable) {
                promise.reject(ErrorCode.FILE_MISSING, e.message ?: "Could not remove the background", e)
            }
        }
    }

    // ---- drafts (one JSON file per project, see DraftStore) ----
    // Own thread so saves never wait behind thumbnails, and two saves never overlap.
    private val draftExecutor = java.util.concurrent.Executors.newSingleThreadExecutor()

    @ReactMethod
    fun saveDraft(projectJson: String, promise: Promise) {
        draftExecutor.execute {
            try { DraftStore.save(ctx, projectJson); promise.resolve(null) } catch (e: Exception) { promise.reject("DRAFT_SAVE", e.message, e) }
        }
    }

    @ReactMethod
    fun listDrafts(promise: Promise) {
        draftExecutor.execute {
            try {
                val arr = Arguments.createArray()
                DraftStore.list(ctx).forEach { d ->
                    arr.pushMap(Arguments.createMap().apply {
                        putString("id", d.id); putString("name", d.name)
                        putDouble("updatedAt", d.updatedAt.toDouble()); putDouble("durationMs", d.durationMs.toDouble())
                        putString("ratio", d.ratio); putInt("clipCount", d.clipCount)
                        putString("coverUri", d.coverUri); putString("coverKind", d.coverKind)
                        putDouble("coverSourceMs", d.coverSourceMs.toDouble()); putDouble("coverSourceDurationMs", d.coverSourceDurationMs.toDouble())
                    })
                }
                promise.resolve(arr)
            } catch (e: Exception) { promise.reject("DRAFT_LIST", e.message, e) }
        }
    }

    @ReactMethod
    fun loadDraft(id: String, promise: Promise) {
        draftExecutor.execute {
            try { promise.resolve(DraftStore.load(ctx, id)) } catch (e: Exception) { promise.reject("DRAFT_LOAD", e.message, e) }
        }
    }

    @ReactMethod
    fun deleteDraft(id: String, promise: Promise) {
        draftExecutor.execute {
            try { DraftStore.delete(ctx, id); promise.resolve(null) } catch (e: Exception) { promise.reject("DRAFT_DELETE", e.message, e) }
        }
    }

    // ---- music / stickers: voiceover, preview playback, catalog downloads ----
    @Volatile private var downloadCancelled = false

    /** Starts recording from the microphone (RECORD_AUDIO must already be granted). */
    @ReactMethod
    fun startVoiceover(promise: Promise) {
        main.post {
            try { VoiceRecorder.start(ctx); promise.resolve(null) } catch (e: Exception) { promise.reject("VOICEOVER", e.message, e) }
        }
    }

    /** Stops recording. Resolves { uri, durationMs }, or null when the take was too short. */
    @ReactMethod
    fun stopVoiceover(promise: Promise) {
        main.post {
            try {
                val r = VoiceRecorder.stop(ctx)
                promise.resolve(r?.let { Arguments.createMap().apply { putString("uri", it.first); putDouble("durationMs", it.second.toDouble()) } })
            } catch (e: Exception) { promise.reject("VOICEOVER", e.message, e) }
        }
    }

    @ReactMethod
    fun cancelVoiceover() {
        main.post { VoiceRecorder.cancel() }
    }

    /** Plays a track preview; emits "VideoEnginePreviewAudioEnded" when it finishes. */
    @ReactMethod
    fun playAudioPreview(uri: String, promise: Promise) {
        main.post {
            try {
                PreviewPlayer.play(ctx, uri) {
                    ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("VideoEnginePreviewAudioEnded", null)
                }
                promise.resolve(null)
            } catch (e: Exception) { promise.reject("PREVIEW_AUDIO", e.message, e) }
        }
    }

    @ReactMethod
    fun stopAudioPreview() {
        main.post { PreviewPlayer.stop() }
    }

    /** Downloads a catalog file into <files>/downloads/<folder> (cached by URL). Emits
     *  "VideoEngineDownloadProgress" { url, progress } (-1 = unknown size). Resolves file:// uri. */
    @ReactMethod
    fun downloadFile(url: String, folder: String, promise: Promise) {
        downloadCancelled = false
        toolExecutor.execute {
            try {
                val uri = Downloader.download(ctx, url, folder, { p ->
                    ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                        .emit("VideoEngineDownloadProgress", Arguments.createMap().apply { putString("url", url); putInt("progress", p) })
                }, { downloadCancelled })
                promise.resolve(uri)
            } catch (e: Exception) {
                promise.reject(if (downloadCancelled) "CANCELLED" else "DOWNLOAD", e.message, e)
            }
        }
    }

    /** file:// uris already in <files>/downloads/<folder>, newest first. */
    @ReactMethod
    fun listDownloads(folder: String, promise: Promise) {
        thumbExecutor.execute {
            try { promise.resolve(Arguments.createArray().apply { Downloader.list(ctx, folder).forEach { pushString(it) } }) }
            catch (e: Exception) { promise.reject("DOWNLOAD", e.message, e) }
        }
    }

    @ReactMethod
    fun cancelDownload() {
        downloadCancelled = true
    }

    // ---- settings (small key/value file, e.g. drafts sort) ----
    @ReactMethod
    fun getSetting(key: String, promise: Promise) {
        draftExecutor.execute {
            try { promise.resolve(SettingsStore.get(ctx, key)) } catch (e: Exception) { promise.reject("SETTINGS", e.message, e) }
        }
    }

    @ReactMethod
    fun setSetting(key: String, value: String, promise: Promise) {
        draftExecutor.execute {
            try { SettingsStore.set(ctx, key, value); promise.resolve(null) } catch (e: Exception) { promise.reject("SETTINGS", e.message, e) }
        }
    }

    /** Which of these media uris can't be opened any more (deleted / moved / permission lost). */
    @ReactMethod
    fun checkMedia(uris: com.facebook.react.bridge.ReadableArray, promise: Promise) {
        thumbExecutor.execute {
            try {
                val missing = Arguments.createArray()
                for (i in 0 until uris.size()) {
                    val u = uris.getString(i) ?: continue
                    if (!ExportPreflight.canOpen(ctx, u)) missing.pushString(u)
                }
                promise.resolve(missing)
            } catch (e: Exception) { promise.reject("DEVICE", e.message, e) }
        }
    }

    // ---- templates: package (designer), unzip / delete (cache), share ----

    /** Builds a template zip; resolves its absolute path. See TemplatePackager.build. */
    @ReactMethod
    fun buildTemplatePackage(recipeJson: String, filesJson: String, previewPath: String, coverPath: String, name: String, promise: Promise) {
        toolExecutor.execute {
            try { promise.resolve(com.cutly.engine.templates.TemplatePackager.build(ctx, recipeJson, filesJson, previewPath, coverPath, name).absolutePath) }
            catch (e: Exception) { promise.reject("TEMPLATE", e.message, e) }
        }
    }

    /** Unzips a template package into destDir (under files/templates). Resolves destDir. */
    @ReactMethod
    fun unzipTemplate(zipUri: String, destDir: String, promise: Promise) {
        toolExecutor.execute {
            try { com.cutly.engine.templates.TemplatePackager.unzip(ctx, zipUri, destDir); promise.resolve(destDir) }
            catch (e: Exception) { promise.reject("TEMPLATE", e.message, e) }
        }
    }

    /** recipe.json text of an installed template folder. */
    @ReactMethod
    fun readTemplateRecipe(dir: String, promise: Promise) {
        thumbExecutor.execute {
            try { promise.resolve(com.cutly.engine.templates.TemplatePackager.readRecipe(ctx, dir)) }
            catch (e: Exception) { promise.reject("TEMPLATE", e.message, e) }
        }
    }

    @ReactMethod
    fun deleteFolder(path: String, promise: Promise) {
        thumbExecutor.execute {
            try { com.cutly.engine.templates.TemplatePackager.deleteFolder(ctx, path); promise.resolve(null) }
            catch (e: Exception) { promise.reject("TEMPLATE", e.message, e) }
        }
    }

    /** Absolute path of the app's files folder (templates live in <files>/templates). */
    @ReactMethod
    fun getFilesDir(promise: Promise) = promise.resolve(ctx.filesDir.absolutePath)

    @ReactMethod
    fun shareFile(path: String, promise: Promise) {
        main.post {
            try { com.cutly.engine.templates.TemplatePackager.share(ctx, path); promise.resolve(null) }
            catch (e: Exception) { promise.reject("SHARE", e.message, e) }
        }
    }

    // ---- device: encoder limits, storage, cache ----

    /** { maxShortSide }: largest export short side (2160 = 4K) this phone's H.264 encoder can do at 30 fps. */
    @ReactMethod
    fun getEncoderCaps(promise: Promise) {
        thumbExecutor.execute {
            try { promise.resolve(Arguments.createMap().apply { putInt("maxShortSide", com.cutly.engine.device.DeviceInfo.maxEncodeShortSide()) }) }
            catch (e: Exception) { promise.reject("DEVICE", e.message, e) }
        }
    }

    /** { freeBytes, cacheBytes, estimatedBytes }: for the low-storage sheet before export. */
    @ReactMethod
    fun getStorageInfo(projectJson: String, promise: Promise) {
        thumbExecutor.execute {
            try {
                promise.resolve(Arguments.createMap().apply {
                    putDouble("freeBytes", com.cutly.engine.device.DeviceInfo.freeBytes(ctx).toDouble())
                    putDouble("cacheBytes", com.cutly.engine.device.DeviceInfo.cacheBytes(ctx).toDouble())
                    putDouble("estimatedBytes", ExportPreflight.estimateOutputBytes(JSONObject(projectJson)).toDouble())
                })
            } catch (e: Exception) { promise.reject("DEVICE", e.message, e) }
        }
    }

    /** Deletes thumbnails, temp files and cached downloads (never drafts / user files). Resolves bytes freed. */
    @ReactMethod
    fun clearCache(promise: Promise) {
        thumbExecutor.execute {
            try { promise.resolve(com.cutly.engine.device.DeviceInfo.clearCache(ctx).toDouble()) }
            catch (e: Exception) { promise.reject("DEVICE", e.message, e) }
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
