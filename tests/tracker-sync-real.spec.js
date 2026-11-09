const {test,expect}=require('@playwright/test');
const {serve}=require('./serve.cjs');
const HOST='https://scholarsgram.vercel.app';
// No SQL or administrative API. Provide two existing verified throwaway accounts
// on a TEST project with the new transport migration already applied by its owner.
const url=process.env.TEST_SUPABASE_URL,key=process.env.TEST_SUPABASE_PUBLISHABLE_KEY;
const emailA=process.env.TEST_SUPABASE_EMAIL_A,passwordA=process.env.TEST_SUPABASE_PASSWORD_A;
const emailB=process.env.TEST_SUPABASE_EMAIL_B,passwordB=process.env.TEST_SUPABASE_PASSWORD_B;
test('real TEST Auth and RLS: two accounts, fresh browser round trip, tasks and links',async({browser})=>{
 test.skip(!url||!key||!emailA||!passwordA||!emailB||!passwordB,'Provide test URL/publishable key and two verified throwaway account credentials; no SQL is run.');
 test.setTimeout(90000);
 const contexts=[],cleanups=[];
 async function open(email,password){
  const context=await browser.newContext();contexts.push(context);await serve(context);
  await context.route(url+'/**',route=>route.continue());
  await context.route('**/config.js',route=>route.fulfill({contentType:'application/javascript',body:'window.SCHOLARSGRAM_CONFIG='+JSON.stringify({url,publishableKey:key})+';'}));
  const page=await context.newPage();await page.goto(HOST);await page.locator('#splash').waitFor({state:'detached'});
  const valid=await page.evaluate(async({email,password})=>{try{const r=await AUTH_SERVICE.client.auth.signInWithPassword({email,password});if(r.error)return false;await authRefresh(r.data.session);return trackerCloud.allowed();}catch{return false;}},{email,password});
  expect(valid,'Use verified throwaway TEST credentials; credentials are never included in diagnostics.').toBe(true);
  await expect.poll(()=>page.evaluate(()=>trackerCloud.summary()?.label!=='Not synced yet')).toBe(true);
  return page;
 }
 try{
  const a=await open(emailA,passwordA);
  const ids=await a.evaluate(()=>{S.started=true;S.consent={data:LEGAL_VERSION,at:now()-1000};const first=trApi.save({title:'Stage 2 throwaway admission',org:'Test fixture',category:'admission',status:'preparing',priority:2,deadline:null,cycleYear:2027,attempt:3});generatePipeline(first);const second=trApi.save({title:'Stage 2 throwaway scholarship',org:'Test fixture',category:'scholarship',status:'preparing',priority:2,deadline:null,cycleYear:2027,attempt:2,linkedId:first.id});generatePipeline(second);persist(true);return [first.id,second.id];});cleanups.push({page:a,ids});
  const complete=await a.evaluate(async ids=>(await trackerCloud.merge(ids)).complete,ids);expect(complete,'TEST transport migration and own-row policies must permit application + pipeline writes.').toBe(true);
  const b=await open(emailB,passwordB);
  expect(await b.evaluate(ids=>S.apps.every(a=>!ids.includes(a.id)),ids),'Account B must not read account A fixture records.').toBe(true);
  const bId=await b.evaluate(id=>{const a=trApi.save({title:'Stage 2 other throwaway account',org:'Test fixture',category:'general',status:'withdrawn',priority:2,deadline:null,cycleYear:2027,attempt:1});a.id=id;persist(true);return id;},ids[0]);cleanups.push({page:b,ids:[bId]});
  expect(await b.evaluate(async id=>(await trackerCloud.merge([id])).complete,bId)).toBe(true);
  await a.evaluate(()=>authSignOut());
  expect(await a.evaluate(ids=>ids.every(id=>!!appById(id)),ids),'Signing out must keep the original guest copies.').toBe(true);
  const fresh=await open(emailA,passwordA);cleanups.push({page:fresh,ids});
  expect(await fresh.evaluate(ids=>{const admission=appById(ids[0]),scholarship=appById(ids[1]);return admission?.title==='Stage 2 throwaway admission'&&admission.cycleYear===2027&&admission.attempt===3&&admission.statusHistory.length===1&&admission.pipeline.some(t=>t.key==='submit')&&scholarship?.linkedId===admission.id&&scholarship.pipeline.some(t=>t.key==='proof_of_admission');},ids),'A fresh verified browser must recover the same own application metadata, history, keys and link.').toBe(true);
 }finally{
  // Delete only this test's generated local IDs, in their owning signed-in account.
  for(const {page,ids} of cleanups)await page.evaluate(async ids=>{if(!trackerCloud.allowed())return;for(const id of ids)await AUTH_SERVICE.client.from('applications').delete().eq('local_id',id);},ids).catch(()=>{});
  for(const context of contexts)await context.close();
 }
});
