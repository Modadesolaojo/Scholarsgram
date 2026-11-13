-- Serialize request quotas and first messages across concurrent clients.
-- Keep the existing RPC signatures and permissions. No data is changed by this migration.

create or replace function public.dm_start(p_public_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.my_profile_id(); o public.community_profiles; c public.conversations; sh uuid; chk jsonb; key text;
begin
  perform public.require_eligible();
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('scholarsgram:dm-start:' || me::text, 0));
  select * into o from public.community_profiles where public_id = p_public_id;
  if not found or o.id = me then raise exception 'Not available'; end if;
  key := least(me::text, o.id::text) || '_' || greatest(me::text, o.id::text);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('scholarsgram:dm-pair:' || key, 0));
  chk := public.dm_can_start(p_public_id);
  if not (chk->>'ok')::boolean then raise exception '%', coalesce(chk->>'why', 'Not available'); end if;
  select * into c from public.conversations where pair_key = key;
  if found then
    update public.conversation_members set deleted_at = null where conversation_id = c.id and profile_id = me;
    return public.dm_conv_json(c, me, false);
  end if;
  sh := public.dm_shared_cohort(me, o.id);
  if (chk->>'request')::boolean and (select count(*) from public.conversations
        where requested_by = me and status = 'request' and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You have sent a lot of message requests today. Try again tomorrow.'; end if;
  insert into public.conversations (pair_key, status, requested_by, context_cohort_id)
    values (key, case when (chk->>'request')::boolean then 'request' else 'active' end, me, sh) returning * into c;
  insert into public.conversation_members (conversation_id, profile_id, last_read_at) values (c.id, me, now()), (c.id, o.id, to_timestamp(0));
  return public.dm_conv_json(c, me, false);
end $$;

create or replace function public.dm_send(p_conversation uuid, p_body text, p_reply_to uuid default null, p_shared_post uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.my_profile_id(); c public.conversations; o uuid; m public.messages; b text := btrim(coalesce(p_body, ''));
begin
  perform public.require_eligible();
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('scholarsgram:dm-send:' || me::text, 0));
  perform public.dm_member(p_conversation);
  select * into c from public.conversations where id = p_conversation for update;
  if not found then raise exception 'That conversation is no longer there.'; end if;
  o := public.dm_other(c.id, me);
  if exists (select 1 from public.community_profiles where id = me and suspended_until > now()) then raise exception 'Your messaging is paused for now.'; end if;
  if public.dm_blocked_between(me, o) then raise exception 'You can''t message this person.'; end if;
  if (select dm_pref from public.community_profiles where id = o) = 'none' and c.status <> 'active' then raise exception 'This person is not accepting messages.'; end if;
  if c.status = 'request' then
    if c.requested_by <> me then raise exception 'Accept the request to reply.'; end if;
    if exists (select 1 from public.messages where conversation_id = c.id and sender_profile_id = me) then raise exception 'You can send more once they accept.'; end if;
  end if;
  if b = '' and p_shared_post is null then raise exception 'Write something first.'; end if;
  if char_length(b) > 4000 then raise exception 'That message is too long.'; end if;
  if (select count(*) from public.messages where sender_profile_id = me and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'You are sending too fast. Try again in a moment.'; end if;
  if p_reply_to is not null and not exists (select 1 from public.messages where id = p_reply_to and conversation_id = c.id) then
    raise exception 'That message is no longer there.'; end if;
  if p_shared_post is not null and not exists (select 1 from public.community_posts where id = p_shared_post and removed_at is null) then
    raise exception 'That post is no longer available.'; end if;
  insert into public.messages (conversation_id, sender_profile_id, body, reply_to_id, shared_post_id, scam_flag)
    values (c.id, me, b, p_reply_to, p_shared_post,
            b ~* '(guarantee[ds]?|processing fee|pay (a |the )?fee|send (me )?money|western union|bitcoin|whatsapp number|registration fee)') returning * into m;
  update public.conversations set last_message_at = now() where id = c.id;
  update public.conversation_members set last_read_at = now(), deleted_at = null where conversation_id = c.id and profile_id = me;
  update public.conversation_members set deleted_at = null where conversation_id = c.id and profile_id = o;   -- a new message brings the chat back
  perform public.dm_notify(o, c.id, 'message');
  return public.dm_msg_json(m, me, o);
end $$;

create or replace function public.dm_accept(p_conversation uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.my_profile_id(); c public.conversations;
begin
  perform public.require_eligible();
  c := public.dm_member(p_conversation);
  if c.status <> 'request' or c.requested_by = me then raise exception 'There is nothing to accept here.'; end if;
  update public.conversations set status = 'active'
   where id = p_conversation and status = 'request' and requested_by <> me returning * into c;
  if not found then raise exception 'There is nothing to accept here.'; end if;
  perform public.dm_notify(c.requested_by, c.id, 'accepted');
  return public.dm_conv_json(c, me, false);
end $$;

create or replace function public.dm_decline(p_conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.my_profile_id(); c public.conversations;
begin
  perform public.require_eligible();
  c := public.dm_member(p_conversation);
  if c.status <> 'request' or c.requested_by = me then raise exception 'There is nothing to decline here.'; end if;
  delete from public.conversations
   where id = p_conversation and status = 'request' and requested_by <> me;
  if not found then raise exception 'There is nothing to decline here.'; end if;
end $$;
