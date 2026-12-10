import 'server-only';
import { createHash } from 'node:crypto';
import { headers } from 'next/headers';
import { asService } from './db/client';
import { AppError } from './errors';

export const LIMITS = {
  createLocation: { limit: 10, window: 86_400 },
  checkDuplicates: { limit: 120, window: 3_600 },
  post: { limit: 30, window: 86_400 },
  review: { limit: 12, window: 86_400 },
  upload: { limit: 60, window: 86_400 },
  vote: { limit: 300, window: 3_600 },
  report: { limit: 20, window: 86_400 },
  anonReport: { limit: 5, window: 86_400 },
  suggestEdit: { limit: 20, window: 86_400 },
  social: { limit: 200, window: 3_600 },
  collection: { limit: 50, window: 86_400 },
  export: { limit: 5, window: 86_400 },
  appeal: { limit: 5, window: 86_400 },
  read: { limit: 900, window: 3_600 },
  auth: { limit: 20, window: 3_600 },
} as const;

export type LimitName = keyof typeof LIMITS;

/** Throws AppError('rate_limited') when the fixed-window budget is exhausted. */
export async function enforceRateLimit(name: LimitName, subject: string, override?: { limit: number; window: number }): Promise<void> {
  const { limit, window } = override ?? LIMITS[name];
  const ok = await asService(async (tx) => {
    const [row] = await tx<{ ok: boolean }[]>`select public.bt_hit_rate_limit(${`${name}:${subject}`}, ${limit}, ${window}) as ok`;
    return row?.ok ?? false;
  });
  if (!ok) throw new AppError('rate_limited', 'You’re doing that a lot. Please take a break and try again later.');
}

/**
 * Best-effort client identifier for rate limiting (Vercel sets x-forwarded-for).
 * The IP is hashed with a server secret so raw addresses are never stored.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const ip = (h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown').slice(0, 64);
  const salt = process.env.RATE_LIMIT_SALT ?? process.env.SUPABASE_JWT_SECRET ?? 'beenthere-dev';
  return 'ip_' + createHash('sha256').update(`${salt}:${ip}`).digest('base64url').slice(0, 22);
}
