import 'server-only';
import { decodeCursor, encodeCursor } from '@/lib/domain/cursor';
import { budgetPerPerson, MIN_SPENDING_REPORTS, SPENDING_WINDOW_MONTHS } from '@/lib/domain/money';
import { normalizeName } from '@/lib/domain/names';
import { BAYES_PRIOR_MEAN, BAYES_PRIOR_WEIGHT } from '@/lib/domain/ratings';
import type { SearchParams } from '@/lib/validation/discovery';
import { asViewer, type Sql } from '../db/client';
import { normalizePlace, placeColumns, placeJoins, type PlaceSummary } from './places';

/** Typical per-person spend (median of recent reports) when there is enough data. */
function spendLateral(tx: Sql) {
  return tx`left join lateral (
      select percentile_cont(0.5) within group (order by s.per_person)::float8 as typical, count(*)::int as n
        from spending_reports s join posts p on p.id = s.post_id and p.status = 'active'
       where s.location_id = l.id and s.visit_date > current_date - make_interval(months => ${SPENDING_WINDOW_MONTHS})
    ) sp on true`;
}

function spendColumns(tx: Sql) {
  return tx`case when sp.n >= ${MIN_SPENDING_REPORTS} then sp.typical end as "typicalSpend", coalesce(sp.n, 0) as "spendReports"`;
}

function cityFilter(tx: Sql, citySlug?: string) {
  return citySlug ? tx`and c.slug = ${citySlug}` : tx``;
}

export interface CommunityPhoto {
  id: string;
  key: string;
  width: number;
  height: number;
  color: string;
  caption: string | null;
  place: { slug: string; name: string; area: string };
  author: { username: string };
}

export interface CollectionCard {
  id: string;
  title: string;
  description: string | null;
  itemCount: number;
  owner: { username: string; displayName: string | null };
  covers: { key: string; color: string }[];
  updatedAt: string;
}

export interface HomeData {
  trending: (PlaceSummary & { activity: number })[];
  recentlyDiscovered: PlaceSummary[];
  communityPhotos: CommunityPhoto[];
  hiddenGems: PlaceSummary[];
  highlyRated: PlaceSummary[];
  recentlyReviewed: (PlaceSummary & { reviewedAt: string })[];
  budgetFriendly: PlaceSummary[];
  collections: CollectionCard[];
  totals: { places: number; photos: number; contributors: number };
}

export const TRENDING_WINDOW_DAYS = 14;

