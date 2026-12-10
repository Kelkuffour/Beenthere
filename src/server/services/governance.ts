import 'server-only';
import { suggestedEditSchema, type SuggestedEditInput } from '@/lib/validation/location';
import { appealSchema, reportSchema, type ReportInput } from '@/lib/validation/social';
import { asService, asUser, asViewer, pgCode, type Sql } from '../db/client';
import { AppError, zodFieldErrors } from '../errors';
import { enforceRateLimit } from '../rate-limit';
import { imageStore } from '../storage';

// ---------------------------------------------------------------------------
// Reports (signed-in, or anonymous with a contact email for privacy/copyright)
// ---------------------------------------------------------------------------

const TARGET_COLUMN = { location: 'location_id', post: 'post_id', photo: 'photo_id', profile: 'profile_id', collection: 'collection_id' } as const;

async function targetExists(tx: Sql, type: keyof typeof TARGET_COLUMN, id: string): Promise<boolean> {
  const table = { location: 'locations', post: 'posts', photo: 'photos', profile: 'profiles', collection: 'collections' }[type];
  const rows = await tx`select 1 from ${tx(table)} where id = ${id}`;
  return rows.length > 0;
}

export async function createReport(viewer: { id: string } | null, raw: ReportInput, ip: string): Promise<{ id: string }> {
  const parsed = reportSchema.safeParse(raw);
  if (!parsed.success) throw new AppError('invalid', 'Please check the highlighted fields.', { fieldErrors: zodFieldErrors(parsed.error.issues) });
  const r = parsed.data;
  if (!viewer && !r.contactEmail) {
    throw new AppError('invalid', 'Add an email so we can follow up, or sign in.', { fieldErrors: { contactEmail: 'Required when not signed in' } });
  }
  if (viewer) await enforceRateLimit('report', viewer.id);
  else await enforceRateLimit('anonReport', ip);

  const insert = async (tx: Sql) => {
    if (!(await targetExists(tx, r.targetType, r.targetId))) throw new AppError('not_found', 'We couldn’t find what you’re reporting.');
    let duplicateOf: string | null = null;
    if (r.reason === 'duplicate' && r.duplicateOfSlug) {
      const slug = r.duplicateOfSlug.replace(/^.*\/places\//, '').replace(/[/?#].*$/, '');
      const [d] = await tx<{ id: string }[]>`select id from locations where slug = ${slug} and status = 'active'`;
      duplicateOf = d?.id ?? null;
    }
    const col = TARGET_COLUMN[r.targetType];
    try {
      const [row] = await tx<{ id: string }[]>`
        insert into reports ${tx({
          ...(viewer ? { reporter_id: viewer.id } : { contact_email: r.contactEmail }),
          target_type: r.targetType,
          [col]: r.targetId,
          reason: r.reason,
          details: r.details ?? null,
          duplicate_of: duplicateOf,
        } as Record<string, unknown>)} returning id`;
      return { id: row!.id };
    } catch (err) {
      if (pgCode(err) === '23505') throw new AppError('conflict', 'You’ve already reported this. Our moderators will look at it.');
      throw err;
    }
  };
  // Signed-in reports go through RLS as the user; anonymous ones use the server
  // connection (anon has no insert privilege) after validation and rate limiting.
  return viewer ? asUser(viewer.id, insert) : asService(insert);
}

// ---------------------------------------------------------------------------
// Suggested edits
// ---------------------------------------------------------------------------

export async function suggestEdit(viewer: { id: string }, raw: SuggestedEditInput): Promise<{ id: string }> {
  const parsed = suggestedEditSchema.safeParse(raw);
  if (!parsed.success) throw new AppError('invalid', 'Please check the highlighted fields.', { fieldErrors: zodFieldErrors(parsed.error.issues) });
  const { locationId, note, categorySlug, ...rest } = parsed.data;
  await enforceRateLimit('suggestEdit', viewer.id);
  return asUser(viewer.id, async (tx) => {
    const [cur] = await tx<Record<string, unknown>[]>`
      select l.name, cat.slug as category, a.name as area, l.address, l.description, l.website, l.phone, l.contact_email,
             l.price_level, l.opening_hours, st_y(l.geog::geometry) as lat, st_x(l.geog::geometry) as lng,
             coalesce((select array_agg(facility order by facility) from location_facilities where location_id = l.id), '{}') as facilities
        from locations l join categories cat on cat.id = l.category_id join areas a on a.id = l.area_id
       where l.id = ${locationId} and l.status = 'active'`;
    if (!cur) throw new AppError('not_found', 'Place not found.');
    // Only store fields that actually change.
    const proposed: Record<string, unknown> = {
      name: rest.name, category: categorySlug, area: rest.area, address: rest.address, description: rest.description,
      website: rest.website, phone: rest.phone, contact_email: rest.contactEmail, price_level: rest.priceLevel,
      opening_hours: rest.openingHours, lat: rest.lat, lng: rest.lng,
      facilities: rest.facilities ? [...rest.facilities].sort() : undefined,
    };
    const changes: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(proposed)) {
      if (v === undefined) continue;
      const before = cur[k];
      if (k === 'lat' || k === 'lng') {
        if (Math.abs(Number(before) - Number(v)) > 0.00001) changes[k] = v;
      } else if (JSON.stringify(before ?? null) !== JSON.stringify(v)) changes[k] = v;
    }
    if ('lat' in changes || 'lng' in changes) { changes.lat = rest.lat; changes.lng = rest.lng; }
    if (Object.keys(changes).length === 0) throw new AppError('invalid', 'Nothing has changed yet.');
    const [row] = await tx<{ id: string }[]>`
      insert into suggested_edits (location_id, user_id, changes, note)
      values (${locationId}, ${viewer.id}, ${tx.json(changes as never)}, ${note ?? null}) returning id`;
    return { id: row!.id };
  });
}

