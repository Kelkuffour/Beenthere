'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/cn';
import { mediaUrl } from '@/lib/media';
import type { Suggestions } from '@/server/services/discovery';
import { IconClock, IconClose, IconPin, IconSearch } from '../icons';

const RECENT_KEY = 'bt:recent-searches';
const MAX_RECENT = 6;

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENT) : [];
  } catch { return []; }
}
export function rememberSearch(q: string) {
  const t = q.trim();
  if (!t) return;
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([t, ...readRecent().filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, MAX_RECENT))); } catch { /* storage unavailable */ }
}

type Option =
  | { kind: 'query'; label: string; q: string }
  | { kind: 'recent'; label: string; q: string }
  | { kind: 'place'; label: string; href: string; sub: string; cover: { key: string; color: string } | null }
  | { kind: 'area'; label: string; href: string; sub: string };

/**
 * Search field with live suggestions (places and neighbourhoods) and recent
 * searches kept on this device only. Implements the ARIA combobox pattern;
 * without JavaScript it is a plain GET form to /search.
 */
export function SearchBox({ defaultValue = '', city, size = 'lg', autoFocus, hidden, placeholder = 'Search places, neighbourhoods...', mode = 'search', onPick }: {
  defaultValue?: string; city?: string; size?: 'md' | 'lg'; autoFocus?: boolean; hidden?: Record<string, string | undefined>;
  placeholder?: string; mode?: 'search' | 'contribute'; onPick?: (slug: string) => void;
}) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [data, setData] = useState<Suggestions | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const n = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/suggest?${new URLSearchParams({ q: term, ...(city ? { city } : {}) })}`);
        if (res.ok && n === seq.current) setData(await res.json() as Suggestions);
      } catch { /* suggestions are optional */ } finally { if (n === seq.current) setLoading(false); }
    }, 180);
    return () => clearTimeout(t);
  }, [q, city]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const term = q.trim();
  const showLive = term.length >= 2 && data;
  const options: Option[] = term.length < 2
    ? recent.map((r) => ({ kind: 'recent' as const, label: r, q: r }))
    : [
        ...(mode === 'search' ? [{ kind: 'query' as const, label: `Search for “${term}”`, q: term }] : []),
        ...(showLive ? data.places.map((p) => ({ kind: 'place' as const, label: p.name, href: `/places/${p.slug}`, sub: `${p.category} · ${p.area}, ${p.city}`, cover: p.cover })) : []),
        ...(showLive && mode === 'search' ? data.areas.map((a) => ({ kind: 'area' as const, label: a.name, href: `/search?city=${a.citySlug}&area=${a.slug}`, sub: `Neighbourhood in ${a.city}` })) : []),
      ];

  const go = (o: Option) => {
    setOpen(false);
    if (o.kind === 'query' || o.kind === 'recent') {
      rememberSearch(o.q);
      router.push(`/search?${new URLSearchParams(Object.entries({ ...hidden, q: o.q }).filter(([, v]) => v) as [string, string][])}`);
    } else if (o.kind === 'place') {
      rememberSearch(o.label);
      if (onPick) onPick(o.href.replace('/places/', '')); else router.push(o.href);
    } else router.push(o.href);
  };

  const listId = `${id}-list`;
  const expanded = open && (options.length > 0 || (term.length >= 2 && !!data));
  return (
    <div ref={box} className="relative">
      <form action="/search" role="search" onSubmit={(e) => {
        if (active >= 0 && options[active]) { e.preventDefault(); go(options[active]); return; }
        if (mode === 'contribute') { e.preventDefault(); return; }
        rememberSearch(q);
      }}>
        {Object.entries(hidden ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <label htmlFor={`${id}-q`} className="sr-only">{mode === 'contribute' ? 'Which place?' : 'Search places and neighbourhoods'}</label>
        <IconSearch size={size === 'lg' ? 20 : 18} className={cn('pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink-muted', size === 'lg' ? 'left-4' : 'left-3')} />
        <input
          id={`${id}-q`} name="q" type="search" value={q} autoComplete="off" autoFocus={autoFocus} placeholder={placeholder}
          role="combobox" aria-expanded={expanded} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(-1); }}
          onFocus={() => { setRecent(readRecent()); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, options.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
            else if (e.key === 'Escape') { setOpen(false); setActive(-1); }
          }}
          className={cn('w-full rounded-control border border-line-strong bg-surface text-ink placeholder:text-ink-muted transition-[border-color,box-shadow] hover:border-ink/60 focus:border-ink focus:shadow-float focus:outline-none [&::-webkit-search-cancel-button]:hidden',
            size === 'lg' ? 'h-14 pr-24 pl-12 text-base' : 'h-11 pr-20 pl-10 text-base md:text-sm')}
        />
        {q ? (
          <button type="button" onClick={() => { setQ(''); setData(null); setActive(-1); }} aria-label="Clear search"
            className={cn('absolute top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-control text-ink-muted hover:bg-sunken hover:text-ink', mode === 'search' ? (size === 'lg' ? 'right-[4.75rem]' : 'right-[4rem]') : 'right-2')}>
            <IconClose size={16} />
          </button>
        ) : null}
        {mode === 'search' ? (
          <button className={cn('absolute top-1/2 -translate-y-1/2 rounded-[6px] bg-ink px-3 text-sm font-medium text-canvas hover:bg-ink-soft', size === 'lg' ? 'right-2 h-10' : 'right-1.5 h-8')}>Search</button>
        ) : null}
      </form>

      {expanded ? (
        <div className="reveal absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-panel border border-line bg-surface shadow-float">
          {term.length < 2 && recent.length > 0 ? (
            <div className="flex items-center justify-between px-4 pt-3 pb-1">
              <p className="meta">Recent searches</p>
              <button type="button" className="text-xs text-ink-muted hover:text-ink" onClick={() => { try { localStorage.removeItem(RECENT_KEY); } catch { /* ignore */ } setRecent([]); }}>Clear</button>
            </div>
          ) : null}
          <ul id={listId} role="listbox" aria-label="Suggestions" className="max-h-[60vh] overflow-y-auto py-1.5">
            {options.map((o, i) => (
              <li key={`${o.kind}-${o.label}-${i}`} id={`${id}-opt-${i}`} role="option" aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()} onClick={() => go(o)} onMouseEnter={() => setActive(i)}
                className={cn('flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2 text-sm', i === active && 'bg-sunken')}>
                {o.kind === 'place' ? (
                  o.cover ? <img src={mediaUrl(o.cover.key, 480)} alt="" className="size-10 shrink-0 rounded-[6px] object-cover" style={{ backgroundColor: o.cover.color }} />
                    : <span className="grid size-10 shrink-0 place-items-center rounded-[6px] bg-sunken text-ink-muted"><IconPin size={18} /></span>
                ) : (
                  <span className="grid size-10 shrink-0 place-items-center text-ink-muted">
                    {o.kind === 'recent' ? <IconClock size={18} /> : o.kind === 'area' ? <IconPin size={18} /> : <IconSearch size={18} />}
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate font-medium">{o.label}</span>
                  {'sub' in o ? <span className="meta block truncate">{o.sub}</span> : null}
                </span>
              </li>
            ))}
          </ul>
          {term.length >= 2 && data && data.places.length === 0 && data.areas.length === 0 && !loading ? (
            <p className="border-t border-line px-4 py-3 text-sm text-ink-muted">No places match “{term}” yet.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
