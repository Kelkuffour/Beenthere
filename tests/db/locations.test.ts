import { afterAll, describe, expect, it } from 'vitest';
import { createLocation, checkDuplicates } from '@/server/services/locations';
import { locationCreateSchema } from '@/lib/validation/location';
import { admin, createUser, fakeUpload, locationInput, north, ACCRA_OSU, as } from './helpers';

const parse = (v: unknown) => locationCreateSchema.parse(v);

afterAll(async () => { await admin.end(); });

describe('community location creation', () => {
  it('creates a place with founding post, photos and founder attribution', async () => {
    const u = await createUser();
    const up = await fakeUpload(u.id);
    const r = await createLocation(u, parse(locationInput({ name: 'Bloom Garden Café', categorySlug: 'cafes', photos: [{ uploadId: up }], facilities: ['wifi', 'not_a_facility'] })));
    expect(r.status).toBe('created');
    if (r.status !== 'created') return;
    expect(r.slug).toMatch(/^bloom-garden-cafe-osu-[0-9a-f]{6}$/);
    const [loc] = await admin`select created_by, photo_count, post_count, cover_photo_id, name_normalized from locations where id = ${r.id}`;
    expect(loc).toMatchObject({ created_by: u.id, photo_count: 1, post_count: 1, cover_photo_id: up, name_normalized: 'bloom garden cafe' });
    const facilities = await admin`select facility from location_facilities where location_id = ${r.id}`;
    expect(facilities.map((f) => f.facility)).toEqual(['wifi']);
    const [upl] = await admin`select consumed_at from media_uploads where id = ${up}`;
    expect(upl!.consumed_at).not.toBeNull();
    const [visit] = await admin`select count(*)::int as n from visits where user_id = ${u.id} and location_id = ${r.id}`;
    expect(visit!.n).toBe(1);
  });

  it('blocks a confirmed duplicate and points to the existing profile', async () => {
    const u = await createUser();
    const first = await createLocation(u, parse(locationInput({ name: 'KFC Oxford Street', photos: [{ uploadId: await fakeUpload(u.id) }] })));
    expect(first.status).toBe('created');
    const v = await createUser();
    const second = await createLocation(v, parse(locationInput({ name: 'Kentucky Fried Chicken Osu', address: undefined, ...north(ACCRA_OSU, 50), photos: [{ uploadId: await fakeUpload(v.id) }] })));
    expect(second.status).toBe('duplicate');
    if (second.status === 'duplicate' && first.status === 'created') expect(second.match.slug).toBe(first.slug);
    const [s] = await admin`select verdict from location_submissions where user_id = ${v.id}`;
    expect(s!.verdict).toBe('blocked');
  });

  it('asks for confirmation for a likely match and allows a separate branch once dismissed', async () => {
    const u = await createUser();
    const existing = await checkDuplicates(u.id, { name: 'KFC Osu', categorySlug: 'restaurants', citySlug: 'accra', area: 'Osu', ...north(ACCRA_OSU, 1200) });
    expect(existing.verdict).toBe('likely');
    const up = await fakeUpload(u.id);
    const input = locationInput({ name: 'KFC Osu', address: 'Cantonments Road', ...north(ACCRA_OSU, 1200), photos: [{ uploadId: up }] });
    const r1 = await createLocation(u, parse(input));
    expect(r1.status).toBe('needs_confirmation');
    const ids = r1.status === 'needs_confirmation' ? r1.matches.map((m) => m.id) : [];
    const r2 = await createLocation(u, parse({ ...input, dismissedCandidateIds: ids }));
    expect(r2.status).toBe('created');
    const [s] = await admin`select verdict from location_submissions where user_id = ${u.id} and location_id is not null`;
    expect(s!.verdict).toBe('override_created');
  });

  it('serialises concurrent identical submissions: exactly one place is created', async () => {
    const users = await Promise.all(Array.from({ length: 8 }, () => createUser()));
    const spot = north(ACCRA_OSU, 5000);
    const results = await Promise.all(users.map(async (u) =>
      createLocation(u, parse(locationInput({ name: 'Concurrency Chop Bar', area: 'Labone', address: undefined, ...spot, photos: [{ uploadId: await fakeUpload(u.id) }] })))));
    const created = results.filter((r) => r.status === 'created');
    expect(created).toHaveLength(1);
    expect(results.filter((r) => r.status === 'duplicate')).toHaveLength(7);
    const [count] = await admin`select count(*)::int as n from locations where name = 'Concurrency Chop Bar'`;
    expect(count!.n).toBe(1);
  });

  it('the exclusion constraint rejects same-name places within ~45 m even if app checks are bypassed', async () => {
    const u = await createUser();
    const [area] = await admin`select id, city_id from areas where slug = 'osu'`;
    const insert = (lat: number, slug: string) => admin`
      insert into locations (slug, name, category_id, country_code, city_id, area_id, geog, created_by)
      values (${slug}, 'Raw Insert Spot', 1, 'GH', ${area!.city_id}, ${area!.id}, st_setsrid(st_makepoint(-0.2, ${lat}), 4326)::geography, ${u.id})`;
    await insert(5.6, 'raw-insert-a');
    await expect(insert(5.6002, 'raw-insert-b')).rejects.toMatchObject({ code: '23P01' });
    await insert(5.61, 'raw-insert-c'); // ~1.1 km away: allowed (branch)
  });

  it('rejects uploads that belong to someone else', async () => {
    const u = await createUser();
    const other = await createUser();
    const up = await fakeUpload(other.id);
    await expect(createLocation(u, parse(locationInput({ name: 'Stolen Upload Place', ...north(ACCRA_OSU, 8000), photos: [{ uploadId: up }] }))))
      .rejects.toMatchObject({ code: 'invalid' });
  });

  it('suspended users cannot create places (RLS)', async () => {
    const u = await createUser();
    await admin`insert into account_moderation (user_id, suspended_until, reason) values (${u.id}, now() + interval '1 day', 'test')`;
    await expect(createLocation(u, parse(locationInput({ name: 'Suspended Spot', ...north(ACCRA_OSU, 9000), photos: [{ uploadId: await fakeUpload(u.id) }] }))))
      .rejects.toBeTruthy();
  });

  it('members cannot update locations or forge stats directly', async () => {
    const u = await createUser();
    const r = await createLocation(u, parse(locationInput({ name: 'Founder Cannot Edit', ...north(ACCRA_OSU, 11000), photos: [{ uploadId: await fakeUpload(u.id) }] })));
    if (r.status !== 'created') throw new Error('setup');
    const updated = await as(u.id, (tx) => tx`update locations set rating_avg = 5, name = 'Hijacked' where id = ${r.id} returning id`).catch((e) => e);
    expect(updated.code ?? (Array.isArray(updated) && updated.length === 0 ? 'none' : 'updated')).toMatch(/42501|none/);
    const anon = await as(null, (tx) => tx`insert into locations (slug, name, category_id, country_code, city_id, area_id, geog) values ('x-anon', 'Anon', 1, 'GH', 1, 1, st_makepoint(0,0)::geography)`).catch((e) => e);
    expect(anon.code).toBe('42501');
  });
});
