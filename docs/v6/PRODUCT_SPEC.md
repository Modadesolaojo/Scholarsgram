# ScholarsGram v6 — Product specification

Status: v6, implemented in the repo root. This document is the functional contract. v6 additions are in sections 11–21 at the end.

## 0. Navigation model

Three pillars in the header (desktop) and bottom bar (mobile): **Tracker · Hub · Cohorts**, plus **Messages** on the mobile bar. Each pillar has a left sub-navigation on desktop and swipeable tabs on mobile. The account button sits top right. `/admin` is not linked publicly.

| Route | Screen |
|---|---|
| `#/tracker` | Applications (list or board) |
| `#/tracker/app/:id` | Application detail + Pipeline |
| `#/tracker/pipeline` | Pipeline overview, ranked by next action |
| `#/tracker/analytics` | Analytics snapshot |
| `#/tracker/documents` | Local documents |
| `#/hub` | Browse published items |
| `#/hub/item/:id` | Item detail |
| `#/hub/submit[?edit=id][&cohort=id][&type=]` | Submit, preview, resubmit |
| `#/hub/mine` | My submissions |
| `#/cohorts` | For you feed |
| `#/cohorts/discover`, `/journey`, `/saved`, `/me` | Discover, My journey, Saved, Cohorts profile |
| `#/cohorts/c/:id`, `#/cohorts/post/:id` | Cohort room, post thread |
| `#/messages[/:conversationId]` | Direct messages |
| `#/notifications` | Notifications |
| `#/admin/:tab` | Admin (restricted) |

In the production app these can stay hash routes or move to real paths; keep the same names.

## 1. Landing, welcome and guest mode

- First visit shows a full-screen **landing page**: bouncy headline (per-letter spring drop, hover/tap "boing", a wave every 7 s), liquid chrome blobs (spring physics + SVG goo filter, wall bounce with jelly squash, pointer repel, click to scatter), floating glass preview cards for Tracker, Hub and Cohorts with pointer parallax, a three-tools section that springs in on scroll, and a closing call to action. `prefers-reduced-motion` freezes all of it.
- **Get started** turns the hero into a glass card: "What should we call you?" (optional), "Load sample applications" (on in demo, **off in production**), **Start tracking** or **Skip for now**. Enter submits. The landing then fades out into the app.
- **I have an account / Sign in** skips straight to the account modal.
- Copy: "Start as a guest; your tracker stays in this browser." and "No account needed · Guest data stays on this device."
- Guests can use everything in Tracker, browse the Hub, and save Hub drafts locally.

## 1a. Consent and age

- **General consent:** before entering the app (landing name step) and when creating an account, the user ticks "I've read how ScholarsGram handles my data" (links to the plain-words data page). The box is never pre-ticked and is separate from "Load sample applications". Without it, Start tracking / Skip / Create account show an error and don't proceed.
- **Published texts:** only `docs/legal/YOUR_DATA.md` (plain, factual) and `docs/legal/COMMUNITY_GUIDELINES.md`. Full Terms and Privacy drafts live in `docs/legal/drafts-not-for-publishing/` and must not appear in the app until a lawyer has reviewed them and the placeholders are filled.
- **Cohorts (18+):** onboarding step 1 requires two separate ticks: "I confirm I am 18 or older" and "I agree to the Community Guidelines and understand that what I choose to share with other members, including contact details, is my responsibility." Existing members without the confirmation get the same check before Cohorts loads.
- Hub submissions need the same 18+ and guidelines confirmation (the account "eligibility" toggle now reads "I'm 18 or older and agree to the Community Guidelines").
- Store `terms_version`, `privacy_version`, `consented_at`, `adult_confirmed_at`, `guidelines_accepted_at`. Bump `LEGAL_VERSION` when text changes and ask again.
- Policy pages: `#/legal/data`, `#/legal/guidelines`, opened in a viewer above any open dialog. Linked from the landing footer, consent boxes, account panel and Tracker sidebar. Text is generated from `docs/legal/*.md`.

## 2. Tracker (ApplyTracker)

