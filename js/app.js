/* =====================================================================
   ScholarsGram v6 · app.js — render dispatcher, global events, boot.
   ===================================================================== */

function render() {
  document.getElementById('seo-intro')?.remove();   // crawler-and-slow-phone text from index.html; the app takes over here
  if (!CONFIG.demo) { cohortCloud.syncOwner(); hubCloud.syncOwner(); }
  const r = route();
  const authenticated = SESSION_ROUTING.isAuthenticated();
  const offlineTracker = trackerCloud.offlineWorkspace() && r.p === 'tracker';
  const publicEntry = isRootEntry() && !authenticated && !offlineTracker;
  const needsConsent = !isRootEntry() && r.p === 'tracker' && !authenticated && !offlineTracker && !hasCurrentConsent();
  renderShell(r, !publicEntry && !needsConsent);
  // Do not prepare or mutate a guest workspace while its public landing is shown.
  if (!publicEntry && !needsConsent) {
    ({ tracker: renderTracker, hub: renderHub, cohorts: renderCohorts, admin: renderAdmin })[r.p](r);
  }
  if (publicEntry || needsConsent) {
    const landing = $('#landing');
    if (!landing || landing.classList.contains('leaving') || (needsConsent && landing.dataset.step !== 'ask')) {
      closeModal();
      showLanding(needsConsent ? 'ask' : 'hero');
    }
  } else if ($('#landing')) hideLanding();
  openRenderedCohortPostMenu();
  paintLocalSaveWarning();
}

/* generic actions */
Object.assign(ACTIONS, {
  'close': () => closeModal(),
  'local-save-retry': () => { if (persist(true)) toast('Changes saved on this device', 'check'); },
  'confirm-ok': () => { const f = confirmFn; confirmFn = null; closeModal(); f && f(); },
  'theme-toggle': () => { S.theme = S.theme === 'dark' ? 'light' : 'dark'; persist(); render(); const ld = $('#landing'); if (ld) showLanding(ld.dataset.step); },
  'back': () => { if (history.length > 1) history.back(); else nav('#/' + route().p); }
});

document.addEventListener('click', e => {
  const t = e.target;
  const postMenu = $('.cohort-post-menu');
  if (postMenu && !postMenu.contains(t) && !t.closest('.post [data-action="menu"]')) closeCohortPostMenu();
  const sb = t.closest('form[data-form] button[type="submit"], form[data-form] button:not([type])');
  if (sb && !sb.disabled) { e.preventDefault(); submitForm(sb.closest('form[data-form]')); return; }
  // In-app links: route via JS so they also work inside sandboxed/srcdoc previews.
  const ia = t.closest('a[href^="#/"]');
  if (ia && !ia.dataset.action && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); if (modalOpen()) closeModal(); UI.menu = null; nav(ia.getAttribute('href')); return; }
  if (t.closest('[data-stop]')) return;                                  // inner links navigate normally
  const shared = t.closest('.shared[data-open]');
  if (shared) { nav('#/cohorts/post/' + shared.dataset.open); return; }
  if ((UI.dmSel && !t.closest('.msg')) || (UI.dmMenu && !t.closest('.more-menu'))) {
    const had = UI.dmSel; UI.dmSel = null; UI.dmMenu = false; $('.dt-head .dd')?.remove();
    if (had && !t.closest('[data-action],[data-nav],[data-open],a,[data-scrim]')) { dmRefresh(); return; }
    if (had) dmRefresh();
  }
  const a = t.closest('[data-action]');
  if (a && ACTIONS[a.dataset.action]) {
    const act = a.dataset.action;
    if (!/menu$/.test(act) && UI.menu && !a.closest('.dd')) { UI.menu = null; $$('.main .dd, .left .dd').forEach(d => d.remove()); }
    else if (a.closest('.dd') && !/menu$/.test(act)) UI.menu = null;
    if (a.tagName === 'A' && act !== 'close-nav' && a.target !== '_blank') e.preventDefault();
    if (a.closest('.cohort-post-menu')) closeCohortPostMenu(true);
    ACTIONS[act](a, e);
    return;
  }
  if (t.closest('select, input, textarea, label')) return;
  const nv = t.closest('[data-nav]');
  if (nv) { UI.menu = null; nav(nv.dataset.nav); return; }
  if (t.matches('[data-scrim]')) { closeModal(); return; }
  const open = t.closest('[data-open]');
  if (open && !t.closest('a')) { UI.menu = null; nav('#/cohorts/post/' + open.dataset.open); return; }
  if (UI.menu) { UI.menu = null; render(); }
});

