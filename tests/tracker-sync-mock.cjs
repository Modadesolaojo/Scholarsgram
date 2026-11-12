const {serve}=require('./serve.cjs');
const {authSdkMock}=require('./auth-mock.cjs');
const crypto=require('node:crypto');
function trackerServer(){
 const accounts=new Map(),calls=[];let failure=null,delay=null;
 const db=owner=>{if(!accounts.has(owner))accounts.set(owner,{apps:[],tasks:[]});return accounts.get(owner);};
 const api=async q=>{
  calls.push(structuredClone(q));
  if(delay){const stop=delay;delay=null;await stop;}
  if(failure&&failure(q)){failure=null;return {data:null,error:{message:'Unavailable'}};}
  const data=db(q.owner),matches=row=>q.filters.every(([key,op,value])=>op==='eq'?row[key]===value:Date.parse(row[key])<=Date.parse(value));
  const project=row=>Object.fromEntries(q.columns.split(',').map(k=>[k,row[k]??null]));
  const conflict=()=>({data:null,error:{code:'PT409',message:'Tracker revision conflict. Local changes were not applied.'}});
  const clock=()=>new Date().toISOString().replace('Z','123Z');
  const projected=row=>({id:row.id,local_id:row.local_id,revision:row.revision,updated_at:row.updated_at});
  if(q.op==='select')return {data:(q.table==='applications'?data.apps:data.tasks).filter(matches).sort((a,b)=>a.id.localeCompare(b.id)).slice(q.range[0],q.range[1]+1).map(project),error:null};
  if(q.op==='rpc'&&q.table==='tracker_write_application'){
   const body=q.body.p_record;
   let row=q.body.p_application_id?data.apps.find(a=>a.id===q.body.p_application_id):data.apps.find(a=>a.local_id===body.local_id);
   if(row?row.revision!==q.body.p_expected_revision:q.body.p_expected_revision!==0||q.body.p_application_id)return conflict();
   if(!row){if(data.apps.length>=1000)return {data:null,error:{message:'Limit'}};row={id:crypto.randomUUID(),revision:0};data.apps.push(row);}
   const revision=row.revision+1,created=row.created_at||body.created_at||clock();
   Object.assign(row,body,{revision,updated_at:clock(),created_at:created,tracker_write_pending:true});
   return {data:projected(row),error:null};
  }
  if(q.op==='rpc'&&q.table==='tracker_replace_tasks'){
   const app=data.apps.find(a=>a.id===q.body.p_application_id);
   if(!app||app.revision!==q.body.p_expected_revision)return conflict();
   if(q.body.p_tasks.length>200)return {data:null,error:{message:'Limit'}};
   const defaults={group_name:'Other',status:'not_started',effort:'M',importance:'medium',external:false,generated:false,required:true,phase:'pre',position:0};
   const previous=data.tasks.filter(t=>t.application_id===app.id),ids=new Set();
   const next=[];
   for(const t of q.body.p_tasks){
    if(!t.local_id||!t.title||ids.has(t.local_id))return {data:null,error:{code:'PT422',message:'invalid requirement identifiers or titles'}};
    ids.add(t.local_id);const old=previous.find(x=>x.local_id===t.local_id),task={...t};
    for(const [k,v] of Object.entries(defaults))if(task[k]==null)task[k]=v;
    next.push({...task,id:old?.id||crypto.randomUUID(),application_id:app.id,created_at:old?.created_at||clock(),updated_at:clock()});
   }
   data.tasks=[...data.tasks.filter(t=>t.application_id!==app.id),...next];
   app.tracker_write_pending=false;app.revision++;app.updated_at=clock();
   return {data:{revision:app.revision,updated_at:app.updated_at},error:null};
  }
  if(q.op==='rpc'&&q.table==='tracker_delete_application'){
   const app=data.apps.find(a=>a.id===q.body.p_application_id);
   if(!app||app.revision!==q.body.p_expected_revision)return conflict();
   data.apps=data.apps.filter(a=>a.id!==app.id);data.tasks=data.tasks.filter(t=>t.application_id!==app.id);
   for(const a of data.apps)if(a.linked_application_id===app.id){a.linked_application_id=null;a.revision++;a.updated_at=clock();}
   return {data:null,error:null};
  }
  throw Error('Unexpected mock operation');
 };
 return {db,calls,api,failNext:predicate=>failure=predicate,delayNext:promise=>delay=promise};
}
async function mockTracker(context,server,settings={}){
 await serve(context);await context.addInitScript(options=>window.__authOptions={session:true,...options},settings);
 await context.exposeBinding('__trackerApi',async(_,q)=>server.api(q));
 await context.route('**/config.js',r=>r.fulfill({contentType:'application/javascript',body:'window.SCHOLARSGRAM_CONFIG={url:"https://auth-test.supabase.co",publishableKey:"sb_publishable_mock_only"};'}));
 await context.route('**/vendor/supabase-2.119.0.js',r=>r.fulfill({contentType:'application/javascript',body:'('+authSdkMock.toString()+')();('+trackerSdk.toString()+')();'}));
}
function trackerSdk(){
 const create=window.supabase.createClient;
 window.supabase.createClient=(...args)=>{
  const client=create(...args),from=client.from,rpc=client.rpc;
  const query=(table,body=null,op='select')=>{
   const q={owner:window.__authOptions.userId||'own-auth-user',table,body,op,filters:[],range:[0,999],columns:'id'};let signal;
   const builder={select(columns){q.columns=columns;return builder;},upsert(body,options){Object.assign(q,{op:'upsert',body,options});return builder;},update(body){Object.assign(q,{op:'update',body});return builder;},delete(){q.op='delete';return builder;},eq(k,v){q.filters.push([k,'eq',v]);return builder;},lte(k,v){q.filters.push([k,'lte',v]);return builder;},order(){return builder;},range(a,b){q.range=[a,b];return builder;},abortSignal(s){signal=s;return builder;},then(resolve,reject){if(signal?.aborted)return Promise.reject(new Error('Aborted')).then(resolve,reject);return window.__trackerApi(q).then(r=>{if(signal?.aborted)throw Error('Aborted');return r;}).then(resolve,reject);}};
   return builder;
  };
  client.from=table=>table==='profiles'?from(table):query(table);
  client.rpc=(name,args)=>['tracker_write_application','tracker_replace_tasks','tracker_delete_application'].includes(name)?query(name,args,'rpc'):rpc(name,args);
  return client;
 };
}
module.exports={trackerServer,mockTracker,trackerSdk};
