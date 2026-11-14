-- Stage 13 (Profile photos) checks. Self-contained; ALWAYS rolls back by raising an exception whose message is the PASS report.
-- Verified on scholarsgram-test on 2026-11-15: 14 checks passed. Removing the old file happens through the Storage API in the
-- browser (Supabase blocks deleting storage rows from SQL), so these checks cover the returned path rather than the delete.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); adm uuid := gen_random_uuid(); rep text := ''; p1 text; p2 text; pa uuid; pb uuid; j jsonb; i int; r jsonb;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000','authenticated','authenticated', 'qa13'||substr(x::text,1,6)||'@example.test', now(),now(),now(),'{}','{}' from unnest(array[a,b,adm]) x;
  update public.profiles set adult_confirmed_at=now(), guidelines_accepted_at=now(), eligible_at=now() where user_id in (a,b,adm);
  update public.profiles set role='admin' where user_id = adm;
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  perform public.community_profile_create('QA13_Owl_Fox');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
  perform public.community_profile_create('QA13_Wren_Elm');
  reset role;
  select public_id into pa from public.community_profiles where user_id = a; select public_id into pb from public.community_profiles where user_id = b;
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  p1 := public.avatar_upload_path('webp');
  if p1 not like pa::text || '/%.webp' then raise exception 'FAIL path %', p1; end if;
  begin perform public.avatar_upload_path('exe'); raise exception 'FAIL ext'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS only webp or jpg paths\n'; end;
  insert into storage.objects (bucket_id, name, owner) values ('avatars', p1, a);
  rep := rep || E'PASS member can upload into their own folder\n';
  begin insert into storage.objects (bucket_id, name, owner) values ('avatars', pb::text || '/steal.webp', a); raise exception 'FAIL other folder'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS cannot upload into someone else''s folder\n'; end;
  begin insert into storage.objects (bucket_id, name, owner) values ('avatars', 'loose.webp', a); raise exception 'FAIL root'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS cannot upload outside a member folder\n'; end;
  begin perform public.avatar_set(pb::text || '/steal.webp'); raise exception 'FAIL set other'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS cannot set a path from another folder\n'; end;
  begin perform public.avatar_set(pa::text || '/missing.webp'); raise exception 'FAIL missing file'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS cannot set a file that was not uploaded\n'; end;
  r := public.avatar_set(p1);
  if r->>'path' <> p1 or (r->>'old') is not null then raise exception 'FAIL first set %', r; end if;
  rep := rep || E'PASS avatar_set switches to the uploaded file\n';
  p2 := public.avatar_upload_path('webp'); insert into storage.objects (bucket_id, name, owner) values ('avatars', p2, a); r := public.avatar_set(p2);
  if r->>'old' <> p1 then raise exception 'FAIL old path %', r; end if;
  rep := rep || E'PASS replacing a photo returns the old path to delete\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
  j := public.avatars_for(array['QA13_Owl_Fox','QA13_Wren_Elm']);
  if (j->'QA13_Owl_Fox'->>'path') <> p2 or j ? 'QA13_Wren_Elm' then raise exception 'FAIL lookup %', j; end if;
  if j::text ilike '%qa13%@%' or j::text like '%' || a::text || '%' then raise exception 'FAIL identity leak'; end if;
  rep := rep || E'PASS members see pseudonym to path only, no identity\n';
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  begin perform public.avatars_for(array['QA13_Owl_Fox']); raise exception 'FAIL guest lookup'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS guests cannot look photos up\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  for i in 1..3 loop p1 := public.avatar_upload_path('jpg'); insert into storage.objects (bucket_id, name, owner) values ('avatars', p1, a); perform public.avatar_set(p1); end loop;
  begin perform public.avatar_upload_path('webp'); raise exception 'FAIL limit'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS 5 changes a day limit\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
  begin perform public.admin_avatar_remove('QA13_Owl_Fox', 'x'); raise exception 'FAIL member removed'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS members cannot remove others'' photos\n'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true); set local role authenticated;
  if public.admin_avatar_remove('QA13_Owl_Fox', 'Not a real photo') <> p1 then raise exception 'FAIL admin path'; end if;
  if not exists (select 1 from jsonb_array_elements(public.admin_audit_list(5)) e where e->>'action' = 'Removed profile photo') then raise exception 'FAIL not audited'; end if;
  reset role;
  if (select avatar_path from public.community_profiles where user_id = a) is not null then raise exception 'FAIL admin remove'; end if;
  rep := rep || E'PASS admin removal clears the photo, returns the file to delete, and is audited\n';
  perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
  p1 := public.avatar_upload_path('webp'); insert into storage.objects (bucket_id, name, owner) values ('avatars', p1, b); perform public.avatar_set(p1);
  if public.avatar_remove() <> p1 then raise exception 'FAIL owner remove'; end if;
  rep := rep || E'PASS owner can remove\n';
  reset role;
  raise exception 'REPORT%', E'\n' || rep;
end $$;
