/* =====================================================================
   ScholarsGram v6 · cohorts.js — Cohorts (pseudonymous community) + DMs
   Requires a signed-in account. Identity = pseudonym + stage only.
   Everything marked SIMULATION must be deleted when realtime is wired.
   ===================================================================== */

const TYPES = {
  scholarship: { label: 'Scholarship', plural: 'Scholarships', icon: 'cap', stages: ['Researching', 'Drafting', 'Submitted', 'Interview', 'Decision'] },
  admission: { label: 'Admission', plural: 'Admissions', icon: 'bank', stages: ['Researching', 'Drafting', 'Submitted', 'Interview', 'Decision'] },
  job: { label: 'Job', plural: 'Jobs', icon: 'case', stages: ['Researching', 'Applied', 'Assessment', 'Interview', 'Offer'] }
};
const KINDS = ['Question', 'Advice', 'Debrief', 'Resource', 'Win', 'Vent', 'Progress', 'List'];
const KIND_ICON = { Question: 'help', Advice: 'bulb', Debrief: 'clip', Resource: 'link', Win: 'award', Vent: 'heart', Progress: 'chart', List: 'list' };
const tIcon = t => I[TYPES[t]?.icon || 'star'];
const kIcon = k => I[KIND_ICON[k]];

/* ---------- seed (demo only) ---------- */
function seedCohorts() {
  if (!CONFIG.demo) return { me: null, opps: [], posts: [], journey: {}, notifs: [], incoming: [], pulse: [], suspended: [], sort: 'ahead', typeFilter: 'all', cSort: 'best', dm: seedDM() };
  const o = (id, type, name, org, cycle, days, dist) => ({ id, type, name, org, cycle, deadline: now() + days * D, dist });
  const opps = [
    o('mcf-edinburgh', 'scholarship', 'Mastercard Foundation Scholars', 'University of Edinburgh', '2027', 21, [420, 610, 380, 90, 12]),
    o('chevening-27', 'scholarship', 'Chevening Scholarship', 'UK Government', '2027/28', -12, [120, 300, 2900, 640, 40]),
    o('erasmus-27', 'scholarship', 'Erasmus Mundus Joint Masters', 'EU, multiple universities', '2027', 64, [880, 520, 210, 3, 0]),
    o('cam-mphil', 'admission', 'MPhil Advanced Chemical Engineering', 'University of Cambridge', '2027', 38, [140, 260, 170, 30, 4]),
    o('msc-energy', 'admission', 'MSc Sustainable Energy Systems', 'European and UK universities', '2027', 45, [300, 410, 260, 40, 8]),
    o('fmcg-grad', 'job', 'Graduate Engineering Trainee', 'FMCG manufacturers, Nigeria', '2026', 9, [510, 980, 320, 110, 18]),
    o('data-analyst', 'job', 'Junior Data Analyst (Remote)', 'Fintech and startups', 'Rolling', 30, [700, 1300, 420, 150, 22]),
    o('energy-intern', 'job', 'Energy and Process Internship', 'Energy companies, Lagos', '2026', 17, [260, 540, 190, 60, 6])
  ];
  const c = (alias, stage, body, hrs, helped, replies = [], proven = false) => ({ id: uid(), alias, stage, body, createdAt: now() - hrs * H, helped, myHelped: false, replies, proven });
  const p = (cohort, alias, stage, kind, title, body, hrs, r, comments = [], extra = {}) => ({ id: uid(), cohort, alias, stage, kind, title, body, createdAt: now() - hrs * H,
    reactions: { helped: r[0], same: r[1], been: r[2] }, mine: { helped: false, same: false, been: false }, comments, saved: false, hidden: false, anon: false, proven: false, ...extra });
  const posts = [
    p('mcf-edinburgh', 'SteadyOwl14', 2, 'Advice', 'Submitted last week: what I would change in my leadership essay',
      'I wrote about the title I held. Should have written about **one decision** I made and what changed after it.\n\nIf you are still drafting: pick one moment, give a number, end with what you would do differently.', 5, [96, 14, 22], [
      c('CuriousBaobab08', 1, 'This is so timely. My draft is literally a list of positions.', 4.5, 21, [c('SteadyOwl14', 2, 'Delete the list, keep the one story where you were most uncomfortable.', 4.2, 34)]),
      c('LucidQuill52', 3, 'Can confirm from the interview side. They asked me to expand on exactly that one moment.', 3.8, 40, [], true)]),
    p('mcf-edinburgh', 'CuriousBaobab08', 1, 'Question', 'How personal is too personal for the "experiences that shaped you" prompt?',
      'My strongest story involves family finances. I don\'t want it to read like a sob story.', 9, [31, 58, 6], [
      c('GentleHeron22', 3, 'Spend 20% on the hardship and 80% on what you did about it.', 8, 52, [], true)]),
    p('chevening-27', 'BraveKestrel71', 3, 'Debrief', 'Interview debrief: 3 things they asked me',
      '1. Walk us through your networking. **Who exactly** have you met and why\n2. How does your course link to your career plan\n3. A time you disagreed with a senior colleague\n\nPanel was warm. 25 minutes total.', 14, [212, 40, 61], [
      c('PatientCedar33', 2, 'Saving this. Still waiting for my invite.', 13, 8),
      c('MidnightAtlas90', 4, 'Same three themes in my year. Prepare examples with names of organisations, not people.', 12, 47, [], true)], { proven: true }),
    p('fmcg-grad', 'SwiftSparrow45', 2, 'Debrief', 'The aptitude test was 3 sections. Here is the breakdown',
      'Numerical (tables and percentages), verbal (true/false/cannot say), and a short engineering section on unit operations.\n\nTiming was the hard part, not difficulty.', 7, [154, 33, 41], [
      c('HumbleComet61', 1, 'Did they allow calculators?', 6, 3, [c('SwiftSparrow45', 2, 'Yes, an on-screen one. Practise with it, it is slow.', 5.5, 19)])]),
    p('fmcg-grad', 'RestlessDelta84', 3, 'Advice', 'Assessment centre: the group exercise is about listening',
      'Everyone tries to lead. The people who got through summarised others\' points and moved the group to a decision.', 20, [188, 21, 57], [], { proven: true }),
    p('data-analyst', 'NimbleIbis19', 1, 'Question', 'Portfolio: dashboards or SQL case studies?', 'Applying to remote junior roles. Which one gets more callbacks?', 11, [27, 35, 4], [
      c('CalmLantern03', 3, 'Case studies with a short write-up of the business decision. Dashboards alone look like tutorials.', 10, 38, [], true)]),
    p('cam-mphil', 'StellarPangolin16', 2, 'Resource', 'Checklist before you hit submit on the portal',
      '- Research statement matches a named group\n- Referees confirmed and briefed\n- Transcript certification sorted\n- Funding sections filled for every scholarship you qualify for', 26, [143, 12, 30]),
    p('msc-energy', 'WanderingKola59', 0, 'Question', 'Which programmes still waive application fees?', 'Trying to shortlist 4 programmes without paying 4 fees.', 30, [19, 44, 2]),
    p('chevening-27', 'Anonymous', 4, 'Vent', 'Made it to interview, didn\'t get it. Again.', 'Second year in a row. The shortlist means something, but today it stings.', 18, [64, 230, 120], [
      c('GentleHeron22', 4, 'The interview essays still exist. Reuse them. They already convinced a panel once.', 17, 88)], { anon: true }),
    p('energy-intern', 'CleverFalcon40', 4, 'Win', 'Got the offer. My cover letter structure',
      'Para 1: the one process I wanted to work on and why\nPara 2: a project with numbers\nPara 3: what I would do in the first 30 days\n\nUnder 250 words.', 3, [176, 22, 48], [], { proven: true })
  ];
  return { me: null, opps, posts, journey: {}, notifs: [], incoming: [], pulse: [], suspended: [], sort: 'ahead', typeFilter: 'all', cSort: 'best', dm: seedDM() };
}
function seedDM() {
  if (!CONFIG.demo) return { receipts: true, blocked: [], convs: [] };
  const m = (from, body, minsAgo, extra = {}) => ({ id: uid(), from, body, at: now() - minsAgo * MIN, status: 'seen', reactions: {}, ...extra });
  return { receipts: true, blocked: [], convs: [
    { id: 'cv-owl', peer: 'SteadyOwl14', status: 'active', context: 'mcf-edinburgh', muted: false, lastReadAt: now() - 160 * MIN, messages: [
      m('SteadyOwl14', 'Saw your question on the leadership essay. Happy to look at an outline, no names needed.', 26 * 60),
      m('@me', 'That would really help. I\'m torn between two stories.', 25.5 * 60),
      m('SteadyOwl14', 'Send me both in one line each. Pick the one where **you** changed something.', 25 * 60),
      m('@me', 'Story 1: reorganised our society\'s workshops, attendance went from 40 to 110. Story 2: led a project that won a design prize.', 180),
      m('SteadyOwl14', 'Story 1. It has a before and after number and it\'s yours.', 168, { reactions: { heart: ['@me'] } })] },
    { id: 'cv-sparrow', peer: 'SwiftSparrow45', status: 'active', context: 'fmcg-grad', muted: false, lastReadAt: now() - 29 * 60 * MIN, messages: [
      m('@me', 'How long did the numerical section take you?', 30 * 60), m('SwiftSparrow45', 'About 25 minutes for 20 questions. It\'s tight.', 29.2 * 60),
      m('SwiftSparrow45', 'They just opened assessment slots for next week. Check the portal.', 40), m('SwiftSparrow45', 'Book early, the morning slots go first.', 38)] },
    { id: 'cv-quill', peer: 'LucidQuill52', status: 'request_in', context: 'mcf-edinburgh', muted: false, lastReadAt: 0, messages: [
      m('LucidQuill52', 'Hi! I\'m a step ahead in the Mastercard cohort (Interview). If you want a mock interview partner, I\'m free this weekend.', 300)] },
    { id: 'cv-comet', peer: 'BoldComet77', status: 'request_in', context: null, muted: false, lastReadAt: 0, messages: [
      m('BoldComet77', 'Hello dear, I can guarantee you admission and scholarship for a small processing fee. Send your WhatsApp number.', 62)] }
  ] };
}

/* ---------- selectors ---------- */
const opp = id => S.opps.find(o => o.id === id);
const post = id => S.posts.find(p => p.id === id);
const findC = (l, id) => { for (const c of l) { if (c.id === id) return c; const f = findC(c.replies || [], id); if (f) return f; } return null; };
const countC = l => l.reduce((n, c) => n + (c.removed ? 0 : 1) + countC(c.replies || []), 0);
const nameOf = x => x.alias === '@me' ? S.me.alias : x.alias;
const stageName = (o, i) => TYPES[o.type].stages[i];
const myStage = id => S.journey[id] ? S.journey[id].stage : null;
const joinedIds = () => Object.keys(S.journey).filter(opp);
/* the "From the Applications Hub" strip can be hidden; remembered on this device only */
const hubStripHidden = () => { try { return localStorage.getItem('sg-hide-hubstrip') === '1'; } catch { return false; } };
const setHubStripHidden = on => { try { on ? localStorage.setItem('sg-hide-hubstrip', '1') : localStorage.removeItem('sg-hide-hubstrip'); } catch { /* not remembered */ } render(); };
ACTIONS['hub-strip-hide'] = () => setHubStripHidden(true);
ACTIONS['hub-strip-show'] = () => setHubStripHidden(false);
const iAmProven = id => S.journey[id]?.outcome === 'passed';
const visiblePost = p => !p.hidden && !p.removed && !S.suspended.includes(p.alias) && opp(p.cohort);
const stepsAhead = p => { const s = myStage(p.cohort); return s === null ? null : p.stage - s; };
const canBeen = p => { const o = opp(p.cohort); return joinedIds().some(id => opp(id).type === o.type && (S.journey[id].stage > p.stage || (S.journey[id].stage === p.stage && S.journey[id].outcome))); };
const daysLeft = o => o.open ? 99999 : Math.ceil((o.deadline - now()) / D);
const countdown = o => { const d = daysLeft(o);
  if (o.open) return `<span class="countdown">${I.clock}Always open</span>`;
  if (d < 0) return `<span class="countdown">${I.clock}Deadline passed</span>`;
  return `<span class="countdown ${d <= 10 ? 'urgent' : ''}">${I.clock}${d === 0 ? 'Due today' : d + ' day' + (d === 1 ? '' : 's') + ' left'}</span>`; };
const total = o => o.total ?? o.dist.reduce((a, b) => a + b, 0);   // cloud cohorts send members already hidden below 5
const commentsN = p => p.cloud ? p.commentCount || 0 : countC(p.comments);
const distBar = (o, mini) => { const t = Math.max(1, total(o));
  return `<div class="dist ${mini ? 'mini' : ''}" role="img" aria-label="Stage distribution">${o.dist.map((n, i) => n ? `<span class="s${i}" style="width:${n / t * 100}%;background:var(--c)"></span>` : '').join('')}</div>`; };
const stagePill = (o, i) => i === null || i === undefined || !o ? '' : `<span class="stage s${i}">${stageName(o, i)}</span>`;
/* "Step ahead" ranking — see docs/ALGORITHMS.md */
const score = p => {
  const d = stepsAhead(p);
  const boost = d === null ? .8 : d === 1 ? 3 : d === 2 ? 2 : d === 0 ? 1.5 : d > 2 ? 1.2 : .6;
  const r = p.reactions, eng = r.helped * 2 + r.been * 2 + r.same + countC(p.comments) * 2 + 5;
  return boost * eng / Math.pow((now() - p.createdAt) / H + 2, 1.2);
};

/* ---------- data layer (Codex: replace bodies with Supabase RPCs) ---------- */
const api = {
  createProfile(alias) { S.me = { alias, joined: now(), dmPref: 'cohorts' }; persist(); },
  setAlias(alias) { S.me.alias = alias; persist(); return alias; },
  setDmPref(v) { S.me.dmPref = v; persist(); },
  joinCohort(id, stage = 0) { S.journey[id] = { stage, outcome: null, since: now(), sync: false }; opp(id).dist[stage]++; persist(); },
  leaveCohort(id) { const j = S.journey[id]; if (j) opp(id).dist[j.stage] = Math.max(0, opp(id).dist[j.stage] - 1); delete S.journey[id]; persist(); },
  setStage(id, stage) { const j = S.journey[id]; if (!j) return; const o = opp(id); o.dist[j.stage] = Math.max(0, o.dist[j.stage] - 1); o.dist[stage]++; j.stage = stage; if (stage !== 4) j.outcome = null; persist(); },
  setOutcome(id, outcome) { const j = S.journey[id]; if (j) { j.outcome = outcome; persist(); } },
  createCohort({ type, name, org, cycle, deadline }) { const o = { id: uid(), type, name, org, cycle, deadline, dist: [0, 0, 0, 0, 0] }; S.opps.push(o); persist(); return o; },
  createPost({ cohort, kind, title, body, anon }) {
    const p = { id: uid(), cohort, alias: '@me', stage: S.journey[cohort].stage, kind, title, body, anon, createdAt: now(),
      reactions: { helped: 0, same: 0, been: 0 }, mine: { helped: false, same: false, been: false }, comments: [], saved: false, hidden: false };
    S.posts.unshift(p); persist(); return p;
  },
  deletePost(id) { S.posts = S.posts.filter(p => p.id !== id); persist(); },
  react(id, k) { const p = post(id); p.mine[k] = !p.mine[k]; p.reactions[k] += p.mine[k] ? 1 : -1; persist(); return p; },
  helpComment(pid, cid) { const c = findC(post(pid).comments, cid); c.myHelped = !c.myHelped; c.helped += c.myHelped ? 1 : -1; persist(); return c; },
  addComment(pid, parentId, body) { const p = post(pid), c = { id: uid(), alias: '@me', stage: myStage(p.cohort), body, createdAt: now(), helped: 0, myHelped: false, replies: [] };
    (parentId ? findC(p.comments, parentId).replies : p.comments).push(c); persist(); return c; },
  toggleSave(id) { const p = post(id); p.saved = !p.saved; persist(); return p.saved; },
  hide(id) { post(id).hidden = true; persist(); },
  report(postId, reason) { const p = post(postId);
    S.reports.unshift({ id: 'rp-' + uid(), kind: 'post', targetId: postId, reason, alias: p.anon ? 'Anonymous' : nameOf(p), cohort: p.cohort,
      snapshot: { title: p.title, body: p.body }, at: now(), status: 'open' }); persist(); },
  getPublicProfile(alias) {
    const cohorts = {}; let helped = 0, proven = false;
    const walk = (l, oid) => l.forEach(c => { if (c.alias === alias) { helped += c.helped; proven = proven || c.proven; if (c.stage != null) cohorts[oid] = Math.max(cohorts[oid] ?? 0, c.stage); } walk(c.replies || [], oid); });
    S.posts.forEach(p => { if (p.alias === alias && !p.anon) { helped += p.reactions.helped; proven = proven || p.proven; cohorts[p.cohort] = Math.max(cohorts[p.cohort] ?? 0, p.stage); } walk(p.comments, p.cohort); });
    const conv = S.dm.convs.find(c => c.peer === alias);
    if (conv?.context && cohorts[conv.context] == null) cohorts[conv.context] = 3;
    return { alias, cohorts, helped, proven, acceptsDMs: hue(alias) % 5 !== 0 };
  },
  markNotifsRead() { S.notifs.forEach(n => n.read = true); persist(); }
};

/* ---------- DM data layer ---------- */
const PRIVACY_RX = [[/[\w.+-]+@[\w-]+\.[\w.]{2,}/, 'an email address'], [/(\+?234|\b0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}\b/, 'a phone number'],
  [/\b\d{10,}\b/, 'a long number'], [/(instagram\.com|linkedin\.com|twitter\.com|x\.com\/|facebook\.com|wa\.me|t\.me|whatsapp)/i, 'a social or WhatsApp link'], [/\bmy (real |full )?name is\b/i, 'your real name']];
const SCAM_RX = /(guarantee[ds]?|processing fee|pay (a |the )?fee|send (me )?money|western union|bitcoin|whatsapp number|registration fee)/i;
const privacyHit = t => { for (const [rx, what] of PRIVACY_RX) if (rx.test(t)) return what; return null; };
const dm = {
  conv: id => S.dm.convs.find(c => c.id === id),
  byPeer: a => S.dm.convs.find(c => c.peer === a),
  last: c => c.messages[c.messages.length - 1],
  unread: c => c.status === 'request_out' ? 0 : c.messages.filter(m => m.from !== '@me' && m.at > c.lastReadAt).length,
  visible: () => S.dm.convs.filter(c => !S.dm.blocked.includes(c.peer)),
  badge: () => dm.visible().reduce((n, c) => n + (c.status === 'request_in' ? 1 : c.status === 'active' && !c.muted ? Math.min(dm.unread(c), 9) : 0), 0),
  shared: alias => Object.keys(api.getPublicProfile(alias).cohorts).filter(id => joinedIds().includes(id)),
  canStart(alias) {
    if (alias === S.me.alias || alias === 'Anonymous') return { ok: false, why: 'Not available' };
    if (S.dm.blocked.includes(alias)) return { ok: false, why: 'Blocked' };
    const P = api.getPublicProfile(alias); if (!P.acceptsDMs) return { ok: false, why: 'Not accepting messages' };
    const sh = dm.shared(alias); return { ok: true, request: !sh.length, context: sh[0] || Object.keys(P.cohorts)[0] || null };
  },
  start(alias) { const ex = dm.byPeer(alias); if (ex) return ex; const chk = dm.canStart(alias); if (!chk.ok) return null;
    const c = { id: 'cv-' + uid(), peer: alias, status: chk.request ? 'request_out' : 'active', context: chk.context, muted: false, lastReadAt: now(), messages: [] };
    S.dm.convs.unshift(c); persist(); return c; },
  send(id, body, extra = {}) { const c = dm.conv(id), m = { id: uid(), from: '@me', body, at: now(), status: 'sent', reactions: {}, ...extra }; c.messages.push(m); c.lastReadAt = now(); persist(); return m; },
  edit(id, mid, body) { const m = dm.conv(id).messages.find(x => x.id === mid); m.body = body; m.edited = true; persist(); },
  unsend(id, mid) { const m = dm.conv(id).messages.find(x => x.id === mid); m.deleted = true; m.body = ''; m.shared = null; m.reactions = {}; persist(); },
  react(id, mid, key) { const m = dm.conv(id).messages.find(x => x.id === mid), had = (m.reactions[key] || []).includes('@me');
    Object.keys(m.reactions).forEach(k => { m.reactions[k] = m.reactions[k].filter(a => a !== '@me'); if (!m.reactions[k].length) delete m.reactions[k]; });
    if (!had) (m.reactions[key] = m.reactions[key] || []).push('@me'); persist(); return !had; },
  markRead(id) { const c = dm.conv(id); if (c) { c.lastReadAt = now(); persist(); } },
  accept(id) { dm.conv(id).status = 'active'; persist(); },
  decline(id) { S.dm.convs = S.dm.convs.filter(c => c.id !== id); persist(); },
  block(alias) { if (!S.dm.blocked.includes(alias)) S.dm.blocked.push(alias); S.dm.convs = S.dm.convs.filter(c => c.peer !== alias); persist(); },
  unblock(alias) { S.dm.blocked = S.dm.blocked.filter(a => a !== alias); persist(); },
  mute(id) { const c = dm.conv(id); c.muted = !c.muted; persist(); return c.muted; },
  remove(id) { S.dm.convs = S.dm.convs.filter(c => c.id !== id); persist(); },
  report(ctx, reason) { const c = dm.conv(ctx.conv); if (!c) return;
    const msgs = ctx.msg ? c.messages.filter(m => m.id === ctx.msg) : c.messages.filter(m => m.from !== '@me').slice(-3);
    S.reports.unshift({ id: 'rp-' + uid(), kind: 'message', targetId: ctx.conv, reason, alias: c.peer, snapshot: { messages: msgs.map(m => ({ body: m.body, at: m.at })) }, at: now(), status: 'open' }); persist(); }
};

