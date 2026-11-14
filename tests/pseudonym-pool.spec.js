const { test, expect } = require('@playwright/test');
const { serve } = require('./serve.cjs');
const HOST = 'https://scholarsgram.vercel.app';
test.beforeEach(async ({ context }) => serve(context));

test('curated pseudonyms are reachable and valid under existing checks', async ({ page }) => {
  await page.goto(HOST);
  const result = await page.evaluate(() => {
    const previous = Math.random;
    try {
      return CURATED_ALIASES.map(name => {
        const index = ALIAS_TICKETS.indexOf(name);
        let calls = 0;
        Math.random = () => (++calls === 1 ? 0 : (index + .5) / ALIAS_TICKETS.length);
        return { expected: name, generated: genAlias(), valid: aliasCheck(name).ok };
      });
    } finally { Math.random = previous; }
  });
  expect(result).toHaveLength(23);
  for (const item of result) {
    expect(item.generated).toBe(item.expected);
    expect(item.valid, item.expected).toBe(true);
  }
});

test('StarGirl and StarBoy have increased weight without using gender or location', async ({ page }) => {
  await page.goto(HOST);
  const stats = await page.evaluate(() => ({
    girl: ALIAS_TICKETS.filter(n => n === 'StarGirl').length,
    boy: ALIAS_TICKETS.filter(n => n === 'StarBoy').length,
    normal: ALIAS_TICKETS.filter(n => n === 'OgaKPI').length,
    hasLegacyFallback: genAlias.toString().includes('ADJ') && genAlias.toString().includes('NOUN')
  }));
  expect(stats.girl).toBeGreaterThan(stats.normal);
  expect(stats.boy).toBeGreaterThan(stats.normal);
  expect(stats.girl).toBe(stats.boy);
  expect(stats.hasLegacyFallback).toBe(true);
});

test('generated names still use the existing alias validation and dice flow', async ({ page }) => {
  await page.goto(HOST);
  const state = await page.evaluate(() => {
    const names = Array.from({ length: 100 }, () => genAlias());
    return { valid: names.every(name => aliasCheck(name).ok),
      diceUsesGenerator: rollDice.toString().includes('genAlias()'),
      rerollUsesGenerator: rollAliasUI.toString().includes('rollDice('),
      hasAvailabilityCheck: typeof aliasCheck === 'function' };
  });
  expect(state).toEqual({ valid: true, diceUsesGenerator: true, rerollUsesGenerator: true, hasAvailabilityCheck: true });
});
