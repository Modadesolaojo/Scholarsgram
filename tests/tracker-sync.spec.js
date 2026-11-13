const {test,expect}=require('@playwright/test');
const {trackerServer,mockTracker}=require('./tracker-sync-mock.cjs');
const HOST='https://scholarsgram.vercel.app';
let server;
test.beforeEach(async({context})=>{server=trackerServer();await mockTracker(context,server,{userId:'account-a'});});
async function guestData(page){await page.goto(HOST);await page.locator('#splash').waitFor({state:'detached'});await page.evaluate(()=>{S.started=true;S.consent={data:LEGAL_VERSION,at:now()-1000};nav('#/tracker');});await expect.poll(()=>page.evaluate(()=>trackerCloud.summary()?.label)).toBe('Saved on this device');}
async function add(page,category='admission',fields={}){return page.evaluate(({category,fields})=>{const a=trApi.save({title:'My '+category,org:'My organisation',category,status:'preparing',priority:2,deadline:Date.UTC(2027,1,2),notes:'My notes',url:'https://example.test/apply',cycleYear:2027,attempt:2,...fields});generatePipeline(a);persist(true);render();return a.id;},{category,fields});}
async function merge(page,ids){return page.evaluate(ids=>trackerCloud.merge(ids),ids);}
const writes=()=>server.calls.filter(q=>q.op!=='select');
test('nothing uploads before selection; merge writes applications, tasks/keys and admission links in order',async({page})=>{
 await guestData(page);const admission=await add(page),scholarship=await add(page,'scholarship',{linkedId:admission});await add(page,'job');await page.evaluate(async()=>{await docs.add(new File(['Original bytes'],'local.txt'),S.apps[0].id);UI.skSnapshot=snapshotCopy(S.apps);});expect(writes()).toEqual([]);
 await page.evaluate(()=>openAccount('account'));await page.click('[data-action="acct-merge"]');const checks=page.locator('[data-form="acct-merge"] input');for(let i=0;i<await checks.count();i++)await checks.nth(i).uncheck();await page.locator('input[value="'+admission+'"]').check();await page.locator('input[value="'+scholarship+'"]').check();await page.locator('[data-form="acct-merge"] button[type="submit"]').click();await expect(page.locator('.toast').last()).toContainText('Waiting to sync'); await expect.poll(()=>page.evaluate(()=>trackerCloud.summary().label)).toBe('Synced');
 const data=server.db('account-a');expect(data.apps).toHaveLength(2);const a=data.apps.find(a=>a.local_id===admission),s=data.apps.find(a=>a.local_id===scholarship);expect(s.linked_application_id).toBe(a.id);expect(writes().filter(q=>q.table==='tracker_write_application').map(q=>q.body.p_record.local_id)).toEqual([admission,scholarship]);expect(data.tasks.some(t=>t.task_key==='proof_of_admission')).toBe(true);expect(data.apps.every(a=>a.cycle_year===2027&&a.attempt===2&&Array.isArray(a.status_history))).toBe(true);expect(JSON.stringify(writes())).not.toMatch(/Original bytes|skSnapshot|statusHistory|user_id":/);expect(await page.evaluate(async()=> (await docs.get((await docs.list())[0].id)).blob.text())).toBe('Original bytes');
});
test('omitted admission link is left empty and reported in merge summary',async({page})=>{
 await guestData(page);const a=await add(page),s=await add(page,'scholarship',{linkedId:a});await page.evaluate(()=>openAccount('account'));await page.click('[data-action="acct-merge"]');await page.locator('input[value="'+a+'"]').uncheck();await page.locator('[data-form="acct-merge"] button[type="submit"]').click();await expect(page.locator('.toast').last()).toContainText('link left empty');await expect.poll(()=>page.evaluate(()=>trackerCloud.summary().label)).toBe('Synced');expect(server.db('account-a').apps[0].linked_application_id).toBeNull();
});
test('edit, PR A status/task shortcuts and Undo sync after debounce; new records remain local',async({page})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);await page.evaluate(id=>{trApi.save({notes:'Edited'},id);trApi.setStatus(id,'submitted');render();},id);await expect.poll(()=>server.db('account-a').apps[0].notes).toBe('Edited');expect(server.db('account-a').apps[0].status).toBe('submitted');expect(server.db('account-a').tasks.filter(t=>t.required&&t.phase==='pre').every(t=>t.status==='complete')).toBe(true);await page.locator('.toast').filter({has:page.getByRole('button',{name:'Undo',exact:true})}).last().getByRole('button',{name:'Undo',exact:true}).click();await expect.poll(()=>server.db('account-a').apps[0].status).toBe('preparing');await add(page,'job');expect(server.db('account-a').apps).toHaveLength(1);
});
test('single and bulk deletion require explicit cloud warning; cancellation and direct seam calls do not delete',async({page})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);await page.evaluate(id=>trApi.remove(id),id);expect(await page.evaluate(id=>!!appById(id),id)).toBe(true);expect(server.db('account-a').apps).toHaveLength(1);await page.evaluate(id=>ACTIONS['tr-delete']({dataset:{id}}),id);await expect(page.getByRole('alertdialog')).toContainText('also remove its cloud copy');await page.locator('[data-action="close"]').click();expect(server.db('account-a').apps).toHaveLength(1);await page.evaluate(id=>ACTIONS['tr-delete']({dataset:{id}}),id);await page.click('[data-action="confirm-ok"]');await expect.poll(()=>server.db('account-a').apps.length).toBe(0);
 const next=await add(page);await merge(page,[next]);await page.evaluate(id=>{UI.sel=new Set([id]);ACTIONS['sel-del']();},next);await expect(page.getByRole('alertdialog')).toContainText('also remove their cloud copies');await page.click('[data-action="confirm-ok"]');await expect.poll(()=>server.db('account-a').apps.length).toBe(0);
});
test('partial failure is not synced; local edit survives refresh and retries with backoff',async({page})=>{
 await guestData(page);const id=await add(page);server.failNext(q=>q.table==='tracker_replace_tasks');const result=await merge(page,[id]);expect(result.complete).toBe(false);await expect(page.locator('.page-sub .sync-chip')).toContainText('Sync failed');expect(await page.evaluate(id=>!!appById(id),id)).toBe(true);await page.reload();await expect.poll(()=>server.db('account-a').tasks.length).toBeGreaterThan(0);await expect.poll(()=>page.evaluate(()=>trackerCloud.summary()?.label)).toBe('Synced');
});
test('offline edits remain local and online resumes; sign-out keeps originals, drafts and document bytes',async({page,context})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);await context.setOffline(true);await page.evaluate(id=>{S.hubSubs=[{id:'draft',owner:'guest',status:'draft',fields:{title:'Local draft'}}];trApi.save({notes:'Offline edit'},id);persist(true);},id);await page.evaluate(async id=>docs.add(new File(['Device bytes'],'my.txt'),id),id);await expect(page.locator('.page-sub .sync-chip')).toContainText('Waiting to sync');expect(server.db('account-a').apps[0].notes).toBe('My notes');await context.setOffline(false);await expect.poll(()=>server.db('account-a').apps[0].notes).toBe('Offline edit');await page.evaluate(()=>authSignOut());expect(await page.evaluate(id=>appById(id).notes,id)).toBe('Offline edit');expect(await page.evaluate(()=>S.hubSubs[0].fields.title)).toBe('Local draft');expect(await page.evaluate(async()=> (await docs.get((await docs.list())[0].id)).blob.text())).toBe('Device bytes');
});
test('second browser reads RLS-scoped cloud rows and round-trips years, attempts, history, links and task dates',async({page,browser})=>{
 await guestData(page);const a=await add(page),s=await add(page,'scholarship',{linkedId:a});await page.evaluate(id=>{const a=appById(id);a.pipeline[0].due=Date.UTC(2027,0,1);a.pipeline[0].completedAt=Date.UTC(2026,11,30);a.pipeline[0].status='complete';persist(true);},a);await merge(page,[s,a]);const ctx=await browser.newContext();await mockTracker(ctx,server,{userId:'account-a'});const second=await ctx.newPage();await guestDataExisting(second);const result=await second.evaluate(()=>S.apps.map(a=>({id:a.id,year:a.cycleYear,attempt:a.attempt,history:a.statusHistory,linked:a.linkedId,pipeline:a.pipeline})));expect(result).toHaveLength(2);expect(result.find(x=>x.id===s).linked).toBe(a);expect(result.every(x=>x.year===2027&&x.attempt===2&&x.history.length===1)).toBe(true);expect(result.find(x=>x.id===a).pipeline[0]).toMatchObject({due:Date.UTC(2027,0,1),completedAt:Date.UTC(2026,11,30),status:'complete'});await ctx.close();
});
async function guestDataExisting(page){await page.goto(HOST);await page.locator('#splash').waitFor({state:'detached'});await page.evaluate(()=>{S.started=true;S.consent={data:LEGAL_VERSION,at:now()-1000};nav('#/tracker');});await expect.poll(()=>page.evaluate(()=>trackerCloud.summary()?.label)).toBe('Synced');}
test('account B never sees or uploads A cloud-only cache; same local_id is deduplicated without automatic upload',async({page,browser})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);const ctx=await browser.newContext();await mockTracker(ctx,server,{userId:'account-b'});const other=await ctx.newPage();await guestData(other);expect(await other.evaluate(()=>S.apps)).toEqual([]);await add(other,'job');await merge(other,await other.evaluate(()=>S.apps.map(a=>a.id)));expect(server.db('account-a').apps[0].local_id).toBe(id);expect(server.db('account-b').apps).toHaveLength(1);await ctx.close();
 const fresh=await browser.newContext();await mockTracker(fresh,server,{userId:'account-a'});const again=await fresh.newPage();await again.addInitScript(a=>localStorage.setItem('scholarsgram_v6',JSON.stringify({v:6,apps:[a],tr:{year:'all'}})),await page.evaluate(()=>S.apps[0]));await guestData(again);expect(await again.evaluate(()=>S.apps.length)).toBe(1);await fresh.close();
});
test('validation rejects limits and sample records before any writes, and history upload keeps newest 50 without truncating local history',async({page})=>{
 await guestData(page);const id=await add(page);const errors=await page.evaluate(id=>{const a=appById(id),base=structuredClone(a),bad=[{title:'x'},{title:'x'.repeat(201)},{url:'ftp://example.test'},{notes:'x'.repeat(5001)},{pipeline:Array.from({length:201},(_,i)=>({...base.pipeline[0],id:'t'+i}))},{pipeline:[{...base.pipeline[0],notes:'x'.repeat(2001)}]},{sample:true}];return bad.map(fields=>{try{trackerCloud.validate({...base,...fields});return false;}catch{return true;}});},id);expect(errors.every(Boolean)).toBe(true);expect(writes()).toEqual([]);await page.evaluate(id=>{appById(id).statusHistory=Array.from({length:65},(_,at)=>({status:'preparing',at}));persist(true);},id);await merge(page,[id]);expect(server.db('account-a').apps[0].status_history).toHaveLength(50);expect(server.db('account-a').apps[0].status_history[0].at).toBe(15);expect(await page.evaluate(id=>appById(id).statusHistory.length,id)).toBe(65);
});
test('a revision conflict keeps the local edit pending instead of silently adopting cloud',async({page})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);await page.evaluate(id=>trApi.save({notes:'Older local edit'},id),id);const row=server.db('account-a').apps[0];row.notes='Newer account edit';row.revision++;await page.evaluate(()=>trackerCloud.flush());expect(row.notes).toBe('Newer account edit');expect(await page.evaluate(id=>appById(id).notes,id)).toBe('Older local edit');await expect(page.locator('.page-sub .sync-chip')).toContainText('Sync failed');expect(await page.evaluate(()=>Object.values(S.trackerCloud.accounts)[0].meta[S.apps[0].id].conflictLocal.notes)).toBe('Older local edit');
});
test('unverified sessions do not read or write Tracker tables',async({browser})=>{
 const ctx=await browser.newContext();await mockTracker(ctx,server,{userId:'unverified',unverified:true});const p=await ctx.newPage();await p.goto(HOST);await p.locator('#splash').waitFor({state:'detached'});expect(await p.evaluate(()=>trackerCloud.allowed())).toBe(false);expect(server.calls).toEqual([]);await ctx.close();
});
test('quota rejects the 1001st account application before uploading; exact validation limits are accepted',async({page})=>{
 await guestData(page);const id=await add(page);const result=await page.evaluate(async id=>{const a=appById(id),ac=Object.values(S.trackerCloud.accounts)[0],meta=ac.meta;ac.meta=Object.fromEntries(Array.from({length:1000},(_,i)=>['existing-'+i,{dbId:'existing-'+i}]));let quota=false;try{await trackerCloud.merge([id]);}catch(e){quota=e.message.includes('1000');}ac.meta=Object.fromEntries(Array.from({length:1000},(_,i)=>['pending-'+i,{approved:true}]));let queuedQuota=false;try{await trackerCloud.merge([id]);}catch(e){queuedQuota=e.message.includes('1000');}ac.meta=meta;const valid={...a,title:'x'.repeat(200),notes:'x'.repeat(5000),pipeline:Array.from({length:200},(_,i)=>({...a.pipeline[0],id:'t'+i,notes:'x'.repeat(2000)}))};return {quota,queuedQuota,limits:trackerCloud.validate(valid)};},id);expect(result).toEqual({quota:true,queuedQuota:true,limits:true});expect(writes()).toEqual([]);
});
test('removing requirements syncs their deletion; an unselected sample record is never uploaded',async({page})=>{
 await guestData(page);const id=await add(page),sampleId=await add(page,'job',{sample:true});const refused=await page.evaluate(async id=>{try{await trackerCloud.merge([id]);return false;}catch{return true;}},sampleId);expect(refused).toBe(true);expect(writes()).toEqual([]);await merge(page,[id]);const count=server.db('account-a').tasks.length;await page.evaluate(id=>{appById(id).pipeline.pop();persist(true);},id);await expect.poll(()=>server.db('account-a').tasks.length).toBe(count-1);expect(server.db('account-a').apps.some(a=>a.local_id===sampleId)).toBe(false);
});
test('a partial pipeline write stays pending in another browser until it commits',async({page,browser})=>{
 await guestData(page);const id=await add(page);server.failNext(q=>q.table==='tracker_replace_tasks');await merge(page,[id]);expect(server.db('account-a').apps[0].tracker_write_pending).toBe(true);const ctx=await browser.newContext();await mockTracker(ctx,server,{userId:'account-a'});const other=await ctx.newPage();await other.goto(HOST);await other.locator('#splash').waitFor({state:'detached'});await expect.poll(()=>other.evaluate(()=>trackerCloud.summary()?.label)).toBe('Waiting to sync');await page.evaluate(()=>trackerCloud.flush());await expect.poll(()=>server.db('account-a').apps[0].tracker_write_pending).toBe(false);await expect.poll(()=>other.evaluate(()=>S.apps.length)).toBe(1);await expect.poll(()=>other.evaluate(()=>trackerCloud.summary()?.label)).toBe('Synced');await ctx.close();
});
test('account switch aborts in-flight work and never sends A data with B credentials',async({page})=>{
 await guestData(page);const id=await add(page);let release;server.delayNext(new Promise(resolve=>release=resolve));await page.evaluate(id=>{window.pendingMerge=trackerCloud.merge([id]);},id);await expect.poll(()=>writes().length).toBe(1);await page.evaluate(()=>window.__authSwitch('account-b'));await expect.poll(()=>page.evaluate(()=>AUTH_SERVICE.user?.id)).toBe('account-b');release();await expect.poll(()=>page.evaluate(()=>trackerCloud.summary()?.label)).toBe('Saved on this device');expect(server.calls.filter(q=>q.owner==='account-b'&&q.op!=='select')).toEqual([]);expect(server.db('account-b').apps).toEqual([]);
});
test('cloud-only account caches remain on disk but are hidden after sign-out and switching accounts',async({page,browser})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);const ctx=await browser.newContext();await mockTracker(ctx,server,{userId:'account-a'});const other=await ctx.newPage();await guestDataExisting(other);await other.evaluate(()=>window.__authSwitch('account-b'));await expect.poll(()=>other.evaluate(()=>AUTH_SERVICE.user?.id)).toBe('account-b');await expect.poll(()=>other.evaluate(()=>S.apps.length)).toBe(0);expect(await other.evaluate(()=>Object.values(S.trackerCloud.accounts['account-a'].cache).length)).toBe(1);await other.evaluate(()=>authSignOut());expect(await other.evaluate(()=>S.apps.length)).toBe(0);expect(await other.evaluate(()=>Object.values(S.trackerCloud.accounts['account-a'].cache).length)).toBe(1);await ctx.close();
});
test('sync validation errors show a toast, retain the change, and resume when corrected',async({page})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);await page.evaluate(id=>trApi.save({notes:'x'.repeat(5001)},id),id);await page.evaluate(()=>trackerCloud.flush());await expect(page.locator('.toast').last()).toContainText('5000');expect(server.db('account-a').apps[0].notes).toBe('My notes');expect(await page.evaluate(id=>appById(id).notes.length,id)).toBe(5001);await page.evaluate(id=>trApi.save({notes:'Corrected'},id),id);await expect.poll(()=>server.db('account-a').apps[0].notes).toBe('Corrected');
});
test('omitted local links and full local history survive refresh; confirmed admission deletion clears the link',async({page})=>{
 await guestData(page);const a=await add(page),s=await add(page,'scholarship',{linkedId:a});await page.evaluate(id=>{appById(id).statusHistory=Array.from({length:65},(_,at)=>({status:'preparing',at}));persist(true);},s);await merge(page,[s]);await page.reload();await expect.poll(()=>page.evaluate(()=>trackerCloud.summary()?.label)).toBe('Synced');expect(await page.evaluate(id=>[appById(id).linkedId,appById(id).statusHistory.length],s)).toEqual([a,65]);await merge(page,[a]);await page.evaluate(id=>trApi.remove(id,{cloudConfirmed:true}),a);expect(await page.evaluate(id=>appById(id).linkedId,s)).toBeNull();await expect.poll(()=>server.db('account-a').apps.length).toBe(1);
});
test('import Undo without a batch is a no-op; a merged import Undo explicitly confirms cloud deletion',async({page})=>{
 await guestData(page);const id=await add(page,'general',{importBatch:'owned-batch'});await merge(page,[id]);await page.evaluate(()=>{UI.imp=null;ACTIONS['imp-undo']();});expect(server.db('account-a').apps).toHaveLength(1);expect(await page.evaluate(id=>!!appById(id),id)).toBe(true);await page.evaluate(()=>{UI.imp={result:{batch:'owned-batch'}};ACTIONS['imp-undo']();});await expect(page.getByRole('alertdialog')).toContainText('also remove their cloud copies');await page.click('[data-action="confirm-ok"]');await expect.poll(()=>server.db('account-a').apps.length).toBe(0);
});
test('an intentionally empty account pipeline stays empty on render, refresh and another browser',async({page,browser})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);await page.evaluate(id=>{appById(id).pipeline=[];persist(true);render();},id);await expect.poll(()=>server.db('account-a').tasks.length).toBe(0);expect(await page.evaluate(id=>appById(id).pipeline.length,id)).toBe(0);await page.reload();await expect.poll(()=>page.evaluate(()=>trackerCloud.summary()?.label)).toBe('Synced');expect(await page.evaluate(id=>appById(id).pipeline.length,id)).toBe(0);const ctx=await browser.newContext();await mockTracker(ctx,server,{userId:'account-a'});const other=await ctx.newPage();await guestDataExisting(other);expect(await other.evaluate(()=>S.apps[0].pipeline.length)).toBe(0);await ctx.close();
});
test('edits during an in-flight write use separate application/pipeline snapshots',async({page})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);let release;server.delayNext(new Promise(resolve=>release=resolve));await page.evaluate(id=>{trApi.save({notes:'First write'},id);window.inFlight=trackerCloud.flush();},id);await expect.poll(()=>writes().filter(q=>q.table==='tracker_write_application').length).toBe(2);await page.evaluate(id=>trApi.setStatus(id,'submitted'),id);release();await page.evaluate(()=>window.inFlight);await expect.poll(()=>server.db('account-a').apps[0].status).toBe('submitted');await expect.poll(()=>writes().filter(q=>q.table==='tracker_replace_tasks').length).toBe(3);const batches=writes().filter(q=>q.table==='tracker_replace_tasks').map(q=>q.body.p_tasks.filter(t=>t.required&&t.phase==='pre').every(t=>t.status==='complete'));expect(batches).toEqual([false,false,true]);
});
test('JSONB key reordering cannot discard older local history when a newer cloud edit arrives',async({page})=>{
 await guestData(page);const id=await add(page);await page.evaluate(id=>{appById(id).statusHistory=Array.from({length:65},(_,at)=>({status:'preparing',at}));persist(true);},id);await merge(page,[id]);const row=server.db('account-a').apps[0];row.notes='Remote note';row.revision++;row.status_history=row.status_history.map(h=>({at:h.at,status:h.status,...(h.inferred?{inferred:true}:{})}));await page.reload();await expect.poll(()=>page.evaluate(()=>trackerCloud.summary()?.label)).toBe('Synced');expect(await page.evaluate(id=>[appById(id).notes,appById(id).statusHistory.length,appById(id).statusHistory[0].at],id)).toEqual(['Remote note',65,0]);
});


