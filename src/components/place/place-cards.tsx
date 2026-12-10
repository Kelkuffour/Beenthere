import Link from 'next/link';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/domain/money';
import type { PlaceSummary } from '@/server/services/places';
import { Photo, NoPhoto } from '../ui/photo';
import { Rating } from '../ui/misc';

function distanceLabel(m?: number | null) {
  if (m === null || m === undefined) return null;
  return m < 1000 ? `${Math.round(m / 10) * 10} m away` : `${(m / 1000).toFixed(1)} km away`;
}

export function PlaceMeta({ place, className }: { place: PlaceSummary; className?: string }) {
  const parts = [place.category, place.area];
  return <p className={cn('meta', className)}>{parts.join(' · ')}</p>;
}

/** Photo-led tile for grids and rows. */
export function PlaceTile({ place, priority, sizes, aspect = '4/5', note }: { place: PlaceSummary; priority?: boolean; sizes?: string; aspect?: string; note?: string | null }) {
  return (
    <Link href={`/places/${place.slug}`} className="group press block">
      {place.cover ? (
        <Photo storageKey={place.cover.key} color={place.cover.color} alt={`${place.name}, ${place.area}`} aspect={aspect}
          sizes={sizes ?? '(min-width: 1024px) 22vw, (min-width: 640px) 40vw, 70vw'} priority={priority} maxWidth={960}
          className="rounded-sm" imgClassName="transition-transform duration-500 ease-out group-hover:scale-[1.02]" />
      ) : (
        <NoPhoto label="Waiting for photos" className="rounded-sm" />
      )}
      <div className="mt-2.5">
        <h3 className="font-display text-lg leading-snug font-medium group-hover:text-laterite-deep">{place.name}</h3>
        <PlaceMeta place={place} />
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          {place.ratingAvg !== null ? <Rating value={place.ratingAvg} count={place.ratingCount} size="sm" /> : null}
          {place.typicalSpend ? <span className="meta">~{formatMoney(place.typicalSpend, place.currency)} pp</span> : null}
          {distanceLabel(place.distanceM) ? <span className="meta">{distanceLabel(place.distanceM)}</span> : null}
        </div>
        {note ? <p className="mt-1.5 text-sm italic text-ink-soft">“{note}”</p> : null}
      </div>
    </Link>
  );
}

/** Compact list row. */
export function PlaceRow({ place, aside }: { place: PlaceSummary; aside?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 border-b border-line py-3.5">
      <Link href={`/places/${place.slug}`} className="group flex min-w-0 flex-1 items-center gap-4">
        {place.cover ? (
          <Photo storageKey={place.cover.key} color={place.cover.color} alt="" aspect="1/1" sizes="80px" maxWidth={480} className="w-[72px] shrink-0 rounded-sm" />
        ) : (
          <span className="block size-[72px] shrink-0 rounded-sm bg-paper-sunk" />
        )}
        <span className="min-w-0">
          <span className="block truncate font-display text-lg leading-snug font-medium group-hover:text-laterite-deep">{place.name}</span>
          <PlaceMeta place={place} />
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3">
            {place.ratingAvg !== null ? <Rating value={place.ratingAvg} count={place.ratingCount} size="sm" /> : <span className="meta">{place.photoCount} photo{place.photoCount === 1 ? '' : 's'}</span>}
            {place.typicalSpend ? <span className="meta">~{formatMoney(place.typicalSpend, place.currency)} pp</span> : null}
            {distanceLabel(place.distanceM) ? <span className="meta">{distanceLabel(place.distanceM)}</span> : null}
          </span>
        </span>
      </Link>
      {aside}
    </div>
  );
}

/** Editorial lead: big photograph with the name set over a scrim. */
export function PlaceLead({ place, eyebrow }: { place: PlaceSummary; eyebrow?: string }) {
  return (
    <Link href={`/places/${place.slug}`} className="group relative block overflow-hidden rounded-sm">
      {place.cover ? (
        <Photo storageKey={place.cover.key} color={place.cover.color} alt={`${place.name}, ${place.area}`} aspect="4/5" priority
          sizes="(min-width: 1024px) 45vw, 100vw" className="md:aspect-[5/4]" imgClassName="transition-transform duration-700 ease-out group-hover:scale-[1.02]" />
      ) : <NoPhoto label={place.name} className="aspect-[4/5]" />}
      <span className="photo-scrim absolute inset-0" />
      <span className="absolute inset-x-0 bottom-0 p-5 text-paper md:p-7">
        {eyebrow ? <span className="mb-2 block text-xs text-paper/85">{eyebrow}</span> : null}
        <span className="display-lg block">{place.name}</span>
        <span className="mt-1.5 block text-sm text-paper/85">{place.category} · {place.area}, {place.city}</span>
      </span>
    </Link>
  );
}
