const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('beta welcome is sent only after the successful beta join RPC', () => {
  const js = read('js/beta.js');
  const join = js.slice(js.indexOf("'beta-join':"), js.indexOf("'beta-leave':"));
  expect(join.indexOf("hubCloud.rpc('beta_join')")).toBeGreaterThan(-1);
  expect(join.indexOf("functions.invoke('beta-welcome'")).toBeGreaterThan(join.indexOf("hubCloud.rpc('beta_join')"));
  expect(join).toContain('if (!CONFIG.demo');
});

test('beta welcome is private, verified, idempotent and uses server-only Brevo credentials', () => {
  const fn = read('supabase/functions/beta-welcome/index.ts');
  const sql = read('supabase/migrations/20261114180000_beta_welcome_email.sql');
  expect(fn).toContain('email_confirmed_at');
  expect(fn).toContain("env('BREVO_API_KEY')");
  expect(fn).toContain('/rest/v1/rpc/beta_welcome_claim');
  expect(fn).toContain('https://api.brevo.com/v3/smtp/email');
  expect(fn).not.toContain('console.log');
  expect(sql).toContain('user_id uuid primary key');
  expect(sql).toContain('beta_opt_in_at is not null');
  expect(sql).toContain("status in ('sending','sent','failed')");
  expect(sql).toContain('enable row level security');
  expect(sql).toContain('grant execute on function public.beta_welcome_claim(uuid) to service_role');
});
