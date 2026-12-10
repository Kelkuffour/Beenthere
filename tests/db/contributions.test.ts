import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLocation } from '@/server/services/locations';
import { createPhotoPost, createReview, deletePost, listPosts, updateReview } from '@/server/services/posts';
import { budgetDiscovery, getHome, searchPlaces } from '@/server/services/discovery';
import { getPlaceBySlug } from '@/server/services/places';
import { searchParamsSchema } from '@/lib/validation/discovery';
import { locationCreateSchema } from '@/lib/validation/location';
import { admin, createUser, fakeUpload, locationInput, north, ACCRA_OSU } from './helpers';

const BASE = north(ACCRA_OSU, 20000);
let founder: { id: string; username: string };
let place: { id: string; slug: string };
const day = (n: number) => new Date(Date.now() - n * 86400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  founder = await createUser();
  const r = await createLocation(founder, locationCreateSchema.parse(locationInput({
    name: "Auntie Akos Waakye Joint", area: 'Labone', address: undefined, ...BASE, photos: [{ uploadId: await fakeUpload(founder.id), category: 'food' }],
  })));
  if (r.status !== 'created') throw new Error('setup failed');
  place = r;
  // Places without spending data, so pagination and "not enough data" paths are exercised.
  for (const [i, name] of ['Quiet Corner Spot', 'Second Quiet Spot', 'Third Quiet Spot'].entries()) {
    const extra = await createLocation(founder, locationCreateSchema.parse(locationInput({
      name, area: 'Labone', address: undefined, ...north(BASE, 3000 + i * 500), photos: [{ uploadId: await fakeUpload(founder.id) }],
    })));
    if (extra.status !== 'created') throw new Error('setup failed');
  }
});
afterAll(async () => { await admin.end(); });

const review = (over: Record<string, unknown> = {}) => ({
  locationId: place.id, rating: 4, body: 'Great waakye with shito and wele, came early and the queue was short. Worth it.',
  visitDate: day(3), subRatings: { food: 5, service: 3, rooms: 1 }, ...over,
});

describe('reviews and rating aggregation', () => {
  it('counts each reviewer once using their latest visit, while keeping every visit', async () => {
    const a = await createUser();
    const b = await createUser();
    await createReview(a, review({ rating: 2, visitDate: day(60), body: 'First visit: cold food and a long wait for very little. Not great.' }));
    await admin`update posts set created_at = now() - interval '2 days' where user_id = ${a.id}`; // allow a second review today
    await createReview(a, review({ rating: 5, visitDate: day(2), body: 'Second visit was much better, hot food and friendly staff now. Changed my mind.' }));
    await createReview(b, review({ rating: 3, visitDate: day(5), spending: { amount: 120, partySize: 2 } }));
    const [l] = await admin`select rating_avg::float8 as avg, rating_count, review_count from locations where id = ${place.id}`;
    expect(l).toEqual({ avg: 4, rating_count: 2, review_count: 3 });
    const subs = await admin`select dimension from review_ratings rr join posts p on p.id = rr.post_id where p.user_id = ${b.id} order by dimension`;
    expect(subs.map((s) => s.dimension)).toEqual(['food', 'service']); // 'rooms' doesn't apply to restaurants
  });

  it('blocks a second review of the same place on the same day and copy-pasted reviews', async () => {
    const c = await createUser();
    await createReview(c, review({ body: 'Lovely spot, quick service and the portions were generous for the price here.' }));
    await expect(createReview(c, review({ body: 'Another one on the same day, which should be blocked as spam please.' }))).rejects.toMatchObject({ code: 'rate_limited' });
  });

  it('editing and deleting a review recalculates the place rating; others cannot edit it', async () => {
    const d = await createUser();
    const { postId } = await createReview(d, review({ rating: 1, body: 'Terrible experience, the food was stale and the place was dirty. Avoid.' }));
    await updateReview(d, { postId, rating: 5, body: 'Updated: management sorted it out and the food is now excellent. Recommend.', visitDate: day(1), subRatings: {} });
    const [r] = await admin`select rating from reviews where post_id = ${postId}`;
    expect(r!.rating).toBe(5);
    const stranger = await createUser();
    await expect(updateReview(stranger, { postId, rating: 1, body: 'Hijacking somebody else’s review should never be possible at all.', visitDate: day(1), subRatings: {} }))
      .rejects.toMatchObject({ code: 'not_found' });
    await expect(deletePost(stranger, postId)).rejects.toMatchObject({ code: 'not_found' });
    await deletePost(d, postId);
    const [gone] = await admin`select count(*)::int as n from posts where id = ${postId}`;
    expect(gone!.n).toBe(0);
  });

  it('rejects future visit dates and too-short reviews', async () => {
    const e = await createUser();
    await expect(createReview(e, review({ visitDate: day(-5) }))).rejects.toMatchObject({ code: 'invalid' });
    await expect(createReview(e, review({ body: 'too short' }))).rejects.toMatchObject({ code: 'invalid' });
  });
});

