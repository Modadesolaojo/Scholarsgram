# Owner correction: whole-codebase overdue audit

Only Planning and Preparing are eligible for Tracker deadline urgency. The shared positive gate is applicationDeadlineApplies(a); it is evaluated from the current status on every render, score, count and export. No dates, task states, completion timestamps or history are rewritten to suppress warnings. Returning to Preparing restores flags for still-unfinished overdue requirements.

## Audited computation and display sites

| File / function | Scope and correction |
| --- | --- |
| js/tracker.js: applicationDeadlineApplies, applicationOverdue, applicationDueSoon, applicationDueClass, applicationDueText | One positive Planning/Preparing gate for raw overdue counts, seven-day urgency, date badges, export colours/text. Existing date boundary semantics for Planning/Preparing are retained. |
| js/core.js: daysUntil, dueText, dueClass | Generic date math/formatters. Tracker calls are wrapped by status-aware helpers; standalone Hub deadlines still use the generic utilities. No change to global date semantics. |
| js/tracker.js: dueHTML; listHTML, boardHTML, renderAppDetail | Status-aware date badges on desktop/mobile rows, board cards and application headers. Outside Planning/Preparing these display the existing formatted date, with no over/soon class or overdue/countdown text. |
| js/tracker.js: filteredApps | Overdue priority in deadline sorting uses applicationOverdue; ordinary chronological deadline sorting remains. |
| js/tracker.js: trackerRight | Upcoming-deadline/reminder panel includes only Planning/Preparing applications. Its Next actions panel uses the audited pipeline scoring below. |
| js/tracker.js: renderApps | Dashboard Due in 7 days tile uses applicationDueSoon, so submitted/later records cannot contribute urgency counts. Active/submitted/offer totals are unchanged. |
| js/pipeline.js: taskDeadlineApplies, taskOverdue, taskRow | Both pre- and post-submission requirement flags require a Planning/Preparing parent application, independent of task phase. Complete/Not required exclusion remains. |
| js/pipeline.js: scoreTask, nextAction, globalNextActions | Task date boosts/reasons are gated; no overdue reason/score outside Planning/Preparing. Existing application-deadline boosts already apply only before submission. Non-deadline next actions still work. |
| js/pipeline.js: pipelineHTML, pipelineOverview | Consume the audited task rows, scoring and status-aware application deadline badges; no independent overdue count. |
| js/analytics.js: trackerMetrics, analyticsView risk list | Both overdue and due7 arrays use the shared gate. Therefore no submitted/later application enters Deadline risk for a past or future deadline; zero counts/empty state use existing copy. |
| js/cheer.js: greetHTML | Overdue greeting count and deadline-this-week reminder selection use applicationOverdue/applicationDueSoon; generic encouragement and non-deadline next steps are retained. |
| js/listtools.js: listPNG, exportListImages | Actual canvas date colour and secondary deadline text use the status-aware helpers. Submitted/later image exports contain no overdue label or deadline urgency colour. |
| js/tracker.js: exportCSV, backup/restore; js/listtools.js: slCell/listTable | Export raw stored dates/statuses; no computed overdue flags or reminders exist in these formats. Kept unchanged to preserve data. |
| js/sankeyshare.js: sankeySubtitle | Uses trackerMetrics only for total/pending/offers, not urgency. No separate overdue calculation/export flag. |
| js/hub.js: hubCard/item date rendering, import opportunity dates, validateSub; js/cohorts.js: daysLeft/countdown | Standalone opportunity/event deadlines and validation, not a user's application state. Generic formatting remains appropriate; no application overdue counts leak through these paths. |
| js/cohorts.js: contact-sharing reminder | Privacy acknowledgement, unrelated to application deadlines. Unchanged. |
| tools, index entry point, CSS | No independent application overdue computations. Existing CSS over/soon/od styles are retained; only eligibility changes. Static build copies the reviewed JS. Archived ZIP snapshots are not deployed/executed. |

## Calendar and notification audit

No ICS/calendar exporter, VTODO/VEVENT generation, VALARM scheduling, application alarm scheduler, notification deadline generator or calendar-export overdue flag exists in the current executable code. No such feature is introduced. Date validation/import parsing does not assign an overdue application status. CSV/JSON preserve raw dates, and actual list-image urgency is covered above.

Searches covered all production classic scripts, tooling, entry points and existing tests, including overdue, deadline risk, dueClass/dueText/daysUntil calls, raw deadline comparisons, reminder/alarm/calendar/ICS/VTODO/VEVENT/VALARM terms. Non-executable docs/archives and generated output were distinguished from production sources; Hub/Cohorts matches were reviewed as separate entities.

## Tests and screenshots

Eleven new Playwright cases: one each for Submitted, Awaiting decision, Interview, Offer, Rejected, Waitlisted and Withdrawn across task rows/scoring, list/board/pipeline, dashboard/reminders, analytics and export helpers; one moves every later status back to Preparing; two preserve Planning/Preparing behavior; one intercepts actual canvas draw calls to check image labels and colours across all statuses. Existing status-matrix expectations were corrected. No network/backend changes or data migration.

[24 changed-state before/after captures](SCREENSHOTS.md#owner-overdue-correction) cover list/dashboard, board, pipeline overview, analytics, application detail and list-image preview at 1320px/390px. Existing form/menu/design captures remain unchanged. Only requested warning/reminder/count values and their resulting empty states change; no CSS/layout/copy was redesigned.
