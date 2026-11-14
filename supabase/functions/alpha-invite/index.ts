// Supabase Edge Function: personalized Scholarsgram Alpha invitations.
// JWT verification must remain enabled. No service-role key is sent to the browser.
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS' }
});
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return json({});
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const base = Deno.env.get('SUPABASE_URL'), anon = Deno.env.get('SUPABASE_ANON_KEY'), service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!base || !anon || !service) return json({ error: 'Service not configured' }, 503);
  const token = /^Bearer (.+)$/i.exec(req.headers.get('authorization') || '')?.[1];
  if (!token) return json({ error: 'Sign in required' }, 401);
  const auth = await fetch(base + '/auth/v1/user', { headers: { apikey: anon, authorization: 'Bearer ' + token } });
  if (!auth.ok) return json({ error: 'Invalid session' }, 401);
  const user = await auth.json();
  if (!user?.id || !user.email_confirmed_at) return json({ error: 'Verified admin account required' }, 403);
  // Authorize with the EXISTING server-side admin_overview RPC, which checks public.is_admin().
  // Never trust a role supplied by the caller or editable user metadata.
  const admin = await fetch(base + '/rest/v1/rpc/admin_overview', {
    method: 'POST', headers: { apikey: anon, authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: '{}'
  });
  if (!admin.ok) return json({ error: 'Administrator access required' }, 403);
  let payload: { first_name?: unknown; email?: unknown };
  try { payload = await req.json(); } catch { return json({ error: 'Invalid request' }, 400); }
  const first = typeof payload.first_name === 'string' ? payload.first_name.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!/^[\p{L}][\p{L} .'-]{0,59}$/u.test(first) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return json({ error: 'Valid first name and email required' }, 400);
  // Supabase Auth sends the Invite user template through configured SMTP.
  const invite = await fetch(base + '/auth/v1/invite', {
    method: 'POST', headers: { apikey: service, authorization: 'Bearer ' + service, 'content-type': 'application/json' },
    body: JSON.stringify({ email, data: { first_name: first } })
  });
  if (!invite.ok) {
    // Do not reveal whether a particular email already has an account.
    return json({ error: 'Invitation could not be sent. Check Auth logs for details.' }, invite.status === 429 ? 429 : 400);
  }
  return json({ ok: true });
});
