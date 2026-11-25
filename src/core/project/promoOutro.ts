import type { Project } from './types';

export const PROMO_OUTRO_PORTRAIT_URI = 'asset:///outro/outro-9:16.jpeg';
export const PROMO_OUTRO_LANDSCAPE_URI = 'asset:///outro/outro-16:9.jpeg';
export const PROMO_OUTRO_LEGACY_URI = 'asset:///outro/black.png';
export const PROMO_OUTRO_DURATION_MS = 2000;
export const PROMO_OUTRO_TEXT_PREFIX = 'cutly-promo-outro-';

export function promoOutroUri(project: Pick<Project, 'ratio' | 'tracks'>): string {
  const isLandscape =
    project.ratio === '16:9' ||
    (project.ratio === 'original' && (project.tracks.video[0]?.sourceAspectRatio ?? 0) >= 1);
  return isLandscape ? PROMO_OUTRO_LANDSCAPE_URI : PROMO_OUTRO_PORTRAIT_URI;
}

export const isPromoOutroUri = (uri: string) =>
  uri === PROMO_OUTRO_PORTRAIT_URI || uri === PROMO_OUTRO_LANDSCAPE_URI || uri === PROMO_OUTRO_LEGACY_URI;
