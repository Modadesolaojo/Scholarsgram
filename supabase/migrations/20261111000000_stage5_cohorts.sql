-- =====================================================================
-- STAGE 5: Cohorts. Additive only.
--   * cohorts come from published Hub opportunities (synced lazily) or are created by members
--   * memberships (stage, private outcome), stage events, posts, replies, reactions, saves, hides, reports
--   * server-side "Step ahead" ranking, the <5 small-group rule, and Progress/List payload validation
-- Clients get NO direct table access. Everything goes through SECURITY DEFINER RPCs.
-- Other people are only ever shown as public_id + alias (anonymous posts show neither).
-- =====================================================================

create table if not exists public.cohorts (
  id                uuid primary key default gen_random_uuid(),
  hub_submission_id uuid unique references public.hub_submissions(id) on delete set null,
  type              text not null check (type in ('scholarship','admission','job')),
  name              text not null check (char_length(name) between 3 and 120),
  org               text not null default '' check (char_length(org) <= 120),
  cycle             text not null default '-' check (char_length(cycle) <= 20),
  deadline          timestamptz,
  created_by        uuid references public.community_profiles(id) on delete set null,
  created_at        timestamptz not null default now()
);

create table if not exists public.cohort_memberships (
  profile_id     uuid not null references public.community_profiles(id) on delete cascade,
  cohort_id      uuid not null references public.cohorts(id) on delete cascade,
  stage          smallint not null default 0 check (stage between 0 and 4),
  outcome        text check (outcome in ('passed','not')),      -- private to the member, only "passed" shows as proven
  sync_with_tracker boolean not null default false,
  since          timestamptz not null default now(),
  primary key (profile_id, cohort_id)
);
create index if not exists cohort_memberships_cohort_idx on public.cohort_memberships (cohort_id, stage);

create table if not exists public.stage_events (
  id         bigserial primary key,
  cohort_id  uuid not null references public.cohorts(id) on delete cascade,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  from_stage smallint, to_stage smallint,
  created_at timestamptz not null default now()
);

create table if not exists public.community_posts (
  id            uuid primary key default gen_random_uuid(),
  cohort_id     uuid not null references public.cohorts(id) on delete cascade,
  profile_id    uuid not null references public.community_profiles(id) on delete cascade,
  kind          text not null check (kind in ('Question','Advice','Debrief','Resource','Win','Vent','Progress','List')),
  title         text not null check (char_length(title) between 3 and 200),
  body          text not null check (char_length(body) between 1 and 5000),
  stage_at_post smallint not null check (stage_at_post between 0 and 4),
  is_anonymous  boolean not null default false,
  chart         jsonb,        -- Progress only: [[category,status],...]
  list          jsonb,        -- List only: {cols:[...],rows:[[...],...]}
  created_at    timestamptz not null default now(),
  removed_at    timestamptz
);
create index if not exists community_posts_cohort_idx on public.community_posts (cohort_id, created_at desc);

create table if not exists public.community_replies (
  id            uuid primary key default gen_random_uuid(),
  post_id       uuid not null references public.community_posts(id) on delete cascade,
  parent_id     uuid references public.community_replies(id) on delete cascade,
  profile_id    uuid not null references public.community_profiles(id) on delete cascade,
  body          text not null check (char_length(body) between 1 and 2000),
  stage_at_post smallint check (stage_at_post between 0 and 4),
  created_at    timestamptz not null default now(),
  removed_at    timestamptz
);
create index if not exists community_replies_post_idx on public.community_replies (post_id, created_at);

create table if not exists public.post_reactions (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  kind text not null check (kind in ('helped','same','been')),
  primary key (post_id, profile_id, kind)
);
create table if not exists public.reply_helped (
  reply_id uuid not null references public.community_replies(id) on delete cascade,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  primary key (reply_id, profile_id)
);
create table if not exists public.post_saves (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  primary key (post_id, profile_id)
);
create table if not exists public.post_hides (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  primary key (post_id, profile_id)
);
create table if not exists public.community_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.community_profiles(id) on delete cascade,
  kind        text not null check (kind in ('post','reply','message')),
  target_id   uuid not null,
  reason      text not null check (char_length(reason) between 2 and 200),
  snapshot    jsonb not null,           -- only the reported content
  status      text not null default 'open' check (status in ('open','dismissed','actioned')),
  outcome     text,
  created_at  timestamptz not null default now()
);

alter table public.hub_submissions drop constraint if exists hub_submissions_cohort_fk;
alter table public.hub_submissions add constraint hub_submissions_cohort_fk
  foreign key (cohort_id) references public.cohorts(id) on delete set null;