/* ---------- UI state ---------- */
Object.assign(UI, { replyTo: null, typing: null, fresh: null, roomStage: 'all', discType: 'all', cq: '',
  dmTab: 'chats', dmQ: '', dmSel: null, dmMenu: false, dmReply: null, dmEdit: null, dmTyping: {}, dmPending: {}, dmFresh: null, drafts: {}, dmWarnOk: false });
const busyTyping = () => { const a = document.activeElement; return a && /TEXTAREA|INPUT/.test(a.tagName) && a.value && !['dmQ', 'cq'].includes(a.id) && a.type !== 'search'; };
const pushNotif = n => { S.notifs.push({ id: uid(), at: now(), read: false, ...n }); if (S.notifs.length > 60) S.notifs.shift(); };

/* ---------- shell parts ---------- */
function cohortsLeft(r) {
  if (!signedIn() || !S.me) return navItem('#/cohorts', 'home', 'For you', true) + `<p class="side-note">Cohorts groups people by what they're applying to and how far along they are. Everyone uses a pseudonym.</p>`;
  const unread = S.notifs.filter(n => !n.read).length, dmb = dm.badge(), mine = joinedIds();
  return navItem('#/cohorts', 'home', 'For you', r.v === 'home') + navItem('#/cohorts/discover', 'compass', 'Discover', r.v === 'discover') +
    navItem('#/cohorts/journey', 'route', 'My journey', r.v === 'journey', `<span class="count">${mine.length || ''}</span>`) +
    navItem('#/messages', 'msg', 'Messages', r.v === 'messages', dmb ? `<span class="count hot">${dmb > 9 ? '9+' : dmb}</span>` : '') +
    navItem('#/notifications', 'bell', 'Notifications', r.v === 'notifications', unread ? `<span class="count hot">${unread}</span>` : '') +
    navItem('#/cohorts/saved', 'save', 'Saved', r.v === 'saved') + navItem('#/cohorts/me', 'user', 'Profile', r.v === 'me') +
    `<div class="side-label">Your cohorts</div>` +
    (mine.length ? mine.map(id => { const o = opp(id); return navItem('#/cohorts/c/' + id, tIcon(o.type), esc(o.name), r.v === 'room' && r.id === id, `<span class="stage s${myStage(id)}">${stageName(o, myStage(id))}</span>`); }).join('')
      : `<p class="side-note" style="padding-top:4px">Join a cohort to see it here.</p>`);
}
const cohortsTabs = r => `<div class="mtabs">${mtab('#/cohorts', 'For you', r.v === 'home')}${mtab('#/cohorts/discover', 'Discover', r.v === 'discover')}${mtab('#/cohorts/journey', 'Journey', r.v === 'journey')}${mtab('#/notifications', 'Activity', r.v === 'notifications')}${mtab('#/cohorts/saved', 'Saved', r.v === 'saved')}${mtab('#/cohorts/me', 'Profile', r.v === 'me')}</div>`;
const relevantHub = it => { const ids = joinedIds(); return it.opp ? ids.includes(it.opp) : it.oppType ? ids.some(id => opp(id).type === it.oppType) : true; };
const hubRank = it => isLiveNow(it) ? 3e13 : it.type === 'event' && it.eventAt > now() ? 2e13 - it.eventAt / 100 : it.createdAt;
const hubItemsFor = (filter, n = 3) => hubPublished().filter(it => it.type !== 'story').filter(filter).sort((a, b) => hubRank(b) - hubRank(a)).slice(0, n);
const pulseHTML = () => {
  const hub = hubItemsFor(relevantHub);
  const moves = S.pulse.slice(-2).reverse().filter(e => opp(e.opp)).map(e => `<div class="pulse">${avatar(e.alias, 'sm')}<span><b>${esc(e.alias)}</b> reached ${stageName(opp(e.opp), e.stage)} <span class="faint">· ${ago(e.at)}</span></span></div>`).join('');
  return (hub.length ? hub.map(hubItemHTML).join('') : '<div class="sub">Nothing new for your cohorts yet.</div>') +
    (moves ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line)">${moves}</div>` : '') +
    `<div class="hub-foot"><a href="#/hub">Open Applications Hub</a><a href="#/hub/submit">Submit</a></div>`;
};
function cohortsRight(r) {
  if (!signedIn() || !S.me) return '';
  const next = joinedIds().map(opp).filter(o => !o.open && daysLeft(o) >= 0).sort((a, b) => a.deadline - b.deadline)[0];
  return `${next ? `<section class="panel"><h4>Next deadline</h4><a class="dl-big" href="#/cohorts/c/${next.id}">${esc(next.name)}</a><div class="sub">${esc(next.org)}</div><div class="dl-meta">${countdown(next)}${stagePill(next, myStage(next.id))}</div></section>` : ''}
    <section class="panel"><h4>Cohort pulse</h4><div id="pulse">${pulseHTML()}</div></section>
        <p class="note" style="padding:0 4px">${I.lock}<span>You appear as ${esc(S.me.alias)} with your stage. Your email is never shown; share more only if you want to.</span></p>`;
}

/* ---------- components ---------- */
const aliasEl = (x, name) => x.anon ? `<span class="alias">${esc(name)}</span>` : `<button type="button" class="alias alias-btn" data-action="profile" data-alias="${esc(x.alias)}">${esc(name)}</button>`;
const cohortReactions = {
  pending: new Map(),
  version: 0,
  key(action, id, kind) { return (action === 'react' ? 'post:' : 'reply:') + id + ':' + kind; },
  view(action, id, kind, on, count) {
    const entry = cohortReactions.pending.get(cohortReactions.key(action, id, kind));
    const intended = entry ? entry.desired : !!on;
    return {on:intended, count:Math.max(0, (+count || 0) + Number(intended) - Number(!!on)),
      busy:entry ? 'aria-busy="true"' : ''};
  },
  target(entry) {
    const p = post(entry.postId);
    return entry.action === 'react' ? p : p && findC(p.comments, entry.id);
  },
  confirmed(entry, target) {
    return entry.action === 'react' ? [target.mine[entry.kind], target.reactions[entry.kind]] : [target.myHelped, target.helped];
  },
  apply(entry, result) {
    const target = cohortReactions.target(entry);
    if (!target) return;
    const [on,count] = cohortReactions.confirmed(entry,result);
    if (typeof on !== 'boolean' || !Number.isFinite(count)) throw new Error('Invalid reaction response');
    if (entry.action === 'react') {
      target.mine[entry.kind] = on;
      target.reactions[entry.kind] = Math.max(0,count);
    } else { target.myHelped = on; target.helped = Math.max(0,count); }
    ++cohortReactions.version;
  },
  paint(entry, animate = false) {
    const target = cohortReactions.target(entry);
    if (!target) return;
    const [on,count] = cohortReactions.confirmed(entry,target);
    const view = cohortReactions.view(entry.action,entry.id,entry.kind,on,count);
    for (const button of $$('.re[data-action="' + entry.action + '"]')) {
      if (button.dataset.id !== entry.id || (button.dataset.k || 'helped') !== entry.kind) continue;
      if (animate) reactFX(button,view.on,view.count);
      else {
        button.classList.toggle('on',view.on);
        button.setAttribute('aria-pressed',view.on);
        button.querySelector('.n').textContent = kfmt(view.count);
      }
      if (view.busy) button.setAttribute('aria-busy','true');
      else button.removeAttribute('aria-busy');
    }
  },
  async toggle(action, postId, id, kind) {
    const key = cohortReactions.key(action,id,kind);
    const pending = cohortReactions.pending;
    const active = pending.get(key);
    if (active) {
      active.desired = !active.desired;
      cohortReactions.paint(active,true);
      return;
    }
    const entry = {action,postId,id,kind};
    const target = cohortReactions.target(entry);
    if (!target) return;
    const [on] = cohortReactions.confirmed(entry,target);
    entry.desired = !on;
    const revision = AUTH_SERVICE.revision;
    const current = () => revision === AUTH_SERVICE.revision && pending.get(key) === entry;
    pending.set(key,entry);
    cohortReactions.paint(entry,true);
    try {
      while (current()) {
        const sent = entry.desired;
        const result = await (action === 'react'
          ? cohortCloud.rpc('post_react',{p_post:id,p_kind:kind,p_on:sent})
          : cohortCloud.rpc('reply_helped',{p_reply:id,p_on:sent}));
        if (!current()) return;
        cohortReactions.apply(entry,result);
        if (entry.desired === sent || entry.desired === cohortReactions.confirmed(entry,result)[0]) break;
        cohortReactions.paint(entry);
      }
    } catch {
      if (!current()) return;
      pending.delete(key);
      const failedVersion = ++cohortReactions.version;
      cohortReactions.paint(entry);
      toast('Could not confirm your reaction. Please try again.', 'alert');
      if (navigator.onLine !== false) {
        try {
          const fresh = await cohortCloud.rpc('post_get',{p_post:postId});
          const result = action === 'react' ? fresh : fresh && findC(fresh.comments || [],id);
          if (revision === AUTH_SERVICE.revision && failedVersion === cohortReactions.version && !pending.has(key) && result) {
            cohortReactions.apply(entry,result);
            cohortReactions.paint(entry);
          }
        } catch { /* A later feed or post refresh can reconcile the server state. */ }
      }
    } finally {
      if (pending.get(key) === entry) {
        pending.delete(key);
        if (revision === AUTH_SERVICE.revision) cohortReactions.paint(entry);
      }
    }
  },
  preserve(old, incoming, stale) {
    if (!old) return;
    for (const kind of ['helped','same','been']) {
      if (stale || cohortReactions.pending.has(cohortReactions.key('react',old.id,kind))) {
        incoming.mine = {...incoming.mine,[kind]:old.mine[kind]};
        incoming.reactions = {...incoming.reactions,[kind]:old.reactions[kind]};
      }
    }
    const preserveReplies = replies => {
      for (const reply of replies) {
        const previous = findC(old.comments,reply.id);
        if (previous && (stale || cohortReactions.pending.has(cohortReactions.key('help-c',reply.id,'helped')))) {
          reply.myHelped = previous.myHelped; reply.helped = previous.helped;
        }
        preserveReplies(reply.replies || []);
      }
    };
    preserveReplies(incoming.comments);
  }
};

const reactBar = (p, detail) => {
  const o = opp(p.cohort), been = canBeen(p), r = p.reactions, m = p.mine;
  const btn = (k, icon, label, title, extra = '') => {
    const v = cohortReactions.view('react',p.id,k,m[k],r[k]);
    return `<button type="button" class="re ${k} ${v.on ? 'on' : ''}" data-action="react" data-id="${p.id}" data-k="${k}" aria-pressed="${v.on}" ${v.busy} aria-label="${label}" title="${title}" ${extra}>${icon}<span class="n">${kfmt(v.count)}</span><span class="lbl-t">${label}</span></button>`;
  };
  return `<div class="actions">${btn('helped', I.bulb, 'Helped', 'This helped me')}${btn('same', I.hands, 'Same here', 'Same here')}
    <button type="button" class="act" ${detail ? 'data-action="focus-comment"' : `data-open="${p.id}"`} aria-label="${commentsN(p)} comments">${I.cmt}<span>${kfmt(commentsN(p))}</span></button>
    ${detail ? btn('been', been || m.been ? I.compass : I.lock, 'Been there', been ? 'You have passed this stage' : 'Unlocks once you pass ' + stageName(o, p.stage), been || m.been ? '' : 'disabled') : ''}
    <span class="spacer"></span>
    ${detail ? `<button type="button" class="act ${p.saved ? 'saved' : ''}" data-action="save" data-id="${p.id}" aria-label="${p.saved ? 'Unsave' : 'Save'}">${I.save}</button><button type="button" class="act" data-action="share-dm" data-id="${p.id}" aria-label="Send in a message">${I.send}</button>` : ''}</div>`;
};
function positionCohortPostMenu(menu = $('.cohort-post-menu')) {
  if (!menu?.matches(':popover-open')) return;
  const trigger = menu.previousElementSibling;
  const anchor = trigger.getBoundingClientRect();
  const viewport = window.visualViewport;
  const left = (viewport?.offsetLeft || 0) + 8;
  const top = (viewport?.offsetTop || 0) + 8;
  const right = left + (viewport?.width || document.documentElement.clientWidth) - 16;
  const bottom = top + (viewport?.height || window.innerHeight) - 16;
  if (anchor.bottom <= top || anchor.top >= bottom) { closeCohortPostMenu(); return; }
  menu.style.maxWidth = (right - left) + 'px';
  menu.style.maxHeight = '';
  const below = Math.max(0, bottom - anchor.bottom - 4);
  const above = Math.max(0, anchor.top - top - 4);
  const flip = menu.scrollHeight > below && above > below;
  menu.style.maxHeight = (flip ? above : below) + 'px';
  const bounds = menu.getBoundingClientRect();
  menu.style.left = clamp(anchor.right - bounds.width, left, right - bounds.width) + 'px';
  menu.style.top = (flip ? anchor.top - 4 - bounds.height : anchor.bottom + 4) + 'px';
}
function closeCohortPostMenu(restoreFocus = false) {
  const menu = $('.cohort-post-menu');
  if (!menu) return;
  const trigger = menu.previousElementSibling;
  UI.menu = null;
  menu.remove();
  trigger.setAttribute('aria-expanded', 'false');
  if (restoreFocus) trigger.focus({preventScroll:true});
}
function openRenderedCohortPostMenu() {
  const menu = $('.cohort-post-menu');
  if (!menu) return;
  menu.showPopover();
  positionCohortPostMenu(menu);
}
window.addEventListener('scroll', () => positionCohortPostMenu(), true);
window.addEventListener('resize', () => positionCohortPostMenu());
window.visualViewport?.addEventListener('resize', () => positionCohortPostMenu());
window.visualViewport?.addEventListener('scroll', () => positionCohortPostMenu());

function cohortPostMenuHTML(p, mine) {
  return `<div class="dd glass cohort-post-menu" popover="manual" role="menu">
      <button type="button" role="menuitem" data-action="share-dm" data-id="${p.id}">${I.send}Send in a message</button><button type="button" role="menuitem" data-action="share" data-id="${p.id}">${I.link}Copy link</button>
      <button type="button" role="menuitem" data-action="save" data-id="${p.id}">${I.save}${p.saved ? 'Unsave' : 'Save'}</button><button type="button" role="menuitem" data-action="hide" data-id="${p.id}">${I.eyeOff}Hide</button><hr>
      ${mine ? `<button type="button" role="menuitem" class="danger" data-action="delete" data-id="${p.id}">${I.trash}Delete</button>` : `<button type="button" role="menuitem" class="danger" data-action="report" data-id="${p.id}">${I.flag}Report</button>`}</div>`;
}
function postHTML(p, detail = false) {
  const o = opp(p.cohort); if (!o) return '';
  const name = p.anon ? 'Anonymous' : nameOf(p), mine = p.alias === '@me', proven = mine ? iAmProven(p.cohort) : p.proven, d = stepsAhead(p);
  const menu = UI.menu === p.id ? cohortPostMenuHTML(p, mine) : '';
  return `<article class="post ${detail ? 'detail' : ''}" ${detail ? '' : `data-open="${p.id}"`}>
    <div class="p-head">${avatar(name, '', p.anon)}<div class="p-meta">
      <div class="p-line">${aliasEl(p, name)}${proven && !p.anon ? `<span class="proven" title="Proven: got through this cohort">${I.check}${detail ? 'Proven' : ''}</span>` : ''}${mine ? '<span class="you">(you)</span>' : ''}<span class="dot">·</span><span class="faint">${ago(p.createdAt)}</span></div>
      <div class="p-sub">${stagePill(o, p.stage)}<span class="dot">·</span><a class="cohort-link" href="#/cohorts/c/${o.id}" data-stop>${esc(o.name)}</a>${d !== null && d >= 1 && !mine ? `<span class="dot">·</span><span class="ahead">${d === 1 ? '1 step ahead' : d + ' steps ahead'}</span>` : ''}</div></div>
      <div class="more-menu"><button type="button" class="icon-btn" data-action="menu" data-id="${p.id}" aria-label="More options" aria-haspopup="menu" aria-expanded="${!!menu}">${I.dots}</button>${menu}</div></div>
    <div class="p-body-wrap">${detail ? `<div class="kind" style="margin-top:12px">${kIcon(p.kind)}${p.kind}</div>` : ''}
      <div class="p-title">${fmt(p.title, UI.cq)}</div>
      ${p.body ? `<div class="p-body ${detail ? '' : 'clamp'}">${mentionTextHTML(detail ? p.body : p.body.replace(/\s*\n+\s*/g, ' '))}</div>` : ''}${postChartHTML(p, detail)}${reactBar(p, detail)}</div></article>`;
}
const listWrap = posts => `<div class="feed-list">${posts.map(p => postHTML(p)).join('')}</div>`;
function feed(list, { empty, allowAhead = true } = {}) {
  const q = UI.cq.toLowerCase();
  let L = list.filter(visiblePost);
  if (S.typeFilter !== 'all') L = L.filter(p => opp(p.cohort).type === S.typeFilter);
  if (q) L = L.filter(p => (p.title + ' ' + p.body + ' ' + nameOf(p) + ' ' + opp(p.cohort).name).toLowerCase().includes(q));
  const s = !allowAhead && S.sort === 'ahead' ? 'helpful' : S.sort;
  L.sort((a, b) => s === 'new' ? b.createdAt - a.createdAt : s === 'helpful' ? b.reactions.helped - a.reactions.helped : score(b) - score(a));
  const inc = S.incoming.filter(p => list === S.posts || joinedIds().includes(p.cohort));
  const sorts = (allowAhead ? [['ahead', 'For your stage']] : []).concat([['new', 'Latest'], ['helpful', 'Most helpful']]);
  return (inc.length ? `<button type="button" class="new-pill" data-action="load-new">${I.up} ${inc.length} new post${inc.length > 1 ? 's' : ''}</button>` : '') +
    `<div class="toolbar" role="tablist">${sorts.map(([k, l]) => `<button type="button" role="tab" aria-selected="${s === k}" class="chip ${s === k ? 'on' : ''}" data-action="sort" data-s="${k}">${l}</button>`).join('')}
      <select class="type-select" data-change="c-type" aria-label="Filter by type">${['all', 'scholarship', 'admission', 'job'].map(t => `<option value="${t}" ${S.typeFilter === t ? 'selected' : ''}>${t === 'all' ? 'All types' : TYPES[t].plural}</option>`).join('')}</select></div>
    ${q ? `<p class="feed-note">${L.length} result${L.length === 1 ? '' : 's'} for "<b>${esc(UI.cq)}</b>"</p>` : ''}` +
    (L.length ? listWrap(L) : emptyBox('sprout', empty || 'Nothing here yet.'));
}
const composeTrigger = cohort => `<div class="compose-trigger" data-action="compose" ${cohort ? `data-cohort="${cohort}"` : ''}>${avatar(S.me.alias, 'sm')}<span class="fake">Start a post</span><span class="btn btn-ghost btn-sm glow-post">Post</span></div>`;
const cohortCard = o => { const j = S.journey[o.id];
  return `<div class="card cc" data-nav="#/cohorts/c/${o.id}" role="link" tabindex="0"><div class="type">${TYPES[o.type].label} · ${esc(o.cycle)}</div>
    <div class="t">${esc(o.name)}</div><div class="o">${esc(o.org)}</div>${distBar(o, true)}
    <div class="row">${countdown(o)}<span>${cnt(total(o))} applying</span><span class="spacer"></span>${j ? stagePill(o, j.stage) : `<button type="button" class="btn btn-ghost btn-sm" data-action="quick-join" data-id="${o.id}">Join</button>`}</div></div>`; };
