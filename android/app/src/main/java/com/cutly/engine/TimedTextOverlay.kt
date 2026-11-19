package com.cutly.engine

import android.text.Spannable
import android.text.SpannableString
import android.text.style.AbsoluteSizeSpan
import android.text.style.ForegroundColorSpan
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.StaticOverlaySettings
import androidx.media3.effect.TextOverlay

/**
 * Text that is visible only between startUs and endUs on the output timeline.
 * x, y are -1..1 (0,0 = center, y = 1 is top) — same as the project JSON.
 */
@OptIn(UnstableApi::class)
class TimedTextOverlay(
    private val text: String,
    private val startUs: Long,
    private val endUs: Long,
    private val sizePx: Int,
    private val color: Int,
    private val x: Float,
    private val y: Float,
) : TextOverlay() {

    private val visible = styled(text)
    private val hidden = styled(" ") // never return empty text: the bitmap would be 0 px wide

    private val settings = StaticOverlaySettings.Builder()
        .setBackgroundFrameAnchor(x, y)
        .build()

    override fun getText(presentationTimeUs: Long): SpannableString =
        if (presentationTimeUs in startUs..endUs) visible else hidden

    override fun getOverlaySettings(presentationTimeUs: Long) = settings

    private fun styled(s: String) = SpannableString(s).apply {
        setSpan(AbsoluteSizeSpan(sizePx), 0, length, Spannable.SPAN_INCLUSIVE_INCLUSIVE)
        setSpan(ForegroundColorSpan(color), 0, length, Spannable.SPAN_INCLUSIVE_INCLUSIVE)
    }
}
