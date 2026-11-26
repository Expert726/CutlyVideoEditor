import { suggestTemplates } from '@features/templates/suggest';
import { builtInDesign } from '@features/templates/data/builtIn';

const base = { brightness: 0.5, contrast: 0.2, saturation: 0.3, warmth: 0, sky: 0, green: 0, skin: 0 };
/** Seeded random (mulberry32) so the draws are repeatable in tests. */
const seeded = (seed: number) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const advanced = (list: ReturnType<typeof suggestTemplates>) => list.filter((s) => s.entry.category === 'advanced').length;

test('30 suggestions, never a sombre day, other categories capped', () => {
  const list = suggestTemplates(base, false, 30, seeded(1));
  expect(list).toHaveLength(30);
  expect(new Set(list.map((s) => s.entry.id)).size).toBe(30);
  expect(list.every((s) => builtInDesign(s.entry.id)?.event?.tone !== 'solemn')).toBe(true);
  const perCategory = new Map<string, number>();
  list.forEach((s) => perCategory.set(s.entry.category, (perCategory.get(s.entry.category) ?? 0) + 1));
  perCategory.forEach((n, cat) => cat !== 'advanced' && expect(n).toBeLessThanOrEqual(5));
});

test('a different set and first template each time, even for a picture with strong matches', () => {
  const strong = { ...base, brightness: 0.8, saturation: 0.15, contrast: 0.1, warmth: 0.1 };
  const runs = Array.from({ length: 6 }, (_, i) => suggestTemplates(strong, true, 30, seeded(100 + i)));
  expect(new Set(runs.map((r) => r[0].entry.id)).size).toBeGreaterThanOrEqual(4);
  expect(new Set(runs.map((r) => r.slice(0, 5).map((s) => s.entry.id).join())).size).toBe(6);
  expect(new Set(runs.map((r) => r.map((s) => s.entry.id).sort().join())).size).toBe(6);
});

test.each([['photo', false], ['video', true]])('a %s: mostly Advanced on average', (_, isVideo) => {
  const runs = Array.from({ length: 20 }, (_, i) => advanced(suggestTemplates(base, isVideo as boolean, 30, seeded(i))));
  const avg = runs.reduce((a, b) => a + b, 0) / runs.length;
  expect(avg).toBeGreaterThanOrEqual(16); // more than half of 30
});

test('works without analysis', () => {
  expect(suggestTemplates(null, false)).toHaveLength(30);
});
