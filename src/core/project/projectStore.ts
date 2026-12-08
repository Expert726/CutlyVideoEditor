import { create } from 'zustand';
import { clipLengthMs, type Clip, type ClipAdjust, type ClipAnimation, type ClipBackground, type ClipEffectId, type ClipMaskId, type ClipTransform, type AudioItem, type OverlayItem, type Project, type Ratio, type StickerItem, type TextItem } from './types';
import { MIN_TEXT_MS, clampTrim, clipOffsets, migrateProject, moveItem, normalizeLayers, splitAt, type LayerKind } from './projectEdits';
import { getSetting } from '@core/engine/VideoEngine';
import {
  isPromoOutroUri,
  PROMO_OUTRO_DURATION_MS,
  PROMO_OUTRO_LEGACY_URI,
  PROMO_OUTRO_TEXT_PREFIX,
  promoOutroUri,
} from './promoOutro';

const uid = () => Math.random().toString(36).slice(2, 10);
const HISTORY_LIMIT = 50;

export const newProject = (): Project => ({
  version: 2,
  id: uid(),
  name: 'Untitled',
  ratio: '9:16',
  tracks: { video: [], text: [], stickers: [], audio: [] },
  export: { height: 720, fps: 30 },
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

/** What is selected on the timeline (UI state: not saved, not in undo history). */
export type Selection = { kind: 'clip' | 'text' | 'sticker' | 'audio' | 'overlay'; id: string } | null;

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
  setProject: (p: Project, addPromoOutro?: boolean) => void;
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
  /** Small per-clip settings (opacity, motion blur, noise reduction, sound effect). */
  setClipFields: (id: string, patch: Partial<Pick<Clip, 'opacity' | 'motionBlur' | 'denoise' | 'audioEffect' | 'effectStrength' | 'slot'>>, record?: boolean) => void;
  /** Same speed on every video clip (one undo step); later items keep their place relative to the clips. */
  setSpeedAll: (speed: number, keepPitch: boolean) => void;
  /** Copy one clip's filter, strength and adjust settings to every clip (one undo step). */
  applyLookToAll: (fromId: string) => void;
  /** Timeline "Mute clip": silence every clip, or bring their sound back. */
  toggleMuteAll: () => void;
  /** Freeze frame: cut the clip at `atMs` and insert a photo of that frame (`frameUri`) for `holdMs`. */
  freezeFrame: (id: string, atMs: number, frameUri: string, aspect: number | undefined, holdMs?: number) => boolean;
  /** Move the clip's sound to its own audio item (clip becomes silent). Returns false for sped-up clips. */
  extractAudio: (id: string) => boolean;
  /** Add a music / sound item on the timeline (selected). */
  addAudio: (a: Omit<AudioItem, 'id'>) => void;
  /** Change an audio item (record = false while dragging). */
  updateAudio: (id: string, patch: Partial<Omit<AudioItem, 'id'>>, record?: boolean) => void;
  setCover: (ms: number | undefined) => void;
  /** Add a beat marker at `ms`, or remove the one within 150 ms of it. */
  toggleBeat: (ms: number) => void;
  clearBeats: () => void;
  /** Move a text / sticker / overlay to another timeline row (it moves up again if that row is busy). */
  setItemLayer: (kind: LayerKind, id: string, layer: number) => void;
  /** Add a picture-in-picture video (selected). */
  addOverlayVideo: (o: Omit<OverlayItem, 'id'>) => void;
  /** Change a video overlay (record = false while dragging on the preview). */
  updateOverlay: (id: string, patch: Partial<Omit<OverlayItem, 'id'>>, record?: boolean) => void;
  /** Copy of the clip right after it (selected). Later text / audio move by its length. */
  duplicateClip: (id: string) => void;
  /** Swap the clip's media, keeping its position, length (where possible), transform, background. */
  replaceClip: (id: string, media: Omit<Clip, 'id'>) => void;
  /** Replaces several clips (matched by id) in one step: one undo, one save. */
  updateClips: (clips: Clip[]) => void;
  /** Same background on every clip, as one undo step. */
  applyBackgroundToAll: (background: ClipBackground) => void;
  upsertText: (t: Omit<TextItem, 'id'> & { id?: string }) => void;
  upsertSticker: (s: Omit<StickerItem, 'id'> & { id?: string }) => void;
  setStickerTiming: (id: string, startMs: number, endMs: number, record?: boolean) => void;
  /** Change a sticker (record = false for live preview gestures; call checkpoint() first). */
  updateSticker: (id: string, patch: Partial<Omit<StickerItem, 'id'>>, record?: boolean) => void;
  setTextTiming: (id: string, startMs: number, endMs: number, record?: boolean) => void;
  /** Change some fields of a text item (record = false for live gesture updates). */
  updateText: (id: string, patch: Partial<Omit<TextItem, 'id'>>, record?: boolean) => void;
  /** New text at `atMs` (3 s, clamped to the video), selected. Returns its id. */
  addText: (atMs: number) => string;
  deleteSelection: () => void;
  setExport: (e: Partial<Project['export']>) => void;
}

// Every edit also re-checks layer rows, so overlapping texts / stickers / overlays never share a row.
const touch = (p: Project): Project => normalizeLayers({ ...p, updatedAt: Date.now() });

function removeClipFromProject(project: Project, id: string): Project {
  const index = project.tracks.video.findIndex((c) => c.id === id);
  if (index < 0) return project;
  const clip = project.tracks.video[index];
  const duration = clipLengthMs(clip);
  const boundary = clipOffsets(project.tracks.video)[index] + duration;
  const isOutro = isPromoOutroUri(clip.uri);
  const shift = <T extends { startMs: number }>(item: T): T =>
    item.startMs >= boundary ? { ...item, startMs: item.startMs - duration } : item;
  return {
    ...project,
    tracks: {
      ...project.tracks,
      video: project.tracks.video.filter((c) => c.id !== id),
      text: project.tracks.text
        .filter((t) => !isOutro || !t.id.startsWith(PROMO_OUTRO_TEXT_PREFIX))
        .map((t) => ({ ...shift(t), endMs: t.startMs >= boundary ? t.endMs - duration : t.endMs })),
      stickers: project.tracks.stickers.map((s) => ({ ...shift(s), endMs: s.startMs >= boundary ? s.endMs - duration : s.endMs })),
      audio: project.tracks.audio.map(shift),
      ...(project.tracks.overlays ? { overlays: project.tracks.overlays.map(shift) } : {}),
    },
  };
}

function addPromoOutro(project: Project): Project {
  if (!project.tracks.video.length || project.tracks.video.some((clip) => isPromoOutroUri(clip.uri))) return project;
  const startMs = project.tracks.video.reduce((sum, clip) => sum + clipLengthMs(clip), 0);
  const uri = promoOutroUri(project);
  const sourceAspectRatio = uri.includes('16:9') ? 16 / 9 : 9 / 16;
  const canvasAspectRatio = project.ratio === '16:9'
    ? 16 / 9
    : project.ratio === '1:1'
      ? 1
      : project.ratio === '4:5'
        ? 4 / 5
        : project.ratio === '3:4'
          ? 3 / 4
          : project.ratio === 'original'
            ? project.tracks.video[0]?.sourceAspectRatio ?? 9 / 16
            : 9 / 16;
  const outro: Clip = {
    id: uid(),
    kind: 'image',
    uri,
    startMs: 0,
    endMs: PROMO_OUTRO_DURATION_MS,
    sourceDurationMs: PROMO_OUTRO_DURATION_MS,
    sourceAspectRatio,
    transform: {
      scale: Math.max(canvasAspectRatio / sourceAspectRatio, sourceAspectRatio / canvasAspectRatio),
      x: 0,
      y: 0,
      rotation: 0,
    },
    animation: { in: { id: 'fade', durationMs: 650 } },
  };
  return {
    ...project,
    tracks: {
      ...project.tracks,
      video: [...project.tracks.video, outro],
    },
  };
}

function migratePromoOutro(project: Project): Project {
  const outroUri = promoOutroUri(project);
  let changed = false;
  const video = project.tracks.video.map((clip) => {
    if (!isPromoOutroUri(clip.uri)) return clip;
    changed = true;
    const sourceAspectRatio = outroUri.includes('16:9') ? 16 / 9 : 9 / 16;
    const canvasAspectRatio = project.ratio === '16:9'
      ? 16 / 9
      : project.ratio === '1:1'
        ? 1
        : project.ratio === '4:5'
          ? 4 / 5
          : project.ratio === '3:4'
            ? 3 / 4
            : project.ratio === 'original'
              ? project.tracks.video[0]?.sourceAspectRatio ?? 9 / 16
              : 9 / 16;
    return {
      ...clip,
      uri: outroUri,
      startMs: 0,
      endMs: PROMO_OUTRO_DURATION_MS,
      sourceDurationMs: PROMO_OUTRO_DURATION_MS,
      speed: undefined,
      sourceAspectRatio,
      background: undefined,
      transform: {
        scale: Math.max(canvasAspectRatio / sourceAspectRatio, sourceAspectRatio / canvasAspectRatio),
        x: 0,
        y: 0,
        rotation: 0,
      },
    };
  });
  const text = project.tracks.text.filter((item) => !item.id.startsWith(PROMO_OUTRO_TEXT_PREFIX));
  if (text.length !== project.tracks.text.length) changed = true;
  return changed ? { ...project, tracks: { ...project.tracks, video, text } } : project;
}

export const useProject = create<ProjectState>((set, get) => {
  let addOutroToNextMediaImport = true;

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

    reset: () => {
      addOutroToNextMediaImport = true;
      const project = newProject();
      set({ project, past: [], future: [], selection: null });
      Promise.all([getSetting('settings.resolution'), getSetting('settings.fps')]).then(([resolution, fps]) => {
        const current = get().project;
        if (current.id !== project.id || current.export !== project.export) return;
        set({ project: { ...current, export: { height: resolution === '1080p' ? 1080 : 720, fps: fps === '60' ? 60 : 30 } } });
      });
    },
    setProject: (project, includePromoOutro = false) => {
      addOutroToNextMediaImport = false;
      const loaded = normalizeLayers(migratePromoOutro(migrateProject(project)));
      set({ project: normalizeLayers(includePromoOutro ? addPromoOutro(loaded) : loaded), past: [], future: [], selection: null });
    },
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
      if (!clips.length) return;
      const added: Clip[] = clips.map((c) => ({ ...c, id: uid() }));
      const outroIndex = p.tracks.video.findIndex((c) => isPromoOutroUri(c.uri));

      if (p.tracks.video.length === 0 && addOutroToNextMediaImport) {
        addOutroToNextMediaImport = false;
        commit(addPromoOutro(withTracks(p, { video: added })));
        return;
      }

      addOutroToNextMediaImport = false;
      if (outroIndex >= 0) {
        const insertAtMs = clipOffsets(p.tracks.video)[outroIndex];
        const addedDuration = added.reduce((sum, c) => sum + clipLengthMs(c), 0);
        const shift = <T extends { startMs: number }>(item: T): T =>
          item.startMs >= insertAtMs ? { ...item, startMs: item.startMs + addedDuration } : item;
        const video = [...p.tracks.video.slice(0, outroIndex), ...added, ...p.tracks.video.slice(outroIndex)];
        commit(withTracks(p, {
          video,
          text: p.tracks.text.map((t) => ({ ...shift(t), endMs: t.startMs >= insertAtMs ? t.endMs + addedDuration : t.endMs })),
          stickers: p.tracks.stickers.map((s) => ({ ...shift(s), endMs: s.startMs >= insertAtMs ? s.endMs + addedDuration : s.endMs })),
          audio: p.tracks.audio.map(shift),
          ...(p.tracks.overlays ? { overlays: p.tracks.overlays.map(shift) } : {}),
        }));
        return;
      }

      commit(withTracks(p, { video: [...p.tracks.video, ...added] }));
    },
    removeClip: (id) => {
      commit(removeClipFromProject(get().project, id));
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
    updateSticker: (id, patch, record = true) => {
      const p = get().project;
      commit(withTracks(p, { stickers: p.tracks.stickers.map((x) => (x.id === id ? { ...x, ...patch } : x)) }), record);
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
      const empty = !animation || (!animation.in && !animation.out && !animation.combo && !animation.motion && !animation.flash);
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
    setClipFields: (id, patch, record = true) => {
      const p = get().project;
      commit(withTracks(p, { video: p.tracks.video.map((c) => (c.id === id ? { ...c, ...patch } : c)) }), record);
    },
    setSpeedAll: (speed, keepPitch) => {
      const p = get().project;
      const safe = Math.min(4, Math.max(0.25, speed));
      const video = p.tracks.video.map((c) => (c.kind === 'video' ? { ...c, speed: safe, keepPitch } : c));
      // Map every timeline time from the old clip layout to the new one (same spot inside the same clip).
      const oldOffs = clipOffsets(p.tracks.video);
      const newOffs = clipOffsets(video);
      const map = (t: number) => {
        const i = p.tracks.video.findIndex((c, k) => t < oldOffs[k] + clipLengthMs(c));
        if (i < 0) return Math.round(t - (oldOffs.at(-1)! + clipLengthMs(p.tracks.video.at(-1)!)) + newOffs.at(-1)! + clipLengthMs(video.at(-1)!));
        const f = (t - oldOffs[i]) / Math.max(1, clipLengthMs(p.tracks.video[i]));
        return Math.round(newOffs[i] + f * clipLengthMs(video[i]));
      };
      const span = <T extends { startMs: number; endMs: number }>(x: T): T => ({ ...x, startMs: map(x.startMs), endMs: Math.max(map(x.startMs) + MIN_TEXT_MS, map(x.endMs)) });
      commit({
        ...p,
        beats: p.beats?.map(map),
        coverMs: p.coverMs != null ? map(p.coverMs) : undefined,
        tracks: {
          ...p.tracks,
          video,
          text: p.tracks.text.map(span),
          stickers: p.tracks.stickers.map(span),
          audio: p.tracks.audio.map((a) => ({ ...a, startMs: map(a.startMs) })),
          ...(p.tracks.overlays ? { overlays: p.tracks.overlays.map((o) => ({ ...o, startMs: map(o.startMs) })) } : {}),
        },
      });
    },
    applyLookToAll: (fromId) => {
      const p = get().project;
      const src = p.tracks.video.find((c) => c.id === fromId);
      if (!src) return;
      commit(withTracks(p, { video: p.tracks.video.map((c) => ({ ...c, effect: src.effect, effectStrength: src.effectStrength, adjust: src.adjust })) }));
    },
    toggleMuteAll: () => {
      const p = get().project;
      const allMuted = p.tracks.video.every((c) => c.kind === 'image' || c.volume === 0);
      commit(withTracks(p, { video: p.tracks.video.map((c) => (c.kind === 'video' ? { ...c, volume: allMuted ? undefined : 0 } : c)) }));
    },
    freezeFrame: (id, atMs, frameUri, aspect, holdMs = 3000) => {
      let p = get().project;
      const offs = clipOffsets(p.tracks.video);
      let index = p.tracks.video.findIndex((c) => c.id === id);
      if (index < 0) return false;
      // Cut first (unless the playhead sits on the clip's edge), then insert after the left part.
      const res = splitAt(p, atMs, uid);
      if (res) {
        p = res.project;
        index = p.tracks.video.findIndex((c) => c.id === res.leftId);
      } else if (atMs <= offs[index] + 100) {
        index -= 1; // at the clip start: freeze goes before it
      }
      const boundary = p.tracks.video.slice(0, index + 1).reduce((ms, c) => ms + clipLengthMs(c), 0);
      const src = p.tracks.video[Math.max(0, index)] ?? p.tracks.video[0];
      const frame: Clip = {
        id: uid(), kind: 'image', uri: frameUri, startMs: 0, endMs: holdMs, sourceDurationMs: holdMs,
        sourceAspectRatio: aspect, transform: src.transform, background: src.background,
      };
      const shift = <T extends { startMs: number; endMs?: number }>(item: T): T =>
        item.startMs >= boundary ? { ...item, startMs: item.startMs + holdMs, ...(item.endMs != null ? { endMs: item.endMs + holdMs } : {}) } : item;
      const video = [...p.tracks.video.slice(0, index + 1), frame, ...p.tracks.video.slice(index + 1)];
      commit(withTracks(p, { video, text: p.tracks.text.map(shift), stickers: p.tracks.stickers.map(shift), audio: p.tracks.audio.map(shift) }), true, { selection: { kind: 'clip', id: frame.id } });
      return true;
    },
    extractAudio: (id) => {
      const p = get().project;
      const index = p.tracks.video.findIndex((c) => c.id === id);
      const c = p.tracks.video[index];
      if (!c || c.kind !== 'video' || (c.speed ?? 1) !== 1 || c.audioDetached) return false;
      const startMs = clipOffsets(p.tracks.video)[index];
      const item: AudioItem = { id: uid(), uri: c.uri, startMs, volume: c.volume ?? 1, name: 'Extracted audio', sourceStartMs: c.startMs, sourceEndMs: c.endMs };
      commit(withTracks(p, {
        video: p.tracks.video.map((x) => (x.id === id ? { ...x, audioDetached: true } : x)),
        audio: [...p.tracks.audio, item],
      }), true, { selection: { kind: 'audio', id: item.id } });
      return true;
    },
    addAudio: (a) => {
      const p = get().project;
      const item: AudioItem = { ...a, id: uid() };
      commit(withTracks(p, { audio: [...p.tracks.audio, item] }), true, { selection: { kind: 'audio', id: item.id } });
    },
    updateAudio: (id, patch, record = true) => {
      const p = get().project;
      commit(withTracks(p, { audio: p.tracks.audio.map((a) => (a.id === id ? { ...a, ...patch } : a)) }), record);
    },
    setCover: (ms) => commit({ ...get().project, coverMs: ms == null ? undefined : Math.max(0, Math.round(ms)) }),
    toggleBeat: (ms) => {
      const p = get().project;
      const beats = p.beats ?? [];
      const near = beats.findIndex((b) => Math.abs(b - ms) <= 150);
      const next = near >= 0 ? beats.filter((_, i) => i !== near) : [...beats, Math.round(ms)].sort((a, b) => a - b);
      commit({ ...p, beats: next.length ? next : undefined });
    },
    clearBeats: () => commit({ ...get().project, beats: undefined }),
    setItemLayer: (kind, id, layer) => {
      const p = get().project;
      const l = Math.max(0, Math.round(layer));
      if (kind === 'text') commit(withTracks(p, { text: p.tracks.text.map((t) => (t.id === id ? { ...t, layer: l } : t)) }));
      else if (kind === 'sticker') commit(withTracks(p, { stickers: p.tracks.stickers.map((t) => (t.id === id ? { ...t, layer: l } : t)) }));
      else commit(withTracks(p, { overlays: (p.tracks.overlays ?? []).map((t) => (t.id === id ? { ...t, layer: l } : t)) }));
    },
    addOverlayVideo: (o) => {
      const p = get().project;
      const item: OverlayItem = { ...o, id: uid() };
      commit(withTracks(p, { overlays: [...(p.tracks.overlays ?? []), item] }), true, { selection: { kind: 'overlay', id: item.id } });
    },
    updateOverlay: (id, patch, record = true) => {
      const p = get().project;
      commit(withTracks(p, { overlays: (p.tracks.overlays ?? []).map((o) => (o.id === id ? { ...o, ...patch } : o)) }), record);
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
    updateClips: (clips) => {
      const p = get().project;
      const byId = new Map(clips.map((c) => [c.id, c]));
      commit(withTracks(p, { video: p.tracks.video.map((c) => byId.get(c.id) ?? c) }));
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
      if (sel.kind === 'clip') {
        commit(removeClipFromProject(p, sel.id), true, { selection: null });
        return;
      }
      const key = sel.kind === 'sticker' ? 'stickers' : sel.kind === 'overlay' ? 'overlays' : sel.kind;
      const list = (p.tracks[key] ?? []) as { id: string }[];
      commit(withTracks(p, { [key]: list.filter((x) => x.id !== sel.id) }), true, { selection: null });
    },
    // Export settings are not part of undo history.
    setExport: (e) => commit({ ...get().project, export: { ...get().project.export, ...e } }, false),
  };
});
