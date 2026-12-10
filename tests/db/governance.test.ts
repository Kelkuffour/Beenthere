import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLocation } from '@/server/services/locations';
import { createReview } from '@/server/services/posts';
import { setHelpful, setSaved, createCollection, setCollectionItem, getCollection, setFollowing } from '@/server/services/engagement';
import { createReport, moderate, suggestEdit, createAppeal } from '@/server/services/governance';
import { deleteAccount, exportAccountData } from '@/server/services/account';
import { getPlaceBySlug } from '@/server/services/places';
import { locationCreateSchema } from '@/lib/validation/location';
import { admin, as, createUser, fakeUpload, locationInput, makeModerator, north, ACCRA_OSU } from './helpers';

const BASE = north(ACCRA_OSU, 40000);
const mk = async (u: { id: string }, name: string, offsetM: number, over: Record<string, unknown> = {}) => {
  const r = await createLocation(u, locationCreateSchema.parse(locationInput({ name, area: 'Teshie', address: undefined, ...north(BASE, offsetM), photos: [{ uploadId: await fakeUpload(u.id) }], ...over })));
  if (r.status !== 'created') throw new Error(`setup: ${r.status}`);
  return r;
};
const body = 'Nice and calm by the water, good grilled tilapia and banku, staff were kind.';
let mod: { id: string; username: string };
afterAll(async () => { await admin.end(); });
beforeAll(async () => { mod = await createUser(); await makeModerator(mod.id); });

describe('helpful votes', () => {
  it('one vote per person, never on your own post', async () => {
    const author = await createUser();
    const p = await mk(author, 'Vote Test Spot', 0);
    const { postId } = await createReview(author, { locationId: p.id, rating: 4, body, visitDate: '2026-01-10' });
    await expect(setHelpful(author, { postId }, true)).rejects.toMatchObject({ code: 'forbidden' });
    const voter = await createUser();
    await setHelpful(voter, { postId }, true);
    const again = await setHelpful(voter, { postId }, true);
    expect(again.count).toBe(1);
    const raw = await as(voter.id, (tx) => tx`insert into helpful_votes (user_id, post_id) values (${voter.id}, ${postId})`).catch((e) => e);
    expect(raw.code).toBe('23505');
    expect((await setHelpful(voter, { postId }, false)).count).toBe(0);
  });
});

describe('collections & privacy', () => {
  it('private collections are invisible to others; public ones are shareable without auth', async () => {
    const u = await createUser();
    const p = await mk(u, 'Collection Beach Bar', 300);
    const priv = await createCollection(u, { title: 'Date spots', isPublic: false }, p.id);
    const pub = await createCollection(u, { title: 'Weekend destinations', isPublic: true }, p.id);
    expect(await getCollection(null, priv.id)).toBeNull();
    expect(await getCollection((await createUser()).id, priv.id)).toBeNull();
    expect((await getCollection(u.id, priv.id))?.items).toHaveLength(1);
    expect((await getCollection(null, pub.id))?.items).toHaveLength(1);
    const other = await createUser();
    await expect(setCollectionItem(other, pub.id, p.id, false)).rejects.toMatchObject({ code: 'not_found' });
  });
  it('saved places and visit history respect privacy settings', async () => {
    const u = await createUser();
    const p = await mk(u, 'Privacy Test Lounge', 600);
    await setSaved(u, p.id, true);
    expect((await as(null, (tx) => tx`select 1 from saved_places where user_id = ${u.id}`)).length).toBe(0); // saved_public defaults false
    await admin`update profiles set visits_public = false where id = ${u.id}`;
    expect((await as(null, (tx) => tx`select 1 from visits where user_id = ${u.id}`)).length).toBe(0);
    expect((await as(u.id, (tx) => tx`select 1 from visits where user_id = ${u.id}`)).length).toBe(1);
  });
  it('profiles never expose emails; members cannot grant themselves roles', async () => {
    const u = await createUser();
    const cols = await as(null, (tx) => tx`select * from profiles where id = ${u.id}`);
    expect(Object.keys(cols[0]!)).not.toContain('email');
    expect((await as(null, (tx) => tx`select * from auth.users`).catch((e) => e)).code).toBe('42501');
    const r = await as(u.id, (tx) => tx`insert into user_roles (user_id, role) values (${u.id}, 'admin')`).catch((e) => e);
    expect(r.code).toBe('42501');
    await expect(as(u.id, (tx) => tx`select public.bt_set_role(${u.id}, 'admin')`)).rejects.toMatchObject({ code: '42501' });
    await expect(setFollowing(u, u.username, true)).rejects.toMatchObject({ code: 'invalid' });
  });
});

