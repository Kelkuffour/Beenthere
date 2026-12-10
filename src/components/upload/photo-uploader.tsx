'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { compressImage, uploadWithProgress } from './compress';
import { IconArrowLeft, IconArrowRight, IconCamera, IconCheck, IconClose, IconImage, IconUpload } from '../icons';
import { buttonClass } from '../ui/button';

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
 * previews, per-photo progress, retry, reordering, category and caption.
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
  const [dragIndex, setDragIndex] = useState<number | null>(null);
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

  const move = (from: number, to: number) => {
    if (to < 0 || to >= value.length || from === to) return;
    onChange((prev) => { const next = [...prev]; const [it] = next.splice(from, 1); next.splice(to, 0, it!); return next; });
  };

  return (
    <div>
      <div
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true); } }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); }}
        className={cn('rounded-panel border-2 border-dashed px-5 py-8 text-center transition-colors duration-200', dragging ? 'border-accent bg-accent-wash' : 'border-line bg-surface')}
      >
        <span className={cn('mx-auto grid size-12 place-items-center rounded-full bg-sunken text-ink transition-transform duration-200', dragging && 'scale-110')}><IconImage size={22} /></span>
        <p className="mt-3 font-medium">{label}</p>
        <p className="meta mx-auto mt-1 max-w-sm">JPEG, PNG, WebP or iPhone photos, up to {max}. Location data is removed before upload.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => fileInput.current?.click()} disabled={value.length >= max} className={buttonClass('primary')}>
            <IconUpload size={18} /> Choose from gallery
          </button>
          <button type="button" onClick={() => cameraInput.current?.click()} disabled={value.length >= max} className={buttonClass('secondary', 'md', 'md:hidden')}>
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
        <>
          <p className="meta mt-5">{value.length} of {max} · The first photo leads your post. Drag, or use the arrows, to reorder.</p>
          <ul className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3" aria-label="Selected photos">
            {value.map((p, i) => (
              <li key={p.localId} draggable
                onDragStart={(e) => { setDragIndex(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }}
                onDragOver={(e) => { if (dragIndex !== null) { e.preventDefault(); e.stopPropagation(); } }}
                onDrop={(e) => { if (dragIndex === null) return; e.preventDefault(); e.stopPropagation(); move(dragIndex, i); setDragIndex(null); }}
                onDragEnd={() => setDragIndex(null)}
                className={cn('reveal flex flex-col gap-2 transition-opacity', dragIndex === i && 'opacity-40')}>
                <div className="relative">
                  <img src={p.previewUrl} alt={`Selected photo ${i + 1}`} className="aspect-square w-full cursor-grab rounded-photo bg-sunken object-cover active:cursor-grabbing" />
                  {i === 0 ? <span className="absolute top-2 left-2 rounded-[5px] bg-surface px-1.5 py-0.5 text-[11px] font-medium">Cover</span> : null}
                  <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange((prev) => prev.filter((x) => x.localId !== p.localId))}
                    className="press absolute top-1.5 right-1.5 grid size-9 place-items-center rounded-full bg-surface text-ink shadow-float hover:bg-sunken">
                    <IconClose size={16} />
                  </button>
                  {p.status !== 'done' && p.status !== 'error' ? (
                    <div className="absolute inset-x-2 bottom-2 h-1.5 overflow-hidden rounded-full bg-white/80" role="progressbar" aria-label={`Uploading photo ${i + 1}`}
                      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.progress * 100)}>
                      <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${Math.max(5, p.progress * 100)}%` }} />
                    </div>
                  ) : null}
                </div>
                <div className="flex items-center justify-between gap-1">
                  <p className={cn('flex items-center gap-1 text-xs', p.status === 'error' ? 'text-danger' : p.status === 'done' ? 'text-accent' : 'text-ink-muted')} aria-live="polite">
                    {p.status === 'compressing' && 'Preparing…'}
                    {p.status === 'uploading' && `Uploading ${Math.round(p.progress * 100)}%`}
                    {p.status === 'done' && <><IconCheck size={14} />Uploaded</>}
                    {p.status === 'error' && p.error}
                  </p>
                  <span className="flex shrink-0">
                    {p.status === 'error' ? <button type="button" className="link mr-1 text-xs" onClick={() => process(p)}>Retry</button> : null}
                    <button type="button" aria-label={`Move photo ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, i - 1)} className="grid size-9 place-items-center rounded-control text-ink-muted hover:bg-sunken hover:text-ink disabled:opacity-30"><IconArrowLeft size={16} /></button>
                    <button type="button" aria-label={`Move photo ${i + 1} later`} disabled={i === value.length - 1} onClick={() => move(i, i + 1)} className="grid size-9 place-items-center rounded-control text-ink-muted hover:bg-sunken hover:text-ink disabled:opacity-30"><IconArrowRight size={16} /></button>
                  </span>
                </div>
                <label className="sr-only" htmlFor={`cat-${p.localId}`}>What does photo {i + 1} show?</label>
                <select id={`cat-${p.localId}`} value={p.category} onChange={(e) => update(p.localId, { category: e.target.value })}
                  className="h-10 w-full rounded-control border border-line-strong bg-surface px-2 text-sm">
                  {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
                <label className="sr-only" htmlFor={`cap-${p.localId}`}>Caption for photo {i + 1}</label>
                <input id={`cap-${p.localId}`} value={p.caption} maxLength={300} placeholder="Add a caption"
                  onChange={(e) => update(p.localId, { caption: e.target.value })}
                  className="h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 text-base md:text-sm" />
              </li>
            ))}
          </ul>
        </>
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
