-- BeenThere: trending scores. Votes and saves are private rows, so the public
-- trending list is computed by a SECURITY DEFINER function that exposes only
-- per-place aggregate activity, never who voted or saved.
set search_path = public, extensions;

create or replace function public.bt_trending(p_days int default 14, p_city_slug text default null, p_limit int default 8)
returns table (location_id uuid, activity int)
language sql stable security definer
set search_path = public as $$
  with act as (
    select p.location_id, 3 as w from posts p where p.status = 'active' and p.created_at > now() - make_interval(days => p_days)
    union all select ph.location_id, 1 from photos ph where ph.status = 'active' and ph.created_at > now() - make_interval(days => p_days)
    union all select p.location_id, 1 from helpful_votes v join posts p on p.id = v.post_id where v.created_at > now() - make_interval(days => p_days)
    union all select s.location_id, 2 from saved_places s where s.created_at > now() - make_interval(days => p_days)
  )
  select a.location_id, sum(a.w)::int as activity
    from act a join locations l on l.id = a.location_id and l.status = 'active'
    join cities c on c.id = l.city_id
   where p_city_slug is null or c.slug = p_city_slug
   group by a.location_id
  having sum(a.w) >= 4
   order by sum(a.w) desc
   limit least(greatest(p_limit, 1), 50)
$$;
revoke execute on function public.bt_trending(int, text, int) from public;
grant execute on function public.bt_trending(int, text, int) to anon, authenticated;
