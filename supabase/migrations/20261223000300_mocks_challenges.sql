-- GT mocks, stage 3: challenges. Additive. Two players, same questions, 48 hours. Higher score wins, then faster time.
-- No score or answer is returned until both have finished or the challenge has expired. Players see only pseudonyms.
create table if not exists public.mock_challenges (
  id           uuid primary key default gen_random_uuid(),
  creator_id   uuid not null references public.community_profiles(id) on delete cascade,
  opponent_id  uuid references public.community_profiles(id) on delete cascade,   -- null until someone takes the link
  pack         text not null check (pack in ('gt_general','oil_gas')),
  question_ids uuid[] not null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '48 hours'
);
alter table public.mock_challenges enable row level security;
revoke all on public.mock_challenges from anon, authenticated;
alter table public.mock_attempts add column if not exists challenge_id uuid references public.mock_challenges(id) on delete cascade;
create unique index if not exists mock_attempts_challenge_idx on public.mock_attempts (challenge_id, user_id) where challenge_id is not null;

create or replace function public.mock_require_challenger() returns uuid
language plpgsql security definer set search_path = public as $$
declare p public.community_profiles;
begin
  perform public.mock_require_player();
  select * into p from public.community_profiles where user_id = auth.uid();
  if not found then raise exception 'Choose a pseudonym first.'; end if;
  if p.suspended_until > now() then raise exception 'Challenges are unavailable while your account is suspended.'; end if;
  return p.id;
end $$;

-- Over when both have submitted, or time is up and nobody is still inside their own timer.
create or replace function public.mock_finished(c public.mock_challenges) returns boolean
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.mock_attempts where challenge_id = c.id and submitted_at is not null) = 2
      or (now() > c.expires_at and not exists (select 1 from public.mock_attempts
            where challenge_id = c.id and submitted_at is null and expires_at + interval '15 seconds' > now()));
$$;

-- Questions a player must not practise or be told the answers to: open challenges they created or have started.
create or replace function public.mock_locked(p_user uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct q), '{}') from public.mock_challenges c, unnest(c.question_ids) q
   where (c.creator_id = (select id from public.community_profiles where user_id = p_user)
          or exists (select 1 from public.mock_attempts a where a.challenge_id = c.id and a.user_id = p_user))
     and not public.mock_finished(c);
$$;

-- Same mix as before: two challenge items to one starter, sections shared evenly.
create or replace function public.mock_pick(p_pack text, p_count int, p_skip uuid[]) returns uuid[]
language plpgsql security definer set search_path = public as $$
declare secs text[]; ids uuid[];
begin
  if p_count is null or p_count not in (10,20,30,40) then raise exception 'Choose 10, 20, 30 or 40 questions.'; end if;
  secs := case p_pack when 'gt_general' then array['numerical','verbal','logical']
                      when 'oil_gas' then array['numerical','verbal','logical','og_technical'] end;
  if secs is null then raise exception 'Unknown mock.'; end if;
  with pool as (
    select id, section, challenge, row_number() over (partition by section, challenge order by random()) as pos
    from public.mock_questions where active and section = any(secs) and not (id = any(p_skip))
  ), ranked as (
    select id, row_number() over (partition by section order by
      case when challenge then pos + (pos - 1) / 2 else pos * 3 end) as n
    from pool
  )
  select array_agg(id order by random()) into ids from (select id from ranked order by n, random() limit p_count) picked;
  if coalesce(cardinality(ids), 0) < p_count then
    raise exception 'Not enough fresh questions. Try a smaller size, or finish your open challenges.'; end if;
  return ids;
end $$;

