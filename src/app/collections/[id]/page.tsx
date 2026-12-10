import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getViewer } from '@/server/auth/viewer';
import { getCollection } from '@/server/services/engagement';
import { formatDate } from '@/lib/domain/dates';
import { PlaceCard } from '@/components/place/place-cards';
import { Photo } from '@/components/ui/photo';
import { EmptyState } from '@/components/ui/misc';
import { ShareButton } from '@/components/post/actions';
import { CollectionOwnerTools, RemoveFromCollection } from '@/components/collections/collection-editor';

type Props = { params: Promise<{ id: string }> };

const load = cache(async (id: string) => {
  const viewer = await getViewer();
  return { viewer, collection: await getCollection(viewer?.id ?? null, id) };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { collection: c } = await load(id);
  if (!c) return { title: 'Collection not found', robots: { index: false } };
  return {
    title: `${c.title}, a collection by ${c.owner.displayName ?? c.owner.username}`,
    description: c.description ?? `${c.items.length} places collected by ${c.owner.displayName ?? c.owner.username}.`,
    alternates: { canonical: `/collections/${c.id}` },
    robots: c.isPublic && c.items.length >= 3 ? undefined : { index: false },
  };
}

export default async function CollectionPage({ params }: Props) {
  const { id } = await params;
  const { collection: c } = await load(id);
  if (!c) notFound();
  const covers = c.items.filter((p) => p.cover).slice(0, 3);
  return (
    <div className="wrap py-8 md:py-14">
      <header className="grid gap-8 md:grid-cols-[1fr_1.1fr] md:items-end md:gap-12">
        <div className="order-2 md:order-1">
          <p className="meta">{c.isPublic ? 'Collection' : 'Private: only you can see this'} · {c.items.length} place{c.items.length === 1 ? '' : 's'}</p>
          <h1 className="display-xl mt-2">{c.title}</h1>
          {c.description ? <p className="mt-4 max-w-[52ch] text-lg leading-relaxed text-ink-soft">{c.description}</p> : null}
          <p className="mt-5 text-sm text-ink-muted">By <Link className="link text-ink" href={`/u/${c.owner.username}`}>{c.owner.displayName ?? c.owner.username}</Link> · updated {formatDate(c.updatedAt)}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {c.isPublic ? <ShareButton path={`/collections/${c.id}`} title={c.title} variant="button" /> : null}
          </div>
        </div>
        {covers.length > 0 ? (
          <div className="order-1 grid aspect-[4/3] grid-cols-[2fr_1fr] grid-rows-2 gap-1.5 overflow-hidden rounded-panel md:order-2">
            {covers.map((p, i) => (
              <div key={p.id} className={i === 0 ? (covers.length === 1 ? 'col-span-2 row-span-2' : 'row-span-2') : covers.length === 2 ? 'row-span-2' : ''}>
                <Photo storageKey={p.cover!.key} color={p.cover!.color} alt="" priority={i === 0} sizes={i === 0 ? '(min-width: 768px) 35vw, 66vw' : '20vw'} className="h-full" />
              </div>
            ))}
          </div>
        ) : null}
      </header>
      {c.isOwn ? <div className="mt-8 max-w-xl"><CollectionOwnerTools collection={{ id: c.id, title: c.title, description: c.description, isPublic: c.isPublic }} /></div> : null}
      <div className="mt-14">
        {c.items.length === 0 ? <EmptyState title="No places yet.">{c.isOwn ? 'Use “Add to collection” on any place page.' : null}</EmptyState> : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4">
            {c.items.map((p) => (
              <div key={p.id}>
                <PlaceCard place={p} aspect="4/5" note={p.note ? <span className="block leading-relaxed">“{p.note}”</span> : undefined} />
                {c.isOwn ? <div className="-ml-2.5 mt-1"><RemoveFromCollection collectionId={c.id} locationId={p.id} /></div> : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
