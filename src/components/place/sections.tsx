import Link from 'next/link';
import type { CommunityPhoto, CollectionCard } from '@/server/services/discovery';
import type { PlaceSummary } from '@/server/services/places';
import { cn } from '@/lib/cn';
import { Photo } from '../ui/photo';
import { photoAspect } from '@/lib/media';
import { PlaceCard } from './place-cards';

/** Horizontal, snap-scrolling row on phones; a grid from md up. */
export function PlaceRowSection({ places, columns = 4, aspect = '4/5' }: { places: PlaceSummary[]; columns?: 3 | 4 | 5; aspect?: string }) {
  const cols = { 3: 'md:grid-cols-3', 4: 'md:grid-cols-3 lg:grid-cols-4', 5: 'md:grid-cols-3 lg:grid-cols-5' }[columns];
  return (
    <div className={cn('scroll-row scroll-px-5 md:scroll-px-0 -mx-5 px-5 md:mx-0 md:grid md:gap-x-5 md:gap-y-8 md:overflow-visible md:px-0', cols)}>
      {places.map((p) => (
        <div key={p.id} className="w-[62vw] max-w-[260px] shrink-0 md:w-auto md:max-w-none">
          <PlaceCard place={p} aspect={aspect} />
        </div>
      ))}
    </div>
  );
}

/** Community photography in a masonry grid, each picture at its own proportions. */
export function PhotoMosaic({ photos }: { photos: CommunityPhoto[] }) {
  return (
    <div className="masonry">
      {photos.map((ph) => (
        <Link key={ph.id} href={`/places/${ph.place.slug}`} className="group block">
          <Photo storageKey={ph.key} color={ph.color} alt={ph.caption ?? `Photo at ${ph.place.name}`} aspect={photoAspect(ph.width, ph.height)} zoom
            sizes="(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 50vw" maxWidth={960} className="rounded-photo" />
          <span className="mt-2 block truncate text-sm font-medium group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4">{ph.place.name}</span>
          <span className="meta block truncate">{ph.place.area} · @{ph.author.username}</span>
        </Link>
      ))}
    </div>
  );
}

/** Collection boards: a cover arrangement, the name, count and owner. */
export function CollectionTiles({ collections, showPrivacy }: { collections: (CollectionCard & { isPublic?: boolean })[]; showPrivacy?: boolean }) {
  return (
    <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {collections.map((c) => <CollectionBoard key={c.id} c={c} showPrivacy={showPrivacy} />)}
    </div>
  );
}

export function CollectionBoard({ c, showPrivacy }: { c: CollectionCard & { isPublic?: boolean }; showPrivacy?: boolean }) {
  return (
    <Link href={`/collections/${c.id}`} className="group block">
      <div className="grid aspect-[4/3] grid-cols-[2fr_1fr] grid-rows-2 gap-1 overflow-hidden rounded-photo bg-sunken">
        {[0, 1, 2].map((i) => {
          const cover = c.covers[i];
          return (
            <div key={i} className={cn('overflow-hidden', i === 0 && 'row-span-2')}>
              {cover ? <Photo storageKey={cover.key} color={cover.color} alt="" sizes="(min-width: 1024px) 22vw, 50vw" maxWidth={480} zoom className="h-full" /> : <span className="block h-full bg-sunken" />}
            </div>
          );
        })}
      </div>
      <h3 className="mt-3 text-[0.9375rem] font-semibold tracking-[-0.01em] group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4">{c.title}</h3>
      <p className="meta mt-0.5">
        {c.itemCount} place{c.itemCount === 1 ? '' : 's'} · {c.owner.displayName ?? c.owner.username}
        {showPrivacy && c.isPublic !== undefined ? <> · {c.isPublic ? 'Public' : 'Private'}</> : null}
      </p>
    </Link>
  );
}
