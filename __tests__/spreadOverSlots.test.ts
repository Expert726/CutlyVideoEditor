import type { Clip } from '@core/project/types';
import { spreadOverSlots, type SlotMedia } from '@features/templates/fill';

const slots = (n: number, lengthMs = 2500, kind: 'photo' | 'video' | 'any' = 'any'): Clip[] =>
  Array.from({ length: n }, (_, i) => ({ id: `s${i}`, kind: 'image', uri: '', startMs: 0, endMs: lengthMs, sourceDurationMs: lengthMs, slot: { index: i + 1, kind, lengthMs } }));
const video = (ms: number, uri = 'file:///v.mp4'): SlotMedia => ({ kind: 'video', uri, startMs: 0, endMs: ms, sourceDurationMs: ms });
const photo = (uri = 'file:///p.jpg'): SlotMedia => ({ kind: 'image', uri, startMs: 0, endMs: 3000, sourceDurationMs: 3000 });

test('one 15 s video fills six 2.5 s slots with back-to-back parts', () => {
  const { assigned } = spreadOverSlots(slots(6), [video(15000)]);
  expect(Object.values(assigned).map((m) => m.startMs)).toEqual([0, 2500, 5000, 7500, 10000, 12500]);
});

test('a slightly short video (14.98 s) still fills the last slot, ending at the video end', () => {
  const { assigned } = spreadOverSlots(slots(6), [video(14980)]);
  expect(Object.keys(assigned)).toHaveLength(6);
  expect(assigned[6].startMs).toBe(14980 - 2500);
});

test('two videos share the slots by length; photos take one slot', () => {
  const { assigned } = spreadOverSlots(slots(6), [video(10000, 'a'), photo(), video(5000, 'b')]);
  expect(Object.values(assigned).map((m) => m.uri)).toEqual(['a', 'a', 'a', 'file:///p.jpg', 'b', 'b']);
});

test('as many items as slots: one each, from the start', () => {
  const { assigned } = spreadOverSlots(slots(2), [video(15000), video(9000)]);
  expect(Object.values(assigned).map((m) => m.startMs)).toEqual([0, 0]);
});

test('not enough footage leaves slots empty; too-short videos are reported', () => {
  const r1 = spreadOverSlots(slots(6), [video(6000)]);
  expect(Object.keys(r1.assigned)).toHaveLength(2);
  const r2 = spreadOverSlots(slots(3), [video(1000)]);
  expect(r2.tooShort).toEqual([1]);
});
