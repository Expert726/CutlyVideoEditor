package com.cutly.engine.export

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.TransformationRequest
import org.json.JSONObject
import java.util.Locale
import com.cutly.engine.composition.CompositionBuilder

/**
 * Export measurements in logcat. Read them with:
 *   adb logcat -s Cutly
 */
@OptIn(UnstableApi::class)
object ExportLogger {

    private const val TAG = "Cutly"

    fun start(ctx: Context, p: JSONObject) {
        val size = CompositionBuilder.outputSize(p)
        val fps = p.getJSONObject("export").optInt("fps", 30)
        val clips = p.getJSONObject("tracks").getJSONArray("video")
        val images = (0 until clips.length()).count { clips.getJSONObject(it).optString("kind") == "image" }
        Log.i(
            TAG,
            "export start | device=${device()} | android=${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT}) | " +
                "ram=${ramGb(ctx)}GB | out=${size.width}x${size.height}@${fps}fps | " +
                "clips=${clips.length()} (${clips.length() - images} video, $images photo) | " +
                "length=${sec(ExportPreflight.timelineLengthMs(p))}",
        )
    }

    fun done(p: JSONObject, r: ExportResult, elapsedMs: Long) {
        val lengthMs = ExportPreflight.timelineLengthMs(p)
        val speed = if (elapsedMs > 0) lengthMs.toDouble() / elapsedMs else 0.0
        Log.i(
            TAG,
            "export done | time=${sec(elapsedMs)} | speed=${fmt(speed)}x realtime | " +
                "size=${fmt(r.fileSizeBytes / 1_048_576.0)}MB | " +
                "video=${r.width}x${r.height} frames=${r.videoFrameCount} avg=${fmt(r.averageVideoBitrate / 1e6)}Mbps " +
                "encoder=${r.videoEncoderName} | audio=${r.sampleRate}Hz ch=${r.channelCount} encoder=${r.audioEncoderName}",
        )
    }

    fun fallback(original: TransformationRequest, fallback: TransformationRequest) {
        Log.w(TAG, "encoder fallback | asked=$original | got=$fallback")
    }

    fun failed(err: EngineError, elapsedMs: Long) {
        Log.e(TAG, "export failed | code=${err.code} | after=${sec(elapsedMs)} | ${err.message}", err.cause ?: err)
    }

    private fun device() = "${Build.MANUFACTURER} ${Build.MODEL}"

    private fun ramGb(ctx: Context): String {
        val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val info = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        return fmt(info.totalMem / 1_073_741_824.0)
    }

    private fun sec(ms: Long) = "${fmt(ms / 1000.0)}s"
    private fun fmt(d: Double) = String.format(Locale.US, "%.1f", d)
}
