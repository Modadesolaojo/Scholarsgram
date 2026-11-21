/* Stage 1: Auth and the signed-in user's profile only. Tracker copies are managed separately by tracker-sync.js. */
const AUTH_SERVICE = {
  client: null, user: null, profile: null, ready: false, recovery: false,
  pendingSignup: null, revision: 0, expectedUser: null, eventSerial: 0
};
const AUTH_ACCOUNT_KEYS = new Set(['auth-login', 'auth-signup', 'auth-forgot', 'auth-reset',
  'acct-name', 'acct-resend', 'acct-eligible', 'acct-signout']);
const authAvailable = () => !!AUTH_SERVICE.client;
const authVerified = () => !!AUTH_SERVICE.user;
const authRedirect = () => location.origin + location.pathname;
const AUTH_RECOVERY_ROUTE = '#/auth/recovery';
const AUTH_RECOVERY_UI = 'scholarsgram-recovery-ui';
const authRecoveryRedirect = () => location.origin + '/' + AUTH_RECOVERY_ROUTE;
function authRecoveryUI(user = null) {
  // UI continuity only; never accepted as evidence of an authenticated session.
  try {
    if (user) sessionStorage.setItem(AUTH_RECOVERY_UI, user.id);
    else sessionStorage.removeItem(AUTH_RECOVERY_UI);
  } catch {}
}
function authResumeRecovery() {
  try {
    AUTH_SERVICE.recovery = location.hash === AUTH_RECOVERY_ROUTE && authVerified() &&
      sessionStorage.getItem(AUTH_RECOVERY_UI) === AUTH_SERVICE.user.id;
    if (!AUTH_SERVICE.recovery) authRecoveryUI();
  } catch { AUTH_SERVICE.recovery = false; }
}
const authProfileColumns = 'display_name,role,adult_confirmed_at,guidelines_accepted_at,eligible_at,terms_version,consented_at,beta_opt_in_at';
function authMirrorProfile() {
  if (!AUTH_SERVICE.user || !AUTH_SERVICE.profile) { S.account = null; return; }
  const p = AUTH_SERVICE.profile;
  S.account = { name: p.display_name || '', role: p.role,
    eligible: !!p.eligible_at, adultConfirmed: !!p.adult_confirmed_at,
    betaAt: p.beta_opt_in_at ? Date.parse(p.beta_opt_in_at) : null };
}
function authAccountView() {
  const u = AUTH_SERVICE.user;
  if (!u) return AUTH_SERVICE.pendingSignup;
  return { ...(S.account || {}), email: u.email || '', verified: !!u.email_confirmed_at,
    name: S.account?.name || '', eligible: !!S.account?.eligible, role: S.account?.role || 'member' };
}
async function authLoadProfile(user) {
  const { data, error } = await AUTH_SERVICE.client.from('profiles')
    .select(authProfileColumns).eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  return data;
}
async function authRefresh(session) {
  if (AUTH_SERVICE.expectedUser !== (session?.user?.id || null)) {
    AUTH_SERVICE.expectedUser = session?.user?.id || null; ++AUTH_SERVICE.revision;
    if (AUTH_SERVICE.user && AUTH_SERVICE.user.id !== AUTH_SERVICE.expectedUser) {
      AUTH_SERVICE.user = null;
      AUTH_SERVICE.profile = null;
      S.account = null;
      if (AUTH_SERVICE.ready) render();
    }
  }
  const revision = AUTH_SERVICE.revision;
  if (!session) {
    AUTH_SERVICE.user = null; AUTH_SERVICE.profile = null; S.account = null;
    trackerCloud.hideAccount();
    return false;
  }
  const { data, error } = await AUTH_SERVICE.client.auth.getUser();
  if (revision !== AUTH_SERVICE.revision) return authVerified();
  // A dropped connection or a server hiccup says nothing about the sign-in itself. Keep the member signed in
  // and let the next refresh check again; only a definite rejection signs them out.
  const transient = !!error && (error.name === 'AuthRetryableFetchError' || !error.status || error.status >= 500 || navigator.onLine === false);
  if (transient && AUTH_SERVICE.user && AUTH_SERVICE.user.id === session.user?.id) return true;
  if (error || !data?.user || data.user.id !== session.user?.id) {
    AUTH_SERVICE.user = null; AUTH_SERVICE.profile = null; S.account = null;
    if ((error?.name === 'AuthRetryableFetchError' || navigator.onLine === false) &&
        S.trackerCloud?.lastOwner === session.user?.id) trackerCloud.restoreOffline(true);
    else trackerCloud.hideAccount();
    return false;
  }
  let profile = null;
  try { profile = await authLoadProfile(data.user); } catch { /* Auth stays valid; profile actions fail closed. */ }
  if (revision !== AUTH_SERVICE.revision) return authVerified();
  AUTH_SERVICE.user = data.user; AUTH_SERVICE.profile = profile;
  AUTH_SERVICE.pendingSignup = null;
  authMirrorProfile();
  if (typeof trackerCloud !== 'undefined') trackerCloud.sessionChanged();
  return true;
}
function authShowError(message) {
  const e = $('#acErr');
  if (e) e.textContent = message; else toast(message, 'alert');
}
async function authSubmit(form, operation) {
  if (!authAvailable()) return void toast(SHARED_UNAVAILABLE, 'lock');
  if (form.dataset.authBusy) return;
  form.dataset.authBusy = '1';
  const buttons = $$('button[type="submit"]', form);
  const disabledBefore = buttons.map(b => b.disabled);
  buttons.forEach(b => b.disabled = true);
  const wait = document.createElement('div');   // the mascot keeps you company while the server answers; it sits after the buttons, never over the fields
  wait.className = 'msc-inline'; wait.innerHTML = typeof loaderHTML === 'function' ? loaderHTML('Just a moment…', 36) : '';
  if (wait.innerHTML) form.appendChild(wait);
  try { await operation(); }
  finally { wait.remove(); delete form.dataset.authBusy; buttons.forEach((b, i) => b.disabled = disabledBefore[i]); }
}
async function authSetDisplayName(name) {
  if (!authVerified()) throw new Error('Auth unavailable');
  const { error } = await AUTH_SERVICE.client.from('profiles')
    .update({ display_name: name }).eq('user_id', AUTH_SERVICE.user.id);
  if (error) throw error;
  AUTH_SERVICE.profile = await authLoadProfile(AUTH_SERVICE.user); authMirrorProfile();
  if (!AUTH_SERVICE.profile || (AUTH_SERVICE.profile.display_name || '') !== name) throw new Error('Profile unavailable');
}
async function authSignOut() {
  if (!authAvailable()) throw new Error('Auth unavailable');
  const { error } = await AUTH_SERVICE.client.auth.signOut();
  if (error) throw error;
  ++AUTH_SERVICE.revision;
  AUTH_SERVICE.user = null; AUTH_SERVICE.profile = null; AUTH_SERVICE.pendingSignup = null;
  AUTH_SERVICE.recovery = false; authRecoveryUI(); S.account = null;
  if (typeof trackerCloud !== 'undefined') trackerCloud.hideAccount();
}
/* What to tell someone who opened an emailed link. A confirmation link only signs you in on the browser where you
   signed up (that is how the secure code exchange works); anywhere else the email is still confirmed, so we say so
   and open the login box instead of leaving a silent, signed-out page. */
