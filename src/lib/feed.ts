export const FEED_TABS = ['discover', 'following', 'recent', 'trending'] as const;
export type FeedTab = (typeof FEED_TABS)[number];

export function parseFeedTab(v: string | undefined | null, signedIn: boolean): FeedTab {
  const t = FEED_TABS.find((x) => x === v) ?? 'discover';
  return t === 'following' && !signedIn ? 'discover' : t;
}
