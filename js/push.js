/* =====================================================================
   ScholarsGram v6 · push.js — Activity feed + web push (production only)
   Push pings are generic ("new message", "someone replied"): no names, no text, no ids.
   Sender: the push-send Edge Function. This file: device registration, preferences and the Activity feed.
   ===================================================================== */

/* ---------- Activity (replies and direct mock invitations) ---------- */
const notifCloud = {
  at: 0, busy: false, loaded: false, err: '', owner: null,
  ok: () => !CONFIG.demo && hubCloud.client() && signedIn() && S.account?.eligible && S.me,
  async load(force) {
    const me = AUTH_SERVICE.user?.id || null;
    if (notifCloud.owner !== me) { notifCloud.owner = me; Object.assign(notifCloud, { at: 0, loaded: false, err: '' }); S.notifs = []; }
    if (!notifCloud.ok() || notifCloud.busy || (!force && Date.now() - notifCloud.at < 20000)) return;
    notifCloud.busy = true; notifCloud.at = Date.now(); const rev = AUTH_SERVICE.revision;
    try {
      const r = await hubCloud.rpc('notifications_list');
      if (rev !== AUTH_SERVICE.revision) { notifCloud.busy = false; return; }
      const before = S.notifs.filter(n => !n.read).length;
      // stored oldest first (the page shows newest first)
      S.notifs = r.items.slice().reverse().map(n => ({ id: n.id, alias: n.alias, postId: n.postId, challengeId: n.challengeId, at: n.at, read: n.read, preview: '',
        text: n.challengeId ? 'challenged you to a mock' : n.onComment ? 'replied to your comment' : 'replied to your post' }));
      notifCloud.loaded = true; notifCloud.err = '';
      if (r.unread !== before || route().v === 'notifications') renderShell(route());
    } catch (e) { notifCloud.err = hubMsg(e); }
    notifCloud.busy = false;
    if (route().v === 'notifications') render();
  },
  async markRead() {
    if (!notifCloud.ok()) return;
    try { await hubCloud.rpc('notifications_read'); S.notifs.forEach(n => { n.read = true; }); renderShell(route()); } catch { /* shown as unread again on the next refresh */ }
  },
  tick() { if (document.visibilityState === 'visible') notifCloud.load(); }
};
if (!CONFIG.demo) {
  setInterval(() => notifCloud.tick(), 60000);
  document.addEventListener('visibilitychange', () => notifCloud.tick());
  navigator.serviceWorker?.addEventListener?.('message', e => { if (e.data?.type === 'sg-open') notifCloud.load(true); });
  setTimeout(() => notifCloud.tick(), 2500);
}
ACTIONS['retry-notifs'] = () => { notifCloud.err = ''; notifCloud.load(true); render(); };

/* ---------- web push on this device ---------- */
const redrawAcct = () => { if (document.getElementById('acT')) drawAccount(); };
const pushCloud = {
  loaded: false, busy: false, prefs: null, sub: null, perm: 'default', err: '',
  supported: () => !CONFIG.demo && !!hubCloud.client() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  b64: s => { const p = '='.repeat((4 - s.length % 4) % 4), raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); },
  async load() {
    if (!pushCloud.supported() || !signedIn() || pushCloud.busy) return;
    pushCloud.busy = true; pushCloud.perm = Notification.permission;
    try {
      const reg = await navigator.serviceWorker.ready; pushCloud.sub = await reg.pushManager.getSubscription();
      pushCloud.prefs = await hubCloud.rpc('push_prefs_get'); pushCloud.loaded = true; pushCloud.err = '';
    } catch (e) { pushCloud.err = hubMsg(e); }
    pushCloud.busy = false; redrawAcct();
  },
  async enable() {
    if (pushCloud.busy) return; pushCloud.busy = true; pushCloud.err = ''; redrawAcct();
    try {
      const perm = await Notification.requestPermission(); pushCloud.perm = perm;
      if (perm !== 'granted') throw new Error(perm === 'denied' ? 'Notifications are blocked for this site in your browser settings.' : 'Notifications were not turned on.');
      const { data, error } = await hubCloud.client().functions.invoke('push-send', { body: { action: 'key' } });
      if (error || !data?.publicKey) throw new Error('Notifications are not available right now. Please try again later.');
      const reg = await navigator.serviceWorker.ready, key = pushCloud.b64(data.publicKey);
      let sub = await reg.pushManager.getSubscription();
      if (sub && sub.options?.applicationServerKey && Buffer_neq(sub.options.applicationServerKey, key)) { await sub.unsubscribe(); sub = null; }
      sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const j = sub.toJSON();
      await hubCloud.rpc('push_subscribe', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
      pushCloud.sub = sub; pushCloud.prefs = await hubCloud.rpc('push_prefs_get');
      toast('Notifications are on for this device', 'bell');
    } catch (e) { pushCloud.err = e?.message && !e.code ? e.message : hubMsg(e); }
    pushCloud.busy = false; redrawAcct();
  },
  async disable() {
    if (pushCloud.busy) return; pushCloud.busy = true; redrawAcct();
    try {
      const sub = pushCloud.sub; if (sub) { const ep = sub.endpoint; await sub.unsubscribe(); await hubCloud.rpc('push_unsubscribe', { p_endpoint: ep }); }
      pushCloud.sub = null; pushCloud.prefs = await hubCloud.rpc('push_prefs_get'); toast('Notifications are off for this device', 'bell');
    } catch (e) { pushCloud.err = hubMsg(e); }
    pushCloud.busy = false; redrawAcct();
  }
};
const Buffer_neq = (buf, u8) => { const a = new Uint8Array(buf); if (a.length !== u8.length) return true; for (let i = 0; i < a.length; i++) if (a[i] !== u8[i]) return true; return false; };

