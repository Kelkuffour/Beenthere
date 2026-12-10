import { publicEnv } from './public-env';

/** Widths of the WebP renditions produced by the upload pipeline. */
export const RENDITION_WIDTHS = [480, 960, 1600] as const;
export type RenditionWidth = (typeof RENDITION_WIDTHS)[number];

export function mediaUrl(storageKey: string, width: RenditionWidth = 960): string {
  return `${publicEnv.mediaBaseUrl}/${storageKey}/${width}.webp`;
}

export function mediaSrcSet(storageKey: string, maxWidth = 1600): string {
  return RENDITION_WIDTHS.filter((w) => w <= maxWidth)
    .map((w) => `${mediaUrl(storageKey, w)} ${w}w`)
    .join(', ');
}

/** Aspect ratio for a photo, clamped so extreme panoramas or tall shots stay in rhythm. */
export function photoAspect(width: number, height: number, min = 0.75, max = 1.78) {
  const r = Math.min(Math.max(width / Math.max(height, 1), min), max);
  return `${Math.round(r * 1000) / 1000}`;
}
