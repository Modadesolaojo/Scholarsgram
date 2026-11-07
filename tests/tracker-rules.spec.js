const {test,expect}=require('@playwright/test');
const {serve}=require('./serve.cjs');
const HOST='https://scholarsgram.vercel.app';
async function workspace(page,category='scholarship',status='preparing') {
  await page.goto(HOST);
  await page.evaluate(({category,status})=>{
    clearTimeout(saveT);S=freshState();S.started=true;S.guestName='Owner';
    S.consent={data:LEGAL_VERSION,at:Date.now()-1000};
    const a={id:'local-app',title:'My application',org:'My organisation',category,status,priority:2,deadline:null,notes:'Private notes',createdAt:123,updatedAt:456,pipeline:templateTasks(category)};
    trackerAppDefaults(a);S.apps=[a];localStorage.setItem(STORE,JSON.stringify(S));
  },{category,status});
  await page.goto(HOST+'/#/tracker/app/local-app');
  await expect(page.locator('.app-hero h2')).toHaveText('My application');
}
async function selectTask(page,key,status) {
  const id=await page.evaluate(key=>S.apps[0].pipeline.find(t=>t.key===key).id,key);
  await page.locator('.task select[data-id="'+id+'"]').selectOption(status);
}
async function snapshot(page){return page.evaluate(()=>JSON.parse(JSON.stringify(S.apps[0])));}
async function undo(page){await page.getByRole('button',{name:'Undo',exact:true}).click();}
test.beforeEach(async({context})=>serve(context));
for(const width of [1320,390])test.describe(width+'px local rules',()=>{
  test.use({viewport:{width,height:900},reducedMotion:'reduce'});
  test('references complete forward once, Undo is exact, and un-completing never cascades',async({page})=>{
    await workspace(page);const before=await snapshot(page);
    await selectTask(page,'request_references','complete');
    await expect(page.locator('.toast')).toHaveCount(1);
    await expect(page.locator('.toast')).toContainText('Also marked 1 earlier requirements as done');
    expect(await page.evaluate(()=>S.apps[0].pipeline.find(t=>t.key==='choose_referees').status)).toBe('complete');
    await undo(page);expect(await snapshot(page)).toEqual(before);
    await selectTask(page,'request_references','complete');
    const after=await snapshot(page);await selectTask(page,'request_references','not_started');
    expect((await snapshot(page)).pipeline.filter(t=>t.key!=='request_references')).toEqual(after.pipeline.filter(t=>t.key!=='request_references'));
  });
  test('submit completes only eligible pre requirements, sets Submitted and one Undo restores original fields',async({page})=>{
    await workspace(page);
    await page.evaluate(()=>{const a=S.apps[0];a.pipeline.find(t=>t.key==='final_review').status='not_required';a.pipeline[0].status='complete';a.pipeline[0].completedAt=321;render();});
    const before=await snapshot(page);await selectTask(page,'submit','complete');
    await expect(page.locator('.toast')).toHaveCount(1);
    expect(await page.evaluate(()=>S.apps[0].status)).toBe('submitted');
    const after=await snapshot(page);
    for(const t of before.pipeline){const n=after.pipeline.find(x=>x.id===t.id);if(t.key==='submit'||(t.required&&t.phase==='pre'&&!['complete','not_required'].includes(t.status)))expect(n.status).toBe('complete');else expect(n).toEqual(t);}
    await undo(page);expect(await snapshot(page)).toEqual(before);
    await page.reload();expect(await snapshot(page)).toEqual(before);
  });
  test('Mark all as done is immediate, skips Not required and permits individual un-marking',async({page})=>{
    await workspace(page);
    await page.evaluate(()=>{S.apps[0].pipeline[0].status='not_required';render();});const before=await snapshot(page);
    await page.click('[data-action="pl-menu"]');await page.click('[data-action="pl-all-done"]');
    await expect(page.locator('[data-action="confirm-ok"]')).toHaveCount(0);
    await expect(page.locator('.toast')).toHaveCount(1);
    expect((await snapshot(page)).pipeline.every(t=>['complete','not_required'].includes(t.status))).toBe(true);
    expect((await snapshot(page)).status).toBe('submitted');
    await undo(page);expect(await snapshot(page)).toEqual(before);
    await page.click('[data-action="pl-menu"]');await page.click('[data-action="pl-all-done"]');
    await selectTask(page,'request_references','not_started');
    expect((await snapshot(page)).pipeline.find(t=>t.key==='choose_referees').status).toBe('complete');
  });
  test('status select applies rules and Undo restores status and requirements',async({page})=>{
    await workspace(page);const before=await snapshot(page);
    await page.locator('.app-hero [data-change="tr-status"]').selectOption('submitted');
    await expect(page.locator('.toast')).toHaveCount(1);
    expect((await snapshot(page)).pipeline.filter(t=>t.phase==='pre'&&t.required).every(t=>t.status==='complete')).toBe(true);
    await undo(page);expect(await snapshot(page)).toEqual(before);
  });
});
test('all template keys are stable; legacy exact matches infer keys without rewriting saved fields or unmatched custom tasks',async({page})=>{
  await workspace(page);
  const result=await page.evaluate(()=>{
    const templates=Object.keys(TEMPLATES).map(cat=>templateTasks(cat).map(t=>t.key));
    const a=S.apps[0];delete a.pipeline.find(t=>t.key==='submit').key;
    a.pipeline.push({id:'custom',title:'Submit application (personal)',status:'ready',completedAt:null,phase:'pre',required:true,notes:'Keep me',due:123});
    const before=JSON.parse(JSON.stringify(a));generatePipeline(a);const after=JSON.parse(JSON.stringify(a));
    const customHasKey=Object.hasOwn(a.pipeline.find(t=>t.id==='custom'),'key');
    a.pipeline.find(t=>t.key==='submit').title='My renamed final step';generatePipeline(a);
    return {templates,before,after,customHasKey,renamedKey:a.pipeline.find(t=>t.title==='My renamed final step').key};
  });
  expect(result.templates.every(keys=>keys.every(Boolean)&&new Set(keys).size===keys.length)).toBe(true);
  expect(result.customHasKey).toBe(false);expect(result.renamedKey).toBe('submit');
  const expected=structuredClone(result.before);expected.pipeline.find(t=>t.title==='Submit application').key='submit';expect(result.after).toEqual(expected);
});
test('admission recommendations use keys after rename; custom lookalikes never trigger rules',async({page})=>{
  await workspace(page,'admission');
  await page.evaluate(()=>{const a=S.apps[0];a.pipeline.find(t=>t.key==='send_recommendation_requests').title='Renamed request';a.pipeline.push(mkTask({id:'custom',title:'Submit application',required:true}));generatePipeline(a);render();});
  await selectTask(page,'send_recommendation_requests','complete');
  expect((await snapshot(page)).pipeline.find(t=>t.key==='choose_recommenders').status).toBe('complete');
  await undo(page);const before=await snapshot(page);
  await page.locator('.task select[data-id="custom"]').selectOption('complete');
  expect((await snapshot(page)).pipeline.filter(t=>t.id!=='custom')).toEqual(before.pipeline.filter(t=>t.id!=='custom'));
  expect(Object.hasOwn((await snapshot(page)).pipeline.find(t=>t.id==='custom'),'key')).toBe(false);
  expect((await snapshot(page)).status).toBe('preparing');
});
test('each qualifying status completes required pre tasks only; Waitlisted and Withdrawn do not mutate tasks',async({page})=>{
  await workspace(page);
  const result=await page.evaluate(()=>STATUSES.map(([status])=>{
    const a=S.apps[0];a.status='planning';a.pipeline=templateTasks('scholarship');a.pipeline[0].status='not_required';
    setPipelineApplicationStatus(a,status,'Status');
    return {status,tasks:JSON.parse(JSON.stringify(a.pipeline))};
  }));
  for(const row of result){const applies=['submitted','awaiting','interview','offer','rejected'].includes(row.status);for(const t of row.tasks){if(t.status==='not_required')continue;expect(t.status).toBe(applies&&t.required&&t.phase==='pre'?'complete':'not_started');}}
});
test('overdue and Deadline risk respect every status; old submitted progress is derived without invented completions',async({page})=>{
  await workspace(page);
  const result=await page.evaluate(()=>STATUSES.map(([status])=>{
    const a={...S.apps[0],status,deadline:now()-3*D,pipeline:[mkTask({id:'pre',title:'Pre',phase:'pre',due:now()-3*D}),mkTask({id:'post',title:'Post',phase:'post',due:now()-3*D})]};
    const before=JSON.stringify(a.pipeline);
    const overdue=a.pipeline.map(t=>taskOverdue(a,t));const html=a.pipeline.map(t=>taskRow(a,t)).join('');
    return {status,overdue,labels:(html.match(/Overdue · /g)||[]).length,scoreWhy:a.pipeline.map(t=>scoreTask(a,t).why.join(' ')),risk:[trackerMetrics([a]).overdue.length,trackerMetrics([{...a,deadline:now()+3*D}]).due7.length],pct:groupProgress(a,'Other').pct,pre:progress({...a,pipeline:[a.pipeline[0]]}).pct,unchanged:JSON.stringify(a.pipeline)===before,deadline:dueHTML(a.deadline,a.status)};
  }));
  for(const r of result){const early=['planning','preparing'].includes(r.status);expect(r.overdue).toEqual([early,early]);expect(r.labels).toBe(early?2:0);expect(r.risk).toEqual([early?1:0,early?1:0]);expect(r.unchanged).toBe(true);expect(r.pre).toBe(['submitted','awaiting','interview','offer','rejected','waitlisted'].includes(r.status)?100:0);expect(r.pct).toBe(r.pre/2);if(!early){expect(r.deadline).not.toContain('overdue');expect(r.scoreWhy.join(' ')).not.toContain('overdue');}}
});
test('Undo restores only affected state fields and leaves unrelated edits and later un-marking intact',async({page})=>{
  await workspace(page);await selectTask(page,'submit','complete');
  await page.evaluate(()=>{const a=S.apps[0];a.notes='New notes';a.pipeline[0].due=12345;a.pipeline[1].status='in_progress';a.pipeline[1].completedAt=null;});
  await undo(page);const a=await snapshot(page);expect(a.notes).toBe('New notes');expect(a.pipeline[0].due).toBe(12345);expect(a.pipeline[1].status).toBe('in_progress');expect(a.status).toBe('preparing');
});
test('existing later-stage saved data and document bytes load without backfill or history',async({page})=>{
  await workspace(page,'general','submitted');
  const before=await page.evaluate(async()=>{clearTimeout(saveT);const a=S.apps[0];a.pipeline.forEach(t=>{delete t.key;delete t.completedAt;});a.pipeline.push({id:'custom',title:'My special step',status:'in_progress',notes:'Private',phase:'pre',required:true});localStorage.setItem(STORE,JSON.stringify(S));await docs.add(new File(['Original bytes'],'private.txt'),'local-app');return JSON.parse(JSON.stringify(a));});
  await page.reload();const after=await snapshot(page);for(const t of after.pipeline)delete t.key;
  for(const key of ['cycleYear','attempt','statusHistory','linkedId'])delete after[key];
  const legacy=structuredClone(before);for(const key of ['cycleYear','attempt','statusHistory','linkedId'])delete legacy[key];
  expect(after).toEqual(legacy);expect(await page.evaluate(()=>S.apps[0].statusHistory)).toEqual([{status:'submitted',at:before.updatedAt,inferred:true}]);
  expect(await page.evaluate(async()=> (await docs.get((await docs.list())[0].id)).blob.text())).toBe('Original bytes');
  await expect(page.locator('.toast')).toHaveCount(0);
});
test('task details and application edit form share completion rules and show one toast',async({page})=>{
  await workspace(page);
  const id=await page.evaluate(()=>S.apps[0].pipeline.find(t=>t.key==='request_references').id);
  await page.locator('.task[data-id="'+id+'"]').click();await page.selectOption('#tkSt','complete');await page.locator('[data-form="pl-task"] button[type="submit"]').click();
  await expect(page.locator('.toast')).toHaveCount(1);expect((await snapshot(page)).pipeline.find(t=>t.key==='choose_referees').status).toBe('complete');await undo(page);
  await page.evaluate(()=>appForm('local-app'));await page.selectOption('#afSt','awaiting');await page.locator('[data-form="tr-app"] button[type="submit"]').click();
  await expect(page.locator('.toast')).toHaveCount(1);expect((await snapshot(page)).pipeline.filter(t=>t.required&&t.phase==='pre').every(t=>t.status==='complete')).toBe(true);await undo(page);expect((await snapshot(page)).status).toBe('preparing');
});

