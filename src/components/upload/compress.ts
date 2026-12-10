/**
 * Client-side compression before upload: decode (respecting EXIF orientation),
 * downscale to at most 2048px, and re-encode. Re-encoding through a canvas
 * discards ALL metadata, including GPS, before anything leaves the device. The
 * server strips metadata again regardless.
 */
export async function compressImage(file: File, maxEdge = 2048): Promise<Blob> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|avif|heic|heif)$/i.test(file.name)) {
    throw new Error('That file isn’t an image.');
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Your browser can’t read this photo format. Try a JPEG or PNG.');
  }
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process the photo.');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const toBlob = (type: string, q: number) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
  let blob = await toBlob('image/webp', 0.86);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg', 0.86); // older Safari
  if (!blob) throw new Error('Could not process the photo.');
  return blob;
}

export function uploadWithProgress(blob: Blob, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<{ id: string; storageKey: string; width: number; height: number; dominantColor: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads');
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response);
      else reject(new Error(xhr.response?.error ?? `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error('Network error — check your connection and retry.'));
    xhr.onabort = () => reject(new Error('Upload cancelled.'));
    signal?.addEventListener('abort', () => xhr.abort());
    const form = new FormData();
    form.append('file', blob, blob.type === 'image/webp' ? 'photo.webp' : 'photo.jpg');
    xhr.send(form);
  });
}
