import { FIREBASE, firebaseConfigured } from '@core/config/firebase';
import local from './data/templates.json';
import { getSetting, setSetting } from '@core/engine/VideoEngine';
import { isOnline } from '@shared/net/online';
import { BUILT_IN_TEMPLATES, isBuiltInTemplate } from './data/builtIn';

import type { TemplateEntry } from '@core/templates/types';

/** Firestore REST "typed value" → plain JS. */
function plain(v: Record<string, unknown>): unknown {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  return undefined;
}

async function fromFirestore(): Promise<TemplateEntry[]> {
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE.projectId}/databases/(default)/documents/templates?pageSize=300`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Catalog ${res.status}`);
  const body = (await res.json()) as { documents?: { fields: Record<string, Record<string, unknown>> }[] };
  return (body.documents ?? []).map((d) => Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, plain(v)])) as unknown as TemplateEntry);
}

const tidy = (list: TemplateEntry[]) =>
  list.filter((t) => t.published !== false && t.id && t.packageUrl).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));

/**
 * Catalog: Firestore when configured + online (and remembered for offline), else the last
 * remembered list, else the bundled templates.json. `source` says which one was used.
 */
export async function loadTemplateCatalog(): Promise<{ templates: TemplateEntry[]; source: 'firebase' | 'cached' | 'bundled' }> {
  if (firebaseConfigured() && (await isOnline())) {
    try {
      const list = tidy(await fromFirestore());
      setSetting('templatesCatalog', JSON.stringify(list));
      return { templates: [...BUILT_IN_TEMPLATES, ...list.filter(t => !isBuiltInTemplate(t.id))], source: 'firebase' };
    } catch (e: any) {
      console.warn('[templates] Firestore failed, using cache', e?.message ?? e);
    }
  }
  const cached = await getSetting('templatesCatalog');
  if (cached) {
    try {
      return { templates: [...BUILT_IN_TEMPLATES, ...(JSON.parse(cached) as TemplateEntry[]).filter(t => !isBuiltInTemplate(t.id))], source: 'cached' };
    } catch {}
  }
  return { templates: [...BUILT_IN_TEMPLATES, ...tidy((local as { templates: TemplateEntry[] }).templates).filter(t => !isBuiltInTemplate(t.id))], source: 'bundled' };
}
