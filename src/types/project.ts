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
  /** Fine colour controls. Missing values use the neutral defaults. */
  adjust?: ClipAdjust;
  /** Shape crop for this clip. Missing = no mask. */
  mask?: ClipMaskId;
  slot?: boolean;       // true = user replaces this in a template
}

export const CLIP_EFFECT_IDS = ['mono', 'sepia', 'vivid', 'warm', 'cool', 'vintage'] as const;
export type ClipEffectId = (typeof CLIP_EFFECT_IDS)[number];

export interface ClipAdjust {
  /** -1..1; 0 is neutral. */
  brightness?: number;
  /** 0..2; 1 is neutral. */
  contrast?: number;
  /** 0..2; 1 is neutral. */
  saturation?: number;
}

export const CLIP_MASK_IDS = ['circle', 'rounded', 'diamond'] as const;
export type ClipMaskId = (typeof CLIP_MASK_IDS)[number];

export type BlurLevel = 1 | 2 | 3 | 4 | 5;

/** Keep in sync with android/.../engine/anim/ClipAnimation.kt. */
export const ANIM_IDS = ['fade', 'zoomIn', 'zoomOut', 'slideLeft', 'slideRight', 'slideUp', 'slideDown', 'rotate', 'blur'] as const;
export const COMBO_IDS = ['pendulum', 'wobble', 'pulse', 'shake'] as const;
export type AnimId = (typeof ANIM_IDS)[number];
export type ComboId = (typeof COMBO_IDS)[number];

export interface ClipAnimation {
  in?: { id: AnimId; durationMs: number };
  out?: { id: AnimId; durationMs: number };
  /** Runs for the whole clip; replaces in / out. */
  combo?: { id: ComboId };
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
}

/** Font ids = file names in android/app/src/main/assets/fonts without ".ttf" ('default' = system font). */
export type FontId =
  | 'default' | 'Poppins-Bold' | 'Anton-Regular' | 'BebasNeue-Regular' | 'Pacifico-Regular'
  | 'Lobster-Regular' | 'Righteous-Regular' | 'AbrilFatface-Regular' | 'Bungee-Regular'
  | 'GreatVibes-Regular' | 'PressStart2P-Regular' | 'Lalezar-Regular' | 'NotoNaskhArabic';

export interface TextStyle {
  font: FontId;
  align: 'left' | 'center' | 'right';
  /** Box behind the text. */
  background?: { color: string; opacity: number } | null;
  /** Outline; widthPx at 1080 like sizePx. */
  stroke?: { color: string; widthPx: number } | null;
  shadow?: { color: string; blurPx: number; dx: number; dy: number } | null;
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
}

export interface AudioItem {
  id: string;
  uri: string;
  startMs: number;
  volume: number;       // 0..1
}

export interface Project {
  version: 1;
  id: string;
  name: string;
  ratio: Ratio;
  tracks: {
    video: Clip[];
    text: TextItem[];
    stickers: StickerItem[];
    audio: AudioItem[];
  };
  export: { height: 720 | 1080; fps: 30 | 60 }; // height = short side ("1080p"): 9:16 @1080 = 1080x1920
  createdAt: number;
  updatedAt: number;
}

export const clipLengthMs = (c: Clip) =>
  c.kind === 'image'
    ? Math.max(0, c.endMs - c.startMs)
    : Math.max(0, c.endMs - c.startMs) / (c.speed ?? 1);

export const projectLengthMs = (p: Project) =>
  p.tracks.video.reduce((sum, c) => sum + clipLengthMs(c), 0);