test('board status drops and recommended Complete use the same single-toast rules',async({page})=>{
  await workspace(page,'general');
  const before=await snapshot(page);
  await page.evaluate(()=>{S.tr.view='board';nav('#/tracker');});
  await page.locator('[data-drag="local-app"]').dragTo(page.locator('[data-drop="submitted"]'));
  await expect(page.locator('.toast')).toHaveCount(1);
  expect((await snapshot(page)).pipeline.every(t=>t.status==='complete')).toBe(true);await undo(page);
  expect(await snapshot(page)).toEqual(before);
  await page.evaluate(()=>{nav('#/tracker/app/local-app');const a=S.apps[0];a.pipeline.forEach(t=>{if(t.key!=='submit')t.status='complete';});render();});
  await page.locator('.next-card [data-action="pl-set"][data-s="complete"]').click();
  await expect(page.locator('.toast')).toHaveCount(1);
  await expect(page.locator('.toast')).toContainText('Also marked 0 earlier requirements as done');
  expect((await snapshot(page)).status).toBe('submitted');await undo(page);expect((await snapshot(page)).status).toBe('preparing');
});
test('local rules do not request external services or introduce application history fields',async({page})=>{
  const external=[];page.on('request',r=>{if(new URL(r.url()).origin!==HOST)external.push(r.url());});
  await workspace(page,'admission');await selectTask(page,'submit','complete');await undo(page);
  expect(external).toEqual([]);
  const a=await snapshot(page);expect(a.cycleYear).toEqual(expect.any(Number));expect(a.attempt).toBe(1);expect(a.linkedId).toBeNull();expect(a.statusHistory).toHaveLength(1);
});

test('Undo of Offer prevents a stale congratulations prompt',async({page})=>{
  await workspace(page);await page.clock.install();
  await page.locator('.app-hero [data-change="tr-status"]').selectOption('offer');
  await undo(page);await page.clock.runFor(4100);
  await expect(page.getByText('Congratulations!',{exact:true})).toHaveCount(0);
  expect((await snapshot(page)).status).toBe('preparing');
});

test('reference rules keep one Undo toast when the earlier step is already Complete or Not required',async({page})=>{
  await workspace(page);
  for(const status of ['complete','not_required']){
    await page.evaluate(status=>{const a=S.apps[0];a.pipeline.find(t=>t.key==='choose_referees').status=status;const request=a.pipeline.find(t=>t.key==='request_references');request.status='not_started';request.completedAt=null;render();},status);
    const before=await snapshot(page);await selectTask(page,'request_references','complete');
    await expect(page.locator('.toast')).toHaveCount(1);await expect(page.locator('.toast')).toContainText('Also marked 0 earlier requirements as done');
    await undo(page);expect(await snapshot(page)).toEqual(before);
  }
});
