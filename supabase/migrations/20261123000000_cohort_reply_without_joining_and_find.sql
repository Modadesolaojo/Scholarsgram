-- 1) Anyone eligible can reply to a post without joining its cohort (their reply shows no stage).
--    Posting still needs membership; stage_at_post on replies is already nullable.
create or replace function public.reply_create(p_post uuid, p_parent uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); p public.community_posts; m public.cohort_memberships; r public.community_replies;
begin
  perform public.require_eligible();
  select * into p from public.community_posts where id = p_post and removed_at is null; if not found then raise exception 'Post not found.'; end if;
  select * into m from public.cohort_memberships where cohort_id = p.cohort_id and profile_id = me;   -- null stage when not a member
  if char_length(btrim(coalesce(p_body,''))) < 1 then raise exception 'Write something first.'; end if;
  if p_parent is not null and not exists (select 1 from public.community_replies where id = p_parent and post_id = p_post and parent_id is null and removed_at is null) then
    raise exception 'That reply is no longer there.'; end if;
  if exists (select 1 from public.community_profiles where id = me and suspended_until > now()) then raise exception 'Your posting is paused for now.'; end if;
  if (select count(*) from public.community_replies where profile_id = me and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'You are replying too fast. Try again in a moment.'; end if;
  insert into public.community_replies (post_id, parent_id, profile_id, body, stage_at_post) values (p_post, p_parent, me, btrim(p_body), m.stage) returning * into r;
  return public.reply_json(r, me) || '{"replies":[]}'::jsonb;
end $$;

-- 2) Find a member by pseudonym (3+ characters, prefix or contains), so a message can be started even if
--    the person has not appeared in the feed yet. Returns only public id + pseudonym + whether they take messages.
create or replace function public.alias_search(p_q text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); q text := lower(btrim(coalesce(p_q,'')));
begin
  perform public.require_eligible();
  if char_length(q) < 3 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('pid', x.public_id, 'alias', x.alias, 'acceptsDMs', x.dm_pref <> 'none') order by x.starts desc, x.alias)
    from (select a.public_id, a.alias, a.dm_pref, (left(lower(a.alias), char_length(q)) = q) starts from public.community_profiles a
           where a.id <> me and strpos(lower(a.alias), q) > 0 and not public.dm_blocked_between(me, a.id)
           order by (left(lower(a.alias), char_length(q)) = q) desc, a.alias limit 10) x), '[]'::jsonb);
end $$;
revoke all on function public.alias_search(text) from public, anon;
grant execute on function public.alias_search(text) to authenticated;
