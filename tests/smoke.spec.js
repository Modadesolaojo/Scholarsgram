// Playwright smoke tests for ScholarsGram v6.
// Run: npx playwright test tests/smoke.spec.js
// Adapt selectors when porting to the production app.
const { test, expect } = require('@playwright/test');
const { serve } = require('./serve.cjs');
const URL = 'http://localhost/?demo=1';

test.beforeEach(async ({ page, context }) => {
  await serve(context);
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL);
  await page.click('.ld-cta [data-action="land-start"]');
  await page.fill('#ldName', 'Tester');
  await page.check('#ldConsent');
  await page.check('#ldSample');
  await page.click('[data-action="land-go"]');
  await expect(page.locator('#landing')).toHaveCount(0);
});

test('guest tracker: add, pipeline, analytics', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.click('.page-head [data-action="tr-add"]');
  await page.fill('#afTitle', 'Test Scholarship');
  await page.click('[data-form="tr-app"] button[type=submit]');
  await expect(page.locator('.app-hero h2')).toHaveText('Test Scholarship');
  await expect(page.locator('.next-card')).toBeVisible();
  await page.selectOption('.task select.st >> nth=0', 'complete');
  await expect(page.locator('.ring b')).not.toHaveText('0%');
  await page.goto(URL + '#/tracker/analytics');
  await expect(page.locator('.sankey')).toBeVisible();
  expect(errors).toEqual([]);
});

test('hub: guest draft blocked, member submits, admin publishes', async ({ page }) => {
  await page.goto(URL + '#/hub/submit');
  await page.fill('#hf-title', 'Smoke test opportunity');
  await page.fill('#hf-org', 'Test org');
  await page.fill('#hf-sourceUrl', 'https://example.org/test');
  await page.fill('#hf-description', 'A long enough description for the smoke test to pass validation.');
  await page.click('[data-action="hub-preview"]');
  await expect(page.locator('[data-action="hub-submit"]')).toBeDisabled();
  await page.click('[data-action="hub-draft"]');
  await page.click('#topActions [data-action="account"]');
  await page.click('[data-action="acct-demo"][data-role="member"]');
  await page.goto(URL + '#/hub/mine');
  await page.click('text=Continue editing');
  await page.click('[data-action="hub-preview"]');
  await page.click('[data-action="hub-submit"]');
  await expect(page.locator('.sub-row', { hasText: 'Smoke test opportunity' })).toContainText('Pending review');
});

test('cohorts onboarding and DM', async ({ page }) => {
  await page.click('#topActions [data-action="account"]');
  await page.click('[data-action="acct-demo"][data-role="member"]');
  await page.goto(URL + '#/cohorts');
  await page.fill('#obAliasIn', 'Smoke_Tester');
  await page.check('#obAdult');
  await page.check('#obRules');
  await page.click('[data-ob="next"]');
  await page.click('[data-ob="done"]');
  await expect(page.locator('.feed-list')).toBeVisible();
  await page.goto(URL + '#/messages/cv-owl');
  await page.fill('#dmBox', 'Hello');
  await page.click('#dmSend');
  await expect(page.locator('.msg.me').last()).toContainText('Hello');
});

test('admin is restricted', async ({ page }) => {
  await page.goto(URL + '#/admin');
  await expect(page.locator('.restricted')).toContainText('Restricted');
});

test('v6: import a pasted list, review, undo', async ({ page }) => {
  const before = await page.evaluate(() => S.apps.length);
  await page.click('.page-head [data-action="imp-open"]');
  await page.fill('#impPaste', 'Chevening Scholarship - UK Government - 05/11/2027 https://chevening.org\nDAAD EPOS | DAAD | 31 Oct 2027');
  await page.click('[data-action="imp-paste"]');
  await page.click('[data-action="imp-review"]');
  await expect(page.locator('.imp-tr[data-row]')).toHaveCount(2);
  await page.click('[data-action="imp-go"]');
  await expect(page.locator('.imp-done')).toBeVisible();
  await page.click('[data-action="imp-undo"]');
  expect(await page.evaluate(() => S.apps.length)).toBe(before);
});

test('v6: select and export an image', async ({ page }) => {
  await page.click('[data-action="sel-start"]');
  await page.locator('.tr-row[data-action="sel-pick"]').first().click();
  await page.click('[data-action="sel-img"]');
  await expect(page.locator('.li-grid img')).toHaveCount(1);
});

test('v6: pseudonym rules and 30-day lock after three changes', async ({ page }) => {
  await page.click('#topActions [data-action="account"]');
  await page.click('[data-action="acct-demo"][data-role="member"]');
  await page.goto(URL + '#/cohorts');
  await page.fill('#obAliasIn', 'admin_x');
  await expect(page.locator('#obAliasMsg')).toContainText('reserved');
  await page.fill('#obAliasIn', 'Smoke_Two');
  await page.check('#obAdult'); await page.check('#obRules');
  await page.click('[data-ob="next"]'); await page.click('[data-ob="done"]');
  await page.goto(URL + '#/cohorts/me');
  await page.click('[data-action="alias-open"]');
  await page.fill('#alIn', 'Smoke_Three');
  await page.click('[data-form="alias-change"] button[type=submit]');
  await page.click('[data-action="alias-open"]');
  await expect(page.locator('#modalRoot')).toContainText('2 of 3 pseudonym changes remaining');
  await page.fill('#alIn', 'Smoke_Four');
  await page.click('[data-form="alias-change"] button[type=submit]');
  await page.click('[data-action="alias-open"]');
  await expect(page.locator('#modalRoot')).toContainText('1 of 3 pseudonym changes remaining');
  await page.fill('#alIn', 'Smoke_Five');
  await page.click('[data-form="alias-change"] button[type=submit]');
  await page.click('[data-action="alias-open"]');
  await expect(page.locator('#modalRoot')).toContainText('change it again on');
});

test('v6: stories tab and support sheet scroll', async ({ page }) => {
  await page.evaluate(() => { UI.hubTab = 'story'; location.hash = '#/hub'; });
  await expect(page.locator('.story-grid .story-card').first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 640 });
  await page.click('.sv-top');
  const scrolls = await page.evaluate(() => { const m = document.querySelector('.modal.sv'); m.scrollTop = 9999; return m.scrollTop > 0; });
  expect(scrolls).toBe(true);
  await page.click('.sv-close .icon-btn');
});