test('a future device clock cannot lock out a correct device or set the server revision',async({page,browser})=>{
 await guestData(page);await page.clock.setFixedTime(new Date('2099-01-01T00:00:00Z'));const id=await add(page);await merge(page,[id]);
 const row=server.db('account-a').apps[0];expect(row.revision).toBe(2);expect(Date.parse(row.updated_at)).toBeLessThan(Date.UTC(2099,0,1));
 const sent=writes().find(q=>q.table==='tracker_write_application').body.p_record;expect(sent).not.toHaveProperty('revision');expect(sent).not.toHaveProperty('updated_at');
 const ctx=await browser.newContext();await mockTracker(ctx,server,{userId:'account-a'});const other=await ctx.newPage();await guestDataExisting(other);
 await other.evaluate(id=>trApi.save({notes:'Correct clock edit'},id),id);await other.evaluate(()=>trackerCloud.flush());
 expect(row.notes).toBe('Correct clock edit');expect(row.revision).toBe(4);await expect.poll(()=>other.evaluate(()=>trackerCloud.summary()?.label)).toBe('Synced');await ctx.close();
});

test('old application, task and deletion retries raise conflicts and change no cloud data',async({page})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);
 const oldApp=structuredClone(writes().find(q=>q.table==='tracker_write_application')),oldTasks=structuredClone(writes().find(q=>q.table==='tracker_replace_tasks'));
 const oldRevision=server.db('account-a').apps[0].revision;
 await page.evaluate(id=>trApi.save({notes:'Latest edit'},id),id);await page.evaluate(()=>trackerCloud.flush());
 const before=structuredClone(server.db('account-a'));
 for(const q of [oldApp,oldTasks,{owner:'account-a',op:'rpc',table:'tracker_delete_application',body:{p_application_id:before.apps[0].id,p_expected_revision:oldRevision}}]){
  expect((await server.api(q)).error?.code).toBe('PT409');expect(server.db('account-a')).toEqual(before);
 }
});

