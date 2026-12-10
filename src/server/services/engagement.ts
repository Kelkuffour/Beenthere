import 'server-only';
import { collectionSchema, type CollectionInput } from '@/lib/validation/social';
import { asUser, asViewer, pgCode } from '../db/client';
import { AppError, zodFieldErrors } from '../errors';
import { enforceRateLimit } from '../rate-limit';
import { listPosts } from './posts';
import { normalizePlace, placeColumns, placeJoins, type PlaceSummary } from './places';

type Viewer = { id: string };

export async function setSaved(viewer: Viewer, locationId: string, saved: boolean): Promise<{ saved: boolean }> {
  await enforceRateLimit('social', viewer.id);
  await asUser(viewer.id, async (tx) => {
    if (saved) {
      const [loc] = await tx`select 1 from locations where id = ${locationId} and status = 'active'`;
      if (!loc) throw new AppError('not_found', 'Place not found.');
      await tx`insert into saved_places (user_id, location_id) values (${viewer.id}, ${locationId}) on conflict do nothing`;
    } else {
      await tx`delete from saved_places where user_id = ${viewer.id} and location_id = ${locationId}`;
    }
  });
  return { saved };
}

export async function recordVisit(viewer: Viewer, locationId: string, visitedOn: string): Promise<void> {
  await enforceRateLimit('social', viewer.id);
  await asUser(viewer.id, async (tx) => {
    const [loc] = await tx`select 1 from locations where id = ${locationId} and status = 'active'`;
    if (!loc) throw new AppError('not_found', 'Place not found.');
    await tx`insert into visits (user_id, location_id, visited_on) values (${viewer.id}, ${locationId}, ${visitedOn}) on conflict do nothing`;
  });
}

export async function removeVisits(viewer: Viewer, locationId: string): Promise<void> {
  await asUser(viewer.id, (tx) => tx`delete from visits where user_id = ${viewer.id} and location_id = ${locationId}`);
}

/** One helpful vote per person per post/photo (DB unique constraint); never on your own content (RLS). */
export async function setHelpful(viewer: Viewer, target: { postId?: string; photoId?: string }, helpful: boolean): Promise<{ helpful: boolean; count: number }> {
  await enforceRateLimit('vote', viewer.id);
  if (!!target.postId === !!target.photoId) throw new AppError('invalid', 'Invalid target.');
  return asUser(viewer.id, async (tx) => {
    if (helpful) {
      try {
        // Unique (user, target) makes repeat votes a no-op; RLS forbids voting on your own content.
        await tx`insert into helpful_votes (user_id, post_id, photo_id) values (${viewer.id}, ${target.postId ?? null}, ${target.photoId ?? null})
                 on conflict do nothing`;
      } catch (err) {
        if (pgCode(err) === '42501') throw new AppError('forbidden', 'You can’t mark your own contribution as helpful.');
        throw err;
      }
    } else {
      await tx`delete from helpful_votes where user_id = ${viewer.id}
               and ${target.postId ? tx`post_id = ${target.postId}` : tx`photo_id = ${target.photoId!}`}`;
    }
    const [row] = target.postId
      ? await tx<{ count: number }[]>`select helpful_count as count from posts where id = ${target.postId}`
      : await tx<{ count: number }[]>`select helpful_count as count from photos where id = ${target.photoId!}`;
    return { helpful, count: row?.count ?? 0 };
  });
}

export async function setFollowing(viewer: Viewer, username: string, follow: boolean): Promise<{ following: boolean }> {
  await enforceRateLimit('social', viewer.id);
  return asUser(viewer.id, async (tx) => {
    const [target] = await tx<{ id: string }[]>`select id from profiles where username = ${username}`;
    if (!target) throw new AppError('not_found', 'Explorer not found.');
    if (target.id === viewer.id) throw new AppError('invalid', 'You can’t follow yourself.');
    if (follow) await tx`insert into follows (follower_id, followee_id) values (${viewer.id}, ${target.id}) on conflict do nothing`;
    else await tx`delete from follows where follower_id = ${viewer.id} and followee_id = ${target.id}`;
    return { following: follow };
  });
}

// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------

