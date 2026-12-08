import type { AudioItem, Clip, ClipAdjust, ClipAnimation, ClipEffectId, ClipFxId, ClipTransition, ComboId, FontId, Project, TextAnimation, TextItem, TextStyle, TransitionId } from '@core/project/types';
import { COMBO_IDS } from '@core/project/types';
import type { TemplateEntry } from '@core/templates/types';

// Choreographed built-in templates, written in the frame-based "scene" format
// (one scene = one user slot, usually one bar of music) and converted to the normal project JSON
// here. The stored format stays the project JSON (CLAUDE.md rule 1); this file is authoring only.
// Each scene: push / pan motion, a transition INTO it (shatter, glitch, whip …), an optional look
// effect (beat pulse, RGB split, VHS), a flash and its own caption. Music: generated beats
// (scripts/generate-template-beats.py), so the cuts land on the downbeats.

export interface Scene {
  /** 0-based user slot. */
  slot: number;
  startFrame: number;
  durationFrames: number;
  /** Push / pan from → to over the scene (pan = fraction of the frame). */
  scale?: [number, number];
  panX?: [number, number];
  panY?: [number, number];
  flashFrames?: number;
  caption?: string;
  /** 'zoom' = just the push; others are clip combos (orbit, shake, pulse …). */
  animation?: 'zoom' | ComboId;
  /** How this scene enters from the previous one. */
  transition?: TransitionId | 'none';
  transitionFrames?: number;
  shards?: number;
  gravity?: number;
  spin?: number;
  spread?: number;
  seed?: number;
  direction?: ClipTransition['direction'];
  color?: string;
  fx?: ClipFxId;
  fxIntensity?: number;
  /** Camera blur that follows this scene's motion speed (→ clip.cameraBlur). */
  motionBlur?: { enabled?: boolean; type: 'radial' | 'directional'; intensity: number };
}

export interface SceneSpec {
  version?: number;
  name: string;
  width?: number;
  height?: number;
  fps: number;
  durationFrames?: number;
  bpm?: number;
  /** Any value = use the bundled generated beat for this bpm (80 / 96 / 120). */
  audio?: string;
  scenes: Scene[];
}

type CaptionStyleId = 'impact' | 'neon' | 'elegant' | 'script' | 'urdu' | 'retro' | 'bold';

interface SceneTemplate {
  id: string;
  category: string;
  premium?: boolean;
  accent: string;
  ink: string;
  caption: CaptionStyleId;
  /** Caption height (-1 bottom … 1 top). */
  captionY?: number;
  sample: number[];
  /** Finished cover picture (already has the title on it); replaces the sample-photo cover + title overlay. */
  cover?: string;
  /** Picture used as the sample in every slot (preview) instead of the numbered sample photos. */
  slotImage?: string;
  /** Locked full-frame transparent PNG on top of the whole template (title, corner frame, timecode …); its text is not editable. */
  frame?: string;
  /** The cover is a finished picture with the frame already on it: previews play the cover alone (no second frame). */
  coverHasFrame?: boolean;
  /** Background the user's cut-out person is placed on (Fill screen: "Remove photo background"). */
  cutoutBg?: string;
  effect?: ClipEffectId;
  effectStrength?: number;
  adjust?: ClipAdjust;
  spec: SceneSpec;
}

/* ------------------------------------------------------------------ helpers */

const BEATS = [80, 96, 120];
const sampleUri = (n: number) => `asset:///template-samples/sample-${String(n).padStart(2, '0')}.jpg`;

type Step = Omit<Scene, 'slot' | 'startFrame' | 'durationFrames'> & { bars?: number };

/** Scenes that are whole bars long at [bpm] (1 bar = 4 beats), placed one after another. */
function bars(fps: number, bpm: number, steps: Step[]): Scene[] {
  const bar = (fps * 60 * 4) / bpm;
  let exact = 0; // exact position in frames, so half bars (e.g. 37.5 frames) never drift off the beat
  return steps.map(({ bars: n = 1, ...s }, slot) => {
    const startFrame = Math.round(exact);
    exact += bar * n;
    return { ...s, slot, startFrame, durationFrames: Math.round(exact) - startFrame };
  });
}
const RB = (intensity: number) => ({ type: 'radial' as const, intensity });
const DB = (intensity: number) => ({ type: 'directional' as const, intensity });
const IN: [number, number] = [1, 1.18];
const OUT: [number, number] = [1.18, 1];
const L: [number, number] = [-0.03, 0.03];
const R: [number, number] = [0.03, -0.03];

/* ------------------------------------------------------------------ templates */

