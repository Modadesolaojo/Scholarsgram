const { test, expect } = require('@playwright/test');
const { serve } = require('./serve.cjs');
const HOST = 'https://scholarsgram.vercel.app';
async function start(page) {
  await page.goto(HOST);
  await page.locator('.ld-cta [data-action="land-start"]').click();
  await expect(page.locator('#ldSample')).toHaveCount(0);
  await page.check('#ldConsent');
  await page.click('[data-action="land-go"]');
  await expect(page.locator('#landing')).toHaveCount(0);
}
test.beforeEach(async ({ context }) => serve(context));
test('production fails closed without config and rejects demo opt-ins', async ({ page }) => {
  for (const host of [HOST, 'https://preview.vercel.app', 'https://custom.example']) {
    await page.goto(host + '/?demo=1#/tracker');
    expect(await page.evaluate(() => CONFIG.demo)).toBe(false);
    expect(await page.evaluate(() => {
      try { CONFIG.demo = true; } catch {}
      return CONFIG.demo;
    })).toBe(false);
    expect(await page.evaluate(() => [seedApps(), seedHubItems(), seedHubSubs(), seedReports(), seedStoriesV6(), seedLibrary(), seedDM().convs, seedCohorts().posts].map(x => x.length))).toEqual(Array(8).fill(0));
    expect(await page.evaluate(() => [adminData(), trackingData()])).toEqual([null, []]);
  }
});
test('new visitor has empty tracker and unavailable auth and feedback', async ({ page }) => {
  await start(page);
  expect(await page.evaluate(() => S.apps)).toEqual([]);
  await page.locator('#topActions [data-action="account"]').click();
  await expect(page.locator('#modalRoot')).toContainText('unavailable until Supabase');
  await expect(page.locator('[data-form="auth-login"] button[type="submit"]')).toBeDisabled();
  await expect(page.locator('[data-action="acct-demo"]')).toHaveCount(0);
  expect(await page.evaluate(() => {
    signInAs('admin@scholarsgram.demo', { role: 'admin' });
    FORMS['auth-login']({}); ACTIONS['acct-demo']({ dataset: { role: 'admin' } });
    FORMS['auth-signup']({}); FORMS['auth-forgot']({}); FORMS['auth-reset']({});
    return [signedIn(), isAdmin(), S.account];
  })).toEqual([false, false, null]);
  await page.evaluate(() => { closeModal(); supportModal(); });
  await expect(page.locator('[data-form="sv-feedback"] button[type="submit"]')).toBeDisabled();
  await expect(page.locator('[data-form="sv-feedback"]')).toContainText('unavailable until Supabase');
  expect(await page.evaluate(() => { FORMS['sv-feedback']({}); return S.feedback; })).toEqual([]);
});
const routes = ['#/tracker', '#/tracker/pipeline', '#/tracker/analytics', '#/tracker/documents',
  '#/tracker/app/missing', '#/hub', '#/hub/item/h-story1', '#/hub/item/h-opp1',
  '#/hub/submit', '#/hub/submit?edit=sub-d', '#/hub/mine',
  '#/cohorts', '#/cohorts/discover', '#/cohorts/journey', '#/cohorts/saved', '#/cohorts/me',
  '#/cohorts/c/mcf-edinburgh', '#/cohorts/post/missing', '#/messages', '#/messages/cv-owl',
  '#/notifications', '#/admin', '#/admin/tracking', '#/admin/hub', '#/admin/moderation',
  '#/admin/users', '#/admin/feedback', '#/admin/beta'];
