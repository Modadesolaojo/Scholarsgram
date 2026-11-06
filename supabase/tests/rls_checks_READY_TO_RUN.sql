-- =====================================================================
-- RLS CHECKS for stages 1 and 2. Run in the Supabase SQL editor on the TEST project.
-- Before running: sign up TWO real test accounts through the app preview, then
-- replace dd0526e2-a181-4a9e-b3c1-76d9548de64b and 6160e0c6-b246-4e3e-be49-3aae50e96852 below (Authentication -> Users -> copy the "User UID").
-- Everything runs inside a transaction and is rolled back at the end.
-- Each check prints a NOTICE: "PASS: ..." Any problem raises an error and stops.
-- Not yet executed by the author.
-- =====================================================================
begin;

-- helper: act as a signed-in user
create or replace function pg_temp.act_as(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid, true);
  execute 'set local role authenticated';
end $$;

-- 1. A creates an application and a task
select pg_temp.act_as('dd0526e2-a181-4a9e-b3c1-76d9548de64b');
insert into public.applications (title, local_id) values ('A private application', 'a-1');
insert into public.application_tasks (application_id, title, local_id)
  select id, 'A task', 't-1' from public.applications where local_id = 'a-1';
do $$ begin raise notice 'PASS: A can create own application and task'; end $$;

-- 2. B cannot see A's rows
reset role;
select pg_temp.act_as('6160e0c6-b246-4e3e-be49-3aae50e96852');
do $$ begin
  if (select count(*) from public.applications) <> 0 then raise exception 'FAIL: B can read A applications'; end if;
  if (select count(*) from public.application_tasks) <> 0 then raise exception 'FAIL: B can read A tasks'; end if;
  raise notice 'PASS: B cannot read A data';
end $$;

-- 3. B cannot attach a task to A's application
do $$
declare v_app uuid;
begin
  execute 'reset role';
  select id into v_app from public.applications where local_id = 'a-1';
  perform pg_temp.act_as('6160e0c6-b246-4e3e-be49-3aae50e96852');
  begin
    insert into public.application_tasks (application_id, title) values (v_app, 'sneaky');
    raise exception 'FAIL: B attached a task to A application';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: B blocked from attaching tasks to A application';
  end;
end $$;

-- 4. B cannot update or delete A's application (0 rows affected)
do $$
declare n int;
begin
  update public.applications set title = 'hacked' where local_id = 'a-1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B updated A application'; end if;
  delete from public.applications where local_id = 'a-1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B deleted A application'; end if;
  raise notice 'PASS: B cannot update or delete A application';
end $$;

-- 5. A cannot promote themselves to admin or fake eligibility
reset role;
select pg_temp.act_as('dd0526e2-a181-4a9e-b3c1-76d9548de64b');
do $$
begin
  begin
    update public.profiles set role = 'admin' where user_id = auth.uid();
    raise exception 'FAIL: A changed own role';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: A cannot change role';
  end;
  begin
    update public.profiles set eligible_at = now() where user_id = auth.uid();
    raise exception 'FAIL: A set own eligible_at';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: A cannot set eligible_at directly';
  end;
end $$;

-- 6. A cannot read B's profile
do $$ begin
  if exists (select 1 from public.profiles where user_id = '6160e0c6-b246-4e3e-be49-3aae50e96852'::uuid) then
    raise exception 'FAIL: A can read B profile';
  end if;
  raise notice 'PASS: A cannot read B profile';
end $$;

-- 7. Signed-out visitors (anon) see nothing
reset role;
set local role anon;
do $$ begin
  begin
    perform count(*) from public.applications;
    raise exception 'FAIL: anon could query applications';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: anon blocked from applications';
  end;
end $$;

reset role;
-- The Supabase SQL editor does not show NOTICE lines, so we finish with a deliberate
-- message. This also rolls everything back. If you see "ALL CHECKS PASSED", it worked.
do $$ begin raise exception 'ALL CHECKS PASSED - nothing was saved (this red message is expected)'; end $$;
rollback;
