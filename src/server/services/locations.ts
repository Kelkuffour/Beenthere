import 'server-only';
import { randomBytes } from 'node:crypto';
import { assessDuplicates, undismissedLikely, type CandidateMatch, type DuplicateAssessment, type PlaceForMatching } from '@/lib/domain/duplicates';
import { normalizeName, slugify } from '@/lib/domain/names';
import { todayIso } from '@/lib/domain/dates';
import type { LocationCreate } from '@/lib/validation/location';
import { asService, asUser, asViewer, pgCode, type Sql } from '../db/client';
import { AppError } from '../errors';
import { enforceRateLimit } from '../rate-limit';
import { getReference } from './reference';

export interface CandidateRow {
  id: string;
  slug: string;
  name: string;
  categoryId: number;
  categoryName: string;
  lat: number;
  lng: number;
  address: string | null;
  area: string;
  city: string;
  aliases: string[];
  externalIds: { provider: string; externalId: string }[];
  coverKey: string | null;
  coverColor: string | null;
  photoCount: number;
  reviewCount: number;
}

export interface CandidateView extends CandidateMatch {
  slug: string;
  name: string;
  categoryName: string;
  area: string;
  city: string;
  coverKey: string | null;
  coverColor: string | null;
  photoCount: number;
  reviewCount: number;
}

/** Active places within 1.5 km: the 400 nearest plus any with a similar name or alias. */
export async function fetchCandidates(tx: Sql, lat: number, lng: number, normalizedName: string): Promise<CandidateRow[]> {
  const rows = await tx<CandidateRow[]>`
    with pt as (select st_setsrid(st_makepoint(${lng}, ${lat}), 4326)::geography as g),
    near as (
      select l.id from locations l, pt
       where l.status = 'active' and st_dwithin(l.geog, pt.g, 1500)
       order by l.geog <-> pt.g limit 400
    ),
    named as (
      select l.id from locations l, pt
       where l.status = 'active' and st_dwithin(l.geog, pt.g, 1500)
         and (similarity(l.name_normalized, ${normalizedName}) >= 0.3
              or exists (select 1 from location_aliases a where a.location_id = l.id
                          and similarity(a.alias_normalized, ${normalizedName}) >= 0.3))
    )
    select l.id, l.slug, l.name, l.category_id as "categoryId", cat.name as "categoryName",
           st_y(l.geog::geometry) as lat, st_x(l.geog::geometry) as lng, l.address,
           a.name as area, c.name as city,
           coalesce((select array_agg(alias) from location_aliases where location_id = l.id), '{}') as aliases,
           coalesce((select json_agg(json_build_object('provider', provider, 'externalId', external_id))
                       from location_external_ids where location_id = l.id), '[]'::json) as "externalIds",
           ph.storage_key as "coverKey", ph.dominant_color as "coverColor",
           l.photo_count as "photoCount", l.review_count as "reviewCount"
      from locations l
      join categories cat on cat.id = l.category_id
      join areas a on a.id = l.area_id
      join cities c on c.id = l.city_id
      left join photos ph on ph.id = l.cover_photo_id
     where l.id in (select id from near union select id from named)`;
  return [...rows];
}

function toView(matches: CandidateMatch[], rows: CandidateRow[]): CandidateView[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return matches.flatMap((m) => {
    const r = byId.get(m.id);
    return r
      ? [{ ...m, slug: r.slug, name: r.name, categoryName: r.categoryName, area: r.area, city: r.city, coverKey: r.coverKey, coverColor: r.coverColor, photoCount: r.photoCount, reviewCount: r.reviewCount }]
      : [];
  });
}

interface MatchInput {
  name: string;
  categorySlug: string;
  citySlug: string;
  area?: string;
  address?: string;
  lat: number;
  lng: number;
}

async function resolveTaxonomy(input: { categorySlug: string; citySlug: string }) {
  const ref = await getReference();
  const category = ref.categories.find((c) => c.slug === input.categorySlug);
  const city = ref.cities.find((c) => c.slug === input.citySlug);
  if (!category) throw new AppError('invalid', 'Choose a category.', { fieldErrors: { categorySlug: 'Choose a category' } });
  if (!city) throw new AppError('invalid', 'Choose a city.', { fieldErrors: { citySlug: 'Choose a city' } });
  return { category, city, ref };
}

function matchingInput(input: MatchInput, categoryId: number, cityName: string): PlaceForMatching {
  return { name: input.name, categoryId, lat: input.lat, lng: input.lng, city: cityName, area: input.area, address: input.address };
}

async function assess(tx: Sql, input: MatchInput, categoryId: number, cityName: string) {
  const rows = await fetchCandidates(tx, input.lat, input.lng, normalizeName(input.name));
  const assessment = assessDuplicates(matchingInput(input, categoryId, cityName), rows);
  return { rows, assessment };
}

