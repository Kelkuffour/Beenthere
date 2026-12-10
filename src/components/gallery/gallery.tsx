'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { Photo } from '../ui/photo';
import { photoAspect } from '@/lib/media';
import { HelpfulButton } from '../post/actions';
import { buttonClass } from '../ui/button';
import { IconArrowLeft, IconArrowRight, IconClose, IconFlag, IconGrid } from '../icons';
import { formatDate } from '@/lib/domain/dates';
import { mediaUrl } from '@/lib/media';

export interface GalleryItem {
  id: string; key: string; width: number; height: number; color: string | null; category: string; caption: string | null;
  helpfulCount: number; viewerHelpful: boolean; createdAt: string; visitDate: string | null;
  author: { username: string; displayName: string | null };
}

type ViewerProps = { placeName: string; signedIn: boolean; viewerUsername: string | null; categoryNames: Record<string, string> };

/** Opens the fullscreen viewer and returns focus to whatever opened it. */
function useViewer(count: number) {
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const lastTrigger = useRef<HTMLElement | null>(null);
  const show = (i: number, trigger?: HTMLElement | null) => {
    if (trigger) lastTrigger.current = trigger;
    setOpen(i);
    if (!dialog.current?.open) dialog.current?.showModal();
  };
  const close = useCallback(() => { dialog.current?.close(); }, []);
  const step = useCallback((d: number) => setOpen((i) => (i === null ? null : (i + d + count) % count)), [count]);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); };
    const onClose = () => { setOpen(null); lastTrigger.current?.focus(); };
    el.addEventListener('keydown', onKey); el.addEventListener('close', onClose);
    return () => { el.removeEventListener('keydown', onKey); el.removeEventListener('close', onClose); };
  }, [step]);
  return { open, dialog, show, close, step };
}

