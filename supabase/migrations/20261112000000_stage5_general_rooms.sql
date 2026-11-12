-- Always-open "General" rooms (one per type) so anyone can post without a specific opportunity.
-- Every post still belongs to a cohort, so stage ranking, "been there" and the <5 rule keep working.
alter table public.cohorts add column if not exists general boolean not null default false;
create unique index if not exists cohorts_one_general_per_type on public.cohorts (type) where general;

insert into public.cohorts (type, name, org, cycle, deadline, general) values
  ('scholarship', 'General: Scholarships', 'Open to everyone', 'Open', null, true),
  ('admission',   'General: Admissions',   'Open to everyone', 'Open', null, true),
  ('job',         'General: Jobs',         'Open to everyone', 'Open', null, true)
on conflict do nothing;

create or replace function public.cohort_json(c public.cohorts, me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', c.id, 'type', c.type, 'name', c.name, 'org', c.org, 'cycle', c.cycle, 'general', c.general,
    'deadline', public.ms(c.deadline),
    'dist', (select jsonb_agg(case when n between 1 and 4 then 0 else n end order by g)
               from generate_series(0,4) g
               cross join lateral (select count(*) n from public.cohort_memberships m where m.cohort_id = c.id and m.stage = g) x),
    'small', (select jsonb_agg(n between 1 and 4 order by g)
               from generate_series(0,4) g
               cross join lateral (select count(*) n from public.cohort_memberships m where m.cohort_id = c.id and m.stage = g) x),
    'members', public.small_count((select count(*) from public.cohort_memberships m where m.cohort_id = c.id)),
    'mine', (select jsonb_build_object('stage', m.stage, 'outcome', m.outcome, 'sync', m.sync_with_tracker, 'since', public.ms(m.since))
               from public.cohort_memberships m where m.cohort_id = c.id and m.profile_id = me));
$$;
revoke all on function public.cohort_json(public.cohorts, uuid) from public, anon, authenticated;
