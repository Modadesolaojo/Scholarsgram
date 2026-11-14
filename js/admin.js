/* =====================================================================
   ScholarsGram v6 · admin.js — restricted /admin (Admin Insights v2)
   Overview · ApplyTracker · Hub review · Cohorts · Users · Moderation
   Aggregates only. No private application contents, no emails, no DMs
   except messages someone explicitly reported.
   The server must verify the admin role; this UI check is cosmetic.
   ===================================================================== */

function seedReports() {
  if (!CONFIG.demo) return [];
  return [
    { id: 'rp-seed1', kind: 'message', targetId: null, reason: 'Scam or asking for money', alias: 'QuickVisa99', at: now() - 3 * H, status: 'open',
      snapshot: { messages: [{ body: 'I can process your visa and admission in 2 weeks. Pay the registration fee to this account and send your passport scan.', at: now() - 4 * H }] } },
    { id: 'rp-seed2', kind: 'post', targetId: null, reason: 'Reveals someone\'s identity', alias: 'RestlessOwl31', cohort: 'chevening-27', at: now() - 7 * H, status: 'open',
      snapshot: { title: 'Does anyone know the girl from Unilag who got in last year?', body: 'She posted her essay online, her name is on it. Can someone find her number?' } }
  ];
}
/* deterministic synthetic aggregates (demo). Production: server-side views. */
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function adminData() {
  if (!CONFIG.demo) return admCloud.d;
  const r = rng(42 + (UI.admSeed || 0)), days = 30;
  const signups = Array.from({ length: days }, (_, i) => Math.round(28 + i * 1.1 + r() * 22 + (i % 7 === 5 ? 14 : 0)));
  const created = signups.map(v => Math.round(v * (2.2 + r())));
  const updated = created.map(v => Math.round(v * (2.6 + r() * 1.4)));
  const base = 3880, users = base + signups.reduce((a, b) => a + b, 0);
  return { signups, created, updated, users, verified: Math.round(users * .79), eligible: Math.round(users * .62), pseudonyms: Math.round(users * .35),
    apps: 18420 + created.reduce((a, b) => a + b, 0), dmConvs: 1240 + Math.round(r() * 80), posts7: 610 + Math.round(r() * 60),
    byCat: { scholarship: 9120, admission: 6480, job: 5210, grant: 1130, general: 840 }, byStatus: { planning: 5400, preparing: 6900, submitted: 3100, awaiting: 2300, interview: 1450, offer: 980, waitlisted: 310, rejected: 2020, withdrawn: 260 } };
}
function barsSVG(series, colors, labels) {
  const n = series[0].length, W = 640, Hh = 150, pad = 18, gw = (W - pad) / n, bw = Math.max(2, (gw - 3) / series.length);
  const max = Math.max(1, ...series.flat());
  let out = '';
  for (let i = 0; i < n; i++) series.forEach((s, k) => { const h = s[i] / max * (Hh - pad - 4);
    out += `<rect x="${pad + i * gw + k * bw}" y="${Hh - pad - h}" width="${bw - 1}" height="${h}" rx="2" class="${colors[k]}" style="fill:var(--c)"><title>${labels[i]}: ${s[i]}</title></rect>`; });
  const ticks = [0, Math.floor(n / 2), n - 1].map(i => `<text x="${pad + i * gw}" y="${Hh - 4}">${labels[i]}</text>`).join('');
  return `<svg class="bars-svg" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Bar chart">${out}${ticks}</svg>`;
}
/* ---------- What people are tracking (aggregate, privacy-safe) ----------
   Production: a security-definer view grouping applications by hub_item_id, then cohort_id,
   then normalised title; returns counts per status and per week only, never per-user rows. */
const normTitle = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|of|and|for|20\d\d|programme|program)\b/g, ' ').replace(/\s+/g, ' ').trim();
function trackingData() {
  if (!CONFIG.demo) return (admCloud.tracking || []).map(e => ({ ...e, st: { ...Object.fromEntries(STATUSES.map(([k]) => [k, 0])), ...e.st } }));
  const r = rng(7 + (UI.admSeed || 0));
  const map = new Map();
  const add = (key, name, org, category, linked) => { if (!map.has(key)) map.set(key, { key, name, org, category, linked, n: 0, st: Object.fromEntries(STATUSES.map(([k]) => [k, 0])), new7: 0, prev7: 0 }); return map.get(key); };
  const SIZE = { 'mcf-edinburgh': 412, 'chevening-27': 368, 'erasmus-27': 241, 'cam-mphil': 96, 'msc-energy': 143, 'fmcg-grad': 287, 'data-analyst': 205, 'energy-intern': 118 };
  const mix = { planning: .18, preparing: .34, submitted: .14, awaiting: .1, interview: .08, offer: .04, waitlisted: .02, rejected: .08, withdrawn: .02 };
  if (CONFIG.demo) {
    S.opps.forEach(o => { const e = add('c:' + o.id, o.name, o.org, o.type, 'cohort'); seedRow(e, SIZE[o.id] || 30 + Math.round(r() * 120), r, mix); });
    hubPublished().filter(i => i.type === 'opportunity' && !i.opp).forEach(i => { const e = add('h:' + i.id, i.title, i.org, i.oppType || 'general', 'hub'); seedRow(e, 12 + Math.round(r() * 90), r, mix); });
    [['Commonwealth Shared Scholarship', 'UK universities', 'scholarship', 177], ['Gates Cambridge Scholarship', 'University of Cambridge', 'scholarship', 134], ['DAAD EPOS', 'DAAD', 'scholarship', 88],
     ['MasterCard Scholars at Toronto', 'University of Toronto', 'scholarship', 61], ['NNPC/Total graduate trainee', 'Energy sector', 'job', 49], ['Rhodes Scholarship', 'Rhodes Trust', 'scholarship', 3]]
      .forEach(([n, o, c, k]) => { const e = add('t:' + normTitle(n), n, o, c, 'title'); seedRow(e, k, r, mix); });
  }
  S.apps.forEach(a => { const key = a.hubId ? 'h:' + a.hubId : a.cohortId ? 'c:' + a.cohortId : 't:' + normTitle(a.title);
    const e = add(key, a.title, a.org, a.category, a.hubId ? 'hub' : a.cohortId ? 'cohort' : 'title'); e.n++; e.st[a.status]++; if (now() - a.createdAt < 7 * D) e.new7++; });
  return [...map.values()];
}
function seedRow(e, n, r, mix) {
  if (!CONFIG.demo) return ;
  e.n += n; let left = n;
  STATUSES.forEach(([k], i) => { const v = i === STATUSES.length - 1 ? left : Math.min(left, Math.round(n * mix[k] * (.7 + r() * .6))); e.st[k] += v; left -= v; });
  e.new7 += Math.round(n * (.05 + r() * .18)); e.prev7 += Math.round(n * (.05 + r() * .14));
}
const stackBar = st => { const t = Object.values(st).reduce((a, b) => a + b, 0) || 1;
  return `<div class="mini-stack" role="img" aria-label="Status mix">${STATUSES.map(([k, l, c]) => st[k] ? `<i class="${c}" style="width:${st[k] / t * 100}%;background:var(--c)" title="${l}: ${st[k]}"></i>` : '').join('')}</div>`; };
