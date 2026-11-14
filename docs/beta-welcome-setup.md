# Beta welcome email — Brevo (not deployed)

This PR adds a one-time welcome email after a verified user joins the **Library beta**. It does not replace Supabase Auth verification or password-reset email. No email is sent in demo mode.

## Setup before enabling

1. Apply the SQL migration to a staging Supabase project and review its access controls.
2. In Brevo, create and verify a transactional sender address. A custom authenticated domain is recommended for public rollout; it is not required to review this PR.
3. Configure these Supabase **Edge Function secrets** in staging: `BREVO_API_KEY`, `BETA_EMAIL_FROM`. Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in supported deployments; verify they are present.
4. Deploy the `beta-welcome` Edge Function with JWT verification enabled. Never put Brevo credentials in browser JS or the repository.
5. Test with a verified, beta-eligible staging account: first join sends one email; repeated invocations do not; leaving and rejoining do not resend; unverified or non-beta users cannot trigger delivery; Brevo failure records a retryable failure.
6. Check the Brevo transactional log and inbox delivery. Do not deploy to production until staging verification passes.

**Known limitation:** A rare crash after Brevo accepts an email but before the database marks it sent can result in a duplicate on retry. Full exactly-once delivery needs provider-side idempotency or reconciliation. This is an alpha-sized implementation, not a marketing campaign tool.

**Push notifications are not part of this PR.** They require VAPID key management, service worker push handling, per-device subscription storage, user opt-in, and server-side triggers for DMs, replies and deadlines.
