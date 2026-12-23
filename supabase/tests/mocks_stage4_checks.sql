-- GT mocks stage 4 checks. Self-contained; ALWAYS rolls back by raising an exception whose message is the PASS report.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); x uuid := gen_random_uuid(); u uuid; rep text := '';
  r jsonb; ans jsonb; cid uuid; att uuid; room uuid; p record;
begin
  foreach u in array array[a,b,x] loop
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
      values (u, '00000000-0000-0000-0000-000000000000','authenticated','authenticated',u||'@example.test',now(),now(),now(),'{}','{}');
    insert into public.profiles (user_id) values (u) on conflict do nothing;
    update public.profiles set adult_confirmed_at=now(), guidelines_accepted_at=now(), eligible_at=now(), beta_opt_in_at=now() where user_id = u;
  end loop;
  insert into public.community_profiles (user_id, alias) values (a,'QaKiteOne'), (b,'QaKiteTwo'), (x,'QaKiteThree');
  update public.feature_flags set enabled = true where key = 'mocks';

  insert into public.cohorts (type, name) values ('job','QA mocks room') returning id into room;
  insert into public.cohort_memberships (profile_id, cohort_id)
    select id, room from public.community_profiles where user_id in (a,b);
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  if jsonb_array_length(public.mock_share_targets()) <> 1 then raise exception 'FAIL targets'; end if;
  cid := (public.mock_challenge_create('gt_general', 10, 'QaKiteTwo')->>'id')::uuid;
  reset role;
  select jsonb_object_agg(q.id, q.answer) into ans from public.mock_challenges c join public.mock_questions q on q.id = any(c.question_ids) where c.id = cid;
  set local role authenticated;
  r := public.mock_challenge_play(cid); perform public.mock_submit((r->>'attempt')::uuid, ans);
  begin perform public.mock_share(cid, room); raise exception 'FAIL early share';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS nothing to share before it is over\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
  r := public.mock_challenge_play(cid); perform public.mock_submit((r->>'attempt')::uuid, '{}');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  perform public.mock_share(cid, room);
  begin perform public.mock_share(cid, room); raise exception 'FAIL twice';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS one post per result\n'; end;
  reset role;
  select kind, title, body into p from public.community_posts where cohort_id = room;
  if p.kind <> 'Win' or p.title || p.body like '%QaKiteTwo%' or p.body not like '%10/10%' then raise exception 'FAIL post %', p; end if;
  rep := rep || E'PASS winner gets a Win post that does not name the opponent\n';
  set local role authenticated;
  att := (public.mock_start('gt_general', 10)->>'attempt')::uuid;
  perform public.mock_leave(att); perform public.mock_leave(att); perform public.mock_submit(att, '{}');
  begin perform public.mock_share(att, room); raise exception 'FAIL leaver';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS no post after leaving twice\n'; end;
  att := (public.mock_start('gt_general', 10)->>'attempt')::uuid; perform public.mock_submit(att, '{}');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',x,'role','authenticated')::text, true); set local role authenticated;
  begin perform public.mock_share(att, room); raise exception 'FAIL other user';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS cannot share someone else''s result\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  perform public.mock_share(att, room);
  reset role;
  if not exists (select 1 from public.community_posts where cohort_id = room and kind = 'Debrief') then raise exception 'FAIL solo'; end if;
  rep := rep || E'PASS solo score posts as a Debrief\n';
  raise exception 'REPORT%', E'\n' || rep;
end $$;
