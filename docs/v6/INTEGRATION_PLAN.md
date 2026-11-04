# Integration plan — adopt v6 as the app

The v6 frontend in this repo is the app. Each PR below connects one part of it to Supabase. **No PR redesigns anything.**

Paste this preamble with every prompt:

> Read `AGENTS.md` first and follow it strictly. The files at the repo root (`index.html`, `css/`, `js/`) are the production frontend, approved by the owner. Do not rewrite, restyle or restructure them. Only replace the data-layer seams listed in AGENTS.md, delete demo code when the real data is wired, and fix real bugs. Include before/after screenshots at 1320px and 390px for every screen you touch; they must look identical. Put any design suggestions in the PR description instead of changing code.

---

### PR 1 — Ship the v6 frontend (demo mode)
> Make v6 the live frontend. The root `index.html`, `css/` and `js/` from this branch replace the old frontend. Delete old frontend files that v5 replaces (old `styles.css`, old `js/app.js` content already replaced, `js/community-posts-ui.js`, old contributions UI) but **keep** `js/backend.js`, `supabase/`, `api/`, `netlify/` and any server functions; we'll reuse them. Add `.vercelignore` with `docs/`, `tests/`, `tools/`, `supabase/drafts/`, `dist/`. Leave `CONFIG.demo = true` for now. Do not change any v6 code. Self-host SheetJS and pdf.js under `/vendor` and point `LIBS` in `js/listtools.js` at them (allowed change). Confirm the Vercel preview looks exactly like `tools/build_preview.py` output.

### PR 2 — Supabase client and Auth
> Add `js/supabase.js` (Supabase JS v2 from a pinned CDN URL or a vendored file, configured from `window.SG_CONFIG` injected at build or a small `config.js`). Replace the account seams in `js/account.js` with Supabase Auth: sign up (store consent version + timestamp), log in, verify email, forgot/reset password, sign out, display name, 18+ and guidelines confirmation. Keep every screen and message as it is. Remove the demo-login buttons only when `CONFIG.demo` is false.

### PR 3 — Identity leak fix + profiles
> Add `public_id` to `community_profiles`, change every client-facing community response to return `public_id` + alias + `is_me` only (never `user_id`/`author_id`/email). Add `profiles` columns from the draft SQL. Test on a Supabase branch; report row counts.

### PR 4 — Tracker cloud copy
> Keep guest Tracker exactly as it is (localStorage). When signed in, "Review and merge records" upserts into `applications` and `application_tasks` (by `local_id`), and later edits sync. Documents stay in IndexedDB.

### PR 5 — Hub
> Replace Hub seams with RPCs per `API_CONTRACTS.md` on the existing `hub_submissions` table (add columns from the draft SQL). Real published items replace seed items. Guest drafts stay local until sign-in.

### PR 6 — Cohorts
> Replace `api` in `js/cohorts.js` with RPCs; cohorts come from published Hub opportunities; server-side Step-ahead ranking; `<5` rule; Progress posts store only `[category, status]` pairs. Delete simulations and seed posts.

### PR 7 — Direct messages
> Replace `dm` with RPCs and Supabase Realtime (messages, reactions, receipts; Presence for typing). Contact sharing allowed; keep the optional one-time reminder.

### PR 8 — Admin
> Replace `adminData`, `trackingData` and admin actions with `admin_*` RPCs that check `is_admin()` server-side. Keep every chart and table.

### PR 9 — Support, feedback, launch
> `feedback` table for Support the vision; set `CONFIG.support.paystackUrl` when the owner provides it; set `CONFIG.demo = false`; remove remaining demo code; security headers in `vercel.json`; run `docs/v6/QA_CHECKLIST.md`.

### Later — Image uploads in Cohorts (after DMs are stable)
> Up to 4 images per post/reply, 1 per message; JPEG/PNG/WebP ≤ 8 MB; compress in the browser to WebP (max 1600px) which also strips location data; bucket `cohort-media`, cohort images visible to signed-in members, DM images only to the two people; include images in reports and moderation; 20 images/hour. Match the existing visual style; no warning screens.


---

## v6 PRs (after PR 9; same rules: adopt the code, only replace seams)

### PR 10 — Feedback statuses + Admin Feedback tab
> Apply the feedback section of `supabase/drafts/v6_schema_draft.sql`. Replace `FORMS['sv-feedback']` with an insert into `feedback` (server sets `sender_label`). In `js/admin.js` replace `S.feedback` reads/writes in `feedbackAdmin()`, `fb-status`, `fb-csv` with `feedback_list`, `feedback_set_status`, `feedback_export`. Keep the UI identical.

### PR 11 — List import (server side for signed-in users)
> Guests keep importing locally. For signed-in users with a cloud copy, `imp-go` calls `tracker_import({ batch_id, apps })` and `imp-undo` calls `tracker_import_undo`. Add `applications.import_batch`. No change to parsing code (it stays in the browser).

### PR 12 — List posts
> Accept `kind: 'List'` + `list` in `post_create`; add `community_posts.list jsonb`; validate columns and limits server-side; render unchanged.

### PR 13 — Profile photos
> Create the `avatars` bucket and policies. Replace `setMyPhoto()` / `photo-remove` with `avatar_upload_url` → upload → `avatar_set` / `avatar_remove`. Replace `photoFor()` lookups with the `avatar_url` returned in the person shape (`{ public_id, alias, avatar_url, … }`). Admin `data-do="photo"` → `admin_avatar_remove`.

### PR 14 — Pseudonym rules
> Add `pseudonym_history`, `alias_changed_at`, unique `lower(alias)`, `alias_available()`. `aliasCheck()` stays as the instant client check; also call `alias_check` (debounced) before Save/Continue. Replace the `api.setAlias` wrapper in `js/profile.js` with `alias_change`; history from `alias_history`.

### PR 15 — Success stories
> Story columns on `hub_submissions`, bucket `stories`. `story-photo` uploads via `story_photo_upload_url`. `publishSub` server-side copies the new fields. `story-feature` → `admin_story_feature`. Landing strip and Stories tab read `stories_list`. Keep `storyPrompt()` client-side.

### PR 16 — Beta programme + feature flags
> `profiles.beta_opt_in_at`, `feature_flags`. `beta-join`/`beta-leave` → `beta_join`/`beta_leave`; `betaOn()` reads `flags_get()` at boot; `flag-toggle` → `admin_flag_set`.

### PR 17 — BETA Library
> `library_docs`, `review_corpus`, RPCs in the v6 draft. Replace `S.library` reads/writes in `js/beta.js` and the Admin Beta tab with `library_list`, `library_get`, `library_submit`, `library_mine`, `library_set_permission`, `library_delete`, `admin_library_queue`, `admin_library_decide`, `admin_review_corpus_export`. Keep text extraction and PII highlighting in the browser; run the same PII regexes server-side and store a warning count for reviewers.

### PR 18 — Donations (when the owner is ready)
> Option 1: set `CONFIG.support.paystackUrl` from an env value. Option 2: implement `docs/payments/PAYMENTS.md` §2 (functions, webhook, `donations`), update the CSP, and add the thank-you state. Don't change the Support sheet layout.

### PR 19 — Mascot asset swap (optional)
> If the owner supplies `brand/mascot/mascot.webp` (transparent, 512 px+), set `CONFIG.mascot.src` to it. Otherwise leave the SVG.
