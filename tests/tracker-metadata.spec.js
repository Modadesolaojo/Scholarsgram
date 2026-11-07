const {test,expect}=require('@playwright/test');
const old=require('./fixtures/tracker-v6.json');
const {serve}=require('./serve.cjs');
const HOST='https://scholarsgram.vercel.app';
async function guest(page){await page.goto(HOST);await page.locator('#splash').waitFor({state:'detached'});await page.evaluate(()=>{clearTimeout(saveT);S=freshState();S.started=true;S.consent={data:LEGAL_VERSION,at:now()-1000};nav('#/tracker');});}
async function make(page,category='scholarship',extra={}){return page.evaluate(({category,extra})=>{const a=trApi.save({title:'My '+category,org:'My organisation',category,status:'planning',priority:2,deadline:null,notes:'',...extra});generatePipeline(a);persist(true);render();return a.id;},{category,extra});}
async function exportText(page,kind){return page.evaluate(async kind=>{
 let payload;const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;
 URL.createObjectURL=function(blob){payload=blob;return create.call(URL,blob);};
 HTMLAnchorElement.prototype.click=function(){if(!this.download)return click.call(this);};
 try{if(kind==='backup')backupJSON();else exportCSV();}finally{URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;}
 return payload.text();
},kind);}
async function undo(page){await page.locator('.toast').last().getByRole('button',{name:'Undo',exact:true}).click();}
test.beforeEach(async({context})=>serve(context));
for(const width of [1320,390])test.describe(width+'px metadata controls',()=>{
 test.use({viewport:{width,height:900},reducedMotion:'reduce'});
 test('new application controls default from deadline, save/edit attempt and show only permitted metadata',async({page})=>{
  await guest(page);await page.click('.page-head [data-action="tr-add"]');
  const year=await page.evaluate(()=>new Date().getFullYear());
  expect(await page.locator('#afYear option').allTextContents()).toEqual([-2,-1,0,1,2].map(n=>String(year+n)));
  await page.fill('#afTitle','My scholarship');await page.fill('#afDl',(year+1)+'-07-01');await expect(page.locator('#afYear')).toHaveValue(String(year+1));
  await page.selectOption('#afAttempt','2');await page.locator('[data-form="tr-app"] button[type="submit"]').click();
  await expect(page.locator('.app-hero')).toContainText((year+1)+' · 2nd attempt');
  const first=await page.evaluate(()=>S.apps[0]);expect(first.statusHistory).toEqual([{status:'planning',at:first.createdAt}]);
  await page.click('[data-action="tr-edit"]');await page.selectOption('#afAttempt','1');await page.selectOption('#afYear',String(year-1));await page.locator('[data-form="tr-app"] button[type="submit"]').click();
  await expect(page.locator('.app-hero')).not.toContainText('1st attempt');await expect(page.locator('.app-hero')).not.toContainText('2nd attempt');expect(await page.evaluate(()=>S.apps[0].attempt)).toBe(1);
  await page.evaluate(()=>nav('#/tracker'));await expect(page.locator('.tr-row')).toContainText(String(year-1));
  await page.selectOption('[data-k="year"]',String(year-1));await expect(page.locator('.tr-row')).toHaveCount(1);
  await page.evaluate(()=>{S.tr.year=String(new Date().getFullYear()+1);render();});await expect(page.locator('.tr-row')).toHaveCount(0);await expect(page.locator('[data-k="year"]')).toHaveValue(String(year+1));
  await page.click('[data-action="tr-clear"]');await expect(page.locator('[data-k="year"]')).toHaveValue('all');
 });
 test('optional linking form only lists local admissions and does not modify the target admission',async({page})=>{
  await guest(page);const admission=await make(page,'admission');await make(page,'job');const scholarship=await make(page);
  const before=await page.evaluate(id=>JSON.parse(JSON.stringify(appById(id))),admission);
  await page.evaluate(id=>appForm(id),scholarship);expect(await page.locator('#afLinked option').allTextContents()).toEqual(['None','My admission']);
  await page.selectOption('#afLinked',admission);await page.locator('[data-form="tr-app"] button[type="submit"]').click();expect(await page.evaluate(id=>appById(id).linkedId,scholarship)).toBe(admission);
  expect(await page.evaluate(id=>appById(id),admission)).toEqual(before);
  await page.evaluate(id=>appForm(id),admission);await expect(page.locator('#afLinkedField')).toBeHidden();
  await page.selectOption('#afCat','grant');await expect(page.locator('#afLinkedField')).toBeVisible();
 });
});
test('previous release v6 state migrates additively once, with honest single-entry history and document bytes preserved',async({page})=>{
 await guest(page);await page.evaluate(async saved=>{saved.consent={data:LEGAL_VERSION,at:now()-1000};clearTimeout(saveT);localStorage.setItem(STORE,JSON.stringify(saved));await docs.add(new File(['original document bytes'],'my.txt'),'old-app');},structuredClone(old));
 await page.reload();const after=await page.evaluate(()=>JSON.parse(JSON.stringify(S.apps[0])));const original=structuredClone(old.apps[0]);const stripped=structuredClone(after);for(const k of ['cycleYear','attempt','statusHistory','linkedId'])delete stripped[k];for(const t of stripped.pipeline)delete t.key;expect(stripped).toEqual(original);
 expect(after.cycleYear).toBe(2024);expect(after.attempt).toBe(1);expect(after.linkedId).toBeNull();expect(after.statusHistory).toEqual([{status:'submitted',at:200,inferred:true}]);expect(after.pipeline[0].key).toBe('proof_of_admission');expect(Object.hasOwn(after.pipeline[1],'key')).toBe(false);
 expect(await page.evaluate(()=>[S.v,S.trackerVersion])).toEqual([6,1]);expect(await page.evaluate(()=>S.hubSubs)).toEqual(old.hubSubs);expect(await page.evaluate(async()=> (await docs.get((await docs.list())[0].id)).blob.text())).toBe('original document bytes');
 await page.evaluate(()=>persist(true));await page.reload();expect(await page.evaluate(()=>S.apps[0])).toEqual(after);
});
test('history covers direct status, submit shortcut and bulk completion; Undo removes exactly the action entry',async({page})=>{
 await guest(page);const id=await make(page,'general');
 for(const action of ['selector','submit','all','api']){
  await page.evaluate(id=>{const a=appById(id);a.status='planning';a.pipeline=templateTasks('general');a.statusHistory=[{status:'planning',at:a.createdAt}];nav('#/tracker/app/'+id);render();},id);
  const before=await page.evaluate(id=>JSON.parse(JSON.stringify(appById(id).statusHistory)),id);
  if(action==='selector')await page.locator('.app-hero [data-change="tr-status"]').selectOption('interview');
  if(action==='submit'){const tid=await page.evaluate(id=>appById(id).pipeline.find(t=>t.key==='submit').id,id);await page.locator('.task select[data-id="'+tid+'"]').selectOption('complete');}
  if(action==='all'){await page.click('[data-action="pl-menu"]');await page.click('[data-action="pl-all-done"]');}
  if(action==='api')await page.evaluate(id=>{trApi.save({status:'rejected'},id);render();},id);
  const hist=await page.evaluate(id=>appById(id).statusHistory,id);expect(hist).toHaveLength(2);expect(hist[1]).toEqual({status:action==='selector'?'interview':action==='api'?'rejected':'submitted',at:expect.any(Number)});await undo(page);expect(await page.evaluate(id=>appById(id).statusHistory,id)).toEqual(before);
 }
});
test('editing fields or same status never appends; stale Undo cannot remove later genuine history',async({page})=>{
 await guest(page);const id=await make(page,'general');
 await page.evaluate(id=>{trApi.save({notes:'Edited'},id);trApi.setStatus(id,'planning');},id);expect(await page.evaluate(id=>appById(id).statusHistory.length,id)).toBe(1);
 await page.evaluate(id=>{trApi.setStatus(id,'submitted');trApi.setStatus(id,'interview');},id);
 await page.locator('.toast').filter({has:page.getByRole('button',{name:'Undo',exact:true})}).first().getByRole('button',{name:'Undo',exact:true}).click();
 expect(await page.evaluate(id=>appById(id).statusHistory.map(h=>h.status),id)).toEqual(['planning','submitted','interview']);expect(await page.evaluate(id=>appById(id).status,id)).toBe('interview');
});
test('linked admission Offer makes scholarship and grant proof Ready, never Complete; later changes and Undo do not reverse the signal',async({page})=>{
 await guest(page);const admission=await make(page,'admission');const scholarship=await make(page,'scholarship',{linkedId:admission});const grant=await make(page,'grant',{linkedId:admission});
 await page.evaluate(id=>{trApi.setStatus(id,'offer');render();},admission);await expect(page.locator('.toast').last()).toContainText('Ready for 2 linked applications');
 for(const id of [scholarship,grant])expect(await page.evaluate(id=>appById(id).pipeline.find(t=>t.key==='proof_of_admission').status,id)).toBe('ready');
 expect(await page.evaluate(id=>appById(id).statusHistory.map(h=>h.status),admission)).toEqual(['planning','offer']);await undo(page);expect(await page.evaluate(id=>appById(id).statusHistory.map(h=>h.status),admission)).toEqual(['planning']);
 for(const id of [scholarship,grant])expect(await page.evaluate(id=>appById(id).pipeline.find(t=>t.key==='proof_of_admission').status,id)).toBe('ready');
 await page.evaluate(id=>trApi.setStatus(id,'rejected'),admission);for(const id of [scholarship,grant])expect(await page.evaluate(id=>appById(id).pipeline.find(t=>t.key==='proof_of_admission').status,id)).toBe('ready');
});
test('explicit linking to an existing Offer signals Ready; missing proof is added visibly and completed/Not required proof is protected',async({page})=>{
 await guest(page);const admission=await make(page,'admission',{status:'offer'});const scholarship=await make(page);await page.evaluate(id=>{appById(id).pipeline=appById(id).pipeline.filter(t=>t.key!=='proof_of_admission');},scholarship);
 await page.evaluate(({scholarship,admission})=>{trApi.save({linkedId:admission},scholarship);toast('Saved'+UI.trSaveNotice,'check');render();},{scholarship,admission});await expect(page.locator('.toast').last()).toContainText('Ready');expect(await page.evaluate(id=>appById(id).pipeline.find(t=>t.key==='proof_of_admission').status,scholarship)).toBe('ready');
 for(const status of ['complete','not_required']){await page.evaluate(({scholarship,admission,status})=>{appById(scholarship).pipeline.find(t=>t.key==='proof_of_admission').status=status;trApi.setStatus(admission,'planning');trApi.setStatus(admission,'offer');},{scholarship,admission,status});expect(await page.evaluate(id=>appById(id).pipeline.find(t=>t.key==='proof_of_admission').status,scholarship)).toBe(status);}
});
test('single/bulk/import-undo deletion clears dangling local links without reverting proof',async({page})=>{
 await guest(page);for(const mode of ['single','bulk','import']){const admission=await make(page,'admission');const scholarship=await make(page,'scholarship',{linkedId:admission});await page.evaluate(({admission,mode})=>{if(mode==='import'){appById(admission).importBatch='batch';S.importBatches=[{id:'batch'}];UI.imp={result:{batch:'batch'}};ACTIONS['imp-undo']();}else if(mode==='bulk'){UI.sel=new Set([admission]);ACTIONS['sel-del']();}else trApi.remove(admission);},{admission,mode});if(mode==='bulk')await page.click('[data-action="confirm-ok"]');expect(await page.evaluate(id=>appById(id).linkedId,scholarship)).toBeNull();}
});
test('JSON backup/restore carries metadata and forward links; old backups import without replacing genuine current records',async({page})=>{
 await guest(page);const admission=await make(page,'admission');const scholarship=await make(page,'scholarship',{linkedId:admission,cycleYear:2025,attempt:3});
 const bytes=Buffer.from(await exportText(page,'backup'));const backup=JSON.parse(bytes.toString());expect(backup.version).toBe(7);expect(backup.apps.find(a=>a.id===scholarship)).toMatchObject({cycleYear:2025,attempt:3,linkedId:admission,statusHistory:expect.any(Array)});
 await page.evaluate(()=>{S.apps=[];render();});await page.setInputFiles('#restoreFile',{name:'backup.json',mimeType:'application/json',buffer:bytes});await page.click('[data-action="tr-restore-go"][data-mode="replace"]');expect(await page.evaluate(()=>S.apps)).toEqual(backup.apps);
 await page.setInputFiles('#restoreFile',{name:'old.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:6,apps:old.apps}))});await page.click('[data-action="tr-restore-go"][data-mode="merge"]');expect(await page.evaluate(()=>S.apps.length)).toBe(3);expect(await page.evaluate(()=>appById('old-app').statusHistory)).toEqual([{status:'submitted',at:200,inferred:true}]);
});
test('cycle/attempt CSV fields are exported; valid stored attempts 4-10 and out-of-window years survive unrelated edits',async({page})=>{
 await guest(page);const id=await make(page,'general',{cycleYear:2020,attempt:7});await page.evaluate(id=>appForm(id),id);await expect(page.locator('#afYear')).toHaveValue('2020');await expect(page.locator('#afAttempt')).toHaveValue('3');await page.fill('#afNotes','New notes');await page.locator('[data-form="tr-app"] button[type="submit"]').click();expect(await page.evaluate(id=>appById(id).attempt,id)).toBe(7);
 const csv=await exportText(page,'csv');expect(csv).toContain('"Cycle year","Attempt"');expect(csv).toContain('"2020","7"');
});
test('changing metadata does not affect the existing Sankey or call external services; invalid links cannot target other categories',async({page})=>{
 const external=[];page.on('request',r=>{if(new URL(r.url()).origin!==HOST)external.push(r.url());});await guest(page);const id=await make(page,'scholarship');const job=await make(page,'job');
 const result=await page.evaluate(({id,job})=>{const before=sankeySVG(S.apps);trApi.save({cycleYear:2023,attempt:3,linkedId:job},id);return {same:before===sankeySVG(S.apps),linked:appById(id).linkedId};},{id,job});expect(result).toEqual({same:true,linked:null});expect(external).toEqual([]);
});

test('explicit year choice survives deadline edits, third attempt stores 3 and year filtering also works on board cards',async({page})=>{
 await guest(page);await page.evaluate(()=>appForm(null));const year=await page.evaluate(()=>new Date().getFullYear());await page.fill('#afTitle','My third attempt');await page.selectOption('#afYear',String(year-1));await page.fill('#afDl',(year+1)+'-07-01');await expect(page.locator('#afYear')).toHaveValue(String(year-1));await page.selectOption('#afAttempt','3');await page.locator('[data-form="tr-app"] button[type="submit"]').click();expect(await page.evaluate(()=>S.apps[0].attempt)).toBe(3);await page.evaluate(()=>{S.tr.view='board';nav('#/tracker');});await expect(page.locator('.bcard')).toContainText((year-1)+' · 3rd attempt');await page.selectOption('[data-k="year"]',String(year-1));await expect(page.locator('.bcard')).toHaveCount(1);await page.evaluate(()=>{S.tr.year=String(new Date().getFullYear()+1);render();});await expect(page.locator('.bcard')).toHaveCount(0);await expect(page.locator('[data-k="year"]')).toHaveValue(String(year+1));
});

test('unknown legacy update time stays explicitly unknown and replaced records cannot be changed by an older Undo',async({page})=>{
 await guest(page);const id=await make(page,'general');const unknown=await page.evaluate(()=>{const a={status:'awaiting',createdAt:123,category:'general'};trackerAppDefaults(a);return a.statusHistory;});expect(unknown).toEqual([{status:'awaiting',at:null,inferred:true}]);
 await page.evaluate(id=>trApi.setStatus(id,'submitted'),id);const replacement=await page.evaluate(()=>{S.apps=JSON.parse(JSON.stringify(S.apps));return JSON.parse(JSON.stringify(S.apps));});await undo(page);expect(await page.evaluate(()=>S.apps)).toEqual(replacement);
});

test('CSV list imports retain mapped cycle year and attempt while keeping new candidate history honest',async({page})=>{
 await guest(page);await page.evaluate(()=>{importListModal();impLoaded(textToTable('Title,Organisation,Category,Cycle year,Attempt,Deadline\nMy CSV candidate,My organisation,scholarship,2024,3,2025-07-01'),'csv');});
 await expect(page.locator('[data-change="imp-map"]')).toHaveCount(6);await page.click('[data-action="imp-review"]');await page.click('[data-action="imp-go"]');
 expect(await page.evaluate(()=>({year:S.apps[0].cycleYear,attempt:S.apps[0].attempt,history:S.apps[0].statusHistory}))).toEqual({year:2024,attempt:3,history:[{status:'planning',at:expect.any(Number)}]});
});