// ---------------------------------------------------------------------------
// Appeals & moderation notices for the affected user
// ---------------------------------------------------------------------------

export async function myModerationNotices(viewer: { id: string }) {
  return asUser(viewer.id, async (tx) => {
    const actions = await tx<{ id: string; action: string; target_type: string; reason: string | null; created_at: Date; appeal_status: string | null }[]>`
      select a.id::text, a.action, a.target_type, a.reason, a.created_at,
             (select status from appeals ap where ap.moderation_action_id = a.id and ap.user_id = ${viewer.id} order by ap.created_at desc limit 1) as appeal_status
        from moderation_actions a where a.affected_user_id = ${viewer.id} order by a.created_at desc limit 50`;
    const reports = await tx<{ id: string; target_type: string; reason: string; status: string; created_at: Date; resolution_note: string | null }[]>`
      select id, target_type, reason, status, created_at, resolution_note from reports where reporter_id = ${viewer.id} order by created_at desc limit 50`;
    const edits = await tx<{ id: string; status: string; created_at: Date; review_note: string | null; slug: string; name: string }[]>`
      select e.id, e.status, e.created_at, e.review_note, l.slug, l.name from suggested_edits e join locations l on l.id = e.location_id
       where e.user_id = ${viewer.id} order by e.created_at desc limit 50`;
    const submissions = await tx<{ id: string; submitted_name: string; status: string; verdict: string; created_at: Date; review_note: string | null }[]>`
      select id, submitted_name, status, verdict, created_at, review_note from location_submissions
       where user_id = ${viewer.id} and verdict in ('sent_to_review') order by created_at desc limit 20`;
    return { actions: [...actions], reports: [...reports], edits: [...edits], submissions: [...submissions] };
  });
}

