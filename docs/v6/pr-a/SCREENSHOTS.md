# PR A screenshots

Baseline: main e1887a4be74125ee396c53a9c6283799ec6c75c8. Fixed local guest fixture; no production records or authenticated account. Reduced motion, fixed time and deterministic randomness. The seven unchanged screen pairs at each width are byte-identical; pipeline-menu differs only by the authorized Mark all as done row. Undo-toast captures show the authorized new toast and the rule result. No CSS, branding, spacing or form structure changes.

| Width | Screen | Before | After |
| --- | --- | --- | --- |
| 1320 | list | [Before](screenshots/before-1320-list.jpg) | [After](screenshots/after-1320-list.jpg) |
| 1320 | board | [Before](screenshots/before-1320-board.jpg) | [After](screenshots/after-1320-board.jpg) |
| 1320 | pipeline-overview | [Before](screenshots/before-1320-pipeline-overview.jpg) | [After](screenshots/after-1320-pipeline-overview.jpg) |
| 1320 | analytics | [Before](screenshots/before-1320-analytics.jpg) | [After](screenshots/after-1320-analytics.jpg) |
| 1320 | application | [Before](screenshots/before-1320-application.jpg) | [After](screenshots/after-1320-application.jpg) |
| 1320 | application-edit | [Before](screenshots/before-1320-application-edit.jpg) | [After](screenshots/after-1320-application-edit.jpg) |
| 1320 | requirement-edit | [Before](screenshots/before-1320-requirement-edit.jpg) | [After](screenshots/after-1320-requirement-edit.jpg) |
| 1320 | pipeline-menu | [Before](screenshots/before-1320-pipeline-menu.jpg) | [After](screenshots/after-1320-pipeline-menu.jpg) |
| 390 | list | [Before](screenshots/before-390-list.jpg) | [After](screenshots/after-390-list.jpg) |
| 390 | board | [Before](screenshots/before-390-board.jpg) | [After](screenshots/after-390-board.jpg) |
| 390 | pipeline-overview | [Before](screenshots/before-390-pipeline-overview.jpg) | [After](screenshots/after-390-pipeline-overview.jpg) |
| 390 | analytics | [Before](screenshots/before-390-analytics.jpg) | [After](screenshots/after-390-analytics.jpg) |
| 390 | application | [Before](screenshots/before-390-application.jpg) | [After](screenshots/after-390-application.jpg) |
| 390 | application-edit | [Before](screenshots/before-390-application-edit.jpg) | [After](screenshots/after-390-application-edit.jpg) |
| 390 | requirement-edit | [Before](screenshots/before-390-requirement-edit.jpg) | [After](screenshots/after-390-requirement-edit.jpg) |
| 390 | pipeline-menu | [Before](screenshots/before-390-pipeline-menu.jpg) | [After](screenshots/after-390-pipeline-menu.jpg) |

[Undo toast 1320px](screenshots/after-1320-undo-toast.jpg) · [Undo toast 390px](screenshots/after-390-undo-toast.jpg)

## Owner overdue correction

Baseline is the previous PR #7 head 8da0f0c11209f9be5754b08a68e172ccfe0df096. The deterministic guest fixture contains an existing Submitted record with a past deadline and an Awaiting decision record with an upcoming deadline, both with unfinished pre/post requirements. Only the requested data-dependent warnings, counts, reminder membership and export urgency change; existing screen structure/style and raw records remain. Unchanged Planning/Preparing/form/menu captures above are retained.

| Width | Changed display | Before | After |
| --- | --- | --- | --- |
| 1320 | list-dashboard | [Before](overdue-screenshots/before-1320-list-dashboard.jpg) | [After](overdue-screenshots/after-1320-list-dashboard.jpg) |
| 1320 | board | [Before](overdue-screenshots/before-1320-board.jpg) | [After](overdue-screenshots/after-1320-board.jpg) |
| 1320 | pipeline | [Before](overdue-screenshots/before-1320-pipeline.jpg) | [After](overdue-screenshots/after-1320-pipeline.jpg) |
| 1320 | analytics | [Before](overdue-screenshots/before-1320-analytics.jpg) | [After](overdue-screenshots/after-1320-analytics.jpg) |
| 1320 | application | [Before](overdue-screenshots/before-1320-application.jpg) | [After](overdue-screenshots/after-1320-application.jpg) |
| 1320 | image-export | [Before](overdue-screenshots/before-1320-image-export.jpg) | [After](overdue-screenshots/after-1320-image-export.jpg) |
| 390 | list-dashboard | [Before](overdue-screenshots/before-390-list-dashboard.jpg) | [After](overdue-screenshots/after-390-list-dashboard.jpg) |
| 390 | board | [Before](overdue-screenshots/before-390-board.jpg) | [After](overdue-screenshots/after-390-board.jpg) |
| 390 | pipeline | [Before](overdue-screenshots/before-390-pipeline.jpg) | [After](overdue-screenshots/after-390-pipeline.jpg) |
| 390 | analytics | [Before](overdue-screenshots/before-390-analytics.jpg) | [After](overdue-screenshots/after-390-analytics.jpg) |
| 390 | application | [Before](overdue-screenshots/before-390-application.jpg) | [After](overdue-screenshots/after-390-application.jpg) |
| 390 | image-export | [Before](overdue-screenshots/before-390-image-export.jpg) | [After](overdue-screenshots/after-390-image-export.jpg) |
