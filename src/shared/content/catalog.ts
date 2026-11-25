import music from './music.json';
import stickers from './stickers.json';

// Content catalogs (stubbed with local JSON for now; same shape can later come from Firebase).

export interface MusicTrack {
  id: string;
  title: string;
  artist?: string;
  category: string;
  durationMs: number;
  /** https URL, downloaded + cached on first use. */
  url: string;
  sizeBytes?: number;
}
export interface MusicCatalog {
  categories: { id: string; name: string }[];
  tracks: MusicTrack[];
}

export interface StickerItemDef {
  id: string;
  /** asset:///stickers/... (bundled) or https URL (downloadable pack). */
  src: string;
  animated?: boolean;
}
export interface StickerPack {
  id: string;
  name: string;
  builtIn?: boolean;
  /** Downloadable packs: total size for the Download button. */
  sizeBytes?: number;
  items: StickerItemDef[];
}

export const musicCatalog = music as MusicCatalog;
export const stickerPacks = (stickers as { packs: StickerPack[] }).packs;