/** Live duplicate check used while the contributor fills in the form. */
export async function checkDuplicates(viewerId: string | null, input: MatchInput): Promise<{ verdict: DuplicateAssessment['verdict']; matches: CandidateView[] }> {
  const { category, city } = await resolveTaxonomy(input);
  return asViewer(viewerId, async (tx) => {
    const { rows, assessment } = await assess(tx, input, category.id, city.name);
    return { verdict: assessment.verdict, matches: toView(assessment.matches, rows) };
  });
}

export type CreateLocationResult =
  | { status: 'created'; slug: string; id: string }
  | { status: 'duplicate'; match: CandidateView; matches: CandidateView[] }
  | { status: 'needs_confirmation'; matches: CandidateView[] }
  | { status: 'sent_to_review'; submissionId: string };

function newSlug(name: string, area: string): string {
  const base = slugify(`${name} ${normalizedIncludes(name, area) ? '' : area}`, 64);
  return `${base}-${randomBytes(3).toString('hex')}`;
}

function normalizedIncludes(name: string, area: string) {
  return name.toLowerCase().includes(area.toLowerCase());
}

interface InsertArgs {
  ownerId: string;
  input: LocationCreate;
  categoryId: number;
  cityId: number;
  countryCode: string;
  photoCategories: Set<string>;
  facilities: Set<string>;
}

/** Inserts the place, its founding post and photos, and consumes the uploads. */
async function insertLocationRecords(tx: Sql, a: InsertArgs): Promise<{ id: string; slug: string }> {
  const { input } = a;
  const [area] = await tx<{ id: number }[]>`select public.bt_get_or_create_area(${a.cityId}, ${input.area}) as id`;
  if (!area) throw new Error('area resolution failed');

  const uploadIds = input.photos.map((p) => p.uploadId);
  const uploads = await tx<{ id: string; storage_key: string; width: number; height: number; dominant_color: string }[]>`
    select id, storage_key, width, height, dominant_color from media_uploads
     where id = any(${uploadIds}::uuid[]) and user_id = ${a.ownerId} and consumed_at is null
     for update`;
  if (uploads.length !== new Set(uploadIds).size) {
    throw new AppError('invalid', 'Some photos could not be found. Please upload them again.');
  }

  let created: { id: string; slug: string } | undefined;
  for (let attempt = 0; attempt < 3 && !created; attempt++) {
    const slug = newSlug(input.name, input.area);
    const rows = await tx<{ id: string; slug: string }[]>`
      insert into locations (slug, name, category_id, country_code, city_id, area_id, address, geog, description,
                             website, phone, contact_email, opening_hours, price_level, created_by)
      values (${slug}, ${input.name}, ${a.categoryId}, ${a.countryCode}, ${a.cityId}, ${area.id}, ${input.address ?? null},
              st_setsrid(st_makepoint(${input.lng}, ${input.lat}), 4326)::geography, ${input.description ?? null},
              ${input.website ?? null}, ${input.phone ?? null}, ${input.contactEmail ?? null},
              ${input.openingHours ? tx.json(input.openingHours) : null}, ${input.priceLevel ?? null}, ${a.ownerId})
      on conflict (slug) do nothing
      returning id, slug`;
    created = rows[0];
  }
  if (!created) throw new Error('could not allocate a slug');

  const facilities = input.facilities.filter((f) => a.facilities.has(f));
  if (facilities.length) {
    await tx`insert into location_facilities (location_id, facility)
             select ${created.id}, unnest(${facilities}::text[]) on conflict do nothing`;
  }

  const [post] = await tx<{ id: string }[]>`
    insert into posts (location_id, user_id, kind, body, visit_date, is_founding)
    values (${created.id}, ${a.ownerId}, 'photos', ${input.firstNote ?? null}, ${input.visitDate ?? todayIso()}, true)
    returning id`;
  await insertPhotos(tx, post!.id, created.id, a.ownerId, input.photos, uploads, a.photoCategories);
  return created;
}

export async function insertPhotos(
  tx: Sql,
  postId: string,
  locationId: string,
  ownerId: string,
  photos: { uploadId: string; category: string; caption?: string }[],
  uploads: { id: string; storage_key: string; width: number; height: number; dominant_color: string }[],
  allowedCategories: Set<string>,
) {
  const byId = new Map(uploads.map((u) => [u.id, u]));
  let position = 0;
  for (const p of photos) {
    const u = byId.get(p.uploadId);
    if (!u) throw new AppError('invalid', 'Some photos could not be found. Please upload them again.');
    const category = allowedCategories.has(p.category) ? p.category : 'other';
    await tx`insert into photos (id, post_id, location_id, user_id, storage_key, width, height, dominant_color, category, caption, position)
             values (${u.id}, ${postId}, ${locationId}, ${ownerId}, ${u.storage_key}, ${u.width}, ${u.height}, ${u.dominant_color},
                     ${category}, ${p.caption ?? null}, ${position++})`;
  }
  await tx`update media_uploads set consumed_at = now() where id = any(${photos.map((p) => p.uploadId)}::uuid[]) and user_id = ${ownerId}`;
}

