# ScholarsGram v6 — QA checklist

Run on 1320px desktop and 390px mobile, light and dark. Tick each line.

## Consent and age
- [ ] Landing: Start tracking and Skip are blocked until the Terms/Privacy box is ticked; box is not pre-ticked
- [ ] Sign-up blocked without the consent box
- [ ] Cohorts onboarding blocked without 18+ and guidelines ticks; existing member without 18+ gets the check
- [ ] Legal links open the viewer over open dialogs; Escape closes only the viewer

## Guest and Tracker
- [ ] Fresh private window shows the welcome sheet; Start tracking works with and without a name
- [ ] Add application (validation: empty title, bad URL); lands on detail with a generated pipeline
- [ ] Edit, delete (confirm), inline status change from list, board and detail
- [ ] Search, status filter (incl. Active only), category filter, all four sorts; Clear filters
- [ ] Board drag and drop (desktop) and status select on cards (mobile)
- [ ] Import from Hub creates Planning applications with deadline and link
- [ ] Export CSV opens correctly in Excel (accents intact)
- [ ] Backup → Restore with Merge and with Replace; invalid file shows an error
- [ ] Edit tracker name
- [ ] Documents: upload valid files, reject wrong type and >15 MB, attach to application, download, delete; works after reload; private mode shows the unavailable message

## Pipeline and Analytics
- [ ] Task status changes update ring, group bars and next action
- [ ] Next action reasons make sense for: external dependency, overdue task, deadline within 7 days, post-submission
- [ ] Add, edit (all fields), delete requirement; new group; hide Not required; add missing template items
- [ ] Pipeline overview ordered by urgency
- [ ] Analytics tiles correct for a known dataset; Sankey labels readable; deadline risk lists overdue and due-soon

## Hub
- [ ] Browse without account; tabs and counts; search; sort; live banner when a session is live
- [ ] Track from card and from detail; "In tracker" state
- [ ] Submit each type; validation messages; preview shows the real card
- [ ] Guest: Save draft works; Submit blocked with sign-in prompt; draft moves to account after sign-in
- [ ] Unverified or not eligible: clear message and link to account
- [ ] My submissions: statuses, reviewer note, Edit and resubmit, Withdraw to draft, Delete draft

## Account
- [ ] Sign up (password rule), verify prompt, resend, verify; log in; forgot → reset → log in
- [ ] Show/hide password; display name; eligibility toggle
- [ ] Review and merge records; sync indicator changes
- [ ] Sign out keeps local tracker; Cohorts gated again