### 2.1 Applications
- Fields: title (required, 2–120), organisation, category (Admission, Scholarship, Grant, Job, General), status, priority (Low/Medium/High), deadline, location, link (http/https only), notes.
- Statuses: Planning, Preparing, Submitted, Awaiting decision, Interview, Offer, Waitlisted, Rejected, Withdrawn.
- Create, edit, delete (with confirmation). New applications get a generated Pipeline and open on their detail page.
- Search across title, organisation and notes. Filter by status (including "Active only") and category. Sort: deadline soonest (overdue active items first), priority highest, recently updated, title A–Z.
- **List view**: title, category tag, priority bars, organisation, inline status selector, deadline text (orange within 7 days, red when overdue), Pipeline progress, row menu.
- **Board view**: one column per status. Drag and drop changes status on desktop; on mobile each card has a status selector.
- Summary tiles: Active, Due in 7 days, Submitted (submitted, awaiting, interview), Offers.
- Right rail: upcoming deadlines, top 3 next actions across applications, counts by category.
- Editable "name shown in tracker" (pencil next to the page title).
- Sync indicator: "This browser" or "Synced".

### 2.2 Data tools
- **Import from Hub**: pick published opportunities and events not already imported. Creates applications in Planning with deadline, organisation, link, notes and the linked cohort.
- **Export CSV** (UTF-8 with BOM for Excel): Title, Organisation, Category, Status, Priority, Deadline, Location, Link, Pipeline %, Notes, Updated.
- **Backup (JSON)**: `{ app, kind: "applytracker-backup", version, exportedAt, name, apps }`. Documents are not included and the toast says so.
- **Restore**: validates the file, then asks **Merge** (adds records with new ids) or **Replace**.

### 2.3 Application detail
- Header: category, inline status, Edit, menu (open pipeline, edit, open link, delete), title, organisation, location, deadline (relative and absolute), priority, last updated, link, notes.
- **Cohort card** (if a matching cohort exists): join it with the stage mapped from tracker status, or, if already joined, toggle "Keep stage in sync with this tracker" (opt-in).
- **Documents** attached to this application, with upload.
- **Pipeline** (section 3).

### 2.4 Documents workspace
- Upload PDF, Word (.doc/.docx), text, PNG or JPEG, up to 15 MB each; click or drag and drop.
- Stored in IndexedDB in this browser only. Not cloud-backed, not in backups, not visible to admins.
- List with type badge, size, date; attach or detach to an application; download; delete with confirmation.

## 3. Pipeline (ApplyPipeline)

- Generated checklist per category when an application has no pipeline: Admission, Scholarship, Grant, Job, General templates (see `js/pipeline.js` → `TEMPLATES`).
- Task fields: title, group, status, due date, estimated effort (under an hour / a few hours / a day or more), importance (low, medium, high, critical), notes, depends on another person or organisation, dependency type (Recommender, Institution, Test centre, Employer, Other), source URL, generated or manual, required, completed timestamp, before or after submission.
- Statuses: Not started, In progress, Ready, Complete, Not required.
- Inline status selector on every task; click a task for the full editor; add to any group or create a new group; delete; hide or show Not required; "Add missing template items".
- Progress ring and per-group bars. Partial credit for intermediate statuses; Not required excluded (see `ALGORITHMS.md`).
- **Recommended Next Action** card with the top task, the two strongest reasons, and Start / Mark ready / Complete buttons.
- Pipeline overview page: every active application, progress, deadline, and its next action, sorted by urgency.

## 4. Analytics

- Header promise: "A snapshot, not a history." No invented transitions.
- Tiles: Total (and active), Pending decisions, Offer rate (offers ÷ decisions), Decisions resolved (decisions ÷ (decisions + pending)).
- Sankey: category → current stage (Preparing, Submitted, Interview, Offer, Waitlisted, Rejected, Withdrawn). Hover a band for its count.
- Bars by status and by category.
- Deadline risk: overdue before submission, and due in the next 7 days.
- **Download the Sankey** (download icon on the chart): renders a branded PNG (title "<name>'s application journey", summary line, the chart, ScholarsGram mark and URL) at 2x resolution, starts the download and shows a preview with a Download button (save-image fallback where downloads are blocked). CSS variables are resolved to literal colours before rasterising.
- **Share to a cohort** (Share button): signed-in members with a pseudonym pick a cohort, title and optional note, optionally post without their pseudonym. Creates a post of kind **Progress** that renders the Sankey inline. Only `[category, status]` pairs are shared, never titles, organisations, deadlines or notes. Guests are sent to sign in; members without Cohorts set up are sent to onboarding.

## 5. Applications Hub