create or replace function public.mock_payload(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_agg(jsonb_build_object('id', q.id, 'section', q.section, 'prompt', q.prompt || coalesce(E'\n' || q.exhibit_text, ''),
      'exhibit', q.exhibit, 'options', q.options) order by u.ord)
  from unnest(p_ids) with ordinality u(id, ord) join public.mock_questions q on q.id = u.id;
$$;

create or replace function public.mock_start(p_pack text, p_count int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.mock_attempts;
begin
  perform public.mock_require_player();
  if (select count(*) from public.mock_attempts where user_id = auth.uid() and challenge_id is null and started_at > now() - interval '1 day') >= 20 then
    raise exception 'You have reached today''s limit of 20 mocks.'; end if;
  insert into public.mock_attempts (user_id, pack, question_ids, expires_at)
    values (auth.uid(), p_pack, public.mock_pick(p_pack, p_count, public.mock_locked(auth.uid())), now() + make_interval(mins => p_count))
    returning * into a;
  return jsonb_build_object('attempt', a.id, 'expiresAt', a.expires_at, 'questions', public.mock_payload(a.question_ids));
end $$;

create or replace function public.mock_submit(p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.mock_attempts; late boolean; given jsonb; s int; review jsonb; locked uuid[]; secs int;
begin
  perform public.mock_require_player();
  select * into a from public.mock_attempts where id = p_attempt and user_id = auth.uid() for update;
  if not found then raise exception 'No mock found.'; end if;
  if a.submitted_at is not null then raise exception 'This mock was already submitted.'; end if;
  late := now() > a.expires_at + interval '15 seconds';
  given := case when late or jsonb_typeof(p_answers) is distinct from 'object' then '{}'::jsonb else p_answers end;
  select count(*) into s from public.mock_questions q where q.id = any(a.question_ids) and given->>(q.id::text) = q.answer::text;
  update public.mock_attempts set submitted_at = now(), answers = given, score = s where id = a.id;
  secs := floor(extract(epoch from (now() - a.started_at)))::int;
  if a.challenge_id is not null then
    return jsonb_build_object('challenge', a.challenge_id, 'late', late, 'leaves', a.leaves, 'seconds', secs, 'total', cardinality(a.question_ids));
  end if;
  locked := public.mock_locked(auth.uid());
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'answer', q.answer, 'yours', given->(q.id::text), 'explanation', q.explanation) order by u.ord), '[]')
    into review from unnest(a.question_ids) with ordinality u(id, ord) join public.mock_questions q on q.id = u.id
   where not (q.id = any(locked));
  return jsonb_build_object('score', s, 'total', cardinality(a.question_ids), 'late', late, 'leaves', a.leaves, 'seconds', secs, 'review', review);
end $$;

