const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {serve}=require('./serve.cjs');
const {journeyFixture}=require('./journey-fixture.cjs');
const HOST='https://scholarsgram.vercel.app';
const scope=vm.createContext({CATS:{admission:{label:'Admission'},general:{label:'General'}}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/analytics.js'),'utf8')+';this.build=buildJourney;',scope);
const app=(statuses,status=statuses.at(-1),inferred=false)=>({category:'admission',status,statusHistory:statuses.map(s=>({status:s,at:1,...(inferred?{inferred:true}:{})}))});
const nodes=a=>JSON.parse(JSON.stringify(scope.build([a]).paths[0]?.nodes));
for(const [status,expected] of Object.entries({planning:['preparation'],preparing:['preparation'],submitted:['applied','pending'],awaiting:['applied','pending'],interview:['applied','interview','pending'],offer:['applied','offer'],waitlisted:['applied','waitlisted'],rejected:['applied','rejected'],withdrawn:['withdrawn']}))test('pure path for '+status,()=>expect(nodes(app([status]))).toEqual(expected));
for(const status of ['planning','preparing','submitted','awaiting','interview','offer','waitlisted','rejected'])test('withdrawn after '+status,()=>{
 const previous=['planning','preparing'].includes(status)?[]:['applied',...(status==='interview'?['interview']:[])];
 expect(nodes(app([status,'withdrawn']))).toEqual([...previous,'withdrawn']);
});
test('no interview is guessed; inferred outcomes have an explicit gap',()=>{
 expect(nodes(app(['planning','submitted','offer']))).toEqual(['applied','offer']);
 for(const status of ['offer','waitlisted','rejected'])expect(nodes(app([status],status,true))).toEqual(['applied','unrecorded',status]);
 expect(nodes(app(['submitted'],'submitted',true))).toEqual(['applied','pending']);
 expect(nodes(app(['interview'],'interview',true))).toEqual(['applied','interview','pending']);
 expect(nodes(app(['interview','offer'],'offer',true))).toEqual(['applied','interview','offer']);
});
test('return to Preparing preserves recorded milestones without inventing an outcome or altering history',()=>{
 const a=app(['planning','submitted','interview','preparing']);const before=JSON.stringify(a);
 expect(nodes(a)).toEqual(['applied','interview','preparation']);expect(JSON.stringify(a)).toBe(before);
 expect(nodes(app(['submitted','preparing']))).toEqual(['applied','preparation']);
});
test('empty, missing history and repeated stages aggregate deterministically without mutation',()=>{
 expect(JSON.parse(JSON.stringify(scope.build([])))).toEqual({paths:[],nodes:[],links:[],unrecorded:0});
 expect(nodes({category:'admission',status:'offer'})).toEqual(['applied','unrecorded','offer']);
 const a=app(['submitted','awaiting','submitted','interview','interview','offer']);
 const result=JSON.parse(JSON.stringify(scope.build([a,a])));expect(result.paths[0].nodes).toEqual(['applied','interview','offer']);expect(result.links.every(l=>l.value===2)).toBe(true);
});
async function guest(page,count=8){await page.goto(HOST);await page.locator('#splash').waitFor({state:'detached'});await page.evaluate(apps=>{clearTimeout(saveT);S=freshState();S.started=true;S.consent={data:LEGAL_VERSION,at:now()-1000};S.apps=apps;persist(true);nav('#/tracker/analytics');},journeyFixture(count));}
test.describe('render and export',()=>{
 test.beforeEach(async({context})=>serve(context));
 for(const width of [1320,390])for(const count of [3,8,15])test(width+'px renders '+count+' local journeys',async({page},info)=>{
  await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});const requests=[];page.on('request',r=>{if(new URL(r.url()).origin!==HOST)requests.push(r.url());});await guest(page,count);
  await expect(page.locator('#sankeyCard .sankey')).toBeVisible();await expect(page.locator('.page-sub')).toHaveText('Built from the stages you recorded.');await expect(page.locator('#sankeyCard')).toContainText('Stage not recorded:');
  expect(await page.locator('.sankey').textContent()).not.toContain('Private');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(requests).toEqual([]);
  await info.attach('journey-'+count+'-'+width,{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
 });
 test('year inherits tracker selection, empty year can reset, refresh and export use selected data',async({page})=>{
  await guest(page);const before=await page.evaluate(()=>JSON.stringify(S.apps));await page.selectOption('#skYear','2025');
  expect(await page.evaluate(()=>buildJourney(journeyApps()).paths.length)).toBe(4);await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem(STORE)).tr.year)).toBe('2025');await page.reload();await expect(page.locator('#skYear')).toHaveValue('2025');
  const png=await page.evaluate(async()=>{HTMLAnchorElement.prototype.click=function(){};await downloadSankey();return document.querySelector('.sk-img').src;});expect(png.startsWith('data:image/png;base64,')).toBe(true);expect(png.length).toBeGreaterThan(10000);
  await page.evaluate(()=>{closeModal();S.tr.year='2020';render();});await expect(page.locator('#skYear')).toHaveValue('2020');await expect(page.locator('.sankey')).toHaveAttribute('aria-label','No recorded application stages');await page.selectOption('#skYear','all');expect(await page.evaluate(()=>JSON.stringify(S.apps))).toBe(before);
 });
 test('share payload preserves actual paths and legacy posts render honestly, without private data',async({page})=>{
  await guest(page);const result=await page.evaluate(()=>{const copy=journeyShareData(journeyApps());return {copy,old:buildJourney(readJourneyShare([['admission','offer']])).paths,html:postChartHTML({chart:copy},true)};});
  expect(JSON.stringify(result.copy)).not.toMatch(/Private|fixture-|\bat\b|cycleYear|attempt|linkedId/);expect(result.old[0].nodes).toEqual(['applied','unrecorded','offer']);expect(result.html).toContain('Stage not recorded');
  await page.click('[data-action="sk-share"]');await expect(page.locator('.toast').last()).toContainText('unavailable');expect(await page.evaluate(()=>S.posts.length)).toBe(0);
 });
});
