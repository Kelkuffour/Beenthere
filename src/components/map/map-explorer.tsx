'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MapPin } from '@/server/services/discovery';
import { mediaUrl } from '@/lib/media';
import { formatRating } from '@/lib/domain/ratings';
import { IconLocate } from '../icons';
import type { MapMarker } from './leaflet-map';

const LeafletMap = dynamic(() => import('./leaflet-map').then((m) => m.LeafletMap), { ssr: false, loading: () => <div className="skeleton size-full" /> });

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function popup(p: MapPin) {
  const img = p.coverKey ? `<img src="${esc(mediaUrl(p.coverKey, 480))}" alt="" style="width:100%;aspect-ratio:4/3;object-fit:cover;background:${esc(p.coverColor ?? '#e8e1d5')};display:block;margin-bottom:8px" />` : '';
  const rating = p.ratingAvg !== null ? ` · ${esc(formatRating(p.ratingAvg))}★ (${p.reviewCount})` : '';
  return `${img}<a href="/places/${esc(p.slug)}" style="font-family:var(--font-display);font-size:17px;color:#1d1b18;text-decoration:none">${esc(p.name)}</a><div style="font-size:12px;color:#5e574d;margin-top:2px">${esc(p.category)} · ${esc(p.area)}${rating}</div>`;
}

export function MapExplorer({ center, categories, category, cities, citySlug }: {
  center: { lat: number; lng: number; zoom: number };
  categories: { slug: string; name: string }[];
  category?: string;
  cities: { slug: string; name: string; lat: number; lng: number; zoom: number }[];
  citySlug?: string;
}) {
  const router = useRouter();
  const [pins, setPins] = useState<MapPin[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'zoom' | 'error'>('idle');
  const [view, setView] = useState(center);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ctrl = useRef<AbortController | null>(null);

  const onBounds = useCallback((b: [number, number, number, number]) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      ctrl.current?.abort();
      const c = new AbortController(); ctrl.current = c;
      setStatus('loading');
      try {
        const res = await fetch(`/api/map?bbox=${b.map((n) => n.toFixed(5)).join(',')}${category ? `&category=${category}` : ''}`, { signal: c.signal });
        if (res.status === 400) { setStatus('zoom'); setPins([]); return; }
        if (!res.ok) throw new Error();
        setPins(((await res.json()) as { pins: MapPin[] }).pins);
        setStatus('idle');
      } catch (e) { if ((e as Error).name !== 'AbortError') setStatus('error'); }
    }, 350);
  }, [category]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); ctrl.current?.abort(); }, []);

  const markers: MapMarker[] = useMemo(() => pins.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, label: p.name, html: popup(p) })), [pins]);
  const setParam = (k: string, v?: string) => {
    const sp = new URLSearchParams(window.location.search);
    if (v) sp.set(k, v); else sp.delete(k);
    router.replace(`/map?${sp}`);
  };

  return (
    <div className="grid h-[calc(100dvh-3.5rem-4.5rem)] grid-rows-[auto_1fr] lg:h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_22rem] lg:grid-rows-1">
      <div className="relative order-2 min-h-0 lg:order-1">
        <LeafletMap center={view} zoom={view.zoom} markers={markers} onBoundsChange={onBounds} label="Map of places" className="size-full" />
        <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center">
          {status === 'zoom' ? <p className="pointer-events-auto bg-ink px-3 py-1.5 text-xs text-paper">Zoom in to see places</p>
            : status === 'error' ? <p className="pointer-events-auto bg-danger px-3 py-1.5 text-xs text-white">Couldn’t load places. Move the map to retry.</p>
            : status === 'loading' ? <p className="pointer-events-auto bg-paper-raised px-3 py-1.5 text-xs shadow-sm">Loading…</p> : null}
        </div>
        <button type="button" onClick={() => navigator.geolocation?.getCurrentPosition((p) => setView({ lat: p.coords.latitude, lng: p.coords.longitude, zoom: 15 }))}
          className="absolute right-3 bottom-6 z-[500] inline-flex h-10 items-center gap-1.5 bg-paper-raised px-3 text-sm shadow-md hover:bg-white">
          <IconLocate size={16} /> Near me
        </button>
      </div>
      <aside className="order-1 border-b border-line bg-paper lg:order-2 lg:overflow-y-auto lg:border-b-0 lg:border-l">
        <div className="flex gap-2 overflow-x-auto p-3 lg:flex-wrap">
          <label className="sr-only" htmlFor="map-city">City</label>
          <select id="map-city" value={citySlug ?? ''} onChange={(e) => { const c = cities.find((x) => x.slug === e.target.value); if (c) setView({ lat: c.lat, lng: c.lng, zoom: c.zoom }); setParam('city', e.target.value || undefined); }}
            className="h-9 rounded-xs border border-line-strong bg-paper-raised px-2 text-sm">
            {cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
          <label className="sr-only" htmlFor="map-cat">Category</label>
          <select id="map-cat" value={category ?? ''} onChange={(e) => setParam('category', e.target.value || undefined)} className="h-9 rounded-xs border border-line-strong bg-paper-raised px-2 text-sm">
            <option value="">All categories</option>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </div>
        <p className="meta hidden px-4 pb-2 lg:block" aria-live="polite">{pins.length} place{pins.length === 1 ? '' : 's'} in view</p>
        <ul className="hidden divide-y divide-line border-t border-line lg:block">
          {pins.slice(0, 60).map((p) => (
            <li key={p.id}>
              <Link href={`/places/${p.slug}`} className="flex gap-3 px-4 py-3 hover:bg-paper-sunk">
                {p.coverKey ? <img src={mediaUrl(p.coverKey, 480)} alt="" loading="lazy" className="size-14 shrink-0 object-cover" style={{ backgroundColor: p.coverColor ?? undefined }} /> : <span className="size-14 shrink-0 bg-paper-sunk" />}
                <span className="min-w-0">
                  <span className="block truncate font-display text-base">{p.name}</span>
                  <span className="meta block">{p.category} · {p.area}{p.ratingAvg !== null ? ` · ${formatRating(p.ratingAvg)}` : ''}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