export async function getHome(viewerId: string | null, citySlug?: string): Promise<HomeData> {
  return asViewer(viewerId, async (tx) => {
    const cf = () => cityFilter(tx, citySlug);
    // Trending = community activity in the last 14 days: new posts ×3, photos ×1,
    // helpful votes ×1, saves ×2. Shown with this explanation in the UI.
    const trending = await tx<(PlaceSummary & { activity: number })[]>`
      select ${placeColumns(tx)}, t.activity
        from public.bt_trending(${TRENDING_WINDOW_DAYS}, ${citySlug ?? null}, 8) t
        join locations l on l.id = t.location_id ${placeJoins(tx)}
       order by t.activity desc, l.last_activity_at desc`;

    const recentlyDiscovered = await tx<PlaceSummary[]>`
      select ${placeColumns(tx)} from locations l ${placeJoins(tx)}
       where l.status = 'active' ${cf()} order by l.created_at desc, l.id desc limit 8`;

    const communityPhotos = await tx<CommunityPhoto[]>`
      select ph.id, ph.storage_key as key, ph.width, ph.height, ph.dominant_color as color, ph.caption,
             json_build_object('slug', l.slug, 'name', l.name, 'area', a.name) as place,
             json_build_object('username', pr.username) as author
        from photos ph join posts p on p.id = ph.post_id and p.status = 'active'
        join locations l on l.id = ph.location_id and l.status = 'active'
        join areas a on a.id = l.area_id join cities c on c.id = l.city_id
        join profiles pr on pr.id = ph.user_id
       where ph.status = 'active' ${cf()}
       order by ph.created_at desc, ph.id desc limit 12`;

    // Hidden gems: loved by the few who have been (avg ≥ 4.3 from 2–6 reviewers).
    const hiddenGems = await tx<PlaceSummary[]>`
      select ${placeColumns(tx)} from locations l ${placeJoins(tx)}
       where l.status = 'active' and l.rating_avg >= 4.3 and l.rating_count between 2 and 6 ${cf()}
       order by l.rating_avg desc, l.last_activity_at desc limit 8`;

    const highlyRated = await tx<PlaceSummary[]>`
      select ${placeColumns(tx)} from locations l ${placeJoins(tx)}
       where l.status = 'active' and l.rating_count >= 3 ${cf()}
       order by (${BAYES_PRIOR_MEAN}::numeric * ${BAYES_PRIOR_WEIGHT}::numeric + l.rating_avg * l.rating_count) / (${BAYES_PRIOR_WEIGHT}::numeric + l.rating_count) desc
       limit 8`;

    const recentlyReviewed = await tx<(PlaceSummary & { reviewedAt: string })[]>`
      select ${placeColumns(tx)}, rv.at as "reviewedAt"
        from (select location_id, max(created_at) as at from posts where kind = 'review' and status = 'active'
               group by location_id order by max(created_at) desc limit 40) rv
        join locations l on l.id = rv.location_id and l.status = 'active' ${placeJoins(tx)}
       where true ${cf()}
       order by rv.at desc limit 8`;

    const budgetFriendly = await tx<PlaceSummary[]>`
      select ${placeColumns(tx)}, ${spendColumns(tx)}
        from locations l ${placeJoins(tx)} ${spendLateral(tx)}
       where l.status = 'active' and sp.n >= ${MIN_SPENDING_REPORTS} ${cf()}
       order by sp.typical asc limit 8`;

    const collections = await queryPublicCollections(tx, { citySlug, limit: 6, minItems: 3 });

    const [totals] = await tx<{ places: number; photos: number; contributors: number }[]>`
      select (select count(*) from locations l join cities c on c.id = l.city_id where l.status = 'active' ${cf()})::int as places,
             (select count(*) from photos ph join locations l on l.id = ph.location_id join cities c on c.id = l.city_id
               where ph.status = 'active' ${cf()})::int as photos,
             (select count(distinct p.user_id) from posts p join locations l on l.id = p.location_id join cities c on c.id = l.city_id
               where p.status = 'active' ${cf()})::int as contributors`;

    return {
      trending: trending.map(normalizePlace),
      recentlyDiscovered: recentlyDiscovered.map(normalizePlace),
      communityPhotos: [...communityPhotos],
      hiddenGems: hiddenGems.map(normalizePlace),
      highlyRated: highlyRated.map(normalizePlace),
      recentlyReviewed: recentlyReviewed.map((r) => ({ ...normalizePlace(r), reviewedAt: new Date(r.reviewedAt).toISOString() })),
      budgetFriendly: budgetFriendly.map(normalizePlace),
      collections,
      totals: totals ?? { places: 0, photos: 0, contributors: 0 },
    };
  });
}

