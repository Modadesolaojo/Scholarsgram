-- =====================================================================
-- ScholarsGram v5 — schema DRAFT (additive only)
-- DO NOT RUN AS-IS ON PRODUCTION.
-- 1. Codex: compare with existing migrations and rename columns/tables to match.
-- 2. Copy the adapted version into supabase/migrations/<timestamp>_v5.sql.
-- 3. Apply to a Supabase branch or staging copy first; record row counts before/after.
-- Nothing here drops or rewrites existing data.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- 1. Identity ----------
alter table if exists public.community_profiles
  add column if not exists public_id uuid unique default gen_random_uuid(),
  add column if not exists dm_pref text not null default 'cohorts' check (dm_pref in ('everyone','cohorts','none')),
  add column if not exists read_receipts boolean not null default true,
  add column if not exists suspended_until timestamptz;
update public.community_profiles set public_id = gen_random_uuid() where public_id is null;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 40),
  role text not null default 'member' check (role in ('member','admin')),
  eligible_at timestamptz,
  adult_confirmed_at timestamptz,
  guidelines_accepted_at timestamptz,
  terms_version text, privacy_version text, consented_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "own profile read" on public.profiles for select using (auth.uid() = user_id);
create policy "own profile update" on public.profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- Block self-promotion: only the service role may change `role`.
create or replace function public.profiles_lock_role() returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'role can only be changed by the service role';
  end if;
  return new;
end $$;
create or replace trigger profiles_lock_role before update on public.profiles for each row execute function public.profiles_lock_role();

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where user_id = auth.uid() and role = 'admin');
$$;

-- ---------- 2. Tracker cloud copy ----------
alter table if exists public.applications
  add column if not exists priority smallint default 2 check (priority between 1 and 3),
  add column if not exists location text,
  add column if not exists hub_item_id uuid,
  add column if not exists cohort_id uuid,
  add column if not exists local_id text;

create table if not exists public.application_tasks (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  group_name text not null default 'Other',
  status text not null default 'not_started' check (status in ('not_started','in_progress','ready','complete','not_required')),
  due timestamptz, effort text not null default 'M' check (effort in ('S','M','L')),
  importance text not null default 'medium' check (importance in ('low','medium','high','critical')),
  notes text, external boolean not null default false, dep_type text, url text,
  generated boolean not null default false, required boolean not null default true,
  phase text not null default 'pre' check (phase in ('pre','post')),
  completed_at timestamptz, position int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.application_tasks enable row level security;
create policy "own tasks" on public.application_tasks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------- 3. Hub ----------
alter table if exists public.hub_submissions
  add column if not exists opportunity_type text check (opportunity_type in ('scholarship','admission','job','grant','general')),
  add column if not exists cohort_id uuid,
  add column if not exists cycle text,
  add column if not exists deadline timestamptz,
  add column if not exists event_at timestamptz,
  add column if not exists is_live boolean not null default false,
  add column if not exists story_about text,
  add column if not exists story_year text,
  add column if not exists author_public_id uuid;
-- Codex: extend the existing type/status check constraints to include 'story', 'approved', 'archived' if missing.

create table if not exists public.hub_review_notes (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.hub_submissions(id) on delete cascade,
  reviewer_id uuid references auth.users(id),
  status text not null, note text not null check (char_length(note) <= 600),
  created_at timestamptz not null default now()
);
alter table public.hub_review_notes enable row level security;
-- Codex: replace owner_column with the real submitter column on hub_submissions.
-- create policy "submitter reads notes" on public.hub_review_notes for select using (
--   exists (select 1 from public.hub_submissions s where s.id = submission_id and s.owner_column = auth.uid()) or public.is_admin());
create policy "admin writes notes" on public.hub_review_notes for insert with check (public.is_admin());

-- ---------- 4. Cohorts ----------
create table if not exists public.cohorts (
  id uuid primary key default gen_random_uuid(),
  hub_submission_id uuid unique references public.hub_submissions(id),
  type text not null check (type in ('scholarship','admission','job')),
  name text not null, org text not null, cycle text not null, deadline timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists cohorts_unique_name_org_cycle on public.cohorts (lower(name), lower(org), cycle);
alter table public.cohorts enable row level security;
create policy "cohorts readable" on public.cohorts for select using (true);

create table if not exists public.cohort_memberships (
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  stage smallint not null default 0 check (stage between 0 and 4),
  outcome text check (outcome in ('passed','not')),
  sync_with_tracker boolean not null default false,
  joined_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (profile_id, cohort_id)
);
alter table public.cohort_memberships enable row level security;
-- Codex: community_profiles.user_id is assumed; adjust.
create policy "own memberships" on public.cohort_memberships for all
  using (profile_id in (select id from public.community_profiles where user_id = auth.uid()))
  with check (profile_id in (select id from public.community_profiles where user_id = auth.uid()));

create table if not exists public.stage_events (
  id bigserial primary key, cohort_id uuid not null references public.cohorts(id) on delete cascade,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  from_stage smallint, to_stage smallint not null, created_at timestamptz not null default now()
);
alter table public.stage_events enable row level security;   -- read only through views/RPCs

alter table if exists public.community_posts
  add column if not exists cohort_id uuid references public.cohorts(id),
  add column if not exists stage_at_post smallint,
  add column if not exists kind text default 'Question',
  add column if not exists is_anonymous boolean not null default false,
  add column if not exists removed_at timestamptz,
  add column if not exists chart jsonb;   -- Progress posts: [[category, status], ...] only
alter table if exists public.community_replies
  add column if not exists stage_at_post smallint,
  add column if not exists parent_id uuid,
  add column if not exists removed_at timestamptz;

create table if not exists public.post_reactions (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  kind text not null check (kind in ('helped','same','been')),
  created_at timestamptz not null default now(),
  primary key (post_id, profile_id, kind)
);
alter table public.post_reactions enable row level security;
-- Migrate existing likes to "helped" (adjust column names):
-- insert into public.post_reactions (post_id, profile_id, kind, created_at)
--   select post_id, profile_id, 'helped', created_at from public.community_likes on conflict do nothing;

create table if not exists public.reply_helped (
  reply_id uuid not null references public.community_replies(id) on delete cascade,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  primary key (reply_id, profile_id)
);
alter table public.reply_helped enable row level security;

create table if not exists public.saved_posts (profile_id uuid references public.community_profiles(id) on delete cascade, post_id uuid references public.community_posts(id) on delete cascade, primary key (profile_id, post_id));
create table if not exists public.hidden_posts (profile_id uuid references public.community_profiles(id) on delete cascade, post_id uuid references public.community_posts(id) on delete cascade, primary key (profile_id, post_id));
alter table public.saved_posts enable row level security;
alter table public.hidden_posts enable row level security;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  type text not null, actor_public_id uuid, post_id uuid, conversation_id uuid, hub_submission_id uuid,
  preview text, read_at timestamptz, created_at timestamptz not null default now()
);
alter table public.notifications enable row level security;

-- Small-group privacy view (stage counts under 5 are hidden)
create or replace view public.cohort_stage_counts with (security_invoker = false) as
  select cohort_id, stage,
         case when count(*) between 1 and 4 then null else count(*) end as members,
         (count(*) between 1 and 4) as under_five
  from public.cohort_memberships group by cohort_id, stage;

-- ---------- 5. Direct messages ----------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'active' check (status in ('active','request')),
  requested_by uuid references public.community_profiles(id),
  context_cohort_id uuid references public.cohorts(id),
  created_at timestamptz not null default now()
);
create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  last_read_at timestamptz, muted boolean not null default false, deleted_at timestamptz,
  primary key (conversation_id, profile_id)
);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_profile_id uuid not null references public.community_profiles(id),
  body text not null default '' check (char_length(body) <= 4000),
  reply_to_id uuid references public.messages(id), shared_post_id uuid references public.community_posts(id),
  edited_at timestamptz, deleted_at timestamptz, scam_flag boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  kind text not null check (kind in ('heart','thumb','bulb','hands')),
  primary key (message_id, profile_id)
);
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;

