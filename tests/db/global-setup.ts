import { execFileSync } from 'node:child_process';

/** Recreates the test database schema from migrations (with the local Supabase shim). */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://beenthere:beenthere@localhost:5432/beenthere_test';
  if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error('DB tests only run against a local database');
  execFileSync('node', ['scripts/migrate.mjs', '--reset', '--shim'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'inherit' });
}
