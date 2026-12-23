/* =====================================================================
   ScholarsGram v6 · hub.js — Applications Hub
   Browse published items (no account needed) · submit Opportunity, Event
   or Success story · preview · local drafts · My submissions · resubmit.
   Publishing happens only through Admin review.
   ===================================================================== */

const SUB_STATUS = {
  draft: ['Draft', 'c-slate'], pending: ['Pending review', 'c-gold'], changes_requested: ['Changes requested', 'c-sun'],
  rejected: ['Rejected', 'c-rose'], approved: ['Approved', 'c-sky'], published: ['Published', 'c-mint'], archived: ['Archived', 'c-faint']
};
const subBadge = s => `<span class="st ${SUB_STATUS[s][1]}">${SUB_STATUS[s][0]}</span>`;
const SUB_TYPES = {
  opportunity: { label: 'Opportunity', icon: 'target', c: 'c-sun', blurb: 'Scholarship, admission, job or grant with a deadline.' },
  event: { label: 'Event', icon: 'cal', c: 'c-violet', blurb: 'Workshop, info session or live online session.' },
  story: { label: 'Success story', icon: 'award', c: 'c-mint', blurb: 'How ScholarsGram helped you get in, win it or get the offer.' }
};
const isLiveNow = it => it.type === 'event' && it.live && it.eventAt <= now() && now() - it.eventAt < 90 * MIN;
function HUB_KIND(it) {
  if (it.type === 'event') return isLiveNow(it) || it.live ? { label: 'Live session', icon: 'live', c: 'c-rose' } : { label: 'Event', icon: 'cal', c: 'c-violet' };
  if (it.type === 'story') return { label: 'Success story', icon: 'award', c: 'c-mint' };
  if (it.type === 'announcement') return { label: 'Update', icon: 'mega', c: 'c-brand' };
  return { label: 'Opportunity', icon: 'target', c: 'c-sun' };
}
const hubPublished = () => S.hubItems.filter(it => it.status === 'published' && !(it.type === 'event' && it.eventAt && it.eventAt < now() - 90 * MIN && !it.keep));

/* ---------- Supabase data layer (production only; demo keeps its local seeds) ----------
   Published items come from hub_list (public). A signed-in member's own submissions come from
   hub_my_submissions and are never written to localStorage. Reviewers load admin_hub_queue.
   Drafts stay in this browser until the member submits, then go up with hub_save_draft + hub_submit. */
const HUB_LIVE_KEYS = new Set(['hub-submit', 'hub-withdraw', 'adm-sub', 'adm-hubtab']);
const hubMsg = e => (e && e.message) || 'Something went wrong. Please try again.';
const hubQueueSubs = () => CONFIG.demo ? S.hubSubs : S.hubSubs.filter(s => s.adminView);
const hubCloud = {
  items: { at: 0, busy: false, sig: '' }, mine: { at: 0, busy: false, sig: '' }, queue: { at: 0, busy: false, sig: '' },
  owner: null,
  syncOwner() {
    const owner = AUTH_SERVICE.user?.id || null;
    if (owner === hubCloud.owner) return;
    hubCloud.owner = owner;
    for (const key of ['mine', 'queue']) hubCloud[key] = { at: 0, busy: false, sig: '' };
    S.hubSubs = S.hubSubs.filter(sub => !sub.cloud && !sub.adminView);
  },
  client() { return !CONFIG.demo && typeof authAvailable === 'function' && authAvailable() ? AUTH_SERVICE.client : null; },
  async rpc(name, args) {
    const c = hubCloud.client(); if (!c) throw new Error(SHARED_UNAVAILABLE);
    const revision = AUTH_SERVICE.revision;
    const { data, error } = await c.rpc(name, args || {});
    if (revision !== AUTH_SERVICE.revision) throw new Error('Your session changed. Please try again.');
    // Only messages we raise ourselves in SQL (P0001) are shown; anything else stays generic.
    if (error) throw new Error(error.code === 'P0001' ? error.message : 'Something went wrong. Please try again.');
    return data;
  },
  sub(row, extra) { return { ...row, cloud: true, uid: AUTH_SERVICE.user?.id || null, owner: 'me', submitter: row.submitter || 'You', ...extra }; },
  put(sub) {
    const i = S.hubSubs.findIndex(s => s.id === sub.id && !!s.adminView === !!sub.adminView);
    if (i < 0) S.hubSubs.unshift(sub); else S.hubSubs[i] = sub;
  },
  async load(slot, fetchRows, apply, force) {
    const st = hubCloud[slot];
    if (!hubCloud.client() || st.busy || (!force && Date.now() - st.at < 30000)) return;
    st.busy = true; st.at = Date.now();   // failures back off for 30 s too, so a bad connection cannot loop
    const rev = AUTH_SERVICE.revision; let changed = false;
    try {
      const rows = await fetchRows(), sig = JSON.stringify(rows);
      if (rev === AUTH_SERVICE.revision) {
        changed = !!st.failed || sig !== st.sig;
        st.failed = false;
        if (sig !== st.sig) { st.sig = sig; apply(Array.isArray(rows) ? rows : []); }
      }
    } catch {
      if (rev === AUTH_SERVICE.revision && !st.failed) { st.failed = true; changed = slot === 'items'; }
    }
    st.busy = false;
    if (changed) render();
  },
  loadItems(force) { return hubCloud.load('items', () => hubCloud.rpc('hub_list', { p_limit: 200 }), rows => { S.hubItems = rows; }, force); },
  loadMine(force) {
    if (!AUTH_SERVICE.user || !S.account) { hubCloud.mine.sig = ''; hubCloud.mine.at = 0; return; }
    return hubCloud.load('mine', () => hubCloud.rpc('hub_my_submissions'),
      rows => { S.hubSubs = [...rows.map(r => hubCloud.sub(r)), ...S.hubSubs.filter(s => !s.cloud || s.adminView)]; }, force);
  },
  loadQueue(force) {
    if (!isAdmin()) return;
    return hubCloud.load('queue', async () => (await Promise.all(['pending', 'approved', 'published'].map(p_status => hubCloud.rpc('admin_hub_queue', { p_status })))).flat(),
      rows => { S.hubSubs = [...S.hubSubs.filter(s => !s.adminView), ...rows.map(r => hubCloud.sub(r, { owner: 'admin', adminView: true }))]; }, force);
  },
  async save(d) {   // a draft that already lives on the server
    const { photo, ...fields } = d.fields;
    const sub = hubCloud.sub(await hubCloud.rpc('hub_save_draft', { p_id: d.id, p_type: d.type, p_fields: fields }));
    hubCloud.put(sub); return sub;
  },
  async submit(d) {
    const cloudDraft = !!d.cloud, { photo, ...fields } = d.fields;
    const saved = await hubCloud.rpc('hub_save_draft', { p_id: cloudDraft ? d.id : null, p_type: d.type, p_fields: fields });
    let sub;
    try { sub = await hubCloud.rpc('hub_submit', { p_id: saved.id }); }
    catch (e) {   // do not leave a stray server draft behind when a local draft failed to submit
      if (cloudDraft) hubCloud.put(hubCloud.sub(saved)); else { try { await hubCloud.rpc('hub_delete_draft', { p_id: saved.id }); } catch {} }
      throw e;
    }
    if (!cloudDraft) S.hubSubs = S.hubSubs.filter(s => s.id !== d.id);
    hubCloud.put(hubCloud.sub(sub)); hubCloud.mine.sig = ''; persist();
  }
};
function hubGate() {
  if (CONFIG.demo) return canWriteShared();
  if (!hubCloud.client()) return { ok: false, why: 'unavailable', msg: SHARED_UNAVAILABLE };
  const u = AUTH_SERVICE.user;
  if (!u || !S.account) return { ok: false, why: 'signin', msg: 'Sign in to continue.' };
  if (!u.email_confirmed_at) return { ok: false, why: 'verify', msg: 'Verify your email first.' };
  if (!S.account.eligible) return { ok: false, why: 'eligible', msg: 'Confirm you are 18 or older and accept the Community Guidelines first.' };
  return { ok: true };
}

