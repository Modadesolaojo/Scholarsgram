# Current-status charts, filters and selected snapshots

This owner correction is inside the still-open PR #10, not a new PR. Main remains merged PR B at 196da2164d1c5c982ebb8e4db81546a45e56c68f. Read AGENTS.md, docs/v6/pr2/ROUTING.md and docs/CODEX_INSTRUCTIONS.md. PR C's earlier spec was read at the exact package commit d874581c08e0786b4b124dec3a7539a2b4075b79 because it is absent from main; the latest owner decision replaces its history-journey requirements.

## Exactly removed
- buildJourney, journey aggregation/paths/columns and every statusHistory read in chart/export code.
- Applied, Awaiting outcome, In preparation and Stage not recorded journey nodes, and the inferred-history note.
- The C1 honesty line and chart explanatory copy; the exact original snapshot/current-state wording returns.
- History-bearing share payload helpers and C1-only journey tests/docs/captures. Legacy payloads remain readable using category/current status only, without reading their history.

## Exactly kept / added
- The original categories -> current-stage semantics and stage grouping, existing category/status colour classes, image/share controls, standalone SVG/canvas export path, and fail-closed service gates.
- C1 Year control, shared with Tracker's S.tr.year, All years by default; selected empty years retain their option.
- PR B's cycleYear, attempt, linkedId and statusHistory model, migrations, recording/Undo logic, imports/backups and document storage are untouched. No history data is deleted or rewritten.
- Category toggle chips are added in this correction (C1 did not yet contain them): all five on by default; the last active chip cannot turn off. Year and Category intersect. Empty filtered results say No applications match these filters. with Clear filters; Clear resets both.
- Selected-only programme snapshots, requested now by the owner: Create snapshot is enabled only for actual selected records, with a disabled hint when none are selected.
- A frozen snapshot contains only title, category, status, cycleYear and attempt per row; the envelope contains kind and a caption. It contains no application IDs, emails, notes, links, history, documents, deadlines or record references.
- Selection is sorted once by deadline (missing last, ties retain source order) before whitelisting; the snapshot does not need to retain deadlines. The first 12 rows get individual programme starts, extra rows group by category. Counts always flow only to current stage.
- Programme labels truncate at 24 Unicode characters, full title stays in tooltip/aria-label; long display labels use two lines. Year/attempt appear only in programme tooltips/aria metadata, not extra screen structure.
- PNG uses real SVG -> image -> canvas encoding, adds a wrapping caption naming the active Year/categories (or the selected snapshot years/categories), and places a grouping explanation under grouped exported charts.
- Aggregate share data remains category/status pairs. Named snapshots use the same permitted frozen copy. The share form pins the payload it previewed so later tracker edits do not replace it. Existing production posting gate remains unavailable: no backend or simulated successful share is added.

## Owner decisions — proposed defaults
- Category chips are page-session UI state and reset to all on at refresh; Year retains the pre-existing saved Tracker choice. No new storage schema/reset is introduced.
- Create snapshot includes every selected record, even if a subsequent list filter hides one. Unselected records are excluded. Creating a fresh snapshot explicitly replaces the in-memory preview; edits/deletion/filter changes never mutate the existing copy.
- Snapshots live in the current page session, available for image export/share through the existing modal. Refresh discards the preview, not the source applications. No snapshot library, new storage collection or reopening UI was requested. Saved PNGs/shared copies remain fixed.
- Earliest deadline first; missing deadlines last; equal deadlines keep original local record order. Only display of the tail is grouped; all selected rows remain in the copied data and counts.
- Both desktop/mobile use two-line long labels inside the chart; mobile horizontal scrolling keeps them legible without page overflow.
- The Year/Category controls affect this Sankey and exports; surrounding metrics keep their original all-record scope. Selected snapshots use the selection as their scope and caption their actual copied years/categories.
- No new design suggestions implemented.

## Exact owner clicks
1. Guest Tracker -> Analytics: the original snapshot honesty line and category -> current-stage chart appear. An old inferred Offer shows Offer directly; no history/gap/Applied node appears.
2. Turn off Admission/Scholarship/Grant/Job until only General remains; try turning General off: it stays on. Turn another chip back on. Choose Year: both filters apply.
3. Choose an unmatched Year/category combination: see No applications match these filters. -> Clear filters resets All years + all categories.
4. Download image: caption names the active Year/categories and counts match the filtered chart. No history is used.
5. Tracker list -> Select: Create snapshot is disabled with a hint. Select one or more rows -> Create snapshot. Only those programmes appear, flowing directly to current stages.
6. Check 1, 12 and 13+ selections: 12 individual starts maximum; the rest group by category with a note. The first 12 follow deadlines, missing last. Hover/assistive labels expose the full title; mobile long labels wrap and chart scrolls inside the modal.
7. Create snapshot, then edit/delete source records or change filters: the existing copy stays fixed. Download uses its copied data, not the live Tracker.
8. Download selected image: copied years/categories in caption, grouping note below if needed. Share uses the existing gate; until community backend is connected it remains unavailable, never reports success.
9. Check 3/8/15 fixture captures at both widths, empty selection and no matches. Documents pairs are unchanged.
10. Export/import an old JSON backup and use a PR A status shortcut/Undo: PR B history/metadata continue as before; no snapshot operation changes them.

## Small behaviour fix
Large grouped selections reserve enough node height for two-line programme labels while keeping band counts proportional and unchanged.

## Tests and boundaries
20 new Playwright cases cover current-only invariance to history, continued PR B recording, combined filters, last-chip protection, empty/reset/refresh, 3/8/15 rendering at both widths, no selected records, exact 1/12/13 boundaries, stable deadline/missing ordering, 500-row flow conservation/readable minimum label slots, long title escaping/aria/two-line labels, frozen whitelist privacy, edit/delete/filter independence, actual PNG encoding plus canvas-drawn captions/group note, legacy posts and unchanged production service gate. PNG tests suppress only the OS download anchor, not SVG/image/canvas generation.

Full suite, CI and preview results are in the PR. Fixtures and docs are excluded from the deployed output. No app code in core/pipeline/account/documents/listtools is changed; no SQL, database, auth, network dependency or secret changes. Existing guest data and document bytes remain preserved by the unchanged model and tests.

Rollback: revert this frontend PR/restore main. Do not clear local storage or IndexedDB. No data/database rollback. Do not merge automatically.
