package com.cutly.engine.transition

import android.content.Context
import android.opengl.GLES20
import androidx.annotation.OptIn
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import com.cutly.engine.anim.AnimClock
import java.io.File
import java.util.concurrent.Future
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Transition INTO a clip (Clip.transition). The previous clip's last frame was prefetched as a
 * bitmap ([PrevFrameLoader]); for the first [ClipTransition.durationMs] of this clip it is animated
 * together with this clip's frames (shatter, glitch, whip …). Afterwards this is a plain copy.
 * Runs last in the clip's effect chain, on the final output-size frame.
 *
 * [prevFit] = the previous clip was shown "fit" (black bars) rather than filling the frame.
 */
@OptIn(UnstableApi::class)
class TransitionEffect(
    private val spec: ClipTransition,
    private val clock: AnimClock,
    private val prevFrame: Future<File?>,
    private val prevFit: Boolean,
) : GlEffect {
    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
        TransitionShaderProgram(spec, clock, prevFrame, prevFit, useHdr)
}

@OptIn(UnstableApi::class)
internal class TransitionShaderProgram(
    private val spec: ClipTransition,
    private val clock: AnimClock,
    private val prevFrame: Future<File?>,
    private val prevFit: Boolean,
    useHdr: Boolean,
) : BaseGlShaderProgram(useHdr, /* texturePoolCapacity= */ 1) {

    private val copy = GlProgram(TransitionShaders.VERTEX, TransitionShaders.COPY)
    private val program =
        if (spec.id == "shatter") GlProgram(TransitionShaders.SHARD_VERTEX, TransitionShaders.SHARD_FRAGMENT)
        else GlProgram(TransitionShaders.VERTEX, TransitionShaders.fragment(spec.id))
    private var w = 0
    private var h = 0
    private var prevTex = 0
    private var loaded = false
    private val crop = floatArrayOf(0f, 0f, 1f, 1f)
    private var shards: List<Shard> = emptyList()

    override fun configure(inputWidth: Int, inputHeight: Int): Size {
        w = inputWidth
        h = inputHeight
        if (!loaded) {
            loaded = true
            PrevFrameLoader.decode(prevFrame)?.let { bmp ->
                prevTex = GlUtil.createTexture(bmp)
                GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, prevTex)
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
                setCrop(bmp.width.toFloat() / bmp.height)
                bmp.recycle()
            }
        }
        if (spec.id == "shatter" && shards.isEmpty()) shards = Shard.build(spec, w.toFloat() / h)
        return Size(w, h)
    }

    /** Cover-crop (fills the frame) or fit (black bars) of the bitmap into the output frame. */
    private fun setCrop(bmpAspect: Float) {
        val outAspect = w.toFloat() / h
        // Cover: part of the bitmap (scale < 1). Fit: more than the bitmap (scale > 1, outside = black).
        val wide = bmpAspect > outAspect
        val r = if (wide) outAspect / bmpAspect else bmpAspect / outAspect
        val s = if (prevFit) 1f / r else r
        if (wide == !prevFit) { crop[2] = s; crop[0] = (1f - s) / 2f; crop[3] = 1f; crop[1] = 0f }
        else { crop[3] = s; crop[1] = (1f - s) / 2f; crop[2] = 1f; crop[0] = 0f }
    }

    override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
        try {
            val localMs = clock.localMs(presentationTimeUs)
            if (prevTex == 0 || localMs >= spec.durationMs) {
                drawCopy(inputTexId)
            } else {
                val p = localMs.toFloat() / spec.durationMs
                if (spec.id == "shatter") drawShatter(inputTexId, p, localMs / 1000f) else drawShader(inputTexId, p, localMs / 1000f)
            }
            GlUtil.checkGlError()
        } catch (e: Exception) {
            throw VideoFrameProcessingException(e, presentationTimeUs)
        }
    }

    private fun drawCopy(tex: Int) {
        copy.use()
        copy.setBufferAttribute("aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE)
        copy.setSamplerTexIdUniform("uNew", tex, 0)
        copy.bindAttributesAndUniforms()
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    }

    private fun GlProgram.has(name: String) = getUniformLocation(name) >= 0

    private fun drawShader(tex: Int, p: Float, seconds: Float) {
        val pr = program
        pr.use()
        pr.setBufferAttribute("aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE)
        pr.setSamplerTexIdUniform("uNew", tex, 0)
        if (pr.has("uPrev")) pr.setSamplerTexIdUniform("uPrev", prevTex, 1)
        if (pr.has("uPrevCrop")) pr.setFloatsUniform("uPrevCrop", crop)
        if (pr.has("uP")) pr.setFloatUniform("uP", p)
        if (pr.has("uT")) pr.setFloatUniform("uT", seconds)
        if (pr.has("uRes")) pr.setFloatsUniform("uRes", floatArrayOf(w.toFloat(), h.toFloat()))
        if (pr.has("uColor")) {
            val c = spec.color
            pr.setFloatsUniform("uColor", floatArrayOf(android.graphics.Color.red(c) / 255f, android.graphics.Color.green(c) / 255f, android.graphics.Color.blue(c) / 255f, 1f))
        }
        if (pr.has("uDir")) pr.setFloatsUniform("uDir", floatArrayOf(spec.dirX, spec.dirY))
        if (pr.has("uSeed")) pr.setFloatUniform("uSeed", (spec.seed % 1000).toFloat())
        pr.bindAttributesAndUniforms()
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    }

    private fun drawShatter(tex: Int, p: Float, seconds: Float) {
        // 1) The new clip underneath.
        drawCopy(tex)
        // 2) Glass pieces of the old frame flying away.
        val n = shards.size
        val pos = FloatArray(n * 6)
        val uv = FloatArray(n * 6)
        val fx = FloatArray(n * 6)
        val aspect = w.toFloat() / h
        val fade = 1f - smooth((p - 0.55f) / 0.45f)
        val durS = spec.durationMs / 1000f
        for ((i, s) in shards.withIndex()) s.write(i, seconds, durS, aspect, spec, fade, pos, uv, fx)
        val pr = program
        pr.use()
        pr.setBufferAttribute("aPos", pos, 2)
        pr.setBufferAttribute("aUv", uv, 2)
        pr.setBufferAttribute("aFx", fx, 2)
        pr.setSamplerTexIdUniform("uPrev", prevTex, 0)
        pr.setFloatsUniform("uPrevCrop", crop)
        pr.setFloatUniform("uFlash", 0.55f * (1f - smooth(p / 0.12f)))
        pr.bindAttributesAndUniforms()
        GLES20.glEnable(GLES20.GL_BLEND)
        GLES20.glBlendFunc(GLES20.GL_SRC_ALPHA, GLES20.GL_ONE_MINUS_SRC_ALPHA)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, n * 3)
        GLES20.glDisable(GLES20.GL_BLEND)
    }

    override fun release() {
        super.release()
        try {
            copy.delete()
            program.delete()
            if (prevTex != 0) GlUtil.deleteTexture(prevTex)
        } catch (e: GlUtil.GlException) {
            throw VideoFrameProcessingException(e)
        }
    }

    private fun smooth(t: Float): Float { val x = t.coerceIn(0f, 1f); return x * x * (3f - 2f * x) }
}

