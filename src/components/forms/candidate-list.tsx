import Link from 'next/link';
import { Photo, NoPhoto } from '../ui/photo';

export interface CandidateItem {
  id: string; slug: string; name: string; categoryName: string; area: string; city: string;
  coverKey: string | null; coverColor: string | null; photoCount: number; reviewCount: number;
  distanceM: number; verdict: 'same' | 'likely'; reason: string;
}

function distance(m: number) {
  return m < 1000 ? `${Math.max(5, Math.round(m / 5) * 5)} m away` : `${(m / 1000).toFixed(1)} km away`;
}

/** Existing places that may be the one being added. */
export function CandidateList({ items, dismissed, onDismiss, onUndo }: {
  items: CandidateItem[];
  dismissed?: Set<string>;
  onDismiss?: (id: string) => void;
  onUndo?: (id: string) => void;
}) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((c) => {
        const isDismissed = dismissed?.has(c.id);
        return (
          <li key={c.id} className={`flex gap-3 py-3 ${isDismissed ? 'opacity-55' : ''}`}>
            <div className="size-16 shrink-0 overflow-hidden rounded-xs">
              {c.coverKey ? <Photo storageKey={c.coverKey} color={c.coverColor} alt="" sizes="64px" className="size-full" /> : <NoPhoto label="" className="size-full" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-medium leading-snug">{c.name}</p>
              <p className="meta">{c.categoryName} · {c.area} · {distance(c.distanceM)}</p>
              <p className="meta">{c.photoCount} photo{c.photoCount === 1 ? '' : 's'} · {c.reviewCount} review{c.reviewCount === 1 ? '' : 's'}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <Link href={`/places/${c.slug}`} target="_blank" className="link">View place</Link>
                <Link href={`/places/${c.slug}/photos/new`} className="link">It’s this one — add my photos</Link>
                {c.verdict === 'likely' && onDismiss ? (
                  isDismissed
                    ? <button type="button" className="link text-ink-muted" onClick={() => onUndo?.(c.id)}>Undo “not the same”</button>
                    : <button type="button" className="link text-ink-muted" onClick={() => onDismiss(c.id)}>Not the same place</button>
                ) : null}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
