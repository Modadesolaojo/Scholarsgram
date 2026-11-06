# Tracker improvements: 3 small PRs, BEFORE Stage 2 sync

Reason for the order: the new fields (year, attempt, history, link, task key) should exist locally and in the database before Stage 2 uploads anything, so sync includes them from day one.
Send ONE of these at a time, each preceded by the "Rules for every stage" block (replace "Stage" with "PR"). No Supabase work in these PRs; everything stays local (guest-safe).
The migration `supabase/migrations/20261105000100_tracker_cycle_history_links.sql` is run by the owner later, together with Stage 2.

Where things live today (from the repo as of PR #3):
- Pipeline templates, progress(), scoreTask(), setTaskStatus(): `js/pipeline.js`
- Statuses, PRE_SUBMIT, list/select mode (UI.sel), add/edit application form: `js/tracker.js`
- Sankey (`sankeySVG`, `trackerMetrics`, STAGE_GROUPS): `js/analytics.js`; image/share: `js/sankeyshare.js`
- Task overdue flag (`od`): `js/pipeline.js` in the task row template.
- The analytics file states "a snapshot, not a history. No invented transitions." Keep that honesty rule: never invent history for old records.

---

## PR A: Rules and shortcuts (no new fields except task `key`)

> 1. Give every template task a stable `key` (for example `submit`, `choose_referees`, `request_references`, `choose_recommenders`, `send_recommendation_requests`, `final_review`). Store it on new tasks; for existing tasks, infer the key from the title once (exact template-title match) and leave unmatched custom tasks without a key. Rules below use keys, never titles.
> 2. Overdue: a task is NOT overdue when the application's status is anything other than planning/preparing AND the task's phase is 'pre'. When the status is interview, offer, rejected, waitlisted or withdrawn, no task of that application is shown as overdue and the application is never in "Deadline risk". Keep today's behaviour for planning/preparing.
> 3. Implied completion (forward only, never reverse): 
>    - Completing `request_references` also completes `choose_referees` (same for `send_recommendation_requests` -> `choose_recommenders`).
>    - Completing `submit` completes every other required 'pre' task that is not already complete or not_required, and sets the application status to Submitted if it is still planning/preparing.
>    - Changing the application status to submitted, awaiting, interview, offer or rejected completes `submit` and all required 'pre' tasks the same way.
>    - Show one toast: "Also marked N earlier requirements as done" with an Undo button that restores exactly those tasks. Un-completing a task never changes any other task.
> 4. Progress: when the status is submitted, awaiting, interview, offer, rejected or waitlisted, the pre-submission part of progress is 100%.
> 5. Add "Mark all as done" to the existing pipeline menu (the `pl-menu`). It applies immediately with NO confirm dialog: it marks every non-`not_required` task complete and shows the same toast with an Undo button. The person can also un-mark any task individually afterwards. For people adding applications they already finished.
> 6. Tests for each rule, including Undo, custom tasks without a key, and that un-completing does not cascade.
> Owner decisions (CONFIRMED): completing `submit` auto-sets the status to Submitted, with Undo. "Mark all as done" applies immediately, no confirm dialog.

## PR B: Year, attempt, status history, linked applications (local data model)

> 1. New optional fields on each application: `cycleYear` (number, default = year of the deadline, else the current year), `attempt` (1-10, default 1), `statusHistory` (array of `{status, at}`), `linkedId` (id of another application of the same user).
> 2. Add/edit form: a "Which year or cycle?" select (current year and the two before/after) and "Is this your first time applying?" with options First time / Second time / Third time or more. Keep the form's current look; add the two controls in the existing field style. Show on cards as small meta text, for example "2026 · 2nd attempt".
> 3. Status history: append `{status, at: now}` every time the status changes (including via the pipeline implied rules). Do NOT backfill invented history for existing applications; for them store a single entry with the current status and `at` = updatedAt, flagged `inferred: true`.
> 4. Linking: on a scholarship (and grant) application, an optional "Linked admission application" select listing the user's admission applications. When the linked admission reaches Offer, set the scholarship task with key `proof_of_admission` to Ready (not complete) and show a toast. Never change anything on the admission application from the scholarship side.
> 5. Existing local data must load unchanged: write a migration of the stored state version that adds defaults, plus a test that loads a state saved by the current release.
> 6. Filters: add "Year" to the tracker filters (All years by default) and include year and attempt in the existing CSV/ICS exports only if they already export other fields.
> 7. Owner decisions to propose defaults for: which years to offer; whether attempt can be edited later (default yes).

## PR C: Journey Sankey and snapshots

> 1. Replace "category -> current stage" with a journey: Applied -> (Awaiting) -> Interview -> Offer / Rejected / Waitlisted / Withdrawn, built ONLY from `statusHistory`. An application that has no recorded interview does not pass through the Interview node. Applications whose history is only an inferred single entry go through a node called "Stage not recorded" instead of an invented path, with a one-line note under the chart explaining why. 
> 2. Show programme names: each application is its own start node (label = title, truncated with an ellipsis at about 24 characters, full title in the tooltip and in `aria-label`; wrap to two lines on mobile). If more than 12 applications are included, group the extra ones by category and say so.
> 3. "Create snapshot": in the existing list Select mode, add a button "Create Sankey snapshot" that builds the Sankey from only the selected applications, with Download image and Share using the existing `sankeyshare.js` flow. A snapshot is a copy at that moment (title, category, journey, year); it does not change when the tracker changes and stores no emails, IDs or notes.
> 4. Year filter on the Sankey (default: all years) and show year/attempt in the legend or tooltip.
> 5. Keep the page's honesty line, updated: "Built from the stages you recorded."
> 6. Tests: selected-only, long names, an application with no interview, old data with inferred history, image export, 1320px and 390px screenshots.
