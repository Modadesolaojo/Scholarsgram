// Authenticated beta welcome delivery via Brevo Transactional Email API.
// Required Supabase secrets: BREVO_API_KEY, BETA_EMAIL_FROM, SUPABASE_URL,
// SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'content-type': 'application/json' } });
const env = (key: string) => Deno.env.get(key) || '';
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const token = /^Bearer (.+)$/i.exec(request.headers.get('authorization') || '')?.[1];
  if (!token) return json({ error: 'Sign in first' }, 401);
  const base = env('SUPABASE_URL'), service = env('SUPABASE_SERVICE_ROLE_KEY'), anon = env('SUPABASE_ANON_KEY');
  const brevo = env('BREVO_API_KEY'), from = env('BETA_EMAIL_FROM');
  if (!base || !service || !anon || !brevo || !from) return json({ error: 'Email service not configured' }, 503);
  const auth = await fetch(base + '/auth/v1/user', { headers: { apikey: anon, authorization: 'Bearer ' + token } });
  if (!auth.ok) return json({ error: 'Invalid session' }, 401);
  const user = await auth.json();
  if (!user?.id || !user?.email || !user.email_confirmed_at) return json({ error: 'Verified email required' }, 403);
  const adminHeaders = { apikey: service, authorization: 'Bearer ' + service, 'content-type': 'application/json' };
  const claim = await fetch(base + '/rest/v1/rpc/beta_welcome_claim', {
    method: 'POST', headers: adminHeaders, body: JSON.stringify({ p_user: user.id })
  });
  if (!claim.ok) return json({ error: 'Unable to queue welcome email' }, 503);
  if (await claim.json() !== true) return json({ status: 'already_sent_or_not_eligible' });
  const name = escapeHtml(String(user.user_metadata?.display_name || 'there').slice(0, 80));
  const body = { sender: { name: 'Scholarsgram', email: from }, to: [{ email: user.email }],
    subject: 'Welcome to Scholarsgram Beta!',
    htmlContent: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;line-height:1.6"><h1>Welcome to Scholarsgram Beta!</h1><p>Hello ' + name + ',</p><p>You now have early access to the Scholarsgram Library: shared CVs, essays and statements, with real application outcomes.</p><p>Explore the Library, share feedback, and help us make it better for future applicants.</p><p><a href="https://scholarsgram.vercel.app/#/hub">Open Scholarsgram Library</a></p><p>Thanks for being an early member,<br>The Scholarsgram Team</p></div>',
    textContent: 'Welcome to Scholarsgram Beta! You now have early access to the Library. Explore: https://scholarsgram.vercel.app/#/hub' };
  let delivered = false;
  try {
    const send = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST', headers: { 'api-key': brevo, 'content-type': 'application/json' }, body: JSON.stringify(body)
    });
    delivered = send.ok;
  } catch { /* mark failed for retry */ }
  const update = await fetch(base + '/rest/v1/beta_welcome_emails?user_id=eq.' + encodeURIComponent(user.id), {
    method: 'PATCH', headers: { ...adminHeaders, Prefer: 'return=minimal' },
    body: JSON.stringify(delivered ? { status: 'sent', sent_at: new Date().toISOString() } : { status: 'failed' })
  });
  if (!update.ok) return json({ error: 'Delivery status could not be recorded' }, 503);
  return delivered ? json({ status: 'sent' }) : json({ error: 'Email delivery failed; retry available' }, 502);
});
