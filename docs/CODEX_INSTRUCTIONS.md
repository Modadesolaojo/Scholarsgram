# Instructions for Codex: Supabase backend, one stage = one PR

## How to use this file (owner)
1. Copy the `supabase/` folder from this package into the repo (path `supabase/migrations/` and `supabase/tests/`) and add `CODEX_INSTRUCTIONS.md` under `docs/`.
   Easiest: give Codex this whole package and say: "Add these files to the repo in a PR called 'Backend foundation: migrations and instructions'. Change nothing else."
2. Then give Codex ONE stage prompt at a time (below). Wait for its PR, review it, merge, then send the next stage.
3. Codex will not split work into stages by itself. Always paste the "Rules for every stage" block with each stage prompt.

The repo's `docs/v6/INTEGRATION_PLAN.md` uses a different PR numbering. THIS file's order wins: Auth -> Tracker sync -> Profiles -> Cohorts/DMs -> Hub/Library/Feedback -> Admin -> PWA.

---

## Rules for every stage (paste with each prompt)

> Read `AGENTS.md`, `docs/v6/pr2/ROUTING.md` and `docs/CODEX_INSTRUCTIONS.md` first and follow them strictly.
> - ONE stage only. Do not start the next stage. Open ONE pull request for this stage, stacked on `main`, and stop. Do not merge.
> - Do not change layout, copy, colours or structure of any screen. Only replace data-layer seams, fix real bugs (one line each in the PR description), and add new files the stage needs. Put design suggestions in the PR description only.
> - Use ONLY the Supabase project URL and the anon key, injected at build time from the environment variables `SUPABASE_URL` and `SUPABASE_ANON_KEY` into a generated `config.js` (never committed). Never use, request or log a service_role key. No secrets in the repo, in screenshots, or in PR text.
> - Every table is protected by row-level security. Never add a policy with `using (true)` on user data. Never make the browser return `user_id`, emails or other users' IDs.
> - Migrations are additive and live in `supabase/migrations/`. Do not edit a migration that has been applied; add a new one.
> - `CONFIG.demo` stays fail-closed on deployed hosts. Do not re-enable any simulation.
> - Tests: keep the existing tests green, add tests for the new behaviour, and run `supabase/tests/rls_checks.sql` instructions in the PR checklist for the owner. Include before/after screenshots at 1320px and 390px for every screen touched; they must look identical.
> - In the PR description list: what changed, what is still not real, what the owner must do by hand (dashboard clicks), and how to roll back.
> - If anything is unclear or needs a product decision, put it in the PR description under "Owner decisions" with your proposed default. Do not guess silently.

---

## Stage 1: Auth (real signup, login, email verification, password reset)

> Add `js/supabase.js` (supabase-js v2, vendored under `/vendor` at a pinned version, or a pinned CDN URL if vendoring is not possible) and the build step that writes `config.js` from the two env vars. Apply `20261104000100_stage1_auth_profiles.sql` only through the owner (do not run it yourself against production).
> Replace the account seams in `js/account.js` and `js/core.js`:
> - Sign up: `signUp({ email, password, options: { emailRedirectTo, data: { display_name, consent_version: LEGAL_VERSION } } })`.
> - Log in, sign out, resend verification, forgot password (`resetPasswordForEmail`), set new password after the recovery link (handle the `PASSWORD_RECOVERY` event and `updateUser`).
> - 18+ and guidelines: call the `confirm_eligibility(true, true)` RPC. Never write those columns directly.
> - The Supabase session is the single source of truth. Feed `SESSION_ROUTING.isAuthenticated` and `signedIn()` from the verified Supabase session (`getSession` / `onAuthStateChange`), not from `S.account`, `S.started` or a hand-made localStorage token (see ROUTING.md). `S.account` may only mirror display data loaded from `profiles`.
> - Keep every existing screen and message. Error messages must not reveal whether an email exists (login: "Incorrect email or password."; forgot password: always the same "sent" screen).
> - Remove the demo-login buttons only where `CONFIG.demo` is false (they already are on deployed hosts); do not delete demo code yet.
> - Signing out must not delete guest tracker data.
> - Guest tracker data is NOT uploaded in this stage.
> Tests: mock Supabase in Playwright for the UI flows. Add one real-Auth test that runs only when `TEST_SUPABASE_URL`, `TEST_SUPABASE_ANON_KEY` and a throwaway email are provided; skip it otherwise and say so in the PR.
> Done when: a new user can sign up, verify by email, log in, confirm 18+, reset a forgotten password and sign out against the TEST project; a refresh keeps them signed in; the guest tracker still works signed out.

## Stage 2: Tracker sync (guests stay local; merging stays optional)

> Apply `20261104000200_stage2_tracker_sync.sql` (owner runs it). Keep guest Tracker exactly as is (localStorage) and keep documents in IndexedDB only.
> For signed-in, verified users:
> - The existing "Review and merge records" flow (`acct-merge`) upserts the selected applications into `applications` using `onConflict: 'user_id,local_id'` with `local_id` = the app's local id, then upserts its pipeline tasks into `application_tasks` (task `local_id` = task id; `application_id` from the returned rows). Nothing uploads without the owner's explicit merge.
> - After a merge, edits, status changes and deletes on merged records sync (debounced), last write wins by `updated_at`. Convert epoch milliseconds <-> ISO timestamps at the seam; keep the in-app shapes unchanged.
> - Validate on the client the same limits as the database (title 2-200, URL must start with http(s)://, 1000 applications, 200 tasks per application) and show the existing toast style for errors.
> - If a sync fails (offline or error), keep the local change, retry later, and never show a false "synced" state.
> - Sample/demo applications must never be uploaded.
> Owner decision (propose a default in the PR): what happens on a shared device after sign-out. Default: keep the local copy, do not delete it.
> Tests: add tests for merge, edit sync, delete, and failure/retry using a mocked client. Include in the PR checklist the owner steps for `supabase/tests/rls_checks.sql`.
> Done when: two different test accounts each see only their own applications, a merged record is identical after sign-out/sign-in on another browser, and guests are unaffected.

---

## Later stages (do not start until the owner sends the files for them)
3. Profiles and pseudonyms (30-day rule, `public_id`, 18+ enforced server-side).
4. Cohorts and DMs (paging, realtime, `<5` small-group rule).
5. Hub, Library and feedback.
6. Admin (every action checked with `is_admin()` on the server; first admin is set by the owner in the dashboard).
7. PWA files (`manifest.json`, service worker, icons, then Play Store packaging).
Each of these will come with its own migration file and an extended `rls_checks.sql`.
