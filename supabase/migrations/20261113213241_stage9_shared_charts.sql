-- Stage 9: Progress and List posts from the tracker.
-- The app now shares a "current stage snapshot" (titles, categories, stages, years, attempts) as well as the older
-- category/stage pairs, so the server accepts both, and stores only the whitelisted fields (nothing else can ride along).

create or replace function public.chart_ok(j jsonb) returns boolean language sql immutable as $$
  select j is null or (
    (jsonb_typeof(j) = 'array' and jsonb_array_length(j) <= 200 and not exists (
      select 1 from jsonb_array_elements(j) e where jsonb_typeof(e) <> 'array' or jsonb_array_length(e) <> 2
        or jsonb_typeof(e->0) <> 'string' or jsonb_typeof(e->1) <> 'string' or length(e->>0) > 40 or length(e->>1) > 40))
    or
    (jsonb_typeof(j) = 'object' and j->>'kind' = 'current-stage-snapshot' and jsonb_typeof(j->'apps') = 'array'
      and jsonb_array_length(j->'apps') between 1 and 200
      and (j->'caption' is null or (jsonb_typeof(j->'caption') = 'string' and length(j->>'caption') <= 400))
      and not exists (select 1 from jsonb_array_elements(j->'apps') a where jsonb_typeof(a) <> 'object'
        or jsonb_typeof(a->'title') is distinct from 'string' or length(a->>'title') > 200
        or jsonb_typeof(a->'category') is distinct from 'string' or length(a->>'category') > 40
        or jsonb_typeof(a->'status') is distinct from 'string' or length(a->>'status') > 40
        or (a->'cycleYear' is not null and (jsonb_typeof(a->'cycleYear') <> 'number' or (a->>'cycleYear')::numeric not between 1990 and 2100))
        or (a->'attempt' is not null and (jsonb_typeof(a->'attempt') <> 'number' or (a->>'attempt')::numeric not between 1 and 50)))));
$$;

create or replace function public.chart_clean(j jsonb) returns jsonb language sql immutable as $$
  select case
    when j is null then null
    when jsonb_typeof(j) = 'array' then j
    else jsonb_build_object('kind', 'current-stage-snapshot', 'caption', coalesce(left(j->>'caption', 400), ''),
      'apps', (select jsonb_agg(jsonb_build_object('title', a->>'title', 'category', a->>'category', 'status', a->>'status',
                 'cycleYear', coalesce((a->>'cycleYear')::int, 0), 'attempt', coalesce((a->>'attempt')::int, 1))) from jsonb_array_elements(j->'apps') a))
  end;
$$;
create or replace function public.list_clean(j jsonb) returns jsonb language sql immutable as $$
  select case when j is null then null else jsonb_build_object('cols', j->'cols', 'rows', j->'rows') end;
$$;
revoke all on function public.chart_clean(jsonb), public.list_clean(jsonb) from public, anon, authenticated;

create or replace function public.post_create(p_cohort uuid, p_kind text, p_title text, p_body text, p_anon boolean default false,
                                              p_chart jsonb default null, p_list jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); m public.cohort_memberships; p public.community_posts;
begin
  perform public.require_eligible();
  m := public.cohort_member(p_cohort);
  if p_kind not in ('Question','Advice','Debrief','Resource','Win','Vent','Progress','List') then raise exception 'Choose a post type.'; end if;
  if char_length(btrim(coalesce(p_title,''))) < 3 then raise exception 'Add a short title.'; end if;
  if p_kind not in ('Progress','List') and char_length(btrim(coalesce(p_body,''))) < 1 then raise exception 'Write something first.'; end if;
  if p_kind <> 'Progress' and p_chart is not null then raise exception 'Only Progress posts carry a chart.'; end if;
  if p_kind <> 'List' and p_list is not null then raise exception 'Only List posts carry a list.'; end if;
  if p_kind = 'Progress' and p_chart is null then raise exception 'There is nothing to share yet.'; end if;
  if p_kind = 'List' and p_list is null then raise exception 'There is nothing to share yet.'; end if;
  if not public.chart_ok(p_chart) then raise exception 'That chart is not valid.'; end if;
  if not public.list_ok(p_list) then raise exception 'That list is not valid.'; end if;
  if exists (select 1 from public.community_profiles where id = me and suspended_until > now()) then raise exception 'Your posting is paused for now.'; end if;
  if (select count(*) from public.community_posts where profile_id = me and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'You are posting too fast. Try again later.'; end if;
  insert into public.community_posts (cohort_id, profile_id, kind, title, body, stage_at_post, is_anonymous, chart, list)
    values (p_cohort, me, p_kind, btrim(p_title), coalesce(nullif(btrim(coalesce(p_body, '')), ''), 'Shared from my tracker.'), m.stage, coalesce(p_anon, false), public.chart_clean(p_chart), public.list_clean(p_list)) returning * into p;
  return public.post_json(p, me);
end $$;