const TEMPLATES: SceneTemplate[] = [
  {
    // From the "Neon City // 02" design JSON: 5 slots × 3 s at 120 bpm (1.5 bars each), cyberpunk grade,
    // glitch / white flash / zoom blur / cyan flash transitions, beat-pulse on the downbeats.
    id: 'scene-neon-city-02', category: 'nobg', accent: '#00F5FF', ink: '#101820', caption: 'neon', captionY: -0.53, sample: [9, 2, 12, 5, 8], cover: 'asset:///template-samples/nobg/neon-city/cover.jpg', slotImage: 'asset:///template-samples/nobg/neon-city/sample.jpg', frame: 'asset:///template-samples/nobg/neon-city/frame.png', coverHasFrame: true, cutoutBg: 'asset:///template-samples/nobg/neon-city/background.jpg',
    effect: 'cool', effectStrength: 0.5,
    adjust: { brightness: -0.05, contrast: 0.25, saturation: 0.2, warmth: -0.12, highlights: -0.15, shadows: -0.2, sharpen: 0.15, vignette: 0.3 },
    spec: {
      name: 'Neon City Frame', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { bars: 1.5, animation: 'zoom', scale: [1, 1.15], fx: 'beatPulse', fxIntensity: 0.25, motionBlur: RB(0.2) },
        { bars: 1.5, animation: 'orbit', scale: [1.15, 1], transition: 'glitch', transitionFrames: 6, fx: 'rgbSplit', fxIntensity: 0.35, motionBlur: DB(0.2) },
        { bars: 1.5, animation: 'zoom', scale: [1, 1.12], transition: 'flash', transitionFrames: 5, fx: 'beatPulse', fxIntensity: 0.25, motionBlur: RB(0.2) },
        { bars: 1.5, animation: 'orbit', scale: [1.08, 1.15], transition: 'zoomBlur', transitionFrames: 8, fx: 'rgbSplit', fxIntensity: 0.35, motionBlur: DB(0.2) },
        { bars: 1.5, animation: 'zoom', scale: [1.15, 1], transition: 'flash', transitionFrames: 6, color: '#00F5FF', fx: 'beatPulse', fxIntensity: 0.25, motionBlur: RB(0.2) },
      ]),
    },
  },
  {
    // The user's spec, as written (6 scenes × 1 bar at 96 bpm).
    id: 'scene-shatter-velocity', category: 'trending', accent: '#7FE7FF', ink: '#04161C', caption: 'impact', sample: [9, 5, 12, 8],
    effect: 'vivid', effectStrength: 0.6, adjust: { contrast: 0.15, vignette: 0.35 },
    spec: {
      version: 1, name: 'Shatter Velocity', width: 1080, height: 1920, fps: 30, durationFrames: 450, bpm: 96, audio: 'assets/beat.wav',
      scenes: [
        { slot: 0, startFrame: 0, durationFrames: 75, animation: 'zoom', scale: [1.0, 1.25], panX: [-0.03, 0.03], transition: 'none', transitionFrames: 0, caption: 'BREAK THE LIMIT' },
        { slot: 1, startFrame: 75, durationFrames: 75, animation: 'orbit', scale: [1.18, 1.0], panX: [0.03, -0.03], transition: 'shatter', transitionFrames: 22, shards: 36, gravity: 0.65, spin: 100, spread: 0.9, seed: 42, caption: 'UNLEASH' },
        { slot: 2, startFrame: 150, durationFrames: 75, animation: 'shake', scale: [1.0, 1.2], panX: [-0.03, 0.03], transition: 'glitch', transitionFrames: 15, caption: 'VELOCITY', fx: 'rgbSplit' },
        { slot: 3, startFrame: 225, durationFrames: 75, animation: 'zoom', scale: [1.25, 1.0], panX: [0.03, -0.03], transition: 'shatter', transitionFrames: 25, shards: 72, gravity: 0.8, spin: 180, spread: 1.3, seed: 43, caption: 'REBUILD', fx: 'beatPulse' },
        { slot: 4, startFrame: 300, durationFrames: 75, animation: 'orbit', scale: [1.0, 1.2], panX: [-0.03, 0.03], transition: 'flash', transitionFrames: 8, caption: 'RISE' },
        { slot: 5, startFrame: 375, durationFrames: 75, animation: 'shake', scale: [1.2, 1.0], panX: [0.03, -0.03], transition: 'shatter', transitionFrames: 30, shards: 128, gravity: 1.0, spin: 240, spread: 1.8, seed: 44, caption: 'YOUR STORY', fx: 'beatPulse' },
      ],
    },
  },
  {
    id: 'scene-glitch-mode', category: 'trending', accent: '#B6FF3B', ink: '#0B1400', caption: 'impact', sample: [12, 9, 5],
    effect: 'cool', effectStrength: 0.55, adjust: { contrast: 0.18, saturation: 0.1 },
    spec: {
      name: 'Glitch Mode', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { caption: 'GLITCH', animation: 'zoom', scale: IN, panX: L, flashFrames: 4, fx: 'rgbSplit' },
        { caption: 'MODE', animation: 'shake', scale: OUT, transition: 'glitch', transitionFrames: 12, fx: 'rgbSplit' },
        { caption: 'ON', animation: 'zoom', scale: IN, panX: R, transition: 'whip', transitionFrames: 9, direction: 'left', fx: 'beatPulse' },
        { caption: 'NO LIMITS', animation: 'orbit', scale: OUT, transition: 'zoomBlur', transitionFrames: 10, fx: 'beatPulse' },
        { caption: 'STAY WILD', animation: 'shake', scale: IN, transition: 'glitch', transitionFrames: 14, fx: 'rgbSplit' },
        { caption: 'GAME OVER', animation: 'zoom', scale: [1.25, 1], transition: 'shatter', transitionFrames: 22, shards: 64, gravity: 0.8, spin: 160, spread: 1.2, seed: 7 },
      ]),
    },
  },
  {
    id: 'scene-neon-nights', category: 'trending', premium: true, accent: '#FF4FD8', ink: '#22001C', caption: 'neon', sample: [9, 2, 12],
    effect: 'cool', effectStrength: 0.5, adjust: { saturation: 0.25, contrast: 0.12, vignette: 0.4 },
    spec: {
      name: 'Neon Nights', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { caption: 'NEON', animation: 'zoom', scale: IN, fx: 'vhs' },
        { caption: 'NIGHTS', animation: 'orbit', scale: OUT, transition: 'spin', transitionFrames: 14, fx: 'vhs' },
        { caption: 'CITY GLOW', animation: 'zoom', scale: IN, panX: R, transition: 'lightLeak', transitionFrames: 16, color: '#FF5FD2', fx: 'rgbSplit' },
        { caption: 'AFTER DARK', animation: 'shake', scale: OUT, transition: 'glitch', transitionFrames: 12, fx: 'vhs' },
        { caption: 'ALL NIGHT', animation: 'zoom', scale: IN, panX: L, transition: 'whip', transitionFrames: 9, direction: 'up', fx: 'beatPulse' },
        { caption: 'REPEAT', animation: 'orbit', scale: OUT, transition: 'zoomBlur', transitionFrames: 12, fx: 'rgbSplit' },
      ]),
    },
  },
  {
    // Starts with the exact first shot from the spec: 75 frames, 1 → 1.18 push, −0.03 → 0.03 pan, 5 flash frames.
    id: 'scene-the-journey', category: 'travel', accent: '#FFFFFF', ink: '#0B1E33', caption: 'elegant', captionY: -0.42, sample: [5, 3, 12, 7],
    effect: 'film', effectStrength: 0.55, adjust: { vignette: 0.3, contrast: 0.08 },
    spec: {
      name: 'The Journey', fps: 30, bpm: 96, audio: 'beat',
      scenes: bars(30, 96, [
        { caption: 'THE JOURNEY', animation: 'zoom', scale: IN, panX: L, flashFrames: 5 },
        { caption: 'NEW ROADS', animation: 'zoom', scale: OUT, panX: R, transition: 'whip', transitionFrames: 10, direction: 'left' },
        { caption: 'WILD SKIES', animation: 'zoom', scale: IN, panY: [-0.02, 0.02], transition: 'whip', transitionFrames: 10, direction: 'right' },
        { caption: 'GOLDEN HOURS', animation: 'zoom', scale: OUT, panX: L, transition: 'lightLeak', transitionFrames: 18 },
        { caption: 'LOST & FOUND', animation: 'orbit', scale: IN, transition: 'zoomBlur', transitionFrames: 11 },
        { caption: 'UNTIL NEXT TIME', animation: 'zoom', scale: [1.2, 1.04], panX: R, transition: 'filmBurn', transitionFrames: 22, seed: 5 },
      ]),
    },
  },
  {
    id: 'scene-golden-memories', category: 'love', accent: '#FFD7A8', ink: '#2B1406', caption: 'script', sample: [2, 11, 4],
    effect: 'warm', effectStrength: 0.6, adjust: { highlights: -0.1, vignette: 0.3 },
    spec: {
      name: 'Golden Memories', fps: 30, bpm: 80, audio: 'beat',
      scenes: bars(30, 80, [
        { caption: 'Our story', animation: 'zoom', scale: IN, panX: L },
        { caption: 'every little moment', animation: 'zoom', scale: OUT, transition: 'lightLeak', transitionFrames: 24 },
        { caption: 'you & me', animation: 'zoom', scale: IN, panX: R, transition: 'filmBurn', transitionFrames: 24, seed: 11 },
        { caption: 'always', animation: 'orbit', scale: OUT, transition: 'slice', transitionFrames: 20 },
        { caption: 'forever yours', animation: 'zoom', scale: [1, 1.2], transition: 'lightLeak', transitionFrames: 28 },
      ]),
    },
  },
  {
    id: 'scene-wedding-film', category: 'wedding', premium: true, accent: '#F2DDB7', ink: '#3A1E2A', caption: 'elegant', captionY: 0, sample: [11, 6, 2],
    effect: 'film', effectStrength: 0.6, adjust: { warmth: 0.12, vignette: 0.35, contrast: 0.06 },
    spec: {
      name: 'Wedding Film', fps: 30, bpm: 80, audio: 'beat',
      scenes: bars(30, 80, [
        { caption: 'The Wedding', animation: 'zoom', scale: [1.15, 1], panY: [0.02, -0.02] },
        { caption: 'Two hearts', animation: 'zoom', scale: IN, panX: L, transition: 'lightLeak', transitionFrames: 26 },
        { caption: 'One promise', animation: 'zoom', scale: OUT, panX: R, transition: 'slice', transitionFrames: 22 },
        { caption: 'Forever begins', animation: 'orbit', scale: IN, transition: 'filmBurn', transitionFrames: 26, seed: 21 },
        { caption: 'Just married', animation: 'zoom', scale: [1.2, 1.02], transition: 'flash', transitionFrames: 10, color: '#FFF4E0' },
      ]),
    },
  },
  {
    id: 'scene-birthday-bash', category: 'birthday', accent: '#FFC93C', ink: '#2B0F1C', caption: 'bold', sample: [8, 4, 1],
    effect: 'golden', effectStrength: 0.55, adjust: { saturation: 0.18, contrast: 0.12 },
    spec: {
      name: 'Birthday Bash', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { caption: "IT'S PARTY TIME", animation: 'zoom', scale: IN, flashFrames: 5, fx: 'beatPulse' },
        { caption: 'MAKE A WISH', animation: 'orbit', scale: OUT, transition: 'shatter', transitionFrames: 20, shards: 48, gravity: 0.7, spin: 140, spread: 1.1, seed: 3 },
        { caption: 'CAKE TIME', animation: 'shake', scale: IN, transition: 'spin', transitionFrames: 12, fx: 'beatPulse' },
        { caption: 'BEST DAY', animation: 'zoom', scale: OUT, panX: L, transition: 'flash', transitionFrames: 7, color: '#FFE08A' },
        { caption: 'LEVEL UP', animation: 'zoom', scale: IN, transition: 'zoomBlur', transitionFrames: 10, fx: 'beatPulse' },
        { caption: 'HAPPY BIRTHDAY', animation: 'orbit', scale: [1.25, 1], transition: 'shatter', transitionFrames: 26, shards: 96, gravity: 0.9, spin: 200, spread: 1.5, seed: 9 },
      ]),
    },
  },
  {
    id: 'scene-eid-lights', category: 'eid', accent: '#F6C453', ink: '#2A1A05', caption: 'urdu', sample: [1, 10, 6],
    effect: 'golden', effectStrength: 0.5, adjust: { vignette: 0.3, contrast: 0.08 },
    spec: {
      name: 'Eid Lights · عید', fps: 30, bpm: 96, audio: 'beat',
      scenes: bars(30, 96, [
        { caption: 'چاند رات', animation: 'zoom', scale: IN, panX: L },
        { caption: 'عید مبارک', animation: 'orbit', scale: OUT, transition: 'lightLeak', transitionFrames: 20, color: '#FFD27A' },
        { caption: 'خوشیاں', animation: 'zoom', scale: IN, panX: R, transition: 'spin', transitionFrames: 14 },
        { caption: 'دعائیں', animation: 'zoom', scale: OUT, transition: 'slice', transitionFrames: 18 },
        { caption: 'عید مبارک', animation: 'zoom', scale: [1, 1.22], transition: 'flash', transitionFrames: 9, color: '#FFE9A8' },
      ]),
    },
  },
  {
    id: 'scene-retro-tape', category: 'other', accent: '#FF9F45', ink: '#2A1200', caption: 'retro', sample: [4, 8, 10],
    effect: 'fade', effectStrength: 0.6, adjust: { warmth: 0.2, vignette: 0.3 },
    spec: {
      name: 'Retro Tape', fps: 30, bpm: 80, audio: 'beat',
      scenes: bars(30, 80, [
        { caption: 'Rewind', animation: 'zoom', scale: IN, fx: 'vhs', fxIntensity: 0.8 },
        { caption: 'Play', animation: 'pendulum', scale: OUT, transition: 'glitch', transitionFrames: 14, fx: 'vhs', fxIntensity: 0.8 },
        { caption: 'Good times', animation: 'zoom', scale: IN, panX: L, transition: 'whip', transitionFrames: 10, direction: 'right', fx: 'vhs' },
        { caption: 'Best friends', animation: 'zoom', scale: OUT, transition: 'filmBurn', transitionFrames: 22, seed: 31, fx: 'vhs' },
        { caption: 'Stop', animation: 'wobble', scale: IN, transition: 'glitch', transitionFrames: 16, fx: 'vhs', fxIntensity: 0.9 },
      ]),
    },
  },
  {
    id: 'scene-no-excuses', category: 'other', accent: '#FF3B3B', ink: '#1A0000', caption: 'impact', sample: [7, 12, 3],
    effect: 'moody', effectStrength: 0.55, adjust: { contrast: 0.2, saturation: -0.1, vignette: 0.4 },
    spec: {
      name: 'No Excuses', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { caption: 'NO EXCUSES', animation: 'zoom', scale: IN, flashFrames: 4, fx: 'beatPulse' },
        { caption: 'PUSH', animation: 'shake', scale: OUT, transition: 'whip', transitionFrames: 8, direction: 'left', fx: 'beatPulse' },
        { caption: 'HARDER', animation: 'shake', scale: IN, transition: 'whip', transitionFrames: 8, direction: 'right', fx: 'beatPulse' },
        { caption: 'STRONGER', animation: 'zoom', scale: OUT, transition: 'zoomBlur', transitionFrames: 10, fx: 'rgbSplit' },
        { caption: 'ONE MORE REP', animation: 'orbit', scale: IN, transition: 'glitch', transitionFrames: 12 },
        { caption: 'UNSTOPPABLE', animation: 'zoom', scale: [1.25, 1], transition: 'shatter', transitionFrames: 24, shards: 80, gravity: 1, spin: 220, spread: 1.6, seed: 12 },
      ]),
    },
  },

  /* ---------------- Advanced: camera blur + big camera moves + transitions + look effects ---------------- */
  {
    // The user's spec, as written.
    id: 'adv-dynamic-camera', category: 'advanced', accent: '#FFFFFF', ink: '#000000', caption: 'impact', sample: [12, 5, 9, 3],
    effect: 'moody', effectStrength: 0.45, adjust: { contrast: 0.16, vignette: 0.4 },
    spec: {
      version: 1, name: 'Dynamic Camera - Cinematic Velocity', width: 1080, height: 1920, fps: 30, durationFrames: 450, bpm: 96, audio: 'assets/beat.wav',
      scenes: [
        { slot: 0, startFrame: 0, durationFrames: 75, animation: 'zoom', scale: [1.0, 1.45], panX: [0.0, 0.05], transition: 'none', transitionFrames: 0, motionBlur: { enabled: true, type: 'radial', intensity: 0.65 }, caption: '' },
        { slot: 1, startFrame: 75, durationFrames: 75, animation: 'orbit', scale: [1.35, 1.15], panX: [-0.08, 0.08], transition: 'flash', transitionFrames: 6, motionBlur: { enabled: true, type: 'directional', intensity: 0.45 }, caption: '' },
        { slot: 2, startFrame: 150, durationFrames: 75, animation: 'shake', scale: [1.15, 1.4], panX: [-0.05, 0.05], transition: 'none', transitionFrames: 0, motionBlur: { enabled: true, type: 'directional', intensity: 0.35 }, caption: '' },
        { slot: 3, startFrame: 225, durationFrames: 75, animation: 'zoom', scale: [1.6, 1.0], panX: [0.05, 0.0], transition: 'flash', transitionFrames: 5, motionBlur: { enabled: true, type: 'radial', intensity: 0.8 }, caption: '' },
        { slot: 4, startFrame: 300, durationFrames: 75, animation: 'orbit', scale: [1.25, 1.4], panX: [0.08, -0.08], transition: 'none', transitionFrames: 0, motionBlur: { enabled: true, type: 'directional', intensity: 0.5 }, caption: '' },
        { slot: 5, startFrame: 375, durationFrames: 75, animation: 'zoom', scale: [1.0, 1.65], panX: [0.0, 0.0], transition: 'flash', transitionFrames: 8, motionBlur: { enabled: true, type: 'radial', intensity: 0.9 }, caption: '' },
      ],
    },
  },
  {
    id: 'adv-hyper-zoom', category: 'advanced', accent: '#7FE7FF', ink: '#04161C', caption: 'impact', sample: [5, 12, 9],
    effect: 'cool', effectStrength: 0.5, adjust: { contrast: 0.18, vignette: 0.35 },
    spec: {
      name: 'Hyper Zoom', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { animation: 'zoom', scale: [1, 1.6], flashFrames: 4, motionBlur: RB(0.8), fx: 'beatPulse' },
        { animation: 'zoom', scale: [1.6, 1], transition: 'zoomBlur', transitionFrames: 10, motionBlur: RB(0.75) },
        { animation: 'orbit', scale: [1.2, 1.4], panX: [-0.06, 0.06], transition: 'flash', transitionFrames: 5, motionBlur: DB(0.5), fx: 'beatPulse' },
        { animation: 'zoom', scale: [1, 1.7], transition: 'zoomBlur', transitionFrames: 10, motionBlur: RB(0.9) },
        { animation: 'shake', scale: [1.3, 1.1], transition: 'glitch', transitionFrames: 10, motionBlur: DB(0.4), fx: 'rgbSplit' },
        { caption: 'HYPER', animation: 'zoom', scale: [1.7, 1], transition: 'shatter', transitionFrames: 22, shards: 72, gravity: 0.8, spin: 180, spread: 1.4, seed: 17, motionBlur: RB(0.85) },
      ]),
    },
  },
  {
    id: 'adv-orbit-drift', category: 'advanced', premium: true, accent: '#FFE2B8', ink: '#2B1406', caption: 'elegant', captionY: -0.45, sample: [3, 6, 11, 7],
    effect: 'film', effectStrength: 0.6, adjust: { warmth: 0.1, vignette: 0.35, contrast: 0.08 },
    spec: {
      name: 'Orbit Drift', fps: 30, bpm: 96, audio: 'beat',
      scenes: bars(30, 96, [
        { caption: 'DRIFT', animation: 'orbit', scale: [1.15, 1.35], panX: [-0.08, 0.08], motionBlur: DB(0.45) },
        { caption: 'SLOW DOWN', animation: 'orbit', scale: [1.35, 1.15], panX: [0.08, -0.08], transition: 'lightLeak', transitionFrames: 18, motionBlur: DB(0.45) },
        { caption: 'FEEL IT', animation: 'zoom', scale: [1.05, 1.4], panY: [-0.04, 0.04], transition: 'whip', transitionFrames: 10, direction: 'up', motionBlur: DB(0.5) },
        { caption: 'GOLDEN', animation: 'orbit', scale: [1.4, 1.2], panX: [-0.06, 0.06], transition: 'lightLeak', transitionFrames: 18, color: '#FFC27A', motionBlur: DB(0.4) },
        { caption: 'STAY', animation: 'zoom', scale: [1.2, 1.5], transition: 'filmBurn', transitionFrames: 22, seed: 14, motionBlur: RB(0.5) },
        { caption: 'FOREVER', animation: 'orbit', scale: [1.5, 1.1], panX: [0.06, -0.06], transition: 'slice', transitionFrames: 18, motionBlur: DB(0.45) },
      ]),
    },
  },
  {
    id: 'adv-shake-rush', category: 'advanced', accent: '#FF3B5C', ink: '#1A0006', caption: 'impact', sample: [8, 4, 10],
    effect: 'vivid', effectStrength: 0.55, adjust: { contrast: 0.2, vignette: 0.35 },
    spec: {
      name: 'Shake Rush', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { caption: 'RUSH', animation: 'shake', scale: [1.1, 1.35], flashFrames: 4, motionBlur: DB(0.55), fx: 'rgbSplit' },
        { caption: 'GO', animation: 'shake', scale: [1.35, 1.1], transition: 'whip', transitionFrames: 8, direction: 'left', motionBlur: DB(0.55) },
        { caption: 'FASTER', animation: 'shake', scale: [1.1, 1.4], panX: [-0.05, 0.05], transition: 'glitch', transitionFrames: 12, motionBlur: DB(0.6), fx: 'rgbSplit' },
        { caption: 'NOW', animation: 'zoom', scale: [1, 1.6], transition: 'whip', transitionFrames: 8, direction: 'right', motionBlur: RB(0.8), fx: 'beatPulse' },
        { caption: 'NO BRAKES', animation: 'shake', scale: [1.4, 1.15], transition: 'glitch', transitionFrames: 12, motionBlur: DB(0.6) },
        { caption: 'FULL SEND', animation: 'zoom', scale: [1.6, 1], transition: 'shatter', transitionFrames: 24, shards: 96, gravity: 1, spin: 220, spread: 1.6, seed: 23, motionBlur: RB(0.9) },
      ]),
    },
  },
  {
    id: 'adv-shatter-flow', category: 'advanced', accent: '#B9A6FF', ink: '#120A2A', caption: 'bold', sample: [9, 2, 12],
    effect: 'cool', effectStrength: 0.45, adjust: { saturation: 0.15, contrast: 0.14, vignette: 0.3 },
    spec: {
      name: 'Shatter Flow', fps: 30, bpm: 96, audio: 'beat',
      scenes: bars(30, 96, [
        { caption: 'BREAK', animation: 'zoom', scale: [1, 1.5], motionBlur: RB(0.7) },
        { caption: 'FREE', animation: 'orbit', scale: [1.4, 1.15], panX: [-0.06, 0.06], transition: 'shatter', transitionFrames: 22, shards: 48, gravity: 0.6, spin: 120, spread: 1, seed: 31, motionBlur: DB(0.45) },
        { caption: 'FALL', animation: 'zoom', scale: [1.5, 1], panY: [0.05, -0.05], transition: 'shatter', transitionFrames: 24, shards: 80, gravity: 1.2, spin: 200, spread: 0.8, seed: 32, motionBlur: RB(0.75) },
        { caption: 'RISE', animation: 'zoom', scale: [1, 1.45], panY: [-0.05, 0.05], transition: 'flash', transitionFrames: 6, motionBlur: RB(0.7), fx: 'beatPulse' },
        { caption: 'AGAIN', animation: 'orbit', scale: [1.3, 1.1], transition: 'shatter', transitionFrames: 26, shards: 128, gravity: 0.9, spin: 260, spread: 1.8, seed: 33, motionBlur: DB(0.5) },
      ]),
    },
  },
  {
    id: 'adv-whip-montage', category: 'advanced', accent: '#FFFFFF', ink: '#000000', caption: 'impact', sample: [7, 3, 5, 10],
    effect: 'natural', effectStrength: 0.7, adjust: { contrast: 0.12 },
    spec: {
      name: 'Whip Montage', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { animation: 'zoom', scale: [1.2, 1.3], panX: [-0.1, 0.1], motionBlur: DB(0.6), fx: 'beatPulse' },
        { animation: 'zoom', scale: [1.3, 1.2], panX: [0.1, -0.1], transition: 'whip', transitionFrames: 8, direction: 'left', motionBlur: DB(0.6) },
        { animation: 'zoom', scale: [1.2, 1.3], panY: [-0.1, 0.1], transition: 'whip', transitionFrames: 8, direction: 'up', motionBlur: DB(0.6), fx: 'beatPulse' },
        { animation: 'zoom', scale: [1.3, 1.2], panY: [0.1, -0.1], transition: 'whip', transitionFrames: 8, direction: 'down', motionBlur: DB(0.6) },
        { animation: 'orbit', scale: [1.2, 1.4], panX: [-0.08, 0.08], transition: 'whip', transitionFrames: 8, direction: 'right', motionBlur: DB(0.55), fx: 'beatPulse' },
        { animation: 'zoom', scale: [1.4, 1], transition: 'zoomBlur', transitionFrames: 10, motionBlur: RB(0.8) },
      ]),
    },
  },
  {
    id: 'adv-velocity-burn', category: 'advanced', accent: '#FF9F45', ink: '#2A1200', caption: 'retro', sample: [10, 1, 8],
    effect: 'fade', effectStrength: 0.55, adjust: { warmth: 0.22, vignette: 0.35 },
    spec: {
      name: 'Velocity Burn', fps: 30, bpm: 80, audio: 'beat',
      scenes: bars(30, 80, [
        { caption: 'Velocity', animation: 'zoom', scale: [1, 1.5], motionBlur: RB(0.6), fx: 'vhs', fxIntensity: 0.5 },
        { caption: 'Burn', animation: 'orbit', scale: [1.45, 1.2], panX: [-0.07, 0.07], transition: 'filmBurn', transitionFrames: 24, seed: 41, motionBlur: DB(0.45), fx: 'vhs', fxIntensity: 0.5 },
        { caption: 'Memories', animation: 'zoom', scale: [1.15, 1.5], transition: 'lightLeak', transitionFrames: 24, motionBlur: RB(0.55) },
        { caption: 'Fade out', animation: 'zoom', scale: [1.5, 1.05], panY: [0.04, -0.04], transition: 'filmBurn', transitionFrames: 26, seed: 42, motionBlur: RB(0.6), fx: 'vhs', fxIntensity: 0.6 },
      ]),
    },
  },
  {
    id: 'adv-spin-cycle', category: 'advanced', premium: true, accent: '#FF4FD8', ink: '#22001C', caption: 'neon', sample: [2, 9, 11],
    effect: 'cool', effectStrength: 0.5, adjust: { saturation: 0.25, contrast: 0.12, vignette: 0.4 },
    spec: {
      name: 'Spin Cycle', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { caption: 'SPIN', animation: 'orbit', scale: [1.1, 1.4], motionBlur: RB(0.7), fx: 'beatPulse' },
        { caption: 'AROUND', animation: 'orbit', scale: [1.4, 1.15], panX: [-0.06, 0.06], transition: 'spin', transitionFrames: 12, motionBlur: DB(0.5) },
        { caption: 'AND', animation: 'zoom', scale: [1, 1.6], transition: 'spin', transitionFrames: 12, motionBlur: RB(0.85), fx: 'rgbSplit' },
        { caption: 'AROUND', animation: 'orbit', scale: [1.6, 1.2], transition: 'zoomBlur', transitionFrames: 10, motionBlur: RB(0.8), fx: 'beatPulse' },
        { caption: 'AGAIN', animation: 'shake', scale: [1.2, 1.45], transition: 'spin', transitionFrames: 14, motionBlur: DB(0.5), fx: 'vhs', fxIntensity: 0.5 },
        { caption: 'DIZZY', animation: 'orbit', scale: [1.45, 1], transition: 'glitch', transitionFrames: 12, motionBlur: RB(0.8) },
      ]),
    },
  },
  {
    id: 'adv-glitch-camera', category: 'advanced', accent: '#B6FF3B', ink: '#0B1400', caption: 'impact', sample: [12, 7, 9],
    effect: 'cool', effectStrength: 0.5, adjust: { contrast: 0.2, saturation: -0.05, vignette: 0.4 },
    spec: {
      name: 'Glitch Camera', fps: 30, bpm: 96, audio: 'beat',
      scenes: bars(30, 96, [
        { caption: 'SIGNAL', animation: 'shake', scale: [1.1, 1.35], motionBlur: DB(0.45), fx: 'vhs', fxIntensity: 0.7 },
        { caption: 'LOST', animation: 'zoom', scale: [1.35, 1], panX: [0.06, -0.06], transition: 'glitch', transitionFrames: 15, motionBlur: DB(0.5), fx: 'rgbSplit', fxIntensity: 0.8 },
        { caption: 'REBOOT', animation: 'zoom', scale: [1, 1.55], transition: 'glitch', transitionFrames: 15, motionBlur: RB(0.75), fx: 'vhs', fxIntensity: 0.7 },
        { caption: 'ONLINE', animation: 'shake', scale: [1.5, 1.15], transition: 'flash', transitionFrames: 5, color: '#B6FF3B', motionBlur: DB(0.5), fx: 'rgbSplit' },
        { caption: 'SYSTEM OK', animation: 'orbit', scale: [1.15, 1.4], transition: 'glitch', transitionFrames: 18, motionBlur: DB(0.45), fx: 'vhs', fxIntensity: 0.6 },
      ]),
    },
  },
  {
    id: 'adv-light-speed', category: 'advanced', accent: '#9FD8FF', ink: '#04121F', caption: 'neon', sample: [5, 12, 3],
    effect: 'cool', effectStrength: 0.45, adjust: { contrast: 0.15, vignette: 0.35 },
    spec: {
      name: 'Light Speed', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { caption: 'LIGHT', animation: 'zoom', scale: [1, 1.7], flashFrames: 5, motionBlur: RB(0.9) },
        { caption: 'SPEED', animation: 'zoom', scale: [1.7, 1.1], transition: 'flash', transitionFrames: 6, color: '#BFE6FF', motionBlur: RB(0.85), fx: 'beatPulse' },
        { caption: 'WARP', animation: 'zoom', scale: [1, 1.65], transition: 'zoomBlur', transitionFrames: 10, motionBlur: RB(0.9) },
        { caption: 'GLOW', animation: 'orbit', scale: [1.4, 1.2], panX: [-0.06, 0.06], transition: 'lightLeak', transitionFrames: 14, color: '#9FD8FF', motionBlur: DB(0.5), fx: 'rgbSplit' },
        { caption: 'ARRIVE', animation: 'zoom', scale: [1.65, 1], transition: 'flash', transitionFrames: 8, color: '#FFFFFF', motionBlur: RB(0.9), fx: 'beatPulse' },
      ]),
    },
  },

  /* ---------------- Advanced (batch 2): rhythm variety — quick cuts, speed ramps, long trailer shots ---------------- */
  {
    // Countdown on quick half-bar punches, then the drop: slow orbit, shatter, final hit.
    id: 'adv-beat-drop', category: 'advanced', accent: '#FFE600', ink: '#1A1600', caption: 'impact', sample: [8, 10, 1, 4, 9, 12, 5],
    effect: 'vivid', effectStrength: 0.55, adjust: { contrast: 0.2, vignette: 0.35 },
    spec: {
      name: 'Beat Drop', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { caption: '3', bars: 0.5, animation: 'zoom', scale: [1, 1.35], flashFrames: 3, motionBlur: RB(0.8) },
        { caption: '2', bars: 0.5, animation: 'zoom', scale: [1, 1.35], transition: 'flash', transitionFrames: 4, motionBlur: RB(0.8) },
        { caption: '1', bars: 0.5, animation: 'zoom', scale: [1, 1.4], transition: 'flash', transitionFrames: 4, motionBlur: RB(0.85) },
        { caption: '', bars: 0.5, animation: 'shake', scale: [1.4, 1.1], transition: 'glitch', transitionFrames: 8, motionBlur: DB(0.6), fx: 'rgbSplit', fxIntensity: 0.9 },
        { caption: 'DROP', bars: 2, animation: 'orbit', scale: [1.1, 1.5], panX: [-0.06, 0.06], transition: 'shatter', transitionFrames: 20, shards: 96, gravity: 1, spin: 240, spread: 1.7, seed: 51, motionBlur: RB(0.6), fx: 'beatPulse', fxIntensity: 0.8 },
        { caption: 'LOUDER', animation: 'shake', scale: [1.2, 1.45], transition: 'zoomBlur', transitionFrames: 10, motionBlur: DB(0.55), fx: 'beatPulse', fxIntensity: 0.8 },
        { caption: 'ENCORE', animation: 'zoom', scale: [1.6, 1], transition: 'whip', transitionFrames: 8, direction: 'up', motionBlur: RB(0.9), fx: 'beatPulse' },
      ]),
    },
  },
  {
    // Long 3 s shots (one bar at 80 bpm), slow pushes, burns and leaks: a movie-trailer pace.
    id: 'adv-cinematic-trailer', category: 'advanced', premium: true, accent: '#E8D5B0', ink: '#1A1206', caption: 'elegant', captionY: 0, sample: [3, 6, 12, 7],
    effect: 'moody', effectStrength: 0.7, adjust: { contrast: 0.16, saturation: -0.12, vignette: 0.55 },
    spec: {
      name: 'Cinematic Trailer', fps: 30, bpm: 80, audio: 'beat',
      scenes: bars(30, 80, [
        { caption: 'THIS SUMMER', animation: 'zoom', scale: [1.05, 1.28], panX: [-0.03, 0.03], motionBlur: DB(0.3) },
        { caption: 'ONE STORY', animation: 'zoom', scale: [1.28, 1.05], panY: [0.03, -0.03], transition: 'filmBurn', transitionFrames: 30, seed: 61, motionBlur: RB(0.35) },
        { caption: 'WILL CHANGE', animation: 'orbit', scale: [1.15, 1.3], transition: 'flash', transitionFrames: 6, motionBlur: DB(0.4) },
        { caption: 'EVERYTHING', animation: 'zoom', scale: [1, 1.5], transition: 'zoomBlur', transitionFrames: 12, motionBlur: RB(0.7) },
        { caption: 'COMING SOON', animation: 'zoom', scale: [1.3, 1.08], transition: 'lightLeak', transitionFrames: 30, color: '#FFD9A0', motionBlur: RB(0.35) },
      ]),
    },
  },
  {
    // Speed ramp feel: short fast zoom bursts (heavy blur) between slow, almost still holds.
    id: 'adv-speed-ramp', category: 'advanced', accent: '#00E5FF', ink: '#001A1F', caption: 'impact', sample: [5, 7, 12, 3, 9, 10],
    effect: 'cool', effectStrength: 0.5, adjust: { contrast: 0.18, vignette: 0.35 },
    spec: {
      name: 'Speed Ramp', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { caption: 'SLOW', animation: 'zoom', scale: [1.05, 1.1], motionBlur: RB(0.4) },
        { caption: 'FAST', bars: 0.5, animation: 'zoom', scale: [1, 1.65], transition: 'whip', transitionFrames: 6, direction: 'left', motionBlur: RB(1) },
        { caption: 'SLOW', animation: 'orbit', scale: [1.12, 1.18], transition: 'zoomBlur', transitionFrames: 8, motionBlur: DB(0.35) },
        { caption: 'FAST', bars: 0.5, animation: 'zoom', scale: [1.65, 1], panX: [0.08, -0.08], transition: 'whip', transitionFrames: 6, direction: 'right', motionBlur: DB(1) },
        { caption: 'SLOW', animation: 'zoom', scale: [1.08, 1.14], transition: 'zoomBlur', transitionFrames: 8, motionBlur: RB(0.4) },
        { caption: 'GONE', bars: 0.5, animation: 'zoom', scale: [1, 1.7], transition: 'flash', transitionFrames: 4, motionBlur: RB(1), fx: 'beatPulse' },
      ]),
    },
  },
  {
    // Every scene keeps zooming in; zoom-blur cuts hide the joins → an endless tunnel.
    id: 'adv-tunnel-vision', category: 'advanced', accent: '#C3A6FF', ink: '#120A2A', caption: 'neon', sample: [9, 2, 12, 5, 11],
    effect: 'cool', effectStrength: 0.45, adjust: { saturation: 0.2, contrast: 0.14, vignette: 0.5 },
    spec: {
      name: 'Tunnel Vision', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { caption: 'DEEPER', animation: 'zoom', scale: [1, 1.5], motionBlur: RB(0.8) },
        { caption: 'DEEPER', animation: 'zoom', scale: [1, 1.5], transition: 'zoomBlur', transitionFrames: 10, motionBlur: RB(0.8), fx: 'beatPulse' },
        { caption: 'DEEPER', animation: 'zoom', scale: [1, 1.55], transition: 'zoomBlur', transitionFrames: 10, motionBlur: RB(0.85) },
        { caption: '', animation: 'orbit', scale: [1, 1.55], transition: 'spin', transitionFrames: 12, motionBlur: RB(0.85), fx: 'rgbSplit' },
        { caption: 'WAKE UP', animation: 'zoom', scale: [1.55, 1], transition: 'flash', transitionFrames: 6, color: '#E6DBFF', motionBlur: RB(0.9) },
      ]),
    },
  },
  {
    id: 'adv-earthquake', category: 'advanced', accent: '#FF6A00', ink: '#1F0B00', caption: 'impact', sample: [4, 8, 10],
    effect: 'moody', effectStrength: 0.5, adjust: { contrast: 0.22, warmth: 0.1, vignette: 0.45 },
    spec: {
      name: 'Earthquake', fps: 30, bpm: 96, audio: 'beat',
      scenes: bars(30, 96, [
        { caption: 'FEEL', animation: 'shake', scale: [1.1, 1.3], motionBlur: DB(0.6), fx: 'beatPulse' },
        { caption: 'THE', animation: 'shake', scale: [1.3, 1.1], transition: 'glitch', transitionFrames: 10, motionBlur: DB(0.65), fx: 'rgbSplit' },
        { caption: 'GROUND', animation: 'shake', scale: [1.1, 1.45], panY: [0.04, -0.04], transition: 'shatter', transitionFrames: 22, shards: 64, gravity: 1.6, spin: 120, spread: 0.6, seed: 71, motionBlur: DB(0.7) },
        { caption: 'SHAKE', animation: 'shake', scale: [1.45, 1.15], transition: 'flash', transitionFrames: 5, color: '#FFB066', motionBlur: DB(0.7), fx: 'beatPulse', fxIntensity: 0.9 },
        { caption: 'AFTERSHOCK', animation: 'zoom', scale: [1.15, 1.6], transition: 'glitch', transitionFrames: 14, motionBlur: RB(0.8), fx: 'rgbSplit' },
      ]),
    },
  },
  {
    id: 'adv-pendulum-swing', category: 'advanced', accent: '#7FD8BE', ink: '#06211A', caption: 'bold', sample: [7, 3, 6, 11],
    effect: 'natural', effectStrength: 0.7, adjust: { contrast: 0.1, vignette: 0.25 },
    spec: {
      name: 'Pendulum Swing', fps: 30, bpm: 96, audio: 'beat',
      scenes: bars(30, 96, [
        { caption: 'SWING', animation: 'pendulum', scale: [1.2, 1.3], panX: [-0.06, 0.06], motionBlur: DB(0.5) },
        { caption: 'LEFT', animation: 'pendulum', scale: [1.3, 1.2], panX: [0.06, -0.06], transition: 'whip', transitionFrames: 9, direction: 'left', motionBlur: DB(0.5) },
        { caption: 'RIGHT', animation: 'pendulum', scale: [1.2, 1.3], panX: [-0.06, 0.06], transition: 'whip', transitionFrames: 9, direction: 'right', motionBlur: DB(0.5) },
        { caption: 'UP', animation: 'zoom', scale: [1.1, 1.35], panY: [-0.07, 0.07], transition: 'whip', transitionFrames: 9, direction: 'up', motionBlur: DB(0.55) },
        { caption: 'LAND', animation: 'wobble', scale: [1.35, 1.05], transition: 'slice', transitionFrames: 16, motionBlur: RB(0.5), fx: 'beatPulse' },
      ]),
    },
  },
  {
    id: 'adv-neon-pulse', category: 'advanced', premium: true, accent: '#3BFFB4', ink: '#00170E', caption: 'neon', sample: [12, 9, 2, 5],
    effect: 'cool', effectStrength: 0.5, adjust: { saturation: 0.3, contrast: 0.15, vignette: 0.45 },
    spec: {
      name: 'Neon Pulse', fps: 30, bpm: 120, audio: 'beat',
      scenes: bars(30, 120, [
        { caption: 'PULSE', animation: 'pulse', scale: [1.1, 1.25], motionBlur: RB(0.5), fx: 'beatPulse', fxIntensity: 0.9 },
        { caption: 'GLOW', animation: 'orbit', scale: [1.25, 1.1], transition: 'lightLeak', transitionFrames: 12, color: '#3BFFB4', motionBlur: DB(0.45), fx: 'rgbSplit' },
        { caption: 'BASS', animation: 'pulse', scale: [1.1, 1.4], transition: 'spin', transitionFrames: 12, motionBlur: RB(0.7), fx: 'beatPulse', fxIntensity: 1 },
        { caption: 'NIGHT', animation: 'orbit', scale: [1.4, 1.15], panX: [-0.05, 0.05], transition: 'glitch', transitionFrames: 12, motionBlur: DB(0.5), fx: 'vhs', fxIntensity: 0.5 },
        { caption: 'RIDE', animation: 'zoom', scale: [1, 1.6], transition: 'zoomBlur', transitionFrames: 10, motionBlur: RB(0.85), fx: 'beatPulse', fxIntensity: 0.9 },
        { caption: 'OUT', animation: 'zoom', scale: [1.6, 1], transition: 'flash', transitionFrames: 6, color: '#3BFFB4', motionBlur: RB(0.85), fx: 'rgbSplit' },
      ]),
    },
  },
  {
    id: 'adv-film-reel', category: 'advanced', accent: '#FFCF8A', ink: '#2A1600', caption: 'retro', sample: [1, 10, 4, 6],
    effect: 'fade', effectStrength: 0.6, adjust: { warmth: 0.25, vignette: 0.45 },
    spec: {
      name: 'Film Reel', fps: 30, bpm: 80, audio: 'beat',
      scenes: bars(30, 80, [
        { caption: 'Reel one', animation: 'zoom', scale: [1.05, 1.25], panX: [-0.04, 0.04], motionBlur: DB(0.35), fx: 'vhs', fxIntensity: 0.6 },
        { caption: 'Summer', animation: 'pendulum', scale: [1.2, 1.1], transition: 'filmBurn', transitionFrames: 24, seed: 81, motionBlur: DB(0.35), fx: 'vhs', fxIntensity: 0.6 },
        { caption: 'Friends', animation: 'zoom', scale: [1.1, 1.35], transition: 'slice', transitionFrames: 20, motionBlur: RB(0.45), fx: 'vhs', fxIntensity: 0.6 },
        { caption: 'Golden days', animation: 'orbit', scale: [1.35, 1.12], transition: 'lightLeak', transitionFrames: 24, motionBlur: DB(0.4), fx: 'vhs', fxIntensity: 0.6 },
        { caption: 'The end', animation: 'zoom', scale: [1.12, 1.4], transition: 'filmBurn', transitionFrames: 28, seed: 82, motionBlur: RB(0.45), fx: 'vhs', fxIntensity: 0.8 },
      ]),
    },
  },
  {
    // Fast half-bar cuts, each with a coloured impact flash and a shake.
    id: 'adv-impact-frames', category: 'advanced', accent: '#FF2E4D', ink: '#1A0006', caption: 'impact', sample: [8, 12, 4, 9, 10, 5, 2, 7],
    effect: 'vivid', effectStrength: 0.5, adjust: { contrast: 0.24, vignette: 0.4 },
    spec: {
      name: 'Impact Frames', fps: 30, bpm: 96, audio: 'beat',
      scenes: bars(30, 96, [
        { caption: 'HIT', bars: 0.5, animation: 'shake', scale: [1.3, 1.1], flashFrames: 4, motionBlur: DB(0.6) },
        { caption: '', bars: 0.5, animation: 'zoom', scale: [1, 1.4], transition: 'flash', transitionFrames: 4, color: '#FF2E4D', motionBlur: RB(0.85) },
        { caption: 'HIT', bars: 0.5, animation: 'shake', scale: [1.3, 1.1], transition: 'flash', transitionFrames: 4, motionBlur: DB(0.6) },
        { caption: '', bars: 0.5, animation: 'zoom', scale: [1.4, 1], transition: 'flash', transitionFrames: 4, color: '#2E8BFF', motionBlur: RB(0.85) },
        { caption: 'HARD', bars: 0.5, animation: 'shake', scale: [1.1, 1.35], transition: 'glitch', transitionFrames: 8, motionBlur: DB(0.6), fx: 'rgbSplit', fxIntensity: 0.9 },
        { caption: '', bars: 0.5, animation: 'zoom', scale: [1, 1.45], transition: 'flash', transitionFrames: 4, color: '#FF2E4D', motionBlur: RB(0.9) },
        { caption: 'HARDER', bars: 0.5, animation: 'shake', scale: [1.35, 1.1], transition: 'flash', transitionFrames: 4, color: '#FFFFFF', motionBlur: DB(0.65), fx: 'beatPulse' },
        { caption: 'KO', bars: 1.5, animation: 'zoom', scale: [1.5, 1], transition: 'shatter', transitionFrames: 22, shards: 128, gravity: 1.1, spin: 260, spread: 1.9, seed: 91, motionBlur: RB(0.9) },
      ]),
    },
  },
  {
    // Big vertical pans like a gimbal rising / falling, with whips that follow the direction.
    id: 'adv-parallax-glide', category: 'advanced', accent: '#FFFFFF', ink: '#0B1E33', caption: 'elegant', captionY: -0.5, sample: [5, 3, 7, 12],
    effect: 'film', effectStrength: 0.5, adjust: { contrast: 0.1, vignette: 0.3 },
    spec: {
      name: 'Parallax Glide', fps: 30, bpm: 96, audio: 'beat',
      scenes: bars(30, 96, [
        { caption: 'RISE', animation: 'zoom', scale: [1.25, 1.3], panY: [-0.1, 0.1], motionBlur: DB(0.5) },
        { caption: 'GLIDE', animation: 'zoom', scale: [1.3, 1.25], panX: [-0.1, 0.1], transition: 'whip', transitionFrames: 9, direction: 'left', motionBlur: DB(0.5) },
        { caption: 'FALL', animation: 'zoom', scale: [1.25, 1.3], panY: [0.1, -0.1], transition: 'whip', transitionFrames: 9, direction: 'down', motionBlur: DB(0.5) },
        { caption: 'SOAR', animation: 'orbit', scale: [1.2, 1.45], transition: 'whip', transitionFrames: 9, direction: 'up', motionBlur: RB(0.55) },
        { caption: 'LAND', animation: 'zoom', scale: [1.45, 1.05], transition: 'lightLeak', transitionFrames: 18, motionBlur: RB(0.5) },
      ]),
    },
  },
  {
    id: 'adv-chand-raat', category: 'advanced', accent: '#F6C453', ink: '#2A1A05', caption: 'urdu', sample: [1, 10, 6, 9],
    effect: 'golden', effectStrength: 0.5, adjust: { contrast: 0.12, vignette: 0.4 },
    spec: {
      name: 'Chand Raat Velocity · چاند رات', fps: 30, bpm: 96, audio: 'beat',
      scenes: bars(30, 96, [
        { caption: 'چاند رات', animation: 'zoom', scale: [1, 1.45], motionBlur: RB(0.7) },
        { caption: 'مہندی', animation: 'orbit', scale: [1.4, 1.15], panX: [-0.06, 0.06], transition: 'lightLeak', transitionFrames: 18, color: '#FFD27A', motionBlur: DB(0.45) },
        { caption: 'چوڑیاں', animation: 'zoom', scale: [1.1, 1.5], transition: 'spin', transitionFrames: 14, motionBlur: RB(0.75), fx: 'beatPulse' },
        { caption: 'رونق', animation: 'shake', scale: [1.5, 1.2], transition: 'flash', transitionFrames: 6, color: '#FFE9A8', motionBlur: DB(0.5) },
        { caption: 'عید مبارک', bars: 2, animation: 'zoom', scale: [1.2, 1.55], transition: 'shatter', transitionFrames: 24, shards: 72, gravity: 0.7, spin: 160, spread: 1.3, seed: 101, motionBlur: RB(0.6) },
      ]),
    },
  },
  {
    id: 'adv-wedding-glam', category: 'advanced', premium: true, accent: '#F2DDB7', ink: '#3A1E2A', caption: 'script', sample: [11, 2, 6],
    effect: 'film', effectStrength: 0.55, adjust: { warmth: 0.12, highlights: -0.08, vignette: 0.35 },
    spec: {
      name: 'Wedding Glam', fps: 30, bpm: 80, audio: 'beat',
      scenes: bars(30, 80, [
        { caption: 'Glam', animation: 'orbit', scale: [1.1, 1.3], panX: [-0.05, 0.05], motionBlur: DB(0.35) },
        { caption: 'the bride', animation: 'zoom', scale: [1.3, 1.08], panY: [0.04, -0.04], transition: 'lightLeak', transitionFrames: 24, color: '#FFE3C2', motionBlur: RB(0.4) },
        { caption: 'the groom', animation: 'orbit', scale: [1.08, 1.32], panX: [0.05, -0.05], transition: 'whip', transitionFrames: 10, direction: 'left', motionBlur: DB(0.45) },
        { caption: 'the vows', animation: 'zoom', scale: [1.32, 1.1], transition: 'slice', transitionFrames: 20, motionBlur: RB(0.4) },
        { caption: 'forever', animation: 'zoom', scale: [1.05, 1.35], transition: 'flash', transitionFrames: 10, color: '#FFF4E0', motionBlur: RB(0.45) },
      ]),
    },
  },
];

