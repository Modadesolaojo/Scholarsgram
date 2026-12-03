/* =====================================================================
   ScholarsGram v6 · profile.js — profile photos + pseudonym rules
   Photos: crop (drag + zoom) → 256×256 WebP ~80% in the browser, which also
   strips location data. Prototype keeps it locally (S.myPhoto). Production:
   Supabase Storage bucket "avatars", path {public_id}/{random}.webp.
   Pseudonyms: own choice or dice, 3–24 chars, unique, three changes, then a 30-day cooldown, history visible, old names reserved for 90 days.
   ===================================================================== */

const PHOTO = { maxBytes: 8 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'], perDay: 5 };
const ALIAS = { min: 3, max: 24, changeDays: 30, changeLimit: 3, reserveDays: 90,
  reserved: ['administrator', 'scholarsgram', 'moderator', 'anonymous'], reservedWord: ['admin', 'mod', 'support', 'staff', 'official'],
  profanity: ['fuck', 'shit', 'bitch', 'bastard', 'asshole', 'pussy', 'cunt', 'slut', 'whore', 'wanker', 'porn'], profanityWord: ['dick', 'sex'] };

function seedPhotos() {
  if (!CONFIG.demo) return {};
  /* demo only: a generated "photo" so moderators can see Remove photo on a reported account */
  const svgPhoto = (a, b) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><circle cx="32" cy="25" r="11" fill="#fff" opacity=".85"/><path d="M12 60c2-12 10-18 20-18s18 6 20 18z" fill="#fff" opacity=".85"/></svg>`);
  return { QuickVisa99: svgPhoto('#F26A2E', '#E8365A'), SteadyOwl14: svgPhoto('#0B93D9', '#3358FF'), GentleHeron22: svgPhoto('#0FA97A', '#0B93D9') };
}
function seedAliasHistory() {
  if (!CONFIG.demo) return {};
  return { SteadyOwl14: [{ alias: 'QuietKestrel27', from: now() - 140 * D, to: now() - 62 * D }], GentleHeron22: [{ alias: 'BraveAcacia61', from: now() - 220 * D, to: now() - 120 * D }] };
}

/* ---------- image cropper (shared by avatars and story photos) ---------- */
let CROP = null;
function openCropper(file, { out = 256, title = 'Profile photo', round = true, onDone }) {
  if (!file) return;
  if (!PHOTO.types.includes(file.type)) { toast('Use a JPEG, PNG or WebP image', 'alert'); return; }
  if (file.size > PHOTO.maxBytes) { toast('That image is over 8 MB', 'alert'); return; }
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => {
    CROP = { img, url, out, round, onDone, z: 1, x: 0, y: 0 };
    modal(`<div class="modal narrow crop" role="dialog" aria-modal="true" aria-labelledby="cpT"><div class="m-head"><h3 id="cpT">${esc(title)}</h3><button type="button" class="icon-btn" data-action="crop-cancel" aria-label="Close">${I.x}</button></div>
      <div class="m-body"><div class="crop-stage ${round ? 'round' : ''}" id="cropStage" tabindex="0" aria-label="Drag to position. Use arrow keys to move and plus or minus to zoom."><canvas id="cropCv" width="560" height="560"></canvas><div class="crop-mask"></div></div>
        <label class="lbl" for="cropZ">Zoom</label><input id="cropZ" type="range" min="1" max="4" step="0.01" value="1" data-input="crop-z" class="crop-z">
        <p class="note" style="margin-top:10px">${I.lock}<span>Resized to ${out}×${out} in your browser. Location and camera details are removed.</span></p></div>
      <div class="m-foot" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" data-action="crop-cancel">Cancel</button><button type="button" class="btn btn-primary" data-action="crop-save">${I.check}Use photo</button></div></div>`);
    drawCrop(); bindCrop();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Couldn\'t read that image', 'alert'); };
  img.src = url;
}
function cropGeom(size) {
  const { img, z, x, y } = CROP, base = Math.max(size / img.width, size / img.height), s = base * z;
  const w = img.width * s, h = img.height * s, mx = Math.max(0, (w - size) / 2), my = Math.max(0, (h - size) / 2);
  CROP.x = clamp(x, -mx, mx); CROP.y = clamp(y, -my, my);
  return { w, h, dx: (size - w) / 2 + CROP.x, dy: (size - h) / 2 + CROP.y };
}
function drawCrop() {
  const cv = $('#cropCv'); if (!cv || !CROP) return; const x = cv.getContext('2d'), g = cropGeom(cv.width);
  x.clearRect(0, 0, cv.width, cv.height); x.drawImage(CROP.img, g.dx, g.dy, g.w, g.h);
}
function bindCrop() {
  const st = $('#cropStage'); let drag = null;
  const ratio = () => 560 / st.clientWidth;
  st.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, ox: CROP.x, oy: CROP.y }; st.setPointerCapture(e.pointerId); });
  st.addEventListener('pointermove', e => { if (!drag) return; CROP.x = drag.ox + (e.clientX - drag.x) * ratio(); CROP.y = drag.oy + (e.clientY - drag.y) * ratio(); drawCrop(); });
  st.addEventListener('pointerup', () => { drag = null; });
  st.addEventListener('wheel', e => { e.preventDefault(); CROP.z = clamp(CROP.z - e.deltaY * .002, 1, 4); $('#cropZ').value = CROP.z; drawCrop(); }, { passive: false });
  st.addEventListener('keydown', e => { const k = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key];
    if (k) { e.preventDefault(); CROP.x += k[0]; CROP.y += k[1]; drawCrop(); } else if (e.key === '+' || e.key === '=') { CROP.z = clamp(CROP.z + .1, 1, 4); $('#cropZ').value = CROP.z; drawCrop(); } else if (e.key === '-') { CROP.z = clamp(CROP.z - .1, 1, 4); $('#cropZ').value = CROP.z; drawCrop(); } });
}
function cropExport() {
  const out = CROP.out, cv = document.createElement('canvas'); cv.width = cv.height = out;
  const x = cv.getContext('2d'), g = cropGeom(560), k = out / 560;
  x.imageSmoothingQuality = 'high'; x.drawImage(CROP.img, g.dx * k, g.dy * k, g.w * k, g.h * k);
  let data = cv.toDataURL('image/webp', .8);
  if (!data.startsWith('data:image/webp')) data = cv.toDataURL('image/jpeg', .82);   // Safari without WebP encoding
  return data;
}
INPUTS['crop-z'] = el => { if (!CROP) return; CROP.z = +el.value; drawCrop(); };
Object.assign(ACTIONS, {
  'crop-cancel': () => { if (CROP) URL.revokeObjectURL(CROP.url); const back = CROP?.back; CROP = null; closeModal(); back && back(); },
  'crop-save': () => { const data = cropExport(), fn = CROP.onDone; URL.revokeObjectURL(CROP.url); CROP = null; fn(data); }
});

