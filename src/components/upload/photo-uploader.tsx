'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { compressImage, uploadWithProgress } from './compress';
import { IconCamera, IconClose, IconUpload } from '../icons';

export interface UploadedPhoto {
  localId: string;
  previewUrl: string;
  status: 'compressing' | 'uploading' | 'done' | 'error';
  progress: number;
  error?: string;
  uploadId?: string;
  category: string;
  caption: string;
  file: File;
}

const MAX_FILES = 10;

/**
 * Multi-photo picker: drag-and-drop on desktop, gallery and camera on mobile,
 * previews, per-photo progress, retry, category and caption.
 */
export function PhotoUploader({
  value, onChange, categories, defaultCategory = 'other', max = MAX_FILES, label = 'Photos',
}: {
  value: UploadedPhoto[];
  onChange: (next: UploadedPhoto[] | ((prev: UploadedPhoto[]) => UploadedPhoto[])) => void;
  categories: { slug: string; name: string }[];
  defaultCategory?: string;
  max?: number;
  label?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());

  useEffect(() => () => { for (const u of urls.current) URL.revokeObjectURL(u); }, []);

  const update = useCallback((localId: string, patch: Partial<UploadedPhoto>) => {
    onChange((prev) => prev.map((p) => (p.localId === localId ? { ...p, ...patch } : p)));
  }, [onChange]);

  const process = useCallback(async (item: UploadedPhoto) => {
    try {
      update(item.localId, { status: 'compressing', progress: 0, error: undefined });
      const blob = await compressImage(item.file);
      update(item.localId, { status: 'uploading' });
      const res = await uploadWithProgress(blob, (f) => update(item.localId, { progress: f }));
      update(item.localId, { status: 'done', progress: 1, uploadId: res.id });
    } catch (e) {
      update(item.localId, { status: 'error', error: e instanceof Error ? e.message : 'Upload failed' });
    }
  }, [update]);

  const addFiles = (files: FileList | File[]) => {
    const room = max - value.length;
    const list = Array.from(files).slice(0, Math.max(room, 0));
    const items: UploadedPhoto[] = list.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      urls.current.add(previewUrl);
      return { localId: crypto.randomUUID(), previewUrl, status: 'compressing', progress: 0, category: defaultCategory, caption: '', file };
    });
    onChange((prev) => [...prev, ...items]);
    // Sequential uploads keep mobile connections responsive.
    (async () => { for (const it of items) await process(it); })();
  };

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); }}
        className={cn('rounded-sm border border-dashed px-5 py-8 text-center transition-colors', dragging ? 'border-laterite bg-laterite-wash' : 'border-line-strong bg-paper-raised')}
      >
        <p className="font-display text-xl">{label}</p>
        <p className="meta mt-1">JPEG, PNG, WebP or iPhone photos · up to {max} · location data is removed before upload</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => fileInput.current?.click()} disabled={value.length >= max}
            className="press inline-flex h-11 items-center gap-2 rounded-xs bg-ink px-4 text-sm font-medium text-paper disabled:opacity-50">
            <IconUpload size={18} /> Choose photos
          </button>
          <button type="button" onClick={() => cameraInput.current?.click()} disabled={value.length >= max}
            className="press inline-flex h-11 items-center gap-2 rounded-xs border border-ink/70 px-4 text-sm font-medium disabled:opacity-50 md:hidden">
            <IconCamera size={18} /> Take a photo
          </button>
        </div>
        <p className="meta mt-3 hidden md:block">or drag and drop them here</p>
        <input ref={fileInput} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden
          onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} />
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden
          onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} />
      </div>

      {value.length > 0 ? (
        <ul className="mt-4 space-y-4" aria-label="Selected photos">
          {value.map((p, i) => (
            <li key={p.localId} className="grid grid-cols-[96px_1fr] gap-4 border-b border-line pb-4 sm:grid-cols-[128px_1fr]">
              <div className="relative">
                <img src={p.previewUrl} alt={`Selected photo ${i + 1}`} className="aspect-square w-full rounded-sm object-cover" />
                {p.status !== 'done' && p.status !== 'error' ? (
                  <div className="absolute inset-x-1.5 bottom-1.5 h-1 overflow-hidden rounded-full bg-white/70" role="progressbar" aria-label={`Uploading photo ${i + 1}`}
                    aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.progress * 100)}>
                    <div className="h-full bg-laterite transition-[width]" style={{ width: `${Math.max(5, p.progress * 100)}%` }} />
                  </div>
                ) : null}
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <p className={cn('text-xs', p.status === 'error' ? 'text-danger' : 'text-ink-muted')} aria-live="polite">
                    {p.status === 'compressing' && 'Preparing…'}
                    {p.status === 'uploading' && `Uploading ${Math.round(p.progress * 100)}%`}
                    {p.status === 'done' && 'Uploaded'}
                    {p.status === 'error' && p.error}
                  </p>
                  <div className="flex gap-1">
                    {p.status === 'error' ? <button type="button" className="link text-xs" onClick={() => process(p)}>Retry</button> : null}
                    <button type="button" aria-label={`Remove photo ${i + 1}`} className="rounded-xs p-1 text-ink-muted hover:bg-paper-sunk hover:text-ink"
                      onClick={() => onChange((prev) => prev.filter((x) => x.localId !== p.localId))}>
                      <IconClose size={16} />
                    </button>
                  </div>
                </div>
                <label className="sr-only" htmlFor={`cat-${p.localId}`}>What does photo {i + 1} show?</label>
                <select id={`cat-${p.localId}`} value={p.category} onChange={(e) => update(p.localId, { category: e.target.value })}
                  className="h-9 rounded-xs border border-line-strong bg-paper-raised px-2 text-sm">
                  {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
                <label className="sr-only" htmlFor={`cap-${p.localId}`}>Caption for photo {i + 1}</label>
                <input id={`cap-${p.localId}`} value={p.caption} maxLength={300} placeholder="Caption (optional)"
                  onChange={(e) => update(p.localId, { caption: e.target.value })}
                  className="h-9 rounded-xs border border-line-strong bg-paper-raised px-2 text-sm" />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function uploadedPayload(photos: UploadedPhoto[]) {
  return photos.filter((p) => p.status === 'done' && p.uploadId).map((p) => ({ uploadId: p.uploadId!, category: p.category, caption: p.caption || undefined }));
}

export function uploadsBusy(photos: UploadedPhoto[]) {
  return photos.some((p) => p.status === 'compressing' || p.status === 'uploading');
}
