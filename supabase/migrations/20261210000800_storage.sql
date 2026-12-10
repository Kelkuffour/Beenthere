-- BeenThere: Supabase Storage bucket for processed media.
-- Public read (images are already stripped of metadata and are public content);
-- NO insert/update/delete policies for anon or authenticated: only the server,
-- using the service-role key after validation, can write.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('media', 'media', true, 3145728, array['image/webp'])
    on conflict (id) do update
      set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/webp'];
  end if;
end $$;
