import type { Metadata } from 'next';
import Link from 'next/link';
import { getViewer } from '@/server/auth/viewer';
import { listPosts } from '@/server/services/posts';
import { followingFeed } from '@/server/services/engagement';
import { firstParam } from '@/lib/validation/discovery';
import { PostCard } from '@/components/post/post-card';
import { Pager } from '@/components/ui/pager';
import { EmptyState } from '@/components/ui/misc';
import { ButtonLink } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export const metadata: Metadata = {
  title: 'Latest from explorers',
  description: 'Recent photos, reviews and spending notes from people who visited places in Accra and Kumasi.',
  alternates: { canonical: '/feed' },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function FeedPage({ searchParams }: Props) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const tab = firstParam(sp.tab) === 'following' && viewer ? 'following' : 'everyone';
  const kindParam = firstParam(sp.kind);
  const kind = kindParam === 'review' || kindParam === 'photos' ? kindParam : undefined;
  const cursor = firstParam(sp.cursor)?.slice(0, 200) ?? null;
  const { items, nextCursor } = tab === 'following'
    ? await followingFeed(viewer!, cursor)
    : await listPosts(viewer?.id ?? null, { kind, cursor, limit: 12 });

  const tabLink = (t: string, label: string, enabled = true) => enabled ? (
    <Link href={t === 'everyone' ? '/feed' : `/feed?tab=${t}`} aria-current={tab === t ? 'page' : undefined}
      className={cn('-mb-px border-b-2 pb-3 text-sm', tab === t ? 'border-ink font-medium' : 'border-transparent text-ink-soft hover:text-ink')}>{label}</Link>
  ) : (
    <Link href="/login?next=%2Ffeed%3Ftab%3Dfollowing" className="-mb-px border-b-2 border-transparent pb-3 text-sm text-ink-muted hover:text-ink">{label}</Link>
  );

  return (
    <div className="wrap py-8 md:py-12">
      <div className="mx-auto max-w-2xl">
        <h1 className="display-lg">Latest visits</h1>
        <p className="mt-2 text-ink-soft">What people photographed, paid and thought — newest first. No algorithm, no ads.</p>
        <div className="mt-6 flex gap-6 border-b border-line">
          {tabLink('everyone', 'Everyone')}
          {tabLink('following', 'People you follow', Boolean(viewer))}
        </div>
        {tab === 'everyone' ? (
          <div className="mt-4 flex gap-4 text-sm">
            {([[undefined, 'All'], ['review', 'Reviews'], ['photos', 'Photo posts']] as const).map(([k, l]) => (
              <Link key={l} href={k ? `/feed?kind=${k}` : '/feed'} aria-current={kind === k ? 'true' : undefined}
                className={kind === k ? 'font-medium underline underline-offset-4' : 'text-ink-soft hover:text-ink'}>{l}</Link>
            ))}
          </div>
        ) : null}
        <div className="mt-6 divide-y divide-line">
          {items.length === 0 ? (
            tab === 'following'
              ? <EmptyState title="Nothing from people you follow yet">Follow explorers whose taste you trust — their visits will show up here.</EmptyState>
              : <EmptyState title="No visits yet" action={<ButtonLink href="/contribute">Share the first</ButtonLink>}>Be the first to share a visit.</EmptyState>
          ) : items.map((p) => <div key={p.id} className="py-7 first:pt-2"><PostCard post={p} signedIn={Boolean(viewer)} /></div>)}
        </div>
        <Pager basePath="/feed" params={{ tab: tab === 'following' ? 'following' : undefined, kind }} nextCursor={nextCursor} isFirst={!cursor} label="Older visits" />
      </div>
    </div>
  );
}
