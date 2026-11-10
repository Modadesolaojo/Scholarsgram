-- =====================================================================
-- ScholarsGram · STAGE 4 · Applications Hub
-- Run AFTER stages 1 to 3. Additive only.
--
-- Everything goes through RPCs. Clients have no direct table access, so
-- owner_id is never exposed. Published items carry no submitter identity.
-- Stories show a display name chosen at publish time (pseudonym, first name
-- or anonymous), never the account name.
-- Not in this stage (comes with the stages that own those tables):
--   * notifying the submitter on a decision (notifications table: Cohorts)
--   * creating or linking a cohort when an opportunity is published (Cohorts)
--   * story photos (Stories stage, storage bucket)
-- =====================================================================

create table if not exists public.hub_submissions (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type             text not null check (type in ('opportunity','event','story','announcement')),
  status           text not null default 'draft'
                   check (status in ('draft','pending','changes_requested','rejected','approved','published','archived')),
  title            text not null default '' check (char_length(title) <= 120),
  description      text not null default '' check (char_length(description) <= 3000),
  org              text not null default '' check (char_length(org) <= 120),
  location         text not null default '' check (char_length(location) <= 80),
  deadline         timestamptz,
  event_at         timestamptz,
  is_live          boolean not null default false,
  source_url       text not null default '' check (char_length(source_url) <= 400 and (source_url = '' or source_url ~* '^https?://')),
  reg_url          text not null default '' check (char_length(reg_url) <= 400 and (reg_url = '' or reg_url ~* '^https?://')),
  opp_type         text check (opp_type is null or opp_type in ('scholarship','admission','job','grant','general')),
  cohort_id        uuid,                       -- foreign key added with the Cohorts stage
  story_about      text not null default '' check (char_length(story_about) <= 120),
  story_year       text not null default '' check (char_length(story_year) <= 4),
  story_helped     text[] not null default '{}',
  story_tip        text not null default '' check (char_length(story_tip) <= 200),
  story_photo_path text,
  story_name_mode  text check (story_name_mode is null or story_name_mode in ('pseudonym','first','anonymous')),
  story_first_name text not null default '' check (char_length(story_first_name) <= 30),
  story_consent_at timestamptz,
  featured_at      timestamptz,
  author_display   text check (author_display is null or char_length(author_display) <= 60),
  keep_after_event boolean not null default false,
  submitted_at     timestamptz,
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists hub_submissions_owner_idx  on public.hub_submissions (owner_id, updated_at desc);
create index if not exists hub_submissions_status_idx on public.hub_submissions (status, published_at desc);

drop trigger if exists hub_submissions_touch on public.hub_submissions;
create trigger hub_submissions_touch before update on public.hub_submissions
  for each row execute function public.touch_updated_at();

-- Reviewer notes. The submitter reads the text through hub_my_submissions; reviewer identity is never returned.
create table if not exists public.hub_review_notes (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.hub_submissions(id) on delete cascade,
  reviewer_id   uuid references auth.users(id) on delete set null,
  status        text not null,
  note          text not null check (char_length(note) between 1 and 600),
  created_at    timestamptz not null default now()
);
create index if not exists hub_review_notes_sub_idx on public.hub_review_notes (submission_id, created_at);

-- Every state transition. owner_id is kept (no foreign key) so the 5-a-day limit survives deleting a draft.
create table if not exists public.hub_review_log (
  id            bigserial primary key,
  submission_id uuid references public.hub_submissions(id) on delete set null,
  owner_id      uuid not null,
  from_status   text,
  to_status     text not null,
  actor_role    text not null check (actor_role in ('submitter','admin')),
  created_at    timestamptz not null default now()
);
create index if not exists hub_review_log_sub_idx   on public.hub_review_log (submission_id, id);
create index if not exists hub_review_log_owner_idx on public.hub_review_log (owner_id, created_at desc);

alter table public.hub_submissions enable row level security;
alter table public.hub_review_notes enable row level security;
alter table public.hub_review_log   enable row level security;
revoke all on public.hub_submissions, public.hub_review_notes, public.hub_review_log from anon, authenticated;
revoke all on sequence public.hub_review_log_id_seq from anon, authenticated;

-- ---------- internal helpers (not callable by clients) ----------
create or replace function public.ms(t timestamptz)
returns bigint language sql immutable set search_path = public as $$
  select case when t is null then null else (extract(epoch from t) * 1000)::bigint end;
$$;

create or replace function public.hub_text(f jsonb, k text, n int)
returns text language sql immutable set search_path = public as $$
  select left(btrim(coalesce(f->>k, '')), n);
$$;

create or replace function public.hub_ts(f jsonb, k text)
returns timestamptz language sql immutable set search_path = public as $$
  select case when jsonb_typeof(f->k) = 'number'
               and (f->>k)::numeric between 946684800000 and 4102444800000
              then to_timestamp((f->>k)::numeric / 1000.0) end;
$$;

create or replace function public.hub_url(f jsonb, k text)
returns text language plpgsql immutable set search_path = public as $$
declare v text := left(btrim(coalesce(f->>k, '')), 400);
begin
  if v <> '' and v !~* '^https?://' then raise exception 'Must start with http:// or https://'; end if;
  return v;
end $$;

-- A published item as the browser sees it: no owner, no reviewer.
create or replace function public.hub_item_json(s public.hub_submissions)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'subId', s.id, 'type', s.type, 'title', s.title, 'org', s.org, 'location', s.location,
    'description', s.description, 'deadline', public.ms(s.deadline), 'eventAt', public.ms(s.event_at),
    'live', s.is_live, 'sourceUrl', s.source_url, 'regUrl', s.reg_url, 'oppType', s.opp_type, 'opp', s.cohort_id,
    'storyAbout', s.story_about, 'year', s.story_year,
    'author', case when s.type = 'story' then coalesce(s.author_display, 'A ScholarsGram member') else '' end,
    'helped', to_jsonb(s.story_helped), 'tip', s.story_tip, 'photo', '',
    'nameMode', coalesce(s.story_name_mode, 'pseudonym'), 'keep', s.keep_after_event,
    'status', s.status, 'createdAt', public.ms(coalesce(s.published_at, s.created_at)));