test('two devices at the same revision cannot overwrite each other; conflict stays pending across refresh',async({page,browser})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);const ctx=await browser.newContext();await mockTracker(ctx,server,{userId:'account-a'});const other=await ctx.newPage();await guestDataExisting(other);
 let release;server.delayNext(new Promise(resolve=>release=resolve));
 await page.evaluate(id=>{trApi.save({notes:'Device A local edit'},id);window.pendingWrite=trackerCloud.flush();},id);
 await expect.poll(()=>writes().filter(q=>q.table==='tracker_write_application').length).toBe(2);
 await other.evaluate(id=>trApi.save({notes:'Device B accepted edit'},id),id);await other.evaluate(()=>trackerCloud.flush());release();await page.evaluate(()=>window.pendingWrite);
 expect(server.db('account-a').apps[0].notes).toBe('Device B accepted edit');expect(await page.evaluate(id=>appById(id).notes,id)).toBe('Device A local edit');
 await expect(page.locator('.page-sub .sync-chip')).toContainText('Sync failed');await expect(page.locator('.toast').last()).toContainText('Account copy changed');
 const count=writes().length;await page.evaluate(()=>trackerCloud.flush());expect(writes()).toHaveLength(count);
 await page.reload();await expect.poll(()=>page.evaluate(()=>trackerCloud.summary()?.label)).toBe('Sync failed');expect(await page.evaluate(id=>appById(id).notes,id)).toBe('Device A local edit');await ctx.close();
});

