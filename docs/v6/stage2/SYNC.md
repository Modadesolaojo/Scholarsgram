# Stage 2: opt-in Tracker cloud copies

Base: merged main 818cd5941faf9e0664010ad164ed8ab08068a285. Read AGENTS.md, routing and the Stage 2 backend instructions, plus both migrations on main. The cycle/history/link migration is absent from main; its exact contents were read at the previously supplied package commit d874581c08e0786b4b124dec3a7539a2b4075b79. The owner states those columns already exist on TEST. Existing migrations are unchanged.

## Scope and consent
No upload occurs until a verified SDK user explicitly chooses records in the existing Review and merge records form. A local started/account/synced flag cannot authenticate or authorize a merge. Verified getUser state and email_confirmed_at gate all table requests. New locally created records remain local even when signed in. Records downloaded from the user's account already have account provenance; their subsequent explicit edits sync automatically. Explicit dev demo mode never initializes this transport, uses separate storage, and seeded records are marked demo. Sample/demo provenance flags are rejected at the write seam and excluded from the picker.

Only applications and their pipeline tasks are mapped. IndexedDB documents, photos, local drafts, account/session data, Sankey snapshot objects and unknown application fields never enter the upload payload. No console logging of tokens, emails, request bodies or application content. Existing save-error logging is reduced to a generic message.

## Mapping and transport
Applications upsert through the existing publishable client, onConflict user_id,local_id; user_id is omitted so the database supplies auth.uid(). Explicit projections return only own application fields/IDs needed for task/link mapping, never ownership IDs or other users' data. Reads rely on RLS, with stable paginated queries for both tables and no user filter. Profiles remain the existing Stage 1 seam.

Deadline/due/completed/created/updated epoch milliseconds convert to ISO at the boundary and back on read. cycleYear -> cycle_year, attempt -> attempt, task key -> task_key. Status history keeps only the newest 50 in the cloud without truncating the full local history or creating stages/times. Inferred flags are retained. Own linked database IDs map back to local IDs on read. Admission records upload first; a linked admission omitted from that merge leaves the cloud link null and is counted in the summary. The local link is preserved. An explicit unlink/relink can later change it.

Consented pending records reserve account capacity as well as already-created rows.

The pipeline uses tracker_replace_tasks after the application upsert returns its own database ID. Inside that SECURITY INVOKER transaction, the owning application is locked and its version checked, stale tasks are removed, and tasks upsert on application_id,local_id with task_key. The pending flag is cleared only after the entire pipeline commits. No RLS policy is relaxed and no ownership column is returned. Existing rows at the application/task quotas remain upsertable; scoped advisory locks prevent concurrent inserts exceeding limits.

A legacy cloud row without local_id gets a stable derived local ID and updates the same database row rather than creating a duplicate. Task order is preserved by position. Unknown local-only fields remain on the original device but are not cloud schema fields.

## New migration — NOT executed
supabase/migrations/20261107165605_stage2_tracker_transport.sql was created by pinned Supabase CLI 3.0.0 using migration new. CLI state is isolated outside the app and telemetry disabled. Only help/migration-new ran; no SQL, database or hosted CLI operation ran.

It is needed because the original server touch trigger overwrote client write times, and separate task writes could otherwise interleave with a newer application version. It adds tracker_write_pending (false for existing rows), replaces only the two Tracker update triggers with an ordered client clock, fixes quota upserts, and adds the guarded pipeline RPC. The general touch_updated_at function remains unchanged for future features. A newer application write prevents an older pipeline from committing.

If the migration is missing, account sync fails closed with Not synced yet and keeps local changes. Production without either public config input remains the same guest app and performs no Tracker table requests.

## Queues, conflicts and failure
Content changes are detected at persist, covering forms/status selectors, board, PR A shortcuts/Undo, requirement edits/removal, linked-proof changes and restore. Only approved account records queue. About 1.5 seconds debounce; failures back off to at most 60 seconds. Online events retry promptly; reload resumes persisted approval/pending state. Invalid data pauses that record with a helpful existing-style toast until corrected.

A local mutation receives its write version when captured, not when a later retry runs. Undo is a new data write but removes the undone history entry exactly as PR B specifies. No synthetic history entry is created. Application fields and pipeline rows are captured together before awaiting a request, so a mid-flight edit becomes a separate consistent write. Database guards refuse older versions; the newer account copy wins and the losing earlier local copy is retained in the device's sync recovery metadata. Equal timestamps use last arrival; a device clock far ahead can therefore dominate until corrected.

An application in the middle of a pipeline transfer is never labelled synced or exposed as a completed cloud copy in another browser. It stays pending until the guarded transaction clears the marker. Synced refers to approved account copies only; unrelated local records retain their This browser indicators.

## Storage/account separation
The existing storage key and v6 envelope remain. Original guest records stay in the persisted apps array. The additive trackerCloud namespace contains per-account caches, approvals, write versions and pending deletions. The visible workspace combines guest records with only the active verified account's cache; a matching local_id is shown once. An unmerged guest collision stays authoritative on device and requires explicit merge before it can upload.

A downloaded account-only cache is retained on disk after sign-out, but hidden when signed out or signed into another account. Original guest copies remain visible. Session changes immediately abort in-flight requests and isolate subsequent work by verified identity. No local token or cached account object can authenticate. Storage events rehydrate the working view without treating another account's cache as new guest records.

