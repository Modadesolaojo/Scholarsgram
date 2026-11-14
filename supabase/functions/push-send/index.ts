// push-send: sends GENERIC web-push pings (no names, no text, no ids) for new messages and replies.
// - action "key":  returns the public VAPID key (creates the key pair on first use; the private key never leaves the database).
// - action "send": called only by database triggers, which prove themselves with the shared secret in push_config.
// Deploy with verify_jwt = false (the "key" action is public by nature; "send" checks the shared secret itself).
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function config(): Promise<Record<string, string>> {
  const { data, error } = await db.from('push_config').select('key,value');
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r: { key: string; value: string }) => [r.key, r.value]));
}

async function vapid(): Promise<{ publicKey: string; privateKey: string }> {
  let c = await config();
  if (!c.vapid_public || !c.vapid_private) {
    const k = webpush.generateVAPIDKeys();
    // ignoreDuplicates: if two requests race, the first pair wins and both then read it back
    await db.from('push_config').upsert([{ key: 'vapid_public', value: k.publicKey }, { key: 'vapid_private', value: k.privateKey }], { onConflict: 'key', ignoreDuplicates: true });
    c = await config();
  }
  return { publicKey: c.vapid_public, privateKey: c.vapid_private };
}

const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { return json({ error: 'bad request' }, 400); }

  try {
    if (body.action === 'key') return json({ publicKey: (await vapid()).publicKey });

    if (body.action === 'send') {
      const c = await config();
      const given = req.headers.get('x-push-secret') ?? '';
      if (!c.hook_secret || !same(given, c.hook_secret)) return json({ error: 'forbidden' }, 403);
      const kind = body.kind === 'dm' ? 'dm' : body.kind === 'reply' ? 'reply' : null;
      const user = typeof body.user_id === 'string' ? body.user_id : '';
      if (!kind || !/^[0-9a-f-]{36}$/.test(user)) return json({ error: 'bad request' }, 400);
      const keys = await vapid();
      webpush.setVapidDetails('https://scholarsgram.vercel.app', keys.publicKey, keys.privateKey);
      const { data: subs } = await db.from('push_subscriptions').select('id,endpoint,p256dh,auth,failures').eq('user_id', user);
      let sent = 0, gone = 0, failed = 0;
      await Promise.all((subs ?? []).map(async (s: { id: number; endpoint: string; p256dh: string; auth: string; failures: number }) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ t: kind }), { TTL: 3600, urgency: 'normal', topic: kind });
          sent++; await db.from('push_subscriptions').update({ last_ok_at: new Date().toISOString(), failures: 0 }).eq('id', s.id);
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) { gone++; await db.from('push_subscriptions').delete().eq('id', s.id); }
          else { failed++; if (s.failures + 1 >= 5) await db.from('push_subscriptions').delete().eq('id', s.id); else await db.from('push_subscriptions').update({ failures: s.failures + 1 }).eq('id', s.id); }
        }
      }));
      return json({ sent, gone, failed });
    }
    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    console.error('push-send failed', (e as Error).message);
    return json({ error: 'server error' }, 500);
  }
});
