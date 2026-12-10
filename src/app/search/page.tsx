import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { getViewer } from '@/server/auth/viewer';
import { searchPlaces } from '@/server/services/discovery';
import { getAreas, getReference } from '@/server/services/reference';
import { flattenParams, searchParamsSchema, type SearchSort } from '@/lib/validation/discovery';
import { PlaceRow } from '@/components/place/place-cards';
import { Pager } from '@/components/ui/pager';
import { EmptyState } from '@/components/ui/misc';
import { ButtonLink } from '@/components/ui/button';
import { NearMeButton } from '@/components/discovery/near-me';
import { IconMap, IconSearch } from '@/components/icons';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const SORT_LABEL: Record<SearchSort, string> = { relevance: 'Best match', rating: 'Highest rated', recent: 'Newest', reviews: 'Most reviewed', visited: 'Recently visited', distance: 'Nearest' };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const p = searchParamsSchema.parse(flattenParams(await searchParams));
  return { title: p.q ? `“${p.q}” — search` : 'Search places', robots: { index: false, follow: true } };
}

export default async function SearchPage({ searchParams }: Props) {
  const raw = flattenParams(await searchParams);
  const p = searchParamsSchema.parse(raw);
  const viewer = await getViewer();
  const ref = await getReference();
  const [result, areas] = await Promise.all([searchPlaces(viewer?.id ?? null, p), p.city ? getAreas(p.city) : Promise.resolve([])]);
  const keep = { intent: raw.intent === 'photos' || raw.intent === 'review' ? raw.intent : undefined, q: p.q, city: p.city, area: p.area, category: p.category, minRating: p.minRating?.toString(), maxPerPerson: p.maxPerPerson?.toString(), near: p.near, radiusKm: p.radiusKm?.toString(), sort: p.sort === 'relevance' ? undefined : p.sort };
  const href = (o: Record<string, string | undefined>) => {
    const s = new URLSearchParams(Object.entries({ ...keep, ...o }).filter(([, v]) => v) as [string, string][]).toString();
    return s ? `/search?${s}` : '/search';
  };
  const sorts: SearchSort[] = ['relevance', 'rating', 'reviews', 'recent', 'visited', ...(p.near ? ['distance' as const] : [])];

  return (
    <div className="wrap py-8 md:py-10">
      <h1 className="sr-only">Search places</h1>
      {raw.intent === 'photos' || raw.intent === 'review' ? (
        <p className="mb-4 border-l-2 border-laterite pl-3 text-sm">Find the place first, then choose <strong>{raw.intent === 'photos' ? 'Add photos' : 'Write a review'}</strong> on its page. Not here? <Link className="link" href="/places/new">Add it</Link>.</p>
      ) : null}
      <form action="/search" role="search" className="grid gap-3 md:grid-cols-[1fr_auto]">
        <div className="relative">
          <label htmlFor="q" className="sr-only">Search</label>
          <IconSearch size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-muted" />
          <input id="q" name="q" type="search" defaultValue={p.q} placeholder="A place, dish, area — typos are fine"
            className="h-12 w-full rounded-xs border border-ink/70 bg-paper-raised pr-3 pl-11 text-base focus:border-ink focus:outline-none" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:col-span-2 lg:grid-cols-6">
          <select name="city" defaultValue={p.city ?? ''} aria-label="City" className="h-11 rounded-xs border border-line-strong bg-paper-raised px-3 text-sm">
            <option value="">All cities</option>{ref.cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
          {p.city ? (
            <select name="area" defaultValue={p.area ?? ''} aria-label="Area" className="h-11 rounded-xs border border-line-strong bg-paper-raised px-3 text-sm">
              <option value="">All areas</option>{areas.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
            </select>
          ) : <input name="area" defaultValue={p.area} placeholder="Area, e.g. Osu" aria-label="Area" className="h-11 rounded-xs border border-line-strong bg-paper-raised px-3 text-sm" />}
          <select name="category" defaultValue={p.category ?? ''} aria-label="Category" className="h-11 rounded-xs border border-line-strong bg-paper-raised px-3 text-sm">
            <option value="">All categories</option>{ref.categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
          <select name="minRating" defaultValue={p.minRating?.toString() ?? ''} aria-label="Minimum rating" className="h-11 rounded-xs border border-line-strong bg-paper-raised px-3 text-sm">
            <option value="">Any rating</option><option value="3">3+</option><option value="3.5">3.5+</option><option value="4">4+</option><option value="4.5">4.5+</option>
          </select>
          <input name="maxPerPerson" inputMode="numeric" defaultValue={p.maxPerPerson?.toString()} placeholder="Max GH₵ per person" aria-label="Maximum spend per person (GH₵)" className="h-11 rounded-xs border border-line-strong bg-paper-raised px-3 text-sm" />
          {p.near ? <input type="hidden" name="near" value={p.near} /> : null}
          {p.near ? (
            <select name="radiusKm" defaultValue={p.radiusKm?.toString() ?? '5'} aria-label="Distance" className="h-11 rounded-xs border border-line-strong bg-paper-raised px-3 text-sm">
              <option value="1">Within 1 km</option><option value="2">Within 2 km</option><option value="5">Within 5 km</option><option value="15">Within 15 km</option>
            </select>
          ) : null}
          <button className="h-11 rounded-xs bg-ink px-5 text-sm font-medium text-paper hover:bg-ink-soft">Search</button>
        </div>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Suspense><NearMeButton /></Suspense>
        <Link href={`/map?${new URLSearchParams(Object.entries({ city: p.city, category: p.category }).filter(([, v]) => v) as [string, string][])}`} className="inline-flex items-center gap-1.5 text-sm hover:text-laterite"><IconMap size={16} /> Map view</Link>
      </div>
      {p.maxPerPerson ? <p className="meta mt-3">Spend filter uses the typical community-reported spend; places without at least two recent reports aren’t included.</p> : null}

      <div className="mt-6 grid gap-10 lg:grid-cols-[13rem_1fr]">
        <nav aria-label="Sort results" className="text-sm">
          <p className="meta mb-2">Sort</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-2 lg:flex-col">
            {sorts.map((s) => (
              <li key={s}>
                <Link href={href({ sort: s === 'relevance' ? undefined : s, cursor: undefined })} aria-current={result.appliedSort === s ? 'true' : undefined}
                  className={result.appliedSort === s ? 'font-medium text-ink underline underline-offset-4' : 'text-ink-soft hover:text-ink'}>{SORT_LABEL[s]}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <section aria-label="Results">
          {result.items.length === 0 ? (
            <EmptyState title={p.q ? `Nothing for “${p.q}” yet` : 'No places match'}
              action={<ButtonLink href={`/places/new${p.q ? `?name=${encodeURIComponent(p.q)}` : ''}`}>Add it to BeenThere</ButtonLink>}>
              Try fewer filters or a different spelling. If you know the place, you can add it.
            </EmptyState>
          ) : (
            <div className="border-t border-line">{result.items.map((pl) => <PlaceRow key={pl.id} place={pl} />)}</div>
          )}
          <Pager basePath="/search" params={keep} nextCursor={result.nextCursor} isFirst={!p.cursor} label="More places" />
        </section>
      </div>
    </div>
  );
}
