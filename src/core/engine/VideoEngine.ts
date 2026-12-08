import { NativeEventEmitter, NativeModules } from 'react-native';
import type { Project } from '@core/project/types';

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
 * analyzeMedia(uri, isVideo) -> Promise<MediaStats>
 *   Magic filter: brightness / contrast / saturation (0..1), warmth (-1..1) and the share of sky,
 *   greenery and skin pixels, measured on one ~160 px frame (videos: the middle). Offline, ~50 ms.
 * pickAudio() -> Promise<{ uri, name, durationMs } | null>
 *   Android's file picker for sound files; the file is copied into <files>/audio. null = cancelled.
 * reverseClip(uri, startMs, endMs) -> Promise<{ uri, durationMs, aspect }>
 *   Writes that part of the video backwards to a new silent MP4 in <files>/reversed (≤720p).
 *   Emits "VideoEngineReverseProgress" { progress: 0..100 }. cancelReverse() stops it (rejects CANCELLED).
 * grabFrame(uri, sourceMs) -> Promise<{ uri, aspect }>
 *   Saves one video frame as a JPEG in <files>/frames (Freeze tool).
 * saveDraft(projectJson) / loadDraft(id) -> projectJson / deleteDraft(id) / listDrafts() -> DraftSummary[]
 *   Drafts = one JSON file per project in <files>/drafts (atomic write). Newest first.
 * startVoiceover() / stopVoiceover() -> { uri, durationMs } | null / cancelVoiceover()
 *   Microphone take (AAC) into <files>/voiceover. Needs RECORD_AUDIO (asked in JS first).
 * playAudioPreview(uri) / stopAudioPreview(): hear a track before using it; emits "VideoEnginePreviewAudioEnded".
 * downloadFile(url, folder) -> file:// uri, cached by URL in <files>/downloads/<folder>; also copies
 *   local content:// / file:// files as-is (My stickers keep PNG transparency). listDownloads(folder) -> uris.
 *   emits "VideoEngineDownloadProgress" { url, progress } (-1 = unknown size). cancelDownload().
 * exportIgnoringSpace(projectJson): export without the free-storage check ("Export anyway").
 * getEncoderCaps() -> { maxShortSide }: largest export short side the H.264 encoder can do (2160 = 4K).
 * getStorageInfo(projectJson) -> { freeBytes, cacheBytes, estimatedBytes } · clearCache() -> bytes freed
 *   (thumbnails, temp files, cached downloads; never drafts or the user's own files).
 * checkMedia(uris) -> uris that can't be opened any more (missing media when a draft opens).
 * getSetting(key) -> string | null · setSetting(key, value): small settings file (e.g. drafts sort).
 * Templates: buildTemplatePackage(recipeJson, filesJson, previewPath, coverPath, name) -> zip path
 *   (<files>/template-builds); unzipTemplate(zipUri, destDir) -> destDir (under <files>/templates);
 *   readTemplateRecipe(dir) -> recipe.json text; deleteFolder(path) (inside <files>); getFilesDir() -> path;
 *   shareFile(path) = Android share sheet.
 * importBackgroundImage(uri) -> Promise<file:// uri>
 *   Copies a picked photo (<= 2048 px JPEG) into <files>/backgrounds so Clip.background keeps
 *   working after the picker's temporary permission ends. Same photo -> same file.
 * removeBackground(photoUri, backgroundUri) -> Promise<file:// uri>
 *   Cuts the person out of a photo (MediaPipe selfie segmenter, bundled model, offline) and places them
 *   on the background picture: an opaque 1080x1920 JPEG used as a normal image clip. Same inputs -> same file.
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
    removeBackground(photoUri: string, backgroundUri: string): Promise<string>;
    analyzeMedia(uri: string, isVideo: boolean): Promise<MediaStats>;
    pickAudio(): Promise<PickedAudio | null>;
    startVoiceover(): Promise<void>;
    stopVoiceover(): Promise<{ uri: string; durationMs: number } | null>;
    cancelVoiceover(): void;
    playAudioPreview(uri: string): Promise<void>;
    stopAudioPreview(): void;
    downloadFile(url: string, folder: string): Promise<string>;
    cancelDownload(): void;
    listDownloads(folder: string): Promise<string[]>;
    saveDraft(projectJson: string): Promise<void>;
    buildTemplatePackage(recipeJson: string, filesJson: string, previewPath: string, coverPath: string, name: string): Promise<string>;
    unzipTemplate(zipUri: string, destDir: string): Promise<string>;
    deleteFolder(path: string): Promise<void>;
    readTemplateRecipe(dir: string): Promise<string>;
    getFilesDir(): Promise<string>;
    shareFile(path: string): Promise<void>;
    exportIgnoringSpace(projectJson: string): Promise<string>;
    getEncoderCaps(): Promise<{ maxShortSide: number }>;
    getStorageInfo(projectJson: string): Promise<{ freeBytes: number; cacheBytes: number; estimatedBytes: number }>;
    clearCache(): Promise<number>;
    checkMedia(uris: string[]): Promise<string[]>;
    getSetting(key: string): Promise<string | null>;
    setSetting(key: string, value: string): Promise<void>;
    listDrafts(): Promise<DraftSummary[]>;
    loadDraft(id: string): Promise<string>;
    deleteDraft(id: string): Promise<void>;
    reverseClip(uri: string, startMs: number, endMs: number): Promise<{ uri: string; durationMs: number; aspect: number }>;
    cancelReverse(): void;
    grabFrame(uri: string, sourceMs: number): Promise<{ uri: string; aspect: number }>;
  };
};

