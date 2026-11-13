-- Stage 8 (Feedback) checks. Self-contained; ALWAYS rolls back by raising an exception whose message is the PASS report.
-- Run in the SQL editor on the TEST project. Verified on scholarsgram-test on 2026-11-13: 9 checks passed.
do $$
declare a uuid := gen_random_uuid(); adm uuid := gen_random_uuid(); rep text := ''; j jsonb; fid uuid; i int; st text;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa8a@example.test',now(),now(),now(),'{}','{}'),
           (adm, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa8adm@example.test',now(),now(),now(),'{}','{}');
  update public.profiles set adult_confirmed_at=now(), guidelines_accepted_at=now(), eligible_at=now() where user_id in (a,adm);
  update public.profiles set role='admin' where user_id = adm;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  perform public.feedback_send('Idea', 'Guest idea here', '#/tracker');
  begin perform public.feedback_send('Idea', 'no', null); raise exception 'FAIL short accepted';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS too-short feedback refused\n'; end;
  begin perform public.feedback_send('Hack', 'a valid length message', null); raise exception 'FAIL bad kind accepted';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS unknown type refused\n'; end;
  begin perform public.feedback_list(); raise exception 'FAIL guest read list';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS guests cannot read feedback\n'; end;
  rep := rep || E'PASS guests can send feedback\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  perform public.community_profile_create('QA8_Owl_Fox');
  perform public.feedback_send('Something broke', 'Member report body', '#/cohorts');
  begin perform public.feedback_list(); raise exception 'FAIL member read list';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS members cannot read feedback\n'; end;
  for i in 1..9 loop perform public.feedback_send('Other', 'Filler message number ' || i, null); end loop;
  begin perform public.feedback_send('Other', 'Eleventh in a day', null); raise exception 'FAIL daily limit';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS 10 a day limit\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true); set local role authenticated;
  j := public.feedback_list();
  if not exists (select 1 from jsonb_array_elements(j) e where e->>'msg' = 'Member report body' and e->>'from' = 'QA8_Owl_Fox') then raise exception 'FAIL label %', j; end if;
  if not exists (select 1 from jsonb_array_elements(j) e where e->>'msg' = 'Guest idea here' and e->>'from' = 'Guest') then raise exception 'FAIL guest label'; end if;
  if j::text ilike '%qa8a@%' or j::text ilike '%user_id%' then raise exception 'FAIL identity leak'; end if;
  rep := rep || E'PASS admin sees messages with pseudonym or Guest label, no identity\n';
  fid := (select (e->>'id')::uuid from jsonb_array_elements(j) e where e->>'msg' = 'Guest idea here');
  perform public.feedback_set_status(fid, 'planned');
  begin perform public.feedback_set_status(fid, 'bogus'); raise exception 'FAIL bogus status';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS unknown status refused\n'; end;
  if not exists (select 1 from jsonb_array_elements(public.admin_audit_list(5)) e where e->>'action' = 'Feedback planned') then raise exception 'FAIL not audited'; end if;
  reset role;
  select status into st from public.feedback where id = fid; if st <> 'planned' then raise exception 'FAIL status %', st; end if;
  rep := rep || E'PASS admin can set status, and it is audited\n';
  raise exception 'REPORT%', E'\n' || rep;
end $$;
