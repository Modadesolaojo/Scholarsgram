const {test,expect}=require('@playwright/test');
const {serve}=require('./serve.cjs');
const HOST='https://scholarsgram.vercel.app';
const later=['submitted','awaiting','interview','offer','rejected','waitlisted','withdrawn'];
async function savedApplication(page,status){
  await page.goto(HOST);await page.locator('#splash').waitFor({state:'detached'});
  await page.evaluate(status=>{
    clearTimeout(saveT);S=freshState();S.started=true;S.consent={data:LEGAL_VERSION,at:now()-1000};
    S.apps=[{id:'deadline-app',title:'My saved application',org:'My organisation',category:'general',status,priority:2,createdAt:1,updatedAt:2,deadline:now()-3*D,notes:'Keep my dates',pipeline:[mkTask({id:'pre',title:'My pre requirement',phase:'pre',status:'ready',due:now()-3*D}),mkTask({id:'post',title:'My post requirement',phase:'post',status:'ready',due:now()-3*D})]}];
    localStorage.setItem(STORE,JSON.stringify(S));nav('#/tracker/app/deadline-app');
  },status);
  await expect(page.locator('.app-hero h2')).toHaveText('My saved application');
}
const risk=page=>page.locator('.chart-card').filter({has:page.getByRole('heading',{name:'Deadline risk',exact:true})});
test.beforeEach(async({context})=>serve(context));
for(const status of later)test(status+': no overdue requirements, counts, reminders, risk or export urgency',async({page})=>{
  await savedApplication(page,status);
  const tasks=await page.evaluate(()=>JSON.parse(JSON.stringify(S.apps[0].pipeline)));
  await expect(page.locator('.od,.due.over')).toHaveCount(0);
  await expect(page.locator('#main')).not.toContainText('overdue');
  const facts=await page.evaluate(()=>{
    const a=S.apps[0];return {flags:a.pipeline.map(t=>taskOverdue(a,t)),reasons:a.pipeline.map(t=>scoreTask(a,t).why.join(' ')),over:trackerMetrics().overdue.length,soon:trackerMetrics([{...a,deadline:now()+3*D}]).due7.length,exportClass:applicationDueClass(a),exportText:applicationDueText(a),right:trackerRight()};
  });
  expect(facts.flags).toEqual([false,false]);expect(facts.reasons.join(' ')).not.toContain('overdue');expect(facts.over).toBe(0);expect(facts.soon).toBe(0);expect(facts.exportClass).toBe('');expect(facts.exportText).not.toContain('overdue');
  expect(facts.right).toContain('No upcoming deadlines.');
  await page.evaluate(()=>nav('#/tracker'));await expect(page.locator('.tr-row')).toHaveCount(1);
  await expect(page.locator('.due.over,.od')).toHaveCount(0);await expect(page.locator('.greet')).not.toContainText('past the deadline');
  await page.evaluate(()=>{S.tr.view='board';render();});await expect(page.locator('[data-drag="deadline-app"]')).toHaveCount(1);await expect(page.locator('.due.over')).toHaveCount(0);
  await page.evaluate(()=>nav('#/tracker/pipeline'));await expect(page.locator('.due.over')).toHaveCount(0);
  await page.evaluate(()=>nav('#/tracker/analytics'));await expect(risk(page).locator('[data-nav]')).toHaveCount(0);await expect(risk(page)).toContainText('0 overdue before submission · 0 due in the next 7 days');
  await page.evaluate(()=>{S.apps[0].deadline=now()+3*D;nav('#/tracker');});
  await expect(page.locator('.tile').filter({hasText:'Due in 7 days'}).locator('.v')).toHaveText('0');await expect(page.locator('.greet')).not.toContainText('this week');
  await page.evaluate(()=>nav('#/tracker/analytics'));await expect(risk(page).locator('[data-nav]')).toHaveCount(0);
  expect(await page.evaluate(()=>S.apps[0].pipeline)).toEqual(tasks);
});
test('moving any later status back to Preparing restores overdue flags, counts and risk without changing tasks or dates',async({page})=>{
  await savedApplication(page,'submitted');
  for(const status of later){
    await page.evaluate(status=>{S.apps[0].status=status;nav('#/tracker/app/deadline-app');render();},status);
    const before=await page.evaluate(()=>JSON.parse(JSON.stringify(S.apps[0])));
    await page.locator('.app-hero [data-change="tr-status"]').selectOption('preparing');
    await expect(page.locator('.task .od')).toHaveCount(2);await expect(page.locator('.app-hero .due.over')).toHaveCount(1);
    expect(await page.evaluate(()=>S.apps[0].pipeline)).toEqual(before.pipeline);expect(await page.evaluate(()=>S.apps[0].deadline)).toBe(before.deadline);
    await page.evaluate(()=>nav('#/tracker/analytics'));await expect(risk(page).locator('[data-nav]')).toHaveCount(1);
  }
});
for(const status of ['planning','preparing'])test(status+': existing overdue and upcoming deadline behavior is retained',async({page})=>{
  await savedApplication(page,status);await expect(page.locator('.task .od')).toHaveCount(2);
  await expect(page.locator('.app-hero .due.over')).toHaveCount(1);
  await page.evaluate(()=>nav('#/tracker'));await expect(page.locator('.greet')).toContainText('1 application is past the deadline');
  await page.evaluate(()=>{S.apps[0].deadline=now()+3*D;render();});await expect(page.locator('.tile').filter({hasText:'Due in 7 days'}).locator('.v')).toHaveText('1');
  await page.evaluate(()=>nav('#/tracker/analytics'));await expect(risk(page).locator('[data-nav]')).toHaveCount(1);
});
test('list image exports have no overdue text or urgency colour after submission, and restore flags in Preparing',async({page})=>{
  await savedApplication(page,'submitted');
  const rows=await page.evaluate(statuses=>{
    const original=CanvasRenderingContext2D.prototype.fillText,rows=[];
    for(const status of statuses){const a={...S.apps[0],status},calls=[];
      CanvasRenderingContext2D.prototype.fillText=function(text,...rest){calls.push({text:String(text),colour:this.fillStyle});return original.call(this,text,...rest);};
      try{listPNG([a]);}finally{CanvasRenderingContext2D.prototype.fillText=original;}
      rows.push({status,calls,class:applicationDueClass(a),text:applicationDueText(a),dateColour:calls.find(c=>c.text===fmtDate(a.deadline)).colour,neutral:S.theme==='dark'?'#edeef3':'#15161c'});
    }return rows;
  },[...later,'planning','preparing']);
  for(const row of rows){const early=['planning','preparing'].includes(row.status);expect(row.calls.some(c=>c.text.includes('overdue'))).toBe(early);expect(row.class==='over').toBe(early);if(early)expect(row.dateColour).not.toBe(row.neutral);else expect(row.dateColour).toBe(row.neutral);}
});
