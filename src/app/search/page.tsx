import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { getViewer } from '@/server/auth/viewer';
import { searchPlaces } from '@/server/services/discovery';
import { getAreas, getReference } from '@/server/services/reference';
import { flattenParams, searchParamsSchema, type SearchSort } from '@/lib/validation/discovery';
import { PlaceCard } from '@/components/place/place-cards';
import { Pager } from '@/components/ui/pager';
import { Chip, EmptyState, Notice } from '@/components/ui/misc';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { NearMeButton } from '@/components/discovery/near-me';
import { SearchBox } from '@/components/search/search-box';
import { FilterSheet } from '@/components/search/filter-sheet';
import { IconClose, IconList, IconMap, IconPlus } from '@/components/icons';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const SORT_LABEL: Record<SearchSort, string> = { relevance: 'Best match', rating: 'Highest rated', recent: 'Newest on BeenThere', reviews: 'Most reviewed', visited: 'Recently visited', distance: 'Nearest' };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const p = searchParamsSchema.parse(flattenParams(await searchParams));
  return { title: p.q ? `“${p.q}”, search` : 'Search places', robots: { index: false, follow: true } };
}

export default async function SearchPage({ searchParams }: Props) {
  const raw = flattenParams(await searchParams);
  const p = searchParamsSchema.parse(raw);
  const viewer = await getViewer();
  const ref = await getReference();
  const [result, areas] = await Promise.all([searchPlaces(viewer?.id ?? null, p), p.city ? getAreas(p.city) : Promise.resolve([])]);
  const intent = raw.intent === 'photos' || raw.intent === 'review' ? raw.intent : undefined;
  const keep = { intent, q: p.q, city: p.city, area: p.area, category: p.category, minRating: p.minRating?.toString(), maxPerPerson: p.maxPerPerson?.toString(), near: p.near, radiusKm: p.radiusKm?.toString(), sort: p.sort === 'relevance' ? undefined : p.sort };
  const href = (o: Record<string, string | undefined>) => {
    const s = new URLSearchParams(Object.entries({ ...keep, cursor: undefined, ...o }).filter(([, v]) => v) as [string, string][]).toString();
    return s ? `/search?${s}` : '/search';
  };
  const sorts: SearchSort[] = ['relevance', 'rating', 'reviews', 'visited', 'recent', ...(p.near ? ['distance' as const] : [])];
  const cityName = ref.cities.find((c) => c.slug === p.city)?.name;
  const catName = ref.categories.find((c) => c.slug === p.category)?.name;
  const areaName = areas.find((a) => a.slug === p.area)?.name ?? p.area;
  const active: { label: string; remove: Record<string, undefined> }[] = [
    ...(cityName ? [{ label: cityName, remove: { city: undefined, area: undefined } }] : []),
    ...(areaName ? [{ label: areaName, remove: { area: undefined } }] : []),
    ...(catName ? [{ label: catName, remove: { category: undefined } }] : []),
    ...(p.minRating ? [{ label: `${p.minRating}+ rating`, remove: { minRating: undefined } }] : []),
    ...(p.maxPerPerson ? [{ label: `Up to GH₵${p.maxPerPerson} per person`, remove: { maxPerPerson: undefined } }] : []),
    ...(p.near ? [{ label: `Within ${p.radiusKm ?? 5} km`, remove: { near: undefined, radiusKm: undefined } }] : []),
  ];
  const mapHref = `/map?${new URLSearchParams(Object.entries({ city: p.city, category: p.category }).filter(([, v]) => v) as [string, string][])}`;
  const heading = p.q ? `Results for “${p.q}”` : catName ? `${ref.categories.find((c) => c.slug === p.category)?.pluralName ?? catName}${cityName ? ` in ${cityName}` : ''}` : cityName ? `Places in ${cityName}` : 'Search';

  return (
    <div className="wrap pt-6 md:pt-10">
      {intent ? (
        <div className="mb-5"><Notice>Find the place first, then choose <strong>{intent === 'photos' ? 'Add photos' : 'Write a review'}</strong> on its page. Not on BeenThere yet? <Link className="link" href="/places/new">Add it</Link>.</Notice></div>
      ) : null}
      <div className="max-w-3xl">
        <SearchBox defaultValue={p.q ?? ''} city={p.city} hidden={{ intent, city: p.city, area: p.area, category: p.category, minRating: keep.minRating, maxPerPerson: keep.maxPerPerson, near: p.near, radiusKm: keep.radiusKm }} />
      </div>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display-md">{heading}</h1>
          <p className="meta mt-1" aria-live="polite">{result.items.length === 0 ? 'No places' : `${result.items.length}${result.nextCursor ? '+' : ''} place${result.items.length === 1 ? '' : 's'}`} · {SORT_LABEL[result.appliedSort]}</p>
        </div>
        <div className="flex items-center gap-1 rounded-control border border-line bg-surface p-0.5" role="group" aria-label="View">
          <span aria-current="page" className="inline-flex h-9 items-center gap-1.5 rounded-[6px] bg-ink px-3 text-sm font-medium text-canvas"><IconList size={16} />List</span>
          <Link href={mapHref} className="inline-flex h-9 items-center gap-1.5 rounded-[6px] px-3 text-sm text-ink-muted hover:text-ink"><IconMap size={16} />Map</Link>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <FilterSheet count={active.length}>
          <form action="/search" className="flex h-full flex-col">
            {intent ? <input type="hidden" name="intent" value={intent} /> : null}
            {p.q ? <input type="hidden" name="q" value={p.q} /> : null}
            {p.near ? <input type="hidden" name="near" value={p.near} /> : null}
            <div className="flex-1 space-y-6 px-5 py-5">
              <fieldset>
                <legend className="text-sm font-medium">City</legend>
                <Select name="city" defaultValue={p.city ?? ''} aria-label="City" className="mt-2">
                  <option value="">All cities</option>{ref.cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </Select>
              </fieldset>
              <fieldset>
                <legend className="text-sm font-medium">Neighbourhood</legend>
                {p.city ? (
                  <Select name="area" defaultValue={p.area ?? ''} aria-label="Neighbourhood" className="mt-2">
                    <option value="">All neighbourhoods</option>{areas.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
                  </Select>
                ) : <input name="area" defaultValue={p.area} placeholder="e.g. Osu, Adum" aria-label="Neighbourhood" className="mt-2 h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-base md:text-sm" />}
              </fieldset>
              <fieldset>
                <legend className="text-sm font-medium">Category</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[{ slug: '', name: 'Any' }, ...ref.categories].map((c) => (
                    <label key={c.slug} className="cursor-pointer">
                      <input type="radio" name="category" value={c.slug} defaultChecked={(p.category ?? '') === c.slug} className="peer sr-only" />
                      <span className="inline-flex h-9 items-center rounded-control border border-line bg-surface px-3 text-sm peer-checked:border-ink peer-checked:bg-ink peer-checked:text-canvas peer-focus-visible:outline-2 peer-focus-visible:outline-accent">{c.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="text-sm font-medium">Rating</legend>
                <div className="mt-2 grid grid-cols-5 gap-2">
                  {['', '3', '3.5', '4', '4.5'].map((r) => (
                    <label key={r} className="cursor-pointer">
                      <input type="radio" name="minRating" value={r} defaultChecked={(p.minRating?.toString() ?? '') === r} className="peer sr-only" />
                      <span className="flex h-10 items-center justify-center rounded-control border border-line bg-surface text-sm peer-checked:border-ink peer-checked:bg-ink peer-checked:text-canvas peer-focus-visible:outline-2 peer-focus-visible:outline-accent">{r ? `${r}+` : 'Any'}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="text-sm font-medium">Budget per person</legend>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-ink-muted">GH₵</span>
                  <input name="maxPerPerson" inputMode="numeric" pattern="[0-9]*" defaultValue={p.maxPerPerson?.toString()} placeholder="Any" aria-label="Maximum spend per person in cedis"
                    className="h-11 w-full rounded-control border border-line-strong bg-surface pr-3 pl-12 text-base md:text-sm" />
                </div>
                <p className="meta mt-1.5">Uses the typical spend visitors reported. Places with fewer than two recent reports are left out.</p>
              </fieldset>
              {p.near ? (
                <fieldset>
                  <legend className="text-sm font-medium">Distance</legend>
                  <Select name="radiusKm" defaultValue={p.radiusKm?.toString() ?? '5'} aria-label="Distance" className="mt-2">
                    <option value="1">Within 1 km</option><option value="2">Within 2 km</option><option value="5">Within 5 km</option><option value="15">Within 15 km</option>
                  </Select>
                </fieldset>
              ) : (
                <div>
                  <p className="text-sm font-medium">Distance</p>
                  <p className="meta mt-1">Use “Near me” to search around your location.</p>
                </div>
              )}
              <fieldset>
                <legend className="text-sm font-medium">Sort by</legend>
                <Select name="sort" defaultValue={p.sort} aria-label="Sort by" className="mt-2">
                  {sorts.map((s) => <option key={s} value={s}>{SORT_LABEL[s]}</option>)}
                </Select>
              </fieldset>
            </div>
            <div className="safe-bottom sticky bottom-0 flex gap-2 border-t border-line bg-surface px-5 py-3">
              <Link href={p.q ? `/search?q=${encodeURIComponent(p.q)}` : '/search'} className={buttonClass('quiet', 'md', 'flex-1')}>Clear all</Link>
              <button className={buttonClass('primary', 'md', 'flex-[2]')}>Show places</button>
            </div>
          </form>
        </FilterSheet>
        <Suspense><NearMeButton /></Suspense>
        {active.map((a) => (
          <Chip key={a.label} href={href(a.remove)} active className="pr-2"><span className="sr-only">Remove filter: </span>{a.label}<IconClose size={14} /></Chip>
        ))}
        <nav aria-label="Sort results" className="scroll-row ml-auto hidden gap-1 md:flex">
          {sorts.slice(0, 4).map((s) => (
            <Link key={s} href={href({ sort: s === 'relevance' ? undefined : s })} aria-current={result.appliedSort === s ? 'true' : undefined}
              className={result.appliedSort === s ? 'inline-flex h-9 items-center rounded-control bg-sunken px-3 text-sm font-medium' : 'inline-flex h-9 items-center rounded-control px-3 text-sm text-ink-muted hover:text-ink'}>{SORT_LABEL[s]}</Link>
          ))}
        </nav>
      </div>

      <section aria-label="Results" className="mt-8">
        {result.items.length === 0 ? (
          <EmptyState title={p.q ? `Nothing for “${p.q}” yet.` : 'No places match these filters.'}
            action={<>
              {active.length ? <ButtonLink href={p.q ? `/search?q=${encodeURIComponent(p.q)}` : '/search'} variant="secondary">Clear filters</ButtonLink> : null}
              <ButtonLink href={`/places/new${p.q ? `?name=${encodeURIComponent(p.q)}` : ''}`} variant="accent"><IconPlus size={18} />Be the first to discover it</ButtonLink>
            </>}>
            Try a different spelling or fewer filters. If you know the place, you can add it.
          </EmptyState>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4">
            {result.items.map((pl, i) => <PlaceCard key={pl.id} place={pl} priority={i < 4} sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, 46vw" aspect="4/5" headingLevel="h2" />)}
          </div>
        )}
        <Pager basePath="/search" params={keep} nextCursor={result.nextCursor} isFirst={!p.cursor} label="More places" />
      </section>
    </div>
  );
}
