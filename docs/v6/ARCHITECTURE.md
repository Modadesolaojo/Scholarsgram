# ScholarsGram v6 — Architecture

## 1. Prototype structure (the repo root)

Vanilla HTML, CSS and JavaScript. Classic `<script>` tags that share one global scope, loaded in the order listed in `index.html` (core → mascot → tracker → pipeline → analytics → documents → hub → cohorts → account → admin → legal → support → sankeyshare → listtools → profile → stories → beta → landing → app):

| File | Responsibility |
|---|---|
| `js/core.js` | Utilities, icons, config, pseudonym and 3D dice, state load/persist, router, toast/modal/confirm, shell (header, left nav, right rail, bottom bar), action/form registries |
| `js/tracker.js` | Categories, statuses, sample data, list/board, filters, detail page, app form, import, CSV, backup/restore, drag and drop |
| `js/pipeline.js` | Templates, task model, progress, Recommended Next Action, pipeline UI, task editor |
| `js/analytics.js` | Metrics, Sankey SVG, bar lists, analytics page |
| `js/documents.js` | IndexedDB store, documents page, per-application documents |
| `js/hub.js` | Hub items, submissions, browse, detail, submit/preview/drafts, My submissions, publish |
| `js/cohorts.js` | Cohorts data, ranking, feed, rooms, journey, posts, comments, DMs, onboarding, reports, simulations |
| `js/account.js` | Welcome, auth modal, account panel, cloud merge, demo login |
| `js/admin.js` | Admin tabs, aggregates, Hub review, moderation, audit |
| `js/mascot.js` | (v6) Mascot SVG, splash, `loaderHTML()` |
| `js/listtools.js` | (v6) List import (CSV/Excel/PDF/TXT/paste), selection mode, CSV/image export, List posts |
| `js/profile.js` | (v6) Image cropper, profile photos, pseudonym rules and history |
| `js/stories.js` | (v6) Success story cards, motion, detail, prompts, featuring |
| `js/beta.js` | (v6) Beta programme, Library, text extraction, PII highlighting |
| `js/legal.js`, `js/support.js`, `js/sankeyshare.js` | Generated policy viewer; Support the vision; Sankey image/share |
| `js/landing.js` | First-visit landing page: liquid chrome physics, bouncy type, mascot wave, featured stories strip, name step |
| `js/app.js` | `render()` dispatcher, delegated events, boot |

Patterns:

- **Rendering**: each view writes an HTML string into `#main`. `renderShell()` refreshes header, nav and rails. Text is always passed through `esc()`; only `**bold**` and links are converted (`fmt()`).
- **Events**: one delegated listener per event type. Elements declare intent with `data-action`, `data-nav`, `data-open`, `data-change`, `data-input`, `data-form`; modules register handlers in `ACTIONS`, `CHANGES`, `INPUTS`, `FORMS`.
- **State**: one object `S` persisted to `localStorage['scholarsgram_v6']` (v5 data migrates once; `v6Defaults()` fills new fields). Documents are in IndexedDB `scholarsgram-docs`.
- **Data layer seams**: `trApi`, `api` (cohorts), `dm`, `docs`, `publishSub`, `signInAs`. These are the functions to replace with Supabase calls.
- **Simulation**: `simReply`, `simPeer`, `simRequest`, `cohortTick`, `adminData`, seeded items. Gated by `CONFIG.demo`. Delete in production.

## 2. Adoption note

This code **is** the app. The table below is kept for history: it shows which old files v5 replaces. Old frontend modules are deleted in PR 1; `js/backend.js`, migrations and server functions are reused by the data-layer seams.

## 2b. Old-to-new file map

Per the Codex inspection of `Modadesolaojo/Applyflow` (vanilla JS, `styles.css`, `js/app.js`, `js/backend.js`, Supabase, Vercel and Netlify adapters):

| Prototype | Existing repo target |
|---|---|
| `css/styles.css` tokens | Merge into `styles.css` tokens. Keep existing token names where they exist; add missing roles (`--sun`, `--violet`, `--mint`, `--rose`, `--gold`, `--sky`, `--slate` and `-soft` tints). |
| `core.js` shell + router | Existing three-pillar shell in `index.html` + `js/app.js`. Keep current routing; add the sub-routes listed in `PRODUCT_SPEC.md`. |
| `tracker.js`, `pipeline.js`, `analytics.js`, `documents.js` | Existing ApplyTracker modules. Diff behaviour against the spec; port only what's missing or different (status list, next-action card, Sankey, board DnD, data tools). |
| `hub.js` | `js/contributions-ui.js` + `netlify/functions/hub-submissions.js` (+ Vercel adapter). Add Success story type, cohort link, preview step, resubmit. |
| `cohorts.js` | Replace `js/community-posts-ui.js` with `js/cohorts-ui.js`; calls go through `js/backend.js`. |
| `account.js` | Existing account modal. Keep Supabase Auth; port panel layout, eligibility, merge flow copy. |
| `admin.js` | Existing `/admin` page; this is the Cohorts-aware "Admin Insights v2" that replaces parked PR #24. |

## 3. Production data flow

```
Browser (vanilla JS)
  ├─ Guest: localStorage (tracker), IndexedDB (documents)
  └─ Signed in: Supabase JS client (anon key, user JWT)
        ├─ RLS-protected tables and views for own data
        ├─ RPCs (security definer) for community, Hub, DMs → return public_id only
        ├─ Realtime channels: posts, comments, reactions, DMs, typing (presence), hub items
        └─ Server functions (Vercel/Netlify): alias suggest, admin actions, moderation, hub review
```

Rules:

- The browser never queries community tables directly in a way that returns `user_id`. Use views/RPCs that project safe columns.
- Admin endpoints verify the role server-side from the JWT, not from a client flag.
- One deploy target is live (confirm Vercel vs Netlify). Keep both adapters calling the same shared handler code.

## 4. Sandboxed previews

Some preview hosts render the page in an iframe without `allow-forms`, which silently blocks native form submission, and `srcdoc` iframes resolve `#/` links against the parent URL. The prototype therefore submits forms through `submitForm(form)` (click on a submit button or Enter in a field) and routes every `a[href^="#/"]` through `nav()`. Keep this pattern, or use real buttons, if the production app can be embedded.

## 5. Classic scripts caveat

All `js/*.js` files share one global scope. Two files declaring the same top-level `function`, `const` or `let` will silently override or crash. `check_dupes.sh` guards against it. If the production app moves to ES modules, this caveat disappears.

## 6. Performance budget

- No framework, no web fonts, no images (mascot is inline SVG). Bundle ~535 KB unminified (~110 KB gzipped). SheetJS (~200 KB) and pdf.js (~350 KB + worker) load only when a user imports an Excel or PDF file.
- First render under 1s on mid-range Android over 4G.
- Feed items use `content-visibility:auto`. Glass blur is limited to fixed chrome.
- Charts are inline SVG, generated on render.
