const { test, expect } = require('@playwright/test');
const { serve } = require('./serve.cjs');
test('vendored SDK uses the publishable key and real Auth/profile HTTP call shapes',async({page,context})=>{
  await serve(context);
  await context.route('**/config.js',route=>route.fulfill({contentType:'application/javascript',body:'window.SCHOLARSGRAM_CONFIG={url:"https://auth-sdk.supabase.co",publishableKey:"sb_publishable_http_fixture"};'}));
  const user={id:'00000000-0000-4000-8000-000000000001',email:'sdk@example.test',aud:'authenticated',role:'authenticated',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{provider:'email',providers:['email']},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
  const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const access=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})+'.fixture';
  const seen=[];
  await context.route('https://auth-sdk.supabase.co/**',async route=>{
    const r=route.request(),url=new URL(r.url());seen.push({path:url.pathname,key:r.headers().apikey,query:url.search});
    const headers={'access-control-allow-origin':'*'};
    if(r.method()==='OPTIONS')return route.fulfill({status:200,headers:{...headers,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
    if(url.pathname==='/auth/v1/token')return route.fulfill({contentType:'application/json',headers,body:JSON.stringify({access_token:access,refresh_token:'test-refresh',token_type:'bearer',expires_in:3600,user})});
    if(url.pathname==='/auth/v1/user')return route.fulfill({contentType:'application/json',headers,body:JSON.stringify(user)});
    if(url.pathname==='/rest/v1/profiles')return route.fulfill({contentType:'application/json',headers,body:JSON.stringify([{display_name:'SDK Owner',role:'member',eligible_at:null,adult_confirmed_at:null,guidelines_accepted_at:null,terms_version:'2026-11-04',consented_at:'2026-01-01'}])});
    return route.fulfill({status:404,headers,body:'{}'});
  });
  await page.goto('https://scholarsgram.vercel.app/');
  await page.locator('.ld-cta [data-action="land-signin"]').click();await page.fill('#acEmail',user.email);await page.fill('#pw-password','Correct123');
  await page.locator('[data-form="auth-login"] button[type="submit"]').click();
  await expect.poll(()=>page.evaluate(()=>signedIn())).toBe(true);
  await expect.poll(()=>page.evaluate(()=>S.account?.name)).toBe('SDK Owner');
  expect(seen.filter(r=>r.path!=='/auth/v1/logout').every(r=>r.key==='sb_publishable_http_fixture')).toBe(true);
  expect(seen.some(r=>r.path==='/auth/v1/token')).toBe(true);
  const profile=seen.find(r=>r.path==='/rest/v1/profiles');expect(profile).toBeTruthy();
  expect(new URLSearchParams(profile.query).get('select')).not.toContain('user_id');
});
