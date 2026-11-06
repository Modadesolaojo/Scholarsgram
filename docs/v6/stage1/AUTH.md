# Stage 1: Supabase Auth

## Scope

Stage 1 only. The existing account forms now call Supabase Auth, load only the signed-in user's profile, and confirm eligibility through the existing RPC. Tracker applications/tasks, guest drafts and IndexedDB documents stay local. No SQL was run, no migrations were edited or added, and no Stage 2 sync was implemented.

## What changed

- Vendored supabase-js **2.119.0** (UMD), license included; SHA-256 A867EDBCFB029370AEEC7223DD6180B560B621FBE3BC64C6584FB0369D1B7BCE.
- The static build reads only **SUPABASE_URL** and **SUPABASE_PUBLISHABLE_KEY**, then writes **dist/site/config.js**. The generated file is ignored and never committed. Either missing/invalid input produces an empty public configuration and a working guest app with disabled Auth controls.
- js/supabase.js passes the publishable key as createClient's second argument. The SDK owns session persistence and refresh. The adapter uses PKCE, explicitly exchanges the callback code once with automatic URL detection disabled, then removes the code with replaceState. getSession plus onAuthStateChange drive routing; getUser validates the user before accepting the session.
- Login, signup with display_name and consent_version metadata, verification resend, forgot-password requests, PASSWORD_RECOVERY, updateUser and sign-out use real SDK calls. Wrong-password/account-not-found failures use one generic message. Forgot-password requests always reach the same existing sent screen, including provider errors.
- Profile reads project only display name, role and consent/eligibility fields and filter to the authenticated user's own ID. Profile responses omit identity columns. Only display_name is updated directly. Eligibility uses confirm_eligibility with p_adult=true and p_guidelines=true, then reloads the server-stamped profile.
- S.account is an in-memory projection of the own-profile row, never session authority. The own Auth email is used only in the private account view. The temporary post-signup verification prompt is not a session or a persisted account.
- Missing config keeps the existing unavailable state. A valid config enables only the implemented account seams; shared-feature, admin, cloud-merge and simulation guards remain.
- The legacy development demo remains available only under the existing exact-loopback opt-in. Deployed hosts remain fail-closed. No production sample data or fake login is enabled.

## Preservation and UI

No CSS, icons, account copy, field order, form structure or layout is changed. index.html adds only config, the pinned SDK and adapter script tags; the existing script order is preserved. Existing notices and button availability follow actual connection/session state.

Signing out clears the SDK Auth session and in-memory profile projection, then returns to the public landing. It never clears or replaces local applications, completed tasks, notes, drafts or document blobs. Login/signup never upload or reassign guest records. Cloud counts remain zero in production because no cloud copy exists in Stage 1.

Bug fixes:
- Auth notifications are processed outside the SDK callback to avoid re-entrant SDK calls.
- Sign-out notification ordering cannot close the final login screen after password recovery.
- Reset and profile-save actions fail closed without the appropriate verified session/recovery state.
- Tracker-name edits save through the own-profile display-name seam when authenticated, instead of changing the profile mirror locally.
- An unavailable own-profile row cannot crash the authenticated shell or fabricate a profile.
- Enabling Auth no longer reassigns local guest Hub drafts to a nonexistent prototype account ID.

## Recovery callback fix

Forgot-password requests explicitly use `location.origin + "/#/auth/recovery"`; they never rely on the Site URL fallback. The authorization code returns in the URL query, outside the hash router. PASSWORD_RECOVERY selects the unchanged reset form and recovery hash. A sessionStorage UI cue tied to the own SDK user survives reload; it never authenticates anyone, and is used only after getSession/getUser verification on the recovery route. It is cleared on sign-out, invalid session or successful reset. Expired codes are removed and cannot enable updates. Signup confirmation codes still exchange normally.

Recovery screenshots cover forgot/sent/reset at both widths; all six before/after JPEG pairs are byte-identical.

## Verification

- **52 passed, 1 skipped** in Playwright: the previous 34 regressions, eleven mocked Auth tests, two vendored-SDK HTTP-contract tests, four recovery regressions and a build-input/config-generation test.
- The opt-in real test is skipped locally because TEST_SUPABASE_URL, TEST_SUPABASE_PUBLISHABLE_KEY and TEST_SUPABASE_EMAIL were not supplied. No actual email verification or recovery round trip is claimed.
- The real smoke test requests signup, resend and recovery from the designated test Auth service. It uses an unused throwaway email and an ephemeral generated password; it performs no SQL. Completing email links and the full real login/recovery round trip still require the owner's test inbox/manual checks below.
- Mocked UI coverage: signup consent and metadata; verification prompt/resend; login and identical generic failures; SDK session refresh; expired/unvalidated cache rejection; PASSWORD_RECOVERY and password update; eligibility RPC; own profile name save; failed/cross-tab sign-out; local tasks/drafts/document-byte preservation; missing/partial config; blocked reset without recovery. No Tracker table request is allowed by the mock.
- Generated-config tests verify exactly the two allowed build inputs, missing-input behavior and safe string generation.
- 21 app scripts parse with no duplicate globals; vendored SDK syntax and the static build pass.
- [Screenshots](SCREENSHOTS.md): 72 paired before/after design-fixture captures at 1320px/390px in light/dark, plus eight enabled mock-Auth flow captures. Paired fixtures expose the original approved account templates, including states formerly unreachable while disconnected; they do not simulate a production login. Functional button-disabled states may differ according to verified access. Enabled captures show the unavailable notice absent because the fixture service is connected.
- The underlying account markup/style is retained. Random liquid-animation positions and time-based greetings can differ between captures.