if (!VideoEngine) {
  throw new Error('VideoEngine native module not found. Did you add VideoEnginePackage() in MainApplication.kt and rebuild?');
}

const emitter = new NativeEventEmitter(NativeModules.VideoEngine);

/** Renders the project to an .mp4 in the app cache. Returns the file path. */
/** `ignoreSpace`: skip the free-storage check (user tapped "Export anyway"). */
export async function exportProject(project: Project, onProgress?: (percent: number) => void, ignoreSpace = false): Promise<string> {
  const sub = emitter.addListener('VideoEngineProgress', (e: { progress: number }) => onProgress?.(e.progress));
  try {
    const json = JSON.stringify(project);
    return await (ignoreSpace ? native('exportIgnoringSpace')(json) : VideoEngine.export(json));
  } finally {
    sub.remove();
  }
}

export const cancelExport = () => VideoEngine.cancel();

export const getThumbnails = (uri: string, startMs: number, endMs: number, count: number, heightPx: number) =>
  VideoEngine.getThumbnails(uri, startMs, endMs, count, heightPx);

export const importBackgroundImage = (uri: string) => VideoEngine.importBackgroundImage(uri);
export const removeBackground = (photoUri: string, backgroundUri: string) => VideoEngine.removeBackground(photoUri, backgroundUri);

export interface PickedAudio {
  uri: string;
  name: string;
  durationMs: number;
}
export const pickAudio = () => VideoEngine.pickAudio();
export const grabFrame = (uri: string, sourceMs: number) => VideoEngine.grabFrame(uri, sourceMs);

/** Reverse a clip's trimmed part into a new file; `onProgress` gets 0..100. */
export async function reverseClip(uri: string, startMs: number, endMs: number, onProgress?: (p: number) => void) {
  const sub = emitter.addListener('VideoEngineReverseProgress', (e: { progress: number }) => onProgress?.(e.progress));
  try {
    return await VideoEngine.reverseClip(uri, startMs, endMs);
  } finally {
    sub.remove();
  }
}
export const cancelReverse = () => VideoEngine.cancelReverse();