$$;

-- A submission as its owner (or an admin) sees it: fields, reviewer note text, history.
create or replace function public.hub_sub_json(s public.hub_submissions)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'type', s.type, 'status', s.status, 'owner', 'me',
    'createdAt', public.ms(s.created_at), 'updatedAt', public.ms(s.updated_at),
    'fields', jsonb_build_object(
      'title', s.title, 'description', s.description, 'org', s.org, 'location', s.location,
      'deadline', public.ms(s.deadline), 'eventAt', public.ms(s.event_at), 'live', s.is_live,
      'sourceUrl', s.source_url, 'regUrl', s.reg_url, 'oppType', coalesce(s.opp_type, 'scholarship'),
      'opp', coalesce(s.cohort_id::text, ''), 'storyAbout', s.story_about, 'year', s.story_year,
      'helped', to_jsonb(s.story_helped), 'tip', s.story_tip, 'photo', '',
      'nameMode', coalesce(s.story_name_mode, 'pseudonym'), 'firstName', s.story_first_name,
      'consent', s.story_consent_at is not null),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('at', public.ms(n.created_at), 'by', 'Reviewer',
                         'status', n.status, 'text', n.note) order by n.created_at)
                         from public.hub_review_notes n where n.submission_id = s.id), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('at', public.ms(l.created_at), 'from', l.from_status,
                         'to', l.to_status, 'by', case l.actor_role when 'admin' then 'Reviewer' else 'Submitter' end) order by l.id)
                         from public.hub_review_log l where l.submission_id = s.id), '[]'::jsonb));
$$;