function trackingSection(limit) {
  const all = trackingData(), q = (UI.admTq || '').toLowerCase(), cat = UI.admTcat || 'all', sort = UI.admTsort || 'n';
  let L = all.filter(e => (cat === 'all' || e.category === cat) && (!q || (e.name + ' ' + e.org).toLowerCase().includes(q)));
  const small = L.filter(e => e.n < 5).length; if (UI.admTsmall === false) L = L.filter(e => e.n >= 5);
  L.sort(sort === 'new' ? (a, b) => b.new7 - a.new7 : sort === 'offer' ? (a, b) => b.st.offer / b.n - a.st.offer / a.n : (a, b) => b.n - a.n);
  const total = all.reduce((s, e) => s + e.n, 0);
  if (limit) { const top = L.slice(0, limit), max = Math.max(1, ...top.map(e => e.n));
    return `<section class="card chart-card"><div class="panel-head"><h3>Most tracked right now</h3><a class="hub-link" href="#/admin/tracking">See all</a></div>
      <div class="top-track">${top.map(e => `<div class="tt"><span class="trk-name" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(e.name)}</span><span class="big-num">${cnt(e.n)}</span><div class="bar ${CATS[e.category]?.c || 'c-slate'}"><i style="width:${e.n / max * 100}%;background:var(--c)"></i></div></div>`).join('')}</div></section>`; }
  const trend = e => { if (!e.prev7) return e.new7 ? '<span class="trend up">new</span>' : ''; const d = Math.round((e.new7 - e.prev7) / e.prev7 * 100); return `<span class="trend ${d >= 0 ? 'up' : 'dn'}">${d >= 0 ? '+' : ''}${d}%</span>`; };
  return `<div class="kpis">${kpi('c-brand', 'tracker', 'Applications tracked', kfmt(total), `${all.length} distinct opportunities`)}${kpi('c-sun', 'target', 'Top opportunity', all.length ? cnt(Math.max(...all.map(e => e.n))) : 0, esc((all.sort((a, b) => b.n - a.n)[0] || {}).name || '—'))}${kpi('c-mint', 'sparkle', 'Added in 7 days', kfmt(all.reduce((s, e) => s + e.new7, 0)), 'new tracker entries')}</div>
    <div class="filters"><label class="search-in">${I.search}<input type="search" data-input="adm-tq" value="${esc(UI.admTq || '')}" placeholder="Search opportunities" aria-label="Search opportunities"></label>
      <select class="sel" data-change="adm-tcat" aria-label="Category"><option value="all">All categories</option>${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${cat === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
      <select class="sel" data-change="adm-tsort" aria-label="Sort"><option value="n" ${sort === 'n' ? 'selected' : ''}>Most tracked</option><option value="new" ${sort === 'new' ? 'selected' : ''}>Fastest growing</option><option value="offer" ${sort === 'offer' ? 'selected' : ''}>Highest offer share</option></select>
      <button type="button" class="btn btn-ghost btn-sm" data-action="adm-tcsv">${I.sheet}Export CSV</button></div>
    <section class="card chart-card" style="padding:12px 16px"><div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Opportunity</th><th>Category</th><th class="n">Tracking</th><th>Status mix</th><th class="n">Offers</th><th class="n">New 7d</th><th></th></tr></thead><tbody>
      ${L.map(e => `<tr class="trk-row"><td><div class="trk-name">${esc(e.name)}</div><div class="trk-org">${esc(e.org || '')}${e.linked === 'title' ? ' · matched by title' : ''}</div></td><td>${catTag(e.category in CATS ? e.category : 'general')}</td>
        <td class="n"><span class="big-num">${kfmt(e.n)}</span>${e.n < 5 ? ' <span class="tag c-slate" title="Fewer than 5 people track this">under 5</span>' : ''}</td><td>${stackBar(e.st)}</td><td class="n">${kfmt(e.st.offer)}</td><td class="n">${kfmt(e.new7)} ${trend(e)}</td>
        <td>${e.linked !== 'title' ? `<span class="tag c-mint">${e.linked === 'cohort' ? 'Cohort' : 'Hub'}</span>` : e.n >= 25 ? `<button type="button" class="btn btn-ghost btn-sm" data-action="adm-tohub" data-name="${esc(e.name)}" data-org="${esc(e.org || '')}" data-cat="${e.category}">${I.plus}Add to Hub</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>
    ${small ? `<label class="toggle" style="margin-top:10px"><input type="checkbox" data-change="adm-tsmall" ${UI.admTsmall !== false ? 'checked' : ''}> Show ${small} opportunit${small === 1 ? 'y' : 'ies'} with fewer than 5 trackers</label>` : ''}</section>
    <div class="legend" style="margin:-4px 4px 16px">${STATUSES.map(([, l, c]) => `<span class="${c}"><i></i>${l}</span>`).join('')}</div>`;
}
/* ---------- production: every number comes from an admin_* function that checks is_admin() on the server ---------- */
const ADM_LIVE_KEYS = new Set(['adm-refresh', 'adm-win', 'adm-modtab', 'adm-rep', 'adm-tcat', 'adm-tsort', 'adm-tsmall', 'adm-tq', 'adm-tcsv', 'adm-tohub', 'adm-cohort-delete', 'adm-cohort-del', 'adm-alpha-invite',
  'fb-f', 'fb-status', 'fb-csv', 'fb-q', 'sv-feedback',
  'beta-join', 'beta-leave', 'flag-toggle', 'photo-pick', 'photo-remove', 'adm-lib', 'adm-lib-redact', 'adm-jsonl',
  'lib-add', 'lib-mine', 'lib-view', 'lib-adult', 'lib-redact', 'lib-report', 'lib-del', 'lib-f', 'lib-perm', 'lib-file', 'lib-text', 'lib-open']);   // beta + Library: members contribute and read, admins review   // feedback: the Support form and the admin Feedback tab
