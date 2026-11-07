const { serve } = require('./serve.cjs');
async function mockAuth(context, settings = {}) {
  await serve(context);
  await context.addInitScript(options => { window.__authOptions = options; }, settings);
  await context.route('**/config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: 'window.SCHOLARSGRAM_CONFIG={url:"https://auth-test.supabase.co",publishableKey:"sb_publishable_mock_only"};'
  }));
  await context.route('**/vendor/supabase-2.119.0.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: '(' + authSdkMock.toString() + ')();'
  }));
}
function authSdkMock() {
  const options = window.__authOptions || {};
  let user = { id: options.userId || 'own-auth-user', email: 'tester@example.test', email_confirmed_at: options.unverified ? null : '2026-01-01T00:00:00Z' };
  let session = JSON.parse(localStorage.getItem('test-sdk-session') || 'null');
  if (options.session) session = { user };
  let profile = { display_name: 'Test Owner', role: 'member', adult_confirmed_at: null,
    guidelines_accepted_at: null, eligible_at: null, terms_version: '2026-11-04', consented_at: '2026-01-01T00:00:00Z' };
  const listeners = []; window.__authCalls = [];
  const call = (method, args) => window.__authCalls.push({ method, args });
  const emit = (event, next) => {
    session = next;
    if (session) localStorage.setItem('test-sdk-session', JSON.stringify(session));
    else localStorage.removeItem('test-sdk-session');
    listeners.forEach(fn => fn(event, session));
  };
  window.__authEmit = event => emit(event, event === 'SIGNED_OUT' ? null : { user });
  window.__authSwitch = id => { options.userId=id;user={...user,id};emit('SIGNED_IN',{user}); };
  window.supabase = { createClient(url, key, config) {
    call('createClient', {url, key, config});
    return {
      auth: {
        onAuthStateChange(fn) { listeners.push(fn); return {data:{subscription:{unsubscribe(){}}}}; },
        async exchangeCodeForSession(code) {
          call('exchangeCodeForSession',code);
          if(options.exchangeError)return {data:{session:null},error:{message:'Expired code'}};
          emit('PASSWORD_RECOVERY',{user});return {data:{session:{user},user},error:null};
        },
        async getSession() { call('getSession'); return {data:{session},error:null}; },
        async getUser() { call('getUser'); return options.invalidUser ? {data:{user:null},error:{message:'Invalid token'}} : {data:{user:session ? user : null},error:null}; },
        async signInWithPassword(args) {
          call('signInWithPassword', args);
          if (args.password !== 'Correct123') return {data:{session:null},error:{message:options.loginError || 'Provider error'}};
          emit('SIGNED_IN', {user}); return {data:{session:{user},user},error:null};
        },
        async signUp(args) { call('signUp', args); return {data:{user:{...user,email_confirmed_at:null},session:null},error:null}; },
        async resend(args) { call('resend',args); return {data:{},error:null}; },
        async resetPasswordForEmail(...args) { call('resetPasswordForEmail',args); if(options.resetError)throw new Error('Unknown email'); return {data:{},error:null}; },
        async updateUser(args) { call('updateUser',args); return {data:{user},error:null}; },
        async signOut() { call('signOut'); if(options.signOutError)return {error:{message:'Unavailable'}}; emit('SIGNED_OUT',null);return {error:null}; }
      },
      from(table) {
        call('from',table);
        if(table !== 'profiles') {
          if(!['applications','application_tasks'].includes(table))throw new Error('Unexpected table');
          const write=()=>{call('tracker-write',table);throw new Error('Unexpected automatic Tracker write');};
          const read={upsert:write,update:write,delete:write,select(columns){call('tracker-select',columns);return read;},order(){return read;},range(){return read;},abortSignal(){return read;},then(resolve){return Promise.resolve({data:[],error:null}).then(resolve);}};
          return read;
        }
        const query = {
          select(columns) { call('profile-select',columns);return query; },
          update(values) { call('profile-update',values);profile={...profile,...values};return query; },
          eq(column,value) { call('profile-filter',{column,value});return query; },
          async maybeSingle(){return options.profileError ? {data:null,error:{message:'Profile unavailable'}} : {data:profile,error:null};},
          then(resolve){return Promise.resolve({data:null,error:null}).then(resolve);}
        };
        return query;
      },
      async rpc(name,args) {
        call('rpc',{name,args});
        if(name!=='confirm_eligibility')throw new Error('Unexpected RPC');
        profile={...profile,adult_confirmed_at:'2026-01-01',guidelines_accepted_at:'2026-01-01',eligible_at:'2026-01-01'};
        return {data:null,error:null};
      }
    };
  }};
}
module.exports = { mockAuth, authSdkMock };
