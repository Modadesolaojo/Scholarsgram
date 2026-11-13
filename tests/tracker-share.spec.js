const {test,expect} = require('@playwright/test');
const {mockAuth} = require('./auth-mock.cjs');
const HOST = 'https://scholarsgram.vercel.app';

async function tracker(page, {onboarded = true} = {}) {
  await page.goto(HOST);
  await page.locator('#splash').waitFor({state:'detached'});
  await page.evaluate(async onboarded => {
    S.started = true;
    S.consent = {data:LEGAL_VERSION,at:Date.now()};
    trApi.save({title:'A long programme title '.repeat(7), org:'A long organisation name '.repeat(5),
      notes:'private-tracker-note',url:'https://private-link.example',category:'admission',status:'preparing'});
    if (signedIn()) {
      const client = AUTH_SERVICE.client;
      await client.rpc('confirm_eligibility', {p_adult:true,p_guidelines:true});
      AUTH_SERVICE.profile = await authLoadProfile(AUTH_SERVICE.user);
      authMirrorProfile();
      const cohort = {id:'cohort-test',type:'admission',name:'Admissions cohort',org:'University',cycle:'2027',
        general:true,members:0,dist:[0,0,0,0,0],small:[false,false,false,false,false],mine:{stage:0,since:Date.now()}};
      const ok = data => ({data,error:null});
      window.shareTest = {writes:[], fail:false, post:null};
      client.rpc = async (name,args) => {
        if (name === 'community_me') return ok(onboarded ? {alias:'TestOwl',public_id:'test-public-id'} : null);
        if (name === 'cohorts_list') return ok([cohort]);
        if (name === 'post_get') return ok(shareTest.post);
        if (name !== 'post_create') return ok([]);
        shareTest.writes.push(args);
        if (shareTest.fail) return {data:null,error:{code:'P0001',message:'Posting temporarily unavailable.'}};
        shareTest.post = {id:'shared-post',cohort:args.p_cohort,kind:args.p_kind,title:args.p_title,body:args.p_body,
          list:args.p_list,chart:args.p_chart,alias:'TestOwl',at:Date.now(),stage:0,reactions:{},mine:{},comments:[]};
        return ok(shareTest.post);
      };
      await cohortCloud.load(true);
    }
    nav('#/tracker');
  }, onboarded);
}

