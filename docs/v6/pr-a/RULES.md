# PR A: Tracker rules and shortcuts

Only local Tracker behavior changes. No backend, Auth, SQL, migrations, new network requests, history, cycle/attempt fields, linking or Sankey redesign. The spec was read from PR #6 commit d874581c08e0786b4b124dec3a7539a2b4075b79 because it was not yet on main when this work began. This PR targets main independently.

## Rules

- Every generated template task carries an explicit stable key. Loading legacy pipelines infers missing keys from exact category-template titles, except tasks explicitly marked custom (generated=false). No fuzzy matching, title normalization or cascade at load. Renaming keyed tasks keeps their identity.
- Owner-corrected overdue rule: only Planning/Preparing can have deadline urgency. Submitted/Awaiting decision/Interview/Offer/Rejected/Waitlisted/Withdrawn suppress every requirement overdue flag and overdue scoring reason, application overdue badge/count, deadline-risk entry and reminder. The same gate controls upcoming-risk counts and list-image export urgency. Returning to Planning/Preparing restores the original behavior without changing dates/tasks. See [the whole-codebase audit](OVERDUE_AUDIT.md).
- Completing reference/recommendation requests completes only the keyed choose step. Completing submit completes required pre-tasks except Complete/Not required, then sets Planning/Preparing to Submitted. Status changes to Submitted/Awaiting decision/Interview/Offer/Rejected complete submit and eligible required pre-tasks. Optional requirements and post-tasks are unchanged by these submission rules.
- Progress derives 100% credit for pre-tasks at Submitted/Awaiting decision/Interview/Offer/Rejected/Waitlisted; post-work retains its normal weight. This does not rewrite saved tasks or invent completions on load. Withdrawn retains recorded progress, per the spec's explicit progress list.
- Mark all as done is the only added pipeline-menu item. It immediately completes every non-Not-required task, including optional/post/custom tasks; no confirmation. If the keyed submit becomes complete while Planning/Preparing, the normal Submitted rule applies.
- Each rule action shows one toast with Undo. N counts additional changed tasks (excluding the directly selected task); bulk/status actions count all tasks they complete. Undo reverses the initiating task change and automatic task/status changes. It restores status/completedAt property presence and original timestamps, preserving unrelated edits, absent fields, and later conflicting task/status edits.
- Rule changes and Undo flush local persistence before returning so an immediate refresh cannot revive undone work. All application/task IDs, notes, dates and document blobs are retained. No storage reset or history migration.

## Owner decisions: proposed defaults

- Undo lasts 10 seconds in the existing toast style. The button is keyboard accessible and clickable despite the toast wrapper's pointer-event rule. Reload keeps the saved result but not the transient Undo callback.
- Explicit custom tasks stay unkeyed even when their titles copy a template. Legacy tasks without an origin flag can receive a key only for an exact category-template title match.
- Undo includes the directly changed requirement or application status; it never restores the entire application over later notes/date edits. Later conflicting changes win over older Undo callbacks.
- Existing later-stage data gets derived progress credit only, without silent task-status backfill. Waitlisted does not trigger completion; Withdrawn does not force progress to 100%.
- Creating an application with an already-submitted qualifying status applies the same completion rule with Undo; it leaves the newly created application in place.
- Any application outside Planning/Preparing displays its stored deadline as the existing formatted date in the same badge; it has no urgency colour/text or reminder. The owner correction supersedes the earlier partial pre/post distinction.

## Owner click checklist

1. As a signed-out guest, create a Scholarship. Open its pipeline and mark Request references Complete. Choose referees also completes. One toast says Also marked 1 earlier requirements as done. Undo restores both. Repeat for Admission's Send recommendation requests/Choose recommenders.
2. Un-mark a request or another requirement: no other requirement changes. Rename a keyed template requirement and repeat: its rule still works. Add a custom requirement, even named Submit application: it has no template cascade.
3. Set one required pre-task to Not required and leave optional/post-tasks untouched. Complete Submit application. Required pre-work completes, status changes to Submitted, and one Undo restores the changed task fields and previous status; Not required and optional/post-work stay unchanged.
4. Change application status to each of Submitted, Awaiting decision, Interview, Offer and Rejected through the list/detail selector or Edit form; repeat a Submitted board drag. Check required pre-work and submit complete, with one Undo. Undo an Offer before the delayed prompt: no stale congratulations appears.
5. Open Pipeline options -> Mark all as done. It applies without a dialog and includes optional/post/custom work while skipping Not required. Undo restores the original work/status. Repeat, then un-mark an individual requirement: no reverse cascade.
6. Give a requirement and application past dates. Planning/Preparing retain overdue warnings. Submitted/Awaiting decision/Interview/Offer/Rejected/Waitlisted/Withdrawn suppress all requirement/application overdue warnings and counts, and never appear in Deadline risk or deadline reminders, even with an upcoming deadline. Move back to Preparing to restore warnings without changing dates or task statuses.
7. Check pre-task group progress after Submitted and the later statuses in the spec; post-task progress remains separate. Open an older submitted record: progress credit appears without a completion/history backfill or toast.
8. After Undo immediately refresh. Original task states/status remain. Check existing notes, drafts and an IndexedDB document's original contents still exist. Repeat at 1320px and 390px.

## Verification

The existing 52-test regression suite remains in scope. Thirty new Playwright tests (the original nineteen plus eleven overdue-correction tests) cover the rules, desktop/mobile controls, all statuses, dropdowns/forms/board/shortcut, key inference/custom tasks, exact Undo, later edits, reload persistence, document bytes, stale prompt suppression and no external service requests. The existing optional real-Auth test stays skipped without its inputs; no real Auth or database calls are performed by this task. Final local/CI results are recorded in the PR.

21 scripts parse without duplicate top-level names; static build passes. No CSS, index HTML, layout or existing form copy changes. [Screenshots](SCREENSHOTS.md) use deterministic local fixtures, fixed time, reduced motion and wait for splash completion. The original seven ordinary Planning/Preparing screen pairs at each width remain byte-identical. The owner-correction section adds before/after captures only for displays whose values change. The authorized menu row and Undo toast are the only new UI elements; rule-driven statuses/progress/warnings necessarily reflect the requested behavior.

## Bug fixes and rollback

- Immediate Undo plus refresh cannot race a pending debounced local save.
- Requirement-form un-completion clears its completion timestamp without cascading.
- Existing status wrappers pass through the original notification text, avoiding duplicate toasts.
- A delayed Offer congratulations prompt is suppressed if Undo has already restored another status.
- The existing login/signup tests wait for modal autofocus around form transitions before typing, preventing fixture field-clobbering without changing Auth code.

Rollback: revert this app PR/deploy the previous frontend. Do not reset storage or remove locally saved records; added task keys are harmless metadata to the previous version. No database rollback is involved.
