/* =====================================================================
   ScholarsGram v6 · analytics.js — ApplyTracker Analytics
   Recorded application journeys. No invented interviews or transitions.
   ===================================================================== */

const STAGE_GROUPS = [
  ['Preparing', ['planning', 'preparing'], 'c-sky'], ['Submitted', ['submitted', 'awaiting'], 'c-brand'],
  ['Interview', ['interview'], 'c-gold'], ['Offer', ['offer'], 'c-mint'], ['Waitlisted', ['waitlisted'], 'c-sun'],
  ['Rejected', ['rejected'], 'c-rose'], ['Withdrawn', ['withdrawn'], 'c-faint']
];
const stageOf = s => STAGE_GROUPS.find(g => g[1].includes(s));

function trackerMetrics(apps = S.apps) {
  const by = s => apps.filter(a => s.includes(a.status)).length;
  const offers = by(['offer']), rejections = by(['rejected']), decisions = by(['offer', 'waitlisted', 'rejected']);
  const pending = by(['submitted', 'awaiting', 'interview']);
  return {
    total: apps.length, offers, rejections, decisions, pending,
    offerRate: pct(offers, decisions), resolution: pct(decisions, decisions + pending),
    overdue: apps.filter(applicationOverdue),
    due7: apps.filter(applicationDueSoon)
  };
}
/* Pure aggregation: no storage, timestamps, IDs or mutations. History order is append order. */
function buildJourney(apps) {
  const paths = apps.map(a => {
    const history = Array.isArray(a.statusHistory) ? a.statusHistory.filter(h => h && STAGE_GROUPS.some(g => g[1].includes(h.status))) : [];
    const latest = a.status || history[history.length - 1]?.status;
    const statuses = history.map(h => h.status);
    const preparation = ['planning', 'preparing'].includes(latest);
    const applied = statuses.some(s => ['submitted','awaiting','interview','offer','waitlisted','rejected'].includes(s)) ||
      ['submitted','awaiting','interview','offer','waitlisted','rejected'].includes(latest);
    const interview = history.some(h => h.status === 'interview') || latest === 'interview';
    const unknown = (history.length === 1 && history[0].inferred === true || !history.length) &&
      ['offer','waitlisted','rejected'].includes(latest);
    const nodes = [];
    if (applied) nodes.push('applied');
    if (unknown) nodes.push('unrecorded');
    else if (interview) nodes.push('interview');
    if (preparation) nodes.push('preparation');
    else if (['submitted','awaiting','interview'].includes(latest)) nodes.push('pending');
    else if (['offer','waitlisted','rejected','withdrawn'].includes(latest)) nodes.push(latest);
    return { category: CATS[a.category] ? a.category : 'general', nodes };
  }).filter(p => p.nodes.length);
  const counts = new Map(), links = new Map();
  for (const p of paths) {
    const route = ['category:' + p.category, ...p.nodes];
    for (const id of route) counts.set(id, (counts.get(id) || 0) + 1);
    for (let i = 1; i < route.length; i++) {
      const key = route[i - 1] + '>' + route[i];
      if (!links.has(key)) links.set(key, { source: route[i - 1], target: route[i], value: 0 });
      links.get(key).value++;
    }
  }
  return { paths, nodes: [...counts].map(([id,value]) => ({id,value})), links: [...links.values()],
    unrecorded: paths.filter(p => p.nodes.includes('unrecorded')).length };
}
const JOURNEY_NODES = {
  applied: ['Applied', 'c-brand', 1], interview: ['Interview', 'c-gold', 2],
  unrecorded: ['Stage not recorded', 'c-faint', 2], preparation: ['In preparation', 'c-sky', 3],
  pending: ['Awaiting outcome', 'c-violet', 3], offer: ['Offer', 'c-mint', 3],
  waitlisted: ['Waitlisted', 'c-sun', 3], rejected: ['Rejected', 'c-rose', 3], withdrawn: ['Withdrawn', 'c-faint', 3]
};
const journeyApps = () => S.apps.filter(a => !S.tr.year || S.tr.year === 'all' || trackerYear(a) === +S.tr.year);
const journeyNote = journey => journey.unrecorded ? '<p class="sub">Stage not recorded: these applications have no recorded earlier stages, so an Interview cannot be assumed.</p>' : '';
function sankeySVG(apps) {
  const journey = buildJourney(apps), W = 900, NW = 10, pad = 26, total = journey.paths.length;
  if (!total) return '<svg class="sankey" viewBox="0 0 900 220" role="img" aria-label="No recorded application stages"></svg>';
  const order = [...Object.keys(CATS).map(k => 'category:' + k), ...Object.keys(JOURNEY_NODES)];
  const nodes = journey.nodes.sort((a,b) => order.indexOf(a.id) - order.indexOf(b.id)).map(n => {
    const cat = n.id.startsWith('category:') && CATS[n.id.slice(9)];
    return {...n, label: cat ? cat.label : JOURNEY_NODES[n.id][0], c: cat ? cat.c : JOURNEY_NODES[n.id][1],
      column: cat ? 0 : JOURNEY_NODES[n.id][2], incoming: 0, outgoing: 0};
  });
  const columns = [0,1,2,3].map(c => nodes.filter(n => n.column === c));
  const H = Math.max(300, ...columns.map(c => c.length * 58));
  const scale = Math.min(...columns.filter(c => c.length).map(c => (H - pad * (c.length - 1)) / c.reduce((sum,n) => sum + n.value,0)));
  for (const column of columns) {
    let y = (H - column.reduce((sum,n) => sum + n.value * scale,0) - pad * (column.length - 1)) / 2;
    for (const n of column) { n.x = [112,310,518,724][n.column]; n.y = y; n.h = n.value * scale; y += n.h + pad; }
  }
  const byId = Object.fromEntries(nodes.map(n => [n.id,n]));
  const links = journey.links.map(link => {
    const a = byId[link.source], b = byId[link.target], h = link.value * scale;
    const ya = a.y + a.outgoing, yb = b.y + b.incoming, x = a.x + NW, mx = (x + b.x) / 2;
    a.outgoing += h; b.incoming += h;
    return '<path class="' + a.c + '" style="fill:var(--c);opacity:.26" d="M' + x + ',' + ya + ' C' + mx + ',' + ya + ' ' + mx + ',' + yb + ' ' + b.x + ',' + yb + ' L' + b.x + ',' + (yb+h) + ' C' + mx + ',' + (yb+h) + ' ' + mx + ',' + (ya+h) + ' ' + x + ',' + (ya+h) + ' Z"><title>' + a.label + ' → ' + b.label + ': ' + link.value + '</title></path>';
  }).join('');
  const labels = nodes.map(n => {
    const left = n.column === 0, x = left ? n.x - 8 : n.x + NW + 8, anchor = left ? 'end' : 'start';
    return '<g data-journey-node="' + n.id + '"><rect class="' + n.c + '" style="fill:var(--c)" x="' + n.x + '" y="' + n.y + '" width="' + NW + '" height="' + Math.max(2,n.h) + '" rx="3"/><text x="' + x + '" y="' + (n.y+n.h/2-2) + '" text-anchor="' + anchor + '">' + n.label + '</text><text class="v" x="' + x + '" y="' + (n.y+n.h/2+13) + '" text-anchor="' + anchor + '">' + n.value + '</text></g>';
  }).join('');
  return '<svg class="sankey" style="min-width:760px" viewBox="0 -6 ' + W + ' ' + (H+22) + '" role="img" aria-label="Application journeys built from recorded stages">' + links + labels + '</svg>';
}

