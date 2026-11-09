-- Hardening found by Supabase's security scan. Already applied to scholarsgram-test.
-- Run on production AFTER the stage 1, stage 2, cycle/history/links and transport migrations.
alter function public.profiles_lock_role() set search_path = '';
alter function public.touch_updated_at() set search_path = '';
alter function public.check_linked_application() set search_path = '';
-- handle_new_user is a signup trigger only; nobody should call it as an API function.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
