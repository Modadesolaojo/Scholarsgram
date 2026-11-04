# PR 2: Hybrid landing and session routing

## Base and review order

The owner authorized stacking this PR on PR 1 while PR 1 remains unmerged. Baseline: codex/pr1-remove-production-demo-data at 4f0b7c3fa9ce20115223c1f65483881e4cbcf7ad. Merge/review PR 1 first, then retarget this PR to main if GitHub does not retarget it automatically. This PR adds no demo data or production authentication.

## Routing policy

| Entry / state | Behavior |
| --- | --- |
| Signed-out /, # or #/ | Public landing, regardless of S.started |
| Returning guest with local applications | Existing CTAs say **Continue tracking**; valid consent opens the existing Tracker immediately |
| New guest or returning guest without applications | Existing **Get started** label; current consent is reused, otherwise existing name/consent step |
| Direct #/tracker or Tracker subroute | Guest access; current consent opens the requested route; missing/stale consent uses the existing step, then preserves the requested hash |
| Direct #/hub | Public Hub without a landing/onboarding interception |
| Direct #/cohorts, messages, admin | PR 1 access gates remain in effect |
| Verified authenticated root (future) | Render Tracker/dashboard directly after the Auth adapter confirms the user |
| Confirmed real sign-out (future) | Clear the adapter's authenticated state, then returnToPublicLanding(); local workspace remains intact |

S.started is only local onboarding history. It is never used as evidence of authentication. Consent validity requires the current LEGAL_VERSION and a valid recorded timestamp; no arbitrary time-based expiry was introduced. No fresh checkbox is shown for a valid consent record, and its timestamp is retained. Missing or older-version consent requires a new unticked acknowledgement.

## Source changes

- **js/core.js:** small routing/consent selectors; an explicitly disconnected SESSION_ROUTING adapter; returnToPublicLanding() clears transient modal/menu state and replaces the current URL with the public root. Page title follows the current route rather than S.started.
- **js/app.js:** root/consent routing controls the existing landing overlay. The hidden Tracker renderer does not run on a public landing entry, so a visit to / cannot prepare or mutate local application pipelines. Direct public/shared routes retain their permissions. Repeated renders do not mount duplicate landings. Modal dismissal no longer depends on local onboarding history.
- **js/landing.js:** existing CTA labels switch to Continue tracking only when local applications exist. Current consent skips onboarding. Onboarding retains the saved name and all records. Workspace navigation occurs immediately; a cancelled exit timer cannot redirect a later Back action.
- **js/account.js:** the legacy welcome/sign-in entry no longer resets applications. Landing sign-in uses the existing higher overlay layer so the unchanged account modal is usable above the persistent landing. Real sign-out remains unavailable until an adapter exists; its future completion uses the root-routing helper.

No framework, runtime dependency, CSS, HTML entry point, script-order, backend, schema, storage migration or storage-key changes. Existing PR 1 demo guards and data preservation are retained.

## Minimal UI differences

The only landing copy change is **Get started → Continue tracking** on the same three CTAs for a guest with saved applications. New visitors keep the original copy, layout, branding and animations. Valid consent removes the need to show the onboarding step again. Returning signed-out root visitors now see the approved landing rather than being automatically placed in the Tracker. Account modal layering is corrected with the existing scrim-legal stacking class; no style rule is changed.

## Preservation

Applications, task status/completion, notes, IDs, guest drafts and IndexedDB files are not cleared, reset or replaced. Continue and sign-out route cleanup do not migrate data. No localStorage.clear/removeItem, indexedDB.deleteDatabase or replacement application-array assignment is introduced. PR 1's existing persistence/migration behavior remains unchanged.

## Verification

- Full Playwright suite: **34 passed, 1 skipped**: 19 routing tests, 7 production-demo safety tests and 8 existing explicit-development smoke tests.
- One test is explicitly skipped for future real Supabase login/sign-out. No production session or demo account is fabricated to satisfy it.
- New coverage at **1320px and 390px**: first visit, returning guests with/without applications, signed-out root, direct Tracker/Hub/Cohorts routes, current/missing/stale consent, refresh, Back/Forward, one overlay only, no redirect loop, sign-out route callback, original document Blob bytes and saved drafts/tasks.
- A normal-motion test presses Back during the landing exit animation and verifies cancellation of stale work. Other captures/tests use reduced motion for stability.
- Account modal interaction and legacy welcome/sign-in paths are tested without a fake login.
- All 20 classic scripts parse with no duplicate globals. Static frontend build passes.
- [48 before/after screenshots](SCREENSHOTS.md): six states × 1320px/390px × light/dark × before/after. Baseline is PR 1. All captures reported no page errors. Reduced-motion liquid positions can differ because the existing animation initialization is random.

Tests load the exact source through Playwright route interception under a production-like origin. They do not contact Supabase or the public production database.

## Future Supabase Auth integration requirements

1. Initialize the real Auth client before the initial routing decision, validate the current user, and handle loading/error/signed-out states explicitly. SESSION_ROUTING.isAuthenticated must read verified in-memory Auth state, never S.started, S.account, a demo role or an unvalidated storage object.
2. After verified Auth resolution, rerender. An authenticated root renders the existing Tracker directly; it does not need a redirect to another hash.
3. Set SESSION_ROUTING.signOut to a real awaited Auth operation. It must reject on errors and resolve only after authenticated state has been cleared. The account action then calls returnToPublicLanding(). SIGNED_OUT events from other tabs must use the same routing cleanup; they must not delete guest records.
4. Keep shared-feature authorization, verified email, age/eligibility and server consent enforcement separate from this presentation-layer routing callback. PR 1 service gates must only be replaced as their actual backend implementations land.
5. Add real isolated Auth integration coverage before enabling login: authenticated root refresh; expired/revoked sessions; successful and failed sign-out; cross-tab SIGNED_OUT; and local-data preservation. The placeholder skipped test names this outstanding requirement.

Reference: [Supabase getUser](https://supabase.com/docs/reference/javascript/auth-getuser) documents server-validated user retrieval; [Auth state changes](https://supabase.com/docs/reference/javascript/auth-onauthstatechange) documents SIGNED_OUT events. No Supabase client is added by this PR.

No merge, production release, database write or user-data deletion is performed.