do $$ declare t text; begin
  foreach t in array array['cohorts','cohort_memberships','stage_events','community_posts','community_replies',
    'post_reactions','reply_helped','post_saves','post_hides','community_reports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- internal helpers ----------
create or replace function public.cohort_sync_hub() returns void
language sql security definer set search_path = public as $$
  insert into public.cohorts (hub_submission_id, type, name, org, cycle, deadline)
  select s.id, s.opp_type, s.title, coalesce(s.org,''), coalesce(to_char(s.deadline,'YYYY'),'-'), s.deadline
    from public.hub_submissions s
   where s.type = 'opportunity' and s.status = 'published' and s.opp_type in ('scholarship','admission','job')
  on conflict (hub_submission_id) do nothing;
$$;

-- counts 1-4 are never returned (small-group rule)
create or replace function public.small_count(n bigint) returns jsonb
language sql immutable as $$ select case when n between 1 and 4 then 'null'::jsonb else to_jsonb(n) end $$;

create or replace function public.cohort_json(c public.cohorts, me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', c.id, 'type', c.type, 'name', c.name, 'org', c.org, 'cycle', c.cycle,
    'deadline', public.ms(c.deadline),
    'dist', (select jsonb_agg(case when n between 1 and 4 then 0 else n end order by g)
               from generate_series(0,4) g
               cross join lateral (select count(*) n from public.cohort_memberships m where m.cohort_id = c.id and m.stage = g) x),
    'small', (select jsonb_agg(n between 1 and 4 order by g)
               from generate_series(0,4) g
               cross join lateral (select count(*) n from public.cohort_memberships m where m.cohort_id = c.id and m.stage = g) x),
    'members', public.small_count((select count(*) from public.cohort_memberships m where m.cohort_id = c.id)),
    'mine', (select jsonb_build_object('stage', m.stage, 'outcome', m.outcome, 'sync', m.sync_with_tracker, 'since', public.ms(m.since))
               from public.cohort_memberships m where m.cohort_id = c.id and m.profile_id = me));
$$;

create or replace function public.cohort_member(p_cohort uuid) returns public.cohort_memberships
language plpgsql stable security definer set search_path = public as $$
declare m public.cohort_memberships;
begin
  select * into m from public.cohort_memberships where cohort_id = p_cohort and profile_id = public.my_profile_id();
  if not found then raise exception 'Join this cohort first.'; end if;
  return m;
end $$;

-- the "been there" rule: a membership of the same type at a later stage, or the same stage with an outcome
create or replace function public.can_been(p_post uuid, me uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.community_posts p
      join public.cohorts pc on pc.id = p.cohort_id
      join public.cohort_memberships m on m.profile_id = me
      join public.cohorts mc on mc.id = m.cohort_id and mc.type = pc.type
     where p.id = p_post and (m.stage > p.stage_at_post or (m.stage = p.stage_at_post and m.outcome is not null)));
$$;

create or replace function public.reply_json(r public.community_replies, me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', r.id, 'stage', r.stage_at_post, 'body', r.body, 'createdAt', public.ms(r.created_at),
    'alias', case when r.profile_id = me then '@me' else a.alias end,
    'pid', case when r.profile_id = me then null else a.public_id end,
    'helped', (select count(*) from public.reply_helped h where h.reply_id = r.id),
    'myHelped', exists (select 1 from public.reply_helped h where h.reply_id = r.id and h.profile_id = me),
    'proven', exists (select 1 from public.cohort_memberships m join public.community_posts p on p.cohort_id = m.cohort_id
                       where p.id = r.post_id and m.profile_id = r.profile_id and m.outcome = 'passed'))
  from public.community_profiles a where a.id = r.profile_id;
$$;

-- nested tree, two levels like the UI
create or replace function public.replies_json(p_post uuid, me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.reply_json(t, me) ||
           jsonb_build_object('replies', coalesce((select jsonb_agg(public.reply_json(c, me) || '{"replies":[]}'::jsonb order by c.created_at)
                                                    from public.community_replies c where c.parent_id = t.id and c.removed_at is null), '[]'::jsonb))
         order by t.created_at), '[]'::jsonb)
  from public.community_replies t where t.post_id = p_post and t.parent_id is null and t.removed_at is null;
$$;