const stepper = o => { const s = myStage(o.id);
  return `<div class="stepper" role="group" aria-label="Your stage">${TYPES[o.type].stages.map((n, i) => `<button type="button" class="step s${i} ${i < s ? 'done' : ''} ${i === s ? 'cur' : ''}" data-action="stage" data-id="${o.id}" data-s="${i}" aria-pressed="${i === s}">${n}</button>`).join('')}</div>`; };
const outcomeRow = o => { const j = S.journey[o.id]; if (!j || j.stage !== 4) return '';
  if (j.outcome === 'passed') return `<div class="outcome"><span class="proven">${I.check}Proven</span><span>Your posts in this cohort now carry the Proven mark.</span><button type="button" class="link-btn" data-action="outcome" data-id="${o.id}" data-o="">Undo</button></div>`;
  if (j.outcome === 'not') return `<div class="outcome"><span>Not this time. Your debrief could save someone a year.</span><button type="button" class="btn btn-ghost btn-sm" data-action="compose" data-cohort="${o.id}" data-kind="Debrief">Write a debrief</button><button type="button" class="link-btn" data-action="outcome" data-id="${o.id}" data-o="">Undo</button></div>`;
  return `<div class="outcome"><span>How did it go? Private. Only adds a Proven mark if you got it.</span>
    <button type="button" class="btn btn-primary btn-sm" data-action="outcome" data-id="${o.id}" data-o="passed">${o.type === 'job' ? 'Got the offer' : 'Got in or won it'}</button><button type="button" class="btn btn-ghost btn-sm" data-action="outcome" data-id="${o.id}" data-o="not">Not this time</button></div>`; };
const sortC = l => [...l].filter(c => !c.removed).sort((a, b) => S.cSort === 'new' ? b.createdAt - a.createdAt : b.helped - a.helped);
function commentHTML(p, c) {
  const o = opp(p.cohort), name = nameOf(c), mine = c.alias === '@me', isOP = !p.anon && c.alias === p.alias, proven = mine ? iAmProven(p.cohort) : c.proven;
  const reaction = cohortReactions.view('help-c',c.id,'helped',c.myHelped,c.helped);
  return `<div class="cmt ${c.collapsed ? 'collapsed' : ''} ${UI.fresh === c.id ? 'fresh' : ''}" id="c-${c.id}">
    <div class="gut">${avatar(name, 'sm')}<div class="rail" data-action="collapse" data-id="${c.id}" title="Collapse thread"></div></div>
    <div class="cmt-main"><div class="cmt-head">${aliasEl(c, name)}${isOP ? '<span class="op">OP</span>' : ''}${mine ? '<span class="you">(you)</span>' : ''}${proven ? `<span class="proven">${I.check}</span>` : ''}${stagePill(o, c.stage)}<span class="faint">· ${ago(c.createdAt)}</span>
        ${c.collapsed ? `<button type="button" class="expand" data-action="collapse" data-id="${c.id}">+ ${countC(c.replies || []) + 1} hidden</button>` : ''}</div>
      <div class="cmt-body">${mentionTextHTML(c.body)}</div>
      <div class="cmt-actions"><button type="button" class="re helped ${reaction.on ? 'on' : ''}" data-action="help-c" data-id="${c.id}" aria-pressed="${reaction.on}" ${reaction.busy} aria-label="Helped">${I.bulb}<span class="n">${kfmt(reaction.count)}</span></button>
        <button type="button" class="act" data-action="reply" data-id="${c.id}">${I.reply}Reply</button></div>
      <div class="reply-slot">${UI.replyTo === c.id ? `<form class="reply-box" data-form="reply" data-id="${c.id}"><textarea placeholder="Reply to ${esc(name)}" maxlength="2000" rows="2" aria-label="Reply"></textarea>
        <div class="row-end"><button type="button" class="btn btn-ghost btn-sm" data-action="cancel-reply">Cancel</button><button class="btn btn-primary btn-sm" type="submit">Reply</button></div></form>` : ''}</div>
      <div class="kids">${sortC(c.replies || []).map(r => commentHTML(p, r)).join('')}</div></div></div>`;
}

/* ---------- views ---------- */
function cohortsGate() {
  return `<div class="page-head"><div class="ptile">${I.cohorts}</div><div class="grow"><h1 class="page-title">Cohorts</h1><p class="page-sub">Apply alongside people chasing the same opportunity, one step ahead or right beside you.</p></div></div>
    <section class="card" style="padding:24px">
      <div class="welcome" style="max-width:none;padding:0;text-align:left"><div class="p3" style="margin-top:0">
        <div class="c-violet">${I.users}<span><b>One room per opportunity</b><span>Mastercard at Edinburgh 2027, a graduate trainee intake, a Cambridge MPhil.</span></span></div>
        <div class="c-brand">${I.route}<span><b>Advice from one step ahead</b><span>Your feed ranks posts from people who just passed your stage.</span></span></div>
                <div class="c-mint">${I.shield}<span><b>A name you choose</b><span>Pick a pseudonym, add a photo if you like. Your email is never shown.</span></span></div></div></div>
      ${signedIn() ? `<button type="button" class="btn btn-primary" data-action="c-onboard">${I.sparkle}Choose your pseudonym</button>`
        : `<div class="row">${CONFIG.demo ? `<button type="button" class="btn btn-primary" data-action="c-demo">${I.sparkle}Try Cohorts now</button><button type="button" class="btn btn-ghost" data-action="account" data-mode="signup">Create account</button>` : `<button type="button" class="btn btn-primary" data-action="account" data-mode="signup">Create a free account</button>`}<button type="button" class="btn btn-ghost" data-action="account">Sign in</button></div>
          ${CONFIG.demo ? `<p class="help" style="margin-top:8px">Try Cohorts now signs you in as a demo member so you can explore feeds, rooms and messages.</p>` : ''}
          <p class="note" style="margin-top:12px">${I.lock}<span>Cohorts needs an account so we can keep it safe. Your tracker still works without one.</span></p>`}
    </section>`;
}
function renderCohorts(r) {
  if (!CONFIG.demo) {
    if (!cohortCloud.live()) { $('#main').innerHTML = cohortsGate() + '<p class="note" role="status">' + SHARED_UNAVAILABLE + '</p>'; return; }
    if (signedIn() && !S.account) {
      $('#main').innerHTML = emptyBox('ghost', 'Your account could not load. Refresh the page to try again.'); return;
    }
    if (signedIn() && !cohortCloud.st.loaded) {
      cohortCloud.load();
      $('#main').innerHTML = cohortCloud.st.failed ? errorBox('Cohorts could not load. Check your connection and try again.', 'retry-cohorts') : pageLoader('Loading cohorts…'); return;
    }
  }
  const m = $('#main');
  if (signedIn() && S.me && !S.account?.eligible) { m.innerHTML = cohortsGate(); if (!modalOpen()) adultModal(); return; }
  if (!signedIn() || !S.me) { m.innerHTML = cohortsGate(); if (signedIn() && !S.me && !modalOpen() && !UI.obShown) { UI.obShown = true; onboarding(); } return; }
  if (r.v !== 'post') UI.replyTo = null;
  if (!CONFIG.demo) cohortCloud.need(r);
  if (r.v === 'messages') return renderDM(r);
  UI.dmSel = null; UI.dmMenu = false;
  const search = `<div class="filters" style="margin-bottom:12px"><label class="search-in">${I.search}<input type="search" id="cq" data-input="c-q" value="${esc(UI.cq)}" placeholder="Search posts" aria-label="Search posts"></label></div>`;
  if (r.v === 'home') {
    const ids = joinedIds();
    m.innerHTML = cohortsTabs(r) + `<div class="page-head"><div class="grow"><h1 class="page-title">For you</h1>` +
      (ids.length ? `<p class="page-sub">Ranked for your stage in ${ids.length} cohort${ids.length > 1 ? 's' : ''}. People one step ahead come first.</p>` : `<p class="page-sub">Join a cohort and this feed ranks posts for your stage. <a href="#/cohorts/discover">Discover cohorts</a></p>`) +
      `</div></div>` + composeTrigger() + search + feed(ids.length ? S.posts.filter(p => ids.includes(p.cohort)) : S.posts, { empty: 'No posts in your cohorts yet. Be the first.' });
  } else if (r.v === 'discover') {
    const t = UI.discType, q = UI.cq.toLowerCase();
    const L = S.opps.filter(o => (t === 'all' || o.type === t) && (!q || (o.name + ' ' + o.org).toLowerCase().includes(q))).sort((a, b) => (daysLeft(a) < 0) - (daysLeft(b) < 0) || a.deadline - b.deadline);
    m.innerHTML = cohortsTabs(r) + `<div class="page-head"><div class="grow"><h1 class="page-title">Discover</h1><p class="page-sub">One room per opportunity per cycle. Join the ones you're applying to.</p></div>
      <button type="button" class="btn btn-ghost" data-action="new-cohort">${I.plus}New cohort</button></div>
      <div class="toolbar">${['all', 'scholarship', 'admission', 'job'].map(k => `<button type="button" class="chip ${t === k ? 'on' : ''}" data-action="disc-type" data-t="${k}">${k === 'all' ? 'All' : TYPES[k].plural}</button>`).join('')}</div>
      ${search}${L.length ? `<div class="grid">${L.map(cohortCard).join('')}</div>` : emptyBox('compass', 'No cohort matches. Create it, and others applying will find you.')}`;
  } else if (r.v === 'room') {
    const o = opp(r.id); if (!o) { m.innerHTML = emptyBox('ghost', 'Cohort not found. <a href="#/cohorts/discover">Discover cohorts</a>'); return; }
    const j = S.journey[o.id], st = UI.roomStage;
    const list = S.posts.filter(p => p.cohort === o.id && visiblePost(p) && (st === 'all' || p.stage === +st)).sort((a, b) => score(b) - score(a));
    const items = hubItemsFor(it => it.opp === o.id || (!it.opp && it.oppType === o.type));
    const track = S.apps.find(a => a.cohortId === o.id);
    m.innerHTML = cohortsTabs(r) + `<button type="button" class="back" data-action="back">${I.back}Back</button>
    <section class="card room"><div class="type">${tIcon(o.type)}${TYPES[o.type].label} · ${esc(o.cycle)}</div><h2>${esc(o.name)}</h2><div class="sub" style="font-size:14px">${esc(o.org)}</div>
      <div class="dl-meta">${countdown(o)}<span class="sub">${cnt(total(o))} applying</span></div>${distBar(o)}
      <div class="legend">${TYPES[o.type].stages.map((n, i) => `<span class="s${i}"><i></i>${n} ${o.small?.[i] ? '<5' : cnt(o.dist[i])}</span>`).join('')}</div>
      ${j ? `<div class="mystage-label">Your stage</div>${stepper(o)}${outcomeRow(o)}` : `<div class="row" style="margin-top:20px"><label class="sub" for="joinStage">I'm at</label>
        <select id="joinStage" class="sel">${TYPES[o.type].stages.map((n, i) => `<option value="${i}" ${track && trackerToStage(track.status) === i ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <button type="button" class="btn btn-primary btn-sm" data-action="join" data-id="${o.id}">Join cohort</button></div>`}
      <div class="room-foot">${track ? `<a class="link-btn" href="#/tracker/app/${track.id}">${I.tracker}Open in tracker</a>` : `<button type="button" class="link-btn" data-action="c-track" data-id="${o.id}">${I.plus}Add to tracker</button>`}
        <a class="link-btn" href="#/hub/submit?cohort=${o.id}">${I.hub}Submit to Hub</a>${items.length && hubStripHidden() ? `<button type="button" class="link-btn" data-action="hub-strip-show">Show Hub picks</button>` : ''}${j ? `<button type="button" class="link-btn" data-action="leave" data-id="${o.id}">Leave cohort</button>` : ''}</div></section>
        ${items.length && !hubStripHidden() ? `<section class="card hub-strip"><div class="panel-head"><h4>From the Applications Hub</h4><span class="hub-strip-act"><a class="hub-link" href="#/hub">See all</a><button type="button" class="link-btn" data-action="hub-strip-hide" aria-label="Hide Applications Hub picks">Hide</button></span></div>${items.map(hubItemHTML).join('')}</section>` : ''}
    ${CONFIG.features.stories ? storyRail(storiesFor(o), 'Stories from people who got it') : ''}
    ${j ? composeTrigger(o.id) : ''}
    <div class="toolbar"><button type="button" class="chip ${st === 'all' ? 'on' : ''}" data-action="room-stage" data-s="all">All</button>${TYPES[o.type].stages.map((n, i) => `<button type="button" class="chip ${st === String(i) ? 'on' : ''}" data-action="room-stage" data-s="${i}">${n}</button>`).join('')}</div>` +
      (list.length ? listWrap(list) : emptyBox('sprout', `No posts ${st === 'all' ? 'yet' : 'from this stage yet'}.${j ? '' : ' Join to post.'}`));
    initStoryMotion(m);
  } else if (r.v === 'journey') {
    const ids = joinedIds().sort((a, b) => opp(a).deadline - opp(b).deadline);
    m.innerHTML = cohortsTabs(r) + `<div class="page-head"><div class="grow"><h1 class="page-title">My journey</h1><p class="page-sub">Update your stage as you move. Your feed and rooms adapt to it.</p></div></div>` +
      (ids.length ? ids.map(id => { const o = opp(id), j = S.journey[id]; return `<section class="card jcard"><div class="row" style="flex-wrap:nowrap;align-items:flex-start"><div style="flex:1;min-width:0"><div class="type">${TYPES[o.type].label} · ${esc(o.cycle)}</div>
        <a class="dl-big" href="#/cohorts/c/${o.id}">${esc(o.name)}</a><div class="sub">${esc(o.org)}</div></div>${countdown(o)}</div><div style="margin-top:16px">${stepper(o)}</div>${outcomeRow(o)}
        <div class="room-foot"><label class="toggle"><input type="checkbox" data-change="c-sync" data-id="${o.id}" ${j.sync ? 'checked' : ''}> Follow my tracker status</label></div></section>`; }).join('') +
        `<div style="text-align:center;margin-top:16px"><a class="btn btn-ghost" href="#/cohorts/discover">${I.plus}Add an opportunity</a></div>`
        : emptyBox('route', `You haven't joined any cohorts yet.<div style="margin-top:12px"><a class="btn btn-primary btn-sm" href="#/cohorts/discover">Discover cohorts</a></div>`));
  } else if (r.v === 'post') {
    const p = post(r.id);
    if (!p && !CONFIG.demo && !cohortCloud.missing[r.id]) { m.innerHTML = cohortsTabs(r) + pageLoader('Loading post…'); return; }
    if (!p || !visiblePost(p)) { m.innerHTML = emptyBox('ghost', `This post was removed or doesn't exist.<br><br><a href="#/cohorts">Back to feed</a>`); return; }
    const o = opp(p.cohort), ms = myStage(o.id);
    const typing = UI.typing && UI.typing.postId === p.id ? `<div class="typing">${avatar(UI.typing.alias, 'sm')}<b>${esc(UI.typing.alias)}</b> is replying <span class="dots"><span></span><span></span><span></span></span></div>` : '';
    m.innerHTML = cohortsTabs(r) + `<button type="button" class="back" data-action="back">${I.back}Back</button>` + postHTML(p, true) +
      `<form class="card c-compose" data-form="comment"><div style="display:flex;gap:10px">${avatar(S.me.alias, 'sm')}<textarea id="cBox" placeholder="Reply as ${esc(S.me.alias)}${ms !== null ? ' · ' + stageName(o, ms) : ''}" maxlength="2000" rows="2" aria-label="Comment"></textarea></div>
        <div class="row-end"><span class="hint hide-xs">Ctrl or Cmd + Enter to send</span><button class="btn btn-primary btn-sm" type="submit">Comment</button></div></form>` +
      (ms === null ? `<div class="card c-compose row"><span class="sub" style="flex:1">You can reply without joining. Join <b>${esc(o.name)}</b> too if you are applying, so people see your stage.</span><button type="button" class="btn btn-ghost btn-sm" data-action="join" data-id="${o.id}">Join cohort</button></div>` : '') +
      `<div class="card comments"><div class="c-head"><h3>${countC(p.comments)} comments</h3><div>${[['best', 'Most helpful'], ['new', 'New']].map(([k, l]) => `<button type="button" class="chip ${S.cSort === k ? 'on' : ''}" data-action="csort" data-s="${k}">${l}</button>`).join('')}</div></div>
        ${p.comments.length ? sortC(p.comments).map(c => commentHTML(p, c)).join('') : `<div class="empty" style="padding:24px">No replies yet.</div>`}${typing}</div>`;
    if (UI.replyTo) $('[data-form="reply"] textarea')?.focus();
    if (UI.fresh) { document.getElementById('c-' + UI.fresh)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); UI.fresh = null; }
  } else if (r.v === 'notifications') {
    m.innerHTML = cohortsTabs(r) + `<div class="page-head"><div class="grow"><h1 class="page-title">Notifications</h1></div></div><div class="card" style="overflow:hidden">${S.notifs.length ? S.notifs.slice().reverse().map(n =>
      `<div class="notif ${n.read ? '' : 'unread'}" data-nav="${n.postId ? '#/cohorts/post/' + n.postId : n.conv ? '#/messages/' + n.conv : n.hub ? '#/hub/mine' : '#/cohorts/c/' + n.opp}">${avatar(n.alias, 'sm')}<div><div><b>${esc(n.alias)}</b> ${esc(n.text)} · <span class="faint">${ago(n.at)}</span></div><div class="q">${esc(n.preview)}</div></div></div>`).join('')
      : `<div class="empty"><div class="e">${I.bell}</div>Replies, reactions and cohort updates show up here.</div>`}</div>`;
    if (!CONFIG.demo) { notifCloud.load(); if (S.notifs.some(n => !n.read)) setTimeout(() => notifCloud.markRead(), 1200); }
    else if (S.notifs.some(n => !n.read)) setTimeout(() => { api.markNotifsRead(); renderShell(route()); }, 1200);
  } else if (r.v === 'saved') {
    m.innerHTML = cohortsTabs(r) + `<div class="page-head"><div class="grow"><h1 class="page-title">Saved</h1></div></div>` + feed(S.posts.filter(p => p.saved), { empty: 'Save posts from their menu to find them here.', allowAhead: false });
  } else if (r.v === 'me') {
    const mine = S.posts.filter(p => p.alias === '@me'); let helped = mine.reduce((n, p) => n + p.reactions.helped, 0), cm = 0;
    const walk = l => l.forEach(c => { if (c.alias === '@me') { cm++; helped += c.helped; } walk(c.replies || []); }); S.posts.forEach(p => walk(p.comments));
    const pref = S.me.dmPref || 'cohorts';
        m.innerHTML = cohortsTabs(r) + `<section class="panel" style="text-align:center;padding:32px 24px"><button type="button" class="me-av" data-action="photo-pick" aria-label="${S.myPhoto ? 'Change' : 'Add'} profile photo" id="meAv">${avatar(S.me.alias, 'lg')}<span class="me-av-cam">${I.upload}</span></button>
      <div class="alias-big" id="meAlias">${esc(S.me.alias)}</div><div class="sub">On Cohorts since ${new Date(S.me.joined).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</div>${photoButtons()}
      <div class="stat"><div><b>${kfmt(helped)}</b><span>People helped</span></div><div><b>${joinedIds().length}</b><span>Cohorts</span></div><div><b>${mine.length}</b><span>Posts</span></div><div><b>${cm}</b><span>Replies</span></div><div><b>${joinedIds().filter(iAmProven).length}</b><span>Proven</span></div></div>
            <button type="button" class="btn btn-ghost dice-btn" data-action="alias-open">${diceHTML(20)}<span>Change pseudonym</span></button>
      ${nextAliasChange() > now() ? `<p class="help">Next change available ${fmtDate(nextAliasChange())}</p>` : ''}${aliasHistoryHTML(S.me.history)}</section>
    <section class="panel"><h4>Messages and privacy</h4>
      <div class="set-row"><div><div class="lb">Who can message ${esc(S.me.alias)}</div><div class="ds">People outside your cohorts send a request you can accept or decline.</div></div>
        <div class="seg" role="group" aria-label="Who can message you">${[['everyone', 'Everyone'], ['cohorts', 'My cohorts'], ['none', 'No one']].map(([k, l]) => `<button type="button" class="${pref === k ? 'on' : ''}" data-action="dm-pref" data-v="${k}" aria-pressed="${pref === k}">${l}</button>`).join('')}</div></div>
      <div class="set-row"><div><div class="lb">Remind me before sharing contact details</div><div class="ds">A quick check the first time you send an email, number or social link in a chat. Sharing is always allowed.</div></div><button type="button" class="switch" role="switch" aria-checked="${S.dm.shareReminder !== false}" aria-label="Contact sharing reminder" data-action="dm-share-remind"></button></div>
      <div class="set-row"><div><div class="lb">Read receipts</div><div class="ds">If off, you won't see when others read your messages either.</div></div><button type="button" class="switch" role="switch" aria-checked="${S.dm.receipts}" aria-label="Read receipts" data-action="dm-receipts"></button></div>
      <div class="set-row" style="display:block"><div class="lb">Blocked pseudonyms</div>${S.dm.blocked.length ? `<div style="margin-top:8px">${S.dm.blocked.map(a => `<div class="pp-c"><span class="nm">${avatar(a, 'sm')}<b>${esc(a)}</b></span><button type="button" class="btn btn-ghost btn-sm" data-action="unblock" data-alias="${esc(a)}">Unblock</button></div>`).join('')}</div>` : '<div class="ds" style="margin-top:4px">No one blocked.</div>'}</div>
      <p class="note" style="margin-top:8px">${I.lock}<span>Messages start pseudonym to pseudonym. You decide if and when to swap contact details. Anonymous posts can never be messaged.</span></p></section>
    <h3 class="section-title">Your posts</h3>` + (mine.length ? listWrap(mine) : emptyBox('clip', `You haven't posted yet.`));
  }
}

