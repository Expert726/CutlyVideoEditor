import { create } from 'zustand';
import { clipLengthMs, type Clip, type ClipAdjust, type ClipAnimation, type ClipBackground, type ClipEffectId, type ClipMaskId, type ClipTransform, type Project, type Ratio, type StickerItem, type TextItem } from '../types/project';
import { MIN_TEXT_MS, clampTrim, moveItem, splitAt } from './projectEdits';

const uid = () => Math.random().toString(36).slice(2, 10);
const HISTORY_LIMIT = 50;

export const newProject = (): Project => ({
  version: 1,
  id: uid(),
  name: 'Untitled',
  ratio: '9:16',
  tracks: { video: [], text: [], stickers: [], audio: [] },
  export: { height: 1080, fps: 30 },
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

/** What is selected on the timeline (UI state: not saved, not in undo history). */
export type Selection = { kind: 'clip' | 'text' | 'sticker' | 'audio'; id: string } | null;

/**
 * Edits that take `record = false` are live gesture updates: call checkpoint() once when the
 * gesture starts, so the whole drag is ONE undo step.
 */
interface ProjectState {
  project: Project;
  past: Project[];
  future: Project[];
  selection: Selection;

  reset: () => void;
  setProject: (p: Project) => void;
  select: (s: Selection) => void;
  checkpoint: () => void;
  undo: () => void;
  redo: () => void;

  addClips: (clips: Omit<Clip, 'id'>[]) => void;
  removeClip: (id: string) => void;
  trimClip: (id: string, startMs: number, endMs: number, record?: boolean) => void;
  splitAt: (timelineMs: number) => boolean;
  moveClip: (from: number, to: number) => void;
  setRatio: (ratio: Ratio) => void;
  setClipTransform: (id: string, transform: Partial<ClipTransform>, record?: boolean) => void;
  setClipSpeed: (id: string, speed: number, keepPitch?: boolean) => void;
  setPhotoDuration: (id: string, durationMs: number) => void;
  /** Background behind one clip (black = remove). */
  setClipBackground: (id: string, background: ClipBackground) => void;
  /** Clip volume, 1 = 100% (0..10). record = false while a slider is dragged. */
  setClipVolume: (id: string, volume: number, record?: boolean) => void;
  /** Replace the clip's animation (undefined / empty = none). */
  setClipAnimation: (id: string, animation: ClipAnimation | undefined) => void;
  /** Replace the clip's colour effect (undefined = original). */
  setClipEffect: (id: string, effect: ClipEffectId | undefined) => void;
  setClipAdjust: (id: string, adjust: ClipAdjust | undefined) => void;
  setClipMask: (id: string, mask: ClipMaskId | undefined) => void;
  /** Copy of the clip right after it (selected). Later text / audio move by its length. */
  duplicateClip: (id: string) => void;
  /** Swap the clip's media, keeping its position, length (where possible), transform, background. */
  replaceClip: (id: string, media: Omit<Clip, 'id'>) => void;
  /** Same background on every clip, as one undo step. */
  applyBackgroundToAll: (background: ClipBackground) => void;
  upsertText: (t: Omit<TextItem, 'id'> & { id?: string }) => void;
  upsertSticker: (s: Omit<StickerItem, 'id'> & { id?: string }) => void;
  setStickerTiming: (id: string, startMs: number, endMs: number, record?: boolean) => void;
  setTextTiming: (id: string, startMs: number, endMs: number, record?: boolean) => void;
  /** Change some fields of a text item (record = false for live gesture updates). */
  updateText: (id: string, patch: Partial<Omit<TextItem, 'id'>>, record?: boolean) => void;
  /** New text at `atMs` (3 s, clamped to the video), selected. Returns its id. */
  addText: (atMs: number) => string;
  deleteSelection: () => void;
  setExport: (e: Partial<Project['export']>) => void;
}

const touch = (p: Project): Project => ({ ...p, updatedAt: Date.now() });

export const useProject = create<ProjectState>((set, get) => {
  /** Apply a new project; when `record`, the previous one goes on the undo stack. */
  const commit = (next: Project, record = true, extra: Partial<ProjectState> = {}) =>
    set((s) => ({
      project: touch(next),
      ...(record ? { past: [...s.past, s.project].slice(-HISTORY_LIMIT), future: [] } : {}),
      ...extra,
    }));
  const withTracks = (p: Project, tracks: Partial<Project['tracks']>): Project => ({ ...p, tracks: { ...p.tracks, ...tracks } });

  return {
    project: newProject(),
    past: [],
    future: [],
    selection: null,

    reset: () => set({ project: newProject(), past: [], future: [], selection: null }),
    setProject: (project) => set({ project, past: [], future: [], selection: null }),
    select: (selection) => set({ selection }),
    checkpoint: () => set((s) => ({ past: [...s.past, s.project].slice(-HISTORY_LIMIT), future: [] })),

    undo: () =>
      set((s) => {
        const prev = s.past[s.past.length - 1];
        if (!prev) return s;
        return { project: prev, past: s.past.slice(0, -1), future: [s.project, ...s.future], selection: null };
      }),
    redo: () =>
      set((s) => {
        const next = s.future[0];
        if (!next) return s;
        return { project: next, past: [...s.past, s.project], future: s.future.slice(1), selection: null };
      }),

    addClips: (clips) => {
      const p = get().project;
      commit(withTracks(p, { video: [...p.tracks.video, ...clips.map((c) => ({ ...c, id: uid() }))] }));
    },
    removeClip: (id) => {
      const p = get().project;
      commit(withTracks(p, { video: p.tracks.video.filter((c) => c.id !== id) }));
    },
    trimClip: (id, startMs, endMs, record = true) => {
      const p = get().project;
      const video = p.tracks.video.map((c) => (c.id === id ? { ...c, ...clampTrim(c, startMs, endMs) } : c));
      commit(withTracks(p, { video }), record);
    },
    splitAt: (ms) => {
      const res = splitAt(get().project, ms, uid);
      if (!res) return false;
      commit(res.project, true, { selection: { kind: 'clip', id: res.rightId } });
      return true;
    },
    moveClip: (from, to) => {
      const p = get().project;
      const video = moveItem(p.tracks.video, from, to);
      if (video !== p.tracks.video) commit(withTracks(p, { video }));
    },
    setRatio: (ratio) => commit({ ...get().project, ratio }),
    setClipTransform: (id, transform, record = true) => {
      const p = get().project;
      const video = p.tracks.video.map((c) => c.id === id ? {
        ...c,
        transform: { scale: 1, x: 0, y: 0, rotation: 0, flipX: false, ...c.transform, ...transform } as ClipTransform,
      } : c);
      commit(withTracks(p, { video }), record);
    },
    setClipSpeed: (id, speed, keepPitch = true) => {
      const p = get().project;
      const safeSpeed = Math.min(4, Math.max(0.25, speed));
      const index = p.tracks.video.findIndex((c) => c.id === id && c.kind === 'video');
      if (index < 0) return;
      const clip = p.tracks.video[index];
      const boundary = p.tracks.video.slice(0, index + 1).reduce((ms, c) => ms + clipLengthMs(c), 0);
      const changed = { ...clip, speed: safeSpeed, keepPitch };
      const delta = clipLengthMs(changed) - clipLengthMs(clip);
      const shift = <T extends { startMs: number }>(item: T): T => item.startMs >= boundary ? { ...item, startMs: item.startMs + delta } : item;
      commit(withTracks(p, {
        video: p.tracks.video.map((c, i) => i === index ? changed : c),
        text: p.tracks.text.map((t) => ({ ...shift(t), endMs: t.startMs >= boundary ? t.endMs + delta : t.endMs })),
        audio: p.tracks.audio.map(shift),
      }));
    },
    setPhotoDuration: (id, durationMs) => {
      const p = get().project;
      const duration = Math.min(10_000, Math.max(500, Math.round(durationMs)));
      const index = p.tracks.video.findIndex((c) => c.id === id && c.kind === 'image');
      if (index < 0) return;
      const clip = p.tracks.video[index];
      const boundary = p.tracks.video.slice(0, index + 1).reduce((ms, c) => ms + clipLengthMs(c), 0);
      const changed = { ...clip, startMs: 0, endMs: duration };
      const delta = clipLengthMs(changed) - clipLengthMs(clip);
      const shift = <T extends { startMs: number }>(item: T): T => item.startMs >= boundary ? { ...item, startMs: item.startMs + delta } : item;
      commit(withTracks(p, {
        video: p.tracks.video.map((c, i) => i === index ? changed : c),
        text: p.tracks.text.map((t) => ({ ...shift(t), endMs: t.startMs >= boundary ? t.endMs + delta : t.endMs })),
        audio: p.tracks.audio.map(shift),
      }));
    },
    upsertText: (t) => {
      const p = get().project;
      const id = t.id ?? uid();
      const exists = p.tracks.text.some((x) => x.id === id);
      const text = exists ? p.tracks.text.map((x) => (x.id === id ? { ...t, id } : x)) : [...p.tracks.text, { ...t, id }];
      commit(withTracks(p, { text }));
    },
    upsertSticker: (s) => {
      const p = get().project;
      const id = s.id ?? uid();
      const exists = p.tracks.stickers.some((x) => x.id === id);
      const stickers = exists ? p.tracks.stickers.map((x) => (x.id === id ? { ...s, id } : x)) : [...p.tracks.stickers, { ...s, id }];
      commit(withTracks(p, { stickers }), true, { selection: { kind: 'sticker', id } });
    },
    setStickerTiming: (id, startMs, endMs, record = true) => {
      const p = get().project;
      const s = Math.max(0, Math.round(startMs));
      const e = Math.max(s + MIN_TEXT_MS, Math.round(endMs));
      commit(withTracks(p, { stickers: p.tracks.stickers.map((x) => (x.id === id ? { ...x, startMs: s, endMs: e } : x)) }), record);
    },
    setTextTiming: (id, startMs, endMs, record = true) => {
      const p = get().project;
      const s = Math.max(0, Math.round(startMs));
      const e = Math.max(s + MIN_TEXT_MS, Math.round(endMs));
      commit(withTracks(p, { text: p.tracks.text.map((x) => (x.id === id ? { ...x, startMs: s, endMs: e } : x)) }), record);
    },
    updateText: (id, patch, record = true) => {
      const p = get().project;
      commit(withTracks(p, { text: p.tracks.text.map((x) => (x.id === id ? { ...x, ...patch } : x)) }), record);
    },
    addText: (atMs) => {
      const p = get().project;
      const total = p.tracks.video.reduce((ms, c) => ms + clipLengthMs(c), 0);
      const startMs = Math.max(0, Math.min(Math.round(atMs), total - MIN_TEXT_MS));
      const item: TextItem = {
        id: uid(),
        text: 'Your text',
        startMs,
        endMs: Math.max(startMs + MIN_TEXT_MS, Math.min(total, startMs + 3000)),
        x: 0,
        y: 0,
        sizePx: 80,
        color: '#FFFFFF',
        rotation: 0,
        style: { font: 'Poppins-Bold', align: 'center', stroke: null, background: null, shadow: { color: '#000000', blurPx: 6, dx: 0, dy: 3 } },
      };
      commit(withTracks(p, { text: [...p.tracks.text, item] }), true, { selection: { kind: 'text', id: item.id } });
      return item.id;
    },
    setClipVolume: (id, volume, record = true) => {
      const p = get().project;
      const v = Math.round(Math.min(10, Math.max(0, volume)) * 100) / 100;
      commit(withTracks(p, { video: p.tracks.video.map((c) => (c.id === id ? { ...c, volume: v === 1 ? undefined : v } : c)) }), record);
    },
    setClipAnimation: (id, animation) => {
      const p = get().project;
      const empty = !animation || (!animation.in && !animation.out && !animation.combo);
      commit(withTracks(p, { video: p.tracks.video.map((c) => (c.id === id ? { ...c, animation: empty ? undefined : animation } : c)) }));
    },
    setClipEffect: (id, effect) => {
      const p = get().project;
      commit(withTracks(p, { video: p.tracks.video.map((c) => (c.id === id ? { ...c, effect } : c)) }));
    },
    setClipAdjust: (id, adjust) => {
      const p = get().project;
      const neutral = !adjust || ((adjust.brightness ?? 0) === 0 && (adjust.contrast ?? 1) === 1 && (adjust.saturation ?? 1) === 1);
      commit(withTracks(p, { video: p.tracks.video.map((c) => (c.id === id ? { ...c, adjust: neutral ? undefined : adjust } : c)) }));
    },
    setClipMask: (id, mask) => {
      const p = get().project;
      commit(withTracks(p, { video: p.tracks.video.map((c) => (c.id === id ? { ...c, mask } : c)) }));
    },
    duplicateClip: (id) => {
      const p = get().project;
      const index = p.tracks.video.findIndex((c) => c.id === id);
      if (index < 0) return;
      const clip = p.tracks.video[index];
      const boundary = p.tracks.video.slice(0, index + 1).reduce((ms, c) => ms + clipLengthMs(c), 0);
      const delta = clipLengthMs(clip);
      const copy = { ...clip, id: uid() };
      const shift = <T extends { startMs: number }>(item: T): T => (item.startMs >= boundary ? { ...item, startMs: item.startMs + delta } : item);
      const video = [...p.tracks.video.slice(0, index + 1), copy, ...p.tracks.video.slice(index + 1)];
      commit(withTracks(p, {
        video,
        text: p.tracks.text.map((t) => ({ ...shift(t), endMs: t.startMs >= boundary ? t.endMs + delta : t.endMs })),
        stickers: p.tracks.stickers.map((t) => ({ ...shift(t), endMs: t.startMs >= boundary ? t.endMs + delta : t.endMs })),
        audio: p.tracks.audio.map(shift),
      }), true, { selection: { kind: 'clip', id: copy.id } });
    },
    replaceClip: (id, media) => {
      const p = get().project;
      const index = p.tracks.video.findIndex((c) => c.id === id);
      if (index < 0) return;
      const old = p.tracks.video[index];
      const oldLen = old.endMs - old.startMs;
      // Keep the same length when the new media is long enough (photos always can).
      const endMs = media.kind === 'image' ? oldLen : media.sourceDurationMs > 0 ? Math.min(media.sourceDurationMs, oldLen) : media.endMs;
      const next: Clip = {
        ...old,
        kind: media.kind,
        uri: media.uri,
        sourceDurationMs: media.kind === 'image' ? oldLen : media.sourceDurationMs,
        sourceAspectRatio: media.sourceAspectRatio,
        startMs: 0,
        endMs,
        speed: media.kind === 'image' ? undefined : old.speed,
      };
      commit(withTracks(p, { video: p.tracks.video.map((c, i) => (i === index ? next : c)) }));
    },
    setClipBackground: (id, background) => {
      const p = get().project;
      const bg = background.type === 'black' ? undefined : background;
      commit(withTracks(p, { video: p.tracks.video.map((c) => (c.id === id ? { ...c, background: bg } : c)) }));
    },
    applyBackgroundToAll: (background) => {
      const p = get().project;
      const bg = background.type === 'black' ? undefined : background;
      commit(withTracks(p, { video: p.tracks.video.map((c) => ({ ...c, background: bg })) }));
    },
    deleteSelection: () => {
      const { project: p, selection: sel } = get();
      if (!sel) return;
      const key = sel.kind === 'clip' ? 'video' : sel.kind === 'sticker' ? 'stickers' : sel.kind;
      const list = p.tracks[key] as { id: string }[];
      commit(withTracks(p, { [key]: list.filter((x) => x.id !== sel.id) }), true, { selection: null });
    },
    // Export settings are not part of undo history.
    setExport: (e) => commit({ ...get().project, export: { ...get().project.export, ...e } }, false),
  };
});