/** Fullscreen photo viewer: attribution, caption, visit date; arrows, keys and swipe. */
function PhotoViewer({ items, open, dialogRef, close, step, placeName, signedIn, viewerUsername, categoryNames }: ViewerProps & {
  items: GalleryItem[]; open: number | null; dialogRef: React.RefObject<HTMLDialogElement | null>; close: () => void; step: (d: number) => void;
}) {
  const touch = useRef<number | null>(null);
  const current = open !== null ? items[open] : null;
  return (
    <dialog ref={dialogRef} aria-label={`Photos of ${placeName}`} className="m-0 h-dvh max-h-none w-screen max-w-none bg-night p-0 text-canvas backdrop:bg-night"
      onClick={(e) => { if (e.target === dialogRef.current) close(); }}>
      {current ? (
        <div className="flex h-full flex-col"
          onTouchStart={(e) => { touch.current = e.touches[0]?.clientX ?? null; }}
          onTouchEnd={(e) => { const x = e.changedTouches[0]?.clientX; if (touch.current !== null && x !== undefined && Math.abs(x - touch.current) > 50) step(x < touch.current ? 1 : -1); touch.current = null; }}>
          <div className="flex items-center justify-between px-3 py-2 text-sm md:px-5">
            <span className="tabular text-canvas/70">{(open ?? 0) + 1} / {items.length}</span>
            <button type="button" onClick={close} className="press grid size-11 place-items-center rounded-control hover:bg-white/10" autoFocus><IconClose /><span className="sr-only">Close</span></button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 md:px-20">
            <img key={current.id} src={mediaUrl(current.key, 1600)} alt={current.caption ?? `${categoryNames[current.category] ?? 'Photo'} at ${placeName}`}
              width={current.width} height={current.height} className="reveal max-h-full max-w-full rounded-[4px] object-contain" style={{ backgroundColor: current.color ?? undefined }} />
            {items.length > 1 ? (
              <>
                <button type="button" onClick={() => step(-1)} className="press absolute left-3 top-1/2 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 hover:bg-white/20 md:grid"><IconArrowLeft /><span className="sr-only">Previous photo</span></button>
                <button type="button" onClick={() => step(1)} className="press absolute right-3 top-1/2 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 hover:bg-white/20 md:grid"><IconArrowRight /><span className="sr-only">Next photo</span></button>
              </>
            ) : null}
          </div>
          <div className="safe-bottom flex flex-wrap items-end justify-between gap-3 px-4 py-4 text-sm md:px-6 [&_button]:text-canvas/80">
            <div className="min-w-0">
              {current.caption ? <p className="mb-1 max-w-2xl text-canvas">{current.caption}</p> : null}
              <p className="text-canvas/65">
                {categoryNames[current.category] ?? current.category} · by <Link className="underline decoration-canvas/30 underline-offset-2 hover:text-canvas" href={`/u/${current.author.username}`}>{current.author.displayName ?? current.author.username}</Link>
                {current.visitDate ? ` · visited ${formatDate(current.visitDate)}` : ` · ${formatDate(current.createdAt)}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <HelpfulButton key={current.id} photoId={current.id} initial={current.viewerHelpful} count={current.helpfulCount} signedIn={signedIn}
                disabled={viewerUsername === current.author.username} />
              <Link href={`/report?type=photo&id=${current.id}`} className="inline-flex h-11 items-center gap-1.5 rounded-control px-2.5 text-canvas/70 hover:bg-white/10 hover:text-canvas"><IconFlag size={16} /> Report</Link>
            </div>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

/** All photos of a place: masonry at natural proportions, viewer, "More photos". */
export function Gallery({ placeName, locationId, initial, nextCursor, query, signedIn, viewerUsername, categoryNames }: ViewerProps & {
  locationId: string; initial: GalleryItem[]; nextCursor: string | null; query: string;
}) {
  const [items, setItems] = useState(initial);
  const [cursor, setCursor] = useState(nextCursor);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { open, dialog, show, close, step } = useViewer(items.length);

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

  return (
    <>
      <ul className="masonry">
        {items.map((p, i) => (
          <li key={p.id}>
            <button type="button" onClick={(e) => show(i, e.currentTarget)} className="group block w-full rounded-photo text-left">
              <Photo storageKey={p.key} color={p.color} alt={p.caption ?? `${categoryNames[p.category] ?? 'Photo'} at ${placeName}`} aspect={photoAspect(p.width, p.height)} maxWidth={960} zoom
                sizes="(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 50vw" className="rounded-photo" />
              <span className="meta mt-1.5 block truncate">{p.author.displayName ?? p.author.username}{p.caption ? ` · ${p.caption}` : ''}</span>
              <span className="sr-only">Open photo {i + 1} of {items.length}</span>
            </button>
          </li>
        ))}
      </ul>
      {cursor ? (
        <div className="mt-8 flex flex-col items-center gap-2">
          <button type="button" onClick={loadMore} disabled={loading} className={buttonClass('secondary')}>{loading ? 'Loading…' : 'More photos'}</button>
          {loadError ? <p role="alert" className="text-xs text-danger">{loadError}</p> : null}
        </div>
      ) : null}
      <PhotoViewer items={items} open={open} dialogRef={dialog} close={close} step={step} placeName={placeName} signedIn={signedIn} viewerUsername={viewerUsername} categoryNames={categoryNames} />
    </>
  );
}

/**
 * Place profile header gallery. Desktop: one large photo and four smaller.
 * Phones: a swipeable strip with a counter. Every photo opens the viewer.
 */
export function PlaceHeroGallery({ items, slug, photoCount, ...viewer }: ViewerProps & { items: GalleryItem[]; slug: string; photoCount: number }) {
  const { open, dialog, show, close, step } = useViewer(items.length);
  const [index, setIndex] = useState(0);
  const strip = useRef<HTMLUListElement>(null);
  const label = (p: GalleryItem) => p.caption ?? `${viewer.categoryNames[p.category] ?? 'Photo'} at ${viewer.placeName}`;
  return (
    <div className="relative">
      {/* Phones and small tablets */}
      <ul ref={strip} className="scroll-row -mx-5 gap-0 md:hidden" aria-label={`Photos of ${viewer.placeName}`}
        onScroll={(e) => { const el = e.currentTarget; setIndex(Math.round(el.scrollLeft / Math.max(el.clientWidth, 1))); }}>
        {items.map((p, i) => (
          <li key={p.id} className="w-full shrink-0">
            <button type="button" onClick={(e) => show(i, e.currentTarget)} className="block w-full">
              <Photo storageKey={p.key} color={p.color} alt={label(p)} aspect="4/3" priority={i === 0} sizes="100vw" />
            </button>
          </li>
        ))}
      </ul>
      {items.length > 1 ? (
        <span aria-hidden className="absolute right-3 bottom-3 rounded-[6px] bg-surface px-2 py-0.5 text-xs font-medium tabular md:hidden">{index + 1} / {items.length}</span>
      ) : null}

      {/* Desktop */}
      <div className={cn('hidden gap-2 overflow-hidden rounded-panel md:grid md:h-[min(62vh,560px)]', items.length >= 3 ? 'md:grid-cols-4 md:grid-rows-2' : items.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-1')}>
        {items.slice(0, 5).map((p, i) => (
          <button key={p.id} type="button" onClick={(e) => show(i, e.currentTarget)}
            className={cn('group relative block overflow-hidden', i === 0 && items.length >= 3 && 'col-span-2 row-span-2', items.length === 3 && i > 0 && 'col-span-2', items.length === 4 && i === 3 && 'col-span-2')}>
            <Photo storageKey={p.key} color={p.color} alt={label(p)} priority={i === 0} zoom className="h-full"
              sizes={i === 0 ? '50vw' : '25vw'} maxWidth={i === 0 ? 1600 : 960} />
          </button>
        ))}
      </div>
      <Link href={`/places/${slug}/photos`} className={buttonClass('inverse', 'sm', 'absolute right-3 bottom-3 hidden border border-line shadow-float md:inline-flex')}>
        <IconGrid size={16} />View all {photoCount} photo{photoCount === 1 ? '' : 's'}
      </Link>
      <PhotoViewer items={items} open={open} dialogRef={dialog} close={close} step={step} {...viewer} />
    </div>
  );
}
