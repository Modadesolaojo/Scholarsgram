/* =====================================================================
   ScholarsGram v6 · stories.js — Success stories (how ScholarsGram helped)
   Submit (Hub → Submit → Success story, or prompted after an Offer / "Got it")
   → Pending review → Admin approve / request changes / reject / publish /
   archive / feature on landing (max 6). Display: Hub "Stories" tab (glass
   cards with scroll motion), landing strip, cohort rooms, detail view.
   ===================================================================== */

const HELPED = [['tracker', 'Tracker'], ['pipeline', 'Pipeline / next actions'], ['hub', 'Hub opportunity'], ['cohort', 'Cohort advice'], ['messages', 'Messages'], ['other', 'Other']];
const STORY_MAX_FEATURED = 6;
const STORY_PATCH = {
  'h-story1': { helped: ['cohort', 'pipeline'], tip: 'Pick one decision, give one number, and say what you would do differently.', nameMode: 'pseudonym' },
  'h-story2': { helped: ['tracker', 'hub'], tip: 'Send your referees a one-page summary of what to highlight. It changes the letters.', nameMode: 'pseudonym' }
};
function seedStoriesV6() {
  if (!CONFIG.demo) return [];
  const st = (id, title, about, year, oppType, author, helped, tip, description, days, opp = null) => ({ id, type: 'story', title, storyAbout: about, year, oppType, author, helped, tip, description, nameMode: 'pseudonym', opp, status: 'published', createdAt: now() - days * D, org: '', location: '', deadline: null, eventAt: null, live: false, sourceUrl: '', regUrl: '' });
  return [
    st('h-story3', 'I tracked 14 applications and stopped missing deadlines', 'Graduate Engineering Trainee', '2026', 'job', 'CleverFalcon40', ['tracker', 'pipeline', 'cohort'],
      'Do the task that depends on someone else first. References and transcripts take the longest.',
      'Before ScholarsGram I had deadlines in three notebooks and a WhatsApp chat with myself. I missed two applications in one month.\n\nI moved everything into the Tracker and let the Pipeline tell me what to do next. The "depends on someone else" flag was the big one: I asked for transcripts three weeks earlier than I normally would.\n\nIn the graduate trainee cohort, someone one stage ahead posted the exact structure of the assessment. I practised with it for a week and got the offer.', 4, 'fmcg-grad'),
    st('h-story4', 'A cohort post turned my interview around', 'Mastercard Foundation Scholars Program', '2026', 'scholarship', 'LucidQuill52', ['cohort', 'messages', 'hub'],
      'Read the debriefs from people one step ahead before you prepare anything else.',
      'I joined the Mastercard cohort when I was still drafting. When I reached the interview stage, three people who had just finished theirs posted debriefs.\n\nOne of them offered a mock interview in Messages. We did two sessions. The questions she guessed were almost exactly the ones I got, and the panel asked me to expand on the one moment I had practised the most.\n\nI also found the essay clinic through the Hub, which is where I rewrote my leadership answer.', 7, 'mcf-edinburgh')
  ];
}
function patchStories(s) { (s.hubItems || []).forEach(i => { if (i.type === 'story' && !i.helped) Object.assign(i, STORY_PATCH[i.id] || { helped: [], tip: '', nameMode: 'pseudonym' }); }); }

/* ---------- card + detail ---------- */
const storyPhoto = (it, size = 'md') => it.photo ? `<span class="sc-photo ${size}"><img src="${esc(it.photo)}" alt="" loading="lazy" decoding="async"></span>`
  : `<span class="sc-photo ${size} mono">${it.nameMode === 'anonymous' ? mascotSVG({ size: size === 'lg' ? 96 : 56, mood: 'happy' }) : `<b style="background:${AV[hue(it.author || 'x') % AV.length]}">${esc(initials(it.author || 'SG'))}</b>`}</span>`;