-- Same rules as validateSub() in js/hub.js. Returns the first problem, or null.
create or replace function public.hub_validate(s public.hub_submissions)
returns text language plpgsql stable set search_path = public as $$
declare min_d int := case when s.type = 'story' then 200 else 30 end;
begin
  if s.type not in ('opportunity','event','story') then return 'This type cannot be submitted.'; end if;
  if char_length(s.title) < 5 then return 'Add a clear title (at least 5 characters).'; end if;
  if char_length(s.description) < min_d then return format('Add more detail (at least %s characters).', min_d); end if;
  if s.type = 'story' then
    if char_length(s.description) > 3000 then return 'Keep the story under 3000 characters.'; end if;
    if coalesce(array_length(s.story_helped, 1), 0) = 0 then return 'Choose at least one way ScholarsGram helped.'; end if;
    if s.story_name_mode = 'first' and s.story_first_name = '' then return 'Add the first name to show.'; end if;
    if s.story_consent_at is null then return 'Please agree so we can show your story.'; end if;
    if s.story_about = '' then return 'Which opportunity is this about?'; end if;
  else
    if s.org = '' then return 'Who is running this?'; end if;
  end if;
  if s.type = 'event' then
    if s.event_at is null then return 'Events need a date and time.'; end if;
    if s.event_at < now() then return 'The event date is in the past.'; end if;
  end if;
  if s.type = 'opportunity' then
    if s.deadline is not null and s.deadline < now() then return 'The deadline has already passed.'; end if;
    if s.source_url = '' and s.reg_url = '' then return 'Add the official source or application link so reviewers can verify it.'; end if;
  end if;
  return null;
end $$;

revoke all on function public.ms(timestamptz), public.hub_text(jsonb, text, int), public.hub_ts(jsonb, text),
  public.hub_url(jsonb, text), public.hub_item_json(public.hub_submissions), public.hub_sub_json(public.hub_submissions),
  public.hub_validate(public.hub_submissions) from public, anon, authenticated;

-- ---------- browsing: open to everyone, no account needed ----------
create or replace function public.hub_list(p_type text default null, p_q text default null,
                                           p_sort text default 'closing', p_limit int default 200, p_offset int default 0)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.hub_item_json(t) order by
           case when p_sort = 'newest' then null else coalesce(t.event_at, t.deadline) end asc nulls last,
           coalesce(t.published_at, t.created_at) desc), '[]'::jsonb)
  from (
    select s.*
      from public.hub_submissions s
     where s.status = 'published'
       and not (s.type = 'event' and s.event_at is not null and s.event_at < now() - interval '90 minutes' and not s.keep_after_event)
       and (p_type is null or s.type = p_type)
       and (p_q is null or btrim(p_q) = '' or (s.title || ' ' || s.org || ' ' || s.location || ' ' || s.description || ' ' || s.story_about)
              ilike '%' || replace(replace(btrim(p_q), '%', ''), '_', '') || '%')
     order by case when p_sort = 'newest' then null else coalesce(s.event_at, s.deadline) end asc nulls last,
              coalesce(s.published_at, s.created_at) desc
     limit least(greatest(coalesce(p_limit, 200), 1), 200) offset greatest(coalesce(p_offset, 0), 0)
  ) t;
$$;
revoke all on function public.hub_list(text, text, text, int, int) from public;
grant execute on function public.hub_list(text, text, text, int, int) to anon, authenticated;

