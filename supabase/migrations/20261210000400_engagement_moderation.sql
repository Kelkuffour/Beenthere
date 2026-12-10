-- BeenThere: engagement (votes, saves, collections, follows) and moderation
-- (reports, suggested edits, audit trail, merges, appeals, rate limits).
set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Engagement
-- ---------------------------------------------------------------------------

create table public.helpful_votes (
  id         bigserial primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  post_id    uuid references public.posts(id) on delete cascade,
  photo_id   uuid references public.photos(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, photo_id) = 1),
  unique (user_id, post_id),
  unique (user_id, photo_id)
);
create index helpful_votes_post_idx  on public.helpful_votes (post_id) where post_id is not null;
create index helpful_votes_photo_idx on public.helpful_votes (photo_id) where photo_id is not null;
create index helpful_votes_recent_idx on public.helpful_votes (created_at desc);

create or replace function public.bt_helpful_counter()
returns trigger language plpgsql security definer
set search_path = public as $$
declare d int := case when tg_op = 'INSERT' then 1 else -1 end;
        r public.helpful_votes;
begin
  r := case when tg_op = 'INSERT' then new else old end;
  if r.post_id is not null then
    update public.posts set helpful_count = greatest(0, helpful_count + d) where id = r.post_id;
  else
    update public.photos set helpful_count = greatest(0, helpful_count + d) where id = r.photo_id;
  end if;
  return null;
end $$;
create trigger helpful_votes_count after insert or delete on public.helpful_votes
  for each row execute function public.bt_helpful_counter();

-- People cannot mark their own contributions helpful.
create or replace function public.bt_vote_target_owner(p_post uuid, p_photo uuid)
returns uuid language sql stable security definer
set search_path = public as $$
  select coalesce((select user_id from public.posts where id = p_post),
                  (select user_id from public.photos where id = p_photo))
$$;

create table public.saved_places (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  location_id uuid not null references public.locations(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, location_id)
);
create index saved_places_location_idx on public.saved_places (location_id);
create index saved_places_user_idx on public.saved_places (user_id, created_at desc);

create or replace function public.bt_saves_trigger()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  update public.locations
     set save_count = (select count(*) from public.saved_places s
                        where s.location_id = coalesce(new.location_id, old.location_id))
   where id = coalesce(new.location_id, old.location_id);
  return null;
end $$;
create trigger saved_places_count after insert or delete on public.saved_places
  for each row execute function public.bt_saves_trigger();

