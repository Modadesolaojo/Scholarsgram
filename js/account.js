/* =====================================================================
   ScholarsGram v6 · account.js — welcome screen + account modal
   Guest-first: ApplyTracker never requires an account.
   Accounts unlock shared features: Hub submissions, Cohorts, DMs, cloud copy.
   Production Auth is provided by supabase.js; demo Auth is development-only.
   ===================================================================== */

let acctMode = 'login', acctEmail = '', acctDestination = '';
const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const pwField = (name, label, ac) => `<label class="lbl" for="pw-${name}">${label}</label><div class="pw-wrap"><input id="pw-${name}" class="field" name="${name}" type="password" autocomplete="${ac}" minlength="8" required>
  <button type="button" data-action="pw-toggle" aria-label="Show password">${I.eye}</button></div>`;

function showWelcome() {
  modal(`<form class="modal welcome" data-form="welcome" role="dialog" aria-modal="true" aria-labelledby="wcT">
    ${logoMark(64)}
    <h1 id="wcT">Every application, in one calm place.</h1>
    <p class="sub" style="font-size:15px;margin:8px 0 0">Start as a guest; your tracker stays in this browser.</p>
    <div class="p3">
      <div class="c-brand">${I.tracker}<span><b>Tracker</b><span>Applications, pipeline checklists, deadlines and analytics.</span></span></div>
      <div class="c-sun">${I.hub}<span><b>Applications Hub</b><span>Reviewed opportunities, events and success stories.</span></span></div>
      <div class="c-violet">${I.cohorts}<span><b>Cohorts</b><span>Apply alongside others, under a pseudonym.</span></span></div>
    </div>
    <label class="lbl" for="wcName" style="text-align:left">What should we call you? <span class="opt">optional</span></label>
    <input id="wcName" class="field" name="name" maxlength="40" placeholder="First name" autocomplete="given-name">
    ${CONFIG.demo ? '<label class="toggle" style="margin-top:12px"><input type="checkbox" name="sample"> Load sample applications to explore</label>' : ''}
    <button type="submit" class="btn btn-primary btn-block" style="margin-top:20px;height:44px">Start tracking</button>
    <button type="button" class="btn btn-ghost btn-block" style="margin-top:8px" data-action="wc-account">Sign in or create account</button>
    <p class="note" style="justify-content:center;margin-top:16px">${I.device}<span>No account needed · Guest data stays on this device</span></p>
  </form>`);
  setTimeout(() => $('#wcName')?.focus(), 50);
}
FORMS.welcome = f => {
  finishLanding(f.name.value, CONFIG.demo && f.sample?.checked);
};