/* ------------------------------------------------------------------ captions */

interface CaptionLook { font: FontId; size: number; color: 'white' | 'accent' | 'ink'; letterSpacing?: number; box?: boolean; stroke?: boolean; glow?: boolean; in: NonNullable<TextAnimation['in']>; loop?: TextAnimation['loop'] }

const CAPTIONS: Record<CaptionStyleId, CaptionLook> = {
  impact: { font: 'Anton-Regular', size: 132, color: 'white', letterSpacing: 0.06, in: { id: 'zoomOut', durationMs: 420 }, loop: { id: 'pulse' } },
  neon: { font: 'Righteous-Regular', size: 116, color: 'accent', glow: true, in: { id: 'drop', durationMs: 700 }, loop: { id: 'breathe' } },
  elegant: { font: 'PlayfairDisplay', size: 92, color: 'white', letterSpacing: 0.08, in: { id: 'wipe', durationMs: 800 } },
  script: { font: 'GreatVibes-Regular', size: 124, color: 'accent', glow: true, in: { id: 'typewriter', durationMs: 1100 }, loop: { id: 'float' } },
  urdu: { font: 'Lalezar-Regular', size: 128, color: 'accent', glow: true, in: { id: 'pop', durationMs: 600 }, loop: { id: 'pulse' } },
  retro: { font: 'Lobster-Regular', size: 118, color: 'accent', stroke: true, in: { id: 'rotateIn', durationMs: 700 }, loop: { id: 'wobble' } },
  bold: { font: 'Poppins-Bold', size: 96, color: 'ink', box: true, in: { id: 'pop', durationMs: 500 }, loop: { id: 'pulse' } },
};

