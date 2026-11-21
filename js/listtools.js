/* =====================================================================
   ScholarsGram v6 · listtools.js — Tracker list tools
   1) Import a list (CSV, Excel, PDF, TXT, paste) → map columns → review → import → undo
   2) Select applications → Export CSV / Export image / Share to cohort / Delete
   Everything is parsed in the browser. No file leaves the device.
   SheetJS and pdf.js load on demand from pinned CDN URLs only when needed.
   ===================================================================== */

const LIBS = {
  xlsx: 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.mini.min.js',
  pdf: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
  pdfWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'
};
const IMPORT_MAX_ROWS = 500, IMPORT_MAX_BYTES = 10 * 1024 * 1024;
const IMP_FIELDS = [['title', 'Title'], ['org', 'Organisation'], ['deadline', 'Deadline'], ['url', 'Link'], ['category', 'Category'], ['location', 'Location'], ['notes', 'Notes'], ['cycleYear', 'Cycle year'], ['attempt', 'Attempt'], ['', 'Ignore']];
const loadedLibs = {};
/* The same importer also feeds the Hub submit page (target 'hub'): rows become drafts instead of tracker applications. */
const impHub = () => UI.imp?.target === 'hub';
const HUB_IMPORT_MAX = 50, impMax = () => impHub() ? HUB_IMPORT_MAX : IMPORT_MAX_ROWS;
const impFields = () => impHub() ? IMP_FIELDS.filter(f => !['cycleYear', 'attempt'].includes(f[0])).map(f => f[0] === 'notes' ? ['notes', 'Description'] : f) : IMP_FIELDS;
function loadScript(src, globalName) {
  if (window[globalName]) return Promise.resolve(window[globalName]);
  if (loadedLibs[src]) return loadedLibs[src];
  return (loadedLibs[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = true; s.crossOrigin = 'anonymous';
    const t = setTimeout(() => { delete loadedLibs[src]; rej(new Error('timeout')); }, 15000);
    s.onload = () => { clearTimeout(t); window[globalName] ? res(window[globalName]) : (delete loadedLibs[src], rej(new Error('missing'))); };
    s.onerror = () => { clearTimeout(t); delete loadedLibs[src]; s.remove(); rej(new Error('load')); };
    document.head.appendChild(s);
  }));
}

