# Owner-only TEST SQL checks — not executed by the agent

The owner confirmed this migration has never been applied. Review and apply the edited 20261107165605_stage2_tracker_transport.sql on TEST only. Do not run an older draft first. These are proposed checks, not reported results. Offline parsing does not execute SQL or PL/pgSQL.

## Before and after applying the migration

Run this before and after and compare counts/policies/table grants. Counts must be unchanged by migration application. Existing content/timestamps must not be rewritten. The new revision is 1 on pre-existing rows; tracker_write_pending is false. Take a TEST backup first. DDL changes functions/triggers and takes table locks; it is not a purely additive behavioural change.

```sql
select 'applications' as table_name, count(*) from public.applications
union all select 'application_tasks', count(*) from public.application_tasks;
select tablename, policyname, roles, cmd, qual, with_check
from pg_policies where schemaname='public'
and tablename in ('applications','application_tasks') order by tablename,policyname;
select table_name,grantee,privilege_type from information_schema.role_table_grants
where table_schema='public' and table_name in ('applications','application_tasks')
order by table_name,grantee,privilege_type;
```

After application:

```sql
select count(*) filter (where revision<>1) as unexpected_initial_revisions,
       count(*) filter (where tracker_write_pending) as unexpected_pending
from public.applications;
select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('applications','application_tasks');
select p.proname,p.prosecdef,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in
('tracker_revision','tracker_write_application','tracker_replace_tasks','tracker_delete_application','limit_applications','limit_tasks');
select t.tgname,pg_get_triggerdef(t.oid) from pg_trigger t
where t.tgrelid in ('public.applications'::regclass,'public.application_tasks'::regclass) and not t.tgisinternal;
select f.signature,has_function_privilege('anon',f.signature,'EXECUTE') as anon_execute,
       has_function_privilege('authenticated',f.signature,'EXECUTE') as authenticated_execute
from (values ('public.tracker_write_application(jsonb,integer,uuid)'),
('public.tracker_replace_tasks(uuid,integer,jsonb)'),
('public.tracker_delete_application(uuid,integer)')) f(signature);
```

Expect RLS true; functions invoker (prosecdef=false), the revised functions have empty search_path; application trigger uses tracker_revision on INSERT/UPDATE, tasks_touch uses the original touch_updated_at; RPC grants false/true. Quota function bodies remain exactly as in the previous PR draft. Trigger-only helpers retain PostgreSQL's ordinary function privileges; no existing table grant/policy changes.

## Transactional behaviour, defaults and account isolation

Replace BOTH UUID placeholders with two existing, different, verified throwaway TEST accounts. No actual account IDs belong in PR comments/screenshots. Run the complete block. It uses authenticated/RLS context and rolls back all fixtures. Any failed assertion is a failing check; do not suppress it or run against production.

