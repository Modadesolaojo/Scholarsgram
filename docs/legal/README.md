# Legal and policy texts

Shown in the app (no lawyer needed, plain and factual):
- `YOUR_DATA.md` — how ScholarsGram handles your data, in plain words (`#/legal/data`)
- `COMMUNITY_GUIDELINES.md` — community rules (`#/legal/guidelines`)

Not shown, needs legal review first:
- `drafts-not-for-publishing/` — full Terms of Use and Privacy Policy drafts with placeholders.

Keep `YOUR_DATA.md` true: if the app's behaviour changes (analytics, new providers, cloud documents), update it, regenerate `js/legal.js` with `gen_legal.py`, and bump `LEGAL_VERSION` in `js/core.js`.
