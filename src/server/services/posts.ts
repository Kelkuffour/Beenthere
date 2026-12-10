import 'server-only';
import { decodeCursor, encodeCursor } from '@/lib/domain/cursor';
import type { PhotoPostInput, ReviewInput, ReviewUpdateInput } from '@/lib/validation/contribution';
import { photoPostSchema, reviewSchema, reviewUpdateSchema } from '@/lib/validation/contribution';
import { asUser, asViewer, type Sql } from '../db/client';
import { AppError, zodFieldErrors } from '../errors';
import { enforceRateLimit } from '../rate-limit';
import { imageStore } from '../storage';
import { insertPhotos } from './locations';
import { getReference } from './reference';

export interface PhotoView {
  id: string;
  key: string;
  width: number;
  height: number;
  color: string;
  category: string;
  caption: string | null;
  helpfulCount?: number;
}

export interface PostView {
  id: string;
  kind: 'photos' | 'review';
  body: string | null;
  visitDate: string | null;
  createdAt: string;
  editedAt: string | null;
  isFounding: boolean;
  helpfulCount: number;
  viewerHelpful: boolean;
  isOwn: boolean;
  author: { id: string; username: string; displayName: string | null; avatarKey: string | null };
  location: { id: string; slug: string; name: string; area: string; city: string; category: string; saved: boolean };
  review: { rating: number; wouldRecommend: boolean | null; wouldReturn: boolean | null; subRatings: { slug: string; name: string; score: number }[] } | null;
  spending: { amount: number; currency: string; partySize: number; perPerson: number } | null;
  photos: PhotoView[];
}

export type PostSort = 'recent' | 'helpful' | 'rating_high' | 'rating_low' | 'trending';

/** Window for the feed's Trending filter: most helpful votes on posts from the last N days. */
export const TRENDING_POST_DAYS = 14;

export interface PostQuery {
  locationId?: string;
  userId?: string;
  followingOf?: string;
  kind?: 'review' | 'photos';
  sort?: PostSort;
  cursor?: string | null;
  limit?: number;
  withPhotosOnly?: boolean;
}

