/* =====================================================================
   ScholarsGram v6 · beta.js — Beta programme + BETA Library
   Beta: opt in from Account (unticked consent, date stored). Beta features
   show a "Beta" tag and a feedback shortcut. Admin can switch each feature
   on or off globally (S.flags → production: feature_flags table).
   Library: winning CVs, essays, SOPs and cover letters with outcomes.
   Text is extracted in the browser and likely private info is highlighted
   for the contributor to remove. Two separate, optional permissions:
   (a) show in the Library, (b) help train the AI reviewer. No training here,
   just a clean, consented dataset (review_corpus) with an admin JSONL export.
   ===================================================================== */

const BETA_FEATURES = { library: { label: 'Winning documents library', blurb: 'CVs, essays and statements that worked, with outcomes. Read-only.' },
  mocks: { label: 'Graduate trainee mocks', blurb: 'Timed practice tests for graduate trainee assessments.' } };
const LIB_TYPES = ['CV', 'Essay', 'SOP', 'Cover letter'];
const LIB_OUTCOMES = [['accepted', 'Accepted', 'c-mint'], ['offer', 'Offer', 'c-mint'], ['shortlisted', 'Shortlisted', 'c-gold'], ['rejected', 'Rejected', 'c-rose']];
const LIB_MAX = 5 * 1024 * 1024;
const inBeta = () => !!S.account?.betaAt;
const betaOn = f => { if (!CONFIG.demo) betaCloud.loadFlags(); return S.flags?.[f] !== false; };
/* production: the on/off switches live in Supabase (flags_get is readable by everyone, keys only) */
const betaCloud = {
  at: 0, busy: false,
  async loadFlags(force) {
    if (!hubCloud.client() || betaCloud.busy || (!force && Date.now() - betaCloud.at < 60000)) return;
    betaCloud.busy = true; betaCloud.at = Date.now();
    try { const f = await hubCloud.rpc('flags_get'); const before = JSON.stringify(S.flags); S.flags = { library: true, mocks: false, ...f }; if (before !== JSON.stringify(S.flags)) render(); }
    catch { /* keep the last known switches; retried in a minute */ }
    betaCloud.busy = false;
  }
};
const betaTag = f => `<span class="beta-tag">Beta</span><button type="button" class="link-btn beta-fb" data-action="support" data-prefill="Beta feedback (${esc(BETA_FEATURES[f]?.label || f)}): ">${I.msg}Feedback</button>`;
const libVisible = () => betaOn('library');
/* production: documents live in Supabase. Readers get the list without text; the text is fetched when a document is opened. */
const libCloud = {
  at: 0, busy: false, loaded: false, err: '', owner: null,
  ok: () => hubCloud.client() && signedIn() && inBeta() && S.account?.adultConfirmed && betaOn('library'),
  async load(force) {
    const me = AUTH_SERVICE.user?.id || null;
    if (libCloud.owner !== me) { libCloud.owner = me; Object.assign(libCloud, { at: 0, loaded: false, err: '' }); S.library = []; }
    if (!libCloud.ok() || libCloud.busy || (!force && Date.now() - libCloud.at < 30000)) return;
    libCloud.busy = true; libCloud.at = Date.now(); const rev = AUTH_SERVICE.revision;
    try {
      const [list, mine] = await Promise.all([hubCloud.rpc('library_list'), hubCloud.rpc('library_mine')]);
      if (rev !== AUTH_SERVICE.revision) { libCloud.busy = false; return; }
      const text = Object.fromEntries(S.library.map(x => [x.id, x.text]));
      const mineIds = new Set(mine.map(x => x.id));
      S.library = [...mine.map(x => ({ ...x, owner: 'me', mine: true, year: String(x.year), consentA: x.showInLibrary ? 1 : null, consentB: x.trainAI ? 1 : null, reports: 0 })),
        ...list.filter(x => !mineIds.has(x.id)).map(x => ({ ...x, text: text[x.id] || '', status: 'approved', showInLibrary: true, trainAI: false, owner: 'other', createdAt: x.at, reports: 0 }))];
      libCloud.loaded = true; libCloud.err = '';
    } catch (e) { libCloud.err = hubMsg(e); }
    libCloud.busy = false;
    if (route().p === 'hub') render();
  }
};

