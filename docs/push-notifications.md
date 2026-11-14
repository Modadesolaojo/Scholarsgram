# Push notifications and Activity (Stage 14)

**What members get**
- A quiet push for a new direct message, and for a reply to their post or comment. The ping is generic ("New message", "New reply"). It carries no names, no text and no ids.
- The Notifications page (bell) lists replies with the replier's pseudonym. Direct messages keep their own unread badge.
- Settings: Account > Notifications. Per-device on/off, plus separate switches for messages and replies. Muted conversations and blocked people never ping.
- Bursts become one ping (45 seconds per kind), but every reply is still listed in Activity.
- iPhone and iPad only receive pushes after ScholarsGram is added to the Home Screen.

**How it works**
Database triggers on replies and messages call `push_dispatch`, which checks preferences and calls the `push-send` Edge Function through `pg_net` with a private shared secret. The function encrypts a tiny `{t:"dm"|"reply"}` message with Web Push and sends it to the member's devices. Dead devices are removed. The VAPID key pair is created by the function on first use and kept in the private `push_config` table; the private key never leaves the database and the function.

**Setting up a new Supabase project (production)**
1. Apply `20261116000000_stage14_notifications_push.sql`.
2. Deploy `supabase/functions/push-send` with JWT verification turned **off** (it checks the shared secret itself).
3. Tell the database where the function lives (run once, with that project's address):
   `insert into public.push_config (key, value) values ('function_url', 'https://<project-ref>.supabase.co/functions/v1/push-send') on conflict (key) do update set value = excluded.value;`
4. Open the app, turn on notifications on one device, send yourself a message from another account.

Until step 3 is done, nothing is sent and nothing breaks.