function authLinkNotice(failure, reset) {
  if (!failure) return reset ? null : { msg: 'Email confirmed. You are signed in.', icon: 'checkCircle' };
  if (reset) return { msg: 'That reset link did not work. Request a new one.', icon: 'alert', mode: 'forgot' };
  if (/code verifier|code_verifier|verifier/i.test(failure)) return { msg: 'Your email is confirmed. Log in to continue.', icon: 'checkCircle', mode: 'login' };
  if (/expired|otp_expired|invalid|access_denied/i.test(failure)) return { msg: 'That link has expired or was already used. Log in, or request a new verification email from the sign-up screen.', icon: 'alert', mode: 'login' };
  return { msg: 'We could not finish signing you in from that link. Please log in.', icon: 'alert', mode: 'login' };
}
function authShowNotice() {
  const n = AUTH_SERVICE.notice; AUTH_SERVICE.notice = null;
  if (!n) return;
  toast(n.msg, n.icon);
  if (n.mode && !authVerified()) openAccount(n.mode);
}
async function authBoot() {
  if (CONFIG.demo) { AUTH_SERVICE.ready = true; return; }
  const config = window.SCHOLARSGRAM_CONFIG || {};
  try {
    const url = new URL(config.url);
    if (!config.publishableKey?.startsWith('sb_publishable_') ||
        !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) return;
    if (typeof window.supabase?.createClient !== 'function') return;
    AUTH_SERVICE.client = window.supabase.createClient(config.url, config.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' }
    });
    SESSION_ROUTING.isAuthenticated = authVerified;
    SESSION_ROUTING.signOut = authSignOut;
    AUTH_SERVICE.client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session) {
        AUTH_SERVICE.recovery = true; authRecoveryUI(session.user);
        history.replaceState(null, '', location.pathname + location.search + AUTH_RECOVERY_ROUTE);
      }
      if (event === 'SIGNED_OUT') trackerCloud.hideAccount();
      else if (navigator.onLine !== false || session?.user?.id) trackerCloud.invalidate(session?.user?.id || null);
      const serial = ++AUTH_SERVICE.eventSerial;
      // SDK calls must run outside the synchronous Auth notification callback.
      setTimeout(async () => {
        if (serial !== AUTH_SERVICE.eventSerial) return;
        if (event === 'SIGNED_OUT') {
          const shouldRouteOut = authVerified();
          ++AUTH_SERVICE.revision; AUTH_SERVICE.user = null; AUTH_SERVICE.profile = null;
          AUTH_SERVICE.pendingSignup = null; AUTH_SERVICE.recovery = false; authRecoveryUI(); S.account = null;
          if (typeof trackerCloud !== 'undefined') trackerCloud.sessionChanged();
          if (AUTH_SERVICE.ready && shouldRouteOut) returnToPublicLanding();
          return;
        }
        if (navigator.onLine === false) return;
        try { await authRefresh(session); } catch { AUTH_SERVICE.user = null; AUTH_SERVICE.profile = null; S.account = null; }
        if (typeof trackerCloud !== 'undefined') trackerCloud.sessionChanged();
        if (!AUTH_SERVICE.ready) return;
        render();
        if (AUTH_SERVICE.recovery && authVerified()) openAccount('reset');
        else if (modalOpen() && ['account', 'reset'].includes(acctMode)) drawAccount();
      }, 0);
    });
    window.addEventListener('online', async () => {
      const revision = AUTH_SERVICE.revision;
      try {
        const { data, error } = await AUTH_SERVICE.client.auth.getSession();
        if (!error && revision === AUTH_SERVICE.revision) await authRefresh(data?.session);
      } catch { /* cached Tracker remains available if verification cannot finish */ }
      render();
    });
    if (navigator.onLine === false) { trackerCloud.restoreOffline(); return; }
    // Own the exchange so SDK auto-detection cannot consume the same code twice.
    const callback = new URL(location.href);
    const code = callback.searchParams.get('code');
    const linkError = callback.searchParams.get('error_code') || callback.searchParams.get('error');
    const reset = location.hash === AUTH_RECOVERY_ROUTE;
    if (code || linkError) {
      let failure = linkError || '';
      if (code) {
        try {
          const { error } = await AUTH_SERVICE.client.auth.exchangeCodeForSession(code);
          if (error) { AUTH_SERVICE.recovery = false; authRecoveryUI(); failure = error.message || 'failed'; }
        } catch (e) { failure = e?.message || 'failed'; }
      }
      ['code', 'error', 'error_code', 'error_description'].forEach(k => callback.searchParams.delete(k));
      history.replaceState(null, '', callback.pathname + callback.search + location.hash);
      AUTH_SERVICE.notice = authLinkNotice(failure, reset);
    }
    const { data, error } = await AUTH_SERVICE.client.auth.getSession();
    if (!error) await authRefresh(data?.session);
    else if (error.name === 'AuthRetryableFetchError') trackerCloud.restoreOffline(true);
    authResumeRecovery();
  } catch {
    AUTH_SERVICE.user = null; AUTH_SERVICE.profile = null; S.account = null;
  } finally { AUTH_SERVICE.ready = true; if (typeof trackerCloud !== 'undefined') trackerCloud.sessionChanged(); if (AUTH_SERVICE.notice) setTimeout(authShowNotice, 700); }
}
if (!CONFIG.demo) {
  FORMS['auth-login'] = f => authSubmit(f, async () => {
    const email = f.email.value.trim().toLowerCase(), password = f.password.value;
    acctEmail = email;
    if (!emailOk(email) || password.length < 8) return authShowError('Incorrect email or password.');
    try {
      const { data, error } = await AUTH_SERVICE.client.auth.signInWithPassword({ email, password });
      if (error || !await authRefresh(data?.session)) return authShowError('Incorrect email or password.');
      finishAccountLogin(f.isConnected ? f.dataset.destination : '');
    } catch { authShowError('Incorrect email or password.'); }
  });
  FORMS['auth-signup'] = f => authSubmit(f, async () => {
    const email = f.email.value.trim().toLowerCase(), password = f.password.value;
    const name = f.name.value.trim().slice(0, 40); acctEmail = email;
    if (!emailOk(email)) return authShowError('Enter a valid email address.');
    if (password.length < 8 || !/[a-z]/i.test(password) || !/\d/.test(password))
      return authShowError('Use at least 8 characters with a letter and a number.');
    if (!f.agree.checked) return authShowError("Please confirm you've read how your data is handled.");
    try {
      const { data, error } = await AUTH_SERVICE.client.auth.signUp({
        email, password, options: { emailRedirectTo: authRedirect(),
          data: { display_name: name, consent_version: LEGAL_VERSION } }
      });
      if (error) return authShowError('Unable to create account. Please try again.');
      if (data?.session) await authRefresh(data.session);
      else AUTH_SERVICE.pendingSignup = { name, email, verified: false, eligible: false, role: 'member' };
      S.consent = { data: LEGAL_VERSION, at: now() }; persist();
      acctMode = 'account'; render(); drawAccount();
      toast('Account created. Check your email to verify.', 'mail');
    } catch { authShowError('Unable to create account. Please try again.'); }
  });
  FORMS['auth-forgot'] = f => authSubmit(f, async () => {
    const email = f.email.value.trim();
    if (!emailOk(email)) return authShowError('Enter a valid email address.');
    acctEmail = email;
    try { await AUTH_SERVICE.client.auth.resetPasswordForEmail(email, { redirectTo: authRecoveryRedirect() }); } catch {}
    // Identical acknowledgement for existing, unknown, rate-limited and failed requests.
    acctMode = 'sent'; drawAccount();
  });
  FORMS['auth-reset'] = f => authSubmit(f, async () => {
    if (!AUTH_SERVICE.recovery || !authVerified()) return authShowError('Unable to reset password. Open the reset link from your email.');
    const password = f.p1.value;
    if (password.length < 8 || !/[a-z]/i.test(password) || !/\d/.test(password))
      return authShowError('Use at least 8 characters with a letter and a number.');
    if (password !== f.p2.value) return authShowError("The passwords don't match.");
    try {
      const { error } = await AUTH_SERVICE.client.auth.updateUser({ password });
      if (error) return authShowError('Unable to reset password. Please try again.');
      await authSignOut(); acctMode = 'login'; returnToPublicLanding(); drawAccount();
      toast('Password updated. Log in with your new password.', 'key');
    } catch { authShowError('Unable to reset password. Please try again.'); }
  });
  FORMS['acct-name'] = f => authSubmit(f, async () => {
    if (!authVerified()) return;
    try {
      await authSetDisplayName(f.name.value.trim().slice(0, 40));
      render(); drawAccount(); toast('Display name saved', 'check');
    } catch { authShowError('Unable to save display name. Please try again.'); }
  });
  FORMS['tr-name'] = async f => {
    const name = f.name.value.trim().slice(0, 40);
    if (!authVerified()) {
      S.guestName = name; persist(); closeModal(); toast('Name updated', 'check'); render(); return;
    }
    return authSubmit(f, async () => {
      try {
        await authSetDisplayName(name);
        S.guestName = name; persist(); closeModal(); toast('Name updated', 'check'); render();
      } catch { authShowError('Unable to save display name. Please try again.'); }
    });
  };
  ACTIONS['acct-resend'] = async () => {
    const email = AUTH_SERVICE.user?.email || AUTH_SERVICE.pendingSignup?.email;
    if (!authAvailable() || !email) return void toast(SHARED_UNAVAILABLE, 'lock');
    try {
      const { error } = await AUTH_SERVICE.client.auth.resend({ type: 'signup', email, options: { emailRedirectTo: authRedirect() } });
      if (error) throw error;
      toast('Verification email sent again', 'mail');
    } catch { toast('Unable to resend verification email. Please try again.', 'alert'); }
  };
  CHANGES['acct-eligible'] = async el => {
    if (!authVerified() || !el.checked) { el.checked = !!S.account?.eligible; return; }
    el.disabled = true;
    try {
      const { error } = await AUTH_SERVICE.client.rpc('confirm_eligibility', { p_adult: true, p_guidelines: true });
      if (error) throw error;
      AUTH_SERVICE.profile = await authLoadProfile(AUTH_SERVICE.user); authMirrorProfile();
      if (!S.account?.eligible) throw new Error('Eligibility unavailable');
      toast('Eligibility confirmed', 'shield'); render(); drawAccount();
    } catch { el.checked = !!S.account?.eligible; el.disabled = false; toast('Unable to confirm eligibility. Please try again.', 'alert'); }
  };
}
