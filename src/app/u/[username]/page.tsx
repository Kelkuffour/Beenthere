import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getViewer } from '@/server/auth/viewer';
import { getPublicProfile, profilePlaces } from '@/server/services/profiles';
import { listPosts } from '@/server/services/posts';
import { asViewer } from '@/server/db/client';
import { queryPublicCollections } from '@/server/services/discovery';
import { firstParam } from '@/lib/validation/discovery';
import { formatMonthYear } from '@/lib/domain/dates';
import { Avatar, EmptyState, Tabs } from '@/components/ui/misc';
import { FollowButton } from '@/components/post/actions';
import { FeedCard } from '@/components/post/post-card';
import { PlaceCard } from '@/components/place/place-cards';
import { CollectionTiles } from '@/components/place/sections';
import { Pager } from '@/components/ui/pager';
import { ButtonLink } from '@/components/ui/button';

type Props = { params: Promise<{ username: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const load = cache(async (username: string) => {
  const viewer = await getViewer();
  return { viewer, profile: await getPublicProfile(viewer?.id ?? null, username) };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const { profile } = await load(username);
  if (!profile) return { title: 'Explorer not found', robots: { index: false } };
  const name = profile.displayName ?? profile.username;
  const thin = profile.stats.photos + profile.stats.reviews === 0;
  return {
    title: `${name} (@${profile.username})`,
    description: `${name} has shared ${profile.stats.photos} photos and ${profile.stats.reviews} reviews on BeenThere.`,
    alternates: { canonical: `/u/${profile.username}` },
    robots: thin ? { index: false, follow: true } : undefined,
  };
}

const TABS = ['posts', 'discovered', 'visited', 'collections'] as const;

export default async function ProfilePage({ params, searchParams }: Props) {
  const { username } = await params;
  const sp = await searchParams;
  const { viewer, profile } = await load(username);
  if (!profile) notFound();
  const tabParam = firstParam(sp.tab);
  const tab = (TABS as readonly string[]).includes(tabParam ?? '') ? (tabParam as (typeof TABS)[number]) : 'posts';
  const cursor = firstParam(sp.cursor)?.slice(0, 200) ?? null;
  const name = profile.displayName ?? profile.username;
  const showVisits = profile.visitsPublic || profile.isOwn;

  const [posts, places, collections] = await Promise.all([
    tab === 'posts' ? listPosts(viewer?.id ?? null, { userId: profile.id, cursor, limit: 10 }) : null,
    tab === 'discovered' || tab === 'visited' ? profilePlaces(viewer?.id ?? null, profile.id) : null,
    tab === 'collections' ? asViewer(viewer?.id ?? null, (tx) => queryPublicCollections(tx, { limit: 40, userId: profile.id, includePrivateOf: profile.isOwn ? profile.id : null, minItems: 0 })) : null,
  ]);

  const facts = [
    profile.stats.photos ? `${profile.stats.photos.toLocaleString()} photo${profile.stats.photos === 1 ? '' : 's'}` : null,
    profile.stats.reviews ? `${profile.stats.reviews.toLocaleString()} review${profile.stats.reviews === 1 ? '' : 's'}` : null,
    showVisits && profile.stats.visited ? `been to ${profile.stats.visited.toLocaleString()} place${profile.stats.visited === 1 ? '' : 's'}` : null,
    profile.stats.helpful ? `found helpful ${profile.stats.helpful.toLocaleString()} time${profile.stats.helpful === 1 ? '' : 's'}` : null,
  ].filter(Boolean);
  const base = `/u/${profile.username}`;
  const grid = 'grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4';

  return (
    <div className="wrap py-8 md:py-14">
      <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="flex items-center gap-5">
          <Avatar name={name} avatarKey={profile.avatarKey} size={88} />
          <div className="min-w-0">
            <h1 className="display-lg">{name}</h1>
            <p className="meta mt-1">@{profile.username}{profile.homeCity ? ` · ${profile.homeCity}` : ''} · Exploring since {formatMonthYear(profile.joinedAt)}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {profile.isOwn ? <ButtonLink href="/settings" variant="secondary" size="sm">Edit profile</ButtonLink>
            : <FollowButton username={profile.username} initial={profile.viewerFollows} signedIn={Boolean(viewer)} />}
        </div>
      </header>
      {profile.bio ? <p className="mt-6 max-w-[60ch] text-lg leading-relaxed text-ink-soft">{profile.bio}</p> : null}
      <p className="mt-4 text-sm text-ink-muted">
        {facts.length ? <span className="text-ink">{facts.join(' · ')}</span> : 'No visits shared yet'}
        <span> · {profile.stats.followers.toLocaleString()} follower{profile.stats.followers === 1 ? '' : 's'}</span>
      </p>
      {profile.achievements.length ? (
        <ul aria-label="Recognition" className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {profile.achievements.map((a) => (
            <li key={a.key} title={a.detail} className="text-accent-deep">{a.title}<span className="sr-only">: {a.detail}</span></li>
          ))}
        </ul>
      ) : null}

      <Tabs className="mt-10" label="Profile sections" items={[
        { href: base, label: 'Journal', active: tab === 'posts', },
        { href: `${base}?tab=discovered`, label: 'Places discovered', active: tab === 'discovered', count: profile.stats.discovered },
        ...(showVisits ? [{ href: `${base}?tab=visited`, label: 'Been to', active: tab === 'visited', count: profile.stats.visited }] : []),
        { href: `${base}?tab=collections`, label: 'Collections', active: tab === 'collections' },
      ]} />

      <div className="mt-8">
        {posts ? (
          posts.items.length ? (
            <>
              <div className="masonry-feed">
                {posts.items.map((p) => <FeedCard key={p.id} post={p} signedIn={Boolean(viewer)} />)}
              </div>
              <Pager basePath={base} params={{}} nextCursor={posts.nextCursor} isFirst={!cursor} label="Older visits" />
            </>
          ) : <EmptyState title={profile.isOwn ? 'Places you’ve been will show up here.' : 'No visits shared yet.'}
              action={profile.isOwn ? <ButtonLink href="/contribute" variant="accent">Share your first visit</ButtonLink> : undefined} />
        ) : null}
        {places && tab === 'discovered' ? (places.discovered.length
          ? <div className={grid}>{places.discovered.map((pl) => <PlaceCard key={pl.id} place={pl} aspect="4/5" note={<span className="meta">First discovered by {profile.isOwn ? 'you' : name}</span>} />)}</div>
          : <EmptyState title={profile.isOwn ? 'Be the first to discover a place.' : 'No places discovered yet.'} action={profile.isOwn ? <ButtonLink href="/contribute" variant="secondary">Add a place</ButtonLink> : undefined} />) : null}
        {places && tab === 'visited' ? (showVisits && places.visited.length
          ? <div className={grid}>{places.visited.map((pl) => <PlaceCard key={pl.id} place={pl} aspect="1/1" />)}</div>
          : <EmptyState title="Nothing here yet." />) : null}
        {collections ? (collections.length ? <CollectionTiles collections={collections} /> : <EmptyState title={profile.isOwn ? 'No collections yet.' : 'No public collections.'} action={profile.isOwn ? <ButtonLink href="/saved" variant="secondary">Go to Saved</ButtonLink> : undefined} />) : null}
      </div>
    </div>
  );
}
