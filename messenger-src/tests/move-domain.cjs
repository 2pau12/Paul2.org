// node messenger-src/tests/move-domain.cjs   (needs playwright)
// Runs the real move page and the real app at their real addresses, with a small fake server.
const {chromium}=require('playwright');const fs=require('fs');const R=require('path').join(__dirname,'../../');
const MOVE=require('child_process').execFileSync('tar',['xOzf',R+'p2server.tgz','sites/nefima-move.html']);
(async()=>{const b=await chromium.launch();let fail=0;const ok=(n,c,x='')=>{console.log((c?'ok   ':'FAIL ')+n,c?'':x);if(!c)fail++};
 const ctx=await b.newContext();const box={};let takes=0,posts=[];let n=0;
 const user={id:'abcdefghijklmno',collectionId:'_pb_users_auth_',collectionName:'users',username:'anna',name:'Anna',verified:true,pubkey:'PUBKEY',prefs:{}};
 const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
 await ctx.route('**/*',async r=>{const u=new URL(r.request().url()),m=r.request().method();
  if(u.hostname==='paul2.org'){if(u.pathname==='/seed')return r.fulfill({contentType:'text/html',body:'seed'});if(u.pathname==='/')return r.fulfill({contentType:'text/html',headers:{'referrer-policy':'origin'},body:MOVE});return r.fulfill({path:R+u.pathname.slice(1)}).catch(()=>r.abort())}
  if(u.hostname==='evil.example')return r.fulfill({contentType:'text/html',body:'<a id=x href="'+decodeURIComponent(u.search.slice(1))+'">x</a>'});
  if(u.hostname==='nefima.com'){if(u.pathname==='/seed')return r.fulfill({contentType:'text/html',body:'seed'});if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(R+'index.html')});return r.fulfill({path:R+u.pathname.slice(1)}).catch(()=>r.abort())}
  if(u.hostname==='api.nefima.com'){if(m==='OPTIONS')return r.fulfill({status:204,headers:cors});
   const J=(o,s=200)=>r.fulfill({status:s,headers:cors,contentType:'application/json',body:JSON.stringify(o)});
   if(u.pathname==='/api/p2/move'){const id=(''+(++n)).padStart(32,'A');box[id]=JSON.parse(r.request().postData()).ct;posts.push(box[id]);return J({id})}
   if(u.pathname==='/api/p2/move/take'){takes++;const id=JSON.parse(r.request().postData()).id,c=box[id];delete box[id];return c?J({ct:c}):J({},404)}
   if(u.pathname.endsWith('/auth-refresh'))return J({token:'tok2',record:user});
   if(u.pathname.includes('/invite/peek'))return J({id:'x',username:'anna'});
   return J({items:[],page:1,perPage:50})}
  return r.abort()});
 const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('https://paul2.org/seed');
 await p.evaluate(u=>{const s=(k,v)=>localStorage.setItem(k,JSON.stringify(v));s('paul2-auth',{token:'tok1',record:u});s('paul2-e2e-'+u.id,{priv:{d:'SECRET'},pub:'PUBKEY',old:[{priv:{d:'o'},pub:'OLD'}]});s('p2m-bk-'+u.id,{k:'kk',share:'ab'});s('p2m-lang','de');s('p2m-prefs',{theme:'dark'});s('paul2-push',u.id);s('paul2-oauth',{x:1});s('p2m-gk',{g1:'G'});s('p2m-threads-x','ü'.repeat(1200000))},user);
 await p.goto('https://paul2.org/#/settings/account');await p.waitForURL(u=>u.hostname==='nefima.com');await p.waitForTimeout(2500);
 const ls=()=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));let L=await ls();
 ok('login came along',JSON.parse(L['paul2-auth']||'{}').record?.username==='anna',JSON.stringify(Object.keys(L)));
 ok('chat keys came along',(L['paul2-e2e-abcdefghijklmno']||'').includes('SECRET')&&L['paul2-e2e-abcdefghijklmno'].includes('OLD'));
 ok('PIN backup + group keys',!!L['p2m-bk-abcdefghijklmno']&&!!L['p2m-gk']);
 ok('language + dark kept',L['p2m-lang']==='"de"'&&JSON.parse(L['p2m-prefs']).theme==='dark',L['p2m-lang']+L['p2m-prefs']);
 ok('push/oauth state not copied',!L['paul2-push']&&!L['paul2-oauth']);
 ok('landed on the same screen',(await p.evaluate(()=>location.hash))==='#/settings/account',await p.evaluate(()=>location.href));
 ok('app is open, logged in',await p.evaluate(()=>!!document.querySelector('#app')&&!document.querySelector('#auth')));
 ok('tab title',await p.title()==='Nefima',await p.title());
 ok('server only saw a locked box',posts.every(x=>!x.includes('SECRET')&&!Buffer.from(x.split('.')[1],'base64').toString('latin1').includes('SECRET')));
 // second visit within ten minutes, already logged in: nothing overwritten
 await p.evaluate(()=>localStorage.setItem('p2m-lang','"nl"'));
 await p.goto('https://paul2.org/#/news');await p.waitForURL(u=>u.hostname==='nefima.com');await p.waitForTimeout(1500);L=await ls();
 ok('second visit keeps newer settings',L['p2m-lang']==='"nl"',L['p2m-lang']);
 // log out at nefima, later visit: not logged in again, keys still there
 await p.evaluate(()=>{localStorage.removeItem('paul2-auth');localStorage.removeItem('paul2-e2e-abcdefghijklmno')});
 await p.goto('https://paul2.org/seed');await p.evaluate(()=>localStorage.setItem('nefima-moved',Date.now()-7e5));
 await p.goto('https://paul2.org/');await p.waitForURL(u=>u.hostname==='nefima.com');await p.waitForTimeout(2000);L=await ls();
 ok('later visit does not log back in',!L['paul2-auth']||L['paul2-auth']==='null');ok('but the keys still come',(L['paul2-e2e-abcdefghijklmno']||'').includes('SECRET'));
 // a key made at nefima.com stays, old one added
 await p.evaluate(()=>localStorage.setItem('paul2-e2e-abcdefghijklmno',JSON.stringify({priv:{d:'NEW'},pub:'NEWPUB',old:[]})));
 await p.goto('https://paul2.org/');await p.waitForURL(u=>u.hostname==='nefima.com');await p.waitForTimeout(2000);let k=JSON.parse((await ls())['paul2-e2e-abcdefghijklmno']);
 ok('newer key stays, old keys added',k.pub==='NEWPUB'&&k.old.map(o=>o.pub).join()==='PUBKEY,OLD',JSON.stringify(k));
 // someone else's link can't hand over a login
 const c2=await b.newContext();const saved=posts[0];await c2.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname==='evil.example')return r.fulfill({contentType:'text/html',body:'<a id=x href="https://nefima.com/#/move/'+'A'.repeat(32)+'.'+'B'.repeat(43)+'/news">x</a>'});if(u.hostname==='nefima.com'&&u.pathname==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(R+'index.html')});if(u.pathname.includes('move/take'))takes=-99;return r.abort()});
 const q=await c2.newPage();await q.goto('https://evil.example/');await q.click('#x');await q.waitForTimeout(1500);ok('foreign link ignored',takes!==-99);
 // logged out visitor with an invite link
 const p3=await ctx.newPage();await p3.goto('https://paul2.org/seed');await p3.evaluate(()=>localStorage.clear());await p3.goto('https://nefima.com/seed');await p3.evaluate(()=>localStorage.clear());
 const np=posts.length;await p3.goto('https://paul2.org/#/invite/anna');await p3.waitForURL(u=>u.hostname==='nefima.com');await p3.waitForTimeout(1500);L=await p3.evaluate(()=>localStorage.getItem('p2m-inv'));
 ok('invite link still works',/anna/.test(L||''),L);ok('nothing sent for new visitors',posts.length===np);
 // server down: still goes on
 const c4=await b.newContext();await c4.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='paul2.org'&&u.pathname==='/seed')return r.fulfill({contentType:'text/html',body:'s'});if(u.hostname==='paul2.org'&&u.pathname==='/')return r.fulfill({contentType:'text/html',body:MOVE});if(u.hostname==='nefima.com')return r.fulfill({contentType:'text/html',body:'hi'});return r.abort()});
 const p4=await c4.newPage();await p4.goto('https://paul2.org/seed');await p4.evaluate(()=>localStorage.setItem('paul2-auth','{"token":"x"}'));await p4.goto('https://paul2.org/#/news');await p4.waitForURL(u=>u.hostname==='nefima.com',{timeout:20000});ok('server down: still forwarded',p4.url()==='https://nefima.com/#/news',p4.url());
 ok('no page errors',!errs.length,errs.join('|'));await b.close();process.exit(fail?1:0)})();
