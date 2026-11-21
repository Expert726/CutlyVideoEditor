package com.cutly.engine.anim

import android.util.Log

/**
 * Turns a frame's presentation time into "ms inside this clip".
 * Media3 gives per-item effects timestamps on the project timeline (Transformer adds each item's
 * start offset; CompositionPlayer does the same), so local = pts - clip start on the timeline.
 * The effect must run after SpeedChangeEffect so the times are output (sped-up) times.
 */
class AnimClock(private val clipStartUs: Long, val clipDurationMs: Long, private val label: String) {
    private var logged = false

    fun localMs(presentationTimeUs: Long): Long {
        val local = (presentationTimeUs - clipStartUs) / 1000
        if (!logged) {
            logged = true
            // If animations look shifted on a device, this line shows the timestamp base it got.
            Log.d("Cutly", "anim[$label]: first pts=${presentationTimeUs}us clipStart=${clipStartUs}us local=${local}ms dur=${clipDurationMs}ms")
        }
        return local.coerceIn(0, clipDurationMs)
    }
}
