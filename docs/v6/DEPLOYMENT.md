# ScholarsGram v6 — Deployment

## 1. Environments

| Env | Hosting | Database | Purpose |
|---|---|---|---|
| Preview | Vercel preview per PR | Supabase branch (or staging project) | Review each PR |
| Staging | Vercel `staging` branch | Staging Supabase project | Final checks with realistic data |
| Production | scholarsgram.vercel.app | Production Supabase | Users |

Confirm which adapter is live (Vercel functions vs Netlify functions). Keep shared handler code in one place and make both adapters thin wrappers.

## 2. Environment variables

| Name | Where | Notes |
|---|---|---|
| `SUPABASE_URL` | client + server | Public |
| `SUPABASE_ANON_KEY` | client | Public; RLS protects data |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Never in client bundles or logs |
| `FEATURE_DMS` | server → client config | `false` until PR 6 passes QA |
| `FEATURE_STORIES` | server → client config | Hub success stories |
| `ADMIN_EMAILS` (optional) | server | Bootstrap only; real role lives in `profiles.role` |

Production must set `CONFIG.demo = false` (no simulated peers, no demo login, no sample data).

## 3. Database rollout

1. Adapt `supabase/drafts/v5_schema_draft.sql` into a timestamped migration in `supabase/migrations/`.
2. Apply to a Supabase branch. Record row counts for `community_profiles`, `community_posts`, `community_replies`, `community_likes`, `reports`, `blocks`, `hub_submissions`, `applications` before and after.
3. Run RLS tests (owner-only, members-only, admin-only, anonymity).
4. Apply to staging; run the QA checklist.
5. Take a production backup (Point-in-time recovery or `pg_dump`), then apply.
6. Enable Realtime for the tables listed at the end of the draft SQL.
7. Set the first admin: `update profiles set role = 'admin' where user_id = '<uuid>';` from the SQL editor (service role).

## 4. App rollout

1. Merge PRs in order (0 → 9). Each gets a Vercel preview.
2. Feature flags: ship Cohorts with `FEATURE_DMS=false`; turn DMs on after QA.
3. Add security headers in `vercel.json`:

```json
{
  "headers": [{
    "source": "/(.*)",
    "headers": [
      { "key": "Content-Security-Policy", "value": "default-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; img-src 'self' data: blob: https://*.supabase.co; style-src 'self' 'unsafe-inline'; script-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'" },
      { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
      { "key": "X-Content-Type-Options", "value": "nosniff" },
      { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" }
    ]
  }]
}
```

4. Cache static assets with long max-age and hashed filenames if you add a build step; otherwise keep `index.html` no-cache.

## 3a. v6 storage and flags

- Buckets: `avatars` (public read, owner write, 256 KB, webp/jpeg), `stories` (private until published, 1 MB). Library stores text only, no bucket needed.
- Self-host SheetJS (`xlsx.mini.min.js` 0.20.3) and pdf.js (3.11.174 + worker) under `/vendor` and update `LIBS` in `js/listtools.js`, so the CSP can stay `script-src 'self'`.
- Seed `feature_flags` (`library` on, beta only).
- If you add Paystack Popup later, extend the CSP as described in `docs/payments/PAYMENTS.md`.

## 4a. Paystack donations

Full guide: `docs/payments/PAYMENTS.md`. Quick version:

1. Create a Paystack account (business or starter) and a **Payment Page** (Dashboard → Payments → Payment Pages). Let the payer choose the amount.
2. Copy the page link (e.g. `https://paystack.shop/pay/scholarsgram`) into `CONFIG.support.paystackUrl` (or an env-driven config).
3. Nothing else is needed for the first version: no keys in the app, no webhooks. If you later want a supporters list or receipts in-app, add a server function that verifies Paystack webhooks with the secret key (server-only).

## 5. Release checklist

- [ ] PR 0 identity fix verified in production responses (browser network tab shows no `author_id`)
- [ ] Guest tracker works in a fresh private window
- [ ] Sign up → verify → eligibility → Hub submit → admin approve → publish → visible in Hub
- [ ] Cohorts onboarding → post → reply → report → admin moderation
- [ ] DMs (when enabled): request, accept, send, edit, unsend, block
- [ ] `/admin` returns "no access" for a non-admin even when typed directly
- [ ] Lighthouse: Performance ≥ 85 mobile, Accessibility ≥ 90
- [ ] Error monitoring and uptime check on
- [ ] Rollback plan: previous Vercel deployment + database backup ready

## 6. Monitoring

- Supabase logs for RPC errors and RLS denials.
- Weekly: open reports, Hub queue age, sign-up funnel, DM report rate.
