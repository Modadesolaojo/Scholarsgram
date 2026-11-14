# Scholarsgram Alpha Invitations — staging checklist

This change adds **Admin → Alpha invitations**. It uses the saved Supabase Auth **Invite user** email template and supplies `first_name` through Auth user metadata. It does **not** send any invitations merely by merging.

## Before use
1. Deploy `supabase/functions/alpha-invite/index.ts` to **staging** with JWT verification enabled. Confirm the standard Supabase environment secrets are present. Never expose service-role credentials in frontend JS.
2. Ensure the Supabase Auth **Invite user** template has `{{ .Data.first_name }}` and `{{ .ConfirmationURL }}`, and that Auth Site URL/redirects resolve to the correct environment.
3. Sign in as a verified admin. Open `#/admin/invitations`, enter an authorized tester's name and email, and submit. Confirm the invitation email contains the first name and the acceptance link works.
4. Test an ordinary signed-in account, an unauthenticated request, a forged admin role in user metadata, invalid input, a repeat invitation, and a simulated provider failure. None may result in unauthorized invitations. Check Supabase Auth logs for SMTP errors.
5. Confirm demo mode never sends real invites. Check mobile layout, keyboard form submission and screen-reader status feedback.
6. Only after staging passes should you deploy the function to production and test with a consenting internal email. No real tester invites should be sent without a deliberate click.

**Scope:** one-at-a-time invitations, no bulk sender, no exposed invite roster, no schema changes, no automatic merge or deployment. Auth provider rate limits still apply. Existing Supabase Auth controls and invitation validity remain authoritative.