## What is still not real

Cloud Tracker merge/sync; profiles/pseudonyms beyond own display name and eligibility; avatars; Cohorts/DMs/Realtime; Hub publication/review; Library/beta; feedback delivery; admin authorization/metrics/moderation. Those actions remain unavailable. The current admin UI is not enabled even for a profile with an admin role.

## Owner dashboard steps

Use the TEST project first. The supplied tables/migration are assumed present; this PR runs no SQL.

1. **Authentication → Sign In / Providers → Email:** enable Confirm email. Keep email/password sign-in enabled. Set password minimum to eight, including letters and numbers where the dashboard supports that policy.
2. **Authentication → URL Configuration:** Site URL = **https://scholarsgram.vercel.app**. Redirect URLs must include `https://scholarsgram.vercel.app/**`, `http://localhost:5173/**`, and `https://scholarsgram-*-paleo3.vercel.app/**` (the team's Scholarsgram preview pattern). For recovery, explicitly allow `https://scholarsgram.vercel.app/#/auth/recovery`, `http://localhost:5173/#/auth/recovery`, and `https://scholarsgram-*-paleo3.vercel.app/**` (including the recovery hash). Also allow the exact current preview recovery URL listed in the PR. Keep the root URLs for signup verification.
3. **Authentication → Emails / SMTP settings:** configure a reliable sender before public use; confirm delivery of verification and password-reset messages to the test inbox.
4. **Vercel → scholarsgram → Settings → Environment Variables:** set **SUPABASE_URL** and **SUPABASE_PUBLISHABLE_KEY** for the intended Preview environment, pointing at TEST. Redeploy the preview after changing them. Do not point a test preview at production data.
5. Confirm that the already-applied Stage 1 trigger/RPC creates an own profile and exposes confirm_eligibility. If either is missing, leave the preview unapproved and report the error; this agent has not attempted a schema change.
6. Owner-only checklist: review and run the supplied **supabase/tests/rls_checks.sql** instructions on the isolated test project when appropriate. The agent has not run the script.

## Manual real-Auth acceptance checklist

- Use a new throwaway account: signup with consent → receive verification email → follow link → login → confirm eligibility → refresh and remain signed in.
- Request password reset from the preview → receive email → follow link in the same browser/device that requested it → verify the URL stays on that preview at /#/auth/recovery with the code removed → reload and still see New password → choose matching new passwords → login with the new password. PKCE requires the original browser-held verifier; links opened elsewhere cannot exchange.
- Sign out → public landing. Continue as guest and confirm the original applications/tasks/drafts/documents still exist.
- Confirm cross-tab sign-out and generic wrong-password/unknown-email messages.
- Enable the opt-in endpoint smoke with TEST_SUPABASE_URL, TEST_SUPABASE_PUBLISHABLE_KEY and TEST_SUPABASE_EMAIL only for an unused throwaway test address. This smoke alone does not prove mailbox delivery or the complete email-link flow.

## Owner decisions (proposed defaults)

- **Eligibility withdrawal:** the existing RPC accepts positive confirmation only. Default: once confirmed, show the existing checked control disabled; do not write or invent a revocation timestamp. A withdrawal workflow requires a later approved API/product decision.
- **Existing accounts without a profile:** keep Auth valid, but profile/eligibility actions fail closed until the owner supplies the Stage 1 profile trigger/backfill. Do not fabricate profile rows in the browser.
- **Test email automation:** default to mocked full UI flows and an opt-in real endpoint smoke. Mailbox verification/recovery remains owner-confirmed until a dedicated throwaway inbox integration is provided.
- **Shared device:** retain all local Tracker and document data after sign-out. No automatic upload, deletion or reassignment.
- **Environment configuration:** only the current prompt's two public variable names are supported; older names in the foundation instructions are not used by this implementation.

## Rollback

Close/revert this one application PR or restore the preceding Vercel deployment. No database rollback is required because no schema/data changes were executed. Keep local browser data intact. If changing environment values, redeploy the chosen preview after restoring them.

References: [Supabase signup](https://supabase.com/docs/reference/javascript/auth-signup), [Auth state events](https://supabase.com/docs/reference/javascript/auth-onauthstatechange), [password recovery](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail).
