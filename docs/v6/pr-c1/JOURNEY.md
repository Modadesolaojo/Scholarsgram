# PR C1: recorded journey model and chart
Base: merged PR B/main 196da2164d1c5c982ebb8e4db81546a45e56c68f. Read AGENTS.md, routing, backend instructions and PR C from the exact docs-package commit d874581c08e0786b4b124dec3a7539a2b4075b79 (spec is still absent from main). Current C1 instructions govern scope.

## Pure model
buildJourney(apps) returns paths (category + journey node IDs), aggregate nodes/links and the unrecorded count. It reads only input values and fixed status/category definitions, does not read S, time, storage, documents or the network, and does not alter applications. History stays in append order, never sorted by guessed timestamps. Repeated Submitted/Awaiting/Interview stages collapse to one milestone; the latest current status supplies the terminal branch. No programme names, IDs, notes, emails, dates or attempt/year values enter chart/share geometry.

Applied is the owner's grouped milestone: a recorded Submitted/Awaiting/Interview/outcome, or that current status, qualifies. It is not a fabricated history entry or timestamp. Interview requires an actual history entry or a current Interview. Offer/Waitlisted/Rejected with only one inferred entry go through Stage not recorded, never Interview. Missing history uses the same conservative gap for those outcomes without modifying data. A recorded Interview in a multi-entry history is respected even when another entry is inferred.

Current Planning/Preparing ends at In preparation; any earlier recorded Applied/Interview milestone remains visible. A withdrawal before any recorded applied/later stage goes category -> Withdrawn. A withdrawal after submission goes Applied -> Withdrawn; a recorded interview adds Interview. Historical outcomes are not used as extra current outcomes. No statusHistory entries are created or migrated by C1.

## Rendering and existing exports
Categories remain start nodes. Columns are category -> Applied -> Interview/Stage not recorded -> current terminal branch. In preparation is terminal so a return from Interview can be shown left-to-right without cycles. Nodes/links use existing colour classes and proportional counts. Mobile has keyboard-focusable horizontal scrolling inside the chart card; the surrounding layout/CSS files are unchanged. The requested honesty text replaces the existing page subtitle; only chart explanatory text/Year control/gap note change otherwise.

Year reuses S.tr.year and the existing delegated filter handler; all years by default. Only the Sankey and its image/share data use that filter in Analytics. Existing overall metrics, by-status/category bars and deadline risk remain all-record calculations, with their existing copy. A zero-match year retains its selector option and shows an empty chart; All years restores it.

PNG uses the existing standalone SVG -> canvas path; the subtitle counts the same filtered apps as the chart. Progress post payloads keep only category/current status and status/inferred history entries, stripping times and private fields. Existing pair-array posts remain readable as inferred current-status-only data. The shared chart preview and post use the same renderer. The existing production service gate still disables cohort posting; no successful posting or session is simulated or re-enabled. No standalone snapshot creation or programme-name start nodes (C2).

## Owner decisions: proposed defaults
- A return to Preparing keeps recorded milestones and ends at In preparation; it does not erase history or claim a pending decision.
- Withdrawing before any recorded application/submission does not claim Applied. A current Withdrawn alone does not establish earlier submission.
- Missing/empty history on old imported outcome records gets the conservative Stage not recorded presentation, never a data write. The current status is the latest state if malformed imports disagree with their history.
- Only the three specified inferred outcomes get Stage not recorded. Current Interview is direct evidence of Interview; inferred Submitted/Awaiting show Applied/Awaiting outcome without inventing an Interview.
- Chart Year filters only the journey/export; other Analytics metrics retain their existing all-record scope.
- The unrecorded note appears below on-page charts; exported images retain the explicit Stage not recorded node. Privacy copy in the existing share chart preview says recorded stages rather than current stages to match its actual sanitized payload.
- No new design suggestions implemented.

## Owner clicks
1. Guest Tracker -> Analytics: check Built from the stages you recorded, categories on the left, and All years. No new login wall.
2. Add Planning/Preparing: only In preparation. Move Submitted -> Awaiting: one Applied milestone and Awaiting outcome.
3. Move directly Submitted -> Offer: Applied -> Offer, no Interview. On a different app record Interview -> Offer: Interview appears.
4. Open an old inferred Offer/Rejected/Waitlisted: Applied -> Stage not recorded -> outcome, with the explanatory note.
5. Withdraw one app from Planning, one from Submitted, one after Interview. Only genuinely established milestones appear.
6. Move a recorded Interview app back to Preparing: recorded Applied/Interview -> In preparation, no invented outcome.
7. Choose a year in Tracker, then Analytics; chart shares it. Change it in the chart, refresh after save, choose an empty year if retained, then All years.
8. Download image: generated PNG uses the chosen year's counts and actual journey nodes, with the same modal/save controls. On mobile scroll the chart to the right; page navigation stays unchanged.
9. Share as a signed-out guest: existing unavailable gate remains. Existing local Progress chart data and legacy pairs render through the new chart with no private field leakage.
10. Check 3/8/15 fixture screenshots at both widths, plus Tracker/Documents unchanged pairs.

## Validation and rollback
28 new tests: status paths; withdrawal from each preceding stage; no interview; inferred/missing/repeated histories; back to Preparing; pure empty aggregation; both widths at 3/8/15; Year/refresh/zero-match; actual PNG encoding; sanitized/legacy share rendering and unchanged production gate. Full-suite/CI/preview results are recorded in the PR.

No schema/SQL/Auth/backend changes, new network dependencies, storage migration or reset. Real local applications/history/documents remain untouched. Revert this frontend PR or restore the previous deployment; no storage or database rollback. C2 and backend work are deferred.
