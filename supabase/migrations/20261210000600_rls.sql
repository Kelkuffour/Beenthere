-- BeenThere: Row Level Security and privileges.
-- Principle: deny by default. Every table has RLS enabled; anon/authenticated get
-- only the privileges listed here. Derived columns (ratings, counts, status,
-- roles) are never writable by members.
set search_path = public, extensions;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant usage on schema public to anon, authenticated;

-- Helper functions that policies and the app may call.
grant execute on function public.bt_normalize_name(text), public.bt_normalize_text(text),
  public.bt_is_moderator(uuid), public.bt_is_admin(uuid), public.bt_can_contribute(uuid),
  public.bt_vote_target_owner(uuid, uuid)
  to anon, authenticated;
grant execute on function public.bt_get_or_create_area(int, text),
  public.bt_review_suggested_edit(uuid, boolean, text),
  public.bt_moderator_edit_location(uuid, jsonb, text),
  public.bt_moderate_content(text, uuid, text, text, uuid),
  public.bt_resolve_report(uuid, text, text),
  public.bt_set_suspension(uuid, timestamptz, text),
  public.bt_set_role(uuid, text),
  public.bt_resolve_appeal(uuid, text, text),
  public.bt_close_submission(uuid, text, text, uuid),
  public.bt_merge_locations(uuid, uuid, text),
  public.bt_duplicate_pairs(int)
  to authenticated;
-- bt_hit_rate_limit, bt_refresh_location_stats, bt_apply_location_changes and the
-- trigger functions are intentionally NOT granted: server/triggers only.

-- ---------------------------------------------------------------------------
-- Reference data: world-readable, not writable.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['countries', 'cities', 'areas', 'categories', 'rating_dimensions',
                           'category_rating_dimensions', 'photo_categories', 'facilities']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)',
                   t || '_read', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
grant select on public.profiles to anon, authenticated;
grant update (username, display_name, bio, home_city_id, avatar_key, visits_public, saved_public, onboarded)
  on public.profiles to authenticated;
create policy profiles_read on public.profiles for select to anon, authenticated using (true);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

alter table public.user_roles enable row level security;
grant select on public.user_roles to authenticated;
create policy user_roles_read on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.bt_is_moderator());

alter table public.account_moderation enable row level security;
grant select on public.account_moderation to authenticated;
create policy account_moderation_read on public.account_moderation for select to authenticated
  using (user_id = auth.uid() or public.bt_is_moderator());

-- ---------------------------------------------------------------------------
-- Locations
-- ---------------------------------------------------------------------------
alter table public.locations enable row level security;
grant select on public.locations to anon, authenticated;
grant insert (id, slug, name, category_id, country_code, city_id, area_id, address, geog, description,
              website, phone, contact_email, opening_hours, price_level, created_by)
  on public.locations to authenticated;
create policy locations_read on public.locations for select to anon, authenticated
  using (status in ('active', 'merged') or public.bt_is_moderator());
create policy locations_insert on public.locations for insert to authenticated
  with check (created_by = auth.uid() and status = 'active' and public.bt_can_contribute());
-- No member UPDATE/DELETE: changes go through suggested edits & moderator functions.

alter table public.location_facilities enable row level security;
grant select on public.location_facilities to anon, authenticated;
grant insert on public.location_facilities to authenticated;
create policy location_facilities_read on public.location_facilities for select to anon, authenticated using (true);
create policy location_facilities_insert_founder on public.location_facilities for insert to authenticated
  with check (exists (select 1 from public.locations l where l.id = location_id
                      and l.created_by = auth.uid() and l.created_at > now() - interval '1 hour'));

alter table public.location_aliases enable row level security;
grant select on public.location_aliases to anon, authenticated;
create policy location_aliases_read on public.location_aliases for select to anon, authenticated using (true);

alter table public.location_external_ids enable row level security;
grant select on public.location_external_ids to anon, authenticated;
grant insert on public.location_external_ids to authenticated;
create policy location_external_ids_read on public.location_external_ids for select to anon, authenticated using (true);
create policy location_external_ids_insert_founder on public.location_external_ids for insert to authenticated
  with check (exists (select 1 from public.locations l where l.id = location_id
                      and l.created_by = auth.uid() and l.created_at > now() - interval '1 hour'));

alter table public.location_submissions enable row level security;
grant select, insert on public.location_submissions to authenticated;
create policy location_submissions_read on public.location_submissions for select to authenticated
  using (user_id = auth.uid() or public.bt_is_moderator());
create policy location_submissions_insert on public.location_submissions for insert to authenticated
  with check (user_id = auth.uid() and status in ('closed', 'pending_review'));

