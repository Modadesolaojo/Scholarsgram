/* =====================================================================
   ScholarsGram v6 · tracker.js — ApplyTracker: applications, list/board,
   filters, detail page, import, backup/restore, CSV export.
   Guest-first: everything here works without an account (localStorage).
   ===================================================================== */

const CATS = {
  admission:   { label: 'Admission',   c: 'c-violet', icon: 'bank' },
  scholarship: { label: 'Scholarship', c: 'c-brand',  icon: 'cap' },
  grant:       { label: 'Grant',       c: 'c-mint',   icon: 'coins' },
  job:         { label: 'Job',         c: 'c-sun',    icon: 'case' },
  general:     { label: 'General',     c: 'c-slate',  icon: 'star' }
};
const STATUSES = [
  ['planning', 'Planning', 'c-slate'], ['preparing', 'Preparing', 'c-sky'], ['submitted', 'Submitted', 'c-brand'],
  ['awaiting', 'Awaiting decision', 'c-violet'], ['interview', 'Interview', 'c-gold'], ['offer', 'Offer', 'c-mint'],
  ['waitlisted', 'Waitlisted', 'c-sun'], ['rejected', 'Rejected', 'c-rose'], ['withdrawn', 'Withdrawn', 'c-faint']
];
const ST = Object.fromEntries(STATUSES.map(([k, l, c]) => [k, { label: l, c }]));
const PRE_SUBMIT = ['planning', 'preparing'];
// One eligibility gate for Tracker deadlines, warnings, counts and exports.
const applicationDeadlineApplies = a => PRE_SUBMIT.includes(a.status);
const applicationOverdue = a => applicationDeadlineApplies(a) && !!a.deadline && a.deadline < now();
const applicationDueSoon = a => applicationDeadlineApplies(a) && !!a.deadline && daysUntil(a.deadline) >= 0 && daysUntil(a.deadline) <= 7;
const applicationDueClass = a => applicationDeadlineApplies(a) ? dueClass(a.deadline) : '';
const applicationDueText = a => applicationDeadlineApplies(a) ? dueText(a.deadline) : a.deadline ? fmtDate(a.deadline) : 'No deadline';
const DECIDED = ['offer', 'waitlisted', 'rejected', 'withdrawn'];
const PRIORITY = { 3: 'High', 2: 'Medium', 1: 'Low' };
const isActive = a => !DECIDED.includes(a.status);
const appById = id => S.apps.find(a => a.id === id);

