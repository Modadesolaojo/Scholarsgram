-- =====================================================================
-- ScholarsGram · STAGE 3 · Community identity (pseudonyms + public_id)
-- Run AFTER stages 1 and 2. Additive only.
--
-- The browser only ever sees another person as { public_id, alias }.
-- user_id and the internal profile id never leave the database.
-- Rules mirror js/profile.js (aliasCheck, ALIAS) and docs/v6/API_CONTRACTS.md.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- community_profiles: one pseudonym per account ----------
create table if not exists public.community_profiles (
  id                uuid primary key default gen_random_uuid(),     -- internal only
  user_id           uuid not null unique references auth.users(id) on delete cascade,
  public_id         uuid not null unique default gen_random_uuid(), -- the ONLY id the browser sees
  alias             text not null check (char_length(alias) between 3 and 24),
  dm_pref           text not null default 'cohorts' check (dm_pref in ('everyone','cohorts','none')),
  read_receipts     boolean not null default true,
  suspended_until   timestamptz,
  avatar_path       text,
  avatar_updated_at timestamptz,
  alias_changed_at  timestamptz,
  created_at        timestamptz not null default now()
);
create unique index if not exists community_profiles_alias_ci on public.community_profiles (lower(alias));

alter table public.community_profiles enable row level security;
drop policy if exists "own community profile read" on public.community_profiles;
create policy "own community profile read" on public.community_profiles
  for select to authenticated using (user_id = auth.uid());

-- No direct writes and no reads of anyone else: everything goes through the RPCs below.
revoke all on public.community_profiles from anon, authenticated;
grant select (id, public_id, alias, dm_pref, read_receipts, avatar_path, avatar_updated_at, alias_changed_at, created_at)
  on public.community_profiles to authenticated;

-- ---------- pseudonym_history: old names are kept and reserved for 90 days ----------
create table if not exists public.pseudonym_history (
  id             bigserial primary key,
  profile_id     uuid not null references public.community_profiles(id) on delete cascade,
  alias          text not null,
  used_from      timestamptz not null,
  used_to        timestamptz not null default now(),
  reserved_until timestamptz not null default now() + interval '90 days'
);
create index if not exists pseudonym_history_alias_ci on public.pseudonym_history (lower(alias));
create index if not exists pseudonym_history_profile on public.pseudonym_history (profile_id, used_to desc);

-- RLS on, no policies: history is exposed only by alias_history(public_id),
-- so internal profile ids are never readable by clients.
alter table public.pseudonym_history enable row level security;
revoke all on public.pseudonym_history from anon, authenticated;

-- ---------- internal helpers (not callable by clients) ----------
create or replace function public.my_profile_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.community_profiles where user_id = auth.uid();
$$;
revoke all on function public.my_profile_id() from public, anon;
grant execute on function public.my_profile_id() to authenticated;

