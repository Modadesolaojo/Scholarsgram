# ScholarsGram v6 — Data model

The SQL draft is in `supabase/drafts/v5_schema_draft.sql`. It is **additive** and must be adapted to the real column names Codex finds in the existing migrations. This document explains intent.

## 1. Identity

| Table | Notes |
|---|---|
| `auth.users` | Supabase Auth. Email verification from `email_confirmed_at`. |
| `profiles` (existing or new) | `user_id` PK, `display_name`, `role` (`member`/`admin`), `eligible_at` (timestamp of self-declaration), `adult_confirmed_at`, `guidelines_accepted_at`, `terms_version`, `privacy_version`, `consented_at`. Admin role only settable by service role. |
| `community_profiles` (existing) | Add `public_id uuid unique default gen_random_uuid()`, `dm_pref` (`everyone`/`cohorts`/`none`, default `cohorts`), `read_receipts bool default true`, `suspended_until timestamptz`. `alias` unique. |

`public_id` is the **only** identifier the browser ever sees for another person.

## 2. Tracker (cloud copy)

| Table | Columns |
|---|---|
| `applications` (existing) | Ensure: `id`, `user_id`, `title`, `org`, `category`, `status`, `priority smallint`, `deadline`, `location`, `url`, `notes`, `hub_item_id`, `cohort_id`, `created_at`, `updated_at`, `local_id` (to de-duplicate merges). |
| `application_tasks` (new) | `id`, `application_id` FK, `user_id`, `title`, `group_name`, `status`, `due`, `effort` (`S`/`M`/`L`), `importance`, `notes`, `external`, `dep_type`, `url`, `generated`, `required`, `phase` (`pre`/`post`), `completed_at`, `position`, timestamps. |

RLS: owner-only for everything. Admin aggregates come from a `security definer` view that returns counts only.

Documents stay in IndexedDB. If cloud documents are added later, use a private Storage bucket with per-user paths.

## 3. Applications Hub

| Table | Change |
|---|---|
| `hub_submissions` (existing) | Add `type` value `story`; add nullable `opportunity_type`, `cohort_id`, `cycle`, `deadline`, `event_at`, `is_live`, `story_about`, `story_year`, `author_public_id`. Keep existing moderation states and add `approved`/`archived` if missing. |
| `hub_review_notes` (new or existing history) | `id`, `submission_id`, `reviewer_id`, `status`, `note`, `created_at`. Submitter can read notes on their own submissions; reviewer identity is not exposed. |
| `hub_review_log` | Every state transition: `from_status`, `to_status`, `actor_role`, `created_at`. |

Published items are readable by anyone (`status = 'published'`). Pending, rejected and drafts are visible only to the owner and admins.

## 4. Cohorts

| Table | Columns |
|---|---|
| `cohorts` | One per opportunity per cycle. Either a view over published `hub_submissions` of type opportunity, or its own table with `hub_submission_id`. `type` (`scholarship`/`admission`/`job`), `name`, `org`, `cycle`, `deadline`. |
| `cohort_memberships` | `profile_id`, `cohort_id`, `stage smallint 0–4`, `outcome` (`passed`/`not`/null, private), `sync_with_tracker bool`, timestamps. PK (`profile_id`, `cohort_id`). |
| `stage_events` | `cohort_id`, `profile_id`, `from_stage`, `to_stage`, `created_at`. Future moves only, no backfill. |
| `community_posts` (existing) | Add `cohort_id` (null = General), `stage_at_post`, `kind` (incl. `Progress`), `is_anonymous`, `removed_at`, `chart jsonb` (only `[category, status]` pairs). |
| `community_replies` (existing) | Add `stage_at_post`, `parent_id`, `removed_at`. |
| `post_reactions` | `post_id`, `profile_id`, `kind` (`helped`/`same`/`been`). PK all three. Migrate `community_likes` rows to `helped`. |
| `reply_helped` | `reply_id`, `profile_id`. |
| `saved_posts`, `hidden_posts` | `profile_id`, `post_id`. |
| `notifications` | `profile_id`, `type`, `actor_public_id`, `post_id`, `conversation_id`, `hub_submission_id`, `preview`, `read_at`, `created_at`. |

Views:
- `cohort_stage_counts`: counts per stage, with values 1–4 replaced by a `<5` flag.
- `feed_posts`: safe projection with `author_public_id` (null when anonymous), `author_alias`, `author_proven` (derived), `is_me`.

