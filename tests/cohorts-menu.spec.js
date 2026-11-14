const {test,expect} = require('@playwright/test');
const {mockAuth} = require('./auth-mock.cjs');

async function openFeed(context,page,width) {
  await page.emulateMedia({reducedMotion:'reduce'});
  await mockAuth(context,{session:true});
  await page.setViewportSize({width,height:width === 390 ? 420 : 740});
  await page.goto('https://scholarsgram.vercel.app');
  await page.locator('#splash').waitFor({state:'detached'});
  await page.evaluate(async () => {
    await AUTH_SERVICE.client.rpc('confirm_eligibility',{p_adult:true,p_guidelines:true});
    AUTH_SERVICE.profile = await authLoadProfile(AUTH_SERVICE.user);
    authMirrorProfile();
    const cohort = {id:'fixture',name:'Test cohort',type:'admission',general:true,dist:[0,0,0,0,0],small:[],mine:{stage:0}};
    const posts = Array.from({length:8},(_,i)=>({id:'post-'+i,cohort:'fixture',alias:'TestPeer',title:'Post '+i,
      body:'A fixture post',stage:0,createdAt:Date.now()-i*1000,kind:'Question',comments:[],reactions:{helped:0,same:0,been:0},mine:{}}));
    AUTH_SERVICE.client.rpc = async name => ({data:name==='community_me'?{alias:'TestOwl'}:name==='cohorts_list'?[cohort]:name==='feed'?posts:[],error:null});
    cohortCloud.seen = {};
    await cohortCloud.load(true);
    nav('#/cohorts');
  });
  await expect(page.locator('.feed-list .post')).toHaveCount(8);
}

for (const width of [1320,390]) {
  test('first and last post menus stay actionable at '+width,async({context,page})=>{
    await openFeed(context,page,width);
    const triggers=page.locator('.feed-list [data-action="menu"]');
    const first=triggers.first(),last=triggers.last();
    await first.evaluate(el => window.scrollBy(0,el.getBoundingClientRect().top-100));
    await first.focus();
    await page.keyboard.press('Enter');
    const menu=page.locator('.cohort-post-menu');
    await expect(menu.getByRole('menuitem').first()).toBeFocused();
    const firstBox = await first.boundingBox();
    expect((await menu.boundingBox()).y).toBeGreaterThan(firstBox.y + firstBox.height);
    await page.keyboard.press('Escape');
    await expect(first).toBeFocused();
    await expect(menu).toHaveCount(0);
    await last.evaluate(el => {
      document.body.style.paddingBottom = '180px';
      const target = innerHeight - 42;
      window.scrollBy(0,el.getBoundingClientRect().bottom-target);
    });
    await last.click();
    await expect(menu).toBeVisible();
    const m=await menu.boundingBox(), a=await last.boundingBox();
    expect(m.y).toBeGreaterThanOrEqual(7);
    expect(m.y+m.height).toBeLessThan(a.y);
    expect(m.x).toBeGreaterThanOrEqual(7);
    expect(m.x+m.width).toBeLessThanOrEqual(width-7);
    const report = menu.getByRole('menuitem',{name:'Report'});
    expect(await report.evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    })).toBe(true);
    await page.keyboard.press('End');
    await expect(menu.getByRole('menuitem',{name:'Report'})).toBeFocused();
    await menu.getByRole('menuitem',{name:'Report'}).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(menu).toHaveCount(0);
    await page.keyboard.press('Escape');
    await last.click();
    await page.locator('#cq').evaluate(el=>el.click());
    await expect(menu).toHaveCount(0);
  });
}
