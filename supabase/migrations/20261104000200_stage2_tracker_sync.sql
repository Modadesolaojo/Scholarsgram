-- =====================================================================
-- ScholarsGram · STAGE 2 · Tracker cloud copy
-- Run AFTER stage 1. Guests stay local; only signed-in users sync.
-- Documents are NOT uploaded (they stay in IndexedDB on the device).
-- =====================================================================

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- applications ----------
create table if not exists public.applications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  local_id    text check (local_id is null or char_length(local_id) <= 64),   -- the app's id on the device
  title       text not null check (char_length(btrim(title)) between 2 and 200),
  org         text check (org is null or char_length(org) <= 200),
  category    text not null default 'general'
              check (category in ('admission','scholarship','grant','job','general')),
  status      text not null default 'planning'
              check (status in ('planning','preparing','submitted','awaiting','interview','offer','waitlisted','rejected','withdrawn')),
  priority    smallint not null default 2 check (priority between 1 and 3),
  deadline    timestamptz,
  location    text check (location is null or char_length(location) <= 200),
  url         text check (url is null or (char_length(url) <= 2000 and url ~* '^https?://')),
  notes       text check (notes is null or char_length(notes) <= 5000),
  hub_item_id uuid,
  cohort_id   uuid,
  import_batch text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, local_id)
);
create index if not exists applications_user_idx on public.applications (user_id, updated_at desc);

drop trigger if exists applications_touch on public.applications;
create trigger applications_touch before update on public.applications
  for each row execute function public.touch_updated_at();

alter table public.applications enable row level security;
drop policy if exists "own applications" on public.applications;
create policy "own applications" on public.applications
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.applications from anon;
grant select, insert, update, delete on public.applications to authenticated;

-- ---------- application_tasks (the pipeline checklist) ----------
create table if not exists public.application_tasks (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  local_id       text check (local_id is null or char_length(local_id) <= 64),
  title          text not null check (char_length(title) between 1 and 120),
  group_name     text not null default 'Other' check (char_length(group_name) <= 60),
  status         text not null default 'not_started'
                 check (status in ('not_started','in_progress','ready','complete','not_required')),
  due            timestamptz,
  effort         text not null default 'M' check (effort in ('S','M','L')),
  importance     text not null default 'medium' check (importance in ('low','medium','high','critical')),
  notes          text check (notes is null or char_length(notes) <= 2000),
  external       boolean not null default false,
  dep_type       text check (dep_type is null or char_length(dep_type) <= 40),
  url            text check (url is null or (char_length(url) <= 2000 and url ~* '^https?://')),
  generated      boolean not null default false,
  required       boolean not null default true,
  phase          text not null default 'pre' check (phase in ('pre','post')),
  completed_at   timestamptz,
  position       int not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (application_id, local_id)
);
create index if not exists tasks_user_idx on public.application_tasks (user_id);
create index if not exists tasks_app_idx  on public.application_tasks (application_id, position);

drop trigger if exists tasks_touch on public.application_tasks;
create trigger tasks_touch before update on public.application_tasks
  for each row execute function public.touch_updated_at();

alter table public.application_tasks enable row level security;
drop policy if exists "own tasks" on public.application_tasks;
-- The EXISTS check stops anyone attaching a task to someone else's application.
create policy "own tasks" on public.application_tasks
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.applications a
                where a.id = application_id and a.user_id = auth.uid())
  );
revoke all on public.application_tasks from anon;
grant select, insert, update, delete on public.application_tasks to authenticated;

-- ---------- abuse limits (keeps one account from filling the database) ----------
create or replace function public.limit_applications()
returns trigger language plpgsql as $$
begin
  if (select count(*) from public.applications where user_id = new.user_id) >= 1000 then
    raise exception 'application limit reached (1000)';
  end if;
  return new;
end $$;
drop trigger if exists applications_limit on public.applications;
create trigger applications_limit before insert on public.applications
  for each row execute function public.limit_applications();

create or replace function public.limit_tasks()
returns trigger language plpgsql as $$
begin
  if (select count(*) from public.application_tasks where application_id = new.application_id) >= 200 then
    raise exception 'task limit reached (200 per application)';
  end if;
  return new;
end $$;
drop trigger if exists tasks_limit on public.application_tasks;
create trigger tasks_limit before insert on public.application_tasks
  for each row execute function public.limit_tasks();