### 5.1 Browse (no account)
- Tabs with counts: All, Opportunities, Events, Stories, Updates. Search. Sort: Closing soon (live first) or Newest.
- Live banner when a live session is running (live = started less than 90 minutes ago).
- Cards show type, category, title, organisation, location, description, deadline or event time, **Track** (adds to tracker), and a link to the cohort if linked.
- Detail page: full description, event date, deadline, Register/Apply link, Source link, Add to tracker or Open in tracker, Open cohort, safety note.
- Only `published` items are ever shown.

### 5.2 Submit
- Types: **Opportunity**, **Event**, **Success story** (stories behind `features.stories`).
- Opportunity: title, organisation, location, deadline, category, cohort link, description (30–2000), official source link (required unless an application link is given), application link.
- Event: adds date and time (required, future), registration closes, "live online session" flag.
- Story: title, which opportunity, year, story text (200–4000). Published under the Cohorts pseudonym or "ScholarsGram member". No real names.
- Step 1 Details → Step 2 Preview (shows the real card) → Submit for review.
- **Save draft** at any time. Guests' drafts stay in the browser and move to the account on sign-in.
- Submitting needs: signed in, verified email, eligibility confirmed. The UI explains which one is missing and links to the account modal.
- `?cohort=<id>` pre-selects the cohort link.

### 5.3 My submissions
- Lists drafts and submissions with status badge, type, last updated, latest reviewer note when changes were requested or the item was rejected.
- Actions: Continue editing (draft), Edit and resubmit (changes requested), Withdraw to draft (pending), Delete (draft), View published.

### 5.4 Workflow
`Draft → Pending review → (Changes requested ↺ | Rejected | Approved → Published → Archived)`. Every transition is recorded in history; reviewer notes are visible to the submitter.

## 6. Cohorts

