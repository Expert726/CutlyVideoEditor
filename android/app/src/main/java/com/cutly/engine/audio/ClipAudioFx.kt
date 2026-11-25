package com.cutly.engine.audio

import androidx.annotation.OptIn
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.ChannelMixingAudioProcessor
import androidx.media3.common.audio.ChannelMixingMatrix
import androidx.media3.common.audio.SonicAudioProcessor
import androidx.media3.common.util.UnstableApi
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin
import kotlin.math.tanh

/**
 * Builds the audio effect chain for a clip / audio item from the project JSON fields
 * (volume, denoise, audioEffect, fades). Same chain in preview and export.
 */
@OptIn(UnstableApi::class)
object ClipAudioFx {

    /** Scales every channel by [gain]; matrices for mono … 5.1 so any source format works. */
    fun volume(gain: Float): AudioProcessor = ChannelMixingAudioProcessor().apply {
        for (n in 1..6) putChannelMixingMatrix(ChannelMixingMatrix.createForConstantGain(n, n).scaleBy(gain))
    }

    /** Voice / sound effect by id (src/core/project/types.ts → AUDIO_EFFECT_IDS). */
    fun effect(id: String): AudioProcessor? = when (id) {
        "deep" -> SonicAudioProcessor().apply { setPitch(0.75f) }
        "chipmunk" -> SonicAudioProcessor().apply { setPitch(1.5f) }
        "robot" -> Robot()
        "echo" -> Echo()
        "telephone" -> BandVoice(lowCut = 300f, highCut = 3400f, drive = 1.6f)
        "megaphone" -> BandVoice(lowCut = 550f, highCut = 4200f, drive = 4f)
        else -> null
    }

    /** High-pass rumble filter + a soft noise gate that turns down the quiet hiss between words. */
    class Denoise : SampleProcessor() {
        private val hp = HighPass(90f)
        private var env = FloatArray(8)
        private var gain = FloatArray(8) { 1f }
        private var attack = 0f
        private var release = 0f

        override fun onFormat() {
            hp.setup(sampleRate)
            attack = 1f - kotlin.math.exp(-1f / (0.005f * sampleRate))
            release = 1f - kotlin.math.exp(-1f / (0.150f * sampleRate))
            clearState()
        }

        override fun clearState() {
            env = FloatArray(8); gain = FloatArray(8) { 1f }
        }

        override fun process(x: Float, ch: Int): Float {
            val y = hp.run(x, ch)
            val a = abs(y)
            env[ch] += (if (a > env[ch]) attack else release) * (a - env[ch])
            // Below ~-42 dBFS counts as noise: fade to 25 %, smoothly.
            val target = if (env[ch] < 0.008f) 0.25f else 1f
            gain[ch] += 0.002f * (target - gain[ch])
            return y * gain[ch]
        }
    }

    /** Ring modulation: metallic "robot" voice. */
    class Robot : SampleProcessor() {
        override fun process(x: Float, ch: Int): Float {
            val carrier = sin(2.0 * PI * 55.0 * frame / sampleRate).toFloat()
            return 0.85f * x * carrier + 0.15f * x
        }
    }

    /** 260 ms feedback echo. */
    class Echo : SampleProcessor() {
        private var line = Array(1) { FloatArray(1) }
        private var pos = 0

        override fun onFormat() {
            line = Array(channels) { FloatArray((0.26f * sampleRate).toInt().coerceAtLeast(1)) }
            pos = 0
        }

        override fun clearState() {
            line.forEach { it.fill(0f) }
        }

        override fun process(x: Float, ch: Int): Float {
            val buf = line[ch]
            val delayed = buf[pos]
            buf[pos] = x + delayed * 0.4f
            if (ch == channels - 1) pos = (pos + 1) % buf.size
            return x + delayed * 0.5f
        }
    }

    /** Band-limited, slightly distorted voice (telephone / megaphone). */
    class BandVoice(lowCut: Float, highCut: Float, private val drive: Float) : SampleProcessor() {
        private val hp1 = HighPass(lowCut)
        private val hp2 = HighPass(lowCut)
        private val lp1 = LowPass(highCut)
        private val lp2 = LowPass(highCut)

        override fun onFormat() {
            hp1.setup(sampleRate); hp2.setup(sampleRate); lp1.setup(sampleRate); lp2.setup(sampleRate)
        }

        override fun process(x: Float, ch: Int): Float {
            val band = lp2.run(lp1.run(hp2.run(hp1.run(x, ch), ch), ch), ch)
            return tanh(band * drive) / tanh(drive) * 0.9f
        }
    }

    /** Fade in / out over the item's own length (ms of the trimmed item). */
    class Fades(private val fadeInMs: Long, private val fadeOutMs: Long, private val lengthMs: Long, private val sourceStartMs: Long) : SampleProcessor() {
        // Positions may count from the file start or from the trim start, depending on the
        // pipeline: decide on the first sample after each seek.
        private var baseMs = -1L

        override fun clearState() {
            baseMs = -1
        }

        override fun process(x: Float, ch: Int): Float {
            val pos = frame * 1000L / sampleRate
            if (baseMs < 0) baseMs = if (sourceStartMs > 0 && pos >= sourceStartMs - 100) sourceStartMs else 0
            val t = pos - baseMs
            var g = 1f
            if (fadeInMs > 0 && t < fadeInMs) g = (t.toFloat() / fadeInMs).coerceIn(0f, 1f)
            if (fadeOutMs > 0 && t > lengthMs - fadeOutMs) g = minOf(g, ((lengthMs - t).toFloat() / fadeOutMs).coerceIn(0f, 1f))
            return x * g
        }
    }
}
