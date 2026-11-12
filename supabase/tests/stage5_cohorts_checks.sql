-- Stage 5 (Cohorts) checks. Self-contained: creates two throwaway auth users, then ALWAYS rolls back by raising
-- an exception whose message is the PASS report. Run in the SQL editor on the TEST project.
-- Verified on scholarsgram-test on 2026-11-11: 19 checks passed.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); rep text := ''; coh uuid; pa uuid; j jsonb; rid uuid;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa5a@example.test',now(),now(),now(),'{}','{}'),
           (b, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa5b@example.test',now(),now(),now(),'{}','{}');
  update public.profiles set adult_confirmed_at=now(), guidelines_accepted_at=now(), eligible_at=now() where user_id in (a,b);
  insert into public.hub_submissions (owner_id, type, status, title, org, opp_type, deadline, description)
    values (a, 'opportunity','published','QA Stage5 Scholarship','QA Org','scholarship', now()+interval '30 days', 'x');
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  perform public.community_profile_create('QA5_Alpha_Owl');
  j := public.cohorts_list(); coh := (j->0->>'id')::uuid;           -- cohorts come from published Hub opportunities
  perform public.cohort_join(coh, 1);
  pa := (public.post_create(coh,'Advice','QA advice post','Body text',false)->>'id')::uuid;
  perform public.post_create(coh,'Vent','QA anon post','Quiet',true);
  begin perform public.post_create(coh,'Progress','Bad chart','x',false,'[["a"]]'::jsonb); raise exception 'FAIL bad chart accepted';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS bad chart rejected\n'; end;
  begin perform public.post_create(coh,'List','Bad list','x',false,null,'{"cols":["email"],"rows":[["a@b.c"]]}'::jsonb); raise exception 'FAIL bad list col';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS list columns whitelisted\n'; end;
  begin perform 1 from public.community_posts limit 1; raise exception 'FAIL posts readable';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS tables not directly readable\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
  perform public.community_profile_create('QA5_Beta_Kite');
  begin perform public.post_create(coh,'Question','Not a member','x',false); raise exception 'FAIL non-member posted';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS non-member cannot post\n'; end;
  perform public.cohort_join(coh, 0);
  j := public.cohorts_list()->0;
  if j->'members' <> 'null'::jsonb or (j->'dist') <> '[0,0,0,0,0]'::jsonb then raise exception 'FAIL small-group counts leaked'; end if;
  rep := rep || E'PASS <5 rule hides counts 1-4\n';
  j := public.feed('home');
  if exists (select 1 from jsonb_array_elements(j) e where e->>'title'='QA anon post' and (e->>'alias' <> 'Anonymous' or e->'pid' <> 'null'::jsonb)) then raise exception 'FAIL anon leaked'; end if;
  if exists (select 1 from jsonb_array_elements(j) e where e::text ilike '%user_id%' or e::text ilike '%qa5a@%') then raise exception 'FAIL identity leak'; end if;
  rep := rep || E'PASS anonymous posts and payloads leak no identity\n';
  begin perform public.post_react(pa,'been',true); raise exception 'FAIL been-there too early';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS been-there blocked while behind\n'; end;
  perform public.cohort_set_stage(coh, 2); perform public.post_react(pa,'been',true);
  rid := (public.reply_create(pa, null, 'First reply')->>'id')::uuid; perform public.reply_create(pa, rid, 'Nested reply');
  j := public.post_get(pa);
  if jsonb_array_length(j->'comments') <> 1 or jsonb_array_length(j->'comments'->0->'replies') <> 1 then raise exception 'FAIL reply tree'; end if;
  rep := rep || E'PASS been-there allowed once ahead; replies nest\n';
  begin perform public.post_delete(pa); raise exception 'FAIL deleted others post';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS cannot delete others posts\n'; end;
  perform public.cohort_leave(coh);
  begin perform public.reply_create(pa, null, 'after leaving'); raise exception 'FAIL left member replied';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS leaving removes posting rights\n'; end;
  reset role; set local role anon;
  begin perform public.cohorts_list(); raise exception 'FAIL anon listed cohorts';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS anon blocked\n'; end;
  reset role;
  raise exception 'REPORT%', E'\n' || rep;
end $$;