Single/bulk/import-Undo deletion explicitly warns that it also removes the cloud copy. The data-layer delete refuses unconfirmed deletion of an approved active account record. Confirmed deletions persist a tombstone and retry only for that account. A newer cloud edit can win over an older queued deletion. Guest/signed-out deletion remains local-only. Restore cannot silently delete cloud copies; explicit cloud deletion is required. Documents are never removed by sync.

## Owner decisions — proposed defaults
- Keep original guest copies and account caches on the device after sign-out; do not delete data. Account-only caches are hidden from other accounts and signed-out views. A shared-device user should understand that original guest records remain visible locally.
- An existing guest/cloud local_id collision displays the guest version once with an account-copy indicator, and never uploads without review. Explicit merge applies timestamp conflict ordering; it cannot silently replace a newer account version.
- Prior merge consent survives refresh for that same account. Later edits made while signed out to the original guest copy can queue when that account next signs in. Signed-out deletion affects only the local guest copy, not the retained account copy.
- Year range outside the database's 2000–2100 limits stays valid guest data but cannot upload until corrected. Validation never clears/rewrites guest data to fit cloud constraints.
- Unselected links stay empty in cloud and retain the local relationship; the summary reports this. Re-link explicitly after the target is in the account.
- Restoring JSON affects guest data and explicit edits; it never implicitly deletes account copies. Missing remote copies are retained on this device and need an explicit merge to be copied back.
- Only the newest 50 recorded history entries transfer; earlier local entries are retained, with overlapping older local history preserved on subsequent reads.
- Equal write timestamps use last arrival; no attempt to infer historical dates or repair device clocks. A losing local edit is kept as recovery metadata without adding a new conflict screen.
- No design suggestions implemented.

## Owner dashboard / verification
1. TEST project -> confirm Stage 1/Stage 2 and cycle/history/link columns exist; inspect own-row RLS policies on applications/application_tasks. Do not change production or use administrative credentials in the frontend.
2. Review and run ONLY the new transport migration on TEST yourself, then use the repository's RLS check instructions. No SQL was run by the agent.
3. Vercel preview -> existing SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must point to TEST. Production can remain unconfigured. Existing Confirm email and Auth redirect settings stay unchanged.
4. Use two existing verified throwaway accounts. For the optional test, supply TEST_SUPABASE_URL, TEST_SUPABASE_PUBLISHABLE_KEY, TEST_SUPABASE_EMAIL_A, TEST_SUPABASE_PASSWORD_A, TEST_SUPABASE_EMAIL_B and TEST_SUPABASE_PASSWORD_B through a private test environment, never in source, screenshots or PR comments.
5. Guest -> add Admission and Scholarship/Grant with a link, plus an unrelated Job. Add a local document and draft. Sign in: no upload. Account -> Review and merge -> select only Admission and Scholarship -> Merge. Verify account/source chips and linked proof task keys.
6. Merge a linked scholarship without its target: summary reports an empty cloud link; local link remains. Export a JSON backup to inspect fields without uploading documents.
7. Edit a merged title/task/status, complete Submit, Undo. Wait for Synced. Leave the Job unmerged: it remains This browser. New local records stay local.
8. Take the browser offline, edit and delete with the cloud warning. Local changes remain, status says Not synced yet. Reconnect and verify retry. Try invalid URL/oversized notes: toast, local retention and no false Synced.
9. Sign out: public landing; guest applications/drafts/documents remain. Sign in as the other account: only that account's cloud copies load. Shared-device guest records remain local, not automatically uploaded.
10. Another browser -> same first account: application/task dates, year, attempt, newest recorded history and own admission link survive. A same-local_id record is shown once.
11. Delete a merged record singly/bulk or Undo a merged import: cloud warning before deletion; cancelling or direct unconfirmed deletion changes neither copy. Intentionally empty account pipelines stay empty on refresh, not regenerated.
12. Verify 1320px/390px before/after captures: guest layouts identical; configured views change only existing source/status chips, merge enable/counts, truthful summary/toast and deletion warning.

## Testing, limitations and rollback
Final local/CI/preview counts and screenshots are recorded in the PR. Mocked clients test actual UI/seams and independent RLS-style per-account stores. The opt-in real-Auth/two-account test uses the native SDK and REST only, cleans up only its generated test records, and skips without all test inputs. It cannot prove the live database/RLS/new migration when skipped. The migration has not been executed or live-validated by the agent.

Revert the frontend PR or deploy the prior frontend. Leave the additive namespace/cache and database guards in place; do not clear localStorage/IndexedDB. Prior code still reads the original guest apps. Account-only downloads remain cached/cloud-side until the Stage 2 frontend is restored. No destructive database rollback. Stage 3 and other shared services are untouched.

## API references verified
- [Upsert and explicit returned-row projection](https://supabase.com/docs/reference/javascript/upsert)
- [Row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)

Validation: PostgreSQL grammar parser checked the new migration and its pipeline INSERT offline; no SQL or PL/pgSQL execution occurred. Guest screenshot pairs are byte-identical. Full stable local suite passed 138 tests with two optional real tests skipped, followed by final targeted in-flight/quota/JSONB-window checks; final-commit CI results are in the PR.
