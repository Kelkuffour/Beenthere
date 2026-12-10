#!/usr/bin/env node
// Applies supabase/migrations/*.sql in order, recording each in
// public.bt_schema_migrations. For hosted Supabase prefer `supabase db push`;
// this runner exists for CI, tests and plain-Postgres development.
//   DATABASE_URL=postgres://... node scripts/migrate.mjs [--shim] [--reset]
// --shim   apply scripts/sql/local-supabase-shim.sql first (LOCAL ONLY)
// --reset  drop and recreate the public schema first (LOCAL ONLY)
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is required'); process.exit(1); }
const args = new Set(process.argv.slice(2));
const isLocal = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url) || url.includes('host=/');
if ((args.has('--shim') || args.has('--reset')) && !isLocal) {
  console.error('--shim/--reset are only allowed against a local database'); process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  if (args.has('--reset')) {
    await sql.unsafe(`drop schema if exists public cascade; create schema public;
      drop schema if exists auth cascade; drop schema if exists extensions cascade;`);
  }
  if (args.has('--shim')) {
    await sql.unsafe(readFileSync(join(root, 'scripts/sql/local-supabase-shim.sql'), 'utf8'));
  }
  await sql`create table if not exists public.bt_schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  await sql`revoke all on public.bt_schema_migrations from public`;
  const done = new Set((await sql`select name from public.bt_schema_migrations`).map((r) => r.name));
  const dir = join(root, 'supabase/migrations');
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue;
    process.stdout.write(`applying ${file} … `);
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(join(dir, file), 'utf8'));
      await tx`insert into public.bt_schema_migrations (name) values (${file})`;
    });
    console.log('ok');
  }
  console.log('migrations up to date');
} catch (err) {
  console.error('\nmigration failed:', err.message, err.where ?? '');
  process.exitCode = 1;
} finally {
  await sql.end();
}
