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
test('log in, own profile projection, eligibility RPC and display-name save; no automatic Tracker uploads',async({page})=>{
  await login(page);
  await expect(page.locator('#landing')).toHaveCount(0);
  await page.locator('#topActions [data-action="account"]').click();
  await expect(page.locator('[data-form="acct-name"] input')).toHaveValue('Test Owner');
  await page.check('[data-change="acct-eligible"]');
  await expect.poll(()=>page.evaluate(()=>S.account?.eligible)).toBe(true);
  const rpc=await page.evaluate(()=>window.__authCalls.find(x=>x.method==='rpc'&&x.args.name==='confirm_eligibility'));
  expect(rpc.args).toEqual({name:'confirm_eligibility',args:{p_adult:true,p_guidelines:true}});
  await page.fill('[data-form="acct-name"] input','Edited Owner');
  await page.locator('[data-form="acct-name"] button').click();
  await expect.poll(()=>page.evaluate(()=>S.account?.name)).toBe('Edited Owner');
  expect(await page.evaluate(()=>window.__authCalls.filter(x=>x.method==='profile-update').map(x=>Object.keys(x.args)))).toEqual([['display_name']]);
  const columns=await page.evaluate(()=>window.__authCalls.filter(x=>x.method==='profile-select').map(x=>x.args));
  expect(columns.every(x=>!x.includes('user_id')&&!x.includes('email')&&!x.includes('*'))).toBe(true);
  expect(await page.evaluate(()=>window.__authCalls.filter(x=>x.method==='tracker-write'))).toEqual([]);
  await expect(page.locator('[data-action="acct-merge"]')).toBeEnabled();
  await page.locator('[data-action="acct-merge"]').click();
  await expect(page.locator('[name="syncNew"]')).not.toBeChecked();
  expect(await page.evaluate(()=>window.__authCalls.filter(x=>x.method==='tracker-write'))).toEqual([]);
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


for (const width of [1320, 390]) {
  test(`live Cohorts and Messages handle storage, RPC failures and account changes at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:900});
    await page.clock.install();
    await login(page);
    await page.evaluate(async () => {
      const client = AUTH_SERVICE.client;
      await client.rpc('confirm_eligibility', {p_adult:true,p_guidelines:true});
      AUTH_SERVICE.profile = await authLoadProfile(AUTH_SERVICE.user);
      authMirrorProfile();
      const cohort = {id:'cohort-test',type:'scholarship',name:'Test scholarship',org:'Test University',cycle:'2027',deadline:Date.UTC(2027,0,1),dist:[0,0,0,0,0],small:[false,false,false,false,false],members:0};
      const message = {id:'message-test',from:'QuietOwl14',body:'<img src=x onerror=alert(1)>',at:Date.now(),status:'sent',reactions:{}};
      const conversation = {id:'conversation-test',peer:'QuietOwl14',pid:'peer-test',status:'active',context:null,muted:false,unread:0,messages:[message]};
      const ok = data => ({data,error:null});
      const fail = {data:null,error:{code:'P0001',message:'Test connection failure'}};
      window.communityTest = {failList:true,failSend:true,joinCount:0,sent:[]};
      client.rpc = async (name, args) => {
        const state = window.communityTest;
        const firstOwner = AUTH_SERVICE.user?.id === 'own-auth-user';
        switch (name) {
          case 'community_me': return ok({alias:firstOwner?'TestOwl10':'OtherOwl20',public_id:'test-id',dm_pref:'all'});
          case 'cohorts_list': return ok([cohort]);
          case 'cohort_join': state.joinCount++; return ok({...cohort,mine:{stage:0,since:Date.now()}});
          case 'feed': case 'hub_list': case 'hub_my_submissions': case 'dm_blocked': return ok([]);
          case 'dm_list': return state.failList ? fail : ok(firstOwner ? [conversation] : []);
          case 'dm_messages': return ok({...conversation, messages:[message,...state.sent]});
          case 'dm_send':
            if (state.failSend) return fail;
            const sent = {...message,id:'sent-test',from:'@me',body:args.p_body};
            state.sent.push(sent);
            return ok(sent);
          default: throw new Error('Unexpected RPC in community fixture: ' + name);
        }
      };
      nav('#/cohorts/discover');
    });
    await expect(page.locator('#main').getByText('Test scholarship', {exact:true}).first()).toBeVisible();
    await page.locator('[data-action="quick-join"]').click();
    await expect(page).toHaveURL(/#\/cohorts\/c\/cohort-test$/);
    expect(await page.evaluate(() => window.communityTest.joinCount)).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage',{key:STORE})));
    await expect(page.locator('#main').getByText('Test scholarship', {exact:true}).first()).toBeVisible();
    await page.evaluate(() => nav('#/messages/conversation-test'));
    await expect(page.getByText(/Messages could not load/)).toBeVisible();
    await page.evaluate(() => { window.communityTest.failList = false; });
    await page.clock.fastForward(21000);
    await expect(page.locator('#dmMsgs')).toContainText('<img src=x onerror=alert(1)>');
    await expect(page.locator('#dmMsgs img[src="x"]')).toHaveCount(0);
    await expect(page.locator('.on-dot')).toHaveCount(0);
    await page.locator('#dmBox').fill('Keep my draft');
    await page.locator('#dmSend').click();
    await expect(page.getByText('Test connection failure', {exact:true})).toBeVisible();
    await expect(page.locator('#dmBox')).toHaveValue('Keep my draft');
    await expect(page.locator('#dmMsgs')).not.toContainText('Keep my draft');
    await page.evaluate(() => { window.communityTest.failSend = false; });
    await page.locator('#dmSend').click();
    await expect(page.locator('#dmMsgs')).toContainText('Keep my draft');
    await expect(page.locator('#dmBox')).toHaveValue('');
    await page.evaluate(() => window.__authSwitch('second-owner'));
    await expect.poll(() => page.evaluate(() => AUTH_SERVICE.user?.id)).toBe('second-owner');
    await expect(page.getByText('QuietOwl14', {exact:true})).toHaveCount(0);
    expect(await page.evaluate(() => [S.dm.convs.length,Object.keys(UI.drafts).length])).toEqual([0,0]);
  });
}