/** One saved project, as listed on Home. */
export interface DraftSummary {
  id: string;
  name: string;
  updatedAt: number;
  durationMs: number;
  ratio: string;
  clipCount: number;
  /** Cover frame: media file + time inside it (null when the draft has no clips). */
  coverUri: string | null;
  coverKind: 'video' | 'image' | null;
  coverSourceMs: number;
  coverSourceDurationMs: number;
}
/**
 * Native methods added after an install are missing until the app is rebuilt (`npm run android`);
 * a JS reload alone can't add them. Reject instead of throwing so screens never crash on it.
 */
function native<K extends keyof typeof VideoEngine>(name: K): (typeof VideoEngine)[K] {
  const fn = VideoEngine?.[name];
  if (typeof fn === 'function') return fn;
  return ((..._args: unknown[]) =>
    Promise.reject(Object.assign(new Error(`VideoEngine.${String(name)} is missing — rebuild the app (npm run android)`), { code: 'NATIVE_MISSING' }))) as never;
}
export interface MediaStats { brightness: number; contrast: number; saturation: number; warmth: number; sky: number; green: number; skin: number }
export const analyzeMedia = (uri: string, isVideo: boolean) => native('analyzeMedia')(uri, isVideo);
export const saveDraftJson = (json: string) => native('saveDraft')(json);
export const listDrafts = () => native('listDrafts')();
export const loadDraftJson = (id: string) => native('loadDraft')(id);
export const deleteDraft = (id: string) => native('deleteDraft')(id);

export const startVoiceover = () => VideoEngine.startVoiceover();
export const stopVoiceover = () => VideoEngine.stopVoiceover();
export const cancelVoiceover = () => VideoEngine.cancelVoiceover();
export const stopAudioPreview = () => VideoEngine.stopAudioPreview();
/** Plays a preview; `onEnded` fires when it finishes by itself. Returns an unsubscribe. */
export function playAudioPreview(uri: string, onEnded: () => void) {
  const sub = emitter.addListener('VideoEnginePreviewAudioEnded', () => {
    sub.remove();
    onEnded();
  });
  VideoEngine.playAudioPreview(uri).catch(() => {
    sub.remove();
    onEnded();
  });
  return () => sub.remove();
}
/** Download (cached) with progress 0..100 (-1 = unknown size). */
export async function downloadFile(url: string, folder: string, onProgress?: (p: number) => void) {
  const sub = emitter.addListener('VideoEngineDownloadProgress', (e: { url: string; progress: number }) => e.url === url && onProgress?.(e.progress));
  try {
    return await VideoEngine.downloadFile(url, folder);
  } finally {
    sub.remove();
  }
}
export const cancelDownload = () => VideoEngine.cancelDownload();
export const listDownloads = (folder: string) => VideoEngine.listDownloads(folder);

let encoderCaps: Promise<{ maxShortSide: number }> | null = null;
/** Cached for the app session (the phone's encoders don't change). */
export const getEncoderCaps = () => (encoderCaps ??= native('getEncoderCaps')().catch(() => ({ maxShortSide: 1080 })));
export const getStorageInfo = (project: Project) => native('getStorageInfo')(JSON.stringify(project));
export const clearCache = () => native('clearCache')();
export const checkMedia = (uris: string[]) => native('checkMedia')(uris);
export const getSetting = (key: string) => native('getSetting')(key).catch(() => null);
export const setSetting = (key: string, value: string) => native('setSetting')(key, value).catch(() => {});

export const buildTemplatePackage = (recipeJson: string, filesJson: string, previewPath: string, coverPath: string, name: string) =>
  native('buildTemplatePackage')(recipeJson, filesJson, previewPath, coverPath, name);
export const unzipTemplate = (zipUri: string, destDir: string) => native('unzipTemplate')(zipUri, destDir);
export const deleteFolder = (path: string) => native('deleteFolder')(path);
let filesDir: Promise<string> | null = null;
export const getFilesDir = () => (filesDir ??= native('getFilesDir')());
export const shareFile = (path: string) => native('shareFile')(path);
export const readTemplateRecipe = (dir: string) => native('readTemplateRecipe')(dir);