## Cohorts
- [ ] Guest sees gate; signed-in user gets onboarding; dice animates (and doesn't with reduced motion)
- [ ] Tracker-matched cohorts pre-selected and labelled; can untick
- [ ] Feed tabs, type filter, search, new posts pill
- [ ] Post (all kinds, anonymous), react, Been there locked until eligible, save, hide, report, delete own
- [ ] Room: stage stepper, outcome → Proven, stage filters, Hub items, `<5` counts
- [ ] Journey: follow tracker toggle updates stage when tracker status changes
- [ ] Comments: reply, nested reply, collapse, Helped, sort

## Direct messages
- [ ] Shared cohort → chat opens; no shared cohort → request with one-message limit
- [ ] Accept, decline, block from request; scam warning on suspicious request
- [ ] Send (Enter on desktop), reply with quote, react, double-tap love, copy, edit within 15 min, unsend
- [ ] Contact-sharing check appears once per conversation, Share sends, "Don't remind me again" and the Profile switch turn it off
- [ ] Receipts on/off behaviour; mute; delete conversation; unblock from profile
- [ ] Mobile: list → thread slide, back button, bottom bar hidden in thread

## Admin
- [ ] `/admin` signed out → restricted; member → no access; admin → dashboard
- [ ] Overview 7/30 toggle, refresh
- [ ] Hub review: approve → publish → visible in Hub; changes requested needs a note and appears for the submitter; reject; archive removes from Hub
- [ ] Moderation: dismiss, remove content, suspend; audit log entries
- [ ] No emails, no application contents, no DM content except reported snapshots

## Sankey and tracking insights
- [ ] Download produces a PNG with readable labels in light and dark; preview shows when downloads are blocked
- [ ] Share: guest → sign in; no pseudonym → onboarding; member → Progress post with chart, no titles in payload
- [ ] Admin "What people track": counts, <5 rule, sort, filter, CSV excludes small groups, Add to Hub prefills a draft

## Support the vision
- [ ] Heart button, sidebar link, account panel and landing footer open the sheet
- [ ] Progress updates after adding an application + completing a task, sharing, and sending feedback
- [ ] Copy invite works, and shows selectable text when clipboard is blocked
- [ ] With no Paystack URL: donate button disabled with "opening soon"; with URL: amount chips open the Paystack page in a new tab

## v6: Import a list
- [ ] CSV with quotes/commas, semicolon CSV, TSV, pasted lines, .txt; Excel .xlsx/.xls (online); PDF with text (online); scanned PDF shows the friendly message; offline Excel/PDF shows the fallback message
- [ ] Column auto-detect correct for headers and for headerless files; mapping editable; Title required
- [ ] Ambiguous dates flagged; ISO, "12 Mar 2027", "March 12, 2027", Excel serials parsed
- [ ] Duplicates flagged and unticked; "Matches Hub" pulls link/deadline and links the item
- [ ] 501+ rows: warning and only 500 reviewed; >10 MB rejected
- [ ] Import summary counts; Undo removes the batch only

## v6: Selection, export, share
- [ ] Select toggle, row tap/Space toggles, Select all/Clear, Done; board view exits selection
- [ ] Export CSV of selection; Export image ≤ 15 rows per image, split beyond, Download all; dark theme image
- [ ] Share to cohort: column chips update preview; post of kind List renders compact table; detail shows all rows

## v6: Photos and pseudonyms
- [ ] Upload JPEG/PNG/WebP, reject others and > 8 MB; drag, zoom, keys; saved ≤ 40 KB; shows everywhere; remove; 6th change in a day blocked
- [ ] Onboarding: typed alias live-checked (reserved, taken, email, phone, link, profanity, length); dice suggestions valid
- [ ] Change pseudonym once; second attempt shows the next date; history visible on own profile and to others; old name reserved for others
- [ ] Moderator can remove a reported member's photo

## v6: Stories
- [ ] Submit with all fields; validation for helped, story length, tip length, first name, consent; photo crop
- [ ] Offer status and "Got it" outcome prompt once per opportunity
- [ ] Admin approve → publish; feature (max 6) appears in the landing strip
- [ ] Stories tab cards rise in, tilt on desktop, parallax; reduced motion shows them static; detail page Track + cohort link; cohort room rail

## v6: Reactions, Support, mascot
- [ ] Helped / Same here / Been there animations on and off; counts roll; no layout shift
- [ ] Post buttons glow 3 cycles; no glow when disabled
- [ ] Support sheet scrolls at 390×640; close button always reachable; new hero copy
- [ ] Splash on first load and refresh, ≥ 400 ms, skipped on fast repeat; loaders and empty states show the mascot; landing wave

## v6: Beta and Library
- [ ] Join beta requires the tick; date shown; leave beta hides Library content
- [ ] Library gates: signed out, under-18 not confirmed, not in beta, flag off
- [ ] Contribute .txt/.docx/.pdf; PII highlighted; Redact all; tick + ≥ 1 permission required
- [ ] Admin redacts, approves; appears in Library; filters; viewer; report reaches Moderation
- [ ] Toggle (a)/(b) in My submissions; JSONL export contains only approved + (b)

## v6: Admin feedback
- [ ] Feedback tab badge, filters, search, status change, CSV; data requests highlighted

## Non-functional
- [ ] Keyboard only: every action reachable; focus visible; Escape closes modals and menus
- [ ] Screen reader announces toasts and new messages
- [ ] 320px width: no horizontal scroll
- [ ] Network tab: no `user_id`, `author_id` or email of other people in any response
