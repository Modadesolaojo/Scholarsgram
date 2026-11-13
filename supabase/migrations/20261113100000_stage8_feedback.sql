-- Stage 8: Feedback (Support the vision) and the admin Feedback tab.
-- Anyone can send feedback, guests included, through feedback_send() only. The server sets the sender label
-- (pseudonym if the person has one, otherwise "Member" or "Guest"), never an email or real name.
-- Limits: signed-in 10 a day each; guests 30 an hour in total (guests have no identity to count against).

create table if not exists public.feedback (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users(id) on delete set null,
  kind         text not null check (kind in ('Idea','Something broke','Confusing','Data request','Other')),
  msg          text not null check (char_length(msg) between 5 and 1500),
  route        text check (route is null or char_length(route) <= 200),
  status       text not null default 'new' check (status in ('new','seen','planned','done','wontdo')),
  sender_label text not null default 'Guest',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz
);
create index if not exists feedback_created_idx on public.feedback (created_at desc);
create index if not exists feedback_user_idx on public.feedback (user_id, created_at desc);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

create or replace function public.feedback_send(p_kind text, p_msg text, p_route text default null) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); lbl text := 'Guest'; m text := btrim(coalesce(p_msg, ''));
begin
  if char_length(m) < 5 then raise exception 'Write a little more first.'; end if;
  if char_length(m) > 1500 then raise exception 'Please keep it under 1500 characters.'; end if;
  if p_kind not in ('Idea','Something broke','Confusing','Data request','Other') then raise exception 'Pick a type.'; end if;
  if uid is not null then
    if (select count(*) from public.feedback where user_id = uid and created_at > now() - interval '24 hours') >= 10 then
      raise exception 'That is plenty for today. Thank you, we read every message.'; end if;
    lbl := coalesce((select alias from public.community_profiles where user_id = uid), 'Member');
  else
    if (select count(*) from public.feedback where user_id is null and created_at > now() - interval '1 hour') >= 30 then
      raise exception 'Feedback is busy right now. Please try again in a little while.'; end if;
  end if;
  insert into public.feedback (user_id, kind, msg, route, sender_label) values (uid, p_kind, m, left(p_route, 200), lbl);
end $$;

create or replace function public.feedback_list(p_limit int default 500) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'status', x.status, 'kind', x.kind, 'msg', x.msg, 'from', x.sender_label,
      'route', x.route, 'at', public.ms(x.created_at)) order by x.created_at desc)
    from (select * from public.feedback order by created_at desc limit least(greatest(p_limit, 1), 5000)) x), '[]'::jsonb);
end $$;

create or replace function public.feedback_set_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare f public.feedback;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_status not in ('new','seen','planned','done','wontdo') then raise exception 'Unknown status.'; end if;
  update public.feedback set status = p_status, updated_at = now() where id = p_id returning * into f;
  if not found then raise exception 'Feedback not found.'; end if;
  perform public.adm_audit('Feedback ' || p_status, f.kind || ' from ' || f.sender_label, left(f.msg, 120));
end $$;

do $$ declare f text; begin
  revoke all on function public.feedback_send(text,text,text) from public;
  grant execute on function public.feedback_send(text,text,text) to anon, authenticated;
  foreach f in array array['feedback_list(int)','feedback_set_status(uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
