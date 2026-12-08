// Project file format. The editor saves this, the engine renders it,
// and templates (Phase 4) are the same format with `slot: true` clips.

export type Ratio = '9:16' | '1:1' | '4:5' | '16:9' | '3:4' | 'original';

export interface ClipTransform {
  /** Multiplier on top of the canvas' default Fit presentation. */
  scale: number;
  /** Canvas-relative offset. 0,0 is centred; +/-1 moves by one frame. */
  x: number;
  y: number;
  /** Clockwise degrees. Values such as 90 are used for quarter-turns; free rotation is supported. */
  rotation: number;
  /** Reflect horizontally. */
  flipX?: boolean;
}

export interface Clip {
  id: string;
  kind: 'video' | 'image';
  uri: string;          // file://, content:// (asset:// for bundled samples)
  startMs: number;      // trim start inside the source (images: 0)
  endMs: number;        // trim end inside the source (images: display duration)
  sourceDurationMs: number;
  /** Display aspect ratio supplied by the picker, after its rotation metadata. */
  sourceAspectRatio?: number;
  transform?: ClipTransform;
  speed?: number;       // 0.25..4 for video; 1 = normal
  keepPitch?: boolean;  // video only, defaults to true
  /** What fills the canvas where the clip doesn't reach. Missing = black. */
  background?: ClipBackground;
  /** Clip sound level: 1 = 100%, 0..10 (0–1000%). Missing = 1. Video only. */
  volume?: number;
  /** In / Out / Combo animation. Missing = none. */
  animation?: ClipAnimation;
  /** Colour treatment applied to this clip. Missing = the original image. */
  effect?: ClipEffectId;
  /** How strongly the filter applies, 0..1. Missing = 1. */
  effectStrength?: number;
  /** Fine colour controls. Missing values use the neutral defaults. */
  adjust?: ClipAdjust;
  /** Shape crop for this clip. Missing = no mask. */
  mask?: ClipMaskId;
  /** 0..1 over what is behind the clip. Missing = 1. */
  opacity?: number;
  /** 0..1 frame-blend trail. Missing = 0. */
  motionBlur?: number;
  /** Simple noise reduction on the clip's sound (video only). */
  denoise?: boolean;
  /** Voice / sound effect on the clip's sound (video only). */
  audioEffect?: AudioEffectId;
  /** The clip's sound was moved to an audio item (Extract audio / Unlink): the clip itself is silent. */
  audioDetached?: boolean;
  /** Templates: this clip is replaced by the user's photo / video (T3). */
  slot?: ClipSlot;
  /** How this clip enters from the previous one (ignored on the first clip). Missing = hard cut. */
  transition?: ClipTransition;
  /** Whole-clip look effect (beat pulse, RGB split, VHS). Missing = none. */
  fx?: ClipFx;
  /**
   * Camera blur that follows the clip's own animation speed (CameraBlurEffect.kt): radial streaks
   * while it zooms, directional streaks along a pan / orbit / shake. Missing = none.
   */
  cameraBlur?: CameraBlur;
}

export interface CameraBlur {
  type: 'radial' | 'directional';
  /** 0..1 */
  intensity: number;
}

/**
 * Transitions (TransitionEffect.kt). The previous clip's last frame is frozen and animated over
 * the start of this clip, so durationMs is taken from the START of this clip.
 */
export const TRANSITION_IDS = ['flash', 'shatter', 'glitch', 'whip', 'zoomBlur', 'spin', 'lightLeak', 'filmBurn', 'slice'] as const;
export type TransitionId = (typeof TRANSITION_IDS)[number];
export interface ClipTransition {
  id: TransitionId;
  /** 100..3000, at most half the clip. */
  durationMs: number;
  /** flash / lightLeak colour. Default white / warm. */
  color?: string;
  /** whip: the direction the picture moves. Default 'left'. */
  direction?: 'left' | 'right' | 'up' | 'down';
  /** shatter: number of glass pieces (8..160), fall strength (0..2), spin in °/s, outward speed (0..3), random seed. */
  shards?: number;
  gravity?: number;
  spin?: number;
  spread?: number;
  seed?: number;
}

