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
    overdue: apps.filter(applicationOverdue),
    due7: apps.filter(applicationDueSoon)
  };
}
function sankeySVG(apps, { names = false } = {}) {
  const left = names ? [
    ...apps.slice(0,12).map(a => ({label:a.title,full:a.title,category:a.category,apps:[a],named:true})),
    ...Object.keys(CATS).map(category => ({label:'Other '+CATS[category].label,category,apps:apps.slice(12).filter(a=>a.category===category)})).filter(n=>n.apps.length)
  ] : Object.keys(CATS).map(category => ({label:CATS[category].label,category,apps:apps.filter(a=>a.category===category)})).filter(n=>n.apps.length);
  const stages = STAGE_GROUPS.map(g => [g,apps.filter(a=>g[1].includes(a.status)).length]).filter(x=>x[1]);
  if (!apps.length) return '';
  const W = names ? 780 : 640, LL = names ? 256 : 118, LR = 128, NW = 10, pad = 20;
  const baseH = Math.max(220,Math.max(left.length,stages.length)*(names?64:54)), total=apps.length;
  const scale=Math.min((baseH-pad*(left.length-1))/total,(baseH-pad*(stages.length-1))/total);
  const reserve=names&&(left.some(n=>n.apps.length*scale<40)||stages.some(([,v])=>v*scale<40));
  const nodeHeight=v=>reserve?Math.max(40,v*scale):v*scale;
  const Hh=reserve?Math.max(baseH,left.reduce((h,n)=>h+nodeHeight(n.apps.length),0)+pad*(left.length-1),stages.reduce((h,[,v])=>h+nodeHeight(v),0)+pad*(stages.length-1)):baseH;
  const place=arr=>{const used=(reserve?arr.reduce((h,n)=>h+nodeHeight(n.v),0):total*scale)+pad*(arr.length-1);let y=(Hh-used)/2;return arr.map(n=>{const h=nodeHeight(n.v),o={...n,y,h,cur:reserve?y+(h-n.v*scale)/2:y};y+=h+pad;return o;});};
  const L=place(left.map(n=>({...n,v:n.apps.length}))),R=place(stages.map(([g,v])=>({g,v})));
  const x0=LL,x1=W-LR-NW,mx=(x0+NW+x1)/2;
  let links='';
  L.forEach(l=>R.forEach(r=>{
    const v=l.apps.filter(a=>r.g[1].includes(a.status)).length;if(!v)return;
    const h=v*scale,ya=l.cur,yb=r.cur;l.cur+=h;r.cur+=h;
    links+='<path class="'+CATS[l.category].c+'" style="fill:var(--c);opacity:.26" d="M'+(x0+NW)+','+ya+' C'+mx+','+ya+' '+mx+','+yb+' '+x1+','+yb+' L'+x1+','+(yb+h)+' C'+mx+','+(yb+h)+' '+mx+','+(ya+h)+' '+(x0+NW)+','+(ya+h)+' Z"><title>'+esc(l.label)+' → '+r.g[0]+': '+v+'</title></path>';
  }));
  const nodes=L.map(l=>{
    const full=l.full||l.label,short=Array.from(l.label).length>24?Array.from(l.label).slice(0,23).join('')+'…':l.label;
    // Two short lines keep programme labels readable on mobile as well as in PNGs.
    const glyphs=Array.from(short),split=glyphs.lastIndexOf(' ',14),cut=split>5?split:12,lines=l.named&&glyphs.length>14?[glyphs.slice(0,cut).join(''),glyphs.slice(cut).join('').trim()]:[short];
    const y=l.y+l.h/2,meta=l.named?' · '+l.apps[0].cycleYear+' · attempt '+l.apps[0].attempt:'';
    return '<g '+(l.named?'data-programme-node="true"':'data-category-node="'+l.category+'"')+' role="img" aria-label="'+esc(full+meta)+'"><title>'+esc(full+meta)+'</title><rect class="'+CATS[l.category].c+'" style="fill:var(--c)" x="'+x0+'" y="'+l.y+'" width="'+NW+'" height="'+Math.max(2,l.h)+'" rx="3"/><text x="'+(x0-8)+'" y="'+(y-(lines.length===2?10:2))+'" text-anchor="end">'+lines.map((line,i)=>'<tspan x="'+(x0-8)+'" dy="'+(i?14:0)+'">'+esc(line)+'</tspan>').join('')+'</text><text class="v" x="'+(x0-8)+'" y="'+(y+(lines.length===2?18:13))+'" text-anchor="end">'+l.v+'</text></g>';
  }).join('')+R.map(r=>'<rect class="'+r.g[2]+'" style="fill:var(--c)" x="'+x1+'" y="'+r.y+'" width="'+NW+'" height="'+Math.max(2,r.h)+'" rx="3"/><text x="'+(x1+NW+8)+'" y="'+(r.y+r.h/2-2)+'">'+r.g[0]+'</text><text class="v" x="'+(x1+NW+8)+'" y="'+(r.y+r.h/2+13)+'">'+r.v+'</text>').join('');
  return '<svg class="sankey" '+(names?'style="min-width:640px" ':'')+'viewBox="0 -6 '+W+' '+(Hh+22)+'" role="img" aria-label="'+(names?'Selected programmes flowing to current stage':'Applications flowing from category to current stage')+'">'+links+nodes+'</svg>';
}
const sankeyCategories = () => UI.skCategories || Object.keys(CATS);
const sankeyApps = () => S.apps.filter(a => (S.tr.year === 'all' || !S.tr.year || trackerYear(a) === +S.tr.year) && sankeyCategories().includes(a.category));
const sankeyFilterCaption = () => 'Year: '+(S.tr.year && S.tr.year !== 'all' ? S.tr.year : 'All years')+' · Categories: '+sankeyCategories().map(k=>CATS[k].label).join(', ');
const snapshotGroupingText = apps => apps.length>12 ? (apps.length-12)+' additional application'+(apps.length===13?' is':'s are')+' grouped by category after the first 12 in deadline order.' : '';
const snapshotGroupNote = apps => apps.length>12 ? '<p class="sub">'+snapshotGroupingText(apps)+'</p>' : '';
function snapshotCopy(apps) {
  const rows=apps.map((a,i)=>({a,i})).sort((x,y)=>(x.a.deadline??Infinity)-(y.a.deadline??Infinity)||x.i-y.i).map(({a})=>Object.freeze({
    title:a.title,category:a.category,status:a.status,cycleYear:trackerYear(a),attempt:a.attempt||1
  }));
  const caption='Selected applications · Years: '+[...new Set(rows.map(a=>a.cycleYear))].sort().join(', ')+' · Categories: '+Object.keys(CATS).filter(k=>rows.some(a=>a.category===k)).map(k=>CATS[k].label).join(', ');
  return Object.freeze({kind:'current-stage-snapshot',apps:Object.freeze(rows),caption});
}
function snapshotModal() {
  const apps=selApps();if(!apps.length)return;
  UI.skSnapshot=snapshotCopy(apps);
  modal('<div class="modal" role="dialog" aria-modal="true" aria-labelledby="skSnapshotTitle" style="max-width:900px"><div class="m-head"><h3 id="skSnapshotTitle">Application snapshot</h3>'+xBtn+'</div><div class="m-body" id="snapshotCard"><p class="sub">'+esc(UI.skSnapshot.caption)+'</p><div style="overflow-x:auto" tabindex="0" aria-label="Scrollable programme snapshot">'+sankeySVG(UI.skSnapshot.apps,{names:true})+'</div>'+snapshotGroupNote(UI.skSnapshot.apps)+'</div><div class="m-foot"><button type="button" class="btn btn-ghost" data-action="sk-share" data-snapshot="1">'+I.cohorts+'Share</button><span class="spacer"></span><button type="button" class="btn btn-primary" data-action="sk-download" data-snapshot="1">'+I.download+'Download image</button></div></div>');
}
Object.assign(ACTIONS,{
  'sk-category': a => {const cats=sankeyCategories(),key=a.dataset.cat;if(!CATS[key])return;if(cats.includes(key)){if(cats.length===1)return;UI.skCategories=cats.filter(k=>k!==key);}else UI.skCategories=[...cats,key];render();},
  'sk-clear': () => {S.tr.year='all';UI.skCategories=Object.keys(CATS);persist();render();},
  'sel-snapshot': () => snapshotModal()
});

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
      <button type="button" class="btn btn-ghost btn-sm" data-action="sk-share">${I.cohorts}<span class="hide-xs">Share</span></button></div><label class="lbl" for="skYear">Year</label><select id="skYear" class="field" data-change="tr-filter" data-k="year"><option value="all">All years</option>${[...new Set([...apps.map(trackerYear), ...(S.tr.year && S.tr.year !== "all" ? [+S.tr.year] : [])])].sort((a,b)=>b-a).map(y=>'<option value="'+y+'" '+(+S.tr.year===y?'selected':'')+'>'+y+'</option>').join("")}</select><div class="toolbar" role="group" aria-label="Sankey categories">${Object.keys(CATS).map(k=>'<button type="button" class="chip '+(sankeyCategories().includes(k)?'on':'')+'" data-action="sk-category" data-cat="'+k+'" aria-pressed="'+sankeyCategories().includes(k)+'">'+CATS[k].label+'</button>').join("")}</div>${sankeyApps().length ? sankeySVG(sankeyApps()) : '<p class="sub">No applications match these filters.</p><button type="button" class="btn btn-ghost btn-sm" data-action="sk-clear">Clear filters</button>'}</section>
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
