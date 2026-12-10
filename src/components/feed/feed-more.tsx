'use client';

import { useState } from 'react';
import type { PostView } from '@/server/services/posts';
import { FeedCard } from '../post/post-card';
import { buttonClass, Spinner } from '../ui/button';

/**
 * Progressive loading for the feed. The button is a real link to the next
 * page, so it still works without JavaScript; with it, posts are appended.
 */
export function FeedMore({ tab, nextCursor, signedIn }: { tab: string; nextCursor: string | null; signedIn: boolean }) {
  const [items, setItems] = useState<PostView[]>([]);
  const [cursor, setCursor] = useState(nextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const href = cursor ? `/feed?${new URLSearchParams({ tab, cursor })}` : null;
  return (
    <>
      {items.length > 0 ? (
        <div className="masonry-feed mt-8">
          {items.map((p) => <FeedCard key={p.id} post={p} signedIn={signedIn} />)}
        </div>
      ) : null}
      <div className="mt-10 flex flex-col items-center gap-2" aria-live="polite">
        {href ? (
          <a href={href} aria-busy={loading || undefined} className={buttonClass('secondary', 'md', 'min-w-40')}
            onClick={async (e) => {
              e.preventDefault();
              if (loading || !cursor) return;
              setLoading(true); setError(null);
              try {
                const res = await fetch(`/api/feed?${new URLSearchParams({ tab, cursor })}`);
                if (!res.ok) throw new Error();
                const data = (await res.json()) as { items: PostView[]; nextCursor: string | null };
                setItems((s) => [...s, ...data.items]);
                setCursor(data.nextCursor);
              } catch { setError('Couldn’t load more. Try again.'); } finally { setLoading(false); }
            }}>
            {loading ? <><Spinner />Loading</> : 'Show more'}
          </a>
        ) : <p className="meta">You’re all caught up.</p>}
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      </div>
    </>
  );
}
