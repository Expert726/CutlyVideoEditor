import { create } from 'zustand';
import type { Clip, Project, Ratio } from '@core/project/types';
import type { TemplateEntry } from '@core/templates/types';

// Template + the user's media → a normal project (same engine for preview, export and the full
// editor). Slot clips keep their `slot` marker so T4 Quick edit can find them again.

export type SlotMedia = Omit<Clip, 'id'>;

const RATIO: Record<Exclude<Ratio, 'original'>, number> = { '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9, '3:4': 3 / 4 };
export const canvasAspectOf = (p: Project) =>
  p.ratio === 'original' ? p.tracks.video[0]?.sourceAspectRatio ?? 9 / 16 : RATIO[p.ratio];

/** Fill: the media covers the whole frame (crops the overflow). */
export const fillScale = (sourceAspect: number | undefined, canvasAspect: number) => {
  const src = sourceAspect ?? canvasAspect;
  return Math.max(src / canvasAspect, canvasAspect / src);
};

/** Does this media fit the slot's kind? */
export const fitsSlot = (slotKind: 'photo' | 'video' | 'any', m: SlotMedia) =>
  slotKind === 'any' || (slotKind === 'photo' ? m.kind === 'image' : m.kind === 'video');

/** Puts the media into a slot clip: Fill framing, slot length (videos: first N seconds). */
export function placeInSlot(slotClip: Clip, m: SlotMedia, canvasAspect: number): Clip {
  const len = slotClip.slot!.lengthMs;
  const isVideo = m.kind === 'video';
  const dur = m.sourceDurationMs || len;
  const need = len * (slotClip.speed ?? 1); // source ms one slot plays
  const from = isVideo ? Math.max(0, Math.min(m.startMs ?? 0, dur - need)) : 0;
  return {
    ...slotClip,
    kind: m.kind,
    uri: m.uri,
    sourceDurationMs: isVideo ? dur : len,
    sourceAspectRatio: m.sourceAspectRatio,
    // Videos: the chosen part (m.startMs), kept inside the source.
    startMs: from,
    endMs: isVideo ? Math.min(from + need, dur) : len,
    speed: isVideo ? slotClip.speed : undefined,
    transform: { scale: fillScale(m.sourceAspectRatio, canvasAspect), x: 0, y: 0, rotation: 0 },
  };
}

const uid = () => Math.random().toString(36).slice(2, 10);

/** Source ms a video plays in this slot (slot length × slot speed). */
export const slotSourceMs = (slotClip: Clip) => slotClip.slot!.lengthMs * (slotClip.speed ?? 1);

/**
 * "Add all at once": puts the picked media into the EMPTY slots, in order.
 * More (or as many) items than slots → one item per slot.
 * Fewer items → photos take one slot each and videos share the remaining slots in proportion to
 * their length, as back-to-back parts (one 15 s video → 0–2.5 s, 2.5–5 s … across 6 slots).
 * Slots that can't be filled stay empty (the user taps them later).
 */
export function spreadOverSlots(
  emptySlots: Clip[],
  picked: SlotMedia[],
): { assigned: Record<number, SlotMedia>; rejected: number[]; tooShort: number[] } {
  const assigned: Record<number, SlotMedia> = {};
  const rejected: number[] = [];
  const tooShort: number[] = [];
  if (!emptySlots.length || !picked.length) return { assigned, rejected, tooShort };

  // How many slots each item gets.
  const quota = picked.map(() => 1);
  if (picked.length < emptySlots.length) {
    const videos = picked.map((m, i) => ({ m, i })).filter(({ m }) => m.kind === 'video');
    const extra = emptySlots.length - picked.length;
    const total = videos.reduce((sum, { m }) => sum + m.sourceDurationMs, 0);
    if (videos.length && total > 0) {
      let given = 0;
      for (const { m, i } of videos) {
        const share = Math.floor((extra * m.sourceDurationMs) / total);
        quota[i] += share;
        given += share;
      }
      // Rounding leftovers go to the longest videos.
      const byLength = [...videos].sort((a, b) => b.m.sourceDurationMs - a.m.sourceDurationMs);
      for (let k = 0; given < extra; k = (k + 1) % byLength.length, given++) quota[byLength[k].i] += 1;
    }
  }

  let slot = 0;
  picked.forEach((m, i) => {
    let cursor = m.kind === 'video' ? m.startMs ?? 0 : 0; // next unused source ms (from the chosen start)
    for (let n = 0; n < quota[i] && slot < emptySlots.length; n++) {
      const s = emptySlots[slot];
      const index = s.slot!.index;
      if (!fitsSlot(s.slot!.kind, m)) {
        rejected.push(index);
        slot++;
        continue;
      }
      if (m.kind !== 'video') {
        assigned[index] = m;
        slot++;
        continue;
      }
      const need = slotSourceMs(s);
      if (m.sourceDurationMs < need) {
        tooShort.push(index);
        slot++;
        break;
      }
      // Out of footage (a little tolerance so 14.98 s still fills six 2.5 s slots).
      if (m.sourceDurationMs - cursor < need * 0.85) break;
      assigned[index] = { ...m, startMs: Math.min(cursor, m.sourceDurationMs - need) };
      cursor += need;
      slot++;
    }
  });
  return { assigned, rejected, tooShort };
}

export function fillTemplate(template: Project, media: Record<number, SlotMedia>): Project {
  const aspect = canvasAspectOf(template);
  const now = Date.now();
  const { template: info, ...rest } = template;
  return {
    ...rest,
    id: uid(),
    name: info?.name ?? template.name,
    version: 2,
    createdAt: now,
    updatedAt: now,
    tracks: {
      ...template.tracks,
      video: template.tracks.video.map((c) => {
        const m = c.slot ? media[c.slot.index] : undefined;
        return m ? placeInSlot(c, m, aspect) : c;
      }),
    },
  };
}

/**
 * One photo / video placed into several scenes (in order), keeping each scene's style.
 * A video continues part after part from m.startMs, back to it when the footage ends; a video
 * shorter than a scene plays slowed down to fit. Used when the user replaces or re-trims an item.
 */
export function placeAcross(sceneClips: Clip[], m: SlotMedia, canvasAspect: number): Clip[] {
  const begin = m.kind === 'video' ? m.startMs ?? 0 : 0;
  let cursor = begin;
  return sceneClips.map((sc) => {
    const scene = { ...sc, speed: sc.speed && sc.speed >= 1 ? sc.speed : undefined }; // drop an earlier slow-down
    const keep = { ...scene, id: sc.id };
    if (m.kind !== 'video') return placeInSlot(keep, m, canvasAspect);
    const need = slotSourceMs(scene);
    if (m.sourceDurationMs - begin >= need) {
      if (cursor + need > m.sourceDurationMs) cursor = begin;
      const placed = placeInSlot(keep, { ...m, startMs: cursor }, canvasAspect);
      cursor += need;
      return placed;
    }
    return placeInSlot({ ...keep, speed: Math.max(0.25, m.sourceDurationMs / sc.slot!.lengthMs) }, { ...m, startMs: 0 }, canvasAspect);
  });
}

/** Every built-in template makes exactly this much video. */
export const TEMPLATE_MS = 15000;
/** Most of one video a built-in template can use. */
export const SCENE_MAX_MS = TEMPLATE_MS;

/**
 * Built-in templates (scene + look styles) with ANY number of photos / videos. The result is
 * always the full template (15 s) with the template's styles, whatever was added:
 *  - items ≤ scenes: the template's own scenes. Videos are split into parts; photos and, when the
 *    footage runs out, further parts of the videos (continuing, then from the start again) fill
 *    the rest. One photo → every scene uses it.
 *  - items > scenes: one scene per item, the 15 s shared on the beat, scene styles repeating.
 *  - a video shorter than its scene plays slower (down to 0.25×) instead of leaving a gap.
 * Text and music keep their timing (the length doesn't change).
 */
export function fillBuiltInTemplate(template: Project, items: SlotMedia[]): Project {
  if (!items.length) throw new Error('Choose at least one item');
  const patterns = template.tracks.video.filter((c) => c.slot);
  if (!patterns.length) throw new Error('Template has no media slots');
  const total = patterns.reduce((sum, c) => sum + c.slot!.lengthMs, 0);

  // Scene lengths.
  let lengths = patterns.map((c) => c.slot!.lengthMs);
  if (items.length > patterns.length) {
    const beat = template.template?.bpm ? 60000 / template.template.bpm : 500;
    const beats = Math.max(1, Math.floor(total / beat));
    const n = Math.min(items.length, beats); // at least one beat per item
    lengths = Array.from({ length: n }, (_, i) => (Math.floor(((i + 1) * beats) / n) - Math.floor((i * beats) / n)) * beat);
    lengths[n - 1] += total - lengths.reduce((a, b) => a + b, 0); // exact total
    lengths = lengths.map(Math.round);
  }
  const scenes: Clip[] = lengths.map((len, i) => {
    const p = patterns[i % patterns.length];
    return { ...p, id: uid(), slot: { ...p.slot!, index: i + 1, lengthMs: len }, endMs: len, sourceDurationMs: len };
  });

  // 1) Split / spread. 2) Empty scenes take the items in turn: photos again, videos continue
  //    where they stopped (back to the chosen start when the footage ends).
  const { assigned } = spreadOverSlots(scenes, items);
  const cursor = items.map((m) => {
    if (m.kind !== 'video') return 0;
    const used = scenes.filter((sc) => assigned[sc.slot!.index]?.uri === m.uri).map((sc) => (assigned[sc.slot!.index].startMs ?? 0) + slotSourceMs(sc));
    return used.length ? Math.max(...used) : m.startMs ?? 0;
  });
  const slow: Record<number, number> = {};
  scenes.forEach((sc, i) => {
    const index = sc.slot!.index;
    if (assigned[index]) return;
    const m = items[i % items.length];
    const k = i % items.length;
    if (m.kind !== 'video') { assigned[index] = m; return; }
    const need = slotSourceMs(sc);
    const begin = m.startMs ?? 0;
    if (m.sourceDurationMs - begin >= need) {
      if (cursor[k] + need > m.sourceDurationMs) cursor[k] = begin;
      assigned[index] = { ...m, startMs: cursor[k] };
      cursor[k] += need;
    } else {
      // Shorter than the scene: play all of it, slowed to fit.
      assigned[index] = { ...m, startMs: 0 };
      slow[index] = Math.max(0.25, m.sourceDurationMs / sc.slot!.lengthMs);
    }
  });

  const aspect = canvasAspectOf(template);
  const video = scenes.map((sc) => {
    const index = sc.slot!.index;
    return placeInSlot(slow[index] ? { ...sc, speed: slow[index] } : sc, assigned[index], aspect);
  });
  const now = Date.now();
  const { template: info, ...rest } = template;
  return {
    ...rest, id: uid(), name: info?.name ?? template.name, version: 2, createdAt: now, updatedAt: now,
    tracks: { ...template.tracks, video },
  };
}

/** The template being filled (T2 → T3 → T4). UI state only. */
interface Session {
  entry: TemplateEntry | null;
  template: Project | null;
  set: (entry: TemplateEntry, template: Project) => void;
}
export const useTemplateSession = create<Session>((set) => ({
  entry: null,
  template: null,
  set: (entry, template) => set({ entry, template }),
}));
