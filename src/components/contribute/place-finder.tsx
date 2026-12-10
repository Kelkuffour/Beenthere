'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { mediaUrl } from '@/lib/media';
import type { Suggestions } from '@/server/services/discovery';
import { buttonClass, Spinner } from '../ui/button';
import { IconCamera, IconClose, IconPen, IconPin, IconPlus, IconSearch } from '../icons';

/**
 * Step one of contributing: find the place. Existing matches come first, with
 * their photo and address, so people add to the canonical profile; creating a
 * new place is offered once they've looked. The server still runs its own
 * duplicate checks when a place is created.
 */
export function PlaceFinder({ signedIn, initial = '' }: { signedIn: boolean; initial?: string }) {
  const [q, setQ] = useState(initial);
  const [data, setData] = useState<Suggestions | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const seq = useRef(0);
  const term = q.trim();

  useEffect(() => {
    if (term.length < 2) return;
    const n = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true); setError(false);
      try {
        const res = await fetch(`/api/suggest?${new URLSearchParams({ q: term })}`);
        if (!res.ok) throw new Error();
        const json = (await res.json()) as Suggestions;
        if (n === seq.current) setData(json);
      } catch { if (n === seq.current) setError(true); } finally { if (n === seq.current) setLoading(false); }
    }, 220);
    return () => clearTimeout(t);
  }, [term]);

  const gate = (href: string) => (signedIn ? href : `/login?next=${encodeURIComponent(href)}`);
  const places = term.length >= 2 ? data?.places ?? [] : [];
  const searched = term.length >= 2 && data !== null && !loading;

  return (
    <div>
      <label htmlFor="finder" className="text-sm font-medium">Which place did you visit?</label>
      <div className="relative mt-2">
        <IconSearch size={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-muted" />
        <input id="finder" type="search" value={q} autoComplete="off" autoFocus placeholder="Search places, neighbourhoods..."
          onChange={(e) => setQ(e.target.value)} aria-describedby="finder-help" aria-controls="finder-results"
          className="h-14 w-full rounded-control border border-line-strong bg-surface pr-12 pl-12 text-base placeholder:text-ink-muted hover:border-ink/60 focus:border-ink focus:shadow-float focus:outline-none [&::-webkit-search-cancel-button]:hidden" />
        {loading ? <Spinner className="absolute top-1/2 right-4 -translate-y-1/2 text-ink-muted" />
          : q ? <button type="button" onClick={() => { setQ(''); setData(null); }} aria-label="Clear" className="absolute top-1/2 right-2 grid size-10 -translate-y-1/2 place-items-center rounded-control text-ink-muted hover:bg-sunken"><IconClose size={16} /></button> : null}
      </div>
      <p id="finder-help" className="meta mt-2">Search first: if the place is already here, your photos and review go on its profile.</p>

      <div id="finder-results" aria-live="polite" className="mt-6">
        {error ? <p role="alert" className="text-sm text-danger">Search isn’t available right now. Try again in a moment.</p> : null}
        {places.length > 0 ? (
          <>
            <p className="meta mb-3">{places.length === 1 ? 'Is this the place?' : 'Is it one of these?'}</p>
            <ul className="divide-y divide-line rounded-panel border border-line bg-surface">
              {places.map((p) => (
                <li key={p.id} className="reveal flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                  <Link href={`/places/${p.slug}`} className="flex min-w-0 flex-1 items-center gap-3">
                    {p.cover ? <img src={mediaUrl(p.cover.key, 480)} alt="" className="size-16 shrink-0 rounded-[8px] object-cover" style={{ backgroundColor: p.cover.color }} />
                      : <span className="grid size-16 shrink-0 place-items-center rounded-[8px] bg-sunken text-ink-muted"><IconPin size={20} /></span>}
                    <span className="min-w-0">
                      <span className="block truncate font-semibold tracking-[-0.01em]">{p.name}</span>
                      <span className="meta block truncate">{p.category} · {p.area}, {p.city}</span>
                      <span className="meta block">{p.photoCount} photo{p.photoCount === 1 ? '' : 's'}</span>
                    </span>
                  </Link>
                  <div className="flex shrink-0 gap-2">
                    <Link href={gate(`/places/${p.slug}/photos/new`)} className={buttonClass('secondary', 'sm', 'flex-1')}><IconCamera size={16} />Add photos</Link>
                    <Link href={gate(`/places/${p.slug}/review`)} className={buttonClass('primary', 'sm', 'flex-1')}><IconPen size={16} />Review</Link>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : searched ? (
          <p className="text-sm text-ink-muted">No place called “{term}” on BeenThere yet.</p>
        ) : null}

        <div className="mt-8 flex flex-col gap-3 rounded-panel bg-sunken p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">{searched && places.length === 0 ? 'Be the first to discover this place.' : 'Not in the list?'}</p>
            <p className="meta mt-0.5">You’ll need one photo you took there and a pin on the map.</p>
          </div>
          <Link href={gate(`/places/new${term ? `?name=${encodeURIComponent(term)}` : ''}`)} className={buttonClass(searched && places.length === 0 ? 'accent' : 'secondary', 'md')}>
            <IconPlus size={18} />Add a new place
          </Link>
        </div>
      </div>
    </div>
  );
}
