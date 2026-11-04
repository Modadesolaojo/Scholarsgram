# AGENTS.md — read this first

## This repository IS the ScholarsGram v6 app

`index.html`, `css/styles.css` and `js/*.js` at the repo root are the **production frontend**. They are not a reference, a mock-up or a source of inspiration. They were designed, built and approved by the owner.

**Your job is to connect this exact code to Supabase and ship it, not to redesign or rewrite it.**

## Hard rules

1. **Do not rewrite, restyle, restructure or "clean up" the UI.** Do not change layout, copy, colours, spacing, icons, animations, component structure or file organisation. The owner has approved how every screen looks and behaves.
2. **Do not migrate to a framework** (React, Vue, Svelte, Tailwind, a bundler, TypeScript). Keep vanilla HTML/CSS/JS with classic `<script>` tags in the order in `index.html`.
3. **Only change what the task requires.** Allowed changes:
   - Replace the bodies of the data-layer functions listed in "Seams" with Supabase calls.
   - Delete demo-only code (see "Demo code").
   - Fix real bugs, with a one-line explanation per fix in the PR description.
   - Add new files when a task asks for them (for example `js/supabase.js`, server functions, migrations).
4. **Keep the UI identical.** Every PR must include screenshots at 1320px and 390px of the screens it touches, before and after. If something looks different, explain why or revert it.
5. If you think something in the UI should change, **write it in the PR description as a suggestion. Don't change it.**

## Product rules (from the owner)

- **Guest-first Tracker.** No login wall in front of the Tracker. Guest data stays in localStorage/IndexedDB.
- **Pseudonyms are display names for comfort, not strict anonymity.** One change every 30 days, history visible, old names reserved 90 days. Members may choose to share names, photos and contacts. Never add friction that stops that. But never expose account emails or user IDs automatically: other people are identified only by `public_id` + alias.
- **18+ for Cohorts, DMs, Hub submissions and the Library,** enforced server-side. Beta features need a separate, unticked beta consent. Consent checkboxes are never pre-ticked.
- **Only `docs/legal/YOUR_DATA.md` and `COMMUNITY_GUIDELINES.md` are shown in the app.** Never publish `docs/legal/drafts-not-for-publishing/`. If legal text changes, run `python3 tools/gen_legal.py` and bump `LEGAL_VERSION` in `js/core.js`.
- **Small-group privacy:** counts 1–4 are shown as `<5`.
- **Additive database migrations only.** Test on a Supabase branch first and report row counts.

## Seams (the only functions whose bodies you replace)

| File | Object / function | Becomes |
|---|---|---|
| `js/core.js` | `persist()`, `loadState()` | Keep for guest/local data; add cloud sync for signed-in users |
| `js/account.js` | `signInAs()`, `FORMS['auth-*']`, `ACTIONS['acct-*']` | Supabase Auth |
| `js/tracker.js` | `trApi` | localStorage for guests; Supabase `applications` + `application_tasks` after merge |
| `js/hub.js` | `seedHubItems`, `saveHubDraft`, `hub-submit`, `hub-withdraw`, `publishSub` | Hub RPCs |
| `js/cohorts.js` | `api`, `dm`, `seedCohorts`, `seedDM` | Cohorts and DM RPCs + Realtime |
| `js/admin.js` | `adminData`, `trackingData`, `adm-*` actions | `admin_*` RPCs that check `is_admin()` |
| `js/support.js` | `FORMS['sv-feedback']`, `CONFIG.support.paystackUrl` | `feedback` table; owner's Paystack page link |
| `js/documents.js` | — | Stays local (IndexedDB). Do not upload documents. |
| `js/listtools.js` | `imp-go`, `imp-undo` (cloud copy only), `FORMS['sl-share']`, `LIBS` URLs | `tracker_import`, `tracker_import_undo`, `post_create` (List); self-hosted `/vendor` libs. Parsing stays in the browser. |
| `js/profile.js` | `setMyPhoto`, `photo-remove`, `photoFor()` (in core.js), `api.setAlias` wrapper, `knownAliases()` | `avatars` bucket + `avatar_*` RPCs; `alias_change`, `alias_check`, `alias_history` |
| `js/stories.js` | `story-photo`, `story-feature`, `seedStoriesV6`, `patchStories` | `stories` bucket, `admin_story_feature`, `stories_list` |
| `js/beta.js` | `beta-join`, `beta-leave`, `betaOn()`, `S.library` reads/writes, `seedLibrary` | `beta_join/leave`, `flags_get`, `library_*` RPCs |
| `js/admin.js` (v6) | `feedbackAdmin()` data, `fb-status`, `fb-csv`, `betaAdmin()` data, `flag-toggle`, `adm-lib`, `adm-jsonl`, `adm-rep` photo | `feedback_*`, `admin_flag_set`, `admin_library_*`, `admin_review_corpus_export`, `admin_avatar_remove` |
| `js/support.js` | `CONFIG.support.paystackUrl` | env value; see `docs/payments/PAYMENTS.md` |
| `js/mascot.js` | `CONFIG.mascot.src` | optional final render path (also changes the logo, favicon and export mark) |
| `js/cheer.js` | — | Client-only greeting and celebrations; no data seam. Keep it. |

Shapes and rules for each call: `docs/v6/API_CONTRACTS.md`, `docs/v6/DATA_MODEL.md`, `supabase/drafts/v5_schema_draft.sql` then `supabase/drafts/v6_schema_draft.sql`.

## Demo code (delete when the real data is wired)

`CONFIG.demo` branches, `seedPhotos`, `seedAliasHistory`, `seedLibrary`, `seedStoriesV6`, `simReply`, `simPeer`, `simRequest`, `cohortTick`, seeded posts/hub items/DMs/reports, `adminData()` random numbers, demo-login buttons, sample applications on the landing page (default the checkbox to unchecked or remove it).

## Rendering and events (so you don't fight the code)

- Views write HTML strings into `#main`; `render()` in `js/app.js` dispatches by route. All user text goes through `esc()`.
- Events are delegated: elements use `data-action`, `data-nav`, `data-change`, `data-input`, `data-form`; modules register handlers in `ACTIONS`, `CHANGES`, `INPUTS`, `FORMS`.
- Forms submit through `submitForm()`, not native submission, so the app works inside sandboxed previews. Keep this.
- All `js/*.js` files share one global scope. Run `sh tools/check_dupes.sh` before committing.

## Commands

```bash
python3 -m http.server 5173            # run locally, open http://localhost:5173
sh tools/check_dupes.sh                # no duplicate global names
python3 tools/build_preview.py         # single-file preview dist/scholarsgram-v6.html (not deployed)
python3 tools/gen_legal.py             # regenerate js/legal.js from docs/legal (bump LEGAL_VERSION in js/core.js)
npx playwright test tests/smoke.spec.js
```
