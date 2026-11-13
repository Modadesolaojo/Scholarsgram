/* =====================================================================
   ScholarsGram v6 · sankeyshare.js — download the Sankey as an image,
   and share it to a cohort as a "Progress" post.
   Aggregate charts share category + current stage. Explicit selected snapshots
   additionally share programme titles, cycle year and attempt, never private fields.
   ===================================================================== */

/* Resolve CSS variables into literal colours so the SVG renders standalone. */
function standaloneSVG(svgEl) {
  const clone = svgEl.cloneNode(true), src = svgEl.querySelectorAll('*'), dst = clone.querySelectorAll('*');
  src.forEach((el, i) => {
    const cs = getComputedStyle(el), d = dst[i];
    if (cs.fill && cs.fill !== 'none') d.setAttribute('fill', cs.fill);
    if (cs.fillOpacity && cs.fillOpacity !== '1') d.setAttribute('fill-opacity', cs.fillOpacity);
    if (el.style.opacity) d.setAttribute('opacity', el.style.opacity);
    if (el.tagName === 'text') { d.setAttribute('font-family', 'Inter, Segoe UI, Roboto, Arial, sans-serif'); d.setAttribute('font-size', cs.fontSize); d.setAttribute('font-weight', cs.fontWeight); }
    d.removeAttribute('class'); d.removeAttribute('style');
    d.querySelector?.('title')?.remove();
  });
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  return clone;
}
/* Render a branded PNG card: title, subtitle, chart, footer. Resolves to a data URL. */
function sankeyPNG(svgEl, { title, subtitle, caption = "", note = "" }) {
  return new Promise((resolve, reject) => {
    const s = standaloneSVG(svgEl), vb = svgEl.viewBox.baseVal, scale = 2, W = 1200, pad = 56;
    const chartW = W - pad * 2, chartH = Math.round(chartW * vb.height / vb.width), baseH = chartH + 220 + (note ? 26 : 0);
    s.setAttribute('width', chartW); s.setAttribute('height', chartH);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(s)], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      const dark = S.theme === 'dark', c = document.createElement('canvas'); c.width = W * scale; c.height = baseH * scale;
      const x = c.getContext('2d'); x.font='500 20px Inter, Segoe UI, Roboto, Arial, sans-serif';
      const captionLines=[];let line='';
      for(const word of caption.split(' ')){const next=line?line+' '+word:word;if(line&&x.measureText(next).width>chartW){captionLines.push(line);line=word;}else line=next;}
      if(line)captionLines.push(line);
      const captionH=captionLines.length*26,H=baseH+captionH;c.height=H*scale;x.scale(scale,scale);
      x.fillStyle = dark ? '#0E0F14' : '#F8F7F4'; x.fillRect(0, 0, W, H);
      const g = x.createRadialGradient(140, 0, 0, 140, 0, 520); g.addColorStop(0, dark ? 'rgba(123,147,255,.18)' : 'rgba(51,88,255,.10)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = dark ? '#16171E' : '#FFFFFF'; roundRect(x, 24, 24, W - 48, H - 48, 28); x.fill();
      x.fillStyle = dark ? '#EDEEF3' : '#15161C'; x.font = '800 40px Inter, Segoe UI, Roboto, Arial, sans-serif'; x.fillText(title, pad, 92);
      x.fillStyle = dark ? '#A2A5B4' : '#5F6270'; x.font = '500 20px Inter, Segoe UI, Roboto, Arial, sans-serif'; x.fillText(subtitle, pad, 126);
      captionLines.forEach((line,i)=>x.fillText(line,pad,152+i*26));
      x.drawImage(img, pad, 150+captionH, chartW, chartH);
      if(note){x.font="500 16px Inter, Segoe UI, Roboto, Arial, sans-serif";x.fillText(note,pad,150+captionH+chartH+20); }
      drawLogoMark(x, pad, H - 70, 30);
      x.fillStyle = dark ? '#EDEEF3' : '#15161C'; x.font = '700 18px Inter, Segoe UI, Roboto, Arial, sans-serif'; x.fillText('ScholarsGram', pad + 42, H - 48);
      x.fillStyle = dark ? '#6C6F7D' : '#9A9CA8'; x.font = '500 16px Inter, Segoe UI, Roboto, Arial, sans-serif';
      const tag = 'scholarsgram.vercel.app'; x.fillText(tag, W - pad - x.measureText(tag).width, H - 48);
      URL.revokeObjectURL(url); resolve(c.toDataURL('image/png'));
    };
    img.onerror = e => { URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}
function roundRect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
const sankeySubtitle = apps => { const m = trackerMetrics(apps); return `${m.total} application${m.total === 1 ? '' : 's'} · ${m.pending} pending · ${m.offers} offer${m.offers === 1 ? '' : 's'} · ${new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`; };

function currentSankeyContext(snapshot=false) {
  return snapshot && UI.skSnapshot ? {apps:UI.skSnapshot.apps,names:true,caption:UI.skSnapshot.caption} :
    {apps:sankeyApps(),names:false,caption:sankeyFilterCaption()};
}
async function downloadSankey(snapshot=false) {
  const context=currentSankeyContext(snapshot);
  const svgEl = $(snapshot ? '#snapshotCard .sankey' : '#sankeyCard .sankey'); if (!svgEl) return;
  try {
    const name = displayName();
    const png = await sankeyPNG(svgEl, { title: snapshot ? 'Application snapshot' : name ? `${name}'s application journey` : 'My application journey', subtitle: sankeySubtitle(context.apps), caption:context.caption, note:context.names?snapshotGroupingText(context.apps):"" });
    const file = `scholarsgram-journey-${toDateInput(now())}.png`;
    modal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="dlT" style="max-width:640px"><div class="m-head"><h3 id="dlT">Your Sankey image</h3>${xBtn}</div>
      <div class="m-body"><img src="${png}" alt="Sankey chart of your applications by category and stage" class="sk-img">
        <p class="note" style="margin-top:10px">${I.download}<span>If the download doesn't start, right-click or long-press the image and save it.</span></p></div>
      <div class="m-foot"><button type="button" class="btn btn-ghost" data-action="sk-share" data-snapshot="${snapshot?1:0}">${I.cohorts}Share to a cohort</button><span class="spacer"></span><a class="btn btn-primary" href="${png}" download="${file}">${I.download}Download PNG</a></div></div>`);
    const a = document.createElement('a'); a.href = png; a.download = file; document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { toast('Couldn\'t create the image in this browser', 'alert'); }
}
async function shareSankeyModal(snapshot=false) {
  const origin = location.hash;
  const ids = await cohortCloud.shareDestinations();
  if (!ids.length || location.hash !== origin) return;
  const context = currentSankeyContext(snapshot);
  if (!context.apps.length) { toast('There are no applications to share.', 'alert'); return; }
  const snap = shareChartData({...context, apps: context.apps.slice(0, 200)});
  UI.skShareData = snap;
  modal(`<form class="modal" data-form="sk-share" role="dialog" aria-modal="true" aria-labelledby="ssT" style="max-width:600px"><div class="m-head"><h3 id="ssT">Share your journey</h3>${xBtn}</div>
    <div class="m-body"><div class="sk-prev">${sharedSankeyHTML(snap)}</div>
      <p class="note" style="margin:8px 0 12px">${I.shield}<span>${context.names?'Programme titles, categories, current stages, years and attempts are shared. Never emails, IDs, notes, links or documents.':'Only categories and current stages are shared. Never titles, organisations, deadlines or notes.'}</span></p>
      ${context.apps.length > 200 ? '<p class="help">Only the first 200 applications are included in this chart.</p>' : ''}
      <label class="lbl" for="skCohort">Post to</label><select id="skCohort" name="cohort" class="field">${ids.map(id => `<option value="${id}">${esc(opp(id).name)}</option>`).join('')}</select>
      <label class="lbl" for="skTitle">Title</label><input id="skTitle" name="title" class="field" maxlength="200" value="My application journey so far">
      <label class="lbl" for="skBody">Add a note <span class="opt">optional</span></label><textarea id="skBody" name="body" class="field" rows="3" maxlength="2000" placeholder="What's working, what's stuck, what you'd do differently"></textarea>
      <label class="toggle" style="margin-top:12px"><input type="checkbox" name="anon"> Post without my pseudonym</label><div class="err" data-share-error role="alert" hidden></div></div>
    <div class="m-foot" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button type="submit" class="btn btn-primary">${I.send}Share</button></div></form>`);
}
FORMS['sk-share'] = f => {
  if (!f.isConnected) return;
  const title = f.elements.title.value.trim(); if (title.length < 3) { f.elements.title.classList.add('bad'); f.elements.title.focus(); return; }
  if (!CONFIG.demo) return cohortCloud.shareTrackerPost(f, { p_chart: UI.skShareData });
  const p = api.createPost({ cohort: f.cohort.value, kind: 'Progress', title, body: f.body.value.trim(), anon: f.anon.checked });
  p.chart = UI.skShareData; persist();
  closeModal(); toast('Shared to ' + opp(p.cohort).name, 'check'); nav('#/cohorts/post/' + p.id);
};
function shareChartData(context) {
  if (!context.names) return context.apps.map(a => [a.category, a.status]);
  const snapshot = snapshotCopy(context.apps);
  return {...snapshot, apps: snapshot.apps.map(a => {
    const {title, category, status, cycleYear, attempt} = a;
    return {title: Array.from(title).slice(0, 200).join(''), category, status,
      ...(Number.isInteger(cycleYear) && cycleYear >= 1990 && cycleYear <= 2100 ? {cycleYear} : {}),
      ...(Number.isInteger(attempt) && attempt >= 1 && attempt <= 10 ? {attempt} : {})};
  })};
}
function sharedSankeyHTML(chart) {
  const named=chart?.kind==='current-stage-snapshot',apps=named?chart.apps:chart.map(a=>Array.isArray(a)?{category:a[0],status:a[1]}:{category:a.category,status:a.status});
  return '<div style="overflow-x:auto">'+sankeySVG(apps,{names:named})+'</div>'+(named?snapshotGroupNote(apps):'');
}
const postChartHTML = (p, detail) => (p.chart && (p.chart.apps?.length || p.chart.length) ? `<div class="p-chart">${sharedSankeyHTML(p.chart)}</div>` : '') +
  (p.list && p.list.rows?.length ? `<div class="p-list">${listTable(p.list, detail ? 0 : 4)}</div>` : '');
Object.assign(ACTIONS, {
  'sk-download': a => downloadSankey(a?.dataset.snapshot === '1'),
  'sk-share': a => shareSankeyModal(a?.dataset?.snapshot === '1')
});
