import 'server-only';
import { profileSchema, type ProfileInput } from '@/lib/validation/social';
import { asUser, asViewer, pgCode } from '../db/client';
import { AppError, zodFieldErrors } from '../errors';
import { normalizePlace, placeColumns, placeJoins, type PlaceSummary } from './places';
import { getReference } from './reference';

export interface Achievement { key: string; title: string; detail: string }

export interface PublicProfile {
  id: string;
  username: string;
  displayName: string | null;
  bio: string | null;
  avatarKey: string | null;
  homeCity: string | null;
  joinedAt: string;
  visitsPublic: boolean;
  savedPublic: boolean;
  isOwn: boolean;
  viewerFollows: boolean;
  stats: { visited: number; discovered: number; photos: number; reviews: number; followers: number; following: number; helpful: number };
  achievements: Achievement[];
}

/**
 * Achievements reward contributions other people found useful — never raw
 * volume — so they don't encourage spam, fake reviews or needless places.
 */
export function computeAchievements(s: { usefulDiscoveries: number; helpfulOnPhotos: number; helpfulOnReviews: number; spendingReports: number; visited: number }): Achievement[] {
  const out: Achievement[] = [];
  if (s.usefulDiscoveries >= 5) out.push({ key: 'trailblazer', title: 'Trailblazer', detail: `First to put ${s.usefulDiscoveries} places on the map that others went on to visit` });
  else if (s.usefulDiscoveries >= 1) out.push({ key: 'pathfinder', title: 'Pathfinder', detail: 'First to put a place on the map that others went on to visit' });
  if (s.helpfulOnPhotos >= 25) out.push({ key: 'eye', title: 'A good eye', detail: `Photos marked helpful ${s.helpfulOnPhotos} times` });
  if (s.helpfulOnReviews >= 10) out.push({ key: 'voice', title: 'Trusted voice', detail: `Experiences marked helpful ${s.helpfulOnReviews} times` });
  if (s.spendingReports >= 5) out.push({ key: 'budget', title: 'Budget scout', detail: `Shared what they spent ${s.spendingReports} times` });
  if (s.visited >= 25) out.push({ key: 'explorer', title: 'Seasoned explorer', detail: `Been to ${s.visited} places` });
  return out;
}

export async function getPublicProfile(viewerId: string | null, username: string): Promise<PublicProfile | null> {
  if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) return null;
  return asViewer(viewerId, async (tx) => {
    const [p] = await tx<{
      id: string; username: string; display_name: string | null; bio: string | null; avatar_key: string | null; city: string | null;
      created_at: Date; visits_public: boolean; saved_public: boolean;
    }[]>`
      select pr.id, pr.username::text, pr.display_name, pr.bio, pr.avatar_key, c.name as city, pr.created_at, pr.visits_public, pr.saved_public
        from profiles pr left join cities c on c.id = pr.home_city_id where pr.username = ${username}`;
    if (!p) return null;
    const [s] = await tx<{ visited: number; discovered: number; photos: number; reviews: number; followers: number; following: number;
      helpful_photos: number; helpful_posts: number; useful_discoveries: number; spending: number; viewer_follows: boolean }[]>`
      select (select count(distinct location_id) from visits where user_id = ${p.id})::int as visited,
             (select count(*) from locations where created_by = ${p.id} and status = 'active')::int as discovered,
             (select count(*) from photos ph join posts po on po.id = ph.post_id where ph.user_id = ${p.id} and ph.status = 'active' and po.status = 'active')::int as photos,
             (select count(*) from posts where user_id = ${p.id} and kind = 'review' and status = 'active')::int as reviews,
             (select count(*) from follows where followee_id = ${p.id})::int as followers,
             (select count(*) from follows where follower_id = ${p.id})::int as following,
             (select coalesce(sum(helpful_count), 0) from photos where user_id = ${p.id} and status = 'active')::int as helpful_photos,
             (select coalesce(sum(helpful_count), 0) from posts where user_id = ${p.id} and status = 'active')::int as helpful_posts,
             (select count(*) from locations l where l.created_by = ${p.id} and l.status = 'active'
                 and exists (select 1 from posts po where po.location_id = l.id and po.user_id <> ${p.id} and po.status = 'active'))::int as useful_discoveries,
             (select count(*) from spending_reports where user_id = ${p.id})::int as spending,
             (${viewerId}::uuid is not null and exists (select 1 from follows where follower_id = ${viewerId}::uuid and followee_id = ${p.id})) as viewer_follows`;
    const stats = s!;
    return {
      id: p.id,
      username: p.username,
      displayName: p.display_name,
      bio: p.bio,
      avatarKey: p.avatar_key,
      homeCity: p.city,
      joinedAt: p.created_at.toISOString(),
      visitsPublic: p.visits_public,
      savedPublic: p.saved_public,
      isOwn: viewerId === p.id,
      viewerFollows: stats.viewer_follows,
      stats: {
        visited: p.visits_public || viewerId === p.id ? stats.visited : 0,
        discovered: stats.discovered,
        photos: stats.photos,
        reviews: stats.reviews,
        followers: stats.followers,
        following: stats.following,
        helpful: stats.helpful_photos + stats.helpful_posts,
      },
      achievements: computeAchievements({
        usefulDiscoveries: stats.useful_discoveries, helpfulOnPhotos: stats.helpful_photos, helpfulOnReviews: stats.helpful_posts,
        spendingReports: stats.spending, visited: stats.visited,
      }),
    };
  });
}

/** Places the person founded, and (if they allow it) places they've been. RLS enforces visit privacy. */
export async function profilePlaces(viewerId: string | null, userId: string) {
  return asViewer(viewerId, async (tx) => {
    const discovered = await tx<PlaceSummary[]>`
      select ${placeColumns(tx)} from locations l ${placeJoins(tx)}
       where l.created_by = ${userId} and l.status = 'active' order by l.created_at desc limit 60`;
    const visited = await tx<(PlaceSummary & { lastVisit: string })[]>`
      select ${placeColumns(tx)}, v.last_visit::text as "lastVisit"
        from (select location_id, max(visited_on) as last_visit from visits where user_id = ${userId} group by location_id) v
        join locations l on l.id = v.location_id and l.status = 'active' ${placeJoins(tx)}
       order by v.last_visit desc limit 60`;
    return { discovered: discovered.map(normalizePlace), visited: visited.map(normalizePlace) };
  });
}

export async function updateProfile(viewer: { id: string }, raw: ProfileInput): Promise<{ username: string }> {
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) throw new AppError('invalid', 'Please check the highlighted fields.', { fieldErrors: zodFieldErrors(parsed.error.issues) });
  const d = parsed.data;
  const ref = await getReference();
  const city = d.homeCitySlug ? ref.cities.find((c) => c.slug === d.homeCitySlug) : undefined;
  try {
    await asUser(viewer.id, (tx) => tx`
      update profiles set username = ${d.username}, display_name = ${d.displayName ?? null}, bio = ${d.bio ?? null},
             home_city_id = ${city?.id ?? null}, visits_public = ${d.visitsPublic}, saved_public = ${d.savedPublic}, onboarded = true
       where id = ${viewer.id}`);
  } catch (err) {
    if (pgCode(err) === '23505') throw new AppError('conflict', 'That username is taken.', { fieldErrors: { username: 'That username is taken' } });
    throw err;
  }
  return { username: d.username };
}