for (const width of [1320,390]) {
  test(`Tracker has one sync indicator and list sharing previews only allowed fields at ${width}px`, async ({context,page}) => {
    await mockAuth(context,{session:true});
    await page.setViewportSize({width,height:900});
    await tracker(page);
    await expect(page.getByRole('status').filter({hasText:'Saved on this device'})).toHaveCount(1);
    await expect(page.locator('.tr-row .sync-chip')).toHaveCount(0);
    for (const selector of ['.tr-title','.tr-org > span:last-child']) {
      const fit = await page.locator(selector).first().evaluate(el => ({
        ellipsis:getComputedStyle(el).textOverflow, truncated:el.scrollWidth > el.clientWidth
      }));
      expect(fit).toEqual({ellipsis:'ellipsis',truncated:true});
    }
    await page.locator('.tr-title').first().click();
    await expect(page).toHaveURL(/#\/tracker\/app\//);
    await expect(page.locator('#main .sync-chip')).toHaveCount(0);
    await page.evaluate(() => nav('#/tracker'));
    await page.click('[data-action="sel-start"]');
    await page.click('[data-action="sel-all"]');
    await page.click('[data-action="sel-share"]');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Exactly what will be posted');
    await expect(dialog).not.toContainText(/private-tracker-note|private-link|Notes/);
    await expect(dialog.locator('select')).toHaveValue('cohort-test');
    expect(await page.evaluate(() => shareTest.writes)).toEqual([]);
    await dialog.getByRole('button',{name:'Share',exact:true}).click();
    await expect(page).toHaveURL(/#\/cohorts\/post\/shared-post$/);
    const [payload] = await page.evaluate(() => shareTest.writes);
    expect(payload.p_list.cols).toEqual(['title','org','category','status']);
    expect(JSON.stringify(payload)).not.toMatch(/private-tracker-note|private-link|user_id|document/);
  });
}

test('chart, selected snapshot, and PNG preview share through backend confirmation', async ({context,page}) => {
  await mockAuth(context,{session:true});
  await tracker(page);
  for (const entry of ['chart','snapshot','chart image','list image']) {
    await page.evaluate(() => { UI.sel = null; nav('#/tracker'); });
    if (entry === 'snapshot' || entry === 'list image') {
      await page.click('[data-action="sel-start"]');
      await page.click('[data-action="sel-all"]');
      await page.click(entry === 'snapshot' ? '[data-action="sel-snapshot"]' : '[data-action="sel-img"]');
    } else {
      await page.evaluate(() => nav('#/tracker/analytics'));
      if (entry === 'chart image') await page.click('[data-action="sk-download"]');
    }
    const control = entry === 'list image' ? '#modalRoot [data-action="sel-share"]' :
      entry === 'chart' ? '#main [data-action="sk-share"]' : '#modalRoot [data-action="sk-share"]';
    await page.click(control);
    const form = page.locator(entry === 'list image' ? '[data-form="sl-share"]' : '[data-form="sk-share"]');
    await expect(form).toBeVisible();
    await form.getByRole('button',{name:'Share',exact:true}).click();
    await expect(page).toHaveURL(/#\/cohorts\/post\/shared-post$/);
  }
  const writes = await page.evaluate(() => shareTest.writes);
  expect(writes).toHaveLength(4);
  for (const payload of [writes[0],writes[2]]) expect(payload.p_chart).toEqual([['admission','preparing']]);
  expect(writes[1].p_chart).toMatchObject({kind:'current-stage-snapshot',apps:[{category:'admission',status:'preparing'}]});
  expect(Object.keys(writes[1].p_chart.apps[0]).sort()).toEqual(['attempt','category','cycleYear','status','title']);
  expect(JSON.stringify(writes[1])).not.toMatch(/private-tracker-note|private-link/);
  expect(writes[3].p_list.rows).toHaveLength(1);
});

test('guest and onboarding-incomplete account get the appropriate gate', async ({browser}) => {
  for (const session of [false,true]) {
    const context = await browser.newContext();
    await mockAuth(context,{session});
    const page = await context.newPage();
    await tracker(page,{onboarded:false});
    await page.evaluate(() => nav('#/tracker/analytics'));
    await page.click('[data-action="sk-share"]');
    if (session) {
      await expect(page).toHaveURL(/#\/cohorts$/);
      await expect(page.getByRole('dialog',{name:'Pick your Cohorts name'})).toBeVisible();
      expect(await page.evaluate(() => shareTest.writes)).toEqual([]);
    } else {
      await expect(page.locator('[data-form="auth-login"]')).toBeVisible();
    }
    await context.close();
  }
});

test('backend rejection preserves the preview and reports the error', async ({context,page}) => {
  await mockAuth(context,{session:true});
  await tracker(page);
  await page.evaluate(() => {shareTest.fail = true; nav('#/tracker/analytics');});
  await page.click('[data-action="sk-share"]');
  const form = page.locator('[data-form="sk-share"]');
  await form.getByRole('button',{name:'Share',exact:true}).click();
  await expect(form.getByRole('alert')).toHaveText('Posting temporarily unavailable.');
  await expect(form).toBeVisible();
  await expect(form.getByRole('button',{name:'Share',exact:true})).toBeEnabled();
  await expect(page).toHaveURL(/#\/tracker\/analytics$/);
  expect(await page.evaluate(() => S.posts)).toEqual([]);
  await page.evaluate(() => { shareTest.fail = false; });
  await form.getByRole('button',{name:'Share',exact:true}).click();
  await expect(page).toHaveURL(/#\/cohorts\/post\/shared-post$/);
});

test('feed failure does not hide joined destinations and repeated confirmation sends one post', async ({context,page}) => {
  await mockAuth(context,{session:true});
  await tracker(page);
  await page.evaluate(() => {
    const rpc = AUTH_SERVICE.client.rpc;
    AUTH_SERVICE.client.rpc = async (name,args) => {
      if (name === 'feed') return {data:null,error:{code:'P0001',message:'Feed unavailable'}};
      if (name === 'cohorts_list') {
        const response = await rpc(name,args);
        return {data:[...response.data,{...response.data[0],id:'not-joined',name:'Unjoined cohort',mine:null}],error:null};
      }
      if (name === 'post_create') await new Promise(resolve => { shareTest.release = resolve; });
      return rpc(name,args);
    };
    cohortCloud.st.loaded = false;
    cohortCloud.seen = {};
  });
  await page.click('[data-action="sel-start"]');
  await page.click('[data-action="sel-all"]');
  await page.click('[data-action="sel-share"]');
  const form = page.locator('[data-form="sl-share"]');
  await expect(form.locator('select option')).toHaveCount(1);
  await expect(form.locator('select')).toHaveValue('cohort-test');
  await form.evaluate(f => { f.requestSubmit(); f.requestSubmit(); });
  await expect(form.getByRole('button',{name:'Share',exact:true})).toBeDisabled();
  await page.evaluate(() => shareTest.release());
  await expect(page).toHaveURL(/#\/cohorts\/post\/shared-post$/);
  await expect(page.locator('#main')).toContainText("Where I'm applying this cycle");
  expect(await page.evaluate(() => shareTest.writes.length)).toBe(1);
});

test('going offline before confirmation keeps the draft and sends no write', async ({context,page}) => {
  await mockAuth(context,{session:true});
  await tracker(page);
  await page.evaluate(() => nav('#/tracker/analytics'));
  await page.click('[data-action="sk-share"]');
  const form = page.locator('[data-form="sk-share"]');
  await form.locator('textarea').fill('My explicitly written share draft');
  await context.setOffline(true);
  await form.getByRole('button',{name:'Share',exact:true}).click();
  await expect(form.getByRole('alert')).toContainText('offline');
  await expect(form.locator('textarea')).toHaveValue('My explicitly written share draft');
  expect(await page.evaluate(() => shareTest.writes)).toHaveLength(0);
});

test('membership refresh failure does not offer cached memberships and recovers on retry', async ({context,page}) => {
  await mockAuth(context,{session:true});
  await tracker(page);
  await page.evaluate(() => {
    const rpc = AUTH_SERVICE.client.rpc;
    shareTest.membershipDown = true;
    AUTH_SERVICE.client.rpc = (name,args) => name === 'cohorts_list' && shareTest.membershipDown
      ? Promise.resolve({data:null,error:{code:'P0001',message:'Membership unavailable'}}) : rpc(name,args);
    nav('#/tracker/analytics');
  });
  await page.click('[data-action="sk-share"]');
  await expect(page.locator('.toast').last()).toContainText('Could not refresh your joined cohorts');
  await expect(page.locator('[data-form="sk-share"]')).toHaveCount(0);
  await page.evaluate(() => { shareTest.membershipDown = false; });
  await page.click('[data-action="sk-share"]');
  await expect(page.locator('#skCohort')).toHaveValue('cohort-test');
});

test('ordinary Cohorts post uses the existing RPC without Tracker attachments', async ({context,page}) => {
  await mockAuth(context,{session:true});
  await tracker(page);
  await page.evaluate(() => nav('#/cohorts'));
  await page.locator('[data-action="compose"]').first().click();
  await page.locator('#pTitle').fill('Ordinary cohort question');
  await page.locator('#pBody').fill('Has anyone received a decision yet?');
  await page.locator('#pGo').click();
  await expect(page).toHaveURL(/#\/cohorts\/post\/shared-post$/);
  const [payload] = await page.evaluate(() => shareTest.writes);
  expect(payload.p_kind).toBe('Question');
  expect(payload).not.toHaveProperty('p_chart');
  expect(payload).not.toHaveProperty('p_list');
});
