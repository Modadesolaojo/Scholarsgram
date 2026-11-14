-- Stage 13: Profile photos.
-- The browser crops and re-encodes the photo to 256x256 WebP (which removes location and camera data) and uploads it straight
-- to the public "avatars" bucket under {public_id}/{random}.webp. The bucket itself limits the size (200 KB) and the file type.
-- Members may only write into their own folder; they cannot overwrite or delete. Everything else goes through these functions:
--   avatar_upload_path(ext) -> a fresh path in your own folder (5 changes a day)
--   avatar_set(path)        -> checks the file exists in your folder, switches to it; returns the old path
--   avatar_remove()         -> clears your photo; returns the old path
-- Supabase does not allow deleting storage files from SQL, so the browser deletes the returned old path through the Storage
-- API. Delete is allowed only in your own folder (admins: any folder in this bucket).
--   avatars_for(aliases)    -> pseudonym -> photo path, for eligible members and admins only
--   admin_avatar_remove(alias, note) -> moderator removal, audited

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 204800, array['image/webp','image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 204800, allowed_mime_types = array['image/webp','image/jpeg'];

create table if not exists public.avatar_changes (
  id         bigserial primary key,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  at         timestamptz not null default now()
);
create index if not exists avatar_changes_profile on public.avatar_changes (profile_id, at desc);
alter table public.avatar_changes enable row level security;
revoke all on public.avatar_changes from anon, authenticated;

-- Writes into the bucket are allowed only inside the member's own folder (their public_id).
create or replace function public.avatar_folder_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.community_profiles
                  where user_id = auth.uid() and p_name like public_id::text || '/%' and p_name !~ '/.*/');
$$;
revoke all on function public.avatar_folder_ok(text) from public, anon;
grant execute on function public.avatar_folder_ok(text) to authenticated;

drop policy if exists "avatars own folder insert" on storage.objects;
create policy "avatars own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and public.avatar_folder_ok(name));

drop policy if exists "avatars own folder delete" on storage.objects;
create policy "avatars own folder delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (public.avatar_folder_ok(name) or public.is_admin()));

create or replace function public.avatar_upload_path(p_ext text default 'webp') returns text
language plpgsql security definer set search_path = public as $$
declare me public.community_profiles;
begin
  perform public.require_eligible();
  select * into me from public.community_profiles where user_id = auth.uid();
  if not found then raise exception 'choose a pseudonym first'; end if;
  if p_ext not in ('webp','jpg') then raise exception 'Use a WebP or JPEG photo.'; end if;
  if (select count(*) from public.avatar_changes where profile_id = me.id and at > now() - interval '24 hours') >= 5 then
    raise exception 'You can change your photo 5 times a day. Try again tomorrow.'; end if;
  return me.public_id::text || '/' || gen_random_uuid()::text || '.' || p_ext;
end $$;

drop function if exists public.avatar_set(text);
create or replace function public.avatar_set(p_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.community_profiles; old text;
begin
  perform public.require_eligible();
  select * into me from public.community_profiles where user_id = auth.uid();
  if not found then raise exception 'choose a pseudonym first'; end if;
  if p_path is null or p_path not like me.public_id::text || '/%' or p_path ~ '/.*/' then raise exception 'That photo is not yours to use.'; end if;
  if (select count(*) from public.avatar_changes where profile_id = me.id and at > now() - interval '24 hours') >= 5 then
    raise exception 'You can change your photo 5 times a day. Try again tomorrow.'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'avatars' and name = p_path) then raise exception 'The upload did not finish. Please try again.'; end if;
  old := me.avatar_path;
  update public.community_profiles set avatar_path = p_path, avatar_updated_at = now() where id = me.id;
  insert into public.avatar_changes (profile_id) values (me.id);
  return jsonb_build_object('path', p_path, 'old', case when old is distinct from p_path then old end);
end $$;

drop function if exists public.avatar_remove();
create or replace function public.avatar_remove() returns text
language plpgsql security definer set search_path = public as $$
declare me public.community_profiles;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into me from public.community_profiles where user_id = auth.uid();
  if not found then return null; end if;
  update public.community_profiles set avatar_path = null, avatar_updated_at = now() where id = me.id;
  return me.avatar_path;
end $$;

-- Only pseudonym and file path leave the database. Signed-in eligible members and admins can ask; guests cannot.
create or replace function public.avatars_for(p_aliases text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.require_eligible(); end if;
  return coalesce((select jsonb_object_agg(c.alias, jsonb_build_object('path', c.avatar_path, 'v', public.ms(c.avatar_updated_at)))
    from public.community_profiles c
    where c.avatar_path is not null and c.alias = any (p_aliases[1:60])), '{}'::jsonb);
end $$;

drop function if exists public.admin_avatar_remove(text, text);
create or replace function public.admin_avatar_remove(p_alias text, p_note text default '') returns text
language plpgsql security definer set search_path = public as $$
declare c public.community_profiles;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into c from public.community_profiles where lower(alias) = lower(p_alias);
  if not found or c.avatar_path is null then raise exception 'That person has no photo.'; end if;
  update public.community_profiles set avatar_path = null, avatar_updated_at = now() where id = c.id;
  perform public.adm_audit('Removed profile photo', c.alias, left(coalesce(p_note, ''), 200));
  return c.avatar_path;
end $$;

do $$ declare f text; begin
  foreach f in array array['avatar_upload_path(text)','avatar_set(text)','avatar_remove()','avatars_for(text[])','admin_avatar_remove(text,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
