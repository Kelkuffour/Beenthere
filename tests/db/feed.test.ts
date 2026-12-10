import { afterAll, describe, expect, it } from 'vitest';
import { createLocation } from '@/server/services/locations';
import { createReview } from '@/server/services/posts';
import { setHelpful, setFollowing } from '@/server/services/engagement';
import { feedPage } from '@/server/services/feed';
import { suggest } from '@/server/services/discovery';
import { locationCreateSchema } from '@/lib/validation/location';
import { admin, createUser, fakeUpload, locationInput, north, ACCRA_OSU } from './helpers';

const BASE = north(ACCRA_OSU, 80000);
const body = 'Friendly staff, a calm terrace and honest prices for the portion sizes here.';
afterAll(async () => { await admin.end(); });

describe('feed filters and search suggestions', () => {
  it('trending ranks recent helpful posts; following shows only followed authors; discover needs photos', async () => {
    const a = await createUser();
    const b = await createUser();
    const name = `Feedtest Garden ${Date.now().toString(36)}`;
    const r = await createLocation(a, locationCreateSchema.parse(locationInput({ name, area: 'Kokrobite', address: undefined, ...BASE, photos: [{ uploadId: await fakeUpload(a.id) }] })));
    if (r.status !== 'created') throw new Error(r.status);
    const { postId: plain } = await createReview(b, { locationId: r.id, rating: 4, body, visitDate: '2026-02-01' });

    const voters = await Promise.all([createUser(), createUser(), createUser()]);
    for (const v of voters) await setHelpful(v, { postId: plain }, true);
    const trending = await feedPage(null, 'trending', null);
    const top = trending.items.findIndex((p) => p.id === plain);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(trending.items.slice(0, top).every((p) => p.helpfulCount >= 3)).toBe(true);

    // An old post does not trend, however helpful.
    await admin`update posts set created_at = now() - interval '30 days' where id = ${plain}`;
    expect((await feedPage(null, 'trending', null)).items.some((p) => p.id === plain)).toBe(false);
    expect((await feedPage(null, 'recent', null)).items.length).toBeGreaterThan(0);

    // Discover only shows posts with photographs; the photo-less review is excluded.
    const discover = await feedPage(null, 'discover', null);
    expect(discover.items.every((p) => p.photos.length > 0)).toBe(true);

    const reader = await createUser();
    expect((await feedPage(null, 'following', null)).items).toHaveLength(0);
    expect((await feedPage(reader.id, 'following', null)).items).toHaveLength(0);
    await setFollowing(reader, b.username, true);
    const following = await feedPage(reader.id, 'following', null);
    expect(following.items.map((p) => p.id)).toContain(plain);
    expect(following.items.every((p) => p.author.username === b.username)).toBe(true);

    const s = await suggest(null, name.slice(0, 14));
    expect(s.places.map((p) => p.slug)).toContain(r.slug);
    expect((await suggest(null, 'k')).places).toHaveLength(0);
  });
});
