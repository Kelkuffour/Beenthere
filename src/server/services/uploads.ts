import 'server-only';
import { randomUUID } from 'node:crypto';
import { asService, asUser } from '../db/client';
import { env } from '../env';
import { AppError } from '../errors';
import { processImage } from '../images/pipeline';
import { imageStore } from '../storage';
import { enforceRateLimit } from '../rate-limit';

export interface UploadResult { id: string; storageKey: string; width: number; height: number; dominantColor: string }

/** Validate, strip, resize and store one photo for the viewer. */
export async function handlePhotoUpload(viewer: { id: string }, file: Buffer): Promise<UploadResult> {
  const { UPLOAD_MAX_BYTES, UPLOAD_DAILY_LIMIT } = env();
  if (file.byteLength === 0) throw new AppError('invalid', 'That file is empty.');
  if (file.byteLength > UPLOAD_MAX_BYTES) {
    throw new AppError('invalid', `That photo is larger than ${Math.round(UPLOAD_MAX_BYTES / 1_000_000)} MB.`);
  }
  await enforceRateLimit('upload', viewer.id, { limit: UPLOAD_DAILY_LIMIT, window: 86_400 });

  const image = await processImage(file);
  const id = randomUUID();
  const storageKey = `photos/${id.slice(0, 2)}/${id}`;
  const store = imageStore();
  try {
    for (const r of image.renditions) await store.put(`${storageKey}/${r.width}.webp`, r.data, 'image/webp');
    await asUser(viewer.id, (tx) => tx`
      insert into media_uploads (id, user_id, storage_key, width, height, dominant_color, bytes)
      values (${id}, ${viewer.id}, ${storageKey}, ${image.width}, ${image.height}, ${image.dominantColor},
              ${image.renditions.reduce((s, r) => s + r.data.byteLength, 0)})`);
  } catch (err) {
    await store.removePrefixes([storageKey]).catch(() => {});
    if (err instanceof AppError) throw err;
    const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
    if (code === '42501') throw new AppError('forbidden', 'Your account can’t upload photos right now.');
    throw err;
  }
  return { id, storageKey, width: image.width, height: image.height, dominantColor: image.dominantColor };
}

/** Deletes uploads never attached to a contribution after 24 h (called by cron). */
export async function cleanupStaleUploads(): Promise<{ removed: number }> {
  const rows = await asService((tx) => tx<{ id: string; storage_key: string }[]>`
    delete from media_uploads where consumed_at is null and created_at < now() - interval '24 hours'
    returning id, storage_key`);
  if (rows.length) await imageStore().removePrefixes(rows.map((r) => r.storage_key));
  await asService((tx) => tx`delete from rate_limits where window_start < now() - interval '2 days'`);
  return { removed: rows.length };
}
