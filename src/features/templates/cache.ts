import { deleteFolder, downloadFile, getFilesDir, readTemplateRecipe, unzipTemplate } from '@core/engine/VideoEngine';
import { evict, readMap, writeMap } from '@core/templates/installed';
import { isOnline } from '@shared/net/online';
import type { Project } from '@core/project/types';
import type { TemplateEntry } from '@core/templates/types';
import { fromRecipe } from '@core/templates/recipe';
import { builtInTemplate, isBuiltInTemplate } from './data/builtIn';

export class NeedsInternetError extends Error {
  code = 'NEEDS_INTERNET';
}

/**
 * Makes sure the catalog version of a template is on the phone and returns it as a project with
 * absolute file paths. Offline: an older installed version is used if there is one.
 * `onProgress` gets download percent (-1 = unknown size).
 */
export async function ensureTemplate(t: TemplateEntry, onProgress?: (pct: number) => void): Promise<Project> {
  if (isBuiltInTemplate(t.id)) return builtInTemplate(t.id);
  const map = await readMap();
  let inst = map[t.id];
  if (!inst || inst.version < t.version) {
    if (!(await isOnline())) {
      if (!inst) throw new NeedsInternetError('This template needs internet the first time.');
    } else {
      const zip = await downloadFile(t.packageUrl, 'templatezips', onProgress);
      const dir = `${await getFilesDir()}/templates/${t.id}/${t.version}`;
      await unzipTemplate(zip, dir);
      deleteFolder(zip.replace('file://', '')).catch(() => {}); // the zip isn't needed once unpacked
      if (inst && inst.dir !== dir) deleteFolder(inst.dir).catch(() => {}); // old version
      inst = { version: t.version, dir, lastUsed: Date.now() };
    }
  }
  inst = { ...inst!, lastUsed: Date.now() };
  map[t.id] = inst;
  await evict(map);
  await writeMap(map);
  const recipe = JSON.parse(await readTemplateRecipe(inst.dir)) as Project;
  return fromRecipe(recipe, `file://${inst.dir}/`);
}