function seedLibrary() {
  if (!CONFIG.demo) return [];
  const d = (id, type, application, category, year, outcome, interview, notes, text, extra = {}) => ({ id, owner: 'member-' + id, type, application, category, year, outcome, interview, notes, text, fileName: application.replace(/\W+/g, '-').toLowerCase() + '.txt',
    status: 'approved', showInLibrary: true, trainAI: true, consentA: now() - 30 * D, consentB: now() - 30 * D, createdAt: now() - 30 * D, reports: 0, ...extra });
  return [
    d('lib1', 'Essay', 'Mastercard Foundation Scholars Program', 'scholarship', '2026', 'offer', true, 'Panel asked me to expand on the workshop story. They cared about what changed, not my titles.',
      'Leadership essay\n\nIn my third year, our society\'s workshops had an average attendance of 40. I stopped asking "how do we get more people?" and asked the people who left early why they left. The answer was simple: the sessions started late and ended without anything to take home.\n\nI made two changes. Every session started on time, even with five people in the room, and every session ended with a one-page worksheet. By the end of the semester attendance was 110.\n\nWhat I learned is that leadership is mostly listening, then doing one boring thing consistently. If I were to do it again, I would ask for feedback in week one instead of week six.'),
    d('lib2', 'SOP', 'MPhil Advanced Chemical Engineering', 'admission', '2026', 'accepted', false, 'Named one research group and a first-term project. Kept it to one page.',
      'Statement of purpose\n\nMy final-year design converted corn cob into lactic acid. The process worked on paper; the economics did not. Pretreatment cost was 41% of operating cost, and every sensitivity I ran pointed back to it.\n\nI want to spend the MPhil on that one problem: cheaper pretreatment for agricultural residues common in West Africa. The [Group] works on reaction engineering for biomass, and their recent work on solvent recovery is directly relevant.\n\nIn my first term I would like to reproduce one of their pretreatment models with Nigerian feedstock data and test whether the cost picture changes.'),
    d('lib3', 'CV', 'Graduate Engineering Trainee', 'job', '2026', 'offer', true, 'One page. Every bullet starts with a verb and ends with a number.',
      'CV (redacted)\n\nEDUCATION\nB.Eng Chemical Engineering, First Class [University], [Year]\n\nEXPERIENCE\nProcess intern, [Company]\n- Reduced changeover time on line 3 from 48 to 31 minutes by re-sequencing cleaning steps\n- Built a downtime tracker in Excel used by 3 shift supervisors\n\nLEADERSHIP\nPresident, student chapter of [Society]\n- Grew workshop attendance from 40 to 110 in one semester\n\nSKILLS\nAspen HYSYS, Excel (pivot tables, VBA), Power BI, technical writing'),
    d('lib4', 'Cover letter', 'Junior Data Analyst (Remote)', 'job', '2026', 'shortlisted', true, 'Shortlisted but not hired. Interview feedback: portfolio needed one end-to-end case study.',
      'Cover letter\n\nDear Hiring Team,\n\nI analysed six months of sales data for a small retailer and found that 18% of stock-outs happened on two weekdays. A reorder rule I proposed cut stock-outs by a third in the following quarter.\n\nI would like to bring the same habit to your team: start from the decision someone needs to make, then find the data that changes it.\n\nI work in SQL and spreadsheets daily and write up every analysis in plain language for non-technical readers.\n\nKind regards,\n[Name]'),
    d('lib5', 'Essay', 'Chevening Scholarship', 'scholarship', '2026', 'rejected', true, 'Rejected after interview. I think my networking answer was too general.',
      'Networking essay (pending review)\n\nI build relationships by being useful first. Contact me at ade.example@gmail.com or +234 803 123 4567 if you would like the full version.', { status: 'pending', trainAI: false })
  ];
}

