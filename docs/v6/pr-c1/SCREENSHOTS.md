# PR C1 screenshot evidence

Baseline: merged PR B/main 196da2164d1c5c982ebb8e4db81546a45e56c68f. Fixed local test fixtures (3, 8 and 15 applications), fixed time, reduced motion, signed-out guest; no production data or backend. Test fixtures are excluded from deployed output.

Only Sankey content and the requested honesty line change. Existing category/status colours, chart card, actions, analytics tiles, other charts and navigation remain. The journey chart scrolls inside its card below 760px; the page itself does not overflow. Export modal structure is unchanged; its generated chart image changes. Empty Tracker/Documents before/after pairs are byte-identical.

| Width | Screen | Before | After |
|---|---|---|---|
| 1320 | analytics-3 | [Before](screenshots/before-1320-analytics-3.jpg) | [After](screenshots/after-1320-analytics-3.jpg) |
| 1320 | analytics-8 | [Before](screenshots/before-1320-analytics-8.jpg) | [After](screenshots/after-1320-analytics-8.jpg) |
| 1320 | analytics-15 | [Before](screenshots/before-1320-analytics-15.jpg) | [After](screenshots/after-1320-analytics-15.jpg) |
| 1320 | image-export | [Before](screenshots/before-1320-image-export.jpg) | [After](screenshots/after-1320-image-export.jpg) |
| 1320 | list | [Before](screenshots/before-1320-list.jpg) | [After](screenshots/after-1320-list.jpg) |
| 1320 | documents | [Before](screenshots/before-1320-documents.jpg) | [After](screenshots/after-1320-documents.jpg) |
| 390 | analytics-3 | [Before](screenshots/before-390-analytics-3.jpg) | [After](screenshots/after-390-analytics-3.jpg) |
| 390 | analytics-8 | [Before](screenshots/before-390-analytics-8.jpg) | [After](screenshots/after-390-analytics-8.jpg) |
| 390 | analytics-15 | [Before](screenshots/before-390-analytics-15.jpg) | [After](screenshots/after-390-analytics-15.jpg) |
| 390 | image-export | [Before](screenshots/before-390-image-export.jpg) | [After](screenshots/after-390-image-export.jpg) |
| 390 | list | [Before](screenshots/before-390-list.jpg) | [After](screenshots/after-390-list.jpg) |
| 390 | documents | [Before](screenshots/before-390-documents.jpg) | [After](screenshots/after-390-documents.jpg) |

Mobile right side of the scrollable chart: [3 applications](screenshots/after-390-chart-right-3.jpg) · [8 applications](screenshots/after-390-chart-right-8.jpg) · [15 applications](screenshots/after-390-chart-right-15.jpg)

The Playwright rendering cases also attach full-page PNG captures for each 3/8/15 fixture at both widths. The committed JPEGs provide permanent PR evidence without changing CI artifact configuration.