/* ---------- parsing ---------- */
function detectDelimiter(text) {
  const line = (text.split(/\r?\n/).find(l => l.trim()) || '');
  let best = ',', max = 0;
  for (const d of [',', ';', '\t', '|']) { let n = 0, q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === d && !q) n++; } if (n > max) { max = n; best = d; } }
  return max ? best : null;
}
function parseCSV(text, delim) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"' && cell.trim() === '') { q = true; cell = ''; continue; }
    if (ch === delim) { row.push(cell.trim()); cell = ''; continue; }
    if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell.trim()); if (row.some(c => c !== '')) rows.push(row); row = []; cell = ''; continue; }
    cell += ch;
  }
  row.push(cell.trim()); if (row.some(c => c !== '')) rows.push(row);
  return rows;
}
const URL_RX = /https?:\/\/[^\s,;|<>"')]+/i;
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE_RXS = [
  new RegExp('\\b(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b'),
  /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/,
  new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MON + ',?\\s+(\\d{4})\\b', 'i'),
  new RegExp('\\b' + MON + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b', 'i'),
  new RegExp('\\b' + MON + '\\.?\\s+(\\d{4})\\b', 'i')
];
const mk = (y, m, d) => { y = +y; if (y < 100) y += 2000; const t = new Date(y, m, d, 23, 59).getTime(); const c = new Date(t); return c.getMonth() === m && c.getDate() === d ? t : null; };
/* returns { ts, sure, match } or null; dd/mm assumed when ambiguous (and flagged) */
function parseDateLoose(v) {
  if (v == null) return null;
  const s = String(v).trim(); if (!s) return null;
  if (/^\d{5}(\.\d+)?$/.test(s)) { const n = +s; if (n > 30000 && n < 80000) { const t = Math.round((n - 25569) * D) + new Date().getTimezoneOffset() * MIN; const d = new Date(t); return { ts: mk(d.getFullYear(), d.getMonth(), d.getDate()), sure: true, match: s }; } }
  let m;
  if ((m = s.match(DATE_RXS[0]))) { const ts = mk(m[1], +m[2] - 1, +m[3]); return ts ? { ts, sure: true, match: m[0] } : null; }
  if ((m = s.match(DATE_RXS[1]))) { const a = +m[1], b = +m[2];
    if (a > 12 && b <= 12) { const ts = mk(m[3], b - 1, a); return ts ? { ts, sure: true, match: m[0] } : null; }
    if (b > 12 && a <= 12) { const ts = mk(m[3], a - 1, b); return ts ? { ts, sure: true, match: m[0] } : null; }
    const ts = mk(m[3], b - 1, a); return ts ? { ts, sure: a === b, match: m[0] } : null; }
  if ((m = s.match(DATE_RXS[2]))) { const ts = mk(m[3], MONTHS[m[2].slice(0, 3).toLowerCase()], +m[1]); return ts ? { ts, sure: true, match: m[0] } : null; }
  if ((m = s.match(DATE_RXS[3]))) { const ts = mk(m[3], MONTHS[m[1].slice(0, 3).toLowerCase()], +m[2]); return ts ? { ts, sure: true, match: m[0] } : null; }
  if ((m = s.match(DATE_RXS[4]))) { const mo = MONTHS[m[1].slice(0, 3).toLowerCase()]; const ts = mk(m[2], mo, new Date(+m[2], mo + 1, 0).getDate()); return ts ? { ts, sure: false, match: m[0] } : null; }
  return null;
}
function guessCategory(text) {
  const t = String(text || '').toLowerCase();
  if (/scholarship|scholars? (program|programme)|\bscholars\b|bursary|tuition award|funding for stud/.test(t)) return 'scholarship';
  if (/\bgrant\b|fellowship|research fund|seed fund/.test(t)) return 'grant';
  if (/\bjob\b|intern|graduate trainee|trainee|analyst|engineer|officer|associate|developer|manager|\brole\b|position|vacanc|hiring|nysc/.test(t)) return 'job';
  if (/\bmsc\b|\bmphil\b|\bphd\b|\bmba\b|\bllm\b|\bma\b|master|bachelor|degree|admission|programme|program|postgrad|undergrad|university/.test(t)) return 'admission';
  return 'general';
}
const CAT_WORD = v => { const t = String(v || '').toLowerCase().trim(); return CATS[t] ? t : t ? guessCategory(t) : ''; };
/* plain lines (TXT, PDF, paste without delimiters): pull link + date out, split the rest */
function lineToRow(line) {
  let rest = line.replace(/^\s*(?:[-*•\u2022]|\d+[.)])\s*/, '');
  const url = (rest.match(URL_RX) || [''])[0]; if (url) rest = rest.replace(url, ' ');
  const dt = parseDateLoose(rest); if (dt) rest = rest.replace(dt.match, ' ');
  rest = rest.replace(/\b(deadline|due|closes?|closing date|apply by)\b\s*:?/ig, ' ').replace(/\s{2,}/g, ' ').trim().replace(/[,;:|–-]+\s*$/, '').trim();
  const parts = rest.split(/\s+[|–—-]\s+|\s*;\s*|,\s+(?=[A-Z])/).map(x => x.trim()).filter(Boolean);
  return [parts[0] || '', parts.slice(1).join(', '), dt ? dt.match : '', url];
}
function linesToRows(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l && l.length > 2);
  return { headers: ['Title', 'Organisation', 'Deadline', 'Link'], rows: lines.map(lineToRow).filter(r => r[0]) };
}
function textToTable(text) {
  const d = detectDelimiter(text), lines = text.split(/\r?\n/).filter(l => l.trim());
  const consistent = d && lines.slice(0, 8).filter(l => l.includes(d)).length >= Math.min(lines.length, 8) * .6;
  if (consistent) { const rows = parseCSV(text, d); return splitHeader(rows); }
  return linesToRows(text);
}
const HDR = {
  cycleYear: /^(cycle\s*year|year|cycle)$/i, attempt: /^(attempt|attempts)$/i,
  title: /^(title|name|opportunit|programme|program|scholarship|position|role|job|course|award)/i,
  org: /(org|institution|university|company|funder|provider|school|employer|host|sponsor)/i,
  deadline: /(deadline|due|clos|date|apply by)/i, url: /(link|url|website|apply|web)/i,
  category: /^(category|type|kind)/i, location: /(location|country|city|where)/i, notes: /(note|comment|descr|detail|requirement|eligib)/i
};
function splitHeader(rows) {
  if (!rows.length) return { headers: [], rows: [] };
  const first = rows[0], hits = first.filter(c => Object.values(HDR).some(rx => rx.test(c)) && c.length < 40).length;
  if (hits >= 1 && !first.some(c => URL_RX.test(c))) return { headers: first.map((h, i) => h || 'Column ' + (i + 1)), rows: rows.slice(1) };
  return { headers: first.map((_, i) => 'Column ' + (i + 1)), rows };
}
function autoMap(headers, rows) {
  const map = headers.map(() => ''), used = new Set();
  headers.forEach((h, i) => { for (const [f, rx] of Object.entries(HDR)) if (!used.has(f) && rx.test(h) && !/^column \d+$/i.test(h)) { map[i] = f; used.add(f); break; } });
  const sample = rows.slice(0, 40), score = (i, fn) => sample.filter(r => fn(r[i])).length / Math.max(1, sample.length);
  headers.forEach((_, i) => {
    if (map[i]) return;
    if (!used.has('url') && score(i, v => URL_RX.test(v || '')) > .5) { map[i] = 'url'; used.add('url'); return; }
    if (!used.has('deadline') && score(i, v => parseDateLoose(v)) > .5) { map[i] = 'deadline'; used.add('deadline'); }
  });
  const textCols = headers.map((_, i) => i).filter(i => !map[i]).map(i => [i, sample.reduce((n, r) => n + String(r[i] || '').length, 0)]).sort((a, b) => b[1] - a[1]);
  ['title', 'org'].forEach(f => { if (!used.has(f)) { const ix = headers.map((_, i) => i).find(i => !map[i] && textCols.some(t => t[0] === i)); if (ix != null) { map[ix] = f; used.add(f); } } });
  return map;
}
async function readImportFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (file.size > IMPORT_MAX_BYTES) throw new Error('That file is over 10 MB. Split it or paste the list instead.');
  if (['csv', 'tsv', 'txt'].includes(ext) || /text\//.test(file.type)) return textToTable(await file.text());
  if (['xlsx', 'xls'].includes(ext)) {
    let X; try { X = await loadScript(LIBS.xlsx, 'XLSX'); } catch { throw new Error("Couldn't open Excel files here. Save as CSV or paste the list."); }
    const wb = X.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
    const sh = wb.Sheets[wb.SheetNames[0]];
    const rows = X.utils.sheet_to_json(sh, { header: 1, raw: false, defval: '' }).map(r => r.map(c => String(c).trim())).filter(r => r.some(Boolean));
    return splitHeader(rows);
  }
  if (ext === 'pdf') {
    let P; try { P = await loadScript(LIBS.pdf, 'pdfjsLib'); P.GlobalWorkerOptions.workerSrc = LIBS.pdfWorker; } catch { throw new Error("Couldn't open PDFs here. Save the list as CSV or Excel, or paste it."); }
    const pdf = await P.getDocument({ data: await file.arrayBuffer() }).promise, lines = [];
    for (let p = 1; p <= Math.min(pdf.numPages, 30); p++) {
      const items = (await (await pdf.getPage(p)).getTextContent()).items.filter(i => i.str.trim());
      const byY = new Map(); items.forEach(i => { const y = Math.round(i.transform[5] / 3); (byY.get(y) || byY.set(y, []).get(y)).push(i); });
      [...byY.entries()].sort((a, b) => b[0] - a[0]).forEach(([, its]) => { its.sort((a, b) => a.transform[4] - b.transform[4]); let s = '', lastX = null;
        its.forEach(i => { const x = i.transform[4]; s += lastX != null && x - lastX > 18 ? '\t' : s && !s.endsWith(' ') ? ' ' : ''; s += i.str.trim(); lastX = x + (i.width || 0); }); lines.push(s); });
    }
    if (lines.join('').replace(/\s/g, '').length < 10) throw new Error('We couldn\'t read text from this PDF. It may be scanned. Try Excel or CSV, or paste the list.');
    return textToTable(lines.join('\n'));
  }
  throw new Error('Use CSV, Excel (.xlsx/.xls), PDF or .txt, or paste the list.');
}

