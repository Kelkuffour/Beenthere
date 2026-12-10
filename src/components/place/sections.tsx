import Link from 'next/link';
import type { CommunityPhoto, CollectionCard } from '@/server/services/discovery';
import type { PlaceSummary } from '@/server/services/places';
import { Photo } from '../ui/photo';
import { PlaceTile } from './place-cards';

/** Horizontal, snap-scrolling row on mobile; grid on desktop. */
export function PlaceRowSection({ places, columns = 4 }: { places: PlaceSummary[]; columns?: 3 | 4 }) {
  return (
    <div className={`scroll-row -mx-5 px-5 md:mx-0 md:grid md:overflow-visible md:px-0 ${columns === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'} md:gap-6`}>
      {places.map((p) => (
        <div key={p.id} className="w-[68vw] max-w-[280px] shrink-0 md:w-auto md:max-w-none">
          <PlaceTile place={p} />
        </div>
      ))}
    </div>
  );
}

export function PhotoMosaic({ photos }: { photos: CommunityPhoto[] }) {
  return (
    <div className="columns-2 gap-3 md:columns-3 md:gap-4 lg:columns-4">
      {photos.map((ph) => (
        <Link key={ph.id} href={`/places/${ph.place.slug}`} className="group mb-3 block break-inside-avoid md:mb-4">
          <Photo storageKey={ph.key} color={ph.color} alt={ph.caption ?? `Photo at ${ph.place.name}`} aspect={`${ph.width}/${ph.height}`}
            sizes="(min-width: 1024px) 24vw, 50vw" maxWidth={960} className="rounded-sm" />
          <span className="mt-1.5 block text-sm leading-snug font-medium group-hover:text-laterite-deep">{ph.place.name}</span>
          <span className="meta block">{ph.place.area} · by {ph.author.username}</span>
        </Link>
      ))}
    </div>
  );
}

export function CollectionTiles({ collections }: { collections: CollectionCard[] }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {collections.map((c) => (
        <Link key={c.id} href={`/collections/${c.id}`} className="group block">
          <div className="grid aspect-[3/2] grid-cols-[2fr_1fr] grid-rows-2 gap-1 overflow-hidden rounded-sm bg-paper-sunk">
            {[0, 1, 2].map((i) => {
              const cover = c.covers[i];
              return (
                <div key={i} className={i === 0 ? 'row-span-2' : ''}>
                  {cover ? <Photo storageKey={cover.key} color={cover.color} alt="" sizes="30vw" maxWidth={480} className="h-full" /> : <span className="block h-full bg-paper-sunk" />}
                </div>
              );
            })}
          </div>
          <h3 className="mt-2.5 font-display text-xl leading-snug group-hover:text-laterite-deep">{c.title}</h3>
          <p className="meta">{c.itemCount} places · by {c.owner.displayName ?? c.owner.username}</p>
        </Link>
      ))}
    </div>
  );
}
