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

test('challenge: create, play, wait, then see the result', async ({ page, context }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await open(page, context);
  await page.evaluate(() => {
    const solo = hubCloud.rpc;
    const c = { id: 'c1', pack: 'gt_general', count: 10, mine: true, them: 'QuietKite', expiresAt: Date.now() + 1e8, finished: false, played: false, started: false, theyPlayed: false };
    window.challenge = c;
    hubCloud.rpc = async (name, args) => {
      if (name === 'mock_challenge_list') return [];
      if (name === 'mock_challenge_create') { window.sent = args; return c; }
      if (name === 'mock_challenge_get') return { ...c };
      if (name === 'mock_challenge_play') { const d = await solo('mock_start', { p_count: 10 }); return { ...d, leaves: 0, secondsLeft: 600 }; }
      if (name === 'mock_submit') { Object.assign(c, { played: true, started: true }); return { challenge: 'c1', total: 10, seconds: 30, leaves: 0, late: false }; }
      return solo(name, args);
    };
  });
  await page.fill('#mockAlias', 'QuietKite');
  await page.click('[data-action="mock-size"][data-v="10"]');
  await expect(page.locator('#mockAlias')).toHaveValue('QuietKite');
  await page.click('[data-action="mock-challenge"]');
  await expect(page.getByText('You challenged QuietKite')).toBeVisible();
  expect(await page.evaluate(() => window.sent.p_alias)).toBe('QuietKite');
  await page.click('[data-action="mock-play"]');
  await page.click('.mock-opt >> nth=0');
  await page.click('[data-action="mock-finish"]');
  await page.click('[data-action="confirm-ok"]');
  await expect(page.getByText('Your answers are in')).toBeVisible();
  await expect(page.locator('.mock-score')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/challenge-waiting.png' });
  await page.evaluate(() => Object.assign(window.challenge, { finished: true, outcome: 'won', you: { score: 8, seconds: 30, leaves: 0 }, their: { score: 6, seconds: 50, leaves: 1 }, questions: [], review: [] }));
  await page.evaluate(() => { mocks.view = null; render(); });
  await expect(page.locator('.mock-score')).toHaveText('You won');
  await page.screenshot({ path: 'test-results/challenge-won.png' });
  expect(errors).toEqual([]);
});

test('share a score to a cohort', async ({ page, context }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await open(page, context);
  await page.evaluate(() => {
    const solo = hubCloud.rpc;
    cohortCloud.load = () => {};
    hubCloud.rpc = async (name, args) => {
      if (name === 'mock_share_targets') return [{ id: 'room1', name: 'Graduate trainees 2027' }];
      if (name === 'mock_share') { window.shared = args; return null; }
      return solo(name, args);
    };
  });
  await page.click('[data-action="mock-size"][data-v="10"]');
  await page.click('[data-action="mock-start"]');
  await page.click('[data-action="mock-finish"]');
  await page.click('[data-action="confirm-ok"]');
  await page.click('[data-action="mock-share"]');
  await page.click('text=Graduate trainees 2027');
  await expect(page.getByText('Posted to your cohort')).toBeVisible();
  expect(await page.evaluate(() => window.shared)).toEqual({ p_id: 'a1', p_cohort: 'room1' });
  expect(errors).toEqual([]);
});

test('challenge from a chat', async ({ page, context }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await open(page, context);
  const id = '11111111-2222-3333-4444-555555555555';
  await page.evaluate(id => {
    hubCloud.rpc = async (name, args) => {
      if (name === 'mock_challenge_create') { window.sent = args; return { id }; }
      if (name === 'mock_challenge_get') return { id, pack: 'gt_general', count: 10, mine: true, them: 'QuietKite', expiresAt: Date.now() + 1e8, finished: false, played: false, started: false };
      return [];
    };
    S.me = S.me || { alias: 'TestOtter' };
    S.dm.convs = [{ id: 'cv1', peer: 'QuietKite', status: 'active', messages: [], lastReadAt: Date.now() }, ...S.dm.convs];
    nav('#/messages/cv1');
  }, id);
  await page.click('[data-action="mock-dm"]');
  await page.click('[data-action="mock-dm-size"][data-v="10"]');
  await page.screenshot({ path: 'test-results/chat-challenge-pick.png' });
  await page.click('[data-action="mock-dm-send"]');
  await expect(page.locator('.mock-dm-link')).toBeVisible();
  expect(await page.evaluate(() => window.sent)).toEqual({ p_pack: 'gt_general', p_count: 10, p_alias: 'QuietKite' });
  await page.screenshot({ path: 'test-results/chat-challenge-sent.png' });
  await page.click('.mock-dm-link');
  await expect(page.getByText('You challenged QuietKite')).toBeVisible();
  expect(errors).toEqual([]);
});
