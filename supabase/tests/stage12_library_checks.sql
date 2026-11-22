-- Stage 12 (Library) checks. Self-contained; ALWAYS rolls back by raising an exception whose message is the PASS report.
-- Verified on scholarsgram-test on 2026-11-15: 20 checks passed.
do $$
declare a uuid := gen_random_uuid(); r uuid := gen_random_uuid(); n uuid := gen_random_uuid(); adm uuid := gen_random_uuid();
  rep text := ''; j jsonb; did uuid; did2 uuid; txt text := repeat('A thoughtful redacted essay paragraph. ', 4);
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000','authenticated','authenticated', 'qa12'||substr(x::text,1,6)||'@example.test', now(),now(),now(),'{}','{}' from unnest(array[a,r,n,adm]) x;
  update public.profiles set adult_confirmed_at=now(), guidelines_accepted_at=now(), eligible_at=now(), beta_opt_in_at=now() where user_id in (a,r,adm);
  update public.profiles set adult_confirmed_at=now(), guidelines_accepted_at=now(), eligible_at=now() where user_id = n;   -- eligible, not in beta
  update public.profiles set role='admin' where user_id = adm;
  -- guests and non-beta members are shut out
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  begin perform public.library_list(); raise exception 'FAIL guest list'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS guests cannot read the Library\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',n,'role','authenticated')::text, true); set local role authenticated;
  begin perform public.library_list(); raise exception 'FAIL non-beta list'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS members outside the beta cannot read\n'; end;
  begin perform public.library_submit('CV','Test app',null,2026,'offer',false,null,txt,null,true,true,false,true); raise exception 'FAIL non-beta submit'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS non-beta cannot contribute\n'; end;
  reset role;
  -- contributor submits
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  begin perform public.library_submit('CV','Test app',null,2026,'offer',false,null,'short',null,true,true,false,true); raise exception 'FAIL short'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS too-short document refused\n'; end;
  begin perform public.library_submit('CV','Test app',null,2026,'offer',false,null,txt,null,false,true,false,true); raise exception 'FAIL not redacted'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS redaction confirmation required\n'; end;
  begin perform public.library_submit('CV','Test app',null,2026,'offer',false,null,txt,null,true,true,false,false); raise exception 'FAIL not attested'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS ownership confirmation required\n'; end;
  begin perform public.library_submit('CV','Test app',null,2026,'offer',false,null,txt,null,true,false,false,true); raise exception 'FAIL no permission'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS at least one permission required\n'; end;
  did := public.library_submit('Essay','Mock Scholarship','scholarship',2026,'accepted',true,'Notes here', txt || ' Contact me at someone@example.com', 'x.txt', true, true, true,true);
  did2 := public.library_submit('CV','Mock Job','job',2026,'rejected',false,null, txt, null, true, true, false,true);
  j := public.library_list();
  if jsonb_array_length(j) <> 0 then raise exception 'FAIL pending doc visible %', j; end if;
  rep := rep || E'PASS pending documents are not visible to readers\n';
  if jsonb_array_length(public.library_mine()) <> 2 then raise exception 'FAIL mine'; end if;
  reset role;
  if (select pii_warnings from public.library_docs where id = did) < 1 then raise exception 'FAIL pii count'; end if;
  rep := rep || E'PASS server counts private info for reviewers\n';
  -- reviewer
  perform set_config('request.jwt.claims', json_build_object('sub',r,'role','authenticated')::text, true); set local role authenticated;
  begin perform public.admin_library_queue(); raise exception 'FAIL member queue'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS members cannot read the review queue\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true); set local role authenticated;
  j := public.admin_library_queue();
  if jsonb_array_length(j) <> 2 then raise exception 'FAIL queue %', j; end if;
  if j::text ilike '%owner%' or j::text ilike '%qa12%' or j::text ilike '%user_id%' then raise exception 'FAIL identity in queue'; end if;
  rep := rep || E'PASS admin queue has documents, no identity\n';
  begin perform public.admin_library_decide(did2, 'rejected', 'no'); raise exception 'FAIL note'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS note required to reject\n'; end;
  perform public.admin_library_decide(did2, 'changes', 'Please remove the company name');
  perform public.admin_library_decide(did, 'approved', '', txt || ' [REDACTED]');
  if not exists (select 1 from jsonb_array_elements(public.admin_audit_list(5)) e where e->>'action' = 'Library approved') then raise exception 'FAIL not audited'; end if;
  rep := rep || E'PASS decisions work and are audited\n';
  reset role;
  -- a reader sees only the approved, permitted doc and its text; never the owner
  perform set_config('request.jwt.claims', json_build_object('sub',r,'role','authenticated')::text, true); set local role authenticated;
  j := public.library_list();
  if jsonb_array_length(j) <> 1 or j::text ilike '%owner%' or j::text ilike '%qa12%' then raise exception 'FAIL reader list %', j; end if;
  if (public.library_get(did)->>'text') not like '%[REDACTED]' then raise exception 'FAIL edited text not saved'; end if;
  begin perform public.library_get(did2); raise exception 'FAIL read unapproved'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS readers cannot open unapproved documents\n'; end;
  rep := rep || E'PASS readers see approved documents without the owner\n';
  perform public.library_report(did, 'Looks personal');
  perform public.library_report(did, 'again');
  begin perform public.library_set_permission(did, 'trainAI', false); raise exception 'FAIL not owner'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS only the owner changes permissions\n'; end;
  begin perform public.library_delete(did); raise exception 'FAIL delete other'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS only the owner deletes\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true); set local role authenticated;
  if (select (e->>'reports')::int from jsonb_array_elements(public.admin_library_queue()) e where e->>'id' = did::text) <> 1 then raise exception 'FAIL report count'; end if;
  rep := rep || E'PASS a report is counted once per person\n';
  j := public.admin_library_corpus_stats();
  if (j->>'total')::int <> 1 then raise exception 'FAIL corpus stats %', j; end if;
  j := public.admin_review_corpus_export();
  if jsonb_array_length(j) <> 1 or j::text ilike '%qa12%' then raise exception 'FAIL export %', j; end if;
  if not exists (select 1 from jsonb_array_elements(public.admin_audit_list(5)) e where e->>'action' = 'Exported AI training set') then raise exception 'FAIL export not audited'; end if;
  rep := rep || E'PASS export has consented documents only, and is audited\n';
  reset role;
  -- owner withdraws training permission: gone from the export; delete removes the document
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  perform public.library_set_permission(did, 'trainAI', false);
  reset role;
  if (select train_consent_at from public.library_docs where id = did) is not null then raise exception 'FAIL consent kept'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true); set local role authenticated;
  if jsonb_array_length(public.admin_review_corpus_export()) <> 0 then raise exception 'FAIL withdrawn doc exported'; end if;
  rep := rep || E'PASS withdrawing training permission removes it from the export\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  perform public.library_delete(did);
  reset role;
  if exists (select 1 from public.library_docs where id = did) then raise exception 'FAIL delete'; end if;
  rep := rep || E'PASS owner can delete\n';
  raise exception 'REPORT%', E'\n' || rep;
end $$;