/**
 * One glass piece: a triangle of a jittered grid. Coordinates are in "height units" (x * aspect, y),
 * GL orientation (y up). It starts moving after [delay] (pieces near the impact go first).
 */
internal class Shard(
    private val vx0: FloatArray, // 3 vertices x, height units
    private val vy0: FloatArray,
    private val u: FloatArray,   // 3 vertices, screen uv 0..1
    private val v: FloatArray,
    private val cx: Float,
    private val cy: Float,
    private val velX: Float,
    private val velY: Float,
    private val rotSpeed: Float, // degrees per second (signed)
    private val grow: Float,     // scale change per second
    private val delay: Float,    // fraction of the transition
    private val shade: Float,
) {
    fun write(i: Int, seconds: Float, durS: Float, aspect: Float, spec: ClipTransition, fade: Float, pos: FloatArray, uv: FloatArray, fx: FloatArray) {
        val t = max(0f, seconds - delay * durS)
        val g = spec.gravity * 5f
        val ox = velX * t
        val oy = velY * t - 0.5f * g * t * t
        val a = Math.toRadians((rotSpeed * t).toDouble())
        val ca = cos(a).toFloat()
        val sa = sin(a).toFloat()
        val sc = max(0.2f, 1f + grow * t)
        for (k in 0 until 3) {
            val dx = (vx0[k] - cx) * sc
            val dy = (vy0[k] - cy) * sc
            val x = cx + ox + dx * ca - dy * sa
            val y = cy + oy + dx * sa + dy * ca
            val o = i * 6 + k * 2
            pos[o] = (x / aspect) * 2f - 1f
            pos[o + 1] = y * 2f - 1f
            uv[o] = u[k]
            uv[o + 1] = v[k]
            fx[o] = fade
            fx[o + 1] = shade
        }
    }

    companion object {
        fun build(spec: ClipTransition, aspect: Float): List<Shard> {
            val rnd = java.util.Random(spec.seed.toLong())
            val cells = max(4, spec.shards / 2)
            val cols = max(2, sqrt(cells * aspect).roundToInt())
            val rows = max(2, (cells + cols - 1) / cols)
            // Jittered grid points (edges stay on the frame border).
            val gx = Array(cols + 1) { FloatArray(rows + 1) }
            val gy = Array(cols + 1) { FloatArray(rows + 1) }
            for (i in 0..cols) for (j in 0..rows) {
                var x = i.toFloat() / cols
                var y = j.toFloat() / rows
                if (i in 1 until cols) x += (rnd.nextFloat() - 0.5f) * 0.76f / cols
                if (j in 1 until rows) y += (rnd.nextFloat() - 0.5f) * 0.76f / rows
                gx[i][j] = x
                gy[i][j] = y
            }
            // Impact a little above the centre, like a hit on the glass.
            val ix = 0.5f * aspect
            val iy = 0.56f
            val out = ArrayList<Shard>(cols * rows * 2)
            for (i in 0 until cols) for (j in 0 until rows) {
                val q = arrayOf(i to j, i + 1 to j, i + 1 to j + 1, i to j + 1)
                val tris = if (rnd.nextBoolean()) listOf(intArrayOf(0, 1, 2), intArrayOf(0, 2, 3)) else listOf(intArrayOf(0, 1, 3), intArrayOf(1, 2, 3))
                for (tri in tris) {
                    val u = FloatArray(3) { gx[q[tri[it]].first][q[tri[it]].second] }
                    val v = FloatArray(3) { gy[q[tri[it]].first][q[tri[it]].second] }
                    val px = FloatArray(3) { u[it] * aspect }
                    val cx = px.average().toFloat()
                    val cy = v.average().toFloat()
                    var dx = cx - ix
                    var dy = cy - iy
                    val dist = sqrt(dx * dx + dy * dy)
                    if (dist > 1e-4f) { dx /= dist; dy /= dist } else { dx = 0f; dy = 1f }
                    val speed = spec.spread * (0.45f + rnd.nextFloat() * 0.9f)
                    val sign = if (rnd.nextBoolean()) 1f else -1f
                    out += Shard(
                        vx0 = px, vy0 = v, u = u, v = v, cx = cx, cy = cy,
                        velX = dx * speed,
                        velY = dy * speed + spec.spread * 0.35f * rnd.nextFloat(),
                        rotSpeed = sign * spec.spin * (0.4f + rnd.nextFloat()),
                        grow = (rnd.nextFloat() - 0.35f) * 0.7f,
                        delay = (dist * 0.35f * (0.8f + rnd.nextFloat() * 0.4f)).coerceAtMost(0.4f),
                        shade = 0.88f + rnd.nextFloat() * 0.28f,
                    )
                }
            }
            return out
        }
    }
}
