-- BeenThere: community locations, aliases, external ids, submissions.
set search_path = public, extensions;

create table public.locations (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name               text not null check (char_length(btrim(name)) between 2 and 120),
  name_normalized    text not null default '',
  category_id        int not null references public.categories(id),
  country_code       char(2) not null references public.countries(code),
  city_id            int not null references public.cities(id),
  area_id            int not null references public.areas(id),
  address            text check (char_length(address) <= 200),
  address_normalized text,
  geog               geography(Point, 4326) not null,
  -- ~45 m box used by the exclusion constraint below.
  dedupe_box         geometry(Polygon, 4326)
                       generated always as (st_expand(geog::geometry, 0.0004)) stored,
  description        text check (char_length(description) <= 1000),
  website            text check (website ~* '^https?://[^\s]+$' and char_length(website) <= 300),
  phone              text check (phone ~ '^[0-9 +()-]{6,24}$'),
  contact_email      text check (contact_email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' and char_length(contact_email) <= 200),
  opening_hours      jsonb check (opening_hours is null or jsonb_typeof(opening_hours) = 'object'),
  price_level        smallint check (price_level between 1 and 4),
  status             text not null default 'active' check (status in ('active', 'merged', 'removed')),
  merged_into        uuid references public.locations(id),
  created_by         uuid references public.profiles(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- Derived statistics: written only by SECURITY DEFINER triggers.
  rating_avg         numeric(3, 2),
  rating_count       int not null default 0,
  review_count       int not null default 0,
  photo_count        int not null default 0,
  post_count         int not null default 0,
  save_count         int not null default 0,
  cover_photo_id     uuid,
  last_activity_at   timestamptz not null default now(),
  search_vector      tsvector,
  check ((status = 'merged') = (merged_into is not null)),
  check (merged_into is null or merged_into <> id),
  -- Database-level duplicate guarantee: two active places with the same
  -- normalised name can never sit within ~45 m of each other.
  constraint locations_no_same_name_nearby
    exclude using gist (name_normalized with =, dedupe_box with &&) where (status = 'active')
);

create index locations_geog_idx        on public.locations using gist (geog);
create index locations_name_trgm_idx   on public.locations using gin (name_normalized gin_trgm_ops);
create index locations_search_idx      on public.locations using gin (search_vector);
create index locations_city_cat_idx    on public.locations (city_id, category_id) where status = 'active';
create index locations_area_idx        on public.locations (area_id) where status = 'active';
create index locations_created_idx     on public.locations (created_at desc, id desc) where status = 'active';
create index locations_activity_idx    on public.locations (last_activity_at desc, id desc) where status = 'active';
create index locations_created_by_idx  on public.locations (created_by);

create table public.location_facilities (
  location_id uuid not null references public.locations(id) on delete cascade,
  facility    text not null references public.facilities(slug) on delete cascade,
  primary key (location_id, facility)
);

create table public.location_aliases (
  id               bigserial primary key,
  location_id      uuid not null references public.locations(id) on delete cascade,
  alias            text not null check (char_length(alias) between 2 and 120),
  alias_normalized text generated always as (public.bt_normalize_name(alias)) stored,
  source           text not null check (source in ('merge', 'moderator', 'rename')),
  created_at       timestamptz not null default now(),
  unique (location_id, alias_normalized)
);
create index location_aliases_trgm on public.location_aliases using gin (alias_normalized gin_trgm_ops);

create table public.location_external_ids (
  location_id uuid not null references public.locations(id) on delete cascade,
  provider    text not null check (provider ~ '^[a-z_]{2,24}$'),
  external_id text not null check (char_length(external_id) between 1 and 120),
  created_at  timestamptz not null default now(),
  primary key (provider, external_id)
);
create index location_external_ids_loc on public.location_external_ids (location_id);

-- Every creation attempt, with the duplicate-check outcome. Overrides and
-- blocked submissions sent for review surface in the moderation queue.
create table public.location_submissions (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid references public.profiles(id) on delete set null,
  submitted_name          text not null,
  city_id                 int references public.cities(id),
  payload                 jsonb not null,
  upload_ids              uuid[] not null default '{}',
  candidate_ids           uuid[] not null default '{}',
  dismissed_candidate_ids uuid[] not null default '{}',
  verdict                 text not null check (verdict in ('created', 'override_created', 'blocked', 'sent_to_review')),
  location_id             uuid references public.locations(id) on delete set null,
  status                  text not null default 'closed' check (status in ('closed', 'pending_review', 'approved', 'rejected')),
  reviewed_by             uuid references public.profiles(id) on delete set null,
  reviewed_at             timestamptz,
  review_note             text,
  created_at              timestamptz not null default now()
);
create index location_submissions_review on public.location_submissions (created_at desc)
  where status = 'pending_review' or verdict = 'override_created';
create index location_submissions_user on public.location_submissions (user_id, created_at desc);

-- Keep name_normalized / address_normalized / search_vector in sync.
create or replace function public.bt_locations_before_write()
returns trigger language plpgsql security definer
set search_path = public, extensions as $$
declare
  v_area text; v_city text; v_cat text;
begin
  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));
  new.name_normalized := public.bt_normalize_name(new.name);
  new.address_normalized := nullif(public.bt_normalize_text(new.address), '');
  select name into v_area from public.areas where id = new.area_id;
  select name into v_city from public.cities where id = new.city_id;
  select name || ' ' || plural_name into v_cat from public.categories where id = new.category_id;
  new.search_vector :=
       setweight(to_tsvector('simple', public.bt_normalize_name(new.name)), 'A')
    || setweight(to_tsvector('simple', public.bt_normalize_text(coalesce(v_cat, ''))), 'B')
    || setweight(to_tsvector('simple', public.bt_normalize_text(coalesce(v_area, '') || ' ' || coalesce(v_city, ''))), 'B')
    || setweight(to_tsvector('simple', public.bt_normalize_text(coalesce(new.address, ''))), 'C')
    || setweight(to_tsvector('english', coalesce(new.description, '')), 'D');
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  return new;
end $$;

create trigger locations_before_write
  before insert or update of name, address, area_id, city_id, category_id, description
  on public.locations
  for each row execute function public.bt_locations_before_write();

create trigger locations_touch before update on public.locations
  for each row execute function public.bt_touch_updated_at();

-- Find or create an area by name within a city (areas are community-extensible).
create or replace function public.bt_get_or_create_area(p_city_id int, p_name text)
returns int language plpgsql security definer
set search_path = public, extensions as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_slug text;
  v_id   int;
begin
  if not public.bt_can_contribute() and not public.bt_is_moderator() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'invalid area name' using errcode = '22023';
  end if;
  select id into v_id from public.areas
   where city_id = p_city_id and name_normalized = public.bt_normalize_text(v_name)
   limit 1;
  if v_id is not null then return v_id; end if;
  v_slug := trim(both '-' from regexp_replace(public.bt_normalize_text(v_name), '[^a-z0-9]+', '-', 'g'));
  if v_slug = '' then v_slug := 'area-' || substr(md5(v_name), 1, 6); end if;
  insert into public.areas (city_id, name, slug) values (p_city_id, v_name, v_slug)
  on conflict (city_id, slug) do update set name = public.areas.name
  returning id into v_id;
  return v_id;
end $$;
