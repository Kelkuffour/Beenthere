import 'server-only';
import { decodeCursor, encodeCursor } from '@/lib/domain/cursor';
import { MIN_SPENDING_REPORTS, SPENDING_WINDOW_MONTHS } from '@/lib/domain/money';
import { asViewer, type Sql } from '../db/client';
import type { PhotoView } from './posts';

export interface PlaceSummary {
  id: string;
  slug: string;
  name: string;
  category: string;
  categorySlug: string;
  area: string;
  city: string;
  citySlug: string;
  ratingAvg: number | null;
  ratingCount: number;
  reviewCount: number;
  photoCount: number;
  cover: { key: string; color: string; width: number; height: number } | null;
  lat: number;
  lng: number;
  createdAt: string;
  typicalSpend?: number | null;
  spendReports?: number;
  currency?: string;
  distanceM?: number | null;
}

/** Shared SELECT list for place cards. Expects aliases l, cat, a, c, co, ph. */
export function placeColumns(tx: Sql) {
  return tx`l.id, l.slug, l.name, cat.name as category, cat.slug as "categorySlug", a.name as area, c.name as city, c.slug as "citySlug",
    l.rating_avg::float8 as "ratingAvg", l.rating_count as "ratingCount", l.review_count as "reviewCount", l.photo_count as "photoCount",
    case when ph.id is null then null else json_build_object('key', ph.storage_key, 'color', ph.dominant_color, 'width', ph.width, 'height', ph.height) end as cover,
    st_y(l.geog::geometry) as lat, st_x(l.geog::geometry) as lng, l.created_at as "createdAt", co.currency`;
}

export function placeJoins(tx: Sql) {
  return tx`join categories cat on cat.id = l.category_id
    join areas a on a.id = l.area_id
    join cities c on c.id = l.city_id
    join countries co on co.code = l.country_code
    left join photos ph on ph.id = l.cover_photo_id`;
}

export function normalizePlace<T extends { createdAt: string | Date }>(p: T): T {
  return { ...p, createdAt: new Date(p.createdAt).toISOString() };
}

export interface SpendingStats {
  reports: number;
  median: number | null;
  low: number | null;
  high: number | null;
  latest: string | null;
  sufficient: boolean;
  currency: string;
  recent: { perPerson: number; partySize: number; visitDate: string }[];
}

export async function spendingStats(tx: Sql, locationId: string, currency: string): Promise<SpendingStats> {
  const [s] = await tx<{ reports: number; median: string | null; low: string | null; high: string | null; latest: string | null }[]>`
    select count(*)::int as reports,
           percentile_cont(0.5) within group (order by s.per_person) as median,
           percentile_cont(0.25) within group (order by s.per_person) as low,
           percentile_cont(0.75) within group (order by s.per_person) as high,
           max(s.visit_date)::text as latest
      from spending_reports s join posts p on p.id = s.post_id and p.status = 'active'
     where s.location_id = ${locationId}
       and s.visit_date > current_date - make_interval(months => ${SPENDING_WINDOW_MONTHS})`;
  const recent = await tx<{ perPerson: string; partySize: number; visitDate: string }[]>`
    select s.per_person as "perPerson", s.party_size as "partySize", s.visit_date::text as "visitDate"
      from spending_reports s join posts p on p.id = s.post_id and p.status = 'active'
     where s.location_id = ${locationId} order by s.visit_date desc, s.created_at desc limit 5`;
  const n = (v: string | null) => (v === null ? null : Math.round(Number(v) * 100) / 100);
  return {
    reports: s?.reports ?? 0,
    median: n(s?.median ?? null),
    low: n(s?.low ?? null),
    high: n(s?.high ?? null),
    latest: s?.latest ?? null,
    sufficient: (s?.reports ?? 0) >= MIN_SPENDING_REPORTS,
    currency,
    recent: recent.map((r) => ({ ...r, perPerson: Number(r.perPerson) })),
  };
}

export interface PlaceDetail extends PlaceSummary {
  status: string;
  address: string | null;
  description: string | null;
  website: string | null;
  phone: string | null;
  contactEmail: string | null;
  openingHours: Record<string, string> | null;
  priceLevel: number | null;
  categoryId: number;
  countryCode: string;
  facilities: { slug: string; name: string }[];
  aliases: string[];
  founder: { username: string; displayName: string | null } | null;
  saveCount: number;
  lastActivityAt: string;
  updatedAt: string;
  photoCategories: { slug: string; name: string; count: number }[];
  ratingBreakdown: { slug: string; name: string; avg: number; count: number }[];
  recommendPct: number | null;
  returnPct: number | null;
  spending: SpendingStats;
  viewer: { saved: boolean; visitedOn: string | null; collections: { id: string; title: string; contains: boolean }[] } | null;
}

export type PlaceLookup = { kind: 'found'; place: PlaceDetail } | { kind: 'redirect'; slug: string } | { kind: 'missing' };

