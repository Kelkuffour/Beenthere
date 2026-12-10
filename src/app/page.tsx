import Link from 'next/link';
import type { Metadata } from 'next';
import { getViewer } from '@/server/auth/viewer';
import { getHome, TRENDING_WINDOW_DAYS } from '@/server/services/discovery';
import { getReference } from '@/server/services/reference';
import { listPosts } from '@/server/services/posts';
import { firstParam } from '@/lib/validation/discovery';
import { formatMoney } from '@/lib/domain/money';
import { timeAgo } from '@/lib/domain/dates';
import { PlaceLead, PlaceRow } from '@/components/place/place-cards';
import { CollectionTiles, PhotoMosaic, PlaceRowSection } from '@/components/place/sections';
import { Chip, EmptyState, SectionHeading } from '@/components/ui/misc';
import { ButtonLink } from '@/components/ui/button';
import { PostCard } from '@/components/post/post-card';
import { IconSearch } from '@/components/icons';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [viewer, ref] = await Promise.all([getViewer(), getReference()]);
  const city = ref.cities.find((c) => c.slug === firstParam(sp.city));
  const [home, feed] = await Promise.all([
    getHome(viewer?.id ?? null, city?.slug),
    listPosts(viewer?.id ?? null, { limit: 3, withPhotosOnly: true }),
  ]);
  const lead = home.trending[0] ?? home.recentlyDiscovered[0];
  const where = city?.name ?? 'Accra & Kumasi';
  const cityQuery = city ? `&city=${city.slug}` : '';
  const isEmpty = home.totals.places === 0;

  return (
    <div className="wrap">
      {/* Hero */}
      <section className="grid gap-8 pt-8 pb-12 md:pt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pb-16">
        <div className="flex flex-col justify-center">
          <p className="meta mb-4">{where}{home.totals.places > 0 ? ` · ${home.totals.places.toLocaleString()} places · ${home.totals.photos.toLocaleString()} photos from ${home.totals.contributors.toLocaleString()} people` : ''}</p>
          <h1 className="display-xl max-w-[14ch]">See it before you go.</h1>
          <p className="prose-bt mt-5 max-w-[46ch]">
            Photos, honest reviews and what people actually spent — shared by the people who have been there, not the business.
          </p>
          <form action="/search" role="search" className="mt-7 flex max-w-xl flex-col gap-2 sm:flex-row">
            <label htmlFor="hero-q" className="sr-only">What are you looking for?</label>
            <div className="relative flex-1">
              <IconSearch size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-muted" />
              <input id="hero-q" name="q" type="search" placeholder="Waakye, rooftop bars, Labadi…"
                className="h-12 w-full rounded-xs border border-ink/70 bg-paper-raised pr-3 pl-11 text-base placeholder:text-ink-muted focus:border-ink focus:outline-none" />
            </div>
            <label htmlFor="hero-city" className="sr-only">City</label>
            <select id="hero-city" name="city" defaultValue={city?.slug ?? ''} className="h-12 rounded-xs border border-ink/70 bg-paper-raised px-3 text-sm">
              <option value="">All cities</option>
              {ref.cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
            <button className="h-12 rounded-xs bg-ink px-6 text-sm font-medium text-paper hover:bg-ink-soft">Search</button>
          </form>
          <div className="mt-6 flex flex-wrap gap-2" aria-label="City">
            <Chip href="/" active={!city}>Everywhere</Chip>
            {ref.cities.map((c) => <Chip key={c.slug} href={`/?city=${c.slug}`} active={city?.slug === c.slug}>{c.name}</Chip>)}
          </div>
        </div>
        {lead ? (
          <PlaceLead place={lead} eyebrow={home.trending[0] ? 'Trending this fortnight' : 'Newly discovered'} />
        ) : (
          <div className="flex aspect-[4/5] flex-col justify-end rounded-sm bg-paper-sunk p-7 md:aspect-[5/4]">
            <p className="display-md max-w-[16ch]">No one has put {where} on the map yet.</p>
            <p className="meta mt-2">The first photos here could be yours.</p>
          </div>
        )}
      </section>

      {/* Categories */}
      <nav aria-label="Categories" className="scroll-row -mx-5 mb-14 px-5 md:mx-0 md:flex-wrap md:px-0">
        {ref.categories.map((c) => (
          <Link key={c.slug} href={`/search?category=${c.slug}${cityQuery}`}
            className="press shrink-0 border-b border-line py-2 pr-6 font-display text-xl text-ink-soft transition-colors hover:border-ink hover:text-ink">
            {c.pluralName}
          </Link>
        ))}
      </nav>

      {isEmpty ? (
        <EmptyState title={`${where} is waiting for its first explorers.`}
          action={<ButtonLink href="/places/new">Add the first place</ButtonLink>}>
          <p>BeenThere only shows what real visitors share. Add a place you know well — a chop bar, a beach, a quiet café — with a photo you took, and it becomes the start of its community profile.</p>
        </EmptyState>
      ) : null}

      {home.trending.length > 1 ? (
        <section className="mb-16">
          <SectionHeading title="Trending" kicker={`Most community activity in the last ${TRENDING_WINDOW_DAYS} days — new posts, photos, helpful votes and saves.`} />
          <PlaceRowSection places={home.trending.slice(1, 5).length ? home.trending.slice(1, 5) : home.trending} />
        </section>
      ) : null}

      {home.communityPhotos.length > 0 ? (
        <section className="mb-16">
          <SectionHeading title="Fresh from the community" kicker="The latest photographs people have shared." href="/feed" linkLabel="Open the feed" />
          <PhotoMosaic photos={home.communityPhotos} />
        </section>
      ) : null}

      {home.recentlyDiscovered.length > 0 ? (
        <section className="mb-16">
          <SectionHeading title="Recently discovered" kicker="New to BeenThere, put on the map by the community." href={`/search?sort=recent${cityQuery}`} />
          <PlaceRowSection places={home.recentlyDiscovered.slice(0, 4)} />
        </section>
      ) : null}

      {home.hiddenGems.length > 0 || home.highlyRated.length > 0 ? (
        <section className="mb-16 grid gap-12 lg:grid-cols-2">
          {home.hiddenGems.length > 0 ? (
            <div>
              <SectionHeading title="Hidden gems" kicker="Loved by the few who have been: rated 4.3+ by two to six people." />
              {home.hiddenGems.slice(0, 5).map((p) => <PlaceRow key={p.id} place={p} />)}
            </div>
          ) : null}
          {home.highlyRated.length > 0 ? (
            <div>
              <SectionHeading title="Highly rated" kicker="Ranked by a weighted average, so a single 5★ doesn’t beat fifty 4.7s." href={`/search?sort=rating${cityQuery}`} />
              {home.highlyRated.slice(0, 5).map((p) => <PlaceRow key={p.id} place={p} />)}
            </div>
          ) : null}
        </section>
      ) : null}

      {home.budgetFriendly.length > 0 ? (
        <section className="mb-16">
          <SectionHeading title="Easy on the pocket" kicker="Lowest typical spend per person, from what visitors reported in the last two years." href="/budget" linkLabel="Plan by budget" />
          <PlaceRowSection places={home.budgetFriendly.slice(0, 4)} />
        </section>
      ) : null}

      {feed.items.length > 0 ? (
        <section className="mb-16">
          <SectionHeading title="Recent experiences" href="/feed" linkLabel="See the feed" />
          <div className="grid gap-10 lg:grid-cols-3">
            {feed.items.map((p) => <PostCard key={p.id} post={p} compact signedIn={!!viewer} />)}
          </div>
        </section>
      ) : null}

      {home.recentlyReviewed.length > 0 ? (
        <section className="mb-16">
          <SectionHeading title="Recently reviewed" />
          <div className="grid gap-x-10 md:grid-cols-2">
            {home.recentlyReviewed.slice(0, 6).map((p) => (
              <PlaceRow key={p.id} place={p} aside={<span className="meta shrink-0">{timeAgo(p.reviewedAt)}</span>} />
            ))}
          </div>
        </section>
      ) : null}

      {home.collections.length > 0 ? (
        <section className="mb-16">
          <SectionHeading title="Collections" kicker="Lists put together by explorers." />
          <CollectionTiles collections={home.collections} />
        </section>
      ) : null}

      <section className="grid gap-8 border-t border-line pt-10 md:grid-cols-2">
        <div>
          <h2 className="display-md">Been somewhere good lately?</h2>
          <p className="prose-bt mt-3">Add your photos and what you spent. It takes two minutes and helps the next person decide.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3 md:justify-end">
          <ButtonLink href="/contribute">Share an experience</ButtonLink>
          <ButtonLink href="/budget" variant="secondary">Find places within {formatMoney(200, 'GHS')}</ButtonLink>
        </div>
      </section>
    </div>
  );
}
