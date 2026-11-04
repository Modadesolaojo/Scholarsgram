-- =====================================================================
-- ScholarsGram v6 — schema DRAFT (additive only, apply after v5_schema_draft.sql)
-- DO NOT RUN AS-IS ON PRODUCTION. Adapt names to the real migrations, apply to a
-- Supabase branch first, and report row counts before/after.
-- =====================================================================

-- ---------- 1. Feedback statuses (Admin → Feedback) ----------
alter table if exists public.feedback
  add column if not exists updated_at timestamptz,
  add column if not exists sender_label text;           -- 'Guest' or display name, set server-side
alter table if exists public.feedback drop constraint if exists feedback_status_check;
alter table if exists public.feedback add constraint feedback_status_check check (status in ('new','seen','planned','done','wontdo'));
create policy "admins update feedback" on public.feedback for update using (public.is_admin()) with check (public.is_admin());

-- ---------- 2. Profile photos (Storage bucket "avatars") ----------
alter table if exists public.community_profiles
  add column if not exists avatar_path text,             -- {public_id}/{random}.webp
  add column if not exists avatar_updated_at timestamptz;
create table if not exists public.avatar_changes (id bigserial primary key, profile_id uuid not null references public.community_profiles(id) on delete cascade, created_at timestamptz not null default now());
alter table public.avatar_changes enable row level security;   -- written by RPC; used for the 5/day limit
-- Storage: public read, owner write, 256 KB max, webp/jpeg only.
-- insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('avatars','avatars', true, 262144, array['image/webp','image/jpeg']) on conflict do nothing;
-- create policy "avatar owner write" on storage.objects for insert to authenticated
--   with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select public_id::text from public.community_profiles where user_id = auth.uid()));
-- create policy "avatar owner delete" on storage.objects for delete to authenticated
--   using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select public_id::text from public.community_profiles where user_id = auth.uid()));
-- Admins remove avatars through an RPC using the service role (writes moderation_audit).

-- ---------- 3. Pseudonym rules + history ----------
alter table if exists public.community_profiles
  add column if not exists alias_changed_at timestamptz;
create unique index if not exists community_profiles_alias_ci on public.community_profiles (lower(alias));
create table if not exists public.pseudonym_history (
  id bigserial primary key,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  alias text not null, used_from timestamptz not null, used_to timestamptz not null default now(),
  reserved_until timestamptz not null default now() + interval '90 days'
);
create index if not exists pseudonym_history_alias_ci on public.pseudonym_history (lower(alias));
alter table public.pseudonym_history enable row level security;
create policy "history readable" on public.pseudonym_history for select using (true);   -- shown as "Previously known as"
create or replace function public.alias_available(p text) returns boolean language sql stable security definer set search_path = public as $$
  select p ~ '^[A-Za-z0-9][A-Za-z0-9_.]{1,22}[A-Za-z0-9]$'
     and lower(p) !~ '(admin|scholarsgram|moderator|support|staff|official|anonymous)'
     and not exists (select 1 from public.community_profiles where lower(alias) = lower(p) and user_id <> auth.uid())
     and not exists (select 1 from public.pseudonym_history h join public.community_profiles c on c.id = h.profile_id
                     where lower(h.alias) = lower(p) and h.reserved_until > now() and c.user_id <> auth.uid());
$$;
-- alias_change RPC: require alias_available(new), alias_changed_at is null or < now() - interval '30 days',
-- insert old alias into pseudonym_history, set alias + alias_changed_at. Also run the profanity list server-side.

-- ---------- 4. Success stories ----------
alter table if exists public.hub_submissions
  add column if not exists story_helped text[] default '{}',          -- tracker, pipeline, hub, cohort, messages, other
  add column if not exists story_tip text check (char_length(story_tip) <= 200),
  add column if not exists story_photo_path text,                       -- bucket "stories": {submission_id}/{random}.webp (800x800)
  add column if not exists story_name_mode text check (story_name_mode in ('pseudonym','first','anonymous')),
  add column if not exists story_first_name text check (char_length(story_first_name) <= 30),
  add column if not exists story_consent_at timestamptz,
  add column if not exists featured_at timestamptz;                     -- landing strip; max 6 enforced in admin RPC