const hbars = (rows, label = 130) => { const max = Math.max(1, ...rows.map(r => r[1]));
  return `<div class="hbars">${rows.map(([l, v, c]) => `<div class="hbar" style="grid-template-columns:${label}px minmax(0,1fr) 36px"><span>${l}</span><div class="bar ${c}"><i style="width:${v / max * 100}%;background:var(--c)"></i></div><b>${v}</b></div>`).join('')}</div>`; };

function analyticsView() {
  const apps = S.apps, m = trackerMetrics(apps);
  const head = `<div class="page-head"><div class="ptile">${I.chart}</div><div class="grow"><h1 class="page-title">Analytics</h1>
    <p class="page-sub">Built from the stages you recorded.</p></div></div>`;
  if (!apps.length) return head + emptyBox('chart', 'Add applications and your numbers appear here.', 'No data yet');
  const tile = (c, icon, k, v, d) => `<div class="tile ${c}"><div class="k">${I[icon]}${k}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
  const risk = [...m.overdue.map(a => [a, 'over']), ...m.due7.map(a => [a, 'soon'])];
  return head + `
    <div class="tiles">
      ${tile('c-brand', 'tracker', 'Total', m.total, `${apps.filter(isActive).length} active`)}
      ${tile('c-violet', 'hourglass', 'Pending decisions', m.pending, 'submitted or interviewing')}
      ${tile('c-mint', 'award', 'Offer rate', m.decisions ? m.offerRate + '%' : '—', `${m.offers} offer${m.offers === 1 ? '' : 's'} from ${m.decisions} decision${m.decisions === 1 ? '' : 's'}`)}
      ${tile('c-sky', 'checkCircle', 'Decisions resolved', m.decisions + m.pending ? m.resolution + '%' : '—', `${m.rejections} rejection${m.rejections === 1 ? '' : 's'}`)}
    </div>
    <section class="card chart-card" id="sankeyCard"><div class="row" style="align-items:flex-start;flex-wrap:nowrap"><div style="flex:1;min-width:0"><h3>Where your applications are</h3><p class="sub">Category on the left, recorded stages to the right. Hover a band for its count.</p></div>
      <button type="button" class="icon-btn" data-action="sk-download" aria-label="Download as image" title="Download as image">${I.download}</button>
      <button type="button" class="btn btn-ghost btn-sm" data-action="sk-share">${I.cohorts}<span class="hide-xs">Share</span></button></div><label class="lbl" for="skYear">Year</label><select id="skYear" class="field" data-change="tr-filter" data-k="year"><option value="all">All years</option>${[...new Set([...apps.map(trackerYear), ...(S.tr.year && S.tr.year !== "all" ? [+S.tr.year] : [])])].sort((a,b)=>b-a).map(y=>'<option value="'+y+'" '+(+S.tr.year===y?'selected':'')+'>'+y+'</option>').join("")}</select><div style="overflow-x:auto" tabindex="0" aria-label="Scrollable application journey chart">${sankeySVG(journeyApps())}</div>${journeyNote(buildJourney(journeyApps()))}</section>
    <div class="two-col">
      <section class="card chart-card"><h3>By status</h3><p class="sub">Current status of every application.</p>
        ${hbars(STATUSES.map(([k, l, c]) => [l, apps.filter(a => a.status === k).length, c]).filter(r => r[1]))}</section>
      <section class="card chart-card"><h3>By category</h3><p class="sub">What you're applying for.</p>
        ${hbars(Object.entries(CATS).map(([k, v]) => [v.label, apps.filter(a => a.category === k).length, v.c]).filter(r => r[1]), 100)}</section>
    </div>
    <section class="card chart-card" style="margin-top:16px"><h3>Deadline risk</h3><p class="sub">${m.overdue.length} overdue before submission · ${m.due7.length} due in the next 7 days</p>
      ${risk.length ? risk.map(([a]) => `<button type="button" class="mini-row" data-nav="#/tracker/app/${a.id}">${catTag(a.category)}<span class="grow"><span class="t" style="display:block">${esc(a.title)}</span><span class="s" style="display:block">${ST[a.status].label}</span></span>${dueHTML(a.deadline, a.status)}</button>`).join('')
        : '<p class="sub" style="margin:0">Nothing at risk right now.</p>'}</section>`;
}
