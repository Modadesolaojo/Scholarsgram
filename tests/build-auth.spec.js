const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
test('build config is generated, public-only, injection-safe and absent from source',async()=>{
  const source = fs.readFileSync(path.resolve(__dirname,'../tools/build_static.cjs'),'utf8');
  expect([...source.matchAll(/process\.env\.([A-Z_]+)/g)].map(x=>x[1])).toEqual(['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY']);
  expect(fs.existsSync(path.resolve(__dirname,'../config.js'))).toBe(false);
  for(const env of [{},{SUPABASE_URL:'https://test.supabase.co'},{SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'},{SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test</script>'}]){
    const writes = new Map();
    const fakeFs = {mkdirSync(){},copyFileSync(){},readdirSync(){return [];},existsSync(){return true;},readFileSync(p){return writes.get(p) || (p.endsWith('offline-worker.js') ? '/* worker */' : '');},statSync(){return {isFile:()=>true};},writeFileSync(p,s){writes.set(p,s);}};
    const sandbox = {require:n=>n==='node:fs'?fakeFs:n==='node:path'?path:require(n),__dirname:path.resolve(__dirname,'../tools'),process:{env},URL,console:{log(){}}};
    vm.runInNewContext(source,sandbox);
    const output=[...writes.values()][0];const result={window:{}};vm.runInNewContext(output,result);
    expect(Object.keys(result.window.SCHOLARSGRAM_CONFIG).sort()).toEqual(env.SUPABASE_URL&&env.SUPABASE_PUBLISHABLE_KEY?['publishableKey','url']:[]);
    if(env.SUPABASE_PUBLISHABLE_KEY?.includes('<'))expect(output).not.toContain('</script>');
  }
});
