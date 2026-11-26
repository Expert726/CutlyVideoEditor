import type { MediaStats } from '@core/engine/VideoEngine';
import type { ClipAdjust, ClipEffectId } from '@core/project/types';

// Magic filter looks: each is one of the engine's filters + Adjust values (no new project fields),
// so the result opens in the editor like any other clip. `rankLooks` orders them for a picture.

export interface Look {
  id: string;
  name: string;
  effect: ClipEffectId;
  /** Filter strength at 100 % on the strength slider. */
  strength: number;
  adjust: ClipAdjust;
  /** Chip colour hint (RN can't render the real filter on a thumbnail). */
  tint: string;
}

export const LOOKS: Look[] = [
  { id: 'bright', name: 'Bright & Clean', effect: 'natural', strength: 0.8, adjust: { brightness: 0.18, shadows: 0.2, contrast: 0.05 }, tint: 'rgba(255,255,255,0.22)' },
  { id: 'vivid', name: 'Vivid Pop', effect: 'vivid', strength: 0.8, adjust: { saturation: 0.2, contrast: 0.12 }, tint: 'rgba(255,80,160,0.22)' },
  { id: 'golden', name: 'Golden Hour', effect: 'golden', strength: 0.8, adjust: { warmth: 0.25, highlights: -0.1, vignette: 0.2 }, tint: 'rgba(255,170,40,0.3)' },
  { id: 'teal', name: 'Teal Sky', effect: 'cool', strength: 0.7, adjust: { saturation: 0.15, contrast: 0.1, warmth: -0.15 }, tint: 'rgba(30,190,210,0.28)' },
  { id: 'green', name: 'Fresh Green', effect: 'natural', strength: 0.9, adjust: { saturation: 0.2, warmth: -0.05, contrast: 0.08 }, tint: 'rgba(80,220,120,0.25)' },
  { id: 'softfilm', name: 'Soft Film', effect: 'film', strength: 0.7, adjust: { contrast: -0.05, highlights: -0.15, vignette: 0.15 }, tint: 'rgba(230,200,170,0.25)' },
  { id: 'portrait', name: 'Portrait Soft', effect: 'natural', strength: 0.8, adjust: { brightness: 0.08, contrast: -0.08, warmth: 0.08 }, tint: 'rgba(255,190,170,0.25)' },
  { id: 'warmglow', name: 'Warm Glow', effect: 'warm', strength: 0.8, adjust: { brightness: 0.06, highlights: -0.08 }, tint: 'rgba(255,140,80,0.25)' },
  { id: 'moody', name: 'Moody', effect: 'moody', strength: 0.8, adjust: { shadows: -0.1, vignette: 0.4 }, tint: 'rgba(30,40,70,0.4)' },
  { id: 'cinematic', name: 'Cinematic', effect: 'film', strength: 0.8, adjust: { contrast: 0.18, saturation: -0.08, vignette: 0.35 }, tint: 'rgba(20,90,100,0.32)' },
  { id: 'coolnight', name: 'Cool Night', effect: 'cool', strength: 0.8, adjust: { shadows: -0.12, saturation: -0.1, vignette: 0.3 }, tint: 'rgba(40,70,160,0.35)' },
  { id: 'punchy', name: 'Punchy', effect: 'vivid', strength: 0.6, adjust: { contrast: 0.22, sharpen: 0.3 }, tint: 'rgba(255,60,60,0.2)' },
  { id: 'dreamy', name: 'Dreamy', effect: 'fade', strength: 0.6, adjust: { brightness: 0.12, highlights: -0.2, saturation: -0.05 }, tint: 'rgba(220,200,255,0.3)' },
  { id: 'retro', name: 'Faded Retro', effect: 'fade', strength: 0.8, adjust: { warmth: 0.15 }, tint: 'rgba(200,160,110,0.3)' },
  { id: 'bw', name: 'B&W Classic', effect: 'bw', strength: 1, adjust: { contrast: 0.2 }, tint: 'rgba(128,128,128,0.55)' },
];

/** Looks ordered best-first for this picture (all of them, so the user can still try any). */
export function rankLooks(s: MediaStats | null): Look[] {
  if (!s) return LOOKS;
  const score: Record<string, number> = Object.fromEntries(LOOKS.map((l, i) => [l.id, -i * 0.01])); // stable default order
  const add = (id: string, v: number) => (score[id] += v);
  if (s.brightness < 0.38) { add('bright', 3); add('coolnight', 1.5); add('moody', 0.8); add('dreamy', -1); }
  if (s.brightness > 0.65) { add('moody', 1.5); add('cinematic', 1); add('dreamy', 1); add('bright', -1); }
  if (s.saturation < 0.22) { add('vivid', 3); add('punchy', 2); add('bw', 1); }
  if (s.saturation > 0.45) { add('softfilm', 1.5); add('retro', 1); add('cinematic', 1); add('vivid', -1); }
  if (s.contrast < 0.15) { add('punchy', 2); add('cinematic', 1); add('bw', 1); }
  if (s.contrast > 0.28) { add('dreamy', 1.5); add('softfilm', 1); }
  if (s.warmth > 0.06) { add('golden', 2); add('warmglow', 1); }
  if (s.warmth < -0.04) { add('teal', 1.5); add('warmglow', 1.5); }
  if (s.sky > 0.2) { add('teal', 3 * Math.min(1, s.sky / 0.4)); add('vivid', 1); }
  if (s.green > 0.2) { add('green', 3 * Math.min(1, s.green / 0.4)); add('golden', 1); }
  if (s.skin > 0.1) { add('portrait', 3); add('softfilm', 2); add('warmglow', 1.5); add('golden', 1); }
  return [...LOOKS].sort((a, b) => score[b.id] - score[a.id]);
}

/** Adjust values at a strength (0..1): the look fades in with the slider. */
export const scaledAdjust = (a: ClipAdjust, k: number): ClipAdjust =>
  Object.fromEntries(Object.entries(a).map(([key, v]) => [key, Math.round((v as number) * k * 100) / 100])) as ClipAdjust;