alter table public.location_merges enable row level security;
grant select on public.location_merges to anon, authenticated;
create policy location_merges_read on public.location_merges for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------------
-- Contributions
-- ---------------------------------------------------------------------------
alter table public.media_uploads enable row level security;
grant select, insert on public.media_uploads to authenticated;
grant update (consumed_at) on public.media_uploads to authenticated;
create policy media_uploads_own_read on public.media_uploads for select to authenticated
  using (user_id = auth.uid());
create policy media_uploads_own_insert on public.media_uploads for insert to authenticated
  with check (user_id = auth.uid() and public.bt_can_contribute());
create policy media_uploads_own_consume on public.media_uploads for update to authenticated
  using (user_id = auth.uid() and consumed_at is null) with check (user_id = auth.uid());

alter table public.posts enable row level security;
grant select on public.posts to anon, authenticated;
grant insert (id, location_id, user_id, kind, body, visit_date, is_founding) on public.posts to authenticated;
grant update (body, visit_date, edited_at) on public.posts to authenticated;
grant delete on public.posts to authenticated;
create policy posts_read on public.posts for select to anon, authenticated
  using ((status = 'active' and exists (select 1 from public.locations l
                                         where l.id = location_id and l.status = 'active'))
         or user_id = auth.uid() or public.bt_is_moderator());
create policy posts_insert on public.posts for insert to authenticated
  with check (user_id = auth.uid() and public.bt_can_contribute()
              and exists (select 1 from public.locations l where l.id = location_id and l.status = 'active')
              and (not is_founding or exists (select 1 from public.locations l
                                               where l.id = location_id and l.created_by = auth.uid())));
create policy posts_update_own on public.posts for update to authenticated
  using (user_id = auth.uid() and status = 'active' and public.bt_can_contribute())
  with check (user_id = auth.uid());
create policy posts_delete_own on public.posts for delete to authenticated
  using (user_id = auth.uid());

alter table public.reviews enable row level security;
grant select on public.reviews to anon, authenticated;
grant insert, update (rating, would_recommend, would_return) on public.reviews to authenticated;
create policy reviews_read on public.reviews for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));  -- inherits posts RLS
create policy reviews_write_own on public.reviews for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid() and p.kind = 'review'));
create policy reviews_update_own on public.reviews for update to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid() and p.status = 'active'));

alter table public.review_ratings enable row level security;
grant select on public.review_ratings to anon, authenticated;
grant insert, delete on public.review_ratings to authenticated;
create policy review_ratings_read on public.review_ratings for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy review_ratings_insert_own on public.review_ratings for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));
create policy review_ratings_delete_own on public.review_ratings for delete to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));

alter table public.spending_reports enable row level security;
grant select on public.spending_reports to anon, authenticated;
grant insert (post_id, location_id, user_id, amount, currency, party_size, visit_date) on public.spending_reports to authenticated;
grant update (amount, party_size, visit_date) on public.spending_reports to authenticated;
grant delete on public.spending_reports to authenticated;
create policy spending_read on public.spending_reports for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy spending_insert_own on public.spending_reports for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));
create policy spending_update_own on public.spending_reports for update to authenticated
  using (user_id = auth.uid());
create policy spending_delete_own on public.spending_reports for delete to authenticated
  using (user_id = auth.uid());

alter table public.photos enable row level security;
grant select on public.photos to anon, authenticated;
grant insert (id, post_id, location_id, user_id, storage_key, width, height, dominant_color, category, caption, position)
  on public.photos to authenticated;
grant update (category, caption) on public.photos to authenticated;
grant delete on public.photos to authenticated;
create policy photos_read on public.photos for select to anon, authenticated
  using ((status = 'active' and exists (select 1 from public.posts p where p.id = post_id and p.status = 'active'))
         or user_id = auth.uid() or public.bt_is_moderator());
-- Photos can only be created from the caller's own, unused, server-processed upload.
create policy photos_insert_own on public.photos for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid())
              and exists (select 1 from public.media_uploads u
                           where u.id = photos.id and u.user_id = auth.uid()
                             and u.storage_key = photos.storage_key));
create policy photos_update_own on public.photos for update to authenticated
  using (user_id = auth.uid() and status = 'active') with check (user_id = auth.uid());
create policy photos_delete_own on public.photos for delete to authenticated
  using (user_id = auth.uid());

alter table public.visits enable row level security;
grant select on public.visits to anon, authenticated;
grant insert (user_id, location_id, visited_on), delete on public.visits to authenticated;
create policy visits_read on public.visits for select to anon, authenticated
  using (user_id = auth.uid()
         or exists (select 1 from public.profiles pr where pr.id = user_id and pr.visits_public));
create policy visits_insert_own on public.visits for insert to authenticated
  with check (user_id = auth.uid() and public.bt_can_contribute());
