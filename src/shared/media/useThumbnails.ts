import { useEffect, useState } from 'react';
import { PixelRatio } from 'react-native';
import { getThumbnails } from '@core/engine/VideoEngine';
/** Thumbnail height in px (the timeline clip row uses the same height). */
export const THUMB_H = 52;

// In-memory list per source; the JPG files themselves are cached natively (<cache>/thumbs).
const memo = new Map<string, string[]>();

/** One thumbnail per second of the source (1..30). Photos: a single image. */
export function thumbCountFor(kind: 'video' | 'image', sourceMs: number): number {
  return kind === 'image' ? 1 : Math.max(1, Math.min(30, Math.ceil(sourceMs / 1000)));
}

/** Thumbnails covering the WHOLE source, so trimming never needs new ones. */
export function useThumbnails(uri: string, kind: 'video' | 'image', sourceMs: number): string[] {
  const count = thumbCountFor(kind, sourceMs);
  const key = `${uri}|${count}`;
  const [paths, setPaths] = useState<string[]>(() => memo.get(key) ?? []);

  useEffect(() => {
    if (!uri) return;
    const hit = memo.get(key);
    if (hit) {
      setPaths(hit);
      return;
    }
    let alive = true;
    const heightPx = PixelRatio.getPixelSizeForLayoutSize(THUMB_H);
    getThumbnails(uri, 0, Math.max(1, sourceMs), count, heightPx)
      .then((p) => {
        memo.set(key, p);
        if (alive) setPaths(p);
      })
      .catch((e) => console.warn('[thumbs]', e?.message ?? e));
    return () => {
      alive = false;
    };
  }, [key, uri, sourceMs, count]);

  return paths;
}
