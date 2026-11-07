# Current-status Sankey and snapshots: screenshot evidence

This revision updates the still-open PR #10. Before = the C1 commit 631cb7fa3c0fbc76888bcc05947257347ae8f5fb; after = the owner correction. Fixed test fixtures, 1320px and 390px, fixed clock and reduced motion. All data is explicit test-only input, not production activity.

| Width | Screen | Before | After |
|---|---|---|---|
| 1320 | analytics-3 | [Before](screenshots/before-1320-analytics-3.jpg) | [After](screenshots/after-1320-analytics-3.jpg) |
| 1320 | analytics-8 | [Before](screenshots/before-1320-analytics-8.jpg) | [After](screenshots/after-1320-analytics-8.jpg) |
| 1320 | analytics-15 | [Before](screenshots/before-1320-analytics-15.jpg) | [After](screenshots/after-1320-analytics-15.jpg) |
| 1320 | aggregate-export | [Before](screenshots/before-1320-aggregate-export.jpg) | [After](screenshots/after-1320-aggregate-export.jpg) |
| 1320 | empty-selection | [Before](screenshots/before-1320-empty-selection.jpg) | [After](screenshots/after-1320-empty-selection.jpg) |
| 1320 | selection | [Before](screenshots/before-1320-selection.jpg) | [After](screenshots/after-1320-selection.jpg) |
| 1320 | documents | [Before](screenshots/before-1320-documents.jpg) | [After](screenshots/after-1320-documents.jpg) |
| 390 | analytics-3 | [Before](screenshots/before-390-analytics-3.jpg) | [After](screenshots/after-390-analytics-3.jpg) |
| 390 | analytics-8 | [Before](screenshots/before-390-analytics-8.jpg) | [After](screenshots/after-390-analytics-8.jpg) |
| 390 | analytics-15 | [Before](screenshots/before-390-analytics-15.jpg) | [After](screenshots/after-390-analytics-15.jpg) |
| 390 | aggregate-export | [Before](screenshots/before-390-aggregate-export.jpg) | [After](screenshots/after-390-aggregate-export.jpg) |
| 390 | empty-selection | [Before](screenshots/before-390-empty-selection.jpg) | [After](screenshots/after-390-empty-selection.jpg) |
| 390 | selection | [Before](screenshots/before-390-selection.jpg) | [After](screenshots/after-390-selection.jpg) |
| 390 | documents | [Before](screenshots/before-390-documents.jpg) | [After](screenshots/after-390-documents.jpg) |

New snapshot/empty-filter states (there was no snapshot screen in C1):

| Width | 3 apps | 8 apps | 15 apps | Images | No matches |
|---|---|---|---|---|---|
| 1320 | [Snapshot](screenshots/after-1320-snapshot-3.jpg) | [Snapshot](screenshots/after-1320-snapshot-8.jpg) | [Snapshot](screenshots/after-1320-snapshot-15.jpg) | [8 apps](screenshots/after-1320-snapshot-export-8.jpg) · [15 apps](screenshots/after-1320-snapshot-export-15.jpg) | [Clear filters](screenshots/after-1320-no-matches.jpg) |
| 390 | [Snapshot](screenshots/after-390-snapshot-3.jpg) | [Snapshot](screenshots/after-390-snapshot-8.jpg) | [Snapshot](screenshots/after-390-snapshot-15.jpg) | [8 apps](screenshots/after-390-snapshot-export-8.jpg) · [15 apps](screenshots/after-390-snapshot-export-15.jpg) | [Clear filters](screenshots/after-390-no-matches.jpg) |

Documents before/after pairs are byte-identical. Analytics uses the restored category/current-stage chart and original honesty line. New controls use existing field/chip/button styles. The list changes only during Select mode: Create snapshot and its empty-selection hint enter the existing wrapping filter row; the floating selection bar remains unchanged. New programme snapshot charts scroll horizontally within the modal on mobile and labels wrap to two lines. PNG preview gains the requested caption and grouping explanation. CSS, branding, colours, navigation and other analytics cards are unchanged.
