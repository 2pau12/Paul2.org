// One incremental text log per account. Both origins use the same wire format.
// Acknowledgement and cursor are cached together. Retrying an insert is safe.
function assistantLog(user,post,legacy,changed,failed){
 const name='th-log-v1-'+user,enc=new TextEncoder(),dec=new TextDecoder();
 let state,key,busy=false,again=false,closed=false;
 try{state=JSON.parse(localStorage.getItem(name)||'null')}catch{failed()}
 const save=()=>{try{localStorage.setItem(name,JSON.stringify(state))}catch{failed()}};
 if(!state){
  const old=legacy().filter(m=>m&&typeof m.t==='string');
  const start=Date.now()-old.length;
  const messages=old.map((m,i)=>({...m,
   id:m.id||crypto.randomUUID(),at:m.at||start+i}));
  state={after:0,messages,pending:messages.map(m=>m.id)};save()
 }
 state.remove??=[];
 function remove(ids){
  state.remove.push(...ids);state.pending=state.pending.filter(id=>!ids.includes(id));
  state.messages=state.messages.filter(m=>!ids.includes(m.id));save();changed(read());sync()
 }
 function read(){return state.messages.slice().sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id))}
 const params=mid=>({name:'AES-GCM',additionalData:enc.encode(user+'|'+mid)});
 async function pack(m){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({...params(m.id),iv},key,enc.encode(JSON.stringify(m)));
  const bytes=new Uint8Array(12+ct.byteLength);bytes.set(iv);bytes.set(new Uint8Array(ct),12);
  let str='';for(const b of bytes)str+=String.fromCharCode(b);
  return {mid:m.id,payload:'v1.'+btoa(str)}
 }
 async function unpack({mid,payload}){
  const bytes=Uint8Array.from(atob(payload.slice(3)),c=>c.charCodeAt(0));
  const data=await crypto.subtle.decrypt({...params(mid),iv:bytes.slice(0,12)},key,bytes.slice(12));
  const m=JSON.parse(dec.decode(data));
  if(m.id!==mid||typeof m.t!=='string'||!Number.isFinite(m.at)||!['u','a'].includes(m.r))throw Error();
  return m
 }
 async function sync(){
  if(closed)return;
  if(busy){again=true;return}
  busy=true;
  try{
   do{
    again=false;
    const ids=key?state.pending.slice(0,16):[];
    const items=await Promise.all(ids.map(id=>pack(state.messages.find(m=>m.id===id))));
    if(closed)return;
    const removed=state.remove.slice(0,40);
    const result=await post({remove:removed,user,after:state.after,items,key:!key});
    if(closed)return;
    if(!key&&!result.key)throw Error('Missing account key');
    if(!key)key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode(result.key)),{name:'AES-GCM'},false,['encrypt','decrypt']);
    const gone=result.rows.filter(x=>x.payload==='deleted').map(x=>x.mid);
    const rows=await Promise.all(result.rows.filter(x=>x.payload!=='deleted').map(unpack));
    if(closed)return;
    const seen=new Set(state.messages.map(m=>m.id)),extra=rows.filter(m=>!seen.has(m.id)&&!state.remove.includes(m.id));
    if(result.rows.length||ids.length||removed.length){
     state.remove.splice(0,removed.length);
     state.messages=state.messages.filter(m=>!gone.includes(m.id));
     state.messages.push(...extra);state.pending=state.pending.filter(id=>!ids.includes(id));
     state.after=result.rows.at(-1)?.seq??state.after;save();
     if(extra.length||gone.length)changed(read())
    }
    again=again||state.remove.length||result.more||state.pending.length>0
   }while(again&&!closed)
  }catch(e){if(!closed&&e.status!==404)failed()}finally{busy=false}
 }
 function append(...messages){
  for(const m of messages){
   if(!m.id)m.id=crypto.randomUUID();
   if(!m.at)m.at=Math.max(Date.now(),(state.messages.at(-1)?.at||0)+1);
   state.messages.push(m);state.pending.push(m.id)
  }
  save();sync()
 }
 return {read,remove,append,sync,close(){closed=true}}
}
