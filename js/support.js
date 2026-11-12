/* =====================================================================
   ScholarsGram v6 · support.js — "Support the vision"
   Order of asks: 1) use it  2) share it  3) give feedback  4) donate.
   Donations go to a Paystack payment page. Until CONFIG.support.paystackUrl
   is set, the donate card shows "opening soon" and nothing is charged.
   ===================================================================== */

Object.assign(CONFIG, {
  support: {
    siteUrl: 'https://scholarsgram.vercel.app',
    paystackUrl: '',                       // e.g. 'https://paystack.shop/pay/scholarsgram' — set when your Paystack page is live
    amounts: [1000, 2500, 5000, 10000],    // NGN suggestions, shown on the button only (the Paystack page sets the real amount)
    shareText: 'I use ScholarsGram to track my scholarship, admission and job applications, with checklists that tell me what to do next. Free, no account needed:'
  }
});

const naira = n => '₦' + n.toLocaleString('en-NG');
function supportSteps() {
  const apps = S.apps.length, tasksDone = S.apps.reduce((n, a) => n + (a.pipeline || []).filter(t => t.status === 'complete').length, 0);
  const sp = S.support || {};
  return [
    { k: 'use', done: apps > 0 && tasksDone > 0, t: 'Use it for real', d: apps ? `${apps} application${apps === 1 ? '' : 's'} tracked, ${tasksDone} task${tasksDone === 1 ? '' : 's'} done. Keep going.` : 'Add one application you\'re actually working on.' },
    { k: 'share', done: !!sp.shared, t: 'Tell one friend', d: sp.shared ? 'Thank you for spreading the word.' : 'Someone applying this cycle would find this useful.' },
    { k: 'feedback', done: (S.feedback || []).length > 0 || !!sp.fbSent, t: 'Tell us what to fix', d: (S.feedback || []).length || sp.fbSent ? 'Got it. Every message is read.' : 'What confused you, broke, or felt missing?' }
  ];
}
function supportModal(tab) {
  const steps = supportSteps(), done = steps.filter(s => s.done).length, url = CONFIG.support.paystackUrl;
  const shareMsg = `${CONFIG.support.shareText} ${CONFIG.support.siteUrl}`;
  modal(`<div class="modal sv" role="dialog" aria-modal="true" aria-labelledby="svT">
    <div class="sv-close"><button type="button" class="icon-btn" data-action="close" aria-label="Close">${I.x}</button></div>
    <div class="sv-hero"><div class="sv-orb" aria-hidden="true"></div>
      <span class="ld-eyebrow" style="animation:none"><b>Early days</b>Built on limited resources</span>
      <h2 id="svT">Support ScholarsGram</h2>
      <p>ScholarsGram was built on limited resources with one goal: to help scholars around the world apply with less stress and more support. The best support is free: <b>use it, share it, and tell us what to fix.</b> If you can give, a donation helps us reach more scholars, wherever they are.</p></div>
    <div class="m-body">
      <div class="sv-prog"><div class="bar"><i style="width:${done / 3 * 100}%"></i></div><span>${done} of 3</span></div>
      <div class="sv-steps">${steps.map((s, i) => `<div class="sv-step ${s.done ? 'done' : ''}">
        <span class="sv-n">${s.done ? I.check : i + 1}</span><div class="grow"><b>${s.t}</b><div class="sub">${s.d}</div>
        ${s.k === 'use' && !s.done ? `<button type="button" class="btn btn-ghost btn-sm" data-action="sv-use">${I.plus}Add an application</button>` : ''}
        ${s.k === 'share' ? `<div class="row" style="margin-top:8px">
            <a class="btn btn-primary btn-sm" href="https://wa.me/?text=${encodeURIComponent(shareMsg)}" target="_blank" rel="noopener noreferrer" data-action="sv-shared" data-how="WhatsApp">${I.msg}WhatsApp</a>
            <button type="button" class="btn btn-ghost btn-sm" data-action="sv-copy">${I.copy}Copy invite</button>
            ${navigator.share ? `<button type="button" class="btn btn-ghost btn-sm" data-action="sv-native">${I.send}More</button>` : ''}</div>
            ${UI.svInvite ? `<textarea id="svInvite" class="field" rows="3" readonly style="margin-top:8px;font-size:13px" aria-label="Invite text">${esc(shareMsg)}</textarea>` : ''}` : ''}
        ${s.k === 'feedback' ? `<form data-form="sv-feedback" style="margin-top:8px"><textarea class="field" name="msg" rows="3" maxlength="1500" placeholder="The board view would be better if…" aria-label="Your feedback">${esc(UI.svPrefill || '')}</textarea>
            <div class="row" style="margin-top:8px"><select class="sel" name="kind" aria-label="Type"><option>Idea</option><option>Something broke</option><option>Confusing</option><option>Data request</option><option>Other</option></select>
            <span class="spacer"></span><button type="submit" class="btn btn-ghost btn-sm" ${CONFIG.demo || hubCloud.client() ? '' : 'disabled'}>${I.send}Send</button></div>${CONFIG.demo || hubCloud.client() ? '' : '<p class="note" role="status">' + SHARED_UNAVAILABLE + '</p>'}</form>` : ''}
        </div></div>`).join('')}</div>
      <div class="sv-donate ${url ? '' : 'off'}">
        <div class="row" style="flex-wrap:nowrap;align-items:flex-start"><span class="sv-heart">${I.heart}</span><div class="grow"><b>Want to chip in?</b>
          <div class="sub">${url ? 'Donations keep the servers running and the app free. Paid securely through Paystack.' : 'Donations will open soon through Paystack. For now, using and sharing the app means the most.'}</div></div></div>
        ${url ? `<div class="sv-amts">${CONFIG.support.amounts.map(a => `<a class="sv-amt" href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-action="sv-donate">${naira(a)}</a>`).join('')}<a class="sv-amt" href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-action="sv-donate">Other</a></div>
          <p class="note" style="margin-top:8px">${I.lock}<span>You'll pay on Paystack's secure page. ScholarsGram never sees your card details.</span></p>`
          : `<button type="button" class="btn btn-ghost btn-sm" disabled style="margin-top:10px">${I.heart}Donations opening soon</button>`}
      </div>
    </div></div>`);
}
Object.assign(ACTIONS, {
  support: (a, e) => { e?.preventDefault?.(); UI.menu = null; UI.svPrefill = a?.dataset?.prefill || ''; supportModal(); if (UI.svPrefill) setTimeout(() => { const t = $('[data-form="sv-feedback"] textarea'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); t.scrollIntoView({ block: 'center' }); } }, 60); },
  'sv-use': () => { closeModal(); nav('#/tracker'); setTimeout(() => appForm(null), 50); },
  'sv-shared': (a, e) => { S.support = { ...(S.support || {}), shared: now(), via: a.dataset.how }; persist(); setTimeout(() => supportModal(), 400); },
  'sv-copy': () => { const t = `${CONFIG.support.shareText} ${CONFIG.support.siteUrl}`;
    S.support = { ...(S.support || {}), shared: now(), via: 'copy' }; persist();
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { supportModal(); toast('Invite copied. Paste it anywhere.', 'copy'); },
      () => { UI.svInvite = true; supportModal(); const x = $('#svInvite'); if (x) { x.focus(); x.select(); } toast('Select the text to copy it', 'copy'); }); },
  'sv-native': () => navigator.share({ title: 'ScholarsGram', text: CONFIG.support.shareText, url: CONFIG.support.siteUrl })
    .then(() => { S.support = { ...(S.support || {}), shared: now(), via: 'share' }; persist(); supportModal(); }).catch(() => {}),
  'sv-donate': (a, e) => { if (!CONFIG.support.paystackUrl) { e.preventDefault(); return; } S.support = { ...(S.support || {}), donateClick: now() }; persist(); }
});
FORMS['sv-feedback'] = f => {
  const msg = f.msg.value.trim(); if (msg.length < 5) { f.msg.classList.add('bad'); f.msg.focus(); toast('Write a little more first'); return; }
  if (!CONFIG.demo) {   // server-backed: anyone can send; the server sets the sender label and applies the limits
    if (!hubCloud.client()) return void toast(SHARED_UNAVAILABLE, 'lock');
    const b = f.querySelector('button[type=submit]'); if (b) b.disabled = true;
    hubCloud.rpc('feedback_send', { p_kind: f.kind.value, p_msg: msg, p_route: location.hash.slice(0, 200) }).then(() => {
      S.support = { ...(S.support || {}), fbSent: now() }; UI.svPrefill = ''; persist(); toast('Thank you. Feedback sent.', 'heart'); supportModal(); },
      err => { if (b) b.disabled = false; toast(hubMsg(err), 'alert'); });
    return;
  }
  (S.feedback = S.feedback || []).unshift({ id: uid(), status: 'new', kind: f.kind.value, msg, at: now(), from: S.account ? (S.account.name || 'Member') : (S.guestName || 'Guest'), route: location.hash });
  UI.svPrefill = ''; persist(); toast('Thank you. Feedback sent.', 'heart'); supportModal();       // production: POST /api/feedback
};
const supportLink = () => `<button type="button" class="nav-item sv-link" data-action="support">${I.heart}<span class="nm">Support the vision</span></button>`;