const admCloud = {
  d: null, tracking: null, cohorts: null, beta: null, libQueue: null, corpus: null, loaded: {}, at: {}, busy: {}, failed: {}, err: '',
  needs: { overview: ['overview', 'feedback'], tracker: ['overview'], users: ['overview'], tracking: ['tracking'], cohorts: ['overview', 'cohorts'], moderation: ['reports', 'audit', 'cohorts'], feedback: ['feedback'], beta: ['beta', 'libqueue', 'libstats'] },
  ready: tab => (admCloud.needs[tab] || []).every(k => admCloud.loaded[k]),
  reset() { Object.assign(admCloud, { d: null, tracking: null, cohorts: null, beta: null, libQueue: null, corpus: null, loaded: {}, at: {}, busy: {}, failed: {}, err: '' }); },
  async fetch(k) {
    const rpc = (n, a) => hubCloud.rpc(n, a);
    if (k === 'overview') { const d = await rpc('admin_overview'); d.byCat = Object.fromEntries(Object.keys(CATS).map(c => [c, d.byCat[c] || 0])); d.byStatus = Object.fromEntries(STATUSES.map(([x]) => [x, d.byStatus[x] || 0])); admCloud.d = d; }
    else if (k === 'tracking') admCloud.tracking = await rpc('admin_tracking');
    else if (k === 'cohorts') admCloud.cohorts = (await rpc('admin_cohorts')).map(c => ({ ...cohortCloud.oppFrom(c), posts: c.posts, fromHub: c.fromHub, members: c.members }));
    else if (k === 'reports') { const [o, c] = await Promise.all([rpc('admin_reports', { p_open: true }), rpc('admin_reports', { p_open: false })]); S.reports = [...o, ...c]; }
    else if (k === 'beta') { const b = await rpc('admin_beta_overview'); S.flags = { library: true, ...b.flags }; admCloud.beta = b; }
    else if (k === 'libqueue') admCloud.libQueue = await rpc('admin_library_queue');
    else if (k === 'libstats') admCloud.corpus = await rpc('admin_library_corpus_stats');
    else if (k === 'feedback') S.feedback = await rpc('feedback_list', { p_limit: 1000 });
    else if (k === 'audit') S.audit = await rpc('admin_audit_list', { p_limit: 100 });
  },
  async load(tab, force) {
    let changed = false;
    for (const k of admCloud.needs[tab] || []) {
      if (admCloud.busy[k] || (!force && Date.now() - (admCloud.failed[k] || 0) < 15000) || (!force && admCloud.loaded[k] && Date.now() - admCloud.at[k] < 30000)) continue;
      admCloud.busy[k] = true; const rev = AUTH_SERVICE.revision;
      try { await admCloud.fetch(k); if (rev !== AUTH_SERVICE.revision) return; admCloud.loaded[k] = true; admCloud.at[k] = Date.now(); admCloud.err = ''; delete admCloud.failed[k]; }
      catch (e) { admCloud.err = hubMsg(e); admCloud.failed[k] = Date.now(); }
      admCloud.busy[k] = false; changed = true;
    }
    if (changed && route().p === 'admin') render();
  },
  async act(fn, tabs) { try { await fn(); await Promise.all(tabs.map(t => admCloud.load(t, true))); } catch (e) { toast(hubMsg(e), 'alert'); } }
};
const admCohortName = id => CONFIG.demo ? opp(id)?.name : (admCloud.cohorts || []).find(c => c.id === id)?.name;
const host = u => { try { return new URL(u).hostname; } catch { return u; } };
const dayLabels = n => Array.from({ length: n }, (_, i) => new Date(now() - (n - 1 - i) * D).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }));
const ADMIN_TABS = [['overview', 'Overview', 'chart'], ['tracking', 'What people track', 'target'], ['tracker', 'ApplyTracker', 'tracker'], ['hub', 'Hub review', 'hub'], ['cohorts', 'Cohorts', 'cohorts'], ['users', 'Users', 'users'], ['moderation', 'Moderation', 'shield'], ['feedback', 'Feedback', 'msg'], ['beta', 'Beta & Library', 'sparkle'], ['invitations', 'Alpha invitations', 'users']];
function adminLeft(r) {
  if (!isAdmin()) return navItem('#/tracker', 'back', 'Back to app', false);
  const pend = hubQueueSubs().filter(s => s.status === 'pending').length, open = S.reports.filter(x => x.status === 'open').length;
    const fbNew = (S.feedback || []).filter(f => f.status === 'new').length, libPend = (CONFIG.demo ? S.library : admCloud.libQueue || []).filter(x => x.status === 'pending').length;
  const badge = { hub: pend, moderation: open, feedback: fbNew, beta: libPend };
  return ADMIN_TABS.map(([k, l, i]) => navItem('#/admin/' + k, i, l, r.v === k, badge[k] ? `<span class="count hot">${badge[k]}</span>` : '')).join('') +
    `<div class="side-label">ScholarsGram</div>` + navItem('#/tracker', 'back', 'Back to app', false) + `<p class="side-note">Not linked publicly. Access is checked on the server for every request.</p>`;
}
const kpi = (c, icon, k, v, d) => `<div class="tile ${c}"><div class="k">${I[icon]}${k}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
const logReview = (sub, to, note) => { S.hubLog.unshift({ id: uid(), at: now(), subId: sub.id, title: sub.fields.title, from: sub.status, to, by: S.account.name || 'Admin', note: note || '' }); };
const audit = (action, target, note = '') => S.audit.unshift({ id: uid(), at: now(), action, target, by: S.account.name || 'Admin', note });

function renderAdmin(r) {
  const m = $('#main');
  if (!signedIn()) { m.innerHTML = `<div class="card restricted"><div class="empty" style="padding:0"><div class="e">${I.lock}</div></div><h2 style="font-size:20px">Restricted</h2><p class="sub" style="font-size:14px">Sign in with an administrator account.</p><button type="button" class="btn btn-primary" data-action="account">Sign in</button></div>`; return; }
  if (!isAdmin()) { m.innerHTML = `<div class="card restricted"><div class="empty" style="padding:0"><div class="e">${I.shield}</div></div><h2 style="font-size:20px">You don't have access</h2><p class="sub" style="font-size:14px">This area is for ScholarsGram administrators. Knowing the address doesn't grant access.</p><a class="btn btn-ghost" href="#/tracker">Back to the app</a></div>`; return; }
  const d = adminData(), tab = ADMIN_TABS.find(t => t[0] === r.v) ? r.v : 'overview';
  const mt = `<div class="mtabs">${ADMIN_TABS.map(([k, l]) => mtab('#/admin/' + k, l, tab === k)).join('')}</div>`;
  const head = (t, s, extra = '') => `<div class="page-head"><div class="ptile">${I[ADMIN_TABS.find(x => x[0] === tab)[2]]}</div><div class="grow"><h1 class="page-title">${t}</h1><p class="page-sub">${s}</p></div>${extra}</div>`;
  const banner = `<div class="adm-banner">${I.lock}Aggregated, anonymised figures${CONFIG.demo ? ' · demo data' : ''}. No individual application contents are shown.</div>`;
  const win = UI.admWin || 7;
  let html = '';
  if (!CONFIG.demo) {
    hubCloud.loadQueue();
    if (tab !== 'hub') {
      admCloud.load(tab);
      if (!admCloud.ready(tab)) { m.innerHTML = mt + head(ADMIN_TABS.find(t => t[0] === tab)[1], '') + (admCloud.err ? errorBox(admCloud.err, 'adm-refresh') : pageLoader('Fetching the latest figures…')); return; }
    }
  }
  if (tab === 'overview') {
    const w = d.signups.slice(-win), labels = dayLabels(30).slice(-win);
    const pend = S.hubSubs.filter(s => s.status === 'pending').length, open = S.reports.filter(x => x.status === 'open').length;
    html = head('Platform overview', 'How ScholarsGram is doing right now.', `<button type="button" class="btn btn-ghost" data-action="adm-refresh">${I.refresh}Refresh</button>`) + banner +
      `<div class="kpis">${kpi('c-brand', 'users', 'Registered users', kfmt(d.users), `${pct(d.verified, d.users)}% verified`)}${kpi('c-mint', 'sparkle', `New in ${win} days`, w.reduce((a, b) => a + b, 0), `${Math.round(w.reduce((a, b) => a + b, 0) / win)} a day`)}
        ${kpi('c-violet', 'tracker', 'Applications tracked', kfmt(d.apps), 'cloud copies only')}${kpi('c-sun', 'hub', 'Hub pending review', pend, pend ? 'needs a reviewer' : 'queue clear')}
        ${kpi('c-rose', 'flag', 'Open reports', open, open ? 'needs moderation' : 'all handled')}${kpi('c-sky', 'cohorts', 'Cohort pseudonyms', kfmt(d.pseudonyms), `${CONFIG.demo ? S.opps.length : d.cohorts} active cohorts`)}</div>
      <section class="card chart-card"><div class="row"><div class="grow" style="flex:1"><h3>Daily sign-ups</h3><p class="sub">New registered accounts per day.</p></div>
        <div class="seg">${[7, 30].map(n => `<button type="button" class="${win === n ? 'on' : ''}" data-action="adm-win" data-n="${n}">${n} days</button>`).join('')}</div></div>${barsSVG([w], ['c-brand'], labels)}</section>
      <div class="two-col"><section class="card chart-card"><h3>Needs attention</h3>
        <button type="button" class="mini-row" data-nav="#/admin/hub"><span class="hub-ico c-sun">${I.hub}</span><span class="grow"><span class="t" style="display:block">${pend} Hub submission${pend === 1 ? '' : 's'} pending</span></span>${I.chev}</button>
        <button type="button" class="mini-row" data-nav="#/admin/moderation"><span class="hub-ico c-rose">${I.flag}</span><span class="grow"><span class="t" style="display:block">${open} open report${open === 1 ? '' : 's'}</span></span>${I.chev}</button></section>
      ${trackingSection(5)}
            <section class="card chart-card"><div class="panel-head"><h3>Feedback</h3><a class="hub-link" href="#/admin/feedback">See all${(S.feedback || []).filter(f => f.status === 'new').length ? ` · ${(S.feedback || []).filter(f => f.status === 'new').length} new` : ''}</a></div>${(S.feedback || []).length ? S.feedback.slice(0, 5).map(f => `<div class="mini-row" style="align-items:flex-start"><span class="tag c-brand">${esc(f.kind)}</span><span class="grow"><span class="t" style="display:block;white-space:normal">${esc(f.msg)}</span><span class="s" style="display:block">${ago(f.at)}</span></span></div>`).join('') : '<p class="sub" style="margin:0">No feedback yet.</p>'}</section>
      <section class="card chart-card"><h3>Hub status</h3>${hbars(Object.entries(SUB_STATUS).map(([k, [l, c]]) => [l, S.hubSubs.filter(s => s.status === k).length + (k === 'published' ? S.hubItems.filter(i => i.status === 'published' && !i.subId).length : 0), c]).filter(x => x[1]), 120)}</section></div>`;
  } else if (tab === 'tracking') {
    html = head('What people are tracking', 'Which opportunities applicants have in their trackers right now. Counts only, never who.') + banner + trackingSection();
  } else if (tab === 'tracker') {
    const labels = dayLabels(30).slice(-win);
    html = head('ApplyTracker', 'Activity across all signed-in cloud copies. Guest data never leaves the device.') + banner +
      `<section class="card chart-card"><div class="row"><div style="flex:1"><h3>Applications created and updated</h3><p class="sub"><span class="tag c-brand">Created</span> <span class="tag c-violet">Updated</span></p></div>
        <div class="seg">${[7, 30].map(n => `<button type="button" class="${win === n ? 'on' : ''}" data-action="adm-win" data-n="${n}">${n} days</button>`).join('')}</div></div>${barsSVG([d.created.slice(-win), d.updated.slice(-win)], ['c-brand', 'c-violet'], labels)}</section>
      <div class="two-col"><section class="card chart-card"><h3>By category</h3>${hbars(Object.entries(d.byCat).map(([k, v]) => [CATS[k].label, v, CATS[k].c]), 100)}</section>
        <section class="card chart-card"><h3>Current status values</h3>${hbars(STATUSES.map(([k, l, c]) => [l, d.byStatus[k], c]), 130)}</section></div>`;
  } else if (tab === 'hub') {
    const Q = hubQueueSubs(), pending = Q.filter(s => s.status === 'pending'), approved = Q.filter(s => s.status === 'approved'), published = Q.filter(s => s.status === 'published');
    const qItem = (s, mode) => { const F = s.fields, T = SUB_TYPES[s.type];
      return `<div class="q-item"><div class="row"><span class="tag ${T.c}">${I[T.icon]}${T.label}</span>${subBadge(s.status)}<span class="spacer"></span><span class="who">${esc(s.submitter)} · verified · ${ago(s.updatedAt)}</span></div>
        <div class="t" style="margin-top:8px">${esc(F.title)}</div>
        <div class="q-body"><div class="sub">${s.type === 'story' ? `About ${esc(F.storyAbout)} · ${esc(F.year)}` : `${esc(F.org)}${F.location ? ' · ' + esc(F.location) : ''}`}${F.deadline ? ' · deadline ' + fmtDate(F.deadline) : ''}${F.eventAt ? ' · ' + fmtDateTime(F.eventAt) : ''}${F.oppType ? ' · ' + CATS[F.oppType]?.label : ''}</div>
                    <div class="d">${esc(F.description)}</div>
          ${s.type === 'story' ? `<div class="adm-story">${F.photo ? `<span class="sc-photo md"><img src="${esc(F.photo)}" alt="Story photo"></span>` : ''}<div class="grow">${F.tip ? `<div><b>Tip:</b> ${esc(F.tip)}</div>` : ''}<div class="sc-chips" style="margin-top:6px">${(F.helped || []).map(k => `<span class="sc-chip">${esc((HELPED.find(h => h[0] === k) || [k, k])[1])}</span>`).join('')}</div>
            <div class="sub" style="margin-top:6px">Name shown: ${F.nameMode === 'first' ? 'first name (' + esc(F.firstName) + ')' : F.nameMode === 'anonymous' ? 'anonymous' : 'pseudonym'} · Consent to show ${F.consent ? 'given' : '<b style="color:var(--rose)">missing</b>'}</div></div></div>` : ''}
          ${F.sourceUrl || F.regUrl ? `<div class="row" style="margin-top:8px">${F.sourceUrl ? `<a class="link-btn" style="color:var(--brand)" href="${esc(F.sourceUrl)}" target="_blank" rel="noopener noreferrer">${I.link}${esc(host(F.sourceUrl))}</a>` : ''}${F.regUrl ? `<a class="link-btn" style="color:var(--brand)" href="${esc(F.regUrl)}" target="_blank" rel="noopener noreferrer">${I.ext}${esc(host(F.regUrl))}</a>` : ''}</div>` : '<div class="err" style="margin-top:6px">No source link provided</div>'}
          ${s.notes?.length ? `<div class="review-note"><b>Previous note</b>${esc(s.notes[s.notes.length - 1].text)}</div>` : ''}</div>
        ${mode === 'published' ? `<div class="q-acts"><a class="btn btn-ghost btn-sm" href="#/hub/item/${CONFIG.demo ? 'pub-' : ''}${s.id}">${I.eye}View</a><button type="button" class="btn btn-ghost btn-sm" data-action="adm-sub" data-id="${s.id}" data-to="archived">${I.archive}Archive</button></div>`
          : `<textarea class="field q-note" id="note-${s.id}" rows="2" maxlength="600" placeholder="Note to the submitter (required for changes or rejection)"></textarea>
          <div class="q-acts">${mode === 'pending' ? `<button type="button" class="btn btn-primary btn-sm" data-action="adm-sub" data-id="${s.id}" data-to="approved">${I.check}Approve</button>` : `<button type="button" class="btn btn-primary btn-sm" data-action="adm-sub" data-id="${s.id}" data-to="published">${I.send}Publish</button>`}
            ${mode === 'pending' ? `<button type="button" class="btn btn-ghost btn-sm" data-action="adm-sub" data-id="${s.id}" data-to="changes_requested">${I.edit}Request changes</button>` : ''}
            <button type="button" class="btn btn-danger btn-sm" data-action="adm-sub" data-id="${s.id}" data-to="rejected">${I.x}Reject</button></div>`}</div>`; };
        html = head('Hub review', 'Events, opportunities and stories waiting for a decision. Pending → Approved → Published.') + featuredAdmin() +
      `<div class="toolbar">${[['pending', `Pending ${pending.length}`], ['approved', `Approved ${approved.length}`], ['published', `Published ${published.length}`], ['history', 'History']].map(([k, l]) => `<button type="button" class="chip ${(UI.admHub || 'pending') === k ? 'on' : ''}" data-action="adm-hubtab" data-t="${k}">${l}</button>`).join('')}</div>` +
      ((UI.admHub || 'pending') === 'history' ? `<section class="card chart-card audit">${S.hubLog.length ? S.hubLog.map(l => `<div class="audit-row"><span class="w">${ago(l.at)}</span><span>${subBadge(l.to)}</span><span><b>${esc(l.title)}</b>${l.note ? ` · ${esc(l.note)}` : ''}<br><span class="faint">by ${esc(l.by)}</span></span></div>`).join('') : '<p class="sub" style="margin:0">No review decisions yet.</p>'}</section>`
        : (() => { const k = UI.admHub || 'pending', L = { pending, approved, published }[k];
          return L.length ? `<section class="card">${L.map(s => qItem(s, k)).join('')}</section>` : emptyBox('checkCircle', k === 'pending' ? 'Nothing waiting for review.' : 'Nothing here.', 'All clear'); })());
    } else if (tab === 'feedback') {
    html = head('Feedback', 'What people told you through Support the vision. Update the status as you act on it.') + feedbackAdmin();
  } else if (tab === 'beta') {
    html = head('Beta & Library', 'Switch beta features on or off for everyone, review Library documents, export the consented training set.') + betaAdmin();
  } else if (tab === 'cohorts') {
    const OP = CONFIG.demo ? S.opps : admCloud.cohorts, members = CONFIG.demo ? OP.reduce((n, o) => n + total(o), 0) : d.memberships;
    html = head('Cohorts', 'Community health, aggregated. Pseudonymous only, no message content.') + banner +
      `<div class="kpis">${kpi('c-violet', 'cohorts', 'Active cohorts', OP.length, 'one per opportunity and cycle')}${kpi('c-brand', 'users', 'Cohort memberships', kfmt(members), 'counted per cohort')}
        ${kpi('c-mint', 'cmt', 'Posts in 7 days', d.posts7, CONFIG.demo ? `${S.posts.length} in this demo` : `${kfmt(d.posts)} in total`)}${kpi('c-sky', 'msg', 'DM conversations', kfmt(d.dmConvs), 'count only')}
        ${kpi('c-rose', 'flag', 'Open reports', CONFIG.demo ? S.reports.filter(x => x.status === 'open').length : d.openReports, 'posts and messages')}${kpi('c-gold', 'block', 'Suspended pseudonyms', CONFIG.demo ? S.suspended.length : d.suspended, 'currently')}</div>
      <section class="card chart-card"><h3>Cohorts</h3><p class="sub">Stage counts under 5 show as "<5" to protect small groups.</p><div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Cohort</th><th>Type</th><th class="n">Members</th><th class="n">Posts</th><th>Stages</th><th>Deadline</th>${CONFIG.demo ? '' : '<th></th>'}</tr></thead><tbody>
        ${OP.map(o => `<tr><td><b>${esc(o.name)}</b></td><td>${TYPES[o.type].label}</td><td class="n">${cnt(total(o))}</td><td class="n">${CONFIG.demo ? S.posts.filter(p => p.cohort === o.id).length : o.posts}</td><td style="min-width:140px">${distBar(o, true)}</td><td>${countdown(o)}</td>${CONFIG.demo ? '' : `<td>${o.general ? '<span class="tag c-slate">General room</span>' : `<button type="button" class="btn btn-danger btn-sm" data-action="adm-cohort-delete" data-id="${o.id}">${I.trash}Delete</button>`}</td>`}</tr>`).join('')}</tbody></table></div></section>`;
  } else if (tab === 'invitations') {
    html = head('Alpha invitations', 'Personally invite early testers by name. Each invitation is delivered through Supabase Auth and your configured SMTP.') +
      `<section class="card chart-card" style="max-width:620px">
        <h3>Invite an Alpha tester</h3>
        <p class="sub">Only send invitations to people who agreed to test Scholarsgram. A unique acceptance link is generated by Supabase.</p>
        <form data-form="adm-alpha-invite">
          <label class="lb" for="alphaFirst">First name</label>
          <input class="field" id="alphaFirst" name="first_name" maxlength="60" required autocomplete="off" placeholder="e.g. Ada">
          <label class="lb" for="alphaEmail" style="display:block;margin-top:14px">Email address</label>
          <input class="field" id="alphaEmail" name="email" type="email" maxlength="254" required autocomplete="off" placeholder="ada@example.com">
          <p class="sub" style="margin:14px 0">The email will greet the recipient by first name using the invitation template already saved in Supabase.</p>
          <button class="btn btn-primary" type="submit" id="alphaInviteSubmit">Send Alpha invitation</button>
          <p class="sub" id="alphaInviteResult" role="status" aria-live="polite" style="margin-top:12px"></p>
        </form>
      </section>`;
  } else if (tab === 'users') {
    const rows = [['Registered', d.users, 'c-brand'], ['Verified email', d.verified, 'c-sky'], ['Confirmed eligibility', d.eligible, 'c-violet'], ['Created a pseudonym', d.pseudonyms, 'c-mint']];
    html = head('Users', 'Registration and activation. Individual accounts are managed in Supabase, not here.') + banner +
      `<section class="card chart-card"><h3>Activation funnel</h3><p class="sub">Each step as a share of registered users.</p><div class="funnel">${rows.map(([l, v, c]) => `<div class="f-row"><span>${l}</span><div class="bar ${c}"><i style="width:${pct(v, d.users)}%;background:var(--c)"></i></div><b>${kfmt(v)}</b></div>`).join('')}</div></section>
      <section class="card chart-card"><h3>Last 7 days</h3><table class="tbl"><thead><tr><th>Day</th><th class="n">Sign-ups</th><th class="n">Verified</th></tr></thead><tbody>
        ${dayLabels(7).map((l, i) => { const v = d.signups[23 + i]; return `<tr><td>${l}</td><td class="n">${v}</td><td class="n">${CONFIG.demo ? Math.round(v * .8) : d.verifiedDaily[23 + i]}</td></tr>`; }).reverse().join('')}</tbody></table></section>`;
  } else {
    const open = S.reports.filter(x => x.status === 'open'), done = S.reports.filter(x => x.status !== 'open');
        const rep = x => `<div class="q-item"><div class="row">${photoFor(x.alias) ? `<span class="av sm ph"><img src="${esc(photoFor(x.alias))}" alt="Profile photo of ${esc(x.alias)}"></span>` : ''}<span class="tag ${x.kind === 'post' ? 'c-violet' : x.kind === 'library' ? 'c-gold' : 'c-sky'}">${x.kind === 'post' ? I.cmt + 'Post' : x.kind === 'library' ? I.file + 'Library' : I.msg + 'Message'}</span><span class="tag c-rose">${esc(x.reason)}</span><span class="spacer"></span><span class="who">${ago(x.at)}</span></div>
      <div class="t" style="margin-top:8px">Reported pseudonym: ${esc(x.alias)}${x.cohort && admCohortName(x.cohort) ? ` <span class="sub">in ${esc(admCohortName(x.cohort))}</span>` : ''}</div>
            <div class="q-body">${!x.snapshot.messages ? `<b>${esc(x.snapshot.title)}</b><div class="d">${esc(x.snapshot.body)}</div>` : x.snapshot.messages.map(mm => `<div class="d" style="margin:0 0 6px">"${esc(mm.body)}"</div>`).join('') + '<div class="faint" style="font-size:12px">Only the reported messages are visible to moderators.</div>'}</div>
      ${x.status === 'open' ? `<div class="q-acts"><button type="button" class="btn btn-ghost btn-sm" data-action="adm-rep" data-id="${x.id}" data-do="dismiss">Dismiss</button><button type="button" class="btn btn-ghost btn-sm" data-action="adm-rep" data-id="${x.id}" data-do="remove">${I.trash}Remove content</button>${photoFor(x.alias) ? `<button type="button" class="btn btn-ghost btn-sm" data-action="adm-rep" data-id="${x.id}" data-do="photo" data-alias="${esc(x.alias)}">${I.user}Remove photo</button>` : ''}${x.alias === 'Unknown' ? '' : `<button type="button" class="btn btn-danger btn-sm" data-action="adm-rep" data-id="${x.id}" data-do="suspend">${I.block}Suspend ${esc(x.alias)}</button>`}</div>`
        : `<div class="q-acts">${subBadge(x.status === 'dismissed' ? 'archived' : 'published').replace(/Archived|Published/, x.status === 'dismissed' ? 'Dismissed' : 'Actioned')}<span class="sub">${esc(x.outcome || '')}</span></div>`}</div>`;
    html = head('Moderation', 'Reported posts and messages. Only pseudonyms are shown; every action is written to the audit log.') +
      `<div class="toolbar">${[['open', `Open ${open.length}`], ['done', `Resolved ${done.length}`], ['audit', 'Audit log']].map(([k, l]) => `<button type="button" class="chip ${(UI.admMod || 'open') === k ? 'on' : ''}" data-action="adm-modtab" data-t="${k}">${l}</button>`).join('')}</div>` +
      ((UI.admMod || 'open') === 'audit' ? `<section class="card chart-card audit">${S.audit.length ? S.audit.map(a => `<div class="audit-row"><span class="w">${ago(a.at)}</span><b>${esc(a.action)}</b><span>${esc(a.target)}${a.note ? ' · ' + esc(a.note) : ''}<br><span class="faint">by ${esc(a.by)}</span></span></div>`).join('') : '<p class="sub" style="margin:0">No moderation actions yet.</p>'}</section>`
        : (() => { const L = (UI.admMod || 'open') === 'open' ? open : done; return L.length ? `<section class="card">${L.map(rep).join('')}</section>` : emptyBox('checkCircle', 'No reports here.', 'All clear'); })());
  }
  m.innerHTML = mt + html;
}
Object.assign(ACTIONS, {
  'adm-refresh': () => { if (!CONFIG.demo) { admCloud.err = ''; admCloud.failed = {}; const t = route().v; if (t === 'hub') hubCloud.loadQueue(true); else { admCloud.load(t, true); render(); } toast('Refreshing', 'refresh'); return; } UI.admSeed = (UI.admSeed || 0) + 1; toast('Refreshed', 'refresh'); render(); },
  'adm-win': a => { UI.admWin = +a.dataset.n; render(); },
  'adm-hubtab': a => { UI.admHub = a.dataset.t; render(); },
  'adm-modtab': a => { UI.admMod = a.dataset.t; render(); },
  'adm-sub': async a => {
    if (!isAdmin()) return;
    const s = S.hubSubs.find(x => x.id === a.dataset.id && (CONFIG.demo || x.adminView));
    if (!s) return;
    const to = a.dataset.to, note = ($('#note-' + s.id)?.value || '').trim();
    if (['changes_requested', 'rejected'].includes(to) && note.length < 5) { toast('Add a short note for the submitter', 'alert'); $('#note-' + s.id)?.focus(); return; }
    if (!CONFIG.demo) {   // the server checks is_admin() and the allowed transitions
      try {
        logReview(s, to, note);
        const r = await hubCloud.rpc('admin_hub_decide', { p_id: s.id, p_to: to, p_note: note || null });
        hubCloud.put(hubCloud.sub(r, { owner: 'admin', adminView: true, submitter: s.submitter, alias: s.alias }));
        hubCloud.loadQueue(true); hubCloud.loadItems(true);
        toast({ approved: 'Approved. Publish when ready.', published: 'Published to the Hub', changes_requested: 'Changes requested', rejected: 'Rejected', archived: 'Archived' }[to], 'check'); render();
      } catch (e) { S.hubLog.shift(); toast(hubMsg(e), 'alert'); }
      return;
    }
    logReview(s, to, note);
    if (note) s.notes.push({ at: now(), by: 'Reviewer', status: to, text: note });
    s.history.push({ at: now(), from: s.status, to, by: 'Admin' }); s.status = to; s.updatedAt = now();
    if (to === 'published') publishSub(s);
    if (to === 'archived') { const it = S.hubItems.find(x => x.subId === s.id); if (it) it.status = 'archived'; }
    persist(); toast({ approved: 'Approved. Publish when ready.', published: 'Published to the Hub', changes_requested: 'Changes requested', rejected: 'Rejected', archived: 'Archived' }[to], 'check'); render();
  },
  'adm-rep': a => {
    if (!isAdmin()) return;
    if (!CONFIG.demo && a.dataset.do === 'photo') { const x = admCloud.d?.reports?.find?.(r => r.id === a.dataset.id) || (S.reports || []).find(r => r.id === a.dataset.id); const alias = a.dataset.alias || x?.alias;
      return admCloud.act(async () => { avatarCloud.forget(await hubCloud.rpc('admin_avatar_remove', { p_alias: alias, p_note: 'Removed after a report' })); delete S.photos[alias]; avatarCloud.asked = {}; toast(`Photo removed for ${alias}`, 'shield'); }, ['moderation']); }
    if (!CONFIG.demo) { const act = a.dataset.do; return admCloud.act(async () => { await hubCloud.rpc('admin_report_decide', { p_id: a.dataset.id, p_do: act }); toast({ dismiss: 'Report dismissed', remove: 'Content removed', suspend: 'Pseudonym suspended for 7 days' }[act], 'shield'); }, ['moderation', 'overview']); }
    const x = S.reports.find(r => r.id === a.dataset.id), act = a.dataset.do;
    if (act === 'dismiss') { x.status = 'dismissed'; x.outcome = 'No action needed'; audit('Dismissed report', `${x.kind} by ${x.alias}`, x.reason); }
        if (act === 'remove') { x.status = 'actioned'; x.outcome = 'Content removed'; const p = x.targetId && post(x.targetId); if (p) p.removed = true; const lib = x.kind === 'library' && S.library.find(d => d.id === x.targetId); if (lib) lib.status = 'removed'; audit('Removed content', `${x.kind} by ${x.alias}`, x.reason); }
    if (act === 'photo') { delete S.photos[x.alias]; x.outcome = `Photo removed for ${x.alias}`; audit('Removed profile photo', x.alias, x.reason); persist(); toast(x.outcome, 'shield'); render(); return; }
    if (act === 'suspend') { x.status = 'actioned'; x.outcome = `${x.alias} suspended for 7 days`; if (!S.suspended.includes(x.alias)) S.suspended.push(x.alias); audit('Suspended pseudonym', x.alias, '7 days · ' + x.reason); }
    persist(); toast(x.outcome, 'shield'); render();
  }
});

Object.assign(ACTIONS, {
  'adm-cohort-delete': a => { if (!isAdmin()) return; const c = (admCloud.cohorts || []).find(x => x.id === a.dataset.id); if (!c) return;
    modal(`<div class="modal narrow" role="dialog" aria-modal="true" aria-labelledby="cdT"><form data-form="adm-cohort-del" data-id="${c.id}">
      <div class="m-body" style="padding:24px 20px 8px"><h3 id="cdT" style="margin:0 0 6px;font-size:17px">Delete "${esc(c.name)}"?</h3>
        <p class="sub" style="margin:0 0 10px;font-size:14px">This removes the cohort, its ${c.members === null ? 'few' : cnt(c.members)} member${c.members === 1 ? '' : 's'}, ${cnt(c.posts)} post${c.posts === 1 ? '' : 's'} and every reply and reaction in it. It cannot be undone.${c.fromHub ? ' It was created from a Hub opportunity; the Hub entry stays and no new cohort will be made for it.' : ''} Direct messages are not touched.</p>
        <label class="lb" for="cdWhy" style="font-size:13px">Reason (kept in the audit log)</label><textarea class="field" id="cdWhy" rows="2" maxlength="300" placeholder="e.g. Duplicate of another cohort"></textarea></div>
      <div class="m-foot" style="border:0;justify-content:flex-end"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button type="submit" class="btn btn-danger">${I.trash}Delete cohort</button></div></form></div>`);
    $('#cdWhy')?.focus(); }
});
FORMS['adm-cohort-del'] = f => { const why = ($('#cdWhy')?.value || '').trim(), id = f.dataset.id;
  if (why.length < 5) { toast('Add a short reason for the audit log', 'alert'); $('#cdWhy')?.focus(); return; }
  admCloud.act(async () => { const r = await hubCloud.rpc('admin_cohort_delete', { p_id: id, p_reason: why }); closeModal();
    S.opps = S.opps.filter(o => o.id !== id); delete S.journey[id]; S.posts = S.posts.filter(p => p.cohort !== id);
    toast(`Cohort deleted (${r.members} member${r.members === 1 ? '' : 's'}, ${r.posts} post${r.posts === 1 ? '' : 's'})`, 'check'); cohortCloud.load(true); }, ['cohorts', 'overview', 'audit']); };

Object.assign(CHANGES, {
  'adm-tcat': el => { UI.admTcat = el.value; render(); }, 'adm-tsort': el => { UI.admTsort = el.value; render(); }, 'adm-tsmall': el => { UI.admTsmall = el.checked; render(); }
});
let admTQ; INPUTS['adm-tq'] = el => { clearTimeout(admTQ); admTQ = setTimeout(() => { UI.admTq = el.value; const p = el.selectionStart; render(); const n = $('[data-input="adm-tq"]'); if (n) { n.focus(); n.setSelectionRange(p, p); } }, 180); };
Object.assign(ACTIONS, {
  'adm-tcsv': () => { const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`, rows = trackingData().filter(e => e.n >= 5 || UI.admTsmall !== false).sort((a, b) => b.n - a.n);
    download(`scholarsgram-tracking-${toDateInput(now())}.csv`, '\ufeff' + [['Opportunity', 'Organisation', 'Category', 'Tracking', ...STATUSES.map(s => s[1]), 'New 7d'].map(q).join(','),
      ...rows.map(e => [e.name, e.org, CATS[e.category]?.label || e.category, e.n, ...STATUSES.map(([k]) => e.st[k]), e.new7].map(q).join(','))].join('\r\n'), 'text/csv;charset=utf-8'); toast('Exported', 'sheet'); },
  'adm-tohub': a => { UI.hubDraft = null; nav('#/hub/submit?type=opportunity'); setTimeout(() => { const f = UI.hubDraft?.fields; if (f) { f.title = a.dataset.name; f.org = a.dataset.org; f.oppType = a.dataset.cat; UI.hubKeep = true; render(); } toast('Draft started from tracking data', 'hub'); }, 60); }
});

