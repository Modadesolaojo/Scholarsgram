-- GT mocks stage 1 checks. Self-contained; ALWAYS rolls back by raising an exception whose message is the PASS report.
do $$
declare a uuid := gen_random_uuid(); rep text := ''; j jsonb; r jsonb; ans jsonb; att uuid; n int;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qamocks@example.test',now(),now(),now(),'{}','{}');
  insert into public.profiles (user_id) values (a) on conflict do nothing;
  update public.profiles set adult_confirmed_at=now(), guidelines_accepted_at=now(), eligible_at=now() where user_id = a;
  update public.feature_flags set enabled = true where key = 'mocks';
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  begin perform public.mock_start('gt_general', 10); raise exception 'FAIL non-beta';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS beta required\n'; end;
  perform public.beta_join();
  begin perform public.mock_start('gt_general', 15); raise exception 'FAIL bad count';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS only 10/20/30/40\n'; end;
  begin perform count(*) from public.mock_questions; raise exception 'FAIL bank readable';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS bank not readable\n'; end;
  foreach n in array array[10,20,30,40] loop
    j := public.mock_start('oil_gas', n);
    if jsonb_array_length(j->'questions') <> n or j::text like '%"answer"%' then raise exception 'FAIL start %', n; end if;
    if (select count(distinct e->>'id') from jsonb_array_elements(j->'questions') e) <> n then raise exception 'FAIL repeats'; end if;
  end loop;
  perform public.mock_start('gt_general', 40);
  rep := rep || E'PASS every size works, no answers sent, no repeats\n';
  foreach n in array array[10,20,30,40] loop
    j := public.mock_start('gt_general', n);
    if jsonb_array_length(j->'questions') <> n or j::text like '%"answer"%' then raise exception 'FAIL general %', n; end if;
    if (select count(distinct e->>'id') from jsonb_array_elements(j->'questions') e) <> n then raise exception 'FAIL repeats'; end if;
    if (select count(*) from jsonb_array_elements(j->'questions') e where e->>'exhibit' is not null) < (n/3*2+2)/3 then raise exception 'FAIL charts'; end if;
  end loop;
  rep := rep || E'PASS General GT charts all sizes\n';
  att := (j->>'attempt')::uuid;
  if public.mock_leave(att) <> 1 then raise exception 'FAIL leave'; end if;
  reset role;
  select jsonb_object_agg(q.id, q.answer) into ans from public.mock_attempts t join public.mock_questions q on q.id = any(t.question_ids) where t.id = att;
  set local role authenticated;
  r := public.mock_submit(att, ans);
  if (r->>'score')::int <> 40 or (r->>'leaves')::int <> 1 then raise exception 'FAIL score %', r->>'score'; end if;
  rep := rep || E'PASS server scores and keeps leave count\n';
  begin perform public.mock_submit(att, ans); raise exception 'FAIL resubmit';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS one submission only\n'; end;
  reset role;
  raise exception 'REPORT%', E'\n' || rep;
end $$;
