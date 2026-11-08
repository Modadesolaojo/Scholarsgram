# Stage 2 screenshots

Baseline: main 818cd5941faf9e0664010ad164ed8ab08068a285. 1320px/390px, fixed clock, seeded visual randomness, reduced motion and test-only records. Account screens use the mocked Supabase SDK/independent store; no production/test-project data or real credentials appear. Before has Stage 1 only; after explicitly merges two of three applications.

All eight guest states at both widths are byte-identical, including the existing login autofocus after matching focus. Configured changes are limited to the permitted existing-style source/sync chips, real merge enable/counts, and the explicit cloud deletion warning. No CSS, branding, layout redesign or navigation change.

| Width | State | Before | After |
|---|---|---|---|
| 1320 | guest-list | [Before](screenshots/before-1320-guest-list.jpg) | [After](screenshots/after-1320-guest-list.jpg) |
| 1320 | guest-board | [Before](screenshots/before-1320-guest-board.jpg) | [After](screenshots/after-1320-guest-board.jpg) |
| 1320 | guest-pipeline | [Before](screenshots/before-1320-guest-pipeline.jpg) | [After](screenshots/after-1320-guest-pipeline.jpg) |
| 1320 | guest-application | [Before](screenshots/before-1320-guest-application.jpg) | [After](screenshots/after-1320-guest-application.jpg) |
| 1320 | guest-analytics | [Before](screenshots/before-1320-guest-analytics.jpg) | [After](screenshots/after-1320-guest-analytics.jpg) |
| 1320 | guest-documents | [Before](screenshots/before-1320-guest-documents.jpg) | [After](screenshots/after-1320-guest-documents.jpg) |
| 1320 | guest-login | [Before](screenshots/before-1320-guest-login.jpg) | [After](screenshots/after-1320-guest-login.jpg) |
| 1320 | guest-landing | [Before](screenshots/before-1320-guest-landing.jpg) | [After](screenshots/after-1320-guest-landing.jpg) |
| 1320 | account-before-merge | [Before](screenshots/before-1320-account-before-merge.jpg) | [After](screenshots/after-1320-account-before-merge.jpg) |
| 1320 | merge-selection | [Before](screenshots/before-1320-merge-selection.jpg) | [After](screenshots/after-1320-merge-selection.jpg) |
| 1320 | account-list | [Before](screenshots/before-1320-account-list.jpg) | [After](screenshots/after-1320-account-list.jpg) |
| 1320 | account-board | [Before](screenshots/before-1320-account-board.jpg) | [After](screenshots/after-1320-account-board.jpg) |
| 1320 | account-pipeline | [Before](screenshots/before-1320-account-pipeline.jpg) | [After](screenshots/after-1320-account-pipeline.jpg) |
| 1320 | account-application | [Before](screenshots/before-1320-account-application.jpg) | [After](screenshots/after-1320-account-application.jpg) |
| 1320 | account-after-merge | [Before](screenshots/before-1320-account-after-merge.jpg) | [After](screenshots/after-1320-account-after-merge.jpg) |
| 1320 | cloud-delete-confirm | [Before](screenshots/before-1320-cloud-delete-confirm.jpg) | [After](screenshots/after-1320-cloud-delete-confirm.jpg) |
| 1320 | not-synced | [Before](screenshots/before-1320-not-synced.jpg) | [After](screenshots/after-1320-not-synced.jpg) |
| 390 | guest-list | [Before](screenshots/before-390-guest-list.jpg) | [After](screenshots/after-390-guest-list.jpg) |
| 390 | guest-board | [Before](screenshots/before-390-guest-board.jpg) | [After](screenshots/after-390-guest-board.jpg) |
| 390 | guest-pipeline | [Before](screenshots/before-390-guest-pipeline.jpg) | [After](screenshots/after-390-guest-pipeline.jpg) |
| 390 | guest-application | [Before](screenshots/before-390-guest-application.jpg) | [After](screenshots/after-390-guest-application.jpg) |
| 390 | guest-analytics | [Before](screenshots/before-390-guest-analytics.jpg) | [After](screenshots/after-390-guest-analytics.jpg) |
| 390 | guest-documents | [Before](screenshots/before-390-guest-documents.jpg) | [After](screenshots/after-390-guest-documents.jpg) |
| 390 | guest-login | [Before](screenshots/before-390-guest-login.jpg) | [After](screenshots/after-390-guest-login.jpg) |
| 390 | guest-landing | [Before](screenshots/before-390-guest-landing.jpg) | [After](screenshots/after-390-guest-landing.jpg) |
| 390 | account-before-merge | [Before](screenshots/before-390-account-before-merge.jpg) | [After](screenshots/after-390-account-before-merge.jpg) |
| 390 | merge-selection | [Before](screenshots/before-390-merge-selection.jpg) | [After](screenshots/after-390-merge-selection.jpg) |
| 390 | account-list | [Before](screenshots/before-390-account-list.jpg) | [After](screenshots/after-390-account-list.jpg) |
| 390 | account-board | [Before](screenshots/before-390-account-board.jpg) | [After](screenshots/after-390-account-board.jpg) |
| 390 | account-pipeline | [Before](screenshots/before-390-account-pipeline.jpg) | [After](screenshots/after-390-account-pipeline.jpg) |
| 390 | account-application | [Before](screenshots/before-390-account-application.jpg) | [After](screenshots/after-390-account-application.jpg) |
| 390 | account-after-merge | [Before](screenshots/before-390-account-after-merge.jpg) | [After](screenshots/after-390-account-after-merge.jpg) |
| 390 | cloud-delete-confirm | [Before](screenshots/before-390-cloud-delete-confirm.jpg) | [After](screenshots/after-390-cloud-delete-confirm.jpg) |
| 390 | not-synced | [Before](screenshots/before-390-not-synced.jpg) | [After](screenshots/after-390-not-synced.jpg) |

