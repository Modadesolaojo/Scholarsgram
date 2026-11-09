-- =====================================================================
-- ScholarsGram · Tracker improvements: cycle year, attempt number,
-- status history (for the journey Sankey) and linked applications.
-- Run AFTER stage 2. Additive only. Not yet executed by the author.
-- =====================================================================

alter table public.applications
  add column if not exists cycle_year smallint
    check (cycle_year is null or cycle_year between 2000 and 2100),
  add column if not exists attempt smallint not null default 1
    check (attempt between 1 and 10),
  add column if not exists status_history jsonb not null default '[]'::jsonb
    check (jsonb_typeof(status_history) = 'array' and jsonb_array_length(status_history) <= 50),
  add column if not exists linked_application_id uuid
    references public.applications(id) on delete set null;

alter table public.application_tasks
  add column if not exists task_key text
    check (task_key is null or char_length(task_key) <= 60);

-- A link may only point at the SAME user's application.
create or replace function public.check_linked_application()
returns trigger language plpgsql as $$
begin
  if new.linked_application_id is not null then
    if new.linked_application_id = new.id then
      raise exception 'an application cannot link to itself';
    end if;
    if not exists (select 1 from public.applications a
                   where a.id = new.linked_application_id and a.user_id = new.user_id) then
      raise exception 'linked application must belong to the same account';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists applications_check_link on public.applications;
create trigger applications_check_link before insert or update on public.applications
  for each row execute function public.check_linked_application();