/* ---------- account: join / leave beta ---------- */
function betaSection() {
  const a = S.account; if (!a) return '';
  return `<div class="acct-sec"><h4>Beta features <span class="beta-tag">Beta</span></h4>
    ${a.betaAt ? `<p class="sub" style="margin:0 0 8px">You joined the beta on ${fmtDate(a.betaAt)}. New features show a Beta tag and a Feedback link.</p>
      <div class="row"><a class="btn btn-ghost btn-sm" href="#/hub" data-action="lib-open">${I.file}Open the Library</a><button type="button" class="link-btn" data-action="beta-leave">Leave beta</button></div>`
    : `<p class="sub" style="margin:0 0 8px">Try new features before everyone else, like the winning documents Library.</p>
      <label class="toggle consent"><input type="checkbox" id="betaOk"> <span>I want early access to features that may change, break or be removed, and I'll share feedback.</span></label>
      <div class="err" id="betaErr" role="alert"></div><button type="button" class="btn btn-ghost btn-sm" data-action="beta-join">${I.sparkle}Join the beta</button>`}</div>`;
}
Object.assign(ACTIONS, {
  'beta-join': async () => { if (!$('#betaOk')?.checked) { $('#betaErr').textContent = 'Tick the box to confirm you understand beta features may change.'; return; }
    if (!CONFIG.demo) { try { await hubCloud.rpc('beta_join'); AUTH_SERVICE.profile = await authLoadProfile(AUTH_SERVICE.user); authMirrorProfile(); } catch (e) { $('#betaErr').textContent = hubMsg(e); return; } }
    else { S.account.betaAt = now(); persist(); }
    toast('Welcome to the beta', 'sparkle'); drawAccount(); render();
    // A failed welcome email never reverses beta membership. Retry is safe: the
    // backend delivery ledger prevents a second email after successful delivery.
    if (!CONFIG.demo && hubCloud.client()?.functions) {
      try {
        const { error } = await hubCloud.client().functions.invoke('beta-welcome', { body: {} });
        if (error) toast('Beta joined. Welcome email could not be sent yet.', 'alert');
      } catch { toast('Beta joined. Welcome email could not be sent yet.', 'alert'); }
    }
  },
  'beta-leave': () => confirmModal({ title: 'Leave the beta?', body: 'Beta features will be hidden. Your Library submissions and permissions stay as they are.', ok: 'Leave beta' }, async () => {
    if (!CONFIG.demo) { try { await hubCloud.rpc('beta_leave'); AUTH_SERVICE.profile = await authLoadProfile(AUTH_SERVICE.user); authMirrorProfile(); } catch (e) { return toast(hubMsg(e), 'alert'); } }
    else { S.account.betaAt = null; persist(); }
    toast('You left the beta'); drawAccount(); render(); }),
  'lib-open': (a, e) => { e?.preventDefault?.(); closeModal(); UI.hubTab = 'library'; nav('#/hub'); }
});

/* ---------- text extraction (browser only) ---------- */
async function unzipEntry(buf, name) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('zip');
  let off = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true), dec = new TextDecoder();
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true), nl = dv.getUint16(off + 28, true), xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lo = dv.getUint32(off + 42, true);
    const fname = dec.decode(u8.subarray(off + 46, off + 46 + nl));
    if (fname === name) {
      const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), data = u8.subarray(start, start + csize);
      if (method === 0) return dec.decode(data);
      if (!('DecompressionStream' in window)) throw new Error('inflate');
      const st = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(st).text();
    }
    off += 46 + nl + xl + cl;
  }
  throw new Error('missing');
}
async function extractDocText(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (file.size > LIB_MAX) throw new Error('That file is over 5 MB.');
  if (ext === 'txt' || file.type === 'text/plain') return (await file.text()).slice(0, 60000);
  if (ext === 'docx') {
    try { const xml = await unzipEntry(await file.arrayBuffer(), 'word/document.xml');
      return xml.replace(/<w:tab\/>/g, '\t').replace(/<\/w:p>/g, '\n').replace(/<w:br\/>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/\n{3,}/g, '\n\n').trim().slice(0, 60000);
    } catch { throw new Error('Couldn\'t read that Word file here. Save it as PDF or .txt and try again.'); }
  }
  if (ext === 'pdf') {
    let P; try { P = await loadScript(LIBS.pdf, 'pdfjsLib'); P.GlobalWorkerOptions.workerSrc = LIBS.pdfWorker; } catch { throw new Error('Couldn\'t open PDFs here. Save it as .txt or .docx and try again.'); }
    const pdf = await P.getDocument({ data: await file.arrayBuffer() }).promise; let out = '';
    for (let p = 1; p <= Math.min(pdf.numPages, 20); p++) out += (await (await pdf.getPage(p)).getTextContent()).items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('') + '\n\n';
    if (out.replace(/\s/g, '').length < 20) throw new Error('This PDF has no readable text (it may be scanned). Try a .docx or .txt version.');
    return out.trim().slice(0, 60000);
  }
  throw new Error('Use a PDF, Word (.docx) or .txt file.');
}

