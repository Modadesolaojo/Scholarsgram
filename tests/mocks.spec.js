// GT mocks screen, with the server calls stubbed (server rules are covered by supabase/tests/mocks_stage1_checks.sql).
const { test, expect } = require('@playwright/test');
const { serve } = require('./serve.cjs');

async function open(page, context) {
  await page.setViewportSize({ width: Number(process.env.VW || 1320), height: 844 });
  await serve(context);
  await page.goto('http://localhost/?demo=1');
  await page.evaluate(() => {
    S.started = true; S.consent = { data: LEGAL_VERSION, at: Date.now() };
    S.account = { id: 't1', email: 't@example.test', name: 'Tester', verified: true, eligible: true, adultConfirmed: true, betaAt: Date.now(), role: 'member' };
    S.flags.mocks = true;
    hubCloud.rpc = async (name, args) => {
      if (name === 'mock_start') return { attempt: 'a1', questions: Array.from({ length: args.p_count }, (_, i) => ({ id: 'q' + i, section: 'numerical', prompt: 'Question text ' + (i + 1), options: ['10', '20', '30', '40'] })) };
      if (name === 'mock_leave') return 1;
      return { score: 1, total: 10, seconds: 42, leaves: mocks.run.leaves, late: false, review: mocks.run.questions.map((q, i) => ({ id: q.id, answer: 0, yours: i ? null : 0, explanation: 'Because.' })) };
    };
    nav('#/hub/mocks'); render();
  });
}
const hide = (page, hidden) => page.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);

test('choose a size, answer and submit', async ({ page, context }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await open(page, context);
  await page.click('[data-action="mock-size"][data-v="10"]');
  await page.screenshot({ path: 'test-results/mocks-setup.png', fullPage: true });
  await page.click('[data-action="mock-start"]');
  await expect(page.locator('.mock-bar')).toContainText('Question 1 of 10');
  await page.click('.mock-opt >> nth=0');
  await expect(page.locator('.mock-opt >> nth=0')).toHaveAttribute('aria-checked', 'true');
  await page.screenshot({ path: 'test-results/mocks-question.png' });
  await page.click('[data-action="mock-finish"]');
  await page.click('[data-action="confirm-ok"]');
  await expect(page.locator('.mock-score')).toHaveText('1/10');
  await page.screenshot({ path: 'test-results/mocks-result.png' });
  expect(errors).toEqual([]);
});

test('second time leaving submits', async ({ page, context }) => {
  await open(page, context);
  await page.click('[data-action="mock-start"]');
  await expect(page.locator('.mock-bar')).toBeVisible();
  await hide(page, true); await hide(page, false);
  await expect(page.getByText('You left the mock')).toBeVisible();
  await page.click('[data-action="mock-resume"]');
  await hide(page, true); await hide(page, false);
  await expect(page.locator('.mock-score')).toBeVisible();
  await expect(page.getByText('left the screen 2 times')).toBeVisible();
});

test('chart fits the question and remains readable in review', async ({ page, context }) => {
  await open(page, context);
  await page.click('[data-action="mock-start"]');
  await page.evaluate(() => {
    Object.assign(mocks.run.questions[0], {
      prompt: 'Compare the two series.\nOrders · Placed / Filled\nA 80/72 · B 60/48',
      exhibit: { kind: 'bar', title: 'Orders', labels: ['A', 'B'], series: ['Placed', 'Filled'], values: [[80, 60], [72, 48]] }
    });
    render();
  });
  const chart = page.getByRole('img', { name: /Orders · Placed/ });
  await expect(chart).toBeVisible();
  expect((await chart.boundingBox()).height).toBeGreaterThan(130);
  await page.locator('.mock-opt').first().click();
  await page.click('[data-action="mock-finish"]');
  await page.click('[data-action="confirm-ok"]');
  await expect(page.locator('.mock-score')).toBeVisible();
  await expect(chart).toBeVisible();
  await expect(chart.locator('rect')).toHaveCount(4);
});
