# PR B: Local year, attempt, history and admission links

Base: main 4c5c67027fd064940555cdf224e1df71650ece2c (merged PR A and overdue correction). Read AGENTS.md, docs/v6/pr2/ROUTING.md and docs/CODEX_INSTRUCTIONS.md. The tracker-spec document is still in the docs package PR #6, so its exact commit d874581c08e0786b4b124dec3a7539a2b4075b79 was read; the current owner's instructions govern PR B.

## Data and compatibility

Four application fields only: cycleYear (number), attempt (integer 1-10, default 1), statusHistory (status/at entries, optional inferred), linkedId (own local admission ID or null). Task keys stay stable; proof_of_admission uses exact template-title inference, including existing grant proof requirements. New scholarships already include that template requirement. Unlinked grant checklists are unchanged.

State migration: trackerVersion moves from absent/0 to 1 while the existing v6 envelope and scholarsgram_v6 storage key remain. This prevents the prior frontend's unsupported-version guard from resetting upgraded guest data on rollback. Existing application IDs, status, dates, updatedAt, notes, tasks/completedAt, unknown custom fields, drafts and IndexedDB blobs are preserved. Missing cycleYear derives from deadline year or current year. Missing history receives exactly one current-status entry at original updatedAt with inferred:true. No previous stages or dates are invented. Missing update time is explicitly at:null, never now. Existing history arrays, including empty arrays, are retained verbatim. Repeated loads do not add entries.

New records get their initially recorded status at creation time without inferred. Actual status changes go through PR A's pipelineChange transaction, including direct API save, status selectors/forms/board, submit and bulk completion. Only actual status changes append. No-op statuses, field-only edits, eligibility/progress display and linked proof updates append no application history. A direct move to Offer records Offer only, not guessed intermediate stages.

Undo removes the exact latest entry added by its action when it restores that action's status. Later conflicting changes win; unrelated field edits remain. A record replaced by restore cannot be mutated by an older toast. Existing per-field requirement Undo behavior is retained.

## Controls and links

The existing add/edit form gets the requested year and attempt controls and an optional admission select only for Scholarship/Grant. Category switches show/hide that select without rebuilding other fields. Deadline changes default the year for a new application until the person explicitly chooses a cycle. Existing choices are not overwritten during edits. List/board/pipeline cards and the application header show year; attempts above 1 add the ordinal attempt text. First attempts have no extra attempt label. The new Year filter defaults to All years and filters list/board data. Clear filters includes Year.

Admission reaches Offer: linked scholarship/grant proof becomes Ready, not Complete, through the existing toast style. The notice is combined with PR A's single Undo toast. The linked app's status/history and the admission's unrelated fields are unchanged. Leaving Offer, including Undo, does not revert a proof signal. Deleting an admission clears dependent linkedId values, not task states. Validation permits only current local admission records; there are no remote/user-ID lookups.

## Owner decisions — proposed defaults

- Keep the application envelope at v6 and version the Tracker metadata separately (trackerVersion:1) to make rollback data-safe.
- Offer current year plus/minus two in forms. Also retain a stored/deadline-derived out-of-window year as the selected option so editing cannot silently coerce it. Year filters list actual stored years plus the active choice if it currently has no matching records, so the select never claims All years while filtering a hidden year. Valid imported attempts 4-10 survive unrelated edits; an explicit new choice uses the requested 1/2/3 values.
- Unknown legacy update time stays null/inferred. Do not substitute creation time or the migration time as a claimed historical update.
- Linking to an admission already at Offer applies the same Ready signal on explicit Save. Loading an old record never fires that signal or fabricates a historical event.
- Ready, Complete and Not required proof tasks are not downgraded/repeated. If a linked record has no keyed proof task when an Offer signal occurs, add the optional template proof requirement and mark it Ready with the visible notice. Grants use their existing Support group; no unlinked grant gets a new row. Explicit custom tasks stay separate and unkeyed, consistent with PR A.
- The proof signal is forward-only even when Offer is undone. Undo restores the admission's status/history and its PR A task changes; it does not retract the linked proof signal.
- Invalid/dangling/self/non-admission links clear to null. Backup links are validated after the complete replace/merge, preserving forward references. Existing IDs win on Merge, as before.
- CSV list import remains the existing new-candidate workflow (Planning), not a full-history restore. The existing mapping selectors gain Cycle year/Attempt options so valid metadata carries through. Missing/invalid optional list metadata uses the normal defaults. JSON is the full-fidelity backup for histories and local links.

## Copies, imports, deletion and exports audited

