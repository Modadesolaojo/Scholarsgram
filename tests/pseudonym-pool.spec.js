const { test, expect } = require('@playwright/test');
const { serve } = require('./serve.cjs');
const HOST = 'https://scholarsgram.vercel.app';
test.beforeEach(async ({ context }) => serve(context));

test('curated specials remain reachable, with equal StarGirl/StarBoy alpha boosts', async ({ page }) => {
  await page.goto(HOST);
  const result = await page.evaluate(() => ({
    names: CURATED_ALIASES,
    girl: ALIAS_TICKETS.filter(x => x === 'StarGirl').length,
    boy: ALIAS_TICKETS.filter(x => x === 'StarBoy').length,
    ordinary: ALIAS_TICKETS.filter(x => x === 'OgaKPI').length
  }));
  expect(result.names).toEqual(expect.arrayContaining(['StarGirl', 'StarBoy', 'OgaKPI',
    'NoMoreUrgent2k', 'WeGoMakeAm', 'MushinUltra', 'CVMinister', 'JapaLoading',
    'SoftLifePending', 'CEOofEOD', 'MadamDeliverables', 'ChairmanOfExcel',
    'SapaCannotWin', 'YabaToYale', 'MushinToMars', 'GraceAndData', 'VisaLoading',
    'OgaDeadline', 'ResumeGoblin', 'CorporateSideQuest', 'GrantGoblin',
    'BrooklynOrbit', 'OfferLetterEra']));
  expect(result.girl).toBeGreaterThan(result.ordinary);
  expect(result.boy).toBe(result.girl);
});

test('naming patterns create real combinations, not only a fixed list', async ({ page }) => {
  await page.goto(HOST);
  const result = await page.evaluate(() => {
    const original = Math.random;
    try {
      Math.random = () => 0;
      return { examples: ALIAS_PATTERNS.map(pattern => pattern()),
        count: ALIAS_PATTERNS.length, parts: ALIAS_PARTS };
    } finally { Math.random = original; }
  });
  expect(result.count).toBeGreaterThanOrEqual(5);
  expect(result.examples).toContain('OshodiToOxford');
  expect(result.examples).toContain('BrooklynToOxford');
  expect(result.examples).toContain('OgaofScholarships');
  expect(result.examples).toContain('CGPAGuru');
  expect(result.examples).toContain('5.0Scholar');
  expect(result.parts.naijaPlaces).toContain('Mushin');
  expect(result.parts.usPlaces).toContain('Queens');
});

test('generated names satisfy existing validation, without inferring user attributes', async ({ page }) => {
  await page.goto(HOST);
  const result = await page.evaluate(() => {
    const names = Array.from({ length: 1500 }, () => genAlias());
    return { invalid: names.filter(n => !aliasCheck(n).ok),
      tooLong: names.filter(n => n.length > 24),
      distinct: new Set(names).size,
      patterns: ALIAS_PATTERNS.length,
      generator: genAlias.toString() };
  });
  expect(result.invalid).toEqual([]);
  expect(result.tooLong).toEqual([]);
  expect(result.distinct).toBeGreaterThan(50);
  expect(result.generator).not.toMatch(/geolocation|navigator|gender|country|locale/i);
});

test('existing dice can reroll repeatedly before confirmation', async ({ page }) => {
  await page.goto(HOST);
  const result = await page.evaluate(() => ({
    dice: rollDice.toString(),
    ui: rollAliasUI.toString(),
    onboarding: onboarding.toString(),
    aliasChange: ACTIONS['alias-roll'].toString()
  }));
  expect(result.dice).toContain('genAlias()');
  expect(result.ui).toContain('rollDice(');
  expect(result.onboarding).toContain("k === 'roll'");
  expect(result.onboarding).toContain("k === 'next'");
  expect(result.aliasChange).toContain('genAlias()');
  expect(result.onboarding).not.toMatch(/rollCount|rollLimit|rollAttempts/);
});