create or replace function public.post_json(p public.community_posts, me uuid, with_comments boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'cohort', p.cohort_id, 'stage', p.stage_at_post, 'kind', p.kind, 'title', p.title, 'body', p.body,
    'createdAt', public.ms(p.created_at), 'anon', p.is_anonymous,
    'alias', case when p.profile_id = me then '@me' when p.is_anonymous then 'Anonymous' else a.alias end,
    'pid', case when p.profile_id = me or p.is_anonymous then null else a.public_id end,
    'proven', not p.is_anonymous and exists (select 1 from public.cohort_memberships m where m.profile_id = p.profile_id and m.cohort_id = p.cohort_id and m.outcome = 'passed'),
    'reactions', jsonb_build_object(
      'helped', (select count(*) from public.post_reactions r where r.post_id = p.id and r.kind = 'helped'),
      'same',   (select count(*) from public.post_reactions r where r.post_id = p.id and r.kind = 'same'),
      'been',   (select count(*) from public.post_reactions r where r.post_id = p.id and r.kind = 'been')),
    'mine', jsonb_build_object(
      'helped', exists (select 1 from public.post_reactions r where r.post_id = p.id and r.profile_id = me and r.kind = 'helped'),
      'same',   exists (select 1 from public.post_reactions r where r.post_id = p.id and r.profile_id = me and r.kind = 'same'),
      'been',   exists (select 1 from public.post_reactions r where r.post_id = p.id and r.profile_id = me and r.kind = 'been')),
    'saved', exists (select 1 from public.post_saves s where s.post_id = p.id and s.profile_id = me),
    'commentCount', (select count(*) from public.community_replies c where c.post_id = p.id and c.removed_at is null),
    'chart', p.chart, 'list', p.list,
    'comments', case when with_comments then public.replies_json(p.id, me) else '[]'::jsonb end)
  from public.community_profiles a where a.id = p.profile_id;
$$;

revoke all on function public.cohort_sync_hub(), public.small_count(bigint), public.cohort_json(public.cohorts, uuid),
  public.cohort_member(uuid), public.can_been(uuid, uuid), public.post_json(public.community_posts, uuid, boolean),
  public.reply_json(public.community_replies, uuid), public.replies_json(uuid, uuid) from public, anon, authenticated;