describe('reporting, edits, moderation and appeals', () => {
  it('reports, moderator removal with audit trail, and appeal by the affected user', async () => {
    const author = await createUser();
    const p = await mk(author, 'Moderation Chop Bar', 900);
    const { postId } = await createReview(author, { locationId: p.id, rating: 1, body: 'Visit my shop instead!!! Best prices in town, call me now for deals.', visitDate: '2026-02-01' });
    const reporter = await createUser();
    const rep = await createReport(reporter, { targetType: 'post', targetId: postId, reason: 'promotional' }, '1.1.1.1');
    await expect(createReport(reporter, { targetType: 'post', targetId: postId, reason: 'spam' }, '1.1.1.1')).rejects.toMatchObject({ code: 'conflict' });
    // Anonymous privacy reports need an email and details
    await expect(createReport(null, { targetType: 'post', targetId: postId, reason: 'privacy', details: 'This shows my face.' }, '2.2.2.2')).rejects.toMatchObject({ code: 'invalid' });
    await createReport(null, { targetType: 'post', targetId: postId, reason: 'privacy', details: 'This shows my face clearly.', contactEmail: 'me@example.test' }, '2.2.2.2');
    // Ordinary users cannot moderate
    await expect(moderate(reporter.id, { fn: 'moderate', targetType: 'post', targetId: postId, action: 'remove', reason: 'spam' })).rejects.toMatchObject({ code: '42501' });
    await moderate(mod.id, { fn: 'moderate', targetType: 'post', targetId: postId, action: 'remove', reason: 'Promotional spam', reportId: rep.id });
    const [post] = await admin`select status from posts where id = ${postId}`;
    expect(post!.status).toBe('removed');
    const [audit] = await admin`select action, affected_user_id from moderation_actions where target_id = ${postId}`;
    expect(audit).toMatchObject({ action: 'content.remove', affected_user_id: author.id });
    // Removed posts disappear for the public
    expect((await as(null, (tx) => tx`select 1 from posts where id = ${postId}`)).length).toBe(0);
    const [action] = await admin`select id from moderation_actions where target_id = ${postId}`;
    await expect(createAppeal(reporter, { moderationActionId: Number(action!.id), message: 'I want to appeal something that is not about me at all.' })).rejects.toMatchObject({ code: 'forbidden' });
    await createAppeal(author, { moderationActionId: Number(action!.id), message: 'This was an honest review of my experience, please look again.' });
    await expect(as(null, (tx) => tx`update moderation_actions set reason = 'x'`)).rejects.toMatchObject({ code: '42501' });
  });

  it('suggested edits are applied only after moderator approval; renames keep the old name as an alias', async () => {
    const u = await createUser();
    const p = await mk(u, 'Edit Me Grill', 1200);
    const editor = await createUser();
    await expect(suggestEdit(editor, { locationId: p.id })).rejects.toMatchObject({ code: 'invalid' });
    const { id } = await suggestEdit(editor, { locationId: p.id, name: 'Edit Me Grill House', phone: '+233 20 000 0000', note: 'New signage' });
    expect((await admin`select name from locations where id = ${p.id}`)[0]!.name).toBe('Edit Me Grill');
    await moderate(mod.id, { fn: 'reviewEdit', editId: id, approve: true, note: 'Checked signage photo' });
    const [l] = await admin`select name, phone from locations where id = ${p.id}`;
    expect(l).toEqual({ name: 'Edit Me Grill House', phone: '+233 20 000 0000' });
    expect((await admin`select alias from location_aliases where location_id = ${p.id}`).map((a) => a.alias)).toContain('Edit Me Grill');
  });

  it('merging preserves photos, reviews, spending, saves, collection items and founder credit', async () => {
    const early = await createUser();
    const late = await createUser();
    const source = await mk(early, 'Sunset Point Bar', 2000, { categorySlug: 'bars-lounges' });
    const target = await mk(late, 'Sunset Pt Lounge', 2600, { categorySlug: 'bars-lounges' });
    const fan = await createUser();
    await createReview(fan, { locationId: source.id, rating: 5, body, visitDate: '2026-03-01', spending: { amount: 100, partySize: 1 } });
    await setSaved(fan, source.id, true);
    await setSaved(fan, target.id, true);
    const col = await createCollection(fan, { title: 'Sunsets', isPublic: true }, source.id);
    await setCollectionItem(fan, col.id, target.id, true);
    await expect(moderate(fan.id, { fn: 'merge', sourceId: source.id, targetId: target.id, reason: 'dupe' })).rejects.toBeTruthy();
    await moderate(mod.id, { fn: 'merge', sourceId: source.id, targetId: target.id, reason: 'Same bar, two names' });
    const [t] = await admin`select created_by, photo_count, review_count, save_count from locations where id = ${target.id}`;
    expect(t).toEqual({ created_by: early.id, photo_count: 2, review_count: 1, save_count: 1 });
    expect((await admin`select count(*)::int as n from collection_items where collection_id = ${col.id}`)[0]!.n).toBe(1);
    expect((await admin`select count(*)::int as n from spending_reports where location_id = ${target.id}`)[0]!.n).toBe(1);
    const redirect = await getPlaceBySlug(null, source.slug);
    expect(redirect).toEqual({ kind: 'redirect', slug: target.slug });
    const [m] = await admin`select summary from location_merges where source_location_id = ${source.id}`;
    expect(m!.summary).toMatchObject({ posts: 2, photos: 1 });
  });
});

describe('account export and deletion', () => {
  it('exports personal data and deletes the account without deleting community places', async () => {
    const u = await createUser();
    const p = await mk(u, 'Founded Then Deleted Café', 3500, { categorySlug: 'cafes' });
    const other = await createUser();
    await createReview(other, { locationId: p.id, rating: 4, body, visitDate: '2026-04-01' });
    const data = await exportAccountData(u);
    expect(data.places_discovered).toHaveLength(1);
    expect(JSON.stringify(data)).not.toContain('@example.test');
    await deleteAccount(u);
    const [loc] = await admin`select status, created_by, review_count from locations where id = ${p.id}`;
    expect(loc).toEqual({ status: 'active', created_by: null, review_count: 1 });
    expect((await admin`select count(*)::int as n from posts where user_id = ${u.id}`)[0]!.n).toBe(0);
    expect((await admin`select count(*)::int as n from profiles where id = ${u.id}`)[0]!.n).toBe(0);
  });
});