create policy visits_delete_own on public.visits for delete to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Engagement
-- ---------------------------------------------------------------------------
alter table public.helpful_votes enable row level security;
grant select, delete on public.helpful_votes to authenticated;
grant insert (user_id, post_id, photo_id) on public.helpful_votes to authenticated;
grant usage on sequence public.helpful_votes_id_seq to authenticated;
create policy helpful_votes_read_own on public.helpful_votes for select to authenticated
  using (user_id = auth.uid());
create policy helpful_votes_insert on public.helpful_votes for insert to authenticated
  with check (user_id = auth.uid() and public.bt_can_contribute()
              and public.bt_vote_target_owner(post_id, photo_id) is distinct from auth.uid()
              and public.bt_vote_target_owner(post_id, photo_id) is not null);
create policy helpful_votes_delete_own on public.helpful_votes for delete to authenticated
  using (user_id = auth.uid());

alter table public.saved_places enable row level security;
grant select on public.saved_places to anon, authenticated;
grant insert (user_id, location_id), delete on public.saved_places to authenticated;
create policy saved_read on public.saved_places for select to anon, authenticated
  using (user_id = auth.uid()
         or exists (select 1 from public.profiles pr where pr.id = user_id and pr.saved_public));
create policy saved_insert_own on public.saved_places for insert to authenticated
  with check (user_id = auth.uid());
create policy saved_delete_own on public.saved_places for delete to authenticated
  using (user_id = auth.uid());

alter table public.collections enable row level security;
grant select on public.collections to anon, authenticated;
grant insert (id, user_id, title, description, is_public) on public.collections to authenticated;
grant update (title, description, is_public) on public.collections to authenticated;
grant delete on public.collections to authenticated;
create policy collections_read on public.collections for select to anon, authenticated
  using ((is_public and status = 'active') or user_id = auth.uid() or public.bt_is_moderator());
create policy collections_insert_own on public.collections for insert to authenticated
  with check (user_id = auth.uid() and public.bt_can_contribute());
create policy collections_update_own on public.collections for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy collections_delete_own on public.collections for delete to authenticated
  using (user_id = auth.uid());

alter table public.collection_items enable row level security;
grant select on public.collection_items to anon, authenticated;
grant insert (collection_id, location_id, note), update (note), delete on public.collection_items to authenticated;
create policy collection_items_read on public.collection_items for select to anon, authenticated
  using (exists (select 1 from public.collections c where c.id = collection_id));  -- inherits collections RLS
create policy collection_items_write_own on public.collection_items for insert to authenticated
  with check (exists (select 1 from public.collections c where c.id = collection_id and c.user_id = auth.uid()));
create policy collection_items_update_own on public.collection_items for update to authenticated
  using (exists (select 1 from public.collections c where c.id = collection_id and c.user_id = auth.uid()));
create policy collection_items_delete_own on public.collection_items for delete to authenticated
  using (exists (select 1 from public.collections c where c.id = collection_id and c.user_id = auth.uid()));

alter table public.follows enable row level security;
grant select on public.follows to anon, authenticated;
grant insert (follower_id, followee_id), delete on public.follows to authenticated;
create policy follows_read on public.follows for select to anon, authenticated using (true);
create policy follows_insert_own on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and public.bt_can_contribute());
create policy follows_delete_own on public.follows for delete to authenticated
  using (follower_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Moderation
-- ---------------------------------------------------------------------------
alter table public.reports enable row level security;
grant select on public.reports to authenticated;
grant insert (reporter_id, target_type, location_id, post_id, photo_id, profile_id, collection_id,
              reason, details, duplicate_of) on public.reports to authenticated;
create policy reports_read on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.bt_is_moderator());
create policy reports_insert_own on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open');

alter table public.suggested_edits enable row level security;
grant select on public.suggested_edits to authenticated;
grant insert (location_id, user_id, changes, note) on public.suggested_edits to authenticated;
create policy suggested_edits_read on public.suggested_edits for select to authenticated
  using (user_id = auth.uid() or public.bt_is_moderator());
create policy suggested_edits_insert_own on public.suggested_edits for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and public.bt_can_contribute());

alter table public.moderation_actions enable row level security;
grant select on public.moderation_actions to authenticated;
create policy moderation_actions_read on public.moderation_actions for select to authenticated
  using (public.bt_is_moderator() or affected_user_id = auth.uid());

alter table public.appeals enable row level security;
grant select on public.appeals to authenticated;
grant insert (user_id, moderation_action_id, message) on public.appeals to authenticated;
create policy appeals_read on public.appeals for select to authenticated
  using (user_id = auth.uid() or public.bt_is_moderator());
create policy appeals_insert_own on public.appeals for insert to authenticated
  with check (user_id = auth.uid() and status = 'open'
              and (moderation_action_id is null or exists (
                     select 1 from public.moderation_actions a
                      where a.id = moderation_action_id and a.affected_user_id = auth.uid())));

alter table public.rate_limits enable row level security;  -- no policies: server only
