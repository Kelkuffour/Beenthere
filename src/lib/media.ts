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
