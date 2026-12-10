/** Money formatting and spending statistics. Prices are always community-reported. */

const SYMBOLS: Record<string, string> = { GHS: 'GH₵', USD: '$', EUR: '€', GBP: '£', NGN: '₦', KES: 'KSh' };

export function formatMoney(amount: number, currency = 'GHS', opts: { compact?: boolean } = {}): string {
  const symbol = SYMBOLS[currency] ?? `${currency} `;
  const digits = amount >= 100 || Number.isInteger(amount) ? 0 : 2;
  const n = new Intl.NumberFormat('en-GB', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
    notation: opts.compact && amount >= 10000 ? 'compact' : 'standard',
  }).format(amount);
  return `${symbol}${n}`;
}

export function perPerson(amount: number, partySize: number): number {
  if (!(amount > 0) || !(partySize >= 1)) throw new Error('invalid spending report');
  return Math.round((amount / partySize) * 100) / 100;
}

/** Minimum reports before we describe a "typical" spend or match a budget. */
export const MIN_SPENDING_REPORTS = 2;
/** Reports older than this are ignored for typical spend. */
export const SPENDING_WINDOW_MONTHS = 24;

export interface SpendingSummary {
  reports: number;
  median: number | null;
  low: number | null;
  high: number | null;
  latest: string | null;
  sufficient: boolean;
}

/** Linear-interpolated percentile, same as PostgreSQL percentile_cont. */
export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) throw new Error('empty');
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const a = sorted[lo]!;
  const b = sorted[hi]!;
  return Math.round((a + (b - a) * (idx - lo)) * 100) / 100;
}

export function summarizeSpending(rows: { perPerson: number; visitDate: string }[]): SpendingSummary {
  if (rows.length === 0) return { reports: 0, median: null, low: null, high: null, latest: null, sufficient: false };
  const values = rows.map((r) => r.perPerson).sort((a, b) => a - b);
  const latest = rows.map((r) => r.visitDate).sort().at(-1) ?? null;
  return {
    reports: rows.length,
    median: percentile(values, 0.5),
    low: percentile(values, 0.25),
    high: percentile(values, 0.75),
    latest,
    sufficient: rows.length >= MIN_SPENDING_REPORTS,
  };
}

/** Per-person budget from a total budget and group size. */
export function budgetPerPerson(total: number, people: number): number {
  if (!(total > 0) || !(people >= 1)) throw new Error('invalid budget');
  return Math.floor((total / people) * 100) / 100;
}
