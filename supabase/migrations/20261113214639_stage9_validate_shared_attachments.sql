-- Validate shared attachments before the existing post_create RPC stores them.
create or replace function public.chart_ok(j jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  entry jsonb;
  entries jsonb;
  named boolean;
  categories constant text[] := array['admission','scholarship','grant','job','general'];
  stages constant text[] := array['planning','preparing','submitted','awaiting','interview','offer','waitlisted','rejected','withdrawn'];
begin
  if j is null then return true; end if;
  named := jsonb_typeof(j) = 'object';
  if named then
    if j->>'kind' is distinct from 'current-stage-snapshot'
      or j - array['kind','apps','caption'] <> '{}'::jsonb
      or (j ? 'caption' and (jsonb_typeof(j->'caption') <> 'string' or length(j->>'caption') > 400))
      then return false; end if;
    entries := j->'apps';
  else
    entries := j;
  end if;
  if jsonb_typeof(entries) is distinct from 'array' then return false; end if;
  if jsonb_array_length(entries) not between 1 and 200 then return false; end if;
  for entry in select value from jsonb_array_elements(entries) loop
    if named then
      if jsonb_typeof(entry) <> 'object' then return false; end if;
      if entry - array['title','category','status','cycleYear','attempt'] <> '{}'::jsonb
        or jsonb_typeof(entry->'title') is distinct from 'string'
        or length(btrim(entry->>'title')) not between 1 and 200
        or not coalesce(entry->>'category' = any(categories), false)
        or not coalesce(entry->>'status' = any(stages), false)
        then return false; end if;
      if entry ? 'cycleYear' then
        if jsonb_typeof(entry->'cycleYear') <> 'number' or (entry->>'cycleYear') !~ '^[0-9]{4}$' then return false; end if;
        if (entry->>'cycleYear')::integer not between 1990 and 2100 then return false; end if;
      end if;
      if entry ? 'attempt' then
        if jsonb_typeof(entry->'attempt') <> 'number' or (entry->>'attempt') !~ '^[0-9]{1,2}$' then return false; end if;
        if (entry->>'attempt')::integer not between 1 and 10 then return false; end if;
      end if;
    else
      if jsonb_typeof(entry) <> 'array' then return false; end if;
      if jsonb_array_length(entry) <> 2
        or not coalesce(entry->>0 = any(categories), false)
        or not coalesce(entry->>1 = any(stages), false)
        then return false; end if;
    end if;
  end loop;
  return true;
end $$;

create or replace function public.list_ok(j jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  cols jsonb;
  rows jsonb;
  row_data jsonb;
  cell jsonb;
begin
  if j is null then return true; end if;
  if jsonb_typeof(j) <> 'object' then return false; end if;
  cols := j->'cols';
  rows := j->'rows';
  if j - array['cols','rows'] <> '{}'::jsonb
    or jsonb_typeof(cols) is distinct from 'array'
    or jsonb_typeof(rows) is distinct from 'array' then return false; end if;
  if jsonb_array_length(cols) not between 1 and 5 or jsonb_array_length(rows) not between 1 and 50 then return false; end if;
  if exists (select 1 from jsonb_array_elements(cols) c(value)
      where jsonb_typeof(c.value) <> 'string' or c.value #>> '{}' not in ('title','org','category','status','deadline'))
    or (select count(distinct value) from jsonb_array_elements(cols)) <> jsonb_array_length(cols)
    then return false; end if;
  for row_data in select value from jsonb_array_elements(rows) loop
    if jsonb_typeof(row_data) <> 'array' then return false; end if;
    if jsonb_array_length(row_data) <> jsonb_array_length(cols) then return false; end if;
    for cell in select value from jsonb_array_elements(row_data) loop
      if jsonb_typeof(cell) <> 'string' or length(cell #>> '{}') > 200 then return false; end if;
    end loop;
  end loop;
  return true;
end $$;

revoke all on function public.chart_ok(jsonb), public.list_ok(jsonb) from public, anon, authenticated;
