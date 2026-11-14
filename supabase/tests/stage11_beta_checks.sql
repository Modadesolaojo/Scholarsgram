-- Stage 11 (Beta + feature switches) checks. Self-contained; ALWAYS rolls back by raising an exception whose message is the PASS report.
-- Verified on scholarsgram-test on 2026-11-15: 11 checks passed.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); adm uuid := gen_random_uuid(); rep text := ''; j jsonb; t timestamptz;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa11a@example.test',now(),now(),now(),'{}','{}'),
           (b, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa11b@example.test',now(),now(),now(),'{}','{}'),
           (adm, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa11adm@example.test',now(),now(),now(),'{}','{}');
  update public.profiles set adult_confirmed_at=now(), guidelines_accepted_at=now(), eligible_at=now() where user_id in (a,adm);
  update public.profiles set role='admin' where user_id = adm;
  -- guests can read the switches, nothing else
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  j := public.flags_get();
  if (j->>'library') is distinct from 'true' then raise exception 'FAIL guest flags %', j; end if;
  rep := rep || E'PASS guests can read switches\n';
  begin perform public.beta_join(); raise exception 'FAIL guest joined';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS guests cannot join\n'; end;
  begin perform public.admin_flag_set('library', false); raise exception 'FAIL guest set flag';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS guests cannot switch features\n'; end;
  reset role;
  -- an ineligible member cannot join; an eligible one can, and can leave
  perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
  begin perform public.beta_join(); raise exception 'FAIL ineligible joined';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS 18+ and guidelines required to join\n'; end;
  begin perform public.admin_flag_set('library', false); raise exception 'FAIL member set flag';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS members cannot switch features\n'; end;
  begin perform public.admin_beta_overview(); raise exception 'FAIL member read overview';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS members cannot read the admin overview\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  perform public.beta_join();
  select beta_opt_in_at into t from public.profiles where user_id = a;
  if t is null then raise exception 'FAIL join not stored'; end if;
  perform public.beta_join();
  if (select beta_opt_in_at from public.profiles where user_id = a) <> t then raise exception 'FAIL join date changed'; end if;
  rep := rep || E'PASS join stores the date once\n';
  perform public.beta_leave();
  if (select beta_opt_in_at from public.profiles where user_id = a) is not null then raise exception 'FAIL leave'; end if;
  rep := rep || E'PASS leave clears it\n';
  perform public.beta_join();
  reset role;
  -- admin switches a feature; it is audited and visible to everyone
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true); set local role authenticated;
  perform public.admin_flag_set('library', false);
  begin perform public.admin_flag_set('nope', true); raise exception 'FAIL unknown key';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS unknown feature refused\n'; end;
  j := public.admin_beta_overview();
  if (j->'flags'->>'library') <> 'false' or (j->>'members')::int < 1 then raise exception 'FAIL overview %', j; end if;
  if j::text ilike '%qa11%' then raise exception 'FAIL identity leak'; end if;
  if not exists (select 1 from jsonb_array_elements(public.admin_audit_list(5)) e where e->>'action' = 'Disabled beta feature') then raise exception 'FAIL not audited'; end if;
  rep := rep || E'PASS admin switch works, counts only, audited\n';
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  if (public.flags_get()->>'library') <> 'false' then raise exception 'FAIL switch not visible'; end if;
  rep := rep || E'PASS switch visible to everyone\n';
  reset role;
  raise exception 'REPORT%', E'\n' || rep;
end $$;
