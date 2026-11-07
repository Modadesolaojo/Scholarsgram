const { test, expect } = require('@playwright/test');
const { mockAuth } = require('./auth-mock.cjs');
const HOST = 'https://scholarsgram.vercel.app';
async function login(page) {
  await page.goto(HOST); await page.locator('.ld-cta [data-action="land-signin"]').click();
  // Wait for the existing delayed modal autofocus before typing into either field.
  await expect(page.locator('#acEmail')).toBeFocused();
  await page.fill('#acEmail','tester@example.test');
  await page.fill('#pw-password','Correct123');
  await page.locator('[data-form="auth-login"] button[type="submit"]').click();
  try { await expect.poll(() => page.evaluate(() => signedIn())).toBe(true); }
  catch (error) {
    const diagnostic = await page.evaluate(() => ({
      calls: window.__authCalls.map(c=>c.method),
      submittedExpectedPassword: window.__authCalls.filter(c=>c.method==='signInWithPassword').map(c=>c.args.password==='Correct123'),
      uiError: document.querySelector('#acErr')?.textContent,
      authReady: AUTH_SERVICE.ready, verified: authVerified(),
      profileLoaded: !!AUTH_SERVICE.profile, revision: AUTH_SERVICE.revision,
      sessionPresent: !!localStorage.getItem('test-sdk-session')
    }));
    error.message += '\nMock Auth diagnostic: ' + JSON.stringify(diagnostic);
    throw error;
  }
}
test.beforeEach(async ({context})=>mockAuth(context));
test('sign up requires consent, uses public metadata and shows real verification prompt without local auth',async({page})=>{
  await page.goto(HOST);await page.locator('.ld-cta [data-action="land-signin"]').click();
  // Drain the first modal's delayed autofocus before switching to another form.
  await expect(page.locator('#acEmail')).toBeFocused();
  await page.locator('[data-action="acct-mode"][data-m="signup"]').click();
  await expect(page.locator('#acEmail')).toBeFocused();
  await page.fill('#acEmail','tester@example.test');await page.fill('#pw-password','Correct123');await page.fill('#acName','New Owner');
  await page.locator('[data-form="auth-signup"] button[type="submit"]').click();
  await expect(page.locator('#acErr')).toContainText('Please confirm');
  await page.check('input[name="agree"]');await page.locator('[data-form="auth-signup"] button[type="submit"]').click();
  await expect(page.locator('#modalRoot')).toContainText('We sent a verification link');
  expect(await page.evaluate(()=>[signedIn(),S.account])).toEqual([false,null]);
  const call=await page.evaluate(()=>window.__authCalls.find(x=>x.method==='signUp'));
  expect(call.args.options).toEqual({emailRedirectTo:HOST+'/',data:{display_name:'New Owner',consent_version:await page.evaluate(()=>LEGAL_VERSION)}});
  await page.click('[data-action="acct-resend"]');
  expect(await page.evaluate(()=>window.__authCalls.some(x=>x.method==='resend'))).toBe(true);
  await page.evaluate(()=>window.__authEmit('SIGNED_IN'));
  await expect.poll(()=>page.evaluate(()=>signedIn())).toBe(true);
  await expect(page.locator('#modalRoot')).toContainText('Verified');
});
test('log in, own profile projection, eligibility RPC and display-name save; no Tracker uploads',async({page})=>{
  await login(page);
  await expect(page.locator('#landing')).toHaveCount(0);
  await page.locator('#topActions [data-action="account"]').click();
  await expect(page.locator('[data-form="acct-name"] input')).toHaveValue('Test Owner');
  await page.check('[data-change="acct-eligible"]');
  await expect.poll(()=>page.evaluate(()=>S.account?.eligible)).toBe(true);
  const rpc=await page.evaluate(()=>window.__authCalls.find(x=>x.method==='rpc'));
  expect(rpc.args).toEqual({name:'confirm_eligibility',args:{p_adult:true,p_guidelines:true}});
  await page.fill('[data-form="acct-name"] input','Edited Owner');
  await page.locator('[data-form="acct-name"] button').click();
  await expect.poll(()=>page.evaluate(()=>S.account?.name)).toBe('Edited Owner');
  expect(await page.evaluate(()=>window.__authCalls.filter(x=>x.method==='profile-update').map(x=>Object.keys(x.args)))).toEqual([['display_name']]);
  const columns=await page.evaluate(()=>window.__authCalls.filter(x=>x.method==='profile-select').map(x=>x.args));
  expect(columns.every(x=>!x.includes('user_id')&&!x.includes('email')&&!x.includes('*'))).toBe(true);
  expect(await page.evaluate(()=>window.__authCalls.filter(x=>x.method==='from').map(x=>x.args))).not.toContain('applications');
  await expect(page.locator('[data-action="acct-merge"]')).toBeDisabled();
  await page.evaluate(()=>{closeModal();ACTIONS['tr-name']();});
  await page.fill('[data-form="tr-name"] input[name="name"]','Tracker Owner');
  await page.locator('[data-form="tr-name"] button[type="submit"]').click();
  await expect.poll(()=>page.evaluate(()=>S.account?.name)).toBe('Tracker Owner');
});
test('wrong password uses exactly one generic message',async({page})=>{
  await page.goto(HOST);await page.locator('.ld-cta [data-action="land-signin"]').click();
  await page.fill('#acEmail','unknown@example.test');await page.fill('#pw-password','Wrong1234');
  await page.locator('[data-form="auth-login"] button[type="submit"]').click();
  await expect(page.locator('#acErr')).toHaveText('Incorrect email or password.');
  expect(await page.evaluate(()=>signedIn())).toBe(false);
});
test('forgot password success and provider failure show identical sent screen',async({page,context})=>{
  for(const resetError of [false,true]){
    await context.addInitScript(v=>window.__authOptions={resetError:v},resetError);
    await page.goto(HOST);await page.locator('.ld-cta [data-action="land-signin"]').click();
    await page.click('[data-action="acct-mode"][data-m="forgot"]');await page.fill('#acEmail','unknown@example.test');
    await page.locator('[data-form="auth-forgot"] button[type="submit"]').click();
    expect(await page.evaluate(()=>window.__authCalls.find(c=>c.method==='resetPasswordForEmail').args[1])).toEqual({redirectTo:HOST+'/#/auth/recovery'});
    await expect(page.locator('#modalRoot')).toContainText('If an account exists for');
    await expect(page.locator('#modalRoot')).toContainText('a reset link is on its way');
  }
});
test('PASSWORD_RECOVERY opens existing reset form and updateUser completes the flow',async({page})=>{
  await page.goto(HOST);await page.evaluate(()=>window.__authEmit('PASSWORD_RECOVERY'));
  await expect(page).toHaveURL(HOST+'/#/auth/recovery');
  await expect(page.locator('[data-form="auth-reset"]')).toBeVisible();
  await page.fill('#pw-p1','Changed123');await page.fill('#pw-p2','Changed123');
  await page.locator('[data-form="auth-reset"] button[type="submit"]').click();
  await expect(page.locator('[data-form="auth-login"]')).toBeVisible();
  expect(await page.evaluate(()=>window.__authCalls.some(x=>x.method==='updateUser'))).toBe(true);
  expect(await page.evaluate(()=>signedIn())).toBe(false);
});
test('SDK session survives refresh and a confirmed sign-out preserves all guest data and documents',async({page})=>{
  await login(page);
  await page.evaluate(async()=>{
    S.apps=[{id:'local-real',title:'Private application',category:'general',status:'withdrawn',priority:2,createdAt:1,updatedAt:1,pipeline:[{id:'completed',status:'complete'}],notes:'Private notes'}];
    S.hubSubs=[{id:'draft-real',owner:'guest',status:'draft',type:'opportunity',fields:{title:'Private draft'}}];
    S.apps.forEach(a=>trackerAppDefaults(a));
    persist();await docs.add(new File(['original document bytes'],'local.txt',{type:'text/plain'}),'local-real');
  });
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem(STORE)).apps.length)).toBe(1);
  const saved=await page.evaluate(()=>({apps:S.apps,drafts:S.hubSubs}));
  await page.reload();await expect.poll(()=>page.evaluate(()=>signedIn())).toBe(true);
  await expect(page.locator('#landing')).toHaveCount(0);
  await page.locator('#topActions [data-action="account"]').click();await page.click('[data-action="acct-signout"]');await page.click('[data-action="confirm-ok"]');
  await expect(page.locator('#landing')).toHaveCount(1);expect(await page.evaluate(()=>signedIn())).toBe(false);
  expect(await page.evaluate(()=>({apps:S.apps,drafts:S.hubSubs}))).toEqual(saved);
  expect(await page.evaluate(async()=> (await docs.get((await docs.list())[0].id)).blob.text())).toBe('original document bytes');
  await page.reload();expect(await page.evaluate(()=>signedIn())).toBe(false);
});
test('unverified SDK storage cannot authenticate a root visit',async({page,context})=>{
  await context.addInitScript(()=>window.__authOptions={session:true,invalidUser:true});
  await page.goto(HOST);await expect(page.locator('#landing')).toHaveCount(1);
  expect(await page.evaluate(()=>signedIn())).toBe(false);
});
test('cross-tab SIGNED_OUT uses public routing and sign-out failures retain the session',async({page,context})=>{
  await context.addInitScript(()=>window.__authOptions={signOutError:true});await login(page);
  await page.locator('#topActions [data-action="account"]').click();await page.click('[data-action="acct-signout"]');await page.click('[data-action="confirm-ok"]');
  await expect(page.locator('#toasts')).toContainText('Could not sign out');
  expect(await page.evaluate(()=>signedIn())).toBe(true);
  await page.evaluate(()=>window.__authEmit('SIGNED_OUT'));await expect(page.locator('#landing')).toHaveCount(1);
});

