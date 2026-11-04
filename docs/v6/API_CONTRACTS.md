# ScholarsGram v6 — API contracts

Every function below matches a seam in the prototype (`trApi`, `api`, `dm`, `docs`, `publishSub`, `signInAs`). Implement as Supabase RPCs (`security definer`, `search_path = public`) or server functions. **No response may contain `user_id`, `author_id`, email of another person, and no identity data the person did not choose to share.**

Common person shape returned to the browser:

```json
{ "public_id": "uuid|null", "alias": "QuietBaobab42|Anonymous", "is_me": false, "proven": true, "stage": 2 }
```

## Auth and account

| Call | Notes |
|---|---|
| Supabase Auth `signUp`, `signInWithPassword`, `resetPasswordForEmail`, `updateUser({password})`, `signOut` | Replace `signInAs()`, `FORMS['auth-*']`. |
| `account_get()` | `{ display_name, email, verified, eligible, role, has_pseudonym }` for the current user only. |
| `account_update({ display_name })` | ≤ 40 chars. |
| `account_set_eligible({ eligible })` | Sets or clears `eligible_at`, `adult_confirmed_at`, `guidelines_accepted_at`. |
| `account_record_consent({ terms_version, privacy_version })` | Stores consent with timestamp. Called on sign-up and when the guest's local consent is attached to a new account. |
| `tracker_merge({ apps: [...], tasks: [...] })` | Upserts by `(user_id, local_id)`. Returns `{ merged, skipped }`. Documents never uploaded. |

## Tracker (signed in)

Plain RLS table access to `applications` and `application_tasks` is fine (owner-only). Guests use localStorage with the same shapes.

## Hub

| Call | Returns / rules |
|---|---|
| `hub_list({ type?, q?, sort?, cursor? })` | Published items only. |
| `hub_get({ id })` | Published item or 404. |
| `hub_save_draft({ id?, type, fields })` | Owner only. Guests keep drafts locally. |
| `hub_submit({ id })` | Requires verified + eligible. Validates fields server-side (same rules as `validateSub`). Sets `pending`. Rate limit 5/day. |
| `hub_withdraw({ id })` | `pending → draft`, owner only. |
| `hub_my_submissions()` | Owner's items with status, `updated_at`, latest reviewer note text (no reviewer identity). |
| `admin_hub_queue({ status })` | Admin only. Submitter shown as `Member #NNNN · verified`. |
| `admin_hub_decide({ id, to, note? })` | Admin only. `to ∈ approved, changes_requested, rejected, published, archived`. Note required for changes/rejection. Writes `hub_review_log`, notifies submitter, creates/links a cohort when an opportunity is published. |

## Cohorts

| Call | Notes |
|---|---|
| `alias_suggest()` | Returns a unique unused alias (dice uses this as the final value). |
| `community_profile_create({ alias })` / `alias_change({ alias })` | Unique; rate-limited (e.g. 3 changes/day). |
| `cohorts_list({ type?, q? })` | With `members` and `stage_counts` (values 1–4 → `"<5"`), `my_stage`. |
| `cohort_join({ cohort_id, stage })`, `cohort_leave`, `cohort_set_stage({ stage })`, `cohort_set_outcome({ outcome })`, `cohort_set_sync({ on })` | Stage changes insert `stage_events`. |
| `feed({ scope: 'home'|'cohort'|'saved'|'mine', cohort_id?, stage?, sort: 'ahead'|'new'|'helpful', type?, q?, cursor })` | Server-side ranking (see `ALGORITHMS.md`). Returns posts with the person shape. |
| `post_create({ cohort_id, kind, title, body, anonymous, chart? })` | `chart` = array of `[category, status]` pairs (max 200) for kind `Progress`; validated server-side, no other fields allowed. |
| _(was)_ `post_create({ cohort_id, kind, title, body, anonymous })` | Membership required; `stage_at_post` from membership. |
| `post_react({ post_id, kind, on })` | Been-there rule enforced. |
| `post_save`, `post_hide`, `post_delete` (own) | |
| `replies({ post_id, sort })`, `reply_create({ post_id, parent_id?, body })`, `reply_helped({ reply_id, on })` | |
| `public_profile({ public_id })` | `{ alias, helped, proven, shared_cohorts:[{cohort, stage}], accepts_dms }`. Never for anonymous content. |
| `report_create({ kind, target_id, reason })` | Stores a snapshot of only the reported content. |
| `notifications_list()`, `notifications_read()` | |

## Direct messages