## 5. Direct messages

| Table | Columns |
|---|---|
| `conversations` | `id`, `status` (`active`/`request`), `requested_by`, `context_cohort_id`, `created_at`. |
| `conversation_members` | `conversation_id`, `profile_id`, `last_read_at`, `muted`, `deleted_at`. |
| `messages` | `id`, `conversation_id`, `sender_profile_id`, `body` ≤ 4000, `reply_to_id`, `shared_post_id`, `edited_at`, `deleted_at`, `scam_flag`, `created_at`. |
| `message_reactions` | `message_id`, `profile_id`, `kind` (`heart`/`thumb`/`bulb`/`hands`). PK (`message_id`, `profile_id`). |
| `blocks` (existing) | `blocker_id`, `blocked_id`. |
| `reports` (existing) | Add `kind` (`post`/`reply`/`message`/`conversation`), `snapshot jsonb` (only reported content), `reason`, `status`, `outcome`. |
| `moderation_audit` (existing) | Every moderation action. |

## 6. Rules enforced on the server

- Post or reply in a cohort only with a membership; `stage_at_post` set from the membership.
- "Been there" reaction only if the reactor has a membership of the same type with a later stage, or the same stage with an outcome.
- Proven = author's membership outcome is `passed`. Exposed only as a boolean.
- DM start: refuse if blocked either way or recipient `dm_pref = 'none'`; active if they share a cohort; otherwise request, sender limited to 1 message until accepted; `dm_pref = 'cohorts'` turns non-cohort messages into requests.
- Edit within 15 minutes; unsend sets `deleted_at` and clears body.
- Hub submit, Cohorts and DMs require verified email and `adult_confirmed_at` and `guidelines_accepted_at` not null.
- Rate limits: posts 10/hour, replies 60/hour, messages 20/minute, new DM requests 10/day, Hub submissions 5/day.

## 7. v6 additions

Full SQL: `supabase/drafts/v6_schema_draft.sql` (additive; apply after the v5 draft).

| Table / column | Purpose |
|---|---|
| `feedback.status` | `new`, `seen`, `planned`, `done`, `wontdo`; admins update; `updated_at`, `sender_label`. |
| `community_profiles.avatar_path`, `avatar_updated_at` + Storage bucket **avatars** | Profile photo `{public_id}/{random}.webp`, public read, owner write, 256 KB max; `avatar_changes` for the 5/day limit. |
| `community_profiles.alias_changed_at` + unique `lower(alias)` | 30-day change rule, case-insensitive uniqueness. |
| `pseudonym_history` | `profile_id`, `alias`, `used_from`, `used_to`, `reserved_until` (+90 days). Readable ("Previously known as"). `alias_available()` checks format, reserved words, current and reserved names. |
| `hub_submissions.story_*`, `featured_at` | Stories: helped chips, tip, photo path (bucket **stories**, 800×800), name mode, first name, consent timestamp, featured. |
| `applications.import_batch` *(add)* | Batch id from list imports, so a batch can be undone. |
| `community_posts.list jsonb` *(add)* | Kind `List`: `{cols:[…], rows:[[…]]}`, max 50 rows, only the chosen columns. |
| `donations` + `supporters_wall` view | Paystack reference, amount (kobo), status, channel, optional display name, opt-in wall. Server-only writes. |
| `profiles.beta_opt_in_at`, `feature_flags` | Beta consent date; global on/off per beta feature (`library`). |
| `library_docs` | Redacted text only, metadata, status, reviewer note, permissions (a) `show_in_library` + `show_consent_at`, (b) `train_ai` + `train_consent_at`, `self_redacted_at`. At least one permission. Owner can toggle and delete. |
| `review_corpus` view | Approved docs with (b): type, category, application, year, outcome, interview, notes, redacted text, consent date. Admin-only; exported as JSONL. |

Prototype mapping (localStorage `scholarsgram_v6`, migrated once from `scholarsgram_v5`): `S.feedback[].status`, `S.myPhoto`, `S.photos`, `S.photoLog`, `S.me.history`, `S.me.aliasChangedAt`, `S.reservedAliases`, `S.aliasHistory`, `S.featured`, `S.storyPrompted`, `S.importBatches`, `apps[].importBatch`, `posts[].list`, `S.account.betaAt`, `S.flags`, `S.library`.