/* ---------- seed ---------- */
function seedHubItems() {
  if (!CONFIG.demo) return [];
  const it = (id, type, title, extra) => ({ id, type, title, org: '', location: '', description: '', deadline: null, eventAt: null, live: false, sourceUrl: '', regUrl: '', oppType: null, opp: null, status: 'published', createdAt: now() - 2 * D, ...extra });
  return [
    it('h-mcf', 'opportunity', 'Mastercard Foundation Scholars Program at Edinburgh', { org: 'University of Edinburgh', location: 'Edinburgh, UK', deadline: now() + 21 * D, oppType: 'scholarship', opp: 'mcf-edinburgh', sourceUrl: 'https://example.org/mcf-edinburgh', description: 'Fully funded master\'s study for young Africans with academic talent and a commitment to giving back. Covers tuition, living costs, travel and leadership programming.', createdAt: now() - 3 * D }),
    it('h-erasmus', 'opportunity', 'Erasmus Mundus Joint Masters 2027 intake', { org: 'European Commission', location: 'Europe, multiple countries', deadline: now() + 64 * D, oppType: 'scholarship', opp: 'erasmus-27', sourceUrl: 'https://example.org/erasmus', description: 'Study in two or more European countries with a full scholarship. Each programme sets its own deadline, so check the one you want.', createdAt: now() - 6 * D }),
    it('h-proc', 'opportunity', 'Process Engineer I', { org: 'Manufacturing company', location: 'Lagos, Nigeria', deadline: now() + 12 * D, oppType: 'job', sourceUrl: 'https://example.org/process-engineer', description: 'Entry-level role supporting production lines, process optimisation and safety reviews. Chemical or mechanical engineering graduates.', createdAt: now() - 4 * H }),
    it('h-data', 'opportunity', 'Junior Data Analyst (Remote)', { org: 'Fintech startup', location: 'Remote', deadline: now() + 30 * D, oppType: 'job', opp: 'data-analyst', regUrl: 'https://example.org/apply-data', description: 'SQL, spreadsheets and clear writing. A portfolio with one real case study is preferred over certificates.', createdAt: now() - 9 * H }),
    it('h-fmcg', 'opportunity', 'Graduate Engineering Trainee', { org: 'FMCG manufacturer', location: 'Lagos and Ogun', deadline: now() + 9 * D, oppType: 'job', opp: 'fmcg-grad', description: 'Two-year rotational programme across production, quality and engineering.', createdAt: now() - 30 * H }),
    it('h-live1', 'event', 'Assessment-centre mock: the group exercise', { org: 'ScholarsGram mentors', location: 'Online', eventAt: now() - 18 * MIN, live: true, opp: 'fmcg-grad', oppType: 'job', regUrl: 'https://example.org/live', description: 'Practise a real group exercise with feedback. Bring a pen and paper.', createdAt: now() - 30 * H }),
    it('h-live2', 'event', 'Essay clinic: leadership and impact prompts', { org: 'Past scholars', location: 'Online', eventAt: now() + 26 * H, live: true, opp: 'mcf-edinburgh', oppType: 'scholarship', regUrl: 'https://example.org/clinic', description: 'Bring one paragraph. We workshop it live and talk about what panels look for.', createdAt: now() - 20 * H }),
    it('h-boot', 'event', 'Scholarship application bootcamp', { org: 'Student society', location: 'Lagos, Nigeria', eventAt: now() + 10 * D, deadline: now() + 7 * D, regUrl: 'https://example.org/bootcamp', description: 'A one-day, in-person session on essays, references and interviews. Free, limited seats.', createdAt: now() - 2 * D }),
    it('h-ann1', 'announcement', 'Interview invites reportedly going out this week', { org: 'ScholarsGram', opp: 'chevening-27', oppType: 'scholarship', description: 'Several applicants report invitations. Check your spam folder and the portal.', createdAt: now() - 6 * H }),
    it('h-ann2', 'announcement', '2027 application fee waiver list updated', { org: 'ScholarsGram', oppType: 'admission', description: '34 programmes confirmed fee waivers for applicants from eligible countries this cycle.', createdAt: now() - 15 * H }),
    it('h-story1', 'story', 'How I turned a rejection into an offer', { author: 'GentleHeron22', storyAbout: 'Chevening Scholarship', year: '2026', oppType: 'scholarship', description: 'I applied twice. The first time my essays listed everything I had done. The second time I picked one decision, one number and one thing I would do differently.\n\nThe interview was 25 minutes and they asked about networking with specific organisations. I prepared names of organisations, not people, and practised out loud with a friend every evening for a week.\n\nIf you were rejected last year, your old essays are not wasted. They are a first draft that already got you far.', createdAt: now() - 5 * D }),
    it('h-story2', 'story', 'From four rejections to a fully funded MSc', { author: 'SwiftSparrow45', storyAbout: 'MSc Sustainable Energy Systems', year: '2026', oppType: 'admission', description: 'Four rejections taught me that my statement was about me and not about the programme. I rewrote it around two named research groups and a project I could start in the first term.\n\nI also asked my referees early and sent them a one-page summary of what to highlight. That one page changed the letters completely.', createdAt: now() - 9 * D })
  ];
}
function seedHubSubs() {
  if (!CONFIG.demo) return [];
  const sub = (id, owner, type, status, f, extra = {}) => ({ id, owner, type, status, fields: { title: '', description: '', org: '', location: '', deadline: null, eventAt: null, live: false, sourceUrl: '', regUrl: '', oppType: '', opp: '', storyAbout: '', year: '', ...f }, createdAt: now() - 3 * D, updatedAt: now() - 2 * H, notes: [], history: [], submitter: 'Member #' + (1000 + hue(id) % 9000), ...extra });
  return [
    sub('sub-a', 'member-a', 'opportunity', 'pending', { title: 'Commonwealth Shared Scholarship 2027', org: 'UK universities', location: 'United Kingdom', deadline: now() + 50 * D, oppType: 'scholarship', sourceUrl: 'https://example.org/css', description: 'Master\'s scholarships for students from eligible Commonwealth countries who cannot otherwise afford to study in the UK.' }),
    sub('sub-b', 'member-b', 'event', 'pending', { title: 'Free IELTS speaking clinic', org: 'Volunteer tutors', location: 'Online', eventAt: now() + 4 * D, live: true, regUrl: 'https://example.org/ielts', description: 'Practise Part 2 and Part 3 speaking with feedback from tutors who scored 8 or above.' }),
    sub('sub-c', 'member-c', 'story', 'pending', { title: 'What finally worked for my SOP', storyAbout: 'MPhil admission', year: '2026', oppType: 'admission', description: 'I cut every sentence that could appear in someone else\'s essay. What was left was short, specific and mine. I then matched each paragraph to one thing the programme asked for, and asked two people who did not know me to read it and tell me what they remembered. The parts they remembered stayed, the rest went. It took six drafts.' }),
    sub('sub-d', 'acct-demo', 'opportunity', 'changes_requested', { title: 'Energy graduate programme 2027', org: 'An energy company', location: 'Port Harcourt', oppType: 'job', description: 'Graduate programme for engineers with rotations in operations and projects.' },
      { notes: [{ at: now() - 5 * H, by: 'Reviewer', status: 'changes_requested', text: 'Please add the official source link and the application deadline from the organiser\'s page.' }] })
  ];
}