/* ---------- private info detection ---------- */
function findPII(text) {
  const out = [], push = (type, rx) => { for (const m of text.matchAll(rx)) out.push({ type, match: m[0], i: m.index }); };
  push('Email', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g);
  push('Phone', /(?:\+?234[\s-]?|\b0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}\b|\+\d{1,3}[\s-]?\(?\d{2,4}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}/g);
  push('Link', /\bhttps?:\/\/[^\s)]+|\bwww\.[^\s)]+|\b(?:linkedin|github|instagram|twitter|x)\.com\/[^\s)]+/gi);
  push('Address', /\b\d{1,5},?\s+(?:[A-Z][a-z]+\s){1,4}(?:Street|St\.?|Road|Rd\.?|Avenue|Ave\.?|Close|Crescent|Way|Lane|Drive|Estate|Layout)\b/g);
  for (const m of text.matchAll(/\b(?:[Mm]y name is|I am|I'm|[Nn]ame:|[Rr]egards,?|[Ss]incerely,?|[Yy]ours faithfully,?)\s+([A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){0,2})/g)) {
    if (/^(A|An|The|Applying|From|In|At|Currently|Passionate|Writing)$/.test(m[1].split(/\s+/)[0])) continue;
    out.push({ type: 'Name', match: m[1], i: m.index + m[0].lastIndexOf(m[1]) });
  }
  const names = [S.account?.name, S.guestName, ...(String(S.account?.name || '').split(/\s+/))].filter(n => n && n.length >= 3);
  [...new Set(names)].forEach(n => push('Your name', new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi')));
  out.sort((a, b) => a.i - b.i);
  return out.filter((x, k) => !out.some((y, j) => j < k && y.i <= x.i && y.i + y.match.length >= x.i + x.match.length));
}
function piiPreview(text) {
  const hits = findPII(text); let h = '', last = 0;
  hits.forEach(x => { h += esc(text.slice(last, x.i)) + `<mark class="pii" title="${x.type}">${esc(x.match)}</mark>`; last = x.i + x.match.length; });
  return { html: h + esc(text.slice(last)), hits };
}
const redactAll = text => { let t = text; findPII(text).sort((a, b) => b.i - a.i).forEach(x => { t = t.slice(0, x.i) + '[REDACTED]' + t.slice(x.i + x.match.length); }); return t; };
function piiSummary(hits) {
  if (!hits.length) return `<div class="pii-ok">${I.checkCircle}No obvious private info found. Still read it through: names of schools, employers and referees can identify you too.</div>`;
  const by = {}; hits.forEach(h => by[h.type] = (by[h.type] || 0) + 1);
  return `<div class="pii-warn">${I.alert}<span>Found ${Object.entries(by).map(([k, n]) => `${n} ${k.toLowerCase()}${n > 1 && !k.endsWith('name') ? 's' : ''}`).join(', ')}. Remove or replace them before submitting.</span><button type="button" class="btn btn-ghost btn-sm" data-action="lib-redact">${I.eyeOff}Redact all</button></div>`;
}

/* ---------- Library view (Hub → Library tab) ---------- */
const outcomeTag = k => { const o = LIB_OUTCOMES.find(x => x[0] === k) || [k, k, 'c-slate']; return `<span class="tag ${o[2]}">${o[1]}</span>`; };
function libraryView() {
  const head = `<div class="lib-head"><div class="grow"><h2>Winning documents ${betaTag('library')}</h2><p class="sub">CVs, essays and statements shared by applicants, with what happened. Redacted and reviewed before they appear.</p></div>
    ${signedIn() && inBeta() && S.account?.adultConfirmed ? `<div class="row"><button type="button" class="btn btn-ghost btn-sm" data-action="lib-mine">${I.inbox}My submissions</button><button type="button" class="btn btn-primary btn-sm" data-action="lib-add">${I.upload}Contribute</button></div>` : ''}</div>`;
  if (!signedIn()) return head + `<div class="card lib-gate">${mascotSVG({ size: 72, mood: 'read' })}<div><b>Sign in to read the Library</b><p class="sub">It's for signed-in members aged 18 and over who join the beta.</p><button type="button" class="btn btn-primary btn-sm" data-action="account">Sign in</button></div></div>`;
  if (!S.account?.adultConfirmed) return head + `<div class="card lib-gate">${mascotSVG({ size: 72, mood: 'read' })}<div><b>For members aged 18 and over</b><p class="sub">Confirm your age and the Community Guidelines to continue.</p><button type="button" class="btn btn-primary btn-sm" data-action="lib-adult">Confirm</button></div></div>`;
  if (!inBeta()) return head + `<div class="card lib-gate">${mascotSVG({ size: 72, mood: 'read' })}<div><b>The Library is in beta</b><p class="sub">Join the beta from your account to read and contribute. Beta features may change.</p><button type="button" class="btn btn-primary btn-sm" data-action="account">Open account</button></div></div>`;
  if (!CONFIG.demo) { libCloud.load(); if (!libCloud.loaded) return head + (libCloud.err ? errorBox(libCloud.err, 'retry-lib') : pageLoader('Opening the Library…')); }
  const f = UI.libF || (UI.libF = { type: 'all', category: 'all', outcome: 'all', year: 'all' });
  const all = S.library.filter(x => x.status === 'approved' && x.showInLibrary), years = [...new Set(all.map(x => x.year))].sort().reverse();
  const L = all.filter(x => (f.type === 'all' || x.type === f.type) && (f.category === 'all' || x.category === f.category) && (f.outcome === 'all' || x.outcome === f.outcome) && (f.year === 'all' || x.year === f.year));
  const sel = (k, opts, label) => `<select class="sel" data-change="lib-f" data-k="${k}" aria-label="${label}"><option value="all">${label}: all</option>${opts.map(([v, l]) => `<option value="${v}" ${f[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  return head + `<div class="filters">${sel('type', LIB_TYPES.map(t => [t, t]), 'Type')}${sel('category', Object.entries(CATS).map(([k, v]) => [k, v.label]), 'Category')}${sel('outcome', LIB_OUTCOMES.map(([k, l]) => [k, l]), 'Outcome')}${sel('year', years.map(y => [y, y]), 'Year')}</div>
    ${L.length ? `<div class="lib-grid">${L.map(x => `<article class="card lib-card" data-action="lib-view" data-id="${x.id}" role="button" tabindex="0">
        <div class="row"><span class="ficon ${x.type === 'CV' ? 'c-brand' : x.type === 'SOP' ? 'c-violet' : x.type === 'Essay' ? 'c-sun' : 'c-mint'}">${esc(x.type.slice(0, 3).toUpperCase())}</span>${outcomeTag(x.outcome)}${x.interview ? '<span class="sub">· had an interview</span>' : ''}<span class="spacer"></span><span class="sub">${esc(x.year)}</span></div>
        <div class="t">${esc(x.application)}</div><div class="o">${catTag(x.category)}</div>
        ${x.notes ? `<p class="lib-note">${esc(x.notes)}</p>` : ''}</article>`).join('')}</div>`
      : emptyBox('file', 'Nothing matches these filters yet.', 'No documents here')}
    <p class="note" style="margin-top:12px">${I.shield}<span>Read-only. Don't copy other people's work into your own applications; learn from the structure and decisions.</span></p>`;
}
async function libViewer(id) {
  const x = S.library.find(d => d.id === id); if (!x) return;
  if (!x.text && !CONFIG.demo) {
    modal(`<div class="modal narrow" role="dialog" aria-modal="true" aria-label="Opening document">${pageLoader('Opening the document…')}</div>`);
    try { x.text = (await hubCloud.rpc('library_get', { p_id: id })).text; } catch (e) { closeModal(); return void toast(hubMsg(e), 'alert'); }
  }
  modal(`<div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="lvT"><div class="m-head"><div><div class="type">${esc(x.type)} · ${esc(x.year)}</div><h3 id="lvT">${esc(x.application)}</h3></div>${xBtn}</div>
    <div class="m-body"><div class="row" style="margin-bottom:10px">${outcomeTag(x.outcome)}${catTag(x.category)}${x.interview ? '<span class="tag c-slate">Interview</span>' : ''}</div>
      ${x.notes ? `<div class="review-note" style="margin:0 0 12px"><b>Notes from the applicant</b>${esc(x.notes)}</div>` : ''}
      <div class="lib-doc">${esc(x.text)}</div></div>
    <div class="m-foot"><button type="button" class="btn btn-ghost btn-sm" data-action="lib-report" data-id="${x.id}">${I.flag}Report</button><span class="spacer"></span><button type="button" class="btn btn-primary" data-action="close">Close</button></div></div>`);
}
function libMine() {
  const L = S.library.filter(x => x.mine || x.owner === S.account.id);
  modal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="lmT"><div class="m-head"><h3 id="lmT">My Library submissions</h3>${xBtn}</div>
    <div class="m-body">${L.length ? L.map(x => `<div class="sub-row" style="padding:12px 0"><span class="ficon c-brand">${esc(x.type.slice(0, 3).toUpperCase())}</span><div class="grow">
      <div class="t">${esc(x.application)}</div><div class="row" style="margin-top:4px">${subBadge(x.status === 'changes' ? 'changes_requested' : x.status === 'approved' ? 'published' : x.status)}${outcomeTag(x.outcome)}</div>
      ${x.note ? `<div class="review-note"><b>Reviewer note</b>${esc(x.note)}</div>` : ''}
      <div class="lib-perms"><label class="toggle"><input type="checkbox" data-change="lib-perm" data-id="${x.id}" data-k="showInLibrary" ${x.showInLibrary ? 'checked' : ''}> Show in the Library</label>
        <label class="toggle"><input type="checkbox" data-change="lib-perm" data-id="${x.id}" data-k="trainAI" ${x.trainAI ? 'checked' : ''}> Use to help train the AI reviewer</label></div>
      <button type="button" class="link-btn" data-action="lib-del" data-id="${x.id}">${I.trash}Withdraw and delete</button></div></div>`).join('')
      : `<div class="empty" style="padding:24px">You haven't contributed anything yet.</div>`}
      <p class="note">${I.lock}<span>Turning off either permission takes effect straight away. Withdrawing training permission removes the document from future training sets.</span></p></div></div>`);
}
function libAddModal() {
  const d = UI.libDraft || (UI.libDraft = { type: 'Essay', application: '', category: 'scholarship', year: String(new Date().getFullYear()), outcome: 'accepted', interview: false, notes: '', text: '', fileName: '', own: false, redacted: false, a: false, b: false });
  const pv = d.text ? piiPreview(d.text) : null;
  modal(`<form class="modal wide" data-form="lib-add" role="dialog" aria-modal="true" aria-labelledby="laT"><div class="m-head"><h3 id="laT">Contribute a document ${betaTag('library')}</h3>${xBtn}</div>
    <div class="m-body">${UI.libBusy ? loaderHTML('Reading your document…') : `
      <label class="drop-zone" style="margin-bottom:12px">${I.upload}<span><b>${d.fileName ? esc(d.fileName) : 'Choose a file'}</b></span><span class="sub">PDF, Word (.docx) or .txt · up to 5 MB · read in your browser</span>
        <input type="file" class="sr" accept=".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" data-change="lib-file"></label>`}
      <div class="err" id="laErr" role="alert">${esc(UI.libErr || '')}</div>
      ${d.text ? `<div class="mini-label">Check and remove private information</div>${piiSummary(pv.hits)}
        <div class="lib-split"><div><div class="sub" style="margin-bottom:4px">Edit the text</div><textarea class="field lib-text" name="text" rows="12" data-input="lib-text">${esc(d.text)}</textarea></div>
          <div><div class="sub" style="margin-bottom:4px">Highlighted</div><div class="lib-doc lib-hl" id="libHl">${pv.html}</div></div></div>` : ''}
      <div class="form-grid">
        <div><label class="lbl" for="laType">Document type</label><select id="laType" class="field" name="type">${LIB_TYPES.map(t => `<option ${d.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div><label class="lbl" for="laApp">Application</label><input id="laApp" class="field" name="application" maxlength="120" value="${esc(d.application)}" placeholder="e.g. Chevening Scholarship"></div>
        <div><label class="lbl" for="laCat">Category</label><select id="laCat" class="field" name="category">${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${d.category === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></div>
        <div><label class="lbl" for="laYear">Year</label><input id="laYear" class="field" name="year" maxlength="4" value="${esc(d.year)}"></div>
        <div><label class="lbl" for="laOut">Outcome</label><select id="laOut" class="field" name="outcome">${LIB_OUTCOMES.map(([k, l]) => `<option value="${k}" ${d.outcome === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div style="display:flex;align-items:flex-end;padding-bottom:10px"><label class="toggle"><input type="checkbox" name="interview" ${d.interview ? 'checked' : ''}> There was an interview</label></div>
        <div class="full"><label class="lbl" for="laNotes">Notes <span class="opt">what worked, what they asked</span></label><textarea id="laNotes" class="field" name="notes" rows="3" maxlength="1200">${esc(d.notes)}</textarea></div></div>
      <div class="lib-consents">
        <label class="toggle consent"><input type="checkbox" name="own" ${d.own ? 'checked' : ''}> <span><b>This is my own work, or I have permission to share it.</b> I am not sharing someone else's CV, essay or documents without their consent.</span></label>
        <label class="toggle consent"><input type="checkbox" name="redacted" ${d.redacted ? 'checked' : ''}> <span><b>I removed my private information</b> (name, email, phone, address, links, referees' names).</span></label>
        <div class="mini-label" style="margin-top:12px">Permissions <span class="faint" style="font-weight:400">choose one or both, change any time</span></div>
        <label class="toggle consent"><input type="checkbox" name="a" ${d.a ? 'checked' : ''}> <span>(a) Show this document in the Library so others can learn from it.</span></label>
        <label class="toggle consent"><input type="checkbox" name="b" ${d.b ? 'checked' : ''}> <span>(b) Use this document and its outcome to help train ScholarsGram's AI reviewer.</span></label></div>
    </div>
    <div class="m-foot"><span class="sub">A reviewer checks every document and may redact more before approving.</span><span class="spacer"></span><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button type="submit" class="btn btn-primary">Submit for review</button></div></form>`);
}
const readLibForm = f => { const d = UI.libDraft, g = n => f.querySelector(`[name="${n}"]`);
  ['type', 'application', 'category', 'year', 'outcome', 'notes'].forEach(k => { if (g(k)) d[k] = g(k).value.trim(); }); if (g('text')) d.text = g('text').value;
  ['interview', 'own', 'redacted', 'a', 'b'].forEach(k => { if (g(k)) d[k] = g(k).checked; }); };
FORMS['lib-add'] = f => {
  readLibForm(f); const d = UI.libDraft, err = m => { UI.libErr = m; $('#laErr').textContent = m; };
  if (!d.text.trim()) return err('Add a file first.');
  if (d.application.length < 3) return err('Which application was this for?');
  if (!/^\d{4}$/.test(d.year)) return err('Add the year, e.g. 2026.');
  if (!d.own) return err('Please confirm this is your own work, or that you have permission to share it.');
  if (!d.redacted) return err('Please confirm you removed your private information.');
  if (!d.a && !d.b) return err('Choose at least one permission, (a) or (b).');
  if (!CONFIG.demo) {
    const btn = f.querySelector('[type="submit"]'); btn.disabled = true;
    hubCloud.rpc('library_submit', { p_type: d.type, p_application: d.application, p_category: d.category, p_year: +d.year, p_outcome: d.outcome, p_interview: d.interview, p_notes: d.notes || null,
      p_text: d.text.trim(), p_file_name: d.fileName || null, p_redacted: true, p_show: d.a, p_train: d.b, p_own: true })
      .then(() => { UI.libDraft = null; UI.libErr = ''; closeModal(); toast('Submitted for review. Thank you.', 'send'); return libCloud.load(true); })
      .catch(e => { btn.disabled = false; err(hubMsg(e)); });
    return;
  }
  S.library.unshift({ id: 'lib-' + uid(), owner: S.account.id, type: d.type, application: d.application, category: d.category, year: d.year, outcome: d.outcome, interview: d.interview, notes: d.notes, text: d.text.trim(), fileName: d.fileName,
    status: 'pending', showInLibrary: d.a, trainAI: d.b, consentA: d.a ? now() : null, consentB: d.b ? now() : null, attestedAt: now(), createdAt: now(), reports: 0 });
  UI.libDraft = null; UI.libErr = ''; persist(); closeModal(); toast('Submitted for review. Thank you.', 'send');      // production: upload redacted text to private bucket "library"
};
async function libFile(file) {
  if (!file) return; const f = $('[data-form="lib-add"]'); if (f) readLibForm(f);
  UI.libBusy = true; UI.libErr = ''; libAddModal();
  try { UI.libDraft.text = await extractDocText(file); UI.libDraft.fileName = file.name; }
  catch (e) { UI.libErr = e.message; }
  UI.libBusy = false; libAddModal();
}
let libT;
INPUTS['lib-text'] = el => { clearTimeout(libT); libT = setTimeout(() => { UI.libDraft.text = el.value; const p = piiPreview(el.value), hl = $('#libHl'); if (hl) hl.innerHTML = p.html; const box = el.closest('.m-body').querySelector('.pii-ok, .pii-warn'); if (box) box.outerHTML = piiSummary(p.hits); }, 250); };
CHANGES['lib-file'] = el => libFile(el.files[0]);
CHANGES['lib-f'] = el => { UI.libF[el.dataset.k] = el.value; render(); };
CHANGES['lib-perm'] = el => { const x = S.library.find(d => d.id === el.dataset.id);
  if (!CONFIG.demo) { const on = el.checked; el.disabled = true;
    return void hubCloud.rpc('library_set_permission', { p_id: x.id, p_key: el.dataset.k, p_on: on })
      .then(() => { x[el.dataset.k] = on; el.disabled = false; toast(on ? 'Permission given' : 'Permission withdrawn', 'shield'); })
      .catch(e => { el.checked = !on; el.disabled = false; toast(hubMsg(e), 'alert'); }); }
  x[el.dataset.k] = el.checked; if (el.dataset.k === 'showInLibrary') x.consentA = el.checked ? now() : null; else x.consentB = el.checked ? now() : null; persist(); toast(el.checked ? 'Permission given' : 'Permission withdrawn', 'shield'); };
Object.assign(ACTIONS, {
  'lib-add': () => libAddModal(),
  'lib-mine': () => libMine(),
  'lib-view': a => libViewer(a.dataset.id),
  'lib-adult': () => adultModal(),
  'lib-redact': () => { const f = $('[data-form="lib-add"]'); readLibForm(f); UI.libDraft.text = redactAll(UI.libDraft.text); libAddModal(); toast('Redacted. Read it once more before submitting.', 'eyeOff'); },
  'retry-lib': () => { libCloud.err = ''; libCloud.load(true); render(); },
  'lib-report': a => { const x = S.library.find(d => d.id === a.dataset.id);
    if (!CONFIG.demo) return void hubCloud.rpc('library_report', { p_id: x.id, p_reason: 'Library document' }).then(() => { closeModal(); toast('Reported. A moderator will review it.', 'shield'); }).catch(e => toast(hubMsg(e), 'alert')); x.reports = (x.reports || 0) + 1;
    S.reports.unshift({ id: 'rp-' + uid(), kind: 'library', targetId: x.id, reason: 'Library document', alias: 'Library contributor', snapshot: { title: x.application, body: x.text.slice(0, 400) }, at: now(), status: 'open' }); persist(); closeModal(); toast('Reported. A moderator will review it.', 'shield'); },
  'lib-del': a => confirmModal({ title: 'Withdraw and delete?', body: 'It is removed from the Library and from future training sets.', ok: 'Delete', danger: true }, async () => {
    if (!CONFIG.demo) { try { await hubCloud.rpc('library_delete', { p_id: a.dataset.id }); } catch (e) { return void toast(hubMsg(e), 'alert'); } }
    S.library = S.library.filter(d => d.id !== a.dataset.id); persist(); toast('Deleted', 'trash'); libMine(); })
});
