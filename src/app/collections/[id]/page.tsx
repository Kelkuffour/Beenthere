import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getViewer } from '@/server/auth/viewer';
import { getCollection } from '@/server/services/engagement';
import { formatDate } from '@/lib/domain/dates';
import { PlaceRow } from '@/components/place/place-cards';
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
    title: `${c.title} — a collection by ${c.owner.displayName ?? c.owner.username}`,
    description: c.description ?? `${c.items.length} places collected by ${c.owner.displayName ?? c.owner.username}.`,
    alternates: { canonical: `/collections/${c.id}` },
    robots: c.isPublic && c.items.length >= 3 ? undefined : { index: false },
  };
}

export default async function CollectionPage({ params }: Props) {
  const { id } = await params;
  const { collection: c } = await load(id);
  if (!c) notFound();
  return (
    <div className="wrap max-w-3xl py-8 md:py-12">
      <p className="meta">{c.isPublic ? 'Public collection' : 'Private — only you can see this'} · by <Link className="link" href={`/u/${c.owner.username}`}>{c.owner.displayName ?? c.owner.username}</Link> · updated {formatDate(c.updatedAt)}</p>
      <h1 className="display-lg mt-2">{c.title}</h1>
      {c.description ? <p className="mt-3 text-ink-soft">{c.description}</p> : null}
      <div className="mt-4 flex items-center gap-5">
        {c.isPublic ? <ShareButton path={`/collections/${c.id}`} title={c.title} variant="button" /> : null}
      </div>
      {c.isOwn ? <CollectionOwnerTools collection={{ id: c.id, title: c.title, description: c.description, isPublic: c.isPublic }} /> : null}
      <div className="mt-8 border-t border-line">
        {c.items.length === 0 ? <EmptyState title="No places yet">{c.isOwn ? 'Use “Add to collection” on any place page.' : null}</EmptyState> : c.items.map((p) => (
          <div key={p.id}>
            <PlaceRow place={p} aside={c.isOwn ? <RemoveFromCollection collectionId={c.id} locationId={p.id} /> : undefined} />
            {p.note ? <p className="-mt-1 border-b border-line pb-3 pl-[88px] text-sm italic text-ink-soft">“{p.note}”</p> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
