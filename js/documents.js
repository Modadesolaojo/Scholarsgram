/* =====================================================================
   ScholarsGram v6 · documents.js — local Documents workspace (IndexedDB)
   Files stay in this browser. Not cloud-backed, not in JSON backups.
   ===================================================================== */

const DOC_TYPES = {
  'application/pdf': ['PDF', 'c-rose'], 'application/msword': ['DOC', 'c-brand'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['DOCX', 'c-brand'],
  'text/plain': ['TXT', 'c-slate'], 'image/png': ['PNG', 'c-violet'], 'image/jpeg': ['JPG', 'c-violet']
};
const EXT_TYPE = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
let docsCache = null, docsDB = null;
const docsIDB = () => docsDB || (docsDB = new Promise((res, rej) => {
  if (!('indexedDB' in window)) return rej(new Error('IndexedDB unavailable'));
  const r = indexedDB.open('scholarsgram-docs', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
const tx = async (mode, fn) => { const db = await docsIDB(); return new Promise((res, rej) => { const t = db.transaction('files', mode), st = t.objectStore('files'); const out = fn(st); t.oncomplete = () => res(out?.result ?? out); t.onerror = () => rej(t.error); }); };
const docs = {
  async list() { if (docsCache) return docsCache; const all = await tx('readonly', st => st.getAll()); docsCache = all.map(({ blob, ...m }) => m).sort((a, b) => b.addedAt - a.addedAt); return docsCache; },
  async add(file, appId = '') {
    const type = file.type || EXT_TYPE[(file.name.split('.').pop() || '').toLowerCase()] || '';
    if (!DOC_TYPES[type]) throw new Error(`${file.name}: only PDF, Word, text, PNG or JPEG files`);
    if (file.size > CONFIG.docs.maxBytes) throw new Error(`${file.name} is over 15 MB`);
    const rec = { id: uid(), name: file.name, type, size: file.size, appId, addedAt: now(), blob: file };
    await tx('readwrite', st => st.put(rec)); docsCache = null; return rec;
  },
  async get(id) { return tx('readonly', st => st.get(id)); },
  async remove(id) { await tx('readwrite', st => st.delete(id)); docsCache = null; },
  async setApp(id, appId) { const r = await docs.get(id); r.appId = appId; await tx('readwrite', st => st.put(r)); docsCache = null; }
};
async function docsDetachApp(appId) { try { for (const d of await docs.list()) if (d.appId === appId) await docs.setApp(d.id, ''); } catch {} }
const ficon = d => { const [l, c] = DOC_TYPES[d.type] || ['FILE', 'c-slate']; return `<span class="ficon ${c}">${l}</span>`; };
const docRow = (d, withApp = true) => `<div class="doc-row">${ficon(d)}<div class="grow"><div class="t">${esc(d.name)}</div><div class="s">${bytes(d.size)} · added ${ago(d.addedAt)}</div></div>
  ${withApp ? `<select class="sel hide-xs" data-change="doc-app" data-id="${d.id}" aria-label="Attach ${esc(d.name)} to an application"><option value="">Not attached</option>${S.apps.map(a => `<option value="${a.id}" ${d.appId === a.id ? 'selected' : ''}>${esc(a.title.slice(0, 40))}</option>`).join('')}</select>` : ''}
  <button type="button" class="icon-btn" data-action="doc-open" data-id="${d.id}" aria-label="Download ${esc(d.name)}">${I.download}</button>
  <button type="button" class="icon-btn" data-action="doc-del" data-id="${d.id}" aria-label="Delete ${esc(d.name)}">${I.trash}</button></div>`;

async function renderDocuments(m) {
  m.insertAdjacentHTML('beforeend', `<div class="page-head"><div class="ptile">${I.folder}</div><div class="grow"><h1 class="page-title">Documents</h1>
      <p class="page-sub">CVs, essays, transcripts. Kept in this browser only, not synced or backed up.</p></div></div>
    <label class="drop-zone" data-dropzone="">${I.upload}<span><b>Choose files</b> or drop them here</span><span class="sub">PDF, Word, text, PNG or JPEG · up to 15 MB each</span>
      <input type="file" class="sr" multiple accept="${CONFIG.docs.accept}" data-change="doc-upload" data-app=""></label>
    <div id="docList"><div class="card empty">Loading…</div></div>`);
  try {
    const L = await docs.list();
    const box = $('#docList'); if (!box) return;
    box.innerHTML = L.length ? `<div class="card">${L.map(d => docRow(d)).join('')}</div>` : emptyBox('file', 'Upload documents to keep them next to your applications.', 'No documents yet');
  } catch { const box = $('#docList'); if (box) box.innerHTML = emptyBox('alert', 'This browser blocks local storage for files (private mode?).', 'Documents unavailable'); }
}
async function appDocsSection(appId) {
  const box = $('#appDocs'); if (!box) return;
  let L = [];
  try { L = (await docs.list()).filter(d => d.appId === appId); } catch { return; }
  if (!$('#appDocs')) return;
  box.innerHTML = `<section class="card" style="margin-bottom:16px"><div class="grp-head"><h4>Documents</h4><span class="n">${L.length}</span><span class="spacer"></span>
      <label class="btn btn-ghost btn-sm" style="cursor:pointer">${I.upload}Upload<input type="file" class="sr" multiple accept="${CONFIG.docs.accept}" data-change="doc-upload" data-app="${appId}"></label></div>
    ${L.length ? L.map(d => docRow(d, false)).join('') : '<p class="sub" style="padding:12px 16px;margin:0">No documents attached. Files stay in this browser.</p>'}</section>`;
}
async function uploadFiles(files, appId) {
  let ok = 0;
  for (const f of files) { try { await docs.add(f, appId); ok++; } catch (e) { toast(e.message, 'alert'); } }
  if (ok) toast(`${ok} file${ok > 1 ? 's' : ''} saved in this browser`, 'upload');
  render();
}
Object.assign(ACTIONS, {
  'doc-open': async a => { const r = await docs.get(a.dataset.id); if (r) download(r.name, r.blob); },
  'doc-del': async a => { const L = await docs.list(), d = L.find(x => x.id === a.dataset.id);
    confirmModal({ title: 'Delete this document?', body: `<b>${esc(d.name)}</b> will be removed from this browser.`, ok: 'Delete', danger: true }, async () => { await docs.remove(d.id); toast('Document deleted', 'trash'); render(); }); }
});
Object.assign(CHANGES, {
  'doc-upload': el => uploadFiles([...el.files], el.dataset.app || ''),
  'doc-app': async el => { await docs.setApp(el.dataset.id, el.value); toast(el.value ? 'Attached' : 'Detached', 'link'); }
});
document.addEventListener('dragover', e => { const z = e.target.closest?.('[data-dropzone]'); if (z && e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); z.classList.add('on'); } });
document.addEventListener('dragleave', e => { e.target.closest?.('[data-dropzone]')?.classList.remove('on'); });
document.addEventListener('drop', e => { const z = e.target.closest?.('[data-dropzone]'); if (!z || !e.dataTransfer?.files?.length) return; e.preventDefault(); z.classList.remove('on'); uploadFiles([...e.dataTransfer.files], ''); });
