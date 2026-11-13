-- Stage 7: Admin (overview, tracking, cohorts, moderation, audit log, delete cohort).
-- Every function checks is_admin() itself. Aggregates only: no emails, no application contents,
-- no DMs except the snapshot a person explicitly reported. Opportunities tracked by fewer than 5 people show only a count.

create table if not exists public.admin_audit (
  id         bigserial primary key,
  admin_id   uuid not null,
  action     text not null,
  target     text not null default '',
  note       text not null default '',
  created_at timestamptz not null default now()
);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;
revoke all on sequence public.admin_audit_id_seq from anon, authenticated;

alter table public.community_reports add column if not exists reported_id uuid references public.community_profiles(id) on delete set null;
alter table public.community_reports add column if not exists reviewed_by uuid;
alter table public.community_reports add column if not exists reviewed_at timestamptz;
update public.community_reports r set reported_id = p.profile_id from public.community_posts p where r.kind = 'post' and r.target_id = p.id and r.reported_id is null;
update public.community_reports r set reported_id = p.profile_id from public.community_replies p where r.kind = 'reply' and r.target_id = p.id and r.reported_id is null;

-- a cohort an admin deleted must not come back from the Hub sync
create table if not exists public.cohort_tombstones (
  hub_submission_id uuid primary key,
  deleted_at        timestamptz not null default now()
);
alter table public.cohort_tombstones enable row level security;
revoke all on public.cohort_tombstones from anon, authenticated;

create or replace function public.cohort_sync_hub() returns void
language sql security definer set search_path = public as $$
  insert into public.cohorts (hub_submission_id, type, name, org, cycle, deadline)
  select s.id, s.opp_type, s.title, coalesce(s.org,''), coalesce(to_char(s.deadline,'YYYY'),'-'), s.deadline
    from public.hub_submissions s
   where s.type = 'opportunity' and s.status = 'published' and s.opp_type in ('scholarship','admission','job')
     and not exists (select 1 from public.cohort_tombstones t where t.hub_submission_id = s.id)
  on conflict (hub_submission_id) do nothing;
$$;

-- reports now remember who was reported (and which messages), so moderation can act on them
create or replace function public.report_create(p_kind text, p_target uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); snap jsonb; who uuid;
begin
  perform public.require_eligible();
  if p_kind = 'post' then
    select jsonb_build_object('title', title, 'body', body), profile_id into snap, who from public.community_posts where id = p_target;
  elsif p_kind = 'reply' then
    select jsonb_build_object('body', body), profile_id into snap, who from public.community_replies where id = p_target;
  else raise exception 'Unsupported report type.'; end if;
  if snap is null then raise exception 'That content is no longer there.'; end if;
  if exists (select 1 from public.community_reports where reporter_id = me and target_id = p_target and status = 'open') then return; end if;
  insert into public.community_reports (reporter_id, kind, target_id, reason, snapshot, reported_id)
    values (me, p_kind, p_target, left(btrim(p_reason), 200), snap, who);
end $$;

