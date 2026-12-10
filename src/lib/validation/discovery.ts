import { z } from 'zod';
import { slug } from './common';

const num = (s: z.ZodNumber) => z.preprocess((v) => (v === '' || v === undefined ? undefined : Number(v)), s.optional().catch(undefined));
const text = (max: number) => z.preprocess((v) => (typeof v === 'string' ? v.trim().slice(0, max) || undefined : undefined), z.string().optional());

export const SEARCH_SORTS = ['relevance', 'rating', 'recent', 'reviews', 'visited', 'distance'] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export const searchParamsSchema = z.object({
  q: text(100),
  city: slug.optional().catch(undefined),
  area: text(80),
  category: slug.optional().catch(undefined),
  minRating: num(z.number().min(1).max(5)),
  maxPerPerson: num(z.number().positive().max(1_000_000)),
  near: z.string().regex(/^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/).optional().catch(undefined),
  radiusKm: num(z.number().min(0.2).max(50)),
  sort: z.enum(SEARCH_SORTS).default('relevance').catch('relevance'),
  cursor: z.string().max(200).optional().catch(undefined),
});
export type SearchParams = z.output<typeof searchParamsSchema>;

export const budgetParamsSchema = z.object({
  budget: num(z.number().positive().max(1_000_000)),
  people: num(z.number().int().min(1).max(50)),
  city: slug.optional().catch(undefined),
  category: slug.optional().catch(undefined),
});

export function firstParam(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export function flattenParams(sp: Record<string, string | string[] | undefined>): Record<string, string | undefined> {
  return Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, firstParam(v)]));
}