-- ---------- client RPCs ----------
create or replace function public.cohorts_list(p_type text default null, p_q text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id();
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  perform public.cohort_sync_hub();
  return coalesce((select jsonb_agg(public.cohort_json(c, me) order by c.deadline nulls last, c.name)
    from public.cohorts c
   where (p_type is null or c.type = p_type)
     and (p_q is null or c.name ilike '%' || left(p_q, 80) || '%' or c.org ilike '%' || left(p_q, 80) || '%')), '[]'::jsonb);
end $$;

create or replace function public.cohort_create(p_type text, p_name text, p_org text, p_cycle text, p_deadline timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); c public.cohorts;
begin
  perform public.require_eligible();
  if me is null then raise exception 'Pick a cohort name (pseudonym) first.'; end if;
  if p_type not in ('scholarship','admission','job') then raise exception 'Choose a type.'; end if;
  if (select count(*) from public.cohorts where created_by = me and created_at > now() - interval '1 day') >= 3 then
    raise exception 'You can create up to 3 cohorts a day.'; end if;
  if exists (select 1 from public.cohorts where type = p_type and lower(name) = lower(btrim(p_name)) and cycle = coalesce(nullif(btrim(p_cycle),''),'-')) then
    raise exception 'That cohort already exists.'; end if;
  insert into public.cohorts (type, name, org, cycle, deadline, created_by)
    values (p_type, btrim(p_name), coalesce(btrim(p_org),''), coalesce(nullif(btrim(p_cycle),''),'-'), p_deadline, me) returning * into c;
  return public.cohort_json(c, me);
end $$;

create or replace function public.cohort_join(p_cohort uuid, p_stage int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); c public.cohorts;
begin
  perform public.require_eligible();
  if me is null then raise exception 'Pick a cohort name (pseudonym) first.'; end if;
  if p_stage not between 0 and 4 then raise exception 'Invalid stage.'; end if;
  select * into c from public.cohorts where id = p_cohort; if not found then raise exception 'Cohort not found.'; end if;
  insert into public.cohort_memberships (profile_id, cohort_id, stage) values (me, p_cohort, p_stage)
    on conflict (profile_id, cohort_id) do nothing;
  if found then insert into public.stage_events (cohort_id, profile_id, from_stage, to_stage) values (p_cohort, me, null, p_stage); end if;
  return public.cohort_json(c, me);
end $$;

create or replace function public.cohort_leave(p_cohort uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id();
begin
  perform public.require_eligible();
  delete from public.cohort_memberships where cohort_id = p_cohort and profile_id = me;
end $$;

create or replace function public.cohort_set_stage(p_cohort uuid, p_stage int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); m public.cohort_memberships; c public.cohorts;
begin
  perform public.require_eligible();
  if p_stage not between 0 and 4 then raise exception 'Invalid stage.'; end if;
  m := public.cohort_member(p_cohort);
  if m.stage <> p_stage then
    update public.cohort_memberships set stage = p_stage, outcome = case when p_stage = 4 then outcome end
     where cohort_id = p_cohort and profile_id = me;
    insert into public.stage_events (cohort_id, profile_id, from_stage, to_stage) values (p_cohort, me, m.stage, p_stage);
  end if;
  select * into c from public.cohorts where id = p_cohort;
  return public.cohort_json(c, me);
end $$;

create or replace function public.cohort_set_outcome(p_cohort uuid, p_outcome text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); c public.cohorts;
begin
  perform public.require_eligible(); perform public.cohort_member(p_cohort);
  if p_outcome is not null and p_outcome not in ('passed','not') then raise exception 'Invalid outcome.'; end if;
  update public.cohort_memberships set outcome = p_outcome where cohort_id = p_cohort and profile_id = me;
  select * into c from public.cohorts where id = p_cohort;
  return public.cohort_json(c, me);
end $$;

create or replace function public.cohort_set_sync(p_cohort uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_eligible(); perform public.cohort_member(p_cohort);
  update public.cohort_memberships set sync_with_tracker = coalesce(p_on, false)
   where cohort_id = p_cohort and profile_id = public.my_profile_id();
end $$;

-- validation of the two structured payloads
create or replace function public.chart_ok(j jsonb) returns boolean language sql immutable as $$
  select j is null or (jsonb_typeof(j) = 'array' and jsonb_array_length(j) <= 200 and not exists (
    select 1 from jsonb_array_elements(j) e where jsonb_typeof(e) <> 'array' or jsonb_array_length(e) <> 2
      or jsonb_typeof(e->0) <> 'string' or jsonb_typeof(e->1) <> 'string' or length(e->>0) > 40 or length(e->>1) > 40));
$$;
create or replace function public.list_ok(j jsonb) returns boolean language sql immutable as $$
  select j is null or (jsonb_typeof(j) = 'object' and jsonb_typeof(j->'cols') = 'array' and jsonb_typeof(j->'rows') = 'array'
    and jsonb_array_length(j->'rows') <= 50 and jsonb_array_length(j->'cols') <= 6
    and not exists (select 1 from jsonb_array_elements(j->'cols') c where c#>>'{}' not in ('title','org','category','status','deadline','notes'))
    and not exists (select 1 from jsonb_array_elements(j->'rows') r
                     where jsonb_typeof(r) <> 'array' or jsonb_array_length(r) <> jsonb_array_length(j->'cols')
                        or exists (select 1 from jsonb_array_elements(r) v where jsonb_typeof(v) <> 'string' or length(v#>>'{}') > 200)));
$$;
revoke all on function public.chart_ok(jsonb), public.list_ok(jsonb) from public, anon, authenticated;

create or replace function public.post_create(p_cohort uuid, p_kind text, p_title text, p_body text, p_anon boolean default false,
                                              p_chart jsonb default null, p_list jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); m public.cohort_memberships; p public.community_posts;
begin
  perform public.require_eligible();
  m := public.cohort_member(p_cohort);
  if p_kind not in ('Question','Advice','Debrief','Resource','Win','Vent','Progress','List') then raise exception 'Choose a post type.'; end if;
  if char_length(btrim(coalesce(p_title,''))) < 3 then raise exception 'Add a short title.'; end if;
  if char_length(btrim(coalesce(p_body,''))) < 1 then raise exception 'Write something first.'; end if;
  if p_kind <> 'Progress' and p_chart is not null then raise exception 'Only Progress posts carry a chart.'; end if;
  if p_kind <> 'List' and p_list is not null then raise exception 'Only List posts carry a list.'; end if;
  if not public.chart_ok(p_chart) then raise exception 'That chart is not valid.'; end if;
  if not public.list_ok(p_list) then raise exception 'That list is not valid.'; end if;
  if exists (select 1 from public.community_profiles where id = me and suspended_until > now()) then raise exception 'Your posting is paused for now.'; end if;
  if (select count(*) from public.community_posts where profile_id = me and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'You are posting too fast. Try again later.'; end if;
  insert into public.community_posts (cohort_id, profile_id, kind, title, body, stage_at_post, is_anonymous, chart, list)
    values (p_cohort, me, p_kind, btrim(p_title), btrim(p_body), m.stage, coalesce(p_anon, false), p_chart, p_list) returning * into p;
  return public.post_json(p, me);
end $$;

-- feed: scope home (joined cohorts) | cohort | saved | mine; sort ahead | new | helpful
create or replace function public.feed(p_scope text default 'home', p_cohort uuid default null, p_stage int default null,
                                       p_sort text default 'ahead', p_type text default null, p_q text default null,
                                       p_limit int default 30, p_offset int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id();
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  perform public.require_eligible();
  return coalesce((select jsonb_agg(public.post_json(t.p, me) order by t.ord desc nulls last, (t.p).created_at desc) from (
    select p, case p_sort
        when 'new' then extract(epoch from p.created_at)
        when 'helpful' then (select count(*) from public.post_reactions r where r.post_id = p.id and r.kind = 'helped')::numeric
        else
          (case when mm.stage is null then .8 else case (p.stage_at_post - mm.stage)
             when 1 then 3 when 2 then 2 when 0 then 1.5 else case when p.stage_at_post - mm.stage > 2 then 1.2 else .6 end end end)
          * ((select count(*) from public.post_reactions r where r.post_id = p.id and r.kind in ('helped','been')) * 2
             + (select count(*) from public.post_reactions r where r.post_id = p.id and r.kind = 'same')
             + (select count(*) from public.community_replies c where c.post_id = p.id and c.removed_at is null) * 2 + 5)
          / power(extract(epoch from now() - p.created_at) / 3600 + 2, 1.2)
      end as ord
    from public.community_posts p
    join public.cohorts c on c.id = p.cohort_id
    join public.community_profiles a on a.id = p.profile_id
    left join public.cohort_memberships mm on mm.cohort_id = p.cohort_id and mm.profile_id = me
    where p.removed_at is null
      and not exists (select 1 from public.post_hides h where h.post_id = p.id and h.profile_id = me)
      and (a.suspended_until is null or a.suspended_until <= now())
      and case p_scope
            when 'home'  then mm.profile_id is not null
            when 'cohort' then p.cohort_id = p_cohort
            when 'saved' then exists (select 1 from public.post_saves s where s.post_id = p.id and s.profile_id = me)
            when 'mine'  then p.profile_id = me
            else false end
      and (p_stage is null or p.stage_at_post = p_stage)
      and (p_type is null or c.type = p_type)
      and (p_q is null or p.title ilike '%' || left(p_q, 80) || '%' or p.body ilike '%' || left(p_q, 80) || '%')
    order by ord desc nulls last, p.created_at desc
    limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)) t), '[]'::jsonb);
end $$;

create or replace function public.post_get(p_post uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); p public.community_posts;
begin
  perform public.require_eligible();
  select * into p from public.community_posts where id = p_post and removed_at is null;
  if not found then return null; end if;
  return public.post_json(p, me, true);
end $$;

create or replace function public.post_react(p_post uuid, p_kind text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); p public.community_posts;
begin
  perform public.require_eligible();
  if p_kind not in ('helped','same','been') then raise exception 'Invalid reaction.'; end if;
  select * into p from public.community_posts where id = p_post and removed_at is null; if not found then raise exception 'Post not found.'; end if;
  if p_on then
    if p_kind = 'been' and not public.can_been(p_post, me) then
      raise exception 'You can mark "been there" once you are further along in a similar cohort.'; end if;
    insert into public.post_reactions (post_id, profile_id, kind) values (p_post, me, p_kind) on conflict do nothing;
  else
    delete from public.post_reactions where post_id = p_post and profile_id = me and kind = p_kind;
  end if;
  return public.post_json(p, me);
end $$;

create or replace function public.post_save(p_post uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id();
begin
  perform public.require_eligible();
  if p_on then insert into public.post_saves values (p_post, me) on conflict do nothing;
  else delete from public.post_saves where post_id = p_post and profile_id = me; end if;
end $$;

create or replace function public.post_hide(p_post uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_eligible();
  insert into public.post_hides values (p_post, public.my_profile_id()) on conflict do nothing;
end $$;

create or replace function public.post_delete(p_post uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_eligible();
  update public.community_posts set removed_at = now() where id = p_post and profile_id = public.my_profile_id() and removed_at is null;
  if not found then raise exception 'You can only delete your own posts.'; end if;
end $$;

create or replace function public.reply_create(p_post uuid, p_parent uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); p public.community_posts; m public.cohort_memberships; r public.community_replies;
begin
  perform public.require_eligible();
  select * into p from public.community_posts where id = p_post and removed_at is null; if not found then raise exception 'Post not found.'; end if;
  m := public.cohort_member(p.cohort_id);
  if char_length(btrim(coalesce(p_body,''))) < 1 then raise exception 'Write something first.'; end if;
  if p_parent is not null and not exists (select 1 from public.community_replies where id = p_parent and post_id = p_post and parent_id is null and removed_at is null) then
    raise exception 'That reply is no longer there.'; end if;
  if exists (select 1 from public.community_profiles where id = me and suspended_until > now()) then raise exception 'Your posting is paused for now.'; end if;
  if (select count(*) from public.community_replies where profile_id = me and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'You are replying too fast. Try again in a moment.'; end if;
  insert into public.community_replies (post_id, parent_id, profile_id, body, stage_at_post) values (p_post, p_parent, me, btrim(p_body), m.stage) returning * into r;
  return public.reply_json(r, me) || '{"replies":[]}'::jsonb;
end $$;

create or replace function public.reply_helped(p_reply uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); r public.community_replies;
begin
  perform public.require_eligible();
  select * into r from public.community_replies where id = p_reply and removed_at is null; if not found then raise exception 'Reply not found.'; end if;
  if p_on then insert into public.reply_helped values (p_reply, me) on conflict do nothing;
  else delete from public.reply_helped where reply_id = p_reply and profile_id = me; end if;
  return public.reply_json(r, me);
end $$;

create or replace function public.report_create(p_kind text, p_target uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); snap jsonb;
begin
  perform public.require_eligible();
  if p_kind = 'post' then
    select jsonb_build_object('title', title, 'body', body) into snap from public.community_posts where id = p_target;
  elsif p_kind = 'reply' then
    select jsonb_build_object('body', body) into snap from public.community_replies where id = p_target;
  else raise exception 'Unsupported report type.'; end if;
  if snap is null then raise exception 'That content is no longer there.'; end if;
  if exists (select 1 from public.community_reports where reporter_id = me and target_id = p_target and status = 'open') then return; end if;
  insert into public.community_reports (reporter_id, kind, target_id, reason, snapshot) values (me, p_kind, p_target, left(btrim(p_reason), 200), snap);
end $$;

-- public profile: never for anonymous content; only cohorts the viewer can also see
create or replace function public.public_profile(p_public_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.community_profiles;
begin
  perform public.require_eligible();
  select * into a from public.community_profiles where public_id = p_public_id; if not found then return null; end if;
  return jsonb_build_object('pid', a.public_id, 'alias', a.alias, 'acceptsDMs', a.dm_pref <> 'none',
    'helped', (select count(*) from public.post_reactions r join public.community_posts p on p.id = r.post_id
                where p.profile_id = a.id and not p.is_anonymous and r.kind = 'helped')
            + (select count(*) from public.reply_helped h join public.community_replies c on c.id = h.reply_id where c.profile_id = a.id),
    'proven', exists (select 1 from public.cohort_memberships m where m.profile_id = a.id and m.outcome = 'passed'
                        and exists (select 1 from public.community_posts p where p.profile_id = a.id and p.cohort_id = m.cohort_id and not p.is_anonymous)),
    'cohorts', coalesce((select jsonb_object_agg(x.cohort_id, x.stage) from (
        select p.cohort_id, max(p.stage_at_post) stage from public.community_posts p
         where p.profile_id = a.id and not p.is_anonymous and p.removed_at is null group by p.cohort_id) x), '{}'::jsonb));
end $$;

do $$ declare f text; begin
  foreach f in array array[
    'cohorts_list(text,text)','cohort_create(text,text,text,text,timestamptz)','cohort_join(uuid,int)','cohort_leave(uuid)',
    'cohort_set_stage(uuid,int)','cohort_set_outcome(uuid,text)','cohort_set_sync(uuid,boolean)',
    'post_create(uuid,text,text,text,boolean,jsonb,jsonb)','feed(text,uuid,int,text,text,text,int,int)','post_get(uuid)',
    'post_react(uuid,text,boolean)','post_save(uuid,boolean)','post_hide(uuid)','post_delete(uuid)',
    'reply_create(uuid,uuid,text)','reply_helped(uuid,boolean)','report_create(text,uuid,text)','public_profile(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
