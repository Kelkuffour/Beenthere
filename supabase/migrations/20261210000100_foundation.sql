-- BeenThere: foundation — extensions, reference data tables, profiles, roles.
-- Applies on Supabase (auth schema provided by the platform) and locally on the
-- shim in scripts/sql/local-supabase-shim.sql.

create schema if not exists extensions;
create extension if not exists postgis    with schema extensions;
create extension if not exists pg_trgm    with schema extensions;
create extension if not exists unaccent   with schema extensions;
create extension if not exists citext     with schema extensions;
create extension if not exists btree_gist with schema extensions;

set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------

create or replace function public.bt_touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Name normalisation used for duplicate detection and search. Mirrors
-- src/lib/domain/names.ts (normalizeName). IMMUTABLE so it can back indexes and
-- the exclusion constraint; unaccent is called with an explicit dictionary.
create or replace function public.bt_normalize_name(input text)
returns text language sql immutable parallel safe
set search_path = public, extensions as $$
  select coalesce(nullif(btrim(regexp_replace(
           regexp_replace(
             translate(
               replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(input, ''))), '&', ' and '),
               'ɛɔŋƐƆŊ', 'eonEON'),
             '[''’`]', '', 'g'),
           '[^a-z0-9]+', ' ', 'g')), ''),
         -- Non-Latin scripts: fall back to lower-cased, whitespace-collapsed input.
         nullif(btrim(regexp_replace(lower(coalesce(input, '')), '\s+', ' ', 'g')), ''),
         '')
$$;

-- Same normalisation for free text such as addresses and area names.
create or replace function public.bt_normalize_text(input text)
returns text language sql immutable parallel safe
set search_path = public, extensions as $$
  select public.bt_normalize_name(input)
$$;

-- ---------------------------------------------------------------------------
-- Geography & taxonomy reference data (rows, not enums: extensible without code)
-- ---------------------------------------------------------------------------

create table public.countries (
  code        char(2) primary key check (code ~ '^[A-Z]{2}$'),
  name        text not null,
  currency    char(3) not null check (currency ~ '^[A-Z]{3}$'),
  is_active   boolean not null default true
);

create table public.cities (
  id           serial primary key,
  country_code char(2) not null references public.countries(code),
  name         text not null,
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  center       geography(Point, 4326) not null,
  default_zoom smallint not null default 12,
  timezone     text not null,
  is_active    boolean not null default true,
  sort_order   smallint not null default 0
);

create table public.areas (
  id              serial primary key,
  city_id         int not null references public.cities(id),
  name            text not null check (char_length(name) between 2 and 80),
  slug            text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_normalized text generated always as (public.bt_normalize_text(name)) stored,
  created_at      timestamptz not null default now(),
  unique (city_id, slug)
);
create index areas_name_trgm on public.areas using gin (name_normalized gin_trgm_ops);

create table public.categories (
  id          serial primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null,
  plural_name text not null,
  description text,
  sort_order  smallint not null default 0,
  is_active   boolean not null default true
);

create table public.rating_dimensions (
  slug        text primary key check (slug ~ '^[a-z_]+$'),
  name        text not null,
  description text
);

create table public.category_rating_dimensions (
  category_id int  not null references public.categories(id) on delete cascade,
  dimension   text not null references public.rating_dimensions(slug) on delete cascade,
  sort_order  smallint not null default 0,
  primary key (category_id, dimension)
);

create table public.photo_categories (
  slug       text primary key check (slug ~ '^[a-z_]+$'),
  name       text not null,
  sort_order smallint not null default 0
);

create table public.facilities (
  slug       text primary key check (slug ~ '^[a-z_]+$'),
  name       text not null,
  sort_order smallint not null default 0
);

-- ---------------------------------------------------------------------------
-- Profiles (public-safe columns only — no email, no precise home location)
-- ---------------------------------------------------------------------------

create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  username      extensions.citext not null unique
                  check (username::text ~ '^[A-Za-z0-9_]{3,24}$'),
  display_name  text check (char_length(display_name) between 1 and 60),
  bio           text check (char_length(bio) <= 280),
  home_city_id  int references public.cities(id) on delete set null,
  avatar_key    text check (avatar_key ~ '^[a-z0-9/_-]+$'),
  visits_public boolean not null default true,
  saved_public  boolean not null default false,
  onboarded     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.bt_touch_updated_at();

-- Roles live apart from profiles so they can never be self-assigned through a
-- profile update, and are only readable by the user and moderators.
create table public.user_roles (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  role       text not null check (role in ('moderator', 'admin')),
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default now()
);

create table public.account_moderation (
  user_id         uuid primary key references public.profiles(id) on delete cascade,
  suspended_until timestamptz,
  reason          text,
  updated_by      uuid references public.profiles(id) on delete set null,
  updated_at      timestamptz not null default now()
);

create or replace function public.bt_is_moderator(uid uuid default auth.uid())
returns boolean language sql stable security definer
set search_path = public as $$
  select exists (select 1 from public.user_roles r
                 where r.user_id = uid and r.role in ('moderator', 'admin'))
$$;

create or replace function public.bt_is_admin(uid uuid default auth.uid())
returns boolean language sql stable security definer
set search_path = public as $$
  select exists (select 1 from public.user_roles r where r.user_id = uid and r.role = 'admin')
$$;

-- True when the caller is signed in and not currently suspended.
create or replace function public.bt_can_contribute(uid uuid default auth.uid())
returns boolean language sql stable security definer
set search_path = public as $$
  select uid is not null
     and exists (select 1 from public.profiles p where p.id = uid)
     and not exists (select 1 from public.account_moderation m
                     where m.user_id = uid and m.suspended_until > now())
$$;

-- New auth user → profile with a unique, valid username.
create or replace function public.bt_handle_new_user()
returns trigger language plpgsql security definer
set search_path = public, extensions as $$
declare
  requested text := new.raw_user_meta_data ->> 'username';
  base      text;
  candidate text;
  n         int := 0;
begin
  if requested is not null and requested ~ '^[A-Za-z0-9_]{3,24}$'
     and not exists (select 1 from public.profiles where username = requested::citext) then
    candidate := requested;
  else
    base := lower(regexp_replace(coalesce(requested, split_part(new.email, '@', 1), 'explorer'),
                                 '[^A-Za-z0-9_]', '', 'g'));
    if char_length(base) < 3 then base := 'explorer'; end if;
    base := left(base, 18);
    candidate := base;
    while exists (select 1 from public.profiles where username = candidate::citext) loop
      n := n + 1;
      candidate := base || (floor(random() * 9000) + 1000)::int::text;
      if n > 20 then candidate := 'explorer' || replace(left(new.id::text, 8), '-', ''); exit; end if;
    end loop;
  end if;

  insert into public.profiles (id, username, display_name)
  values (new.id, candidate,
          nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 60), ''));
  return new;
end $$;

create trigger bt_on_auth_user_created
  after insert on auth.users
  for each row execute function public.bt_handle_new_user();
