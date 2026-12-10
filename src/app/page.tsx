import Link from 'next/link';
import type { Metadata } from 'next';
import { getViewer } from '@/server/auth/viewer';
import { getHome, TRENDING_WINDOW_DAYS } from '@/server/services/discovery';
import { getReference } from '@/server/services/reference';
import { listPosts } from '@/server/services/posts';
import { firstParam } from '@/lib/validation/discovery';
import { formatMoney } from '@/lib/domain/money';
import { timeAgo } from '@/lib/domain/dates';
import { PlaceFeature, PlaceRow } from '@/components/place/place-cards';
import { CollectionTiles, PhotoMosaic, PlaceRowSection } from '@/components/place/sections';
import { Chip, EmptyState, SectionHeading } from '@/components/ui/misc';
import { ButtonLink } from '@/components/ui/button';
import { FeedCard } from '@/components/post/post-card';
import { SearchBox } from '@/components/search/search-box';
import { DiscoverNav } from '@/components/layout/header-link';
import { IconPlus } from '@/components/icons';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [viewer, ref] = await Promise.all([getViewer(), getReference()]);
  const city = ref.cities.find((c) => c.slug === firstParam(sp.city));
  const [home, feed] = await Promise.all([
    getHome(viewer?.id ?? null, city?.slug),
    listPosts(viewer?.id ?? null, { limit: 3, withPhotosOnly: true }),
  ]);
  const where = city?.name ?? 'Accra and Kumasi';
  const cityQuery = city ? `&city=${city.slug}` : '';
  const isEmpty = home.totals.places === 0;
  const [feature, ...trendingRest] = home.trending;

  return (
    <div className="wrap">
      <div className="pt-4 md:pt-6"><DiscoverNav /></div>

      {/* Intro: compact, the search is the point */}
      <section className="pt-8 pb-10 md:pt-14 md:pb-14" aria-labelledby="intro">
        <h1 id="intro" className="display-xl">See somewhere new.</h1>
        <p className="mt-3 max-w-xl text-lg text-ink-muted md:text-xl">Discover places through the eyes of real people.</p>
        <div className="mt-7 grid max-w-3xl gap-3">
          <SearchBox city={city?.slug} hidden={{ city: city?.slug }} />
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="City">
            <Chip href="/" active={!city} scroll={false}>Everywhere</Chip>
            {ref.cities.map((c) => <Chip key={c.slug} href={`/?city=${c.slug}`} active={city?.slug === c.slug} scroll={false}>{c.name}</Chip>)}
            {home.totals.places > 0 ? (
              <span className="meta ml-1">{home.totals.places.toLocaleString()} places, {home.totals.photos.toLocaleString()} photos from {home.totals.contributors.toLocaleString()} people</span>
            ) : null}
          </div>
        </div>
      </section>

      {/* Categories */}
      <nav aria-label="Categories" className="scroll-row scroll-px-5 md:scroll-px-0 -mx-5 mb-14 gap-2 px-5 md:mx-0 md:flex-wrap md:px-0">
        {ref.categories.map((c) => (
          <Link key={c.slug} href={`/search?category=${c.slug}${cityQuery}`}
            className="press inline-flex h-11 shrink-0 items-center rounded-control border border-line bg-surface px-4 text-sm font-medium text-ink hover:border-ink/50">
            {c.pluralName}
          </Link>
        ))}
      </nav>

      {isEmpty ? (
        <EmptyState title={`Be the first to discover ${where}.`} className="mb-16"
          action={<ButtonLink href="/places/new" variant="accent"><IconPlus size={18} />Add the first place</ButtonLink>}>
          BeenThere only shows what real visitors share. Add a place you know well with a photo you took, and it becomes the start of its community profile.
        </EmptyState>
      ) : null}

      {feature ? (
        <section className="mb-20" aria-labelledby="trending">
          <SectionHeading id="trending" title="Trending" kicker={`Most community activity in the last ${TRENDING_WINDOW_DAYS} days: new posts, photos, helpful votes and saves.`} href={`/search?sort=reviews${cityQuery}`} />
          <PlaceFeature place={feature} eyebrow={`${feature.activity} contribution${feature.activity === 1 ? '' : 's'} this fortnight`} />
          {trendingRest.length > 0 ? <div className="mt-12"><PlaceRowSection places={trendingRest.slice(0, 4)} aspect="1/1" /></div> : null}
        </section>
      ) : null}

      {home.communityPhotos.length > 0 ? (
        <section className="mb-20" aria-labelledby="photos">
          <SectionHeading id="photos" title="Through the community’s eyes" kicker="The latest photographs people took on their visits." href="/feed" linkLabel="Open the feed" />
          <PhotoMosaic photos={home.communityPhotos} />
        </section>
      ) : null}

      {home.recentlyDiscovered.length > 0 ? (
        <section className="mb-20" aria-labelledby="discovered">
          <SectionHeading id="discovered" title="Recently discovered" kicker="New to BeenThere, put on the map by the community." href={`/search?sort=recent${cityQuery}`} />
          <PlaceRowSection places={home.recentlyDiscovered.slice(0, 5)} columns={5} aspect="3/4" />
        </section>
      ) : null}

      {home.hiddenGems.length > 0 || home.highlyRated.length > 0 ? (
        <section className="mb-20 grid gap-14 lg:grid-cols-2 lg:gap-16">
          {home.hiddenGems.length > 0 ? (
            <div>
              <SectionHeading title="Hidden gems" kicker="Loved by the few who have been: rated 4.3 or more by two to six people." />
              <div className="divide-y divide-line border-y border-line">{home.hiddenGems.slice(0, 5).map((p) => <PlaceRow key={p.id} place={p} />)}</div>
            </div>
          ) : null}
          {home.highlyRated.length > 0 ? (
            <div>
              <SectionHeading title="Highly rated" kicker="Ranked by a weighted average, so one 5-star review can’t beat fifty 4.7s." href={`/search?sort=rating${cityQuery}`} />
              <div className="divide-y divide-line border-y border-line">{home.highlyRated.slice(0, 5).map((p) => <PlaceRow key={p.id} place={p} />)}</div>
            </div>
          ) : null}
        </section>
      ) : null}

      {feed.items.length > 0 ? (
        <section className="mb-20" aria-labelledby="experiences">
          <SectionHeading id="experiences" title="Recent experiences" kicker="What people saw, paid and thought." href="/feed" linkLabel="See the feed" />
          <div className="grid items-start gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {feed.items.map((p) => <FeedCard key={p.id} post={p} signedIn={!!viewer} />)}
          </div>
        </section>
      ) : null}

      {home.collections.length > 0 ? (
        <section className="mb-20" aria-labelledby="collections">
          <SectionHeading id="collections" title="Collections" kicker="Lists put together by explorers." />
          <CollectionTiles collections={home.collections} />
        </section>
      ) : null}

      {home.budgetFriendly.length > 0 ? (
        <section className="mb-20" aria-labelledby="budget">
          <SectionHeading id="budget" title="Easy on the pocket" kicker="Lowest typical spend per person, from what visitors reported in the last two years." href="/budget" linkLabel="Plan by budget" />
          <PlaceRowSection places={home.budgetFriendly.slice(0, 4)} aspect="4/3" />
        </section>
      ) : null}

      {home.recentlyReviewed.length > 0 ? (
        <section className="mb-20" aria-labelledby="visited">
          <SectionHeading id="visited" title="Recently visited" kicker="Places with a new review." />
          <div className="grid gap-x-12 border-t border-line md:grid-cols-2">
            {home.recentlyReviewed.slice(0, 6).map((p) => (
              <PlaceRow key={p.id} place={p} className="border-b border-line" aside={<span className="meta shrink-0">{timeAgo(p.reviewedAt)}</span>} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="grid gap-6 rounded-panel bg-sunken px-6 py-10 md:grid-cols-[1fr_auto] md:items-center md:px-10" aria-labelledby="share">
        <div>
          <h2 id="share" className="display-md">Found a place worth sharing?</h2>
          <p className="mt-2 max-w-lg text-ink-muted">Add your photos and what you spent. It takes two minutes and helps the next person decide.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/contribute" variant="accent"><IconPlus size={18} />Contribute</ButtonLink>
          <ButtonLink href="/budget" variant="secondary">Places under {formatMoney(200, 'GHS')}</ButtonLink>
        </div>
      </section>
    </div>
  );
}
