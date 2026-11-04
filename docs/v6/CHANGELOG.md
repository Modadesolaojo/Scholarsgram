# Changelog

## v6.2
- **Branding:** the "ScholarsGram" wordmark next to the mascot is visible at every screen size (it was hidden under 480 px).
- Browser tab titles per section ("Tracker · ScholarsGram", "Hub · ScholarsGram", "Cohorts · ScholarsGram", "Messages · ScholarsGram", "Admin · ScholarsGram"; landing "ScholarsGram · Every application, one calm place").
- Name step badge "Welcome to ScholarsGram"; account titles "Sign in to ScholarsGram" and "Create your ScholarsGram account"; Support sheet heading "Support ScholarsGram".
- The name is not added anywhere else; page headings are unchanged.


## v6.1
- **Mascot is the app mark:** "Scholar" hugging the S book replaces the old "S" tile in the header, landing page, welcome sheet, browser tab icon and the exported Sankey/list images (`logoMark()`, `drawLogoMark()` in `js/mascot.js`).
- **Tracker greeting:** Scholar waves and greets you by time of day and name, with your most useful next thing (deadlines this week, overdue items or next pipeline step). Tap Scholar for a tip; hide it for the day.
- **Celebrations:** a new "celebrate" mood (star eyes, book raised, confetti) pops up when an application moves to Interview, Waitlisted or Offer, and when a cohort outcome is "Got it". Tap to dismiss; reduced motion shows it without animation. The story prompt after an Offer now waits for the celebration to finish.
- **Support the vision copy:** "Built on limited resources" with the focus on helping scholars around the world (no "built by one person").

## v6
- **Import a list** (CSV, Excel, PDF, TXT, paste): column matching, review with date checks, duplicates and Hub matches, import into Planning with checklists, undo.
- **Select, export and share** part of the list: CSV, branded PNG images (15 rows each), share to a cohort as a List post with chosen columns.
- **Profile pictures** with an in-browser cropper (256×256 WebP); moderators can remove photos.
- **Pseudonyms:** type your own or roll the dice, live availability check, change once every 30 days, "Previously known as", 90-day reservation.
- **Success stories:** new fields (helped by, tip, photo, name mode, consent), prompts after an Offer or "Got it", admin featuring (max 6), glass cards with scroll motion in the Hub, a landing strip, cohort rails and a detail view.
- **Livelier Cohorts reactions** (spring, high five, compass spin, rolling counts) and breathing post buttons.
- **Mascot "Scholar"**: SVG with four moods, splash screen, reading loaders, mascot empty states, landing wave; concept renders in `brand/mascot/`.
- **Support the vision:** new copy; Paystack guide `docs/payments/PAYMENTS.md`; donations table draft.
- **Beta programme** with consent, Beta tags and feedback shortcuts, admin feature flags.
- **BETA Library** of winning documents with in-browser text extraction, PII highlighting and redaction, two separate permissions, admin review, and a consented `review_corpus` JSONL export.
- **Admin:** Feedback tab with statuses, filters, CSV and data-request highlighting; story featuring; Beta & Library tab.
- **Fixed:** Support the vision couldn't scroll on short screens (`.sv{overflow:hidden}`); the close button is now sticky.
- **Fixed:** "Select all" was unreachable on phones in the first v6 build (caught in testing).
- **Fixed:** the landing headline overflowed at 320 px.
- **Changed:** moderation renders any report type (posts, messages, Library documents) safely.
- **Changed:** storage key `scholarsgram_v6` (v5 data migrates automatically); docs moved to `docs/v6/`; copy no longer promises strict anonymity.

## v5.4
- Sankey: download as a branded PNG, share to a cohort as a Progress post (category and stage only).
- Admin: "What people track", every tracked opportunity with counts, status mix, growth, CSV, Add to Hub; top 5 on Overview. Small-group privacy applied.

## v5.3
- Only plain, no-lawyer-needed texts are shown: "Your data" and Community Guidelines. Terms/Privacy drafts moved to `docs/legal/drafts-not-for-publishing/`.
- Consent wording: "I've read how ScholarsGram handles my data".
- **Support the vision**: use it, share it, give feedback, then optional Paystack donations (off until a payment page link is set). Feedback visible in Admin.

## v5.2
- Agreements: Terms of Use, Privacy Policy and Community Guidelines (drafts in `docs/legal`), in-app legal viewer.
- Consent checkbox (not pre-ticked) before entering the app and on sign-up; consent version and date stored.
- Cohorts and Hub are 18+: separate age and guidelines confirmations.
- Contact sharing in DMs is now allowed. The old warning is a friendly, optional one-time check per conversation with a Profile switch.

## v5.1
- New first-visit landing page: liquid chrome blobs, bouncy type, glass preview cards, Get started → name step → app.
- Fixed: the welcome step couldn't be closed in sandboxed previews. Forms no longer rely on native submission (`submitForm()`), and in-app `#/` links route through JavaScript.
- Cohorts: guests in demo mode get **Try Cohorts now**, which signs in a demo member and opens onboarding.

## v5 — full app reference (this package)
- Three pillars restored: **Tracker, Hub, Cohorts**, plus Account and restricted Admin.
- New lively palette: cobalt, sunset, violet, mint, rose, gold, sky, slate on a warm neutral base; one accent per pillar; new gradient "S" mark.
- **Tracker**: list and board (drag and drop), filters, sort, summary tiles, detail page, import from Hub, CSV, JSON backup/restore (merge or replace), editable name, local Documents (IndexedDB).
- **Pipeline**: category templates, five task statuses, full task editor, progress ring and group bars, Recommended Next Action with reasons, Pipeline overview.
- **Analytics**: snapshot tiles, category → stage Sankey, status and category bars, deadline risk.
- **Hub**: browse with tabs and live banner, detail pages, Opportunity / Event / **Success story** submissions, preview, guest drafts, My submissions with reviewer notes and resubmit.
- **Cohorts + DMs** carried over from v4 and connected to Tracker (opt-in cohort join and stage sync) and Hub (pulse, room strip, submit with cohort).
- **Account**: guest-first welcome, login, sign-up, verification, reset, eligibility, cloud copy review and merge.
- **Admin Insights v2**: Overview, ApplyTracker, Hub review (approve → publish), Cohorts, Users, Moderation with audit log.
- Full documentation set, draft additive SQL, smoke test.

## v4 — deslopped Cohorts + DMs
- Removed visual noise: Threads-style list, no pill overload, strict colour roles, glass only on floating chrome, one type and spacing scale.

## v3 — DMs and brand colours
- Full DMs (requests, receipts, reactions, edit/unsend, privacy and scam guards), terracotta/crimson/ocean palette, glass styling.

## v2 — icons, dice, Hub link
- Emoji-free icon set, 3D dice pseudonym shuffle, Cohort pulse linked to Applications Hub, DM-ready architecture.

## v1 — Cohorts model
- Community rebuilt around opportunities and stages, jobs added, Step ahead ranking, Helped/Same here/Been there, Proven, cohort rooms.
