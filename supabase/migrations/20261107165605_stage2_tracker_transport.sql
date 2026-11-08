-- Stage 2 transport guards. Edited in place: owner confirms never applied.
-- Prerequisites: stage 1, stage 2 tables and tracker_cycle_history_links.
-- No SQL was run by the coding agent. Existing user content is not rewritten.
alter table public.applications add column if not exists tracker_write_pending boolean not null default false;
alter table public.applications add column if not exists revision integer not null default 1 check (revision > 0);

-- Revisions and display timestamps are always assigned by the server. A supplied
-- revision/updated_at cannot move the version forward, backward or into the future.
-- Every accepted UPDATE advances the version, including pipeline commit markers.
create or replace function public.tracker_revision()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.revision = 1;
  else new.revision = old.revision + 1;
  end if;
  new.updated_at = pg_catalog.clock_timestamp();
  return new;
end $$;
drop trigger if exists applications_touch on public.applications;
create trigger applications_touch before insert or update on public.applications
  for each row execute function public.tracker_revision();
-- Tasks use the original server timestamp function; no client-clock guard and no
-- application timestamp is ever copied onto a task.
drop trigger if exists tasks_touch on public.application_tasks;
create trigger tasks_touch before update on public.application_tasks
  for each row execute function public.touch_updated_at();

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

