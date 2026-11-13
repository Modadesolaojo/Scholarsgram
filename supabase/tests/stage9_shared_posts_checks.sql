-- Stage 9 (Progress and List posts) checks. Self-contained; ALWAYS rolls back with the PASS report in the error message.
-- Run only on the isolated TEST project.
do $$
declare a uuid := gen_random_uuid(); rep text := ''; coh uuid; p jsonb;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa9a@example.test',now(),now(),now(),'{}','{}');
  update public.profiles set adult_confirmed_at=now(), guidelines_accepted_at=now(), eligible_at=now() where user_id = a;
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  perform public.community_profile_create('QA9_Owl_Hawk');
  coh := (select (e->>'id')::uuid from jsonb_array_elements(public.cohorts_list()) e where (e->>'general')::boolean limit 1);
  perform public.cohort_join(coh, 1);
  p := public.post_create(coh,'Progress','My journey','',false,'[["scholarship","submitted"],["job","offer"]]'::jsonb,null);
  if p->>'body' <> 'Shared from my tracker.' or jsonb_array_length(p->'chart') <> 2 then raise exception 'FAIL pairs %', p; end if;
  rep := rep || E'PASS old category/stage chart still accepted; empty note gets a default\n';
  p := public.post_create(coh,'Progress','Snapshot','note',false,'{"kind":"current-stage-snapshot","caption":"c","apps":[{"title":"Chevening","category":"scholarship","status":"submitted","cycleYear":2027,"attempt":1}]}'::jsonb,null);
  if (p->'chart'->'apps'->0) ? 'email' or (p->'chart') ? 'evil' or p->'chart'->'apps'->0->>'title' <> 'Chevening' then raise exception 'FAIL snapshot %', p; end if;
  rep := rep || E'PASS snapshot accepted\n';
  p := public.post_create(coh,'List','My list','',true,null,'{"cols":["title","status"],"rows":[["A","submitted"],["B","offer"]]}'::jsonb);
  if (p->'list') ? 'x' or jsonb_array_length(p->'list'->'rows') <> 2 then raise exception 'FAIL list %', p; end if;
  rep := rep || E'PASS list post accepted\n';
  begin perform public.post_create(coh,'Progress','Bad','x',false,'{"kind":"current-stage-snapshot","apps":[]}'::jsonb,null); raise exception 'FAIL empty snapshot';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS empty snapshot refused\n'; end;
  begin perform public.post_create(coh,'Progress','Bad','x',false,'{"kind":"other","apps":[{"title":"t","category":"c","status":"s"}]}'::jsonb,null); raise exception 'FAIL wrong kind';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS unknown chart kind refused\n'; end;
  begin perform public.post_create(coh,'List','Bad','x',false,null,'{"cols":["password"],"rows":[["x"]]}'::jsonb); raise exception 'FAIL bad col';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS list column whitelist enforced\n'; end;
  begin perform public.post_create(coh,'Question','Bad title','x',false,'[["a","b"]]'::jsonb,null); raise exception 'FAIL chart on question';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS chart only on Progress posts\n'; end;
  begin perform public.post_create(coh,'List','Nothing','x',false,null,null); raise exception 'FAIL empty list';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS List post needs a list\n'; end;
  begin perform public.post_create(coh,'List','Private list','x',false,null,'{"cols":["notes"],"rows":[["private"]]}'); raise exception 'FAIL private notes';
  exception when raise_exception then if sqlerrm <> 'That list is not valid.' then raise; end if; rep := rep || E'PASS private notes refused\n'; end;
  begin perform public.post_create(coh,'Progress','Private snapshot','x',false,'{"kind":"current-stage-snapshot","apps":[{"title":"A","category":"job","status":"offer","email":"fixture"}]}'); raise exception 'FAIL private snapshot field';
  exception when raise_exception then if sqlerrm <> 'That chart is not valid.' then raise; end if; rep := rep || E'PASS private snapshot field refused\n'; end;
  raise exception 'REPORT%', E'\n' || rep;
end $$;
