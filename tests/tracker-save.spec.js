const {test,expect} = require('@playwright/test');
const {serve} = require('./serve.cjs');

test.beforeEach(async ({context,page}) => {
  await serve(context);
  await context.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key,value) {
      if (window.blockTrackerStorage && this === localStorage && key === STORE) {
        throw new DOMException('Injected storage failure', window.blockTrackerStorage);
      }
      return write.call(this,key,value);
    };
  });
  await page.goto('https://scholarsgram.vercel.app');
  await page.locator('#splash').waitFor({state:'detached'});
  await page.evaluate(() => {
    S.started = true;
    S.consent = {data:LEGAL_VERSION,at:Date.now()};
    persist(true);
    nav('#/tracker');
  });
});

const warning = page => page.locator('#localSaveWarning');
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem(STORE)).apps);
async function create(page,title) {
  await page.locator('[data-action="tr-add"]:visible').first().click();
  await page.locator('#afTitle').fill(title);
  await page.locator('[data-form="tr-app"] button[type="submit"]').click();
  await expect(page).toHaveURL(/#\/tracker\/app\//);
}

test('quota failure on add keeps the application and offers backup and retry', async ({page}) => {
  await page.evaluate(() => {window.blockTrackerStorage = 'QuotaExceededError';});
  await create(page,'Recover this application');
  await expect(warning(page).getByRole('alert')).toContainText('could not be saved on this device');
  await expect(page.getByText('Application added',{exact:true})).toHaveCount(0);
  expect(await stored(page)).toHaveLength(0);
  await expect(page.locator('#main')).toContainText('Recover this application');
  const download = page.waitForEvent('download');
  await warning(page).getByRole('button',{name:'Backup (JSON)'}).click();
  expect((await download).suggestedFilename()).toMatch(/scholarsgram-backup/);
  await warning(page).getByRole('button',{name:'Retry save'}).click();
  await expect(warning(page)).toBeVisible();
  await page.evaluate(() => {window.blockTrackerStorage = false;});
  await warning(page).getByRole('button',{name:'Retry save'}).click();
  await expect(warning(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#main')).toContainText('Recover this application');
});

test('edit and status failures preserve the latest in-memory state and the prior durable copy', async ({page}) => {
  await create(page,'Original application');
  await page.evaluate(() => {window.blockTrackerStorage = 'SecurityError';});
  await page.locator('[data-action="tr-edit"]').click();
  await page.locator('#afTitle').fill('Edited application');
  await page.locator('[data-form="tr-app"] button[type="submit"]').click();
  await expect(warning(page)).toBeVisible();
  await expect(page.getByText('Saved',{exact:true})).toHaveCount(0);
  await page.evaluate(() => {
    trApi.setStatus(S.apps[0].id,'offer');
    window.dispatchEvent(new StorageEvent('storage',{key:STORE}));
    render();
  });
  await expect(warning(page)).toBeVisible();
  await expect(page.getByText('Status: Offer',{exact:true})).toHaveCount(0);
  expect(await stored(page)).toMatchObject([{title:'Original application'}]);
  await warning(page).getByRole('button',{name:'Retry save'}).evaluate(button => {
    window.blockTrackerStorage = false;
    button.click();
  });
  expect(await stored(page)).toMatchObject([{title:'Edited application',status:'offer'}]);
});

test('delayed failure is persistent and retry commits the newest offline changes', async ({context,page}) => {
  await create(page,'Offline application');
  // A removed landing node is not sufficient: its transition also controls
  // body.landing-on, which hides the entire workspace (including save warnings).
  // Finish that transition before installing a fake clock for delayed writes.
  await expect(page.locator('body')).not.toHaveClass(/landing-on/);
  await expect(page.locator('#main')).toBeVisible();
  await context.setOffline(true);
  await expect(page.locator('#main')).toBeVisible();
  await page.clock.install();
  await page.evaluate(() => {
    window.blockTrackerStorage = 'QuotaExceededError';
    S.apps[0].notes = 'First note';
    persist();
  });
  await page.clock.runFor(5000);
  await expect(warning(page)).toBeVisible();
  await page.evaluate(() => {
    S.apps[0].notes = 'Latest note';
    persist();
    render();
  });
  await expect(warning(page)).toBeVisible();
  await page.evaluate(() => {window.blockTrackerStorage = false;});
  await warning(page).getByRole('button',{name:'Retry save'}).click();
  await page.clock.runFor(5000);
  expect(await stored(page)).toMatchObject([{notes:'Latest note'}]);
  await expect(warning(page)).toHaveCount(0);
});