test('owner can explicitly use the cloud copy or re-merge the kept local edit after a conflict',async({page})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);const row=server.db('account-a').apps[0];
 await page.evaluate(id=>trApi.save({notes:'Kept local edit'},id),id);row.notes='Cloud edit';row.revision++;await page.evaluate(()=>trackerCloud.flush());
 await page.getByRole('button',{name:'Review',exact:true}).click();await expect(page.getByRole('alertdialog')).toContainText('Use the account copy?');await page.click('[data-action="close"]');expect(await page.evaluate(id=>appById(id).notes,id)).toBe('Kept local edit');
 await page.evaluate(id=>trackerCloud.reviewConflict(id),id);await page.click('[data-action="confirm-ok"]');expect(await page.evaluate(id=>appById(id).notes,id)).toBe('Cloud edit');expect(await page.evaluate(()=>trackerCloud.summary().label)).toBe('Synced');expect(await page.evaluate(id=>S.trackerCloud.accounts['account-a'].meta[id].conflictLocal.notes,id)).toBe('Kept local edit');
 await page.evaluate(id=>trApi.save({notes:'Owner local choice'},id),id);row.notes='Another cloud edit';row.revision++;await page.evaluate(()=>trackerCloud.flush());await merge(page,[id]);expect(row.notes).toBe('Owner local choice');expect(await page.evaluate(()=>trackerCloud.summary().label)).toBe('Synced');
});

