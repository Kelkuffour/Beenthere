import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getViewer } from '@/server/auth/viewer';
import { getPublicProfile, profilePlaces } from '@/server/services/profiles';
import { listPosts } from '@/server/services/posts';
import { asViewer } from '@/server/db/client';
import { queryPublicCollections } from '@/server/services/discovery';
import { firstParam } from '@/lib/validation/discovery';
import { formatMonthYear } from '@/lib/domain/dates';
import { Avatar, EmptyState } from '@/components/ui/misc';
import { FollowButton } from '@/components/post/actions';
import { PostCard } from '@/components/post/post-card';
import { PlaceRowSection, CollectionTiles } from '@/components/place/sections';
import { Pager } from '@/components/ui/pager';
import { ButtonLink } from '@/components/ui/button';
import { cn } from '@/lib/cn';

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

  const stat = (n: number, label: string) => (
    <div><dt className="meta">{label}</dt><dd className="font-display text-2xl tabular-nums">{n.toLocaleString()}</dd></div>
  );

  return (
    <div className="wrap py-8 md:py-12">
      <header className="grid gap-6 md:grid-cols-[auto_1fr_auto] md:items-start">
        <Avatar name={name} avatarKey={profile.avatarKey} size={96} />
        <div>
          <h1 className="display-lg">{name}</h1>
          <p className="meta mt-1">@{profile.username}{profile.homeCity ? ` · ${profile.homeCity}` : ''} · joined {formatMonthYear(profile.joinedAt)}</p>
          {profile.bio ? <p className="mt-3 max-w-[55ch] text-ink-soft">{profile.bio}</p> : null}
        </div>
        <div className="flex gap-3">
          {profile.isOwn ? <ButtonLink href="/settings" variant="secondary" size="sm">Edit profile</ButtonLink>
            : <FollowButton username={profile.username} initial={profile.viewerFollows} signedIn={Boolean(viewer)} />}
        </div>
      </header>

      <dl className="mt-8 grid grid-cols-3 gap-y-5 border-y border-line py-5 sm:grid-cols-6">
        {stat(profile.stats.discovered, 'Places added')}
        {stat(profile.stats.photos, 'Photos')}
        {stat(profile.stats.reviews, 'Reviews')}
        {showVisits ? stat(profile.stats.visited, 'Been to') : <div><dt className="meta">Been to</dt><dd className="pt-2 text-sm text-ink-muted">Private</dd></div>}
        {stat(profile.stats.helpful, 'Found helpful')}
        {stat(profile.stats.followers, 'Followers')}
      </dl>

      {profile.achievements.length ? (
        <section aria-label="Recognition" className="mt-6">
          <ul className="flex flex-wrap gap-x-8 gap-y-3">
            {profile.achievements.map((a) => (
              <li key={a.key} className="max-w-xs"><p className="font-display text-lg italic text-laterite-deep">{a.title}</p><p className="meta">{a.detail}</p></li>
            ))}
          </ul>
        </section>
      ) : null}

      <nav aria-label="Profile sections" className="mt-10 flex gap-6 overflow-x-auto border-b border-line">
        {TABS.map((t) => (t === 'visited' && !showVisits) ? null : (
          <Link key={t} href={t === 'posts' ? `/u/${profile.username}` : `/u/${profile.username}?tab=${t}`} aria-current={tab === t ? 'page' : undefined}
            className={cn('-mb-px shrink-0 border-b-2 pb-3 text-sm capitalize', tab === t ? 'border-ink font-medium' : 'border-transparent text-ink-soft hover:text-ink')}>
            {t === 'posts' ? 'Visits' : t === 'visited' ? 'Been to' : t === 'discovered' ? 'Places added' : 'Collections'}
          </Link>
        ))}
      </nav>

      <div className="mt-8">
        {posts ? (
          posts.items.length ? (
            <div className="mx-auto max-w-2xl divide-y divide-line">
              {posts.items.map((p) => <div key={p.id} className="py-7 first:pt-0"><PostCard post={p} signedIn={Boolean(viewer)} /></div>)}
              <Pager basePath={`/u/${profile.username}`} params={{}} nextCursor={posts.nextCursor} isFirst={!cursor} label="Older visits" />
            </div>
          ) : <EmptyState title="No visits shared yet" />
        ) : null}
        {places && tab === 'discovered' ? (places.discovered.length ? <PlaceRowSection places={places.discovered} /> : <EmptyState title="No places added yet" />) : null}
        {places && tab === 'visited' ? (showVisits && places.visited.length ? <PlaceRowSection places={places.visited} /> : <EmptyState title="Nothing here yet" />) : null}
        {collections ? (collections.length ? <CollectionTiles collections={collections} /> : <EmptyState title="No public collections" />) : null}
      </div>
    </div>
  );
}