/** Whole-clip effects (ClipFxEffect.kt). beatPulse punches on every beat of `bpm` (timeline time). */
export const CLIP_FX_IDS = ['beatPulse', 'rgbSplit', 'vhs'] as const;
export type ClipFxId = (typeof CLIP_FX_IDS)[number];
export interface ClipFx {
  id: ClipFxId;
  /** 0..1, default 0.6. */
  intensity?: number;
  /** beatPulse only. Default 120. */
  bpm?: number;
}

/** Filters (Filters tool). Keep in sync with ClipColorEffect.kt. PRO ones show a lock badge (no paywall yet). */
export const CLIP_EFFECT_IDS = ['natural', 'warm', 'cool', 'film', 'vivid', 'bw', 'fade', 'golden', 'moody'] as const;
export const PRO_EFFECTS: readonly string[] = ['film', 'golden', 'moody'];
export type ClipEffectId = (typeof CLIP_EFFECT_IDS)[number];

/** Fine colour controls (Adjust tool). Every value is -1..1, 0 = neutral (project version 2). */
export interface ClipAdjust {
  brightness?: number;
  contrast?: number;
  saturation?: number;
  warmth?: number;
  highlights?: number;
  shadows?: number;
  vignette?: number;
  sharpen?: number;
}
export const ADJUST_KEYS = ['brightness', 'contrast', 'saturation', 'warmth', 'highlights', 'shadows', 'vignette', 'sharpen'] as const;

export const AUDIO_EFFECT_IDS = ['deep', 'chipmunk', 'robot', 'echo', 'telephone', 'megaphone'] as const;
export type AudioEffectId = (typeof AUDIO_EFFECT_IDS)[number];

export const CLIP_MASK_IDS = ['circle', 'rounded', 'diamond'] as const;
export type ClipMaskId = (typeof CLIP_MASK_IDS)[number];

export type BlurLevel = 1 | 2 | 3 | 4 | 5;

/** Keep in sync with android/.../engine/anim/ClipAnimation.kt. */
export const ANIM_IDS = ['fade', 'zoomIn', 'zoomOut', 'slideLeft', 'slideRight', 'slideUp', 'slideDown', 'rotate', 'blur'] as const;
export const COMBO_IDS = ['pendulum', 'wobble', 'pulse', 'shake', 'kenBurns', 'drift', 'orbit'] as const;
export type AnimId = (typeof ANIM_IDS)[number];
export type ComboId = (typeof COMBO_IDS)[number];

export interface ClipAnimation {
  in?: { id: AnimId; durationMs: number };
  out?: { id: AnimId; durationMs: number };
  /** Runs for the whole clip; replaces in / out. */
  combo?: { id: ComboId };
  /**
   * Custom move over the whole clip, from → to. Plays together with in / out and combo (orbit, shake…).
   * scale 1 = fit. panX / panY are fractions of the frame (+x right, +y up).
   */
  motion?: { scale?: [number, number]; panX?: [number, number]; panY?: [number, number]; ease?: 'linear' | 'inOut' | 'out' };
  /** Colour flash at the clip start, fading out over durationMs (e.g. 170 ≈ 5 frames at 30 fps). */
  flash?: { durationMs: number; color?: string };
}

export interface ClipBackground {
  type: 'black' | 'blur' | 'color' | 'image';
  blur?: BlurLevel;     // type 'blur', default 3
  color?: string;       // type 'color', #RRGGBB
  /** type 'image': asset:///backgrounds/pattern-01.jpg (bundled) or file://…/files/backgrounds/<hash>.jpg (copied photo) */
  imageUri?: string;
}