test('every direct route has no seeded or simulated activity', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await start(page);
  for (const route of routes) {
    await page.goto(HOST + '/' + route);
    expect(await page.evaluate(() => [S.posts.length, S.opps.length, S.dm.convs.length, S.hubItems.length, S.notifs.length, S.library.length])).toEqual([0,0,0,0,0,0]);
    await expect(page.locator('body')).not.toContainText(/SteadyOwl14|SwiftSparrow45|142 joined|18,420|Signed in as demo/);
    if (route.includes('admin')) await expect(page.locator('.restricted')).toBeVisible();
  }
  await page.evaluate(() => { UI.hubTab = 'story'; nav('#/hub'); });
  await expect(page.locator('.story-card')).toHaveCount(0);
  await page.evaluate(() => { UI.hubTab = 'library'; render(); });
  await expect(page.locator('.lib-gate')).toBeVisible();
  expect(errors).toEqual([]);
});
test('legacy community state is quarantined without deleting saved tracker or IndexedDB files', async ({ page }) => {
  await page.goto(HOST);
  const saved = await page.evaluate(async () => {
    const state = freshState();
    state.started = false;
    state.consent = { data: LEGAL_VERSION, at: now() - 1000 };
    const a = { id: 'real-user-app', title: 'My actual application', org: 'My org', category: 'scholarship', status: 'preparing', priority: 3, notes: 'Private notes', createdAt: 123, updatedAt: 456, deadline: null, pipeline: [{ id: 'task1', title: 'My task', status: 'complete', required: true, phase: 'pre', group: 'Documents', completedAt: 789 }] };
    trackerAppDefaults(a); state.apps = [a];
    state.account = { id: 'acct-admin', role: 'admin', email: 'admin@scholarsgram.demo', verified: true, eligible: true };
    state.posts = [{ id: 'old-post', alias: 'SteadyOwl14' }];
    state.dm.convs = [{ id: 'cv-owl', peer: 'SteadyOwl14', messages: [{body:'fake conversation'}] }];
    state.hubItems = [{ id: 'h-story1', type: 'story', title: 'Fake story', status: 'published' }];
    state.hubSubs = [{id:'real-draft', owner:'guest', status:'draft', type:'opportunity', fields:{title:'My draft'}, notes:[], history:[], createdAt:123, updatedAt:456}];
    clearTimeout(saveT); S = state; localStorage.setItem(STORE, JSON.stringify(state));
    await docs.add(new File(['real document bytes'], 'private.txt', { type: 'text/plain' }), a.id);
    return { a, state, files: await docs.list() };
  });
  await page.reload();
  expect(await page.evaluate(() => [signedIn(), S.posts.length, S.dm.convs.length, S.hubItems.length])).toEqual([false,0,0,0]);
  await page.evaluate(() => finishLanding('Owner', true));
  await expect(page.locator('#landing')).toHaveCount(0);
  expect(await page.evaluate(() => S.apps)).toEqual([saved.a]);
  await page.evaluate(() => { persist(); });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem(STORE)).apps)).toEqual([saved.a]);
  const disk = await page.evaluate(() => JSON.parse(localStorage.getItem(STORE)));
  expect(disk.posts).toEqual(saved.state.posts);
  expect(disk.dm).toEqual(saved.state.dm);
  expect(disk.account).toEqual(saved.state.account);
  expect(disk.hubItems).toEqual(saved.state.hubItems);
  expect(disk.hubSubs).toEqual(saved.state.hubSubs);
  expect(await page.evaluate(async () => (await docs.get((await docs.list())[0].id)).blob.text())).toBe('real document bytes');
  await page.reload();
  expect(await page.evaluate(() => S.apps)).toEqual([saved.a]);
  expect(await page.evaluate(() => S.dm.convs)).toEqual([]);
});
test('v5 migration and every welcome entry preserve saved applications', async ({ page }) => {
  await page.goto(HOST);
  await page.evaluate(() => {
    const state = freshState(); state.v = 5; state.apps = [{id:'v5-real', title:'Legacy real application', category:'general', status:'withdrawn', priority:2, createdAt:1, updatedAt:1, deadline:null, pipeline:[]}];
    clearTimeout(saveT); localStorage.setItem(STORE_V5, JSON.stringify(state));
  });
  await page.reload();
  const original = await page.evaluate(() => S.apps);
  await page.evaluate(() => { FORMS.welcome({name:{value:'Owner'}, sample:{checked:true}}); });
  expect(await page.evaluate(() => S.apps)).toEqual(original);
  await page.evaluate(() => { ACTIONS['land-signin'](); });
  expect(await page.evaluate(() => S.apps)).toEqual(original);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(STORE_V5)).apps[0].title)).toBe('Legacy real application');
});
test('all shared mutations refuse success; simulations schedule no work', async ({ page }) => {
  await start(page);
  expect(await page.evaluate(() => {
    const before = JSON.stringify(S);
    for (const registry of [ACTIONS,FORMS,CHANGES,INPUTS]) {
      for (const k of ['c-demo','post','comment','cohort','adult-ok','join','dm','dm-start','dm-send','hub-submit','hub-withdraw','story-feature','beta-join','lib-add','lib-perm','adm-sub','adm-rep','flag-toggle','acct-merge','acct-reset','sk-share','sl-share']) registry[k]?.({});
    }
    const originalTimeout = window.setTimeout; let timers = 0;
    window.setTimeout = (...args) => { timers++; return originalTimeout(...args); };
    simReply('x',null,0); simPeer('x'); simRequest('x'); cohortTick();
    window.setTimeout = originalTimeout;
    let rejected = 0; for (const fn of [()=>api.createProfile('Fake'),()=>api.createPost({}),()=>dm.send('cv-owl','Hello'),()=>saveHubDraft('pending')]) { try { fn(); } catch { rejected++; } }
    return { unchanged: JSON.stringify(S)===before, rejected, timers };
  })).toEqual({unchanged:true,rejected:4,timers:0});
});
test('demo fixtures require explicit loopback opt-in and isolated storage', async ({ page }) => {
  await page.goto('http://localhost/?demo=1');
  expect(await page.evaluate(() => [CONFIG.demo, STORE, S.posts.length > 0, S.dm.convs.length > 0])).toEqual([true,'scholarsgram_v6_dev_demo',true,true]);
  await page.goto('http://localhost/');
  expect(await page.evaluate(() => [CONFIG.demo,S.apps.length,S.posts.length])).toEqual([false,0,0]);
});