const isUrdu = (s: string) => /[؀-ۿ]/.test(s);

function caption(t: SceneTemplate, scene: Scene, startMs: number, lengthMs: number): TextItem | null {
  if (!scene.caption || t.frame) return null;
  const look = CAPTIONS[t.caption];
  const urdu = isUrdu(scene.caption);
  const color = look.color === 'white' ? '#FFFFFF' : look.color === 'accent' ? t.accent : t.ink;
  const shadow = { color: look.glow ? t.accent : '#000000', blurPx: look.glow ? 20 : 14, dx: 0, dy: look.glow ? 0 : 4 };
  const style: TextStyle = {
    font: urdu && !['Lalezar-Regular', 'NotoNastaliqUrdu', 'Amiri-Regular'].includes(look.font) ? 'Lalezar-Regular' : look.font,
    align: 'center',
    letterSpacing: urdu ? undefined : look.letterSpacing,
    background: look.box ? { color: t.accent, opacity: 0.95 } : null,
    stroke: look.stroke ? { color: '#FFFFFF', widthPx: 6 } : null,
    shadow: look.box ? null : shadow,
  };
  // Shaky scenes get shaky words; captions come in just after the cut and leave just before the next.
  const loop: TextAnimation['loop'] = scene.animation === 'shake' ? { id: 'shake' } : look.loop;
  const inMs = Math.min(look.in.durationMs, Math.round(lengthMs * 0.4));
  const long = scene.caption.length > 12;
  return {
    id: `caption-${scene.slot + 1}`, text: scene.caption, editable: true,
    startMs: startMs + Math.min(120, Math.round(lengthMs * 0.05)), endMs: startMs + lengthMs - 60,
    x: 0, y: t.captionY ?? 0, sizePx: Math.round(look.size * (long ? 0.72 : 1)), color, style,
    animation: { in: { id: look.in.id, durationMs: inMs }, out: { id: 'fade', durationMs: Math.min(220, Math.round(lengthMs * 0.1)) }, loop },
  };
}

