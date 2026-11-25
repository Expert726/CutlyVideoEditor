import { BUILT_IN_TEMPLATES, builtInTemplate } from '@features/templates/data/builtIn';
import { TEMPLATE_MS, fillBuiltInTemplate, fillTemplate, type SlotMedia } from '@features/templates/fill';
import { slotClips } from '@core/templates/recipe';

test('offline templates have unique ids, editable titles and usable animated slots', () => {
  expect(new Set(BUILT_IN_TEMPLATES.map(t => t.id)).size).toBeGreaterThanOrEqual(10);
  for (const entry of BUILT_IN_TEMPLATES) {
    const project = builtInTemplate(entry.id);
    const slots = slotClips(project);
    expect(slots).toHaveLength(entry.slotCount);
    expect(project.tracks.text.every(t => t.editable)).toBe(true);
    // Every slot moves (in / out, combo or keyframed motion).
    expect(slots.every(clip => !!clip.animation && clip.slot!.lengthMs > 0)).toBe(true);
    const media: Record<number, SlotMedia> = Object.fromEntries(slots.map((clip, i) => [clip.slot!.index, { kind: clip.slot!.kind === 'video' ? 'video' : 'image', uri: `file:///media-${i}.jpg`, startMs: 0, endMs: 5000, sourceDurationMs: 5000 }]));
    const filled = fillTemplate(project, media);
    expect(filled.tracks.video.every(clip => clip.uri.startsWith('file:///media-'))).toBe(true);
  }
});

const photos = (n: number) => Array.from({ length: n }, (_, i) => ({ kind: 'image' as const, uri: `file:///photo-${i}.jpg`, startMs: 0, endMs: 3000, sourceDurationMs: 3000 }));
const videoOf = (ms: number) => ({ kind: 'video' as const, uri: 'file:///v.mp4', startMs: 0, endMs: ms, sourceDurationMs: ms });
const lengthOf = (p: ReturnType<typeof fillBuiltInTemplate>) => p.tracks.video.reduce((sum, c) => sum + c.slot!.lengthMs, 0);

test('every built-in template is exactly 15 s', () => {
  for (const entry of BUILT_IN_TEMPLATES) expect(entry.durationMs).toBe(TEMPLATE_MS);
});

test.each([
  ['1 photo', photos(1)],
  ['6 photos', photos(6)],
  ['20 photos', photos(20)],
  ['a 15 s video', [videoOf(15000)]],
  ['a 10 s video', [videoOf(10000)]],
  ['a 1 s video', [videoOf(1000)]],
])('%s → the full 15 s template, every scene filled, text kept', (_, items) => {
  for (const id of ['scene-shatter-velocity', 'adv-dynamic-camera', 'cutly-other-1', 'event-independence']) {
    const template = builtInTemplate(id);
    const project = fillBuiltInTemplate(template, items);
    expect(lengthOf(project)).toBe(TEMPLATE_MS);
    expect(project.tracks.video.every((c) => c.uri.startsWith('file:///'))).toBe(true);
    // Videos never run past their source.
    expect(project.tracks.video.every((c) => c.kind !== 'video' || c.endMs <= c.sourceDurationMs)).toBe(true);
    expect(project.tracks.text).toEqual(template.tracks.text);
  }
});