| Call | Rules |
|---|---|
| `dm_can_start({ public_id })` | `{ ok, request, why }`. |
| `dm_start({ public_id })` | Active if shared cohort, otherwise request. Refuses if blocked or `dm_pref='none'`. Request limit 10/day. |
| `dm_list({ tab: 'chats'|'requests' })` | Peer person shape, last message preview, unread count. |
| `dm_messages({ conversation_id, before? })` | Members only. |
| `dm_send({ conversation_id, body, reply_to_id?, shared_post_id? })` | 20/min; request conversations allow 1 message from requester until accepted; server sets `scam_flag`. |
| `dm_edit({ message_id, body })` | Own, within 15 min. |
| `dm_unsend({ message_id })` | Own; sets `deleted_at`, clears body. |
| `dm_react({ message_id, kind|null })` | One reaction per person per message. |
| `dm_read({ conversation_id })` | Updates `last_read_at`; receipts hidden if either side has receipts off. |
| `dm_accept`, `dm_decline`, `dm_mute`, `dm_delete` (for me), `block`, `unblock`, `dm_settings({ dm_pref, read_receipts })` | |
| Realtime | Channel per conversation: `message`, `reaction`, `read`; Presence for typing (throttle 1 event / 3 s, expire 6 s). |

## Admin (all verify `is_admin()` server-side)

| Call | Returns |
|---|---|
| `admin_overview({ window: 7|30 })` | Users, verified, eligible, pseudonyms, sign-ups per day, apps tracked, hub pending, open reports. |
| `admin_tracking({ category?, q?, sort })` | Rows `{ key, name, org, category, linked: 'hub'|'cohort'|'title', n, by_status, new_7d, prev_7d }`. Counts only. Rows with n < 5 return `n: '<5'` and no breakdown. Source: security-definer view over `applications` grouped by `hub_item_id`, `cohort_id`, then `normalise_title(title)`. |
| `admin_tracker({ window })` | Created/updated per day, counts by category and status. No contents. |
| `admin_cohorts()` | Per-cohort members (`<5` rule), posts, stage counts; DM conversation count only. |
| `admin_users({ window })` | Funnel and per-day sign-ups. |
| `admin_reports({ status })`, `admin_moderate({ report_id, action: 'dismiss'|'remove'|'suspend', days? })` | Writes `moderation_audit`. |
| `admin_audit({ cursor })` | Audit log. |

## v6 additions

| Call | Rules / returns |
|---|---|
| `feedback_list({ kind?, status?, q? })`, `feedback_set_status({ id, status })`, `feedback_export()` | Admin only. |
| `avatar_upload_url()` → `{ path, signed_upload_url }` | Owner only; enforces 5/day; path `{public_id}/{uuid}.webp`. Client uploads the 256×256 WebP, then `avatar_set({ path })`. |
| `avatar_remove()` / `admin_avatar_remove({ public_id, report_id })` | Owner / admin (audit). |
| `alias_check({ alias })` → `{ ok, reason }` | Same rules as the client `aliasCheck()`; used for the live check (debounced). |
| `alias_change({ alias })` | Enforces 30-day rule, `alias_available()`, writes `pseudonym_history`. Returns `{ alias, next_change_at }`. |
| `alias_history({ public_id })` → `[{ alias, from, to }]` | Shown on profile sheets. |
| `post_create({ …, kind: 'List', list })` | `list.cols ⊆ [title, org, category, status, deadline, notes]`, ≤ 50 rows, strings ≤ 200 chars. |
| `tracker_import({ batch_id, apps })` / `tracker_import_undo({ batch_id })` | Signed-in cloud copy only; guests keep imports local. |
| `story_photo_upload_url({ submission_id })` | Owner of the draft; bucket `stories`. |
| `hub_submit` (story) | Also validates helped ≥ 1, tip ≤ 200, story 200–3000, consent present, name mode. |
| `admin_story_feature({ id, on })` | Max 6 featured; audit. |
| `stories_list({ featured?, cohort_id? })` | Published stories with display name per name mode (never the account name unless "first name" was chosen). |
| `beta_join()` / `beta_leave()` | Sets/clears `beta_opt_in_at`. |
| `flags_get()` / `admin_flag_set({ key, enabled })` | Read all / admin write. |
| `library_list(filters)`, `library_get({ id })` | 18+ and beta and flag on; never returns `owner_id`. |
| `library_submit({ doc_type, application, category, year, outcome, had_interview, notes, redacted_text, show_in_library, train_ai })` | Requires 18+ and beta; ≥ 1 permission; runs server-side PII detection and stores a warning count for reviewers. |
| `library_mine()`, `library_set_permission({ id, key, on })`, `library_delete({ id })` | Owner. |
| `admin_library_queue()`, `admin_library_decide({ id, to, note?, redacted_text })` | Admin; note required for changes/reject. |
| `admin_review_corpus_export()` → JSONL | Admin; only `review_corpus` rows. |
| `POST /api/donate/init`, `GET /api/donate/verify`, `POST /api/paystack/webhook` | See `docs/payments/PAYMENTS.md`. |