export async function getPlaceBySlug(viewerId: string | null, slug: string): Promise<PlaceLookup> {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return { kind: 'missing' };
  return asViewer(viewerId, async (tx) => {
    const [base] = await tx<{ id: string; status: string; merged_into: string | null }[]>`
      select id, status, merged_into from locations where slug = ${slug}`;
    if (!base) return { kind: 'missing' } as const;
    if (base.status === 'merged' && base.merged_into) {
      const [t] = await tx<{ slug: string }[]>`
        with recursive chain as (
          select id, slug, merged_into, 0 as depth from locations where id = ${base.merged_into}
          union all
          select l.id, l.slug, l.merged_into, chain.depth + 1 from locations l join chain on l.id = chain.merged_into where chain.depth < 10
        ) select slug from chain where merged_into is null limit 1`;
      return t ? ({ kind: 'redirect', slug: t.slug } as const) : ({ kind: 'missing' } as const);
    }
    if (base.status !== 'active') return { kind: 'missing' } as const;

    const [row] = await tx<Omit<PlaceDetail, 'spending' | 'viewer' | 'photoCategories' | 'ratingBreakdown'>[]>`
      select ${placeColumns(tx)}, l.status, l.address, l.description, l.website, l.phone, l.contact_email as "contactEmail",
             l.opening_hours as "openingHours", l.price_level as "priceLevel", l.category_id as "categoryId", l.country_code as "countryCode",
             l.save_count as "saveCount", l.last_activity_at as "lastActivityAt", l.updated_at as "updatedAt",
             coalesce((select json_agg(json_build_object('slug', f.slug, 'name', f.name) order by f.sort_order)
                         from location_facilities lf join facilities f on f.slug = lf.facility where lf.location_id = l.id), '[]'::json) as facilities,
             coalesce((select array_agg(alias order by created_at) from location_aliases where location_id = l.id), '{}') as aliases,
             case when fp.id is null then null else json_build_object('username', fp.username, 'displayName', fp.display_name) end as founder,
             (select round(100.0 * avg(case when r.would_recommend then 1 else 0 end))::int from reviews r join posts p on p.id = r.post_id
               where p.location_id = l.id and p.status = 'active' and r.would_recommend is not null) as "recommendPct",
             (select round(100.0 * avg(case when r.would_return then 1 else 0 end))::int from reviews r join posts p on p.id = r.post_id
               where p.location_id = l.id and p.status = 'active' and r.would_return is not null) as "returnPct"
        from locations l ${placeJoins(tx)}
        left join profiles fp on fp.id = l.created_by
       where l.id = ${base.id}`;
    if (!row) return { kind: 'missing' } as const;

    const photoCategories = await tx<{ slug: string; name: string; count: number }[]>`
      select pc.slug, pc.name, count(*)::int as count
        from photos ph join posts p on p.id = ph.post_id and p.status = 'active'
        join photo_categories pc on pc.slug = ph.category
       where ph.location_id = ${row.id} and ph.status = 'active'
       group by pc.slug, pc.name, pc.sort_order order by pc.sort_order`;
    const ratingBreakdown = await tx<{ slug: string; name: string; avg: number; count: number }[]>`
      select d.slug, d.name, round(avg(rr.score), 1)::float8 as avg, count(*)::int as count
        from review_ratings rr join posts p on p.id = rr.post_id and p.status = 'active'
        join rating_dimensions d on d.slug = rr.dimension
       where p.location_id = ${row.id}
       group by d.slug, d.name order by d.name`;
    const spending = await spendingStats(tx, row.id, row.currency ?? 'GHS');

    let viewer: PlaceDetail['viewer'] = null;
    if (viewerId) {
      const [v] = await tx<{ saved: boolean; visited_on: string | null }[]>`
        select exists (select 1 from saved_places where user_id = ${viewerId} and location_id = ${row.id}) as saved,
               (select max(visited_on)::text from visits where user_id = ${viewerId} and location_id = ${row.id}) as visited_on`;
      const collections = await tx<{ id: string; title: string; contains: boolean }[]>`
        select c.id, c.title, exists (select 1 from collection_items ci where ci.collection_id = c.id and ci.location_id = ${row.id}) as contains
          from collections c where c.user_id = ${viewerId} order by c.updated_at desc limit 50`;
      viewer = { saved: v?.saved ?? false, visitedOn: v?.visited_on ?? null, collections: [...collections] };
    }

    return {
      kind: 'found',
      place: {
        ...normalizePlace(row),
        lastActivityAt: new Date(row.lastActivityAt).toISOString(),
        updatedAt: new Date(row.updatedAt).toISOString(),
        photoCategories: [...photoCategories],
        ratingBreakdown: [...ratingBreakdown],
        spending,
        viewer,
      },
    } as const;
  });
}

export type PhotoSort = 'recent' | 'helpful';

export interface GalleryPhoto extends PhotoView {
  createdAt: string;
  author: { username: string; displayName: string | null };
  postId: string;
  visitDate: string | null;
  viewerHelpful: boolean;
  helpfulCount: number;
}

