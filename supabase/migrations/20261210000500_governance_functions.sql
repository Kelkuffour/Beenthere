-- BeenThere: moderation & governance functions. All SECURITY DEFINER, all check
-- the caller's role inside the database, all write to the audit trail.
set search_path = public, extensions;

create or replace function public.bt_require_moderator()
returns void language plpgsql stable security definer
set search_path = public as $$
begin
  if not public.bt_is_moderator() then
    raise exception 'moderator role required' using errcode = '42501';
  end if;
end $$;

create or replace function public.bt_log_action(
  p_action text, p_target_type text, p_target_id text,
  p_affected uuid, p_reason text, p_details jsonb default '{}'::jsonb)
returns bigint language plpgsql security definer
set search_path = public as $$
declare v_id bigint;
begin
  insert into public.moderation_actions (moderator_id, action, target_type, target_id, affected_user_id, reason, details)
  values (auth.uid(), p_action, p_target_type, p_target_id, p_affected, p_reason, coalesce(p_details, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Location edits (used by approved suggestions and moderator corrections)
-- ---------------------------------------------------------------------------
create or replace function public.bt_apply_location_changes(p_location_id uuid, p_changes jsonb)
returns void language plpgsql security definer
set search_path = public, extensions as $$
declare
  l public.locations;
  v_cat int;
  v_area int;
begin
  select * into l from public.locations where id = p_location_id for update;
  if l.id is null then raise exception 'location not found' using errcode = 'P0002'; end if;

  if p_changes ? 'name' and btrim(p_changes ->> 'name') <> l.name then
    insert into public.location_aliases (location_id, alias, source)
    values (l.id, l.name, 'rename') on conflict do nothing;
    update public.locations set name = btrim(p_changes ->> 'name') where id = l.id;
  end if;
  if p_changes ? 'category' then
    select id into v_cat from public.categories where slug = p_changes ->> 'category' and is_active;
    if v_cat is null then raise exception 'unknown category' using errcode = '22023'; end if;
    update public.locations set category_id = v_cat where id = l.id;
  end if;
  if p_changes ? 'area' then
    v_area := public.bt_get_or_create_area(l.city_id, p_changes ->> 'area');
    update public.locations set area_id = v_area where id = l.id;
  end if;
  if p_changes ? 'address'       then update public.locations set address       = nullif(btrim(p_changes ->> 'address'), '') where id = l.id; end if;
  if p_changes ? 'description'   then update public.locations set description   = nullif(btrim(p_changes ->> 'description'), '') where id = l.id; end if;
  if p_changes ? 'website'       then update public.locations set website       = nullif(btrim(p_changes ->> 'website'), '') where id = l.id; end if;
  if p_changes ? 'phone'         then update public.locations set phone         = nullif(btrim(p_changes ->> 'phone'), '') where id = l.id; end if;
  if p_changes ? 'contact_email' then update public.locations set contact_email = nullif(btrim(p_changes ->> 'contact_email'), '') where id = l.id; end if;
  if p_changes ? 'price_level'   then update public.locations set price_level   = (p_changes ->> 'price_level')::smallint where id = l.id; end if;
  if p_changes ? 'opening_hours' then
    update public.locations set opening_hours = case when jsonb_typeof(p_changes -> 'opening_hours') = 'object'
                                                     then p_changes -> 'opening_hours' end
     where id = l.id;
  end if;
  if p_changes ? 'lat' and p_changes ? 'lng' then
    update public.locations
       set geog = st_setsrid(st_makepoint((p_changes ->> 'lng')::float8, (p_changes ->> 'lat')::float8), 4326)::geography
     where id = l.id;
  end if;
  if p_changes ? 'facilities' and jsonb_typeof(p_changes -> 'facilities') = 'array' then
    delete from public.location_facilities where location_id = l.id;
    insert into public.location_facilities (location_id, facility)
    select l.id, f from jsonb_array_elements_text(p_changes -> 'facilities') f
     where exists (select 1 from public.facilities where slug = f)
    on conflict do nothing;
  end if;
end $$;

create or replace function public.bt_review_suggested_edit(p_edit_id uuid, p_approve boolean, p_note text)
returns bigint language plpgsql security definer
set search_path = public as $$
declare e public.suggested_edits;
begin
  perform public.bt_require_moderator();
  select * into e from public.suggested_edits where id = p_edit_id for update;
  if e.id is null or e.status <> 'pending' then
    raise exception 'edit not pending' using errcode = '22023';
  end if;
  if p_approve then
    perform public.bt_apply_location_changes(e.location_id, e.changes);
  end if;
  update public.suggested_edits
     set status = case when p_approve then 'approved' else 'rejected' end,
         reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note
   where id = e.id;
  return public.bt_log_action(case when p_approve then 'edit.approve' else 'edit.reject' end,
                              'location', e.location_id::text, e.user_id, p_note,
                              jsonb_build_object('edit_id', e.id, 'changes', e.changes));
end $$;

create or replace function public.bt_moderator_edit_location(p_location_id uuid, p_changes jsonb, p_reason text)
returns bigint language plpgsql security definer
set search_path = public as $$
begin
  perform public.bt_require_moderator();
  perform public.bt_apply_location_changes(p_location_id, p_changes);
  return public.bt_log_action('location.correct', 'location', p_location_id::text, null, p_reason,
                              jsonb_build_object('changes', p_changes));
end $$;

-- ---------------------------------------------------------------------------
-- Content moderation: hide / remove / restore posts, photos, locations, collections
-- ---------------------------------------------------------------------------
create or replace function public.bt_moderate_content(
  p_target_type text, p_target_id uuid, p_action text, p_reason text, p_report_id uuid default null)
returns bigint language plpgsql security definer
set search_path = public as $$
declare
  v_status   text;
  v_affected uuid;
  v_log      bigint;
begin
  perform public.bt_require_moderator();
  if p_action not in ('hide', 'remove', 'restore') then
    raise exception 'unknown action' using errcode = '22023';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'a reason is required' using errcode = '22023';
  end if;

  case p_target_type
    when 'post' then
      v_status := case p_action when 'hide' then 'hidden' when 'remove' then 'removed' else 'active' end;
      update public.posts set status = v_status where id = p_target_id returning user_id into v_affected;
    when 'photo' then
      v_status := case p_action when 'hide' then 'hidden' when 'remove' then 'removed' else 'active' end;
      update public.photos set status = v_status where id = p_target_id returning user_id into v_affected;
    when 'location' then
      v_status := case p_action when 'restore' then 'active' else 'removed' end;
      update public.locations set status = v_status where id = p_target_id and status <> 'merged'
      returning created_by into v_affected;
    when 'collection' then
      v_status := case p_action when 'restore' then 'active' else 'hidden' end;
      update public.collections set status = v_status where id = p_target_id returning user_id into v_affected;
    else
      raise exception 'unsupported target' using errcode = '22023';
  end case;
  if not found then raise exception 'target not found' using errcode = 'P0002'; end if;

  v_log := public.bt_log_action('content.' || p_action, p_target_type, p_target_id::text, v_affected, p_reason,
                                jsonb_build_object('report_id', p_report_id));
  if p_report_id is not null then
    update public.reports set status = 'actioned', resolved_by = auth.uid(), resolved_at = now(),
                              resolution_note = p_reason
     where id = p_report_id and status = 'open';
  end if;
  return v_log;
end $$;

create or replace function public.bt_resolve_report(p_report_id uuid, p_status text, p_note text)
returns bigint language plpgsql security definer
set search_path = public as $$
declare r public.reports;
begin
  perform public.bt_require_moderator();
  if p_status not in ('actioned', 'dismissed') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  update public.reports set status = p_status, resolved_by = auth.uid(), resolved_at = now(),
                            resolution_note = p_note
   where id = p_report_id and status = 'open' returning * into r;
  if r.id is null then raise exception 'report not open' using errcode = '22023'; end if;
  return public.bt_log_action('report.' || p_status, 'report', r.id::text, null, p_note,
                              jsonb_build_object('reason', r.reason, 'target_type', r.target_type));
end $$;

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------
create or replace function public.bt_set_suspension(p_user_id uuid, p_until timestamptz, p_reason text)
returns bigint language plpgsql security definer
set search_path = public as $$
begin
  perform public.bt_require_moderator();
  if p_user_id = auth.uid() then raise exception 'cannot suspend yourself' using errcode = '22023'; end if;
  if public.bt_is_moderator(p_user_id) and not public.bt_is_admin() then
    raise exception 'only admins can suspend moderators' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'a reason is required' using errcode = '22023';
  end if;
  insert into public.account_moderation (user_id, suspended_until, reason, updated_by, updated_at)
  values (p_user_id, p_until, p_reason, auth.uid(), now())
  on conflict (user_id) do update
    set suspended_until = excluded.suspended_until, reason = excluded.reason,
        updated_by = excluded.updated_by, updated_at = now();
  return public.bt_log_action(case when p_until is null or p_until <= now() then 'account.unsuspend'
                                   else 'account.suspend' end,
                              'profile', p_user_id::text, p_user_id, p_reason,
                              jsonb_build_object('until', p_until));
end $$;

create or replace function public.bt_set_role(p_user_id uuid, p_role text)
returns bigint language plpgsql security definer
set search_path = public as $$
begin
  if not public.bt_is_admin() then raise exception 'admin role required' using errcode = '42501'; end if;
  if p_role is null then
    delete from public.user_roles where user_id = p_user_id;
  elsif p_role in ('moderator', 'admin') then
    insert into public.user_roles (user_id, role, granted_by) values (p_user_id, p_role, auth.uid())
    on conflict (user_id) do update set role = excluded.role, granted_by = excluded.granted_by, granted_at = now();
  else
    raise exception 'invalid role' using errcode = '22023';
  end if;
  return public.bt_log_action('account.role', 'profile', p_user_id::text, p_user_id, null,
                              jsonb_build_object('role', p_role));
end $$;

create or replace function public.bt_resolve_appeal(p_appeal_id uuid, p_status text, p_note text)
returns bigint language plpgsql security definer
set search_path = public as $$
declare a public.appeals;
begin
  perform public.bt_require_moderator();
  if p_status not in ('upheld', 'overturned') then raise exception 'invalid status' using errcode = '22023'; end if;
  update public.appeals set status = p_status, resolved_by = auth.uid(), resolved_at = now(), resolution_note = p_note
   where id = p_appeal_id and status = 'open' returning * into a;
  if a.id is null then raise exception 'appeal not open' using errcode = '22023'; end if;
  return public.bt_log_action('appeal.' || p_status, 'appeal', a.id::text, a.user_id, p_note,
                              jsonb_build_object('moderation_action_id', a.moderation_action_id));
end $$;

create or replace function public.bt_close_submission(p_submission_id uuid, p_status text, p_note text, p_location_id uuid)
returns bigint language plpgsql security definer
set search_path = public as $$
declare s public.location_submissions;
begin
  perform public.bt_require_moderator();
  if p_status not in ('approved', 'rejected', 'closed') then raise exception 'invalid status' using errcode = '22023'; end if;
  update public.location_submissions
     set status = p_status, reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note,
         location_id = coalesce(p_location_id, location_id)
   where id = p_submission_id returning * into s;
  if s.id is null then raise exception 'submission not found' using errcode = 'P0002'; end if;
  return public.bt_log_action('submission.' || p_status, 'location_submission', s.id::text, s.user_id, p_note,
                              jsonb_build_object('location_id', p_location_id));
end $$;

-- ---------------------------------------------------------------------------
-- Merging duplicate locations — lossless.
-- ---------------------------------------------------------------------------
create or replace function public.bt_merge_locations(p_source uuid, p_target uuid, p_reason text)
returns bigint language plpgsql security definer
set search_path = public, extensions as $$
declare
  s public.locations;
  t public.locations;
  n_posts int; n_photos int; n_spend int; n_visits int; n_saves int; n_items int;
  v_summary jsonb;
  v_merge_id bigint;
begin
  perform public.bt_require_moderator();
  if p_source = p_target then raise exception 'cannot merge a place into itself' using errcode = '22023'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'a reason is required' using errcode = '22023';
  end if;

  -- Lock both rows in a stable order to avoid deadlocks between concurrent merges.
  perform 1 from public.locations where id in (p_source, p_target) order by id for update;
  select * into s from public.locations where id = p_source;
  select * into t from public.locations where id = p_target;
  if s.id is null or t.id is null then raise exception 'location not found' using errcode = 'P0002'; end if;
  if s.status <> 'active' or t.status <> 'active' then
    raise exception 'both locations must be active' using errcode = '22023';
  end if;

  perform set_config('bt.skip_stats', 'on', true);

  update public.posts set location_id = p_target where location_id = p_source;
  get diagnostics n_posts = row_count;
  update public.photos set location_id = p_target where location_id = p_source;
  get diagnostics n_photos = row_count;
  update public.spending_reports set location_id = p_target where location_id = p_source;
  get diagnostics n_spend = row_count;

  update public.visits v set location_id = p_target
   where v.location_id = p_source
     and not exists (select 1 from public.visits v2
                      where v2.user_id = v.user_id and v2.location_id = p_target and v2.visited_on = v.visited_on);
  get diagnostics n_visits = row_count;
  delete from public.visits where location_id = p_source;

  insert into public.saved_places (user_id, location_id, created_at)
  select user_id, p_target, created_at from public.saved_places where location_id = p_source
  on conflict do nothing;
  get diagnostics n_saves = row_count;
  delete from public.saved_places where location_id = p_source;

  insert into public.collection_items (collection_id, location_id, note, added_at)
  select collection_id, p_target, note, added_at from public.collection_items where location_id = p_source
  on conflict do nothing;
  get diagnostics n_items = row_count;
  delete from public.collection_items where location_id = p_source;

  insert into public.location_aliases (location_id, alias, source)
  values (p_target, s.name, 'merge') on conflict do nothing;
  insert into public.location_aliases (location_id, alias, source)
  select p_target, alias, 'merge' from public.location_aliases where location_id = p_source
  on conflict do nothing;
  update public.location_external_ids set location_id = p_target where location_id = p_source;
  insert into public.location_facilities (location_id, facility)
  select p_target, facility from public.location_facilities where location_id = p_source
  on conflict do nothing;
  update public.reports set location_id = p_target where location_id = p_source and status = 'open';
  update public.suggested_edits set location_id = p_target where location_id = p_source and status = 'pending';

  -- The earliest discovery keeps founding credit; gaps are filled from the source.
  update public.locations set
    created_by    = case when s.created_at < t.created_at and s.created_by is not null then s.created_by else t.created_by end,
    created_at    = least(s.created_at, t.created_at),
    address       = coalesce(t.address, s.address),
    description   = coalesce(t.description, s.description),
    website       = coalesce(t.website, s.website),
    phone         = coalesce(t.phone, s.phone),
    contact_email = coalesce(t.contact_email, s.contact_email),
    opening_hours = coalesce(t.opening_hours, s.opening_hours),
    price_level   = coalesce(t.price_level, s.price_level)
  where id = p_target;

  update public.locations set status = 'merged', merged_into = p_target,
         rating_avg = null, rating_count = 0, review_count = 0, photo_count = 0,
         post_count = 0, save_count = 0, cover_photo_id = null
   where id = p_source;
  -- Earlier merges that pointed at the source now point at the target.
  update public.locations set merged_into = p_target where merged_into = p_source and status = 'merged';

  perform set_config('bt.skip_stats', 'off', true);
  perform public.bt_refresh_location_stats(p_target);

  v_summary := jsonb_build_object('posts', n_posts, 'photos', n_photos, 'spending_reports', n_spend,
                                  'visits', n_visits, 'saves', n_saves, 'collection_items', n_items);
  insert into public.location_merges (source_location_id, target_location_id, source_name, source_created_by,
                                      merged_by, reason, summary)
  values (p_source, p_target, s.name, s.created_by, auth.uid(), p_reason, v_summary)
  returning id into v_merge_id;

  perform public.bt_log_action('location.merge', 'location', p_target::text, null, p_reason,
                               v_summary || jsonb_build_object('source', p_source, 'merge_id', v_merge_id));
  return v_merge_id;
end $$;

-- Duplicate pairs for moderators: close together with similar names.
create or replace function public.bt_duplicate_pairs(p_limit int default 50)
returns table (a_id uuid, b_id uuid, a_name text, b_name text, distance_m float8, name_similarity real)
language plpgsql stable security definer
set search_path = public, extensions as $$
begin
  perform public.bt_require_moderator();
  return query
  select a.id, b.id, a.name, b.name, st_distance(a.geog, b.geog), similarity(a.name_normalized, b.name_normalized)
    from public.locations a
    join public.locations b
      on a.id < b.id and b.status = 'active'
     and st_dwithin(a.geog, b.geog, 250)
     and similarity(a.name_normalized, b.name_normalized) >= 0.45
   where a.status = 'active'
   order by similarity(a.name_normalized, b.name_normalized) desc, st_distance(a.geog, b.geog)
   limit p_limit;
end $$;