document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el && CHANGES[el.dataset.change]) CHANGES[el.dataset.change](el, e); });
document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'dmBox') { grow(el); const c = curConv(); if (c && !UI.dmEdit) UI.drafts[c.id] = el.value; if ($('#dmWarn')?.innerHTML) { $('#dmWarn').innerHTML = ''; UI.dmWarnOk = false; } return; }
  if (el.classList.contains('bad')) el.classList.remove('bad');
  const k = el.dataset?.input; if (k && INPUTS[k]) INPUTS[k](el, e);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault();
  const fn = FORMS[f.dataset.form]; if (fn) fn(f, e);
});
document.addEventListener('keydown', e => {
  const ae = document.activeElement;
  const postMenu = $('.cohort-post-menu');
  if (postMenu && !modalOpen()) {
    if (e.key === 'Escape') { e.preventDefault(); closeCohortPostMenu(true); return; }
    if (postMenu.contains(ae) && ['ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
      e.preventDefault();
      const items = [...postMenu.querySelectorAll('[role="menuitem"]')];
      const index = items.indexOf(ae);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 :
        (index + items.length + (e.key === 'ArrowDown' ? 1 : -1)) % items.length;
      items[next].focus(); return;
    }
  }
  if (ae && ae.id === 'dmBox' && e.key === 'Enter' && !e.shiftKey && finePointer && !e.isComposing) { e.preventDefault(); submitForm(ae.closest('form[data-form]')); return; }
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { const f = ae?.closest('form[data-form]'); if (f) { e.preventDefault(); submitForm(f); return; } }
  if (e.key === 'Enter' && !e.isComposing && ae && ae.tagName === 'INPUT' && !/checkbox|radio|file|button|submit/.test(ae.type)) { const f = ae.closest('form[data-form]'); if (f) { e.preventDefault(); submitForm(f); return; } }
  if (e.key === 'Enter' && ae && ae.dataset && ae.dataset.enter && ACTIONS[ae.dataset.enter]) { e.preventDefault(); ACTIONS[ae.dataset.enter](ae, e); return; }
  if ((e.key === 'Enter' || e.key === ' ') && ae && !/BUTTON|A|INPUT|TEXTAREA|SELECT/.test(ae.tagName) && (ae.matches('[data-action][role="button"], [data-action][role="checkbox"]') || ae.matches('[data-nav][tabindex]'))) { e.preventDefault(); ae.click(); return; }
  if (e.key === 'Escape') {
    if (modalOpen()) { closeModal(); return; }
    if (UI.dmSel || UI.dmMenu) { UI.dmSel = null; UI.dmMenu = false; $('.dt-head .dd')?.remove(); dmRefresh(); return; }
    if (UI.dmReply || UI.dmEdit) { ACTIONS['dm-cancel-ctx'](); return; }
    if (UI.menu) { UI.menu = null; render(); }
  }
});
window.addEventListener('hashchange', () => {
  const r = route();
  Object.assign(UI, { menu: null, dmMenu: false, dmSel: null, dmReply: null, dmEdit: null, dmWarnOk: false });
  if (!(r.p === 'hub' && r.v === 'submit')) UI.hubPreview = false;
  render();
  if (r.v !== 'messages') window.scrollTo({ top: 0 });
});
window.addEventListener('storage', e => {
  if (e.key !== STORE || localSaveFailed || saveT !== undefined) return;
  if (CONFIG.demo) { loadState(); render(); return; }
  cohortCloud.syncOwner();
  hubCloud.syncOwner();
  // A Tracker update in another tab must not discard this tab's verified server state.
  const { me, opps, posts, journey, dm, hubItems, hubSubs } = S;
  loadState();
  Object.assign(S, { me, opps, posts, journey, hubItems });
  S.dm = { ...S.dm, ...dm, shareReminder: S.dm.shareReminder };
  S.hubSubs.push(...hubSubs.filter(sub => sub.cloud));
  render();
});

/* Shared-service seams remain unavailable until real server calls replace them.
   Guard registries as well as views: hidden buttons and direct hashes are not gates. */
function guardUnavailableServices() {
  if (CONFIG.demo) return;
  const unavailable = () => { toast(SHARED_UNAVAILABLE, 'lock'); return false; };
  const communityActions = new Set(["report","post","cohort","unblock","share-dm","share-pick","react","help-c","compose","profile","sort","disc-type","room-stage","csort","menu","save","hide","delete","share","quick-join","join","leave","stage","outcome","new-cohort","load-new","collapse","reply","cancel-reply","focus-comment","realias","dm","comment","nm-q","sh-q","adult-ok"]);
  const needsService = k => communityActions.has(k) || /^(auth-|acct-|c-|dm-|adm-|fb-|flag-|beta-|lib-|alias-|photo-)/.test(k)
    || ['hub-submit', 'hub-withdraw', 'story-feature', 'sv-feedback'].includes(k);
  for (const registry of [ACTIONS, FORMS, CHANGES, INPUTS]) {
    for (const k of Object.keys(registry)) {
      if (needsService(k) && !['acct-mode', 'acct-signout'].includes(k) && !(authAvailable() && AUTH_ACCOUNT_KEYS.has(k)) && !(HUB_LIVE_KEYS.has(k) && hubCloud.client()) && !(COHORT_LIVE_KEYS.has(k) && cohortCloud.live()) && !(ADM_LIVE_KEYS.has(k) && hubCloud.client())) registry[k] = unavailable;
    }
  }
  // Direct data-layer invocation cannot produce a fake acknowledgement either.
  const reject = () => { throw new Error(SHARED_UNAVAILABLE); };
  Object.keys(api).forEach(k => { api[k] = reject; });
  for (const k of ['start', 'send', 'edit', 'unsend', 'react', 'markRead', 'accept',
    'decline', 'block', 'unblock', 'mute', 'remove', 'report']) dm[k] = reject;
  if (cohortCloud.live()) cohortCloud.install();   // Cohorts: server-backed handlers replace the blocked ones
}
/* boot: resolve the SDK session before the first root routing decision. */
loadState();
if (!CONFIG.demo && navigator.onLine !== false && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => { /* local records remain available in this tab */ });
}
const trackerBoot = authBoot();
setTimeout(() => {
  if (!AUTH_SERVICE.ready && !isRootEntry() && route().p === 'tracker' && hasCurrentConsent()) {
    guardUnavailableServices();
    render();
    finishSplash();
  }
}, 1200);
trackerBoot.then(() => {
  guardUnavailableServices();
  render();
  if (!CONFIG.demo) { hubCloud.loadItems(true); cohortCloud.load(true); }
  finishSplash();
  if (AUTH_SERVICE.recovery && authVerified()) openAccount('reset');
  if (CONFIG.demo) setInterval(cohortTick, 15000);
});