/* ---------- production: photos come from the public "avatars" bucket ---------- */
const avatarCloud = {
  asked: {}, queue: new Set(), t: 0, owner: null, ttl: 10 * 60000,
  url(path, v) { const c = hubCloud.client(); return c ? c.storage.from('avatars').getPublicUrl(path).data.publicUrl + '?v=' + (v || 0) : ''; },
  /* Ask for a pseudonym's photo once (again after ten minutes). Nothing is requested for guests. */
  want(name) {
    if (!name || typeof name !== 'string' || !hubCloud.client() || !signedIn() || !(S.me || (typeof isAdmin === 'function' && isAdmin()))) return;
    const me = AUTH_SERVICE.user?.id || null;
    if (avatarCloud.owner !== me) { avatarCloud.owner = me; avatarCloud.asked = {}; avatarCloud.queue.clear(); S.photos = {}; S.myPhoto = ''; }
    if (avatarCloud.asked[name] && Date.now() - avatarCloud.asked[name] < avatarCloud.ttl) return;
    avatarCloud.asked[name] = Date.now(); avatarCloud.queue.add(name);
    clearTimeout(avatarCloud.t); avatarCloud.t = setTimeout(avatarCloud.flush, 250);
  },
  async flush() {
    const names = [...avatarCloud.queue].slice(0, 60); names.forEach(n => avatarCloud.queue.delete(n));
    if (!names.length) return;
    try {
      const got = await hubCloud.rpc('avatars_for', { p_aliases: names }); let changed = false;
      for (const n of names) {
        const u = got[n] ? avatarCloud.url(got[n].path, got[n].v) : '';
        if (n === S.me?.alias) { if ((S.myPhoto || '') !== u) { S.myPhoto = u; changed = true; } continue; }
        if ((S.photos[n] || '') !== u) { if (u) S.photos[n] = u; else delete S.photos[n]; changed = true; }
      }
      if (changed) render();
    } catch { names.forEach(n => delete avatarCloud.asked[n]); }   // asked again on the next draw
    if (avatarCloud.queue.size) avatarCloud.t = setTimeout(avatarCloud.flush, 250);
  },
  forget(path) { const c = hubCloud.client(); if (c && path) c.storage.from('avatars').remove([path]).catch(() => { /* an orphan file is harmless; it has no link to anyone */ }); }
};