/* =====================================================================
   DIRECT MESSAGES — views
   ===================================================================== */
const MSG_RX = [['heart', 'Love'], ['thumb', 'Agree'], ['bulb', 'Helpful'], ['hands', 'Same']];
const ctxLine = c => { const o = c.context && opp(c.context); if (!o) return 'Pseudonymous chat';
  const st = api.getPublicProfile(c.peer).cohorts[o.id]; return `${st != null ? stagePill(o, st) + '<span class="dot">·</span>' : ''}<span style="overflow:hidden;text-overflow:ellipsis">${esc(o.name)}</span>`; };
const preview = c => { if (UI.dmTyping[c.id]) return '<span class="typing-txt">typing</span>';
  const l = dm.last(c); if (!l) return c.status === 'request_out' ? 'Say hello' : 'No messages yet';
  return esc((l.from === '@me' ? 'You: ' : '') + (l.deleted ? 'Message unsent' : l.shared ? 'Shared a post' : l.body.replace(/\*\*/g, ''))); };
function rowsHTML() {
  const r = route(), q = UI.dmQ.toLowerCase();
  let L = dm.visible().filter(c => UI.dmTab === 'requests' ? c.status === 'request_in' : c.status !== 'request_in');
  if (q) L = L.filter(c => c.peer.toLowerCase().includes(q));
  L.sort((a, b) => (dm.last(b)?.at || 0) - (dm.last(a)?.at || 0));
  if (!L.length) return `<div class="empty" style="padding:30px 14px">${q ? 'No matches.' : UI.dmTab === 'requests' ? 'No message requests.' : `No conversations yet.<div style="margin-top:12px"><button type="button" class="btn btn-primary btn-sm" data-action="dm-new">${I.msgPlus}New message</button></div>`}</div>`;
  return L.map(c => { const u = dm.unread(c), l = dm.last(c);
    return `<button type="button" class="dl-row ${r.id === c.id ? 'on' : ''} ${u ? 'unread' : ''}" data-nav="#/messages/${c.id}">
      <span class="av-wrap">${avatar(c.peer, 'md')}${CONFIG.demo && hue(c.peer) % 3 !== 0 ? '<span class="on-dot" title="Active recently"></span>' : ''}</span>
      <span class="grow"><span class="r1"><b>${esc(c.peer)}</b>${c.muted ? I.bellOff : ''}${c.status === 'request_out' ? '<span class="ptag req">Request sent</span>' : ''}<span class="t">${l ? ago(l.at) : ''}</span></span>
      <span class="r2"><span class="pv">${preview(c)}</span>${u && c.status !== 'request_in' ? '<span class="ub"></span>' : ''}</span></span></button>`; }).join('');
}
function dmListHTML() {
  const reqs = dm.visible().filter(c => c.status === 'request_in').length;
  return `<div class="dl-head"><h2>Messages</h2><button type="button" class="icon-btn" data-action="dm-new" aria-label="New message">${I.msgPlus}</button></div>
    <div class="seg dl-tabs" role="tablist"><button type="button" role="tab" class="${UI.dmTab === 'chats' ? 'on' : ''}" data-action="dm-tab" data-t="chats" aria-selected="${UI.dmTab === 'chats'}">Chats</button>
      <button type="button" role="tab" class="${UI.dmTab === 'requests' ? 'on' : ''}" data-action="dm-tab" data-t="requests" aria-selected="${UI.dmTab === 'requests'}">Requests${reqs ? ` <span class="cnt">${reqs}</span>` : ''}</button></div>
    <label class="dl-search">${I.search}<input id="dmQ" data-input="dm-q" type="search" placeholder="Search pseudonyms" value="${esc(UI.dmQ)}" autocomplete="off" aria-label="Search conversations"></label>
    <div class="dl-rows" id="dmRows">${rowsHTML()}</div>`;
}
function msgsHTML(c) {
  const lastMine = [...c.messages].reverse().find(m => m.from === '@me' && !m.deleted), P = api.getPublicProfile(c.peer), sh = dm.shared(c.peer);
  let out = `<div class="dt-intro">${avatar(c.peer, 'lg')}<div class="alias-big">${esc(c.peer)}</div>
    <div class="sub">${sh.length ? `You're both in ${esc(opp(sh[0]).name)}${sh.length > 1 ? ` and ${sh.length - 1} more` : ''}` : 'You don\'t share a cohort yet'}${P.proven ? ' · Proven' : ''}</div>
    <div class="note">${I.shield}<span>You choose when to share contact details. Never pay anyone for a "guaranteed" place.</span></div></div>`;
  let lastDay = '', prev = null;
  c.messages.forEach((m, i) => {
    const day = dayLabel(m.at); if (day !== lastDay) { out += `<div class="day">${day}</div>`; lastDay = day; prev = null; }
    const next = c.messages[i + 1], cs = !prev || prev.from !== m.from || m.at - prev.at > 5 * MIN;
    const ce = !next || next.from !== m.from || next.at - m.at > 5 * MIN || dayLabel(next.at) !== day;
    const mine = m.from === '@me', sel = UI.dmSel === m.id, q = m.replyTo && c.messages.find(x => x.id === m.replyTo);
    const rx = Object.entries(m.reactions || {}).filter(([, v]) => v.length);
    const canEdit = mine && !m.deleted && !m.shared && now() - m.at < CONFIG.dm.editWindowMin * MIN;
    const bar = sel && !m.deleted ? `<div class="mbar glass" role="toolbar" aria-label="Message actions">${MSG_RX.map(([k, l]) => `<button type="button" class="${(m.reactions[k] || []).includes('@me') ? 'on' : ''}" data-action="dm-react" data-id="${m.id}" data-k="${k}" aria-label="${l}" title="${l}">${I[k]}</button>`).join('')}
      <span class="vsep"></span><button type="button" data-action="dm-reply" data-id="${m.id}" aria-label="Reply" title="Reply">${I.reply}</button>
      ${m.body ? `<button type="button" data-action="dm-copy" data-id="${m.id}" aria-label="Copy" title="Copy">${I.copy}</button>` : ''}
      ${canEdit ? `<button type="button" data-action="dm-edit" data-id="${m.id}" aria-label="Edit" title="Edit">${I.edit}</button>` : ''}
      ${mine ? `<button type="button" data-action="dm-unsend" data-id="${m.id}" aria-label="Unsend" title="Unsend">${I.undo}</button>` : `<button type="button" data-action="dm-report-msg" data-id="${m.id}" aria-label="Report" title="Report">${I.flag}</button>`}</div>` : '';
    const sp = m.shared && post(m.shared);
    out += `<div class="msg ${mine ? 'me' : 'them'} ${cs ? 'cs' : ''} ${ce ? 'ce' : ''} ${sel ? 'picked' : ''} ${UI.dmFresh === m.id ? 'fresh' : ''}" id="m-${m.id}">
      ${mine ? '' : ce ? avatar(c.peer, 'sm') : '<span class="av-sp"></span>'}<div class="bub-wrap">${bar}
        <div class="bub ${m.deleted ? 'deleted' : ''}" role="button" tabindex="0" data-action="dm-sel" data-id="${m.id}" aria-label="${mine ? 'Your message' : esc(c.peer) + ' message'}. Activate for options. Double tap to love.">
          ${m.deleted ? (mine ? 'You unsent a message' : 'Message unsent') : `${q ? `<span class="quote"><b>${q.from === '@me' ? 'You' : esc(c.peer)}</b>${esc(q.deleted ? 'Message unsent' : q.shared ? 'Shared post' : q.body)}</span>` : ''}
          ${m.shared ? (sp ? `<span class="shared" data-open="${sp.id}"><span class="k">${esc(opp(sp.cohort).name)}</span><span class="st2" style="display:block">${esc(sp.title)}</span><span class="sub">${esc(sp.anon ? 'Anonymous' : nameOf(sp))} · ${kfmt(sp.reactions.helped)} helped</span></span>` : '<span class="shared"><span class="sub">This post is no longer available</span></span>') : ''}
          ${fmt(m.body)}${m.edited ? '<span class="ed">edited</span>' : ''}<span class="mt">${clock(m.at)}</span>`}</div>
        ${!mine && !m.deleted && SCAM_RX.test(m.body) ? `<div class="warn-msg">${I.alert}<span>This looks like a scam. ScholarsGram never charges for admissions or scholarships. Don't share contact details or pay anyone.</span></div>` : ''}
        ${rx.length ? `<div class="rx">${rx.map(([k, v]) => `<button type="button" class="${v.includes('@me') ? 'mine' : ''}" data-action="dm-react" data-id="${m.id}" data-k="${k}" aria-label="${v.length} reaction">${I[k]}${v.length > 1 ? v.length : ''}</button>`).join('')}</div>` : ''}
        ${mine && lastMine && m.id === lastMine.id && c.status !== 'request_out' ? `<div class="rcpt">${m.status === 'sent' ? I.check + 'Sent' : m.status === 'seen' && S.dm.receipts ? I.checks + 'Seen' : I.checks + 'Delivered'}</div>` : ''}</div></div>`;
    prev = m;
  });
  if (UI.dmTyping[c.id]) out += `<div class="msg them cs ce fresh">${avatar(c.peer, 'sm')}<div class="bub-wrap"><div class="bub typing-bub" aria-label="${esc(c.peer)} is typing"><span class="dots"><span></span><span></span><span></span></span></div></div></div>`;
  return out;
}
const ctxChipHTML = c => {
  if (UI.dmEdit) return `<div class="ctx-chip">${I.edit}<span class="grow">Editing message</span><button type="button" data-action="dm-cancel-ctx" aria-label="Cancel edit">${I.x}</button></div>`;
  if (UI.dmReply) { const m = c.messages.find(x => x.id === UI.dmReply); if (!m) return '';
    return `<div class="ctx-chip">${I.reply}<span class="grow">Replying to <b>${m.from === '@me' ? 'yourself' : esc(c.peer)}</b>: ${esc(m.shared ? 'Shared post' : m.body)}</span><button type="button" data-action="dm-cancel-ctx" aria-label="Cancel reply">${I.x}</button></div>`; }
  return '';
};
const dmMenuHTML = c => `<div class="dd glass" role="menu"><button type="button" data-action="profile" data-alias="${esc(c.peer)}">${I.user}View profile</button>
  ${c.status === 'active' ? `<button type="button" data-action="dm-mute">${c.muted ? I.bell + 'Unmute' : I.bellOff + 'Mute'}</button>` : ''}
  <button type="button" data-action="dm-report">${I.flag}Report</button><button type="button" class="danger" data-action="dm-block">${I.block}Block ${esc(c.peer)}</button><hr>
  <button type="button" class="danger" data-action="dm-delete">${I.trash}Delete conversation</button></div>`;
function threadHTML(c) {
  const mineCount = c.messages.filter(m => m.from === '@me').length; let bottom;
  if (c.status === 'request_in') {
    const scam = c.messages.some(m => SCAM_RX.test(m.body));
    bottom = `<div class="dt-banner"><div><b>${esc(c.peer)}</b> wants to message you.<div class="sub">They won't know you've seen this unless you accept.${scam ? ' <b style="color:var(--rose)">This request has signs of a scam.</b>' : ''}</div></div>
      <div class="acts"><button type="button" class="btn btn-primary" data-action="dm-accept">Accept</button><button type="button" class="btn btn-ghost" data-action="dm-decline">Decline</button><button type="button" class="btn btn-danger" data-action="dm-block">${I.block}Block</button></div></div>`;
  } else if (c.status === 'request_out' && mineCount >= CONFIG.dm.requestMessages) {
    bottom = `<div class="dt-banner"><div>Request sent to <b>${esc(c.peer)}</b>.<div class="sub">You can send more once they accept. You don't share a cohort, so this went to their requests.</div></div></div>`;
  } else {
    const draft = UI.dmEdit ? (c.messages.find(m => m.id === UI.dmEdit)?.body || '') : UI.drafts[c.id] || '';
    bottom = `<form class="dt-compose" data-form="dm" autocomplete="off"><div id="dmCtx">${ctxChipHTML(c)}</div><div id="dmWarn"></div>
      ${c.status === 'request_out' ? `<div class="sub" style="margin:0 4px 6px">You don't share a cohort. Your first message goes to their requests.</div>` : ''}
      <div class="dc-row"><div class="dc-box"><textarea id="dmBox" rows="1" maxlength="${CONFIG.dm.maxLen}" placeholder="Message ${esc(c.peer)}" aria-label="Message">${esc(draft)}</textarea><span class="dc-len" id="dmLen"></span></div>
      <button class="send-btn" type="submit" id="dmSend" aria-label="${UI.dmEdit ? 'Save edit' : 'Send'}" ${draft.trim() ? '' : 'disabled'}>${UI.dmEdit ? I.check : I.send}</button></div></form>`;
  }
  return `<header class="dt-head"><button type="button" class="icon-btn dt-back" data-nav="#/messages" aria-label="Back to conversations">${I.back}</button>
      <button type="button" class="dt-peer" data-action="profile" data-alias="${esc(c.peer)}">${avatar(c.peer)}<span class="nm"><b>${esc(c.peer)}</b><span class="dt-sub" id="dtSub">${UI.dmTyping[c.id] ? '<span class="typing-txt">typing</span>' : ctxLine(c)}</span></span></button>
      <div class="more-menu"><button type="button" class="icon-btn" data-action="dm-menu" aria-label="Conversation options">${I.dots}</button>${UI.dmMenu ? dmMenuHTML(c) : ''}</div></header>
    <div class="dt-msgs" id="dmMsgs" role="log" aria-live="polite">${msgsHTML(c)}</div>${bottom}`;
}
function renderDM(r) {
  const c = r.id && dm.conv(r.id);
  if (!CONFIG.demo && !dmCloud.loaded) {
    $('#main').innerHTML = dmCloud.failed ? errorBox('Messages could not load. Check your connection and try again.', 'retry-dm') : pageLoader('Loading messages…');
    return;
  }
  if (r.id && (!c || S.dm.blocked.includes(c.peer))) { nav('#/messages'); return; }
  if (c && c.status === 'request_in') UI.dmTab = 'requests';
  $('#main').innerHTML = `<div class="dm ${c ? 'has-thread' : ''}"><section class="dm-list" aria-label="Conversations">${dmListHTML()}</section>
    <section class="dm-thread" aria-label="Conversation">${c ? threadHTML(c) : `<div class="dt-empty"><div><div class="e">${I.msg}</div><h3>Your messages</h3><p style="margin:0 0 14px">Talk one to one with people in your cohorts, under your pseudonym.</p><button type="button" class="btn btn-primary" data-action="dm-new">${I.msgPlus}New message</button></div></div>`}</section></div>`;
  if (c) {
    if (c.status !== 'request_in' && dm.unread(c)) { dm.markRead(c.id); renderShell(route()); }
    const box = $('#dmMsgs'); box.scrollTop = box.scrollHeight;
    const ta = $('#dmBox'); if (ta) { grow(ta); if (finePointer) ta.focus(); }
  }
  UI.dmFresh = null;
}
const grow = ta => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px';
  const l = $('#dmLen'); if (l) l.textContent = ta.value.length > CONFIG.dm.maxLen - 300 ? (CONFIG.dm.maxLen - ta.value.length) : '';
  const s = $('#dmSend'); if (s) s.disabled = !ta.value.trim(); };
function dmRefresh() {
  const r = route(); if (r.v !== 'messages') { renderShell(r); return; }
  const rows = $('#dmRows'); if (rows) { rows.classList.add('still'); rows.innerHTML = rowsHTML(); }
  const c = r.id && dm.conv(r.id), box = $('#dmMsgs');
  if (c && box) {
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    box.classList.add('still'); box.innerHTML = msgsHTML(c); box.classList.remove('still');
    $$('.msg.fresh', box).forEach(x => x.style.animation = '');
    if (atBottom) box.scrollTop = box.scrollHeight;
    const sub = $('#dtSub'); if (sub) sub.innerHTML = UI.dmTyping[c.id] ? '<span class="typing-txt">typing</span>' : ctxLine(c);
    const ctx = $('#dmCtx'); if (ctx) ctx.innerHTML = ctxChipHTML(c);
    if (c.status !== 'request_in' && dm.unread(c)) dm.markRead(c.id);
  }
  UI.dmFresh = null; renderShell(r);
}
function openConv(alias) {
  const chk = dm.canStart(alias), ex = dm.byPeer(alias);
  if (!ex && !chk.ok) { toast(`${alias}: ${chk.why.toLowerCase()}`, 'lock'); return; }
  const c = ex || dm.start(alias); closeModal(); UI.dmTab = c.status === 'request_in' ? 'requests' : 'chats'; nav('#/messages/' + c.id);
}

/* ---------- modals ---------- */
let reportCtx = null;
function reportModal(ctx) {
  reportCtx = ctx;
  const reasons = ctx.kind === 'post' ? ['Harassment or hate', 'Spam or scam', 'Reveals someone\'s identity', 'Misleading information', 'Something else'] : ['Harassment', 'Scam or asking for money', 'Trying to find out who I am', 'Spam', 'Something else'];
  modal(`<form class="modal" data-form="report" role="dialog" aria-modal="true" aria-label="Report" style="max-width:460px"><div class="m-head"><h3>Report ${esc(ctx.label)}</h3>${xBtn}</div>
    <div class="m-body"><div class="radio-list">${reasons.map((r, i) => `<label><input type="radio" name="why" value="${esc(r)}" ${i === 0 ? 'checked' : ''}>${esc(r)}</label>`).join('')}</div>
      ${ctx.alias ? `<label class="toggle" style="margin-top:12px"><input type="checkbox" id="rpBlock" ${ctx.kind !== 'post' ? 'checked' : ''}> Also block ${esc(ctx.alias)}</label>` : ''}
      <p class="note" style="margin-top:12px">${I.shield}<span>${ctx.kind === 'post' ? 'Moderators see the post, not who reported it.' : 'Only the reported messages are shared with moderators.'}</span></p></div>
    <div class="m-foot" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button type="submit" class="btn btn-danger">Send report</button></div></form>`);
}
FORMS.report = f => {
  const why = f.querySelector('input[name="why"]:checked')?.value, blk = $('#rpBlock')?.checked, ctx = reportCtx;
  if (ctx.kind === 'post') api.report(ctx.id, why); else dm.report(ctx, why);
  closeModal(); toast('Report sent. Thanks for keeping Cohorts safe.', 'shield');
  if (blk && ctx.alias) { dm.block(ctx.alias); if (route().v === 'messages') nav('#/messages'); else render(); }
};
function profileSheet(alias) {
  const P = api.getPublicProfile(alias), common = Object.keys(P.cohorts).filter(id => opp(id)), ex = dm.byPeer(alias), chk = dm.canStart(alias);
  const label = ex ? 'Open conversation' : !chk.ok ? chk.why : chk.request ? 'Send message request' : 'Message';
  modal(`<div class="modal narrow" role="dialog" aria-modal="true" aria-label="${esc(alias)}"><div class="m-head"><h3>Cohorts profile</h3>${xBtn}</div>
    <div class="m-body" style="text-align:center"><div style="display:flex;justify-content:center">${avatar(alias, 'lg')}</div><div class="alias-big">${esc(alias)}</div>
            ${P.proven ? `<div><span class="proven">${I.check}Proven in a cohort</span></div>` : ''}${aliasHistoryHTML(S.aliasHistory?.[alias])}
      <div class="stat"><div><b>${kfmt(P.helped)}</b><span>People helped</span></div><div><b>${common.length}</b><span>Cohorts active</span></div></div>
      ${common.length ? `<div style="text-align:left">${common.map(id => { const o = opp(id); return `<div class="pp-c"><span class="nm">${tIcon(o.type)}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(o.name)}</span></span>${stagePill(o, P.cohorts[id])}</div>`; }).join('')}</div>` : ''}</div>
    <div class="m-foot" style="flex-direction:column;align-items:stretch"><button type="button" class="btn btn-primary" data-action="dm-open" data-alias="${esc(alias)}" ${ex || chk.ok ? '' : 'disabled'}>${I.msg}${label}</button>
      <p class="note" style="margin:0">${I.lock}<span>${!ex && chk.ok && chk.request ? 'You don\'t share a cohort, so your message goes to their requests.' : 'Messages are pseudonym to pseudonym.'}</span></p></div></div>`);
}
const candidates = () => {
  const set = new Set(), add = a => { if (a && a !== '@me' && a !== 'Anonymous' && !S.dm.blocked.includes(a)) set.add(a); };
  const walk = l => l.forEach(c => { add(c.alias); walk(c.replies || []); });
  S.posts.forEach(p => { if (!p.anon) add(p.alias); walk(p.comments); }); S.dm.convs.forEach(c => add(c.peer)); Object.keys(dmCloud?.found || {}).forEach(add);
  return [...set].map(a => ({ a, chk: dm.canStart(a), sh: dm.shared(a), ex: dm.byPeer(a) })).sort((x, y) => !!y.ex - !!x.ex || y.sh.length - x.sh.length || x.a.localeCompare(y.a));
};
// SG-008: lightweight @pseudonym picker for Cohorts posts and replies.
// Only already-visible pseudonyms are suggested; no directory or private data exposed.
const mentionNames = () => [...new Set([S.me?.alias, ...candidates().map(c => c.a)].filter(Boolean))];
const mentionTextHTML = body => {
  const known = new Map(mentionNames().map(n => [n.toLowerCase(), n]));
  return String(body || '').split(/(@[A-Za-z0-9_.]{3,24})/g).map(part => {
    if (part[0] !== '@') return fmt(part);
    const alias = known.get(part.slice(1).toLowerCase());
    return alias ? `<button type="button" class="alias alias-btn mention-link" data-action="profile" data-alias="${esc(alias)}">${esc(part)}</button>` : fmt(part);
  }).join('');
};
const mentionMatch = ta => {
  const caret = ta.selectionStart, prefix = ta.value.slice(0, caret);
  const match = /(?:^|\s)@([A-Za-z0-9_.]{0,24})$/.exec(prefix);
  return match ? { query: match[1], start: caret - match[1].length - 1, end: caret } : null;
};
let mentionTarget = null;
function closeMentionPicker() { document.querySelector('#cohortMentionPicker')?.remove(); mentionTarget = null; }
function updateMentionPicker(ta) {
  const form = ta.closest('form[data-form="post"],form[data-form="comment"],form[data-form="reply"]');
  const match = form && mentionMatch(ta);
  closeMentionPicker();
  if (!match) return;
  const names = mentionNames().filter(n => n.toLowerCase().startsWith(match.query.toLowerCase())).slice(0, 6);
  if (!names.length) return;
  mentionTarget = { ta, ...match };
  const picker = document.createElement('div'); picker.id = 'cohortMentionPicker';
  picker.setAttribute('role', 'listbox'); picker.setAttribute('aria-label', 'Mention a member');
  picker.style.cssText = 'position:fixed;z-index:10000;max-height:220px;overflow:auto;min-width:210px;max-width:calc(100vw - 24px);padding:6px;border-radius:12px;background:var(--surface,#fff);box-shadow:0 8px 30px #0003;border:1px solid var(--line,#ddd)';
  const rect = ta.getBoundingClientRect();
  picker.style.left = Math.max(12, Math.min(rect.left, innerWidth - 230)) + 'px';
  picker.style.top = (rect.bottom + 220 < innerHeight ? rect.bottom + 4 : Math.max(12, rect.top - 225)) + 'px';
  picker.innerHTML = names.map(n => `<button type="button" role="option" data-mention-name="${esc(n)}" style="display:block;width:100%;text-align:left;padding:9px;border:0;background:transparent;cursor:pointer">@${esc(n)}</button>`).join('');
  document.body.append(picker);
}
document.addEventListener('input', e => { if (e.target.matches?.('form[data-form="post"] textarea,form[data-form="comment"] textarea,form[data-form="reply"] textarea')) updateMentionPicker(e.target); });
document.addEventListener('keydown', e => {
  if (!mentionTarget || e.target !== mentionTarget.ta || !document.querySelector('#cohortMentionPicker')) return;
  if (e.key === 'Escape') {
    // Dismiss suggestions first; do not let the modal's Escape handler close the draft.
    e.preventDefault(); e.stopImmediatePropagation();
    closeMentionPicker();
  } else if (e.key === 'Enter') {
    e.preventDefault(); e.stopImmediatePropagation();
    document.querySelector('#cohortMentionPicker [data-mention-name]')?.click();
  }
}, true);
document.addEventListener('click', e => {
  const option = e.target.closest?.('[data-mention-name]');
  if (option && mentionTarget) {
    e.preventDefault(); e.stopImmediatePropagation();
    const { ta, start, end } = mentionTarget, name = option.dataset.mentionName;
    ta.setRangeText('@' + name + ' ', start, end, 'end');
    closeMentionPicker(); ta.focus(); ta.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (!e.target.closest?.('#cohortMentionPicker')) closeMentionPicker();
}, true);
const candHTML = (q, act = 'dm-start') => {
  const L = candidates().filter(c => !q || c.a.toLowerCase().includes(q.toLowerCase())).slice(0, 40);
  if (!L.length) return `<div class="sub" style="padding:16px;text-align:center">No pseudonyms match.</div>`;
  return L.map(({ a, chk, sh, ex }) => { const P = api.getPublicProfile(a), o = sh[0] && opp(sh[0]);
    const tag = ex ? '<span class="ptag">Chat open</span>' : !chk.ok ? `<span class="ptag">${esc(chk.why)}</span>` : chk.request ? '<span class="ptag req">Request</span>' : '<span class="ptag">Your cohort</span>';
    return `<button type="button" class="pick" data-action="${act}" data-alias="${esc(a)}" ${ex || chk.ok ? '' : 'disabled'}>${avatar(a, 'md')}<span class="grow"><span class="t" style="display:block">${esc(a)}</span><span class="o" style="display:block">${o ? esc(o.name) + ' · ' + stageName(o, P.cohorts[o.id]) : 'No shared cohort'}</span></span>${tag}</button>`; }).join('');
};
function newMessageModal() {
  modal(`<div class="modal" role="dialog" aria-modal="true" aria-label="New message" style="max-width:480px"><div class="m-head"><h3>New message</h3>${xBtn}</div>
    <div class="m-body"><label class="dl-search" style="margin:0">${I.search}<input id="nmQ" data-input="nm-q" type="search" placeholder="Search pseudonyms" autocomplete="off" aria-label="Search pseudonyms"></label>
      <div class="mini-label" style="margin-top:12px">People from your cohorts and conversations</div><div class="pick-list" id="nmList">${candHTML('')}</div>
      <p class="note" style="margin-top:12px">${I.shield}<span>People in your cohorts can chat straight away. Anyone else gets a request.</span></p></div></div>`);
  if (finePointer) $('#nmQ').focus();
}
let sharePost = null, nmTimer = 0;
function shareModal(postId) {
  sharePost = postId; const p = post(postId); if (!p) return;
  const convs = dm.visible().filter(c => c.status === 'active').sort((a, b) => (dm.last(b)?.at || 0) - (dm.last(a)?.at || 0));
  modal(`<div class="modal" role="dialog" aria-modal="true" aria-label="Send in a message" style="max-width:460px"><div class="m-head"><h3>Send in a message</h3>${xBtn}</div>
    <div class="m-body"><div class="shared" style="margin:0 0 12px"><span class="k">${esc(opp(p.cohort).name)}</span><span class="st2" style="display:block">${esc(p.title)}</span></div>
      ${convs.length ? `<div class="mini-label">Recent chats</div><div class="pick-list">${convs.map(c => `<button type="button" class="pick" data-action="share-pick" data-alias="${esc(c.peer)}">${avatar(c.peer, 'md')}<span class="grow"><span class="t" style="display:block">${esc(c.peer)}</span></span>${I.send}</button>`).join('')}</div>` : ''}
      <div class="mini-label" style="margin-top:12px">Someone else</div><label class="dl-search" style="margin:0 0 6px">${I.search}<input data-input="sh-q" type="search" placeholder="Search pseudonyms" aria-label="Search pseudonyms"></label>
      <div class="pick-list" id="shList">${candHTML('', 'share-pick')}</div></div>
    <div class="m-foot"><button type="button" class="btn btn-ghost" data-action="share" data-id="${p.id}">${I.link}Copy link instead</button></div></div>`);
}
function onboarding() {
    const aliasSession = newAliasSession();
    let alias = genAlias(aliasSession), step = 1, t = 'all'; const picks = {};
  for (let i = 0; i < 20 && !aliasCheck(alias).ok; i++) alias = genAlias(aliasSession);
  S.apps.forEach(a => { if (a.cohortId && opp(a.cohortId) && isActive(a)) picks[a.cohortId] = trackerToStage(a.status); });
  const fromTracker = new Set(Object.keys(picks));
  const agreed = { adult: !!S.account?.adultConfirmed, rules: !!S.account?.guidelinesAt };
  const draw = () => {
    if (step === 1) {
      modal(`<div class="modal narrow" role="dialog" aria-modal="true" aria-labelledby="obT"><div class="m-body" style="text-align:center;padding:30px 22px">
        <div class="type" style="color:var(--violet);justify-content:center;display:flex">Step 1 of 2 · Welcome to Cohorts</div>
        <h2 id="obT" style="margin:6px 0 4px;font-size:22px">Pick your Cohorts name</h2><p class="sub" style="margin:0 0 18px;font-size:14px">Others see this name and your stage. Use your own idea or roll the dice. Share more about yourself whenever you like.</p>
        <div style="display:flex;justify-content:center" id="obAv">${avatar(alias, 'lg')}</div><div class="alias-big" id="obAlias">${esc(alias)}</div>
        <button type="button" class="btn btn-ghost dice-btn" data-ob="roll" aria-label="Suggest a pseudonym">${diceHTML(22)}<span>Roll the dice</span></button>
        ${aliasChipsHTML('#obAliasIn', aliasSession)}
        <div class="ob-own"><label class="lbl" for="obAliasIn">Or type your own</label>
          <input id="obAliasIn" class="field" maxlength="24" autocomplete="off" spellcheck="false" value="${esc(alias)}" data-input="alias-in" data-msg="#obAliasMsg" data-big="#obAlias" data-av="#obAv">
          <div id="obAliasMsg" class="alias-msgbox" aria-live="polite"></div></div>
        <div class="ob-agree">
          <label class="toggle consent"><input type="checkbox" id="obAdult" ${agreed.adult ? 'checked' : ''}> <span><b>I confirm I am 18 or older.</b></span></label>
          <label class="toggle consent"><input type="checkbox" id="obRules" ${agreed.rules ? 'checked' : ''}> <span>I agree to the <a href="#/legal/guidelines" data-action="legal" data-doc="guidelines">Community Guidelines</a> and understand that what I choose to share with other members, including contact details, is my responsibility.</span></label>
          <div class="err" id="obErr" role="alert"></div></div></div>
        <div class="m-foot" style="justify-content:center"><button type="button" class="btn btn-ghost" data-ob="cancel">Not now</button><button type="button" class="btn btn-primary" data-ob="next">Continue</button></div></div>`);
    } else {
      const L = S.opps.filter(o => t === 'all' || o.type === t).sort((a, b) => fromTracker.has(b.id) - fromTracker.has(a.id));
      modal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="obT2"><div class="m-head"><div><div class="type" style="color:var(--violet)">Step 2 of 2</div><h3 id="obT2">What are you applying for?</h3></div></div>
        <div class="m-body">${fromTracker.size ? `<div class="callout c-brand" style="margin-bottom:12px">${I.tracker}<div class="grow">We pre-selected ${fromTracker.size} cohort${fromTracker.size > 1 ? 's' : ''} that match your tracker. Untick any you'd rather keep private.</div></div>` : ''}
        <div class="toolbar" style="margin:0">${['all', 'scholarship', 'admission', 'job'].map(k => `<button type="button" class="chip ${t === k ? 'on' : ''}" data-ob="type" data-t="${k}">${k === 'all' ? 'All' : TYPES[k].plural}</button>`).join('')}</div>
        <div class="pick-list">${L.map(o => `<div class="pick ${o.id in picks ? 'on' : ''}"><input type="checkbox" id="pk-${o.id}" data-ob="pick" data-id="${o.id}" ${o.id in picks ? 'checked' : ''} style="accent-color:var(--violet);width:18px;height:18px">
          <label class="grow" for="pk-${o.id}"><div class="t">${esc(o.name)}</div><div class="o">${TYPES[o.type].label} · ${esc(o.org)}${fromTracker.has(o.id) ? ' · <b style="color:var(--brand)">In your tracker</b>' : ''}</div></label>
          ${o.id in picks ? `<select class="sel" data-ob="stage" data-id="${o.id}" aria-label="Your stage">${TYPES[o.type].stages.map((n, i) => `<option value="${i}" ${picks[o.id] === i ? 'selected' : ''}>${n}</option>`).join('')}</select>` : ''}</div>`).join('')}</div></div>
        <div class="m-foot"><button type="button" class="btn btn-ghost" data-ob="back">Back</button><span class="counter">${Object.keys(picks).length} selected</span>
        <button type="button" class="btn btn-primary" data-ob="done">${Object.keys(picks).length ? 'Enter Cohorts' : 'Skip for now'}</button></div></div>`);
    }
  };
  draw();
  const root = $('#modalRoot');
  root.onclick = e => { const b = e.target.closest('[data-ob]'); if (!b) return; const k = b.dataset.ob;
        if (k === 'roll') rollAliasUI(b, '#obAlias', '#obAv', f => { if (!aliasCheck(f).ok) f = genAlias(aliasSession); alias = f; const inp = $('#obAliasIn'); inp.value = f; INPUTS['alias-in'](inp); }, aliasSession);
    else if (k === 'next') { const chk = aliasCheck($('#obAliasIn').value); if (!chk.ok) { $('#obAliasMsg').innerHTML = aliasMsgHTML(chk); $('#obAliasIn').focus(); return; } alias = $('#obAliasIn').value.trim();
      agreed.adult = $('#obAdult').checked; agreed.rules = $('#obRules').checked;
      if (!agreed.adult || !agreed.rules) { $('#obErr').textContent = !agreed.adult ? 'Cohorts is only for people aged 18 and over.' : 'Please agree to the Community Guidelines to continue.'; return; }
      if (!CONFIG.demo) { b.disabled = true; cohortCloud.confirmEligibility().then(() => { step = 2; draw(); }, err => { b.disabled = false; $('#obErr').textContent = hubMsg(err); }); return; }
      Object.assign(S.account, { adultConfirmed: true, guidelinesAt: now(), eligible: true, eligibleAt: now() }); persist(); step = 2; draw(); } else if (k === 'back') { step = 1; draw(); } else if (k === 'type') { t = b.dataset.t; draw(); }
    else if (k === 'pick') { if (b.checked) picks[b.dataset.id] = 0; else delete picks[b.dataset.id]; draw(); }
    else if (k === 'cancel') { root.onclick = root.onchange = null; closeModal(); nav('#/tracker'); }
    else if (k === 'done' && !CONFIG.demo) { b.disabled = true;
      cohortCloud.onboard(alias, picks).then(() => { root.onclick = root.onchange = null; closeModal(); toast('Welcome, ' + alias, 'sparkle'); nav('#/cohorts'); },
        err => { step = 1; draw(); $('#obAliasMsg').innerHTML = aliasMsgHTML({ ok: false, msg: hubMsg(err) }); }); }
    else if (k === 'done') { root.onclick = root.onchange = null; api.createProfile(alias); Object.entries(picks).forEach(([id, s]) => api.joinCohort(id, s));
      closeModal(); toast('Welcome, ' + alias, 'sparkle'); nav('#/cohorts'); } };
  root.onchange = e => { const s = e.target.closest('[data-ob="stage"]'); if (s) picks[s.dataset.id] = +s.value; };
}
function composer(cohortId, kind = 'Question') {
  const ids = joinedIds(); if (!ids.length) { toast('Join a cohort first, so people know your stage', 'compass'); nav('#/cohorts/discover'); return; }
  const r = route(), def = cohortId && ids.includes(cohortId) ? cohortId : r.v === 'room' && ids.includes(r.id) ? r.id : ids[0];
  modal(`<form class="modal" data-form="post" role="dialog" aria-modal="true" aria-label="Create post"><div class="m-head"><h3>New post</h3>${xBtn}</div>
    <div class="m-body"><div class="row"><select id="pCohort" class="sel" aria-label="Cohort">${ids.map(id => `<option value="${id}" ${id === def ? 'selected' : ''}>${esc(opp(id).name)}</option>`).join('')}</select><span id="pStage"></span></div>
      <div class="kind-pick">${KINDS.filter(k => k !== 'Progress' && k !== 'List').map(k => `<button type="button" class="kind ${k === kind ? 'on' : ''}" data-action="c-kind" data-kind="${k}">${k}</button>`).join('')}</div>
      <input id="pTitle" class="field title-in" placeholder="Title" maxlength="200" autocomplete="off" aria-label="Title" /><textarea id="pBody" class="field body-in" placeholder="Details. **bold** and links work." maxlength="5000" aria-label="Body"></textarea>
      <input type="hidden" id="pKind" value="${kind}"></div>
    <div class="m-foot"><label class="toggle"><input type="checkbox" id="pAnon" /> Hide even my pseudonym</label><span class="counter" id="pCount">0/200</span><button class="btn btn-primary glow-post" id="pGo" type="submit" disabled>Post</button></div></form>`);
  const sel = $('#pCohort'), show = () => { $('#pStage').innerHTML = `<span class="sub">Posting as</span> ${stagePill(opp(sel.value), myStage(sel.value))}`; };
  show(); sel.addEventListener('change', show); const t = $('#pTitle'); t.focus();
  t.addEventListener('input', () => { $('#pCount').textContent = t.value.length + '/200'; $('#pGo').disabled = !t.value.trim(); });
}
FORMS.post = f => { const title = $('#pTitle').value.trim(); if (!title) return;
  const p = api.createPost({ cohort: $('#pCohort').value, kind: $('#pKind').value, title, body: $('#pBody').value.trim(), anon: $('#pAnon').checked });
  closeModal(); toast('Posted to ' + opp(p.cohort).name, 'check'); nav('#/cohorts/post/' + p.id); window.scrollTo({ top: 0 }); if (CONFIG.demo) simReply(p.id, null, 5000 + Math.random() * 4000); };
function newCohort() {
  modal(`<form class="modal" data-form="cohort" novalidate role="dialog" aria-modal="true" aria-label="Create cohort"><div class="m-head"><h3>Create a cohort</h3>${xBtn}</div>
    <div class="m-body"><label class="lbl" for="nType">Type</label><select id="nType" class="field">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select>
      <label class="lbl" for="nName">Opportunity name</label><input id="nName" class="field" maxlength="90" placeholder="e.g. Commonwealth Shared Scholarship" />
      <label class="lbl" for="nOrg">Organisation or institution</label><input id="nOrg" class="field" maxlength="90" placeholder="e.g. University of Leeds" />
      <div class="form-grid"><div><label class="lbl" for="nCycle">Cycle</label><input id="nCycle" class="field" maxlength="20" value="2027" /></div><div><label class="lbl" for="nDate">Deadline</label><input id="nDate" class="field" type="date" /></div></div>
      <div class="err" id="nErr" role="alert"></div><p class="note">${I.shield}<span>Your cohort opens straight away. Check the name first, so others applying can find the same room.</span></p></div>
    <div class="m-foot" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-primary" type="submit">Create and join</button></div></form>`);
  $('#nName').focus();
}
FORMS.cohort = () => {
  const name = $('#nName').value.trim(), org = $('#nOrg').value.trim(), dl = fromDateInput($('#nDate').value);
  if (name.length < 3) return void ($('#nErr').textContent = 'Add the opportunity name (at least 3 characters).');
  if (!org) return void ($('#nErr').textContent = 'Add the organisation or institution.');
  if (!dl) return void ($('#nErr').textContent = 'Pick a deadline date.');
  const dup = S.opps.find(o => o.name.toLowerCase() === name.toLowerCase() && o.org.toLowerCase() === org.toLowerCase());
  if (dup) { closeModal(); toast('That cohort already exists'); nav('#/cohorts/c/' + dup.id); return; }
  const o = api.createCohort({ type: $('#nType').value, name, org, cycle: $('#nCycle').value.trim() || '-', deadline: dl });
  api.joinCohort(o.id, 0); closeModal(); toast('Cohort created', 'check'); nav('#/cohorts/c/' + o.id);
};