export async function createCollection(viewer: Viewer, raw: CollectionInput, initialLocationId?: string): Promise<{ id: string }> {
  const parsed = collectionSchema.safeParse(raw);
  if (!parsed.success) throw new AppError('invalid', 'Please check the highlighted fields.', { fieldErrors: zodFieldErrors(parsed.error.issues) });
  await enforceRateLimit('collection', viewer.id);
  return asUser(viewer.id, async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      insert into collections (user_id, title, description, is_public)
      values (${viewer.id}, ${parsed.data.title}, ${parsed.data.description ?? null}, ${parsed.data.isPublic}) returning id`;
    if (initialLocationId) {
      await tx`insert into collection_items (collection_id, location_id) values (${row!.id}, ${initialLocationId}) on conflict do nothing`;
    }
    return { id: row!.id };
  });
}

export async function updateCollection(viewer: Viewer, id: string, raw: CollectionInput): Promise<void> {
  const parsed = collectionSchema.safeParse(raw);
  if (!parsed.success) throw new AppError('invalid', 'Please check the highlighted fields.', { fieldErrors: zodFieldErrors(parsed.error.issues) });
  const rows = await asUser(viewer.id, (tx) => tx`
    update collections set title = ${parsed.data.title}, description = ${parsed.data.description ?? null}, is_public = ${parsed.data.isPublic}
     where id = ${id} and user_id = ${viewer.id} returning id`);
  if (rows.length === 0) throw new AppError('not_found', 'Collection not found.');
}

export async function deleteCollection(viewer: Viewer, id: string): Promise<void> {
  const rows = await asUser(viewer.id, (tx) => tx`delete from collections where id = ${id} and user_id = ${viewer.id} returning id`);
  if (rows.length === 0) throw new AppError('not_found', 'Collection not found.');
}

export async function setCollectionItem(viewer: Viewer, collectionId: string, locationId: string, included: boolean, note?: string): Promise<void> {
  await enforceRateLimit('social', viewer.id);
  await asUser(viewer.id, async (tx) => {
    const [own] = await tx`select 1 from collections where id = ${collectionId} and user_id = ${viewer.id}`;
    if (!own) throw new AppError('not_found', 'Collection not found.');
    if (included) {
      await tx`insert into collection_items (collection_id, location_id, note) values (${collectionId}, ${locationId}, ${note ?? null})
               on conflict (collection_id, location_id) do update set note = coalesce(excluded.note, collection_items.note)`;
    } else {
      await tx`delete from collection_items where collection_id = ${collectionId} and location_id = ${locationId}`;
    }
  });
}

export interface CollectionDetail {
  id: string;
  title: string;
  description: string | null;
  isPublic: boolean;
  isOwn: boolean;
  updatedAt: string;
  owner: { username: string; displayName: string | null };
  items: (PlaceSummary & { note: string | null })[];
}

/** Public collections are readable by anyone (RLS); private ones only by their owner. */
export async function getCollection(viewerId: string | null, id: string): Promise<CollectionDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return asViewer(viewerId, async (tx) => {
    const [c] = await tx<Omit<CollectionDetail, 'items'>[]>`
      select co.id, co.title, co.description, co.is_public as "isPublic", co.updated_at as "updatedAt",
             (co.user_id = ${viewerId}::uuid) is true as "isOwn",
             json_build_object('username', pr.username, 'displayName', pr.display_name) as owner
        from collections co join profiles pr on pr.id = co.user_id where co.id = ${id} and co.status = 'active'`;
    if (!c) return null;
    const items = await tx<(PlaceSummary & { note: string | null })[]>`
      select ${placeColumns(tx)}, ci.note from collection_items ci join locations l on l.id = ci.location_id and l.status = 'active'
      ${placeJoins(tx)} where ci.collection_id = ${id} order by ci.added_at desc`;
    return { ...c, updatedAt: new Date(c.updatedAt).toISOString(), items: items.map(normalizePlace) };
  });
}

export async function getSaved(viewer: Viewer) {
  return asUser(viewer.id, async (tx) => {
    const saved = await tx<PlaceSummary[]>`
      select ${placeColumns(tx)} from saved_places s join locations l on l.id = s.location_id and l.status = 'active' ${placeJoins(tx)}
       where s.user_id = ${viewer.id} order by s.created_at desc limit 200`;
    const { queryPublicCollections } = await import('./discovery');
    const collections = await queryPublicCollections(tx, { limit: 100, userId: viewer.id, includePrivateOf: viewer.id });
    const privacy = await tx<{ id: string; is_public: boolean }[]>`select id, is_public from collections where user_id = ${viewer.id}`;
    const pub = new Map(privacy.map((p) => [p.id, p.is_public]));
    return { saved: saved.map(normalizePlace), collections: collections.map((c) => ({ ...c, isPublic: pub.get(c.id) ?? false })) };
  });
}

export function followingFeed(viewer: Viewer, cursor?: string | null) {
  return listPosts(viewer.id, { followingOf: viewer.id, cursor, limit: 12 });
}
