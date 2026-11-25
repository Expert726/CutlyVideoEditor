import { useEffect, useState } from 'react';
import { getSetting, setSetting } from '@core/engine/VideoEngine';

// Which catalog items are already on the phone (so they can be marked "✓ Offline").
// Saved in settings.json as a JSON list per kind: 'downloaded:music' (track URLs),
// 'downloaded:stickers' (pack ids).

type Kind = 'music' | 'stickers';
const cache: Partial<Record<Kind, Set<string>>> = {};
const listeners = new Set<() => void>();

async function load(kind: Kind): Promise<Set<string>> {
  if (cache[kind]) return cache[kind]!;
  const raw = await getSetting(`downloaded:${kind}`);
  let list: string[] = [];
  try {
    list = raw ? JSON.parse(raw) : [];
  } catch {}
  cache[kind] = new Set(list);
  return cache[kind]!;
}

export async function markDownloaded(kind: Kind, id: string) {
  const set = await load(kind);
  if (set.has(id)) return;
  set.add(id);
  await setSetting(`downloaded:${kind}`, JSON.stringify([...set]));
  listeners.forEach((l) => l());
}

/** Live set of downloaded ids for a kind. */
export function useDownloaded(kind: Kind): Set<string> {
  const [set, setSet] = useState<Set<string>>(cache[kind] ?? new Set());
  useEffect(() => {
    const update = () => load(kind).then((s) => setSet(new Set(s)));
    update();
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, [kind]);
  return set;
}
