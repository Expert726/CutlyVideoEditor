import { NativeEventEmitter, NativeModules } from 'react-native';
import type { Project } from '../types/project';

/**
 * Native bridge (android/app/src/main/java/com/cutly/engine/VideoEngineModule.kt).
 *
 * export(projectJson) -> Promise<path of the .mp4 in app cache>
 *   Rejects with error.code = FILE_MISSING | NO_SPACE | CODEC_UNSUPPORTED | LOW_MEMORY |
 *   EXPORT_FAILED | EXPORT_SETUP | BUSY | CANCELLED, and error.userInfo.clipIndex when known.
 *   Use friendlyError() from ./exportErrors to show it to the user.
 *   The previous export file is deleted when a new export starts (it is already in the gallery).
 *   Measurements are written to logcat: `adb logcat -s Cutly`.
 * cancel()
 * getThumbnails(uri, startMs, endMs, count, heightPx) -> Promise<file:// paths>
 *   `count` small JPGs evenly spread over [startMs, endMs] of the source (photos: the same image).
 *   Made with MediaMetadataRetriever off the main thread, cached in <cache>/thumbs by uri+time+height.
 * importBackgroundImage(uri) -> Promise<file:// uri>
 *   Copies a picked photo (<= 2048 px JPEG) into <files>/backgrounds so Clip.background keeps
 *   working after the picker's temporary permission ends. Same photo -> same file.
 * Event "VideoEngineProgress" { progress: 0..100 }
 *
 * Native view <CutlyPreview> (Fabric, codegen spec in ./native/CutlyPreviewNativeComponent.ts,
 * Kotlin in engine/preview/). Use the wrapper ./CutlyPreview.tsx:
 *   prop projectJson · commands play / pause / seekTo(ms) / setScrubbing(on)
 *   events onPosition { positionMs, durationMs, playing } (~100 ms while playing, after seeks),
 *   onEnded, onPreviewError { message }. The player is released when the view unmounts.
 */
const { VideoEngine } = NativeModules as {
  VideoEngine: {
    export(projectJson: string): Promise<string>;
    cancel(): void;
    getThumbnails(uri: string, startMs: number, endMs: number, count: number, heightPx: number): Promise<string[]>;
    importBackgroundImage(uri: string): Promise<string>;
  };
};

if (!VideoEngine) {
  throw new Error('VideoEngine native module not found. Did you add VideoEnginePackage() in MainApplication.kt and rebuild?');
}

const emitter = new NativeEventEmitter(NativeModules.VideoEngine);

/** Renders the project to an .mp4 in the app cache. Returns the file path. */
export async function exportProject(project: Project, onProgress?: (percent: number) => void): Promise<string> {
  const sub = emitter.addListener('VideoEngineProgress', (e: { progress: number }) => onProgress?.(e.progress));
  try {
    return await VideoEngine.export(JSON.stringify(project));
  } finally {
    sub.remove();
  }
}

export const cancelExport = () => VideoEngine.cancel();

export const getThumbnails = (uri: string, startMs: number, endMs: number, count: number, heightPx: number) =>
  VideoEngine.getThumbnails(uri, startMs, endMs, count, heightPx);

export const importBackgroundImage = (uri: string) => VideoEngine.importBackgroundImage(uri);
