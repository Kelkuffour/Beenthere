import 'server-only';
import { asService, asUser } from '../db/client';
import { env } from '../env';
import { enforceRateLimit } from '../rate-limit';
import { imageStore } from '../storage';
import { supabaseAdmin } from '../supabase/admin';
import { mediaUrl } from '@/lib/media';

/** Everything we hold about the viewer, as JSON (data portability). */
export async function exportAccountData(viewer: { id: string }) {
  await enforceRateLimit('export', viewer.id);
  return asUser(viewer.id, async (tx) => {
    const [profile] = await tx`select username::text, display_name, bio, home_city_id, visits_public, saved_public, created_at from profiles where id = ${viewer.id}`;
    const posts = await tx`
      select p.id, l.name as place, l.slug as place_slug, p.kind, p.body, p.visit_date, p.status, p.created_at, p.edited_at,
             r.rating, r.would_recommend, r.would_return,
             (select json_object_agg(dimension, score) from review_ratings where post_id = p.id) as sub_ratings,
             (select json_build_object('amount', amount, 'currency', currency, 'party_size', party_size) from spending_reports where post_id = p.id) as spending
        from posts p join locations l on l.id = p.location_id left join reviews r on r.post_id = p.id
       where p.user_id = ${viewer.id} order by p.created_at`;
    const photos = await tx<{ id: string; storage_key: string; caption: string | null; category: string; created_at: Date; post_id: string }[]>`
      select id, storage_key, caption, category, created_at, post_id from photos where user_id = ${viewer.id} order by created_at`;
    const discovered = await tx`select name, slug, created_at from locations where created_by = ${viewer.id}`;
    const visits = await tx`select l.name, l.slug, v.visited_on from visits v join locations l on l.id = v.location_id where v.user_id = ${viewer.id}`;
    const saved = await tx`select l.name, l.slug, s.created_at from saved_places s join locations l on l.id = s.location_id where s.user_id = ${viewer.id}`;
    const collections = await tx`
      select c.title, c.description, c.is_public, c.created_at,
             coalesce((select json_agg(json_build_object('place', l.name, 'slug', l.slug, 'note', ci.note))
                         from collection_items ci join locations l on l.id = ci.location_id where ci.collection_id = c.id), '[]') as items
        from collections c where c.user_id = ${viewer.id}`;
    const following = await tx`select pr.username::text from follows f join profiles pr on pr.id = f.followee_id where f.follower_id = ${viewer.id}`;
    const reports = await tx`select target_type, reason, details, status, created_at from reports where reporter_id = ${viewer.id}`;
    const edits = await tx`select location_id, changes, note, status, created_at from suggested_edits where user_id = ${viewer.id}`;
    const appeals = await tx`select message, status, created_at from appeals where user_id = ${viewer.id}`;
    return {
      exported_at: new Date().toISOString(),
      note: 'Your BeenThere data. Your email address and password are managed by our authentication provider and are not included.',
      profile, posts, photos: photos.map((p) => ({ ...p, url: mediaUrl(p.storage_key, 1600) })),
      places_discovered: discovered, visits, saved_places: saved, collections, following, reports_filed: reports,
      suggested_edits: edits, appeals,
    };
  });
}

/**
 * Permanently deletes the account. Personal contributions (posts, reviews,
 * photos, visits, saves, collections, follows) are deleted; community places the
 * person founded remain, with founder attribution cleared (FK ON DELETE SET NULL).
 */
export async function deleteAccount(viewer: { id: string }): Promise<void> {
  const keys = await asService(async (tx) => {
    const photoKeys = await tx<{ storage_key: string }[]>`select storage_key from photos where user_id = ${viewer.id}
                                                         union select storage_key from media_uploads where user_id = ${viewer.id}`;
    return photoKeys.map((k) => k.storage_key);
  });

  if (env().SUPABASE_SERVICE_ROLE_KEY) {
    const { error } = await supabaseAdmin().auth.admin.deleteUser(viewer.id);
    if (error) throw new Error(`auth deletion failed: ${error.message}`);
    // Supabase cascades auth.users → profiles → contributions. Make sure it did.
    await asService((tx) => tx`delete from profiles where id = ${viewer.id}`);
  } else if (env().NODE_ENV !== 'production') {
    // Local/test databases without the Supabase auth API.
    await asService((tx) => tx`delete from auth.users where id = ${viewer.id}`);
  } else {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is required to delete accounts');
  }
  await imageStore().removePrefixes(keys).catch((e) => console.error('[deleteAccount] storage cleanup failed', e));
}
