import { randomUUID } from 'node:crypto';
import postgres from 'postgres';

export const admin = postgres(process.env.DATABASE_URL!, { max: 4, onnotice: () => {}, transform: { undefined: null } });

let n = 0;
export async function createUser(username?: string): Promise<{ id: string; username: string }> {
  const id = randomUUID();
  const name = username ?? `tester_${Date.now().toString(36)}${n++}`;
  await admin`insert into auth.users (id, email, raw_user_meta_data) values (${id}, ${`${name}@example.test`}, ${admin.json({ username: name })})`;
  return { id, username: name };
}

export async function makeModerator(userId: string, role: 'moderator' | 'admin' = 'moderator') {
  await admin`insert into user_roles (user_id, role) values (${userId}, ${role}) on conflict (user_id) do update set role = excluded.role`;
}

/** A processed upload row, as the server pipeline would create it. */
export async function fakeUpload(userId: string): Promise<string> {
  const id = randomUUID();
  await admin`insert into media_uploads (id, user_id, storage_key, width, height, dominant_color, bytes)
              values (${id}, ${userId}, ${`photos/${id}`}, 1200, 800, '#a08060', 120000)`;
  return id;
}

/** Run SQL as a Supabase role exactly like the app does. */
export async function as<T>(userId: string | null, fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  return (await admin.begin(async (tx) => {
    await tx`select set_config('role', ${userId ? 'authenticated' : 'anon'}, true),
                    set_config('request.jwt.claims', ${JSON.stringify(userId ? { sub: userId, role: 'authenticated' } : { role: 'anon' })}, true),
                    set_config('search_path', 'public, extensions', true)`;
    return fn(tx);
  })) as T;
}

export const ACCRA_OSU = { lat: 5.556, lng: -0.183 };
export const north = (p: { lat: number; lng: number }, m: number) => ({ lat: p.lat + m / 111_320, lng: p.lng });

export function locationInput(over: Record<string, unknown> & { photos: { uploadId: string; category?: string }[] }) {
  return {
    name: 'KFC Oxford Street',
    categorySlug: 'restaurants',
    citySlug: 'accra',
    area: 'Osu',
    address: 'Oxford Street',
    ...ACCRA_OSU,
    facilities: [],
    dismissedCandidateIds: [],
    rightsConfirmed: true as const,
    requestReview: false,
    ...over,
    photos: over.photos.map((p) => ({ category: 'exterior', ...p })),
  };
}
