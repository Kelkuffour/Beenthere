'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MapPin } from '@/server/services/discovery';
import { cn } from '@/lib/cn';
import { mediaUrl } from '@/lib/media';
import { formatRating } from '@/lib/domain/ratings';
import { chipClass } from '../ui/misc';
import { buttonClass, Spinner } from '../ui/button';
import { IconClose, IconList, IconLocate, IconMap, IconSearch, IconStar } from '../icons';
import type { MapMarker } from './leaflet-map';

const LeafletMap = dynamic(() => import('./leaflet-map').then((m) => m.LeafletMap), { ssr: false, loading: () => <div className="skeleton size-full" /> });

type BBox = [number, number, number, number];

function Thumb({ p, className }: { p: MapPin; className?: string }) {
  return p.coverKey
    ? <img src={mediaUrl(p.coverKey, 480)} alt="" loading="lazy" className={cn('shrink-0 rounded-[8px] object-cover', className)} style={{ backgroundColor: p.coverColor ?? undefined }} />
    : <span className={cn('shrink-0 rounded-[8px] bg-sunken', className)} />;
}

function PinMeta({ p }: { p: MapPin }) {
  return (
    <span className="meta flex items-center gap-1.5 truncate">
      {p.ratingAvg !== null ? <span className="inline-flex items-center gap-0.5 font-medium text-ink"><IconStar size={12} />{formatRating(p.ratingAvg)}</span> : null}
      <span className="truncate">{p.category} · {p.area}</span>
    </span>
  );
}

/**
 * Map discovery. Desktop: list and map side by side. Phones: a full-height
 * map with a bottom sheet for the list and a preview card for the selected
 * place. Places load for the first view; after the map moves, "Search this
 * area" reloads, so panning never reshuffles the list unasked.
 */