export interface TextItem {
  id: string;
  text: string;
  startMs: number;      // position on the timeline
  endMs: number;
  x: number;            // -1..1 (center = 0)
  y: number;            // -1..1 (top = 1)
  sizePx: number;       // font size in px at the export's 1080 px short side (preview scales it)
  color: string;        // #RRGGBB (text fill)
  /** Clockwise degrees around the text's centre. Missing = 0. */
  rotation?: number;
  /** Missing = default font, centred, no box / stroke / shadow (how old projects look). */
  style?: TextStyle;
  /** Timeline row / stacking: higher = drawn on top. Shared by text, stickers and overlays. */
  layer?: number;
  /** Templates: the user may change the words (T4 Quick edit). */
  editable?: boolean;
  /** In / Out / Loop animation of the text. Missing = static. */
  animation?: TextAnimation;
  /** Not drawn in preview or export (kept in the project, e.g. "Show text" off). Missing = shown. */
  hidden?: boolean;
}

/** Keep in sync with android/.../engine/text/TextAnimation.kt. */
export const TEXT_ANIM_IDS = ['fade', 'pop', 'drop', 'slideUp', 'slideDown', 'slideLeft', 'slideRight', 'zoomOut', 'rotateIn', 'typewriter', 'wipe'] as const;
export const TEXT_LOOP_IDS = ['pulse', 'float', 'wobble', 'shake', 'breathe'] as const;
export type TextAnimId = (typeof TEXT_ANIM_IDS)[number];
export type TextLoopId = (typeof TEXT_LOOP_IDS)[number];
export interface TextAnimation {
  in?: { id: TextAnimId; durationMs: number };
  out?: { id: TextAnimId; durationMs: number };
  /** Runs the whole time the text is on screen (combines with in / out). */
  loop?: { id: TextLoopId };
}

/** Font ids = file names in android/app/src/main/assets/fonts without ".ttf" ('default' = system font). */
export type FontId =
  | 'default' | 'Poppins-Bold' | 'Anton-Regular' | 'BebasNeue-Regular' | 'Pacifico-Regular'
  | 'Lobster-Regular' | 'Righteous-Regular' | 'AbrilFatface-Regular' | 'Bungee-Regular'
  | 'GreatVibes-Regular' | 'PressStart2P-Regular' | 'Lalezar-Regular' | 'NotoNaskhArabic'
  | 'Sora' | 'PlayfairDisplay' | 'Inter' | 'Amiri-Regular' | 'NotoNastaliqUrdu'
  | 'Montserrat' | 'DancingScript';

export interface TextStyle {
  font: FontId;
  align: 'left' | 'center' | 'right';
  /** Box behind the text. */
  background?: { color: string; opacity: number } | null;
  /** Outline; widthPx at 1080 like sizePx. */
  stroke?: { color: string; widthPx: number } | null;
  shadow?: { color: string; blurPx: number; dx: number; dy: number } | null;
  /** Letter spacing in em (0.25 = wide). Missing = 0. */
  letterSpacing?: number;
}

export interface StickerItem {
  id: string;
  src: string;
  startMs: number;
  endMs: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  /** Timeline row / stacking: higher = drawn on top. */
  layer?: number;
}

/** Picture-in-picture video on top of the main video (Overlay tool). */
export interface OverlayItem {
  id: string;
  kind: 'video';
  uri: string;
  startMs: number;           // position on the timeline
  sourceStartMs: number;     // trim inside the file
  sourceEndMs: number;
  sourceDurationMs: number;
  sourceAspectRatio?: number;
  x: number;                 // -1..1, centre of the overlay (0 = middle)
  y: number;                 // -1..1 (1 = top)
  /** Width as a fraction of the canvas width. */
  scale: number;
  /** Clockwise degrees. */
  rotation?: number;
  opacity?: number;          // 0..1, missing = 1
  volume?: number;           // 1 = 100%, 0..10
  /** Timeline row / stacking: higher = drawn on top. */
  layer?: number;
}

export const overlayLengthMs = (o: OverlayItem) => Math.max(0, o.sourceEndMs - o.sourceStartMs);

export interface AudioItem {
  id: string;
  uri: string;
  startMs: number;      // position on the timeline
  volume: number;       // 1 = 100%, 0..10 (older projects used 0..1, same meaning)
  /** Shown on the timeline (file name, or "Extracted audio"). */
  name?: string;
  /** Trim inside the source file. Missing = whole file. */
  sourceStartMs?: number;
  sourceEndMs?: number;
  fadeInMs?: number;
  fadeOutMs?: number;
}