- Gate: guests see what Cohorts is and are asked to create an account. Signed-in users without a pseudonym get the two-step onboarding.
- Onboarding: pick a pseudonym (type your own or roll the 3D dice; see §14), confirm 18+ and the guidelines, then choose opportunities and stages. Cohorts that match tracker applications are pre-selected with mapped stages, clearly labelled, and can be unticked.
- One cohort per opportunity per cycle. Stage pipelines: Scholarship and Admission = Researching, Drafting, Submitted, Interview, Decision; Job = Researching, Applied, Assessment, Interview, Offer.
- **For you** feed: tabs For your stage (step-ahead ranking), Latest, Most helpful; type filter; search; "N new posts" pill.
- Post card: pseudonym, Proven tick, time, stage, cohort, "N steps ahead"; title; 3-line preview; Helped, Same here, comments. Full post adds post type, Been there (locked until you've passed that stage), Save, Send in a message.
- Post menu: send in a message, copy link, save, hide, report or delete.
- Cohort room: type, cycle, deadline countdown, applicant count, stage distribution (counts under 5 shown as `<5`), your stage stepper, private outcome (Got it / Not this time) which adds the Proven mark, links to Tracker and Hub submit, Hub items for this cohort, stage-filtered posts.
- My journey: every joined cohort with stepper, outcome, and "Follow my tracker status" toggle.
- Comments: threaded, collapsible, OP marker, stage on each reply, Helped on replies, Most helpful or New.
- Discover: cohort cards with distribution bar, countdown, applicant count, Join. "New cohort" (production: goes through Hub review).
- Notifications: replies, messages, Hub decisions.
- Profile: photo (§13), pseudonym, stats (people helped, cohorts, posts, replies, proven), change pseudonym (§14) with history, message privacy, read receipts, blocked list.
- Right rail: next deadline, Cohort pulse (relevant Hub items + recent stage moves), privacy note.

## 7. Direct messages

- Two-pane on desktop, one screen at a time on mobile.
- Chats and Requests tabs; search; unread dots.
- Start rules: blocked → no; recipient set to "No one" → no; shared cohort → chat opens; otherwise → a request limited to one message until accepted.
- Thread: grouped bubbles, day separators, times on the last bubble of a group, reply with quote, reactions (love, agree, helpful, same) and double-tap to love, copy, edit within 15 minutes, unsend, shared post cards, Sent / Delivered / Seen (hidden if either side turns receipts off), typing indicator.
- Safety: contact sharing is **allowed** (scholars should be able to connect). The first time a message in a conversation contains an email, phone number, social or WhatsApp link, a friendly check appears ("Sharing an email address with X?" → Share / Edit, plus "Don't remind me again"). It never blocks sending and can be turned off in Profile. Scam warning on incoming messages about fees or guarantees; report (only reported messages go to moderators) with optional block; block; mute; delete conversation.
- Settings: who can message you (Everyone, My cohorts, No one), "Remind me before sharing contact details" (default on), read receipts, blocked list.

## 8. Account

- Modal modes: Log in, Create account, Forgot password, Reset link sent, Set new password, Account panel.
- Show and hide password; password rule 8+ characters with a letter and a number.
- Account panel: name, email, verified badge or "Verify" prompt with resend, display name editor, eligibility self-declaration, Cohorts pseudonym shortcut, **ApplyTracker cloud copy** ("Local records stay on this device until you review and merge them with your account.") with **Review and merge records**, Admin link for admins, Sign out.
- Signing out keeps the local tracker; Cohorts and DMs need sign-in again.

## 8a. Support the vision

- Entry points: heart button in the header (all screen sizes), "Support the vision" at the bottom of every sidebar, the account panel, and the landing footer.
- One sheet, asks in this order, with a "x of 3" progress bar:
  1. **Use it for real**: done when the user has at least one application and one completed task; otherwise an "Add an application" button.
  2. **Tell one friend**: WhatsApp share link, Copy invite (falls back to selectable text if the clipboard is blocked), native share where available.
  3. **Tell us what to fix**: feedback form (type: Idea, Something broke, Confusing, Data request, Other; 5–1500 chars).
- **Donations (last, optional):** Paystack payment page. `CONFIG.support.paystackUrl` empty → "Donations opening soon" (disabled). When set → amount chips (₦1,000 / ₦2,500 / ₦5,000 / ₦10,000 / Other) that open the Paystack page in a new tab. No card data touches ScholarsGram.
- Admin Overview shows the five most recent feedback items.
- Production: `feedback` table (`id`, `user_id` nullable, `kind`, `message`, `route`, `created_at`, `status`), insert-only for users, readable by admins; data requests are handled manually.

## 9. Admin (`/admin`)

Restricted: needs a verified account with the admin role, verified on the server for every request. Tabs:

- **Overview**: registered users and verified %, new sign-ups (7 or 30 days) with chart, applications tracked, Hub pending, open reports, cohort pseudonyms, "Needs attention", Hub status bars, Refresh.
- **What people track**: every opportunity people are tracking, grouped by Hub item, then cohort, then normalised title. Columns: opportunity, category, tracking count, status mix bar, offers, new in 7 days with week-over-week trend, and a link tag (Cohort/Hub) or **Add to Hub** (for popular title-only matches, starts a Hub draft). Search, category filter, sort (most tracked, fastest growing, highest offer share), CSV export. Groups under 5 trackers are hidden by default and, when shown, display only "<5" with no breakdown. Overview shows the top 5.
- **ApplyTracker**: created vs updated per day, by category, current status values. Aggregates only, never contents.
- **Hub review**: Pending, Approved, Published, History. Each item shows type, submitter label (`Member #1234 · verified`, no email), fields, links, previous note, and a note box. Actions: Approve, Request changes (note required), Reject (note required), Publish (after approval), Archive (published).
- **Cohorts**: active cohorts, memberships, posts in 7 days, DM conversation count (no content), open reports, suspended pseudonyms, per-cohort table with `<5` rule.
- **Users**: activation funnel (registered → verified → eligible → pseudonym) and last 7 days.
- **Moderation**: Open, Resolved, Audit log. Report shows type, reason, reported pseudonym, cohort, and only the reported content. Actions: Dismiss, Remove content, Suspend pseudonym (7 days). Every action goes to the audit log.

## 10. Out of scope for v5 (documented, not built)

- Cloud sync of Documents.
- Push and email notifications.
- Machine learning features (see `ALGORITHMS.md` → Future).

---

# v6 additions

## 11. Import a list (Tracker)
- **Entry points:** "Import" button next to Add application, the Tracker empty state, and "Import a list" in the left nav.
- **Sources:** CSV/TSV, Excel (.xlsx, .xls), PDF, .txt, or pasted text. Everything is parsed in the browser; nothing is uploaded. Limits: 10 MB, 500 rows (extra rows are reported and ignored).
- **Libraries:** SheetJS and pdf.js load on demand from pinned CDN URLs only when an Excel or PDF file is picked. If loading fails: "Couldn't open Excel files here. Save as CSV or paste the list." (same pattern for PDF). Scanned PDFs with no text: "We couldn't read text from this PDF…".
- **Step 1, Match columns:** each column shows its header, a dropdown (Title, Organisation, Deadline, Link, Category, Location, Notes, Ignore) and 3–4 sample values. Auto-detected from header names, then content (URLs, dates, longest text). Title is required.
- **Step 2, Review:** editable table with a checkbox per row. Category guessed from keywords; dates parsed from common formats (see ALGORITHMS §11) with ambiguous ones flagged "Check: …"; duplicates of existing applications (normalised title + organisation) flagged and unticked; rows matching a published Hub item or cohort show "Matches Hub · use details", which pulls in the link and deadline and links the application.
- **Step 3, Import:** applications are created in Planning with generated pipelines, sorted by deadline. Summary: imported, duplicates skipped, without a deadline, linked to the Hub. **Undo import** removes the whole batch (`importBatch` id).

## 12. Select, export and share part of the list
- List view has a **Select** toggle. In selection mode rows become checkboxes (keyboard: Tab + Space/Enter) and a floating glass bar shows "N selected · Select all/Clear · Export CSV · Export image · Share to cohort · Delete · Done".
- **Export CSV:** same columns as the full export, selected rows only.
- **Export image:** branded PNG card (same style as the Sankey image): "My application list" (or "<name>'s application list"), date, one row per application (title, organisation, category pill, status pill, deadline + relative time), ScholarsGram mark and URL. Max 15 rows per image; longer selections become several images with "Download all". Follows the light/dark theme.
- **Share to cohort:** column chips (Title, Organisation, Category, Status on by default; Deadline and Notes off), live preview of exactly what will be posted, cohort, title, note, post without pseudonym. Creates a post of kind **List** that renders a compact table (4 rows + "N more" in the feed, all rows in the post). Max 50 rows.

## 13. Profile pictures
- Upload from Cohorts → Profile (tap the avatar or "Add photo") and from the account panel. JPEG/PNG/WebP up to 8 MB.
- Cropper: drag to position, zoom slider/wheel/+/−, arrow keys; circular mask. Output 256×256 WebP at ~80% (JPEG fallback where WebP encoding isn't supported), usually 10–40 KB. Re-encoding drops location and camera metadata.
- Shown wherever the initials avatar appears for that person; initials are the fallback. "Remove photo" available. Max 5 changes per day.
- Moderators see the photo on reports about that pseudonym and can **Remove photo** (audit logged).

## 14. Pseudonyms: own choice, change at most every 30 days
- Onboarding step 1 and Profile → **Change pseudonym**: type your own or roll the 3D dice (suggestions are pre-checked as available).
- Rules: 3–24 characters; letters, numbers, underscore, dot; must start and end with a letter or number; unique case-insensitive; no emails, phone numbers or links; reserved words (admin, scholarsgram, moderator, support, staff, official, anonymous); small profanity list. Live check under the field: "Available" or the reason.
- Changing is allowed once every 30 days ("You can change it again on <date>"). The first choice doesn't count. Old names stay reserved for 90 days for everyone else (the owner can switch back).
- **Previously known as** with month ranges shows on the profile sheet and on your own profile.

## 15. Success stories (how ScholarsGram helped)
- **Submit:** Hub → Submit → Success story. Also prompted ("Congratulations! … Share your story") when a tracker application becomes **Offer** or a cohort outcome is **Got it**; prompt shown once per opportunity; link pre-fills "What did you get?" and category.
- **Fields:** headline; what you got; category; year; how ScholarsGram helped (chips: Tracker, Pipeline / next actions, Hub opportunity, Cohort advice, Messages, Other; at least one); story 200–3000 characters; one tip ≤ 200; optional photo (same cropper, 800×800); how to show the name (pseudonym / first name / anonymous); unticked consent "ScholarsGram may show this story and photo in the app and on its social media" (required).
- **Flow:** Details → Preview (renders the real glass card) → Pending review. Admin: Approve, Request changes (note), Reject, Publish, Archive; **Feature on landing page** toggle in Hub review (max 6).
- **Display:** Hub **Stories** tab (glass card grid + "Share your story" call to action), featured strip on the landing page (drifting, pauses on hover/focus/touch), "Stories from people who got it" rail in matching cohort rooms, and a detail view with full story, photo, chips, tip, **Track this opportunity** and a link to its cohort.

## 16. Livelier Cohorts interactions
- Helped lights up (filled, glow), springs and pulses; Same here does a high-five with a small burst; Been there spins its compass needle; undo plays a quieter shrink. Counts roll up/down. "Post" / "Start a post" breathe a soft violet glow for three cycles, stronger on hover. Details in DESIGN_SYSTEM §7.

## 17. Support the vision (v6 copy)
- Hero (v6.1): eyebrow "Early days · Built on limited resources"; text "ScholarsGram was built on limited resources with one goal: to help scholars around the world apply with less stress and more support. The best support is free: use it, share it, and tell us what to fix. If you can give, a donation helps us reach more scholars, wherever they are." Avoid wording about one person; keep the focus on scholars.
- The sheet scrolls on short screens; the close button is sticky. Feedback shortcuts from beta features open the sheet with the feedback box pre-filled.
- Payments: see `docs/payments/PAYMENTS.md`.

## 18. Mascot and loading
- "Scholar", a ghost hugging a gold book, as inline SVG (`js/mascot.js`), moods: calm, happy, wave, read. Swap for a final render via `CONFIG.mascot.src` (e.g. `brand/mascot/mascot.webp`). Concept renders in `brand/mascot/`.
- **Splash** on first load and refresh: floats in, bobs, book glows, wordmark; shown ≥ 400 ms; fades when the app is ready; skipped when a returning visitor's app is ready in under 150 ms.
- **Section loaders:** small mascot with a "reading" animation and three dots (`loaderHTML()`), used for file reading (import, library) and anywhere data loads from the server in production (Tracker sync, Hub list, Cohorts feed, Admin).
- **Empty states** with a title show the mascot. Landing hero: the mascot waves.
- Reduced motion: all static.

## 19. Beta programme
- Account → **Beta features**: unticked checkbox "I want early access to features that may change, break or be removed, and I'll share feedback." + Join; date stored; Leave beta available.
- Beta features show a **Beta** tag and a **Feedback** shortcut (pre-filled "Beta feedback (<feature>): ").
- Admin → **Beta & Library**: switch each beta feature on or off for everyone.

## 20. BETA: Winning documents Library (Hub → Library)
- Visible as a Hub tab when the flag is on. Reading requires: signed in, 18+ confirmed, in the beta (each gate explains what's missing).
- **Contribute:** PDF, Word (.docx) or .txt up to 5 MB; text extracted in the browser (DOCX unzipped natively, PDF via pdf.js). Likely private info highlighted: emails, phone numbers, links/social profiles, street addresses, the user's own name. **Redact all** replaces them with [REDACTED]; the text stays editable. Fields: type (CV, Essay, SOP, Cover letter), application, category, year, outcome (Accepted, Offer, Shortlisted, Rejected), interview, notes. Required tick: "I removed my private information." Two separate optional permissions (at least one): (a) show in the Library, (b) help train the AI reviewer. Only the redacted text is stored, never the file.
- **Admin review:** text editable for further redaction, Redact all, Approve / Request changes (note) / Reject.
- **Library:** filters (type, category, outcome, year), read-only viewer, Report. **My submissions:** status, reviewer note, toggle (a)/(b) at any time, withdraw and delete. Withdrawing (b) removes the document from future training sets.
- **Training data:** no model training. `review_corpus` (type, category, outcome, interview, notes, redacted text, consent date) with an admin **Export JSONL**.

## 21. Admin additions
- **Feedback** tab (badge = new): type, message, page, sender, time, status (New, Seen, Planned, Done, Won't do), filters, search, CSV; data requests highlighted with a 30-day reminder. Overview card links here.
- **Hub review:** stories show photo, tip, chips, name mode and consent; featured-stories manager.
- **Moderation:** photo removal; Library reports.
- **Beta & Library:** flags, Library review queue, training-set summary and JSONL export.


## 22. v6.1
- **Brand mark:** the mascot (hugging the S book) everywhere the logo appears, including the favicon and exported images.
- **Tracker greeting** (`js/cheer.js`): card above the applications list with Scholar (waves on the first view of a session, then happy), "Good morning/afternoon/evening, <name>", and one line: deadlines this week (links to the nearest), else overdue count, else the top next action, else "Everything is on track". Tapping Scholar shows an encouraging tip and a hop. "×" hides it until tomorrow.
- **Celebrations:** when a tracker application changes to Interview, Waitlisted or Offer (any entry point: list, board, detail, edit form), or a cohort outcome is set to "Got it". Glass card with the celebrate mascot, confetti in brand colours and a short message; Offer and Got it are bigger and last 3.6 s, others 2.8 s; tap to close.
