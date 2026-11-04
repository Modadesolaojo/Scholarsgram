# PR 1: Remove production demo activity

## Scope and baseline

Audited every tracked frontend script, the HTML entry point, styles, tools, tests, documentation, draft SQL, brand assets, and the tracked app archive entry at main commit f4b7ae8a5ef48a480e949ad6d24704b30332f304. All 56 non-archive source/asset files available locally matched GitHub blob hashes before editing. The archived ZIP is excluded from the deployment output, along with docs, tests, tooling, and SQL; its contents are not used by the app. No database operations were performed.

The approved HTML structure, classic script order, CSS, icons, layout, mascot, liquid animation, motion and navigation are retained. CSS and index.html are byte-identical to the baseline. This PR implements no backend.

## Inventory and disposition

| Source | Fabricated behavior found | Change |
| --- | --- | --- |
| js/core.js: CONFIG | demo true unconditionally | Immutable demo property; false by default; explicit ?demo=1 accepted only on exact loopback hosts localhost, 127.0.0.1 and [::1]. Missing build/runtime config is safe. |
| js/core.js: freshState | Always seeded Hub items/submissions, reports, cohorts, posts and DMs | Every seed function returns empty structures outside explicit development demo mode. |
| js/core.js: v6Defaults | Injected photos, alias history, Library documents, featured story IDs, extra stories and story patches on every migration/load | No production fixture injection or patches. Featured defaults empty. Unsupported shared state is projected empty for production. |
| js/core.js: loadState/persist | Trusted fake stored account and legacy shared records as live state | Production quarantines shared fields in memory, retaining originals when writing local state. Fake stored roles cannot authenticate. v5 migration retained; demo mode uses a separate localStorage key and never migrates production storage. |
| js/core.js: signedIn/isAdmin/canWriteShared | Client account object granted access | Local objects are not production authentication. Shared writes return unavailable. |
| js/tracker.js: seedApps | Nine named applications, relative dates, random timestamps, pre-completed generated tasks | Guarded; production returns an empty list. Local Tracker mutations, templates and user data retained. |
| js/account.js: welcome | Checked sample checkbox and assignment replacing all applications | Sample opt-in visible only in explicit demo mode and unchecked. Welcome never resets existing applications. |
| js/account.js: signInAs and auth forms/actions | Any password accepted, fake member/admin sign-in, simulated verification/reset/resend, merge flags, demo reset deleting storage | signInAs refuses production; all service actions/forms guarded. Auth submits disabled with availability notice. Demo login/reset buttons absent. No simulated email or cloud success. |
| js/landing.js | Sample checkbox checked; start/skip/sign-in replaced applications; fake 72% progress, 5-day deadline, live clinic, 142 joined and peer quotation | No production sample option; no reset of applications. Same preview-card structures show neutral placeholders/opening-soon text. |
| js/hub.js: seedHubItems/seedHubSubs | Published opportunities, live events, stories, announcements, queue items and reviewer notes | Production seeds empty; existing browse/detail empty states used. Fake legacy publications not displayed. Real guest drafts remain editable locally. |
| js/hub.js: publishSub/saveHubDraft/shared actions | Local fake publication, submission and withdrawal success | Publishing guarded; non-draft status transitions rejected; submission/withdrawal actions unavailable. Guest save-draft remains explicitly local. |
| js/cohorts.js: seedCohorts | Eight rooms with fabricated member distributions, ten posts, reactions, comments and proven outcomes | Empty production cohort/feed state; all direct cohort/post/room paths use the existing guest gate plus availability notice. |
| js/cohorts.js: seedDM | Four conversations, fake requests, messages, timestamps, receipts and reactions | Empty production DM state, including legacy stored conversation URLs. |
| js/cohorts.js: api/dm/getPublicProfile | Local-only posts, comments, profiles, joins, moderation and delivery success; synthetic acceptsDMs/stage inference | Shared registry handlers unavailable and direct api/DM mutation calls reject. Synthetic public-profile API unavailable. |
| js/cohorts.js: simReply/simPeer/simRequest/cohortTick | Timed replies, typing, delivery/seen receipts, request acceptance, incoming posts, notifications, stage movement and reaction increments | Each function returns immediately outside demo; no production simulation interval. |
| js/admin.js: seedReports/adminData/trackingData/seedRow | Fake moderation reports; seeded random signups/users/applications/DM totals; synthetic popular opportunities/status counts/trends | Seeds empty, metrics null and aggregate list empty in production. Admin routes remain restricted; admin mutations/exports guarded. |
| js/profile.js: seedPhotos/seedAliasHistory/profile actions | Fabricated member photos/history and local-only shared profile success | Seeds empty; account photo/alias service actions unavailable. Story-draft image cropping remains local. |
| js/stories.js: seedStoriesV6/STORY_PATCH/featured | Fabricated testimonials, tips and successful outcomes, featured landing rail | No production stories/patches; existing empty Stories tab and absent empty featured rail. Featuring guarded. |
| js/beta.js: seedLibrary/beta/Library actions | Five fabricated winning documents/outcomes/consents and local-only beta/contribution/moderation success | Library empty; existing gate retained; shared actions unavailable. No fake permissions or success. |
| js/support.js: feedback | Local array insert acknowledged as “Feedback sent”; progress falsely implied receipt | Production feedback disabled with notice; handler cannot acknowledge success. Actual local Tracker usage and invite sharing remain. Donation button was already disabled without a real Paystack URL. |
| js/sankeyshare.js, js/listtools.js | Local post/DM sharing could imply public delivery | Shared actions/forms guarded; local parsing/import, undo, selection, exports and chart downloads retained. |
| js/app.js | Unconditional cohort simulation timer; delegated actions could reach hidden functionality | Timer demo-only; registry and data-layer guards run before boot and cover hidden actions as well as direct routes. |
| tests/smoke.spec.js | Tests implicitly required production demo/sample data | Explicit loopback ?demo=1, isolated key, explicit sample opt-in; fixed the pasted-list newline fixture. |
| scholarsgram-v6.2-app.zip, docs, SQL drafts, tests/tools | Downloadable archived prototype could bypass the corrected entry point if the repository root were published | Static build allowlists only index.html, css, js and runtime mascot assets into dist/site. Vercel serves that directory; no ZIP, docs, draft SQL, tools, tests or screenshots in deployment. |
| js/cheer.js, landing physics, utilities, pipeline/analytics/documents | Random IDs, alias suggestions, dice/confetti/physics, task templates and user-derived charts | Audited and retained: these generate identifiers, animation or user work, not fabricated activity. Documents code unchanged. SQL feature-flag insert is configuration, not fake activity. |