/** Keyset-paginated posts with author, place, review, spending and photos. */
export async function queryPosts(tx: Sql, viewerId: string | null, q: PostQuery): Promise<{ items: PostView[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(q.limit ?? 12, 1), 50);
  const sort = q.sort ?? 'recent';
  const cursor = decodeCursor(q.cursor);
  const sortExpr =
    sort === 'helpful' ? tx`p.helpful_count::numeric`
    : sort === 'trending' ? tx`p.helpful_count::numeric * 1e10 + extract(epoch from p.created_at)::numeric`
    : sort === 'rating_high' ? tx`coalesce(r.rating, 0)::numeric * 1e10 + extract(epoch from p.created_at)::numeric`
    : sort === 'rating_low' ? tx`(6 - coalesce(r.rating, 6))::numeric * 1e10 + extract(epoch from p.created_at)::numeric`
    : tx`extract(epoch from p.created_at)::numeric`;

  const rows = await tx<(PostView & { sortKey: string })[]>`
    select * from (
      select p.id, p.kind, p.body, p.visit_date::text as "visitDate", p.created_at as "createdAt", p.edited_at as "editedAt",
             p.is_founding as "isFounding", p.helpful_count as "helpfulCount",
             (${viewerId}::uuid is not null and exists (select 1 from helpful_votes v where v.post_id = p.id and v.user_id = ${viewerId}::uuid)) as "viewerHelpful",
             (p.user_id = ${viewerId}::uuid) is true as "isOwn",
             json_build_object('id', pr.id, 'username', pr.username, 'displayName', pr.display_name, 'avatarKey', pr.avatar_key) as author,
             json_build_object('id', l.id, 'slug', l.slug, 'name', l.name, 'area', a.name, 'city', c.name, 'category', cat.name,
               'saved', (${viewerId}::uuid is not null and exists (select 1 from saved_places sv where sv.location_id = l.id and sv.user_id = ${viewerId}::uuid))) as location,
             case when r.post_id is null then null else json_build_object(
               'rating', r.rating, 'wouldRecommend', r.would_recommend, 'wouldReturn', r.would_return,
               'subRatings', coalesce((select json_agg(json_build_object('slug', d.slug, 'name', d.name, 'score', rr.score) order by d.name)
                                         from review_ratings rr join rating_dimensions d on d.slug = rr.dimension
                                        where rr.post_id = p.id), '[]'::json)) end as review,
             case when s.post_id is null then null else json_build_object(
               'amount', s.amount, 'currency', s.currency, 'partySize', s.party_size, 'perPerson', s.per_person) end as spending,
             coalesce((select json_agg(json_build_object('id', ph.id, 'key', ph.storage_key, 'width', ph.width, 'height', ph.height,
                                                         'color', ph.dominant_color, 'category', ph.category, 'caption', ph.caption)
                                       order by ph.position)
                         from photos ph where ph.post_id = p.id and ph.status = 'active'), '[]'::json) as photos,
             ${sortExpr} as "sortKey"
        from posts p
        join profiles pr on pr.id = p.user_id
        join locations l on l.id = p.location_id and l.status = 'active'
        join areas a on a.id = l.area_id
        join cities c on c.id = l.city_id
        join categories cat on cat.id = l.category_id
        left join reviews r on r.post_id = p.id
        left join spending_reports s on s.post_id = p.id
       where p.status = 'active'
         ${q.locationId ? tx`and p.location_id = ${q.locationId}` : tx``}
         ${q.userId ? tx`and p.user_id = ${q.userId}` : tx``}
         ${q.followingOf ? tx`and p.user_id in (select followee_id from follows where follower_id = ${q.followingOf})` : tx``}
         ${q.kind ? tx`and p.kind = ${q.kind}` : tx``}
         ${sort === 'trending' ? tx`and p.created_at > now() - make_interval(days => ${TRENDING_POST_DAYS})` : tx``}
         ${q.withPhotosOnly ? tx`and exists (select 1 from photos ph where ph.post_id = p.id and ph.status = 'active')` : tx``}
    ) x
    ${cursor ? tx`where (x."sortKey", x.id) < (${String(cursor.sortKey)}::numeric, ${cursor.id}::uuid)` : tx``}
    order by x."sortKey" desc, x.id desc
    limit ${limit + 1}`;

  const items = rows.slice(0, limit).map(({ sortKey: _s, ...p }) => ({
    ...p,
    createdAt: new Date(p.createdAt).toISOString(),
    editedAt: p.editedAt ? new Date(p.editedAt).toISOString() : null,
    spending: p.spending ? { ...p.spending, amount: Number(p.spending.amount), perPerson: Number(p.spending.perPerson) } : null,
  }));
  const last = rows[limit - 1];
  return { items, nextCursor: rows.length > limit && last ? encodeCursor(String(last.sortKey), last.id) : null };
}

