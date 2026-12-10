import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import { getViewer } from '@/server/auth/viewer';
import { getPlaceBySlug, listPhotos, nearbyPlaces } from '@/server/services/places';
import { listPosts, type PostSort } from '@/server/services/posts';
import { publicEnv } from '@/lib/public-env';
import { formatDate, formatMonthYear } from '@/lib/domain/dates';
import { formatMoney, MIN_SPENDING_REPORTS } from '@/lib/domain/money';
import { formatRating } from '@/lib/domain/ratings';
import { DAYS } from '@/lib/validation/location';
import { firstParam } from '@/lib/validation/discovery';
import { mediaUrl } from '@/lib/media';
import { Photo, NoPhoto } from '@/components/ui/photo';
import { Chip, CommunityLabel, EmptyState, Marks, Rating } from '@/components/ui/misc';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { PostCard } from '@/components/post/post-card';
import { BeenThereButton, SaveButton, ShareButton } from '@/components/post/actions';
import { CollectionPicker } from '@/components/place/collection-picker';
import { PlaceRow } from '@/components/place/place-cards';
import { PlaceMap } from '@/components/map/place-map';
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
    title: `${p.name} — ${p.area}, ${p.city}`,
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
  const [photos, posts, nearby] = await Promise.all([
    listPhotos(viewer?.id ?? null, p.id, { sort: 'helpful', limit: 5 }),
    listPosts(viewer?.id ?? null, { locationId: p.id, sort, cursor: firstParam(sp.cursor), limit: 10 }),
    nearbyPlaces(viewer?.id ?? null, p, 5),
  ]);
  // Lead with the cover (most useful recent photo), then other helpful photos.
  const gallery = [
    ...(p.cover ? [{ id: 'cover', key: p.cover.key, color: p.cover.color, width: p.cover.width, height: p.cover.height, caption: null as string | null }] : []),
    ...photos.items.filter((ph) => ph.key !== p.cover?.key),
  ].slice(0, 5);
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

      {/* Gallery */}
      <div className="wrap pt-4 md:pt-6">
        {gallery.length > 0 ? (
          <div className="grid gap-1.5 md:grid-cols-4 md:grid-rows-2 md:gap-2">
            {gallery.map((g, i) => (
              <Link key={g.id} href={`/places/${p.slug}/photos`}
                className={i === 0 ? 'md:col-span-2 md:row-span-2' : i > 2 ? 'hidden md:block' : 'hidden sm:block'}>
                <Photo storageKey={g.key} color={g.color} alt={g.caption ?? `${p.name}`} priority={i === 0}
                  aspect={i === 0 ? '4/3' : '4/3'} sizes={i === 0 ? '(min-width: 768px) 50vw, 100vw' : '25vw'}
                  className="h-full rounded-sm" />
              </Link>
            ))}
          </div>
        ) : (
          <NoPhoto label="This place needs a new photo" className="aspect-[3/1] rounded-sm" />
        )}
        <div className="mt-2 flex items-center justify-between">
          <Link href={`/places/${p.slug}/photos`} className="link text-sm">See all {p.photoCount} photo{p.photoCount === 1 ? '' : 's'}</Link>
          <span className="meta">Photos by visitors, never by the business</span>
        </div>
      </div>

      {/* Title + actions */}
      <header className="wrap mt-8 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="meta"><Link className="link" href={`/search?category=${p.categorySlug}&city=${p.citySlug}`}>{p.category}</Link> · <Link className="link" href={`/search?city=${p.citySlug}&area=${encodeURIComponent(p.area)}`}>{p.area}</Link>, {p.city}</p>
          <h1 className="display-lg mt-2">{p.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <Rating value={p.ratingAvg} count={p.ratingCount} />
            <span className="meta">{p.reviewCount} review{p.reviewCount === 1 ? '' : 's'} · {p.photoCount} photo{p.photoCount === 1 ? '' : 's'}</span>
            {p.priceLevel ? <span className="meta">{'₵'.repeat(p.priceLevel)} {PRICE[p.priceLevel]}</span> : null}
          </div>
          <p className="meta mt-3">
            {p.founder ? <>First discovered by <Link className="link text-ink-soft" href={`/u/${p.founder.username}`}>{p.founder.displayName ?? p.founder.username}</Link></> : 'First discovered by a former member'}
            {' '}in {formatMonthYear(p.createdAt)}
            {p.aliases.length ? <> · Also known as {p.aliases.slice(0, 3).join(', ')}</> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/places/${p.slug}/photos/new`}><IconCamera size={18} />Add photos</ButtonLink>
          <ButtonLink href={`/places/${p.slug}/review`} variant="secondary"><IconPen size={18} />Write a review</ButtonLink>
          <SaveButton locationId={p.id} initial={p.viewer?.saved ?? false} signedIn={signedIn} variant="button" />
        </div>
      </header>

      <div className="wrap mt-4 flex flex-wrap items-center gap-x-1 gap-y-2 border-y border-line py-2">
        <BeenThereButton locationId={p.id} visitedOn={p.viewer?.visitedOn ?? null} signedIn={signedIn} />
        <a href={directions} target="_blank" rel="noopener noreferrer" className={buttonClass('quiet', 'md')}><IconDirections size={18} />Directions</a>
        <ShareButton path={`/places/${p.slug}`} title={`${p.name} on BeenThere`} variant="action" />
        <span className="ml-auto flex flex-wrap items-center gap-4 text-sm">
          {p.viewer ? <CollectionPicker locationId={p.id} collections={p.viewer.collections} /> : null}
          <Link href={`/places/${p.slug}/edit`} className="link text-ink-soft">Suggest an edit</Link>
          <Link href={`/report?type=location&id=${p.id}`} className="link text-ink-soft">Report incorrect info</Link>
        </span>
      </div>

      <div className="wrap mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
        {/* Experiences */}
        <section aria-labelledby="experiences">
          {p.description ? <p className="prose-bt mb-10 text-lg">{p.description}</p> : null}
          <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
            <h2 id="experiences" className="display-md">Visitor experiences</h2>
            <div className="flex flex-wrap gap-2" aria-label="Sort experiences">
              {([['recent', 'Latest'], ['helpful', 'Most helpful'], ['rating_high', 'Highest rated'], ['rating_low', 'Lowest rated']] as const).map(([k, label]) => (
                <Chip key={k} href={`/places/${p.slug}?sort=${k}#experiences`} active={sort === k}>{label}</Chip>
              ))}
            </div>
          </div>
          {posts.items.length === 0 ? (
            <EmptyState title="No experiences yet." action={<ButtonLink href={`/places/${p.slug}/review`}>Be the first to review</ButtonLink>}>
              <p>Been here? Tell people what it was like, what you ordered and what you spent.</p>
            </EmptyState>
          ) : (
            <div className="space-y-10">
              {posts.items.map((post) => <div key={post.id} id={`post-${post.id}`}><PostCard post={post} signedIn={signedIn} showPlace={false} /></div>)}
            </div>
          )}
          {posts.nextCursor ? (
            <div className="mt-10"><ButtonLink variant="secondary" href={`/places/${p.slug}?sort=${sort}&cursor=${posts.nextCursor}#experiences`}>Older experiences</ButtonLink></div>
          ) : null}
        </section>

        {/* Facts */}
        <aside className="space-y-10 lg:sticky lg:top-6 lg:self-start" aria-label="About this place">
          <section aria-labelledby="spend">
            <h2 id="spend" className="display-sm">What people spend</h2>
            {p.spending.sufficient && p.spending.median !== null ? (
              <>
                <p className="mt-2 font-display text-4xl">{formatMoney(p.spending.median, p.spending.currency)}<span className="ml-2 font-sans text-sm text-ink-muted">per person, typically</span></p>
                <p className="mt-1 text-sm text-ink-soft">Most spend {formatMoney(p.spending.low!, p.spending.currency)}–{formatMoney(p.spending.high!, p.spending.currency)}</p>
                <p className="meta mt-2">From {p.spending.reports} visitor report{p.spending.reports === 1 ? '' : 's'}, latest {formatDate(p.spending.latest!)}. Prices change — treat this as a guide.</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">
                Not enough spending reports yet ({p.spending.reports} of {MIN_SPENDING_REPORTS} needed).
                {p.spending.recent[0] ? <> One visitor spent {formatMoney(p.spending.recent[0].perPerson, p.spending.currency)} per person on {formatDate(p.spending.recent[0].visitDate)}.</> : null}
                {' '}<Link className="link" href={`/places/${p.slug}/review`}>Add what you spent</Link>.
              </p>
            )}
            <CommunityLabel />
          </section>

          {p.ratingBreakdown.length > 0 || p.recommendPct !== null ? (
            <section aria-labelledby="ratings">
              <h2 id="ratings" className="display-sm">Ratings in detail</h2>
              <dl className="mt-3 space-y-2">
                {p.ratingBreakdown.map((r) => (
                  <div key={r.slug} className="flex items-center justify-between gap-3 text-sm">
                    <dt className="text-ink-soft">{r.name}</dt>
                    <dd className="flex items-center gap-2"><Marks value={r.avg} size="sm" /><span className="w-7 text-right tabular-nums">{r.avg.toFixed(1)}</span></dd>
                  </div>
                ))}
              </dl>
              {p.recommendPct !== null ? <p className="meta mt-3">{p.recommendPct}% recommend it{p.returnPct !== null ? ` · ${p.returnPct}% would go back` : ''}</p> : null}
              <p className="meta mt-1">The overall rating counts each person’s most recent review once.</p>
            </section>
          ) : null}

          <section aria-labelledby="where">
            <h2 id="where" className="display-sm">Where it is</h2>
            <div className="mt-3"><PlaceMap lat={p.lat} lng={p.lng} name={p.name} /></div>
            <p className="mt-3 text-sm">{p.address ? `${p.address}, ` : ''}{p.area}, {p.city}</p>
            <p className="mt-1 flex gap-4 text-sm"><a className="link" href={directions} target="_blank" rel="noopener noreferrer">Google Maps</a><a className="link" href={osm} target="_blank" rel="noopener noreferrer">OpenStreetMap</a></p>
          </section>

          {p.openingHours && Object.keys(p.openingHours).length > 0 ? (
            <section aria-labelledby="hours">
              <h2 id="hours" className="display-sm">Opening hours</h2>
              <dl className="mt-3 space-y-1 text-sm">
                {DAYS.filter((d) => p.openingHours?.[d]).map((d) => (
                  <div key={d} className="flex justify-between"><dt className="text-ink-soft">{DAY_NAMES[d]}</dt><dd className="tabular-nums">{p.openingHours![d] === 'closed' ? 'Closed' : p.openingHours![d]!.replace('-', '–')}</dd></div>
                ))}
              </dl>
              <CommunityLabel>Community-reported · last updated {formatDate(p.updatedAt)}</CommunityLabel>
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
              <CommunityLabel>Community-reported, not verified</CommunityLabel>
            </section>
          ) : null}

          {nearby.length > 0 ? (
            <section aria-labelledby="nearby">
              <h2 id="nearby" className="display-sm">Nearby</h2>
              <div className="mt-2">{nearby.map((n) => <PlaceRow key={n.id} place={n} />)}</div>
            </section>
          ) : null}
        </aside>
      </div>
    </article>
  );
}