test('pipeline defaults fill missing or null optional fields, preserve explicit false, and ignore task clocks',async({page})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);const row=server.db('account-a').apps[0];server.db('account-a').tasks[0].updated_at='2099-01-01T00:00:00.123456Z';
 const q={owner:'account-a',op:'rpc',table:'tracker_replace_tasks',body:{p_application_id:row.id,p_expected_revision:row.revision,p_tasks:[{local_id:'minimal',title:'Minimal requirement'},{local_id:'nullable',title:'Nullable requirement',group_name:null,status:null,effort:null,importance:null,external:null,generated:null,required:false,phase:null,position:null}]}};
 const result=await server.api(q);expect(result.error).toBeNull();expect(result.data.revision).toBe(3);
 expect(server.db('account-a').tasks[0]).toMatchObject({group_name:'Other',status:'not_started',effort:'M',importance:'medium',external:false,generated:false,required:true,phase:'pre',position:0});expect(server.db('account-a').tasks[1].required).toBe(false);
 expect(server.db('account-a').tasks.every(t=>Date.parse(t.updated_at)<Date.UTC(2099,0,1))).toBe(true);
 expect((await server.api(q)).error?.code).toBe('PT409');
});


test('a local pipeline with missing optional fields uploads defaults without changing guest shapes',async({page})=>{
 await guestData(page);const id=await add(page);await page.evaluate(id=>{appById(id).pipeline=[{id:'minimal',title:'Minimal task'}];persist(true);},id);expect((await merge(page,[id])).complete).toBe(true);
 expect(server.db('account-a').tasks[0]).toMatchObject({group_name:'Other',status:'not_started',effort:'M',importance:'medium',external:false,generated:false,required:true,phase:'pre',position:0});
 expect(await page.evaluate(id=>appById(id).pipeline[0],id)).toEqual({id:'minimal',title:'Minimal task'});
});

