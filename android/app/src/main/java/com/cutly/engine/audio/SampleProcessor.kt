package com.cutly.engine.audio

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Base for our sample-by-sample audio effects. Handles 16-bit and float PCM, hands each sample
 * to [process] as a float in -1..1 together with its channel and frame index, and keeps the
 * stream position (in frames) across seeks so time-based effects (fades) stay in place.
 */
@OptIn(UnstableApi::class)
abstract class SampleProcessor : BaseAudioProcessor() {
    protected var sampleRate = 44_100
    protected var channels = 2
    /** Frame index (one sample per channel) of the next input sample, from the stream start. */
    protected var frame = 0L

    override fun onConfigure(inputAudioFormat: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
        if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT && inputAudioFormat.encoding != C.ENCODING_PCM_FLOAT) {
            throw AudioProcessor.UnhandledAudioFormatException(inputAudioFormat)
        }
        sampleRate = inputAudioFormat.sampleRate
        channels = inputAudioFormat.channelCount.coerceAtLeast(1)
        onFormat()
        return inputAudioFormat
    }

    /** Called when the sample rate / channel count is known (allocate buffers here). */
    protected open fun onFormat() {}

    /** Called after a seek or at the start of a stream (clear delay lines, envelopes …). */
    protected open fun clearState() {}

    /** Returns the processed sample. [ch] = channel, [frame] = frame index from the stream start. */
    protected abstract fun process(x: Float, ch: Int): Float

    override fun queueInput(inputBuffer: ByteBuffer) {
        val size = inputBuffer.remaining()
        if (size == 0) return
        val out = replaceOutputBuffer(size).order(ByteOrder.nativeOrder())
        val input = inputBuffer.order(ByteOrder.nativeOrder())
        var ch = 0
        if (inputAudioFormat.encoding == C.ENCODING_PCM_FLOAT) {
            while (input.remaining() >= 4) {
                out.putFloat(process(input.float, ch).coerceIn(-1f, 1f))
                if (++ch == channels) { ch = 0; frame++ }
            }
        } else {
            while (input.remaining() >= 2) {
                val y = process(input.short / 32768f, ch)
                out.putShort((y.coerceIn(-1f, 1f) * 32767f).toInt().toShort())
                if (++ch == channels) { ch = 0; frame++ }
            }
        }
        out.flip()
    }

    override fun onFlush(streamMetadata: AudioProcessor.StreamMetadata) {
        frame = streamMetadata.positionOffsetUs * sampleRate / 1_000_000
        clearState()
    }

    override fun onReset() {
        frame = 0
        clearState()
    }
}

/** One-pole high-pass, per channel. */
class HighPass(private val cutoffHz: Float) {
    private var a = 0f
    private var lastX = FloatArray(8)
    private var lastY = FloatArray(8)
    fun setup(sampleRate: Int) {
        val rc = 1f / (2f * Math.PI.toFloat() * cutoffHz)
        a = rc / (rc + 1f / sampleRate)
        lastX = FloatArray(8); lastY = FloatArray(8)
    }
    fun run(x: Float, ch: Int): Float {
        val y = a * (lastY[ch] + x - lastX[ch])
        lastX[ch] = x; lastY[ch] = y
        return y
    }
}

/** One-pole low-pass, per channel. */
class LowPass(private val cutoffHz: Float) {
    private var a = 0f
    private var last = FloatArray(8)
    fun setup(sampleRate: Int) {
        val dt = 1f / sampleRate
        val rc = 1f / (2f * Math.PI.toFloat() * cutoffHz)
        a = dt / (rc + dt)
        last = FloatArray(8)
    }
    fun run(x: Float, ch: Int): Float {
        last[ch] += a * (x - last[ch])
        return last[ch]
    }
}
