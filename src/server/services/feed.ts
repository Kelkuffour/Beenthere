import 'server-only';
import type { FeedTab } from '@/lib/feed';
import { listPosts } from './posts';

export const FEED_PAGE = 12;

/**
 * The four feed filters, all honest orderings of real posts:
 * discover = newest posts with photographs; recent = every post, newest first;
 * trending = most helpful votes on posts from the last 14 days;
 * following = posts by people the viewer follows.
 */
export function feedPage(viewerId: string | null, tab: FeedTab, cursor: string | null) {
  switch (tab) {
    case 'following':
      return viewerId ? listPosts(viewerId, { followingOf: viewerId, cursor, limit: FEED_PAGE }) : Promise.resolve({ items: [], nextCursor: null });
    case 'recent':
      return listPosts(viewerId, { cursor, limit: FEED_PAGE });
    case 'trending':
      return listPosts(viewerId, { sort: 'trending', cursor, limit: FEED_PAGE });
    default:
      return listPosts(viewerId, { withPhotosOnly: true, cursor, limit: FEED_PAGE });
  }
}