/* =====================================================================
   PRODUCTION DATA LAYER (Supabase RPCs). The screens keep reading S.me, S.opps, S.journey and S.posts;
   in production those are filled from cohorts_list / feed / post_get and are never written to localStorage.
   Writes go to the server first, then the screen updates from the server's answer.
   ===================================================================== */
const COHORT_LIVE_KEYS = new Set(['c-onboard', 'c-kind', 'c-track', 'c-sync', 'c-type', 'c-q', 'react', 'help-c', 'compose', 'sort', 'disc-type', 'room-stage',
  'csort', 'menu', 'save', 'hide', 'delete', 'report', 'share', 'quick-join', 'join', 'leave', 'stage', 'outcome', 'new-cohort', 'collapse', 'reply',
  'cancel-reply', 'focus-comment', 'adult-ok', 'alias-open', 'alias-roll', 'alias-pick', 'alias-more', 'alias-in', 'alias-change', 'post', 'comment', 'cohort',
  'dm-new', 'dm-start', 'dm-open', 'dm-tab', 'dm-sel', 'dm-react', 'dm-reply', 'dm-copy', 'dm-edit', 'dm-unsend', 'dm-report-msg', 'dm-cancel-ctx', 'dm-menu',
  'dm-mute', 'dm-report', 'dm-block', 'dm-delete', 'dm-accept', 'dm-decline', 'dm-warn-send', 'dm-warn-edit', 'dm-pref', 'dm-share-remind', 'dm-receipts',
  'unblock', 'share-dm', 'share-pick', 'profile', 'dm', 'dm-q', 'nm-q', 'sh-q']);
