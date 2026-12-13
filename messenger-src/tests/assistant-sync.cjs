// Run with node --test messenger-src/tests/assistant-sync.cjs
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../src/assistant-sync.js','utf8');
function client(user,server,legacy=[],cache=new Map()){
 const box={crypto,TextEncoder,TextDecoder,atob,btoa,localStorage:{getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)}};
 vm.runInNewContext(source,box);
 const device={online:true,errors:0,cache};
 device.log=box.assistantLog(user,async b=>{
  if(!device.online)throw Error('offline');
  assert.equal(b.user,user);
  const records=server[user]??=[];
  for(const mid of b.remove){
   const old=records.find(x=>x.mid===mid);
   if(old)old.payload='deleted';
   records.push({mid,payload:'deleted',seq:records.length+1})
  }
  for(const x of b.items)if(!records.some(r=>r.mid===x.mid))records.push({...x,seq:records.length+1});
  return {key:b.key?'mock-'+user:null,rows:records.slice(b.after,b.after+40),more:records.length>b.after+40}
 },()=>legacy,()=>{},()=>device.errors++);
 device.text=()=>Array.from(device.log.read(),m=>m.t);
 return device
}
const sleep=()=>new Promise(r=>setTimeout(r,10));
async function settle(d){
 for(let i=0;i<100;i++){
  const state=JSON.parse([...d.cache.values()].at(-1));
  if(!state.pending.length&&!state.remove.length)return;
  await sleep()
 }
 assert.fail('pending writes')
}
test('legacy migration, encrypted history, pagination, device edits and account isolation',async()=>{
 const server={},a=client('a',server,Array.from({length:65},(_,i)=>({r:'u',t:'question '+i}))),b=client('a',server),other=client('b',server);
 await a.log.sync();await b.log.sync();await other.log.sync();
 assert.equal(b.text().length,65);assert.deepEqual(a.text(),b.text());assert.equal(other.text().length,0);
 assert.ok(!JSON.stringify(server).includes('question'));
 b.online=false;b.log.append({r:'a',t:'offline answer'});await sleep();assert.ok(b.errors);
 const c=client('a',server,[],b.cache);
 a.log.append({r:'u',t:'another question'});await settle(a);
 await c.log.sync();await a.log.sync();
 assert.deepEqual(a.text(),c.text());assert.equal(a.text().length,67);
 c.log.remove(c.log.read().map(x=>x.id));await settle(c);await a.log.sync();assert.equal(a.text().length,0);
 await client('a',server,[],c.cache).log.sync();assert.equal(a.errors,0);assert.equal(c.errors,0)
})
