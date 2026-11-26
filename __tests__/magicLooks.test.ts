import { LOOKS, rankLooks } from '@features/magic/looks';

const base = { brightness: 0.5, contrast: 0.2, saturation: 0.3, warmth: 0, sky: 0, green: 0, skin: 0 };

test('15 looks, all ids unique', () => {
  expect(LOOKS).toHaveLength(15);
  expect(new Set(LOOKS.map((l) => l.id)).size).toBe(15);
});

test.each([
  ['a dark photo', { brightness: 0.2 }, 'bright'],
  ['a dull photo', { saturation: 0.1 }, 'vivid'],
  ['a dull and flat photo', { saturation: 0.1, contrast: 0.1 }, 'punchy'],
  ['a sky / sea photo', { sky: 0.45 }, 'teal'],
  ['a green landscape', { green: 0.5 }, 'green'],
  ['a portrait', { skin: 0.3 }, 'portrait'],
  ['a warm sunset', { warmth: 0.2 }, 'golden'],
])('%s → %s first', (_, stats, first) => {
  const ranked = rankLooks({ ...base, ...stats });
  expect(ranked[0].id).toBe(first);
  expect(ranked).toHaveLength(15);
});

test('no analysis → the default order', () => {
  expect(rankLooks(null).map((l) => l.id)).toEqual(LOOKS.map((l) => l.id));
});