/**
 * Creates a community location. Server-side duplicate prevention:
 *  1. serialise creations per city with a transaction-scoped advisory lock;
 *  2. re-fetch and score candidates inside the lock;
 *  3. block `same`, require explicit dismissal of `likely`;
 *  4. the exclusion constraint is the final guarantee (23P01 → duplicate).
 */
export async function createLocation(viewer: { id: string }, input: LocationCreate): Promise<CreateLocationResult> {
  await enforceRateLimit('createLocation', viewer.id);
  const { category, city, ref } = await resolveTaxonomy(input);
  const photoCategories = new Set(ref.photoCategories.map((p) => p.slug));
  const facilities = new Set(ref.facilities.map((f) => f.slug));

  try {
    return await asUser(viewer.id, async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext(${`location-create:${city.id}`}))`;
      const { rows, assessment } = await assess(tx, input, category.id, city.name);
      const views = toView(assessment.matches, rows);
      const payload = tx.json(JSON.parse(JSON.stringify({ ...input, photos: input.photos })));
      const uploadIds = input.photos.map((p) => p.uploadId);
      const candidateIds = assessment.matches.map((m) => m.id);

      if (assessment.verdict === 'same') {
        if (input.requestReview) {
          const [s] = await tx<{ id: string }[]>`
            insert into location_submissions (user_id, submitted_name, city_id, payload, upload_ids, candidate_ids,
                                              dismissed_candidate_ids, verdict, status)
            values (${viewer.id}, ${input.name}, ${city.id}, ${payload}, ${uploadIds}::uuid[], ${candidateIds}::uuid[],
                    ${input.dismissedCandidateIds}::uuid[], 'sent_to_review', 'pending_review')
            returning id`;
          return { status: 'sent_to_review', submissionId: s!.id } as const;
        }
        await tx`insert into location_submissions (user_id, submitted_name, city_id, payload, candidate_ids, verdict)
                 values (${viewer.id}, ${input.name}, ${city.id}, ${payload}, ${candidateIds}::uuid[], 'blocked')`;
        const same = views.find((v) => v.verdict === 'same')!;
        return { status: 'duplicate', match: same, matches: views } as const;
      }

      const pending = undismissedLikely(assessment, input.dismissedCandidateIds);
      if (pending.length > 0) {
        return { status: 'needs_confirmation', matches: views.filter((v) => v.verdict === 'likely') } as const;
      }

      const created = await insertLocationRecords(tx, {
        ownerId: viewer.id, input, categoryId: category.id, cityId: city.id, countryCode: city.countryCode, photoCategories, facilities,
      });
      await tx`insert into location_submissions (user_id, submitted_name, city_id, payload, upload_ids, candidate_ids,
                                                 dismissed_candidate_ids, verdict, location_id)
               values (${viewer.id}, ${input.name}, ${city.id}, ${payload}, ${uploadIds}::uuid[], ${candidateIds}::uuid[],
                       ${input.dismissedCandidateIds}::uuid[], ${candidateIds.length ? 'override_created' : 'created'}, ${created.id})`;
      return { status: 'created', slug: created.slug, id: created.id } as const;
    });
  } catch (err) {
    if (pgCode(err) === '23P01') {
      // The exclusion constraint caught a same-name place within ~45 m.
      const again = await checkDuplicates(viewer.id, input);
      const match = again.matches[0];
      if (match) return { status: 'duplicate', match: { ...match, verdict: 'same' }, matches: again.matches };
      throw new AppError('conflict', 'A place with this name already exists right here.');
    }
    throw err;
  }
}

/** Moderator approval of a blocked submission the contributor sent for review. */
export async function approveSubmission(moderatorId: string, submissionId: string, note: string): Promise<{ slug: string }> {
  const ref = await getReference();
  return asService(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: moderatorId, role: 'authenticated' })}, true)`;
    const [isMod] = await tx<{ ok: boolean }[]>`select public.bt_is_moderator(${moderatorId}) as ok`;
    if (!isMod?.ok) throw new AppError('forbidden', 'Moderators only.');
    const [s] = await tx<{ user_id: string | null; payload: LocationCreate; status: string }[]>`
      select user_id, payload, status from location_submissions where id = ${submissionId} for update`;
    if (!s || s.status !== 'pending_review') throw new AppError('invalid', 'This submission is no longer pending.');
    if (!s.user_id) throw new AppError('invalid', 'The contributor has deleted their account.');
    const category = ref.categories.find((c) => c.slug === s.payload.categorySlug);
    const city = ref.cities.find((c) => c.slug === s.payload.citySlug);
    if (!category || !city) throw new AppError('invalid', 'Submission references an unknown category or city.');
    const created = await insertLocationRecords(tx, {
      ownerId: s.user_id, input: s.payload, categoryId: category.id, cityId: city.id, countryCode: city.countryCode,
      photoCategories: new Set(ref.photoCategories.map((p) => p.slug)), facilities: new Set(ref.facilities.map((f) => f.slug)),
    });
    await tx`select public.bt_close_submission(${submissionId}, 'approved', ${note}, ${created.id})`;
    return { slug: created.slug };
  });
}
