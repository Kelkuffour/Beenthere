#!/usr/bin/env node
/**
 * End-to-end run against a local Postgres (see scripts/local-db.sh):
 *   1. reset an isolated e2e database, apply migrations + local auth shim
 *   2. load the labelled dev seed
 *   3. production build with test-only auth settings
 *   4. Playwright (starts `next start`)
 * Auth uses a test-only HS256 secret: sessions are minted by tests/e2e/helpers.ts
 * and verified by the app exactly like real Supabase tokens.
 */
import { execSync } from 'node:child_process';

const base = process.env.E2E_DATABASE_URL ?? 'postgres://beenthere:beenthere@localhost:5432/beenthere_e2e';
if (!/@(localhost|127\.0\.0\.1)/.test(base)) { console.error('E2E must use a local database'); process.exit(1); }

const env = {
  ...process.env,
  DATABASE_URL: base,
  NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3100',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'e2e-anon-key',
  SUPABASE_JWT_SECRET: process.env.SUPABASE_JWT_SECRET ?? 'e2e-test-secret-e2e-test-secret-e2e-test-secret',
  STORAGE_DRIVER: 'local',
  ALLOW_LOCAL_STORAGE_IN_PRODUCTION: '1',
  NEXT_PUBLIC_MAP_TILE_URL: 'data:,',
};
const run = (cmd) => execSync(cmd, { stdio: 'inherit', env });

const admin = base.replace(/\/[^/]+$/, '/postgres');
const dbName = base.split('/').pop();
execSync(`psql "${admin}" -tc "select 1 from pg_database where datname = '${dbName}'" | grep -q 1 || psql "${admin}" -c "create database ${dbName}"`, { stdio: 'inherit', shell: '/bin/bash' });
run('node scripts/migrate.mjs --reset --shim');
run('node scripts/seed-dev.mjs');
if (!process.argv.includes('--no-build')) run('npx next build');
run(`npx playwright test --trace off ${process.argv.filter((a) => !a.startsWith('--no-build')).slice(2).join(' ')}`);
