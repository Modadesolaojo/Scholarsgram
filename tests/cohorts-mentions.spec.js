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
  await page.click('#topActions [data-action="account"]');
  await page.click('[data-action="acct-demo"][data-role="member"]');
  await page.goto(URL + '#/cohorts');
  await page.fill('#obAliasIn', 'Smoke_Tester');
  await page.check('#obAdult');
  await page.check('#obRules');
  await page.click('[data-ob="next"]');
  await page.click('[data-ob="done"]');
  await expect(page.locator('.feed-list')).toBeVisible();
});

test('typing @ in a Cohorts post suggests known pseudonyms and inserts selection', async ({ page }) => {
  await page.click('[data-action="compose"]');
  await page.fill('#pBody', 'Thank you @Steady');
  await expect(page.locator('#cohortMentionPicker [data-mention-name="SteadyOwl14"]')).toBeVisible();
  await page.click('#cohortMentionPicker [data-mention-name="SteadyOwl14"]');
  await expect(page.locator('#pBody')).toHaveValue('Thank you @SteadyOwl14 ');
  await expect(page.locator('#cohortMentionPicker')).toHaveCount(0);
});

test('mention rendering links only known aliases and escapes untrusted text', async ({ page }) => {
  const result = await page.evaluate(() => ({
    known: mentionTextHTML('Hello @SteadyOwl14'),
    unknown: mentionTextHTML('Hello @DoesNotExist123'),
    escaped: mentionTextHTML('<script>alert(1)</script>')
  }));
  expect(result.known).toContain('data-action="profile"');
  expect(result.known).toContain('data-alias="SteadyOwl14"');
  expect(result.unknown).not.toContain('data-action="profile"');
  expect(result.escaped).not.toContain('<script>');
});

test('mention picker closes on Escape without changing text', async ({ page }) => {
  await page.click('[data-action="compose"]');
  await page.fill('#pBody', '@Steady');
  await expect(page.locator('#cohortMentionPicker')).toBeVisible();
  await page.press('#pBody', 'Escape');
  await expect(page.locator('#cohortMentionPicker')).toHaveCount(0);
  await expect(page.locator('#pBody')).toHaveValue('@Steady');
});
