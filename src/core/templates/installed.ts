import { deleteFolder, getSetting, setSetting } from '@core/engine/VideoEngine';

// Installed templates: files/templates/<id>/<version>/ (unzipped package). Remembered in
// settings.json ('templatesInstalled'). A newer catalog version is downloaded the next time the
// template is used; at most MAX_CACHED templates are kept (least recently used removed first).

const MAX_CACHED = 20;
interface Installed {
  version: number;
  dir: string;
  lastUsed: number;
}
type InstalledMap = Record<string, Installed>;

export async function readMap(): Promise<InstalledMap> {
  try {
    return JSON.parse((await getSetting('templatesInstalled')) ?? '{}');
  } catch {
    return {};
  }
}
export const writeMap = (m: InstalledMap) => setSetting('templatesInstalled', JSON.stringify(m));

// Templates that are always available offline (the app bundle's built-ins). The Templates feature
// registers them at startup (src/app/bootstrap.ts), so core never imports a feature.
let alwaysOffline: () => string[] = () => [];
export function setAlwaysOfflineTemplates(ids: () => string[]) {
  alwaysOffline = ids;
}

/** Ids of templates available offline (built-ins + any installed version). */
export async function installedTemplateIds(): Promise<Set<string>> {
  return new Set([...alwaysOffline(), ...Object.keys(await readMap())]);
}

/** Local preview.mp4 / cover.jpg when installed (works offline). */
export async function installedFile(id: string, name: 'preview.mp4' | 'cover.jpg'): Promise<string | null> {
  const inst = (await readMap())[id];
  return inst ? `file://${inst.dir}/${name}` : null;
}

export async function evict(map: InstalledMap) {
  const ids = Object.keys(map).sort((a, b) => map[b].lastUsed - map[a].lastUsed);
  for (const id of ids.slice(MAX_CACHED)) {
    deleteFolder(map[id].dir.replace(/\/\d+$/, '')).catch(() => {});
    delete map[id];
  }
}
