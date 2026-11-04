-- =====================================================================
-- ScholarsGram · STAGE 1 · Auth + profiles  (fresh Supabase project)
-- Safe to run once on an EMPTY project. Run on scholarsgram-test first.
-- Not yet executed by the author: run it, then run tests/rls_checks.sql.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- profiles: one row per signed-up user ----------
create table if not exists public.profiles (
  user_id               uuid primary key references auth.users(id) on delete cascade,
  display_name          text check (display_name is null or char_length(display_name) <= 40),
  role                  text not null default 'member' check (role in ('member','admin')),
  adult_confirmed_at    timestamptz,
  guidelines_accepted_at timestamptz,
  eligible_at           timestamptz,           -- set only by confirm_eligibility()
  terms_version         text check (terms_version is null or char_length(terms_version) <= 40),
  consented_at          timestamptz,
  created_at            timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Users can read their own profile only.
drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles
  for select to authenticated using (auth.uid() = user_id);

-- Users can update their own row, but column privileges (below) limit WHICH columns.
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- No insert/delete policies on purpose: rows are created by the trigger below
-- and removed automatically when the auth user is deleted.

-- Column-level lock: a signed-in user may change ONLY display_name.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Belt and braces: block role changes unless done from the SQL editor / service role.
create or replace function public.profiles_lock_role()
returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role
     and current_user not in ('postgres','supabase_admin','service_role') then
    raise exception 'role can only be changed by an administrator in the dashboard';
  end if;
  return new;
end $$;

drop trigger if exists profiles_lock_role on public.profiles;
create trigger profiles_lock_role before update on public.profiles
  for each row execute function public.profiles_lock_role();

-- ---------- auto-create a profile when someone signs up ----------
-- The app passes display name + consent version in signUp options.data.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_name    text := left(btrim(coalesce(new.raw_user_meta_data->>'display_name','')), 40);
  v_consent text := left(btrim(coalesce(new.raw_user_meta_data->>'consent_version','')), 40);
begin
  insert into public.profiles (user_id, display_name, terms_version, consented_at)
  values (
    new.id,
    nullif(v_name, ''),
    nullif(v_consent, ''),
    case when v_consent <> '' then now() end      -- server time, not client time
  )
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- admin check (used by later stages) ----------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where user_id = auth.uid() and role = 'admin');
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------- 18+ and guidelines confirmation ----------
-- Self-confirmation (a tick box). The server stamps the time and requires a
-- verified email, so the app cannot be tricked into backdating or skipping it.
create or replace function public.confirm_eligibility(p_adult boolean, p_guidelines boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then
    raise exception 'verify your email first';
  end if;
  if not (coalesce(p_adult,false) and coalesce(p_guidelines,false)) then
    raise exception 'you must confirm you are 18 or older and accept the community guidelines';
  end if;
  update public.profiles
     set adult_confirmed_at     = coalesce(adult_confirmed_at, now()),
         guidelines_accepted_at = coalesce(guidelines_accepted_at, now()),
         eligible_at            = coalesce(eligible_at, now())
   where user_id = auth.uid();
end $$;
revoke all on function public.confirm_eligibility(boolean, boolean) from public, anon;
grant execute on function public.confirm_eligibility(boolean, boolean) to authenticated;
