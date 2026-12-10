import 'server-only';
import { publicEnv } from '@/lib/public-env';

/**
 * CSRF defence for route handlers that change state: the request must come from
 * our own origin (Server Actions get the equivalent check from Next.js).
 */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (!origin) return req.headers.get('sec-fetch-site') === 'same-origin';
  try {
    const o = new URL(origin);
    return o.host === host || o.origin === publicEnv.siteUrl;
  } catch {
    return false;
  }
}