const helpedChips = it => (it.helped || []).map(k => `<span class="sc-chip">${esc((HELPED.find(h => h[0] === k) || [k, k])[1])}</span>`).join('');
const storyGot = it => `got <b>${esc(it.storyAbout || 'it')}</b>${it.year ? ' · ' + esc(it.year) : ''}`;
function storyCard(it, i = 0, opts = {}) {
  return `<article class="story-card ${opts.mini ? 'mini' : ''}" style="--i:${i}" ${opts.static ? '' : `data-nav="#/hub/item/${it.id}" tabindex="0" role="link"`} aria-label="${esc(it.title)}">
    <div class="sc-in">
      <div class="sc-top">${storyPhoto(it)}<div class="sc-who"><span class="sc-name">${esc(it.author || 'A ScholarsGram member')}</span><span class="sc-got">${storyGot(it)}</span></div></div>
      <h3 class="sc-h">${esc(it.title)}</h3>
      ${opts.mini ? '' : `<div class="sc-chips"><span class="sc-chip-l">Helped by</span>${helpedChips(it)}</div>`}
      ${it.tip ? `<blockquote class="sc-tip">${esc(it.tip)}</blockquote>` : ''}
    </div></article>`;
}
function storyDetail(it) {
  const o = it.opp && opp(it.opp), track = S.apps.find(a => a.title.toLowerCase() === (it.storyAbout || '').toLowerCase());
  return `<button type="button" class="back" data-nav="#/hub">${I.back}Hub</button>
    <article class="story-detail">
      <div class="sd-head">${storyPhoto(it, 'lg')}<div><span class="tag c-mint">${I.award}Success story</span><h2>${esc(it.title)}</h2>
        <div class="sub" style="font-size:14px">${esc(it.author || 'A ScholarsGram member')} ${storyGot(it)}</div></div></div>
      <div class="sc-chips" style="margin-top:14px"><span class="sc-chip-l">ScholarsGram helped with</span>${helpedChips(it)}</div>
      ${it.tip ? `<blockquote class="sc-tip lg">${esc(it.tip)}</blockquote>` : ''}
      <div class="hd-body">${fmt(it.description)}</div>
      <div class="hd-links">
        ${track ? `<a class="btn btn-ghost" href="#/tracker/app/${track.id}">${I.check}In your tracker</a>` : `<button type="button" class="btn btn-primary" data-action="story-track" data-id="${it.id}">${I.plus}Track this opportunity</button>`}
        ${o ? `<a class="btn btn-ghost" href="#/cohorts/c/${o.id}">${I.cohorts}Open its cohort</a>` : ''}
        <a class="btn btn-ghost" href="#/hub/submit?type=story">${I.award}Share your story</a></div>
    </article>`;
}

/* ---------- motion: rise + stagger, pointer tilt, photo parallax ---------- */
let storyIO = null, storyScroll = null;
function initStoryMotion(root) {
  storyIO?.disconnect(); if (storyScroll) { removeEventListener('scroll', storyScroll); storyScroll = null; }
  const cards = $$('.story-card', root); if (!cards.length) return;
  if (reduceMotion || !('IntersectionObserver' in window)) { cards.forEach(c => c.classList.add('in')); return; }
  storyIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); storyIO.unobserve(e.target); } }), { threshold: .12 });
  cards.forEach(c => storyIO.observe(c));
  if (finePointer) cards.forEach(c => {
    c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
      c.style.setProperty('--ry', (px * 12).toFixed(2) + 'deg'); c.style.setProperty('--rx', (-py * 12).toFixed(2) + 'deg'); c.style.setProperty('--gx', (px * 100 + 50) + '%'); c.style.setProperty('--gy', (py * 100 + 50) + '%'); });
    c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
  });
  let tick = false;
  storyScroll = () => { if (tick) return; tick = true; requestAnimationFrame(() => { tick = false; const vh = innerHeight;
    $$('.story-card .sc-photo').forEach(p => { const r = p.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh) return; p.style.setProperty('--py', (((r.top + r.height / 2) / vh - .5) * -12).toFixed(1) + 'px'); }); }); };
  addEventListener('scroll', storyScroll, { passive: true }); storyScroll();
}
const storyRail = (list, title) => list.length ? `<section class="story-rail"><div class="panel-head"><h4>${title}</h4><a class="hub-link" href="#/hub" data-action="hub-stories">All stories</a></div><div class="sr-track">${list.map((it, i) => storyCard(it, i, { mini: true })).join('')}</div></section>` : '';
const storiesFor = o => hubPublished().filter(i => i.type === 'story' && (i.opp === o.id || normTitle(i.storyAbout || '').includes(normTitle(o.name)) || normTitle(o.name).includes(normTitle(i.storyAbout || '') || '#')));
function landingStoriesHTML() {
  const L = (S.featured || []).map(id => S.hubItems.find(i => i.id === id && i.status === 'published')).filter(Boolean);
  if (!L.length) return '';
  const cards = L.map((it, i) => storyCard(it, i, { mini: true, static: true })).join('');
  return `<section class="ld-sec ld-stories"><h2>Scholars who <span class="chrome-text">made it</span></h2><p class="ld-sub">Real stories of how ScholarsGram helped, reviewed before they're published.</p>
    <div class="ls-strip" data-strip tabindex="0" aria-label="Featured success stories"><div class="ls-track">${cards}${cards.replace(/<article /g, '<article aria-hidden="true" ')}</div></div></section>`;
}
document.addEventListener('touchstart', e => { const s = e.target.closest?.('[data-strip]'); $$('[data-strip].paused').forEach(x => x !== s && x.classList.remove('paused')); if (s) s.classList.add('paused'); }, { passive: true });

