import { SignJWT } from 'jose';
import postgres from 'postgres';
import type { BrowserContext } from '@playwright/test';

export const E2E_JWT_SECRET = process.env.SUPABASE_JWT_SECRET ?? 'e2e-test-secret-e2e-test-secret-e2e-test-secret';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';

export const db = () => postgres(process.env.DATABASE_URL!, { max: 1, prepare: false, connection: { search_path: 'public, extensions' } });

export async function userId(username: string): Promise<string> {
  const sql = db();
  try {
    const [r] = await sql<{ id: string }[]>`select id from profiles where username = ${username}`;
    if (!r) throw new Error(`no user ${username} — did the dev seed run?`);
    return r.id;
  } finally { await sql.end(); }
}

/**
 * Signs in by writing the same session cookie @supabase/ssr would write after a
 * real sign-in, with an access token signed by the test JWT secret. The server
 * verifies it exactly as it verifies production tokens.
 */
export async function signIn(context: BrowserContext, username: string) {
  const id = await userId(username);
  const now = Math.floor(Date.now() / 1000);
  const accessToken = await new SignJWT({ role: 'authenticated', aud: 'authenticated', email: `${username}@example.invalid` })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setSubject(id).setIssuedAt(now).setExpirationTime(now + 3600)
    .sign(new TextEncoder().encode(E2E_JWT_SECRET));
  const session = {
    access_token: accessToken, refresh_token: 'e2e-refresh', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600,
    user: { id, aud: 'authenticated', role: 'authenticated', email: `${username}@example.invalid`, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  };
  const name = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
  const value = 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url');
  await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/', httpOnly: false, sameSite: 'Lax' }]);
  return id;
}

/** A small real JPEG with fake GPS-free content, for upload tests. */
export async function jpeg(label: string): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#3f6b5c"/><text x="60" y="480" font-size="80" fill="#fff" font-family="sans-serif">E2E ${label}</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 80 }).toBuffer();
}
