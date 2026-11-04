# How to install this into your repo

Do this in `Modadesolaojo/Applyflow` on a **new branch**, so the live site keeps running until you're happy.

1. On GitHub: create a branch `v6` from `main`.
2. Unzip this package into the repo root on that branch. When asked, **replace** existing files with the same names (`index.html`, `README.md`, `js/app.js`, etc.).
   - If you already have an `AGENTS.md` or `.vercelignore`, replace them too.
3. Commit and push. Vercel builds a preview link for the branch: it should look exactly like the v6 preview you tested.
4. Give Codex PR 1 from `docs/v6/INTEGRATION_PLAN.md` on that branch. It removes the old frontend files and keeps your Supabase and server code.
5. Continue PR by PR. Merge `v6` into `main` when PRs 1–6 are done and you're ready to beta test.

## Already installed v5?

Unzip v6 over the same branch and let it replace files. Delete the old `docs/v5/` folder (it moved to `docs/v6/`). Your browser data migrates automatically the first time v6 loads (`scholarsgram_v5` → `scholarsgram_v6`).