create or replace function public.dm_report(p_conversation uuid, p_message uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_profile_id(); c public.conversations; snap jsonb; ids jsonb; o uuid := null;
begin
  perform public.require_eligible();
  c := public.dm_member(p_conversation); o := public.dm_other(c.id, me);
  select coalesce(jsonb_agg(jsonb_build_object('body', x.body, 'at', public.ms(x.created_at)) order by x.created_at), '[]'::jsonb),
         coalesce(jsonb_agg(x.id), '[]'::jsonb) into snap, ids from (
    select m.id, m.body, m.created_at from public.messages m
     where m.conversation_id = c.id and m.sender_profile_id = o and m.deleted_at is null
       and (p_message is null or m.id = p_message)
     order by m.created_at desc limit case when p_message is null then 3 else 1 end) x;   -- only the reported content
  if exists (select 1 from public.community_reports where reporter_id = me and target_id = c.id and status = 'open') then return; end if;
  insert into public.community_reports (reporter_id, kind, target_id, reason, snapshot, reported_id)
    values (me, 'message', c.id, left(btrim(coalesce(p_reason, 'Something else')), 200), jsonb_build_object('messages', snap, 'ids', ids), o);
end $$;

-- ---------- helpers ----------
create or replace function public.adm_days(src text, col text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  execute format($f$select jsonb_agg(coalesce(c.n,0) order by d) from generate_series(current_date - 29, current_date, interval '1 day') d
     left join (select (%1$I)::date dd, count(*) n from %2$s where %1$I >= current_date - 29 group by 1) c on c.dd = d::date$f$, col, src) into r;
  return r;
end $$;
revoke all on function public.adm_days(text, text) from public, anon, authenticated;

create or replace function public.adm_audit(p_action text, p_target text, p_note text default '') returns void
language sql security definer set search_path = public as $$
  insert into public.admin_audit (admin_id, action, target, note) values (auth.uid(), p_action, left(coalesce(p_target,''), 200), left(coalesce(p_note,''), 400));
$$;
revoke all on function public.adm_audit(text, text, text) from public, anon, authenticated;

-- ---------- overview / tracker / users ----------
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select jsonb_build_object(
    'users', (select count(*) from auth.users),
    'verified', (select count(*) from auth.users where email_confirmed_at is not null),
    'eligible', (select count(*) from public.profiles where adult_confirmed_at is not null and guidelines_accepted_at is not null),
    'pseudonyms', (select count(*) from public.community_profiles),
    'signups', public.adm_days('auth.users', 'created_at'),
    'verifiedDaily', public.adm_days('(select created_at from auth.users where email_confirmed_at is not null) u', 'created_at'),
    'created', public.adm_days('public.applications', 'created_at'),
    'updated', public.adm_days('public.applications', 'updated_at'),
    'apps', (select count(*) from public.applications),
    'byCat', (select coalesce(jsonb_object_agg(category, n), '{}'::jsonb) from (select category, count(*) n from public.applications group by 1) x),
    'byStatus', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from public.applications group by 1) x),
    'dmConvs', (select count(*) from public.conversations),
    'posts7', (select count(*) from public.community_posts where removed_at is null and created_at > now() - interval '7 days'),
    'posts', (select count(*) from public.community_posts where removed_at is null),
    'cohorts', (select count(*) from public.cohorts),
    'memberships', (select count(*) from public.cohort_memberships),
    'openReports', (select count(*) from public.community_reports where status = 'open'),
    'suspended', (select count(*) from public.community_profiles where suspended_until > now())
  ) into r;
  return r;
end $$;

create or replace function public.admin_tracking() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  with a as (
    select x.title, x.org, x.category, x.status, x.created_at,
           case when x.hub_item_id is not null then 'h:' || x.hub_item_id
                when x.cohort_id is not null then 'c:' || x.cohort_id
                else 't:' || btrim(regexp_replace(regexp_replace(regexp_replace(lower(x.title), '[^a-z0-9]+', ' ', 'g'),
                     '\m(the|of|and|for|20[0-9][0-9]|programme|program)\M', ' ', 'g'), '\s+', ' ', 'g')) end as k
      from public.applications x),
  s as (select k, status, count(*) c from a group by k, status),
  g as (
    select k, count(*) n, (array_agg(title order by created_at))[1] name, (array_agg(org order by created_at))[1] org, min(category) category,
           case left(k,1) when 'h' then 'hub' when 'c' then 'cohort' else 'title' end linked,
           count(*) filter (where created_at > now() - interval '7 days') new7,
           count(*) filter (where created_at <= now() - interval '7 days' and created_at > now() - interval '14 days') prev7
      from a group by k)
  select coalesce(jsonb_agg(q.row order by q.n desc), '[]'::jsonb) into r from (
    select g.n, case when g.n >= 5
        then jsonb_build_object('key', g.k, 'name', g.name, 'org', coalesce(g.org,''), 'category', g.category, 'linked', g.linked, 'n', g.n, 'new7', g.new7, 'prev7', g.prev7,
               'st', (select coalesce(jsonb_object_agg(s.status, s.c), '{}'::jsonb) from s where s.k = g.k))
        else jsonb_build_object('key', 'x:' || md5(g.k), 'name', 'Hidden (fewer than 5)', 'org', '', 'category', g.category, 'linked', g.linked, 'n', g.n, 'new7', 0, 'prev7', 0, 'st', '{}'::jsonb) end as row
      from g) q;
  return r;
end $$;

-- ---------- cohorts ----------
create or replace function public.admin_cohorts() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'type', c.type, 'org', c.org, 'cycle', c.cycle, 'general', c.general, 'fromHub', c.hub_submission_id is not null,
      'deadline', public.ms(c.deadline), 'createdAt', public.ms(c.created_at),
      'members', public.small_count((select count(*) from public.cohort_memberships m where m.cohort_id = c.id)),
      'posts', (select count(*) from public.community_posts p where p.cohort_id = c.id and p.removed_at is null),
      'dist', (select jsonb_agg(case when n between 1 and 4 then 0 else n end order by g)
                 from generate_series(0,4) g cross join lateral (select count(*) n from public.cohort_memberships m where m.cohort_id = c.id and m.stage = g) x))
    order by c.general desc, c.created_at desc) from public.cohorts c), '[]'::jsonb);
