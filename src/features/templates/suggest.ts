import type { MediaStats } from '@core/engine/VideoEngine';
import type { ClipEffectId } from '@core/project/types';
import type { TemplateEntry } from '@core/templates/types';
import { BUILT_IN_TEMPLATES, builtInDesign, builtInEventDate, builtInTemplate } from './data/builtIn';
import { isSceneTemplate } from './data/sceneTemplates';

// Quick template (center + button): which built-in templates suit the picked photo / video.
// Each template's traits (its grade, how energetic its transitions are, category, event date)
// are scored against what analyzeMedia saw. Event templates only show up when the day is near,
// and sombre days are never suggested automatically.

const ENERGETIC = new Set(['shatter', 'glitch', 'whip', 'zoomBlur', 'spin', 'flash', 'slice']);
const DAY = 86400000;

interface Traits {
  effect?: ClipEffectId;
  /** 0..1 share of scenes entering with an energetic transition. */
  energy: number;
  category: string;
  scene: boolean;
  /** Days until the event (event templates only). */
  inDays?: number;
  solemn: boolean;
}

const cache = new Map<string, Traits>();
function traits(t: TemplateEntry): Traits {
  const hit = cache.get(t.id);
  if (hit) return hit;
  const clips = builtInTemplate(t.id).tracks.video;
  const design = builtInDesign(t.id);
  const date = builtInEventDate(t.id);
  const tr: Traits = {
    effect: clips[0]?.effect,
    energy: clips.filter((c) => c.transition && ENERGETIC.has(c.transition.id)).length / Math.max(1, clips.length),
    category: t.category,
    scene: isSceneTemplate(t.id),
    inDays: date ? Math.round((date.date.getTime() - new Date(new Date().toDateString()).getTime()) / DAY) : undefined,
    solemn: design?.event?.tone === 'solemn',
  };
  cache.set(t.id, tr);
  return tr;
}

function effectFit(e: ClipEffectId | undefined, s: MediaStats): number {
  let v = 0;
  const is = (...ids: ClipEffectId[]) => !!e && ids.includes(e);
  if (s.brightness < 0.38) v += is('moody', 'cool', 'film') ? 2 : is('fade') ? -1 : 0;
  if (s.brightness > 0.65) v += is('fade', 'natural', 'golden') ? 1 : is('moody') ? -0.5 : 0;
  if (s.saturation < 0.22) v += is('vivid') ? 2 : is('golden', 'bw') ? 1 : 0;
  if (s.saturation > 0.45) v += is('film', 'fade') ? 1 : 0;
  if (s.warmth > 0.06) v += is('golden', 'warm') ? 2 : 0;
  if (s.warmth < -0.04) v += is('cool') ? 1.5 : 0;
  if (s.sky > 0.2) v += is('cool') ? 1.5 : is('natural') ? 1 : 0;
  if (s.green > 0.2) v += is('natural') ? 1.5 : is('golden') ? 1 : 0;
  if (s.skin > 0.1) v += is('warm', 'golden', 'film') ? 1.5 : is('natural') ? 1 : is('bw') ? -0.5 : 0;
  return v;
}

function categoryFit(t: Traits, s: MediaStats | null, isVideo: boolean): number {
  let v = 0;
  if (isVideo) v += (t.category === 'advanced' ? 2 : t.category === 'trending' ? 1 : 0) + t.energy * 1.5;
  else v += t.category === 'advanced' ? 0.5 : 0;
  if (!s) return v;
  if (s.skin > 0.1) v += ['love', 'wedding', 'birthday'].includes(t.category) ? 1.5 : t.category === 'trending' ? 1 : 0;
  if (s.sky > 0.2 || s.green > 0.2) v += t.category === 'travel' ? 2.5 : t.category === 'other' ? 0.5 : 0;
  return v;
}

const EVENT_CATEGORIES = new Set(['celebrations', 'pakistan', 'islamic', 'days']);

/** Advanced templates are favoured; other categories are capped so the rest stays varied. */
const ADVANCED_BONUS = 5.5; // keeps Advanced ≈ 12× likelier at TEMPERATURE 2.2
const PER_CATEGORY = 5;
/** How strongly the score steers the random draw (lower = closer to best-first). */
const TEMPERATURE = 2.2;

/**
 * A fresh random set of built-in templates for this media (30 by default, mostly Advanced).
 * Weighted draw: templates that suit the picture and Advanced ones are much more likely, but
 * every call gives a different mix and order. `random` is injectable for tests.
 */
export function suggestTemplates(stats: MediaStats | null, isVideo: boolean, count = 30, random: () => number = Math.random): { entry: TemplateEntry; soon: boolean }[] {
  const today = new Date(new Date().toDateString()).getTime();
  const scored = BUILT_IN_TEMPLATES.flatMap((entry) => {
    // Cheap check first: most event templates are far from their day and are skipped unbuilt.
    if (EVENT_CATEGORIES.has(entry.category)) {
      const d = builtInEventDate(entry.id);
      if (!d || (d.date.getTime() - today) / DAY > 3) return [];
    }
    const t = traits(entry);
    if (t.solemn) return [];
    const soon = t.inDays !== undefined && t.inDays <= 3;
    // Event templates: only when the day is near (Black Friday tomorrow, Jumu'ah on Thursday …).
    if (EVENT_CATEGORIES.has(t.category) && !soon) return [];
    const score = (stats ? effectFit(t.effect, stats) : 0) + categoryFit(t, stats, isVideo) + (soon ? 1.5 : 0) + (t.scene ? 0.5 : 0) + (t.category === 'advanced' ? ADVANCED_BONUS : 0) - (entry.premium ? 0.3 : 0);
    // Weighted random order (Efraimidis–Spirakis): key = u^(1/weight), highest keys first.
    const weight = Math.exp(score / TEMPERATURE);
    const key = Math.pow(Math.max(1e-9, random()), 1 / weight);
    return [{ entry, soon, key }];
  });
  scored.sort((a, b) => b.key - a.key);
  const perCategory = new Map<string, number>();
  const out: { entry: TemplateEntry; soon: boolean }[] = [];
  for (const s of scored) {
    const n = perCategory.get(s.entry.category) ?? 0;
    if (s.entry.category !== 'advanced' && n >= PER_CATEGORY) continue;
    perCategory.set(s.entry.category, n + 1);
    out.push({ entry: s.entry, soon: s.soon });
    if (out.length >= count) break;
  }
  return out;
}
