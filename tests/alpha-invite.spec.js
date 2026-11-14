const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
test('admin Alpha invitation interface is restricted and collects name and email', () => {
  const js = read('js/admin.js');
  expect(js).toContain("['invitations', 'Alpha invitations', 'users']");
  expect(js).toContain("if (!isAdmin())");
  expect(js).toContain('data-form="adm-alpha-invite"');
  expect(js).toContain("FORMS['adm-alpha-invite']");
  expect(js).toContain("functions.invoke('alpha-invite'");
  expect(js).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
});
test('server rechecks verified admin authorization before invoking Auth invite', () => {
  const fn = read('supabase/functions/alpha-invite/index.ts');
  expect(fn).toContain('/auth/v1/user');
  expect(fn).toContain('email_confirmed_at');
  expect(fn).toContain('/rest/v1/rpc/admin_overview');
  expect(fn.indexOf('/rest/v1/rpc/admin_overview')).toBeLessThan(fn.indexOf('/auth/v1/invite'));
  expect(fn).toContain('data: { first_name: first }');
  expect(fn).not.toContain('console.log');
});
