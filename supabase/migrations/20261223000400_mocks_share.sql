-- GT mocks, stage 4: share a result or a challenge win to a cohort. Additive.
-- The server writes the post from its own records, so the score cannot be edited in this flow and the
-- opponent is never named. No post for an attempt where the player left the screen twice or more.
alter table public.mock_attempts add column if not exists shared_at timestamptz;

create or replace function public.mock_share_targets() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.mock_require_challenger();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by m.since desc), '[]')
    from public.cohort_memberships m join public.cohorts c on c.id = m.cohort_id where m.profile_id = me);
end $$;

-- p_id is a solo attempt id or a challenge id.
create or replace function public.mock_share(p_id uuid, p_cohort uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.mock_require_challenger(); a public.mock_attempts; c public.mock_challenges;
  kind text := 'Debrief'; title text; body text; pack text;
begin
  select * into a from public.mock_attempts
   where user_id = auth.uid() and (challenge_id = p_id or (id = p_id and challenge_id is null)) for update;
  if not found or a.submitted_at is null then raise exception 'There is no finished result to share.'; end if;
  if a.leaves >= 2 then raise exception 'Results from a mock where you left the screen twice cannot be shared.'; end if;
  if a.shared_at is not null then raise exception 'You have already shared this result.'; end if;
  pack := case a.pack when 'oil_gas' then 'oil and gas' else 'general' end;
  body := format('I scored %s/%s on a %s graduate trainee mock on ScholarsGram.', a.score, cardinality(a.question_ids), pack);
  title := format('My GT mock score: %s/%s', a.score, cardinality(a.question_ids));
  if a.challenge_id is not null then
    select * into c from public.mock_challenges where id = a.challenge_id;
    if not public.mock_finished(c) then raise exception 'The challenge is not over yet.'; end if;
    if public.mock_challenge_json(c, me)->>'outcome' = 'won' then
      kind := 'Win'; title := 'I won a GT mock challenge';
    end if;
  end if;
  perform public.post_create(p_cohort => p_cohort, p_kind => kind, p_title => title, p_body => body);
  update public.mock_attempts set shared_at = now() where id = a.id;
end $$;

do $$ declare f text; begin
  foreach f in array array['mock_share_targets()','mock_share(uuid,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