/* ---------- profile photo ---------- */
const photoChangesToday = () => (S.photoLog || []).filter(t => now() - t < D).length;
function pickPhoto() {
  if (CONFIG.demo && photoChangesToday() >= PHOTO.perDay) { toast(`You can change your photo ${PHOTO.perDay} times a day. Try again tomorrow.`, 'clock'); return; }
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = PHOTO.types.join(','); inp.className = 'sr'; document.body.appendChild(inp);
  inp.addEventListener('change', () => { const f = inp.files[0]; inp.remove(); openCropper(f, { out: 256, title: 'Profile photo', round: true, onDone: setMyPhoto }); });
  inp.addEventListener('cancel', () => inp.remove());
  inp.click();
}
async function setMyPhoto(data) {
  if (!CONFIG.demo) {
    const btn = $('[data-action="crop-save"]'); if (btn) { btn.disabled = true; btn.textContent = 'Uploading…'; }
    try {
      const blob = await (await fetch(data)).blob(), c = hubCloud.client(), ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
      const path = await hubCloud.rpc('avatar_upload_path', { p_ext: ext });
      const up = await c.storage.from('avatars').upload(path, blob, { contentType: blob.type, upsert: false });
      if (up.error) throw up.error;
      const r = await hubCloud.rpc('avatar_set', { p_path: path });
      avatarCloud.forget(r.old);
      S.myPhoto = avatarCloud.url(path, Date.now());
      closeModal(); toast('Photo updated', 'check'); render();
    } catch (e) { toast(hubMsg(e), 'alert'); if (btn) { btn.disabled = false; btn.innerHTML = I.check + 'Use photo'; } }
    return;
  }
  S.myPhoto = data; (S.photoLog = S.photoLog || []).push(now()); S.photoLog = S.photoLog.filter(t => now() - t < D); persist();   // production: upload to avatars bucket
  closeModal(); toast(`Photo updated · ${Math.round(data.length * .75 / 1024)} KB`, 'check'); render();
}
const photoButtons = () => `<div class="row" style="justify-content:center;margin-top:10px"><button type="button" class="btn btn-ghost btn-sm" data-action="photo-pick">${I.upload}${S.myPhoto ? 'Change photo' : 'Add photo'}</button>${S.myPhoto ? `<button type="button" class="btn btn-ghost btn-sm" data-action="photo-remove">${I.trash}Remove</button>` : ''}</div>`;
Object.assign(ACTIONS, {
  'photo-pick': () => pickPhoto(),
  'photo-remove': () => confirmModal({ title: 'Remove your photo?', body: 'Your initials will show instead.', ok: 'Remove', danger: true }, async () => {
    if (!CONFIG.demo) { try { avatarCloud.forget(await hubCloud.rpc('avatar_remove')); } catch (e) { return void toast(hubMsg(e), 'alert'); } }
    S.myPhoto = ''; persist(); toast('Photo removed', 'trash'); render(); })
});