- trApi.save centralizes new defaults and history for manual add/edit, Hub import, story import and parsed list imports; provided metadata is carried through.
- loadState/migrateTrackerState handle previous guest state and the existing v5 fallback additively, without changing the storage key or IDB.
- JSON backup version 7 includes all four fields, task keys and unchanged base fields. Restore accepts old arrays/version-6 backups and new backups; it preserves metadata rather than rebuilding history. Replace/merge validates links only after all records are present.
- Single deletion and selection bulk deletion use trApi.remove. Import-batch Undo also clears dangling links. Proof state is never reverted because of deletion or a lost Offer.
- CSV already exports comparable category/status/priority/deadline/progress fields, so Cycle year and Attempt are added to both all-record and selected-record exports. The list parser maps these columns in CSV/Excel tables using existing controls; no new review-table columns are introduced.
- List-image/cohort list presentations remain their existing chosen-column representations, not application backups; no history or IDs are newly exposed. Existing images/Sankey shares do not use these new fields. There is no implemented ICS/calendar exporter to change.

## Verification and UI evidence

Sixteen new Playwright cases cover both viewport widths, prior-release data and documents, defaults, edit behavior, all history entry points/Undo and stale Undo, scholarship/grant links, existing Offers/protected proof states, deletion paths, JSON old/new round trips, CSV mapping/exports, out-of-window values, and unchanged Sankey/no external requests. Existing current-state fixtures were updated to include the new additive model; the dedicated tests/fixtures/tracker-v6.json remains an explicit previous-release fixture and compares every original field after migration. Final results/CI/preview links are in the PR.

Export tests intercept only the browser's filesystem-download boundary: they inspect the actual generated Blob, then use the real FileReader restore path. They do not replace serialization or parser/model logic. Actual browser Save/Download clicks remain on the manual checklist.

[46 screenshots](SCREENSHOTS.md): before/after at 1320px and 390px for every changed display, plus linked-proof toast captures. Landing, Analytics/Sankey and Documents pairs are byte-identical. No CSS, framework, index/script-order, branding or existing copy changes. Added controls, one Year filter and small metadata lines naturally add height/wrapping using existing styles; import mapping only adds choices to existing selects. No history screen or Sankey changes are introduced.

## Exact owner clicks

1. Guest Tracker -> Add application. Check current year plus/minus two, First time, and optional admission link only for Scholarship/Grant. Set a deadline in another year: the new record defaults to that year. Choose a year explicitly, then edit the deadline: your choice stays.
2. Save a Second time application. Check year + 2nd attempt on list/board/pipeline cards and header. Edit to Third time or more and save; it stores 3. Edit to First time: the ordinal label disappears. Filter Year, switch board/list, and Clear filters -> All years.
3. Open the previous guest workspace/old JSON backup. Check original IDs, notes, deadlines, task statuses/completion dates, draft and document bytes. Inspect local JSON: one current-status inferred entry at original updatedAt, not invented Planning/Interview stages. Refresh twice: no duplicate entry.
4. Change status via dropdown, Edit form or board drag; complete submit; use Mark all as done from Planning. Inspect backup statusHistory: exactly the newly recorded status/time. Undo: the action entry disappears and the prior status/tasks return. Edit notes or choose the same status: no history entry. Restore a backup after an action: its old toast cannot alter the replacement record.
5. Create an Admission and a Scholarship/Grant. Edit the latter -> Linked admission application -> select it. Admission record stays unchanged. Change Admission to Offer: proof reads Ready with one combined notice, not Complete. Move Admission away from Offer or Undo: Ready remains. Existing Complete/Not required proof is preserved.
6. Link to an already-offered Admission and Save: Ready appears immediately. Delete the admission singly, through Select/Delete, or Undo its import batch: dependent links clear. The scholarship/grant never changes the admission's status/history.
7. Backup JSON, save the actual file, restore by Replace in a disposable workspace, then Merge an old backup. Verify metadata/history/links and task keys round-trip; existing duplicate IDs keep the current record on Merge. Documents remain local and are not in the JSON, as before.
8. Export CSV (all or selected) and open the actual file: Cycle year/Attempt accompany the prior columns. Import a CSV with those mapped columns: metadata stays, candidate starts Planning. Check the mapping selects can explicitly Ignore them.
9. Check the existing Analytics/Sankey, landing and Documents at desktop/mobile. They retain the approved design; Sankey still represents current category/status only.

## Rollback and remaining work

Revert this frontend PR/restore the previous frontend deployment. Do not clear storage. The retained v6 envelope means the previous app can still load the records; extra fields remain additive. Older code will not record new status history while running, and this PR never fabricates missing transitions later. JSON backups remain the recovery option; IDB blobs are not touched.

No SQL changed or executed, no database/schema/Auth work, no new network calls or secrets, and no PR C. The supplied database migration is for the owner later and is untouched.