/* ------------------------------------------------------------------ conversion */

const ms = (frames: number, fps: number) => Math.round((frames * 1000) / fps);

function clipFor(t: SceneTemplate, scene: Scene, index: number, fps: number, bpm: number | undefined, preview = false): Clip {
  const lengthMs = ms(scene.durationFrames, fps);
  const combo = scene.animation && scene.animation !== 'zoom' && (COMBO_IDS as readonly string[]).includes(scene.animation) ? (scene.animation as ComboId) : undefined;
  const animation: ClipAnimation = {
    motion: { scale: scene.scale ?? (scene.animation === 'zoom' ? [1, 1.15] : [1, 1]), panX: scene.panX ?? [0, 0], panY: scene.panY ?? [0, 0], ease: 'inOut' },
    ...(combo ? { combo: { id: combo } } : {}),
    ...(scene.flashFrames ? { flash: { durationMs: ms(scene.flashFrames, fps) } } : {}),
  };
  const transition: ClipTransition | undefined =
    index > 0 && scene.transition && scene.transition !== 'none'
      ? {
          id: scene.transition, durationMs: ms(scene.transitionFrames || 15, fps),
          ...(scene.color ? { color: scene.color } : {}), ...(scene.direction ? { direction: scene.direction } : {}),
          ...(scene.transition === 'shatter' ? { shards: scene.shards ?? 36, gravity: scene.gravity ?? 0.65, spin: scene.spin ?? 100, spread: scene.spread ?? 0.9, seed: scene.seed ?? 42 } : {}),
          ...(scene.transition === 'filmBurn' || scene.transition === 'glitch' ? { seed: scene.seed ?? index } : {}),
        }
      : undefined;
  return {
    id: `slot-${scene.slot + 1}`, kind: 'image', uri: (preview && t.coverHasFrame && t.cover) || t.slotImage || sampleUri(t.sample[index % t.sample.length]),
    startMs: 0, endMs: lengthMs, sourceDurationMs: lengthMs, sourceAspectRatio: 9 / 16,
    slot: { index: scene.slot + 1, kind: 'any', lengthMs },
    animation, transition,
    fx: scene.fx ? { id: scene.fx, intensity: scene.fxIntensity ?? 0.6, ...(scene.fx === 'beatPulse' ? { bpm: bpm ?? 120 } : {}) } : undefined,
    cameraBlur: scene.motionBlur && scene.motionBlur.enabled !== false && scene.motionBlur.intensity > 0
      ? { type: scene.motionBlur.type, intensity: Math.min(1, scene.motionBlur.intensity) }
      : undefined,
    effect: t.effect, effectStrength: t.effectStrength, adjust: t.adjust, background: { type: 'blur', blur: 4 },
  };
}

