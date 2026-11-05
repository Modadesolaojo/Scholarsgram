const { test, expect } = require('@playwright/test');
const crypto = require('node:crypto');
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_PUBLISHABLE_KEY;
const email = process.env.TEST_SUPABASE_EMAIL;
test('real test-project Auth: signup and email request endpoints',async({request})=>{
  test.skip(!url||!key||!email,'Provide the test URL, publishable key and a throwaway email. Email verification/recovery link completion is checked manually.');
  const password = crypto.randomBytes(24).toString('base64url') + 'A1';
  const headers = {apikey:key,'Content-Type':'application/json'};
  const signup = await request.post(url+'/auth/v1/signup',{headers,data:{email,password,data:{display_name:'Auth smoke',consent_version:'2026-11-04'}}});
  expect(signup.ok(),'Test-project signup must succeed; use an unused throwaway email').toBe(true);
  const result = await signup.json();
  expect(result.access_token,'Confirm email must be enabled').toBeUndefined();
  const resend = await request.post(url+'/auth/v1/resend',{headers,data:{type:'signup',email}});
  expect([200,429]).toContain(resend.status());
  const recovery = await request.post(url+'/auth/v1/recover',{headers,data:{email}});
  expect([200,429]).toContain(recovery.status());
});
