/* =====================================================================
   ScholarsGram v6 · landing.js — first-visit landing page
   Liquid chrome blobs (spring physics + SVG goo filter), bouncy type,
   glass preview cards, then "Get started" → name step → app.
   Shown at signed-out root entries; Tracker consent is handled separately. Respects prefers-reduced-motion.
   ===================================================================== */

let landingExit = null;
let LD = null;   // { raf, blobs, stage, onMove, io }

const bouncy = (text, start = 0, cls = '') => {
  let i = start;
  const html = text.split(' ').map(w => { let k = 0; return `<span class="w">${[...w].map(ch => `<span class="ch ${cls}" style="--i:${i++};--k:${k++}">${esc(ch)}</span>`).join('')}</span>`; }).join('<span class="sp"> </span>');
  return { html, next: i };
};

function landingHTML(step) {
  const startLabel = hasLocalApplications() ? 'Continue tracking' : 'Get started';
  const l1 = bouncy('Every application.'), l2a = bouncy('One', l1.next), l2b = bouncy('calm', l2a.next + 1, 'chrome-text'), l2c = bouncy('place.', l2b.next + 1);
  const hero = step === 'ask' ? `
    <div class="ld-ask" role="dialog" aria-labelledby="askT">
      <div class="ld-eyebrow" style="animation:none"><b>Welcome</b>to ScholarsGram</div>
      <h2 id="askT" style="margin-top:14px">What should we call you?</h2>
      <p class="sub" style="font-size:15px;margin:0">Optional. It's only shown to you, on your tracker.</p>
      <input id="ldName" class="field" maxlength="40" placeholder="First name" autocomplete="given-name" aria-labelledby="askT" data-enter="land-go" value="${esc(S.guestName || '')}">
      ${CONFIG.demo ? '<label class="toggle" style="margin-top:14px"><input type="checkbox" id="ldSample"> Load sample applications to explore</label>' : ''}
      ${hasCurrentConsent() ? '' : `<label class="toggle consent" style="margin-top:10px"><input type="checkbox" id="ldConsent" data-change="ld-consent"> <span>I've read <a href="#/legal/data" data-action="legal" data-doc="data">how ScholarsGram handles my data</a>.</span></label>`}
      <div class="err" id="ldErr" role="alert"></div>
      <div class="row"><button type="button" class="chrome-btn" data-action="land-go">Start tracking${I.chev}</button>
        <button type="button" class="link-btn" data-action="land-skip">Skip for now</button></div>
      <p class="note" style="margin-top:16px">${I.device}<span>No account needed. Your tracker stays in this browser.</span></p>
    </div>` : `
    <div>
      <span class="ld-eyebrow"><b>Free</b>No account needed to start</span>
      <h1 class="ld-h1" id="ldH1" aria-label="Every application. One calm place."><span class="ln" aria-hidden="true">${l1.html}</span><span class="ln" aria-hidden="true">${l2a.html}<span class="sp"> </span>${l2b.html}<span class="sp"> </span>${l2c.html}</span></h1>
              <p class="ld-lead">Track scholarships, admissions and jobs with checklists that tell you what to do next. Already have a list? Upload it. Find reviewed opportunities and apply alongside people one step ahead of you.</p>
      <div class="ld-cta"><button type="button" class="chrome-btn" data-action="land-start">${startLabel}${I.chev}</button>
        <button type="button" class="btn btn-ghost" data-action="land-signin">I have an account</button></div>
      <div class="ld-note"><span>${I.check}Works offline in your browser</span><span>${I.check}Import your list in seconds</span><span>${I.check}Every Hub post reviewed</span></div>
    </div>`;
  return `<div class="ld-bg"></div>
  <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><filter id="goo" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceGraphic" stdDeviation="16" result="b"/><feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10" result="g"/>
    <feComposite in="SourceGraphic" in2="g" operator="atop"/></filter></defs></svg>
  <div class="ld-wrap">
    <nav class="ld-nav"><span class="brand">${logoMark(34)}ScholarsGram</span>
      <span class="sp"></span><button type="button" class="icon-btn" data-action="theme-toggle" aria-label="Switch theme">${S.theme === 'dark' ? I.sun : I.moon}</button>
      <button type="button" class="btn btn-ghost btn-sm hide-xs" data-action="land-signin">Sign in</button>
      ${step === 'ask' ? '' : `<button type="button" class="btn btn-primary btn-sm" data-action="land-start">${startLabel}</button>`}</nav>
    <section class="ld-hero">
      ${hero}
      <div class="ld-stage" id="ldStage">
                <div class="goo" id="ldGoo" aria-hidden="true"></div><div id="ldSpec" aria-hidden="true"></div>
        <div class="ld-msc" aria-hidden="true">${mascotSVG({ size: 120, mood: step === 'ask' ? 'happy' : 'wave' })}</div>
        <button type="button" class="gcard gc1 c-brand" data-action="land-feature" data-feature="tracker" aria-label="Open Tracker"><span class="k">${I.tracker}Tracker</span><span class="t">${CONFIG.demo ? 'MSc Sustainable Energy' : 'Your applications'}</span><span class="bar c-brand"><i style="width:${CONFIG.demo ? 72 : 0}%;background:var(--c)"></i></span><span class="r"><span>${CONFIG.demo ? 'Pipeline 72%' : 'Ready when you are'}</span><span class="due soon">${CONFIG.demo ? '5 days left' : ''}</span></span></button>
        <button type="button" class="gcard gc2 c-rose" data-action="land-feature" data-feature="hub" aria-label="Open Hub"><span class="k">${I.live}Hub${CONFIG.demo ? ' · live' : ''}</span><span class="t">${CONFIG.demo ? 'Essay clinic: leadership prompts' : 'Reviewed opportunities'}</span><span class="r"><span class="live-pill">Live now</span><span>${CONFIG.demo ? '142 joined' : ''}</span></span></button>
        <button type="button" class="gcard gc3 c-violet" data-action="land-feature" data-feature="cohorts" aria-label="Open Cohorts"><span class="k">${I.cohorts}Cohorts</span><span class="t">${CONFIG.demo ? '"Pick one decision, give a number."' : 'Apply alongside others'}</span><span class="r"><span class="stage s3">Live now</span><span class="ahead">${CONFIG.demo ? '1 step ahead' : ''}</span></span></button>
      </div>
    </section>
    ${step === 'ask' ? '' : `
    <section class="ld-sec">
      <h2>Three tools. <span class="chrome-text">One flow.</span></h2>
      <p class="ld-sub">Everything you need from the first search to the offer letter.</p>
      <div class="ld-feats">
        <article class="ld-feat c-brand"><div class="ic">${I.tracker}</div><h3>Tracker</h3><p>Every application, deadline and document in one place.</p>
          <ul><li>${I.check}Checklists built for each type</li><li>${I.check}A clear next action, with reasons</li><li>${I.check}Board, analytics and backups</li></ul></article>
        <article class="ld-feat c-sun"><div class="ic">${I.hub}</div><h3>Applications Hub</h3><p>Opportunities, events and success stories from the community.</p>
          <ul><li>${I.check}Reviewed before publishing</li><li>${I.check}Live sessions you can join</li><li>${I.check}Add to your tracker in one tap</li></ul></article>
        <article class="ld-feat c-violet"><div class="ic">${I.cohorts}</div><h3>Cohorts</h3><p>Apply alongside people chasing the same opportunity.</p>
          <ul><li>${I.check}Advice from one step ahead</li><li>${I.check}Pseudonymous by design</li><li>${I.check}Private messages with safety checks</li></ul></article>
      </div>
    </section>
        ${landingStoriesHTML()}
    <section class="ld-band"><h2>Your next application starts here.</h2><p>Free, no account needed, ready in ten seconds.</p>
      <button type="button" class="chrome-btn" data-action="land-start">${startLabel}${I.chev}</button></section>
    <p class="ld-foot">ScholarsGram · Built for applicants across Africa and beyond<br><a href="#/legal/data" data-action="legal" data-doc="data">Your data</a><a href="#/support" data-action="support">Support the vision</a><a href="#/legal/guidelines" data-action="legal" data-doc="guidelines">Community Guidelines</a></p>`}
  </div>`;
}

/* ---------- liquid chrome physics ---------- */
function startLiquid() {
  stopLiquid();
  const stage = $('#ldStage'), goo = $('#ldGoo'), specL = $('#ldSpec'); if (!stage) return;
  const W = () => stage.clientWidth, Hh = () => stage.clientHeight;
  const small = W() < 500, N = small ? 5 : 7;
  const kinds = ['b1', 'b2', '', 'b3', 'b1', '', 'b2'];
  const blobs = Array.from({ length: N }, (_, i) => {
    const r = (small ? 46 : 60) + Math.random() * (small ? 34 : 56);
    const b = { r, x: r + Math.random() * Math.max(1, W() - 2 * r), y: r + Math.random() * Math.max(1, Hh() - 2 * r),
      vx: (Math.random() - .5) * 220, vy: (Math.random() - .5) * 220, sx: 1, sy: 1, svx: 0, svy: 0 };
    b.el = document.createElement('div'); b.el.className = 'blob ' + kinds[i % kinds.length]; b.el.style.width = b.el.style.height = 2 * r + 'px';
    b.sp = document.createElement('div'); b.sp.className = 'spec'; b.sp.style.width = r * .7 + 'px'; b.sp.style.height = r * .45 + 'px';
    goo.appendChild(b.el); specL.appendChild(b.sp); return b;
  });
  const ptr = { x: -999, y: -999, on: false };
  const onMove = e => { const p = e.touches ? e.touches[0] : e, rc = stage.getBoundingClientRect(); ptr.x = p.clientX - rc.left; ptr.y = p.clientY - rc.top; ptr.on = true;
    $$('.gcard', stage).forEach((c, i) => { const dx = (ptr.x / rc.width - .5) * (8 + i * 6), dy = (ptr.y / rc.height - .5) * (8 + i * 6); c.style.translate = `${dx}px ${dy}px`; }); };
  const onLeave = () => { ptr.on = false; };
  const onDown = () => blobs.forEach(b => { const dx = b.x - ptr.x, dy = b.y - ptr.y, d = Math.hypot(dx, dy) || 1; if (d < 260) { b.vx += dx / d * 520; b.vy += dy / d * 520; b.svx += .9; } });
  stage.addEventListener('pointermove', onMove); stage.addEventListener('pointerleave', onLeave); stage.addEventListener('pointerdown', onDown);
  const draw = () => blobs.forEach(b => {
    b.el.style.transform = `translate(${b.x - b.r}px,${b.y - b.r}px) scale(${b.sx},${b.sy})`;
    b.sp.style.transform = `translate(${b.x - b.r * .55}px,${b.y - b.r * .62}px)`;
  });
  if (reduceMotion) { draw(); LD = { blobs, stage, onMove, onLeave, onDown }; return; }
  let last = performance.now();
  const step = t => {
    const dt = Math.min(.033, (t - last) / 1000); last = t;
    if (!document.hidden) {
      const w = W(), h = Hh(), cx = w / 2, cy = h / 2;
      for (const b of blobs) {
        b.vx += (cx - b.x) * .35 * dt; b.vy += (cy - b.y) * .35 * dt;                // gentle pull to centre so blobs merge
        b.vx += Math.sin(t / 1300 + b.r) * 30 * dt; b.vy += Math.cos(t / 1700 + b.r) * 30 * dt;
        if (ptr.on) { const dx = b.x - ptr.x, dy = b.y - ptr.y, d = Math.hypot(dx, dy) || 1; if (d < 150) { const f = (150 - d) / 150 * 1500 * dt; b.vx += dx / d * f; b.vy += dy / d * f; } }
        const sp = Math.hypot(b.vx, b.vy), max = 340; if (sp > max) { b.vx *= max / sp; b.vy *= max / sp; }
        b.vx *= .995; b.vy *= .995; b.x += b.vx * dt; b.y += b.vy * dt;
        // wall bounce with squash
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * .9; b.svx -= Math.min(1.2, Math.abs(b.vx) / 220); }
        if (b.x > w - b.r) { b.x = w - b.r; b.vx = -Math.abs(b.vx) * .9; b.svx -= Math.min(1.2, Math.abs(b.vx) / 220); }
        if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * .9; b.svy -= Math.min(1.2, Math.abs(b.vy) / 220); }
        if (b.y > h - b.r) { b.y = h - b.r; b.vy = -Math.abs(b.vy) * .9; b.svy -= Math.min(1.2, Math.abs(b.vy) / 220); }
        // spring the squash back (jelly wobble)
        const kx = (1 - b.sx) * 180 - b.svx * 9, ky = (1 - b.sy) * 180 - b.svy * 9;
        b.svx += kx * dt; b.svy += ky * dt; b.sx = clamp(b.sx + b.svx * dt, .7, 1.3); b.sy = clamp(b.sy + b.svy * dt, .7, 1.3);
        b.sx += (1 / b.sy - b.sx) * .08;                                                     // keep volume
      }
      draw();
    }
    LD.raf = requestAnimationFrame(step);
  };
  LD = { blobs, stage, onMove, onLeave, onDown, raf: requestAnimationFrame(step) };
}
function stopLiquid() {
  if (!LD) return;
  cancelAnimationFrame(LD.raf);
  LD.stage?.removeEventListener('pointermove', LD.onMove); LD.stage?.removeEventListener('pointerleave', LD.onLeave); LD.stage?.removeEventListener('pointerdown', LD.onDown);
  LD.io?.disconnect(); clearInterval(LD.wave); LD = null;
}

/* ---------- mount / unmount ---------- */
function showLanding(step = 'hero') {
  clearTimeout(landingExit); landingExit = null;
  let el = $('#landing');
  if (!el) { el = document.createElement('div'); el.id = 'landing'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Welcome to ScholarsGram'); document.body.appendChild(el); }
  document.documentElement.dataset.theme = S.theme;
  document.body.classList.add('landing-on');
  el.classList.remove('leaving');
  el.dataset.step = step; el.innerHTML = landingHTML(step); el.scrollTop = 0;
  startLiquid();
  if (step === 'ask') { setTimeout(() => $('#ldName')?.focus(), 350); return; }
  // letter boing on hover/tap, and an occasional wave
  const h1 = $('#ldH1');
  const boing = ch => { if (!ch || reduceMotion) return; ch.classList.remove('boing'); void ch.offsetWidth; ch.classList.add('boing'); };
  h1?.addEventListener('pointerover', e => boing(e.target.closest('.ch')));
  h1?.addEventListener('animationend', e => { const c = e.target; c.classList.add('landed'); c.classList.remove('boing'); });
  if (!reduceMotion) LD.wave = setInterval(() => { $$('#ldH1 .ch').forEach((ch, i) => setTimeout(() => boing(ch), i * 28)); }, 7000);
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { root: el, threshold: .2 }) : null;
  $$('.ld-feat', el).forEach(f => io ? io.observe(f) : f.classList.add('in'));
  if (LD) LD.io = io;
}
function hideLanding(after) {
  const el = $('#landing'); if (!el) { after && after(); return; }
  if (el.classList.contains('leaving')) return;
  stopLiquid();
  const done = () => {
    landingExit = null;
    el.remove(); document.body.classList.remove('landing-on'); document.body.classList.add('app-enter');
    setTimeout(() => document.body.classList.remove('app-enter'), 700);
    after && after();
  };
  if (reduceMotion) return done();
  el.classList.add('leaving'); landingExit = setTimeout(done, 560);
}
function needConsent() {
  if (hasCurrentConsent()) return false;
  const c = $('#ldConsent');
  if (c?.checked) return false;
  if (!c) { showLanding('ask'); return true; }
  $('#ldErr').textContent = "Please confirm you've read how your data is handled.";
  const l = c.closest('label'); l.classList.remove('shake'); void l.offsetWidth; l.classList.add('shake'); c.focus(); return true;
}
function enterGuestWorkspace() {
  closeModal();
  S.started = true; persist();
  // Navigate immediately; no delayed redirect can overwrite a later Back action.
  const target = !isRootEntry() && route().p === 'tracker' ? location.hash : '#/tracker';
  nav(target); render();
}
function finishLanding(name, sample) {
  if (needConsent()) return;
  if (!hasCurrentConsent()) S.consent = { data: LEGAL_VERSION, at: now() };
  S.guestName = (name || S.guestName || '').trim().slice(0, 40);
  if (CONFIG.demo && sample && !S.apps.length) S.apps = seedApps();
  enterGuestWorkspace();
  toast(S.guestName ? `Welcome, ${S.guestName}` : 'Welcome to ScholarsGram', 'sparkle');
}
Object.assign(ACTIONS, {
  'land-start': () => { if (hasCurrentConsent()) enterGuestWorkspace(); else showLanding('ask'); },
  'land-go': () => finishLanding($('#ldName')?.value || '', !!$('#ldSample')?.checked),
  'land-skip': () => finishLanding(S.guestName || '', !!$('#ldSample')?.checked),
  'land-feature': button => {
    const feature = button.dataset.feature;
    if (feature === 'tracker') return ACTIONS['land-start']();
    if (feature !== 'hub' && feature !== 'cohorts') return;
    const destination = '#/' + feature;
    if (signedIn()) nav(destination);
    else openAccount('login', destination);
  },
  'land-signin': () => openAccount('login')
});

CHANGES['ld-consent'] = el => { if (el.checked) $('#ldErr').textContent = ''; };
