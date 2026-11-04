# Supabase setup: what only you can do (click paths)

Do this on `scholarsgram-test` first, then repeat on `scholarsgram-prod`.

## A. Run the SQL
1. Supabase dashboard -> your project -> **SQL Editor** -> **New query**.
2. Open `supabase/migrations/20261104000100_stage1_auth_profiles.sql`, copy everything, paste, click **Run**. It should say "Success".
3. New query again: paste `20261104000200_stage2_tracker_sync.sql`, **Run**.
4. Check: **Table Editor** should now list `profiles`, `applications`, `application_tasks`, each with a "RLS enabled" label. If any table shows RLS disabled, stop and tell me.

## B. Auth settings
1. **Authentication -> Sign In / Providers -> Email**: turn **Confirm email** ON.
2. In the same place, set the minimum password length to 8 and require letters and numbers if the option is there.
3. **Authentication -> URL Configuration**:
   - **Site URL**: `https://scholarsgram.vercel.app`
   - **Redirect URLs**: add `https://scholarsgram.vercel.app/**` and `http://localhost:5173/**`. Add your Vercel preview address pattern too, or login links from previews will fail.
4. **Authentication -> Emails**: the built-in sender has a very small hourly limit, so real users will not get their verification emails reliably. Before launch, set up your own email sender (custom SMTP) under the SMTP settings. Ask me for steps when you get there.
5. Leave all social logins off for now.

## C. Keys (never paste the wrong one)
1. **Project Settings -> API**.
2. Copy **Project URL** and the **anon public** key. These two are safe to give Codex.
3. **Never** copy or share the **service_role** key anywhere.
4. Vercel -> your project -> **Settings -> Environment Variables**: add `SUPABASE_URL` and `SUPABASE_ANON_KEY` (Production and Preview).

## D. Make yourself the first admin (only after stage 1 works)
1. Sign up in the app and verify your email.
2. **SQL Editor -> New query**, replace the email, **Run**:
   `update public.profiles set role = 'admin' where user_id = (select id from auth.users where email = 'YOUR_EMAIL_HERE');`
3. Do not do this on any account that is not yours.

## E. Run the safety checks
1. Sign up two test accounts in the preview.
2. **Authentication -> Users**: copy each account's **User UID**.
3. Open `supabase/tests/rls_checks.sql`, replace `USER_A_UUID` and `USER_B_UUID` (every occurrence), paste into a **New query**, **Run**.
4. Open the **Results** / messages panel. You should see a line starting with PASS for every check. Any error containing FAIL means do not merge. Send me the message.