create table public.collections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 80),
  description text check (char_length(description) <= 500),
  is_public   boolean not null default false,
  status      text not null default 'active' check (status in ('active', 'hidden')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index collections_user_idx on public.collections (user_id, updated_at desc);
create index collections_public_idx on public.collections (updated_at desc) where is_public and status = 'active';
create trigger collections_touch before update on public.collections
  for each row execute function public.bt_touch_updated_at();

create table public.collection_items (
  collection_id uuid not null references public.collections(id) on delete cascade,
  location_id   uuid not null references public.locations(id) on delete cascade,
  note          text check (char_length(note) <= 280),
  added_at      timestamptz not null default now(),
  primary key (collection_id, location_id)
);
create index collection_items_location_idx on public.collection_items (location_id);

create or replace function public.bt_collection_touch()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  update public.collections set updated_at = now()
   where id = coalesce(new.collection_id, old.collection_id);
  return null;
end $$;
create trigger collection_items_touch after insert or delete on public.collection_items
  for each row execute function public.bt_collection_touch();

create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followee_id uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

-- ---------------------------------------------------------------------------
-- Moderation & governance
-- ---------------------------------------------------------------------------

create table public.reports (
  id              uuid primary key default gen_random_uuid(),
  reporter_id     uuid references public.profiles(id) on delete set null,
  contact_email   text check (contact_email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  target_type     text not null check (target_type in ('location', 'post', 'photo', 'profile', 'collection')),
  location_id     uuid references public.locations(id) on delete cascade,
  post_id         uuid references public.posts(id) on delete cascade,
  photo_id        uuid references public.photos(id) on delete cascade,
  profile_id      uuid references public.profiles(id) on delete cascade,
  collection_id   uuid references public.collections(id) on delete cascade,
  reason          text not null check (reason in ('spam', 'promotional', 'inappropriate', 'harassment',
                    'stolen_image', 'copyright', 'privacy', 'incorrect_info', 'duplicate',
                    'closed', 'fake_review', 'other')),
  details         text check (char_length(details) <= 2000),
  duplicate_of    uuid references public.locations(id) on delete set null,
  status          text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  resolved_by     uuid references public.profiles(id) on delete set null,
  resolved_at     timestamptz,
  resolution_note text,
  created_at      timestamptz not null default now(),
  check (num_nonnulls(location_id, post_id, photo_id, profile_id, collection_id) = 1),
  check (
    (target_type = 'location'   and location_id   is not null) or
    (target_type = 'post'       and post_id       is not null) or
    (target_type = 'photo'      and photo_id      is not null) or
    (target_type = 'profile'    and profile_id    is not null) or
    (target_type = 'collection' and collection_id is not null)),
  check (reporter_id is not null or contact_email is not null)
);
create index reports_open_idx on public.reports (created_at) where status = 'open';
create unique index reports_one_open_per_reporter on public.reports
  (reporter_id, target_type, coalesce(location_id, post_id, photo_id, profile_id, collection_id))
  where status = 'open' and reporter_id is not null;

create table public.suggested_edits (
  id          uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  user_id     uuid references public.profiles(id) on delete set null,
  changes     jsonb not null check (jsonb_typeof(changes) = 'object' and changes <> '{}'::jsonb),
  note        text check (char_length(note) <= 1000),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at  timestamptz not null default now()
);
create index suggested_edits_pending on public.suggested_edits (created_at) where status = 'pending';
create index suggested_edits_location on public.suggested_edits (location_id, created_at desc);

-- Append-only audit trail.
create table public.moderation_actions (
  id               bigserial primary key,
  moderator_id     uuid references public.profiles(id) on delete set null,
  action           text not null,
  target_type      text not null,
  target_id        text not null,
  affected_user_id uuid references public.profiles(id) on delete set null,
  reason           text,
  details          jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now()
);
create index moderation_actions_recent on public.moderation_actions (created_at desc);
create index moderation_actions_affected on public.moderation_actions (affected_user_id, created_at desc);

create table public.location_merges (
  id                 bigserial primary key,
  source_location_id uuid not null references public.locations(id),
  target_location_id uuid not null references public.locations(id),
  source_name        text not null,
  source_created_by  uuid references public.profiles(id) on delete set null,
  merged_by          uuid references public.profiles(id) on delete set null,
  reason             text,
  summary            jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now()
);

create table public.appeals (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references public.profiles(id) on delete cascade,
  moderation_action_id bigint references public.moderation_actions(id) on delete set null,
  message              text not null check (char_length(message) between 20 and 2000),
  status               text not null default 'open' check (status in ('open', 'upheld', 'overturned')),
  resolved_by          uuid references public.profiles(id) on delete set null,
  resolved_at          timestamptz,
  resolution_note      text,
  created_at           timestamptz not null default now()
);
create index appeals_open on public.appeals (created_at) where status = 'open';
create unique index appeals_one_open_per_action on public.appeals (user_id, moderation_action_id)
  where status = 'open';

-- Fixed-window rate limiting without extra infrastructure.
create table public.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  hits         int not null default 0,
  primary key (key, window_start)
);

create or replace function public.bt_hit_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer
set search_path = public as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds);
  n int;
begin
  insert into public.rate_limits as rl (key, window_start, hits) values (p_key, w, 1)
  on conflict (key, window_start) do update set hits = rl.hits + 1
  returning hits into n;
  return n <= p_limit;
end $$;
