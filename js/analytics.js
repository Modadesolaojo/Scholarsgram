/* =====================================================================
   ScholarsGram v6 · analytics.js — ApplyTracker Analytics
   A snapshot of current state, not a history. No invented transitions.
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
    overdue: apps.filter(a => PRE_SUBMIT.includes(a.status) && a.deadline && a.deadline < now()),
    due7: apps.filter(a => !PIPELINE_NO_OVERDUE.includes(a.status) && a.deadline && daysUntil(a.deadline) >= 0 && daysUntil(a.deadline) <= 7)
  };
}
function sankeySVG(apps) {
  const cats = Object.keys(CATS).map(k => [k, apps.filter(a => a.category === k).length]).filter(x => x[1]);
  const stages = STAGE_GROUPS.map(g => [g, apps.filter(a => g[1].includes(a.status)).length]).filter(x => x[1]);
  const W = 640, LL = 118, LR = 128, NW = 10, pad = 20, n = Math.max(cats.length, stages.length);
  const Hh = Math.max(220, n * 54), total = apps.length;
  const scale = Math.min((Hh - pad * (cats.length - 1)) / total, (Hh - pad * (stages.length - 1)) / total);
  const place = arr => { const used = total * scale + pad * (arr.length - 1); let y = (Hh - used) / 2; return arr.map(([k, v]) => { const o = { k, v, y, h: v * scale, cur: y }; y += v * scale + pad; return o; }); };
  const L = place(cats), R = place(stages.map(([g, v]) => [g, v]));
  const x0 = LL, x1 = W - LR - NW, mx = (x0 + NW + x1) / 2;
  let links = '';
  L.forEach(l => R.forEach(r => {
    const v = apps.filter(a => a.category === l.k && r.k[1].includes(a.status)).length; if (!v) return;
    const h = v * scale, ya = l.cur, yb = r.cur; l.cur += h; r.cur += h;
    links += `<path class="${CATS[l.k].c}" style="fill:var(--c);opacity:.26" d="M${x0 + NW},${ya} C${mx},${ya} ${mx},${yb} ${x1},${yb} L${x1},${yb + h} C${mx},${yb + h} ${mx},${ya + h} ${x0 + NW},${ya + h} Z"><title>${CATS[l.k].label} → ${r.k[0]}: ${v}</title></path>`;
  }));
  const nodes = L.map(l => `<rect class="${CATS[l.k].c}" style="fill:var(--c)" x="${x0}" y="${l.y}" width="${NW}" height="${Math.max(2, l.h)}" rx="3"/>
      <text x="${x0 - 8}" y="${l.y + l.h / 2 - 2}" text-anchor="end">${CATS[l.k].label}</text><text class="v" x="${x0 - 8}" y="${l.y + l.h / 2 + 13}" text-anchor="end">${l.v}</text>`).join('') +
    R.map(r => `<rect class="${r.k[2]}" style="fill:var(--c)" x="${x1}" y="${r.y}" width="${NW}" height="${Math.max(2, r.h)}" rx="3"/>
      <text x="${x1 + NW + 8}" y="${r.y + r.h / 2 - 2}">${r.k[0]}</text><text class="v" x="${x1 + NW + 8}" y="${r.y + r.h / 2 + 13}">${r.v}</text>`).join('');
  return `<svg class="sankey" viewBox="0 -6 ${W} ${Hh + 22}" role="img" aria-label="Applications flowing from category to current stage">${links}${nodes}</svg>`;
}
const hbars = (rows, label = 130) => { const max = Math.max(1, ...rows.map(r => r[1]));
  return `<div class="hbars">${rows.map(([l, v, c]) => `<div class="hbar" style="grid-template-columns:${label}px minmax(0,1fr) 36px"><span>${l}</span><div class="bar ${c}"><i style="width:${v / max * 100}%;background:var(--c)"></i></div><b>${v}</b></div>`).join('')}</div>`; };

function analyticsView() {
  const apps = S.apps, m = trackerMetrics(apps);
  const head = `<div class="page-head"><div class="ptile">${I.chart}</div><div class="grow"><h1 class="page-title">Analytics</h1>
    <p class="page-sub">A snapshot, not a history. Based on where each application is right now.</p></div></div>`;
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
    <section class="card chart-card" id="sankeyCard"><div class="row" style="align-items:flex-start;flex-wrap:nowrap"><div style="flex:1;min-width:0"><h3>Where your applications are</h3><p class="sub">Category on the left, current stage on the right. Hover a band for its count.</p></div>
      <button type="button" class="icon-btn" data-action="sk-download" aria-label="Download as image" title="Download as image">${I.download}</button>
      <button type="button" class="btn btn-ghost btn-sm" data-action="sk-share">${I.cohorts}<span class="hide-xs">Share</span></button></div>${sankeySVG(apps)}</section>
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
