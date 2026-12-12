// Run with node messenger-src/tests/read-sync.cjs from the repository root.
// Two isolated app contexts share the packaged hook and an in-memory record store.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const app=fs.readFileSync('messenger-src/src/app.js','utf8');
const hook=execFileSync('tar',['xOzf',process.argv[2]||'p2server.tgz','pb_hooks/p2_round3.pb.js'],{encoding:'utf8'});
const uid='111111111111111',peer='222222222222222',gid='333333333333333';
const keys=['u:'+peer,'g:'+gid,'o:paul2'],db=new Map(),clients=[];
const stamp=n=>'2025-01-01 00:00:0'+n+'.000Z';
let route;
class Record{getString(k){return this[k]||''}set(k,v){this[k]=v}}
const tx={findCollectionByNameOrId:()=>({}),findRecordsByFilter:(c,f,s,n,o,{me,chat})=>[db.get(me+chat)].filter(Boolean),save:r=>db.set(r.user+r.chat,r)};
const server={$app:{runInTransaction:f=>f(tx),findRecordById:()=>({getStringSlice:()=>[uid]})},
 routerAdd:(method,path,f)=>{route=f},$apis:{requireAuth(){}},Record,__hooks:'mock',ForbiddenError:Error,BadRequestError:Error,
 require:()=>({rtSend(ids,event){
  assert.equal(ids.length,1);assert.equal(ids[0],event.record.user);
  for(const c of clients)if(c.online&&c.meId()===ids[0])c.onLive('p2',event)
 }})};
vm.runInNewContext(hook.slice(hook.indexOf('// Private read position.')),server);
const post=(id,body)=>route({auth:{id},requestInfo:()=>({body}),json:(s,r)=>r});
const tick=()=>new Promise(r=>setImmediate(r));
function device(id=uid){
 const storage={},c={meId:()=>id,online:true,document:{hidden:false},S:{read:null,convs:new Map()},LS:{get:k=>storage[k],set:(k,v)=>storage[k]=v},
  Media:{caps:async()=>c.online},all:async()=>[...db.values()].filter(x=>x.user===id),
  req:async(path,{body})=>{assert.equal(path,'/api/p2/read-position');assert.deepEqual(Object.keys(body).sort(),['chat','seen']);return post(id,body)},
  Rcpt:{mark(){}},Push:{clear(){}},$:()=>null,fillChats(){},badges(){},clearTimeout,setTimeout};
 vm.runInNewContext(app.slice(app.indexOf('const ReadSync='),app.indexOf('let catchT='))+';this.sync=ReadSync;',c);
 c.sync.start();clients.push(c);
 for(const key of keys){
  const cv={key,last:{created:stamp(2)}};c.S.convs.set(key,cv);
  for(const n of [1,2])c.sync.add(cv,{id:n,created:stamp(n)})
 }
 return c
}
(async()=>{
 const phone=device(),desktop=device(),other=device(peer);
 for(const key of keys){
  const cv=desktop.S.convs.get(key);
  phone.document.hidden=true;phone.markRead(key,stamp(2));await tick();assert.equal(cv.unread,2);
  phone.document.hidden=false;phone.markRead(key,stamp(1));await tick();assert.equal(cv.unread,1);
  assert.equal(desktop.sync.add(cv,{id:1,created:stamp(1)}),false);
  phone.markRead(key,stamp(2));await tick();assert.equal(cv.unread,0);
  assert.equal(other.S.convs.get(key).unread,2);
  assert.equal(post(uid,{chat:key,seen:stamp(1)}).seen,stamp(2));
  assert.equal(desktop.sync.add(cv,{id:3,created:stamp(3)}),true);
  assert.equal(desktop.sync.add(cv,{id:3,created:stamp(3)}),false);
  assert.equal(cv.unread,1)
 }
 const key=keys[0];desktop.online=false;
 phone.markRead(key,stamp(3));await tick();assert.equal(desktop.S.convs.get(key).unread,1);
 desktop.online=true;await desktop.sync.load();assert.equal(desktop.S.convs.get(key).unread,0);
 phone.online=false;phone.markRead(key,stamp(4));await tick();assert.equal(db.get(uid+key).seen,stamp(3));
 phone.online=true;await phone.sync.load();await tick();assert.equal(db.get(uid+key).seen,stamp(4));
 assert.throws(()=>post(peer,{chat:keys[1],seen:stamp(1)}));
 assert.throws(()=>post(uid,{chat:'a:ai',seen:stamp(1)}));
 console.log('PASS direct, group, official, hidden, isolation, late events, monotonicity, offline replay')
})().catch(e=>{console.error(e);process.exitCode=1});
