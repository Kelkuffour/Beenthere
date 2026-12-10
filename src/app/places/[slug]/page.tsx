import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import { getViewer } from '@/server/auth/viewer';
import { getPlaceBySlug, listPhotos, nearbyPlaces, similarPlaces } from '@/server/services/places';
import { getReference } from '@/server/services/reference';
import { listPosts, type PostSort } from '@/server/services/posts';
import { publicEnv } from '@/lib/public-env';
import { formatDate, formatMonthYear } from '@/lib/domain/dates';
import { formatMoney, MIN_SPENDING_REPORTS } from '@/lib/domain/money';
import { formatRating } from '@/lib/domain/ratings';
import { DAYS } from '@/lib/validation/location';
import { firstParam } from '@/lib/validation/discovery';
import { mediaUrl } from '@/lib/media';
import { NoPhoto } from '@/components/ui/photo';
import { CommunityLabel, EmptyState, Marks, Rating, SectionHeading, Tabs } from '@/components/ui/misc';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { PostCard } from '@/components/post/post-card';
import { BeenThereButton, SaveButton, ShareButton } from '@/components/post/actions';
import { CollectionPicker } from '@/components/place/collection-picker';
import { PlaceRowSection } from '@/components/place/sections';
import { PlaceMap } from '@/components/map/place-map';
import { PlaceHeroGallery } from '@/components/gallery/gallery';
import { IconCamera, IconDirections, IconPen } from '@/components/icons';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const load = cache(async (slug: string) => {
  const viewer = await getViewer();
  return { viewer, lookup: await getPlaceBySlug(viewer?.id ?? null, slug) };
});

const DAY_NAMES: Record<string, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
const PRICE = ['', 'Inexpensive', 'Moderate', 'Pricey', 'Very pricey'];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { lookup } = await load(slug);
  if (lookup.kind !== 'found') return { title: 'Place not found', robots: { index: false } };
  const p = lookup.place;
  const facts = [
    p.ratingAvg !== null ? `Rated ${formatRating(p.ratingAvg)} by ${p.ratingCount} ${p.ratingCount === 1 ? 'person' : 'people'}` : null,
    `${p.photoCount} community photo${p.photoCount === 1 ? '' : 's'}`,
    p.spending.sufficient && p.spending.median ? `typically ${formatMoney(p.spending.median, p.spending.currency)} per person` : null,
  ].filter(Boolean).join(' · ');
  const description = `${p.category} in ${p.area}, ${p.city}. ${facts}.${p.description ? ` ${p.description.slice(0, 120)}` : ''}`;
  return {
    title: `, , `,
    description,
    alternates: { canonical: `/places/${p.slug}` },
    openGraph: {
      title: `${p.name} · ${p.area}, ${p.city}`, description, url: `/places/${p.slug}`, type: 'website',
      images: p.cover ? [{ url: mediaUrl(p.cover.key, 1600), width: 1600, alt: `${p.name}, ${p.area}` }] : undefined,
    },
    twitter: { card: p.cover ? 'summary_large_image' : 'summary' },
    // Thin profiles (no photos left) are not worth indexing.
    robots: p.photoCount === 0 ? { index: false, follow: true } : undefined,
  };
}

