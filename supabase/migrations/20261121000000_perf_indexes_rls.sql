-- Performance pass before beta (additive and safe to re-run).
-- 1) Indexes on foreign keys, so deletes and joins on these columns do not scan whole tables.
-- 2) Row-level-security policies that call auth.uid() through (select ...), so it is evaluated once per query, not once per row.
-- Behaviour is unchanged: the same rows are visible and writable as before.

create index if not exists idx_applications_linked_application_id on public.applications (linked_application_id);
create index if not exists idx_hub_submissions_cohort_id on public.hub_submissions (cohort_id);
create index if not exists idx_hub_review_notes_reviewer_id on public.hub_review_notes (reviewer_id);
create index if not exists idx_cohorts_created_by on public.cohorts (created_by);
create index if not exists idx_stage_events_cohort_id on public.stage_events (cohort_id);
create index if not exists idx_stage_events_profile_id on public.stage_events (profile_id);
create index if not exists idx_community_posts_profile_id on public.community_posts (profile_id);
create index if not exists idx_community_replies_parent_id on public.community_replies (parent_id);
create index if not exists idx_community_replies_profile_id on public.community_replies (profile_id);
create index if not exists idx_post_reactions_profile_id on public.post_reactions (profile_id);
create index if not exists idx_reply_helped_profile_id on public.reply_helped (profile_id);
create index if not exists idx_post_saves_profile_id on public.post_saves (profile_id);
create index if not exists idx_post_hides_profile_id on public.post_hides (profile_id);
create index if not exists idx_community_reports_reported_id on public.community_reports (reported_id);
create index if not exists idx_community_reports_reporter_id on public.community_reports (reporter_id);
create index if not exists idx_conversations_context_cohort_id on public.conversations (context_cohort_id);
create index if not exists idx_conversations_requested_by on public.conversations (requested_by);
create index if not exists idx_messages_reply_to_id on public.messages (reply_to_id);
create index if not exists idx_messages_sender_profile_id on public.messages (sender_profile_id);
create index if not exists idx_messages_shared_post_id on public.messages (shared_post_id);
create index if not exists idx_message_reactions_profile_id on public.message_reactions (profile_id);
create index if not exists idx_blocks_blocked_id on public.blocks (blocked_id);
create index if not exists idx_feature_flags_updated_by on public.feature_flags (updated_by);
create index if not exists idx_library_reports_reporter_id on public.library_reports (reporter_id);
create index if not exists idx_notifications_actor_id on public.notifications (actor_id);
create index if not exists idx_notifications_post_id on public.notifications (post_id);

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "own applications" on public.applications;
create policy "own applications" on public.applications
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "own tasks" on public.application_tasks;
create policy "own tasks" on public.application_tasks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.applications a
                where a.id = application_id and a.user_id = (select auth.uid()))
  );

drop policy if exists "own community profile read" on public.community_profiles;
create policy "own community profile read" on public.community_profiles
  for select to authenticated using (user_id = (select auth.uid()));