/* =====================================================================
   v6 · Admin Feedback tab
   ===================================================================== */
const FB_STATUS = [['new', 'New', 'c-brand'], ['seen', 'Seen', 'c-slate'], ['planned', 'Planned', 'c-violet'], ['done', 'Done', 'c-mint'], ['wontdo', "Won't do", 'c-faint']];
const FB_KINDS = ['Idea', 'Something broke', 'Confusing', 'Data request', 'Other'];
function feedbackAdmin() {
  const all = S.feedback || [], f = UI.fbF || (UI.fbF = { kind: 'all', status: 'all', q: '' }), q = f.q.toLowerCase();
  const L = all.filter(x => (f.kind === 'all' || x.kind === f.kind) && (f.status === 'all' || x.status === f.status) && (!q || (x.msg + ' ' + x.from + ' ' + (x.route || '')).toLowerCase().includes(q)));
  const counts = Object.fromEntries(FB_STATUS.map(([k]) => [k, all.filter(x => x.status === k).length]));
  return `<div class="kpis">${kpi('c-brand', 'msg', 'New', counts.new, 'not looked at yet')}${kpi('c-violet', 'route', 'Planned', counts.planned, 'on the roadmap')}${kpi('c-rose', 'shield', 'Data requests', all.filter(x => x.kind === 'Data request' && !['done', 'wontdo'].includes(x.status)).length, 'handle within 30 days')}</div>
    <div class="filters"><label class="search-in">${I.search}<input type="search" data-input="fb-q" value="${esc(f.q)}" placeholder="Search feedback" aria-label="Search feedback"></label>
      <select class="sel" data-change="fb-f" data-k="kind" aria-label="Type"><option value="all">All types</option>${FB_KINDS.map(k => `<option ${f.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select>
      <select class="sel" data-change="fb-f" data-k="status" aria-label="Status"><option value="all">All statuses</option>${FB_STATUS.map(([k, l]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${l} (${counts[k]})</option>`).join('')}</select>
      <button type="button" class="btn btn-ghost btn-sm" data-action="fb-csv">${I.sheet}Export CSV</button></div>
    ${L.length ? `<section class="card">${L.map(x => `<div class="q-item fb-item ${x.kind === 'Data request' ? 'fb-data' : ''}">
      <div class="row"><span class="tag ${x.kind === 'Data request' ? 'c-rose' : x.kind === 'Something broke' ? 'c-sun' : x.kind === 'Idea' ? 'c-brand' : 'c-slate'}">${esc(x.kind)}</span>${x.kind === 'Data request' ? `<span class="sub" style="color:var(--rose);font-weight:600">${I.shield} Respond within 30 days</span>` : ''}<span class="spacer"></span>
        <select class="st ${(FB_STATUS.find(s => s[0] === x.status) || FB_STATUS[0])[2]}" data-change="fb-status" data-id="${x.id}" aria-label="Status">${FB_STATUS.map(([k, l]) => `<option value="${k}" ${x.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="fb-msg">${esc(x.msg)}</div>
      <div class="who">${esc(x.from || 'Guest')} · ${fmtDateTime(x.at)}${x.route ? ` · sent from <code>${esc(x.route)}</code>` : ''}</div></div>`).join('')}</section>`
      : emptyBox('msg', all.length ? 'No feedback matches these filters.' : 'Feedback sent through Support the vision appears here.', all.length ? '' : 'No feedback yet')}`;
}
Object.assign(CHANGES, {
  'fb-f': el => { UI.fbF[el.dataset.k] = el.value; render(); },
  'fb-status': el => { const x = S.feedback.find(f => f.id === el.dataset.id); if (!x) return;
    if (!CONFIG.demo) { const was = x.status; x.status = el.value; toast('Status: ' + FB_STATUS.find(s => s[0] === el.value)[1], 'check'); render();
      hubCloud.rpc('feedback_set_status', { p_id: x.id, p_status: el.value }).catch(e => { x.status = was; toast(hubMsg(e), 'alert'); render(); }); return; }
    x.status = el.value; x.updatedAt = now(); persist(); toast('Status: ' + FB_STATUS.find(s => s[0] === el.value)[1], 'check'); render(); }
});
let fbQT; INPUTS['fb-q'] = el => { clearTimeout(fbQT); fbQT = setTimeout(() => { UI.fbF.q = el.value; const p = el.selectionStart; render(); const n = $('[data-input="fb-q"]'); if (n) { n.focus(); n.setSelectionRange(p, p); } }, 180); };
ACTIONS['fb-csv'] = () => { const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  download(`scholarsgram-feedback-${toDateInput(now())}.csv`, '\ufeff' + [['Type', 'Status', 'Message', 'From', 'Page', 'Sent'].map(q).join(','), ...(S.feedback || []).map(x => [x.kind, (FB_STATUS.find(s => s[0] === x.status) || ['', ''])[1], x.msg, x.from, x.route, new Date(x.at).toISOString()].map(q).join(','))].join('\r\n'), 'text/csv;charset=utf-8'); toast('Feedback exported', 'sheet'); };

/* =====================================================================
   v6 · Admin Beta & Library tab
   ===================================================================== */
function betaAdmin() {
  return `<section class="card chart-card"><h3>Beta features</h3><p class="sub">Turning a feature off hides it for everyone, including beta members.</p>
      ${Object.entries(BETA_FEATURES).map(([k, f]) => `<div class="set-row"><div><div class="lb">${esc(f.label)} <span class="beta-tag">Beta</span></div><div class="ds">${esc(f.blurb)}</div></div>
        <button type="button" class="switch" role="switch" aria-checked="${betaOn(k)}" aria-label="${esc(f.label)}" data-action="flag-toggle" data-k="${k}"></button></div>`).join('')}
      ${CONFIG.demo ? '' : `<p class="sub" style="margin:12px 0 0">${kfmt(admCloud.beta?.members || 0)} member${(admCloud.beta?.members || 0) === 1 ? '' : 's'} in the beta programme.</p>`}</section>
    ${libraryAdmin()}`;
}
function libraryAdmin() {
  const queue = CONFIG.demo ? S.library.filter(x => x.status === 'pending') : (admCloud.libQueue || []), pend = queue.filter(x => x.status === 'pending');
  const corpusN = CONFIG.demo ? S.library.filter(x => x.status === 'approved' && x.trainAI).length : (admCloud.corpus?.total || 0);
  const byOutcome = LIB_OUTCOMES.map(([k, l, c]) => [l, CONFIG.demo ? S.library.filter(x => x.status === 'approved' && x.trainAI && x.outcome === k).length : (admCloud.corpus?.byOutcome?.[k] || 0), c]).filter(r => r[1]);
  return `<section class="card chart-card"><div class="panel-head"><h3>Library review</h3><span class="sub">${pend.length} pending${queue.length > pend.length ? ` · ${queue.length - pend.length} reported` : ''}</span></div>
      ${queue.length ? queue.map(x => { const pv = piiPreview(x.text), rep = x.status === 'approved'; return `<div class="q-item" style="padding:16px 0">
        <div class="row"><span class="tag c-brand">${esc(x.type)}</span>${outcomeTag(x.outcome)}${catTag(x.category)}<span class="sub">${esc(x.year)}${x.interview ? ' · interview' : ''}</span><span class="spacer"></span><span class="who">${ago(x.createdAt)}</span></div>
        <div class="t" style="margin-top:8px">${esc(x.application)}${rep ? ` <span class="tag c-rose">${x.reports} report${x.reports === 1 ? '' : 's'}</span>` : ''}</div>
        <div class="row" style="margin-top:6px"><span class="tag ${x.showInLibrary ? 'c-mint' : 'c-faint'}">(a) Library ${x.showInLibrary ? 'yes' : 'no'}</span><span class="tag ${x.trainAI ? 'c-mint' : 'c-faint'}">(b) Training ${x.trainAI ? 'yes' : 'no'}</span></div>
        ${x.notes ? `<div class="review-note"><b>Applicant notes</b>${esc(x.notes)}</div>` : ''}
        ${piiSummary(pv.hits).replace('data-action="lib-redact"', `data-action="adm-lib-redact" data-id="${x.id}"`)}
        <textarea class="field" id="libt-${x.id}" rows="7" aria-label="Document text (edit to redact)">${esc(x.text)}</textarea>
        <textarea class="field q-note" id="libn-${x.id}" rows="2" maxlength="600" placeholder="Note to the contributor (required for changes or rejection)"></textarea>
        <div class="q-acts"><button type="button" class="btn btn-primary btn-sm" data-action="adm-lib" data-id="${x.id}" data-to="approved">${I.check}${rep ? 'Keep it' : 'Approve'}</button>
          ${rep ? '' : `<button type="button" class="btn btn-ghost btn-sm" data-action="adm-lib" data-id="${x.id}" data-to="changes">${I.edit}Request changes</button>`}
          <button type="button" class="btn btn-danger btn-sm" data-action="adm-lib" data-id="${x.id}" data-to="${rep ? 'removed' : 'rejected'}">${I.x}${rep ? 'Remove' : 'Reject'}</button></div></div>`; }).join('')
      : '<p class="sub" style="margin:0">Nothing waiting for review.</p>'}</section>
    <section class="card chart-card"><div class="panel-head"><h3>AI review training set</h3><button type="button" class="btn btn-ghost btn-sm" data-action="adm-jsonl" ${corpusN ? '' : 'disabled'}>${I.download}Export JSONL</button></div>
      <p class="sub">${corpusN} approved, redacted document${corpusN === 1 ? '' : 's'} with training permission (b). No model is trained here; this is the clean dataset for later.</p>
      ${hbars(byOutcome, 110)}</section>`;
}
Object.assign(ACTIONS, {
  'flag-toggle': a => { const k = a.dataset.k;
    if (!CONFIG.demo) return void admCloud.act(() => hubCloud.rpc('admin_flag_set', { p_key: k, p_enabled: !betaOn(k) }).then(() => toast(`${BETA_FEATURES[k].label} ${betaOn(k) ? 'off' : 'on'}`, 'sparkle')), ['beta']); S.flags[k] = !betaOn(k); persist(); audit(S.flags[k] ? 'Enabled beta feature' : 'Disabled beta feature', BETA_FEATURES[k].label); toast(`${BETA_FEATURES[k].label} ${S.flags[k] ? 'on' : 'off'}`, 'sparkle'); render(); },
  'adm-lib-redact': a => { const t = $('#libt-' + a.dataset.id); t.value = redactAll(t.value); toast('Redacted in the review copy', 'eyeOff'); },
  'adm-lib': a => { const x = (CONFIG.demo ? S.library : admCloud.libQueue || []).find(d => d.id === a.dataset.id), to = a.dataset.to, note = ($('#libn-' + x.id)?.value || '').trim();
    if (to !== 'approved' && note.length < 5) { toast('Add a short note for the contributor', 'alert'); $('#libn-' + x.id)?.focus(); return; }
    if (!CONFIG.demo) return void admCloud.act(() => hubCloud.rpc('admin_library_decide', { p_id: x.id, p_to: to, p_note: note, p_text: to === 'approved' ? $('#libt-' + x.id).value.trim() : null })
      .then(() => toast({ approved: 'Approved', changes: 'Changes requested', rejected: 'Rejected', removed: 'Removed from the Library' }[to], 'check')), ['beta']);
    x.text = $('#libt-' + x.id).value.trim(); x.status = to; x.note = note; x.reviewedAt = now(); audit('Library ' + to, x.application, note); persist();
    toast({ approved: 'Approved and published to the Library', changes: 'Changes requested', rejected: 'Rejected' }[to], 'check'); render(); },
  'adm-jsonl': async () => {
    if (!CONFIG.demo) { try { const r = await hubCloud.rpc('admin_review_corpus_export'); download(`scholarsgram-review-corpus-${toDateInput(now())}.jsonl`, r.map(x => JSON.stringify(x)).join('\n') + '\n', 'application/x-ndjson'); toast(`Exported ${r.length} record${r.length === 1 ? '' : 's'}`, 'download'); } catch (e) { toast(hubMsg(e), 'alert'); } return; }
    const rows = S.library.filter(x => x.status === 'approved' && x.trainAI).map(x => JSON.stringify({ id: x.id, type: x.type, category: x.category, application: x.application, year: x.year, outcome: x.outcome, interview: x.interview, notes: x.notes, redacted_text: x.text, consent_at: new Date(x.consentB).toISOString() }));
    download(`scholarsgram-review-corpus-${toDateInput(now())}.jsonl`, rows.join('\n') + '\n', 'application/x-ndjson'); toast(`Exported ${rows.length} record${rows.length === 1 ? '' : 's'}`, 'download'); }
});

/* v6 · featured stories on the landing page (max 6) */
function featuredAdmin() {
  const L = hubPublished().filter(i => i.type === 'story'), f = S.featured || [];
  if (!L.length) return '';
  return `<section class="card chart-card"><div class="panel-head"><h3>Success stories on the landing page</h3><span class="sub">${f.length} of ${STORY_MAX_FEATURED} featured</span></div>
    ${L.map(it => `<div class="mini-row">${storyPhoto(it)}<span class="grow"><span class="t" style="display:block">${esc(it.title)}</span><span class="s" style="display:block">${esc(it.author || '')} · ${esc(it.storyAbout || '')}</span></span>
      <button type="button" class="btn ${f.includes(it.id) ? 'btn-primary' : 'btn-ghost'} btn-sm" data-action="story-feature" data-id="${it.id}" aria-pressed="${f.includes(it.id)}">${f.includes(it.id) ? I.check + 'Featured' : I.star + 'Feature'}</button></div>`).join('')}</section>`;
}

// Invitation requests are authenticated again by the Edge Function; UI role checks are not security boundaries.
FORMS['adm-alpha-invite'] = async f => {
  if (!isAdmin() || CONFIG.demo) return;
  const first = (f.elements.namedItem('first_name')?.value || '').trim();
  const email = (f.elements.namedItem('email')?.value || '').trim().toLowerCase();
  const status = $('#alphaInviteResult'), button = $('#alphaInviteSubmit');
  if (!/^[\p{L}][\p{L} .'-]{0,59}$/u.test(first) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    if (status) status.textContent = 'Enter a valid first name and email address.'; return;
  }
  if (button?.disabled) return;
  if (button) button.disabled = true;
  if (status) status.textContent = 'Sending invitation…';
  try {
    const client = hubCloud.client();
    if (!client?.functions) throw new Error('Invitation service unavailable');
    const { data, error } = await client.functions.invoke('alpha-invite', { body: { first_name: first, email } });
    if (error || !data?.ok) throw new Error(data?.error || error?.message || 'Invitation failed');
    if (status) status.textContent = 'Invitation sent to ' + email + '. The recipient can accept it using the link in their email.';
    f.reset();
  } catch (e) { if (status) status.textContent = 'Invitation not sent: ' + (e?.message || 'Please try again.'); }
  finally { if (button) button.disabled = false; }
};
