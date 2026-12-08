package com.cutly.engine.background

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.framework.image.ByteBufferExtractor
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.imagesegmenter.ImageSegmenter
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteOrder
import java.security.MessageDigest

/**
 * Cuts the person out of a photo (MediaPipe selfie segmenter, bundled model, fully offline) and
 * places them on a template's background picture. The result is a normal opaque 1080x1920 JPEG, so
 * every clip effect / animation / transition and the frame overlay work on it unchanged.
 */
object BackgroundRemover {
    private const val MODEL = "models/selfie_segmenter.tflite"
    private const val OUT_W = 1080
    private const val OUT_H = 1920
    private const val PHOTO_MAX_SIDE = 1280
    private const val SUBJECT_HEIGHT = 0.62f
    private const val SUBJECT_WIDTH_MAX = 0.9f

    private var segmenter: ImageSegmenter? = null

    /** Returns a file:// uri of the finished picture (same inputs -> same file). */
    @Synchronized
    fun cutout(ctx: Context, photoUri: String, backgroundUri: String): String {
        val dir = File(ctx.filesDir, "cutouts").apply { mkdirs() }
        val key = MessageDigest.getInstance("SHA-1").digest("v2|$photoUri|$backgroundUri".toByteArray()).joinToString("") { "%02x".format(it) }.take(20)
        val out = File(dir, "$key.jpg")
        if (out.exists()) return "file://${out.absolutePath}"

        val photo = BackgroundImageLoader.load(ctx, photoUri, PHOTO_MAX_SIDE) ?: error("Could not read photo: $photoUri")
        val bg = BackgroundImageLoader.load(ctx, backgroundUri, 1920) ?: error("Could not read background: $backgroundUri")
        val alpha = personMask(ctx, photo)

        // Photo with the mask as its alpha channel.
        val w = photo.width
        val h = photo.height
        val px = IntArray(w * h)
        photo.getPixels(px, 0, w, 0, 0, w, h)
        var minX = w; var maxX = -1; var minY = h; var maxY = -1
        for (i in px.indices) {
            val a = smooth(alpha[i])
            px[i] = (px[i] and 0x00FFFFFF) or ((a * 255f + 0.5f).toInt() shl 24)
            if (a > 0.5f) {
                val x = i % w; val y = i / w
                if (x < minX) minX = x; if (x > maxX) maxX = x
                if (y < minY) minY = y; if (y > maxY) maxY = y
            }
        }
        val subject = Bitmap.createBitmap(px, w, h, Bitmap.Config.ARGB_8888)
        photo.recycle()

        val result = Bitmap.createBitmap(OUT_W, OUT_H, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(result)
        val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
        canvas.drawBitmap(bg, coverMatrix(bg.width, bg.height, 0.5f), paint)
        bg.recycle()
        canvas.drawBitmap(subject, subjectMatrix(w, h, minX, maxX, minY, maxY), paint)
        subject.recycle()

        val tmp = File(dir, "$key.tmp")
        FileOutputStream(tmp).use { result.compress(Bitmap.CompressFormat.JPEG, 90, it) }
        result.recycle()
        tmp.renameTo(out)
        return "file://${out.absolutePath}"
    }

    /** Scale to cover the output, keep [focusX] (0..1 of the source width) as close to the middle as possible. */
    private fun coverMatrix(srcW: Int, srcH: Int, focusX: Float): Matrix {
        val s = maxOf(OUT_W.toFloat() / srcW, OUT_H.toFloat() / srcH)
        val scaledW = srcW * s
        val dx = (OUT_W / 2f - focusX * scaledW).coerceIn(OUT_W - scaledW, 0f)
        val dy = (OUT_H - srcH * s) / 2f
        return Matrix().apply { postScale(s, s); postTranslate(dx, dy) }
    }

    /**
     * The person, smaller than the screen: about 62% of the frame high (and at most 90% wide),
     * centred, standing on the bottom edge when the photo cuts them off there (head-and-shoulders),
     * else just above it.
     */
    private fun subjectMatrix(w: Int, h: Int, minX: Int, maxX: Int, minY: Int, maxY: Int): Matrix {
        if (maxX < minX) return coverMatrix(w, h, 0.5f) // nothing found: show the whole photo
        val bw = (maxX - minX + 1).toFloat()
        val bh = (maxY - minY + 1).toFloat()
        val s = minOf(SUBJECT_HEIGHT * OUT_H / bh, SUBJECT_WIDTH_MAX * OUT_W / bw)
        val cutAtBottom = maxY >= h * 0.97f
        val bottom = if (cutAtBottom) OUT_H.toFloat() else OUT_H * 0.93f
        return Matrix().apply {
            postScale(s, s)
            postTranslate(OUT_W / 2f - (minX + bw / 2f) * s, bottom - (maxY + 1) * s)
        }
    }

    private fun smooth(c: Float): Float {
        val t = ((c - 0.35f) / 0.3f).coerceIn(0f, 1f)
        return t * t * (3f - 2f * t)
    }

    private fun segmenter(ctx: Context): ImageSegmenter =
        segmenter ?: ImageSegmenter.createFromOptions(
            ctx.applicationContext,
            ImageSegmenter.ImageSegmenterOptions.builder()
                .setBaseOptions(BaseOptions.builder().setModelAssetPath(MODEL).build())
                .setRunningMode(RunningMode.IMAGE)
                .setOutputConfidenceMasks(true)
                .setOutputCategoryMask(false)
                .build(),
        ).also { segmenter = it }

    /** Person confidence 0..1 per pixel of [photo] (row-major, same size). */
    private fun personMask(ctx: Context, photo: Bitmap): FloatArray {
        val result = segmenter(ctx).segment(BitmapImageBuilder(photo).build())
        val masks = result.confidenceMasks().orElse(emptyList())
        if (masks.isEmpty()) error("Segmentation returned no mask")
        // One mask = person; two = [background, person].
        val mask = masks[if (masks.size >= 2) 1 else 0]
        val buf = ByteBufferExtractor.extract(mask).order(ByteOrder.nativeOrder()).asFloatBuffer()
        val w = mask.width
        val h = mask.height
        val m = FloatArray(w * h).also { buf.get(it) }
        // Safety: the border of a portrait is background. If the mask is "on" there, it is inverted.
        var ring = 0f
        var n = 0
        for (x in 0 until w) { ring += m[x] + m[(h - 1) * w + x]; n += 2 }
        for (y in 0 until h) { ring += m[y * w] + m[y * w + w - 1]; n += 2 }
        if (ring / n > 0.5f) for (i in m.indices) m[i] = 1f - m[i]
        // Resize to the photo if the model output differs.
        if (w == photo.width && h == photo.height) return m
        val out = FloatArray(photo.width * photo.height)
        for (y in 0 until photo.height) {
            val sy = (y * h / photo.height).coerceAtMost(h - 1)
            for (x in 0 until photo.width) out[y * photo.width + x] = m[sy * w + (x * w / photo.width).coerceAtMost(w - 1)]
        }
        return out
    }
}
