-- Stage 11: Beta programme + feature switches.
-- Members opt in to the beta with beta_join() (date stored, unticked consent in the UI). Admins switch a feature
-- on or off for everyone with admin_flag_set(); every change is written to the admin audit log.
-- Everyone (guests too) can read the on/off switches through flags_get(), which returns only feature keys.

alter table public.profiles add column if not exists beta_opt_in_at timestamptz;

create table if not exists public.feature_flags (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  enabled    boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.feature_flags (key, enabled) values ('library', true) on conflict (key) do nothing;
alter table public.feature_flags enable row level security;
revoke all on public.feature_flags from anon, authenticated;

create or replace function public.flags_get() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(key, enabled), '{}'::jsonb) from public.feature_flags;
$$;
revoke all on function public.flags_get() from public;
grant execute on function public.flags_get() to anon, authenticated;

create or replace function public.admin_flag_set(p_key text, p_enabled boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  update public.feature_flags set enabled = coalesce(p_enabled, false), updated_at = now(), updated_by = auth.uid() where key = p_key;
  if not found then raise exception 'Unknown feature.'; end if;
  perform public.adm_audit(case when p_enabled then 'Enabled beta feature' else 'Disabled beta feature' end, p_key, '');
end $$;
revoke all on function public.admin_flag_set(text, boolean) from public, anon;
grant execute on function public.admin_flag_set(text, boolean) to authenticated;

create or replace function public.beta_join() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_eligible();
  update public.profiles set beta_opt_in_at = coalesce(beta_opt_in_at, now()) where user_id = auth.uid();
end $$;
revoke all on function public.beta_join() from public, anon;
grant execute on function public.beta_join() to authenticated;

create or replace function public.beta_leave() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  update public.profiles set beta_opt_in_at = null where user_id = auth.uid();
end $$;
revoke all on function public.beta_leave() from public, anon;
grant execute on function public.beta_leave() to authenticated;

-- Admin overview of the beta: counts only.
create or replace function public.admin_beta_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object(
    'members', (select count(*) from public.profiles where beta_opt_in_at is not null),
    'flags', public.flags_get());
end $$;
revoke all on function public.admin_beta_overview() from public, anon;
grant execute on function public.admin_beta_overview() to authenticated;