-- Signed in + verified email + 18+ + guidelines accepted (same gate as the UI's canWriteShared()).
create or replace function public.require_eligible()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then
    raise exception 'verify your email first';
  end if;
  if not exists (select 1 from public.profiles
                  where user_id = auth.uid()
                    and adult_confirmed_at is not null
                    and guidelines_accepted_at is not null) then
    raise exception 'confirm you are 18 or older and accept the community guidelines first';
  end if;
end $$;
revoke all on function public.require_eligible() from public, anon, authenticated;

-- Format rules, identical to aliasCheck() in js/profile.js. Returns a reason, or null when fine.
create or replace function public.alias_problem(p text)
returns text language plpgsql immutable set search_path = public as $$
declare
  a   text := btrim(coalesce(p, ''));
  low text := lower(btrim(coalesce(p, '')));
  w   text;
begin
  if char_length(a) < 3  then return 'At least 3 characters.'; end if;
  if char_length(a) > 24 then return 'At most 24 characters.'; end if;
  if a ~ '@' or low ~ '[a-z0-9._%+-]+(at|\.)(gmail|yahoo|outlook|hotmail)' then return 'Don''t use an email address.'; end if;
  if low ~ '(https?|www\.|\.(com|ng|org|net|io|co)\y)' then return 'Don''t use a link.'; end if;
  if regexp_replace(a, '[._]', '', 'g') ~ '\d{7,}' then return 'Don''t use a phone number.'; end if;
  if a !~ '^[A-Za-z0-9_.]+$' then return 'Letters, numbers, underscore and dot only.'; end if;
  if a ~ '^[._]|[._]$' then return 'Start and end with a letter or number.'; end if;
  foreach w in array array['admin','administrator','scholarsgram','moderator','mod','support','staff','official','anonymous'] loop
    if position(w in low) > 0 then return 'That name is reserved.'; end if;
  end loop;
  foreach w in array array['fuck','shit','bitch','bastard','asshole','dick','pussy','cunt','slut','whore','wanker','porn','sex'] loop
    if position(w in low) > 0 then return 'Please choose a different name.'; end if;
  end loop;
  return null;
end $$;
revoke all on function public.alias_problem(text) from public, anon, authenticated;

-- Not used by someone else, and not in someone else's 90-day reservation. Your own old names are fine.
create or replace function public.alias_available(p text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.community_profiles c
                      where lower(c.alias) = lower(btrim(p)) and c.user_id is distinct from auth.uid())
     and not exists (select 1 from public.pseudonym_history h
                       join public.community_profiles c on c.id = h.profile_id
                      where lower(h.alias) = lower(btrim(p)) and h.reserved_until > now()
                        and c.user_id is distinct from auth.uid());
$$;
revoke all on function public.alias_available(text) from public, anon;
grant execute on function public.alias_available(text) to authenticated;

-- ---------- client-facing RPCs ----------

-- Live check used by the sign-up and rename screens (debounced in the browser).
create or replace function public.alias_check(p_alias text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_problem text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  v_problem := public.alias_problem(p_alias);
  if v_problem is not null then return jsonb_build_object('ok', false, 'reason', v_problem); end if;
  if not public.alias_available(p_alias) then return jsonb_build_object('ok', false, 'reason', 'That name is taken.'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.alias_check(text) from public, anon;
grant execute on function public.alias_check(text) to authenticated;

-- The dice: a free, valid alias in the same Adjective+Noun+number style as the client.
create or replace function public.alias_suggest()
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  adj  text[] := array['Quiet','Bold','Curious','Midnight','Steady','Golden','Lucid','Brave','Gentle','Swift','Patient','Clever','Restless','Bright','Calm','Hidden','Wandering','Nimble','Stellar','Humble'];
  noun text[] := array['Baobab','Harmattan','Kestrel','Ibis','Savanna','Comet','Owl','Lantern','Cedar','Atlas','Nebula','Falcon','Delta','Pangolin','Quill','Sparrow','Meridian','Kola','Acacia','Heron'];
  cand text;
  i    int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  for i in 1..40 loop
    cand := adj[1 + floor(random() * array_length(adj, 1))::int]
         || noun[1 + floor(random() * array_length(noun, 1))::int]
         || (10 + floor(random() * 90))::int;
    if public.alias_problem(cand) is null and public.alias_available(cand) then return cand; end if;
  end loop;
  raise exception 'could not find a free name, try again';
end $$;
revoke all on function public.alias_suggest() from public, anon;
grant execute on function public.alias_suggest() to authenticated;

-- Common person shape for the signed-in user's own profile.
create or replace function public.community_me()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
           'public_id', c.public_id, 'alias', c.alias, 'is_me', true,
           'dm_pref', c.dm_pref, 'read_receipts', c.read_receipts,
           'joined', (extract(epoch from c.created_at) * 1000)::bigint,
           'alias_changed_at', case when c.alias_changed_at is null then null else (extract(epoch from c.alias_changed_at) * 1000)::bigint end,
           'next_alias_change_at', case when c.alias_changed_at is null then null else (extract(epoch from c.alias_changed_at + interval '30 days') * 1000)::bigint end)
    from public.community_profiles c where c.user_id = auth.uid();
$$;
revoke all on function public.community_me() from public, anon;
grant execute on function public.community_me() to authenticated;

create or replace function public.community_profile_create(p_alias text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_alias text := btrim(p_alias); v_problem text;
begin
  perform public.require_eligible();
  if exists (select 1 from public.community_profiles where user_id = auth.uid()) then
    raise exception 'you already have a pseudonym';
  end if;
  v_problem := public.alias_problem(v_alias);
  if v_problem is not null then raise exception '%', v_problem; end if;
  if not public.alias_available(v_alias) then raise exception 'That name is taken.'; end if;
  insert into public.community_profiles (user_id, alias) values (auth.uid(), v_alias);
  return public.community_me();
exception when unique_violation then
  raise exception 'That name is taken.';
end $$;
revoke all on function public.community_profile_create(text) from public, anon;
grant execute on function public.community_profile_create(text) to authenticated;

-- One change per 30 days. The old name goes into history and is reserved for 90 days.
create or replace function public.alias_change(p_alias text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_alias text := btrim(p_alias);
  v_problem text;
  p public.community_profiles;
begin
  perform public.require_eligible();
  select * into p from public.community_profiles where user_id = auth.uid() for update;
  if not found then raise exception 'choose a pseudonym first'; end if;
  if lower(p.alias) = lower(v_alias) then raise exception 'That is already your name.'; end if;
  if p.alias_changed_at is not null and p.alias_changed_at > now() - interval '30 days' then
    raise exception 'You can change your name again on %', to_char(p.alias_changed_at + interval '30 days', 'DD Mon YYYY');
  end if;
  v_problem := public.alias_problem(v_alias);
  if v_problem is not null then raise exception '%', v_problem; end if;
  if not public.alias_available(v_alias) then raise exception 'That name is taken.'; end if;

  insert into public.pseudonym_history (profile_id, alias, used_from, used_to, reserved_until)
  values (p.id, p.alias, coalesce(p.alias_changed_at, p.created_at), now(), now() + interval '90 days');
  update public.community_profiles set alias = v_alias, alias_changed_at = now() where id = p.id;

  return jsonb_build_object('alias', v_alias,
           'next_change_at', (extract(epoch from now() + interval '30 days') * 1000)::bigint);
exception when unique_violation then
  raise exception 'That name is taken.';
end $$;
revoke all on function public.alias_change(text) from public, anon;
grant execute on function public.alias_change(text) to authenticated;

-- "Previously known as": names a person has used. Takes the public id only.
create or replace function public.alias_history(p_public_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'alias', h.alias,
           'from', (extract(epoch from h.used_from) * 1000)::bigint,
           'to',   (extract(epoch from h.used_to)   * 1000)::bigint) order by h.used_to desc), '[]'::jsonb)
    from public.pseudonym_history h
    join public.community_profiles c on c.id = h.profile_id
   where c.public_id = p_public_id and auth.uid() is not null;
$$;
revoke all on function public.alias_history(uuid) from public, anon;
grant execute on function public.alias_history(uuid) to authenticated;

-- Direct-message preferences (read by dm_start / dm_read in stage 6).
create or replace function public.dm_settings(p_dm_pref text, p_read_receipts boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.require_eligible();
  if p_dm_pref is not null and p_dm_pref not in ('everyone','cohorts','none') then
    raise exception 'invalid message preference';
  end if;
  update public.community_profiles
     set dm_pref = coalesce(p_dm_pref, dm_pref),
         read_receipts = coalesce(p_read_receipts, read_receipts)
   where user_id = auth.uid();
  if not found then raise exception 'choose a pseudonym first'; end if;
  return public.community_me();
end $$;
revoke all on function public.dm_settings(text, boolean) from public, anon;
grant execute on function public.dm_settings(text, boolean) to authenticated;