const catTag = k => `<span class="tag ${CATS[k]?.c || 'c-slate'}">${CATS[k]?.label || 'General'}</span>`;
const stPill = k => `<span class="st ${ST[k].c}">${ST[k].label}</span>`;
const stSelect = (a, attr = '') => `<select class="st ${ST[a.status].c}" data-change="tr-status" data-id="${a.id}" aria-label="Status for ${esc(a.title)}" ${attr}>${STATUSES.map(([k, l]) => `<option value="${k}" ${a.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
const prioHTML = p => `<span class="prio p${p}" title="${PRIORITY[p]} priority" aria-label="${PRIORITY[p]} priority"><i></i><i></i><i></i></span>`;
function dueHTML(ts, status) {
  // Calls without an application status belong to standalone Hub opportunities.
  const a = { deadline: ts, status }, generic = arguments.length < 2;
  return '<span class="due ' + (generic ? dueClass(ts) : applicationDueClass(a)) + '">' + (generic ? dueText(ts) : applicationDueText(a)) + '</span>';
}

/* ---------- sample data (welcome screen opt-in) ---------- */
function seedApps() {
  if (!CONFIG.demo) return [];
  const a = (title, org, category, status, priority, days, extra = {}) => ({
    id: uid(), title, org, category, status, priority, deadline: days == null ? null : now() + days * D,
    location: '', url: '', notes: '', createdAt: now() - 20 * D, updatedAt: now() - Math.random() * 5 * D, pipeline: null, ...extra
  });
  const apps = [
    a('MPhil Advanced Chemical Engineering', 'University of Cambridge', 'admission', 'preparing', 3, 38, { location: 'Cambridge, UK', cohortId: 'cam-mphil', notes: 'Match research statement to a named group.' }),
    a('Mastercard Foundation Scholars Program', 'University of Edinburgh', 'scholarship', 'preparing', 3, 21, { location: 'Edinburgh, UK', cohortId: 'mcf-edinburgh' }),
    a('Chevening Scholarship', 'UK Government', 'scholarship', 'interview', 3, -12, { cohortId: 'chevening-27' }),
    a('Erasmus Mundus Joint Masters', 'EU, multiple universities', 'scholarship', 'planning', 2, 64, { cohortId: 'erasmus-27' }),
    a('Graduate Engineering Trainee', 'FMCG manufacturer, Lagos', 'job', 'awaiting', 2, -5, { cohortId: 'fmcg-grad' }),
    a('Junior Data Analyst (Remote)', 'Fintech startup', 'job', 'interview', 2, 9, { cohortId: 'data-analyst' }),
    a('Energy and Process Internship', 'Energy company, Lagos', 'job', 'offer', 2, -30, { cohortId: 'energy-intern' }),
    a('Biomass pilot research grant', 'Research foundation', 'grant', 'rejected', 1, -40),
    a('MSc Sustainable Energy Systems', 'European universities', 'admission', 'submitted', 2, -2, { cohortId: 'msc-energy' })
  ];
  apps.forEach(app => {
    app.demo = true;
    generatePipeline(app);
    const doneRatio = { planning: .05, preparing: .45, submitted: .8, awaiting: .85, interview: .85, offer: 1, rejected: .9 }[app.status] ?? 0;
    const pre = app.pipeline.filter(t => t.phase === 'pre' && t.required);
    pre.forEach((t, i) => {
      const r = i / pre.length;
      if (r < doneRatio - .1) { t.status = 'complete'; t.completedAt = now() - D; }
      else if (r < doneRatio) t.status = 'ready';
      else if (r < doneRatio + .12) t.status = 'in_progress';
    });
  });
  return apps;
}

/* Local Tracker metadata. No backend calls or inferred transitions. */
const TRACKER_STATE_VERSION = 1;
const defaultCycleYear = a => a.deadline && Number.isFinite(+a.deadline) ? new Date(+a.deadline).getFullYear() : new Date().getFullYear();
function trackerAppDefaults(a, fresh = false) {
  if (!Number.isInteger(a.cycleYear)) a.cycleYear = defaultCycleYear(a);
  if (!Number.isInteger(a.attempt) || a.attempt < 1 || a.attempt > 10) a.attempt = 1;
  if (!Array.isArray(a.statusHistory)) a.statusHistory = [{ status: a.status, at: fresh ? a.createdAt : a.updatedAt ?? null, ...(fresh ? {} : { inferred: true }) }];
  if (typeof a.linkedId !== 'string' || !a.linkedId) a.linkedId = null;
  return a;
}
function clearInvalidTrackerLinks(apps = S.apps) {
  const admissions = new Set(apps.filter(a => a.category === 'admission').map(a => a.id));
  for (const a of apps) if (a.linkedId && (!['scholarship', 'grant'].includes(a.category) || a.linkedId === a.id || (!admissions.has(a.linkedId) && !(typeof trackerCloud !== 'undefined' && trackerCloud.linkExists(a,a.linkedId))))) a.linkedId = null;
}
function migrateTrackerState(s) {
  for (const a of s.apps || []) trackerAppDefaults(a);
  clearInvalidTrackerLinks(s.apps || []);
  s.tr = s.tr || {}; if (s.tr.year == null) s.tr.year = 'all';
  s.trackerVersion = TRACKER_STATE_VERSION; return s;
}
const trackerYear = a => Number.isInteger(a.cycleYear) ? a.cycleYear : defaultCycleYear(a);
const applicationMeta = a => trackerYear(a) + (a.attempt > 1 ? ' · ' + a.attempt + (a.attempt === 2 ? 'nd' : a.attempt === 3 ? 'rd' : 'th') + ' attempt' : '');
function readyAdmissionProof(a, at) {
  if (!['scholarship', 'grant'].includes(a.category)) return false;
  inferPipelineKeys(a);
  if (!a.pipeline) a.pipeline = templateTasks(a.category);
  let proof = a.pipeline.find(t => t.key === 'proof_of_admission');
  if (!proof) { proof = mkTask({ key: 'proof_of_admission', title: 'Proof of admission or offer', group: a.category === 'grant' ? 'Support' : 'Documents', required: false, generated: true }); a.pipeline.push(proof); }
  if (['ready', 'complete', 'not_required'].includes(proof.status)) return false;
  proof.status = 'ready'; proof.completedAt = null; a.updatedAt = at; return true;
}
function admissionOfferNotice(admission, at) {
  if (admission.category !== 'admission' || admission.status !== 'offer') return '';
  const changed = S.apps.filter(a => a.linkedId === admission.id && readyAdmissionProof(a, at));
  return changed.length ? ' · Proof of admission or offer is Ready for ' + changed.length + ' linked application' + (changed.length === 1 ? '' : 's') : '';
}
function savedLinkNotice(a, previousLink, at) {
  if (!a.linkedId || a.linkedId === previousLink) return '';
  const admission = appById(a.linkedId);
  return admission?.category === 'admission' && admission.status === 'offer' && readyAdmissionProof(a, at) ? ' · Proof of admission or offer is Ready' : '';
}

/* ---------- mutations (production: cloud copy mirrors these when signed in) ---------- */
const trApi = {
  save(data, id) {
    UI.trSaveNotice = '';
    if (id) {
      const a = trackerAppDefaults(appById(id)), status = a.status, previousLink = a.linkedId;
      Object.assign(a, data, { status, updatedAt: now() }); trackerAppDefaults(a); clearInvalidTrackerLinks();
      UI.trSaveNotice = savedLinkNotice(a, previousLink, now());
      if (data.status && data.status !== status) trApi.setStatus(id, data.status, 'Saved' + UI.trSaveNotice);
      else persist(true);
      return a;
    }
    const a = { id: uid(), createdAt: now(), updatedAt: now(), pipeline: null, location: '', url: '', notes: '', ...data };
    trackerAppDefaults(a, true); S.apps.unshift(a); clearInvalidTrackerLinks();
    UI.trSaveNotice = savedLinkNotice(a, null, now()); persist(true); return a;
  },
  remove(id, { cloudConfirmed = false } = {}) { if (typeof trackerCloud !== 'undefined' && !trackerCloud.prepareDelete(id,cloudConfirmed)) return false; S.apps = S.apps.filter(a => a.id !== id); clearInvalidTrackerLinks(); const saved = persist(true); docsDetachApp(id); return saved; },
  setStatus(id, status, message = 'Status: ' + ST[status].label) {
    const a = appById(id); if (!a || a.status === status) return;
    setPipelineApplicationStatus(a, status, message);
    // optional sync to Cohorts stage (opt-in per cohort)
    const j = a.cohortId && S.journey?.[a.cohortId];
    if (j && j.sync && opp(a.cohortId)) {
      const st = trackerToStage(status);
      if (st !== j.stage) api.setStage(a.cohortId, st);
    }
  }
};
const trackerToStage = s => ({ planning: 0, preparing: 1, submitted: 2, awaiting: 2, interview: 3, offer: 4, waitlisted: 4, rejected: 4, withdrawn: 4 }[s] ?? 0);

/* ---------- filtering ---------- */
function filteredApps() {
  const { q, status, cat, sort, year = 'all' } = S.tr, ql = (q || '').toLowerCase();
  let L = S.apps.filter(a => (status === 'all' || (status === 'active' ? isActive(a) : a.status === status)) && (cat === 'all' || a.category === cat) && (year === 'all' || trackerYear(a) === +year));
  if (ql) L = L.filter(a => (a.title + ' ' + a.org + ' ' + a.notes).toLowerCase().includes(ql));
  const dl = a => a.deadline ?? Infinity;
  L.sort(sort === 'priority' ? (a, b) => b.priority - a.priority || dl(a) - dl(b)
    : sort === 'updated' ? (a, b) => b.updatedAt - a.updatedAt
    : sort === 'title' ? (a, b) => a.title.localeCompare(b.title)
    : (a, b) => (isActive(b) - isActive(a)) || (applicationOverdue(a) ? -1 : 0) - (applicationOverdue(b) ? -1 : 0) || dl(a) - dl(b));
  return L;
}

/* ---------- shell parts ---------- */
function trackerLeft(r) {
  const active = S.apps.filter(isActive).length;
  return navItem('#/tracker', 'list', 'Applications', r.v === 'apps' || r.v === 'app', `<span class="count">${active || ''}</span>`) +
    navItem('#/tracker/pipeline', 'pipeline', 'Pipeline', r.v === 'pipeline') +
    navItem('#/tracker/analytics', 'chart', 'Analytics', r.v === 'analytics') +
    navItem('#/tracker/documents', 'folder', 'Documents', r.v === 'documents') +
    `<div class="side-label">Your data</div>` +
    `<button type="button" class="nav-item" data-action="imp-open">${I.upload}<span class="nm">Import a list</span></button>` +
    `<button type="button" class="nav-item" data-action="tr-import">${I.importI}<span class="nm">Import from Hub</span></button>` +
    `<button type="button" class="nav-item" data-action="tr-csv">${I.sheet}<span class="nm">Export CSV</span></button>` +
    `<button type="button" class="nav-item" data-action="tr-backup">${I.download}<span class="nm">Backup (JSON)</span></button>` +
    `<button type="button" class="nav-item" data-action="tr-restore">${I.upload}<span class="nm">Restore backup</span></button>` +
    `<p class="side-note"><a href="#/legal/data" data-action="legal" data-doc="data">Your data</a> · <a href="#/legal/guidelines" data-action="legal" data-doc="guidelines">Guidelines</a></p><p class="side-note" style="padding-top:4px">${signedIn() && S.cloud.lastMerge ? 'Synced with your account.' : 'Saved in this browser only. ' + (signedIn() ? 'Merge it into your account from the account menu.' : 'No account needed.')}</p>`;
}
const trackerTabs = r => `<div class="mtabs">${mtab('#/tracker', 'Applications', r.v === 'apps' || r.v === 'app')}${mtab('#/tracker/pipeline', 'Pipeline', r.v === 'pipeline')}${mtab('#/tracker/analytics', 'Analytics', r.v === 'analytics')}${mtab('#/tracker/documents', 'Documents', r.v === 'documents')}</div>`;
function trackerRight() {
  const up = S.apps.filter(a => applicationDeadlineApplies(a) && a.deadline).sort((a, b) => a.deadline - b.deadline).slice(0, 5);
  const na = globalNextActions(3);
  const byCat = Object.keys(CATS).map(k => [k, S.apps.filter(a => a.category === k).length]).filter(x => x[1]);
  const max = Math.max(1, ...byCat.map(x => x[1]));
  return `<section class="panel"><div class="panel-head"><h4>Upcoming deadlines</h4></div>
      ${up.length ? up.map(a => `<button type="button" class="mini-row" data-nav="#/tracker/app/${a.id}"><span class="grow"><span class="t" style="display:block">${esc(a.title)}</span><span class="s" style="display:block">${esc(a.org)}</span></span>${dueHTML(a.deadline, a.status)}</button>`).join('') : '<p class="sub" style="margin:0">No upcoming deadlines.</p>'}</section>
    ${na.length ? `<section class="panel"><div class="panel-head"><h4>Next actions</h4><a class="hub-link" href="#/tracker/pipeline">All</a></div>
      ${na.map(x => `<button type="button" class="mini-row" data-nav="#/tracker/app/${x.app.id}"><span class="grow"><span class="t" style="display:block">${esc(x.task.title)}</span><span class="s" style="display:block">${esc(x.app.title)}</span></span></button>`).join('')}</section>` : ''}
    ${byCat.length ? `<section class="panel"><h4>By category</h4><div class="hbars">${byCat.map(([k, n]) => `<div class="hbar" style="grid-template-columns:90px minmax(0,1fr) 20px"><span>${CATS[k].label}</span><div class="bar ${CATS[k].c}"><i style="width:${n / max * 100}%"></i></div><b>${n}</b></div>`).join('')}</div></section>` : ''}`;
}

/* ---------- views ---------- */
function renderTracker(r) {
  const m = $('#main');
  if (r.v === 'app') return renderAppDetail(r);
  if (r.v === 'pipeline') { m.innerHTML = trackerTabs(r) + pipelineOverview(); return; }
  if (r.v === 'analytics') { m.innerHTML = trackerTabs(r) + analyticsView(); return; }
  if (r.v === 'documents') { m.innerHTML = trackerTabs(r); renderDocuments(m); return; }
  renderApps(r);
}
function renderApps(r) {
  const all = S.apps, L = filteredApps(), t = S.tr, sync = trackerCloud.summary();
  const due7 = all.filter(applicationDueSoon).length;
  const years = all.map(trackerYear); if (t.year !== 'all' && Number.isInteger(+t.year)) years.push(+t.year);
  const name = displayName();
  const tile = (c, icon, k, v, d) => `<div class="tile ${c}"><div class="k">${I[icon]}${k}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
  $('#main').innerHTML = trackerTabs(r) + greetHTML() + startHereHTML() + `
    <div class="page-head">
      <div class="grow"><h1 class="page-title">${name ? esc(name) + '\'s applications' : 'Your applications'}<button type="button" class="title-edit" data-action="tr-name" aria-label="Edit the name shown in your tracker">${I.edit}</button></h1>
        <p class="page-sub">${all.length ? `${all.filter(isActive).length} active · ${all.length} total` : 'Track every application in one place.'}
          <span class="sync-chip ${sync?.label === 'Synced' ? 'on' : ''}" style="margin-left:6px;vertical-align:1px" data-tracker-sync-status role="status">${sync ? (['Saved on this device', 'Device save failed'].includes(sync.label) ? I.device : I.cloud) + sync.label : I.device + 'Saved on this device'}</span>
          <span class="sub" data-tracker-sync-details>${sync.deviceOnly && sync.label !== 'Saved on this device' ? ' · ' + sync.deviceOnly + ' device only' : ''}</span>
          <button type="button" class="link-btn" data-action="tr-sync-review" ${sync.label === 'Sync failed' && trackerCloud.allowed() ? '' : 'style="display:none"'}>Review sync</button></p></div>
      <div class="row"><button type="button" class="btn btn-ghost" data-action="imp-open">${I.upload}<span class="hide-xs">Import</span></button><button type="button" class="btn btn-primary" data-action="tr-add">${I.plus}Add application</button></div>
    </div>
    ${trackerCloud.showOffer() ? `<section class="card panel" aria-label="Tracker account sync" style="margin-bottom:12px">
      <strong>See your applications on other browsers</strong>
      <p class="sub">These applications are saved on this device. Choose which ones to sync to your signed-in account. Documents stay here.</p>
      <div class="row"><button type="button" class="btn btn-primary btn-sm" data-action="tr-sync-open">Review and sync</button>
      <button type="button" class="btn btn-ghost btn-sm" data-action="tr-sync-later">Later</button></div>
    </section>` : ''}
    ${trackerCloud.offlineWorkspace() ? `<p class="note">Offline account workspace. <button type="button" class="btn btn-ghost btn-sm" data-action="tr-hide-offline">Hide account copies</button></p>` : ''}
    ${all.length ? `<div class="tiles">
      ${tile('c-brand', 'target', 'Active', all.filter(isActive).length, 'in progress')}
      ${tile('c-sun', 'clock', 'Due in 7 days', due7, due7 ? 'needs attention' : 'all clear')}
      ${tile('c-violet', 'send', 'Submitted', all.filter(a => ['submitted', 'awaiting', 'interview'].includes(a.status)).length, 'waiting on others')}
      ${tile('c-mint', 'award', 'Offers', all.filter(a => a.status === 'offer').length, 'so far')}
    </div>` : ''}
    <div class="filters">
      ${UI.sel && t.view === 'list' ? `<button type="button" class="btn btn-ghost btn-sm" data-action="sel-snapshot" ${selApps().length?'':'disabled aria-describedby="snapshotHint"'}>Create snapshot</button>${selApps().length?'':'<span class="sub" id="snapshotHint">Select applications to create a snapshot.</span>'}` : ''}
      <label class="search-in">${I.search}<input type="search" data-input="tr-q" value="${esc(t.q)}" placeholder="Search title, organisation, notes" aria-label="Search applications"></label>
      <select class="sel" data-change="tr-filter" data-k="status" aria-label="Filter by status"><option value="all">All statuses</option><option value="active" ${t.status === 'active' ? 'selected' : ''}>Active only</option>${STATUSES.map(([k, l]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select class="sel" data-change="tr-filter" data-k="cat" aria-label="Filter by category"><option value="all">All categories</option>${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${t.cat === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
      <select class="sel" data-change="tr-filter" data-k="year" aria-label="Year"><option value="all">All years</option>${[...new Set(years)].sort((a,b)=>b-a).map(y=>`<option value="${y}" ${+t.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select>
      <select class="sel" data-change="tr-filter" data-k="sort" aria-label="Sort"><option value="deadline" ${t.sort === 'deadline' ? 'selected' : ''}>Deadline, soonest</option><option value="priority" ${t.sort === 'priority' ? 'selected' : ''}>Priority, highest</option><option value="updated" ${t.sort === 'updated' ? 'selected' : ''}>Recently updated</option><option value="title" ${t.sort === 'title' ? 'selected' : ''}>Title A–Z</option></select>
      ${t.view === 'list' && L.length ? `<button type="button" class="btn btn-ghost btn-sm sel-toggle ${UI.sel ? 'on' : ''}" data-action="${UI.sel ? 'sel-done' : 'sel-start'}" aria-pressed="${!!UI.sel}">${I.checkCircle}<span class="hide-xs">${UI.sel ? 'Selecting' : 'Select'}</span></button>` : ''}
      <div class="seg" role="group" aria-label="View"><button type="button" class="${t.view === 'list' ? 'on' : ''}" data-action="tr-view" data-v="list" aria-pressed="${t.view === 'list'}">${I.list}<span class="hide-xs">List</span></button><button type="button" class="${t.view === 'board' ? 'on' : ''}" data-action="tr-view" data-v="board" aria-pressed="${t.view === 'board'}">${I.board}<span class="hide-xs">Board</span></button></div>
      <div class="more-menu only-m"><button type="button" class="icon-btn" data-action="tr-datamenu" aria-label="Data options">${I.dots}</button>${UI.menu === 'tr-data' ? dataMenu() : ''}</div>
    </div>
    <div id="trBody">${!all.length ? emptyBox('tracker', `Add your first application, upload a list you already have, or import from the Applications Hub.<div class="row" style="justify-content:center;margin-top:16px"><button type="button" class="btn btn-primary" data-action="tr-add">${I.plus}Add application</button><button type="button" class="btn btn-ghost" data-action="imp-open">${I.upload}Import a list</button><button type="button" class="btn btn-ghost" data-action="tr-import">${I.importI}From the Hub</button></div>`, 'Nothing tracked yet')
      : !L.length ? emptyBox('search', 'No applications match these filters.<div style="margin-top:12px"><button type="button" class="btn btn-ghost btn-sm" data-action="tr-clear">Clear filters</button></div>')
      : t.view === 'board' ? boardHTML(L) : listHTML(L)}</div>${t.view === 'list' ? selBarHTML() : ''}`;
}
const dataMenu = () => `<div class="dd glass" role="menu">
  <button type="button" data-action="tr-import">${I.importI}Import from Hub</button><button type="button" data-action="tr-csv">${I.sheet}Export CSV</button>
  <button type="button" data-action="tr-backup">${I.download}Backup (JSON)</button><button type="button" data-action="tr-restore">${I.upload}Restore backup</button>
  <button type="button" data-nav="#/tracker/documents">${I.folder}Documents</button></div>`;
const rowMenu = a => UI.menu === 'a-' + a.id ? `<div class="dd glass" role="menu">
  <button type="button" data-nav="#/tracker/app/${a.id}">${I.pipeline}Open pipeline</button>
  <button type="button" data-action="tr-edit" data-id="${a.id}">${I.edit}Edit</button>
  ${a.url ? `<a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${I.ext}Open link</a>` : ''}<hr>
  <button type="button" class="danger" data-action="tr-delete" data-id="${a.id}">${I.trash}Delete</button></div>` : '';
function listHTML(L) {
  const sel = UI.sel;
  return `<div class="tr-list ${sel ? 'selecting' : ''}" role="list">
    <div class="tr-head" aria-hidden="true"><span>Application</span><span>Status</span><span>Deadline</span><span>Pipeline</span><span></span></div>
    ${L.map(a => { const p = progress(a);
      const on = sel && sel.has(a.id);
      return `<div class="tr-row ${on ? 'picked' : ''}" ${sel ? `role="checkbox" tabindex="0" data-action="sel-pick" data-id="${a.id}" aria-checked="${!!on}" aria-label="Select ${esc(a.title)}"` : 'role="listitem"'} ${sel ? '' : `data-nav="#/tracker/app/${a.id}"`}>
        <div class="tr-main">${sel ? `<span class="tr-check" aria-hidden="true">${on ? I.check : ''}</span>` : ''}<div class="tr-tx"><div class="tr-title" title="${esc(a.title)}">${esc(a.title)}</div><div class="sub">${esc(applicationMeta(a))}</div><div class="tr-org">${catTag(a.category)}${prioHTML(a.priority)}<span title="${esc(a.org)}" style="min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(a.org || 'No organisation')}</span></div></div></div>
        <div class="tr-c">${stSelect(a)}</div>
        <div class="tr-c">${dueHTML(a.deadline, a.status)}</div>
        <div class="tr-c tr-prog">${p.total ? `<div class="bar"><i style="width:${p.pct}%"></i></div>${p.pct}%` : '<span class="faint">—</span>'}</div>
        <div class="more-menu"><button type="button" class="icon-btn" data-action="tr-rowmenu" data-id="${a.id}" aria-label="Options for ${esc(a.title)}">${I.dots}</button>${rowMenu(a)}</div>
        <div class="tr-meta-m">${stSelect(a)}${dueHTML(a.deadline, a.status)}</div>
      </div>`; }).join('')}
  </div>`;
}
function boardHTML(L) {
  return `<div class="board" role="list">${STATUSES.map(([k, l, c]) => { const col = L.filter(a => a.status === k);
    return `<section class="col ${c}" data-drop="${k}" aria-label="${l}"><div class="col-head"><i></i>${l}<span class="n">${col.length}</span></div>
      ${col.length ? col.map(a => { const p = progress(a);
        return `<article class="bcard" draggable="true" data-drag="${a.id}" data-nav="#/tracker/app/${a.id}" tabindex="0" aria-label="${esc(a.title)}">
          <div class="t">${esc(a.title)}</div><div class="o">${esc(a.org)}</div><div class="sub">${esc(applicationMeta(a))}</div>
          <div class="r">${catTag(a.category)}${prioHTML(a.priority)}</div>
          <div class="r">${dueHTML(a.deadline, a.status)}${p.total ? `<span class="sub">${p.pct}%</span>` : ''}</div>
          ${p.total ? `<div class="bar"><i style="width:${p.pct}%"></i></div>` : ''}
          <div class="only-m" style="margin-top:4px">${stSelect(a)}</div>
        </article>`; }).join('') : '<div class="col-empty">Drop here</div>'}
    </section>`; }).join('')}</div>`;
}

/* ---------- detail ---------- */
function renderAppDetail(r) {
  const a = appById(r.id), m = $('#main');
  if (!a) { m.innerHTML = emptyBox('ghost', `This application was deleted.<br><br><a href="#/tracker">Back to applications</a>`); return; }
  if (!a.pipeline) { generatePipeline(a); persist(); }
  const o = CONFIG.features.cohorts ? matchCohort(a) : null, j = o && S.journey?.[o.id];
  m.innerHTML = trackerTabs(r) + `<button type="button" class="back" data-nav="#/tracker">${I.back}Applications</button>
    <section class="card app-hero">
      <div class="row">${catTag(a.category)}${stSelect(a)}<span class="spacer"></span>
        <button type="button" class="btn btn-ghost btn-sm" data-action="tr-edit" data-id="${a.id}">${I.edit}Edit</button>
        <div class="more-menu"><button type="button" class="icon-btn" data-action="tr-rowmenu" data-id="${a.id}" aria-label="More">${I.dots}</button>${rowMenu(a)}</div></div>
      <h2>${esc(a.title)}</h2><div class="sub" style="font-size:14px">${esc(a.org || 'No organisation')}${a.location ? ' · ' + esc(a.location) : ''}</div><div class="sub">${esc(applicationMeta(a))}</div>
      <div class="kv">
        <div><div class="k">Deadline</div><div class="v">${a.deadline ? dueHTML(a.deadline, a.status) : '<span class="faint">None</span>'}</div></div>
        <div><div class="k">Deadline date</div><div class="v">${a.deadline ? fmtDate(a.deadline) : '—'}</div></div>
        <div><div class="k">Priority</div><div class="v" style="display:flex;gap:6px;align-items:center">${prioHTML(a.priority)}${PRIORITY[a.priority]}</div></div>
        <div><div class="k">Updated</div><div class="v">${ago(a.updatedAt)}</div></div>
      </div>
      ${a.url ? `<div style="margin-top:12px"><a class="link-btn" style="color:var(--brand)" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${I.ext}Application link</a></div>` : ''}
      ${a.notes ? `<div class="notes-box">${fmt(a.notes)}</div>` : ''}
    </section>
    ${o ? `<div class="callout c-violet">${I.cohorts}<div class="grow">${j ? `You're in the <b>${esc(o.name)}</b> cohort at ${stageName(o, j.stage)}.
        <div class="row" style="margin-top:8px"><a class="btn btn-ghost btn-sm" href="#/cohorts/c/${o.id}">Open cohort</a><label class="toggle"><input type="checkbox" data-change="tr-sync" data-id="${o.id}" ${j.sync ? 'checked' : ''}> Keep stage in sync with this tracker</label></div>`
      : `<b>${cnt(total(o))} people</b> are applying to ${esc(o.name)} in Cohorts. Swap advice under a pseudonym.
        <div class="row" style="margin-top:8px"><button type="button" class="btn btn-ghost btn-sm" data-action="tr-join-cohort" data-id="${a.id}">Join this cohort</button></div>`}</div></div>` : ''}
    <div id="appDocs"></div>
    ${pipelineHTML(a)}`;
  appDocsSection(a.id);
}
const matchCohort = a => {
  if (!S.opps) return null;
  if (a.cohortId && opp(a.cohortId)) return opp(a.cohortId);
  const t = a.title.toLowerCase();
  return S.opps.find(o => t.includes(o.name.toLowerCase()) || o.name.toLowerCase().includes(t)) || null;
};

/* ---------- modals ---------- */
function cycleYearOptions(a) {
  const current = new Date().getFullYear(), selected = trackerYear(a);
  return [...new Set([current-2,current-1,current,current+1,current+2,selected])].sort((a,b)=>a-b).map(y => '<option value="' + y + '" ' + (y === selected ? 'selected' : '') + '>' + y + '</option>').join('');
}
function appForm(id, preset = {}) {
  const a = id ? appById(id) : { title: '', org: '', category: 'scholarship', status: 'planning', priority: 2, deadline: null, location: '', url: '', notes: '', ...preset };
  modal(`<form class="modal" data-form="tr-app" data-id="${id || ''}" novalidate role="dialog" aria-modal="true" aria-labelledby="afT">
    <div class="m-head"><h3 id="afT">${id ? 'Edit application' : 'Add application'}</h3>${xBtn}</div>
    <div class="m-body"><div class="form-grid">
      <div class="full"><label class="lbl" for="afTitle">Title</label><input id="afTitle" class="field" name="title" maxlength="120" value="${esc(a.title)}" placeholder="e.g. MSc Chemical Engineering" required></div>
      <div class="full"><label class="lbl" for="afOrg">Organisation <span class="opt">optional</span></label><input id="afOrg" class="field" name="org" maxlength="120" value="${esc(a.org)}" placeholder="University, funder or company"></div>
      <div><label class="lbl" for="afCat">Category</label><select id="afCat" class="field" name="category" data-change="af-category">${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${a.category === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></div>
      <div><label class="lbl" for="afSt">Status</label><select id="afSt" class="field" name="status">${STATUSES.map(([k, l]) => `<option value="${k}" ${a.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div><label class="lbl" for="afDl">Deadline <span class="opt">optional</span></label><input id="afDl" class="field" type="date" name="deadline" value="${toDateInput(a.deadline)}" data-change="af-deadline"></div>
      <div><label class="lbl" for="afYear">Which year or cycle?</label><select id="afYear" class="field" name="cycleYear" data-change="af-year">${cycleYearOptions(a)}</select></div>
      <div><label class="lbl" for="afAttempt">Is this your first time applying?</label><select id="afAttempt" class="field" name="attempt" data-change="af-attempt">${[[1,'First time'],[2,'Second time'],[3,'Third time or more']].map(([n,label])=>'<option value="'+n+'" '+((a.attempt || 1) === n || (n === 3 && a.attempt > 3) ? 'selected' : '')+'>'+label+'</option>').join('')}</select></div>
      <div class="full" id="afLinkedField" ${['scholarship','grant'].includes(a.category) ? '' : 'hidden'}><label class="lbl" for="afLinked">Linked admission application <span class="opt">optional</span></label><select id="afLinked" class="field" name="linkedId"><option value="">None</option>${S.apps.filter(x=>x.category==='admission' && x.id!==id).map(x=>'<option value="'+esc(x.id)+'" '+(a.linkedId===x.id?'selected':'')+'>'+esc(x.title)+'</option>').join('')}</select></div>
      <div><span class="lbl">Priority</span><div class="seg" role="radiogroup" aria-label="Priority" id="afPrio">${[1, 2, 3].map(p => `<button type="button" role="radio" aria-checked="${a.priority === p}" class="${a.priority === p ? 'on' : ''}" data-action="af-prio" data-prio="${p}">${PRIORITY[p]}</button>`).join('')}</div><input type="hidden" name="priority" value="${a.priority}"></div>
      <div><label class="lbl" for="afLoc">Location <span class="opt">optional</span></label><input id="afLoc" class="field" name="location" maxlength="80" value="${esc(a.location)}"></div>
      <div><label class="lbl" for="afUrl">Link <span class="opt">optional</span></label><input id="afUrl" class="field" name="url" type="url" maxlength="400" value="${esc(a.url)}" placeholder="https://"></div>
      <div class="full"><label class="lbl" for="afNotes">Notes <span class="opt">optional</span></label><textarea id="afNotes" class="field" name="notes" maxlength="4000" rows="3">${esc(a.notes)}</textarea></div>
    </div><div class="err" id="afErr" role="alert"></div></div>
    <div class="m-foot">${id ? '' : '<span class="sub">A starter checklist is created for you in Pipeline.</span>'}<span class="spacer"></span><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button type="submit" class="btn btn-primary">${id ? 'Save' : 'Add application'}</button></div>
  </form>`);
  $('#afTitle').focus();
}
FORMS['tr-app'] = f => {
  const d = Object.fromEntries(new FormData(f)), err = $('#afErr');
  const title = d.title.trim(); f.title.classList.remove('bad'); f.url.classList.remove('bad');
  if (title.length < 2) { f.title.classList.add('bad'); err.textContent = 'Add a title (at least 2 characters).'; f.title.focus(); return; }
  if (d.url.trim() && !isUrl(d.url.trim())) { f.url.classList.add('bad'); err.textContent = 'The link must start with http:// or https://'; f.url.focus(); return; }
  const attempt = d.attempt === '3' && appById(f.dataset.id)?.attempt > 3 && !f.dataset.attemptEdited ? appById(f.dataset.id).attempt : +d.attempt;
  if (!Number.isInteger(+d.cycleYear) || !Number.isInteger(attempt) || attempt < 1 || attempt > 10) { err.textContent = 'Choose a valid year and attempt.'; return; }
  const data = { cycleYear: +d.cycleYear, attempt, linkedId: ['scholarship','grant'].includes(d.category) ? d.linkedId || null : null, title, org: d.org.trim(), category: d.category, status: d.status, priority: clamp(+d.priority || 2, 1, 3), deadline: fromDateInput(d.deadline), location: d.location.trim(), url: d.url.trim(), notes: d.notes.trim() };
  const id = f.dataset.id;
  const before = id && appById(id)?.status, wasEmpty = !id && !S.apps.length;   // only the add form celebrates a first application, not imports
  const a = trApi.save(data, id || null);
  if (wasEmpty && typeof celebrate === 'function') setTimeout(() => celebrate('first', a.title), 400);
  const changedStatus = id && before !== data.status;

  if (!id) {
    generatePipeline(a);
    trackerCloud.enrollNew(a);
    if (PIPELINE_SUBMITTED.includes(a.status)) pipelineChange(a, at => completePreSubmission(a, at), { forceUndo: true, notice: UI.trSaveNotice });
    else if (persist(true)) toast('Application added' + UI.trSaveNotice, 'check');
  } else if (!changedStatus && !localSaveFailed) toast('Saved' + UI.trSaveNotice, 'check');
  closeModal();
  if (!id) nav('#/tracker/app/' + a.id); else render();
};

function importModal() {
  const imported = new Set(S.apps.map(a => a.hubId).filter(Boolean));
  const L = S.hubItems.filter(it => it.status === 'published' && (it.type === 'opportunity' || it.type === 'event') && !imported.has(it.id));
  modal(`<form class="modal" data-form="tr-import" role="dialog" aria-modal="true" aria-labelledby="imT">
    <div class="m-head"><h3 id="imT">Import from Applications Hub</h3>${xBtn}</div>
    <div class="m-body">${L.length ? `<p class="sub" style="margin:0 0 8px">Published opportunities and events you haven't added yet.</p><div class="pick-list">${L.map(it => `<label class="pick"><input type="checkbox" name="ids" value="${it.id}" style="accent-color:var(--brand);width:18px;height:18px">
        <span class="hub-ico ${HUB_KIND(it).c}">${I[HUB_KIND(it).icon]}</span><span class="grow"><span class="t" style="display:block">${esc(it.title)}</span><span class="o" style="display:block">${esc(it.org || '')}${it.deadline ? ' · ' + dueText(it.deadline) : it.eventAt ? ' · ' + fmtDateTime(it.eventAt) : ''}</span></span></label>`).join('')}</div>`
      : `<div class="empty" style="padding:24px"><div class="e">${I.hub}</div>You've imported everything published in the Hub.</div>`}</div>
    <div class="m-foot"><a class="link-btn" href="#/hub">${I.hub}Browse the Hub</a><span class="spacer"></span><button type="button" class="btn btn-ghost" data-action="close">Cancel</button>${L.length ? '<button type="submit" class="btn btn-primary">Import selected</button>' : ''}</div></form>`);
}
const hubToApp = it => ({
  title: it.title, org: it.org || '', category: it.oppType && CATS[it.oppType] ? it.oppType : it.type === 'event' ? 'general' : 'general',
  status: 'planning', priority: 2, deadline: it.deadline || it.eventAt || null, location: it.location || '', url: it.regUrl || it.sourceUrl || '',
  notes: it.description ? it.description.slice(0, 600) : '', hubId: it.id, cohortId: it.opp || null
});
function importHubItems(ids) {
  const made = ids.map(id => S.hubItems.find(x => x.id === id)).filter(Boolean).map(it => { const a = trApi.save(hubToApp(it)); generatePipeline(a); return a; });
  persist(); return made;
}
FORMS['tr-import'] = f => {
  const ids = [...f.querySelectorAll('input[name="ids"]:checked')].map(x => x.value);
  if (!ids.length) { toast('Select at least one item'); return; }
  const made = importHubItems(ids); closeModal(); if (persist(true)) toast(`Imported ${made.length} item${made.length > 1 ? 's' : ''}`, 'importI'); nav('#/tracker');
};

function exportCSV(list = S.apps) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Title', 'Organisation', 'Category', 'Status', 'Priority', 'Deadline', 'Cycle year', 'Attempt', 'Location', 'Link', 'Pipeline %', 'Notes', 'Updated'];
  const rows = list.map(a => [a.title, a.org, CATS[a.category]?.label, ST[a.status].label, PRIORITY[a.priority], a.deadline ? toDateInput(a.deadline) : '', trackerYear(a), a.attempt || 1, a.location, a.url, progress(a).pct, a.notes, new Date(a.updatedAt).toISOString()].map(q).join(','));
  download(`scholarsgram-applications-${toDateInput(now())}.csv`, '\ufeff' + [head.map(q).join(','), ...rows].join('\r\n'), 'text/csv;charset=utf-8');
  toast(list === S.apps ? 'CSV exported' : `Exported ${list.length} to CSV`, 'sheet');
}
function backupJSON() {
  const data = { app: 'ScholarsGram', kind: 'applytracker-backup', version: 7, exportedAt: new Date().toISOString(), name: S.guestName, apps: S.apps };
  download(`scholarsgram-backup-${toDateInput(now())}.json`, JSON.stringify(data, null, 2), 'application/json');
  toast('Backup downloaded. Documents are not included.', 'download');
}
let pendingRestore = null;
function restoreFromFile(file) {
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) { toast('That file is too large for a backup'); return; }
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const d = JSON.parse(rd.result);
      const apps = Array.isArray(d) ? d : d.apps;
      if (!Array.isArray(apps) || apps.some(a => !a || typeof a.title !== 'string')) throw new Error('bad');
      pendingRestore = apps.filter(a => ST[a.status] && CATS[a.category]).map(a => trackerAppDefaults({ ...a, id: a.id || uid(), priority: clamp(+a.priority || 2, 1, 3) }));
      modal(`<div class="modal narrow" role="dialog" aria-modal="true" aria-labelledby="rsT"><div class="m-body" style="padding:24px 20px 8px">
        <h3 id="rsT" style="font-size:17px;margin-bottom:6px">Restore ${pendingRestore.length} application${pendingRestore.length === 1 ? '' : 's'}?</h3>
        <p class="sub" style="font-size:14px;margin:0">Merge keeps your current applications and adds new ones. Replace swaps everything for the backup.</p></div>
        <div class="m-foot" style="border:0;justify-content:flex-end"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button type="button" class="btn btn-danger" data-action="tr-restore-go" data-mode="replace">Replace</button><button type="button" class="btn btn-primary" data-action="tr-restore-go" data-mode="merge">Merge</button></div></div>`);
    } catch { toast('That file isn\'t a ScholarsGram backup', 'alert'); }
  };
  rd.readAsText(file);
}

/* ---------- actions ---------- */
Object.assign(ACTIONS, {
  'tr-add': () => appForm(null),
  'af-prio': a => { const g = a.closest('.seg'); g.querySelectorAll('button').forEach(b => { const on = b === a; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); a.closest('form').priority.value = a.dataset.prio; },
  'tr-edit': a => { UI.menu = null; appForm(a.dataset.id); },
  'tr-delete': a => { UI.menu = null; const app = appById(a.dataset.id);
    confirmModal({ title: 'Delete this application?', body: `<b>${esc(app.title)}</b> and its pipeline will be removed. Attached documents stay in Documents.${trackerCloud.needsDelete(app.id) ? ' This will also remove its cloud copy.' : ''}`, ok: 'Delete', danger: true },
      () => { if (trApi.remove(app.id,{cloudConfirmed:true})) toast('Deleted', 'trash'); nav('#/tracker'); }); render(); },
  'tr-rowmenu': (a, e) => { e.stopPropagation(); UI.menu = UI.menu === 'a-' + a.dataset.id ? null : 'a-' + a.dataset.id; render(); },
  'tr-datamenu': (a, e) => { e.stopPropagation(); UI.menu = UI.menu === 'tr-data' ? null : 'tr-data'; render(); },
  'tr-view': a => { S.tr.view = a.dataset.v; if (a.dataset.v !== 'list') UI.sel = null; persist(); render(); },
  'tr-clear': () => { Object.assign(S.tr, { q: '', status: 'all', cat: 'all', year: 'all' }); persist(); render(); },
  'tr-import': () => { UI.menu = null; importModal(); },
  'tr-csv': () => { UI.menu = null; if (!S.apps.length) return toast('Nothing to export yet'); exportCSV(); },
  'tr-backup': () => { UI.menu = null; backupJSON(); },
  'tr-restore': () => { UI.menu = null; $('#restoreFile').value = ''; $('#restoreFile').click(); },
  'tr-restore-go': a => {
    if (!pendingRestore) return;
    if (a.dataset.mode === 'replace') S.apps = pendingRestore;
    else { const ids = new Set(S.apps.map(x => x.id)); pendingRestore.forEach(x => { if (!ids.has(x.id)) S.apps.push(x); }); }
    clearInvalidTrackerLinks(); const saved = persist(true); closeModal(); if (saved) toast(`Restored ${pendingRestore.length} application${pendingRestore.length === 1 ? '' : 's'}`, 'upload'); pendingRestore = null; nav('#/tracker');
  },
  'tr-name': () => modal(`<form class="modal narrow" data-form="tr-name" role="dialog" aria-modal="true" aria-labelledby="nmT">
      <div class="m-head"><h3 id="nmT">Name shown in your tracker</h3>${xBtn}</div>
      <div class="m-body"><input class="field" name="name" maxlength="40" value="${esc(displayName())}" placeholder="Your first name" aria-labelledby="nmT"><p class="help">Only shown to you. ${signedIn() ? 'Also updates your account display name.' : ''}</p></div>
      <div class="m-foot" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-primary" type="submit">Save</button></div></form>`),
  'tr-join-cohort': async a => {
    const app = appById(a.dataset.id), o = matchCohort(app);
    if (!signedIn()) { toast('Sign in to join cohorts', 'lock'); openAccount('login'); return; }
    if (!S.me) { nav('#/cohorts'); return; }
    if (!app || !o) return;
    if (!S.journey[o.id]) {
      const joined = await api.joinCohort(o.id, trackerToStage(app.status));
      if ((!CONFIG.demo && !joined) || !S.journey[o.id] || appById(app.id) !== app) return;
    }
    app.cohortId = o.id; persist(); toast(`Joined ${o.name} at ${stageName(o, S.journey[o.id].stage)}`, 'check'); render();
  }
});
FORMS['tr-name'] = f => {
  const v = f.name.value.trim().slice(0, 40);
  S.guestName = v; if (CONFIG.demo && S.account) S.account.name = v || S.account.name; const saved = persist(true); closeModal(); if (saved) toast('Name updated', 'check'); render();
};
Object.assign(CHANGES, {
  'tr-status': el => { trApi.setStatus(el.dataset.id, el.value); render(); },
  'af-category': el => { $('#afLinkedField').hidden = !['scholarship','grant'].includes(el.value); },
  'af-year': el => { el.form.dataset.cycleEdited = '1'; },
  'af-attempt': el => { el.form.dataset.attemptEdited = '1'; },
  'af-deadline': el => { if (!el.form.dataset.id && !el.form.dataset.cycleEdited) $('#afYear').innerHTML = cycleYearOptions({deadline:fromDateInput(el.value)}); },
  'tr-filter': el => { S.tr[el.dataset.k] = el.value; persist(); render(); },
  'tr-sync': el => { const j = S.journey[el.dataset.id]; if (j) { j.sync = el.checked; persist(); toast(el.checked ? 'Stage will follow this tracker' : 'Stage sync off', 'refresh'); } },
  'restore-file': el => restoreFromFile(el.files[0])
});
let trQT;
INPUTS['tr-q'] = el => { clearTimeout(trQT); trQT = setTimeout(() => { S.tr.q = el.value; persist(); const pos = el.selectionStart; render(); const n = $('[data-input="tr-q"]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 160); };

/* board drag and drop (desktop); mobile uses the inline status select */
let dragId = null;
document.addEventListener('dragstart', e => { const c = e.target.closest?.('[data-drag]'); if (!c) return; dragId = c.dataset.drag; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); });
document.addEventListener('dragend', e => { e.target.closest?.('[data-drag]')?.classList.remove('dragging'); $$('.col.drop-on').forEach(c => c.classList.remove('drop-on')); });
document.addEventListener('dragover', e => { const col = e.target.closest?.('[data-drop]'); if (!col || !dragId) return; e.preventDefault(); $$('.col.drop-on').forEach(c => c !== col && c.classList.remove('drop-on')); col.classList.add('drop-on'); });
document.addEventListener('drop', e => { const col = e.target.closest?.('[data-drop]'); if (!col || !dragId) return; e.preventDefault(); const id = dragId; dragId = null;
  if (appById(id).status !== col.dataset.drop) { trApi.setStatus(id, col.dataset.drop, 'Moved to ' + ST[col.dataset.drop].label); } render(); });