const baseProfile = api.getPublicProfile;   // local guess from loaded posts; the server's public_profile is layered on top
const cohortCloud = {
  st: { at: 0, busy: false, loaded: false, failed: false, sig: '' }, owner: null, seen: {}, missing: {},
  live: () => !CONFIG.demo && !!hubCloud.client(),
  rpc: (n, a) => hubCloud.rpc(n, a),
  syncOwner() {
    const owner = AUTH_SERVICE.user?.id || null;
    if (owner === cohortCloud.owner) return;
    if (cohortCloud.owner) {
      closeModal();
      confirmFn = null;
      reportCtx = sharePost = null;
    }
    cohortCloud.owner = owner;
    cohortReactions.pending.clear();
    S.me = null;
    S.opps = [];
    S.posts = [];
    S.journey = {};
    cohortCloud.st = { at: 0, busy: false, loaded: false, failed: false, sig: '' };
    cohortCloud.seen = {};
    cohortCloud.missing = {};
    Object.assign(S.dm, { convs: [], blocked: [], blockedPid: {}, receipts: true });
    Object.assign(UI, { obShown: false, drafts: {}, dmTyping: {}, dmEdit: null, dmReply: null, dmSel: null, dmMenu: false, dmWarnOk: false, replyTo: null });
    dmCloud.unsubscribe();
    Object.assign(dmCloud, { th: {}, prof: {}, found: {}, sig: '', loaded: false, failed: false });
  },
  meFrom(m) { return m && m.alias ? { alias: m.alias, joined: m.joined, dmPref: m.dm_pref, readReceipts: m.read_receipts !== false, publicId: m.public_id, aliasChangedAt: m.alias_changed_at, aliasChangeCount: m.alias_change_count || 0, aliasCooldownUntil: m.alias_cooldown_until || 0, aliasSince: m.alias_changed_at || m.joined, history: S.me?.history || [] } : null; },
  oppFrom(c) { return { id: c.id, type: c.type, name: c.name, org: c.org, cycle: c.cycle, deadline: c.deadline || 8e15, open: !c.deadline, general: !!c.general, dist: c.dist, small: c.small,
    total: c.members === null ? 1 : c.members }; },   // 1-4 members stay hidden: 1 only makes cnt() print "<5"
  journeyFrom(c) { return c.mine ? { stage: c.mine.stage, outcome: c.mine.outcome, since: c.mine.since, sync: !!c.mine.sync } : null; },
  apply(c) { const o = cohortCloud.oppFrom(c), i = S.opps.findIndex(x => x.id === o.id); if (i < 0) S.opps.push(o); else S.opps[i] = o;
    const j = cohortCloud.journeyFrom(c); if (j) S.journey[o.id] = j; else delete S.journey[o.id]; },
  mergePosts(list, reactionVersion = cohortReactions.version) {
    for (const sp of list) {
      const old = S.posts.find(x => x.id === sp.id), p = { ...sp, cloud: true, hidden: old?.hidden || false, comments: sp.comments?.length ? sp.comments : (old?.comments || []) };
      cohortReactions.preserve(old,p,reactionVersion !== cohortReactions.version);
      if (old) Object.assign(old, p); else S.posts.push(p);
    }
  },
  load(force) {
    cohortCloud.syncOwner();
    const st = cohortCloud.st;
    if (st.pending) return st.pending;
    const pending = cohortCloud.loadData(force);
    st.pending = pending.finally(() => { st.pending = null; });
    return st.pending;
  },
  async loadData(force) {
    const st = cohortCloud.st;
    if (!cohortCloud.live() || !AUTH_SERVICE.user || !S.account || st.busy || (!force && st.at && Date.now() - st.at < 20000)) return;
    const s0 = cohortCloud.st; s0.busy = true; s0.at = Date.now(); const rev = AUTH_SERVICE.revision; let changed = false;
    try {
      const [me, cohorts] = await Promise.all([cohortCloud.rpc('community_me'), cohortCloud.rpc('cohorts_list')]);
      if (rev === AUTH_SERVICE.revision) {
        const sig = JSON.stringify([me, cohorts]);
        S.me = cohortCloud.meFrom(me); if (S.me) S.dm.receipts = S.me.readReceipts;
        S.opps = []; S.journey = {}; (cohorts || []).forEach(cohortCloud.apply);
        changed = sig !== s0.sig || !s0.loaded; s0.sig = sig; s0.loaded = true; s0.failed = false;
      }
    } catch { s0.failed = true; changed = !s0.loaded; }
    s0.busy = false;
    if (rev !== AUTH_SERVICE.revision) return;
    if (changed) render();
    if (s0.loaded && S.me && S.account?.eligible) {
      cohortCloud.fetch('home', { p_scope: 'home', p_limit: 50 });
      dmCloud.subscribe(); dmCloud.refresh();
    }
  },
  async fetch(key, args) {
    const reactionVersion = cohortReactions.version;
    const s = cohortCloud.seen[key];
    if (!cohortCloud.live() || !S.me || (s && (s.busy || Date.now() - s.at < 20000))) return;
    const e = cohortCloud.seen[key] = { at: Date.now(), busy: true, sig: s?.sig || '' }; const rev = AUTH_SERVICE.revision; let changed = false;
    try {
      if (key.startsWith('post:')) {
        const p = await cohortCloud.rpc('post_get', { p_post: key.slice(5) }), sig = JSON.stringify(p);
        if (rev === AUTH_SERVICE.revision && sig !== e.sig) { e.sig = sig; if (p) cohortCloud.mergePosts([p],reactionVersion); else cohortCloud.missing[key.slice(5)] = true; changed = true; }
      } else {
        const rows = await cohortCloud.rpc('feed', args), sig = JSON.stringify(rows);
        if (rev === AUTH_SERVICE.revision && sig !== e.sig) { e.sig = sig; cohortCloud.mergePosts(rows || [],reactionVersion); changed = true; }
      }
    } catch { /* keep what is on screen; retried after the back-off */ }
    e.busy = false; if (changed) render();
  },
  need(r) {
    if (r.v === 'home') cohortCloud.load();
    else if (r.v === 'room') cohortCloud.fetch('c:' + r.id, { p_scope: 'cohort', p_cohort: r.id, p_limit: 50 });
    else if (r.v === 'saved') cohortCloud.fetch('saved', { p_scope: 'saved', p_limit: 50 });
    else if (r.v === 'me') cohortCloud.fetch('mine', { p_scope: 'mine', p_limit: 50 });
    else if (r.v === 'post') cohortCloud.fetch('post:' + r.id);
    else if (r.v === 'messages') { dmCloud.refresh(); if (r.id) dmCloud.thread(r.id).then(ch => ch && dmCloud.paint()); }
  },
  async shareDestinations() {
    if (!CONFIG.demo && navigator.onLine === false) {
      toast('You’re offline. Connect to the internet to share to Cohorts.', 'alert'); return [];
    }
    if (!signedIn()) {
      toast('Sign in to share with your cohorts', 'lock'); openAccount('login'); return [];
    }
    if (!CONFIG.demo) {
      if (!cohortCloud.live() || !S.account) {
        toast('Cohorts could not load. Check your connection and try again.', 'alert'); return [];
      }
      const revision = AUTH_SERVICE.revision;
      await cohortCloud.load(true);
      if (revision !== AUTH_SERVICE.revision) return [];
      if (!cohortCloud.st.loaded || cohortCloud.st.failed) {
        toast('Could not refresh your joined cohorts. Check your connection and try again.', 'alert');
        return [];
      }
    }
    if (!S.me || !(CONFIG.demo ? S.account?.adultConfirmed : S.account?.eligible)) {
      closeModal(); UI.obShown = false; nav('#/cohorts'); toast('Set up Cohorts first, then share', 'cohorts'); return [];
    }
    const ids = joinedIds();
    if (!ids.length) { closeModal(); nav('#/cohorts/discover'); toast('Join a cohort first', 'compass'); }
    return ids;
  },
  sharing: false,
  async shareTrackerPost(form, attachment, onSuccess) {
    const button = form.querySelector('button[type="submit"]');
    if (button.disabled || !form.isConnected) return;
    const error = form.querySelector('[data-share-error]');
    error.hidden = false;
    if (navigator.onLine === false) {
      error.textContent = 'You’re offline. Your draft is still here. Reconnect to share.'; return;
    }
    if (cohortCloud.sharing) {
      error.textContent = 'A share is already being sent. Wait for it to finish.'; return;
    }
    const cohort = form.elements.cohort.value;
    if (!signedIn() || !S.account?.eligible || !S.me || !joinedIds().includes(cohort)) {
      error.textContent = 'Choose a cohort you have joined and try again.'; return;
    }
    const title = form.elements.title.value.trim();
    const body = form.elements.body.value.trim() || (attachment.p_chart ? 'Application progress snapshot' : 'Application list');
    error.textContent = '';
    error.hidden = true;
    form.setAttribute('aria-busy', 'true');
    button.disabled = cohortCloud.sharing = true;
    try {
      const p = await cohortCloud.rpc('post_create', {
        p_cohort: cohort, p_kind: attachment.p_chart ? 'Progress' : 'List',
        p_title: title, p_body: body, p_anon: form.elements.anon.checked, ...attachment
      });
      if (!p?.id || p.cohort !== cohort) throw new Error('Cohorts could not confirm the post. Check the cohort before trying again.');
      cohortCloud.mergePosts([p]);
      if (!form.isConnected) return;
      onSuccess?.();
      closeModal(); toast('Shared to ' + (opp(cohort)?.name || 'Cohorts'), 'check'); nav('#/cohorts/post/' + p.id);
    } catch (failure) {
      if (form.isConnected) { error.hidden = false; error.textContent = hubMsg(failure); }
    } finally {
      form.removeAttribute('aria-busy');
      button.disabled = cohortCloud.sharing = false;
    }
  },
  async confirmEligibility() {
    const { error } = await AUTH_SERVICE.client.rpc('confirm_eligibility', { p_adult: true, p_guidelines: true });
    if (error) throw new Error('Unable to confirm. Please verify your email and try again.');
    AUTH_SERVICE.profile = await authLoadProfile(AUTH_SERVICE.user); authMirrorProfile();
    if (!S.account?.eligible) throw new Error('Unable to confirm. Please try again.');
  },
  async onboard(alias, picks) {
    await cohortCloud.rpc('community_profile_create', { p_alias: alias });
    for (const [id, stage] of Object.entries(picks)) { try { await cohortCloud.rpc('cohort_join', { p_cohort: id, p_stage: stage }); } catch { /* one failed join should not undo the name */ } }
    await cohortCloud.load(true);
  },
  async call(fn) { try { return await fn(); } catch (e) { toast(hubMsg(e), 'alert'); } },
  async writeJourney(name, args) {
    return cohortCloud.call(async () => {
      const cohort = await cohortCloud.rpc(name, args);
      if (cohort?.id) cohortCloud.apply(cohort);
      else if (name === 'cohort_leave') delete S.journey[args.p_cohort];
      render();
      return true;
    });
  },
  api: {
    joinCohort(id, stage = 0) { return cohortCloud.writeJourney('cohort_join', { p_cohort: id, p_stage: stage }); },
    leaveCohort(id) { return cohortCloud.writeJourney('cohort_leave', { p_cohort: id }); },
    setStage(id, stage) { return cohortCloud.writeJourney('cohort_set_stage', { p_cohort: id, p_stage: stage }); },
    setOutcome(id, outcome) { return cohortCloud.writeJourney('cohort_set_outcome', { p_cohort: id, p_outcome: outcome }); }
  },
  actions: {
    'react': (a, e) => {
      e.stopPropagation();
      const p = post(a.dataset.id), k = a.dataset.k;
      if (!p || (k === 'been' && !canBeen(p) && !p.mine.been)) return;
      return cohortReactions.toggle('react',p.id,p.id,k);
    },
    'help-c': a => cohortReactions.toggle('help-c',route().id,a.dataset.id,'helped'),
    'save': (a, e) => { e.stopPropagation(); UI.menu = null; const p = post(a.dataset.id); if (!p) return;
      return cohortCloud.call(async () => { await cohortCloud.rpc('post_save', { p_post: p.id, p_on: !p.saved }); p.saved = !p.saved; toast(p.saved ? 'Saved' : 'Removed from saved', 'save'); render(); }); },
    'hide': a => { UI.menu = null; const p = post(a.dataset.id); if (!p) return;
      return cohortCloud.call(async () => { await cohortCloud.rpc('post_hide', { p_post: p.id }); p.hidden = true; toast('Post hidden', 'eyeOff'); if (route().v === 'post') nav('#/cohorts'); else render(); }); },
    'delete': a => { UI.menu = null; render(); confirmModal({ title: 'Delete this post?', body: 'Replies will be removed too.', ok: 'Delete', danger: true }, () =>
      cohortCloud.call(async () => { await cohortCloud.rpc('post_delete', { p_post: a.dataset.id }); S.posts = S.posts.filter(x => x.id !== a.dataset.id); toast('Deleted', 'trash'); nav('#/cohorts'); })); },
    'quick-join': (a, e) => { e.stopPropagation(); const id = a.dataset.id, first = !Object.keys(S.journey).length;
      return cohortCloud.call(async () => { cohortCloud.apply(await cohortCloud.rpc('cohort_join', { p_cohort: id, p_stage: 0 })); toast('Joined ' + opp(id).name + '. Set your stage inside.', 'check'); nav('#/cohorts/c/' + id); if (first) celebrate('joined', opp(id).name); }); },
    'join': a => { const id = a.dataset.id, s = +($('#joinStage')?.value || 0), first = !Object.keys(S.journey).length;
      return cohortCloud.call(async () => { cohortCloud.apply(await cohortCloud.rpc('cohort_join', { p_cohort: id, p_stage: s })); toast('Joined at ' + stageName(opp(id), s), 'check'); render(); if (first) celebrate('joined', opp(id).name); }); },
    'leave': a => confirmModal({ title: 'Leave this cohort?', body: 'Your posts stay. Your stage is removed from the counts.', ok: 'Leave' }, () =>
      cohortCloud.call(async () => { await cohortCloud.rpc('cohort_leave', { p_cohort: a.dataset.id }); delete S.journey[a.dataset.id]; toast('Left cohort'); render(); cohortCloud.load(true); })),
    'stage': a => { const id = a.dataset.id, s = +a.dataset.s, o = opp(id), prev = myStage(id); if (s === prev) return;
      return cohortCloud.call(async () => { cohortCloud.apply(await cohortCloud.rpc('cohort_set_stage', { p_cohort: id, p_stage: s }));
        if (s > prev) { const tips = S.posts.filter(p => p.cohort === id && p.stage > s).length; toast(`Moved to ${stageName(o, s)}` + (tips ? `. ${tips} post${tips > 1 ? 's' : ''} from people ahead` : ''), 'up'); } else toast('Stage updated'); render(); }); },
    'outcome': a => cohortCloud.call(async () => { cohortCloud.apply(await cohortCloud.rpc('cohort_set_outcome', { p_cohort: a.dataset.id, p_outcome: a.dataset.o || null }));
      if (a.dataset.o === 'passed') toast('Congratulations! Your advice here now carries the Proven mark.', 'award'); render(); }),
    'adult-ok': () => { if (!$('#adA').checked || !$('#adR').checked) { $('#adErr').textContent = !$('#adA').checked ? 'Cohorts is only for people aged 18 and over.' : 'Please agree to the Community Guidelines.'; return; }
      return cohortCloud.confirmEligibility().then(() => { closeModal(); render(); }, err => { $('#adErr').textContent = hubMsg(err); }); }
  },
  forms: {
    post: f => { const title = $('#pTitle').value.trim(); if (!title) return; const btn = $('#pGo'); btn.disabled = true;
      return cohortCloud.rpc('post_create', { p_cohort: $('#pCohort').value, p_kind: $('#pKind').value, p_title: title, p_body: $('#pBody').value.trim(), p_anon: $('#pAnon').checked }).then(p => {
        cohortCloud.mergePosts([p]); closeModal(); toast('Posted to ' + opp(p.cohort).name, 'check'); nav('#/cohorts/post/' + p.id); window.scrollTo({ top: 0 });
      }, err => { btn.disabled = false; toast(hubMsg(err), 'alert'); }); },
    cohort: () => {
      const name = $('#nName').value.trim(), org = $('#nOrg').value.trim(), dl = fromDateInput($('#nDate').value);
      if (name.length < 3) return void ($('#nErr').textContent = 'Add the opportunity name (at least 3 characters).');
      if (!org) return void ($('#nErr').textContent = 'Add the organisation or institution.');
      if (!dl) return void ($('#nErr').textContent = 'Pick a deadline date.');
      const dup = S.opps.find(o => !o.general && o.name.toLowerCase() === name.toLowerCase() && o.org.toLowerCase() === org.toLowerCase());
      if (dup) { closeModal(); toast('That cohort already exists'); nav('#/cohorts/c/' + dup.id); return; }
      return cohortCloud.rpc('cohort_create', { p_type: $('#nType').value, p_name: name, p_org: org, p_cycle: $('#nCycle').value.trim() || '-', p_deadline: new Date(dl).toISOString() })
        .then(async c => { cohortCloud.apply(c); cohortCloud.apply(await cohortCloud.rpc('cohort_join', { p_cohort: c.id, p_stage: 0 })); closeModal(); toast('Cohort created', 'check'); nav('#/cohorts/c/' + c.id); })
        .catch(err => { const error = $('#nErr'); if (error) error.textContent = hubMsg(err); else toast(hubMsg(err), 'alert'); }); },
    comment: f => {
      const ta = f.querySelector('textarea'), body = ta.value.trim(); if (!body) { ta.focus(); toast('Write something first'); return; }
      const p = post(route().id); if (!p) return; const parent = f.dataset.form === 'reply' ? f.dataset.id : null;
      return cohortCloud.call(async () => { const c = await cohortCloud.rpc('reply_create', { p_post: p.id, p_parent: parent, p_body: body });
        (parent ? findC(p.comments, parent).replies : p.comments).push(c); p.commentCount = (p.commentCount || 0) + 1; UI.replyTo = null; UI.fresh = c.id; render(); }); },
    report: async f => { const why = f.querySelector('input[name="why"]:checked')?.value, blk = $('#rpBlock')?.checked, ctx = reportCtx;
      if (ctx.kind !== 'post') { if (!await dm.report(ctx, why)) return; closeModal(); toast('Report sent. Thanks for keeping Cohorts safe.', 'shield');
        if (blk && ctx.alias) { if (!await dm.block(ctx.alias)) return; if (route().v === 'messages') nav('#/messages'); else render(); } return; }
      return cohortCloud.call(async () => { await cohortCloud.rpc('report_create', { p_kind: 'post', p_target: ctx.id, p_reason: why || 'Something else' });
        closeModal(); toast('Report sent. Thanks for keeping Cohorts safe.', 'shield'); }); },
    'alias-change': f => {
      if (nextAliasChange() > now()) { changeAliasModal(); return; }
      const v = f.alias.value.trim(), r = aliasCheck(v);
      if (!r.ok || r.same) { $('#alMsg').innerHTML = aliasMsgHTML(r.same ? { ok: false, msg: 'Choose a new name.' } : r); f.alias.focus(); return; }
      const old = S.me.alias, h = S.me.history || [];
      return cohortRpcAlias(v).then(m => { S.me = cohortCloud.meFrom(m) || S.me; S.me.history = [...h, { alias: old, from: S.me.aliasSince || S.me.joined, to: now() }]; closeModal(); toast(`${old} is now ${v}`, 'sparkle'); render(); },
        err => { $('#alMsg').innerHTML = aliasMsgHTML({ ok: false, msg: hubMsg(err) }); });
    }
  },
  changes: {
    'c-sync': el => { const id = el.dataset.id, on = el.checked;
      return cohortCloud.call(async () => { await cohortCloud.rpc('cohort_set_sync', { p_cohort: id, p_on: on }); if (S.journey[id]) S.journey[id].sync = on; toast(on ? 'Stage will follow your tracker' : 'Stage sync off', 'refresh'); }); }
  },
  /* Called from guardUnavailableServices(): swap the data-changing handlers for the server-backed ones. */
  install() { Object.assign(api, cohortCloud.api, dmCloud.api); Object.assign(dm, dmCloud.methods); Object.assign(ACTIONS, cohortCloud.actions, dmCloud.actions); Object.assign(CHANGES, cohortCloud.changes);
    if (!dmCloud.timer) dmCloud.timer = setInterval(() => { if (document.visibilityState === 'visible') dmCloud.refresh(); }, 20000);   // safety net if Realtime is unavailable
    FORMS.post = cohortCloud.forms.post; FORMS.cohort = cohortCloud.forms.cohort; FORMS.comment = FORMS.reply = cohortCloud.forms.comment; FORMS.report = cohortCloud.forms.report; FORMS['alias-change'] = cohortCloud.forms['alias-change']; }
};