Before merge-selection is a read-only capture of the existing dialog (its production action was disabled before Stage 2); it performs no simulated merge. The after dialog uses the real new seam with test transport. The remaining local Job stays This browser; Admission/Scholarship show Account. Offline edits show Not synced yet, never Synced. Documents remain browser-only.


## Revision follow-up in the same PR

Baseline for these 16 additional captures: PR #11 commit 291440f9b74160453f913d0b253ecd8b458cef03, compared with the revised transport. Fixed clock, same seed/fixture, existing desktop/mobile styles. Guest list pairs are byte-identical at both widths; account list pairs look the same (mobile byte-identical). The conflict UI is intentionally different: pending local edit + Review toast + existing-style confirmation replace the old silent cloud adoption. The old version had no conflict review modal, so its review baseline is the normal post-conflict list, not a fabricated modal. No live data or credentials.

| Width | State | Before | After |
|---|---|---|---|
| 1320 | guest-list | [Before](screenshots/revision-before-1320-guest-list.jpg) | [After](screenshots/revision-after-1320-guest-list.jpg) |
| 1320 | account-list | [Before](screenshots/revision-before-1320-account-list.jpg) | [After](screenshots/revision-after-1320-account-list.jpg) |
| 1320 | conflict-list | [Before](screenshots/revision-before-1320-conflict-list.jpg) | [After](screenshots/revision-after-1320-conflict-list.jpg) |
| 1320 | conflict-review | [Before](screenshots/revision-before-1320-conflict-review.jpg) | [After](screenshots/revision-after-1320-conflict-review.jpg) |
| 390 | guest-list | [Before](screenshots/revision-before-390-guest-list.jpg) | [After](screenshots/revision-after-390-guest-list.jpg) |
| 390 | account-list | [Before](screenshots/revision-before-390-account-list.jpg) | [After](screenshots/revision-after-390-account-list.jpg) |
| 390 | conflict-list | [Before](screenshots/revision-before-390-conflict-list.jpg) | [After](screenshots/revision-after-390-conflict-list.jpg) |
| 390 | conflict-review | [Before](screenshots/revision-before-390-conflict-review.jpg) | [After](screenshots/revision-after-390-conflict-review.jpg) |
