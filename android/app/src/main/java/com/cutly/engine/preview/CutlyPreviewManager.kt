package com.cutly.engine.preview

import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManagerDelegate
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.viewmanagers.CutlyPreviewManagerDelegate
import com.facebook.react.viewmanagers.CutlyPreviewManagerInterface

/** Fabric view manager for <CutlyPreview>. Spec: src/engine/native/CutlyPreviewNativeComponent.ts */
@ReactModule(name = CutlyPreviewManager.NAME)
class CutlyPreviewManager :
    SimpleViewManager<CutlyPreviewView>(), CutlyPreviewManagerInterface<CutlyPreviewView> {

    companion object {
        const val NAME = "CutlyPreview"
    }

    private val delegate = CutlyPreviewManagerDelegate<CutlyPreviewView, CutlyPreviewManager>(this)

    override fun getDelegate(): ViewManagerDelegate<CutlyPreviewView> = delegate

    override fun getName() = NAME

    override fun createViewInstance(context: ThemedReactContext) = CutlyPreviewView(context)

    override fun onDropViewInstance(view: CutlyPreviewView) {
        view.release() // Editor closed: free the decoders / GL right away
        super.onDropViewInstance(view)
    }

    @ReactProp(name = "projectJson")
    override fun setProjectJson(view: CutlyPreviewView, value: String?) = view.setProject(value)

    override fun play(view: CutlyPreviewView) = view.play()
    override fun pause(view: CutlyPreviewView) = view.pause()
    override fun seekTo(view: CutlyPreviewView, positionMs: Int) = view.seekTo(positionMs.toLong())
    override fun setScrubbing(view: CutlyPreviewView, enabled: Boolean) = view.setScrubbing(enabled)

    override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> = mapOf(
        "topPosition" to mapOf("registrationName" to "onPosition"),
        "topEnded" to mapOf("registrationName" to "onEnded"),
        "topPreviewError" to mapOf("registrationName" to "onPreviewError"),
    )
}
