package com.cutly.engine.preview

import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.events.Event

/** Event sent from CutlyPreviewView to JS (topPosition -> onPosition, etc.). */
class PreviewEvent(
    surfaceId: Int,
    viewTag: Int,
    private val name: String,
    private val payload: WritableMap,
) : Event<PreviewEvent>(surfaceId, viewTag) {
    override fun getEventName() = name
    override fun getEventData(): WritableMap = payload
    override fun canCoalesce() = false
}
