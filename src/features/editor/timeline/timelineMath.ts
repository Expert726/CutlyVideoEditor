import { THUMB_H } from '@shared/media/useThumbnails';
// Timeline constants + small pure helpers. Zoom is "px per ms" (a Reanimated shared value).

export const ZOOM_DEFAULT = 0.06; // 60 px per second
export const ZOOM_MIN = 0.004; // ~4 px per second: a 10 min video fits in ~2400 px
export const ZOOM_MAX = 0.6; // 600 px per second

export const RULER_H = 22;
export const CLIP_H = THUMB_H;
export const LANE_H = 34;
export const HANDLE_W = 16;
export const THUMB_W = 36;

const TICK_STEPS_MS = [100, 250, 500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000, 300000];
const MIN_TICK_PX = 64;
const MAX_TICKS = 400;

/** Smallest "nice" tick interval that keeps labels >= MIN_TICK_PX apart. */
export function tickIntervalMs(pxPerMs: number, totalMs: number): number {
  'worklet';
  for (const step of TICK_STEPS_MS) {
    if (step * pxPerMs >= MIN_TICK_PX && totalMs / step <= MAX_TICKS) return step;
  }
  return TICK_STEPS_MS[TICK_STEPS_MS.length - 1];
}

/** Ruler label: "0.5s" under one second steps, "1:05" otherwise. */
export function formatTick(ms: number, stepMs: number): string {
  if (stepMs < 1000) return `${(ms / 1000).toFixed(stepMs < 500 ? 2 : 1).replace(/\.?0+$/, '')}s`;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function clamp(v: number, lo: number, hi: number): number {
  'worklet';
  return Math.min(hi, Math.max(lo, v));
}