## Preservation contract

- No localStorage.clear(), removeItem(), IndexedDB deletion or automatic Tracker reset was added.
- Applications, notes, status, pipelines, completed tasks, dates, IDs, import history, preferences and local documents are retained.
- Legacy shared records are hidden without deleting their stored contents. Real guest Hub drafts remain available and retain local saving/deletion behavior.
- Existing Tracker records have no reliable marker distinguishing old samples from user-entered or edited records. We deliberately do not guess based on a title, organization or cohort ID: all existing Tracker records are preserved. A new visitor gets no samples. This avoids deleting a real application with a sample-like title.
- Explicit demo mode stores its state under scholarsgram_v6_dev_demo; normal production continues using scholarsgram_v6, with the existing scholarsgram_v5 fallback.

## Intentional visibility/content differences

1. Remove sample controls and demo-account/reset controls from production.
2. Keep the three landing preview-card containers and positions; replace invented applications, activity, counts and quotations with neutral placeholders. The empty progress bar has zero fill.
3. Empty Hub/Stories use existing empty states; the featured-story strip is absent when there are no real stories.
4. Account forms and feedback keep their existing components with disabled submit buttons and a brief availability notice.
5. Cohorts, direct messages and notifications use the existing guest gate plus availability text; Admin remains restricted. Legacy fake sessions no longer reveal member/admin screens.
6. Local guest drafts, Tracker, import/export, backups, documents and animations remain usable. No restyling or structural frontend migration.

Bug fixes: onboarding Start/Skip, legacy welcome and “I have an account” no longer replace existing application arrays. The smoke-test pasted-list fixture now contains a real newline.

## Tests and evidence

- Full suite: **15 passed** (7 production regressions + 8 existing demo smoke tests), Chromium 156 / Playwright 1.64.1 on Windows, Node 24.22.1.
- Production regressions cover absent configuration; immutable flag; attempted demo opt-ins on production/preview/custom hosts; empty seed outputs; disabled fake authentication/email/reset/feedback; 28 direct hash routes; legacy fake-session/DM suppression; user-created local applications and completed tasks across reload; exact stored legacy community retention; exact IndexedDB Blob contents; v5 migration; all onboarding entry points; shared mutation rejection; no simulation timers; explicit isolated development fixtures.
- Browser route interception serves the exact repository files under production-like URLs. This is local browser verification, not a claim that the public deployment has been updated. No live services are contacted by tests.
- All 20 classic scripts parse in shared scope; **no duplicate top-level names**. Windows has no sh command, so tools/check_scripts.cjs performs the equivalent duplicate scan plus individual and combined JavaScript compilation. The original sh tools/check_dupes.sh is also included in Linux CI.
- Static build passes and outputs the frontend only. CI runs npm ci, Chromium installation, script checks, the original shell duplicate check, static build and all tests.
- 96 before/after JPEG screenshots: 12 screens × 2 widths (1320/390) × 2 themes × before/after. Captured against baseline main and PR sources using the same browser settings; reduced motion keeps captures stable. See [screenshot index](SCREENSHOTS.md). No page errors occurred during captures.

## Features still requiring Supabase

- Real sign-up/sign-in/sign-out, password reset/email verification, sessions, eligibility, age and consent enforcement.
- Account cloud Tracker sync, merge acknowledgements and cross-device data.
- Hub publication/read APIs, submission/withdrawal, review queue and moderation.
- Cohort discovery, membership, journey sync, posts/comments/reactions, reports, notifications and Realtime.
- DMs, requests, delivery/read receipts, preferences, blocking and server authorization.
- Public profiles, alias availability/change/history and avatar storage/moderation.
- Real success stories, story-photo publication and admin featuring.
- Beta consent, feature flags, Library documents/permissions/review and corpus export.
- Feedback delivery and administrative feedback processing.
- Real admin role enforcement, aggregate metrics, moderation and exports.

Local Tracker and IndexedDB Documents do not require Supabase. Paystack donations additionally need the owner's real Payment Page URL; no payment provisioning is included here.

## Deployment context and release boundary

Vercel project scholarsgram is linked to Modadesolaojo/Scholarsgram in team PALEO. The existing latest production deployment was READY during inspection. This PR changes source only; no production release, database change, user-data deletion or merge was performed. Deploy the PR through the normal review/merge process. The production/demo policy is encoded in source and does not depend on Vercel environment variables.
