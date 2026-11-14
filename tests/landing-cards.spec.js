const {test,expect}=require('@playwright/test');
const {mockAuth}=require('./auth-mock.cjs');
const host='https://scholarsgram.vercel.app';

for(const width of [1320,390]){
  test.describe('landing feature cards at '+width,()=>{
    test.use({viewport:{width,height:900},reducedMotion:'reduce'});
    test.beforeEach(async({context,page})=>{
      await mockAuth(context);
      await page.goto(host);
      await page.locator('#splash').waitFor({state:'detached'});
    });

    test('Tracker opens guest consent and all cards are visible with live labels',async({page})=>{
      for(const feature of ['Hub','Cohorts']){
        const card=page.getByRole('button',{name:'Open '+feature,exact:true});
        await expect(card).toBeVisible();
        await expect(card).toContainText('Live now');
      }
      const tracker=page.getByRole('button',{name:'Open Tracker',exact:true});
      await tracker.focus();
      await page.keyboard.press('Space');
      await expect(page.locator('#ldConsent')).not.toBeChecked();
      await expect(page.locator('[data-form="auth-login"]')).toHaveCount(0);
      await page.locator('[data-action="land-skip"]').click();
      await expect(page.locator('#ldErr')).toContainText('Please confirm');
      await page.locator('#ldConsent').check();
      await page.locator('[data-action="land-go"]').click();
      await expect(page).toHaveURL(host+'/#/tracker');
      expect(await page.evaluate(()=>[hasCurrentConsent(),signedIn(),S.apps.length])).toEqual([true,false,0]);
    });

    for(const feature of ['Hub','Cohorts']){
      test(feature+' gates access and restores the route after login',async({page})=>{
        const card=page.getByRole('button',{name:'Open '+feature,exact:true});
        if(feature==='Hub') await card.click();
        else {await card.focus();await page.keyboard.press('Enter');}
        await expect(page).toHaveURL(host+'/');
        await expect(page.locator('#ldConsent')).toHaveCount(0);
        const form=page.locator('[data-form="auth-login"]');
        await expect(form).toBeVisible();
        await expect(page.locator('#acEmail')).toBeFocused();
        await page.locator('#acEmail').fill('tester@example.test');
        await page.locator('#pw-password').fill('Correct123');
        await form.locator('button[type="submit"]').click();
        await expect(page).toHaveURL(host+'/#/'+feature.toLowerCase());
        expect(await page.evaluate(()=>signedIn())).toBe(true);
      });
    }
  });
}
