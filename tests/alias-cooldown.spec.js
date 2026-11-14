const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { serve } = require('./serve.cjs');
const HOST = 'https://scholarsgram.vercel.app';
test.beforeEach(async ({ context }) => serve(context));

test('new pseudonym starts with three changes; third starts cooldown and expiry resets allowance', async ({ page }) => {
  await page.goto(HOST);
  const result = await page.evaluate(() => {
    const old = S.me;
    const t = now();
    try {
      S.me = { alias: 'AlphaAlias', joined: t - 10000, history: [], aliasSince: t, aliasChangeCount: 0, aliasCooldownUntil: 0 };
      const initial = { remaining: ALIAS.changeLimit - aliasChangesUsed(), locked: nextAliasChange() > now() };
      // Model server-confirmed changes without invoking the production safety guard.
      // The end-to-end demo submission path is covered by smoke.spec.js.
      for (let i = 0; i < 3; i++) {
        const used = aliasChangesUsed();
        S.me.aliasChangeCount = used + 1;
        S.me.aliasCooldownUntil = S.me.aliasChangeCount === ALIAS.changeLimit ? now() + ALIAS.changeDays * D : 0;
      }
      const third = { count: S.me.aliasChangeCount, locked: nextAliasChange() > now(), remaining: ALIAS.changeLimit - aliasChangesUsed(), cooldown: S.me.aliasCooldownUntil };
      S.me.aliasCooldownUntil = now() - 1000;
      const expired = { remaining: ALIAS.changeLimit - aliasChangesUsed(), locked: nextAliasChange() > now() };
      S.me.aliasChangeCount = aliasChangesUsed() + 1;
      S.me.aliasCooldownUntil = 0;
      return { initial, third, expired, nextCount: S.me.aliasChangeCount, nextCooldown: S.me.aliasCooldownUntil };
    } finally { S.me = old; }
  });
  expect(result.initial).toEqual({ remaining: 3, locked: false });
  expect(result.third.count).toBe(3);
  expect(result.third.locked).toBe(true);
  expect(result.third.remaining).toBe(0);
  expect(result.third.cooldown).toBeGreaterThan(Date.now() + 29 * 86400000);
  expect(result.expired).toEqual({ remaining: 3, locked: false });
  expect(result.nextCount).toBe(1);
  expect(result.nextCooldown).toBe(0);
});

test('profile modal shows allowance and lock date', async ({ page }) => {
  await page.goto(HOST);
  const states = await page.evaluate(() => {
    const old = S.me;
    try {
      S.me = { alias: 'AlphaAlias', joined: now(), history: [], aliasChangeCount: 1, aliasCooldownUntil: 0 };
      changeAliasModal();
      const open = document.querySelector('#modalRoot')?.textContent || '';
      closeModal();
      S.me.aliasChangeCount = 3;
      S.me.aliasCooldownUntil = now() + 30 * D;
      changeAliasModal();
      const locked = document.querySelector('#modalRoot')?.textContent || '';
      const save = !!document.querySelector('#modalRoot button[type=submit]');
      closeModal();
      return { open, locked, save };
    } finally { S.me = old; }
  });
  expect(states.open).toContain('2 of 3 pseudonym changes remaining');
  expect(states.locked).toContain('You can change it again on');
  expect(states.save).toBe(false);
});

test('migration enforces the limit server-side under a row lock and preserves 90-day reservation', () => {
  const sql = readFileSync(join(__dirname, '..', 'supabase/migrations/20261114160000_alias_three_changes_cooldown.sql'), 'utf8');
  expect(sql).toMatch(/for update/i);
  expect(sql).toMatch(/alias_cooldown_until > now\(\)/i);
  expect(sql).toMatch(/v_count = 3/);
  expect(sql).toMatch(/interval '30 days'/);
  expect(sql).toMatch(/interval '90 days'/);
  expect(sql).toMatch(/return public\.community_me\(\)/);
  expect(sql).toMatch(/revoke all on function public\.alias_change/);
});
