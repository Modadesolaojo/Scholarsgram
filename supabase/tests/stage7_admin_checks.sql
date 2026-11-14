-- Stage 7 (Admin) checks. Self-contained; ALWAYS rolls back by raising an exception whose message is the PASS report.
-- Run in the SQL editor on the TEST project.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); adm uuid := gen_random_uuid(); rep text := ''; coh uuid; pa uuid; j jsonb; rid uuid; pb uuid; gen uuid; sub uuid; i int;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa7a@example.test',now(),now(),now(),'{}','{}'),
           (b, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa7b@example.test',now(),now(),now(),'{}','{}'),
           (adm, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa7adm@example.test',now(),now(),now(),'{}','{}');
  update public.profiles set adult_confirmed_at=now(), guidelines_accepted_at=now(), eligible_at=now() where user_id in (a,b,adm);
  update public.profiles set role='admin' where user_id = adm;
  insert into public.hub_submissions (owner_id, type, status, title, org, opp_type, deadline, description)
    values (a, 'opportunity','published','QA Stage7 Scholarship','QA Org','scholarship', now()+interval '30 days', 'x') returning id into sub;
  for i in 1..6 loop insert into public.applications (user_id, title, category, status) values (case when i%2=0 then a else b end, 'QA Seven Programme 2027 '||i, 'scholarship', 'planning'); end loop;
  update public.applications set title = 'QA Seven Programme' where title like 'QA Seven Programme 2027%';
  insert into public.applications (user_id, title, category) values (a, 'QA Lonely Thing', 'job'), (b, 'QA Lonely Thing', 'job');
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  perform public.community_profile_create('QA7_Alpha_Owl');
  coh := (select (e->>'id')::uuid from jsonb_array_elements(public.cohorts_list()) e where e->>'name' = 'QA Stage7 Scholarship');
  perform public.cohort_join(coh, 1);
  pa := (public.post_create(coh,'Advice','QA bad post','Send me money',false)->>'id')::uuid;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
  perform public.community_profile_create('QA7_Beta_Kite');
  perform public.cohort_join(coh, 0);
  perform public.report_create('post', pa, 'Scam or asking for money');
  begin perform public.admin_overview(); raise exception 'FAIL non-admin allowed';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS non-admin refused (overview)\n'; end;
  begin perform public.admin_report_decide((select id from public.community_reports limit 1), 'dismiss'); raise exception 'FAIL non-admin allowed';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS non-admin cannot decide reports (and cannot read tables)\n'; end;
  begin perform public.admin_cohort_delete(coh, 'trying to delete'); raise exception 'FAIL non-admin deleted';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS non-admin cannot delete cohorts\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true); set local role authenticated;
  j := public.admin_overview();
  if jsonb_array_length(j->'signups') <> 30 or jsonb_array_length(j->'created') <> 30 or (j->>'users')::int < 3 then raise exception 'FAIL overview shape %', j; end if;
  rep := rep || E'PASS overview has 30-day series and totals\n';
  j := public.admin_tracking();
  if not exists (select 1 from jsonb_array_elements(j) e where e->>'name' = 'QA Seven Programme' and (e->>'n')::int = 6 and (e->'st'->>'planning')::int = 6) then raise exception 'FAIL tracking group %', j; end if;
  if not exists (select 1 from jsonb_array_elements(j) e where e->>'name' = 'QA Lonely Thing' and (e->>'n')::int = 2 and (e->>'small')::boolean) then raise exception 'FAIL small group not flagged'; end if;
  if j::text ilike '%qa7a@%' or j::text ilike '%user_id%' then raise exception 'FAIL tracking leaks identity'; end if;
  rep := rep || E'PASS tracking groups by normalised title; groups under 5 are flagged small (stage 10: details visible to admins, no identities)\n';
  j := public.admin_reports(true);
  if jsonb_array_length(j) <> 1 or j->0->>'alias' <> 'QA7_Alpha_Owl' or j->0->'snapshot'->>'body' <> 'Send me money' then raise exception 'FAIL report list %', j; end if;
  if j::text ilike '%qa7a@%' or j::text ilike '%user_id%' then raise exception 'FAIL report leaks identity'; end if;
  rep := rep || E'PASS open report shows pseudonym and snapshot only\n';
  rid := (j->0->>'id')::uuid;
  perform public.admin_report_decide(rid, 'remove', 'scam');
  reset role; if (select removed_at from public.community_posts where id = pa) is null then raise exception 'FAIL post not removed'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true); set local role authenticated;
  begin perform public.admin_report_decide(rid, 'dismiss'); raise exception 'FAIL decided twice';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS a handled report cannot be decided again\n'; end;
  rep := rep || E'PASS remove hides the post\n';
  reset role; update public.community_reports set status = 'open', outcome = null where id = rid;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true); set local role authenticated;
  perform public.admin_report_decide(rid, 'suspend');
  reset role; if (select suspended_until from public.community_profiles where alias = 'QA7_Alpha_Owl') <= now() then raise exception 'FAIL not suspended'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  begin perform public.post_create(coh,'Advice','Still posting','x',false); raise exception 'FAIL suspended user posted';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS suspended pseudonym cannot post\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true); set local role authenticated;
  j := public.admin_audit_list(10);
  if jsonb_array_length(j) < 2 or j->0->>'action' <> 'Suspended pseudonym' then raise exception 'FAIL audit %', j; end if;
  rep := rep || E'PASS actions are written to the audit log\n';
  j := public.admin_cohorts();
  if not exists (select 1 from jsonb_array_elements(j) e where e->>'id' = coh::text and (e->>'fromHub')::boolean) then raise exception 'FAIL admin_cohorts'; end if;
  gen := (select (e->>'id')::uuid from jsonb_array_elements(j) e where (e->>'general')::boolean limit 1);
  begin perform public.admin_cohort_delete(gen, 'try general room'); raise exception 'FAIL general deleted';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS General rooms cannot be deleted\n'; end;
  begin perform public.admin_cohort_delete(coh, 'x'); raise exception 'FAIL no reason needed';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS deleting needs a reason\n'; end;
  j := public.admin_cohort_delete(coh, 'Duplicate of another cohort');
  if (j->>'members')::int <> 2 or (j->>'posts')::int <> 1 then raise exception 'FAIL delete counts %', j; end if;
  reset role;
  if exists (select 1 from public.cohorts where id = coh) or exists (select 1 from public.community_posts where cohort_id = coh) or exists (select 1 from public.cohort_memberships where cohort_id = coh) then raise exception 'FAIL cohort data remains'; end if;
  rep := rep || E'PASS deleting a cohort removes its members and posts\n';
  perform public.cohort_sync_hub();
  if exists (select 1 from public.cohorts where hub_submission_id = sub) then raise exception 'FAIL Hub sync recreated the cohort'; end if;
  rep := rep || E'PASS Hub sync does not bring a deleted cohort back\n';
  raise exception 'REPORT%', E'\n' || rep;
end $$;
