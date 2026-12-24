-- A notification points to exactly one post or challenge. Existing replies stay intact.
alter table public.notifications
  add column challenge_id uuid unique references public.mock_challenges(id) on delete cascade,
  alter column post_id drop not null,
  add constraint notifications_one_target check (num_nonnulls(post_id, challenge_id) = 1);

-- Only named challenges have an opponent at insert time. Claiming a link is an update.
create function public.notify_mock_invite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications(profile_id, actor_id, challenge_id)
    values (new.opponent_id, new.creator_id, new.id);
  return new;
end $$;
revoke all on function public.notify_mock_invite() from public, anon, authenticated;
create trigger mock_invite after insert on public.mock_challenges
  for each row when (new.opponent_id is not null)
  execute function public.notify_mock_invite();

create or replace function public.notifications_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid;
begin
  perform public.require_eligible();
  select id into me from public.community_profiles where user_id = auth.uid();
  return (
    with visible as (
      select n.* from public.notifications n
      where n.profile_id = me
        and (n.challenge_id is null or not public.dm_blocked_between(me, n.actor_id))
    ), recent as (
      select v.*, a.alias from visible v join public.community_profiles a on a.id = v.actor_id
      order by v.created_at desc, v.id limit 50
    )
    select jsonb_build_object(
      'unread', (select count(*) from visible where read_at is null),
      'items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'alias', alias, 'postId', post_id, 'challengeId', challenge_id,
        'onComment', on_comment, 'at', public.ms(created_at), 'read', read_at is not null
      ) order by created_at desc, id) from recent), '[]'::jsonb))
  );
end $$;
