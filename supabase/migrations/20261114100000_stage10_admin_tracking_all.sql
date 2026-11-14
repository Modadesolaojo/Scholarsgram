-- Stage 10: the admin Tracking tab shows full details for every opportunity, including those with fewer than 5 trackers.
-- Still aggregates only: titles, categories and status counts. Never who is tracking what. Small groups are flagged
-- so the screen can label them; the app's public views keep the "<5" rule.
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
  select coalesce(jsonb_agg(jsonb_build_object('key', g.k, 'name', g.name, 'org', coalesce(g.org,''), 'category', g.category, 'linked', g.linked,
           'n', g.n, 'small', g.n < 5, 'new7', g.new7, 'prev7', g.prev7,
           'st', (select coalesce(jsonb_object_agg(s.status, s.c), '{}'::jsonb) from s where s.k = g.k)) order by g.n desc), '[]'::jsonb) into r from g;
  return r;
end $$;
revoke all on function public.admin_tracking() from public, anon;
grant execute on function public.admin_tracking() to authenticated;