export default async function PlacePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const { viewer, lookup } = await load(slug);
  if (lookup.kind === 'redirect') permanentRedirect(`/places/${lookup.slug}`);
  if (lookup.kind === 'missing') notFound();
  const p = lookup.place;
  const sort = (['recent', 'helpful', 'rating_high', 'rating_low'] as PostSort[]).find((s) => s === firstParam(sp.sort)) ?? 'recent';
  const [photos, posts, nearby, similar, ref] = await Promise.all([
    listPhotos(viewer?.id ?? null, p.id, { sort: 'helpful', limit: 12 }),
    listPosts(viewer?.id ?? null, { locationId: p.id, sort, cursor: firstParam(sp.cursor), limit: 10 }),
    nearbyPlaces(viewer?.id ?? null, p, 4),
    similarPlaces(viewer?.id ?? null, p, 4),
    getReference(),
  ]);
  const categoryNames = Object.fromEntries(ref.photoCategories.map((c) => [c.slug, c.name]));
  // Lead with the cover (the most useful recent photo), then the other helpful photos.
  const cover = photos.items.find((ph) => ph.key === p.cover?.key);
  const gallery = [...(cover ? [cover] : []), ...photos.items.filter((ph) => ph !== cover)].slice(0, 8);
  const nearbyOnly = nearby.filter((n) => !similar.some((x) => x.id === n.id));
  const signedIn = !!viewer;
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
  const osm = `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=18/${p.lat}/${p.lng}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': ({ restaurants: 'Restaurant', cafes: 'CafeOrCoffeeShop', 'bars-lounges': 'BarOrPub', hotels: 'LodgingBusiness', beaches: 'Beach', parks: 'Park', attractions: 'TouristAttraction', shopping: 'ShoppingCenter', entertainment: 'EntertainmentBusiness', gyms: 'ExerciseGym' } as Record<string, string>)[p.categorySlug] ?? 'Place',
    name: p.name,
    url: `${publicEnv.siteUrl}/places/${p.slug}`,
    address: { '@type': 'PostalAddress', streetAddress: p.address ?? undefined, addressLocality: p.area, addressRegion: p.city, addressCountry: p.countryCode },
    geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lng },
    image: p.cover ? mediaUrl(p.cover.key, 1600) : undefined,
    ...(p.ratingAvg !== null && p.ratingCount > 0 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.ratingAvg, reviewCount: p.ratingCount, bestRating: 5, worstRating: 1 } } : {}),
  };

  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />

      {/* Name, facts and actions */}
      <header className="wrap pt-6 md:pt-10">
        <p className="meta">
          <Link className="hover:text-ink" href={`/search?category=${p.categorySlug}&city=${p.citySlug}`}>{p.category}</Link>
          {' · '}<Link className="hover:text-ink" href={`/search?city=${p.citySlug}&area=${encodeURIComponent(p.area)}`}>{p.area}</Link>, {p.city}
        </p>
        <div className="mt-2 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h1 className="display-lg">{p.name}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
              <Rating value={p.ratingAvg} count={p.ratingCount} />
              <a href="#experiences" className="text-ink-muted hover:text-ink">{p.reviewCount} review{p.reviewCount === 1 ? '' : 's'}</a>
              <Link href={`/places/${p.slug}/photos`} className="text-ink-muted hover:text-ink">{p.photoCount} photo{p.photoCount === 1 ? '' : 's'}</Link>
              {p.spending.sufficient && p.spending.median !== null ? <a href="#spend" className="text-ink-muted hover:text-ink">~{formatMoney(p.spending.median, p.spending.currency)} per person</a> : null}
              {p.priceLevel ? <span className="text-ink-muted">{PRICE[p.priceLevel]}</span> : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href={`/places/${p.slug}/review`} className="flex-1 sm:flex-none"><IconPen size={18} />Write a review</ButtonLink>
            <ButtonLink href={`/places/${p.slug}/photos/new`} variant="secondary" className="flex-1 sm:flex-none"><IconCamera size={18} />Add photos</ButtonLink>
            <SaveButton locationId={p.id} initial={p.viewer?.saved ?? false} signedIn={signedIn} variant="button" />
            <ShareButton path={`/places/${p.slug}`} title={`${p.name} on BeenThere`} variant="button" />
          </div>
        </div>
      </header>

      {/* Photographs */}
      <div className="wrap mt-6 md:mt-8">
        {gallery.length > 0 ? (
          <PlaceHeroGallery items={gallery} slug={p.slug} photoCount={p.photoCount} placeName={p.name} signedIn={signedIn}
            viewerUsername={viewer?.username ?? null} categoryNames={categoryNames} />
        ) : (
          <NoPhoto label="This place needs a new photo" aspect="3/1" className="rounded-panel" />
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <Link href={`/places/${p.slug}/photos`} className="link md:hidden">See all {p.photoCount} photo{p.photoCount === 1 ? '' : 's'}</Link>
          <p className="meta">
            {p.founder ? <>First discovered by <Link className="link text-ink-soft" href={`/u/${p.founder.username}`}>{p.founder.displayName ?? p.founder.username}</Link></> : 'First discovered by a former member'}
            {' '}in {formatMonthYear(p.createdAt)}. Photos by visitors, never by the business.
          </p>
        </div>
      </div>

      <div className="wrap mt-6">
        <Tabs label="On this page" items={[
          { href: '#experiences', label: 'Experiences', active: false, count: p.reviewCount },
          { href: `/places/${p.slug}/photos`, label: 'Photos', active: false, count: p.photoCount },
          { href: '#spend', label: 'Spending', active: false },
          { href: '#details', label: 'Details', active: false },
          ...(similar.length || nearbyOnly.length ? [{ href: '#more', label: 'Similar places', active: false }] : []),
        ]} />
      </div>

      <div className="wrap mt-10 grid grid-cols-[minmax(0,1fr)] gap-14 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-20">
        {/* Experiences */}
        <section aria-labelledby="experiences" className="scroll-mt-24">
          {p.description ? <p className="prose-bt mb-12 text-lg leading-relaxed text-ink">{p.description}</p> : null}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="experiences" className="display-md scroll-mt-24">Experiences</h2>
            <BeenThereButton locationId={p.id} visitedOn={p.viewer?.visitedOn ?? null} signedIn={signedIn} />
          </div>
          <Tabs className="mt-4" label="Sort experiences" items={([['recent', 'Latest'], ['helpful', 'Most helpful'], ['rating_high', 'Highest rated'], ['rating_low', 'Lowest rated']] as const).map(([k, label]) => ({
            href: `/places/${p.slug}?sort=${k}#experiences`, label, active: sort === k,
          }))} />
          {posts.items.length === 0 ? (
            <EmptyState className="mt-8" title="Be the first to share your experience." action={<ButtonLink href={`/places/${p.slug}/review`}>Write a review</ButtonLink>}>
              Been here? Say what it was like, what you ordered and what you spent.
            </EmptyState>
          ) : (
            <div className="divide-y divide-line">
              {posts.items.map((post) => <div key={post.id} id={`post-${post.id}`} className="scroll-mt-24"><PostCard post={post} signedIn={signedIn} showPlace={false} /></div>)}
            </div>
          )}
          {posts.nextCursor ? (
            <div className="mt-6"><ButtonLink variant="secondary" href={`/places/${p.slug}?sort=${sort}&cursor=${posts.nextCursor}#experiences`}>Older experiences</ButtonLink></div>
          ) : null}
        </section>

        {/* Facts */}
        <aside className="divide-y divide-line border-t border-line lg:sticky lg:top-24 lg:self-start lg:border-t-0 [&>section]:py-7 lg:[&>section:first-child]:pt-0" aria-label="About this place">
          <section aria-labelledby="spend-h" id="spend" className="scroll-mt-24">
            <h2 id="spend-h" className="display-sm">What people spend</h2>
            {p.spending.sufficient && p.spending.median !== null ? (
              <>
                <p className="mt-3 text-3xl font-semibold tracking-[-0.03em] tabular">{formatMoney(p.spending.median, p.spending.currency)}<span className="ml-2 text-sm font-normal tracking-normal text-ink-muted">per person, typically</span></p>
                <p className="mt-1 text-sm text-ink-soft">Most spend {formatMoney(p.spending.low!, p.spending.currency)} to {formatMoney(p.spending.high!, p.spending.currency)}</p>
                <p className="meta mt-2">From {p.spending.reports} visitor report{p.spending.reports === 1 ? '' : 's'}, latest {formatDate(p.spending.latest!)}. Prices change, so treat this as a guide.</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">
                Not enough spending reports yet ({p.spending.reports} of {MIN_SPENDING_REPORTS} needed).
                {p.spending.recent[0] ? <> One visitor spent {formatMoney(p.spending.recent[0].perPerson, p.spending.currency)} per person on {formatDate(p.spending.recent[0].visitDate)}.</> : null}
                {' '}<Link className="link" href={`/places/${p.slug}/review`}>Add what you spent</Link>.
              </p>
            )}
          </section>

          {p.ratingBreakdown.length > 0 || p.recommendPct !== null ? (
            <section aria-labelledby="ratings">
              <h2 id="ratings" className="display-sm">Ratings in detail</h2>
              <dl className="mt-4 space-y-2.5">
                {p.ratingBreakdown.map((r) => (
                  <div key={r.slug} className="flex items-center justify-between gap-3 text-sm">
                    <dt className="text-ink-soft">{r.name}</dt>
                    <dd className="flex items-center gap-2.5"><Marks value={r.avg} /><span className="w-7 text-right tabular">{r.avg.toFixed(1)}</span></dd>
                  </div>
                ))}
              </dl>
              {p.recommendPct !== null ? <p className="mt-4 text-sm">{p.recommendPct}% recommend it{p.returnPct !== null ? ` · ${p.returnPct}% would go back` : ''}</p> : null}
              <p className="meta mt-1">The overall rating counts each person’s most recent review once.</p>
            </section>
          ) : null}

          <section aria-labelledby="where" id="details" className="scroll-mt-24">
            <h2 id="where" className="display-sm">Location</h2>
            <p className="mt-2 text-sm">{p.address ? `${p.address}, ` : ''}{p.area}, {p.city}</p>
            <div className="mt-3 overflow-hidden rounded-photo"><PlaceMap lat={p.lat} lng={p.lng} name={p.name} /></div>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={directions} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'sm')}><IconDirections size={16} />Directions</a>
              <a href={osm} target="_blank" rel="noopener noreferrer" className={buttonClass('quiet', 'sm', 'text-ink-muted')}>OpenStreetMap</a>
            </div>
          </section>

          {p.openingHours && Object.keys(p.openingHours).length > 0 ? (
            <section aria-labelledby="hours">
              <h2 id="hours" className="display-sm">Opening hours</h2>
              <dl className="mt-3 space-y-1.5 text-sm">
                {DAYS.filter((d) => p.openingHours?.[d]).map((d) => (
                  <div key={d} className="flex justify-between"><dt className="text-ink-soft">{DAY_NAMES[d]}</dt><dd className="tabular">{p.openingHours![d] === 'closed' ? 'Closed' : p.openingHours![d]!.replace('-', '–')}</dd></div>
                ))}
              </dl>
              <CommunityLabel>Reported by visitors · updated {formatDate(p.updatedAt)}</CommunityLabel>
            </section>
          ) : null}

          {p.facilities.length > 0 ? (
            <section aria-labelledby="facilities">
              <h2 id="facilities" className="display-sm">Facilities</h2>
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-ink-soft">
                {p.facilities.map((f) => <li key={f.slug}>{f.name}</li>)}
              </ul>
              <CommunityLabel />
            </section>
          ) : null}

          {p.website || p.phone || p.contactEmail ? (
            <section aria-labelledby="contact">
              <h2 id="contact" className="display-sm">Contact</h2>
              <ul className="mt-3 space-y-1 text-sm">
                {p.website ? <li><a className="link break-all" href={p.website} target="_blank" rel="noopener noreferrer nofollow ugc">{p.website.replace(/^https?:\/\//, '')}</a></li> : null}
                {p.phone ? <li><a className="link" href={`tel:${p.phone.replace(/[^0-9+]/g, '')}`}>{p.phone}</a></li> : null}
                {p.contactEmail ? <li><a className="link" href={`mailto:${p.contactEmail}`}>{p.contactEmail}</a></li> : null}
              </ul>
              <CommunityLabel>Reported by visitors, not verified</CommunityLabel>
            </section>
          ) : null}

          <section aria-label="Keep this place accurate" className="flex flex-col items-start gap-1 text-sm">
            {p.aliases.length ? <p className="meta mb-2">Also known as {p.aliases.slice(0, 3).join(', ')}</p> : null}
            {p.viewer ? <CollectionPicker locationId={p.id} collections={p.viewer.collections} /> : null}
            <Link href={`/places/${p.slug}/edit`} className="link text-ink-soft">Suggest an edit</Link>
            <Link href={`/report?type=location&id=${p.id}`} className="link text-ink-soft">Report incorrect information</Link>
          </section>
        </aside>
      </div>

      {similar.length > 0 || nearbyOnly.length > 0 ? (
        <div id="more" className="wrap mt-20 scroll-mt-24 space-y-16">
          {similar.length > 0 ? (
            <section aria-labelledby="similar">
              <SectionHeading id="similar" title={`More ${p.category.toLowerCase()} in ${p.city}`} href={`/search?category=${p.categorySlug}&city=${p.citySlug}&sort=rating`} />
              <PlaceRowSection places={similar} aspect="4/3" />
            </section>
          ) : null}
          {nearbyOnly.length > 0 ? (
            <section aria-labelledby="nearby">
              <SectionHeading id="nearby" title="Nearby" kicker="Within three kilometres." />
              <PlaceRowSection places={nearbyOnly} aspect="1/1" />
            </section>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