test('a conflicting create can discover its own cloud row by local_id and re-merge explicitly',async({page})=>{
 await guestData(page);const id=await add(page);
 await server.api({owner:'account-a',op:'rpc',table:'tracker_write_application',body:{p_expected_revision:0,p_record:{local_id:id,title:'Other device created',category:'admission',status:'preparing',priority:2,cycle_year:2027,attempt:2,status_history:[]}}});
 const row=server.db('account-a').apps[0];row.tracker_write_pending=false;
 expect((await merge(page,[id])).complete).toBe(false);expect(await page.evaluate(()=>trackerCloud.summary().label)).toBe('Sync failed');
 expect((await merge(page,[id])).complete).toBe(true);expect(row.title).toBe('My admission');
});

test('a stale confirmed cloud deletion is a visible conflict; choosing cloud restores the local copy',async({page})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);await page.evaluate(id=>trApi.remove(id,{cloudConfirmed:true}),id);
 const row=server.db('account-a').apps[0];row.notes='Remote edit before deletion';row.revision++;await page.evaluate(()=>trackerCloud.flush());
 expect(server.db('account-a').apps).toHaveLength(1);expect(await page.evaluate(()=>trackerCloud.summary().label)).toBe('Sync failed');
 await page.evaluate(id=>trackerCloud.reviewConflict(id),id);await page.click('[data-action="confirm-ok"]');expect(await page.evaluate(id=>appById(id).notes,id)).toBe('Remote edit before deletion');expect(await page.evaluate(()=>trackerCloud.summary().label)).toBe('Synced');
});