end $$;

create or replace function public.admin_cohort_delete(p_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.cohorts; mem int; pst int;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into c from public.cohorts where id = p_id for update;
  if not found then raise exception 'That cohort no longer exists.'; end if;
  if c.general then raise exception 'General rooms can''t be deleted.'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Add a short reason for the audit log.'; end if;
  select count(*) into mem from public.cohort_memberships where cohort_id = p_id;
  select count(*) into pst from public.community_posts where cohort_id = p_id;
  if c.hub_submission_id is not null then insert into public.cohort_tombstones (hub_submission_id) values (c.hub_submission_id) on conflict do nothing; end if;
  update public.applications set cohort_id = null where cohort_id = p_id;
  delete from public.cohorts where id = p_id;   -- members, posts, replies, reactions go with it; DMs and Hub items stay
  perform public.adm_audit('Deleted cohort', c.name, format('%s members, %s posts · %s', mem, pst, btrim(p_reason)));
  return jsonb_build_object('members', mem, 'posts', pst);
end $$;

-- ---------- moderation ----------
create or replace function public.admin_reports(p_open boolean) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'kind', r.kind, 'targetId', r.target_id, 'reason', r.reason, 'alias', coalesce(a.alias, 'Unknown'),
      'cohort', coalesce(p.cohort_id, (select p2.cohort_id from public.community_posts p2 join public.community_replies rr on rr.post_id = p2.id where rr.id = r.target_id and r.kind = 'reply')),
      'at', public.ms(r.created_at), 'status', r.status, 'outcome', r.outcome, 'snapshot', r.snapshot,
      'suspended', coalesce(a.suspended_until > now(), false)) order by r.created_at desc)
    from (select * from public.community_reports where (status = 'open') = p_open order by created_at desc limit 100) r
    left join public.community_profiles a on a.id = r.reported_id
    left join public.community_posts p on p.id = r.target_id and r.kind = 'post'), '[]'::jsonb);
end $$;

create or replace function public.admin_report_decide(p_id uuid, p_do text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.community_reports; al text; out text; st text := 'actioned';
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into r from public.community_reports where id = p_id for update;
  if not found then raise exception 'Report not found.'; end if;
  if r.status <> 'open' then raise exception 'This report was already handled.'; end if;
  select alias into al from public.community_profiles where id = r.reported_id;
  if p_do = 'dismiss' then st := 'dismissed'; out := 'No action needed';
  elsif p_do = 'remove' then
    if r.kind = 'post' then update public.community_posts set removed_at = coalesce(removed_at, now()) where id = r.target_id;
    elsif r.kind = 'reply' then update public.community_replies set removed_at = coalesce(removed_at, now()) where id = r.target_id;
    else update public.messages set deleted_at = coalesce(deleted_at, now()), body = ''
          where id in (select (jsonb_array_elements_text(coalesce(r.snapshot->'ids', '[]'::jsonb)))::uuid) and sender_profile_id = r.reported_id; end if;
    out := 'Content removed';
  elsif p_do = 'suspend' then
    if r.reported_id is null then raise exception 'This report has no pseudonym to suspend.'; end if;
    update public.community_profiles set suspended_until = now() + interval '7 days' where id = r.reported_id;
    out := coalesce(al, 'Pseudonym') || ' suspended for 7 days';
  else raise exception 'Unknown action.'; end if;
  update public.community_reports set status = st, outcome = out, reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  perform public.adm_audit(case p_do when 'dismiss' then 'Dismissed report' when 'remove' then 'Removed content' else 'Suspended pseudonym' end,
    coalesce(al, 'Unknown') || ' · ' || r.kind, r.reason || coalesce(' · ' || nullif(btrim(p_note), ''), ''));
end $$;

create or replace function public.admin_audit_list(p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'at', public.ms(x.created_at), 'action', x.action, 'target', x.target, 'note', x.note,
      'by', coalesce(p.display_name, 'Admin')) order by x.id desc)
    from (select * from public.admin_audit order by id desc limit least(greatest(p_limit, 1), 200)) x
    left join public.profiles p on p.user_id = x.admin_id), '[]'::jsonb);
end $$;

do $$ declare f text; begin
  foreach f in array array['admin_overview()','admin_tracking()','admin_cohorts()','admin_cohort_delete(uuid,text)','admin_reports(boolean)',
    'admin_report_decide(uuid,text,text)','admin_audit_list(int)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