-- What one player may see of a challenge. "them" scores stay null until it is over.
create or replace function public.mock_challenge_json(c public.mock_challenges, me uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare other uuid := case when c.creator_id = me then c.opponent_id else c.creator_id end;
  done boolean := public.mock_finished(c); mine public.mock_attempts; theirs public.mock_attempts;
  ms int; ts int; mt numeric; tt numeric; outcome text;
begin
  select a.* into mine from public.mock_attempts a join public.community_profiles p on p.user_id = a.user_id where a.challenge_id = c.id and p.id = me;
  select a.* into theirs from public.mock_attempts a join public.community_profiles p on p.user_id = a.user_id where a.challenge_id = c.id and p.id = other;
  if done then
    -- started but never submitted counts as 0 with the full time, so walking away is not a way out
    ms := coalesce(mine.score, 0); ts := coalesce(theirs.score, 0);
    mt := extract(epoch from (coalesce(mine.submitted_at, mine.expires_at) - mine.started_at));
    tt := extract(epoch from (coalesce(theirs.submitted_at, theirs.expires_at) - theirs.started_at));
    outcome := case when mine.id is null or theirs.id is null then 'unplayed'
      when ms > ts or (ms = ts and floor(mt) < floor(tt)) then 'won'
      when ms < ts or (ms = ts and floor(mt) > floor(tt)) then 'lost' else 'draw' end;
  end if;
  return jsonb_build_object('id', c.id, 'pack', c.pack, 'count', cardinality(c.question_ids), 'mine', c.creator_id = me,
    'them', (select alias from public.community_profiles where id = other),
    'expiresAt', (extract(epoch from c.expires_at) * 1000)::bigint, 'finished', done, 'outcome', outcome,
    'played', mine.submitted_at is not null, 'started', mine.id is not null, 'theyPlayed', theirs.submitted_at is not null,
    'you', case when done and mine.id is not null then jsonb_build_object('score', ms, 'seconds', floor(mt), 'leaves', mine.leaves) end,
    'their', case when done and theirs.id is not null then jsonb_build_object('score', ts, 'seconds', floor(tt), 'leaves', theirs.leaves) end);
end $$;

create or replace function public.mock_challenge_create(p_pack text, p_count int, p_alias text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.mock_require_challenger(); them uuid; c public.mock_challenges; name text := btrim(coalesce(p_alias, ''));
begin
  if (select count(*) from public.mock_challenges x where x.creator_id = me and not public.mock_finished(x)) >= 3 then
    raise exception 'You already have 3 open challenges. Wait for one to finish.'; end if;
  if (select count(*) from public.mock_challenges where creator_id = me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You have reached today''s limit of 10 challenges.'; end if;
  if name <> '' then
    select id into them from public.community_profiles where lower(alias) = lower(name);
    if them = me then raise exception 'Challenge someone other than yourself.'; end if;
    -- same message for unknown and blocked, so a block is never revealed
    if them is null or public.dm_blocked_between(me, them) then raise exception 'We could not challenge that pseudonym.'; end if;
  end if;
  insert into public.mock_challenges (creator_id, opponent_id, pack, question_ids)
    values (me, them, p_pack, public.mock_pick(p_pack, p_count, public.mock_locked(auth.uid()))) returning * into c;
  return public.mock_challenge_json(c, me);
end $$;

-- For someone opening a link, before they accept it.
create or replace function public.mock_challenge_get(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.mock_require_challenger(); c public.mock_challenges; j jsonb; locked uuid[];
begin
  select * into c from public.mock_challenges where id = p_id;
  if not found or (c.creator_id <> me and c.opponent_id is not null and c.opponent_id <> me)
     or public.dm_blocked_between(me, c.creator_id) then raise exception 'This challenge is not available.'; end if;
  if c.creator_id <> me and c.opponent_id is null then     -- not accepted yet: show only who is asking
    return jsonb_build_object('id', c.id, 'pack', c.pack, 'count', cardinality(c.question_ids), 'mine', false,
      'them', (select alias from public.community_profiles where id = c.creator_id),
      'expiresAt', (extract(epoch from c.expires_at) * 1000)::bigint, 'finished', now() > c.expires_at, 'started', false, 'played', false);
  end if;
  j := public.mock_challenge_json(c, me);
  if (j->>'finished')::boolean and (j->>'started')::boolean then
    locked := public.mock_locked(auth.uid());
    j := j || jsonb_build_object('questions', public.mock_payload(c.question_ids), 'review', (
      select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'answer', q.answer, 'yours', a.answers->(q.id::text), 'explanation', q.explanation) order by u.ord), '[]')
        from public.mock_attempts a, unnest(c.question_ids) with ordinality u(id, ord) join public.mock_questions q on q.id = u.id
       where a.challenge_id = c.id and a.user_id = auth.uid() and not (q.id = any(locked))));
  end if;
  return j;
end $$;

create or replace function public.mock_challenge_play(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.mock_require_challenger(); c public.mock_challenges; a public.mock_attempts;
begin
  select * into c from public.mock_challenges where id = p_id for update;
  if not found or (c.creator_id <> me and c.opponent_id is not null and c.opponent_id <> me)
     or public.dm_blocked_between(me, c.creator_id) or (c.opponent_id is not null and public.dm_blocked_between(c.creator_id, c.opponent_id))
  then raise exception 'This challenge is not available.'; end if;
  select * into a from public.mock_attempts where challenge_id = c.id and user_id = auth.uid();
  if found and a.submitted_at is not null then raise exception 'You have already played this challenge.'; end if;
  if a.id is null then
    if now() > c.expires_at then raise exception 'This challenge has expired.'; end if;
    if c.creator_id <> me and c.opponent_id is null then update public.mock_challenges set opponent_id = me where id = c.id; end if;
    insert into public.mock_attempts (user_id, pack, question_ids, expires_at, challenge_id)
      values (auth.uid(), c.pack, c.question_ids, now() + make_interval(mins => cardinality(c.question_ids)), c.id) returning * into a;
  end if;
  return jsonb_build_object('attempt', a.id, 'leaves', a.leaves, 'secondsLeft', greatest(0, floor(extract(epoch from (a.expires_at - now()))))::int,
    'questions', public.mock_payload(a.question_ids));
end $$;

create or replace function public.mock_challenge_list() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.mock_require_challenger();
begin
  return (select coalesce(jsonb_agg(public.mock_challenge_json(c, me) order by c.created_at desc), '[]')
    from (select * from public.mock_challenges x where (x.creator_id = me or x.opponent_id = me)
            and not coalesce(public.dm_blocked_between(x.creator_id, x.opponent_id), false)
          order by x.created_at desc limit 20) c);
end $$;

do $$ declare f text; begin
  foreach f in array array['mock_require_challenger()','mock_finished(public.mock_challenges)','mock_locked(uuid)','mock_pick(text,int,uuid[])',
                           'mock_payload(uuid[])','mock_challenge_json(public.mock_challenges,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['mock_challenge_create(text,int,text)','mock_challenge_get(uuid)','mock_challenge_play(uuid)','mock_challenge_list()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