/* Live message writes update the screen after server acknowledgement.
   Realtime signals a change, then the browser refetches through the same RPCs. */
const dmCloud = {
  chan: null, timer: null, busy: false, loaded: false, failed: false, sending: new Set(), th: {}, prof: {},
  rpc: (n, a) => cohortCloud.rpc(n, a),
  paint() { const r = route(); if (r.v === 'messages') dmRefresh(); else renderShell(r); },
  async write(name, args, apply) {
    try {
      const result = await dmCloud.rpc(name, args);
      if (apply) apply(result);
      return true;
    } catch (error) { dmCloud.fail(error); return false; }
  },
  removeLocal(id) { S.dm.convs = S.dm.convs.filter(c => c.id !== id); },
  found: {},   // pseudonyms found by server search: alias -> { pid, acceptsDMs }
  async search(q) {
    const t = String(q || '').trim(); if (t.length < 3) return;
    try { const rows = await dmCloud.rpc('alias_search', { p_q: t }); if ($('#nmQ')?.value.trim() !== t) return;
      (rows || []).forEach(r => { dmCloud.found[r.alias] = { pid: r.pid, acceptsDMs: r.acceptsDMs }; dmCloud.prof[r.alias] = { ...(dmCloud.prof[r.alias] || {}), pid: r.pid, acceptsDMs: r.acceptsDMs }; });
      const l = $('#nmList'); if (l) l.innerHTML = candHTML(t); } catch { /* local matches still show */ }
  },
  pidOf(alias) {
    const c = S.dm.convs.find(x => x.peer === alias); if (c?.pid) return c.pid;
    if (dmCloud.found[alias]?.pid) return dmCloud.found[alias].pid;
    let found = null; const walk = l => l.forEach(x => { if (!found && x.alias === alias && x.pid) found = x.pid; walk(x.replies || []); });
    S.posts.forEach(p => { if (!found && p.alias === alias && p.pid) found = p.pid; walk(p.comments); }); return found;
  },
  mergeConvs(rows, prune) {
    for (const r of rows) {
      const old = S.dm.convs.find(c => c.id === r.id), c = { ...r, cloud: true, shareOk: old?.shareOk };
      if (old) {
        const same = old.full && r.messages.length && old.messages.length && old.messages[old.messages.length - 1].id === r.messages[0].id;
        if (same) { c.messages = old.messages; c.full = old.full; }
        Object.assign(old, c);
      } else S.dm.convs.push(c);
    }
    if (prune) { const ids = new Set(rows.map(r => r.id)); S.dm.convs = S.dm.convs.filter(c => ids.has(c.id)); }
  },
  async refresh() {
    if (!cohortCloud.live() || !S.me || !S.account?.eligible || dmCloud.busy) return;
    dmCloud.busy = true; const rev = AUTH_SERVICE.revision;
    try {
      const [rows, blocked] = await Promise.all([dmCloud.rpc('dm_list'), dmCloud.rpc('dm_blocked')]);
      if (rev !== AUTH_SERVICE.revision) return;
      const first = !dmCloud.loaded;
      const active = curConv();
      const previousStatus = active?.status;
      const sig = JSON.stringify([rows, blocked]), changed = first || sig !== dmCloud.sig;
      dmCloud.sig = sig;
      dmCloud.loaded = true;
      dmCloud.failed = false;
      if (changed) {
        S.dm.blocked = blocked.map(b => b.alias);
        S.dm.blockedPid = Object.fromEntries(blocked.map(b => [b.alias, b.pid]));
        dmCloud.mergeConvs(rows, true);
      }
      if (route().v === 'messages' && (first || previousStatus !== curConv()?.status)) render();
      const r = route(); let t = false; if (r.v === 'messages' && r.id) t = await dmCloud.thread(r.id, changed);
      if (rev === AUTH_SERVICE.revision && (changed || t)) dmCloud.paint();
    } catch {
      if (rev === AUTH_SERVICE.revision && !dmCloud.loaded && !dmCloud.failed) {
        dmCloud.failed = true;
        if (route().v === 'messages') render();
      }
    } finally { dmCloud.busy = false; }
  },
  async thread(id, force) {
    const c = dm.conv(id), t = dmCloud.th[id]; if (!c || !cohortCloud.live() || (t && (t.busy || (!force && Date.now() - t.at < 4000)))) return false;
    const e = dmCloud.th[id] = { at: Date.now(), busy: true, sig: t?.sig || '' }; let changed = false;
    try {
      const r = await dmCloud.rpc('dm_messages', { p_conversation: id }), sig = JSON.stringify(r);
      if (sig !== e.sig) {
        e.sig = sig; Object.assign(c, { messages: r.messages, full: true, unread: r.unread, status: r.status, muted: r.muted, context: r.context }); changed = true;
        for (const m of r.messages) if (m.shared && !post(m.shared)) { try { const p = await dmCloud.rpc('post_get', { p_post: m.shared }); if (p) cohortCloud.mergePosts([p]); } catch { /* shows "no longer available" */ } }
        if (c.pid && !dmCloud.prof[c.peer]) { try { const p = await dmCloud.rpc('public_profile', { p_public_id: c.pid }); if (p) dmCloud.prof[c.peer] = { helped: p.helped, proven: p.proven, acceptsDMs: p.acceptsDMs, cohorts: p.cohorts }; } catch { /* local guess stays */ } }
      }
    } catch { /* keep what is on screen */ }
    e.busy = false; return changed;
  },
  async start(alias) {
    const pid = dmCloud.pidOf(alias); if (!pid) { toast('Can\'t message ' + alias, 'lock'); return null; }
    try { const r = await dmCloud.rpc('dm_start', { p_public_id: pid }); dmCloud.mergeConvs([r]); return dm.byPeer(alias); }
    catch (e) { toast(hubMsg(e), 'lock'); return null; }
  },
  subscribe() {
    const c = hubCloud.client(), uid = AUTH_SERVICE.user?.id; if (!c || !uid || dmCloud.chan?.uid === uid) return;
    dmCloud.unsubscribe();
    try { c.realtime.setAuth(); const ch = c.channel('dm:' + uid, { config: { private: true } });
      ch.on('broadcast', { event: 'dm' }, () => dmCloud.refresh()).subscribe(); dmCloud.chan = { ch, uid }; } catch { /* the 20 s tick still keeps things fresh */ }
  },
  unsubscribe() { try { if (dmCloud.chan) hubCloud.client()?.removeChannel(dmCloud.chan.ch); } catch { /* ignore */ } dmCloud.chan = null; },
  fail(err, id) { toast(hubMsg(err), 'alert'); if (id) dmCloud.thread(id, true).then(() => dmCloud.paint()); else dmCloud.refresh(); },
  methods: {
    unread: c => c.status === 'request_out' ? 0 : c.unread || 0,
    start: () => null,   // starting needs the server: see ACTIONS 'dm-start'
    canStart(alias) {
      if (!S.me || alias === S.me.alias || alias === 'Anonymous') return { ok: false, why: 'Not available' };
      if (S.dm.blocked.includes(alias)) return { ok: false, why: 'Blocked' };
      if (!dmCloud.pidOf(alias) && !dm.byPeer(alias)) return { ok: false, why: 'Not available' };
      const P = api.getPublicProfile(alias); if (!P.acceptsDMs) return { ok: false, why: 'Not accepting messages' };
      const sh = dm.shared(alias); return { ok: true, request: !sh.length, context: sh[0] || null };
    },
    async send(id, body, extra = {}) {
      const c = dm.conv(id);
      if (!c || dmCloud.sending.has(id)) return null;
      dmCloud.sending.add(id);
      try {
        const message = await dmCloud.rpc('dm_send', { p_conversation: id, p_body: body, p_reply_to: extra.replyTo || null, p_shared_post: extra.shared || null });
        const current = dm.conv(id);
        if (current && !current.messages.some(m => m.id === message.id)) current.messages.push(message);
        return message;
      } catch (error) { dmCloud.fail(error); return null; }
      finally { dmCloud.sending.delete(id); }
    },
    edit(id, mid, body) {
      return dmCloud.write('dm_edit', { p_message: mid, p_body: body }, message => {
        const current = dm.conv(id)?.messages.find(m => m.id === mid);
        if (current) Object.assign(current, message);
      });
    },
    unsend(id, mid) {
      return dmCloud.write('dm_unsend', { p_message: mid }, message => {
        const current = dm.conv(id)?.messages.find(m => m.id === mid);
        if (current) Object.assign(current, message);
      });
    },
    async react(id, mid, key) {
      const message = dm.conv(id)?.messages.find(m => m.id === mid);
      if (!message) return false;
      const on = !(message.reactions[key] || []).includes('@me');
      const saved = await dmCloud.write('dm_react', { p_message: mid, p_kind: on ? key : null }, result => {
        const current = dm.conv(id)?.messages.find(m => m.id === mid);
        if (current) current.reactions = result.reactions;
      });
      return saved && on;
    },
    markRead(id) {
      const c = dm.conv(id);
      if (!c) return;
      c.lastReadAt = now();
      c.unread = 0;
      dmCloud.rpc('dm_read', { p_conversation: id }).catch(() => { /* retry on refresh */ });
    },
    accept(id) {
      return dmCloud.write('dm_accept', { p_conversation: id }, result => dmCloud.mergeConvs([result]));
    },
    decline(id) {
      return dmCloud.write('dm_decline', { p_conversation: id }, () => dmCloud.removeLocal(id));
    },
    block(alias) {
      const pid = dm.byPeer(alias)?.pid || dmCloud.pidOf(alias);
      if (!pid) return false;
      return dmCloud.write('dm_block', { p_public_id: pid }, () => {
        if (!S.dm.blocked.includes(alias)) S.dm.blocked.push(alias);
        (S.dm.blockedPid ||= {})[alias] = pid;
        S.dm.convs = S.dm.convs.filter(c => c.peer !== alias);
      });
    },
    unblock(alias) {
      const pid = S.dm.blockedPid?.[alias];
      if (!pid) return false;
      return dmCloud.write('dm_unblock', { p_public_id: pid }, () => {
        S.dm.blocked = S.dm.blocked.filter(a => a !== alias);
        delete S.dm.blockedPid[alias];
      });
    },
    mute(id) {
      return dmCloud.write('dm_mute', { p_conversation: id }, muted => {
        const c = dm.conv(id);
        if (c) c.muted = muted;
      });
    },
    remove(id) {
      return dmCloud.write('dm_delete', { p_conversation: id }, () => dmCloud.removeLocal(id));
    },
    report(ctx, reason) {
      return dmCloud.write('dm_report', { p_conversation: ctx.conv, p_message: ctx.msg || null, p_reason: reason || 'Something else' });
    }
  },
  api: {
    setDmPref(v) { return dmCloud.write('dm_settings', { p_dm_pref: v, p_read_receipts: null }, () => { S.me.dmPref = v; }); },
    getPublicProfile(alias) { return { ...baseProfile(alias), acceptsDMs: true, ...(dmCloud.prof[alias] || {}) }; }
  },
  actions: {
    'dm-start': a => dmCloud.open(a.dataset.alias), 'dm-open': a => dmCloud.open(a.dataset.alias),
    'share-pick': async a => { const alias = a.dataset.alias; if (!dm.byPeer(alias) && !await dmCloud.start(alias)) return; sendShared(alias); },
    'profile': async (a, e) => { e.stopPropagation(); UI.dmMenu = false; const alias = a.dataset.alias; if (!alias || alias === '@me') return; const pid = dmCloud.pidOf(alias);
      if (pid) await cohortCloud.call(async () => { const p = await dmCloud.rpc('public_profile', { p_public_id: pid }); if (p) dmCloud.prof[alias] = { helped: p.helped, proven: p.proven, acceptsDMs: p.acceptsDMs, cohorts: p.cohorts }; });
      profileSheet(alias); },
    'dm-receipts': async a => {
      const on = !S.dm.receipts;
      if (!await dmCloud.write('dm_settings', { p_dm_pref: null, p_read_receipts: on })) return;
      S.dm.receipts = on;
      a.setAttribute('aria-checked', on);
      toast(on ? 'Read receipts on' : 'Read receipts off');
    }
  },
  async open(alias) { if (!dm.byPeer(alias) && !await dmCloud.start(alias)) return; openConv(alias); }
};
const cohortRpcAlias = alias => cohortCloud.rpc('alias_change', { p_alias: alias });

/* =====================================================================
   SIMULATION (demo only) — DELETE when Supabase Realtime is wired
   ===================================================================== */
const LINES = { ahead: ['Been exactly here. Focus on the one thing they actually score.', 'From one stage ahead: it gets clearer once you submit. Keep going.', 'Happy to share what worked for me. Ask anything.'],
  same: ['Same stage, same stress. Rooting for you.', 'Following. I have the same question.'], any: ['This is really useful, thank you.', 'Would love an update when you hear back!'] };
function simReply(postId, parentId, delay) {
  if (!CONFIG.demo) return ;
  const alias = genAlias();
  setTimeout(() => { if (!post(postId)) return; UI.typing = { postId, alias }; if (route().v === 'post' && route().id === postId && !busyTyping()) render();
    setTimeout(() => { const p = post(postId); UI.typing = null; if (!p) return;
      const ahead = Math.random() < .55, st = Math.min(4, p.stage + (ahead ? 1 : 0));
      const c = { id: uid(), alias, stage: st, body: pick(ahead ? LINES.ahead : Math.random() < .5 ? LINES.same : LINES.any), createdAt: now(), helped: 1, myHelped: false, replies: [], proven: ahead && Math.random() < .3 };
      const parent = parentId ? findC(p.comments, parentId) : null; (parent ? parent.replies : p.comments).push(c);
      if ((parent || p).alias === '@me') { pushNotif({ alias, postId, text: (parent ? 'replied to your comment' : 'replied to your post') + ` · ${stageName(opp(p.cohort), st)}`, preview: c.body }); toast(alias + ' replied', 'cmt'); }
      persist(); UI.fresh = c.id; if (route().v === 'post' && !busyTyping()) render(); else renderShell(route()); }, 2600); }, delay);
}
const DM_LINES = ['That makes sense. How far along are you with it?', 'Happy to help. Send it over when you\'re ready.', 'I had the same worry last cycle. It worked out.', 'Good luck! Keep me posted.', 'Yes, do that. Keep it specific.'];
function simPeer(id) {
  if (!CONFIG.demo) return ;
  if (UI.dmPending[id]) return; UI.dmPending[id] = true;
  const setStatus = st => { const c = dm.conv(id); if (!c) return; c.messages.forEach(m => { if (m.from === '@me' && m.status !== 'seen') m.status = st; }); persist(); dmRefresh(); };
  setTimeout(() => setStatus('delivered'), 900);
  setTimeout(() => { setStatus('seen'); UI.dmTyping[id] = true; dmRefresh(); }, 2600 + Math.random() * 1500);
  setTimeout(() => { delete UI.dmTyping[id]; UI.dmPending[id] = false; const c = dm.conv(id); if (!c) return;
    const m = { id: uid(), from: c.peer, body: pick(DM_LINES), at: now(), status: 'seen', reactions: {} };
    const lastMine = [...c.messages].reverse().find(x => x.from === '@me' && !x.deleted); if (lastMine && Math.random() < .35) lastMine.reactions[pick(['heart', 'thumb', 'bulb'])] = [c.peer];
    c.messages.push(m); persist(); UI.dmFresh = m.id;
    const r = route(); if (!(r.v === 'messages' && r.id === id) && !c.muted) { toast(`${c.peer}: ${m.body.slice(0, 44)}${m.body.length > 44 ? '…' : ''}`, 'msg'); pushNotif({ alias: c.peer, conv: id, text: 'sent you a message', preview: m.body }); }
    dmRefresh(); }, 6000 + Math.random() * 2500);
}
function simRequest(id) {
  if (!CONFIG.demo) return ;
  setTimeout(() => { const c = dm.conv(id); if (!c || c.status !== 'request_out') return;
    c.status = 'active'; c.messages.forEach(m => { if (m.from === '@me') m.status = 'delivered'; }); persist(); toast(`${c.peer} accepted your message request`, 'check');
    const r = route(); if (r.v === 'messages' && r.id === id && !busyTyping()) render(); else dmRefresh(); simPeer(id); }, 7000);
}
const LIVE = [['Question', 'Anyone heard back yet?', 'Portal still says "under review". Is that normal at this point?'], ['Debrief', 'Quick debrief while it\'s fresh', 'Mostly motivation and one technical question. Be ready to explain your project in 2 minutes.'],
  ['Advice', 'Don\'t leave referee requests to the last week', 'Two of mine took 10 days. Send the request with your CV and a one-paragraph summary.']];
