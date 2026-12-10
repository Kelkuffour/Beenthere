import 'server-only';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { publicEnv } from '@/lib/public-env';
import { env } from '../env';

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

/**
 * Verifies a Supabase access token's signature, expiry and audience locally.
 * Returns the trusted user id (sub) or null. Uses the legacy HS256 secret when
 * configured, otherwise the project's JWKS (asymmetric signing keys).
 */
export async function verifyAccessToken(token: string): Promise<{ userId: string; payload: JWTPayload } | null> {
  try {
    const secret = env().SUPABASE_JWT_SECRET;
    const options = { audience: 'authenticated', algorithms: secret ? ['HS256'] : ['ES256', 'RS256'] };
    let payload: JWTPayload;
    if (secret) {
      ({ payload } = await jwtVerify(token, new TextEncoder().encode(secret), options));
    } else {
      if (!publicEnv.supabaseUrl) return null;
      jwks ??= createRemoteJWKSet(new URL(`${publicEnv.supabaseUrl}/auth/v1/.well-known/jwks.json`));
      ({ payload } = await jwtVerify(token, jwks, options));
    }
    if (typeof payload.sub !== 'string' || !/^[0-9a-f-]{36}$/i.test(payload.sub)) return null;
    if (payload.role !== 'authenticated') return null;
    return { userId: payload.sub, payload };
  } catch {
    return null;
  }
}
