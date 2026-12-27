/* =====================================================================
   ScholarsGram v6 · mocks.js — BETA graduate trainee mocks: solo and challenges.
   Questions, scoring and the leave count live in Supabase (mock_* RPCs).
   Leaving the screen: one warning, then the mock is submitted. A website can
   only detect this, not block it, and cannot see screen sharing.
   ===================================================================== */

const MOCK_PACKS = { gt_general: ['General GT', 'Numerical, verbal and logical reasoning'], oil_gas: ['Oil and gas', 'General GT plus technical questions'] };
const MOCK_SIZES = [10, 20, 30, 40];                // one minute per question, same rule as mock_start
const MOCK_KEY = 'sg_mock_attempt';                 // sessionStorage, so a reload does not lose the attempt
const MOCK_SECTIONS = { numerical: 'Numerical', verbal: 'Verbal', logical: 'Logical', og_technical: 'Oil and gas' };

const mocks = {
  pack: 'gt_general', size: 20, run: null, result: null, busy: false, err: '', away: false, timer: null,
  alias: '', list: null, listAt: 0, view: null,
  owner: () => (typeof AUTH_SERVICE !== 'undefined' && AUTH_SERVICE.user?.id) || S.account?.id || null,
  save() {
    try { mocks.run ? sessionStorage.setItem(MOCK_KEY, JSON.stringify(mocks.run)) : sessionStorage.removeItem(MOCK_KEY); } catch { /* kept in memory */ }
  },
  /* drop another account's attempt, and pick ours back up after a reload */
  sync() {
    const me = mocks.owner();
    if (mocks.who !== me) { mocks.who = me; Object.assign(mocks, { alias: '', list: null, listAt: 0, view: null, result: null }); }
    if (mocks.run && mocks.run.owner !== me) mocks.stop();
    if (mocks.run || !me) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(MOCK_KEY));
      if (saved?.owner === me) { mocks.run = saved; mocks.tick(); if (saved.leaves >= 2) mocks.submit(); }
    } catch { /* nothing to restore */ }
  },
  left: () => Math.max(0, Math.ceil((mocks.run.endsAt - Date.now()) / 1000)),
  canAnswer: () => mocks.run && !mocks.busy && mocks.run.leaves < 2 && mocks.left() > 0,
  clock: s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`,
  tick() {
    clearInterval(mocks.timer);
    mocks.timer = setInterval(() => {
      if (!mocks.run) return clearInterval(mocks.timer);
      const s = mocks.left(), el = $('#mockClock');
      if (el) { el.textContent = mocks.clock(s); el.classList.toggle('low', s <= 60); }
      if (!s && !mocks.err) mocks.submit();
    }, 500);
  },
  stop() { clearInterval(mocks.timer); mocks.run = null; mocks.err = ''; mocks.away = false; mocks.save(); },
  async start() {
    if (mocks.busy || mocks.run) return;
    mocks.busy = true; mocks.err = ''; mocks.result = null; render();
    try {
      const d = await hubCloud.rpc('mock_start', { p_pack: mocks.pack, p_count: mocks.size });
      mocks.run = { owner: mocks.owner(), attempt: d.attempt, questions: d.questions, answers: {}, i: 0, leaves: 0, endsAt: Date.parse(d.expiresAt) || Date.now() + d.questions.length * 60000 };
      mocks.save(); mocks.tick();
    } catch (e) { mocks.err = hubMsg(e); }
    mocks.busy = false; render();
  },
  /* start or resume my side of a challenge */
  async play(id) {
    if (mocks.busy || mocks.run) return;
    mocks.busy = true; mocks.err = ''; render();
    try {
      const d = await hubCloud.rpc('mock_challenge_play', { p_id: id });
      mocks.run = { owner: mocks.owner(), attempt: d.attempt, challenge: id, questions: d.questions, answers: {}, i: 0, leaves: d.leaves, endsAt: Date.now() + d.secondsLeft * 1000 };
      mocks.save(); mocks.tick(); mocks.view = null; mocks.listAt = 0;
    } catch (e) { mocks.err = hubMsg(e); }
    mocks.busy = false; render();
    if (mocks.run && mocks.run.leaves >= 2) mocks.submit();
  },
  async create() {
    if (mocks.busy || mocks.run) return;
    mocks.busy = true; mocks.err = ''; render();
    try {
      const c = await hubCloud.rpc('mock_challenge_create', { p_pack: mocks.pack, p_count: mocks.size, p_alias: mocks.alias.trim() || null });
      mocks.alias = ''; mocks.listAt = 0; mocks.busy = false; nav('#/hub/mocks?c=' + c.id); return;
    } catch (e) { mocks.err = hubMsg(e); }
    mocks.busy = false; render();
  },
  async loadList() {
    if (Date.now() - mocks.listAt < 30000) return;
    mocks.listAt = Date.now(); const me = mocks.who;
    try { const list = await hubCloud.rpc('mock_challenge_list'); if (me !== mocks.who) return; const changed = JSON.stringify(list) !== JSON.stringify(mocks.list); mocks.list = list; if (changed && !mocks.run && route().v === 'mocks') render(); }
    catch { /* pseudonym missing or offline: the create button explains why */ }
  },
  async open(id) {
    const view = mocks.view = { id, data: null, err: '' };
    try { view.data = await hubCloud.rpc('mock_challenge_get', { p_id: id }); }
    catch (e) { view.err = hubMsg(e); }
    if (mocks.view === view && !mocks.run && route().v === 'mocks') render();
  },
  async submit() {
    const run = mocks.run; if (!run || mocks.busy) return;
    mocks.busy = true; mocks.err = ''; closeModal(); render();
    try {
      const r = await hubCloud.rpc('mock_submit', { p_attempt: run.attempt, p_answers: run.answers });
      mocks.stop();
      if (r.challenge) {
        mocks.view = null; mocks.listAt = 0;
        toast(r.late ? 'Time ran out, so your answers were not counted' : 'Submitted. Results show when you have both played', r.late ? 'alert' : 'check');
        if (location.hash.startsWith('#/hub/mocks')) history.replaceState(null, '', '#/hub/mocks?c=' + r.challenge);
      } else {
        mocks.result = { ...r, questions: run.questions, attempt: run.attempt };
        if (location.hash !== '#/hub/mocks') { history.replaceState(null, '', location.hash.startsWith('#/hub/mocks') ? '#/hub/mocks' : location.hash); toast('Your mock was submitted', 'check'); }
      }
    } catch (e) {
      mocks.err = hubMsg(e);
      if (/already submitted|No mock found/.test(mocks.err)) { const msg = mocks.err; mocks.stop(); mocks.err = msg; }
    }
    mocks.busy = false; render();
  },
  /* one "leave" per trip away, however many events the browser fires for it */
  leave() {
    const run = mocks.run; if (!run || mocks.away || mocks.busy) return;
    mocks.away = true; run.leaves += 1; mocks.save();
    hubCloud.rpc('mock_leave', { p_attempt: run.attempt }).catch(() => { /* the screen still enforces the limit */ });
    if (run.leaves >= 2) return void mocks.submit();
    modal(`<div class="modal narrow" role="alertdialog" aria-modal="true" aria-labelledby="mlT"><div class="m-body" style="padding:24px 20px 8px">
      <h3 id="mlT" style="margin:0 0 6px;font-size:17px">You left the mock</h3><p class="sub" style="margin:0;font-size:14px">The timer kept running. If you leave again, your mock is submitted as it is.</p></div>
      <div class="m-foot" style="border:0;justify-content:flex-end"><button type="button" class="btn btn-primary" data-action="mock-resume">Back to the mock</button></div></div>`);
  },
  back() { if (!document.hidden) mocks.away = false; }
};
document.addEventListener('visibilitychange', () => document.hidden ? mocks.leave() : mocks.back());
window.addEventListener('blur', () => mocks.leave());
window.addEventListener('focus', () => mocks.back());
window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/hub/mocks')) mocks.leave(); else mocks.back(); });

const mocksVisible = () => betaOn('mocks');

function renderMocks(r) {
  const m = $('#main'); mocks.sync();
  const link = r?.q.get('c');
  const head = `<button type="button" class="back" data-nav="#/hub">${I.back}Hub</button><div class="lib-head"><div class="grow"><h2>Graduate trainee mocks ${betaTag('mocks')}</h2>
    <p class="sub">Timed practice questions written for ScholarsGram. Not affiliated with any employer.</p></div></div>`;
  const note = (msg, btn = '') => { m.innerHTML = head + `<div class="callout c-gold">${I.lock}<div class="grow">${msg}${btn}</div></div>`; };
  const acct = l => `<div class="row" style="margin-top:8px"><button type="button" class="btn btn-ghost btn-sm" data-action="account">${l}</button></div>`;
  if (!mocksVisible()) return note('Mocks are switched off right now.');
  if (!signedIn()) return note('Sign in to take a mock.', acct('Sign in'));
  if (!S.account?.adultConfirmed && !S.account?.eligible) return note('Confirm you are 18 or older and accept the Community Guidelines to take mocks.', acct('Open account'));
  if (!inBeta()) return note('Join the beta from your account to take mocks.', acct('Open account'));
  const error = mocks.err ? `<div class="callout c-rose" role="alert">${I.alert}<div class="grow">${esc(mocks.err)}</div></div>` : '';
  if (mocks.run) return mockQuestion(m, error);
  if (link) return mockChallenge(m, head, error, link);
  mocks.view = null;
  if (mocks.result) return mockResult(m, head);
  mocks.loadList();
  const pick = (action, value, on, label, sub = '') => `<button type="button" class="mock-pick ${on ? 'on' : ''}" aria-pressed="${on}" data-action="${action}" data-v="${value}"><b>${label}</b>${sub ? `<span>${sub}</span>` : ''}</button>`;
  m.innerHTML = head + error + `<section class="card mock-card">
    <div class="mini-label">Choose a mock</div><div class="mock-picks">${Object.entries(MOCK_PACKS).map(([k, [l, s]]) => pick('mock-pack', k, mocks.pack === k, l, s)).join('')}</div>
    <div class="mini-label">Number of questions</div><div class="mock-picks four">${MOCK_SIZES.map(n => pick('mock-size', n, mocks.size === n, n, n + ' min')).join('')}</div>
    <p class="note">${I.shield}<span>Stay on this screen. Leaving once gives a warning; leaving twice submits your mock.</span></p>
    <button type="button" class="btn btn-primary" data-action="mock-start" ${mocks.busy ? 'disabled' : ''}>${mocks.busy ? 'Starting…' : 'Start mock'}</button></section>
    <section class="card mock-card"><h3 class="mock-h">Challenge someone</h3><p class="sub">Same mock and size as chosen above. You both have 48 hours. Higher score wins; faster time breaks a tie.</p>
      <label class="lbl" for="mockAlias">Their pseudonym <span class="opt">leave empty to get a link</span></label>
      <input id="mockAlias" class="field" maxlength="24" autocomplete="off" data-input="mock-alias" value="${esc(mocks.alias)}">
      <button type="button" class="btn btn-ghost mock-go" data-action="mock-challenge" ${mocks.busy ? 'disabled' : ''}>Create challenge</button></section>
    ${mocks.list?.length ? `<section class="card mock-card"><h3 class="mock-h">Your challenges</h3>${mocks.list.map(c => `<div class="set-row"><div><div class="lb">${esc(c.them || 'Waiting for someone')}</div>
      <div class="ds">${MOCK_PACKS[c.pack][0]} · ${c.count} questions · ${mockStatus(c)}</div></div><a class="btn btn-ghost btn-sm" href="#/hub/mocks?c=${c.id}">Open</a></div>`).join('')}</section>` : ''}`;
}
// A cached client sees the plain data after the question. Keep it as the SVG's text alternative.
function mockPrompt(q) {
  const plain = () => `<p class="mock-q">${esc(q.prompt)}</p>`;
  const c = q.exhibit;
  if (!c || !['bar', 'line', 'ring'].includes(c.kind)) return plain();
  const { kind, labels, series, values } = c;
  const ring = kind === 'ring';
  if (!Array.isArray(labels) || !labels.length || !Array.isArray(values) || values.length !== (ring ? 1 : 2)
      || !Array.isArray(series) || series.length !== values.length
      || !values.every(row => Array.isArray(row) && row.length === labels.length && row.every(n => Number.isFinite(n) && n >= 0))) return plain();
  const colors = ['#185ca1', '#b34812', '#087568', '#8047a4'];
  const label = (x, y, s, color = '#24344b', anchor = 'middle') =>
    `<text x="${x}" y="${y}" fill="${color}" text-anchor="${anchor}">${esc(s)}</text>`;
  let svg = label(12, 21, c.title, '#14283e', 'start');
  if (ring) {
    let offset = 0;
    values[0].forEach((v, i) => {
      svg += `<circle cx="82" cy="102" r="50" fill="none" stroke="${colors[i]}" stroke-width="25"
        pathLength="100" stroke-dasharray="${v} ${100-v}" stroke-dashoffset="${-offset}" transform="rotate(-90 82 102)"/>`;
      offset += v;
      svg += label(166, 61 + i * 30, `${i + 1}. ${labels[i]}`, colors[i], 'start') + label(305, 61 + i * 30, v + '%', colors[i], 'end');
      const angle = (offset - v / 2) * Math.PI / 50;
      svg += label(82 + 50 * Math.sin(angle), 106 - 50 * Math.cos(angle), i + 1, 'white');
    });
  } else {
    const peak = Math.max(1, ...values.flat());
    const step = 312 / labels.length;
    const line = kind === 'line';
    const x = (i, j) => 4 + step * (i + .5) + (line ? 0 : (j ? 15 : -15));
    const y = v => 163 - 92 * v / peak;
    svg += '<path d="M8 71H312 M8 117H312 M8 163H312" stroke="#d6dfea"/>';
    values.forEach((row, j) => {
      const color = colors[j];
      const dash = j ? 'stroke-dasharray="5 3"' : '';
      svg += label(14 + j * 152, 44, (line ? (j ? '■ ' : '● ') : (j ? 'Right · ' : 'Left · ')) + series[j], color, 'start');
      if (line) {
        const points = row.map((v, i) => `${x(i,j)},${y(v)}`).join(' ');
        svg += `<polyline points="${points}" stroke="${color}" ${dash} fill="none" stroke-width="2.5"/>`;
      }
      row.forEach((v, i) => {
        const cx = x(i,j), cy = y(v);
        if (line) {
          svg += j ? `<rect x="${cx-3}" y="${cy-3}" width="6" height="6" fill="${color}"/>`
            : `<circle cx="${cx}" cy="${cy}" r="3.5" fill="${color}"/>`;
        } else {
          svg += `<rect x="${cx-12}" y="${cy}" width="24" height="${163-cy}" rx="2" fill="${color}"/>`;
        }
        const below = line && (v < values[1-j][i] || (j && v === values[0][i]));
        svg += label(cx, cy + (below ? 17 : -8), v, color);
      });
    });
    labels.forEach((s, i) => { svg += label(4 + step * (i + .5), 183, s); });
  }
  const [question, ...fallback] = q.prompt.split('\n');
  return `<p class="mock-q">${esc(question)}</p>
    <svg role="img" aria-label="${esc(fallback.join(' ') || c.title)}" viewBox="0 0 320 194"
      style="display:block;height:auto;stroke:none;fill:initial;width:100%;max-width:460px;margin:0 auto 16px;background:#f7f9fc;border-radius:10px;font:600 13px system-ui">${svg}</svg>`;
}

function mockQuestion(m, error) {
  const run = mocks.run, q = run.questions[run.i], n = run.questions.length, done = Object.keys(run.answers).length, s = mocks.left();
  m.innerHTML = `<div class="mock-bar"><span>Question ${run.i + 1} of ${n} · ${done} answered</span><span id="mockClock" class="mock-clock ${s <= 60 ? 'low' : ''}" role="timer">${mocks.clock(s)}</span></div>${error}
    <section class="card mock-card"><div class="mini-label">${MOCK_SECTIONS[q.section] || ''}</div>${mockPrompt(q)}
      <div class="mock-opts" role="radiogroup" aria-label="Answers">${q.options.map((o, k) => `<button type="button" role="radio" ${mocks.canAnswer() ? '' : 'disabled'} aria-checked="${run.answers[q.id] === k}" class="mock-opt ${run.answers[q.id] === k ? 'on' : ''}" data-action="mock-answer" data-v="${k}">${esc(o)}</button>`).join('')}</div>
      <div class="row mock-nav"><button type="button" class="btn btn-ghost" data-action="mock-go" data-v="${run.i - 1}" ${run.i ? '' : 'disabled'}>Previous</button><span class="spacer"></span>
        ${run.i < n - 1 ? `<button type="button" class="btn btn-primary" data-action="mock-go" data-v="${run.i + 1}">Next</button>` : ''}
        <button type="button" class="btn ${run.i < n - 1 ? 'btn-ghost' : 'btn-primary'}" data-action="mock-finish" ${mocks.busy ? 'disabled' : ''}>${mocks.busy ? 'Submitting…' : 'Submit'}</button></div></section>`;
}
function mockReview(questions, review) {
  const by = Object.fromEntries(questions.map(q => [q.id, q]));
  return review.map((v, i) => { const q = by[v.id], yours = v.yours === null || v.yours === undefined ? null : Number(v.yours), ok = yours === v.answer;
    return `<section class="card mock-card"><span class="tag ${ok ? 'c-mint' : 'c-rose'}">${i + 1}. ${ok ? 'Correct' : yours === null ? 'Not answered' : 'Wrong'}</span>${mockPrompt(q)}
      ${ok || yours === null ? '' : `<p class="sub">Your answer: ${esc(q.options[yours])}</p>`}<p><b>Answer: ${esc(q.options[v.answer])}</b></p><p class="sub">${esc(v.explanation)}</p></section>`; }).join('');
}
function mockResult(m, head) {
  const r = mocks.result, hidden = r.total - r.review.length;
  m.innerHTML = head + `<section class="card mock-card"><div class="mock-score">${r.score}<small>/${r.total}</small></div>
      <p class="sub">Time used: ${mocks.clock(Math.min(r.seconds, r.total * 60))}${r.leaves ? ` · left the screen ${r.leaves} time${r.leaves === 1 ? '' : 's'}` : ''}</p>
      ${r.late ? '<p class="err">Time ran out before your answers reached us, so they were not counted.</p>' : ''}
      ${hidden ? `<p class="sub">${hidden} answer${hidden === 1 ? ' is' : 's are'} hidden while a challenge using the same question is open.</p>` : ''}
      <div class="row">${r.leaves < 2 ? mockShareBtn(r.attempt) : ''}<button type="button" class="btn btn-primary" data-action="mock-again">New mock</button></div></section>
    ${mockReview(r.questions, r.review)}`;
}
const mockShareBtn = (id, won) => `<button type="button" class="btn btn-ghost" data-action="mock-share" data-v="${id}">${won ? 'Share my win' : 'Share my score'}</button>`;
/* the server writes the post; here the player only picks which cohort */
async function mockSharePick(id) {
  try {
    const rooms = await hubCloud.rpc('mock_share_targets');
    modal(`<div class="modal narrow" role="dialog" aria-modal="true" aria-labelledby="msT"><div class="m-head"><h3 id="msT">Share to a cohort</h3>${xBtn}</div>
      <div class="m-body" style="padding:0 20px 20px"><p class="sub">Posts your score under your pseudonym. Your opponent is not named.</p>
      ${rooms.length ? `<div class="mock-opts">${rooms.map(r => `<button type="button" class="mock-opt" data-action="mock-share-to" data-v="${id}" data-room="${r.id}">${esc(r.name)}</button>`).join('')}</div>`
        : '<p>Join a cohort first, then share from here.</p><a class="btn btn-primary" href="#/cohorts/discover">Find a cohort</a>'}</div></div>`);
  } catch (e) { toast(hubMsg(e), 'alert'); }
}

const mockStatus = c => c.finished
  ? ({ won: 'You won', lost: 'You lost', draw: 'Draw', unplayed: 'Ended without both players' }[c.outcome] || 'Expired')
  : c.played ? 'Waiting for them' : c.started ? 'In progress' : 'Your turn';
function mockChallenge(m, head, error, id) {
  if (mocks.view?.id !== id) mocks.open(id);
  const back = '<button type="button" class="btn btn-ghost" data-action="mock-home">All mocks</button>';
  const v = mocks.view, c = v?.data;
  if (!c) { m.innerHTML = head + `<section class="card mock-card">${v?.err ? `<p>${esc(v.err)}</p>${back}` : pageLoader('Loading…')}</section>`; return; }
  const them = c.them || 'your opponent', link = !c.finished && c.mine && !c.theyPlayed;
  const side = (who, x) => `<div><div class="k">${esc(who)}</div><div class="v">${x ? `${x.score}/${c.count} · ${mocks.clock(Math.min(x.seconds, c.count * 60))}` : 'Did not play'}</div>${x?.leaves ? `<div class="sub">Left the screen ${x.leaves}×</div>` : ''}</div>`;
  m.innerHTML = head + error + `<section class="card mock-card"><h3 class="mock-h">${c.mine ? (c.them ? `You challenged ${esc(c.them)}` : 'Your challenge link') : `${esc(them)} challenged you`}</h3>
      <p class="sub">${MOCK_PACKS[c.pack][0]} · ${c.count} questions · ${c.count} minutes · ${c.finished ? 'ended' : 'open until ' + fmtDateTime(c.expiresAt)}</p>
      ${c.finished ? `<div class="mock-score">${mockStatus(c)}</div>${c.started || c.mine ? `<div class="kv">${side('You', c.you)}${side(them, c.their)}</div>` : ''}`
        : c.played ? `<p>Your answers are in. Scores and answers show once ${esc(them)} has played or the time is up.</p>`
        : `<p class="note">${I.shield}<span>Play in one sitting. Leaving once gives a warning; leaving twice submits.</span></p>`}
      <div class="row mock-nav">${!c.finished && !c.played ? `<button type="button" class="btn btn-primary" data-action="mock-play" data-v="${c.id}" ${mocks.busy ? 'disabled' : ''}>${c.started ? 'Continue' : c.mine ? 'Play my turn' : 'Accept and play'}</button>` : ''}
        ${link ? `<button type="button" class="btn btn-ghost" data-action="mock-copy" data-v="${c.id}">Copy challenge link</button>` : ''}
        ${c.finished && c.started && (c.you?.leaves || 0) < 2 ? mockShareBtn(c.id, c.outcome === 'won') : ''}
        ${!c.finished ? '<button type="button" class="btn btn-ghost" data-action="mock-refresh">Refresh</button>' : ''}${back}</div></section>
    ${c.review ? mockReview(c.questions, c.review) : ''}`;
}
/* ---------- challenge from a chat ---------- */
const MOCK_LINK = /https?:\/\/[^\s<]*#\/hub\/mocks\?c=([0-9a-f-]{36})/;
const mockDmButton = () => mocksVisible() && signedIn() && inBeta()
  ? `<button type="button" class="icon-btn" data-action="mock-dm" aria-label="Challenge to a mock" title="Challenge to a mock">${I.bolt}</button>` : '';
/* a challenge link in a message opens inside the app */
function mockDmBody(body) {
  const hit = MOCK_LINK.exec(body || '');
  if (!hit) return fmt(body);
  return `${fmt(body.replace(hit[0], '').trim())}<a class="mock-dm-link" href="#/hub/mocks?c=${hit[1]}">${I.bolt}Open challenge</a>`;
}
function mockDmModal() {
  const c = curConv(); if (!c) return;
  const pick = (action, v, on, label, sub) => `<button type="button" class="mock-pick ${on ? 'on' : ''}" aria-pressed="${on}" data-action="${action}" data-v="${v}"><b>${label}</b><span>${sub}</span></button>`;
  modal(`<div class="modal narrow" role="dialog" aria-modal="true" aria-labelledby="mdT"><div class="m-head"><h3 id="mdT">Challenge ${esc(c.peer)}</h3>${xBtn}</div>
    <div class="m-body" style="padding:0 20px 20px"><div class="mock-picks">${Object.entries(MOCK_PACKS).map(([k, [l, s]]) => pick('mock-dm-pack', k, mocks.pack === k, l, s)).join('')}</div>
      <div class="mock-picks four">${MOCK_SIZES.map(n => pick('mock-dm-size', n, mocks.size === n, n, n + ' min')).join('')}</div>
      <p class="sub">You both have 48 hours. They need to be in the beta to play.</p>
      <button type="button" class="btn btn-primary" data-action="mock-dm-send">${I.bolt}Send challenge</button></div></div>`);
}
async function mockDmSend() {
  const c = curConv(); if (!c || mocks.busy) return;
  mocks.busy = true;
  try {
    const x = await hubCloud.rpc('mock_challenge_create', { p_pack: mocks.pack, p_count: mocks.size, p_alias: c.peer });
    mocks.listAt = 0; closeModal();
    const link = location.origin + location.pathname + '#/hub/mocks?c=' + x.id;
    const sent = await dm.send(c.id, `I challenge you to a ${MOCK_PACKS[mocks.pack][0]} mock, ${mocks.size} questions. ${link}`);
    if (sent) dmRefresh(); else toast('Challenge created, but the message did not send. Copy the link from GT mocks.', 'alert');
  } catch (e) { closeModal(); toast(hubMsg(e), 'alert'); }
  mocks.busy = false;
}
INPUTS['mock-alias'] = el => { mocks.alias = el.value; };
Object.assign(ACTIONS, {
  'mock-challenge': () => mocks.create(),
  'mock-dm': () => mockDmModal(),
  'mock-dm-pack': a => { mocks.pack = a.dataset.v; mockDmModal(); },
  'mock-dm-size': a => { mocks.size = Number(a.dataset.v); mockDmModal(); },
  'mock-dm-send': () => mockDmSend(),
  'mock-share': a => mockSharePick(a.dataset.v),
  'mock-share-to': async a => {
    if (mocks.busy || mocks.run) return; mocks.busy = true;
    try { await hubCloud.rpc('mock_share', { p_id: a.dataset.v, p_cohort: a.dataset.room }); closeModal(); toast('Posted to your cohort', 'check'); cohortCloud.load(true); }
    catch (e) { closeModal(); toast(hubMsg(e), 'alert'); }
    mocks.busy = false;
  },
  'mock-play': a => mocks.play(a.dataset.v),
  'mock-refresh': () => { mocks.view = null; mocks.err = ''; render(); },
  'mock-home': () => { mocks.view = null; mocks.err = ''; mocks.listAt = 0; nav('#/hub/mocks'); },
  'mock-copy': async a => { const url = location.origin + location.pathname + '#/hub/mocks?c=' + a.dataset.v;
    try { await navigator.clipboard.writeText(url); toast('Link copied', 'check'); }
    catch { modal(`<div class="modal narrow" role="dialog" aria-modal="true" aria-label="Challenge link"><div class="m-body" style="padding:24px 20px"><input class="field" readonly value="${esc(url)}" aria-label="Challenge link"></div><div class="m-foot"><button type="button" class="btn btn-ghost" data-action="close">Close</button></div></div>`); } },
  'mock-pack': a => { mocks.pack = a.dataset.v; render(); },
  'mock-size': a => { mocks.size = Number(a.dataset.v); render(); },
  'mock-start': () => mocks.start(),
  'mock-answer': a => { const run = mocks.run; if (!mocks.canAnswer()) return; run.answers[run.questions[run.i].id] = Number(a.dataset.v); mocks.save(); render(); },
  'mock-go': a => { if (!mocks.run) return; mocks.run.i = Number(a.dataset.v); mocks.save(); render(); },
  'mock-resume': () => { mocks.away = false; closeModal(); },
  'mock-finish': () => { const run = mocks.run; if (!run) return; const open = run.questions.length - Object.keys(run.answers).length;
    if (!mocks.canAnswer() || !open) return void mocks.submit();
    confirmModal({ title: 'Submit now?', body: `${open} question${open === 1 ? ' is' : 's are'} unanswered.`, ok: 'Submit' }, () => mocks.submit()); },
  'mock-again': () => { mocks.result = null; mocks.err = ''; render(); window.scrollTo({ top: 0 }); }
});