export async function queryPublicCollections(tx: Sql, opts: { citySlug?: string; limit: number; minItems?: number; userId?: string; includePrivateOf?: string | null }): Promise<CollectionCard[]> {
  const rows = await tx<CollectionCard[]>`
    select co.id, co.title, co.description, co.updated_at as "updatedAt",
           (select count(*) from collection_items ci join locations l on l.id = ci.location_id and l.status = 'active'
             where ci.collection_id = co.id)::int as "itemCount",
           json_build_object('username', pr.username, 'displayName', pr.display_name) as owner,
           coalesce((select json_agg(x) from (
              select ph.storage_key as key, ph.dominant_color as color
                from collection_items ci join locations l on l.id = ci.location_id and l.status = 'active'
                join photos ph on ph.id = l.cover_photo_id
               where ci.collection_id = co.id order by ci.added_at desc limit 3) x), '[]'::json) as covers
      from collections co join profiles pr on pr.id = co.user_id
     where co.status = 'active'
       ${opts.userId ? tx`and co.user_id = ${opts.userId}` : tx``}
       ${opts.includePrivateOf && opts.includePrivateOf === opts.userId ? tx`` : tx`and co.is_public`}
       ${opts.citySlug ? tx`and exists (select 1 from collection_items ci join locations l on l.id = ci.location_id join cities c on c.id = l.city_id
                                        where ci.collection_id = co.id and c.slug = ${opts.citySlug})` : tx``}
     order by co.updated_at desc limit ${opts.limit * 2}`;
  return rows
    .filter((r) => r.itemCount >= (opts.minItems ?? 0))
    .slice(0, opts.limit)
    .map((r) => ({ ...r, updatedAt: new Date(r.updatedAt).toISOString() }));
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

export interface SearchResult {
  items: PlaceSummary[];
  nextCursor: string | null;
  appliedSort: SearchParams['sort'];
}

export async function searchPlaces(viewerId: string | null, p: SearchParams, limit = 20): Promise<SearchResult> {
  const nq = p.q ? normalizeName(p.q) : '';
  const near = p.near ? p.near.split(',').map(Number) as [number, number] : null;
  let sort = p.sort;
  if (sort === 'relevance' && !nq) sort = near ? 'distance' : 'recent';
  if (sort === 'distance' && !near) sort = 'recent';
  const cursor = decodeCursor(p.cursor);

  return asViewer(viewerId, async (tx) => {
    const point = near ? tx`st_setsrid(st_makepoint(${near[1]}, ${near[0]}), 4326)::geography` : tx`null::geography`;
    const relevance = nq
      ? tx`(ts_rank(l.search_vector, websearch_to_tsquery('simple', ${nq})) * 2
            + greatest(similarity(l.name_normalized, ${nq}), word_similarity(${nq}, l.name_normalized),
                       coalesce((select max(similarity(al.alias_normalized, ${nq})) from location_aliases al where al.location_id = l.id), 0),
                       similarity(a.name_normalized, ${nq}) * 0.6))`
      : tx`0`;
    const sortExpr =
      sort === 'relevance' ? tx`(${relevance})::numeric * 1e6 + l.review_count`
      : sort === 'rating' ? tx`((${BAYES_PRIOR_MEAN}::numeric * ${BAYES_PRIOR_WEIGHT}::numeric + coalesce(l.rating_avg, 0) * l.rating_count) / (${BAYES_PRIOR_WEIGHT}::numeric + l.rating_count))::numeric`
      : sort === 'reviews' ? tx`l.review_count::numeric * 1e10 + extract(epoch from l.last_activity_at)::numeric`
      : sort === 'visited' ? tx`coalesce((select extract(epoch from max(v.visited_on)::timestamp) from visits v where v.location_id = l.id), 0)::numeric`
      : sort === 'distance' ? tx`(-st_distance(l.geog, ${point}))::numeric`
      : tx`extract(epoch from l.created_at)::numeric`;

    const rows = await tx<(PlaceSummary & { sortKey: string })[]>`
      select * from (
        select ${placeColumns(tx)}, ${spendColumns(tx)},
               ${near ? tx`st_distance(l.geog, ${point})` : tx`null::float8`} as "distanceM",
               ${sortExpr} as "sortKey"
          from locations l ${placeJoins(tx)} ${spendLateral(tx)}
         where l.status = 'active'
           ${p.city ? tx`and c.slug = ${p.city}` : tx``}
           ${p.area ? tx`and (a.slug = ${p.area} or a.name_normalized = ${normalizeName(p.area)})` : tx``}
           ${p.category ? tx`and cat.slug = ${p.category}` : tx``}
           ${p.minRating ? tx`and l.rating_avg >= ${p.minRating}` : tx``}
           ${p.maxPerPerson ? tx`and sp.n >= ${MIN_SPENDING_REPORTS} and sp.typical <= ${p.maxPerPerson}` : tx``}
           ${near ? tx`and st_dwithin(l.geog, ${point}, ${(p.radiusKm ?? 5) * 1000})` : tx``}
           ${nq ? tx`and (l.search_vector @@ websearch_to_tsquery('simple', ${nq})
                          or l.search_vector @@ websearch_to_tsquery('english', ${p.q ?? ''})
                          or similarity(l.name_normalized, ${nq}) >= 0.25
                          or word_similarity(${nq}, l.name_normalized) >= 0.45
                          or a.name_normalized % ${nq}
                          or exists (select 1 from location_aliases al where al.location_id = l.id and similarity(al.alias_normalized, ${nq}) >= 0.3))` : tx``}
      ) x
      ${cursor ? tx`where (x."sortKey", x.id) < (${String(cursor.sortKey)}::numeric, ${cursor.id}::uuid)` : tx``}
      order by x."sortKey" desc, x.id desc
      limit ${limit + 1}`;
    const items = rows.slice(0, limit).map(({ sortKey: _s, ...r }) => normalizePlace(r));
    const last = rows[limit - 1];
    return { items, nextCursor: rows.length > limit && last ? encodeCursor(String(last.sortKey), last.id) : null, appliedSort: sort };
  });
}

// ---------------------------------------------------------------------------
// Budget discovery
// ---------------------------------------------------------------------------

export interface BudgetResult {
  perPerson: number;
  currency: string;
  matches: (PlaceSummary & { typicalSpend: number; low: number; high: number; spendReports: number; latestReport: string })[];
  withoutEnoughData: number;
}

export async function budgetDiscovery(
  viewerId: string | null,
  q: { budget: number; people: number; citySlug?: string; categorySlug?: string },
): Promise<BudgetResult> {
  const perPerson = budgetPerPerson(q.budget, q.people);
  return asViewer(viewerId, async (tx) => {
    const rows = await tx<BudgetResult['matches']>`
      select ${placeColumns(tx)}, st.typical::float8 as "typicalSpend", st.low::float8 as low, st.high::float8 as high,
             st.n as "spendReports", st.latest::text as "latestReport"
        from locations l ${placeJoins(tx)}
        join lateral (
          select percentile_cont(0.5) within group (order by s.per_person) as typical,
                 percentile_cont(0.25) within group (order by s.per_person) as low,
                 percentile_cont(0.75) within group (order by s.per_person) as high,
                 count(*)::int as n, max(s.visit_date) as latest
            from spending_reports s join posts p on p.id = s.post_id and p.status = 'active'
           where s.location_id = l.id and s.visit_date > current_date - make_interval(months => ${SPENDING_WINDOW_MONTHS})
        ) st on st.n >= ${MIN_SPENDING_REPORTS}
       where l.status = 'active' and st.typical <= ${perPerson}
         ${q.citySlug ? tx`and c.slug = ${q.citySlug}` : tx``}
         ${q.categorySlug ? tx`and cat.slug = ${q.categorySlug}` : tx``}
       order by st.typical desc, st.n desc limit 40`;
    const [missing] = await tx<{ n: number }[]>`
      select count(*)::int as n from locations l join cities c on c.id = l.city_id join categories cat on cat.id = l.category_id
       where l.status = 'active'
         ${q.citySlug ? tx`and c.slug = ${q.citySlug}` : tx``}
         ${q.categorySlug ? tx`and cat.slug = ${q.categorySlug}` : tx``}
         and (select count(*) from spending_reports s join posts p on p.id = s.post_id and p.status = 'active'
               where s.location_id = l.id and s.visit_date > current_date - make_interval(months => ${SPENDING_WINDOW_MONTHS})) < ${MIN_SPENDING_REPORTS}`;
    const currency = rows[0]?.currency ?? 'GHS';
    return { perPerson, currency, matches: rows.map(normalizePlace), withoutEnoughData: missing?.n ?? 0 };
  });
}

// ---------------------------------------------------------------------------
// Map
// ---------------------------------------------------------------------------

export interface MapPin { id: string; slug: string; name: string; lat: number; lng: number; category: string; categorySlug: string; ratingAvg: number | null; reviewCount: number; coverKey: string | null; coverColor: string | null; area: string }

export async function mapPins(viewerId: string | null, bbox: [number, number, number, number], categorySlug?: string): Promise<MapPin[]> {
  const [west, south, east, north] = bbox;
  return asViewer(viewerId, async (tx) => [
    ...(await tx<MapPin[]>`
      select l.id, l.slug, l.name, st_y(l.geog::geometry) as lat, st_x(l.geog::geometry) as lng, cat.name as category, cat.slug as "categorySlug",
             l.rating_avg::float8 as "ratingAvg", l.review_count as "reviewCount", ph.storage_key as "coverKey", ph.dominant_color as "coverColor",
             a.name as area
        from locations l join categories cat on cat.id = l.category_id join areas a on a.id = l.area_id
        left join photos ph on ph.id = l.cover_photo_id
       where l.status = 'active'
         and l.geog && st_makeenvelope(${west}, ${south}, ${east}, ${north}, 4326)::geography
         ${categorySlug ? tx`and cat.slug = ${categorySlug}` : tx``}
       order by l.last_activity_at desc limit 300`),
  ]);
}

// ---------------------------------------------------------------------------
// Search-as-you-type suggestions
// ---------------------------------------------------------------------------

export interface Suggestions {
  places: { id: string; slug: string; name: string; area: string; city: string; category: string; cover: { key: string; color: string } | null; photoCount: number }[];
  areas: { name: string; slug: string; city: string; citySlug: string }[];
}

/** Places (same fuzzy matching as search) and neighbourhoods for a partial query. */
export async function suggest(viewerId: string | null, q: string, citySlug?: string): Promise<Suggestions> {
  const nq = normalizeName(q);
  if (nq.length < 2) return { places: [], areas: [] };
  const [result, areas] = await Promise.all([
    searchPlaces(viewerId, { q, city: citySlug, sort: 'relevance' } as SearchParams, 6),
    asViewer(viewerId, (tx) => tx<Suggestions['areas']>`
      select a.name, a.slug, c.name as city, c.slug as "citySlug"
        from areas a join cities c on c.id = a.city_id
       where (a.name_normalized like ${nq + '%'} or a.name_normalized % ${nq})
         ${citySlug ? tx`and c.slug = ${citySlug}` : tx``}
         and exists (select 1 from locations l where l.area_id = a.id and l.status = 'active')
       order by (a.name_normalized like ${nq + '%'}) desc, similarity(a.name_normalized, ${nq}) desc
       limit 3`),
  ]);
  return {
    places: result.items.map((p) => ({ id: p.id, slug: p.slug, name: p.name, area: p.area, city: p.city, category: p.category, cover: p.cover ? { key: p.cover.key, color: p.cover.color } : null, photoCount: p.photoCount })),
    areas: [...areas],
  };
}
