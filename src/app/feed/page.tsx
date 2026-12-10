import type { Metadata } from 'next';
import Link from 'next/link';
import { getViewer } from '@/server/auth/viewer';
import { feedPage } from '@/server/services/feed';
import { TRENDING_POST_DAYS } from '@/server/services/posts';
import { firstParam } from '@/lib/validation/discovery';
import { parseFeedTab, type FeedTab } from '@/lib/feed';
import { FeedCard } from '@/components/post/post-card';
import { FeedMore } from '@/components/feed/feed-more';
import { EmptyState, Tabs } from '@/components/ui/misc';
import { ButtonLink } from '@/components/ui/button';
import { DiscoverNav } from '@/components/layout/header-link';

export const metadata: Metadata = {
  title: 'Feed',
  description: 'Recent photos, reviews and spending notes from people who visited places in Accra and Kumasi.',
  alternates: { canonical: '/feed' },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const INTRO: Record<FeedTab, string> = {
  discover: 'The newest photographs from real visits.',
  following: 'Visits from people you follow.',
  recent: 'Every new photo post and review, newest first.',
  trending: `Posts people found most helpful in the last ${TRENDING_POST_DAYS} days.`,
};

export default async function FeedPage({ searchParams }: Props) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const requested = firstParam(sp.tab);
  const tab = parseFeedTab(requested === 'everyone' ? 'recent' : requested, Boolean(viewer));
  const cursor = firstParam(sp.cursor)?.slice(0, 200) ?? null;
  const { items, nextCursor } = await feedPage(viewer?.id ?? null, tab, cursor);
  const tabHref = (t: FeedTab) => (t === 'discover' ? '/feed' : `/feed?tab=${t}`);

  return (
    <div className="wrap">
      <div className="pt-4 md:pt-6"><DiscoverNav /></div>
      <header className="pt-8 pb-6 md:pt-12">
        <h1 className="display-lg">Feed</h1>
        <p className="mt-2 text-ink-muted">{INTRO[tab]} No ads, no paid placement.</p>
      </header>
      <Tabs label="Feed filter" items={[
        { href: tabHref('discover'), label: 'Discover', active: tab === 'discover' },
        { href: viewer ? tabHref('following') : `/login?next=${encodeURIComponent('/feed?tab=following')}`, label: 'Following', active: tab === 'following' },
        { href: tabHref('recent'), label: 'Recent', active: tab === 'recent' },
        { href: tabHref('trending'), label: 'Trending', active: tab === 'trending' },
      ]} />

      <div className="mt-8">
        {items.length === 0 ? (
          tab === 'following'
            ? <EmptyState title="Nothing from people you follow yet." action={<ButtonLink href="/feed" variant="secondary">Find people on Discover</ButtonLink>}>Follow explorers whose taste you trust and their visits will appear here.</EmptyState>
            : tab === 'trending'
              ? <EmptyState title="Nothing trending this fortnight." action={<ButtonLink href="/feed?tab=recent" variant="secondary">See recent posts</ButtonLink>}>Trending appears once people mark recent posts as helpful.</EmptyState>
              : <EmptyState title="Be the first to share your experience." action={<ButtonLink href="/contribute" variant="accent">Share a visit</ButtonLink>}>Photos and reviews from real visits show up here.</EmptyState>
        ) : (
          <div className="masonry-feed">
            {items.map((p, i) => <FeedCard key={p.id} post={p} signedIn={Boolean(viewer)} priority={i < 2} />)}
          </div>
        )}
        {items.length > 0 ? <FeedMore key={`${tab}-${cursor ?? ''}`} tab={tab} nextCursor={nextCursor} signedIn={Boolean(viewer)} /> : null}
        {cursor ? <p className="mt-6 text-center text-sm"><Link className="link" href={tabHref(tab)}>Back to the newest</Link></p> : null}
      </div>
    </div>
  );
}
