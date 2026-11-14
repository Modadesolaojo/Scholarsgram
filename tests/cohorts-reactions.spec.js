const {test,expect}=require('@playwright/test');
const {mockAuth}=require('./auth-mock.cjs');
async function setup(page,context,width=1320) {
  await mockAuth(context,{session:true});
  await page.setViewportSize({width,height:900});
  await page.goto('https://scholarsgram.vercel.app');
  await page.locator('#splash').waitFor({state:'detached'});
  await page.evaluate(async()=>{
    await AUTH_SERVICE.client.rpc('confirm_eligibility',{p_adult:true,p_guidelines:true});
    AUTH_SERVICE.profile=await authLoadProfile(AUTH_SERVICE.user); authMirrorProfile();
    const cohort={id:'fixture',name:'Reaction cohort',type:'admission',general:true,dist:[0,0,0,0,0],small:[],mine:{stage:3}};
    const post={id:'p1',cohort:'fixture',title:'Reaction fixture',alias:'Peer',stage:0,kind:'Question',
      createdAt:Date.now(),mine:{helped:false,same:false,been:false},reactions:{helped:2,same:2,been:2},
      comments:[{id:'r1',alias:'Peer',stage:0,createdAt:Date.now(),body:'Fixture reply',helped:2,myHelped:false,replies:[]}]};
    const requests=[];
    window.reactionTest={post,requests,finish(i,fail=false){
      const {name,args,resolve}=requests[i];
      if(fail){resolve({data:null,error:{code:'P0001',message:'Failed'}});return;}
      if(name==='post_react'){
        const k=args.p_kind; post.reactions[k]+=Number(args.p_on)-Number(post.mine[k]);post.mine[k]=args.p_on;
        resolve({data:structuredClone(post),error:null});
      }else{
        const c=post.comments[0];c.helped+=Number(args.p_on)-Number(c.myHelped);c.myHelped=args.p_on;
        resolve({data:structuredClone(c),error:null});
      }
    }};
    AUTH_SERVICE.client.rpc=async(name,args)=>{
      if(name==='post_react'||name==='reply_helped')return new Promise(resolve=>requests.push({name,args,resolve}));
      return {data:structuredClone(name==='community_me'?{alias:'TestOwl'}:name==='cohorts_list'?[cohort]:name==='post_get'?post:name==='feed'?[post]:[]),error:null};
    };
    cohortCloud.seen={}; await cohortCloud.load(true); nav('#/cohorts/post/p1');
  });
  await expect(page.locator('.post.detail')).toBeVisible();
}
const button=(page,key)=>page.locator(key==='reply'?'[data-action="help-c"]':'[data-action="react"][data-k="'+key+'"]');
async function state(b,on,count){
  await expect(b).toHaveAttribute('aria-pressed',String(on));
  await expect(b).toHaveClass(on?/\bon\b/:/^(?!.*\bon\b)/);
  await expect(b.locator('.n')).toHaveText(String(count));
}
const length=page=>page.evaluate(()=>reactionTest.requests.length);

for(const width of [1320,390])test('all reactions update before confirmation at '+width,async({page,context})=>{
  await setup(page,context,width);
  for(const [i,key] of ['helped','same','been','reply'].entries()){
    const b=button(page,key); await b.focus();await page.keyboard.press('Enter');
    await state(b,true,3);await expect(b).toBeFocused();await expect(b).toHaveAttribute('aria-busy','true');
    await page.evaluate(i=>reactionTest.finish(i),i);
    await expect(b).not.toHaveAttribute('aria-busy','true');await state(b,true,3);
  }
});

test('double and triple clicks serialize per key and independent responses cannot regress state',async({page,context})=>{
  await setup(page,context);
  const h=button(page,'helped'),same=button(page,'same');
  await h.evaluate(b=>{b.click();b.click();}); await state(h,false,2);
  await same.evaluate(b=>{b.click();b.click();b.click();});await state(same,true,3);
  expect(await length(page)).toBe(2);
  await page.evaluate(()=>reactionTest.finish(1));
  await expect(same).not.toHaveAttribute('aria-busy','true');
  await page.evaluate(()=>reactionTest.finish(0));
  await expect.poll(()=>length(page)).toBe(3);
  await state(h,false,2); await state(same,true,3);
  await page.evaluate(()=>reactionTest.finish(2));
  await expect(h).not.toHaveAttribute('aria-busy','true');
  expect(await page.evaluate(()=>reactionTest.post.mine)).toMatchObject({helped:false,same:true});
});

test('rejection rolls back post and reply, and offline failures can retry',async({page,context})=>{
  await setup(page,context);
  for(const [i,key] of ['helped','reply'].entries()){
    const b=button(page,key);await b.click();await state(b,true,3);
    await context.setOffline(true);
    await page.evaluate(i=>reactionTest.finish(i,true),i);
    await state(b,false,2);await expect(b).not.toHaveAttribute('aria-busy','true');
    await expect(page.locator('.toast').last()).toContainText('Could not confirm');
    await context.setOffline(false);
  }
  const h=button(page,'helped');await h.click();await page.evaluate(()=>reactionTest.finish(2));
  await state(h,true,3);
});

test('pending intent survives a stale refresh and navigation, then old session cannot apply a response',async({page,context})=>{
  await setup(page,context);
  await button(page,'helped').click();
  await page.evaluate(()=>{cohortCloud.mergePosts([structuredClone(reactionTest.post)]);nav('#/cohorts');});
  await state(button(page,'helped'),true,3);
  await page.evaluate(()=>reactionTest.finish(0));
  await expect(button(page,'helped')).not.toHaveAttribute('aria-busy','true');
  await page.evaluate(()=>nav('#/cohorts/post/p1'));
  await state(button(page,'helped'),true,3);
  await button(page,'same').click();
  await page.evaluate(()=>window.__authSwitch('other-account'));
  await expect.poll(()=>page.evaluate(()=>cohortCloud.owner)).toBe('other-account');
  await expect.poll(()=>page.evaluate(()=>cohortReactions.pending.size)).toBe(0);
  await page.evaluate(async()=>{reactionTest.finish(1);await Promise.resolve();});
  expect(await page.evaluate(()=>post('p1')?.mine.same || false)).toBe(false);
});

test('explicit loopback demo still toggles without cloud requests',async({page,context})=>{
  await mockAuth(context);
  await page.goto('http://localhost/?demo=1');
  const result=await page.evaluate(()=>{
    const p=S.posts[0],before=!!p.mine.helped;
    const b=document.createElement('button');b.dataset.id=p.id;b.dataset.k='helped';b.innerHTML='<span class="n"></span>';
    ACTIONS.react(b,{stopPropagation(){}});
    return {demo:CONFIG.demo,toggled:p.mine.helped!==before,pressed:b.getAttribute('aria-pressed')===String(!before),pending:cohortReactions.pending.size};
  });
  expect(result).toEqual({demo:true,toggled:true,pressed:true,pending:0});
});