/* ---------- pseudonym rules ---------- */
function knownAliases() {
  const set = new Set(), add = a => a && a !== '@me' && a !== 'Anonymous' && set.add(a.toLowerCase());
  const walk = l => l.forEach(c => { add(c.alias); walk(c.replies || []); });
  S.posts.forEach(p => { add(p.alias); walk(p.comments); }); S.dm.convs.forEach(c => add(c.peer)); (S.pulse || []).forEach(e => add(e.alias));
  Object.entries(S.aliasHistory || {}).forEach(([k, h]) => { add(k); h.forEach(x => add(x.alias)); });
  return set;
}
function aliasCheck(v) {
  const a = String(v || '').trim();
  if (a.length < ALIAS.min) return { ok: false, msg: `At least ${ALIAS.min} characters.` };
  if (a.length > ALIAS.max) return { ok: false, msg: `At most ${ALIAS.max} characters.` };
  if (/@/.test(a) || /[a-z0-9._%+-]+(at|\.)(gmail|yahoo|outlook|hotmail)/i.test(a)) return { ok: false, msg: 'Don\'t use an email address.' };
  if (/(https?|www\.|\.(com|ng|org|net|io|co)\b)/i.test(a)) return { ok: false, msg: 'Don\'t use a link.' };
  if (/\d{7,}/.test(a.replace(/[._]/g, ''))) return { ok: false, msg: 'Don\'t use a phone number.' };
  if (!/^[A-Za-z0-9_.]+$/.test(a)) return { ok: false, msg: 'Letters, numbers, underscore and dot only.' };
  if (/^[._]|[._]$/.test(a)) return { ok: false, msg: 'Start and end with a letter or number.' };
  const low = a.toLowerCase(), words = low.split(/[._0-9]+/);
  if (ALIAS.reserved.some(w => low.includes(w)) || ALIAS.reservedWord.some(w => words.includes(w))) return { ok: false, msg: 'That name is reserved.' };
  if (ALIAS.profanity.some(w => low.includes(w)) || ALIAS.profanityWord.some(w => words.includes(w))) return { ok: false, msg: 'Please choose a different name.' };
  const mine = S.me ? [S.me.alias, ...(S.me.history || []).map(h => h.alias)].map(x => x.toLowerCase()) : [];
  if (!mine.includes(low)) {
    if ((S.reservedAliases || []).some(r => r.alias.toLowerCase() === low && r.until > now())) return { ok: false, msg: 'Taken. It was used recently and is reserved.' };
    if (knownAliases().has(low)) return { ok: false, msg: 'Taken. Try another or roll the dice.' };
  }
  if (S.me && low === S.me.alias.toLowerCase()) return { ok: true, same: true, msg: 'That\'s your current pseudonym.' };
  return { ok: true, msg: 'Available' };
}
const aliasMsgHTML = r => `<span class="alias-msg ${r.ok ? 'ok' : 'bad'}">${r.ok ? I.checkCircle : I.alert}${esc(r.msg)}</span>`;
let aliasT;
INPUTS['alias-in'] = el => { clearTimeout(aliasT); aliasT = setTimeout(() => { const r = aliasCheck(el.value), box = $(el.dataset.msg);
  if (box) box.innerHTML = el.value.trim() ? aliasMsgHTML(r) : ''; const big = $(el.dataset.big), av = $(el.dataset.av);
  if (r.ok && big) { big.textContent = el.value.trim(); if (av) av.innerHTML = avatar(el.value.trim(), 'lg'); } }, 180); };
const aliasChangesUsed = () => S.me?.aliasCooldownUntil && S.me.aliasCooldownUntil <= now() ? 0 : Math.min(ALIAS.changeLimit, S.me?.aliasChangeCount || 0);
const nextAliasChange = () => S.me?.aliasCooldownUntil > now() ? S.me.aliasCooldownUntil : 0;
function aliasHistoryHTML(list) {
  if (!list || !list.length) return '';
  return `<div class="prev-names"><div class="mini-label">Previously known as</div>${list.slice().reverse().map(h => `<div class="pn"><b>${esc(h.alias)}</b><span class="faint">${new Date(h.from).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })} – ${new Date(h.to).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span></div>`).join('')}</div>`;
}
const aliasChipsHTML = (inputSel, session) => { const L = aliasIdeas(4, session);
  return L.length ? `<div class="alias-ideas" data-in="${inputSel}"><div class="mini-label">Ideas made for you</div><div class="row" style="justify-content:center;gap:6px">${L.map(n => `<button type="button" class="chip" data-action="alias-pick" data-name="${esc(n)}" data-in="${inputSel}">${esc(n)}</button>`).join('')}<button type="button" class="link-btn" data-action="alias-more" data-in="${inputSel}">More ideas</button></div></div>` : ''; };