create or replace function public.hub_get(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.hub_item_json(s) from public.hub_submissions s where s.id = p_id and s.status = 'published';
$$;
revoke all on function public.hub_get(uuid) from public;
grant execute on function public.hub_get(uuid) to anon, authenticated;

-- ---------- the submitter's own work ----------
create or replace function public.hub_save_draft(p_id uuid, p_type text, p_fields jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  f jsonb := coalesce(p_fields, '{}'::jsonb);
  s public.hub_submissions;
  v_helped text[];
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if p_type is null or p_type not in ('opportunity','event','story') then raise exception 'invalid type'; end if;

  v_helped := coalesce((select array_agg(x order by x) from (select distinct value as x
      from jsonb_array_elements_text(case when jsonb_typeof(f->'helped') = 'array' then f->'helped' else '[]'::jsonb end)
     where value in ('tracker','pipeline','hub','cohort','messages','other')) h), '{}');

  if p_id is null then
    if (select count(*) from public.hub_submissions
         where owner_id = v_uid and status in ('draft','pending','changes_requested')) >= 50 then
      raise exception 'You have too many open submissions. Delete some drafts first.';
    end if;
    insert into public.hub_submissions (owner_id, type) values (v_uid, p_type) returning * into s;
  else
    select * into s from public.hub_submissions where id = p_id and owner_id = v_uid for update;
    if not found then raise exception 'submission not found'; end if;
    if s.status not in ('draft','changes_requested') then raise exception 'Only drafts and items needing changes can be edited.'; end if;
    if s.type <> p_type and s.status <> 'draft' then raise exception 'The type cannot be changed after review.'; end if;
  end if;

  update public.hub_submissions set
    type             = p_type,
    title            = public.hub_text(f, 'title', 120),
    description      = public.hub_text(f, 'description', case when p_type = 'story' then 3000 else 2000 end),
    org              = public.hub_text(f, 'org', 120),
    location         = public.hub_text(f, 'location', 80),
    deadline         = public.hub_ts(f, 'deadline'),
    event_at         = public.hub_ts(f, 'eventAt'),
    is_live          = coalesce((f->'live') = 'true'::jsonb, false),
    source_url       = public.hub_url(f, 'sourceUrl'),
    reg_url          = public.hub_url(f, 'regUrl'),
    opp_type         = case when f->>'oppType' in ('scholarship','admission','job','grant','general') then f->>'oppType' end,
    cohort_id        = case when f->>'opp' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (f->>'opp')::uuid end,
    story_about      = public.hub_text(f, 'storyAbout', 120),
    story_year       = public.hub_text(f, 'year', 4),
    story_helped     = v_helped,
    story_tip        = public.hub_text(f, 'tip', 200),
    story_name_mode  = case when f->>'nameMode' in ('pseudonym','first','anonymous') then f->>'nameMode' else 'pseudonym' end,
    story_first_name = public.hub_text(f, 'firstName', 30),
    story_consent_at = case when (f->'consent') = 'true'::jsonb then coalesce(s.story_consent_at, now()) end
  where id = s.id returning * into s;

  return public.hub_sub_json(s);
end $$;
revoke all on function public.hub_save_draft(uuid, text, jsonb) from public, anon;
grant execute on function public.hub_save_draft(uuid, text, jsonb) to authenticated;

create or replace function public.hub_submit(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  s public.hub_submissions;
  v_problem text;
begin
  perform public.require_eligible();
  select * into s from public.hub_submissions where id = p_id and owner_id = v_uid for update;
  if not found then raise exception 'submission not found'; end if;
  if s.status not in ('draft','changes_requested') then raise exception 'Only drafts and items needing changes can be submitted.'; end if;
  if (select count(*) from public.hub_review_log
       where owner_id = v_uid and to_status = 'pending' and actor_role = 'submitter'
         and created_at > now() - interval '1 day') >= 5 then
    raise exception 'You can submit up to 5 items a day. Try again tomorrow.';
  end if;
  v_problem := public.hub_validate(s);
  if v_problem is not null then raise exception '%', v_problem; end if;

  insert into public.hub_review_log (submission_id, owner_id, from_status, to_status, actor_role)
  values (s.id, v_uid, s.status, 'pending', 'submitter');
  update public.hub_submissions set status = 'pending', submitted_at = now() where id = s.id returning * into s;
  return public.hub_sub_json(s);
end $$;
revoke all on function public.hub_submit(uuid) from public, anon;
grant execute on function public.hub_submit(uuid) to authenticated;

create or replace function public.hub_withdraw(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); s public.hub_submissions;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select * into s from public.hub_submissions where id = p_id and owner_id = v_uid for update;
  if not found then raise exception 'submission not found'; end if;
  if s.status <> 'pending' then raise exception 'Only items in review can be withdrawn.'; end if;
  insert into public.hub_review_log (submission_id, owner_id, from_status, to_status, actor_role)
  values (s.id, v_uid, 'pending', 'draft', 'submitter');
  update public.hub_submissions set status = 'draft' where id = s.id returning * into s;
  return public.hub_sub_json(s);
end $$;
revoke all on function public.hub_withdraw(uuid) from public, anon;
grant execute on function public.hub_withdraw(uuid) to authenticated;

create or replace function public.hub_delete_draft(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.hub_submissions where id = p_id and owner_id = auth.uid() and status = 'draft';
  if not found then raise exception 'Only your own drafts can be deleted.'; end if;
end $$;
revoke all on function public.hub_delete_draft(uuid) from public, anon;
grant execute on function public.hub_delete_draft(uuid) to authenticated;

create or replace function public.hub_my_submissions()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.hub_sub_json(s) order by s.updated_at desc), '[]'::jsonb)
    from public.hub_submissions s where s.owner_id = auth.uid();
$$;
revoke all on function public.hub_my_submissions() from public, anon;
grant execute on function public.hub_my_submissions() to authenticated;

-- ---------- admin review (every function checks is_admin() itself) ----------
create or replace function public.admin_hub_queue(p_status text default 'pending')
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return coalesce((
    select jsonb_agg((public.hub_sub_json(s) - 'owner') || jsonb_build_object(
             'submitter', 'Member #' || (1000 + abs(hashtext(s.owner_id::text)) % 9000),
             'alias', case when s.type = 'story' and coalesce(s.story_name_mode, 'pseudonym') = 'pseudonym'
                           then (select c.alias from public.community_profiles c where c.user_id = s.owner_id) end)
           order by coalesce(s.submitted_at, s.updated_at))
      from public.hub_submissions s
     where s.status = coalesce(p_status, 'pending') and s.status <> 'draft'), '[]'::jsonb);
end $$;
revoke all on function public.admin_hub_queue(text) from public, anon;
grant execute on function public.admin_hub_queue(text) to authenticated;

create or replace function public.admin_hub_decide(p_id uuid, p_to text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.hub_submissions;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_author text;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_to not in ('approved','changes_requested','rejected','published','archived') then raise exception 'invalid decision'; end if;
  select * into s from public.hub_submissions where id = p_id for update;
  if not found or s.status = 'draft' then raise exception 'submission not found'; end if;

  if not ((s.status = 'pending'  and p_to in ('approved','changes_requested','rejected','published'))
       or (s.status = 'approved' and p_to in ('published','changes_requested','rejected','archived'))
       or (s.status = 'published' and p_to = 'archived')) then
    raise exception 'Cannot move from % to %', s.status, p_to;
  end if;
  if p_to in ('changes_requested','rejected') and v_note is null then raise exception 'A note is required.'; end if;
  if v_note is not null and char_length(v_note) > 600 then raise exception 'Keep the note under 600 characters.'; end if;

  if p_to = 'published' and s.type = 'story' then
    v_author := case coalesce(s.story_name_mode, 'pseudonym')
      when 'anonymous' then 'A ScholarsGram member'
      when 'first'     then nullif(s.story_first_name, '')
      else (select c.alias from public.community_profiles c where c.user_id = s.owner_id) end;
    v_author := coalesce(v_author, 'ScholarsGram member');
  end if;

  if v_note is not null then
    insert into public.hub_review_notes (submission_id, reviewer_id, status, note) values (s.id, auth.uid(), p_to, v_note);
  end if;
  insert into public.hub_review_log (submission_id, owner_id, from_status, to_status, actor_role)
  values (s.id, s.owner_id, s.status, p_to, 'admin');
  update public.hub_submissions
     set status = p_to,
         published_at = case when p_to = 'published' then now() else published_at end,
         author_display = case when p_to = 'published' and s.type = 'story' then v_author else author_display end
   where id = s.id returning * into s;
  return public.hub_sub_json(s) - 'owner';
end $$;
revoke all on function public.admin_hub_decide(uuid, text, text) from public, anon;
grant execute on function public.admin_hub_decide(uuid, text, text) to authenticated;