```sql
begin;
set local plpgsql.check_asserts = on;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"REPLACE_WITH_TEST_ACCOUNT_A_UUID","role":"authenticated"}',true);
select set_config('tracker.check_account_b','REPLACE_WITH_TEST_ACCOUNT_B_UUID',true);
do $$
declare r jsonb; app_id uuid; rev integer; stale integer; before_notes text;
        key text := 'revision-check-' || gen_random_uuid()::text; caught boolean;
begin
  r := public.tracker_write_application(jsonb_build_object(
    'local_id',key,'title','Revision test fixture','category','general',
    'cycle_year',2027,'attempt',1,'status_history','[]'::jsonb,
    'revision',999999,'updated_at','2099-01-01T00:00:00.123456Z'),0);
  app_id := (r->>'id')::uuid; rev := (r->>'revision')::integer;
  assert rev=1, 'insert revision must be server-set 1';
  assert (r->>'updated_at')::timestamptz < clock_timestamp()+interval '1 minute', 'future client time was accepted';
  r := public.tracker_replace_tasks(app_id,rev,'[
    {"local_id":"minimal","title":"Minimal task"},
    {"local_id":"nullable","title":"Nullable task","group_name":null,"status":null,"effort":null,"importance":null,"external":null,"generated":null,"required":false,"phase":null,"position":null}
  ]'::jsonb);
  rev := (r->>'revision')::integer;
  assert rev=2, 'pipeline must increase revision';
  assert exists(select 1 from public.application_tasks where application_id=app_id and local_id='minimal'
    and group_name='Other' and status='not_started' and effort='M' and importance='medium'
    and external=false and generated=false and required=true and phase='pre' and position=0), 'missing defaults';
  assert exists(select 1 from public.application_tasks where application_id=app_id and local_id='nullable'
    and group_name='Other' and status='not_started' and effort='M' and importance='medium'
    and external=false and generated=false and required=false and phase='pre' and position=0), 'null defaults/explicit false';
  -- A task with a future display timestamp must still be replaced, not skipped.
  insert into public.application_tasks(application_id,local_id,title,updated_at)
    values(app_id,'future','Old task','2099-01-01T00:00:00.123456Z');
  r := public.tracker_replace_tasks(app_id,rev,'[{"local_id":"future","title":"Replaced task"}]');
  rev := (r->>'revision')::integer;
  assert rev=3, 'second pipeline revision';
  assert exists(select 1 from public.application_tasks where application_id=app_id and local_id='future'
    and title='Replaced task' and updated_at<clock_timestamp()+interval '1 minute'), 'future task silently skipped';
  -- Simulate two readers with the same revision. Device A wins; B/old retries fail.
  stale := rev;
  r := public.tracker_write_application(jsonb_build_object('local_id',key,'title','Accepted device A edit',
    'notes','accepted','cycle_year',2027,'attempt',1,'updated_at','1900-01-01T00:00:00Z'),rev,app_id);
  rev := (r->>'revision')::integer;
  assert rev=stale+1, 'server increment';
  caught := false;
  begin
    perform public.tracker_write_application(jsonb_build_object('local_id',key,'title','Stale device B edit'),stale,app_id);
  exception when sqlstate 'PT409' then caught := true; end;
  assert caught, 'old application retry must conflict';
  caught := false;
  begin perform public.tracker_replace_tasks(app_id,stale,'[]');
  exception when sqlstate 'PT409' then caught := true; end;
  assert caught, 'old pipeline retry must conflict';
  caught := false;
  begin perform public.tracker_delete_application(app_id,stale);
  exception when sqlstate 'PT409' then caught := true; end;
  assert caught, 'old deletion must conflict';
  assert exists(select 1 from public.applications where id=app_id and title='Accepted device A edit' and revision=rev), 'conflict changed application';
  assert exists(select 1 from public.application_tasks where application_id=app_id and title='Replaced task'), 'conflict changed tasks';
  -- Switch identity inside this test transaction, not the application.
  perform set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('tracker.check_account_b'),'role','authenticated')::text,true);
  assert not exists(select 1 from public.applications where id=app_id), 'B read A application';
  assert not exists(select 1 from public.application_tasks where application_id=app_id), 'B read A tasks';
  caught := false;
  begin perform public.tracker_replace_tasks(app_id,rev,'[]');
  exception when sqlstate 'PT409' then caught := true; end;
  assert caught, 'B mutated A pipeline';
end $$;
rollback;
```

Do not claim live RLS/concurrency proof from mocks. Also use two browser sessions at the same loaded revision: A edits while offline, B edits/syncs online, reconnect A. A must retain its edit, show Not synced yet and Review; reload must not clear that conflict. Review -> Cancel retains it; Review -> Use account copy requires explicit confirmation and retains recovery metadata; Review and merge -> reselect -> Keep local changes performs a fresh conditional write. Repeat with an offline cloud deletion and with a concurrent pipeline edit. The mocked suite covers a genuinely overlapping delayed request; the SQL block above checks the same stale revision contract serially. Run the existing owner RLS checks too.

Quota checks remain: at 1000 applications an existing local_id remains upsertable through the write RPC while a new local_id fails; at 200 tasks existing task IDs remain upsertable while 201 tasks fail. Use throwaway TEST fixtures and roll back. Confirm row counts again afterwards; this agent has not run these checks.
