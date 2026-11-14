-- SG beta welcome delivery: private, server-owned idempotency ledger.
create table if not exists public.beta_welcome_emails (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'sending' check (status in ('sending','sent','failed')),
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts integer not null default 1 check (attempts between 1 and 10)
);
alter table public.beta_welcome_emails enable row level security;
revoke all on public.beta_welcome_emails from public, anon, authenticated;

-- Atomic claim. The service role is the only caller; auth.uid() is not trusted here.
create or replace function public.beta_welcome_claim(p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_claimed uuid;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'not permitted';
  end if;
  if not exists (select 1 from public.profiles where user_id=p_user and beta_opt_in_at is not null)
    then return false; end if;
  insert into public.beta_welcome_emails (user_id) values (p_user)
  on conflict (user_id) do update
    set status='sending', claimed_at=now(), attempts=public.beta_welcome_emails.attempts+1
    where (public.beta_welcome_emails.status='failed' or
      (public.beta_welcome_emails.status='sending' and public.beta_welcome_emails.claimed_at < now()-interval '10 minutes'))
      and public.beta_welcome_emails.attempts < 10
  returning user_id into v_claimed;
  return v_claimed is not null;
end $$;
revoke all on function public.beta_welcome_claim(uuid) from public, anon, authenticated;
grant execute on function public.beta_welcome_claim(uuid) to service_role;