test('re-merging a conflicted record requires the existing-style local-choice confirmation',async({page})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);await page.evaluate(id=>trApi.save({notes:'Explicit local choice'},id),id);const row=server.db('account-a').apps[0];row.notes='Other device';row.revision++;await page.evaluate(()=>trackerCloud.flush());
 await page.evaluate(()=>openAccount('account'));await page.click('[data-action="acct-merge"]');await page.locator('[data-form="acct-merge"] button[type="submit"]').click();
 await expect(page.getByRole('alertdialog')).toContainText('Keep your local changes?');expect(row.notes).toBe('Other device');await page.click('[data-action="close"]');expect(row.notes).toBe('Other device');
 await page.evaluate(()=>openAccount('account'));await page.click('[data-action="acct-merge"]');await page.locator('[data-form="acct-merge"] button[type="submit"]').click();await page.click('[data-action="confirm-ok"]');
 await expect.poll(()=>row.notes).toBe('Explicit local choice');await expect.poll(()=>page.evaluate(()=>trackerCloud.summary().label)).toBe('Synced');await expect(page.locator('.toast').last()).toContainText('Waiting to sync');
});


test('explicitly re-merging after a remote deletion creates a fresh cloud copy without losing the local edit',async({page})=>{
 await guestData(page);const id=await add(page);await merge(page,[id]);const row=server.db('account-a').apps[0];
 await server.api({owner:'account-a',op:'rpc',table:'tracker_delete_application',body:{p_application_id:row.id,p_expected_revision:row.revision}});
 await page.evaluate(id=>trApi.save({notes:'Retained after remote deletion'},id),id);await page.evaluate(()=>trackerCloud.flush());
 expect(await page.evaluate(()=>trackerCloud.summary().label)).toBe('Sync failed');expect((await merge(page,[id])).complete).toBe(true);
 expect(server.db('account-a').apps[0]).toMatchObject({local_id:id,notes:'Retained after remote deletion',revision:2});expect(server.db('account-a').apps[0].id).not.toBe(row.id);
});