/** Built-in templates are exactly 15 s (src/features/templates/fill.ts TEMPLATE_MS). */
const MAX_MS = 15000;
const lengthOf = (_t: SceneTemplate) => MAX_MS; // every built-in template is exactly 15 s

/** preview = what the template card plays by default: a frame template shows its finished cover picture (frame already on it). Filled templates get the frame on the user's pictures. */
function project(t: SceneTemplate, preview = false): Project {
  const { spec } = t;
  // Exactly 15 s: longer designs are cut, shorter ones repeat their scenes (without repeating
  // captions) until 15 s. A last sliver under half a second joins the scene before it.
  const ordered = [...spec.scenes].sort((a, b) => a.startFrame - b.startFrame);
  const scenes: Scene[] = [];
  let frames = 0;
  const maxFrames = Math.round((MAX_MS / 1000) * spec.fps);
  for (let i = 0; frames < maxFrames; i++) {
    const sc = ordered[i % ordered.length];
    const left = maxFrames - frames;
    if (left < spec.fps / 2 && scenes.length) {
      scenes[scenes.length - 1].durationFrames += left;
      break;
    }
    const durationFrames = Math.min(sc.durationFrames, left);
    scenes.push({ ...sc, slot: i, durationFrames, ...(i >= ordered.length ? { caption: '' } : {}) });
    frames += durationFrames;
  }
  const video = scenes.map((s, i) => clipFor(t, s, i, spec.fps, spec.bpm, preview));
  const text: TextItem[] = [];
  let at = 0;
  scenes.forEach((s) => {
    const len = ms(s.durationFrames, spec.fps);
    const c = caption(t, s, at, len);
    if (c) text.push(c);
    at += len;
  });
  const total = at;
  const bpm = spec.bpm && BEATS.includes(spec.bpm) ? spec.bpm : undefined;
  const audio: AudioItem[] = spec.audio && bpm
    ? [{ id: 'music', uri: `asset:///template-music/beat-${bpm}.m4a`, name: `Cutly Beat ${bpm}`, startMs: 0, volume: 1, fadeOutMs: 800 }]
    : [];
  return {
    version: 2, id: t.id, name: spec.name, ratio: '9:16', createdAt: 0, updatedAt: 0, export: { height: 1080, fps: spec.fps >= 50 ? 60 : 30 },
    template: {
      id: t.id, name: spec.name, category: t.category, ratio: '9:16', durationMs: total, slotCount: video.length,
      premium: !!t.premium, version: 1, previewVideo: '', ...(t.cutoutBg ? { cutoutBackground: t.cutoutBg } : {}), cover: t.cover ?? sampleUri(t.sample[0]), ...(spec.bpm ? { bpm: spec.bpm } : {}),
    },
    tracks: {
      video, text, audio,
      stickers: t.frame && !(preview && t.coverHasFrame) ? [{ id: 'frame', src: t.frame, startMs: 0, endMs: total, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }] : [],
    },
  };
}

