'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Photo } from '../ui/photo';
import { HelpfulButton } from '../post/actions';
import { IconArrowLeft, IconArrowRight, IconClose, IconFlag } from '../icons';
import { formatDate } from '@/lib/domain/dates';
import { mediaUrl } from '@/lib/media';

export interface GalleryItem {
  id: string; key: string; width: number; height: number; color: string | null; category: string; caption: string | null;
  helpfulCount: number; viewerHelpful: boolean; createdAt: string; visitDate: string | null;
  author: { username: string; displayName: string | null };
}

/** Photo grid with a keyboard-accessible fullscreen viewer and "load more". */
export function Gallery({ placeName, locationId, initial, nextCursor, query, signedIn, viewerUsername, categoryNames }: {
  placeName: string; locationId: string; initial: GalleryItem[]; nextCursor: string | null; query: string;
  signedIn: boolean; viewerUsername: string | null; categoryNames: Record<string, string>;
}) {
  const [items, setItems] = useState(initial);
  const [cursor, setCursor] = useState(nextCursor);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const lastTrigger = useRef<HTMLElement | null>(null);

  const loadMore = async () => {
    if (!cursor) return;
    setLoading(true); setLoadError(null);
    try {
      const res = await fetch(`/api/places/${locationId}/photos?${query}&cursor=${encodeURIComponent(cursor)}`);
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { items: GalleryItem[]; nextCursor: string | null };
      setItems((s) => [...s, ...data.items]);
      setCursor(data.nextCursor);
    } catch { setLoadError('Couldn’t load more photos. Try again.'); } finally { setLoading(false); }
  };

  const show = (i: number, trigger?: HTMLElement) => {
    if (trigger) lastTrigger.current = trigger;
    setOpen(i);
    if (!dialog.current?.open) dialog.current?.showModal();
  };
  const close = useCallback(() => { dialog.current?.close(); }, []);
  const step = useCallback((d: number) => setOpen((i) => (i === null ? null : (i + d + items.length) % items.length)), [items.length]);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); };
    const onClose = () => { setOpen(null); lastTrigger.current?.focus(); };
    el.addEventListener('keydown', onKey); el.addEventListener('close', onClose);
    return () => { el.removeEventListener('keydown', onKey); el.removeEventListener('close', onClose); };
  }, [step]);

  // Swipe on touch screens.
  const touch = useRef<number | null>(null);
  const current = open !== null ? items[open] : null;

  return (
    <>
      <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((p, i) => (
          <li key={p.id}>
            <button type="button" onClick={(e) => show(i, e.currentTarget)} className="group block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laterite">
              <Photo storageKey={p.key} color={p.color} alt={p.caption ?? `${categoryNames[p.category] ?? 'Photo'} at ${placeName}`} aspect="1" maxWidth={960}
                sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw" imgClassName="transition-transform duration-500 group-hover:scale-[1.02]" />
              <span className="sr-only">Open photo {i + 1} of {items.length}</span>
            </button>
          </li>
        ))}
      </ul>
      {cursor ? (
        <div className="mt-8 flex flex-col items-center gap-2">
          <button type="button" onClick={loadMore} disabled={loading} className="h-11 border border-ink/80 px-5 text-sm hover:bg-ink hover:text-paper disabled:opacity-50">{loading ? 'Loading…' : 'More photos'}</button>
          {loadError ? <p role="alert" className="text-xs text-danger">{loadError}</p> : null}
        </div>
      ) : null}

      <dialog ref={dialog} aria-label={`Photos of ${placeName}`} className="m-0 h-dvh max-h-none w-screen max-w-none bg-[#0f0e0c] p-0 text-paper backdrop:bg-black/80"
        onClick={(e) => { if (e.target === dialog.current) close(); }}>
        {current ? (
          <div className="flex h-full flex-col"
            onTouchStart={(e) => { touch.current = e.touches[0]?.clientX ?? null; }}
            onTouchEnd={(e) => { const x = e.changedTouches[0]?.clientX; if (touch.current !== null && x !== undefined && Math.abs(x - touch.current) > 50) step(x < touch.current ? 1 : -1); touch.current = null; }}>
            <div className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="tabular-nums text-paper/70">{(open ?? 0) + 1} / {items.length}</span>
              <button type="button" onClick={close} className="grid size-11 place-items-center hover:bg-white/10" autoFocus><IconClose /><span className="sr-only">Close</span></button>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 md:px-16">
              <img key={current.id} src={mediaUrl(current.key, 1600)} alt={current.caption ?? `${categoryNames[current.category] ?? 'Photo'} at ${placeName}`}
                width={current.width} height={current.height} className="max-h-full max-w-full object-contain" style={{ backgroundColor: current.color ?? undefined }} />
              {items.length > 1 ? (
                <>
                  <button type="button" onClick={() => step(-1)} className="absolute left-2 top-1/2 hidden size-12 -translate-y-1/2 place-items-center bg-black/40 hover:bg-black/70 md:grid"><IconArrowLeft /><span className="sr-only">Previous photo</span></button>
                  <button type="button" onClick={() => step(1)} className="absolute right-2 top-1/2 hidden size-12 -translate-y-1/2 place-items-center bg-black/40 hover:bg-black/70 md:grid"><IconArrowRight /><span className="sr-only">Next photo</span></button>
                </>
              ) : null}
            </div>
            <div className="flex flex-wrap items-end justify-between gap-3 px-4 py-4 text-sm [&_button]:text-paper/80">
              <div className="min-w-0">
                {current.caption ? <p className="mb-1 text-paper">{current.caption}</p> : null}
                <p className="text-paper/65">
                  {categoryNames[current.category] ?? current.category} · by <Link className="underline decoration-paper/30 underline-offset-2 hover:text-paper" href={`/u/${current.author.username}`}>{current.author.displayName ?? current.author.username}</Link>
                  {current.visitDate ? ` · visited ${formatDate(current.visitDate)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <HelpfulButton key={current.id} photoId={current.id} initial={current.viewerHelpful} count={current.helpfulCount} signedIn={signedIn}
                  disabled={viewerUsername === current.author.username} />
                <Link href={`/report?type=photo&id=${current.id}`} className="inline-flex items-center gap-1 text-paper/70 hover:text-paper"><IconFlag size={16} /> Report</Link>
              </div>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