test('Tracker offers review and only syncs selected records and explicitly opted-in new applications', async ({page,browser}) => {
  await guestData(page);
  const selected = await add(page, 'admission');
  const kept = await add(page, 'job');
  await expect(page.getByRole('region', {name:'Tracker account sync'})).toBeVisible();
  expect(writes()).toEqual([]);
  await page.getByRole('button', {name:'Review and sync'}).click();
  await page.locator('input[value="'+kept+'"]').uncheck();
  await page.locator('input[name="syncNew"]').check();
  await page.getByRole('button', {name:'Merge selected'}).click();
  await expect.poll(()=>server.db('account-a').apps.map(a=>a.local_id)).toEqual([selected]);
  await expect.poll(()=>page.evaluate(()=>trackerCloud.summary().label)).toBe('Synced');
  await page.getByRole('button', {name:'Add application', exact:true}).first().click();
  await page.locator('#afTitle').fill('New account application');
  await page.locator('[data-form="tr-app"] button[type="submit"]').click();
  await expect.poll(()=>server.db('account-a').apps.filter(a=>!a.tracker_write_pending).length).toBe(2);
  expect(await page.evaluate(id=>!!appById(id),kept)).toBe(true);
  for (const [owner, titles] of [['account-a',['My admission','New account application']],['account-b',[]]]) {
    const context = await browser.newContext();
    try {
      await mockTracker(context,server,{userId:owner});
      const other = await context.newPage();
      await other.goto(HOST);
      await expect.poll(()=>other.evaluate(()=>trackerCloud.summary().clean)).toBe(true);
      expect(await other.evaluate(()=>S.apps.map(a=>a.title).sort())).toEqual(titles);
    } finally { await context.close(); }
  }
});

test('a device copy edited under another account waits for explicit conflict resolution', async ({page}) => {
  await guestData(page);
  const id = await add(page);
  await merge(page,[id]);
  await page.evaluate(()=>window.__authSwitch('account-b'));
  await expect.poll(()=>page.evaluate(()=>AUTH_SERVICE.user?.id)).toBe('account-b');
  await page.evaluate(id=>trApi.save({notes:'Edited outside account A'},id),id);
  const count = writes().length;
  await page.evaluate(()=>window.__authSwitch('account-a'));
  await expect.poll(()=>page.evaluate(()=>trackerCloud.summary().label)).toBe('Sync failed');
  await page.evaluate(()=>trackerCloud.flush());
  expect(writes()).toHaveLength(count);
  expect(server.db('account-a').apps[0].notes).toBe('My notes');
  expect(server.db('account-b').apps).toHaveLength(0);
  expect(await page.evaluate(id=>appById(id).notes,id)).toBe('Edited outside account A');
});

test('deleting an unacknowledged create retains a reviewable conflict if a cloud row exists', async ({page}) => {
  await guestData(page);
  const id = await add(page);
  server.failNext(q=>q.table==='tracker_write_application');
  expect((await merge(page,[id])).complete).toBe(false);
  const request = writes().find(q=>q.table==='tracker_write_application');
  expect((await server.api(request)).error).toBeNull();
  await page.evaluate(id=>trApi.remove(id,{cloudConfirmed:true}),id);
  await page.reload();
  await expect.poll(()=>page.evaluate(id=>!!S.trackerCloud.accounts['account-a'].meta[id].conflict,id)).toBe(true);
  expect(server.db('account-a').apps).toHaveLength(1);
  expect(writes().some(q=>q.table==='tracker_delete_application')).toBe(false);
  expect(await page.evaluate(id=>S.trackerCloud.accounts['account-a'].meta[id].conflictLocal.title,id)).toBe('My admission');
  await page.evaluate(id=>trackerCloud.reviewConflict(id),id);
  await page.getByRole('button',{name:'Remove account copy',exact:true}).click();
  await expect.poll(()=>server.db('account-a').apps.length).toBe(0);
});

test('header reports an active upload until the backend confirms it', async ({page}) => {
  await guestData(page);
  const id = await add(page);
  let release;
  server.delayNext(new Promise(resolve => { release = resolve; }));
  try {
    await page.evaluate(id => { trackerCloud.merge([id]); }, id);
    await expect(page.locator('[data-tracker-sync-status]')).toHaveText('Syncing');
    expect(server.db('account-a').apps).toHaveLength(0);
  } finally { release(); }
  await expect(page.locator('[data-tracker-sync-status]')).toHaveText('Synced');
  await expect(page.locator('[data-action="tr-sync-review"]')).toBeHidden();
});
