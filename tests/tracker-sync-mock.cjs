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
  if(q.table==='applications'&&q.op==='upsert'){
   if(q.options.onConflict!=='user_id,local_id'||q.body.user_id)throw Error('Invalid conflict/owner projection');
   let row=data.apps.find(a=>a.local_id===q.body.local_id);
   if(row&&Date.parse(row.updated_at)>Date.parse(q.body.updated_at))return {data:[],error:null};
   if(!row){if(data.apps.length>=1000)return {data:null,error:{message:'Limit'}};row={id:crypto.randomUUID()};data.apps.push(row);}
   Object.assign(row,q.body);return {data:[project(row)],error:null};
  }
  if(q.table==='applications'&&q.op==='update'){
   const rows=data.apps.filter(matches);for(const r of rows)Object.assign(r,q.body);return {data:rows.map(project),error:null};
  }
  if(q.table==='applications'&&q.op==='delete'){
   const rows=data.apps.filter(matches),ids=new Set(rows.map(a=>a.id));data.apps=data.apps.filter(a=>!ids.has(a.id));data.tasks=data.tasks.filter(t=>!ids.has(t.application_id));for(const a of data.apps)if(ids.has(a.linked_application_id))a.linked_application_id=null;return {data:rows.map(project),error:null};
  }
  if(q.op==='select')return {data:(q.table==='applications'?data.apps:data.tasks).filter(matches).sort((a,b)=>a.id.localeCompare(b.id)).slice(q.range[0],q.range[1]+1).map(project),error:null};
  if(q.op==='rpc'){
   const app=data.apps.find(a=>a.id===q.body.p_application_id);
   if(!app||app.updated_at!==q.body.p_expected_at)return {data:null,error:{message:'Version changed'}};
   if(q.body.p_tasks.length>200)return {data:null,error:{message:'Limit'}};
   data.tasks=data.tasks.filter(t=>t.application_id!==app.id);
   data.tasks.push(...q.body.p_tasks.map(t=>({...t,id:crypto.randomUUID(),application_id:app.id,created_at:app.created_at,updated_at:app.updated_at})));
   app.tracker_write_pending=false;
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
  client.rpc=(name,args)=>name==='tracker_replace_tasks'?query(name,args,'rpc'):rpc(name,args);
  return client;
 };
}
module.exports={trackerServer,mockTracker};