function pushSection() {
  if (CONFIG.demo || !signedIn() || !S.account?.eligible) return '';
  const P = pushCloud, on = !!P.sub && P.perm === 'granted';
  let inner;
  if (!P.supported()) inner = `<p class="sub" style="margin:0">This browser can't receive notifications. On iPhone or iPad, add ScholarsGram to your Home Screen first, then open it from there.</p>`;
  else if (P.perm === 'denied') inner = `<p class="sub" style="margin:0">Notifications are blocked for this site. You can allow them in your browser's site settings, then come back here.</p>`;
  else if (!P.loaded) inner = `<p class="sub" style="margin:0">${P.err ? esc(P.err) : 'Checking…'}</p>`;
  else inner = `<p class="sub" style="margin:0 0 8px">Get a quiet ping for new messages and replies. It never shows names or message text.</p>
    ${on ? `<label class="toggle" style="color:var(--text);font-size:14px"><input type="checkbox" data-change="push-pref" data-k="dms" ${P.prefs?.dms ? 'checked' : ''}> <span>New direct messages</span></label>
      <label class="toggle" style="color:var(--text);font-size:14px"><input type="checkbox" data-change="push-pref" data-k="replies" ${P.prefs?.replies ? 'checked' : ''}> <span>Replies to my posts and comments</span></label>
      <div class="row" style="margin-top:8px"><button type="button" class="btn btn-ghost btn-sm" data-action="push-off" ${P.busy ? 'disabled' : ''}>${I.bell}Turn off on this device</button></div>`
      : `<div class="row"><button type="button" class="btn btn-primary btn-sm" data-action="push-on" ${P.busy ? 'disabled' : ''}>${I.bell}${P.busy ? 'Turning on…' : 'Turn on notifications'}</button></div>`}
    ${P.err ? `<div class="err" role="alert" style="margin-top:6px">${esc(P.err)}</div>` : ''}`;
  if (P.supported() && !P.loaded && !P.busy && !P.err) setTimeout(() => pushCloud.load(), 0);
  return `<div class="acct-sec"><h4>Notifications</h4>${inner}</div>`;
}
Object.assign(ACTIONS, { 'push-on': () => pushCloud.enable(), 'push-off': () => pushCloud.disable() });
CHANGES['push-pref'] = el => { const k = el.dataset.k, on = el.checked; el.disabled = true;
  hubCloud.rpc('push_prefs_set', { p_key: k, p_on: on }).then(() => { if (pushCloud.prefs) pushCloud.prefs[k] = on; el.disabled = false; })
    .catch(e => { el.checked = !on; el.disabled = false; toast(hubMsg(e), 'alert'); }); };


/* ---------- Nudges: gentle, dismissible prompts (turn on notifications, sync your data) ----------
   Shown only after something the person just did, never on first visit, at most one per session,
   never over a dialog, and they back off when dismissed. The buttons do the thing right there. */