/** A replaceable clip in a template. `transform` on the clip is the slot's framing. */
export interface ClipSlot {
  /** 1-based order shown to the user ("Slot 1"). */
  index: number;
  kind: 'photo' | 'video' | 'any';
  /** How long the slot plays on the timeline. */
  lengthMs: number;
}

/** Present only in templates (recipe.json). Paths are relative to the template zip. */
export interface TemplateInfo {
  id: string;
  name: string;
  category: string;
  ratio: Ratio;
  durationMs: number;
  slotCount: number;
  premium: boolean;
  /** 1, 2, 3 … bumped on every re-upload. */
  version: number;
  previewVideo: string; // 'preview.mp4'
  cover: string;        // 'cover.jpg'
  /** Music tempo: slot lengths and beat effects follow it. */
  bpm?: number;
  /** Built-in frame templates: picture the person is cut out onto when the user turns "Remove photo background" on. */
  cutoutBackground?: string;
}

/** Export sizes = the SHORT side in px ("1080p"). 2K = 1440, 4K = 2160. */
export const EXPORT_HEIGHTS = [270, 360, 480, 720, 1080, 1440, 2160] as const;
export type ExportHeight = (typeof EXPORT_HEIGHTS)[number];
export const exportHeightLabel = (h: number) => (h === 1440 ? '2K' : h === 2160 ? '4K' : `${h}p`);

export interface Project {
  /** 2 = filter ids + adjust ranges of Nov 2026 (older projects are migrated on open). */
  version: 1 | 2;
  id: string;
  name: string;
  ratio: Ratio;
  tracks: {
    video: Clip[];
    text: TextItem[];
    stickers: StickerItem[];
    audio: AudioItem[];
    /** Video picture-in-picture layers. Missing in older projects. */
    overlays?: OverlayItem[];
  };
  export: { height: ExportHeight; fps: 30 | 60 };
  /** Time of the frame used as the project's cover. Missing = first frame. */
  coverMs?: number;
  /** Beat markers on the timeline (ms), for snapping cuts to music. */
  beats?: number[];
  /** Set only in templates (recipe.json); removed when a template becomes a user project. */
  template?: TemplateInfo; // height = short side ("1080p"): 9:16 @1080 = 1080x1920
  createdAt: number;
  updatedAt: number;
}

export const clipLengthMs = (c: Clip) =>
  c.kind === 'image'
    ? Math.max(0, c.endMs - c.startMs)
    : Math.max(0, c.endMs - c.startMs) / (c.speed ?? 1);

export const projectLengthMs = (p: Project) =>
  p.tracks.video.reduce((sum, c) => sum + clipLengthMs(c), 0);

/** Length of an audio item on the timeline. `sourceMs` = file length when sourceEndMs is missing. */
export const audioLengthMs = (a: AudioItem, sourceMs = 0) =>
  Math.max(0, (a.sourceEndMs ?? sourceMs) - (a.sourceStartMs ?? 0));

const even = (n: number) => Math.max(2, Math.floor(n) - (Math.floor(n) % 2));
/** Output pixel size: same rules as CompositionBuilder.outputSize (export.height = short side). */
export function exportSize(p: Pick<Project, 'ratio' | 'tracks'>, short: number): { width: number; height: number } {
  const s = even(short);
  const long = even((s * 16) / 9);
  switch (p.ratio) {
    case '1:1': return { width: s, height: s };
    case '4:5': return { width: s, height: even((s * 5) / 4) };
    case '16:9': return { width: long, height: s };
    case '3:4': return { width: s, height: even((s * 4) / 3) };
    case 'original': {
      const a = p.tracks.video[0]?.sourceAspectRatio ?? 9 / 16;
      return a >= 1 ? { width: even(s * a), height: s } : { width: s, height: even(s / a) };
    }
    default: return { width: s, height: long };
  }
}
