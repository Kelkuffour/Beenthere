import type { Metadata } from 'next';
import { requireViewerPage } from '@/server/auth/viewer';
import { getSaved } from '@/server/services/engagement';
import { PlaceRow } from '@/components/place/place-cards';
import { CollectionTiles } from '@/components/place/sections';
import { EmptyState } from '@/components/ui/misc';
import { ButtonLink } from '@/components/ui/button';
import { CollectionForm } from '@/components/collections/collection-editor';
import { SaveButton } from '@/components/post/actions';

export const metadata: Metadata = { title: 'Saved', robots: { index: false } };

export default async function SavedPage() {
  const viewer = await requireViewerPage('/saved');
  const { saved, collections } = await getSaved(viewer);
  return (
    <div className="wrap py-8 md:py-12">
      <h1 className="display-lg">Saved</h1>
      <div className="mt-8 grid gap-12 lg:grid-cols-[1fr_22rem] lg:gap-16">
        <section aria-labelledby="saved-places">
          <h2 id="saved-places" className="display-sm mb-3">Places <span className="text-ink-muted">· {saved.length}</span></h2>
          {saved.length === 0 ? (
            <EmptyState title="Nothing saved yet" action={<ButtonLink href="/">Start exploring</ButtonLink>}>Tap Save on any place to keep it here. Only you can see your saved places.</EmptyState>
          ) : (
            <div className="border-t border-line">
              {saved.map((p) => <PlaceRow key={p.id} place={p} aside={<SaveButton locationId={p.id} initial signedIn />} />)}
            </div>
          )}
        </section>
        <section aria-labelledby="collections">
          <h2 id="collections" className="display-sm mb-3">Collections</h2>
          {collections.length ? <div className="[&>div]:grid-cols-1 [&>div]:sm:grid-cols-2 [&>div]:lg:grid-cols-1"><CollectionTiles collections={collections} /></div> : <p className="text-sm text-ink-soft">Group places into lists — “Weekend brunch”, “Cheap eats near work” — and share them if you like.</p>}
          <details className="mt-8 border-t border-line pt-5">
            <summary className="cursor-pointer font-medium">New collection</summary>
            <div className="mt-4"><CollectionForm /></div>
          </details>
        </section>
      </div>
    </div>
  );
}