export function listPosts(viewerId: string | null, q: PostQuery) {
  return asViewer(viewerId, (tx) => queryPosts(tx, viewerId, q));
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

const URL_RE = /https?:\/\/|www\./gi;

function antiSpamText(body: string | undefined) {
  if (!body) return;
  if ((body.match(URL_RE) ?? []).length > 2) {
    throw new AppError('invalid', 'Please keep links to a minimum — this is for experiences, not promotion.');
  }
  if (/(.)\1{14,}/.test(body)) throw new AppError('invalid', 'That text looks like spam.');
}

async function activeLocation(tx: Sql, locationId: string) {
  const [loc] = await tx<{ id: string; slug: string; category_id: number }[]>`
    select id, slug, category_id from locations where id = ${locationId} and status = 'active'`;
  if (!loc) throw new AppError('not_found', 'That place doesn’t exist or has been merged.');
  return loc;
}

async function lockUploads(tx: Sql, userId: string, ids: string[]) {
  if (ids.length === 0) return [];
  const uploads = await tx<{ id: string; storage_key: string; width: number; height: number; dominant_color: string }[]>`
    select id, storage_key, width, height, dominant_color from media_uploads
     where id = any(${ids}::uuid[]) and user_id = ${userId} and consumed_at is null for update`;
  if (uploads.length !== new Set(ids).size) throw new AppError('invalid', 'Some photos could not be found. Please upload them again.');
  return [...uploads];
}

export async function createPhotoPost(viewer: { id: string }, raw: PhotoPostInput): Promise<{ postId: string; slug: string }> {
  const parsed = photoPostSchema.safeParse(raw);
  if (!parsed.success) throw new AppError('invalid', 'Please check the highlighted fields.', { fieldErrors: zodFieldErrors(parsed.error.issues) });
  const input = parsed.data;
  antiSpamText(input.body);
  await enforceRateLimit('post', viewer.id);
  const ref = await getReference();
  return asUser(viewer.id, async (tx) => {
    const loc = await activeLocation(tx, input.locationId);
    const uploads = await lockUploads(tx, viewer.id, input.photos.map((p) => p.uploadId));
    const [post] = await tx<{ id: string }[]>`
      insert into posts (location_id, user_id, kind, body, visit_date)
      values (${loc.id}, ${viewer.id}, 'photos', ${input.body ?? null}, ${input.visitDate}) returning id`;
    await insertPhotos(tx, post!.id, loc.id, viewer.id, input.photos, uploads, new Set(ref.photoCategories.map((p) => p.slug)));
    if (input.spending) await insertSpending(tx, post!.id, loc.id, viewer.id, input.spending, input.visitDate);
    return { postId: post!.id, slug: loc.slug };
  });
}

/** Currency is set by the spending_consistency trigger from the place's country ('XXX' = ISO "no currency" until then). */
async function insertSpending(tx: Sql, postId: string, locationId: string, userId: string, s: { amount: number; partySize: number }, visitDate: string) {
  await tx`insert into spending_reports (post_id, location_id, user_id, amount, currency, party_size, visit_date)
           values (${postId}, ${locationId}, ${userId}, ${s.amount}, 'XXX', ${s.partySize}, ${visitDate})`;
}

export async function createReview(viewer: { id: string }, raw: ReviewInput): Promise<{ postId: string; slug: string }> {
  const parsed = reviewSchema.safeParse(raw);
  if (!parsed.success) throw new AppError('invalid', 'Please check the highlighted fields.', { fieldErrors: zodFieldErrors(parsed.error.issues) });
  const input = parsed.data;
  antiSpamText(input.body);
  await enforceRateLimit('review', viewer.id);
  const ref = await getReference();
  return asUser(viewer.id, async (tx) => {
    const loc = await activeLocation(tx, input.locationId);
    // Anti-spam: one review per person per place per day, and no copy-pasted reviews.
    const [recent] = await tx<{ n: number }[]>`
      select count(*)::int as n from posts
       where user_id = ${viewer.id} and location_id = ${loc.id} and kind = 'review' and created_at > now() - interval '24 hours'`;
    if ((recent?.n ?? 0) > 0) throw new AppError('rate_limited', 'You’ve already reviewed this place today. You can edit that review instead.');
    const [dupe] = await tx<{ n: number }[]>`
      select count(*)::int as n from posts where user_id = ${viewer.id} and kind = 'review' and lower(body) = lower(${input.body})`;
    if ((dupe?.n ?? 0) > 0) throw new AppError('invalid', 'You’ve posted this exact review before. Please describe this visit.');

    const uploads = await lockUploads(tx, viewer.id, input.photos.map((p) => p.uploadId));
    const [post] = await tx<{ id: string }[]>`
      insert into posts (location_id, user_id, kind, body, visit_date)
      values (${loc.id}, ${viewer.id}, 'review', ${input.body}, ${input.visitDate}) returning id`;
    await tx`insert into reviews (post_id, rating, would_recommend, would_return)
             values (${post!.id}, ${input.rating}, ${input.wouldRecommend}, ${input.wouldReturn})`;
    await insertSubRatings(tx, post!.id, loc.category_id, input.subRatings, ref);
    if (uploads.length) await insertPhotos(tx, post!.id, loc.id, viewer.id, input.photos, uploads, new Set(ref.photoCategories.map((p) => p.slug)));
    if (input.spending) await insertSpending(tx, post!.id, loc.id, viewer.id, input.spending, input.visitDate);
    return { postId: post!.id, slug: loc.slug };
  });
}

async function insertSubRatings(tx: Sql, postId: string, categoryId: number, sub: Record<string, number>, ref: Awaited<ReturnType<typeof getReference>>) {
  const allowed = new Set(ref.categories.find((c) => c.id === categoryId)?.dimensions.map((d) => d.slug) ?? []);
  for (const [dimension, score] of Object.entries(sub)) {
    if (!allowed.has(dimension)) continue; // only dimensions that apply to this kind of place
    await tx`insert into review_ratings (post_id, dimension, score) values (${postId}, ${dimension}, ${score})`;
  }
}

export async function updateReview(viewer: { id: string }, raw: ReviewUpdateInput): Promise<{ slug: string }> {
  const parsed = reviewUpdateSchema.safeParse(raw);
  if (!parsed.success) throw new AppError('invalid', 'Please check the highlighted fields.', { fieldErrors: zodFieldErrors(parsed.error.issues) });
  const input = parsed.data;
  antiSpamText(input.body);
  const ref = await getReference();
  return asUser(viewer.id, async (tx) => {
    const [post] = await tx<{ id: string; location_id: string; slug: string; category_id: number }[]>`
      select p.id, p.location_id, l.slug, l.category_id from posts p join locations l on l.id = p.location_id
       where p.id = ${input.postId} and p.user_id = ${viewer.id} and p.kind = 'review' and p.status = 'active'`;
    if (!post) throw new AppError('not_found', 'Review not found.');
    await tx`update posts set body = ${input.body}, visit_date = ${input.visitDate}, edited_at = now() where id = ${post.id}`;
    await tx`update reviews set rating = ${input.rating}, would_recommend = ${input.wouldRecommend}, would_return = ${input.wouldReturn}
             where post_id = ${post.id}`;
    await tx`delete from review_ratings where post_id = ${post.id}`;
    await insertSubRatings(tx, post.id, post.category_id, input.subRatings, ref);
    if (input.spending === null) {
      await tx`delete from spending_reports where post_id = ${post.id}`;
    } else if (input.spending) {
      const updated = await tx`update spending_reports set amount = ${input.spending.amount}, party_size = ${input.spending.partySize},
                                      visit_date = ${input.visitDate} where post_id = ${post.id} returning post_id`;
      if (updated.length === 0) await insertSpending(tx, post.id, post.location_id, viewer.id, input.spending, input.visitDate);
    }
    return { slug: post.slug };
  });
}

/** Authors can delete their own posts; photos and files go with them. */
export async function deletePost(viewer: { id: string }, postId: string): Promise<{ slug: string }> {
  const result = await asUser(viewer.id, async (tx) => {
    const [post] = await tx<{ slug: string }[]>`
      select l.slug from posts p join locations l on l.id = p.location_id where p.id = ${postId} and p.user_id = ${viewer.id}`;
    if (!post) throw new AppError('not_found', 'Post not found.');
    const keys = await tx<{ storage_key: string }[]>`select storage_key from photos where post_id = ${postId}`;
    await tx`delete from posts where id = ${postId} and user_id = ${viewer.id}`;
    return { slug: post.slug, keys: keys.map((k) => k.storage_key) };
  });
  await imageStore().removePrefixes(result.keys).catch((e) => console.error('[deletePost] storage cleanup failed', e));
  return { slug: result.slug };
}

export async function getOwnReview(viewer: { id: string }, postId: string) {
  return asUser(viewer.id, async (tx) => {
    const [row] = await tx<{
      id: string; body: string; visit_date: string; rating: number; would_recommend: boolean | null; would_return: boolean | null;
      location_id: string; slug: string; name: string; category_id: number; amount: string | null; party_size: number | null;
      sub: Record<string, number> | null;
    }[]>`
      select p.id, p.body, p.visit_date::text, r.rating, r.would_recommend, r.would_return, l.id as location_id, l.slug, l.name, l.category_id,
             s.amount, s.party_size,
             (select json_object_agg(dimension, score) from review_ratings where post_id = p.id) as sub
        from posts p join reviews r on r.post_id = p.id join locations l on l.id = p.location_id
        left join spending_reports s on s.post_id = p.id
       where p.id = ${postId} and p.user_id = ${viewer.id} and p.status = 'active'`;
    return row ?? null;
  });
}