-- Stories bucket: private until published; published photos served via signed URLs or copied to a public "stories-public" bucket.

-- ---------- 5. Donations (see docs/payments/PAYMENTS.md) ----------
create table if not exists public.donations (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN',
  status text not null default 'pending' check (status in ('pending','success','failed','refunded')),
  channel text, paystack_id bigint, paid_at timestamptz,
  display_name text check (char_length(display_name) <= 40), show_on_wall boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.donations enable row level security;
create policy "admins read donations" on public.donations for select using (public.is_admin());
-- No insert/update policies: only server functions with the service role write here.
create or replace view public.supporters_wall as
  select display_name, date_trunc('month', paid_at) as month from public.donations
  where status = 'success' and show_on_wall and display_name is not null;

-- ---------- 6. Beta programme + feature flags ----------
alter table if exists public.profiles add column if not exists beta_opt_in_at timestamptz;
create table if not exists public.feature_flags (
  key text primary key, enabled boolean not null default false, beta_only boolean not null default true,
  updated_at timestamptz not null default now(), updated_by uuid references auth.users(id)
);
insert into public.feature_flags (key, enabled, beta_only) values ('library', true, true) on conflict do nothing;
alter table public.feature_flags enable row level security;
create policy "flags readable" on public.feature_flags for select using (true);
create policy "admins write flags" on public.feature_flags for update using (public.is_admin()) with check (public.is_admin());

-- ---------- 7. Library (winning documents) + AI review corpus ----------
create table if not exists public.library_docs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  doc_type text not null check (doc_type in ('CV','Essay','SOP','Cover letter')),
  application text not null check (char_length(application) between 3 and 120),
  category text not null, year smallint not null check (year between 2000 and 2100),
  outcome text not null check (outcome in ('accepted','offer','shortlisted','rejected')),
  had_interview boolean not null default false, notes text check (char_length(notes) <= 1200),
  redacted_text text not null,                       -- text only; original files are never stored
  status text not null default 'pending' check (status in ('pending','changes','approved','rejected','removed')),
  reviewer_note text, reviewed_at timestamptz,
  show_in_library boolean not null default false, show_consent_at timestamptz,     -- permission (a)
  train_ai boolean not null default false, train_consent_at timestamptz,           -- permission (b)
  self_redacted_at timestamptz not null,             -- "I removed my private information"
  created_at timestamptz not null default now(),
  check (show_in_library or train_ai)
);
alter table public.library_docs enable row level security;
create policy "owner reads own" on public.library_docs for select using (owner_id = auth.uid());
create policy "owner toggles permissions" on public.library_docs for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner deletes" on public.library_docs for delete using (owner_id = auth.uid());
create policy "admins all" on public.library_docs for all using (public.is_admin()) with check (public.is_admin());
-- Readers (18+, beta, signed in) use an RPC/view that never returns owner_id:
create or replace function public.library_list(p_type text default null, p_category text default null, p_outcome text default null, p_year int default null)
returns table(id uuid, doc_type text, application text, category text, year smallint, outcome text, had_interview boolean, notes text)
language sql stable security definer set search_path = public as $$
  select d.id, d.doc_type, d.application, d.category, d.year, d.outcome, d.had_interview, d.notes from public.library_docs d
  join public.profiles p on p.user_id = auth.uid()
  where d.status = 'approved' and d.show_in_library and p.adult_confirmed_at is not null and p.beta_opt_in_at is not null
    and (select enabled from public.feature_flags where key = 'library')
    and (p_type is null or d.doc_type = p_type) and (p_category is null or d.category = p_category)
    and (p_outcome is null or d.outcome = p_outcome) and (p_year is null or d.year = p_year);
$$;
-- library_get(id) returns redacted_text with the same checks. Trigger: when an owner turns off train_ai, set train_consent_at = null.
create or replace view public.review_corpus with (security_invoker = true) as
  select id, doc_type, category, application, year, outcome, had_interview, notes, redacted_text, train_consent_at as consent_at
  from public.library_docs where status = 'approved' and train_ai and train_consent_at is not null;
-- Only admins can read review_corpus (RLS on library_docs applies through security_invoker). Export as JSONL from an admin function.
alter table if exists public.reports drop constraint if exists reports_kind_check;
-- Codex: allow kind 'library' in reports.