create or replace function public.my_profile_id() returns uuid language sql stable security definer set search_path = public as $$
  select id from public.community_profiles where user_id = auth.uid();
$$;
create policy "members read conversations" on public.conversations for select using (
  exists (select 1 from public.conversation_members m where m.conversation_id = id and m.profile_id = public.my_profile_id()));
create policy "members read members" on public.conversation_members for select using (
  exists (select 1 from public.conversation_members m where m.conversation_id = conversation_id and m.profile_id = public.my_profile_id()));
create policy "members read messages" on public.messages for select using (
  exists (select 1 from public.conversation_members m where m.conversation_id = messages.conversation_id and m.profile_id = public.my_profile_id()));
-- Inserts/updates for DMs go through security-definer RPCs (dm_start, dm_send, dm_edit, dm_unsend, dm_react)
-- that enforce blocks, dm_pref, request limits, edit window and rate limits. No direct insert policy.

alter table if exists public.reports
  add column if not exists kind text,
  add column if not exists snapshot jsonb,
  add column if not exists outcome text;

-- ---------- 5a. Admin: what people track (counts only) ----------
create or replace function public.normalise_title(t text) returns text language sql immutable as $$
  select trim(regexp_replace(regexp_replace(lower(coalesce(t,'')), '[^a-z0-9]+', ' ', 'g'), '\m(the|of|and|for|20[0-9][0-9]|programme|program)\M', ' ', 'g'));
$$;
create or replace function public.admin_tracking()
returns table(key text, name text, category text, n bigint, by_status jsonb, new_7d bigint)
language sql stable security definer set search_path = public as $$
  with a as (
    select coalesce('h:' || hub_item_id::text, 'c:' || cohort_id::text, 't:' || public.normalise_title(title)) as key,
           title, category, status, created_at
    from public.applications
    where public.is_admin()
  ), s as (
    select key, status, count(*) as c from a group by key, status
  )
  select a.key, min(a.title), mode() within group (order by a.category), count(*),
         case when count(*) >= 5 then (select jsonb_object_agg(s.status, s.c) from s where s.key = a.key) end,
         case when count(*) >= 5 then count(*) filter (where a.created_at > now() - interval '7 days') end
  from a group by a.key;
$$;
-- The UI shows "<5" when n < 5; consider returning null n for those rows if you prefer.

-- ---------- 5b. Feedback (Support the vision) ----------
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('Idea','Something broke','Confusing','Data request','Other')),
  message text not null check (char_length(message) between 5 and 1500),
  route text, status text not null default 'new', created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
create policy "anyone can send feedback" on public.feedback for insert with check (user_id is null or user_id = auth.uid());
create policy "admins read feedback" on public.feedback for select using (public.is_admin());

-- ---------- 6. Realtime ----------
-- alter publication supabase_realtime add table public.messages, public.message_reactions, public.community_posts,
--   public.community_replies, public.post_reactions, public.notifications, public.stage_events;
