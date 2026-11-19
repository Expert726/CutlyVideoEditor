// Project file format. The editor saves this, the engine renders it,
// and templates (Phase 4) are the same format with `slot: true` clips.

export type Ratio = '9:16' | '1:1' | '16:9';

export interface Clip {
  id: string;
  kind: 'video' | 'image';
  uri: string;          // file:// or content://
  startMs: number;      // trim start inside the source (images: 0)
  endMs: number;        // trim end inside the source (images: display duration)
  sourceDurationMs: number;
  speed?: number;       // 1 = normal (Phase 2)
  slot?: boolean;       // true = user replaces this in a template
}

export interface TextItem {
  id: string;
  text: string;
  startMs: number;      // position on the timeline
  endMs: number;
  x: number;            // -1..1 (center = 0)
  y: number;            // -1..1 (top = 1)
  sizePx: number;
  color: string;        // #RRGGBB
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
    audio: AudioItem[];
  };
  export: { height: 720 | 1080; fps: 30 | 60 };
  createdAt: number;
  updatedAt: number;
}

export const clipLengthMs = (c: Clip) => Math.max(0, c.endMs - c.startMs) / (c.speed ?? 1);

export const projectLengthMs = (p: Project) =>
  p.tracks.video.reduce((sum, c) => sum + clipLengthMs(c), 0);