/* ------------------------------------------------------------------ exports */

export const SCENE_TEMPLATES: TemplateEntry[] = TEMPLATES.map((t, i) => ({
  id: t.id, name: t.spec.name, category: t.category, ratio: '9:16', durationMs: lengthOf(t), slotCount: project(t).tracks.video.length,
  premium: !!t.premium, coverUrl: t.cover ?? sampleUri(t.sample[0]), previewUrl: '', packageUrl: `builtin://${t.id}`, sizeBytes: 0, version: 1,
  order: -2000 + i,
}));

export const isSceneTemplate = (id: string) => TEMPLATES.some((t) => t.id === id);

/** Card text for T1: first caption, accent colour and caption font. */
export function sceneCard(id: string) {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t || t.cover) return undefined; // a finished cover already carries its own title
  const first = t.spec.scenes.find((s) => s.caption)?.caption ?? t.spec.name;
  const look = CAPTIONS[t.caption];
  return { title: first, sub: `${t.spec.scenes.length} SCENES${t.spec.bpm ? ` · ${t.spec.bpm} BPM` : ''}`, font: isUrdu(first) ? 'Lalezar-Regular' as FontId : look.font, accent: t.accent };
}

/** The template as shown before use (preview / feed). */
export function sceneTemplatePreview(id: string): Project {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) throw new Error('Unknown scene template');
  return project(t, true);
}

export function sceneTemplate(id: string): Project {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) throw new Error('Unknown scene template');
  return project(t);
}
