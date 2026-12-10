/**
 * Name normalisation and similarity for duplicate detection and search.
 * `normalizeName` mirrors the SQL function `bt_normalize_name` (see
 * supabase/migrations/20261210000100_foundation.sql).
 */

const AKAN_LETTERS: Record<string, string> = { ɛ: 'e', ɔ: 'o', ŋ: 'n', Ɛ: 'e', Ɔ: 'o', Ŋ: 'n' };

export function normalizeName(input: string | null | undefined): string {
  const raw = input ?? '';
  const latin = raw
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[ɛɔŋƐƆŊ]/g, (c) => AKAN_LETTERS[c] ?? c)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (latin) return latin;
  // Non-Latin scripts: keep the characters, collapse whitespace.
  return raw.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Words that describe a business type or legal form rather than identify it. */
const GENERIC_WORDS = new Set([
  'the', 'a', 'an', 'and', 'of',
  'ltd', 'limited', 'llc', 'inc', 'plc', 'co', 'company', 'enterprise', 'enterprises', 'gh', 'ghana',
  'branch', 'outlet', 'shop', 'store',
  'restaurant', 'restaurants', 'eatery', 'cafe', 'bar', 'lounge', 'pub', 'hotel', 'resort', 'gym',
]);

/** Common street words, so "Oxford Street" and "Oxford St" strip the same way. */
const STREET_WORDS = new Set(['street', 'st', 'road', 'rd', 'avenue', 'ave', 'lane', 'ln', 'close', 'junction', 'jxn', 'highway', 'hwy']);

export interface PlaceContext {
  city?: string | null;
  area?: string | null;
  address?: string | null;
}

export function tokens(s: string): string[] {
  return normalizeName(s).split(' ').filter(Boolean);
}

/**
 * The identifying part of a place name: generic words and the place's own
 * location words (city, area, address) removed. Falls back to the full
 * normalised name when nothing would remain.
 */
export function coreName(name: string, ctx: PlaceContext = {}): string {
  const full = tokens(name);
  const locationWords = new Set([
    ...tokens(ctx.city ?? ''),
    ...tokens(ctx.area ?? ''),
    ...tokens(ctx.address ?? '').filter((t) => !/^\d+$/.test(t)),
    ...STREET_WORDS,
  ]);
  const core = full.filter((t) => !GENERIC_WORDS.has(t) && !locationWords.has(t));
  if (core.length > 0) return core.join(' ');
  const withoutGeneric = full.filter((t) => !GENERIC_WORDS.has(t));
  return (withoutGeneric.length > 0 ? withoutGeneric : full).join(' ');
}

/** "kentucky fried chicken" → "kfc". Only for names of two or more words. */
export function acronym(core: string): string | null {
  const words = core.split(' ').filter(Boolean);
  if (words.length < 2) return null;
  return words.map((w) => w[0]).join('');
}

/** Trigram set exactly as pg_trgm builds it (each word padded "  word "). */
export function trigrams(s: string): Set<string> {
  const out = new Set<string>();
  for (const word of normalizeName(s).split(' ').filter(Boolean)) {
    const padded = `  ${word} `;
    for (let i = 0; i < padded.length - 2; i++) out.add(padded.slice(i, i + 3));
  }
  return out;
}

/** pg_trgm `similarity()`: |A ∩ B| / |A ∪ B|. */
export function trigramSimilarity(a: string, b: string): number {
  const ta = trigrams(a);
  const tb = trigrams(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / (ta.size + tb.size - shared);
}

export function slugify(input: string, maxLength = 60): string {
  const s = normalizeName(input).replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  return s.slice(0, maxLength).replace(/-+$/g, '') || 'place';
}
