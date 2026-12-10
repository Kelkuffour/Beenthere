import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

/**
 * Runs before every page request:
 *  1. refreshes the Supabase session cookie when the access token has expired;
 *  2. sets a per-request nonce-based Content-Security-Policy.
 * Identity is NOT decided here — server code verifies the JWT itself.
 */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const media = process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? '';
  const mediaOrigin = /^https?:\/\//.test(media) ? new URL(media).origin : '';
  const tileHosts = 'https://*.basemaps.cartocdn.com https://*.tile.openstreetmap.org https://tile.openstreetmap.org';
  const csp = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? ` 'unsafe-eval'` : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' blob: data: ${mediaOrigin} ${tileHosts} ${process.env.NEXT_PUBLIC_CSP_IMG_EXTRA ?? ''}`.trim(),
    `font-src 'self'`,
    `connect-src 'self' ${supabaseUrl} ${supabaseUrl.replace(/^http/, 'ws')}`.trim(),
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    ...((process.env.NEXT_PUBLIC_SITE_URL ?? '').startsWith('https://') ? ['upgrade-insecure-requests'] : []),
  ].join('; ');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const hasSession = request.cookies.getAll().some((c) => c.name.startsWith('sb-'));
  if (hasSession && supabaseUrl && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    const supabase = createServerClient(supabaseUrl, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request: { headers: requestHeaders } });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    });
    // Refreshes an expired access token using the refresh token (no network call otherwise).
    await supabase.auth.getSession().catch(() => null);
  }

  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    { source: '/((?!_next/static|_next/image|media/|favicon.ico|icon|robots.txt|sitemap.xml|api/).*)', missing: [{ type: 'header', key: 'next-router-prefetch' }] },
  ],
};
