-- GT mocks stage 3 checks. Self-contained; ALWAYS rolls back by raising an exception whose message is the PASS report.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); x uuid := gen_random_uuid(); u uuid; rep text := '';
  c jsonb; r jsonb; s jsonb; ans jsonb; cid uuid; ids uuid[];
begin
  foreach u in array array[a,b,x] loop
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
      values (u, '00000000-0000-0000-0000-000000000000','authenticated','authenticated',u||'@example.test',now(),now(),now(),'{}','{}');
    insert into public.profiles (user_id) values (u) on conflict do nothing;
    update public.profiles set adult_confirmed_at=now(), guidelines_accepted_at=now(), eligible_at=now(), beta_opt_in_at=now() where user_id = u;
  end loop;
  insert into public.community_profiles (user_id, alias) values (a,'QaKiteOne'), (b,'QaKiteTwo'), (x,'QaKiteThree');
  update public.feature_flags set enabled = true where key = 'mocks';

  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  begin perform public.mock_challenge_create('gt_general', 10, 'QaKiteOne'); raise exception 'FAIL self';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS cannot challenge yourself\n'; end;
  c := public.mock_challenge_create('gt_general', 10, 'qakitetwo'); cid := (c->>'id')::uuid;
  if c::text like '%' || b || '%' or c::text like '%example.test%' then raise exception 'FAIL identity leak'; end if;
  rep := rep || E'PASS challenge by pseudonym, no ids or emails\n';
  begin perform count(*) from public.mock_challenges; raise exception 'FAIL table readable';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS table not readable\n'; end;
  if public.notifications_list()->>'unread' <> '0' then raise exception 'FAIL sender notified'; end if;
  s := public.mock_start('gt_general', 40);
  reset role;
  select question_ids into ids from public.mock_challenges where id = cid;
  if exists (select 1 from jsonb_array_elements(s->'questions') e where (e->>'id')::uuid = any(ids)) then raise exception 'FAIL solo overlap'; end if;
  rep := rep || E'PASS solo mocks skip open challenge questions\n';
  select jsonb_object_agg(q.id, q.answer) into ans from public.mock_questions q where q.id = any(ids);

  set local role authenticated;
  r := public.mock_challenge_play(cid);
  r := public.mock_submit((r->>'attempt')::uuid, ans);
  if r ? 'score' or r ? 'review' then raise exception 'FAIL early result %', r; end if;
  c := public.mock_challenge_get(cid);
  if c->>'you' is not null or c ? 'review' or (c->>'finished')::boolean then raise exception 'FAIL early detail'; end if;
  rep := rep || E'PASS no score or answers before both finish\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',x,'role','authenticated')::text, true); set local role authenticated;
  begin perform public.mock_challenge_play(cid); raise exception 'FAIL outsider';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS third person cannot join a named challenge\n'; end;
  c := public.mock_challenge_create('oil_gas', 10);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
  r := public.notifications_list();
  if r->>'unread' <> '1' or jsonb_array_length(r->'items') <> 1
    or r#>>'{items,0,challengeId}' is distinct from cid::text
    or r#>>'{items,0,alias}' is distinct from 'QaKiteOne'
    or r::text like '%' || a || '%' then raise exception 'FAIL direct invite %', r; end if;
  perform public.notifications_read();
  if public.notifications_list()->>'unread' <> '0' then raise exception 'FAIL read'; end if;
  rep := rep || E'PASS recipient gets one readable invitation\n';
  r := public.mock_challenge_play(cid);
  if public.mock_challenge_play(cid)->>'attempt' <> r->>'attempt' then raise exception 'FAIL resume'; end if;
  perform public.mock_submit((r->>'attempt')::uuid, '{}');
  r := public.mock_challenge_get(cid);
  if r->>'outcome' <> 'lost' or (r->'their'->>'score')::int <> 10 or jsonb_array_length(r->'review') <> 10 then raise exception 'FAIL result %', r; end if;
  rep := rep || E'PASS both finished: scores, winner and answers shown\n';
  if (public.mock_challenge_get((c->>'id')::uuid)) ? 'questions' then raise exception 'FAIL link preview'; end if;
  perform public.mock_challenge_play((c->>'id')::uuid);
  if jsonb_array_length(public.notifications_list()->'items') <> 1 then raise exception 'FAIL link notified'; end if;
  rep := rep || E'PASS link challenge can be accepted\n';
  reset role;
  insert into public.blocks (blocker_id, blocked_id)
    select p.id, q.id from public.community_profiles p, public.community_profiles q where p.user_id = b and q.user_id = a;
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  begin perform public.mock_challenge_create('gt_general', 10, 'QaKiteTwo'); raise exception 'FAIL blocked';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  if jsonb_array_length(public.mock_challenge_list()) <> 0 then raise exception 'FAIL blocked listed'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true);
  if jsonb_array_length(public.notifications_list()->'items') <> 0 then raise exception 'FAIL blocked invite'; end if;
  rep := rep || E'PASS blocks are respected\n';
  reset role;
  raise exception 'REPORT%', E'\n' || rep;
end $$;