-- Conditional application upsert. Expected 0 means create-only; a positive
-- revision means update that exact own row. Returning projections omit ownership.
-- This replaces unconditional browser upserts, retaining the same unique key.
create or replace function public.tracker_write_application(
  p_record jsonb, p_expected_revision integer, p_application_id uuid default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_row public.applications%rowtype;
begin
  if auth.uid() is null then raise exception 'not permitted'; end if;
  if p_record is null or pg_catalog.jsonb_typeof(p_record) <> 'object'
     or p_record->>'local_id' is null or pg_catalog.char_length(p_record->>'local_id') not between 1 and 64
     or p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'invalid application request' using errcode = 'PT422';
  end if;
  if p_application_id is not null then
    select * into v_row from public.applications where id = p_application_id for update;
  else
    select * into v_row from public.applications
      where user_id = auth.uid() and local_id = p_record->>'local_id' for update;
  end if;
  if found then
    if v_row.revision <> p_expected_revision then
      raise exception 'Tracker revision conflict. Local changes were not applied.' using errcode = 'PT409';
    end if;
    update public.applications set
      local_id=p_record->>'local_id',title=p_record->>'title',org=p_record->>'org',
      category=coalesce(p_record->>'category','general'),status=coalesce(p_record->>'status','planning'),
      priority=coalesce((p_record->>'priority')::smallint,2),deadline=(p_record->>'deadline')::timestamptz,
      location=p_record->>'location',url=p_record->>'url',notes=p_record->>'notes',
      hub_item_id=(p_record->>'hub_item_id')::uuid,cohort_id=(p_record->>'cohort_id')::uuid,
      import_batch=p_record->>'import_batch',cycle_year=(p_record->>'cycle_year')::integer,
      attempt=coalesce((p_record->>'attempt')::integer,1),status_history=coalesce(p_record->'status_history','[]'::jsonb),
      linked_application_id=(p_record->>'linked_application_id')::uuid,tracker_write_pending=true
      where id=v_row.id returning * into v_row;
    if not found then
      raise exception 'Tracker revision conflict. Local changes were not applied.' using errcode = 'PT409';
    end if;
  else
    if p_expected_revision <> 0 or p_application_id is not null then
      raise exception 'Tracker revision conflict. Local changes were not applied.' using errcode = 'PT409';
    end if;
    insert into public.applications (
      local_id,title,org,category,status,priority,deadline,location,url,notes,hub_item_id,cohort_id,
      import_batch,created_at,cycle_year,attempt,status_history,linked_application_id,tracker_write_pending
    ) values (
      p_record->>'local_id',p_record->>'title',p_record->>'org',coalesce(p_record->>'category','general'),
      coalesce(p_record->>'status','planning'),coalesce((p_record->>'priority')::smallint,2),
      (p_record->>'deadline')::timestamptz,p_record->>'location',p_record->>'url',p_record->>'notes',
      (p_record->>'hub_item_id')::uuid,(p_record->>'cohort_id')::uuid,p_record->>'import_batch',
      coalesce((p_record->>'created_at')::timestamptz,pg_catalog.clock_timestamp()),
      (p_record->>'cycle_year')::integer,coalesce((p_record->>'attempt')::integer,1),
      coalesce(p_record->'status_history','[]'::jsonb),(p_record->>'linked_application_id')::uuid,true
    ) on conflict (user_id,local_id) do nothing returning * into v_row;
    if not found then
      raise exception 'Tracker revision conflict. Local changes were not applied.' using errcode = 'PT409';
    end if;
  end if;
  return pg_catalog.jsonb_build_object('id',v_row.id,'local_id',v_row.local_id,
    'revision',v_row.revision,'updated_at',v_row.updated_at);
end $$;
revoke all on function public.tracker_write_application(jsonb,integer,uuid) from public,anon;
grant execute on function public.tracker_write_application(jsonb,integer,uuid) to authenticated;

-- The application lock serializes pipeline/app writes. Any stale retry fails
-- before touching tasks. Missing optional task properties use table defaults.
create or replace function public.tracker_replace_tasks(
  p_application_id uuid, p_expected_revision integer, p_tasks jsonb
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_row public.applications%rowtype;
begin
  if auth.uid() is null then raise exception 'not permitted'; end if;
  if p_tasks is null or pg_catalog.jsonb_typeof(p_tasks) <> 'array'
     or pg_catalog.jsonb_array_length(p_tasks) > 200 then
    raise exception 'invalid requirements' using errcode = 'PT422';
  end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_tasks) x
             where x->>'local_id' is null or pg_catalog.char_length(x->>'local_id') not between 1 and 64
                or x->>'title' is null or pg_catalog.char_length(x->>'title') not between 1 and 120)
     or (select count(distinct x->>'local_id') from pg_catalog.jsonb_array_elements(p_tasks) x)
        <> pg_catalog.jsonb_array_length(p_tasks) then
    raise exception 'invalid requirement identifiers or titles' using errcode = 'PT422';
  end if;
  select * into v_row from public.applications where id = p_application_id for update;
  if not found or v_row.revision is distinct from p_expected_revision then
    raise exception 'Tracker revision conflict. Local changes were not applied.' using errcode = 'PT409';
  end if;
  delete from public.application_tasks t
    where t.application_id = p_application_id
      and (t.local_id is null or not exists (
        select 1 from pg_catalog.jsonb_array_elements(p_tasks) x where x->>'local_id' = t.local_id
      ));
  insert into public.application_tasks (
    application_id,local_id,title,group_name,status,due,effort,importance,notes,external,dep_type,url,
    generated,required,phase,completed_at,position,task_key
  ) select p_application_id,t.local_id,t.title,coalesce(t.group_name,'Other'),coalesce(t.status,'not_started'),
      t.due,coalesce(t.effort,'M'),coalesce(t.importance,'medium'),t.notes,coalesce(t.external,false),
      t.dep_type,t.url,coalesce(t.generated,false),coalesce(t.required,true),coalesce(t.phase,'pre'),
      t.completed_at,coalesce(t.position,0),t.task_key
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
    phase=excluded.phase,completed_at=excluded.completed_at,position=excluded.position,task_key=excluded.task_key;
  update public.applications set tracker_write_pending = false where id = p_application_id returning * into v_row;
  if not found then
    raise exception 'Tracker revision conflict. Local changes were not applied.' using errcode = 'PT409';
  end if;
  return pg_catalog.jsonb_build_object('revision',v_row.revision,'updated_at',v_row.updated_at);
end $$;
revoke all on function public.tracker_replace_tasks(uuid,integer,jsonb) from public,anon;
grant execute on function public.tracker_replace_tasks(uuid,integer,jsonb) to authenticated;

-- Deletion also compares a revision, so an offline deletion cannot erase a newer
-- edit. A missing or changed row is a visible conflict, never a successful no-op.
create or replace function public.tracker_delete_application(
  p_application_id uuid, p_expected_revision integer
) returns void language plpgsql security invoker set search_path = '' as $$
declare v_revision integer;
begin
  if auth.uid() is null then raise exception 'not permitted'; end if;
  select revision into v_revision from public.applications where id = p_application_id for update;
  if not found or v_revision is distinct from p_expected_revision then
    raise exception 'Tracker revision conflict. Local changes were not applied.' using errcode = 'PT409';
  end if;
  delete from public.applications where id = p_application_id;
  if not found then
    raise exception 'Tracker revision conflict. Local changes were not applied.' using errcode = 'PT409';
  end if;
end $$;
revoke all on function public.tracker_delete_application(uuid,integer) from public,anon;
grant execute on function public.tracker_delete_application(uuid,integer) to authenticated;
