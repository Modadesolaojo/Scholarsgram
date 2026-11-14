-- SG pseudonym policy: three confirmed changes, then a 30-day cooldown.
-- Existing accounts start with a fresh allowance; initial profile creation costs zero.
-- Additive, server-enforced, and safe to rerun.
alter table public.community_profiles
  add column if not exists alias_change_count integer not null default 0
    check (alias_change_count between 0 and 3),
  add column if not exists alias_cooldown_until timestamptz;

create or replace function public.community_me()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'public_id', c.public_id, 'alias', c.alias, 'is_me', true,
    'dm_pref', c.dm_pref, 'read_receipts', c.read_receipts,
    'joined', (extract(epoch from c.created_at) * 1000)::bigint,
    'alias_changed_at', case when c.alias_changed_at is null then null else (extract(epoch from c.alias_changed_at) * 1000)::bigint end,
    'alias_change_count', case when c.alias_cooldown_until is not null and c.alias_cooldown_until <= now() then 0 else c.alias_change_count end,
    'alias_cooldown_until', case when c.alias_cooldown_until > now() then (extract(epoch from c.alias_cooldown_until) * 1000)::bigint else null end,
    'next_alias_change_at', case when c.alias_cooldown_until > now() then (extract(epoch from c.alias_cooldown_until) * 1000)::bigint else null end)
  from public.community_profiles c where c.user_id = (select auth.uid());
$$;
revoke all on function public.community_me() from public, anon;
grant execute on function public.community_me() to authenticated;

create or replace function public.alias_change(p_alias text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_alias text := btrim(p_alias);
  v_problem text;
  p public.community_profiles;
  v_count integer;
  v_cooldown timestamptz;
begin
  perform public.require_eligible();
  select * into p from public.community_profiles where user_id = (select auth.uid()) for update;
  if not found then raise exception 'choose a pseudonym first'; end if;
  if lower(p.alias) = lower(v_alias) then raise exception 'That is already your name.'; end if;
  if p.alias_cooldown_until is not null and p.alias_cooldown_until > now() then
    raise exception 'You can change your name again on %', to_char(p.alias_cooldown_until, 'DD Mon YYYY');
  end if;
  v_problem := public.alias_problem(v_alias);
  if v_problem is not null then raise exception '%', v_problem; end if;
  if not public.alias_available(v_alias) then raise exception 'That name is taken.'; end if;
  v_count := case when p.alias_cooldown_until is not null and p.alias_cooldown_until <= now() then 0 else p.alias_change_count end + 1;
  v_cooldown := case when v_count = 3 then now() + interval '30 days' else null end;
  insert into public.pseudonym_history (profile_id, alias, used_from, used_to, reserved_until)
  values (p.id, p.alias, coalesce(p.alias_changed_at, p.created_at), now(), now() + interval '90 days');
  update public.community_profiles
  set alias = v_alias, alias_changed_at = now(), alias_change_count = v_count,
      alias_cooldown_until = v_cooldown
  where id = p.id;
  return public.community_me();
exception when unique_violation then
  raise exception 'That name is taken.';
end $$;
revoke all on function public.alias_change(text) from public, anon;
grant execute on function public.alias_change(text) to authenticated;