let profileAliasSession = null;
function changeAliasModal() {
  const next = nextAliasChange(), locked = next > now(), remaining = Math.max(0, ALIAS.changeLimit - aliasChangesUsed());
  modal(`<form class="modal narrow" data-form="alias-change" role="dialog" aria-modal="true" aria-labelledby="alT"><div class="m-head"><h3 id="alT">Change pseudonym</h3>${xBtn}</div>
    <div class="m-body" style="text-align:center"><div style="display:flex;justify-content:center" id="alAv">${avatar(S.me.alias, 'lg')}</div><div class="alias-big" id="alBig">${esc(S.me.alias)}</div>
      ${locked ? `<div class="callout c-gold" style="text-align:left;margin-top:12px">${I.clock}<div class="grow">You can change it again on <b>${new Date(next).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</b>. You've used all ${ALIAS.changeLimit} changes. Another ${ALIAS.changeLimit} become available after the ${ALIAS.changeDays}-day cooldown.</div></div>`
      : `<p class="help" aria-live="polite">${remaining} of ${ALIAS.changeLimit} pseudonym changes remaining.</p><button type="button" class="btn btn-ghost dice-btn" data-action="alias-roll" style="margin:6px 0 12px">${diceHTML(20)}<span>Suggest one</span></button>
        ${aliasChipsHTML('#alIn', profileAliasSession || (profileAliasSession = newAliasSession()))}
        <label class="lbl" for="alIn" style="text-align:left">Or type your own</label>
        <input id="alIn" name="alias" class="field" maxlength="${ALIAS.max}" autocomplete="off" spellcheck="false" placeholder="e.g. NightOwl_Ade" data-input="alias-in" data-msg="#alMsg" data-big="#alBig" data-av="#alAv">
        <div id="alMsg" class="alias-msgbox" aria-live="polite"></div>
        <p class="help" style="text-align:left">3–24 letters, numbers, underscore or dot. You get ${ALIAS.changeLimit} changes, followed by a ${ALIAS.changeDays}-day cooldown after the third. Your old name stays visible on your profile and is reserved for ${ALIAS.reserveDays} days.</p>`}
      ${aliasHistoryHTML(S.me.history)}</div>
    <div class="m-foot" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" data-action="close">${locked ? 'Close' : 'Cancel'}</button>${locked ? '' : `<button type="submit" class="btn btn-primary">Save</button>`}</div></form>`);
}
FORMS['alias-change'] = f => {
  const v = f.alias.value.trim(), r = aliasCheck(v);
  if (!r.ok || r.same) { $('#alMsg').innerHTML = aliasMsgHTML(r.same ? { ok: false, msg: 'Choose a new name.' } : r); f.alias.focus(); return; }
  if (nextAliasChange() > now()) { changeAliasModal(); return; }
  const old = S.me.alias; api.setAlias(v); closeModal(); toast(`${old} is now ${v}`, 'sparkle'); render();
};
Object.assign(ACTIONS, {
  'alias-pick': a => { const inp = $(a.dataset.in); if (!inp) return; inp.value = a.dataset.name; INPUTS['alias-in'](inp); inp.focus(); },
  'alias-more': a => { const box = a.closest('.alias-ideas'); if (!box) return; const t = document.createElement('div'); t.innerHTML = aliasChipsHTML(a.dataset.in, profileAliasSession || (profileAliasSession = newAliasSession())); if (t.firstElementChild) box.replaceWith(t.firstElementChild); },
  'alias-open': () => changeAliasModal(),
  'alias-roll': a => {
    const session = profileAliasSession || (profileAliasSession = newAliasSession());
    rollAliasUI(a, '#alBig', '#alAv', f => { const v = aliasCheck(f).ok ? f : genAlias(session), inp = $('#alIn'); if (inp) { inp.value = v; INPUTS['alias-in'](inp); } }, session); }
});

/* pseudonym history + reservation lives on the data layer */
const _setAlias = api.setAlias;
api.setAlias = alias => {
  const old = S.me.alias, h = S.me.history || (S.me.history = []);
  h.push({ alias: old, from: S.me.aliasSince || S.me.joined, to: now() });
  S.reservedAliases.push({ alias: old, until: now() + ALIAS.reserveDays * D });
  const used = aliasChangesUsed();
  S.me.aliasChangeCount = used + 1;
  S.me.aliasCooldownUntil = S.me.aliasChangeCount >= ALIAS.changeLimit ? now() + ALIAS.changeDays * D : 0;
  S.me.aliasSince = now(); S.me.aliasChangedAt = now();
  S.aliasHistory[alias] = h.slice();
  return _setAlias(alias);
};
const _createProfile = api.createProfile;
api.createProfile = alias => { _createProfile(alias); S.me.history = []; S.me.aliasSince = now(); S.me.aliasChangeCount = 0; S.me.aliasCooldownUntil = 0; persist(); };
