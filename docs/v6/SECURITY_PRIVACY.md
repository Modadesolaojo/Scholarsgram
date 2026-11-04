# ScholarsGram v6 — Security and privacy

## 1. Threat model in one paragraph

People share sensitive things in Cohorts and DMs (rejections, finances, where they're applying). The main harms are: someone working out who a pseudonym is, scammers selling "guaranteed admission", harassment, and an admin or a bug exposing private tracker data. Every rule below exists to prevent one of these.

## 2a. Age and consent

- Accounts, Hub submissions, Cohorts and DMs: 18+ self-declaration with timestamp, enforced server-side (`adult_confirmed_at is not null`).
- Consent to Terms and Privacy recorded with version and timestamp; never pre-ticked or bundled with other options (NDPA 2023 requires freely given, specific, informed, unambiguous consent).
- If an under-18 account is reported or discovered, close it and delete its data.
- Only the plain data page and guidelines are published. Don't publish the Terms/Privacy drafts until reviewed.
- Check whether ScholarsGram must register with the Nigeria Data Protection Commission as a data controller or processor of major importance, and have the legal texts reviewed before launch.

## 2. Identity and anonymity

- The browser never receives another person's `user_id`, `author_id`, email, real name or school. Use `public_id` (random UUID) + `alias` + `is_me`.
- Anonymous posts return no identifier at all, so they can't be profiled, messaged or correlated.
- Counts between 1 and 4 display as `<5`.
- Stage moves in Cohort pulse show only alias + stage, never timing precise enough to match a real event (round to minutes, delay is acceptable).
- Hub stories publish under the pseudonym or "ScholarsGram member".
- **PR 0 (must ship first):** the current `community_feed` and reply RPCs return internal `author_id`. Replace with `public_id` and add a test that fails if any community response contains `user_id`, `author_id` or `email`.

## 3. Authentication and authorization

- Supabase Auth with email verification. Password rule: 8+ chars with a letter and a number.
- Guest Tracker never requires auth. Shared writes (Hub submit, Cohorts post/reply, DMs) require: signed in, verified email, eligibility confirmed. Checked server-side.
- Admin role lives in `profiles.role`, changeable only by the service role (trigger in the draft SQL). `/admin` is unlinked, but obscurity is not security: every admin RPC calls `is_admin()`.
- All user tables have RLS enabled. DMs and moderation writes go through `security definer` RPCs with explicit checks.

## 4. Direct messages

- Members-only read access via RLS. No direct inserts; `dm_send` enforces blocks, `dm_pref`, request limit, rate limits and length.
- Edit window 15 minutes; unsend clears the body server-side.
- Contact sharing between members is allowed. The client shows a one-time, dismissible "Sharing an email address with X?" check per conversation (user can turn it off). Contact details in **public** posts are against the guidelines and can be removed by moderators. Server sets a scam flag on keywords.
- Reports copy only the reported messages into `reports.snapshot`. Moderators never browse conversations.
- Never use DM content for analytics or model training.

## 5. Hub

- Pending, rejected and draft submissions are private to the owner and admins.
- Submitter identity shown to reviewers as `Member #NNNN · verified`.
- Opportunities need an official source or application link; reviewers check it. Detail pages remind users never to pay for "guaranteed" places.
- Links render with `rel="noopener noreferrer"` and only `http(s)` schemes are accepted.

## 6. Tracker and documents

- Guest data stays in localStorage. Cloud copy only after the user reviews and merges.
- Documents stay in IndexedDB; never uploaded, never in backups, never visible to admins.
- Admin ApplyTracker views are aggregates. The "What people track" view shows opportunity names (the opportunity, not the person) with counts; groups under 5 show only "<5" so a single person's tracker can't be inferred. Only cloud copies (merged by the user) are counted; guest data never leaves the device.
- Shared Sankey posts contain only category and stage pairs.

## 7. Rendering safety

- Every user string goes through `esc()` before insertion. The only markup converted is `**bold**` and plain URLs (`fmt()`).
- No `eval`, no inline event handlers in user content, no third-party scripts.
- Add a Content Security Policy in production, e.g. `default-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'` (inline styles are used by the prototype; move them to classes if you want to drop `'unsafe-inline'`).

## 8. Moderation

- Actions: dismiss, remove content, suspend pseudonym (default 7 days). Every action written to `moderation_audit` with actor, target, reason and time.
- Suspended pseudonyms can't post, reply or message; their content is hidden while suspended.

## 9. Rate limits (server)

Posts 10/hour · replies 60/hour · messages 20/minute · new DM requests 10/day · Hub submissions 5/day · alias changes 3/day · auth attempts per Supabase defaults.

## 10. Data rights

- Export: tracker JSON/CSV already exists; add "Download my Cohorts data" later.
- Delete account: delete auth user → cascades; posts become "Deleted member" or are removed per policy.

## 11. v6 additions

- **Pseudonyms are display names for comfort, not strict anonymity.** Members may share names, photos and contacts by choice. The app still never exposes account emails or user IDs automatically.
- **Photos:** re-encoded in the browser (256×256 avatars, 800×800 story photos) which drops EXIF/GPS; server re-checks MIME type and size; avatars public, story photos only after publishing; moderators can remove avatars; 5 avatar changes/day.
- **Pseudonym rules** enforced server-side (format, uniqueness, reserved words, profanity, 30-day rule, 90-day reservation). History is public on purpose so people can follow who they talk to.
- **List import** runs entirely in the browser. SheetJS and pdf.js are loaded from pinned versions on `cdn.sheetjs.com` and `cdn.jsdelivr.net` only when needed. Production should self-host them under `/vendor` (preferred) or add those hosts to `script-src` and `worker-src` with Subresource Integrity hashes.
- **List and Sankey sharing** sends only the columns the user picks (deadlines and notes are off by default).
- **Library:** only redacted text is stored, never the uploaded file. Client highlights likely PII; reviewers redact further; contributor must tick "I removed my private information"; two separate, withdrawable permissions; withdrawing (b) clears the training consent timestamp so the document leaves `review_corpus`. Readers must be signed in, 18+, in the beta, and the flag must be on. Owner IDs never reach readers. Don't use Library text for anything except the Library and (with consent b) the review model.
- **Beta consent** is separate and never pre-ticked; date stored.
- **Donations:** secret keys server-only, webhook signatures verified, writes only from server functions (see `docs/payments/PAYMENTS.md`).
- **Feedback "Data request"** items are highlighted for admins with a 30-day response reminder.