/* ---------- build review items ---------- */
const keyOf = (t, o) => normTitle(t) + '|' + normTitle(o);
function hubMatch(title) {
  const n = normTitle(title); if (n.length < 5) return null;
  const hit = (a) => { const b = normTitle(a); return b && (b === n || (b.length >= 8 && n.includes(b)) || (n.length >= 8 && b.includes(n))); };
  const it = hubPublished().find(i => (i.type === 'opportunity' || i.type === 'event') && hit(i.title));
  if (it) return { hubId: it.id, cohortId: it.opp || null, url: it.regUrl || it.sourceUrl || '', deadline: it.deadline || it.eventAt || null, name: it.title };
  const o = S.opps.find(x => hit(x.name)); if (o) return { hubId: null, cohortId: o.id, url: '', deadline: o.deadline, name: o.name };
  return null;
}
function buildItems() {
  const I_ = UI.imp, existing = new Set(impHub() ? [...mySubs().map(x => keyOf(x.fields.title, x.fields.org)), ...hubPublished().map(x => keyOf(x.title, x.org))] : S.apps.map(a => keyOf(a.title, a.org))), seen = new Set();
  I_.items = I_.rows.slice(0, impHub() ? HUB_IMPORT_MAX : IMPORT_MAX_ROWS).map((r, idx) => {
    const g = f => { const i = I_.map.indexOf(f); return i < 0 ? '' : String(r[i] ?? '').trim(); };
    const title = g('title').slice(0, 120), org = g('org').slice(0, 120), rawDate = g('deadline'), dt = parseDateLoose(rawDate);
    const url = (g('url').match(URL_RX) || [''])[0], category = CAT_WORD(g('category')) || guessCategory(title + ' ' + org + ' ' + g('notes'));
    const k = keyOf(title, org), dup = existing.has(k) || seen.has(k); seen.add(k);
    const cycleYear = g('cycleYear') ? +g('cycleYear') : undefined, attempt = g('attempt') ? +g('attempt') : undefined;
    return { cycleYear: Number.isInteger(cycleYear) ? cycleYear : undefined, attempt: Number.isInteger(attempt) && attempt >= 1 && attempt <= 10 ? attempt : undefined, i: idx, on: !!title && !dup, title, org, category, deadline: dt ? dt.ts : null, rawDate, dateFlag: rawDate && (!dt || !dt.sure), url, location: g('location').slice(0, 80), notes: g('notes').slice(0, 2000), dup, match: title ? hubMatch(title) : null };
  }).filter(x => x.title || x.org);
  if (impHub()) I_.items.forEach(x => { if (x.match?.hubId) { x.dup = true; x.on = false; } });
}