export function MapExplorer({ center, categories, category, cities, citySlug }: {
  center: { lat: number; lng: number; zoom: number };
  categories: { slug: string; name: string }[];
  category?: string;
  cities: { slug: string; name: string; lat: number; lng: number; zoom: number }[];
  citySlug?: string;
}) {
  const router = useRouter();
  const [pins, setPins] = useState<MapPin[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'zoom' | 'error'>('loading');
  const [view, setView] = useState(center);
  const [moved, setMoved] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const bbox = useRef<BBox | null>(null);
  const loadedOnce = useRef(false);
  const ctrl = useRef<AbortController | null>(null);

  const load = useCallback(async (b: BBox) => {
    ctrl.current?.abort();
    const c = new AbortController(); ctrl.current = c;
    setStatus('loading'); setMoved(false);
    try {
      const res = await fetch(`/api/map?bbox=${b.map((n) => n.toFixed(5)).join(',')}${category ? `&category=${category}` : ''}`, { signal: c.signal });
      if (res.status === 400) { setStatus('zoom'); setPins([]); return; }
      if (!res.ok) throw new Error();
      setPins(((await res.json()) as { pins: MapPin[] }).pins);
      setStatus('idle');
    } catch (e) { if ((e as Error).name !== 'AbortError') setStatus('error'); }
  }, [category]);

  const onBounds = useCallback((b: BBox) => {
    bbox.current = b;
    if (!loadedOnce.current) { loadedOnce.current = true; void load(b); } else setMoved(true);
  }, [load]);

  // A new category or city reloads the current view.
  useEffect(() => { if (bbox.current) void load(bbox.current); }, [load]);
  useEffect(() => () => ctrl.current?.abort(), []);

  const markers: MapMarker[] = useMemo(() => pins.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, label: p.name })), [pins]);
  const current = pins.find((p) => p.id === selected) ?? null;
  const setParam = (k: string, v?: string) => {
    const sp = new URLSearchParams(window.location.search);
    if (v) sp.set(k, v); else sp.delete(k);
    router.replace(`/map?${sp}`, { scroll: false });
  };
  const select = (id: string | null) => {
    setSelected(id);
    if (id) document.getElementById(`map-item-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const filters = (
    <div className="flex items-center gap-2">
      <label className="sr-only" htmlFor="map-city">City</label>
      <select id="map-city" value={citySlug ?? ''} onChange={(e) => { const c = cities.find((x) => x.slug === e.target.value); if (c) setView({ lat: c.lat, lng: c.lng, zoom: c.zoom }); setParam('city', e.target.value || undefined); }}
        className="h-9 shrink-0 rounded-control border border-line bg-surface pr-2 pl-2.5 text-sm font-medium">
        {cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
      </select>
      <div className="scroll-row min-w-0 flex-1 gap-1.5" role="group" aria-label="Category">
        <button type="button" aria-pressed={!category} onClick={() => setParam('category')} className={chipClass(!category)}>All</button>
        {categories.map((c) => (
          <button key={c.slug} type="button" aria-pressed={category === c.slug} onClick={() => setParam('category', category === c.slug ? undefined : c.slug)} className={chipClass(category === c.slug)}>{c.name}</button>
        ))}
      </div>
    </div>
  );

  const list = (
    <ul className="divide-y divide-line">
      {pins.slice(0, 80).map((p) => (
        <li key={p.id} id={`map-item-${p.id}`}>
          <div className={cn('flex items-center gap-3 px-4 py-3 transition-colors', selected === p.id ? 'bg-sunken' : 'hover:bg-sunken/60')}
            onMouseEnter={() => setSelected(p.id)}>
            <Thumb p={p} className="size-16" />
            <Link href={`/places/${p.slug}`} className="min-w-0 flex-1">
              <span className="block truncate text-[0.9375rem] font-semibold tracking-[-0.01em]">{p.name}</span>
              <PinMeta p={p} />
              <span className="meta block">{p.reviewCount} review{p.reviewCount === 1 ? '' : 's'}</span>
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );

  const statusLine = status === 'loading' ? 'Loading places…'
    : status === 'zoom' ? 'Zoom in to see places'
    : status === 'error' ? 'Couldn’t load places.'
    : `${pins.length} place${pins.length === 1 ? '' : 's'} in this area`;

  return (
    <div className="relative grid h-[calc(100dvh-3.5rem-58px-env(safe-area-inset-bottom))] grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr] lg:h-[calc(100dvh-4rem)] lg:grid-cols-[26rem_minmax(0,1fr)] lg:grid-rows-1">
      {/* Desktop list */}
      <aside className="hidden min-h-0 flex-col border-r border-line bg-canvas lg:flex" aria-label="Places in view">
        <div className="space-y-3 border-b border-line p-4">{filters}<p className="meta" aria-live="polite">{statusLine}</p></div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {pins.length === 0 && status === 'idle' ? <p className="px-4 py-10 text-center text-sm text-ink-muted">No places here yet. Try another area or category.</p> : list}
        </div>
      </aside>

      {/* Phone controls */}
      <div className="border-b border-line bg-canvas px-4 py-2.5 lg:hidden">{filters}</div>

      <div className="map-stage relative min-h-0">
        <LeafletMap center={view} zoom={view.zoom} markers={markers} onBoundsChange={onBounds} label="Map of places" className="size-full"
          cluster selectedId={selected} onSelect={select} />

        <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center px-3">
          {moved && status !== 'loading' ? (
            <button type="button" onClick={() => bbox.current && load(bbox.current)} className={buttonClass('inverse', 'sm', 'reveal pointer-events-auto border border-line shadow-float')}>
              <IconSearch size={16} />Search this area
            </button>
          ) : status === 'loading' ? (
            <p className="pointer-events-auto inline-flex h-9 items-center gap-2 rounded-control bg-surface px-3 text-sm shadow-float"><Spinner className="size-3.5" />Loading</p>
          ) : status === 'zoom' ? (
            <p className="pointer-events-auto rounded-control bg-ink px-3 py-2 text-sm text-canvas">Zoom in to see places</p>
          ) : status === 'error' ? (
            <p role="alert" className="pointer-events-auto rounded-control bg-danger px-3 py-2 text-sm text-white">Couldn’t load places. Try “Search this area”.</p>
          ) : null}
        </div>

        <button type="button" aria-label="Show places near me"
          onClick={() => navigator.geolocation?.getCurrentPosition((p) => setView({ lat: p.coords.latitude, lng: p.coords.longitude, zoom: 15 }))}
          className="press absolute top-3 right-3 z-[500] grid size-11 place-items-center rounded-control border border-line bg-surface shadow-float hover:bg-sunken">
          <IconLocate size={18} />
        </button>

        {/* Selected place preview */}
        {current ? (
          <div className="reveal absolute inset-x-3 bottom-20 z-[600] mx-auto max-w-md lg:bottom-6">
            <div className="flex items-center gap-3 rounded-panel border border-line bg-surface p-2.5 pr-1 shadow-float">
              <Thumb p={current} className="size-20" />
              <Link href={`/places/${current.slug}`} className="min-w-0 flex-1">
                <span className="block truncate font-semibold tracking-[-0.01em]">{current.name}</span>
                <PinMeta p={current} />
                <span className="mt-1 inline-block text-sm font-medium underline decoration-line-strong underline-offset-4">View place</span>
              </Link>
              <button type="button" onClick={() => setSelected(null)} className="grid size-11 shrink-0 place-items-center self-start rounded-control text-ink-muted hover:bg-sunken" aria-label="Close preview"><IconClose size={18} /></button>
            </div>
          </div>
        ) : null}

        {/* Phone bottom sheet */}
        <div className={cn('absolute inset-x-0 bottom-0 z-[550] flex flex-col rounded-t-panel border-t border-line bg-surface shadow-sheet transition-[height] duration-300 ease-[var(--ease-sheet)] lg:hidden',
          sheet ? 'h-[70%]' : 'h-16')}>
          <button type="button" onClick={() => setSheet((s) => !s)} aria-expanded={sheet} aria-controls="map-sheet-list"
            className="flex h-16 shrink-0 flex-col items-center justify-center gap-1.5">
            <span aria-hidden className="h-1 w-9 rounded-full bg-line-strong/50" />
            <span className="flex items-center gap-1.5 text-sm font-medium" aria-live="polite">
              {sheet ? <IconMap size={16} /> : <IconList size={16} />}{sheet ? 'Show map' : statusLine}
            </span>
          </button>
          <div id="map-sheet-list" hidden={!sheet} className="min-h-0 flex-1 overflow-y-auto border-t border-line">
            {pins.length === 0 && status === 'idle' ? <p className="px-4 py-10 text-center text-sm text-ink-muted">No places here yet.</p> : list}
          </div>
        </div>
      </div>
    </div>
  );
}
