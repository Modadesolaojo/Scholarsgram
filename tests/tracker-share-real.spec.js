const { test, expect } = require('@playwright/test');
const { randomUUID } = require('node:crypto');
const { serve } = require('./serve.cjs');

const { TEST_SUPABASE_URL: url, TEST_SUPABASE_PUBLISHABLE_KEY: key,
  TEST_COHORTS_EMAIL: email, TEST_COHORTS_PASSWORD: password, TEST_COHORT_ID: cohort } = process.env;
const isolatedTestUrl = 'https://ehhllxmhkigwaviicazp.supabase.co';

test('isolated Supabase: Tracker list and chart publish and reload in Cohorts', async ({ context, page }) => {
  test.skip(!url || !key || !email || !password || !cohort, 'Provide isolated project config and an eligible verified fixture account with a joined test cohort.');
  expect(url).toBe(isolatedTestUrl);
  test.setTimeout(90000);
  await serve(context);
  await context.route(isolatedTestUrl + '/**', route => route.continue());
  await context.route('**/config.js', route => route.fulfill({contentType:'application/javascript',
    body:'window.SCHOLARSGRAM_CONFIG=' + JSON.stringify({url,publishableKey:key}) + ';'}));
  await page.goto('https://scholarsgram.vercel.app');
  await page.locator('#splash').waitFor({state:'detached'});
  const ready = await page.evaluate(async ({email,password,cohort}) => {
    const auth = await AUTH_SERVICE.client.auth.signInWithPassword({email,password});
    if (auth.error) return false;
    await authRefresh(auth.data.session);
    await cohortCloud.load(true);
    return signedIn() && !!S.me && !!S.account?.eligible && joinedIds().includes(cohort);
  }, {email,password,cohort});
  expect(ready,'Fixture account must already be eligible and joined to its test cohort.').toBe(true);
  await page.evaluate(() => {
    S.started = true; S.consent = {data:LEGAL_VERSION,at:Date.now()};
    trApi.save({title:'Share fixture programme',category:'admission',status:'preparing',notes:'Private fixture note'});
    nav('#/tracker');
  });
  const created = [];
  try {
    for (const kind of ['list','chart']) {
      if (kind === 'list') {
        await page.click('[data-action="sel-start"]');
        await page.click('[data-action="sel-all"]');
        await page.click('[data-action="sel-share"]');
      } else {
        await page.evaluate(() => nav('#/tracker/analytics'));
        await page.click('[data-action="sk-share"]');
      }
      const form = page.locator(kind === 'list' ? '[data-form="sl-share"]' : '[data-form="sk-share"]');
      await form.locator('select').selectOption(cohort);
      const title = 'Tracker sharing QA ' + randomUUID();
      await form.locator('input[name="title"]').fill(title);
      await form.getByRole('button',{name:'Share',exact:true}).click();
      await expect(page).toHaveURL(/#\/cohorts\/post\/[a-f0-9-]+$/);
      const id = new URL(page.url()).hash.split('/').at(-1);
      created.push(id);
      const row = await page.evaluate(id => cohortCloud.rpc('post_get',{p_post:id}), id);
      expect(row).toMatchObject({id,title,cohort,kind:kind === 'list' ? 'List' : 'Progress'});
      expect(JSON.stringify(row)).not.toContain('Private fixture note');
      await page.reload();
      await expect(page.locator('#main')).toContainText(title);
    }
  } finally {
    for (const id of created) await page.evaluate(id => cohortCloud.rpc('post_delete',{p_post:id}),id);
  }
});