export async function listPhotos(
  viewerId: string | null,
  locationId: string,
  opts: { category?: string; sort?: PhotoSort; cursor?: string | null; limit?: number },
): Promise<{ items: GalleryPhoto[]; nextCursor: string | null }> {
  const limit = Math.min(opts.limit ?? 24, 60);
  const cursor = decodeCursor(opts.cursor);
  return asViewer(viewerId, async (tx) => {
    const sortExpr = opts.sort === 'helpful'
      ? tx`ph.helpful_count::numeric * 1e10 + extract(epoch from ph.created_at)::numeric`
      : tx`extract(epoch from ph.created_at)::numeric`;
    const rows = await tx<(GalleryPhoto & { sortKey: string })[]>`
      select * from (
        select ph.id, ph.storage_key as key, ph.width, ph.height, ph.dominant_color as color, ph.category, ph.caption,
               ph.helpful_count as "helpfulCount", ph.created_at as "createdAt", ph.post_id as "postId", p.visit_date::text as "visitDate",
               json_build_object('username', pr.username, 'displayName', pr.display_name) as author,
               (${viewerId}::uuid is not null and exists (select 1 from helpful_votes v where v.photo_id = ph.id and v.user_id = ${viewerId}::uuid)) as "viewerHelpful",
               ${sortExpr} as "sortKey"
          from photos ph join posts p on p.id = ph.post_id and p.status = 'active'
          join profiles pr on pr.id = ph.user_id
         where ph.location_id = ${locationId} and ph.status = 'active'
           ${opts.category ? tx`and ph.category = ${opts.category}` : tx``}
      ) x
      ${cursor ? tx`where (x."sortKey", x.id) < (${String(cursor.sortKey)}::numeric, ${cursor.id}::uuid)` : tx``}
      order by x."sortKey" desc, x.id desc limit ${limit + 1}`;
    const items = rows.slice(0, limit).map(({ sortKey: _s, ...p }) => ({ ...p, createdAt: new Date(p.createdAt).toISOString() }));
    const last = rows[limit - 1];
    return { items, nextCursor: rows.length > limit && last ? encodeCursor(String(last.sortKey), last.id) : null };
  });
}

/** Minimal lookup used by contribution pages. */
export async function getPlaceBasics(viewerId: string | null, slug: string) {
  return asViewer(viewerId, async (tx) => {
    const [row] = await tx<{ id: string; slug: string; name: string; categoryId: number; categorySlug: string; area: string; city: string; citySlug: string; currency: string; lat: number; lng: number; address: string | null; description: string | null; website: string | null; phone: string | null; contactEmail: string | null; priceLevel: number | null; openingHours: Record<string, string> | null; facilities: string[]; status: string }[]>`
      select l.id, l.slug, l.name, l.category_id as "categoryId", cat.slug as "categorySlug", a.name as area, c.name as city, c.slug as "citySlug",
             co.currency, st_y(l.geog::geometry) as lat, st_x(l.geog::geometry) as lng, l.address, l.description, l.website, l.phone,
             l.contact_email as "contactEmail", l.price_level as "priceLevel", l.opening_hours as "openingHours", l.status,
             coalesce((select array_agg(facility) from location_facilities where location_id = l.id), '{}') as facilities
        from locations l join categories cat on cat.id = l.category_id join areas a on a.id = l.area_id
        join cities c on c.id = l.city_id join countries co on co.code = l.country_code
       where l.slug = ${slug} and l.status = 'active'`;
    return row ?? null;
  });
}

/** Nearby active places (for the location page). */
export async function nearbyPlaces(viewerId: string | null, place: { id: string; lat: number; lng: number }, limit = 6): Promise<PlaceSummary[]> {
  return asViewer(viewerId, async (tx) => {
    const rows = await tx<PlaceSummary[]>`
      select ${placeColumns(tx)}, st_distance(l.geog, st_setsrid(st_makepoint(${place.lng}, ${place.lat}), 4326)::geography) as "distanceM"
        from locations l ${placeJoins(tx)}
       where l.status = 'active' and l.id <> ${place.id}
         and st_dwithin(l.geog, st_setsrid(st_makepoint(${place.lng}, ${place.lat}), 4326)::geography, 3000)
       order by l.geog <-> st_setsrid(st_makepoint(${place.lng}, ${place.lat}), 4326)::geography
       limit ${limit}`;
    return rows.map(normalizePlace);
  });
}

/** Same category in the same city, best rated first: "If you liked this". */
export async function similarPlaces(viewerId: string | null, place: { id: string; categorySlug: string; citySlug: string }, limit = 4): Promise<PlaceSummary[]> {
  return asViewer(viewerId, async (tx) => {
    const rows = await tx<PlaceSummary[]>`
      select ${placeColumns(tx)} from locations l ${placeJoins(tx)}
       where l.status = 'active' and l.id <> ${place.id} and cat.slug = ${place.categorySlug} and c.slug = ${place.citySlug}
       order by l.rating_avg desc nulls last, l.photo_count desc, l.id
       limit ${limit}`;
    return rows.map(normalizePlace);
  });
}
