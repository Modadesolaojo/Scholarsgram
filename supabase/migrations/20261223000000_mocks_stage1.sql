-- GT mocks, stage 1: question bank, attempts and server-side scoring. Additive only.
-- Answers never reach the browser before submission. Players: eligible (18+), in the beta, 'mocks' switch on.
create table if not exists public.mock_questions (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  section     text not null check (section in ('numerical','verbal','logical','og_technical')),
  prompt      text not null,
  options     jsonb not null check (jsonb_array_length(options) = 4),
  answer      smallint not null check (answer between 0 and 3),
  explanation text not null default '',
  active      boolean not null default true
);
create table if not exists public.mock_attempts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  pack         text not null check (pack in ('gt_general','oil_gas')),
  question_ids uuid[] not null,
  started_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  submitted_at timestamptz,
  answers      jsonb,
  score        smallint,
  leaves       smallint not null default 0
);
create index if not exists mock_attempts_user_idx on public.mock_attempts (user_id, started_at desc);
alter table public.mock_questions enable row level security;
alter table public.mock_attempts enable row level security;
revoke all on public.mock_questions, public.mock_attempts from anon, authenticated;

-- Off until the screens ship.
insert into public.feature_flags (key, enabled) values ('mocks', false) on conflict (key) do nothing;

create or replace function public.mock_require_player() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_eligible();
  if not coalesce((select enabled from public.feature_flags where key = 'mocks'), false) then
    raise exception 'Mocks are switched off right now.'; end if;
  if not exists (select 1 from public.profiles where user_id = auth.uid() and beta_opt_in_at is not null) then
    raise exception 'Join the beta from your account to take mocks.'; end if;
end $$;
revoke all on function public.mock_require_player() from public, anon, authenticated;

-- p_count is one of 10, 20, 30, 40; one minute per question. Sections are shared out as evenly as possible.
create or replace function public.mock_start(p_pack text, p_count int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare secs text[]; ids uuid[]; a public.mock_attempts; qs jsonb;
begin
  perform public.mock_require_player();
  if p_count is null or p_count not in (10,20,30,40) then raise exception 'Choose 10, 20, 30 or 40 questions.'; end if;
  secs := case p_pack when 'gt_general' then array['numerical','verbal','logical']
                      when 'oil_gas' then array['numerical','verbal','logical','og_technical'] end;
  if secs is null then raise exception 'Unknown mock.'; end if;
  if (select count(*) from public.mock_attempts where user_id = auth.uid() and started_at > now() - interval '1 day') >= 20 then
    raise exception 'You have reached today''s limit of 20 mocks.'; end if;
  select array_agg(id order by random()) into ids from (
    select id from (
      select id, row_number() over (partition by section order by random()) as n
      from public.mock_questions where active and section = any(secs)
    ) r order by n, random() limit p_count
  ) picked;
  if coalesce(cardinality(ids), 0) < p_count then raise exception 'Not enough questions yet.'; end if;
  insert into public.mock_attempts (user_id, pack, question_ids, expires_at)
    values (auth.uid(), p_pack, ids, now() + make_interval(mins => p_count)) returning * into a;
  select jsonb_agg(jsonb_build_object('id', q.id, 'section', q.section, 'prompt', q.prompt, 'options', q.options) order by u.ord)
    into qs from unnest(ids) with ordinality u(id, ord) join public.mock_questions q on q.id = u.id;
  return jsonb_build_object('attempt', a.id, 'expiresAt', a.expires_at, 'questions', qs);
end $$;

-- Called by the quiz screen each time the player leaves it. Returns the running count.
create or replace function public.mock_leave(p_attempt uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.mock_require_player();
  update public.mock_attempts set leaves = least(leaves + 1, 100)
   where id = p_attempt and user_id = auth.uid() and submitted_at is null returning leaves into n;
  if n is null then raise exception 'No open mock found.'; end if;
  return n;
end $$;

-- p_answers: {"<question id>": 0..3}. 15 seconds of grace for slow networks; later answers score nothing.
create or replace function public.mock_submit(p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.mock_attempts; late boolean; given jsonb; s int; review jsonb;
begin
  perform public.mock_require_player();
  select * into a from public.mock_attempts where id = p_attempt and user_id = auth.uid() for update;
  if not found then raise exception 'No mock found.'; end if;
  if a.submitted_at is not null then raise exception 'This mock was already submitted.'; end if;
  late := now() > a.expires_at + interval '15 seconds';
  given := case when late or jsonb_typeof(p_answers) is distinct from 'object' then '{}'::jsonb else p_answers end;
  select count(*) filter (where given->>(q.id::text) = q.answer::text),
         jsonb_agg(jsonb_build_object('id', q.id, 'answer', q.answer, 'yours', given->(q.id::text), 'explanation', q.explanation) order by u.ord)
    into s, review from unnest(a.question_ids) with ordinality u(id, ord) join public.mock_questions q on q.id = u.id;
  update public.mock_attempts set submitted_at = now(), answers = given, score = s where id = a.id;
  return jsonb_build_object('score', s, 'total', cardinality(a.question_ids), 'late', late, 'leaves', a.leaves,
    'seconds', floor(extract(epoch from (now() - a.started_at)))::int, 'review', review);
end $$;

do $$ declare f text; begin
  foreach f in array array['mock_start(text,int)','mock_leave(uuid)','mock_submit(uuid,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
