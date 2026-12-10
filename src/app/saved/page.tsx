import type { Metadata } from 'next';
import { requireViewerPage } from '@/server/auth/viewer';
import { getSaved } from '@/server/services/engagement';
import { PlaceCard } from '@/components/place/place-cards';
import { CollectionBoard } from '@/components/place/sections';
import { EmptyState, SectionHeading } from '@/components/ui/misc';
import { ButtonLink } from '@/components/ui/button';
import { CollectionForm } from '@/components/collections/collection-editor';
import { SaveButton } from '@/components/post/actions';
import { IconPlus } from '@/components/icons';

export const metadata: Metadata = { title: 'Saved', robots: { index: false } };

export default async function SavedPage() {
  const viewer = await requireViewerPage('/saved');
  const { saved, collections } = await getSaved(viewer);
  return (
    <div className="wrap py-8 md:py-14">
      <h1 className="display-lg">Saved</h1>
      <p className="mt-2 text-ink-muted">Places you want to try, and the collections you’ve made. Only you can see your saved places.</p>

      <section aria-labelledby="collections" className="mt-12">
        <SectionHeading id="collections" title="Collections" kicker="Group places into lists like “Weekend brunch” or “Cheap eats near work”, and share them if you like." />
        <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {collections.map((c) => <CollectionBoard key={c.id} c={c} showPrivacy />)}
          <details className="group rounded-photo">
            <summary className="flex aspect-[4/3] cursor-pointer list-none flex-col items-center justify-center gap-2 rounded-photo border-2 border-dashed border-line text-ink-muted transition-colors hover:border-line-strong hover:text-ink group-open:hidden">
              <IconPlus size={22} /><span className="text-sm font-medium">New collection</span>
            </summary>
            <div className="reveal rounded-panel border border-line bg-surface p-4">
              <p className="mb-3 font-medium">New collection</p>
              <CollectionForm />
            </div>
          </details>
        </div>
      </section>

      <section aria-labelledby="saved-places" className="mt-16">
        <SectionHeading id="saved-places" title={`Places you saved · ${saved.length}`} />
        {saved.length === 0 ? (
          <EmptyState title="Save for later." action={<ButtonLink href="/">Start exploring</ButtonLink>}>Tap Save on any place to keep it here.</EmptyState>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4">
            {saved.map((p) => (
              <div key={p.id}>
                <PlaceCard place={p} aspect="4/5" />
                <div className="-ml-2.5 mt-1"><SaveButton locationId={p.id} initial signedIn /></div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
