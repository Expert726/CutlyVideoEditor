import { launchImageLibrary } from 'react-native-image-picker';
import type { Clip } from '@core/project/types';

const IMAGE_DEFAULT_MS = 3000;

/** System photo picker (videos + photos). Returns new clips, or [] if cancelled. */
export async function pickMedia(): Promise<Omit<Clip, 'id'>[]> {
  const res = await launchImageLibrary({ mediaType: 'mixed', selectionLimit: 0, videoQuality: 'high' });
  if (res.didCancel || !res.assets?.length) return [];
  return res.assets
    .filter((a) => a.uri)
    .map((a) => {
      const isVideo = (a.type ?? '').startsWith('video');
      const dur = isVideo ? Math.round((a.duration ?? 0) * 1000) : IMAGE_DEFAULT_MS;
      const sourceAspectRatio = a.width && a.height ? a.width / a.height : undefined;
      return { kind: isVideo ? 'video' : 'image', uri: a.uri!, startMs: 0, endMs: dur, sourceDurationMs: dur, sourceAspectRatio };
    });
}

/** Pick one still image for an overlay layer. Video overlays are deliberately excluded because
 * the current overlay renderer is bitmap-based (and therefore preview/export stay identical). */
export async function pickOverlayImage(): Promise<string | null> {
  const res = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
  if (res.didCancel || !res.assets?.[0]?.uri) return null;
  return res.assets[0].uri;
}
