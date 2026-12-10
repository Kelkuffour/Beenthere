/**
 * Rating presentation and ranking helpers. The authoritative per-place average
 * is computed in the database (bt_refresh_location_stats): each reviewer's most
 * recent review counts once. This module ranks places by a Bayesian average so
 * a single 5★ review does not outrank fifty 4.7★ reviews.
 */
export const BAYES_PRIOR_MEAN = 3.6;
export const BAYES_PRIOR_WEIGHT = 5;

export function bayesianAverage(avg: number | null, count: number, prior = BAYES_PRIOR_MEAN, weight = BAYES_PRIOR_WEIGHT): number {
  if (avg === null || count <= 0) return prior;
  return (prior * weight + avg * count) / (weight + count);
}

/** Mirror of the SQL aggregation, used in tests and documentation. */
export function aggregateLatestPerReviewer(
  reviews: { userId: string; rating: number; visitDate: string | null; createdAt: string }[],
): { average: number | null; reviewers: number } {
  const latest = new Map<string, (typeof reviews)[number]>();
  for (const r of reviews) {
    const cur = latest.get(r.userId);
    const key = (x: typeof r) => `${x.visitDate ?? '0000-00-00'}|${x.createdAt}`;
    if (!cur || key(r) > key(cur)) latest.set(r.userId, r);
  }
  if (latest.size === 0) return { average: null, reviewers: 0 };
  const sum = [...latest.values()].reduce((s, r) => s + r.rating, 0);
  return { average: Math.round((sum / latest.size) * 100) / 100, reviewers: latest.size };
}

export function formatRating(avg: number | string | null): string {
  if (avg === null) return '–';
  return Number(avg).toFixed(1);
}
