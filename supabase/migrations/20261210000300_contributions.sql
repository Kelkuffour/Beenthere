-- BeenThere: contributions — media uploads, posts (photo posts & reviews),
-- sub-ratings, spending reports, photos, visits; derived statistics.
set search_path = public, extensions;

-- Processed images waiting to be attached to a contribution. Created only by the
-- server upload pipeline after validation and metadata stripping.
create table public.media_uploads (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  storage_key    text not null unique check (storage_key ~ '^[a-z0-9/_-]+$'),
  width          int not null check (width between 1 and 10000),
  height         int not null check (height between 1 and 10000),
  dominant_color text not null check (dominant_color ~ '^#[0-9a-f]{6}$'),
  bytes          int not null check (bytes > 0),
  consumed_at    timestamptz,
  created_at     timestamptz not null default now()
);
create index media_uploads_user_idx on public.media_uploads (user_id, created_at desc);
create index media_uploads_unconsumed_idx on public.media_uploads (created_at) where consumed_at is null;

-- A post is one visitor experience at one place: either a photo post or a review.
create table public.posts (
  id            uuid primary key default gen_random_uuid(),
  location_id   uuid not null references public.locations(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  kind          text not null check (kind in ('photos', 'review')),
  body          text check (char_length(body) <= 4000),
  visit_date    date check (visit_date >= date '1990-01-01'),
  is_founding   boolean not null default false,
  status        text not null default 'active' check (status in ('active', 'hidden', 'removed')),
  helpful_count int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  edited_at     timestamptz
);
create index posts_location_idx on public.posts (location_id, created_at desc, id desc) where status = 'active';
create index posts_feed_idx     on public.posts (created_at desc, id desc) where status = 'active';
create index posts_user_idx     on public.posts (user_id, created_at desc);
create trigger posts_touch before update on public.posts
  for each row execute function public.bt_touch_updated_at();

create table public.reviews (
  post_id         uuid primary key references public.posts(id) on delete cascade,
  rating          smallint not null check (rating between 1 and 5),
  would_recommend boolean,
  would_return    boolean
);

create table public.review_ratings (
  post_id   uuid not null references public.reviews(post_id) on delete cascade,
  dimension text not null references public.rating_dimensions(slug),
  score     smallint not null check (score between 1 and 5),
  primary key (post_id, dimension)
);

create table public.spending_reports (
  post_id     uuid primary key references public.posts(id) on delete cascade,
  location_id uuid not null references public.locations(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  amount      numeric(12, 2) not null check (amount > 0 and amount < 10000000),
  currency    char(3) not null check (currency ~ '^[A-Z]{3}$'),
  party_size  smallint not null check (party_size between 1 and 50),
  per_person  numeric(12, 2) generated always as (round(amount / party_size, 2)) stored,
  visit_date  date not null,
  created_at  timestamptz not null default now()
);
create index spending_location_idx on public.spending_reports (location_id, visit_date desc);

create table public.photos (
  id             uuid primary key,  -- equals the media_uploads id it was created from
  post_id        uuid not null references public.posts(id) on delete cascade,
  location_id    uuid not null references public.locations(id) on delete cascade,
  user_id        uuid not null references public.profiles(id) on delete cascade,
  storage_key    text not null check (storage_key ~ '^[a-z0-9/_-]+$'),
  width          int not null,
  height         int not null,
  dominant_color text not null check (dominant_color ~ '^#[0-9a-f]{6}$'),
  category       text not null default 'other' references public.photo_categories(slug),
  caption        text check (char_length(caption) <= 300),
  position       smallint not null default 0,
  status         text not null default 'active' check (status in ('active', 'hidden', 'removed')),
  helpful_count  int not null default 0,
  created_at     timestamptz not null default now()
);
create index photos_location_idx on public.photos (location_id, created_at desc, id desc) where status = 'active';
create index photos_location_cat_idx on public.photos (location_id, category, created_at desc) where status = 'active';
create index photos_recent_idx on public.photos (created_at desc, id desc) where status = 'active';
create index photos_post_idx on public.photos (post_id, position);
create index photos_user_idx on public.photos (user_id, created_at desc);

alter table public.locations
  add constraint locations_cover_photo_fk foreign key (cover_photo_id)
  references public.photos(id) on delete set null;

-- "Been there" marks. Posts create one automatically; people can also add one.
create table public.visits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  location_id uuid not null references public.locations(id) on delete cascade,
  visited_on  date not null default current_date check (visited_on >= date '1990-01-01'),
  created_at  timestamptz not null default now(),
  unique (user_id, location_id, visited_on)
);
create index visits_location_idx on public.visits (location_id, visited_on desc);
create index visits_user_idx on public.visits (user_id, visited_on desc);

-- ---------------------------------------------------------------------------
-- Derived statistics
--
-- Rating aggregation (documented in docs/03-database.md):
--   rating_avg   = mean of each reviewer's MOST RECENT active review
--                  (latest visit_date, then latest created_at). Repeat visits
--                  update a person's say; they never add extra weight.
--   rating_count = number of distinct reviewers counted in rating_avg.
--   review_count = all active reviews, including repeat visits.
-- Cover photo = most useful recent photograph, not the first upload:
--   helpful votes + 3 if taken in the last 180 days + 1 for exterior/interior/
--   view/food shots; ties go to the newest.
-- ---------------------------------------------------------------------------

create or replace function public.bt_refresh_location_stats(p_location_id uuid)
returns void language plpgsql security definer
set search_path = public as $$
begin
  if p_location_id is null or current_setting('bt.skip_stats', true) = 'on' then
    return;
  end if;
  with latest as (
    select distinct on (p.user_id) r.rating
      from public.posts p join public.reviews r on r.post_id = p.id
     where p.location_id = p_location_id and p.status = 'active'
     order by p.user_id, p.visit_date desc nulls last, p.created_at desc
  )
  update public.locations l set
    rating_avg   = (select round(avg(rating)::numeric, 2) from latest),
    rating_count = (select count(*) from latest),
    review_count = (select count(*) from public.posts p
                     where p.location_id = l.id and p.status = 'active' and p.kind = 'review'),
    post_count   = (select count(*) from public.posts p
                     where p.location_id = l.id and p.status = 'active'),
    photo_count  = (select count(*) from public.photos ph
                     join public.posts p on p.id = ph.post_id and p.status = 'active'
                     where ph.location_id = l.id and ph.status = 'active'),
    save_count   = (select count(*) from public.saved_places s where s.location_id = l.id),
    cover_photo_id = (
      select ph.id from public.photos ph
        join public.posts p on p.id = ph.post_id and p.status = 'active'
       where ph.location_id = l.id and ph.status = 'active'
       order by ph.helpful_count
                + case when ph.created_at > now() - interval '180 days' then 3 else 0 end
                + case when ph.category in ('exterior', 'interior', 'view', 'food') then 1 else 0 end desc,
                ph.created_at desc
       limit 1),
    last_activity_at = greatest(l.created_at,
      coalesce((select max(p.created_at) from public.posts p
                 where p.location_id = l.id and p.status = 'active'), l.created_at))
  where l.id = p_location_id;
end $$;

create or replace function public.bt_stats_trigger()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  if tg_table_name = 'reviews' then
    if tg_op <> 'INSERT' then
      perform public.bt_refresh_location_stats((select location_id from public.posts where id = old.post_id));
    end if;
    if tg_op <> 'DELETE' then
      perform public.bt_refresh_location_stats((select location_id from public.posts where id = new.post_id));
    end if;
  else
    if tg_op <> 'INSERT' then perform public.bt_refresh_location_stats(old.location_id); end if;
    if tg_op <> 'DELETE' and (tg_op = 'INSERT' or new.location_id is distinct from old.location_id) then
      perform public.bt_refresh_location_stats(new.location_id);
    end if;
  end if;
  return null;
end $$;

create trigger posts_stats after insert or update of status, visit_date, location_id or delete
  on public.posts for each row execute function public.bt_stats_trigger();
create trigger reviews_stats after insert or update or delete
  on public.reviews for each row execute function public.bt_stats_trigger();
create trigger photos_stats after insert or update of status, helpful_count, category, location_id or delete
  on public.photos for each row execute function public.bt_stats_trigger();

-- Every post records a visit for its author.
create or replace function public.bt_post_visit_trigger()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  insert into public.visits (user_id, location_id, visited_on)
  values (new.user_id, new.location_id, coalesce(new.visit_date, current_date))
  on conflict do nothing;
  return null;
end $$;
create trigger posts_record_visit after insert on public.posts
  for each row execute function public.bt_post_visit_trigger();

-- Reject future visit dates (CHECK constraints cannot reference current_date).
create or replace function public.bt_no_future_dates()
returns trigger language plpgsql set search_path = public as $$
declare d date;
begin
  d := case tg_table_name
         when 'posts' then new.visit_date
         when 'visits' then new.visited_on
         when 'spending_reports' then new.visit_date end;
  if d is not null and d > current_date + 1 then
    raise exception 'visit date cannot be in the future' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger posts_no_future before insert or update of visit_date on public.posts
  for each row execute function public.bt_no_future_dates();
create trigger visits_no_future before insert or update on public.visits
  for each row execute function public.bt_no_future_dates();
create trigger spending_no_future before insert or update on public.spending_reports
  for each row execute function public.bt_no_future_dates();

-- Spending stays consistent with its post (same author, place and currency).
create or replace function public.bt_spending_consistency()
returns trigger language plpgsql security definer
set search_path = public as $$
declare p record; v_currency char(3);
begin
  select location_id, user_id into p from public.posts where id = new.post_id;
  select c.currency into v_currency
    from public.locations l join public.countries c on c.code = l.country_code
   where l.id = p.location_id;
  new.location_id := p.location_id;
  new.user_id := p.user_id;
  new.currency := v_currency;
  return new;
end $$;
create trigger spending_consistency before insert or update on public.spending_reports
  for each row execute function public.bt_spending_consistency();

-- Photos inherit place and author from their post; prevents cross-wiring.
create or replace function public.bt_photo_consistency()
returns trigger language plpgsql security definer
set search_path = public as $$
declare p record;
begin
  select location_id, user_id into p from public.posts where id = new.post_id;
  if p is null then raise exception 'post not found' using errcode = '23503'; end if;
  new.location_id := p.location_id;
  new.user_id := p.user_id;
  return new;
end $$;
create trigger photos_consistency before insert or update of post_id on public.photos
  for each row execute function public.bt_photo_consistency();