/* ---------- prompts after a win ---------- */
function storyPrompt(about, cat, stillRelevant = () => true) {
  if (!CONFIG.features.stories || S.storyPrompted?.[about]) return;
  (S.storyPrompted = S.storyPrompted || {})[about] = now(); persist();
  setTimeout(() => stillRelevant() && !modalOpen() && modal(`<div class="modal narrow" role="dialog" aria-modal="true" aria-labelledby="spT"><div class="m-body" style="text-align:center;padding:28px 22px 10px">
      ${mascotSVG({ size: 96, mood: 'happy' })}<h3 id="spT" style="font-size:20px;margin:8px 0 6px">Congratulations!</h3>
      <p class="sub" style="font-size:14px;margin:0">You got <b>${esc(about)}</b>. Would you share how ScholarsGram helped? Your story could be what gets someone else through.</p></div>
    <div class="m-foot" style="border:0;justify-content:center"><button type="button" class="btn btn-ghost" data-action="close">Maybe later</button><a class="btn btn-primary" href="#/hub/submit?type=story&about=${encodeURIComponent(about)}&cat=${cat || ''}">${I.award}Share your story</a></div></div>`), 3900);
}
const _setStatus = trApi.setStatus;
trApi.setStatus = (id, status, message) => { const a = appById(id), was = a?.status; _setStatus(id, status, message); if (a && status === 'offer' && was !== 'offer') storyPrompt(a.title, a.category, () => appById(id)?.status === 'offer'); };

/* ---------- actions ---------- */
Object.assign(ACTIONS, {
  'hub-stories': (a, e) => { e?.preventDefault?.(); UI.hubTab = 'story'; nav('#/hub'); },
  'story-track': a => { const it = S.hubItems.find(x => x.id === a.dataset.id), o = it.opp && opp(it.opp), hubOpp = it.opp && S.hubItems.find(x => x.opp === it.opp && x.type === 'opportunity');
    const app = trApi.save({ title: o ? o.name : it.storyAbout, org: o ? o.org : '', category: it.oppType && CATS[it.oppType] ? it.oppType : 'general', status: 'planning', priority: 2, deadline: o ? o.deadline : null, cohortId: o?.id || null, hubId: hubOpp?.id || null, url: hubOpp?.regUrl || hubOpp?.sourceUrl || '' });
    generatePipeline(app); persist(); toast('Added to your tracker', 'tracker'); render(); },
  'story-photo': () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = PHOTO.types.join(','); inp.className = 'sr'; document.body.appendChild(inp);
    inp.addEventListener('change', () => { const f = inp.files[0]; inp.remove(); readHubForm(); openCropper(f, { out: 800, title: 'Story photo', round: false, onDone: d => { UI.hubDraft.fields.photo = d; UI.hubKeep = true; closeModal(); render(); } });
      if (CROP) CROP.back = () => { UI.hubKeep = true; render(); }; }); inp.click(); },
  'story-photo-rm': () => { readHubForm(); UI.hubDraft.fields.photo = ''; UI.hubKeep = true; render(); },
  'story-feature': a => { const id = a.dataset.id, f = S.featured || (S.featured = []);
    if (f.includes(id)) S.featured = f.filter(x => x !== id); else { if (f.length >= STORY_MAX_FEATURED) { toast(`Up to ${STORY_MAX_FEATURED} featured stories. Unfeature one first.`, 'alert'); return; } f.push(id); }
    audit(f.includes(id) ? 'Featured story' : 'Unfeatured story', S.hubItems.find(x => x.id === id)?.title || id); persist(); render(); }
});
const _outcome = ACTIONS.outcome;
ACTIONS.outcome = (a, e) => { _outcome(a, e); if (a.dataset.o === 'passed') { const o = opp(a.dataset.id); if (o) storyPrompt(o.name, o.type); } };
