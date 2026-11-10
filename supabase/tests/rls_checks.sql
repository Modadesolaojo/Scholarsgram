-- =====================================================================
-- RLS CHECKS for stages 1 to 4. Run in the Supabase SQL editor on the TEST project.
-- Before running: sign up TWO real test accounts through the app preview, then
-- replace USER_A_UUID and USER_B_UUID below (Authentication -> Users -> copy the "User UID").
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
select pg_temp.act_as('USER_A_UUID');
insert into public.applications (title, local_id) values ('A private application', 'a-1');
insert into public.application_tasks (application_id, title, local_id)
  select id, 'A task', 't-1' from public.applications where local_id = 'a-1';
do $$ begin raise notice 'PASS: A can create own application and task'; end $$;

-- 2. B cannot see A's rows
reset role;
select pg_temp.act_as('USER_B_UUID');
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
  perform pg_temp.act_as('USER_B_UUID');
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
select pg_temp.act_as('USER_A_UUID');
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
  if exists (select 1 from public.profiles where user_id = 'USER_B_UUID'::uuid) then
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

-- =====================================================================
-- STAGE 3: community identity (pseudonyms). Needs stage 3 applied.
-- Both test users are marked eligible inside this transaction only.
-- =====================================================================
reset role;
update public.profiles set adult_confirmed_at = now(), guidelines_accepted_at = now(), eligible_at = now()
 where user_id in ('USER_A_UUID'::uuid, 'USER_B_UUID'::uuid);

-- 8. A creates a pseudonym; format and uniqueness rules are enforced server-side
select pg_temp.act_as('USER_A_UUID');
select public.community_profile_create('QA_Stage3_Owl');
do $$ begin
  if (public.alias_check('qa_stage3_owl')->>'ok')::boolean then raise exception 'FAIL: duplicate alias allowed (ignoring case)'; end if;
  if (public.alias_check('Admin123')->>'ok')::boolean then raise exception 'FAIL: reserved alias allowed'; end if;
  if (public.alias_check('me@gmail.com')->>'ok')::boolean then raise exception 'FAIL: email-style alias allowed'; end if;
  raise notice 'PASS: alias rules enforced (unique ignoring case, reserved, email)';
end $$;

-- 9. B cannot take A's name and cannot read internal ids or other profiles
reset role;
select pg_temp.act_as('USER_B_UUID');
do $$ begin
  begin
    perform public.community_profile_create('qa_stage3_owl');
    raise exception 'FAIL: B took A alias';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: B cannot take A alias';
  end;
  begin
    perform user_id from public.community_profiles limit 1;
    raise exception 'FAIL: user_id column is readable';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: user_id column is not readable';
  end;
  begin
    perform 1 from public.pseudonym_history limit 1;
    raise exception 'FAIL: pseudonym_history is directly readable';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: pseudonym_history is not directly readable';
  end;
  if (select count(*) from public.community_profiles) <> 0 then raise exception 'FAIL: B can see A community profile'; end if;
  raise notice 'PASS: B sees no other community profiles';
end $$;

-- 10. A renames once per 30 days; the old name stays reserved for 90 days
reset role;
select pg_temp.act_as('USER_A_UUID');
select public.alias_change('QA_Stage3_Ibis');
do $$ begin
  begin
    perform public.alias_change('QA_Stage3_Cedar');
    raise exception 'FAIL: second rename within 30 days allowed';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: 30-day rename rule';
  end;
end $$;
reset role;
select pg_temp.act_as('USER_B_UUID');
do $$ begin
  if (public.alias_check('QA_Stage3_Owl')->>'ok')::boolean then raise exception 'FAIL: A old name not reserved'; end if;
  raise notice 'PASS: old name reserved for 90 days';
end $$;

-- 11. Signed-out visitors cannot call identity functions
reset role;
set local role anon;
do $$ begin
  begin
    perform public.alias_check('Free_Name_1');
    raise exception 'FAIL: anon called alias_check';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: anon blocked from identity functions';
  end;
end $$;

-- =====================================================================
-- STAGE 4: Hub. Needs stage 4 applied. USER_A is made an admin inside this transaction only.
-- =====================================================================
reset role;
update public.profiles set role = 'admin' where user_id = 'USER_A_UUID'::uuid;

-- 12. B saves a draft and submits it; clients have no direct table access
select pg_temp.act_as('USER_B_UUID');
do $$
declare d jsonb; v_id uuid;
begin
  d := public.hub_save_draft(null, 'event', jsonb_build_object('title','QA Stage4 event','org','QA Org',
    'description', repeat('A proper description. ', 6), 'location','Lagos','eventAt','2099-01-01T10:00:00Z',
    'regUrl','https://example.com/r','sourceUrl','https://example.com/s'));
  v_id := (d->>'id')::uuid;
  perform public.hub_submit(v_id);
  begin perform 1 from public.hub_submissions limit 1; raise exception 'FAIL: hub_submissions readable';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; raise notice 'PASS: hub tables not directly readable'; end;
  if (select count(*) from public.hub_list(null,null,null,50,0)) is null then null; end if;
  if jsonb_array_length(public.hub_list(null,null,null,50,0)) <> 0 then raise exception 'FAIL: unpublished item listed'; end if;
  raise notice 'PASS: B submitted; pending items are not public';
end $$;

-- 13. A (member rights only) cannot decide; only admins can, and only valid transitions
-- (B is not an admin)
select pg_temp.act_as('USER_B_UUID');
do $$ begin
  begin perform public.admin_hub_queue('pending'); raise exception 'FAIL: member read admin queue';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; raise notice 'PASS: member blocked from admin_hub_queue'; end;
end $$;
reset role;
select pg_temp.act_as('USER_A_UUID');
do $$
declare q jsonb; v_id uuid;
begin
  q := public.admin_hub_queue('pending'); v_id := (q->0->>'id')::uuid;
  begin perform public.admin_hub_decide(v_id, 'published', null); raise exception 'FAIL: pending jumped to published';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; raise notice 'PASS: pending cannot skip approval'; end;
  perform public.admin_hub_decide(v_id, 'approved', null);
  perform public.admin_hub_decide(v_id, 'published', null);
  if jsonb_array_length(public.hub_list(null,null,null,50,0)) <> 1 then raise exception 'FAIL: published item not listed'; end if;
  raise notice 'PASS: admin approve then publish; item is public';
end $$;

-- 14. Signed-out visitors can browse published items but not submit
reset role;
set local role anon;
do $$ begin
  perform public.hub_list(null,null,null,10,0);
  begin perform public.hub_save_draft(null,'event','{}'::jsonb); raise exception 'FAIL: anon saved a draft';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; raise notice 'PASS: anon can browse, cannot submit'; end;
end $$;

rollback;   -- nothing above is kept
