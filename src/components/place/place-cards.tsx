import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/domain/money';
import type { PlaceSummary } from '@/server/services/places';
import { Photo, NoPhoto } from '../ui/photo';
import { Rating } from '../ui/misc';

export function distanceLabel(m?: number | null) {
  if (m === null || m === undefined) return null;
  return m < 1000 ? `${Math.round(m / 10) * 10} m away` : `${(m / 1000).toFixed(1)} km away`;
}

export function PlaceMeta({ place, className }: { place: PlaceSummary; className?: string }) {
  return <p className={cn('meta truncate', className)}>{place.category} · {place.area}</p>;
}

/** Secondary line: what the community has added, or spend / distance where they matter. */
function activityLine(place: PlaceSummary) {
  const parts: string[] = [];
  if (place.typicalSpend) parts.push(`~${formatMoney(place.typicalSpend, place.currency)} per person`);
  const d = distanceLabel(place.distanceM);
  if (d) parts.push(d);
  if (parts.length === 0) {
    parts.push(`${place.photoCount} photo${place.photoCount === 1 ? '' : 's'}`);
    if (place.reviewCount > 0) parts.push(`${place.reviewCount} review${place.reviewCount === 1 ? '' : 's'}`);
  }
  return parts.join(' · ');
}

/**
 * Location card: photograph first, then name and rating on one line, then
 * category, area and one line of activity. Hover zooms the photo inside its
 * frame; nothing moves around it.
 */
export function PlaceCard({ place, priority, sizes, aspect = '4/5', note, headingLevel: H = 'h3' }: {
  place: PlaceSummary; priority?: boolean; sizes?: string; aspect?: string; note?: ReactNode; headingLevel?: 'h2' | 'h3';
}) {
  return (
    <Link href={`/places/${place.slug}`} className="group block rounded-photo">
      {place.cover ? (
        <Photo storageKey={place.cover.key} color={place.cover.color} alt={`${place.name}, ${place.area}`} aspect={aspect} zoom
          sizes={sizes ?? '(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 70vw'} priority={priority} maxWidth={960} className="rounded-photo" />
      ) : (
        <NoPhoto label="Waiting for photos" aspect={aspect} className="rounded-photo" />
      )}
      <div className="mt-3 flex items-start justify-between gap-3">
        <H className="min-w-0 text-[0.9375rem] leading-snug font-semibold tracking-[-0.01em] group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4">{place.name}</H>
        {place.ratingAvg !== null ? <span className="shrink-0 pt-0.5"><Rating value={place.ratingAvg} count={place.ratingCount} size="sm" showCount={false} /></span> : null}
      </div>
      <PlaceMeta place={place} className="mt-0.5" />
      <p className="meta mt-0.5 truncate">{activityLine(place)}</p>
      {note ? <div className="mt-2 text-sm text-ink-soft">{note}</div> : null}
    </Link>
  );
}

/** Compact row: thumbnail, name, meta. For lists, sidebars and search-as-you-type. */
export function PlaceRow({ place, aside, className }: { place: PlaceSummary; aside?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center gap-4 py-3', className)}>
      <Link href={`/places/${place.slug}`} className="group flex min-w-0 flex-1 items-center gap-3.5">
        {place.cover ? (
          <Photo storageKey={place.cover.key} color={place.cover.color} alt="" aspect="1/1" sizes="72px" maxWidth={480} zoom className="w-16 shrink-0 rounded-[8px]" />
        ) : (
          <NoPhoto label="" aspect="1/1" className="w-16 shrink-0 rounded-[8px] p-0" />
        )}
        <span className="min-w-0">
          <span className="block truncate text-[0.9375rem] font-semibold tracking-[-0.01em] group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4">{place.name}</span>
          <PlaceMeta place={place} />
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5">
            {place.ratingAvg !== null ? <Rating value={place.ratingAvg} count={place.ratingCount} size="sm" /> : null}
            <span className="meta">{activityLine(place)}</span>
          </span>
        </span>
      </Link>
      {aside}
    </div>
  );
}

/** Editorial feature: one large photograph with the story set beside it (no type over images). */
export function PlaceFeature({ place, eyebrow, reason }: { place: PlaceSummary; eyebrow: string; reason?: ReactNode }) {
  return (
    <Link href={`/places/${place.slug}`} className="group grid items-end gap-5 md:grid-cols-[1.6fr_1fr] md:gap-8">
      {place.cover ? (
        <Photo storageKey={place.cover.key} color={place.cover.color} alt={`${place.name}, ${place.area}`} aspect="4/3" priority zoom
          sizes="(min-width: 768px) 55vw, 100vw" className="rounded-photo" />
      ) : <NoPhoto label="Waiting for photos" aspect="4/3" className="rounded-photo" />}
      <div className="pb-1">
        <p className="meta">{eyebrow}</p>
        <h3 className="display-lg mt-2 group-hover:underline group-hover:decoration-line-strong group-hover:decoration-2 group-hover:underline-offset-[6px]">{place.name}</h3>
        <p className="mt-2 text-sm text-ink-muted">{place.category} · {place.area}, {place.city}</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <Rating value={place.ratingAvg} count={place.ratingCount} />
          <span className="text-ink-muted">{activityLine(place)}</span>
        </div>
        {reason ? <p className="mt-4 max-w-sm text-sm text-ink-soft">{reason}</p> : null}
      </div>
    </Link>
  );
}
