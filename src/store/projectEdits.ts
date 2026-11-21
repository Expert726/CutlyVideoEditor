// Pure project edits (no state): easy to test, used by the store.
import { clipLengthMs, type Clip, type Project } from '../types/project';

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
  const right: Clip = { ...c, id: newId(), startMs: cutSource };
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
