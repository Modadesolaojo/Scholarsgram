/* =====================================================================
   ScholarsGram v6 · mocks.js — BETA graduate trainee mocks (solo).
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
  owner: () => (typeof AUTH_SERVICE !== 'undefined' && AUTH_SERVICE.user?.id) || S.account?.id || null,
  save() {
    try { mocks.run ? sessionStorage.setItem(MOCK_KEY, JSON.stringify(mocks.run)) : sessionStorage.removeItem(MOCK_KEY); } catch { /* kept in memory */ }
  },
  /* drop another account's attempt, and pick ours back up after a reload */
  sync() {
    const me = mocks.owner();
    if (mocks.run && mocks.run.owner !== me) { mocks.stop(); mocks.result = null; }
    if (mocks.run || !me) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(MOCK_KEY));
      if (saved?.owner === me) { mocks.run = saved; mocks.tick(); if (saved.leaves >= 2) mocks.submit(); }
    } catch { /* nothing to restore */ }
  },
  left: () => Math.max(0, Math.ceil((mocks.run.endsAt - Date.now()) / 1000)),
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
    if (mocks.busy) return;
    mocks.busy = true; mocks.err = ''; mocks.result = null; render();
    try {
      const d = await hubCloud.rpc('mock_start', { p_pack: mocks.pack, p_count: mocks.size });
      mocks.run = { owner: mocks.owner(), attempt: d.attempt, questions: d.questions, answers: {}, i: 0, leaves: 0, endsAt: Date.now() + d.questions.length * 60000 };
      mocks.save(); mocks.tick();
    } catch (e) { mocks.err = hubMsg(e); }
    mocks.busy = false; render();
  },
  async submit() {
    const run = mocks.run; if (!run || mocks.busy) return;
    mocks.busy = true; mocks.err = ''; closeModal(); render();
    try {
      const r = await hubCloud.rpc('mock_submit', { p_attempt: run.attempt, p_answers: run.answers });
      mocks.result = { ...r, questions: run.questions }; mocks.stop();
      if (location.hash !== '#/hub/mocks') toast('Your mock was submitted', 'check');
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
window.addEventListener('hashchange', () => { if (location.hash !== '#/hub/mocks') mocks.leave(); else mocks.back(); });

const mocksVisible = () => betaOn('mocks');

function renderMocks() {
  const m = $('#main'); mocks.sync();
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
  if (mocks.result) return mockResult(m, head);
  const pick = (action, value, on, label, sub = '') => `<button type="button" class="mock-pick ${on ? 'on' : ''}" aria-pressed="${on}" data-action="${action}" data-v="${value}"><b>${label}</b>${sub ? `<span>${sub}</span>` : ''}</button>`;
  m.innerHTML = head + error + `<section class="card mock-card">
    <div class="mini-label">Choose a mock</div><div class="mock-picks">${Object.entries(MOCK_PACKS).map(([k, [l, s]]) => pick('mock-pack', k, mocks.pack === k, l, s)).join('')}</div>
    <div class="mini-label">Number of questions</div><div class="mock-picks four">${MOCK_SIZES.map(n => pick('mock-size', n, mocks.size === n, n, n + ' min')).join('')}</div>
    <p class="note">${I.shield}<span>Stay on this screen. Leaving once gives a warning; leaving twice submits your mock.</span></p>
    <button type="button" class="btn btn-primary" data-action="mock-start" ${mocks.busy ? 'disabled' : ''}>${mocks.busy ? 'Starting…' : 'Start mock'}</button></section>`;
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
      <div class="mock-opts" role="radiogroup" aria-label="Answers">${q.options.map((o, k) => `<button type="button" role="radio" aria-checked="${run.answers[q.id] === k}" class="mock-opt ${run.answers[q.id] === k ? 'on' : ''}" data-action="mock-answer" data-v="${k}">${esc(o)}</button>`).join('')}</div>
      <div class="row mock-nav"><button type="button" class="btn btn-ghost" data-action="mock-go" data-v="${run.i - 1}" ${run.i ? '' : 'disabled'}>Previous</button><span class="spacer"></span>
        ${run.i < n - 1 ? `<button type="button" class="btn btn-primary" data-action="mock-go" data-v="${run.i + 1}">Next</button>` : ''}
        <button type="button" class="btn ${run.i < n - 1 ? 'btn-ghost' : 'btn-primary'}" data-action="mock-finish" ${mocks.busy ? 'disabled' : ''}>${mocks.busy ? 'Submitting…' : 'Submit'}</button></div></section>`;
}
function mockResult(m, head) {
  const r = mocks.result, by = Object.fromEntries(r.questions.map(q => [q.id, q]));
  m.innerHTML = head + `<section class="card mock-card"><div class="mock-score">${r.score}<small>/${r.total}</small></div>
      <p class="sub">Time used: ${mocks.clock(Math.min(r.seconds, r.total * 60))}${r.leaves ? ` · left the screen ${r.leaves} time${r.leaves === 1 ? '' : 's'}` : ''}</p>
      ${r.late ? '<p class="err">Time ran out before your answers reached us, so they were not counted.</p>' : ''}
      <button type="button" class="btn btn-primary" data-action="mock-again">New mock</button></section>
    ${r.review.map((v, i) => { const q = by[v.id], yours = v.yours === null || v.yours === undefined ? null : Number(v.yours), ok = yours === v.answer;
      return `<section class="card mock-card"><span class="tag ${ok ? 'c-mint' : 'c-rose'}">${i + 1}. ${ok ? 'Correct' : yours === null ? 'Not answered' : 'Wrong'}</span>${mockPrompt(q)}
        ${ok || yours === null ? '' : `<p class="sub">Your answer: ${esc(q.options[yours])}</p>`}<p><b>Answer: ${esc(q.options[v.answer])}</b></p><p class="sub">${esc(v.explanation)}</p></section>`; }).join('')}`;
}
Object.assign(ACTIONS, {
  'mock-pack': a => { mocks.pack = a.dataset.v; render(); },
  'mock-size': a => { mocks.size = Number(a.dataset.v); render(); },
  'mock-start': () => mocks.start(),
  'mock-answer': a => { const run = mocks.run; if (!run) return; run.answers[run.questions[run.i].id] = Number(a.dataset.v); mocks.save(); render(); },
  'mock-go': a => { if (!mocks.run) return; mocks.run.i = Number(a.dataset.v); mocks.save(); render(); },
  'mock-resume': () => { mocks.away = false; closeModal(); },
  'mock-finish': () => { const run = mocks.run; if (!run) return; const open = run.questions.length - Object.keys(run.answers).length;
    if (mocks.err || !open) return void mocks.submit();
    confirmModal({ title: 'Submit now?', body: `${open} question${open === 1 ? ' is' : 's are'} unanswered.`, ok: 'Submit' }, () => mocks.submit()); },
  'mock-again': () => { mocks.result = null; mocks.err = ''; render(); window.scrollTo({ top: 0 }); }
});
