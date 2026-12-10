import 'server-only';
import postgres from 'postgres';
import { env } from '../env';

/**
 * Data access with Supabase-equivalent security:
 *  - asAnon(fn)        → transaction as role `anon` (public reads; RLS applies)
 *  - asUser(uid, fn)   → transaction as role `authenticated` with JWT claims set,
 *                        so auth.uid() and every RLS policy behave exactly as on PostgREST
 *  - asService(fn)     → privileged connection role; ONLY for vetted server
 *                        operations (rate limits, cleanup, anonymous reports,
 *                        account deletion). Never with user-controlled SQL.
 */
export type Sql = postgres.TransactionSql<Record<string, never>>;

const globalForDb = globalThis as unknown as { __btSql?: postgres.Sql };

export function sql(): postgres.Sql {
  if (!globalForDb.__btSql) {
    const url = env().DATABASE_URL;
    globalForDb.__btSql = postgres(url, {
      max: Number(process.env.DB_POOL_MAX ?? 5),
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false, // required for the Supabase transaction pooler
      onnotice: () => {},
      types: { bigint: postgres.BigInt },
      transform: { undefined: null },
    });
  }
  return globalForDb.__btSql;
}

async function scoped<T>(role: 'anon' | 'authenticated', claims: Record<string, unknown>, fn: (tx: Sql) => Promise<T>): Promise<T> {
  return (await sql().begin(async (tx) => {
    await tx`select set_config('role', ${role}, true),
                    set_config('request.jwt.claims', ${JSON.stringify(claims)}, true),
                    set_config('search_path', 'public, extensions', true)`;
    return fn(tx as unknown as Sql);
  })) as T;
}

export function asAnon<T>(fn: (tx: Sql) => Promise<T>): Promise<T> {
  return scoped('anon', { role: 'anon' }, fn);
}

export function asUser<T>(userId: string, fn: (tx: Sql) => Promise<T>): Promise<T> {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error('invalid user id');
  return scoped('authenticated', { sub: userId, role: 'authenticated' }, fn);
}

/** Reads as the viewer when signed in, otherwise as anon. */
export function asViewer<T>(userId: string | null | undefined, fn: (tx: Sql) => Promise<T>): Promise<T> {
  return userId ? asUser(userId, fn) : asAnon(fn);
}

export async function asService<T>(fn: (tx: Sql) => Promise<T>): Promise<T> {
  return (await sql().begin(async (tx) => {
    await tx`select set_config('search_path', 'public, extensions', true)`;
    return fn(tx as unknown as Sql);
  })) as T;
}

/** Postgres error helpers. */
export function pgCode(err: unknown): string | undefined {
  return typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
}
