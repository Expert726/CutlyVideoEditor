import type { Project, TemplateInfo } from '@core/project/types';

// Template packages = zip { recipe.json, assets/…, preview.mp4, cover.jpg }.
// recipe.json is a normal project JSON + `template`, with every media path RELATIVE to the zip.

/** A file to copy into the package: from = current uri, to = path inside the zip. */
export interface PackageFile {
  from: string;
  to: string;
}

const extOf = (uri: string, fallback: string) => {
  const m = uri.split('?')[0].match(/\.([a-zA-Z0-9]{2,5})$/);
  return m ? m[1].toLowerCase() : fallback;
};
const isBundled = (uri: string) => uri.startsWith('asset:'); // inside the app: no need to ship it

/**
 * Project → recipe.json content + the list of files to copy. Bundled app assets (asset:///)
 * stay as they are; everything else is copied to assets/<kind>/<n>.<ext>.
 */
export function toRecipe(project: Project, info: TemplateInfo): { recipe: Project; files: PackageFile[] } {
  const files: PackageFile[] = [];
  const seen = new Map<string, string>();
  const rel = (uri: string | undefined, folder: string, fallbackExt: string): string | undefined => {
    if (!uri || isBundled(uri)) return uri;
    const known = seen.get(uri);
    if (known) return known;
    const to = `assets/${folder}/${seen.size + 1}.${extOf(uri, fallbackExt)}`;
    seen.set(uri, to);
    files.push({ from: uri, to });
    return to;
  };
  const t = project.tracks;
  const recipe: Project = {
    ...project,
    template: info,
    tracks: {
      ...t,
      video: t.video.map((c) => ({
        ...c,
        uri: rel(c.uri, 'media', c.kind === 'image' ? 'jpg' : 'mp4')!,
        background: c.background?.imageUri ? { ...c.background, imageUri: rel(c.background.imageUri, 'backgrounds', 'jpg') } : c.background,
      })),
      audio: t.audio.map((a) => ({ ...a, uri: rel(a.uri, 'music', 'm4a')! })),
      stickers: t.stickers.map((s) => ({ ...s, src: rel(s.src, 'stickers', 'png')! })),
      ...(t.overlays ? { overlays: t.overlays.map((o) => ({ ...o, uri: rel(o.uri, 'overlays', 'mp4')! })) } : {}),
    },
  };
  return { recipe, files };
}

/** recipe.json (relative paths) → project with file:// paths inside the unzipped folder. */
export function fromRecipe(recipe: Project, dirUri: string): Project {
  const base = dirUri.endsWith('/') ? dirUri : `${dirUri}/`;
  const abs = (uri: string | undefined) => (!uri || /^[a-z]+:/i.test(uri) ? uri : base + uri);
  const t = recipe.tracks;
  return {
    ...recipe,
    tracks: {
      ...t,
      video: t.video.map((c) => ({ ...c, uri: abs(c.uri)!, background: c.background?.imageUri ? { ...c.background, imageUri: abs(c.background.imageUri) } : c.background })),
      audio: t.audio.map((a) => ({ ...a, uri: abs(a.uri)! })),
      stickers: t.stickers.map((s) => ({ ...s, src: abs(s.src)! })),
      ...(t.overlays ? { overlays: t.overlays.map((o) => ({ ...o, uri: abs(o.uri)! })) } : {}),
    },
  };
}

/** Slot clips in their slot order. */
export const slotClips = (p: Project) =>
  p.tracks.video.filter((c) => c.slot).sort((a, b) => a.slot!.index - b.slot!.index);
