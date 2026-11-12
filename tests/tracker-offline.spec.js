const { test, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { authSdkMock } = require('./auth-mock.cjs');
const { trackerServer, trackerSdk } = require('./tracker-sync-mock.cjs');

const root = path.resolve(__dirname, '..');
let origin, site;
test.beforeAll(async () => {
  execFileSync(process.execPath, ['tools/build_static.cjs'], { cwd: root, env: {
    ...process.env, SUPABASE_URL: 'https://auth-test.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock_only'
  } });
  const dist = path.join(root, 'dist', 'site');
  site = createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = pathname === '/' ? '/index.html' : pathname;
    if (!/^\/(?:index\.html|sw\.js|config\.js|(?:js|vendor|css|brand)\/[\w/.-]+)$/.test(file) || file.includes('..')) {
      res.writeHead(404).end(); return;
    }
    const types = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
    try {
      const body = file === '/vendor/supabase-2.119.0.js'
        ? '(' + authSdkMock.toString() + ')();(' + trackerSdk.toString() + ')();'
        : await readFile(path.join(dist, file.slice(1)));
      res.writeHead(200, {'Content-Type':types[path.extname(file)] || 'application/octet-stream'}).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => site.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + site.address().port;
});
test.afterAll(async () => {
  if (site) await new Promise(resolve => { site.close(resolve); site.closeAllConnections(); });
});

async function setupAccount(context, server, session) {
  await context.addInitScript(session => { window.__authOptions = {session,userId:'account-a'}; }, session);
  await context.exposeBinding('__trackerApi', (_, query) => server.api(query));
}
async function visit(context, server, session) {
  await setupAccount(context, server, session);
  const page = await context.newPage();
  await page.goto(origin + '/#/tracker');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.locator('#splash').waitFor({state:'detached'});
  return page;
}
async function createApplication(page, title) {
  await page.locator('[data-action="tr-add"]:visible').first().click();
  await page.locator('#afTitle').fill(title);
  await page.locator('[data-form="tr-app"] button[type="submit"]').click();
  await expect(page).toHaveURL(/#\/tracker\/app\//);
  return page.evaluate(()=>route().id);
}

test('cached app shell and account queue survive offline reload and reopen', async ({ context }) => {
  const server = trackerServer();
  const original = server.db('account-a').apps;
  for (const [id,title] of [['read-only-origin','Downloaded application'],['delete-origin','Delete offline']]) original.push({
    id,local_id:id,title,org:'Test university',category:'admission',status:'preparing',priority:2,
    cycle_year:2027,attempt:1,status_history:[],revision:1,tracker_write_pending:false,
    created_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-01T00:00:00Z'
  });
  let page = await visit(context,server,true);
  await expect(page.getByText('Downloaded application',{exact:true}).first()).toBeVisible();
  await expect(page.locator('.page-sub .sync-chip')).toHaveText('Synced');
  await page.evaluate(()=>{S.consent={data:LEGAL_VERSION,at:now()-1000};persist(true);});
  await page.evaluate(()=>openAccount('account'));
  await page.getByRole('button',{name:'Review and merge records'}).click();
  await page.locator('[name="syncNew"]').check();
  await page.getByRole('button',{name:'Merge selected'}).click();
  await expect(page.locator('[data-form="acct-merge"]')).toHaveCount(0);
  const prior = server.calls.filter(q=>q.op!=='select').length;
  await context.setOffline(true);
  await page.evaluate(async () => {
    trApi.save({notes:'Offline note'},'read-only-origin');
    trApi.setStatus('read-only-origin','submitted');
    trApi.remove('delete-origin',{cloudConfirmed:true});
    await docs.add(new File(['offline document'],'offline.txt'),'read-only-origin');
  });
  await page.reload();
  await expect(page.locator('.page-sub .sync-chip')).toHaveText('Waiting to sync');
  const created = await createApplication(page,'Created offline');
  await page.goto(origin + '/#/tracker');
  await page.reload();
  await expect(page.locator('.page-sub .sync-chip')).toHaveText('Waiting to sync');
  expect(await page.evaluate(id=>[signedIn(),appById(id)?.title,appById('read-only-origin')?.notes,appById('read-only-origin')?.status,!!appById('delete-origin')],created))
    .toEqual([false,'Created offline','Offline note','submitted',false]);
  await page.close();
  page = await context.newPage();
  await page.goto(origin + '/#/tracker');
  await expect(page.locator('.page-sub .sync-chip')).toHaveText('Waiting to sync');
  expect(server.calls.filter(q=>q.op!=='select')).toHaveLength(prior);
  await context.setOffline(false);
  await expect.poll(()=>server.db('account-a').apps.filter(a=>!a.tracker_write_pending).map(a=>[a.title,a.status,a.notes]).sort()).toEqual([
    ['Created offline','planning',null],['Downloaded application','submitted','Offline note']
  ]);
  await expect(page.locator('.page-sub .sync-chip')).toHaveText('Synced');
  expect(await page.evaluate(async()=> (await docs.get((await docs.list())[0].id)).blob.text())).toBe('offline document');
});

test('guest Tracker saves and reloads offline without account access', async ({ context }) => {
  const server = trackerServer(), page = await visit(context,server,false);
  await page.locator('#ldConsent').check();
  await page.locator('[data-action="land-skip"]').click();
  await expect(page.locator('#landing')).toHaveCount(0);
  await context.setOffline(true);
  const id = await createApplication(page,'Guest offline application');
  await page.reload();
  await expect(page.getByRole('heading',{name:'Guest offline application'})).toBeVisible();
  await page.evaluate(id=>trApi.remove(id),id);
  await page.reload();
  expect(await page.evaluate(id=>!!appById(id),id)).toBe(false);
  expect(server.calls).toEqual([]);
});