/* ---------- import modal ---------- */
function importListModal(target) { UI.imp = { step: 'source', err: '', target: target || 'tracker' }; drawImport(); }
function drawImport() {
  const I_ = UI.imp, steps = [['source', 'Add your list'], ['map', 'Match columns'], ['review', 'Review'], ['done', 'Done']];
  const cur = steps.findIndex(s => s[0] === I_.step);
  const stepper = `<div class="imp-steps">${steps.map(([k, l], i) => `<span class="${i < cur ? 'done' : i === cur ? 'cur' : ''}"><i>${i < cur ? I.check : i + 1}</i>${l}</span>`).join('')}</div>`;
  let body = '', foot = '';
  if (I_.step === 'source') {
    body = `${I_.busy ? loaderHTML('Reading your list…') : `
      <label class="drop-zone imp-drop" data-impdrop="">${I.upload}<span><b>Choose a file</b> or drop it here</span><span class="sub">CSV, Excel (.xlsx, .xls), PDF or .txt · up to 10 MB · ${impMax()} rows</span>
        <input type="file" class="sr" accept=".csv,.tsv,.txt,.xlsx,.xls,.pdf,text/csv,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" data-change="imp-file"></label>
      <div class="imp-or"><span>or paste it</span></div>
      <textarea id="impPaste" class="field" rows="6" placeholder="One opportunity per line, or rows copied from a spreadsheet.&#10;Chevening Scholarship, UK Government, 5 Nov 2026, https://chevening.org&#10;MSc Data Science – University of Lagos – 30/01/2027"></textarea>`}
      <div class="err" id="impErr" role="alert">${esc(I_.err || '')}</div>
      <p class="note">${I.lock}<span>Your file is read in this browser. Nothing is uploaded.</span></p>`;
    foot = `<button type="button" class="btn btn-ghost" data-action="close">Cancel</button><span class="spacer"></span><button type="button" class="btn btn-primary" data-action="imp-paste" ${I_.busy ? 'disabled' : ''}>Continue${I.chev}</button>`;
  } else if (I_.step === 'map') {
    const preview = I_.rows.slice(0, 4);
    body = `<p class="sub" style="margin:0 0 12px;font-size:14px">${I_.rows.length > impMax() ? `<b class="due over">Only the first ${impMax()} of ${I_.rows.length} rows will be imported.</b> ` : `Found <b>${I_.rows.length}</b> row${I_.rows.length === 1 ? '' : 's'}${I_.source ? ' in ' + esc(I_.source) : ''}. `}Check what each column means. We guessed from the headers and contents.</p>
      <div class="imp-map">${I_.headers.map((h, i) => `<div class="imp-col"><label class="lbl" for="impm${i}">${esc(h)}</label>
        <select id="impm${i}" class="field" data-change="imp-map" data-i="${i}">${impFields().map(([f, l]) => `<option value="${f}" ${I_.map[i] === f ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <div class="imp-sample">${preview.map(r => `<div>${esc(String(r[i] ?? '').slice(0, 60)) || '<span class="faint">empty</span>'}</div>`).join('')}</div></div>`).join('')}</div>
      <div class="err" id="impErr" role="alert">${esc(I_.err || '')}</div>`;
    foot = `<button type="button" class="btn btn-ghost" data-action="imp-back" data-to="source">${I.back}Back</button><span class="spacer"></span><button type="button" class="btn btn-primary" data-action="imp-review">Review ${Math.min(I_.rows.length, impMax())} rows${I.chev}</button>`;
  } else if (I_.step === 'review') {
    const L = I_.items, on = L.filter(x => x.on).length, dups = L.filter(x => x.dup).length, flags = L.filter(x => x.dateFlag).length, hubs = L.filter(x => x.match).length;
    body = `<div class="imp-sum"><span><b>${on}</b> selected</span>${dups ? `<span class="tag c-rose">${dups} duplicate${dups > 1 ? 's' : ''}</span>` : ''}${flags ? `<span class="tag c-gold">${flags} date${flags > 1 ? 's' : ''} to check</span>` : ''}${hubs ? `<span class="tag c-sun">${hubs} match${hubs > 1 ? 'es' : ''} in the Hub</span>` : ''}
        <span class="spacer"></span><label class="toggle"><input type="checkbox" data-change="imp-all" ${on === L.length ? 'checked' : ''}> Select all</label></div>
      <div class="imp-table" role="table" aria-label="Rows to import">
        <div class="imp-tr imp-th" role="row"><span></span><span>Title</span><span>Organisation</span><span>Category</span><span>Deadline</span><span>Link</span></div>
        ${L.map(x => `<div class="imp-tr ${x.on ? '' : 'off'}" role="row" data-row="${x.i}">
          <span><input type="checkbox" data-change="imp-on" data-i="${x.i}" ${x.on ? 'checked' : ''} aria-label="Import ${esc(x.title)}"></span>
          <span><input class="field" value="${esc(x.title)}" data-input="imp-cell" data-i="${x.i}" data-f="title" aria-label="Title">
            <span class="imp-badges">${x.dup ? `<span class="tag c-rose">Duplicate</span>` : ''}${x.match && !impHub() ? `<button type="button" class="tag c-sun imp-hub" data-action="imp-hub" data-i="${x.i}" title="Use the link and deadline from the Hub">${I.hub}${x.matchUsed ? 'Linked to Hub' : 'Matches Hub · use details'}</button>` : ''}</span></span>
          <span><input class="field" value="${esc(x.org)}" data-input="imp-cell" data-i="${x.i}" data-f="org" aria-label="Organisation"></span>
          <span><select class="field" data-change="imp-cell" data-i="${x.i}" data-f="category" aria-label="Category">${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${x.category === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></span>
          <span><input class="field ${x.dateFlag ? 'flag' : ''}" type="date" value="${toDateInput(x.deadline)}" data-change="imp-cell" data-i="${x.i}" data-f="deadline" aria-label="Deadline">${x.dateFlag ? `<span class="imp-flag" title="We read '${esc(x.rawDate)}'. Check the day and month.">Check: "${esc(x.rawDate.slice(0, 18))}"</span>` : ''}</span>
          <span><input class="field" value="${esc(x.url)}" data-input="imp-cell" data-i="${x.i}" data-f="url" placeholder="https://" aria-label="Link"></span></div>`).join('')}
      </div>`;
    foot = `<button type="button" class="btn btn-ghost" data-action="imp-back" data-to="map">${I.back}Back</button><span class="spacer"></span><button type="button" class="btn btn-primary" data-action="imp-go" ${on ? '' : 'disabled'}>${I.importI}Import ${on}</button>`;
  } else {
    const r = I_.result;
    if (impHub()) body = `<div class="imp-done">${mascotSVG({ size: 88, mood: 'happy' })}<h3>Added ${r.made} draft${r.made === 1 ? '' : 's'}</h3>
      <p class="sub">${[r.skippedDup ? `${r.skippedDup} duplicate${r.skippedDup > 1 ? 's' : ''} skipped` : '', r.noDeadline ? `${r.noDeadline} without a deadline` : ''].filter(Boolean).join(' · ') || 'All set.'}</p>
      <p class="sub">Nothing is submitted yet. Open each draft from Your submissions, ${r.noDesc ? `add a description (${r.noDesc} need${r.noDesc === 1 ? 's' : ''} one), ` : ''}check the details and send it for review.</p></div>`;
    else body = `<div class="imp-done">${mascotSVG({ size: 88, mood: 'happy' })}<h3>Imported ${r.made} application${r.made === 1 ? '' : 's'}</h3>
      <p class="sub">${[r.skippedDup ? `${r.skippedDup} duplicate${r.skippedDup > 1 ? 's' : ''} skipped` : '', r.noDeadline ? `${r.noDeadline} without a deadline` : '', r.linked ? `${r.linked} linked to the Hub` : ''].filter(Boolean).join(' · ') || 'All set.'}</p>
      <p class="sub">Each one starts in Planning with a checklist, sorted by deadline.</p></div>`;
    foot = `<button type="button" class="btn btn-ghost" data-action="imp-undo">${I.undo}Undo import</button><span class="spacer"></span>${impHub() ? `<a class="btn btn-primary" href="#/hub/mine" data-action="close">View drafts</a>` : `<button type="button" class="btn btn-primary" data-action="close">Done</button>`}`;
  }
  modal(`<div class="modal imp ${I_.step === 'review' || I_.step === 'map' ? 'wide-x' : ''}" role="dialog" aria-modal="true" aria-labelledby="impT">
    <div class="m-head"><h3 id="impT">${impHub() ? 'Import opportunities' : 'Import a list'}</h3>${xBtn}</div><div class="m-body">${stepper}${body}</div><div class="m-foot">${foot}</div></div>`);
}
async function impFromFile(file) {
  if (!file) return;
  UI.imp.busy = true; UI.imp.err = ''; drawImport();
  try { const t = await readImportFile(file); impLoaded(t, file.name); }
  catch (e) { UI.imp.busy = false; UI.imp.err = e.message || 'Couldn\'t read that file.'; drawImport(); }
}
function impLoaded(t, source) {
  const I_ = UI.imp; I_.busy = false;
  if (!t.rows.length) { I_.err = 'We couldn\'t find any rows in that list.'; drawImport(); return; }
  Object.assign(I_, { headers: t.headers, rows: t.rows, map: autoMap(t.headers, t.rows), source, step: 'map', err: '' }); drawImport();
}
Object.assign(ACTIONS, {
  'imp-open': () => { UI.menu = null; importListModal(); },
  'imp-paste': () => { const v = ($('#impPaste')?.value || '').trim(); if (!v) { UI.imp.err = 'Choose a file or paste your list first.'; drawImport(); return; }
    if (v.length > IMPORT_MAX_BYTES) { UI.imp.err = 'That is too much text. Split it into smaller lists.'; drawImport(); return; } impLoaded(textToTable(v), 'pasted text'); },
  'imp-back': a => { UI.imp.step = a.dataset.to; UI.imp.err = ''; drawImport(); },
  'imp-review': () => { if (!UI.imp.map.includes('title')) { UI.imp.err = 'Choose which column is the Title.'; drawImport(); return; } buildItems(); UI.imp.step = 'review'; drawImport(); },
  'imp-hub': a => { const x = UI.imp.items.find(r => r.i === +a.dataset.i); if (!x?.match) return; x.matchUsed = true; if (x.match.url && !x.url) x.url = x.match.url; if (x.match.deadline) { x.deadline = x.match.deadline; x.dateFlag = false; } drawImport(); },
  'imp-go': () => {
    const I_ = UI.imp, batch = 'imp-' + uid(), pick = I_.items.filter(x => x.on && x.title.trim().length >= 2);
    if (impHub()) {   // Hub: each row becomes a draft the member finishes and submits for review
      const made = hubImportDrafts(pick, batch);
      I_.result = { made: made.length, batch, skippedDup: I_.items.filter(x => x.dup && !x.on).length, noDeadline: made.filter(r => !r.fields.deadline).length, noDesc: made.filter(r => (r.fields.description || '').length < 30).length };
      I_.step = 'done'; drawImport(); render(); return;
    }
    const made = pick.map(x => { const a = trApi.save({ cycleYear: x.cycleYear, attempt: x.attempt, title: x.title.trim(), org: x.org.trim(), category: x.category, status: 'planning', priority: 2, deadline: x.deadline, location: x.location, url: isUrl(x.url) ? x.url : '', notes: x.notes,
      importBatch: batch, hubId: x.matchUsed ? x.match.hubId : null, cohortId: x.match?.cohortId || null }); generatePipeline(a); return a; });
    S.importBatches.unshift({ id: batch, at: now(), count: made.length, source: I_.source }); persist();
    I_.result = { made: made.length, batch, skippedDup: I_.items.filter(x => x.dup && !x.on).length, noDeadline: made.filter(a => !a.deadline).length, linked: made.filter(a => a.hubId).length };
    I_.step = 'done'; drawImport(); S.tr.sort = 'deadline'; render();
  },
  'imp-undo': () => { const b = UI.imp.result?.batch; if (!b) return;
    if (impHub()) { const n = S.hubSubs.filter(r => r.importBatch === b && r.status === 'draft').length; S.hubSubs = S.hubSubs.filter(r => !(r.importBatch === b && r.status === 'draft')); persist(); closeModal(); toast(`Removed ${n} imported draft${n === 1 ? '' : 's'}`, 'undo'); render(); return; } const n = S.apps.filter(a => a.importBatch === b).length; S.apps = S.apps.filter(a => a.importBatch !== b); clearInvalidTrackerLinks();
    S.importBatches = S.importBatches.filter(x => x.id !== b); const saved = persist(true); closeModal(); if (saved) toast(`Removed ${n} imported application${n === 1 ? '' : 's'}`, 'undo'); render(); }
});
Object.assign(CHANGES, {
  'imp-file': el => impFromFile(el.files[0]),
  'imp-map': el => { UI.imp.map[+el.dataset.i] = el.value; },
  'imp-on': el => { const x = UI.imp.items.find(r => r.i === +el.dataset.i); x.on = el.checked; drawImport(); },
  'imp-all': el => { UI.imp.items.forEach(x => x.on = el.checked && !!x.title); drawImport(); },
  'imp-cell': el => { const x = UI.imp.items.find(r => r.i === +el.dataset.i), f = el.dataset.f; if (f === 'deadline') { x.deadline = fromDateInput(el.value); x.dateFlag = false; el.classList.remove('flag'); el.nextElementSibling?.remove(); } else x[f] = el.value; }
});
INPUTS['imp-cell'] = el => { const x = UI.imp.items.find(r => r.i === +el.dataset.i); x[el.dataset.f] = el.value; };
document.addEventListener('dragover', e => { const z = e.target.closest?.('[data-impdrop]'); if (z && e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); z.classList.add('on'); } });
document.addEventListener('dragleave', e => { e.target.closest?.('[data-impdrop]')?.classList.remove('on'); });
document.addEventListener('drop', e => { const z = e.target.closest?.('[data-impdrop]'); if (!z || !e.dataTransfer?.files?.length) return; e.preventDefault(); e.stopPropagation(); impFromFile(e.dataTransfer.files[0]); }, true);

/* =====================================================================
   Selection mode · Export CSV / image · Share to cohort · Delete
   ===================================================================== */
const selOn = () => !!UI.sel;
const selApps = () => S.apps.filter(a => UI.sel?.has(a.id));
function selBarHTML() {
  if (!UI.sel) return '';
  const n = UI.sel.size;
  return `<div class="selbar glass" role="toolbar" aria-label="Selected applications">
    <span class="selbar-n" aria-live="polite"><b>${n}</b> selected</span>
    <button type="button" class="btn btn-ghost btn-sm" data-action="sel-all">${n === filteredApps().length && n ? 'Clear' : '<span class="hide-xs">Select </span>all'}</button>
    <span class="selbar-sep"></span>
    <button type="button" class="icon-btn" data-action="sel-csv" ${n ? '' : 'disabled'} aria-label="Export CSV" title="Export CSV">${I.sheet}</button>
    <button type="button" class="icon-btn" data-action="sel-img" ${n ? '' : 'disabled'} aria-label="Export image" title="Export image">${I.download}</button>
    <button type="button" class="icon-btn" data-action="sel-share" ${n ? '' : 'disabled'} aria-label="Share to cohort" title="Share to cohort">${I.cohorts}</button>
    <button type="button" class="icon-btn sel-del" data-action="sel-del" ${n ? '' : 'disabled'} aria-label="Delete" title="Delete">${I.trash}</button>
    <button type="button" class="btn btn-primary btn-sm" data-action="sel-done">Done</button></div>`;
}
const cssC = cls => { const s = document.createElement('span'); s.className = cls; s.style.display = 'none'; document.body.appendChild(s); const v = getComputedStyle(s).getPropertyValue('--c').trim(); s.remove(); return v || '#64748B'; };
function fitText(x, t, max) { if (x.measureText(t).width <= max) return t; while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }
function listPNG(apps, page, pages) {
  const scale = 2, W = 1200, pad = 56, rowH = 74, top = 168, H = top + apps.length * rowH + 120, dark = S.theme === 'dark';
  const c = document.createElement('canvas'); c.width = W * scale; c.height = H * scale; const x = c.getContext('2d'); x.scale(scale, scale);
  const F = (w, s) => `${w} ${s}px Inter, Segoe UI, Roboto, Arial, sans-serif`;
  const ink = dark ? '#EDEEF3' : '#15161C', mut = dark ? '#A2A5B4' : '#5F6270', faint = dark ? '#6C6F7D' : '#9A9CA8', line = dark ? '#272A35' : '#E7E5E0';
  x.fillStyle = dark ? '#0E0F14' : '#F8F7F4'; x.fillRect(0, 0, W, H);
  const g = x.createRadialGradient(160, 0, 0, 160, 0, 560); g.addColorStop(0, dark ? 'rgba(123,147,255,.18)' : 'rgba(51,88,255,.10)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = dark ? '#16171E' : '#FFFFFF'; roundRect(x, 24, 24, W - 48, H - 48, 28); x.fill();
  const name = displayName();
  x.fillStyle = ink; x.font = F(800, 40); x.fillText(name ? `${name}'s application list` : 'My application list', pad, 94);
  x.fillStyle = mut; x.font = F(500, 19); x.fillText(`${apps.length} application${apps.length === 1 ? '' : 's'}${pages > 1 ? ` · page ${page} of ${pages}` : ''} · ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`, pad, 128);
  const cols = [pad, 640, 800, 980]; x.font = F(600, 14); x.fillStyle = faint;
  [['APPLICATION', cols[0]], ['CATEGORY', cols[1]], ['STATUS', cols[2]], ['DEADLINE', cols[3]]].forEach(([t, cx]) => x.fillText(t, cx, top - 10));
  apps.forEach((a, i) => {
    const y = top + i * rowH; x.fillStyle = line; x.fillRect(pad, y, W - pad * 2, 1);
    x.fillStyle = ink; x.font = F(700, 19); x.fillText(fitText(x, a.title, 560), cols[0], y + 32);
    x.fillStyle = mut; x.font = F(500, 15); x.fillText(fitText(x, a.org || '—', 560), cols[0], y + 55);
    const pill = (txt, cls, cx) => { const col = cssC(cls); x.font = F(700, 14); const w = x.measureText(txt).width + 22; x.fillStyle = col; x.globalAlpha = .14; roundRect(x, cx, y + 22, w, 28, 14); x.fill(); x.globalAlpha = 1; x.fillStyle = col; x.fillText(txt, cx + 11, y + 41); };
    pill(CATS[a.category]?.label || 'General', CATS[a.category]?.c || 'c-slate', cols[1]); pill(ST[a.status].label, ST[a.status].c, cols[2]);
    x.font = F(600, 16); const dc = applicationDueClass(a); x.fillStyle = dc === 'over' ? cssC('c-rose') : dc === 'soon' ? cssC('c-sun') : ink;
    x.fillText(a.deadline ? fmtDate(a.deadline) : '—', cols[3], y + 32); x.fillStyle = faint; x.font = F(500, 13); x.fillText(a.deadline ? applicationDueText(a) : '', cols[3], y + 54);
  });
  drawLogoMark(x, pad, H - 76, 30);
  x.fillStyle = ink; x.font = F(700, 18); x.fillText('ScholarsGram', pad + 42, H - 54);
  x.fillStyle = faint; x.font = F(500, 16); const tag = 'scholarsgram.vercel.app'; x.fillText(tag, W - pad - x.measureText(tag).width, H - 54);
  return c.toDataURL('image/png');
}
function exportListImages() {
  const L = filteredApps().filter(a => UI.sel.has(a.id)), per = 15, pages = Math.ceil(L.length / per);
  const imgs = Array.from({ length: pages }, (_, i) => listPNG(L.slice(i * per, i * per + per), i + 1, pages)), base = `scholarsgram-list-${toDateInput(now())}`;
  modal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="liT" style="max-width:680px"><div class="m-head"><h3 id="liT">${pages > 1 ? `${pages} images` : 'Your list image'}</h3>${xBtn}</div>
    <div class="m-body"><div class="li-grid">${imgs.map((src, i) => `<figure><img src="${src}" alt="Application list image ${i + 1} of ${pages}" class="sk-img"><figcaption><a class="btn btn-ghost btn-sm" href="${src}" download="${base}${pages > 1 ? '-' + (i + 1) : ''}.png">${I.download}Download${pages > 1 ? ' ' + (i + 1) : ''}</a></figcaption></figure>`).join('')}</div>
      <p class="note" style="margin-top:10px">${I.download}<span>${pages > 1 ? 'Lists longer than 15 are split across images. ' : ''}If a download doesn't start, right-click or long-press the image and save it.</span></p></div>
    <div class="m-foot"><button type="button" class="btn btn-ghost" data-action="sel-share">${I.cohorts}Share to a cohort</button><span class="spacer"></span>${pages > 1 ? `<button type="button" class="btn btn-primary" data-action="li-all">${I.download}Download all</button>` : `<a class="btn btn-primary" href="${imgs[0]}" download="${base}.png">${I.download}Download PNG</a>`}</div></div>`);
  UI.liImgs = imgs.map((src, i) => [src, `${base}${pages > 1 ? '-' + (i + 1) : ''}.png`]);
}
const SL_COLS = [['title', 'Title', true], ['org', 'Organisation', true], ['category', 'Category', true], ['status', 'Status', true], ['deadline', 'Deadline', false]];
const slCell = (a, k) => k === 'title' ? a.title : k === 'org' ? (a.org || '') : k === 'category' ? (CATS[a.category]?.label || '') : k === 'status' ? ST[a.status].label : (a.deadline ? fmtDate(a.deadline) : '');
function listTable(list, max) {
  const rows = max ? list.rows.slice(0, max) : list.rows, more = list.rows.length - rows.length;
  return `<div class="pl-table"><table><thead><tr>${list.cols.map(k => `<th>${esc(SL_COLS.find(c => c[0] === k)?.[1] || k)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((v, i) => `<td>${list.cols[i] === 'status' ? `<span class="st ${(STATUSES.find(s => s[1] === v) || [, , 'c-slate'])[2]}">${esc(v)}</span>` : list.cols[i] === 'category' ? `<span class="tag ${(Object.values(CATS).find(c => c.label === v) || { c: 'c-slate' }).c}">${esc(v)}</span>` : esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>${more > 0 ? `<div class="pl-more">+ ${more} more</div>` : ''}</div>`;
}
async function shareListModal() {
  const origin = location.hash;
  const ids = await cohortCloud.shareDestinations();
  if (!ids.length || location.hash !== origin) return;
  UI.slCols = UI.slCols || SL_COLS.filter(c => c[2]).map(c => c[0]);
  const L = filteredApps().filter(a => UI.sel?.has(a.id));
  if (!L.length) return;
  UI.slShareRows = L.slice(0, 50).map(a => Object.fromEntries(SL_COLS.map(([k]) => [k, Array.from(slCell(a, k)).slice(0, 200).join('')])));
  modal(`<form class="modal" data-form="sl-share" role="dialog" aria-modal="true" aria-labelledby="slT" style="max-width:640px"><div class="m-head"><h3 id="slT">Share ${L.length} application${L.length === 1 ? '' : 's'}</h3>${xBtn}</div>
    <div class="m-body"><span class="lbl" style="margin-top:0">Columns to include</span>
      <div class="sl-cols">${SL_COLS.map(([k, l]) => `<label class="chipbox"><input type="checkbox" data-change="sl-col" value="${k}" ${UI.slCols.includes(k) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      <div class="mini-label" style="margin-top:14px">Exactly what will be posted</div><div id="slPrev" class="sk-prev">${listTable({ cols: UI.slCols, rows: UI.slShareRows.map(row => UI.slCols.map(k => row[k])) })}</div>
      ${L.length > 50 ? '<p class="help">Only the first 50 are shared.</p>' : ''}
      <label class="lbl" for="slCohort">Post to</label><select id="slCohort" name="cohort" class="field">${ids.map(id => `<option value="${id}">${esc(opp(id).name)}</option>`).join('')}</select>
      <label class="lbl" for="slTitle">Title</label><input id="slTitle" name="title" class="field" maxlength="200" value="Where I'm applying this cycle">
      <label class="lbl" for="slBody">Add a note <span class="opt">optional</span></label><textarea id="slBody" name="body" class="field" rows="3" maxlength="2000" placeholder="Anyone else applying to these? What should I add?"></textarea>
      <label class="toggle" style="margin-top:12px"><input type="checkbox" name="anon"> Post without my pseudonym</label><div class="err" data-share-error role="alert" hidden></div></div>
    <div class="m-foot" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button type="submit" class="btn btn-primary glow-post">${I.send}Share</button></div></form>`);
}
FORMS['sl-share'] = f => {
  if (!f.isConnected) return;
  const title = f.elements.title.value.trim(); if (title.length < 3) { f.elements.title.classList.add('bad'); f.elements.title.focus(); return; }
  if (!UI.slCols.length) { toast('Choose at least one column', 'alert'); return; }
  const list = { cols: [...UI.slCols], rows: UI.slShareRows.map(row => UI.slCols.map(k => row[k])) };
  if (!CONFIG.demo) return cohortCloud.shareTrackerPost(f, { p_list: list }, () => { UI.sel = null; });
  const p = api.createPost({ cohort: f.cohort.value, kind: 'List', title, body: f.body.value.trim(), anon: f.anon.checked });
  p.list = list; persist();
  UI.sel = null; closeModal(); toast('Shared to ' + opp(p.cohort).name, 'check'); nav('#/cohorts/post/' + p.id);
};
CHANGES['sl-col'] = el => { const k = el.value; UI.slCols = el.checked ? SL_COLS.map(c => c[0]).filter(c => c === k || UI.slCols.includes(c)) : UI.slCols.filter(c => c !== k);
  $('#slPrev').innerHTML = UI.slCols.length ? listTable({ cols: UI.slCols, rows: UI.slShareRows.map(row => UI.slCols.map(c => row[c])) }) : '<p class="sub" style="margin:0">Choose at least one column.</p>'; };
Object.assign(ACTIONS, {
  'sel-start': () => { UI.sel = new Set(); S.tr.view = 'list'; render(); },
  'sel-done': () => { UI.sel = null; render(); },
  'sel-all': () => { const L = filteredApps(); UI.sel = UI.sel.size === L.length ? new Set() : new Set(L.map(a => a.id)); render(); },
  'sel-pick': (a, e) => { e.preventDefault(); const id = a.dataset.id; UI.sel.has(id) ? UI.sel.delete(id) : UI.sel.add(id); render(); },
  'sel-csv': () => exportCSV(filteredApps().filter(a => UI.sel.has(a.id))),
  'sel-img': () => exportListImages(),
  'li-all': () => (UI.liImgs || []).forEach(([src, name], i) => setTimeout(() => { const a = document.createElement('a'); a.href = src; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }, i * 400)),
  'sel-share': () => shareListModal(),
  'sel-del': () => { const n = UI.sel.size; confirmModal({ title: `Delete ${n} application${n === 1 ? '' : 's'}?`, body: 'Their pipelines are removed too. Attached documents stay in Documents.' + ([...UI.sel].some(trackerCloud.needsDelete) ? ' This will also remove their cloud copies.' : ''), ok: 'Delete', danger: true },
    () => { const ids = [...UI.sel]; const saved = ids.map(id => trApi.remove(id,{cloudConfirmed:true})); UI.sel = new Set(); if (saved.every(Boolean)) toast(`Deleted ${ids.length}`, 'trash'); render(); }); }
});