function openAccount(mode, destination = '') {
  acctDestination = destination === '#/hub' || destination === '#/cohorts' ? destination : '';
  acctMode = mode || (signedIn() ? 'account' : 'login');
  drawAccount();
}
function drawAccount() {
  const a = CONFIG.demo ? S.account : authAccountView();
  const M = !CONFIG.demo && !a && !['login', 'signup', 'forgot', 'sent', 'reset'].includes(acctMode) ? 'login' : acctMode;
  const head = t => `<div class="m-head"><h3 id="acT">${t}</h3>${xBtn}</div>`;
  const tabs = `<div class="seg auth-tabs" role="tablist"><button type="button" role="tab" class="${M === 'login' ? 'on' : ''}" aria-selected="${M === 'login'}" data-action="acct-mode" data-m="login">Log in</button><button type="button" role="tab" class="${M === 'signup' ? 'on' : ''}" aria-selected="${M === 'signup'}" data-action="acct-mode" data-m="signup">Create account</button></div>`;
  const demo = CONFIG.demo ? `<div class="demo-box"><b>Prototype only.</b> Any email and an 8+ character password works. Or jump straight in:
    <div class="row"><button type="button" class="btn btn-ghost btn-sm" data-action="acct-demo" data-role="member">Demo member</button><button type="button" class="btn btn-ghost btn-sm" data-action="acct-demo" data-role="admin">Demo admin</button></div></div>` : '';
  let body;
  if (M === 'login') body = `<form class="m-body" data-form="auth-login" data-destination="${acctDestination}" novalidate>${tabs}
      <label class="lbl" for="acEmail">Email</label><input id="acEmail" class="field" name="email" type="email" autocomplete="email" value="${esc(acctEmail)}" required>
      ${pwField('password', 'Password', 'current-password')}
      <div class="row" style="justify-content:flex-end;margin-top:8px"><button type="button" class="link-btn" data-action="acct-mode" data-m="forgot">Forgot password?</button></div>
      <div class="err" id="acErr" role="alert"></div><button type="submit" class="btn btn-primary btn-block" style="height:42px">Log in</button>${demo}</form>`;
  else if (M === 'signup') body = `<form class="m-body" data-form="auth-signup" novalidate>${tabs}
      <label class="lbl" for="acEmail">Email</label><input id="acEmail" class="field" name="email" type="email" autocomplete="email" value="${esc(acctEmail)}" required>
      ${pwField('password', 'Password', 'new-password')}<p class="help">At least 8 characters, with a letter and a number.</p>
      <label class="lbl" for="acName">Display name <span class="opt">optional</span></label><input id="acName" class="field" name="name" maxlength="40" value="${esc(S.guestName)}" autocomplete="given-name">
      <p class="help">Only you and admins see this. In Cohorts you always appear as a pseudonym.</p>
      <label class="toggle consent" style="margin-top:14px"><input type="checkbox" name="agree"> <span>I've read <a href="#/legal/data" data-action="legal" data-doc="data">how ScholarsGram handles my data</a>.</span></label>
      <div class="err" id="acErr" role="alert"></div><button type="submit" class="btn btn-primary btn-block" style="height:42px">Create account</button>
      <p class="note" style="margin-top:12px">${I.device}<span>Your guest tracker stays on this device until you choose to merge it.</span></p>${demo}</form>`;
  else if (M === 'forgot') body = `<form class="m-body" data-form="auth-forgot" novalidate><p class="sub" style="font-size:14px;margin:0 0 4px">Enter your email and we'll send a link to reset your password.</p>
      <label class="lbl" for="acEmail">Email</label><input id="acEmail" class="field" name="email" type="email" value="${esc(acctEmail)}" required>
      <div class="err" id="acErr" role="alert"></div><button type="submit" class="btn btn-primary btn-block" style="height:42px">Send reset link</button>
      <div class="row" style="justify-content:center;margin-top:12px"><button type="button" class="link-btn" data-action="acct-mode" data-m="login">${I.back}Back to log in</button></div></form>`;
  else if (M === 'sent') body = `<div class="m-body" style="text-align:center;padding:28px 20px"><div class="empty" style="padding:0"><div class="e">${I.mail}</div></div>
      <h3 style="font-size:17px">Check your email</h3><p class="sub" style="font-size:14px">If an account exists for <b>${esc(acctEmail)}</b>, a reset link is on its way. It expires in 1 hour.</p>
      ${CONFIG.demo ? `<button type="button" class="btn btn-ghost btn-sm" data-action="acct-mode" data-m="reset">Open reset link (demo)</button>` : ''}
      <div style="margin-top:12px"><button type="button" class="link-btn" data-action="acct-mode" data-m="login">${I.back}Back to log in</button></div></div>`;
  else if (M === 'reset') body = `<form class="m-body" data-form="auth-reset" novalidate><p class="sub" style="font-size:14px;margin:0">Choose a new password for ${esc(acctEmail || 'your account')}.</p>
      ${pwField('p1', 'New password', 'new-password')}${pwField('p2', 'Confirm new password', 'new-password')}
      <div class="err" id="acErr" role="alert"></div><button type="submit" class="btn btn-primary btn-block" style="height:42px">Set new password</button></form>`;
  else body = accountPanel(a);
  modal(`<div class="modal narrow" role="dialog" aria-modal="true" aria-labelledby="acT">${head({ login: 'Sign in to ScholarsGram', signup: 'Create your ScholarsGram account', forgot: 'Reset password', sent: 'Reset password', reset: 'New password' }[M] || 'Account')}${body}</div>`, $('#landing') ? 'scrim-legal' : '');
  if (!CONFIG.demo && !authAvailable()) {
    const body = $('#modalRoot .m-body');
    body.insertAdjacentHTML('afterbegin', '<p class="note" role="status">' + SHARED_UNAVAILABLE + '</p>');
    $$('#modalRoot button[type="submit"]').forEach(b => { b.disabled = true; });
  }
  if (!CONFIG.demo) {
    const eligible = $('[data-change="acct-eligible"]');
    if (eligible && (!authVerified() || a?.eligible)) eligible.disabled = true;
    if (!authVerified()) $$('[data-form="acct-name"] button[type="submit"]').forEach(b => { b.disabled = true; });
    const merge = $('[data-action="acct-merge"]'); if (merge) merge.disabled = !trackerCloud.allowed();
    if (M === 'reset' && (!AUTH_SERVICE.recovery || !authVerified())) {
      $$('#modalRoot button[type="submit"]').forEach(b => { b.disabled = true; });
    }
  }
  setTimeout(() => $('#acEmail, #pw-p1')?.focus(), 30);
}
function accountPanel(a) {
  const synced = CONFIG.demo ? S.apps.filter(x => x.synced).length : trackerCloud.accountCount(), unsynced = CONFIG.demo ? S.apps.length - synced : trackerCloud.candidates().length;
  return `<div class="m-body">
        <div class="acct-head"><button type="button" class="me-av sm" data-action="photo-pick" aria-label="${S.myPhoto ? 'Change' : 'Add'} profile photo">${avatar(a.name || a.email, 'md')}<span class="me-av-cam">${I.upload}</span></button><div class="grow"><b>${esc(a.name || 'No display name')}</b><div class="sub">${esc(a.email)}</div>
      ${a.verified ? `<span class="vbadge ok">${I.checkCircle}Verified</span>` : `<span class="vbadge no">${I.alert}Email not verified</span>`}${a.role === 'admin' ? ' <span class="tag c-slate" style="margin-left:4px">Admin</span>' : ''}</div></div>
        <div class="row" style="margin:-2px 0 8px">${S.myPhoto ? `<button type="button" class="link-btn" data-action="photo-pick">${I.upload}Change photo</button><button type="button" class="link-btn" data-action="photo-remove">${I.trash}Remove photo</button>` : `<button type="button" class="link-btn" data-action="photo-pick">${I.upload}Add a profile photo</button>`}</div>
    ${!a.verified ? `<div class="callout c-gold" style="margin-top:8px">${I.mail}<div class="grow">We sent a verification link to <b>${esc(a.email)}</b>. Verify to submit to the Hub and join Cohorts.
      <div class="row" style="margin-top:8px"><button type="button" class="btn btn-ghost btn-sm" data-action="acct-resend">Resend</button>${CONFIG.demo ? '<button type="button" class="btn btn-ghost btn-sm" data-action="acct-verify">Open link (demo)</button>' : ''}</div></div></div>` : ''}
    <form class="acct-sec" data-form="acct-name"><h4>Display name</h4><div class="row" style="flex-wrap:nowrap"><input class="field" name="name" maxlength="40" value="${esc(a.name || '')}" aria-label="Display name"><button class="btn btn-ghost btn-sm" type="submit">Save</button></div></form>
    <div class="acct-sec"><h4>Shared features</h4><label class="toggle" style="align-items:flex-start;color:var(--text);font-size:14px"><input type="checkbox" data-change="acct-eligible" ${a.eligible ? 'checked' : ''} style="margin-top:3px">
      <span>I'm 18 or older and agree to the <a href="#/legal/guidelines" data-action="legal" data-doc="guidelines">Community Guidelines</a>.</span></label>
      <p class="help">Needed before you submit to the Hub or use Cohorts.</p>
      ${S.me ? `<div class="mini-row" style="padding-bottom:0">${avatar(S.me.alias, 'sm')}<span class="grow"><span class="t" style="display:block">${esc(S.me.alias)}</span><span class="s" style="display:block">Your Cohorts pseudonym</span></span><a class="link-btn" href="#/cohorts/me" data-action="close-nav">Profile</a></div>` : ''}</div>
    <div class="acct-sec"><h4>ApplyTracker cloud copy</h4><p class="sub" style="margin:0 0 10px">${CONFIG.demo ? 'Local records stay on this device until you review and merge them with your account.' : 'Your applications save to your account automatically, so you can open them on any device.'}</p>
      ${CONFIG.demo || !trackerCloud.allowed() ? '' : `<label class="toggle" style="margin:0 0 10px"><input type="checkbox" data-change="acct-autosync" ${trackerCloud.syncNewEnabled() ? 'checked' : ''}> Automatically save new applications to my account</label>`}
      <div class="row"><span class="sync-chip">${I.device}${unsynced} on this device only</span><span class="sync-chip on">${I.cloud}${synced} in your account</span></div>
      <button type="button" class="btn btn-ghost btn-sm" style="margin-top:10px" data-action="acct-merge" ${(CONFIG.demo ? unsynced : trackerCloud.allowed()) ? '' : 'disabled'}>${I.refresh}Review and merge records</button></div>
    ${a.role === 'admin' ? `<div class="acct-sec"><h4>Administration</h4><a class="btn btn-ghost btn-sm" href="#/admin" data-action="close-nav">${I.shield}Open admin</a></div>` : ''}
        ${pushSection()}
        ${betaSection()}
    <div class="acct-sec"><h4>Support the vision</h4><p class="sub" style="margin:0 0 8px">Use it, share it, tell us what to fix. Voluntary contributions are now available through Paystack.</p><button type="button" class="btn btn-ghost btn-sm" data-action="support">${I.heart}Support</button></div>
    <div class="acct-sec"><h4>Your data</h4><div class="row"><a class="link-btn" href="#/legal/data" data-action="legal" data-doc="data">How your data is handled</a><a class="link-btn" href="#/legal/guidelines" data-action="legal" data-doc="guidelines">Guidelines</a></div>
      <p class="help">Agreed ${S.consent ? fmtDate(S.consent.at) : '—'} · version ${LEGAL_VERSION}. To have your data removed, use Send feedback in Support the vision.</p></div>
    <div class="acct-sec row" style="justify-content:space-between"><button type="button" class="btn btn-ghost btn-sm" data-action="acct-signout">${I.logout}Sign out</button>
      ${CONFIG.demo ? `<button type="button" class="link-btn" data-action="acct-reset">Reset demo data</button>` : ''}</div></div>`;
}
function signInAs(email, { name = '', verified = true, role = 'member' } = {}) {
  if (!CONFIG.demo) return false;
  S.account = { id: role === 'admin' ? 'acct-admin' : 'acct-demo', email, name: name || S.guestName || email.split('@')[0], verified, eligible: role === 'admin', role, createdAt: now() };
  S.started = true; S.hubSubs.forEach(s => { if (s.owner === 'guest') s.owner = S.account.id; }); persist();
}
function finishAccountLogin(destination) {
  acctDestination = '';
  closeModal();
  if (destination === '#/hub' || destination === '#/cohorts') nav(destination);
  else render();
  toast('Signed in', 'checkCircle');
}
FORMS['auth-login'] = f => {
  const email = f.email.value.trim().toLowerCase(), pw = f.password.value; acctEmail = email;
  if (!emailOk(email)) return void ($('#acErr').textContent = 'Enter a valid email address.');
  if (pw.length < 8) return void ($('#acErr').textContent = 'Incorrect email or password.');
  signInAs(email, { role: CONFIG.demo && email.startsWith('admin@') ? 'admin' : 'member' });
  finishAccountLogin(f.dataset?.destination);
};
FORMS['auth-signup'] = f => {
  const email = f.email.value.trim().toLowerCase(), pw = f.password.value, name = f.name.value.trim(); acctEmail = email;
  if (!emailOk(email)) return void ($('#acErr').textContent = 'Enter a valid email address.');
  if (pw.length < 8 || !/[a-z]/i.test(pw) || !/\d/.test(pw)) return void ($('#acErr').textContent = 'Use at least 8 characters with a letter and a number.');
  if (!f.agree.checked) return void ($('#acErr').textContent = "Please confirm you've read how your data is handled.");
  signInAs(email, { name, verified: false }); if (name) S.guestName = name; S.consent = { data: LEGAL_VERSION, at: now() }; persist();
  acctMode = 'account'; drawAccount(); toast('Account created. Check your email to verify.', 'mail'); render(); drawAccount();
};
FORMS['auth-forgot'] = f => { const email = f.email.value.trim(); if (!emailOk(email)) return void ($('#acErr').textContent = 'Enter a valid email address.'); acctEmail = email; acctMode = 'sent'; drawAccount(); };
FORMS['auth-reset'] = f => {
  const a = f.p1.value, b = f.p2.value;
  if (a.length < 8 || !/[a-z]/i.test(a) || !/\d/.test(a)) return void ($('#acErr').textContent = 'Use at least 8 characters with a letter and a number.');
  if (a !== b) return void ($('#acErr').textContent = 'The passwords don\'t match.');
  acctMode = 'login'; drawAccount(); toast('Password updated. Log in with your new password.', 'key');
};
FORMS['acct-name'] = f => { S.account.name = f.name.value.trim().slice(0, 40); S.guestName = S.account.name; persist(); toast('Display name saved', 'check'); render(); drawAccount(); };
function mergeModal() {
  const L = CONFIG.demo ? S.apps.filter(a => !a.synced) : trackerCloud.candidates();
  modal(`<form class="modal" data-form="acct-merge" role="dialog" aria-modal="true" aria-labelledby="mgT"><div class="m-head"><h3 id="mgT">Review and merge records</h3>${xBtn}</div>
    <div class="m-body"><p class="sub" style="margin:0 0 8px;font-size:14px">Choose which applications on this device to copy into your account. Nothing is uploaded until you merge.</p>
      <div class="pick-list">${L.map(a => `<label class="pick"><input type="checkbox" name="ids" value="${esc(a.id)}" checked style="accent-color:var(--brand);width:18px;height:18px"><span class="grow"><span class="t" style="display:block">${esc(a.title)}</span><span class="o" style="display:block">${CATS[a.category].label} · ${ST[a.status].label}</span></span></label>`).join('')}</div>
      ${CONFIG.demo ? '' : `<label class="toggle"><input type="checkbox" name="syncNew" ${trackerCloud.syncNewEnabled() ? 'checked' : ''}> Automatically sync new applications I create in this account workspace</label>`}
      <p class="note" style="margin-top:12px">${I.lock}<span>Documents stay on this device. Only application records and pipelines are merged.</span></p></div>
    <div class="m-foot" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" data-action="account">Back</button><button type="submit" class="btn btn-primary">${I.cloud}Merge selected</button></div></form>`);
}
FORMS['acct-merge'] = f => {
  const ids = new Set([...f.querySelectorAll('input[name="ids"]:checked')].map(x => x.value)); if (!ids.size) return toast('Select at least one record');
  S.apps.forEach(a => { if (ids.has(a.id)) a.synced = true; }); S.cloud.lastMerge = now(); persist();
  closeModal(); toast(`Merged ${ids.size} record${ids.size > 1 ? 's' : ''} into your account`, 'cloud'); render();
};
Object.assign(ACTIONS, {
  'account': a => openAccount(a.dataset.mode),
  'wc-account': () => openAccount('login'),
  'acct-mode': a => { const em = $('#acEmail'); if (em) acctEmail = em.value.trim(); acctMode = a.dataset.m; drawAccount(); },
  'acct-demo': a => { signInAs(a.dataset.role === 'admin' ? 'admin@scholarsgram.demo' : 'member@scholarsgram.demo', { role: a.dataset.role, name: a.dataset.role === 'admin' ? 'Admin' : '' });
    if (a.dataset.role === 'member') S.account.eligible = true; persist(); closeModal(); toast(a.dataset.role === 'admin' ? 'Signed in as demo admin' : 'Signed in as demo member', 'checkCircle');
    if (a.dataset.role === 'admin') nav('#/admin'); else render(); },
  'acct-verify': () => { S.account.verified = true; persist(); toast('Email verified', 'checkCircle'); render(); drawAccount(); },
  'acct-resend': () => toast('Verification email sent again', 'mail'),
  'acct-merge': () => mergeModal(),
  'acct-signout': () => {
    if (!CONFIG.demo && !SESSION_ROUTING.signOut) return void toast(SHARED_UNAVAILABLE, 'lock');
    confirmModal({ title: 'Sign out?', body: 'Your tracker stays on this device. Cohorts and DMs need you to sign in again.', ok: 'Sign out' },
      async () => {
        if (CONFIG.demo) { S.account = null; persist(); }
        else {
          try { await SESSION_ROUTING.signOut(); }
          catch { toast('Could not sign out. Please try again.', 'alert'); return; }
        }
        returnToPublicLanding();
      });
  },
  'acct-reset': () => confirmModal({ title: 'Reset all demo data?', body: 'Clears the tracker, Hub drafts, Cohorts and messages in this browser.', ok: 'Reset', danger: true },
    () => { S = freshState(); persist(); UI.obShown = false; location.hash = '#/tracker'; render(); }),
  'close-nav': (a, e) => { e.preventDefault(); closeModal(); nav(a.getAttribute('href')); },
  'pw-toggle': a => { const i = a.previousElementSibling, show = i.type === 'password'; i.type = show ? 'text' : 'password'; a.innerHTML = show ? I.eyeOff : I.eye; a.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); }
});
CHANGES['acct-autosync'] = async el => {
  try {
    await trackerCloud.merge(el.checked ? trackerCloud.candidates().map(a => a.id) : [], { syncNew: el.checked });
    toast(el.checked ? 'New applications will save to your account automatically.' : 'Automatic saving is off. Your applications stay on this device until you save them.');
  } catch (e) { el.checked = !el.checked; toast('Could not change that right now. Please try again.', 'alert'); }
  drawAccount();
};
CHANGES['acct-eligible'] = el => { S.account.eligible = el.checked; S.account.eligibleAt = el.checked ? now() : null; S.account.adultConfirmed = el.checked; persist(); toast(el.checked ? 'Eligibility confirmed' : 'Eligibility removed', 'shield'); };
