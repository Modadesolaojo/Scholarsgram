-- Stage 2 transport guards. NEW migration; never run by the coding agent.
-- Prerequisites: stage 1, stage 2 tables and tracker_cycle_history_links.
-- Existing user content is not rewritten. The default marks pre-existing copies
-- readable; new app writes are pending until their pipeline transaction commits.
alter table public.applications add column if not exists tracker_write_pending boolean not null default false;

-- Client write timestamps are needed for last-write-wins and idempotent retries.
-- The earlier touch trigger replaced them with request time, allowing old retries
-- to overwrite newer edits. Scope the replacement to the two tracker tables;
-- leave the general touch_updated_at function intact for other future features.
create or replace function public.tracker_write_clock()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.updated_at < old.updated_at then return null; end if;
  return new;
end $$;
drop trigger if exists applications_touch on public.applications;
create trigger applications_touch before update on public.applications
  for each row execute function public.tracker_write_clock();
drop trigger if exists tasks_touch on public.application_tasks;
create trigger tasks_touch before update on public.application_tasks
  for each row execute function public.tracker_write_clock();

-- Existing rows at the quota must still be upsertable. Serialize quota checks
-- so concurrent inserts cannot exceed the limits. Ownership RLS stays intact.
create or replace function public.limit_applications()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and new.user_id <> auth.uid() then
    raise exception 'not permitted';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('tracker-apps:' || new.user_id::text, 0));
  if new.local_id is not null and exists (
    select 1 from public.applications where user_id = new.user_id and local_id = new.local_id
  ) then return new; end if;
  if (select count(*) from public.applications where user_id = new.user_id) >= 1000 then
    raise exception 'application limit reached (1000)';
  end if;
  return new;
end $$;

create or replace function public.limit_tasks()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and new.user_id <> auth.uid() then
    raise exception 'not permitted';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('tracker-tasks:' || new.application_id::text, 0));
  if new.local_id is not null and exists (
    select 1 from public.application_tasks where application_id = new.application_id and local_id = new.local_id
  ) then return new; end if;
  if (select count(*) from public.application_tasks where application_id = new.application_id) >= 200 then
    raise exception 'task limit reached (200 per application)';
  end if;
  return new;
end $$;

-- Lock the owning application while replacing its pipeline. A later application
-- update cannot interleave with these task writes, and an old pipeline cannot
-- overwrite a newer application version. SECURITY INVOKER preserves all RLS.
create or replace function public.tracker_replace_tasks(
  p_application_id uuid, p_expected_at timestamptz, p_tasks jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
declare v_at timestamptz;
begin
  if auth.uid() is null then raise exception 'not permitted'; end if;
  if p_tasks is null or pg_catalog.jsonb_typeof(p_tasks) <> 'array'
     or pg_catalog.jsonb_array_length(p_tasks) > 200 then
    raise exception 'invalid requirements';
  end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_tasks) x
             where x->>'local_id' is null or pg_catalog.char_length(x->>'local_id') not between 1 and 64)
     or (select count(distinct x->>'local_id') from pg_catalog.jsonb_array_elements(p_tasks) x)
        <> pg_catalog.jsonb_array_length(p_tasks) then
    raise exception 'invalid requirement identifiers';
  end if;
  select updated_at into v_at from public.applications where id = p_application_id for update;
  if not found or v_at is distinct from p_expected_at then raise exception 'application version changed'; end if;
  delete from public.application_tasks t
    where t.application_id = p_application_id
      and (t.local_id is null or not exists (
        select 1 from pg_catalog.jsonb_array_elements(p_tasks) x where x->>'local_id' = t.local_id
      ));
  insert into public.application_tasks (
    application_id,local_id,title,group_name,status,due,effort,importance,notes,external,dep_type,url,
    generated,required,phase,completed_at,position,task_key,updated_at
  ) select p_application_id,t.local_id,t.title,t.group_name,t.status,t.due,t.effort,t.importance,t.notes,
      t.external,t.dep_type,t.url,t.generated,t.required,t.phase,t.completed_at,t.position,t.task_key,p_expected_at
    from pg_catalog.jsonb_to_recordset(p_tasks) as t(
      local_id text,title text,group_name text,status text,due timestamptz,effort text,importance text,notes text,
      external boolean,dep_type text,url text,generated boolean,required boolean,phase text,completed_at timestamptz,
      position integer,task_key text
    )
  where t.local_id is not null
  on conflict (application_id,local_id) do update set
    title=excluded.title,group_name=excluded.group_name,status=excluded.status,due=excluded.due,
    effort=excluded.effort,importance=excluded.importance,notes=excluded.notes,external=excluded.external,
    dep_type=excluded.dep_type,url=excluded.url,generated=excluded.generated,required=excluded.required,
    phase=excluded.phase,completed_at=excluded.completed_at,position=excluded.position,task_key=excluded.task_key,
    updated_at=excluded.updated_at;
  update public.applications set tracker_write_pending = false where id = p_application_id;
end $$;
revoke all on function public.tracker_replace_tasks(uuid,timestamptz,jsonb) from public,anon;
grant execute on function public.tracker_replace_tasks(uuid,timestamptz,jsonb) to authenticated;
