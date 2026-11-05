const { test, expect } = require('@playwright/test');
const { mockAuth } = require('./auth-mock.cjs');
const HOST = 'https://scholarsgram.vercel.app';
test.beforeEach(async ({context})=>mockAuth(context));
test('PKCE callback exchanges once, cleans code, and reload resumes the existing recovery form',async({page})=>{
  await page.goto(HOST+'/?code=one-use-fixture#/auth/recovery');
  await expect(page.locator('[data-form="auth-reset"]')).toBeVisible();
  await expect(page).toHaveURL(HOST+'/#/auth/recovery');
  expect(await page.evaluate(()=>window.__authCalls.filter(c=>c.method==='exchangeCodeForSession').length)).toBe(1);
  expect(await page.evaluate(()=>window.__authCalls.find(c=>c.method==='createClient').args.config.auth)).toMatchObject({flowType:'pkce',detectSessionInUrl:false});
  await page.reload();
  await expect(page.locator('[data-form="auth-reset"]')).toBeVisible();
  expect(await page.evaluate(()=>window.__authCalls.some(c=>c.method==='exchangeCodeForSession'))).toBe(false);
  await page.fill('#pw-p1','Changed123');await page.fill('#pw-p2','Changed123');
  await page.locator('[data-form="auth-reset"] button[type="submit"]').click();
  await expect(page.locator('[data-form="auth-login"]')).toBeVisible();
  expect(await page.evaluate(()=>sessionStorage.getItem(AUTH_RECOVERY_UI))).toBeNull();
  expect(await page.evaluate(()=>signedIn())).toBe(false);
});
test('reloading after a mocked PASSWORD_RECOVERY event preserves the reset screen',async({page})=>{
  await page.goto(HOST);await page.evaluate(()=>window.__authEmit('PASSWORD_RECOVERY'));
  await expect(page.locator('[data-form="auth-reset"]')).toBeVisible();
  await page.reload();await expect(page.locator('[data-form="auth-reset"]')).toBeVisible();
});
test('a route or UI marker cannot authenticate an invalid recovery session',async({page,context})=>{
  await context.addInitScript(()=>{window.__authOptions={session:true,invalidUser:true};sessionStorage.setItem('scholarsgram-recovery-ui','own-auth-user');});
  await page.goto(HOST+'/#/auth/recovery');
  await expect.poll(()=>page.evaluate(()=>AUTH_SERVICE.ready)).toBe(true);
  expect(await page.evaluate(()=>signedIn())).toBe(false);
  await page.evaluate(()=>openAccount('reset'));
  await expect(page.locator('[data-form="auth-reset"] button[type="submit"]')).toBeDisabled();
});
test('expired PKCE codes are removed and cannot enable a reset',async({page,context})=>{
  await context.addInitScript(()=>window.__authOptions={exchangeError:true});
  await page.goto(HOST+'/?code=expired-fixture#/auth/recovery');
  await expect.poll(()=>page.evaluate(()=>AUTH_SERVICE.ready)).toBe(true);
  await expect(page).toHaveURL(HOST+'/#/auth/recovery');
  expect(await page.evaluate(()=>[authVerified(),AUTH_SERVICE.recovery])).toEqual([false,false]);
  await page.reload();
  expect(await page.evaluate(()=>window.__authCalls.some(c=>c.method==='exchangeCodeForSession'))).toBe(false);
});
