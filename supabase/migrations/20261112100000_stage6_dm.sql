-- =====================================================================
-- STAGE 6: Direct messages. Additive only.
--   conversations (one per pair), members, messages, reactions, blocks
--   all access through SECURITY DEFINER RPCs; no client grants on any table
--   Realtime: a private broadcast "dm" event per user telling the browser to refetch (no message content travels over it)
-- Rules (docs/v6/DATA_MODEL.md section 6): blocked either way or dm_pref none refuses; shared cohort starts active,
-- otherwise a request (unless the recipient allows everyone); a requester gets 1 message until accepted;
-- edit within 15 minutes; unsend clears the body; 20 messages/minute; 10 new requests/day.
-- =====================================================================

create table if not exists public.conversations (
  id                uuid primary key default gen_random_uuid(),
  pair_key          text not null unique,
  status            text not null default 'active' check (status in ('active','request')),
  requested_by      uuid references public.community_profiles(id) on delete set null,
  context_cohort_id uuid references public.cohorts(id) on delete set null,
  created_at        timestamptz not null default now(),
  last_message_at   timestamptz not null default now()
);
create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  profile_id      uuid not null references public.community_profiles(id) on delete cascade,
  last_read_at    timestamptz not null default now(),
  muted           boolean not null default false,
  deleted_at      timestamptz,
  cleared_at      timestamptz,
  primary key (conversation_id, profile_id)
);
create index if not exists conversation_members_profile_idx on public.conversation_members (profile_id);
create table if not exists public.messages (
  id                uuid primary key default gen_random_uuid(),
  conversation_id   uuid not null references public.conversations(id) on delete cascade,
  sender_profile_id uuid not null references public.community_profiles(id) on delete cascade,
  body              text not null default '' check (char_length(body) <= 4000),
  reply_to_id       uuid references public.messages(id) on delete set null,
  shared_post_id    uuid references public.community_posts(id) on delete set null,
  edited_at         timestamptz,
  deleted_at        timestamptz,
  scam_flag         boolean not null default false,
  created_at        timestamptz not null default now()
);
create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at);
create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  profile_id uuid not null references public.community_profiles(id) on delete cascade,
  kind       text not null check (kind in ('heart','thumb','bulb','hands')),
  primary key (message_id, profile_id)
);
create table if not exists public.blocks (
  blocker_id uuid not null references public.community_profiles(id) on delete cascade,
  blocked_id uuid not null references public.community_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
do $$ declare t text; begin
  foreach t in array array['conversations','conversation_members','messages','message_reactions','blocks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- internal helpers ----------
create or replace function public.dm_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

create or replace function public.dm_shared_cohort(a uuid, b uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select x.cohort_id from public.cohort_memberships x join public.cohort_memberships y on y.cohort_id = x.cohort_id
   where x.profile_id = a and y.profile_id = b order by x.since desc limit 1;
$$;

-- tell a user's browser to refetch; carries only ids, never content. Never fails the caller.
create or replace function public.dm_notify(p_profile uuid, p_conv uuid, p_event text) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  select user_id into u from public.community_profiles where id = p_profile;
  if u is not null then
    perform realtime.send(jsonb_build_object('conversation', p_conv, 'event', p_event), 'dm', 'dm:' || u::text, true);
  end if;
exception when others then null;
end $$;

create or replace function public.dm_other(p_conv uuid, me uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select profile_id from public.conversation_members where conversation_id = p_conv and profile_id <> me limit 1;
$$;

create or replace function public.dm_msg_json(m public.messages, me uuid, peer uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', m.id,
    'from', case when m.sender_profile_id = me then '@me' else (select alias from public.community_profiles where id = m.sender_profile_id) end,
    'body', case when m.deleted_at is null then m.body else '' end,
    'at', public.ms(m.created_at),
    'status', case when m.sender_profile_id <> me then 'seen'
                   when (select last_read_at from public.conversation_members where conversation_id = m.conversation_id and profile_id = peer) >= m.created_at
                        and (select read_receipts from public.community_profiles where id = me)
                        and (select read_receipts from public.community_profiles where id = peer) then 'seen' else 'sent' end,
    'reactions', coalesce((select jsonb_object_agg(x.kind, x.names) from (
        select r.kind, jsonb_agg(case when r.profile_id = me then '@me' else a.alias end) names
          from public.message_reactions r join public.community_profiles a on a.id = r.profile_id
         where r.message_id = m.id group by r.kind) x), '{}'::jsonb),
    'replyTo', m.reply_to_id,
    'shared', case when m.deleted_at is null then m.shared_post_id end,
    'edited', m.edited_at is not null,
    'deleted', m.deleted_at is not null);
$$;

create or replace function public.dm_conv_json(c public.conversations, me uuid, with_messages boolean default false, p_before timestamptz default null, p_limit int default 100)
returns jsonb language sql stable security definer set search_path = public as $$
  with mem as (select * from public.conversation_members where conversation_id = c.id and profile_id = me),
       peer as (select p.id, p.alias, p.public_id from public.community_profiles p where p.id = public.dm_other(c.id, me))
  select jsonb_build_object(
    'id', c.id, 'peer', (select alias from peer), 'pid', (select public_id from peer),
    'status', case when c.status = 'active' then 'active' when c.requested_by = me then 'request_out' else 'request_in' end,
    'context', c.context_cohort_id, 'muted', (select muted from mem), 'lastReadAt', (select public.ms(last_read_at) from mem),
    'unread', (select count(*) from public.messages m where m.conversation_id = c.id and m.sender_profile_id <> me and m.deleted_at is null
                  and m.created_at > (select last_read_at from mem) and m.created_at > coalesce((select cleared_at from mem), '-infinity')),
    'full', with_messages,
    'messages', coalesce((select jsonb_agg(public.dm_msg_json(t, me, (select id from peer)) order by t.created_at) from (
        select * from public.messages m where m.conversation_id = c.id
           and m.created_at > coalesce((select cleared_at from mem), '-infinity')
           and (p_before is null or m.created_at < p_before)
         order by m.created_at desc limit case when with_messages then least(greatest(p_limit,1),200) else 1 end) t), '[]'::jsonb));
$$;

create or replace function public.dm_member(p_conv uuid) returns public.conversations
language plpgsql stable security definer set search_path = public as $$
declare c public.conversations;
begin
  select c0.* into c from public.conversations c0
    join public.conversation_members m on m.conversation_id = c0.id and m.profile_id = public.my_profile_id()
   where c0.id = p_conv;
  if not found then raise exception 'That conversation is no longer there.'; end if;
  return c;
end $$;

revoke all on function public.dm_blocked_between(uuid, uuid), public.dm_shared_cohort(uuid, uuid), public.dm_notify(uuid, uuid, text),
  public.dm_other(uuid, uuid), public.dm_msg_json(public.messages, uuid, uuid),
  public.dm_conv_json(public.conversations, uuid, boolean, timestamptz, int), public.dm_member(uuid) from public, anon, authenticated;

-- ---------- client RPCs ----------
create or replace function public.dm_can_start(p_public_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); o public.community_profiles; sh uuid;
begin
  perform public.require_eligible();
  select * into o from public.community_profiles where public_id = p_public_id;
  if not found or o.id = me then return jsonb_build_object('ok', false, 'why', 'Not available'); end if;
  if public.dm_blocked_between(me, o.id) then return jsonb_build_object('ok', false, 'why', 'Blocked'); end if;
  if o.dm_pref = 'none' then return jsonb_build_object('ok', false, 'why', 'Not accepting messages'); end if;
  sh := public.dm_shared_cohort(me, o.id);
  return jsonb_build_object('ok', true, 'request', sh is null and o.dm_pref <> 'everyone', 'context', sh);
end $$;

create or replace function public.dm_start(p_public_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); o public.community_profiles; c public.conversations; sh uuid; chk jsonb; key text;
begin
  perform public.require_eligible();
  chk := public.dm_can_start(p_public_id);
  if not (chk->>'ok')::boolean then raise exception '%', coalesce(chk->>'why', 'Not available'); end if;
  select * into o from public.community_profiles where public_id = p_public_id;
  key := least(me::text, o.id::text) || '_' || greatest(me::text, o.id::text);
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

create or replace function public.dm_list() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id();
begin
  perform public.require_eligible();
  return coalesce((select jsonb_agg(public.dm_conv_json(c, me, false) order by c.last_message_at desc)
    from public.conversations c join public.conversation_members m on m.conversation_id = c.id and m.profile_id = me
   where m.deleted_at is null
     and not public.dm_blocked_between(me, public.dm_other(c.id, me))
     and (c.requested_by = me or exists (select 1 from public.messages x where x.conversation_id = c.id))), '[]'::jsonb);
end $$;

create or replace function public.dm_messages(p_conversation uuid, p_before timestamptz default null, p_limit int default 100) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); c public.conversations;
begin
  perform public.require_eligible();
  c := public.dm_member(p_conversation);
  return public.dm_conv_json(c, me, true, p_before, p_limit);
end $$;

create or replace function public.dm_send(p_conversation uuid, p_body text, p_reply_to uuid default null, p_shared_post uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); c public.conversations; o uuid; m public.messages; b text := btrim(coalesce(p_body, ''));
begin
  perform public.require_eligible();
  c := public.dm_member(p_conversation); o := public.dm_other(c.id, me);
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

create or replace function public.dm_edit(p_message uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); m public.messages; b text := btrim(coalesce(p_body, ''));
begin
  perform public.require_eligible();
  select * into m from public.messages where id = p_message and sender_profile_id = me;
  if not found then raise exception 'You can only edit your own messages.'; end if;
  if m.deleted_at is not null or m.shared_post_id is not null then raise exception 'This message can''t be edited.'; end if;
  if m.created_at < now() - interval '15 minutes' then raise exception 'Messages can be edited for 15 minutes.'; end if;
  if b = '' or char_length(b) > 4000 then raise exception 'Write something first.'; end if;
  update public.messages set body = b, edited_at = now() where id = m.id returning * into m;
  perform public.dm_notify(public.dm_other(m.conversation_id, me), m.conversation_id, 'edit');
  return public.dm_msg_json(m, me, public.dm_other(m.conversation_id, me));
end $$;

create or replace function public.dm_unsend(p_message uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); m public.messages;
begin
  perform public.require_eligible();
  update public.messages set deleted_at = now(), body = '', shared_post_id = null where id = p_message and sender_profile_id = me returning * into m;
  if not found then raise exception 'You can only unsend your own messages.'; end if;
  delete from public.message_reactions where message_id = m.id;
  perform public.dm_notify(public.dm_other(m.conversation_id, me), m.conversation_id, 'unsend');
  return public.dm_msg_json(m, me, public.dm_other(m.conversation_id, me));
end $$;

create or replace function public.dm_react(p_message uuid, p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); m public.messages;
begin
  perform public.require_eligible();
  select * into m from public.messages where id = p_message and deleted_at is null; if not found then raise exception 'That message is no longer there.'; end if;
  perform public.dm_member(m.conversation_id);
  if p_kind is null then delete from public.message_reactions where message_id = m.id and profile_id = me;
  else
    if p_kind not in ('heart','thumb','bulb','hands') then raise exception 'Invalid reaction.'; end if;
    insert into public.message_reactions (message_id, profile_id, kind) values (m.id, me, p_kind)
      on conflict (message_id, profile_id) do update set kind = excluded.kind;
  end if;
  perform public.dm_notify(public.dm_other(m.conversation_id, me), m.conversation_id, 'reaction');
  return public.dm_msg_json(m, me, public.dm_other(m.conversation_id, me));
end $$;

create or replace function public.dm_read(p_conversation uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); c public.conversations;
begin
  perform public.require_eligible();
  c := public.dm_member(p_conversation);
  update public.conversation_members set last_read_at = now() where conversation_id = c.id and profile_id = me;
  perform public.dm_notify(public.dm_other(c.id, me), c.id, 'read');
end $$;

create or replace function public.dm_accept(p_conversation uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); c public.conversations;
begin
  perform public.require_eligible();
  c := public.dm_member(p_conversation);
  if c.status <> 'request' or c.requested_by = me then raise exception 'There is nothing to accept here.'; end if;
  update public.conversations set status = 'active' where id = c.id returning * into c;
  perform public.dm_notify(c.requested_by, c.id, 'accepted');
  return public.dm_conv_json(c, me, false);
end $$;

create or replace function public.dm_decline(p_conversation uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); c public.conversations;
begin
  perform public.require_eligible();
  c := public.dm_member(p_conversation);
  if c.status <> 'request' or c.requested_by = me then raise exception 'There is nothing to decline here.'; end if;
  delete from public.conversations where id = c.id;   -- the sender is not told
end $$;

create or replace function public.dm_mute(p_conversation uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); v boolean;
begin
  perform public.require_eligible(); perform public.dm_member(p_conversation);
  update public.conversation_members set muted = not muted where conversation_id = p_conversation and profile_id = me returning muted into v;
  return v;
end $$;

create or replace function public.dm_delete(p_conversation uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_eligible(); perform public.dm_member(p_conversation);
  update public.conversation_members set deleted_at = now(), cleared_at = now() where conversation_id = p_conversation and profile_id = public.my_profile_id();
end $$;

create or replace function public.dm_block(p_public_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); o uuid;
begin
  perform public.require_eligible();
  select id into o from public.community_profiles where public_id = p_public_id;
  if o is null or o = me then raise exception 'Not available'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, o) on conflict do nothing;
  update public.conversation_members set deleted_at = now(), cleared_at = now()
   where profile_id = me and conversation_id in (select id from public.conversations where pair_key = least(me::text, o::text) || '_' || greatest(me::text, o::text));
end $$;

create or replace function public.dm_unblock(p_public_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_eligible();
  delete from public.blocks where blocker_id = public.my_profile_id() and blocked_id = (select id from public.community_profiles where public_id = p_public_id);
end $$;

create or replace function public.dm_blocked() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_eligible();
  return coalesce((select jsonb_agg(jsonb_build_object('alias', a.alias, 'pid', a.public_id) order by b.created_at)
    from public.blocks b join public.community_profiles a on a.id = b.blocked_id where b.blocker_id = public.my_profile_id()), '[]'::jsonb);
end $$;

create or replace function public.dm_report(p_conversation uuid, p_message uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); c public.conversations; snap jsonb; o uuid := null;
begin
  perform public.require_eligible();
  c := public.dm_member(p_conversation); o := public.dm_other(c.id, me);
  select coalesce(jsonb_agg(jsonb_build_object('body', x.body, 'at', public.ms(x.created_at)) order by x.created_at), '[]'::jsonb) into snap from (
    select m.body, m.created_at from public.messages m
     where m.conversation_id = c.id and m.sender_profile_id = o and m.deleted_at is null
       and (p_message is null or m.id = p_message)
     order by m.created_at desc limit case when p_message is null then 3 else 1 end) x;   -- only the reported content
  if exists (select 1 from public.community_reports where reporter_id = me and target_id = c.id and status = 'open') then return; end if;
  insert into public.community_reports (reporter_id, kind, target_id, reason, snapshot)
    values (me, 'message', c.id, left(btrim(coalesce(p_reason, 'Something else')), 200), jsonb_build_object('messages', snap));
end $$;

-- Realtime: each browser listens only on its own private topic
do $$ begin
  create policy "dm_listen_own_topic" on realtime.messages for select to authenticated
    using (realtime.topic() = 'dm:' || (select auth.uid())::text);
exception when others then raise notice 'realtime policy not created: %', sqlerrm;
end $$;

do $$ declare f text; begin
  foreach f in array array[
    'dm_can_start(uuid)','dm_start(uuid)','dm_list()','dm_messages(uuid,timestamptz,int)','dm_send(uuid,text,uuid,uuid)',
    'dm_edit(uuid,text)','dm_unsend(uuid)','dm_react(uuid,text)','dm_read(uuid)','dm_accept(uuid)','dm_decline(uuid)',
    'dm_mute(uuid)','dm_delete(uuid)','dm_block(uuid)','dm_unblock(uuid)','dm_blocked()','dm_report(uuid,uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