/* ---------- publish (called from Admin) ---------- */
function publishSub(sub) {
  if (!CONFIG.demo) return null;
  const f = sub.fields;
  const item = { id: 'pub-' + sub.id, subId: sub.id, type: sub.type, title: f.title, org: f.org, location: f.location, description: f.description,
    deadline: f.deadline, eventAt: f.eventAt, live: !!f.live, sourceUrl: f.sourceUrl, regUrl: f.regUrl, oppType: f.oppType || null, opp: f.opp || null,
    storyAbout: f.storyAbout, year: f.year, author: sub.type === 'story' ? (f.nameMode === 'anonymous' ? 'A ScholarsGram member' : f.nameMode === 'first' ? f.firstName : (sub.alias || 'ScholarsGram member')) : '',
    helped: f.helped || [], tip: f.tip || '', photo: f.photo || '', nameMode: f.nameMode || 'pseudonym', status: 'published', createdAt: now() };
  S.hubItems = S.hubItems.filter(x => x.id !== item.id); S.hubItems.unshift(item);
  return item;
}

/* ---------- shell parts ---------- */
const mySubs = () => S.hubSubs.filter(s => s.adminView ? false : s.cloud ? !!S.account && s.uid === (AUTH_SERVICE.user?.id || null)
  : S.account ? s.owner === S.account.id || (s.owner === 'guest' && s.status === 'draft') : s.owner === 'guest');
function hubLeft(r) {
  const mine = mySubs(), attn = mine.filter(s => s.status === 'changes_requested').length;
  return navItem('#/hub', 'hub', 'Browse', r.v === 'browse' || r.v === 'item') +
    navItem('#/hub/submit', 'plus', 'Submit', r.v === 'submit') +
    navItem('#/hub/mine', 'inbox', 'My submissions', r.v === 'mine', attn ? `<span class="count hot">${attn}</span>` : `<span class="count">${mine.length || ''}</span>`) +
    `<p class="side-note">Everything here is reviewed before it's published. Browsing needs no account.</p>`;
}
const hubTabs = r => `<div class="mtabs">${mtab('#/hub', 'Browse', r.v === 'browse' || r.v === 'item')}${mtab('#/hub/submit', 'Submit', r.v === 'submit')}${mtab('#/hub/mine', 'My submissions', r.v === 'mine')}</div>`;
function hubRight() {
  const mine = mySubs();
  const ev = hubPublished().filter(it => it.type === 'event').sort((a, b) => (isLiveNow(b) - isLiveNow(a)) || a.eventAt - b.eventAt).slice(0, 3);
  return `<section class="panel"><h4>Share with applicants</h4><p class="sub" style="margin:0 0 12px">Know an opportunity or hosting a session? Submit it for review.</p><a class="btn btn-primary btn-sm btn-block" href="#/hub/submit">${I.plus}Submit to the Hub</a></section>
    ${mine.length ? `<section class="panel"><div class="panel-head"><h4>Your submissions</h4><a class="hub-link" href="#/hub/mine">All</a></div>${mine.slice(0, 3).map(s => `<a class="mini-row" href="#/hub/mine"><span class="grow"><span class="t" style="display:block">${esc(s.fields.title || 'Untitled draft')}</span></span>${subBadge(s.status)}</a>`).join('')}</section>` : ''}
    ${ev.length ? `<section class="panel"><h4>Live and upcoming</h4>${ev.map(hubItemHTML).join('')}</section>` : ''}`;
}
const hubItemHTML = it => { const k = HUB_KIND(it), o = it.opp && S.opps && opp(it.opp);
  const when = it.type === 'event' ? (isLiveNow(it) ? '<span class="live-pill">Live now</span>' : fmtDateTime(it.eventAt)) : it.deadline ? dueText(it.deadline) : ago(it.createdAt);
  return `<a class="hub-item" href="#/hub/item/${it.id}"><span class="hub-ico ${k.c}">${I[k.icon]}</span>
    <span class="grow"><span class="hub-k">${k.label}${o ? ' · ' + esc(o.name) : ''}</span><span class="hub-t">${esc(it.title)}</span><span class="hub-m">${when}</span></span></a>`; };

