import 'server-only';
import sharp, { type Metadata } from 'sharp';
import { RENDITION_WIDTHS } from '@/lib/media';
import { AppError } from '../errors';

export type SniffedType = 'jpeg' | 'png' | 'webp' | 'avif';

/**
 * Identify an image by its actual bytes (magic numbers), never by filename or
 * declared MIME type. Anything else — executables, SVG, HTML, PDFs — is rejected.
 */
export function sniffImageType(buf: Uint8Array): SniffedType | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) return 'png';
  const ascii = (a: number, b: number) => String.fromCharCode(...buf.subarray(a, b));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  if (ascii(4, 8) === 'ftyp' && ['avif', 'avis'].includes(ascii(8, 12))) return 'avif';
  return null;
}

export interface ProcessedImage {
  width: number;
  height: number;
  dominantColor: string;
  renditions: { width: number; data: Buffer }[];
}

const MAX_INPUT_PIXELS = 50_000_000;

/**
 * Decode, auto-orient, and re-encode to WebP renditions. Re-encoding with sharp
 * drops ALL metadata (EXIF incl. GPS, XMP, IPTC, ICC) because withMetadata() is
 * never called. Tests assert that no GPS data survives.
 */
export async function processImage(input: Buffer): Promise<ProcessedImage> {
  const type = sniffImageType(input);
  if (!type) throw new AppError('invalid', 'That file isn’t a supported image. Use JPEG, PNG, WebP or AVIF.');

  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }).metadata();
  } catch {
    throw new AppError('invalid', 'That image appears to be damaged or too large to process.');
  }
  if (!meta.format || !['jpeg', 'png', 'webp', 'heif'].includes(meta.format)) {
    throw new AppError('invalid', 'That file isn’t a supported image.');
  }
  if ((meta.width ?? 0) < 320 || (meta.height ?? 0) < 240) {
    throw new AppError('invalid', 'That photo is too small. Use a photo at least 320 × 240 pixels.');
  }

  const base = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }).rotate(); // apply EXIF orientation, then forget it
  const renditions: { width: number; data: Buffer }[] = [];
  let width = 0;
  let height = 0;
  for (const w of RENDITION_WIDTHS) {
    const { data, info } = await base
      .clone()
      .resize({ width: w, height: w, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: w <= 480 ? 72 : 78, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    renditions.push({ width: w, data });
    if (w === RENDITION_WIDTHS[RENDITION_WIDTHS.length - 1]) {
      width = info.width;
      height = info.height;
    }
  }
  const { dominant } = await sharp(renditions[0]!.data).stats();
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  return { width, height, dominantColor: `#${hex(dominant.r)}${hex(dominant.g)}${hex(dominant.b)}`, renditions };
}