test('reset form refuses a password update without a verified recovery event',async({page})=>{
  await page.goto(HOST);await page.evaluate(()=>openAccount('reset'));
  await expect(page.locator('[data-form="auth-reset"] button[type="submit"]')).toBeDisabled();
  await page.evaluate(()=>FORMS['auth-reset'](document.querySelector('[data-form="auth-reset"]')));
  await expect(page.locator('#acErr')).toContainText('Open the reset link');
  expect(await page.evaluate(()=>window.__authCalls.some(x=>x.method==='updateUser'))).toBe(false);
});
test('partial public config keeps account controls disabled and guest app usable',async({page,context})=>{
  await context.route('**/config.js',route=>route.fulfill({contentType:'application/javascript',body:'window.SCHOLARSGRAM_CONFIG={url:"https://auth-test.supabase.co"};'}));
  await page.goto(HOST);await page.locator('.ld-cta [data-action="land-signin"]').click();
  await expect(page.locator('[data-form="auth-login"] button[type="submit"]')).toBeDisabled();
  expect(await page.evaluate(()=>authAvailable())).toBe(false);
  await page.keyboard.press('Escape');await page.locator('.ld-cta [data-action="land-start"]').click();
  await page.check('#ldConsent');await page.click('[data-action="land-go"]');await expect(page.locator('#landing')).toHaveCount(0);
});

test('profile read failure cannot crash Auth routing or fabricate a display profile',async({page,context})=>{
  await context.addInitScript(()=>window.__authOptions={profileError:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await login(page);
  await page.locator('#topActions [data-action="account"]').click();
  await expect(page.locator('#modalRoot')).toContainText('Verified');
  expect(await page.evaluate(()=>S.account)).toBeNull();
  await page.evaluate(()=>{closeModal();UI.hubTab='library';nav('#/hub');});
  await expect(page.locator('.lib-gate')).toBeVisible();
  expect(errors).toEqual([]);
});
