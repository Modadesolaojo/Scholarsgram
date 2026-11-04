# ScholarsGram

Track every application, find reviewed opportunities, and apply alongside people one step ahead of you.

- **Tracker**: applications, list import (CSV, Excel, PDF, paste), pipeline checklists with a recommended next action, analytics (shareable Sankey), selection export and sharing, local documents. No account needed.
- **Applications Hub**: reviewed opportunities, events, live sessions, success stories, and the beta Library of winning documents.
- **Cohorts**: one room per opportunity, ranked advice from people one step ahead, direct messages, profile photos, pseudonyms you choose.
- **Admin**: overview, what people track, Hub review and featured stories, moderation, feedback, beta flags and Library review.

## Run locally
```bash
python3 -m http.server 5173
# open http://localhost:5173
```
No build step. Vanilla HTML, CSS and JavaScript.

## For contributors and coding agents
Read **`AGENTS.md`** first. This frontend is the approved app: connect it to Supabase, don't redesign it.
Version: **v6**. Docs: `docs/v6/`, payments guide: `docs/payments/PAYMENTS.md`, mascot: `brand/mascot/` (spec, design system, data model, API, security, deployment, QA). Database draft: `supabase/drafts/`.