export async function createAppeal(viewer: { id: string }, raw: { moderationActionId?: number | string; message: string }): Promise<void> {
  const parsed = appealSchema.safeParse(raw);
  if (!parsed.success) throw new AppError('invalid', 'Please check the highlighted fields.', { fieldErrors: zodFieldErrors(parsed.error.issues) });
  await enforceRateLimit('appeal', viewer.id);
  try {
    await asUser(viewer.id, (tx) => tx`
      insert into appeals (user_id, moderation_action_id, message)
      values (${viewer.id}, ${parsed.data.moderationActionId ?? null}, ${parsed.data.message})`);
  } catch (err) {
    if (pgCode(err) === '23505') throw new AppError('conflict', 'You already have an open appeal for this decision.');
    if (pgCode(err) === '42501') throw new AppError('forbidden', 'You can only appeal decisions about your own account or content.');
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Moderation dashboard (all writes go through SECURITY DEFINER functions that
// re-check the moderator role and write the audit trail)
// ---------------------------------------------------------------------------

export async function moderationOverview(moderatorId: string) {
  return asUser(moderatorId, async (tx) => {
    const [isMod] = await tx<{ ok: boolean }[]>`select public.bt_is_moderator() as ok`;
    if (!isMod?.ok) throw new AppError('forbidden', 'Moderators only.');
    const [counts] = await tx<Record<string, number>[]>`
      select (select count(*) from reports where status = 'open')::int as reports,
             (select count(*) from suggested_edits where status = 'pending')::int as edits,
             (select count(*) from appeals where status = 'open')::int as appeals,
             (select count(*) from location_submissions where status = 'pending_review')::int as submissions,
             (select count(*) from location_submissions where verdict = 'override_created' and created_at > now() - interval '30 days')::int as overrides`;
    return counts!;
  });
}

export async function listOpenReports(moderatorId: string) {
  return asUser(moderatorId, (tx) => tx<{
    id: string; target_type: string; reason: string; details: string | null; created_at: Date; reporter: string | null; contact_email: string | null;
    target_label: string | null; target_link: string | null; target_id: string; duplicate_of_slug: string | null; photo_key: string | null; body: string | null;
  }[]>`
    select r.id, r.target_type, r.reason, r.details, r.created_at, pr.username::text as reporter, r.contact_email,
           coalesce(r.location_id, r.post_id, r.photo_id, r.profile_id, r.collection_id)::text as target_id,
           coalesce(l.name, pl.name, phl.name, tp.username::text, co.title) as target_label,
           coalesce('/places/' || l.slug, '/places/' || pl.slug, '/places/' || phl.slug || '/photos', '/u/' || tp.username, '/collections/' || co.id) as target_link,
           (select slug from locations where id = r.duplicate_of) as duplicate_of_slug,
           ph.storage_key as photo_key, po.body
      from reports r
      left join profiles pr on pr.id = r.reporter_id
      left join locations l on l.id = r.location_id
      left join posts po on po.id = r.post_id left join locations pl on pl.id = po.location_id
      left join photos ph on ph.id = r.photo_id left join locations phl on phl.id = ph.location_id
      left join profiles tp on tp.id = r.profile_id
      left join collections co on co.id = r.collection_id
     where r.status = 'open' order by r.created_at asc limit 100`);
}

export async function listPendingEdits(moderatorId: string) {
  return asUser(moderatorId, (tx) => tx<{ id: string; changes: Record<string, unknown>; note: string | null; created_at: Date; username: string | null; slug: string; name: string; location_id: string }[]>`
    select e.id, e.changes, e.note, e.created_at, pr.username::text as username, l.slug, l.name, l.id as location_id
      from suggested_edits e join locations l on l.id = e.location_id left join profiles pr on pr.id = e.user_id
     where e.status = 'pending' order by e.created_at asc limit 100`);
}

export async function listDuplicateQueue(moderatorId: string) {
  return asUser(moderatorId, async (tx) => {
    const pairs = await tx<{ a_id: string; b_id: string; a_name: string; b_name: string; distance_m: number; name_similarity: number; a_slug: string; b_slug: string }[]>`
      select d.*, la.slug as a_slug, lb.slug as b_slug from public.bt_duplicate_pairs(50) d
        join locations la on la.id = d.a_id join locations lb on lb.id = d.b_id`;
    const reported = await tx<{ id: string; location_id: string; slug: string; name: string; dup_slug: string | null; dup_name: string | null; details: string | null }[]>`
      select r.id, l.id as location_id, l.slug, l.name, d.slug as dup_slug, d.name as dup_name, r.details
        from reports r join locations l on l.id = r.location_id left join locations d on d.id = r.duplicate_of
       where r.reason = 'duplicate' and r.status = 'open' order by r.created_at limit 50`;
    const overrides = await tx<{ id: string; submitted_name: string; slug: string | null; created_at: Date; candidates: { slug: string; name: string }[] }[]>`
      select s.id, s.submitted_name, l.slug, s.created_at,
             coalesce((select json_agg(json_build_object('slug', c.slug, 'name', c.name)) from locations c where c.id = any(s.candidate_ids)), '[]'::json) as candidates
        from location_submissions s left join locations l on l.id = s.location_id
       where s.verdict = 'override_created' and s.created_at > now() - interval '30 days' order by s.created_at desc limit 50`;
    const submissions = await tx<{ id: string; submitted_name: string; created_at: Date; username: string | null; payload: Record<string, unknown>; candidates: { slug: string; name: string }[] }[]>`
      select s.id, s.submitted_name, s.created_at, pr.username::text as username, s.payload,
             coalesce((select json_agg(json_build_object('slug', c.slug, 'name', c.name)) from locations c where c.id = any(s.candidate_ids)), '[]'::json) as candidates
        from location_submissions s left join profiles pr on pr.id = s.user_id
       where s.status = 'pending_review' order by s.created_at limit 50`;
    return { pairs: [...pairs], reported: [...reported], overrides: [...overrides], submissions: [...submissions] };
  });
}

export async function listAppeals(moderatorId: string) {
  return asUser(moderatorId, (tx) => tx<{ id: string; message: string; created_at: Date; username: string; action: string | null; reason: string | null; target_type: string | null; target_id: string | null }[]>`
    select ap.id, ap.message, ap.created_at, pr.username::text as username, a.action, a.reason, a.target_type, a.target_id
      from appeals ap join profiles pr on pr.id = ap.user_id left join moderation_actions a on a.id = ap.moderation_action_id
     where ap.status = 'open' order by ap.created_at limit 100`);
}

export async function searchUsers(moderatorId: string, q: string) {
  return asUser(moderatorId, (tx) => tx<{ id: string; username: string; display_name: string | null; created_at: Date; role: string | null; suspended_until: Date | null; posts: number; reports_against: number }[]>`
    select pr.id, pr.username::text, pr.display_name, pr.created_at, r.role, m.suspended_until,
           (select count(*) from posts where user_id = pr.id)::int as posts,
           (select count(*) from reports rp where rp.profile_id = pr.id
              or rp.post_id in (select id from posts where user_id = pr.id)
              or rp.photo_id in (select id from photos where user_id = pr.id))::int as reports_against
      from profiles pr left join user_roles r on r.user_id = pr.id left join account_moderation m on m.user_id = pr.id
     where ${q ? tx`pr.username ilike ${'%' + q.replace(/[%_]/g, '') + '%'}` : tx`true`}
     order by pr.created_at desc limit 50`);
}

export async function auditLog(moderatorId: string) {
  return asUser(moderatorId, (tx) => tx<{ id: string; action: string; target_type: string; target_id: string; reason: string | null; details: Record<string, unknown>; created_at: Date; moderator: string | null }[]>`
    select a.id::text, a.action, a.target_type, a.target_id, a.reason, a.details, a.created_at, pr.username::text as moderator
      from moderation_actions a left join profiles pr on pr.id = a.moderator_id order by a.created_at desc limit 200`);
}

type ModCall =
  | { fn: 'moderate'; targetType: string; targetId: string; action: 'hide' | 'remove' | 'restore'; reason: string; reportId?: string }
  | { fn: 'resolveReport'; reportId: string; status: 'actioned' | 'dismissed'; note: string }
  | { fn: 'reviewEdit'; editId: string; approve: boolean; note: string }
  | { fn: 'merge'; sourceId: string; targetId: string; reason: string }
  | { fn: 'suspend'; userId: string; until: string | null; reason: string }
  | { fn: 'role'; userId: string; role: 'moderator' | 'admin' | null }
  | { fn: 'resolveAppeal'; appealId: string; status: 'upheld' | 'overturned'; note: string }
  | { fn: 'rejectSubmission'; submissionId: string; note: string };

export async function moderate(moderatorId: string, call: ModCall): Promise<void> {
  const removedPhotoKeys: string[] = [];
  await asUser(moderatorId, async (tx) => {
    switch (call.fn) {
      case 'moderate':
        await tx`select public.bt_moderate_content(${call.targetType}, ${call.targetId}, ${call.action}, ${call.reason}, ${call.reportId ?? null})`;
        if (call.action === 'remove' && call.targetType === 'photo') {
          const [p] = await tx<{ storage_key: string }[]>`select storage_key from photos where id = ${call.targetId}`;
          if (p) removedPhotoKeys.push(p.storage_key);
        }
        break;
      case 'resolveReport':
        await tx`select public.bt_resolve_report(${call.reportId}, ${call.status}, ${call.note})`;
        break;
      case 'reviewEdit':
        await tx`select public.bt_review_suggested_edit(${call.editId}, ${call.approve}, ${call.note})`;
        break;
      case 'merge':
        await tx`select public.bt_merge_locations(${call.sourceId}, ${call.targetId}, ${call.reason})`;
        break;
      case 'suspend':
        await tx`select public.bt_set_suspension(${call.userId}, ${call.until}, ${call.reason})`;
        break;
      case 'role':
        await tx`select public.bt_set_role(${call.userId}, ${call.role})`;
        break;
      case 'resolveAppeal':
        await tx`select public.bt_resolve_appeal(${call.appealId}, ${call.status}, ${call.note})`;
        break;
      case 'rejectSubmission':
        await tx`select public.bt_close_submission(${call.submissionId}, 'rejected', ${call.note}, null)`;
        break;
    }
  });
  // Removed photos (e.g. privacy/copyright) are deleted from storage too.
  if (removedPhotoKeys.length) await imageStore().removePrefixes(removedPhotoKeys).catch((e) => console.error('[moderate] storage', e));
}

export async function locationIdBySlug(slug: string): Promise<string | null> {
  const clean = slug.replace(/^.*\/places\//, '').replace(/[/?#].*$/, '');
  const [row] = await asService((tx) => tx<{ id: string }[]>`select id from locations where slug = ${clean} and status = 'active'`);
  return row?.id ?? null;
}

/** A human label for what is being reported, so the report form can show context. */
export async function describeReportTarget(viewerId: string | null, type: string, id: string): Promise<{ label: string; href: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return asViewer(viewerId, async (tx) => {
    switch (type) {
      case 'location': {
        const [r] = await tx<{ name: string; slug: string }[]>`select name, slug from locations where id = ${id} and status = 'active'`;
        return r ? { label: r.name, href: `/places/${r.slug}` } : null;
      }
      case 'photo': {
        const [r] = await tx<{ name: string; slug: string; username: string }[]>`
          select l.name, l.slug, pr.username::text from photos ph join locations l on l.id = ph.location_id join profiles pr on pr.id = ph.user_id
           where ph.id = ${id} and ph.status = 'active'`;
        return r ? { label: `A photo of ${r.name} by @${r.username}`, href: `/places/${r.slug}/photos` } : null;
      }
      case 'post': {
        const [r] = await tx<{ name: string; slug: string; username: string; kind: string }[]>`
          select l.name, l.slug, pr.username::text, p.kind from posts p join locations l on l.id = p.location_id join profiles pr on pr.id = p.user_id
           where p.id = ${id} and p.status = 'active'`;
        return r ? { label: `A ${r.kind === 'review' ? 'review' : 'post'} of ${r.name} by @${r.username}`, href: `/places/${r.slug}#experiences` } : null;
      }
      case 'profile': {
        const [r] = await tx<{ username: string }[]>`select username::text from profiles where id = ${id}`;
        return r ? { label: `@${r.username}’s profile`, href: `/u/${r.username}` } : null;
      }
      case 'collection': {
        const [r] = await tx<{ title: string }[]>`select title from collections where id = ${id} and status = 'active' and is_public`;
        return r ? { label: `The collection “${r.title}”`, href: `/collections/${id}` } : null;
      }
      default:
        return null;
    }
  });
}
