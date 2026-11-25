import { checkMedia, getSetting, setSetting } from '@core/engine/VideoEngine';
import { CameraRoll } from '@react-native-camera-roll/camera-roll';
import { PermissionsAndroid, Platform } from 'react-native';

export interface ExportedVideo { uri: string; name: string; createdAt: number; durationMs: number; height: number; fps: number; ratio: string }
const KEY = 'exports.library';
export const EXPORT_ALBUM = 'Cutly';
export async function listExports(): Promise<ExportedVideo[]> {
  try {
    const data = JSON.parse((await getSetting(KEY)) ?? '[]');
    return Array.isArray(data) ? data.filter(x => typeof x?.uri === 'string' && typeof x?.createdAt === 'number') : [];
  } catch { return []; }
}
export async function recordExport(video: ExportedVideo) {
  const items = await listExports();
  await setSetting(KEY, JSON.stringify([video, ...items.filter(x => x.uri !== video.uri)]));
}

export async function loadGalleryExports(): Promise<ExportedVideo[]> {
  const recorded = await listExports();
  const accessibleRecorded = async () => {
    const missing = new Set(await checkMedia(recorded.map(item => item.uri)));
    return recorded.filter(item => !missing.has(item.uri));
  };
  if (Platform.OS === 'android') {
    const permission = Number(Platform.Version) >= 33 ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_VIDEO : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE;
    if (await PermissionsAndroid.request(permission) !== PermissionsAndroid.RESULTS.GRANTED) {
      const accessible = await accessibleRecorded();
      if (accessible.length) return accessible.sort((a, b) => b.createdAt - a.createdAt);
      throw new Error('Allow video access in your phone settings to view the Cutly album.');
    }
  }
  const byUri = new Map(recorded.map(item => [item.uri, item]));
  const found = new Map<string, ExportedVideo>();
  try {
    let after: string | undefined;
    do {
      const page = await CameraRoll.getPhotos({ first: 100, after, groupName: EXPORT_ALBUM, assetType: 'Videos', include: ['filename', 'playableDuration', 'imageSize'] });
      for (const { node } of page.edges) {
        const existing = byUri.get(node.image.uri);
        const width = node.image.width;
        const height = node.image.height;
        found.set(node.image.uri, existing ?? { uri: node.image.uri, name: node.image.filename || 'Cutly video', createdAt: node.timestamp * 1000, durationMs: Math.round(node.image.playableDuration * 1000), height: Math.min(width, height), fps: 0, ratio: width > height ? '16:9' : '9:16' });
      }
      after = page.page_info.has_next_page ? page.page_info.end_cursor : undefined;
    } while (after);
  } catch (error) {
    const accessible = await accessibleRecorded();
    if (accessible.length) return accessible.sort((a, b) => b.createdAt - a.createdAt);
    throw error;
  }
  for (const item of await accessibleRecorded()) {
    if (!found.has(item.uri)) found.set(item.uri, item);
  }
  return [...found.values()].sort((a, b) => b.createdAt - a.createdAt);
}