function cohortTick() {
  if (!CONFIG.demo) return ;
  if (!CONFIG.demo || !signedIn() || !S.me || document.hidden) return;
  const ids = joinedIds(), pool = ids.length ? ids : S.opps.map(o => o.id), r = Math.random(), v = route();
  if (r < .25 && S.incoming.length < 4) { const id = pick(pool), [kind, title, body] = pick(LIVE), ms = myStage(id) ?? 1;
    S.incoming.push({ id: uid(), cohort: id, alias: genAlias(), stage: Math.min(4, ms + (Math.random() < .6 ? 1 : 0)), kind, title, body, createdAt: now(), reactions: { helped: 0, same: 0, been: 0 }, mine: { helped: false, same: false, been: false }, comments: [], saved: false, hidden: false, anon: false, proven: false });
    persist(); if (v.p === 'cohorts' && v.v === 'home' && !busyTyping() && !modalOpen()) render();
  } else if (r < .37) { const conv = pick(dm.visible().filter(c => c.status === 'active' && !UI.dmPending[c.id])); if (conv && dm.last(conv)?.from === '@me') simPeer(conv.id);
  } else if (r < .7) { const id = pick(pool), o = opp(id), from = Math.floor(Math.random() * 4); if (o.dist[from] > 0) { o.dist[from]--; o.dist[from + 1]++; }
    S.pulse.push({ alias: genAlias(), opp: id, stage: from + 1, at: now() }); if (S.pulse.length > 30) S.pulse.shift(); persist(); const el = $('#pulse'); if (el) el.innerHTML = pulseHTML();
  } else { const p = pick(S.posts.filter(visiblePost)); if (!p) return; const k = pick(['helped', 'helped', 'same', 'been']); p.reactions[k] += 1 + Math.floor(Math.random() * 3); persist();
    const b = document.querySelector(`[data-action="react"][data-id="${p.id}"][data-k="${k}"]`); if (b) { b.querySelector('.n').textContent = kfmt(p.reactions[k]); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } }
}

/* =====================================================================
   ACTIONS
   ===================================================================== */
const curConv = () => { const r = route(); return r.v === 'messages' && r.id ? dm.conv(r.id) : null; };
async function sendShared(alias) {
  const c = dm.byPeer(alias) || dm.start(alias); if (!c) { toast('Can\'t message ' + alias, 'lock'); return; }
  if (c.status === 'request_out' && c.messages.some(m => m.from === '@me')) { toast('Wait for ' + alias + ' to accept your request', 'clock'); return; }
  if (c.status === 'request_in') { toast('Accept ' + alias + '\'s request first', 'inbox'); return; }
  const m = await dm.send(c.id, '', { shared: sharePost }); if (!m) return; UI.dmFresh = m.id; closeModal(); toast('Sent to ' + alias, 'send');
  if (CONFIG.demo) { if (c.status === 'request_out') simRequest(c.id); else simPeer(c.id); }
  if (route().v === 'messages') dmRefresh(); else renderShell(route());
}
function dmBurst(mid) { const b = document.querySelector(`#m-${mid} .bub`); if (!b || reduceMotion) return; const x = document.createElement('span'); x.className = 'burst'; x.innerHTML = I.heart; b.appendChild(x); setTimeout(() => x.remove(), 700); }
/* v6: lively reaction feedback (CSS in styles.css "livelier Cohorts reactions") */
function reactFX(btn, on, count) {
  btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on);
  const n = btn.querySelector('.n'); n.textContent = kfmt(count);
  btn.classList.remove('fx-on', 'fx-off', 'pop'); n.classList.remove('roll-up', 'roll-dn'); void btn.offsetWidth;
  btn.classList.add(on ? 'fx-on' : 'fx-off'); n.classList.add(on ? 'roll-up' : 'roll-dn');
  clearTimeout(btn._fx); btn._fx = setTimeout(() => btn.classList.remove('fx-on', 'fx-off'), 650);
}
const reRender = fn => (a, e) => { fn(a, e); render(); };
Object.assign(ACTIONS, {
  'c-onboard': () => onboarding(),
  'c-demo': () => { signInAs('member@scholarsgram.demo', { role: 'member' }); persist(); UI.obShown = true; toast('Signed in as demo member', 'checkCircle'); render(); onboarding(); },
  'c-kind': a => { $('#pKind').value = a.dataset.kind; $$('#modalRoot [data-kind]').forEach(x => x.classList.toggle('on', x === a)); },
  'c-track': a => { const o = opp(a.dataset.id), it = S.hubItems.find(x => x.opp === o.id && x.type === 'opportunity');
    const app = trApi.save({ title: o.name, org: o.org, category: o.type, status: S.journey[o.id] ? ['planning', 'preparing', 'submitted', 'interview', 'offer'][S.journey[o.id].stage] : 'planning', priority: 2, deadline: o.deadline, cohortId: o.id, hubId: it?.id });
    generatePipeline(app); persist(); toast('Added to your tracker', 'tracker'); render(); },
  /* DMs */
  'dm-new': () => newMessageModal(),
  'dm-start': a => openConv(a.dataset.alias), 'dm-open': a => openConv(a.dataset.alias),
  'dm-tab': reRender(a => { UI.dmTab = a.dataset.t; }),
  'dm-sel': a => { UI.dmSel = UI.dmSel === a.dataset.id ? null : a.dataset.id; dmRefresh(); },
  'dm-react': async a => { const c = curConv(), on = await dm.react(c.id, a.dataset.id, a.dataset.k); UI.dmSel = null; dmRefresh(); if (on && a.dataset.k === 'heart') dmBurst(a.dataset.id); },
  'dm-reply': a => { UI.dmReply = a.dataset.id; UI.dmEdit = null; UI.dmSel = null; dmRefresh(); $('#dmBox')?.focus(); },
  'dm-copy': a => { const m = curConv().messages.find(x => x.id === a.dataset.id); UI.dmSel = null; dmRefresh();
    (navigator.clipboard ? navigator.clipboard.writeText(m.body) : Promise.reject()).then(() => toast('Copied', 'copy'), () => toast('Copy not available')); },
  'dm-edit': a => { const m = curConv().messages.find(x => x.id === a.dataset.id); UI.dmEdit = a.dataset.id; UI.dmReply = null; UI.dmSel = null; dmRefresh(); const ta = $('#dmBox'); if (ta) { ta.value = m.body; grow(ta); ta.focus(); } },
  'dm-unsend': a => { const c = curConv(); UI.dmSel = null; confirmModal({ title: 'Unsend message?', body: `It will be removed for you and ${esc(c.peer)}.`, ok: 'Unsend', danger: true }, async () => { if (await dm.unsend(c.id, a.dataset.id) === false) return; dmRefresh(); toast('Message unsent', 'undo'); }); },
  'dm-report-msg': a => { const c = curConv(); UI.dmSel = null; reportModal({ kind: 'message', label: 'message', alias: c.peer, conv: c.id, msg: a.dataset.id }); },
  'dm-cancel-ctx': () => { const c = curConv(), was = UI.dmEdit; UI.dmReply = null; UI.dmEdit = null; dmRefresh(); if (was) { const ta = $('#dmBox'); ta.value = UI.drafts[c.id] || ''; grow(ta); } },
  'dm-menu': (a, e) => { e.stopPropagation(); const c = curConv(); UI.dmMenu = !UI.dmMenu; const h = a.closest('.more-menu'); h.querySelector('.dd')?.remove(); if (UI.dmMenu) h.insertAdjacentHTML('beforeend', dmMenuHTML(c)); },
  'dm-mute': async () => { const c = curConv(); UI.dmMenu = false; const result = await dm.mute(c.id); if (!CONFIG.demo && !result) return; toast(c.muted ? `Muted ${c.peer}` : `Unmuted ${c.peer}`, c.muted ? 'bellOff' : 'bell'); $('.dt-head .dd')?.remove(); dmRefresh(); },
  'dm-report': () => { const c = curConv(); UI.dmMenu = false; reportModal({ kind: 'conversation', label: c.peer, alias: c.peer, conv: c.id }); },
  'dm-block': () => { const c = curConv(), al = c.peer; UI.dmMenu = false; confirmModal({ title: `Block ${al}?`, body: 'They won\'t be able to message you or see that you blocked them. You can unblock in Profile.', ok: 'Block', danger: true }, async () => { if (await dm.block(al) === false) return; toast(`Blocked ${al}`, 'block'); nav('#/messages'); }); },
  'dm-delete': () => { const c = curConv(); UI.dmMenu = false; confirmModal({ title: 'Delete conversation?', body: 'This removes it for you only.', ok: 'Delete', danger: true }, async () => { if (await dm.remove(c.id) === false) return; toast('Conversation deleted', 'trash'); nav('#/messages'); }); },
  'dm-accept': async () => { const c = curConv(); if (await dm.accept(c.id) === false) return; UI.dmTab = 'chats'; toast(`You can now chat with ${c.peer}`, 'check'); render(); },
  'dm-decline': async () => { if (await dm.decline(curConv().id) === false) return; toast('Request declined'); nav('#/messages'); },
  'dm-warn-send': () => { const c = curConv(); if (c) c.shareOk = true; if ($('#dmNoRemind')?.checked) S.dm.shareReminder = false; persist(); UI.dmWarnOk = true; submitForm($('[data-form="dm"]')); },
  'dm-warn-edit': () => { $('#dmWarn').innerHTML = ''; $('#dmBox').focus(); },
  'dm-pref': async a => { if (await api.setDmPref(a.dataset.v) === false) return; toast('Message settings saved', 'check'); render(); },
  'dm-share-remind': a => { S.dm.shareReminder = S.dm.shareReminder === false; persist(); a.setAttribute('aria-checked', S.dm.shareReminder); toast(S.dm.shareReminder ? 'Reminder on' : 'Reminder off'); },
  'dm-receipts': a => { S.dm.receipts = !S.dm.receipts; persist(); a.setAttribute('aria-checked', S.dm.receipts); toast(S.dm.receipts ? 'Read receipts on' : 'Read receipts off'); },
  'unblock': async a => { if (await dm.unblock(a.dataset.alias) === false) return; toast('Unblocked ' + a.dataset.alias); render(); },
  'share-dm': (a, e) => { e.stopPropagation(); UI.menu = null; shareModal(a.dataset.id); },
  'share-pick': a => sendShared(a.dataset.alias),
  /* posts */
  'react': (a, e) => { e.stopPropagation(); const p = post(a.dataset.id), k = a.dataset.k; if (k === 'been' && !canBeen(p) && !p.mine.been) return;
    api.react(p.id, k); reactFX(a, p.mine[k], p.reactions[k]); },
  'help-c': a => { const c = api.helpComment(route().id, a.dataset.id); reactFX(a, c.myHelped, c.helped); },
  'compose': a => composer(a.dataset.cohort, a.dataset.kind),
  'profile': (a, e) => { e.stopPropagation(); UI.dmMenu = false; profileSheet(a.dataset.alias); },
  'sort': reRender(a => { S.sort = a.dataset.s; persist(); }),
  'disc-type': reRender(a => { UI.discType = a.dataset.t; }),
  'room-stage': reRender(a => { UI.roomStage = a.dataset.s; }),
  'csort': reRender(a => { S.cSort = a.dataset.s; persist(); }),
  'menu': (a, e) => {
    e.stopPropagation();
    if (UI.menu === a.dataset.id) { closeCohortPostMenu(true); return; }
    closeCohortPostMenu();
    const p = post(a.dataset.id);
    if (!p) return;
    UI.menu = p.id;
    a.setAttribute('aria-expanded', 'true');
    a.insertAdjacentHTML('afterend', cohortPostMenuHTML(p, p.alias === '@me'));
    openRenderedCohortPostMenu();
    $('.cohort-post-menu [role="menuitem"]')?.focus({preventScroll:true});
  },
  'save': reRender((a, e) => { e.stopPropagation(); UI.menu = null; toast(api.toggleSave(a.dataset.id) ? 'Saved' : 'Removed from saved', 'save'); }),
  'hide': a => { UI.menu = null; api.hide(a.dataset.id); toast('Post hidden', 'eyeOff'); if (route().v === 'post') nav('#/cohorts'); else render(); },
  'report': a => { UI.menu = null; const p = post(a.dataset.id); reportModal({ kind: 'post', label: 'post', id: p.id }); },
  'delete': a => { UI.menu = null; render(); confirmModal({ title: 'Delete this post?', body: 'Replies will be removed too.', ok: 'Delete', danger: true }, () => { api.deletePost(a.dataset.id); toast('Deleted', 'trash'); nav('#/cohorts'); }); },
  'share': (a, e) => { e.stopPropagation(); UI.menu = null; const url = location.href.split('#')[0] + '#/cohorts/post/' + a.dataset.id; closeModal();
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('Link copied', 'link'), () => toast('Link: ' + url)); render(); },
  'quick-join': (a, e) => { e.stopPropagation(); api.joinCohort(a.dataset.id, 0); toast('Joined ' + opp(a.dataset.id).name + '. Set your stage inside.', 'check'); nav('#/cohorts/c/' + a.dataset.id); },
  'join': reRender(a => { const s = +($('#joinStage')?.value || 0); api.joinCohort(a.dataset.id, s); const t = S.apps.find(x => x.cohortId === a.dataset.id); if (t) t.cohortId = a.dataset.id; toast('Joined at ' + stageName(opp(a.dataset.id), s), 'check'); }),
  'leave': a => confirmModal({ title: 'Leave this cohort?', body: 'Your posts stay. Your stage is removed from the counts.', ok: 'Leave' }, () => { api.leaveCohort(a.dataset.id); toast('Left cohort'); render(); }),
  'stage': reRender(a => { const id = a.dataset.id, s = +a.dataset.s, o = opp(id), prev = myStage(id); if (s === prev) return; api.setStage(id, s);
    if (s > prev) { const tips = S.posts.filter(p => p.cohort === id && p.stage > s).length; toast(`Moved to ${stageName(o, s)}` + (tips ? `. ${tips} post${tips > 1 ? 's' : ''} from people ahead` : ''), 'up'); } else toast('Stage updated'); }),
  'outcome': reRender(a => { api.setOutcome(a.dataset.id, a.dataset.o || null); if (a.dataset.o === 'passed') toast('Congratulations! Your advice here now carries the Proven mark.', 'award'); }),
  'new-cohort': () => newCohort(),
  'load-new': () => { const ids = joinedIds(), take = ids.length ? S.incoming.filter(p => ids.includes(p.cohort)) : S.incoming.slice();
    S.posts.unshift(...take.reverse()); S.incoming = S.incoming.filter(p => !take.includes(p)); S.sort = 'new'; persist(); window.scrollTo({ top: 0, behavior: 'smooth' }); render(); },
  'collapse': reRender(a => { const c = findC(post(route().id).comments, a.dataset.id); if (c) { c.collapsed = !c.collapsed; persist(); } }),
  'reply': a => { UI.replyTo = UI.replyTo === a.dataset.id ? null : a.dataset.id; render(); },
  'cancel-reply': reRender(() => { UI.replyTo = null; }),
  'focus-comment': () => { const b = $('#cBox'); if (b) b.focus(); },
  'realias': a => { const old = S.me.alias; rollAliasUI(a, '#meAlias', '#meAv', f => { api.setAlias(f); toast(old + ' is now ' + f, 'sparkle'); setTimeout(render, 700); }); }
});
FORMS.dm = async f => {
  const c = curConv(), ta = $('#dmBox'); if (!c || !ta) return; const body = ta.value.trim(); if (!body) return;
  if (!UI.dmWarnOk && S.dm.shareReminder !== false && !(c.shareOk)) { const hit = privacyHit(body);
    if (hit) { $('#dmWarn').innerHTML = `<div class="guard share" role="alert">${I.users}<div><b>Sharing ${hit} with ${esc(c.peer)}?</b><div class="sub">Great if you've built trust. Once sent, ${esc(c.peer)} can see it even if you unsend later.</div>
      <div class="acts"><button type="button" class="btn btn-primary btn-sm" data-action="dm-warn-send">Share</button><button type="button" class="btn btn-ghost btn-sm" data-action="dm-warn-edit">Edit</button>
      <label class="toggle" style="margin-left:auto"><input type="checkbox" id="dmNoRemind"> Don't remind me again</label></div></div></div>`; return; } }
  UI.dmWarnOk = false; $('#dmWarn').innerHTML = '';
  if (f.dataset.sending) return;
  f.dataset.sending = '1';
  const editing = UI.dmEdit, reply = UI.dmReply;
  let message;
  try {
    if (editing) {
      if (await dm.edit(c.id, editing, body) === false) return;
    } else {
      message = await dm.send(c.id, body, reply ? { replyTo: reply } : {});
      if (!message) return;
    }
  } finally { delete f.dataset.sending; }
  if (UI.drafts[c.id]?.trim() === body) delete UI.drafts[c.id];
  if (curConv()?.id !== c.id) return;
  if (UI.dmEdit === editing) UI.dmEdit = null;
  if (UI.dmReply === reply) UI.dmReply = null;
  const boxNow = $('#dmBox');
  if (boxNow?.value.trim() === body) { boxNow.value = ''; grow(boxNow); }
  if (editing) { dmRefresh(); toast('Message edited', 'edit'); return; }
  UI.dmFresh = message.id;
  if (c.status === 'request_out') { render(); if (CONFIG.demo) simRequest(c.id); } else { dmRefresh(); if (CONFIG.demo) simPeer(c.id); }
  const box = $('#dmMsgs'); if (box) box.scrollTop = box.scrollHeight; $('#dmBox')?.focus();
};
FORMS.comment = FORMS.reply = f => {
  const ta = f.querySelector('textarea'), body = ta.value.trim(); if (!body) { ta.focus(); toast('Write something first'); return; }
  const p = post(route().id); if (!p) return;
  const c = api.addComment(p.id, f.dataset.form === 'reply' ? f.dataset.id : null, body); UI.replyTo = null; UI.fresh = c.id; render();
  if (CONFIG.demo && Math.random() < .7) simReply(p.id, c.id, 4500 + Math.random() * 5000);
};
Object.assign(CHANGES, {
  'c-type': el => { S.typeFilter = el.value; persist(); render(); },
  'c-sync': el => { const j = S.journey[el.dataset.id]; if (j) { j.sync = el.checked; persist(); toast(el.checked ? 'Stage will follow your tracker' : 'Stage sync off', 'refresh'); } }
});
let cQT;
Object.assign(INPUTS, {
  'c-q': el => { clearTimeout(cQT); cQT = setTimeout(() => { UI.cq = el.value.trim(); const pos = el.selectionStart; render(); const n = $('#cq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 180); },
  'dm-q': el => { UI.dmQ = el.value; $('#dmRows').innerHTML = rowsHTML(); },
  'nm-q': el => { $('#nmList').innerHTML = candHTML(el.value); if (typeof dmCloud !== 'undefined' && !CONFIG.demo) { clearTimeout(nmTimer); nmTimer = setTimeout(() => dmCloud.search(el.value), 250); } },
  'sh-q': el => { $('#shList').innerHTML = candHTML(el.value, 'share-pick'); }
});
document.addEventListener('dblclick', e => {
  const b = e.target.closest('.bub[data-id]'), c = curConv(); if (!b || !c || b.classList.contains('deleted')) return;
  e.preventDefault(); window.getSelection()?.removeAllRanges(); const mid = b.dataset.id, m = c.messages.find(x => x.id === mid);
  UI.dmSel = null; if (!(m.reactions.heart || []).includes('@me')) dm.react(c.id, mid, 'heart'); dmRefresh(); dmBurst(mid);
});

function adultModal() {
  modal(`<div class="modal narrow" role="dialog" aria-modal="true" aria-labelledby="adT"><div class="m-body" style="padding:24px 20px 8px">
    <h3 id="adT" style="font-size:17px;margin-bottom:6px">Before you continue</h3><p class="sub" style="font-size:14px;margin:0 0 12px">Cohorts and messages are for adults only.</p>
    <label class="toggle consent"><input type="checkbox" id="adA"> <span><b>I confirm I am 18 or older.</b></span></label>
    <label class="toggle consent" style="margin-top:8px"><input type="checkbox" id="adR"> <span>I agree to the <a href="#/legal/guidelines" data-action="legal" data-doc="guidelines">Community Guidelines</a>.</span></label>
    <div class="err" id="adErr" role="alert"></div></div>
    <div class="m-foot" style="border:0;justify-content:flex-end"><a class="btn btn-ghost" href="#/tracker">Back to tracker</a><button type="button" class="btn btn-primary" data-action="adult-ok">Continue</button></div></div>`);
}
ACTIONS['adult-ok'] = () => { if (!$('#adA').checked || !$('#adR').checked) { $('#adErr').textContent = !$('#adA').checked ? 'Cohorts is only for people aged 18 and over.' : 'Please agree to the Community Guidelines.'; return; }
  Object.assign(S.account, { adultConfirmed: true, guidelinesAt: now(), eligible: true, eligibleAt: now() }); persist(); closeModal(); render(); };
