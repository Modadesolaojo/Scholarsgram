/* Stage 2: opt-in account copies. Documents and Sankey snapshots never enter this seam. */
const trackerCloud = (() => {
  const appColumns = 'id,local_id,title,org,category,status,priority,deadline,location,url,notes,hub_item_id,cohort_id,import_batch,created_at,updated_at,cycle_year,attempt,status_history,linked_application_id,tracker_write_pending,revision';
  const taskColumns = 'id,application_id,local_id,title,group_name,status,due,effort,importance,notes,external,dep_type,url,generated,required,phase,completed_at,position,created_at,updated_at,task_key';
  let locals = null, owner = null, offlineOwner = false, epoch = 0, controller = new AbortController(), timer, working = false, quiet = false, ready = false, failed = false, retries = 0;
  const allowed = () => !CONFIG.demo && authAvailable() && authVerified() && !!AUTH_SERVICE.user.email_confirmed_at;
  const state = () => S.trackerCloud || (S.trackerCloud = { version: 1, accounts: {} });
  const account = () => owner ? state().accounts[owner] : null;
  const length = v => Array.from(String(v ?? '')).length;
  const stamp = v => v == null ? null : new Date(v).toISOString();
  const millis = v => v == null ? null : Date.parse(v);
  const clone = x => JSON.parse(JSON.stringify(x));
  const sample = a => !!(a.demo || a.sample || a.isDemo || a.isSample || ['demo','sample'].includes(a.source));
  const uuid = v => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v || '') ? v : null;
  const validDate = v => v == null || Number.isFinite(v) && Number.isFinite(new Date(v).getTime());
  function validate(a) {
    const fail = message => { const error = new Error(message); error.validation = true; throw error; };
    if (sample(a) || CONFIG.demo) fail('Sample and demo records cannot be uploaded.');
    if (length(a.title?.trim()) < 2 || length(a.title?.trim()) > 200) fail('Application titles must contain 2–200 characters.');
    if (!a.id || length(a.id) > 64 || !CATS[a.category] || !ST[a.status] || ![1,2,3].includes(a.priority)) fail('This application has invalid fields.');
    if (length(a.org) > 200 || length(a.location) > 200 || length(a.notes) > 5000) fail('Application notes allow 5000 characters; organisation and location allow 200.');
    const urlOK = v => !v || length(v) <= 2000 && /^https?:\/\//i.test(v);
    if (!urlOK(a.url)) fail('Application links must start with http:// or https:// and contain at most 2000 characters.');
    if (!validDate(a.deadline) || !validDate(a.createdAt) || !validDate(a.updatedAt)) fail('This application has an invalid date.');
    if (!Number.isInteger(trackerYear(a)) || trackerYear(a) < 2000 || trackerYear(a) > 2100 || !Number.isInteger(a.attempt) || a.attempt < 1 || a.attempt > 10) fail('Cycle year must be 2000–2100 and attempt must be 1–10.');
    if (a.linkedId && (a.linkedId === a.id || !['scholarship','grant'].includes(a.category) || appById(a.linkedId) && appById(a.linkedId).category !== 'admission')) fail('Only a scholarship or grant can link to an admission application.');
    if (!Array.isArray(a.statusHistory) || a.statusHistory.slice(-50).some(h => !h || !ST[h.status] || h.at != null && !Number.isFinite(h.at) || h.inferred != null && typeof h.inferred !== 'boolean')) fail('This application has invalid status history.');
    const tasks = a.pipeline || [];
    if (!Array.isArray(tasks) || tasks.length > 200) fail('An application can have at most 200 requirements.');
    const ids = new Set();
    for (const t of tasks) {
      if (!t.id || length(t.id) > 64 || ids.has(t.id) || length(t.title) < 1 || length(t.title) > 120 || length(t.group || 'Other') > 60 || length(t.key) > 60) fail('A requirement has an invalid ID, title, group or key.');
      ids.add(t.id);
      if (length(t.notes) > 2000) fail('Requirement notes allow at most 2000 characters.');
      if (!urlOK(t.url) || !validDate(t.due) || !validDate(t.completedAt)) fail('A requirement has an invalid link or date.');
      if (!TST[t.status ?? 'not_started'] || !EFFORT[t.effort ?? 'M'] || !IMPORTANCE[t.importance ?? 'medium'] || !['pre','post'].includes(t.phase ?? 'pre') || length(t.depType) > 40) fail('A requirement has invalid fields.');
    }
    return true;
  }
  function appRow(a, at, linked = null) {
    return { local_id: a.id, title: a.title, org: a.org || null, category: a.category, status: a.status, priority: a.priority,
      deadline: stamp(a.deadline), location: a.location || null, url: a.url || null, notes: a.notes || null,
      hub_item_id: uuid(a.hubId), cohort_id: uuid(a.cohortId), import_batch: a.importBatch || null,
      created_at: stamp(a.createdAt) || stamp(at), cycle_year: trackerYear(a), attempt: a.attempt,
      status_history: (a.statusHistory || []).slice(-50).map(h => ({ status: h.status, at: h.at ?? null, ...(typeof h.inferred === 'boolean' ? { inferred: h.inferred } : {}) })),
      linked_application_id: linked, tracker_write_pending: true };
  }
  const taskRows = a => (a.pipeline || []).map((t, position) => ({ local_id: t.id, title: t.title, group_name: t.group || 'Other',
    status: t.status ?? 'not_started', due: stamp(t.due), effort: t.effort ?? 'M', importance: t.importance ?? 'medium', notes: t.notes || null,
    external: !!t.external, dep_type: t.depType || null, url: t.url || null, generated: !!t.generated,
    required: t.required ?? true, phase: t.phase ?? 'pre', completed_at: stamp(t.completedAt), position, task_key: t.key || null }));
  function fingerprint(a) {
    const row = appRow(a, 0); delete row.created_at;
    return JSON.stringify([row, a.linkedId || null, taskRows(a)]);
  }
  function fromRow(row, tasks, ids) {
    return { id: row.local_id || 'cloud-' + row.id, title: row.title, org: row.org || '', category: row.category, status: row.status,
      priority: row.priority, deadline: millis(row.deadline), location: row.location || '', url: row.url || '', notes: row.notes || '',
      hubId: row.hub_item_id, cohortId: row.cohort_id, importBatch: row.import_batch, createdAt: millis(row.created_at), updatedAt: millis(row.updated_at),
      cycleYear: row.cycle_year, attempt: row.attempt, statusHistory: clone(row.status_history || []), linkedId: ids.get(row.linked_application_id) || null,
      pipeline: tasks.filter(t => t.application_id === row.id).sort((a,b) => a.position - b.position).map(t => ({
        id: t.local_id || 'task-' + t.id, title: t.title, group: t.group_name, status: t.status, due: millis(t.due), effort: t.effort,
        importance: t.importance, notes: t.notes || '', external: t.external, depType: t.dep_type || '', url: t.url || '',
        generated: t.generated, required: t.required, phase: t.phase, completedAt: millis(t.completed_at), ...(t.task_key ? { key: t.task_key } : {}) })) };
  }
  function compose() {
    if (!locals) return;
    const ac = account(), ids = new Set(locals.map(a => a.id));
    S.apps = [...locals, ...Object.values(ac?.cache || {}).filter(a => !ids.has(a.id) && !ac.meta[a.id]?.deleted)];
  }
  function localHash(a) {
    try { return fingerprint(a); } catch { return JSON.stringify(a); }
  }
  function mark(a, meta) {
    if (meta.blockedLink && a.linkedId !== meta.blockedLink) meta.blockedLink = null;
    const hash = localHash(a);
    if (hash === meta.pendingHash || (!meta.pending && hash === meta.ackHash)) return;
    meta.pendingHash = hash;
    meta.pending = true; meta.error = null; meta.validationError = null;
  }
  function capture() {
    if (!locals || quiet) return false;
    let queued = false;
    const ac = account(), visible = new Map(S.apps.map(a => [a.id,a]));
    locals = locals.filter(a => visible.has(a.id)).map(a => visible.get(a.id));
    const localIds = new Set(locals.map(a => a.id));
    for (const a of S.apps) {
      const meta = ac?.meta[a.id];
      if (meta && !meta.local) ac.cache[a.id] = a;
      else if (!localIds.has(a.id)) { locals.push(a); localIds.add(a.id); }
      if (meta?.approved && !meta.deleted && !meta.conflict && !sample(a)) {
        mark(a,meta);
        if (meta.pending && meta.local) ac.cache[a.id] = clone(a);
        queued ||= !!meta.pending;
      }
    }
    // Restore/import never silently deletes account copies. Only confirmed tombstones do.
    compose();
    queued ||= Object.values(ac?.meta || {}).some(m => m.deleted);
    if (allowed() && queued) schedule();
    if (queued) paintStatus();
    return queued;
  }
  function storage() {
    return locals ? { apps: locals } : {};
  }
  function paintStatus() {
    const chip = $('[data-tracker-sync-status]');
    if (!chip) return;
    const { label, deviceOnly } = summary();
    if (chip.textContent.trim() !== label) {
      chip.innerHTML = (['Saved on this device', 'Device save failed'].includes(label) ? I.device : I.cloud) + label;
      chip.classList.toggle('on', label === 'Synced');
    }
    const details = $('[data-tracker-sync-details]');
    const message = deviceOnly && label !== 'Saved on this device' ? ' · ' + deviceOnly + ' device only' : '';
    if (details && details.textContent !== message) details.textContent = message;
    const review = $('[data-action="tr-sync-review"]');
    if (review) review.style.display = label === 'Sync failed' && allowed() ? '' : 'none';
  }
  function paint() {
    paintStatus();
    if (!S || !AUTH_SERVICE.ready) return;
    const r = route();
    if (r.p === 'tracker' && !modalOpen() && !document.activeElement?.matches('input,textarea,select')) render();
  }
  function check(serial) { if (serial !== epoch || !allowed() || AUTH_SERVICE.user.id !== owner) throw new Error('Session changed.'); }
  async function request(query, serial) {
    check(serial);
    const child = new AbortController(), abort = () => child.abort();
    controller.signal.addEventListener('abort',abort,{once:true});
    const timeout = setTimeout(abort,15000);
    try {
      const result = await query.abortSignal(child.signal); check(serial);
      if (result.error) { const error = new Error('Account sync could not finish.'); error.conflict = result.error.code === 'PT409'; error.validation = result.error.code === 'PT422'; throw error; }
      return result.data;
    } finally { clearTimeout(timeout); controller.signal.removeEventListener('abort',abort); }
  }
  async function readPages(table, columns, serial) {
    const rows = [];
    for (let start = 0; start < 201000; start += 1000) {
      const part = await request(AUTH_SERVICE.client.from(table).select(columns).order('id').range(start,start+999),serial);
      rows.push(...(part || [])); if (!part || part.length < 1000) return rows;
    }
    throw new Error('Account data could not be loaded.');
  }
  // Rows the server still marks 'write pending' that this device is not finishing itself (an earlier session was cut off
  // between the two write steps). settle() finishes them so 'Waiting to sync' cannot stick forever.
  let orphans = []; const stuck = new Set();
  async function pull(serial = epoch) {
    const ac = account(); if (!ac) return;
    const [rows,tasks] = await Promise.all([readPages('applications',appColumns,serial),readPages('application_tasks',taskColumns,serial)]);
    check(serial);
    const ids = new Map(rows.map(r => [r.id,r.local_id || 'cloud-' + r.id])), found = new Set();
    quiet = true; ac.waiting = false;
    for (const row of rows) {
      const a = fromRow(row,tasks,ids), id = a.id, local = locals.find(x => x.id === id); found.add(id);
      let meta = ac.meta[id];
      if (!meta) meta = ac.meta[id] = { approved: !local, local: !!local };
      meta.dbId = row.id;
      if (!meta.approved && !meta.pending) meta.revision = row.revision;
      meta.unkeyed = !row.local_id;
      if (row.tracker_write_pending) {
        if (meta.pending || meta.transfer || meta.deleted || meta.conflict || meta.validationError) continue; // this device is already handling it
        if (stuck.has(row.id)) continue; // the server refused to finish it; flagged below instead of waiting forever
        if (local && meta.approved) { meta.revision = row.revision; meta.pending = true; meta.pendingHash = null; } // re-send the device copy
        else orphans.push({ id, dbId: row.id, revision: row.revision, tasks: taskRows(a) });
        ac.waiting = true; continue;
      }
      if (meta.conflict) { meta.conflictCloud = a; meta.conflictRevision = row.revision; continue; }
      if (meta.deleted || meta.pending) continue;
      ac.cache[id] = a;
      if (meta.approved) {
        if (local && meta.revision === row.revision && meta.ackHash === fingerprint(local) && meta.cloudHash === fingerprint(a)) { ac.cache[id] = clone(local); continue; }
        if (local) {
          // Keep recorded local history older than the cloud's bounded window when they overlap.
          const first = a.statusHistory[0], index = first && local.statusHistory?.findIndex(h => h.status === first.status && (h.at ?? null) === (first.at ?? null) && !!h.inferred === !!first.inferred);
          if (index > 0) a.statusHistory = [...local.statusHistory.slice(0,index),...a.statusHistory];
          Object.assign(local,a);
        }
        meta.revision = row.revision; meta.ackHash = fingerprint(local || a); meta.cloudHash = fingerprint(a); meta.pendingHash = null; meta.error = null;
      }
    }
    for (const [id,meta] of Object.entries(ac.meta)) if (!found.has(id) && meta.dbId && !meta.pending && !meta.deleted) {
      // Remote deletion never silently resurrects; preserve the device copy for an explicit re-merge.
      meta.approved = false; meta.dbId = null;
      if (!meta.local) { delete ac.cache[id]; delete ac.meta[id]; }
    }
    ready = true; failed = false; compose(); quiet = false; persist(true); paint();
  }
  function invalidate(nextId = null) {
    if (nextId === owner) return;
    const otherAccount = nextId && S.trackerCloud?.lastOwner && S.trackerCloud.lastOwner !== nextId;
    capture(); ++epoch; controller.abort(); controller = new AbortController(); clearTimeout(timer); working = false; ready = false; failed = false;
    owner = null; offlineOwner = false; if (locals) S.apps = locals;
    if (otherAccount) { delete S.trackerCloud.lastOwner; persist(true); }
  }
  function protectLocalChanges() {
    const ac = account();
    if (!ac) return;
    for (const a of locals) {
      const meta = ac.meta[a.id];
      const expected = meta?.pendingHash || meta?.ackHash;
      if (meta?.approved && !meta.deleted && expected && localHash(a) !== expected) {
        // The shared device copy was edited outside this account workspace.
        meta.conflict = true;
        meta.conflictLocal = clone(a);
      }
    }
  }
  function restoreOffline(unreachable = false) {
    const next = S.trackerCloud?.lastOwner;
    if (CONFIG.demo || (!unreachable && navigator.onLine !== false) || !next || !state().accounts[next]) return;
    if (!locals) locals = S.apps;
    owner = next;
    offlineOwner = true;
    protectLocalChanges();
    compose();
    capture();
  }
  function hideAccount() {
    invalidate();
    if (S.trackerCloud) delete S.trackerCloud.lastOwner;
    if (locals) persist(true);
  }
  function sessionChanged() {
    const next = allowed() ? AUTH_SERVICE.user.id : null;
    if (!next && offlineOwner) return;
    if (next === owner && !offlineOwner) return;
    invalidate(next);
    if (!next) { hideAccount(); return; }
    if (!locals) locals = S.apps;
    owner = next;
    offlineOwner = false;
    state().lastOwner = next;
    state().accounts[next] ||= { meta: {}, cache: {} };
    protectLocalChanges();
    compose();
    persist(true);
    const serial = epoch;
    flush(true).then(() => {
      if (serial !== epoch) return;
      for (const [id,meta] of Object.entries(account().meta)) if (meta.conflict) conflictToast(id);
    });
  }
  function enrollNew(a) {
    const ac = account();
    if (!ac || ac.syncNew === false || (!allowed() && !offlineOwner) || sample(a)) return;   // automatic sync is on unless the person switched it off
    // Only the new-application form calls this. Restores and imports require review.
    const meta = ac.meta[a.id] ||= { approved: true, local: true };
    mark(a, meta);
    if (!ac.syncNoticed) { ac.syncNoticed = true; toast('Saved to your account too. You can turn this off in Account.', 'cloud'); }
    persist(true);
  }
  function schedule(delay = 1500) {
    clearTimeout(timer);
    if (!owner || !allowed() || working || navigator.onLine === false) return;
    timer = setTimeout(() => flush(),delay);
  }
  function conflictToast(id) {
    toast('Account copy changed. Your local change is kept. Not synced yet.','alert',()=>reviewConflict(id),'Review');
  }
  async function latestConflict(id, serial = epoch) {
    const ac = account(), meta = ac.meta[id];
    const query=AUTH_SERVICE.client.from('applications').select(appColumns);
    const rows = await request(meta.dbId?query.eq('id',meta.dbId):query.eq('local_id',id),serial);
    meta.dbId=rows[0]?.id || null;
    const tasks = rows.length ? await readPages('application_tasks',taskColumns,serial) : [];
    const ids = new Map(Object.entries(ac.meta).filter(([,m])=>m.dbId).map(([id,m])=>[m.dbId,id]));
    meta.conflictCloud = rows[0] ? fromRow(rows[0],tasks,ids) : null;
    meta.conflictRevision = rows[0]?.revision || 0;
    meta.conflictIncomplete = !!rows[0]?.tracker_write_pending;
    return meta;
  }
  async function reviewConflict(id) {
    const serial=epoch;
    try {
      const meta=await latestConflict(id,serial); check(serial);
      if (meta.deleted && meta.conflictIncomplete) {
        confirmModal({
          title: 'Remove the incomplete account copy?',
          body: 'The application was deleted on this device, but an interrupted upload left a partial copy in the account.',
          ok: 'Remove account copy',
          danger: true
        }, () => {
          if (serial !== epoch || !allowed()) return;
          meta.revision = meta.conflictRevision;
          delete meta.conflict;
          meta.error = null;
          persist(true);
          flush();
        });
        return;
      }
      if(meta.conflictIncomplete) {toast('The account copy is still transferring. Your local change is kept. Not synced yet.','alert');return;}
      confirmModal({title:'Use the account copy?',body:'Your local change will stay in recovery data on this device. Cancel keeps it pending. To keep your local version instead, select it in Review and merge records.',ok:'Use account copy'},()=>{
        if(serial!==epoch||!allowed())return;
        const ac=account(),cloud=meta.conflictCloud;
        meta.conflictLocal=clone(appById(id)||meta.conflictLocal);
        delete meta.deleted;delete meta.conflict;delete meta.transfer;meta.pending=false;meta.error=null;
        if(cloud) {
          const local=locals.find(a=>a.id===id);
          if(local)Object.assign(local,clone(cloud));else if(meta.local)locals.push(clone(cloud));
          ac.cache[id]=clone(cloud);meta.revision=meta.conflictRevision;meta.ackHash=fingerprint(cloud);meta.cloudHash=meta.ackHash;meta.pendingHash=null;
        } else {meta.approved=false;meta.dbId=null;delete ac.cache[id];}
        compose();persist(true);paint();
      });
    } catch {toast('Account copy could not be loaded. Not synced yet.','alert');}
  }
  async function write(a, meta, serial) {
    validate(a);
    const ac = account(), hash = fingerprint(a);
    const target = a.linkedId && a.linkedId !== meta.blockedLink && ac.meta[a.linkedId]?.approved ? ac.meta[a.linkedId].dbId : null;
    // Persist the accepted application revision and exact task snapshot. A failed
    // task request resumes at that revision, never at a newly read/guessed one.
    if (!meta.transfer || meta.transfer.hash !== hash) {
      const payload = appRow(a,now(),target), tasks = taskRows(a);
      const row = await request(AUTH_SERVICE.client.rpc('tracker_write_application',{
        p_record:payload,p_expected_revision:meta.revision || 0,p_application_id:meta.dbId || null
      }),serial);
      if (!row?.id || !Number.isInteger(row.revision)) throw new Error('Invalid account revision.');
      meta.dbId=row.id;meta.revision=row.revision;meta.unkeyed=false;
      meta.transfer={hash,tasks,linkedId:target?a.linkedId:null};
      quiet=true;persist(true);quiet=false;
    }
    if (meta.deleted) return;
    const transfer=meta.transfer;
    const result=await request(AUTH_SERVICE.client.rpc('tracker_replace_tasks',{
      p_application_id:meta.dbId,p_expected_revision:meta.revision,p_tasks:transfer.tasks
    }),serial);
    if(!Number.isInteger(result?.revision))throw new Error('Invalid account revision.');
    meta.revision=result.revision;delete meta.transfer;
    if (fingerprint(a) === transfer.hash) {
      meta.pending = false; meta.ackHash = transfer.hash; meta.pendingHash = null; meta.error = null; delete meta.pendingCopy;
      meta.cloudHash = fingerprint({...a,linkedId:transfer.linkedId});
      a.updatedAt = millis(result.updated_at); ac.cache[a.id] = clone(a);
    } else mark(a,meta);
  }
  async function settle(serial) {
    const list = orphans; orphans = [];
    for (const o of list) {
      try {
        const r = await request(AUTH_SERVICE.client.rpc('tracker_replace_tasks',{p_application_id:o.dbId,p_expected_revision:o.revision,p_tasks:o.tasks}),serial);
        if (!Number.isInteger(r?.revision)) throw new Error('Invalid account revision.');
      } catch (error) { if (error.conflict || error.validation) { stuck.add(o.dbId); continue; } throw error; }
    }
    if (list.length) await pull(serial);
  }
  async function flush(download = false) {
    if (working || !owner || !allowed()) return;
    const serial = epoch, ac = account(); working = true; paintStatus();
    try {
      if (navigator.onLine === false) return;
      if (download || !ready || ac.waiting) await pull(serial);
      await settle(serial);
      for (const [id,meta] of Object.entries(ac.meta)) if (meta.deleted && !meta.conflict) {
        try {
          if (!meta.dbId || !Number.isInteger(meta.revision)) {
            // An interrupted create may have reached the server. Require review if its outcome is unknown.
            const rows = await request(AUTH_SERVICE.client.from('applications').select('id').eq('local_id', id), serial);
            if (rows.length) {
              meta.dbId = rows[0].id;
              meta.conflict = true;
              meta.error = 'Sync failed';
              conflictToast(id);
              continue;
            }
            delete ac.meta[id];
            delete ac.cache[id];
            continue;
          }
          await request(AUTH_SERVICE.client.rpc('tracker_delete_application',{p_application_id:meta.dbId,p_expected_revision:meta.revision}),serial);
          delete ac.meta[id]; delete ac.cache[id];
        } catch(error) {if(!error.conflict)throw error;meta.conflict=true;meta.error='Not synced yet';conflictToast(id);}
      }
      const pending = Object.entries(ac.meta).filter(([,m]) => m.approved && m.pending && !m.deleted && !m.conflict)
        .sort(([a],[b]) => (appById(a)?.category === 'admission' ? -1 : 0) - (appById(b)?.category === 'admission' ? -1 : 0));
      for (const [id,meta] of pending) {
        const a = appById(id); if (a && !meta.validationError) {
          try { await write(a,meta,serial); }
          catch (error) {
            if(error.conflict){meta.conflict=true;meta.conflictLocal=clone(a);meta.pending=true;meta.error='Not synced yet';conflictToast(id);continue;}
            if (!error.validation) throw error; meta.validationError = error.message; meta.error = 'Not synced yet'; toast(error.message,'alert');
          }
        }
      }
      if (ac.waiting) await pull(serial);
      failed = false; retries = 0;
    } catch (error) {
      if (serial !== epoch) return;
      failed = true;
      for (const meta of Object.values(ac.meta)) if (meta.pending || meta.deleted) meta.error = 'Not synced yet';
    } finally {
      if (serial === epoch) {
        working = false; quiet = true; persist(true); quiet = false; paint();
        if (failed || ac.waiting) schedule(Math.min(60000,1500 * 2 ** Math.min(++retries,6)));
        else if (Object.values(ac.meta).some(m => !m.conflict && (m.pending && !m.validationError || m.deleted))) schedule();
      }
    }
  }
  function candidates() { return !allowed() || !owner ? [] : S.apps.filter(a => (!account().meta[a.id]?.approved || account().meta[a.id]?.conflict) && !sample(a)); }
  async function merge(ids, { defer = false, syncNew } = {}) {
    if (!allowed() || !owner) throw new Error('Sign in with a verified email before merging.');
    if (working) throw new Error('Account sync is busy. Please try again.');
    if (!ready && !defer) await pull(epoch);
    const chosen = ids.map(id => appById(id));
    if ((!chosen.length && syncNew !== true && !(syncNew === false && account().syncNew !== false)) || chosen.some(a => !a)) throw new Error('Select at least one record.');
    chosen.forEach(validate);
    const ac = account(), total = new Set([...Object.entries(ac.meta).filter(([,m])=>(m.dbId||m.approved)&&!m.deleted).map(([id])=>id),...chosen.map(a=>a.id)]);
    if (total.size > 1000) throw new Error('An account can have at most 1000 applications.');
    const serial=epoch;
    for(const a of chosen) if(ac.meta[a.id]?.conflict) { const meta=await latestConflict(a.id,serial); meta.revision=meta.conflictRevision; meta.approved=true; delete meta.conflict;delete meta.transfer; }
    let unlinked = 0;
    for (const a of chosen) {
      const meta = ac.meta[a.id] ||= { local: locals.some(x => x.id === a.id) };
      const existing = ac.cache[a.id];
      if (!meta.approved && meta.dbId && existing && fingerprint(a) !== fingerprint(existing)) {
        meta.conflict = true;
        meta.conflictLocal = clone(a);
        meta.error = 'Sync failed';
        conflictToast(a.id);
        continue;
      }
      meta.approved = true; meta.ackHash = null; meta.pendingHash = null;
      meta.blockedLink = a.linkedId && !ids.includes(a.linkedId) ? a.linkedId : null;
      if (meta.blockedLink) ++unlinked;
      mark(a,meta);
    }
    ac.promptDismissed = true;
    if (typeof syncNew === 'boolean') ac.syncNew = syncNew;
    persist(true);
    if (!defer) await flush();
    const complete = ready && !ac.waiting && !failed && chosen.every(a => !ac.meta[a.id]?.pending && !ac.meta[a.id]?.conflict);
    return { complete, count: chosen.length, unlinked, conflicted: chosen.some(a=>ac.meta[a.id]?.conflict) };
  }
  const needsDelete = id => !!account()?.meta[id]?.approved;
  function prepareDelete(id, confirmed) {
    const meta = account()?.meta[id];
    if (!meta?.approved) return true;
    if (!confirmed) { toast('Confirm that deletion will also remove the cloud copy.','alert'); return false; }
    if (meta.dbId || meta.pending) { meta.conflictLocal = clone(appById(id)); meta.deleted = true; meta.pending = false; }
    else { delete account().meta[id]; delete account().cache[id]; }
    return true;
  }
  function summary() {
    const ac = account();
    if (localSaveFailed && !ac) return { label: 'Device save failed', clean: false, deviceOnly: S.apps.length };
    if (!ac) return { label: 'Saved on this device', clean: true, deviceOnly: S.apps.length };
    const records = Object.values(ac.meta);
    const deviceOnly = S.apps.filter(a => !ac.meta[a.id]?.approved).length;
    const waiting = !ready || ac.waiting || records.some(m => m.pending || m.deleted);
    const rejected = records.some(m => m.conflict || m.validationError);
    const label = rejected ? 'Sync failed'
      : working && navigator.onLine !== false ? 'Syncing'
      : navigator.onLine !== false && (failed || records.some(m => m.error)) ? 'Sync failed'
      : waiting || offlineOwner ? 'Waiting to sync'
      : records.some(m => m.approved && m.dbId) ? 'Synced' : 'Saved on this device';
    return { label, clean: label === 'Synced' || label === 'Saved on this device', deviceOnly };
  }
  const showOffer = () => !!account() && !account().promptDismissed && candidates().some(a => !account().meta[a.id]?.approved);
  function dismissOffer() {
    if (!account()) return;
    account().promptDismissed = true;
    persist(true);
    render();
  }
  function linkExists(a,id) {
    return Object.values(S.trackerCloud?.accounts || {}).some(ac=>!ac.meta?.[id]?.deleted && ac.cache?.[a.id]?.linkedId===id && ac.cache?.[id]?.category==='admission');
  }
  window.addEventListener('online',()=>{ if (allowed()) flush(true); paint(); });
  window.addEventListener('offline',paint);
  return { allowed, sessionChanged, invalidate, restoreOffline, hideAccount, enrollNew, showOffer, dismissOffer, capture, storage, paintStatus, flush, merge, candidates, summary, needsDelete, prepareDelete, linkExists,
    offlineWorkspace: () => offlineOwner,
    syncNewEnabled: () => !!account() && account().syncNew !== false,
    onLoad() {
      if (!locals) return;
      locals = S.apps;
      if (offlineOwner && S.trackerCloud?.lastOwner !== owner) {
        quiet = true;
        invalidate();
        quiet = false;
      }
      protectLocalChanges();
      compose();
      capture();
    },
    preserveEmpty:id=>!!account()?.meta[id]?.approved,
    accountCount:()=>Object.values(account()?.meta || {}).filter(m=>m.dbId && !m.deleted).length,
    validate, appRow, taskRows, fromRow, reviewConflict };
})();
if (!CONFIG.demo) {
  AUTH_ACCOUNT_KEYS.add('acct-merge');
  ACTIONS['tr-sync-later'] = trackerCloud.dismissOffer;
  ACTIONS['tr-sync-open'] = () => { if (trackerCloud.allowed()) mergeModal(); };
  ACTIONS['tr-sync-review'] = () => {
    const meta = S.trackerCloud?.accounts[AUTH_SERVICE.user?.id]?.meta || {};
    const conflict = Object.keys(meta).find(id => meta[id].conflict);
    if (conflict) trackerCloud.reviewConflict(conflict);
    else trackerCloud.flush(true);
  };
  ACTIONS['tr-hide-offline'] = () => { trackerCloud.hideAccount(); render(); };
  FORMS['acct-merge'] = async f => {
    if (f.dataset.busy) return; f.dataset.busy='1';
    const button=f.querySelector('button[type="submit"]');if(button)button.disabled=true;
    try {
      const ids=[...f.querySelectorAll('input[name="ids"]:checked')].map(x=>x.value);
      if(ids.some(id=>S.trackerCloud?.accounts[AUTH_SERVICE.user.id]?.meta[id]?.conflict)&&!f.dataset.confirmConflict) {
        confirmModal({title:'Keep your local changes?',body:'This reloads the account revision and tries your selected local versions again. A concurrent change will still stop the write. Your previous local copy remains on this device.',ok:'Keep local changes'},()=>{f.dataset.confirmConflict='1';FORMS['acct-merge'](f);});
        return;
      }
      const result=await trackerCloud.merge(ids, { defer: true, syncNew: !!f.elements.syncNew?.checked });
      if(!f.isConnected&&(!f.dataset.confirmConflict||modalOpen()))return;
      if (!result.count) { closeModal(); if (!localSaveFailed) toast('Sync preference saved', 'check'); render(); }
      else if (result.complete) {closeModal();toast('Merged '+result.count+' record'+(result.count===1?'':'s')+' into your account'+(result.unlinked?' · '+result.unlinked+' linked admission not selected; link left empty':''),'cloud');render();}
      else { closeModal(); if (!localSaveFailed) toast(result.conflicted ? 'Saved on this device. Review the sync conflict.' : 'Saved on this device. Waiting to sync.' + (result.unlinked ? ' Unselected link left empty in the account copy.' : ''), 'cloud'); render(); }
    } catch(error) { toast(error.message,'alert'); }
    finally {delete f.dataset.busy;if(button)button.disabled=false;}
  };
  const trackerImportUndo=ACTIONS['imp-undo'];
  ACTIONS['imp-undo']=()=>{
    const batch=UI.imp?.result?.batch;if(!batch)return;
    const ids=S.apps.filter(a=>a.importBatch===batch).map(a=>a.id);
    if(ids.some(trackerCloud.needsDelete))return confirmModal({title:'Remove imported applications?',body:'This will also remove their cloud copies. Documents stay on this device.',ok:'Delete',danger:true},()=>{ids.forEach(id=>trackerCloud.prepareDelete(id,true));trackerImportUndo();});
    trackerImportUndo();
  };
}