/* ---------- views ---------- */
function renderHub(r) {
  const m = $('#main');
  if (!CONFIG.demo) {   // background refresh; the form view is never re-rendered underneath someone typing
    if (r.v !== 'submit') { hubCloud.loadItems(); hubCloud.loadMine(); }
    else if (r.q.get('edit') && !S.hubSubs.some(s => s.id === r.q.get('edit'))) hubCloud.loadMine();
  }
  if (r.v === 'mocks') return renderMocks(r);
  if (r.v === 'item') return renderHubItem(r);
  if (r.v === 'submit') return renderHubSubmit(r);
  if (r.v === 'mine') return renderHubMine(r);
  const tab = UI.hubTab || 'all', q = (UI.hubQ || '').toLowerCase(), sort = UI.hubSort || 'closing';
  let L = hubPublished();
    const counts = { all: L.length, opportunity: 0, event: 0, story: 0, announcement: 0 }; L.forEach(it => counts[it.type]++);
  if (tab === 'library' && !libVisible()) UI.hubTab = 'all';
  if (tab !== 'all') L = L.filter(it => it.type === tab);
  if (q) L = L.filter(it => [it.title, it.org, it.location, it.description, it.storyAbout].join(' ').toLowerCase().includes(q));
  const key = it => it.type === 'event' ? it.eventAt : it.deadline || Infinity;
  L.sort(sort === 'newest' ? (a, b) => b.createdAt - a.createdAt : (a, b) => (isLiveNow(b) - isLiveNow(a)) || key(a) - key(b) || b.createdAt - a.createdAt);
  const live = hubPublished().find(isLiveNow);
  const loadError = !CONFIG.demo && hubCloud.items.failed && !S.hubItems.length;
    const tabs = [['all', 'All'], ['opportunity', 'Opportunities'], ['event', 'Events'], ...(CONFIG.features.stories ? [['story', 'Stories']] : []), ['announcement', 'Updates'], ...(libVisible() ? [['library', 'Library']] : [])];
  counts.library = S.library.filter(x => x.status === 'approved' && x.showInLibrary).length;
  m.innerHTML = hubTabs(r) + `<div class="page-head"><div class="ptile">${I.hub}</div><div class="grow"><h1 class="page-title">Applications Hub</h1>
      <p class="page-sub">Opportunities, events and stories from the community, reviewed before they're published.</p></div>
      <a class="btn btn-primary" href="#/hub/submit">${I.plus}Submit</a></div>
    ${live ? `<a class="live-banner" href="#/hub/item/${live.id}"><span class="hub-ico c-rose">${I.live}</span><span class="grow"><span class="live-pill">Live now</span><span class="t" style="display:block">${esc(live.title)}</span></span>${live.regUrl ? '<span class="btn btn-ghost btn-sm">Join</span>' : ''}</a>` : ''}
    <div class="toolbar" role="tablist">${mocksVisible() ? `<button type="button" class="chip" data-nav="#/hub/mocks">GT mocks</button>` : ''}${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${tab === k}" class="chip ${tab === k ? 'on' : ''}" data-action="hub-tab" data-t="${k}">${l}<span class="cnt">${counts[k]}</span></button>`).join('')}</div>
    <div class="filters"><label class="search-in">${I.search}<input type="search" data-input="hub-q" value="${esc(UI.hubQ || '')}" placeholder="Search the Hub" aria-label="Search the Hub"></label>
      <select class="sel" data-change="hub-sort" aria-label="Sort"><option value="closing" ${sort === 'closing' ? 'selected' : ''}>Closing soon</option><option value="newest" ${sort === 'newest' ? 'selected' : ''}>Newest</option></select></div>
      ${tab === 'library' ? libraryView() : loadError ? errorBox('The Hub could not load. Check your connection and try again.', 'retry-hub') : tab === 'story' ? (L.length ? `<div class="story-grid">${L.map((it, i) => storyCard(it, i % 6)).join('')}</div><div class="story-cta">${mascotSVG({ size: 64, mood: 'happy' })}<div><b>Did ScholarsGram help you?</b><div class="sub">Share your story. It could be what gets someone else through.</div></div><a class="btn btn-primary btn-sm" href="#/hub/submit?type=story">${I.award}Share your story</a></div>` : emptyBox('award', 'No stories yet. Be the first to share one.<div style="margin-top:12px"><a class="btn btn-primary btn-sm" href="#/hub/submit?type=story">Share your story</a></div>', 'No stories yet'))
        : L.length ? `<div class="hub-grid">${L.map(hcard).join('')}</div>` : emptyBox('search', 'Nothing matches. Try another tab or search.')}`;
    if (tab === 'story') initStoryMotion(m);
}
function hcard(it) {
  const k = HUB_KIND(it), o = it.opp && S.opps && opp(it.opp), inTracker = S.apps.some(a => a.hubId === it.id);
  const when = it.type === 'event' ? (isLiveNow(it) ? '<span class="live-pill">Live now</span>' : `<span class="when">${I.cal}${fmtDateTime(it.eventAt)}</span>`)
    : it.type === 'opportunity' && it.deadline ? `<span class="when ${dueClass(it.deadline) === 'over' ? 'faint' : ''}">${I.clock}<span class="due ${dueClass(it.deadline)}">${dueText(it.deadline)}</span></span>`
    : it.type === 'story' ? `<span class="sub">by ${esc(it.author || 'a member')}${it.year ? ' · ' + esc(it.year) : ''}</span>` : `<span class="sub">${ago(it.createdAt)}</span>`;
  return `<article class="card hcard ${k.c} ${it.type === 'story' ? 'story' : ''}" data-nav="#/hub/item/${it.id}">
    <div class="row"><span class="tag ${k.c}">${I[k.icon]}${k.label}</span>${it.oppType && CATS[it.oppType] ? `<span class="sub">${CATS[it.oppType].label}</span>` : ''}</div>
    <div class="t">${esc(it.title)}</div>
    ${it.type === 'story' ? `<div class="o">${esc(it.storyAbout || '')}</div>` : `<div class="o">${esc(it.org || '')}${it.location ? `<span class="dot">·</span>${I.pin}${esc(it.location)}` : ''}</div>`}
    <div class="d">${esc(it.description)}</div>
    <div class="f">${when}<span class="spacer"></span>
      ${it.type === 'opportunity' || it.type === 'event' ? (inTracker ? `<span class="sub">${I.check} In tracker</span>` : `<button type="button" class="btn btn-ghost btn-sm" data-action="hub-track" data-id="${it.id}">${I.plus}Track</button>`) : ''}
      ${o ? `<a class="btn btn-ghost btn-sm hide-xs" href="#/cohorts/c/${o.id}" data-stop>Cohort</a>` : ''}</div>
  </article>`;
}
function renderHubItem(r) {
  const it = S.hubItems.find(x => x.id === r.id), m = $('#main');
  if (!it && !CONFIG.demo && hubCloud.client() && (hubCloud.items.busy || !hubCloud.items.at)) { m.innerHTML = hubTabs(r) + pageLoader('Loading…'); return; }
  if (!it || it.status !== 'published') { m.innerHTML = hubTabs(r) + emptyBox('ghost', 'This item is not published or no longer available.<br><br><a href="#/hub">Back to the Hub</a>'); return; }
  if (it.type === 'story') { m.innerHTML = hubTabs(r) + storyDetail(it); return; }
  const k = HUB_KIND(it), o = it.opp && S.opps && opp(it.opp), track = S.apps.find(a => a.hubId === it.id);
  m.innerHTML = hubTabs(r) + `<button type="button" class="back" data-nav="#/hub">${I.back}Hub</button>
    <article class="card app-hero ${k.c}">
      <div class="row"><span class="tag ${k.c}">${I[k.icon]}${k.label}</span>${it.oppType && CATS[it.oppType] ? catTag(it.oppType) : ''}${isLiveNow(it) ? '<span class="live-pill">Live now</span>' : ''}</div>
      <h2>${esc(it.title)}</h2>
      <div class="sub" style="font-size:14px">${it.type === 'story' ? `By ${esc(it.author || 'a member')} · ${esc(it.storyAbout || '')}${it.year ? ' · ' + esc(it.year) : ''}` : `${esc(it.org || '')}${it.location ? ' · ' + esc(it.location) : ''}`}</div>
      ${it.type !== 'story' && it.type !== 'announcement' ? `<div class="kv">
        ${it.eventAt ? `<div><div class="k">Event date</div><div class="v">${fmtDateTime(it.eventAt)}</div></div>` : ''}
        ${it.deadline ? `<div><div class="k">${it.type === 'event' ? 'Register by' : 'Deadline'}</div><div class="v">${dueHTML(it.deadline)}</div></div><div><div class="k">Date</div><div class="v">${fmtDate(it.deadline)}</div></div>` : ''}
        <div><div class="k">Posted</div><div class="v">${ago(it.createdAt)}</div></div></div>` : ''}
      <div class="hd-body">${fmt(it.description)}</div>
      <div class="hd-links">
        ${it.regUrl ? `<a class="btn btn-primary" href="${esc(it.regUrl)}" target="_blank" rel="noopener noreferrer">${I.ext}${it.type === 'event' ? 'Register' : 'Apply'}</a>` : ''}
        ${it.sourceUrl ? `<a class="btn btn-ghost" href="${esc(it.sourceUrl)}" target="_blank" rel="noopener noreferrer">${I.link}Source</a>` : ''}
        ${it.type === 'opportunity' || it.type === 'event' ? `<button type="button" class="btn btn-ghost" data-action="hub-share" data-id="${esc(it.id)}">${I.send}Share</button>` : ''}
        ${it.type === 'opportunity' || it.type === 'event' ? (track ? `<a class="btn btn-ghost" href="#/tracker/app/${track.id}">${I.check}Open in tracker</a>` : `<button type="button" class="btn btn-ghost" data-action="hub-track" data-id="${it.id}">${I.plus}Add to tracker</button>`) : ''}
        ${o ? `<a class="btn btn-ghost" href="#/cohorts/c/${o.id}">${I.cohorts}Open cohort</a>` : ''}
      </div>
      <p class="note" style="margin-top:20px">${I.shield}<span>Reviewed by ScholarsGram before publishing. Always confirm details on the organiser's own site, and never pay anyone for a "guaranteed" place.</span></p>
    </article>`;
}

/* ----- share ----- */
/* Same slug rule as tools/seo_pages.cjs, so the link points at the page that carries the preview picture and text. */
const oppSlug = it => (String(it.title).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'opportunity') + '-' + String(it.id).slice(0, 8);
const oppShareUrl = it => ((CONFIG.support && CONFIG.support.siteUrl) || location.origin).replace(/\/+$/, '') + '/opportunities/' + oppSlug(it) + '/';
const oppShareText = it => `${it.title}${it.org ? ' at ' + it.org : ''}${it.deadline ? ' · deadline ' + fmtDate(it.deadline) : ''}`;
function hubShareModal(it) {
  const url = oppShareUrl(it), text = oppShareText(it), u = encodeURIComponent(url), t = encodeURIComponent(text);
  modal(`<div class="modal narrow" role="dialog" aria-modal="true" aria-labelledby="shT">
    <div class="m-head"><h3 id="shT">Share this ${it.type === 'event' ? 'event' : 'opportunity'}</h3><button type="button" class="icon-btn" data-action="close" aria-label="Close">${I.x}</button></div>
    <div class="m-body">
      <p class="sub" style="margin:0 0 12px">${esc(text)}</p>
      <div class="row" style="gap:8px">
        <a class="btn btn-primary" href="https://wa.me/?text=${encodeURIComponent(text + '\n' + url)}" target="_blank" rel="noopener noreferrer">${I.msg}WhatsApp</a>
        <a class="btn btn-ghost" href="https://www.linkedin.com/sharing/share-offsite/?url=${u}" target="_blank" rel="noopener noreferrer">${I.ext}LinkedIn</a>
        <a class="btn btn-ghost" href="https://twitter.com/intent/tweet?text=${t}&url=${u}" target="_blank" rel="noopener noreferrer">${I.ext}X</a>
        <button type="button" class="btn btn-ghost" data-action="hub-share-copy" data-url="${esc(url)}">${I.copy}Copy link</button>
        ${navigator.share ? `<button type="button" class="btn btn-ghost" data-action="hub-share-native" data-id="${esc(it.id)}">${I.send}More</button>` : ''}
      </div>
      <input class="field" id="hubShareUrl" readonly value="${esc(url)}" aria-label="Link to share" style="margin-top:12px;font-size:13px">
    </div></div>`);
}
Object.assign(ACTIONS, {
  'hub-share': a => { const it = S.hubItems.find(x => x.id === a.dataset.id); if (it) hubShareModal(it); },
  'hub-share-copy': a => { const url = a.dataset.url;
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('Link copied', 'link'), () => { const x = $('#hubShareUrl'); if (x) { x.focus(); x.select(); } toast('Select the link to copy it', 'copy'); }); },
  'hub-share-native': a => { const it = S.hubItems.find(x => x.id === a.dataset.id); if (it) navigator.share({ title: it.title, text: oppShareText(it), url: oppShareUrl(it) }).catch(() => {}); }
});

/* ----- submit ----- */
const blankSub = (type = 'opportunity') => ({ id: null, type, fields: { title: '', description: '', org: '', location: '', deadline: null, eventAt: null, live: false, sourceUrl: '', regUrl: '', oppType: 'scholarship', opp: '', storyAbout: '', year: String(new Date().getFullYear()),
  helped: [], tip: '', photo: '', nameMode: 'pseudonym', firstName: '', consent: false } });
function readHubForm() {
  const f = $('#hubForm'); if (!f || !UI.hubDraft) return;
  const d = new FormData(f), F = UI.hubDraft.fields;
  ['title', 'description', 'org', 'location', 'sourceUrl', 'regUrl', 'oppType', 'opp', 'storyAbout', 'year'].forEach(k => { if (d.has(k)) F[k] = String(d.get(k)).trim(); });
  if (d.has('deadline')) F.deadline = fromDateInput(d.get('deadline'));
  if (d.has('eventAt')) F.eventAt = fromDTInput(d.get('eventAt'));
  if (f.querySelector('[name="live"]')) F.live = !!d.get('live');
  if (UI.hubDraft.type === 'story') { F.helped = d.getAll('helped'); F.tip = String(d.get('tip') || '').trim(); F.nameMode = String(d.get('nameMode') || 'pseudonym'); F.firstName = String(d.get('firstName') || '').trim(); F.consent = !!d.get('consent'); }
}
function validateSub(sub) {
  const F = sub.fields, e = {};
  if (F.title.length < 5) e.title = 'Add a clear title (at least 5 characters).';
  const minD = sub.type === 'story' ? 200 : 30;
  if (F.description.length < minD) e.description = `Add more detail (at least ${minD} characters, ${F.description.length} so far).`;
  if (sub.type === 'story' && F.description.length > 3000) e.description = `Keep it under 3000 characters (${F.description.length} now).`;
  if (sub.type === 'story') {
    if (!(F.helped || []).length) e.helped = 'Choose at least one way ScholarsGram helped.';
    if ((F.tip || '').length > 200) e.tip = 'Keep the tip under 200 characters.';
    if (F.nameMode === 'first' && !(F.firstName || '').trim()) e.firstName = 'Add the first name to show.';
    if (!F.consent) e.consent = 'Please agree so we can show your story.';
  }
  if (sub.type !== 'story' && !F.org) e.org = 'Who is running this?';
  if (sub.type === 'event' && !F.eventAt) e.eventAt = 'Events need a date and time.';
  if (sub.type === 'event' && F.eventAt && F.eventAt < now()) e.eventAt = 'The event date is in the past.';
  if (sub.type === 'opportunity' && F.deadline && F.deadline < now()) e.deadline = 'The deadline has already passed.';
  if (F.sourceUrl && !isUrl(F.sourceUrl)) e.sourceUrl = 'Must start with http:// or https://';
  if (F.regUrl && !isUrl(F.regUrl)) e.regUrl = 'Must start with http:// or https://';
  if (sub.type === 'opportunity' && !F.sourceUrl && !F.regUrl) e.sourceUrl = 'Add the official source or application link so reviewers can verify it.';
  if (sub.type === 'story' && !F.storyAbout) e.storyAbout = 'Which opportunity is this about?';
  return e;
}
/* Rows from the Import tool become local drafts (same shape saveHubDraft makes). */
function hubImportDrafts(items, batch) {
  const owner = CONFIG.demo && S.account ? S.account.id : 'guest';
  return items.map(x => {
    const rec = { id: 'sub-' + uid(), owner, type: 'opportunity', status: 'draft', importBatch: batch, createdAt: now(), updatedAt: now(), notes: [], history: [], submitter: 'Member #' + (1000 + hue(owner) % 9000),
      fields: { ...blankSub('opportunity').fields, title: x.title.trim().slice(0, 120), org: (x.org || '').trim().slice(0, 120), location: (x.location || '').trim().slice(0, 80), description: (x.notes || '').trim().slice(0, 2000),
        deadline: x.deadline || null, sourceUrl: isUrl(x.url) ? x.url.slice(0, 400) : '', oppType: CATS[x.category] ? x.category : 'general' } };
    S.hubSubs.unshift(rec); return rec;
  });
}
/* Keep what the member has typed. Every keystroke is copied into UI.hubDraft and a session backup, so a
   re-render (returning to the tab, a sign-in refresh) or a reloaded phone tab never shows an empty form. */
const HUB_BACKUP = 'sg-hub-form';
function hubBackup() {
  try { if (UI.hubDraft && !UI.hubDraft.id) sessionStorage.setItem(HUB_BACKUP, JSON.stringify({ type: UI.hubDraft.type, fields: UI.hubDraft.fields })); } catch {}
}
function hubBackupClear() { try { sessionStorage.removeItem(HUB_BACKUP); } catch {} }
function hubBackupGet() { try { return JSON.parse(sessionStorage.getItem(HUB_BACKUP) || 'null'); } catch { return null; } }
['input', 'change'].forEach(ev => document.addEventListener(ev, e => {
  if (e.target.closest?.('#hubForm') && UI.hubDraft) { readHubForm(); hubBackup(); }
}));
function renderHubSubmit(r) {
  const m = $('#main'), edit = r.q.get('edit');
  if (UI.hubDraft && $('#hubForm')) { readHubForm(); hubBackup(); }   // pick up anything typed since the last save
  if (!UI.hubDraft || (edit && UI.hubDraft.id !== edit) || (!edit && UI.hubDraft.id && !UI.hubKeep)) {
    const ex = edit && S.hubSubs.find(s => s.id === edit);
    UI.hubDraft = ex ? JSON.parse(JSON.stringify(ex)) : blankSub(r.q.get('type') || 'opportunity');
    if (!ex && r.q.get('cohort')) { const o = S.opps && opp(r.q.get('cohort')); if (o) { UI.hubDraft.fields.opp = o.id; UI.hubDraft.fields.oppType = o.type; } }
    if (!ex && r.q.get('about')) { UI.hubDraft.fields.storyAbout = r.q.get('about'); if (CATS[r.q.get('cat')]) UI.hubDraft.fields.oppType = r.q.get('cat'); const o = S.opps.find(x => normTitle(x.name) === normTitle(r.q.get('about'))); if (o) UI.hubDraft.fields.opp = o.id; }
    const bk = !ex && !r.q.get('cohort') && !r.q.get('about') ? hubBackupGet() : null;
    if (bk && bk.fields && SUB_TYPES[bk.type] && (!r.q.get('type') || r.q.get('type') === bk.type)) { UI.hubDraft.type = bk.type; Object.assign(UI.hubDraft.fields, bk.fields); }
    UI.hubPreview = false; UI.hubErr = {};
  }
  UI.hubKeep = false;
  const sub = UI.hubDraft, F = sub.fields, E = UI.hubErr || {}, T = SUB_TYPES[sub.type];
  const err = k => E[k] ? `<div class="err" style="margin-top:4px">${esc(E[k])}</div>` : '';
  const fld = (k, label, input, opt = false, full = false) => `<div class="${full ? 'full' : ''}"><label class="lbl" for="hf-${k}">${label}${opt ? ' <span class="opt">optional</span>' : ''}</label>${input}${err(k)}</div>`;
  const inp = (k, ph = '', type = 'text', max = 160) => `<input id="hf-${k}" class="field ${E[k] ? 'bad' : ''}" name="${k}" type="${type}" maxlength="${max}" value="${esc(F[k] || '')}" placeholder="${ph}">`;
  const gate = hubGate();
  const head = `<div class="page-head"><div class="ptile">${I.plus}</div><div class="grow"><h1 class="page-title">${sub.id && sub.status && sub.status !== 'draft' ? 'Edit and resubmit' : 'Submit to the Hub'}</h1>
    <p class="page-sub">A reviewer checks every submission before it's published.</p></div></div>
    <div class="steps"><b style="${UI.hubPreview ? 'color:var(--faint);font-weight:500' : ''}">1 Details</b><i></i><b style="${UI.hubPreview ? '' : 'color:var(--faint);font-weight:500'}">2 Preview and submit</b></div>`;
  if (UI.hubPreview) {
    const fake = { ...F, id: 'preview', type: sub.type, status: 'published', createdAt: now(), author: S.me?.alias || 'ScholarsGram member' };
    if (sub.type === 'story') fake.author = F.nameMode === 'anonymous' ? 'A ScholarsGram member' : F.nameMode === 'first' ? (F.firstName || 'Your first name') : (S.me?.alias || 'ScholarsGram member');
    m.innerHTML = hubTabs(r) + head + `<div class="preview-frame"><div class="mini-label">How it will look in the Hub</div><div style="pointer-events:none">${sub.type === 'story' ? `<div class="story-grid one">${storyCard(fake, 0, { static: true }).replace('class="story-card', 'class="story-card in')}</div>` : hcard(fake)}</div></div>
      ${!gate.ok ? `<div class="callout c-gold">${I.lock}<div class="grow"><b>${gate.why === 'signin' ? 'Sign in to submit.' : gate.msg}</b> Your draft is saved ${S.account ? '' : 'in this browser '}so nothing is lost.
        <div class="row" style="margin-top:8px"><button type="button" class="btn btn-ghost btn-sm" data-action="account">${gate.why === 'signin' ? 'Sign in or create account' : 'Open account'}</button></div></div></div>` : ''}
      <div class="row"><button type="button" class="btn btn-ghost" data-action="hub-edit-back">${I.back}Back to edit</button><span class="spacer"></span>
        <button type="button" class="btn btn-ghost" data-action="hub-draft">Save draft</button>
        <button type="button" class="btn btn-primary" data-action="hub-submit" ${gate.ok ? '' : 'disabled'}>${I.send}Submit for review</button></div>`;
    return;
  }
  const types = Object.entries(SUB_TYPES).filter(([k]) => k !== 'story' || CONFIG.features.stories);
  const cohortOpts = S.opps ? S.opps.filter(o => sub.type === 'story' || !F.oppType || o.type === F.oppType || F.oppType === 'grant' || F.oppType === 'general') : [];
  const lastNote = sub.notes && sub.notes.length ? sub.notes[sub.notes.length - 1] : null;
  m.innerHTML = hubTabs(r) + head + `
    ${lastNote && sub.status === 'changes_requested' ? `<div class="review-note" style="margin:0 0 16px"><b>Reviewer note</b>${esc(lastNote.text)}</div>` : ''}
    ${sub.type !== 'story' && !sub.id ? `<div class="row hub-import" style="margin:0 0 12px"><button type="button" class="btn btn-ghost btn-sm" data-action="hub-import">${I.upload}Import from a list</button><span class="sub">Excel, CSV, PDF or pasted text. Each row becomes a draft.</span></div>` : ''}
    <form id="hubForm" class="card" style="padding:20px" novalidate>
      <span class="lbl" style="margin-top:0">What are you sharing?</span>
      <div class="type-cards" role="radiogroup">${types.map(([k, v]) => `<button type="button" role="radio" aria-checked="${sub.type === k}" class="type-card ${v.c} ${sub.type === k ? 'on' : ''}" data-action="hub-type" data-t="${k}" ${sub.id && sub.status !== 'draft' ? 'disabled' : ''}>${I[v.icon]}<b>${v.label}</b><span>${v.blurb}</span></button>`).join('')}</div>
      <div class="form-grid" style="margin-top:4px">
        ${fld('title', sub.type === 'story' ? 'Story title' : 'Title', inp('title', sub.type === 'event' ? 'e.g. Free IELTS speaking clinic' : sub.type === 'story' ? 'e.g. How I finally got in' : 'e.g. Commonwealth Shared Scholarship 2027', 'text', 120), false, true)}
                ${sub.type === 'story' ? fld('storyAbout', 'What did you get?', inp('storyAbout', 'e.g. Chevening Scholarship', 'text', 120)) + fld('year', 'Year', inp('year', '2026', 'text', 4))
          : fld('org', 'Organisation', inp('org', 'Who runs it?', 'text', 120)) + fld('location', 'Location', inp('location', 'City, country or Online', 'text', 80), true)}
        ${sub.type === 'event' ? fld('eventAt', 'Date and time', `<input id="hf-eventAt" class="field ${E.eventAt ? 'bad' : ''}" type="datetime-local" name="eventAt" value="${toDTInput(F.eventAt)}">`) +
          fld('deadline', 'Registration closes', `<input id="hf-deadline" class="field" type="date" name="deadline" value="${toDateInput(F.deadline)}">`, true) +
          `<div class="full" style="margin-top:12px"><label class="toggle"><input type="checkbox" name="live" ${F.live ? 'checked' : ''}> This is a live online session</label></div>` : ''}
        ${sub.type === 'opportunity' ? fld('deadline', 'Deadline', `<input id="hf-deadline" class="field ${E.deadline ? 'bad' : ''}" type="date" name="deadline" value="${toDateInput(F.deadline)}">`, true) : ''}
        ${fld('oppType', 'Category', `<select id="hf-oppType" class="field" name="oppType" data-change="hub-reform">${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${F.oppType === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>`)}
        ${cohortOpts.length ? fld('opp', 'Link to a cohort', `<select id="hf-opp" class="field" name="opp"><option value="">No cohort</option>${cohortOpts.map(o => `<option value="${o.id}" ${F.opp === o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>`, true) : ''}
                ${fld('description', sub.type === 'story' ? 'Your story <span class="opt">200–3000 characters</span>' : 'Description', `<textarea id="hf-description" class="field ${E.description ? 'bad' : ''}" name="description" rows="${sub.type === 'story' ? 8 : 4}" maxlength="${sub.type === 'story' ? 3000 : 2000}" placeholder="${sub.type === 'story' ? 'What you were applying for, what ScholarsGram helped with, what changed.' : 'Who it is for, what it covers, how to apply.'}">${esc(F.description)}</textarea>`, false, true)}
                ${sub.type === 'story' ? `<div class="full"><span class="lbl">How did ScholarsGram help?</span><div class="sl-cols">${HELPED.map(([k, l]) => `<label class="chipbox"><input type="checkbox" name="helped" value="${k}" ${(F.helped || []).includes(k) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>${err('helped')}</div>
          ${fld('tip', 'One tip for others', `<input id="hf-tip" class="field ${E.tip ? 'bad' : ''}" name="tip" maxlength="200" value="${esc(F.tip || '')}" placeholder="The one thing you'd tell someone applying now">`, false, true)}
          <div class="full"><span class="lbl">Photo <span class="opt">optional</span></span><div class="row">${F.photo ? `<span class="sc-photo md"><img src="${esc(F.photo)}" alt="Your story photo"></span><button type="button" class="btn btn-ghost btn-sm" data-action="story-photo">${I.upload}Change</button><button type="button" class="btn btn-ghost btn-sm" data-action="story-photo-rm">${I.trash}Remove</button>` : `<button type="button" class="btn btn-ghost btn-sm" data-action="story-photo">${I.upload}Add a photo</button><span class="help" style="margin:0">Cropped to a square and resized in your browser.</span>`}</div></div>
          <div class="full"><span class="lbl">How should we show your name?</span><div class="seg-radio">${[['pseudonym', S.me ? 'Pseudonym (' + esc(S.me.alias) + ')' : 'Pseudonym'], ['first', 'First name'], ['anonymous', 'Anonymous']].map(([k, l]) => `<label class="chipbox"><input type="radio" name="nameMode" value="${k}" ${(F.nameMode || 'pseudonym') === k ? 'checked' : ''} data-change="hub-reform"><span>${l}</span></label>`).join('')}</div>
            ${F.nameMode === 'first' ? `<input class="field ${E.firstName ? 'bad' : ''}" name="firstName" maxlength="30" value="${esc(F.firstName || '')}" placeholder="First name" style="margin-top:8px;max-width:260px" aria-label="First name to show">${err('firstName')}` : ''}</div>
          <div class="full" style="margin-top:14px"><label class="toggle consent"><input type="checkbox" name="consent" ${F.consent ? 'checked' : ''}> <span>ScholarsGram may show this story and photo in the app and on its social media.</span></label>${err('consent')}</div>` : ''}
        ${sub.type !== 'story' ? fld('sourceUrl', 'Official source link', inp('sourceUrl', 'https://', 'url', 400), sub.type !== 'opportunity') + fld('regUrl', sub.type === 'event' ? 'Registration link' : 'Application link', inp('regUrl', 'https://', 'url', 400), true) : ''}
      </div>
            ${sub.type === 'story' ? `<p class="note" style="margin-top:12px">${I.shield}<span>A reviewer reads every story before it's published. You choose how your name appears.</span></p>` : ''}
    </form>
    <div class="row" style="margin-top:16px"><span class="sub">${S.account ? '' : 'Drafts save in this browser. Sign in to submit.'}</span><span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-action="hub-draft">Save draft</button><button type="button" class="btn btn-primary" data-action="hub-preview">Preview${I.chev}</button></div>`;
}
function renderHubMine(r) {
  const m = $('#main'), L = mySubs().sort((a, b) => b.updatedAt - a.updatedAt);
  m.innerHTML = hubTabs(r) + `<div class="page-head"><div class="ptile">${I.inbox}</div><div class="grow"><h1 class="page-title">My submissions</h1>
      <p class="page-sub">Drafts, items in review and reviewer feedback.</p></div><a class="btn btn-primary" href="#/hub/submit">${I.plus}New</a></div>
    ${!S.account ? `<div class="callout c-gold">${I.lock}<div class="grow">You're browsing as a guest. Drafts stay in this browser. <b>Sign in</b> to submit them for review and see reviewer notes.
      <div class="row" style="margin-top:8px"><button type="button" class="btn btn-ghost btn-sm" data-action="account">Sign in or create account</button></div></div></div>` : ''}
    ${L.length ? `<div class="card">${L.map(s => { const T = SUB_TYPES[s.type], note = s.notes?.length ? s.notes[s.notes.length - 1] : null, pub = S.hubItems.find(x => x.subId === s.id && x.status === 'published');
      return `<div class="sub-row"><span class="hub-ico ${T.c}">${I[T.icon]}</span><div class="grow">
        <div class="t">${esc(s.fields.title || 'Untitled draft')}</div>
        <div class="row" style="margin-top:4px">${subBadge(s.status)}<span class="sub">${T.label} · updated ${ago(s.updatedAt)}${s.owner === 'guest' ? ' · this browser' : ''}</span></div>
        ${note && ['changes_requested', 'rejected'].includes(s.status) ? `<div class="review-note"><b>Reviewer note</b>${esc(note.text)}</div>` : ''}
        <div class="sub-acts">
          ${s.status === 'draft' ? `<a class="btn btn-ghost btn-sm" href="#/hub/submit?edit=${s.id}">${I.edit}Continue editing</a><button type="button" class="btn btn-ghost btn-sm" data-action="hub-del" data-id="${s.id}">${I.trash}Delete</button>` : ''}
          ${s.status === 'changes_requested' ? `<a class="btn btn-primary btn-sm" href="#/hub/submit?edit=${s.id}">${I.edit}Edit and resubmit</a>` : ''}
          ${s.status === 'pending' ? `<button type="button" class="btn btn-ghost btn-sm" data-action="hub-withdraw" data-id="${s.id}">${I.undo}Withdraw to draft</button>` : ''}
          ${pub ? `<a class="btn btn-ghost btn-sm" href="#/hub/item/${pub.id}">${I.eye}View published</a>` : ''}
        </div></div></div>`; }).join('')}</div>`
      : emptyBox('inbox', 'Submissions you start or send appear here.<div style="margin-top:12px"><a class="btn btn-primary btn-sm" href="#/hub/submit">Submit something</a></div>', 'Nothing yet')}`;
}

/* ---------- actions ---------- */
function saveHubDraft(statusAfter) {
  if (!CONFIG.demo && statusAfter && statusAfter !== 'draft') throw new Error(SHARED_UNAVAILABLE);
  readHubForm();
  const d = UI.hubDraft, owner = CONFIG.demo && S.account ? S.account.id : 'guest';
  let rec = d.id && S.hubSubs.find(s => s.id === d.id);
  if (!rec) { rec = { id: 'sub-' + uid(), owner, type: d.type, status: 'draft', fields: {}, createdAt: now(), notes: [], history: [], submitter: 'Member #' + (1000 + hue(owner) % 9000) }; S.hubSubs.unshift(rec); d.id = rec.id; }
  if (CONFIG.demo && rec.owner === 'guest' && S.account) rec.owner = S.account.id;
  rec.type = d.type; rec.fields = { ...d.fields }; rec.updatedAt = now();
  if (statusAfter) { rec.history.push({ at: now(), from: rec.status, to: statusAfter, by: 'Submitter' }); rec.status = statusAfter; }
  if (rec.type === 'story' && S.me) rec.alias = S.me.alias;
  d.status = rec.status;
  persist(); return rec;
}
Object.assign(ACTIONS, {
  'hub-import': () => importListModal('hub'),
  'hub-tab': a => { UI.hubTab = a.dataset.t; render(); },
  'hub-type': a => { readHubForm(); UI.hubDraft.type = a.dataset.t; UI.hubErr = {}; UI.hubKeep = true; render(); },
  'hub-preview': () => { readHubForm(); UI.hubErr = validateSub(UI.hubDraft); UI.hubKeep = true;
    if (Object.keys(UI.hubErr).length) { render(); toast('Fix the highlighted fields', 'alert'); $('.field.bad')?.focus(); return; }
    UI.hubPreview = true; render(); window.scrollTo({ top: 0 }); },
  'hub-edit-back': () => { UI.hubPreview = false; UI.hubKeep = true; render(); },
  'hub-draft': async () => {
    if (!CONFIG.demo && UI.hubDraft?.cloud && hubCloud.client()) {   // a draft that already lives on the server
      readHubForm();
      try { await hubCloud.save(UI.hubDraft); UI.hubKeep = true; toast('Draft saved', 'save'); render(); }
      catch (e) { toast(hubMsg(e), 'alert'); }
      return;
    }
    const rec = saveHubDraft(null); hubBackupClear(); UI.hubKeep = true; toast(S.account ? 'Draft saved' : 'Draft saved in this browser', 'save'); if (!location.hash.includes('edit=')) { location.hash = '#/hub/submit?edit=' + rec.id; } else render(); },
  'hub-submit': async () => {
    const g = hubGate(); if (!g.ok) { toast(g.msg, 'lock'); openAccount(g.why === 'signin' ? 'login' : 'account'); return; }
    const errs = validateSub(UI.hubDraft); if (Object.keys(errs).length) { UI.hubErr = errs; UI.hubPreview = false; UI.hubKeep = true; render(); return; }
    if (!CONFIG.demo) {
      if (UI.hubSending) return; UI.hubSending = true;   // one submit at a time (double taps, slow networks)
      try { await hubCloud.submit(UI.hubDraft); }
      catch (e) { UI.hubSending = false; toast(hubMsg(e), 'alert'); return; }
      UI.hubSending = false; UI.hubDraft = null; hubBackupClear(); toast('Submitted for review', 'send'); nav('#/hub/mine'); return;
    }
    saveHubDraft('pending'); UI.hubDraft = null; hubBackupClear(); toast('Submitted for review', 'send'); nav('#/hub/mine');
  },
  'hub-withdraw': async a => {
    if (!CONFIG.demo) {
      try { hubCloud.put(hubCloud.sub(await hubCloud.rpc('hub_withdraw', { p_id: a.dataset.id }))); toast('Withdrawn to draft', 'undo'); render(); }
      catch (e) { toast(hubMsg(e), 'alert'); }
      return;
    }
    const s = S.hubSubs.find(x => x.id === a.dataset.id); s.history.push({ at: now(), from: s.status, to: 'draft', by: 'Submitter' }); s.status = 'draft'; s.updatedAt = now(); persist(); toast('Withdrawn to draft', 'undo'); render(); },
  'hub-del': a => confirmModal({ title: 'Delete this draft?', body: 'This can\'t be undone.', ok: 'Delete', danger: true }, async () => {
    const s = S.hubSubs.find(x => x.id === a.dataset.id);
    if (s?.cloud) { try { await hubCloud.rpc('hub_delete_draft', { p_id: s.id }); } catch (e) { toast(hubMsg(e), 'alert'); return; } }
    S.hubSubs = S.hubSubs.filter(x => x.id !== a.dataset.id); persist(); toast('Draft deleted', 'trash'); render(); }),
  'hub-track': (a, e) => { e.stopPropagation(); const [app] = importHubItems([a.dataset.id]); toast('Added to your tracker', 'tracker'); if (route().v === 'item') nav('#/tracker/app/' + app.id); else render(); }
});
Object.assign(CHANGES, {
  'hub-sort': el => { UI.hubSort = el.value; render(); },
  'hub-reform': () => { readHubForm(); UI.hubKeep = true; const y = window.scrollY; render(); window.scrollTo({ top: y }); }
});
let hubQT;
INPUTS['hub-q'] = el => { clearTimeout(hubQT); hubQT = setTimeout(() => { UI.hubQ = el.value; const pos = el.selectionStart; render(); const n = $('[data-input="hub-q"]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 160); };
