// Pure project edits (no state): easy to test, used by the store.
import { clipLengthMs, overlayLengthMs, type Clip, type Project } from './types';

export const MIN_CLIP_MS = 500;
export const MIN_TEXT_MS = 500;

/** Timeline start of every clip (ms). */
export function clipOffsets(clips: Clip[]): number[] {
  const out: number[] = [];
  let t = 0;
  for (const c of clips) {
    out.push(t);
    t += clipLengthMs(c);
  }
  return out;
}

/** Splits the clip under `atMs` (timeline time) into two. Returns null if too close to an edge. */
export function splitAt(p: Project, atMs: number, newId: () => string): { project: Project; leftId: string; rightId: string } | null {
  const clips = p.tracks.video;
  const offsets = clipOffsets(clips);
  const i = clips.findIndex((c, k) => atMs > offsets[k] && atMs < offsets[k] + clipLengthMs(c));
  if (i < 0) return null;
  const c = clips[i];
  const local = atMs - offsets[i]; // ms into the clip on the timeline
  if (local < 100 || clipLengthMs(c) - local < 100) return null;
  const cutSource = Math.round(c.startMs + local * (c.speed ?? 1));
  const left: Clip = { ...c, endMs: cutSource };
  const right: Clip = { ...c, id: newId(), startMs: cutSource, transition: undefined }; // a split is a plain cut
  const video = [...clips.slice(0, i), left, right, ...clips.slice(i + 1)];
  return { project: { ...p, tracks: { ...p.tracks, video } }, leftId: left.id, rightId: right.id };
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list;
  const next = list.slice();
  const [it] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, it);
  return next;
}

/** Clamp a trim so the clip is >= MIN_CLIP_MS and inside the source. Images have no source limit. */
export function clampTrim(c: Clip, startMs: number, endMs: number): { startMs: number; endMs: number } {
  if (c.kind === 'image') {
    // Photos: either handle just changes how long the photo is shown.
    return { startMs: 0, endMs: Math.max(MIN_CLIP_MS, Math.round(endMs - startMs)) };
  }
  const maxEnd = c.sourceDurationMs || Number.MAX_SAFE_INTEGER;
  let s = Math.max(0, Math.round(startMs));
  let e = Math.min(maxEnd, Math.round(endMs));
  if (e - s < MIN_CLIP_MS) {
    if (startMs !== c.startMs) s = e - MIN_CLIP_MS; // left handle moved
    else e = s + MIN_CLIP_MS; // right handle moved
  }
  return { startMs: Math.max(0, s), endMs: Math.min(maxEnd, e) };
}

/** A text, sticker or video overlay: anything that sits on a layer row above the main video. */
export type LayerKind = 'text' | 'sticker' | 'overlay';

/** Start/end on the timeline of every layered item, with its kind. */
export function layeredItems(p: Project): { kind: LayerKind; id: string; startMs: number; endMs: number; layer?: number }[] {
  return [
    ...p.tracks.text.map((t) => ({ kind: 'text' as const, id: t.id, startMs: t.startMs, endMs: t.endMs, layer: t.layer })),
    ...p.tracks.stickers.map((s) => ({ kind: 'sticker' as const, id: s.id, startMs: s.startMs, endMs: s.endMs, layer: s.layer })),
    ...(p.tracks.overlays ?? []).map((o) => ({ kind: 'overlay' as const, id: o.id, startMs: o.startMs, endMs: o.startMs + overlayLengthMs(o), layer: o.layer })),
  ];
}

/**
 * Gives every layered item a row where it overlaps nothing (CapCut-style): an item keeps its
 * layer unless that row is taken at its time, then it moves up to the next free row. Items with
 * no layer yet (old projects, new items) take the lowest free row. Returns `p` unchanged when
 * nothing moves.
 */
export function normalizeLayers(p: Project): Project {
  const items = layeredItems(p);
  if (items.length === 0) return p;
  // Placed items first (in their row order, then time), new ones last.
  const order = items.slice().sort((a, b) => (a.layer ?? 1e9) - (b.layer ?? 1e9) || a.startMs - b.startMs);
  const rows: { startMs: number; endMs: number }[][] = [];
  const result = new Map<string, number>();
  const fits = (row: number, it: { startMs: number; endMs: number }) =>
    !(rows[row] ?? []).some((o) => it.startMs < o.endMs && o.startMs < it.endMs);
  for (const it of order) {
    let row = it.layer ?? 0;
    while (!fits(row, it)) row++;
    (rows[row] ??= []).push(it);
    result.set(`${it.kind}:${it.id}`, row);
  }
  // Drop empty rows between used ones so the stack stays compact.
  const used = [...new Set(result.values())].sort((a, b) => a - b);
  const compact = new Map(used.map((r, i) => [r, i]));
  let changed = false;
  const fix = <T extends { id: string; layer?: number }>(kind: LayerKind, list: T[]): T[] =>
    list.map((x) => {
      const layer = compact.get(result.get(`${kind}:${x.id}`)!)!;
      if (layer === x.layer) return x;
      changed = true;
      return { ...x, layer };
    });
  const text = fix('text', p.tracks.text);
  const stickers = fix('sticker', p.tracks.stickers);
  const overlays = p.tracks.overlays ? fix('overlay', p.tracks.overlays) : undefined;
  if (!changed) return p;
  return { ...p, tracks: { ...p.tracks, text, stickers, ...(overlays ? { overlays } : {}) } };
}

/**
 * Brings an older project up to the current format (run whenever a project / draft is opened).
 * v1 → v2: filter ids renamed (mono→bw, sepia→film, vintage→fade) and Adjust values moved to -1..1
 * (contrast / saturation were 0..2 with 1 = neutral).
 */
export function migrateProject(p: Project): Project {
  if (p.version === 2) return p;
  const ids: Record<string, string> = { mono: 'bw', sepia: 'film', vintage: 'fade' };
  const video = p.tracks.video.map((c) => {
    const old = c as Clip & { effect?: string };
    const effect = old.effect ? (ids[old.effect] ?? old.effect) : undefined;
    const adjust = c.adjust
      ? {
          ...c.adjust,
          ...(c.adjust.contrast != null ? { contrast: c.adjust.contrast - 1 } : {}),
          ...(c.adjust.saturation != null ? { saturation: c.adjust.saturation - 1 } : {}),
        }
      : undefined;
    return { ...c, effect: effect as Clip['effect'], adjust };
  });
  return { ...p, version: 2, tracks: { ...p.tracks, video } };
}