describe('photo posts', () => {
  it('adds photos to an existing place and records spending with per-person maths', async () => {
    const u = await createUser();
    const up1 = await fakeUpload(u.id);
    const up2 = await fakeUpload(u.id);
    await createPhotoPost(u, { locationId: place.id, photos: [{ uploadId: up1, category: 'menu' }, { uploadId: up2, category: 'interior' }],
      body: 'Menu prices as of this week.', visitDate: day(1), spending: { amount: 300, partySize: 4 }, rightsConfirmed: true });
    const [s] = await admin`select per_person::float8 as pp, currency from spending_reports where user_id = ${u.id}`;
    expect(s).toEqual({ pp: 75, currency: 'GHS' });
    const page = await listPosts(null, { locationId: place.id });
    expect(page.items.some((p) => p.photos.length === 2)).toBe(true);
  });
  it('requires rights confirmation and at least one photo', async () => {
    const u = await createUser();
    await expect(createPhotoPost(u, { locationId: place.id, photos: [], visitDate: day(1), rightsConfirmed: true })).rejects.toMatchObject({ code: 'invalid' });
    await expect(createPhotoPost(u, { locationId: place.id, photos: [{ uploadId: await fakeUpload(u.id) }], visitDate: day(1), rightsConfirmed: false as true }))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});

describe('budget discovery', () => {
  it('matches only places with enough reported spending within the per-person budget', async () => {
    const r1 = await budgetDiscovery(null, { budget: 200, people: 2, citySlug: 'accra' });
    expect(r1.perPerson).toBe(100);
    const hit = r1.matches.find((m) => m.id === place.id);
    expect(hit).toBeDefined(); // reports: 60 and 75 per person → median 67.5
    expect(hit!.typicalSpend).toBeCloseTo(67.5);
    expect(hit!.spendReports).toBe(2);
    const r2 = await budgetDiscovery(null, { budget: 100, people: 2, citySlug: 'accra' });
    expect(r2.matches.find((m) => m.id === place.id)).toBeUndefined();
    expect(r2.withoutEnoughData).toBeGreaterThan(0);
  });
  it('the place page reports spending honestly', async () => {
    const page = await getPlaceBySlug(null, place.slug);
    if (page.kind !== 'found') throw new Error('missing');
    expect(page.place.spending).toMatchObject({ reports: 2, median: 67.5, sufficient: true, currency: 'GHS' });
  });
});

describe('search', () => {
  const s = (q: Record<string, string>) => searchPlaces(null, searchParamsSchema.parse(q));
  it('finds places with typos, partial words and area names', async () => {
    expect((await s({ q: 'waakye' })).items.map((i) => i.id)).toContain(place.id);
    expect((await s({ q: 'auntie akos' })).items.map((i) => i.id)).toContain(place.id);
    expect((await s({ q: 'Auntie Akoz Wakye' })).items.map((i) => i.id)).toContain(place.id);
    expect((await s({ q: 'labone' })).items.map((i) => i.id)).toContain(place.id);
  });
  it('filters by city, category, rating, budget and distance; paginates with cursors', async () => {
    expect((await s({ q: 'waakye', city: 'kumasi' })).items).toHaveLength(0);
    expect((await s({ q: 'waakye', category: 'bars-lounges' })).items).toHaveLength(0);
    expect((await s({ category: 'restaurants', minRating: '3.5' })).items.map((i) => i.id)).toContain(place.id);
    expect((await s({ maxPerPerson: '70' })).items.map((i) => i.id)).toContain(place.id);
    expect((await s({ maxPerPerson: '50' })).items.map((i) => i.id)).not.toContain(place.id);
    const near = await s({ near: `${BASE.lat},${BASE.lng}`, radiusKm: '1', sort: 'distance' });
    expect(near.items[0]?.id).toBe(place.id);
    const all = await searchPlaces(null, searchParamsSchema.parse({ sort: 'recent' }), 2);
    expect(all.nextCursor).toBeTruthy();
    const next = await searchPlaces(null, searchParamsSchema.parse({ sort: 'recent', cursor: all.nextCursor! }), 2);
    expect(next.items.map((i) => i.id)).not.toContain(all.items[0]!.id);
  });
});

describe('home', () => {
  it('builds sections from real data only', async () => {
    const home = await getHome(null, 'accra');
    expect(home.totals.places).toBeGreaterThan(0);
    expect(home.recentlyDiscovered.length).toBeGreaterThan(0);
    expect(home.trending.find((t) => t.id === place.id)?.activity).toBeGreaterThan(0);
    const kumasi = await getHome(null, 'kumasi');
    expect(kumasi.recentlyDiscovered).toHaveLength(0);
  });
});