const nudge = {
  shown: false, base: null, joined: null, started: Date.now(),
  load() { try { return JSON.parse(localStorage.getItem('sg-nudge') || '{}'); } catch { return {}; } },
  save(v) { try { localStorage.setItem('sg-nudge', JSON.stringify(v)); } catch { /* not remembered */ } },
  quiet(kind) { const v = nudge.load()[kind] || {}; return (v.until || 0) > Date.now() || (v.n || 0) >= 3; },
  snooze(kind) { const all = nudge.load(), v = all[kind] || { n: 0 }; v.n = (v.n || 0) + 1; v.until = Date.now() + (v.n === 1 ? 7 : 21) * 864e5; all[kind] = v; nudge.save(all); },
  done(kind) { const all = nudge.load(); all[kind] = { n: 99, until: 0 }; nudge.save(all); },
  okRoute() { const v = route().v; return !['auth', 'landing', 'admin', 'legal'].includes(v) && !!document.getElementById('main'); },
  canShow() { return !nudge.shown && !modalOpen() && document.visibilityState === 'visible' && !CONFIG.demo && signedIn() && !!S.account?.eligible && nudge.okRoute() && Date.now() - nudge.started > 20000; },
  pushWanted() { return pushCloud.supported() && Notification.permission === 'default' && !pushCloud.sub && !nudge.quiet('push'); },
  syncWanted() { return typeof trackerCloud !== 'undefined' && trackerCloud.allowed() && !nudge.quiet('sync') && trackerCloud.candidates().some(a => a.id); },
  show(kind) {
    if (!nudge.canShow()) return false;
    const push = kind === 'push';
    nudge.shown = true; document.getElementById('nudge')?.remove();
    const el = document.createElement('div'); el.id = 'nudge'; el.className = 'nudge'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', push ? 'Turn on notifications' : 'Sync your data');
    el.innerHTML = `<span class="nudge-msc">${mascotSVG({ size: 56, mood: push ? 'wave' : 'read' })}</span>
      <div class="nudge-body"><h4>${push ? 'Never miss a reply' : 'Keep your applications safe'}</h4>
        <p>${push ? 'Turn on notifications and Scholar will tap you when someone messages you or replies. The alerts never show names or message text.' : 'Sync saves your applications to your account so you can open them on any device and never lose them. Documents stay on this device.'}</p>
        <div class="nudge-btns"><button type="button" class="btn btn-primary btn-sm" data-action="nudge-go" data-k="${kind}">${push ? I.bell + 'Turn on notifications' : I.cloud + 'Sync my data'}</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="nudge-later" data-k="${kind}">Not now</button></div></div>
      <button type="button" class="icon-btn nudge-x" data-action="nudge-later" data-k="${kind}" aria-label="Close">${I.x}</button>`;
    document.body.appendChild(el); return true;
  },
  hide() { document.getElementById('nudge')?.remove(); },
  tick() {
    if (CONFIG.demo || !signedIn()) { nudge.base = null; return; }
    const apps = (S.apps || []).filter(a => !(a.demo || a.sample || a.isDemo || a.isSample || ['demo', 'sample'].includes(a.source))).length, joined = typeof joinedIds === 'function' ? joinedIds().length : 0;
    if (nudge.base === null) { nudge.base = apps; nudge.joined = joined; return; }   // baseline on first look: no prompt for what already existed
    const addedApp = apps > nudge.base, joinedNew = joined > nudge.joined; nudge.base = apps; nudge.joined = joined;
    if (addedApp && nudge.syncWanted()) nudge.show('sync');
    else if (joinedNew && nudge.pushWanted()) nudge.show('push');
  }
};
Object.assign(ACTIONS, {
  'nudge-later': a => { nudge.snooze(a.dataset.k); nudge.hide(); },
  'nudge-go': async a => {
    const kind = a.dataset.k; nudge.hide();
    if (kind === 'push') { await pushCloud.enable(); nudge.done('push'); toast(pushCloud.sub ? 'Notifications are on' : (pushCloud.err || 'Notifications were not turned on'), pushCloud.sub ? 'check' : 'bell'); return; }
    try {
      const ids = trackerCloud.candidates().filter(x => x.id).map(x => x.id);
      await trackerCloud.merge(ids, { syncNew: true }); nudge.done('sync');
      toast('Synced ' + ids.length + (ids.length === 1 ? ' application' : ' applications') + '. New ones will sync automatically', 'check');
    } catch (e) { toast((e && e.message) || 'Could not sync right now. Try again from Account.', 'lock'); }
  }
});
if (!CONFIG.demo) setInterval(() => nudge.tick(), 4000);
