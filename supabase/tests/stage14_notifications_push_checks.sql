-- Stage 14 (Activity + push) checks. Self-contained; ALWAYS rolls back by raising an exception whose message is the PASS report.
-- Verified on scholarsgram-test on 2026-11-15: 18 checks passed.
-- The real push send happens in the push-send Edge Function; here we check who would be pinged, when, and the privacy rules.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); rep text := '';
  pa uuid; pb uuid; pc uuid; coh uuid; post uuid; r1 uuid; j jsonb; t1 timestamptz; conv uuid; i int;
  ep text := 'https://push.example.test/send/aaaaaaaaaaaaaaaaaaaaaaaa';
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa14'||substr(x::text,1,6)||'@example.test',now(),now(),now(),'{}','{}' from unnest(array[a,b,c]) x;
  update public.profiles set adult_confirmed_at=now(), guidelines_accepted_at=now(), eligible_at=now() where user_id in (a,b,c);
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated; perform public.community_profile_create('QA14_Owl_Fox'); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated; perform public.community_profile_create('QA14_Wren_Elm'); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',c,'role','authenticated')::text, true); set local role authenticated; perform public.community_profile_create('QA14_Moth_Ash'); reset role;
  select id into pa from public.community_profiles where user_id=a; select id into pb from public.community_profiles where user_id=b; select id into pc from public.community_profiles where user_id=c;
  select id into coh from public.cohorts limit 1;
  insert into public.community_posts (cohort_id, profile_id, kind, title, body, stage_at_post) values (coh, pa, 'Question', 'QA14 post', 'body', 0) returning id into post;
  insert into public.push_config (key, value) values ('function_url', 'https://example.invalid/functions/v1/push-send') on conflict (key) do update set value = excluded.value;
  -- A registers a device
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  perform public.push_subscribe(ep, repeat('p',40), repeat('a',20));
  begin perform public.push_subscribe('http://insecure.example/x1234567890123456', repeat('p',40), repeat('a',20)); raise exception 'FAIL http endpoint'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS only https device addresses accepted\n'; end;
  reset role;
  -- B replies to A's post
  insert into public.community_replies (post_id, profile_id, body) values (post, pb, 'hello') returning id into r1;
  if (select count(*) from public.notifications where profile_id = pa and actor_id = pb and not on_comment) <> 1 then raise exception 'FAIL reply notification'; end if;
  rep := rep || E'PASS a reply notifies the post author\n';
  select last_reply_at into t1 from public.push_prefs where user_id = a;
  if t1 is null then raise exception 'FAIL push not attempted'; end if;
  rep := rep || E'PASS a registered device is pinged\n';
  insert into public.community_replies (post_id, profile_id, body) values (post, pb, 'second');
  if (select last_reply_at from public.push_prefs where user_id = a) <> t1 then raise exception 'FAIL not throttled'; end if;
  if (select count(*) from public.notifications where profile_id = pa) <> 2 then raise exception 'FAIL second notification'; end if;
  rep := rep || E'PASS bursts become one ping but every reply is listed\n';
  insert into public.community_replies (post_id, profile_id, body) values (post, pa, 'self reply');
  if (select count(*) from public.notifications where profile_id = pa) <> 2 then raise exception 'FAIL self notify'; end if;
  rep := rep || E'PASS replying to yourself notifies nobody\n';
  insert into public.community_replies (post_id, parent_id, profile_id, body) values (post, r1, pc, 'to comment');
  if (select count(*) from public.notifications where profile_id = pb and on_comment) <> 1 then raise exception 'FAIL comment reply'; end if;
  if exists (select 1 from public.notifications where profile_id = pa and actor_id = pc) then raise exception 'FAIL wrong recipient'; end if;
  rep := rep || E'PASS replying to a comment notifies the comment author only\n';
  insert into public.blocks (blocker_id, blocked_id) values (pa, pc);
  insert into public.community_replies (post_id, profile_id, body) values (post, pc, 'blocked reply');
  if exists (select 1 from public.notifications where profile_id = pa and actor_id = pc) then raise exception 'FAIL blocked notified'; end if;
  rep := rep || E'PASS blocked people do not notify\n';
  -- Activity list
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  j := public.notifications_list();
  if (j->>'unread')::int <> 2 or jsonb_array_length(j->'items') <> 2 or j::text ilike '%qa14%@%' or j::text like '%' || a::text || '%' then raise exception 'FAIL list %', j; end if;
  rep := rep || E'PASS Activity lists replies with pseudonyms only\n';
  perform public.notifications_read();
  if (public.notifications_list()->>'unread')::int <> 0 then raise exception 'FAIL read'; end if;
  rep := rep || E'PASS marking read clears the count\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',c,'role','authenticated')::text, true); set local role authenticated;
  if jsonb_array_length(public.notifications_list()->'items') <> 0 then raise exception 'FAIL leak between members'; end if;
  rep := rep || E'PASS members see only their own Activity\n';
  reset role;
  -- preferences
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  perform public.push_prefs_set('replies', false);
  begin perform public.push_prefs_set('nope', true); raise exception 'FAIL key'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS unknown setting refused\n'; end;
  reset role;
  update public.push_prefs set last_reply_at = now() - interval '1 hour' where user_id = a; select last_reply_at into t1 from public.push_prefs where user_id = a;
  insert into public.community_replies (post_id, profile_id, body) values (post, pb, 'third');
  if (select last_reply_at from public.push_prefs where user_id = a) <> t1 then raise exception 'FAIL pref ignored'; end if;
  rep := rep || E'PASS turning replies off stops pings (Activity still fills)\n';
  -- DMs
  insert into public.conversations (pair_key) values ('qa14-' || a::text) returning id into conv;
  insert into public.conversation_members (conversation_id, profile_id) values (conv, pa), (conv, pb);
  update public.push_prefs set last_dm_at = null where user_id = a;
  insert into public.messages (conversation_id, sender_profile_id, body) values (conv, pb, 'hey');
  if (select last_dm_at from public.push_prefs where user_id = a) is null then raise exception 'FAIL dm ping'; end if;
  rep := rep || E'PASS a direct message pings the other person\n';
  update public.push_prefs set last_dm_at = null where user_id = a; update public.conversation_members set muted = true where conversation_id = conv and profile_id = pa;
  insert into public.messages (conversation_id, sender_profile_id, body) values (conv, pb, 'again');
  if (select last_dm_at from public.push_prefs where user_id = a) is not null then raise exception 'FAIL muted pinged'; end if;
  rep := rep || E'PASS muted conversations do not ping\n';
  -- devices and closed tables
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  for i in 1..6 loop perform public.push_subscribe('https://push.example.test/send/device-' || i || '-aaaaaaaaaaaa', repeat('p',40), repeat('a',20)); end loop;
  if (public.push_prefs_get()->>'devices')::int <> 5 then raise exception 'FAIL device cap %', public.push_prefs_get(); end if;
  rep := rep || E'PASS at most five devices are kept\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
  perform public.push_unsubscribe('https://push.example.test/send/device-6-aaaaaaaaaaaa');
  reset role;
  if not exists (select 1 from public.push_subscriptions where endpoint = 'https://push.example.test/send/device-6-aaaaaaaaaaaa') then raise exception 'FAIL removed someone else''s device'; end if;
  rep := rep || E'PASS you can only remove your own device\n';
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
  begin perform 1 from public.push_subscriptions; raise exception 'FAIL read subs'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform 1 from public.push_config; raise exception 'FAIL read config'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.push_dispatch(a, 'dm'); raise exception 'FAIL call dispatch'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  rep := rep || E'PASS device keys, secrets and the sender are closed to the app\n';
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  begin perform public.notifications_list(); raise exception 'FAIL guest'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; rep := rep || E'PASS guests have no Activity\n'; end;
  reset role;
  raise exception 'REPORT%', E'\n' || rep;
end $$;
