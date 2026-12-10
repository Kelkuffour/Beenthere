import Link from 'next/link';
import { cn } from '@/lib/cn';
import { Photo, NoPhoto } from '../ui/photo';
import { buttonClass } from '../ui/button';
import { IconCamera } from '../icons';

export interface CandidateItem {
  id: string; slug: string; name: string; categoryName: string; area: string; city: string;
  coverKey: string | null; coverColor: string | null; photoCount: number; reviewCount: number;
  distanceM: number; verdict: 'same' | 'likely'; reason: string;
}

function distance(m: number) {
  return m < 1000 ? `${Math.max(5, Math.round(m / 5) * 5)} m away` : `${(m / 1000).toFixed(1)} km away`;
}

/**
 * Existing places that may be the one being added. Framed as help, not as an
 * error: the photo, name and address, and a clear way to contribute there.
 */
export function CandidateList({ items, dismissed, onDismiss, onUndo }: {
  items: CandidateItem[];
  dismissed?: Set<string>;
  onDismiss?: (id: string) => void;
  onUndo?: (id: string) => void;
}) {
  return (
    <ul className="space-y-3">
      {items.map((c) => {
        const isDismissed = dismissed?.has(c.id);
        return (
          <li key={c.id} className={cn('reveal flex flex-col gap-4 rounded-panel border border-line bg-surface p-3 transition-opacity sm:flex-row sm:items-center', isDismissed && 'opacity-55')}>
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              <div className="w-24 shrink-0 overflow-hidden rounded-[8px]">
                {c.coverKey ? <Photo storageKey={c.coverKey} color={c.coverColor} alt="" sizes="96px" aspect="4/3" maxWidth={480} /> : <NoPhoto label="" aspect="4/3" />}
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold tracking-[-0.01em]">{c.name}</p>
                <p className="meta truncate">{c.categoryName} · {c.area}, {c.city}</p>
                <p className="meta">{distance(c.distanceM)} · {c.photoCount} photo{c.photoCount === 1 ? '' : 's'} · {c.reviewCount} review{c.reviewCount === 1 ? '' : 's'}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <Link href={`/places/${c.slug}/photos/new`} className={buttonClass('primary', 'sm')}><IconCamera size={16} />Contribute to this place</Link>
              <Link href={`/places/${c.slug}`} target="_blank" className={buttonClass('quiet', 'sm')}>View</Link>
              {c.verdict === 'likely' && onDismiss ? (
                isDismissed
                  ? <button type="button" className={buttonClass('quiet', 'sm', 'text-ink-muted')} onClick={() => onUndo?.(c.id)}>Undo</button>
                  : <button type="button" className={buttonClass('quiet', 'sm', 'text-ink-muted')} onClick={() => onDismiss(c.id)}>Not the same place</button>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
