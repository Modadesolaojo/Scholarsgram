const { test, expect } = require('@playwright/test');
const { serve } = require('./serve.cjs');
const HOST = 'https://scholarsgram.vercel.app';
async function savedGuest(page, { apps = true, consent = true } = {}) {
  await page.goto(HOST);
  return page.evaluate(({ apps, consent }) => {
    clearTimeout(saveT);
    const saved = freshState();
    saved.started = true; saved.guestName = 'Owner';
    if (consent) saved.consent = { data: LEGAL_VERSION, at: Date.now() - 1000 };
    saved.apps = apps ? [{
      id: 'real-app', title: 'My actual application', org: 'My organization', category: 'general',
      status: 'preparing', priority: 2, createdAt: 123, updatedAt: 456, deadline: null,
      notes: 'Private notes', pipeline: [{ id: 'real-task', title: 'My completed task',
        group: 'Documents', phase: 'pre', required: true, status: 'complete', completedAt: 789 }]
    }] : [];
    saved.hubSubs = [{ id: 'real-draft', owner: 'guest', status: 'draft', type: 'opportunity',
      fields: { title: 'My draft' }, notes: [], history: [], createdAt: 123, updatedAt: 456 }];
    S = saved;
    localStorage.setItem(STORE, JSON.stringify(saved));
    return saved;
  }, { apps, consent });
}
for (const width of [1320, 390]) {
  test.describe(width + 'px landing and session routing', () => {
    test.use({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    test.beforeEach(async ({ context }) => serve(context));
    test('first-time visitor sees public landing, consent is required and Tracker starts empty', async ({ page }) => {
      await page.goto(HOST);
      await expect(page.locator('#landing')).toHaveCount(1);
      await expect(page.locator('.ld-cta [data-action="land-start"]')).toHaveText('Get started');
      await page.locator('.ld-cta [data-action="land-start"]').click();
      await expect(page.locator('#ldConsent')).not.toBeChecked();
      await page.click('[data-action="land-skip"]');
      await expect(page.locator('#ldErr')).toContainText('Please confirm');
      await page.check('#ldConsent');
      await page.fill('#ldName', 'Owner');
      await page.click('[data-action="land-go"]');
      await expect(page).toHaveURL(HOST + '/#/tracker');
      await expect(page.locator('#landing')).toHaveCount(0);
      expect(await page.evaluate(() => [S.apps.length, hasCurrentConsent(), SESSION_ROUTING.isAuthenticated()])).toEqual([0, true, false]);
    });
    test('returning guest continues existing applications without onboarding or consent repetition', async ({ page }) => {
      const original = await savedGuest(page);
      await page.reload();
      await expect(page.locator('.ld-cta [data-action="land-start"]')).toHaveText('Continue tracking');
      expect(await page.evaluate(() => ({ apps: S.apps, consent: S.consent }))).toEqual({ apps: original.apps, consent: original.consent });
      await page.locator('.ld-cta [data-action="land-start"]').click();
      await expect(page.locator('#landing')).toHaveCount(0);
      await expect(page.locator('#ldConsent')).toHaveCount(0);
      expect(await page.evaluate(() => ({ apps: S.apps, consent: S.consent }))).toEqual({ apps: original.apps, consent: original.consent });
      await page.reload();
      await expect(page.locator('#landing')).toHaveCount(0);
      expect(await page.evaluate(() => S.apps)).toEqual(original.apps);
    });
    test('returning empty guest sees Get started and valid consent is reused', async ({ page }) => {
      const original = await savedGuest(page, { apps: false });
      await page.reload();
      await expect(page.locator('.ld-cta [data-action="land-start"]')).toHaveText('Get started');
      await page.locator('.ld-cta [data-action="land-start"]').click();
      await expect(page.locator('#landing')).toHaveCount(0);
      expect(await page.evaluate(() => [S.apps, S.consent])).toEqual([[], original.consent]);
    });
    test('S.started never authenticates the signed-out root', async ({ page }) => {
      await savedGuest(page);
      await page.evaluate(() => { clearTimeout(saveT); S.apps[0].pipeline = []; localStorage.setItem(STORE, JSON.stringify(S)); });
      await page.goto(HOST + '/#/');
      await expect(page.locator('#landing')).toHaveCount(1);
      expect(await page.evaluate(() => [S.started, signedIn(), SESSION_ROUTING.isAuthenticated()])).toEqual([true, false, false]);
      expect(await page.evaluate(() => S.apps[0].pipeline)).toEqual([]);
      await page.reload();
      await expect(page.locator('#landing')).toHaveCount(1);
    });
    test('direct Tracker respects consent; public Hub and Cohorts keep their access gates', async ({ page }) => {
      await page.goto(HOST + '/#/hub');
      await expect(page.locator('#landing')).toHaveCount(0);
      await expect(page.locator('#main')).toContainText('Applications Hub');
      await page.goto(HOST + '/#/cohorts');
      await expect(page.locator('#landing')).toHaveCount(0);
      await expect(page.locator('#main')).toContainText('unavailable until Supabase');
      await page.goto(HOST + '/#/tracker/analytics');
      await expect(page.locator('#landing')).toHaveAttribute('data-step', 'ask');
      await page.check('#ldConsent');
      await page.click('[data-action="land-go"]');
      await expect(page).toHaveURL(HOST + '/#/tracker/analytics');
      await expect(page.locator('#landing')).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem(STORE)).consent?.data)).toBe(await page.evaluate(() => LEGAL_VERSION));
      await page.reload();
      await expect(page.locator('#landing')).toHaveCount(0);
    });
    test('stale or absent consent requires a fresh unticked acknowledgement without changing records', async ({ page }) => {
      const original = await savedGuest(page, { consent: false });
      await page.reload();
      await page.locator('.ld-cta [data-action="land-start"]').click();
      await expect(page.locator('#ldName')).toHaveValue('Owner');
      await page.click('[data-action="land-go"]');
      await expect(page.locator('#landing')).toHaveCount(1);
      expect(await page.evaluate(() => S.apps)).toEqual(original.apps);
      await page.check('#ldConsent');
      await page.click('[data-action="land-go"]');
      await expect(page.locator('#landing')).toHaveCount(0);
      await page.evaluate(() => { S.consent.data = 'older-version'; persist(); });
      await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem(STORE)).consent?.data)).toBe('older-version');
      await page.goto(HOST);
      await page.locator('.ld-cta [data-action="land-start"]').click();
      await expect(page.locator('#ldConsent')).not.toBeChecked();
      expect(await page.evaluate(() => S.apps)).toEqual(original.apps);
    });
    test('refresh and browser back/forward preserve one landing and no redirect loop', async ({ page }) => {
      await savedGuest(page); await page.reload();
      await page.locator('.ld-cta [data-action="land-start"]').click();
      await expect(page.locator('#landing')).toHaveCount(0);
      await page.goto(HOST + '/#/hub');
      await page.goBack();
      await expect(page).toHaveURL(HOST + '/#/tracker');
      await expect(page.locator('#landing')).toHaveCount(0);
      await page.goBack();
      await expect(page).toHaveURL(HOST + '/');
      await expect(page.locator('#landing')).toHaveCount(1);
      await page.goForward();
      await expect(page).toHaveURL(HOST + '/#/tracker');
      await expect(page.locator('#landing')).toHaveCount(0);
    });
    test('sign-out routing callback preserves applications, tasks, drafts and local document bytes', async ({ page }) => {
      // No production login is simulated: exercise the documented post-SIGNED_OUT
      // routing callback. The real Supabase sign-out call is a future integration.
      const original = await savedGuest(page);
      await page.reload();
      const docId = await page.evaluate(async () => (await docs.add(new File(['private original bytes'], 'private.txt', {type: 'text/plain'}), 'real-app')).id);
      await page.locator('.ld-cta [data-action="land-start"]').click();
      await expect(page.locator('#landing')).toHaveCount(0);
      await page.evaluate(() => returnToPublicLanding());
      await expect(page).toHaveURL(HOST + '/');
      await expect(page.locator('#landing')).toHaveCount(1);
      await page.reload();
      expect(await page.evaluate(() => [S.apps, S.hubSubs])).toEqual([original.apps, original.hubSubs]);
      expect(await page.evaluate(async id => (await docs.get(id)).blob.text(), docId)).toBe('private original bytes');
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem(STORE)).apps)).toEqual(original.apps);
      // An unconnected sign-out action must never claim that a session existed.
      await page.evaluate(() => ACTIONS['acct-signout']());
      await expect(page.locator('#toasts')).toContainText('unavailable until Supabase');
      await expect(page.locator('#landing')).toHaveCount(1);
    });
    test('landing sign-in overlays remain usable and do not reset local records', async ({ page }) => {
      const original = await savedGuest(page); await page.reload();
      await page.locator('.ld-cta [data-action="land-signin"]').click();
      await page.locator('[data-action="acct-mode"][data-m="signup"]').click();
      await expect(page.locator('[data-form="auth-signup"]')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('#modalRoot .modal')).toHaveCount(0);
      await expect(page.locator('#landing')).toHaveCount(1);
      expect(await page.evaluate(() => S.apps)).toEqual(original.apps);
      expect(await page.locator('#landing').evaluate(el => el.scrollWidth <= innerWidth)).toBe(true);
      await page.evaluate(() => ACTIONS['wc-account']());
      expect(await page.evaluate(() => S.apps)).toEqual(original.apps);
      await page.evaluate(() => FORMS.welcome({name:{value:'Owner'},sample:{checked:false}}));
      await expect(page.locator('#landing')).toHaveCount(0);
      await expect(page.locator('#modalRoot .modal')).toHaveCount(0);
    });
  });
}
test('Back during landing exit animation cancels stale exit work', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1320, height: 900 }, reducedMotion: 'no-preference' });
  await serve(context); const page = await context.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await savedGuest(page); await page.reload();
  await page.locator('.ld-cta [data-action="land-start"]').click();
  await expect(page).toHaveURL(HOST + '/#/tracker');
  await page.goBack();
  await page.waitForTimeout(750);
  await expect(page).toHaveURL(HOST + '/');
  await expect(page.locator('#landing')).toHaveCount(1);
  await expect(page.locator('#landing')).not.toHaveClass(/leaving/);
  await page.locator('.ld-cta [data-action="land-start"]').click();
  await expect(page.locator('#landing')).toHaveCount(0);
  expect(errors).toEqual([]);
  await context.close();
});
test.skip('future Supabase Auth: verified signed-in root and real sign-out', async () => {
  // Requires real Auth implementation, isolated test accounts and an Auth test
  // environment. Do not invent a local production session to make this pass.
});
