/* ================= data layer: server, realtime, encryption ================= */
// The app lives at nefima.com since Dec 2026. The old address shows it too until its visitors are sent on.
const OLDSITE=/(^|\.)paul2\.org$/.test(location.hostname),SITE=OLDSITE?'https://paul2.org':'https://nefima.com';
const API=(window.P2_API||(OLDSITE?'https://api.paul2.org':'https://api.nefima.com')).replace(/\/$/,'');
const LS={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const q=v=>'"'+String(v).replace(/["\\]/g,'')+'"';
const qs=o=>Object.entries(o).filter(([,v])=>v!==undefined&&v!==''&&v!==null).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
const pbDate=ms=>new Date(ms).toISOString().replace('T',' ');
const dt=s=>new Date(String(s||'').replace(' ','T'));
/* Coming from the old address: its page brings the login, chat keys and settings of this browser along in a locked
   box (picked up once from the server; the key is in the link, after the #). Nothing already here is overwritten. */
const Move={
 async take(){const m=/^#\/move\/([A-Za-z0-9]{32})\.([A-Za-z0-9_-]{43})(\/.*)?$/.exec(location.hash);if(!m)return false;
  history.replaceState(null,'',location.pathname+location.search+(m[3]?'#'+m[3]:''));
  // only the old address may hand over a login, never a link someone sends you
  if(!/^https:\/\/paul2\.org(\/|$)/.test(document.referrer))return false;
  try{const r=await fetch(API+'/api/p2/move/take',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:m[1]})});if(!r.ok)return false;
   const [iv,ct]=String((await r.json()).ct).split('.'),K=await crypto.subtle.importKey('raw',unb64(m[2].replace(/-/g,'+').replace(/_/g,'/')+'='),'AES-GCM',false,['decrypt']);
   return this.put(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv)},K,unb64(ct)))))}catch(e){return false}},
 put(box){const had=!!LS.get('paul2-auth');let n=0;
  for(const [k,v] of Object.entries(box)){if(typeof v!=='string'||!/^(paul2-|p2m-|news)/.test(k))continue;
   const cur=localStorage.getItem(k);if(cur===v)continue;
   try{
    if(k.startsWith('paul2-e2e-')){const a=LS.get(k),b=JSON.parse(v);
     // a key made here in the meantime stays; the ones from the old address are kept to read older messages
     if(a&&a.priv){const seen=new Set([a.pub,...(a.old||[]).map(o=>o.pub)]),add=[b,...(b.old||[])].filter(o=>o&&o.priv&&o.pub&&!seen.has(o.pub)).map(o=>({priv:o.priv,pub:o.pub}));if(!add.length)continue;a.old=[...(a.old||[]),...add].slice(0,16);localStorage.setItem(k,JSON.stringify(a));n++;continue}}
    else if(cur!==null&&had)continue;
    localStorage.setItem(k,v);n++}catch(e){}}
  return n>0}};
let AUTH=LS.get('paul2-auth');
const me=()=>AUTH&&AUTH.record;
const meId=()=>me()?me().id:'';

// o.retry: times to try again when there's no internet (a phone that just woke up needs a few seconds)
async function req(path,o={}){
 if(o.retry){for(let i=0;;i++){try{return await req(path,Object.assign({},o,{retry:0}))}catch(e){if(e.status!==0||i>=o.retry)throw e;await new Promise(r=>setTimeout(r,Math.min(800+i*700,3000)))}}}
 if(window.P2_FAKE)return window.P2_FAKE(path,o,AUTH);
 // The server said "too many requests": wait a moment and try again (twice) before showing anything
 if(!o.busy){for(let i=0;;i++){try{return await req(path,Object.assign({},o,{busy:1}))}catch(e){if(e.status!==429||i>=2)throw e;await new Promise(r=>setTimeout(r,i?5000:2000))}}}
 const h={};if(AUTH&&AUTH.token&&!o.noAuth)h.Authorization=AUTH.token;let body=o.body;
 if(body&&!(body instanceof FormData)){h['Content-Type']='application/json';body=JSON.stringify(body)}
 let r;try{r=await fetch(API+path,{method:o.method||(body?'POST':'GET'),headers:h,body})}
 catch(e){const er=new Error(t('Can’t reach the server. Check your connection.'));er.status=0;throw er}
 const j=r.status===204?{}:await r.json().catch(()=>({}));
 if(!r.ok){let m=j.message||'';const d=j.data&&typeof j.data==='object'?Object.values(j.data).find(x=>x&&x.message):null;
  if(d&&(!m||/^Failed|^Something/.test(m)))m=d.message;
  if(r.status===429)m='Slow down a little and try again.';
  const er=new Error(m?t(m):t('Something went wrong.'));er.status=r.status;er.data=j;
  if(r.status===401&&AUTH&&!o.noAuth&&!j.mfaId){setAuth(null)}throw er}
 return j}
const list=(c,o={})=>req('/api/collections/'+c+'/records?'+qs(Object.assign({page:1,perPage:50,skipTotal:1},o)));
// a new record id in PocketBase's format (15 letters/digits), made on this device
const newId=()=>{const a='abcdefghijklmnopqrstuvwxyz0123456789',b=crypto.getRandomValues(new Uint8Array(15));let s='';for(const x of b)s+=a[x%36];return s};
const one=(c,id,o={})=>req('/api/collections/'+c+'/records/'+id+(o.expand?'?expand='+o.expand:''));
const make=(c,b)=>req('/api/collections/'+c+'/records',{method:'POST',body:b});
const edit=(c,id,b)=>req('/api/collections/'+c+'/records/'+id,{method:'PATCH',body:b});
const kill=(c,id)=>req('/api/collections/'+c+'/records/'+id,{method:'DELETE'});
const all=async(c,o={})=>{let out=[],p=1;for(;p<20;p++){const r=await list(c,Object.assign({perPage:200,page:p},o));out=out.concat(r.items||[]);if((r.items||[]).length<200)break}return out};

function setAuth(a){
 const was=meId();AUTH=a&&a.token?{token:a.token,record:a.record}:null;LS.set('paul2-auth',AUTH);
 if(AUTH&&AUTH.record)USERS.set(AUTH.record.id,AUTH.record);
 if(was!==meId()){E2E._k=null;RT.stop();if(AUTH)RT.start();if(window.onAuthChange)onAuthChange()}}
function setMe(rec){if(!AUTH)return;AUTH.record=rec;LS.set('paul2-auth',AUTH);USERS.set(rec.id,rec)}

/* ---------- files ---------- */
let FTOK=null;
async function fileToken(){if(FTOK&&FTOK.t>Date.now())return FTOK.v;try{const r=await req('/api/files/token',{method:'POST'});FTOK={v:r.token,t:Date.now()+100e3};return r.token}catch(e){return''}}
function fileUrl(rec,name,thumb,tok){if(!rec||!name)return'';if(window.P2_FAKE_FILE)return window.P2_FAKE_FILE(rec,name,thumb);
 const p=[];if(thumb)p.push('thumb='+thumb);if(tok)p.push('token='+encodeURIComponent(tok));
 return API+'/api/files/'+(rec.collectionId||rec.collectionName)+'/'+rec.id+'/'+encodeURIComponent(name)+(p.length?'?'+p.join('&'):'')}

/* ---------- people cache ---------- */
const USERS=new Map();
async function user(id){if(!id)return null;if(USERS.has(id))return USERS.get(id);try{const u=await one('users',id);USERS.set(id,u);Keys.check(u);return u}catch(e){const u={id,username:'',name:t('Deleted account'),gone:1};USERS.set(id,u);return u}}
const uname=u=>u?(u.name||(u.username?'@'+u.username:t('Unknown'))):t('Unknown');
// The @handle for the second line: empty while the handle already stands in for the name.
const uhandle=u=>u&&u.name&&u.username?'@'+u.username:'';

/* ---------- auth ---------- */
const Auth={
 methods:()=>req('/api/collections/users/auth-methods',{noAuth:1}),
 async password(identity,password){return req('/api/collections/users/auth-with-password',{body:{identity,password},noAuth:1})},
 otpRequest:email=>req('/api/collections/users/request-otp',{body:{email,lang:LANG},noAuth:1}),
 otpLogin:(otpId,code,mfaId)=>req('/api/collections/users/auth-with-otp',{body:Object.assign({otpId,password:code},mfaId?{mfaId}:{}),noAuth:1}),
 async google(age){const m=await Auth.methods();const p=((m.oauth2||{}).providers||[]).find(x=>x.name==='google');if(!p)throw new Error(t('Google login isn’t available right now.'));
  LS.set('paul2-oauth',{provider:'google',state:p.state,verifier:p.codeVerifier,age:!!age,at:Date.now()});{const u=new URL(p.authURL+encodeURIComponent(location.origin+'/'));u.searchParams.set('prompt','select_account');location.href=u.toString()}},
 async googleBack(){const sp=new URLSearchParams(location.search);const code=sp.get('code'),state=sp.get('state'),err=sp.get('error');if(!code&&!err)return null;
  history.replaceState(null,'',location.pathname+'#/chats');const o=LS.get('paul2-oauth');LS.set('paul2-oauth',null);
  if(err)return{error:err==='access_denied'?'':t('Google said: ')+err};
  if(!o||o.state!==state)return{error:t('The Google login got interrupted. Please try again in the same browser.')};
  try{const a=await req('/api/collections/users/auth-with-oauth2',{noAuth:1,body:{provider:o.provider,code,codeVerifier:o.verifier,redirectURL:location.origin+'/',createData:{age_ok:!!o.age,emailVisibility:false,username:'user'+String(Math.floor(100000+Math.random()*900000)),inviter:o.age?(LS.get('p2m-inv')||{}).c||(LS.get('p2m-inv')||{}).u||'':''}}});if(o.age)LS.set('p2m-inv',null);return{auth:a}}
  catch(e){if(e.data&&e.data.mfaId)return{mfaId:e.data.mfaId};return{error:e.message}}},
 signup:(b)=>req('/api/collections/users/records',{body:Object.assign({emailVisibility:false},b),noAuth:1}),
 verify:email=>req('/api/collections/users/request-verification',{body:{email,lang:LANG},noAuth:1}),
 reset:email=>req('/api/collections/users/request-password-reset',{body:{email,lang:LANG},noAuth:1}),
 async refresh(){if(!AUTH)return;try{const a=await req('/api/collections/users/auth-refresh',{method:'POST'});setAuth(a)}catch(e){if(e.status===401||e.status===403||e.status===404)setAuth(null)}}};

/* ---------- end-to-end encryption (same format as before, so old chats still open) ---------- */
const b64=buf=>{let s='';const a=new Uint8Array(buf);for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode.apply(null,a.subarray(i,i+8192));return btoa(s)},unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const E2E={_k:null,_s:new Map(),
 async key(){if(this._k&&this._k.uid===meId())return this._k;const C=crypto.subtle,kn='paul2-e2e-'+meId(),fk='p2m-fresh-'+meId();let st=LS.get(kn),priv,pub;const fresh=LS.get(fk);
  // a device whose key isn't the account's key (made before linking existed, or replaced since) must be linked again
  if(me().pubkey&&!fresh&&(!st||!st.priv||st.pub!==me().pubkey)){const e=new Error(t('This message can’t be read on this device.'));e.link=1;throw e}
  if(st&&st.priv&&st.pub){priv=await C.importKey('jwk',st.priv,{name:'ECDH',namedCurve:'P-256'},false,['deriveKey']);pub=st.pub}
  else{const kp=await C.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveKey']);priv=kp.privateKey;pub=b64(await C.exportKey('raw',kp.publicKey));st={priv:await C.exportKey('jwk',kp.privateKey),pub,old:(st&&st.old)||[]};LS.set(kn,st)}
  this._k={uid:meId(),priv,pub};this._s.clear();this._o=null;
  if(me().pubkey!==pub){try{setMe(await edit('users',meId(),{pubkey:pub}));LS.set(fk,null)}catch(e){}}else if(fresh){LS.set(fk,null)}
  return this._k},
 // keys this device used before (kept so older messages still open)
 async olds(){if(this._o)return this._o;const st=LS.get('paul2-e2e-'+meId())||{},out=new Map();
  for(const o of st.old||[]){try{if(o&&o.priv&&o.pub&&!out.has(o.pub))out.set(o.pub,await crypto.subtle.importKey('jwk',o.priv,{name:'ECDH',namedCurve:'P-256'},false,['deriveKey']))}catch(e){}}
  return this._o=out},
 async sharedWith(priv,mine,other){const k=mine+'>'+other;if(this._s.has(k))return this._s.get(k);const p=await crypto.subtle.importKey('raw',unb64(other),{name:'ECDH',namedCurve:'P-256'},false,[]);
  const s=await crypto.subtle.deriveKey({name:'ECDH',public:p},priv,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);this._s.set(k,s);return s},
 async shared(other){if(this._s.has(other))return this._s.get(other);const k=await this.key();const p=await crypto.subtle.importKey('raw',unb64(other),{name:'ECDH',namedCurve:'P-256'},false,[]);
  const s=await crypto.subtle.deriveKey({name:'ECDH',public:p},k.priv,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);this._s.set(other,s);return s},
 async seal(text,theirPub){const k=await this.key(),iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},await this.shared(theirPub),new TextEncoder().encode(text));return['e1',k.pub,theirPub,b64(iv),b64(ct)].join('.')},
 async open(env){const p=String(env||'').split('.');if(p[0]!=='e1'||p.length!==5)return null;try{const k=await this.key();let priv=k.priv,mine=k.pub,other=p[1]===k.pub?p[2]:p[2]===k.pub?p[1]:null;
  if(!other){const o=await this.olds();if(o.has(p[1])){mine=p[1];other=p[2]}else if(o.has(p[2])){mine=p[2];other=p[1]}else return null;priv=o.get(mine)}
  const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(p[3])},await this.sharedWith(priv,mine,other),unb64(p[4]));return new TextDecoder().decode(pt)}catch(e){return null}},
 async sealG(text,pubs){const k=await this.key(),C=crypto.subtle,raw=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12));
  const K=await C.importKey('raw',raw,'AES-GCM',false,['encrypt']);const ct=await C.encrypt({name:'AES-GCM',iv},K,new TextEncoder().encode(text));const keys={};
  for(const [uid,pub] of Object.entries(pubs)){try{const wi=crypto.getRandomValues(new Uint8Array(12));keys[uid]=b64(wi)+':'+b64(await C.encrypt({name:'AES-GCM',iv:wi},await this.shared(pub),raw))}catch(e){}}
  return['g1',k.pub,b64(iv),b64(ct),btoa(JSON.stringify(keys))].join('.')},
 async openG(env){const p=String(env||'').split('.');if(p[0]!=='g1'||p.length!==5)return null;try{const w=JSON.parse(atob(p[4]))[meId()];if(!w)return null;const [wi,wk]=w.split(':'),C=crypto.subtle;const k=await this.key();let raw=null;
  for(const [mine,priv] of [[k.pub,k.priv],...(await this.olds())]){try{raw=await C.decrypt({name:'AES-GCM',iv:unb64(wi)},await this.sharedWith(priv,mine,p[1]),unb64(wk));break}catch(e){}}if(!raw)return null;const K=await C.importKey('raw',raw,'AES-GCM',false,['decrypt']);
  return new TextDecoder().decode(await C.decrypt({name:'AES-GCM',iv:unb64(p[2])},K,unb64(p[3])))}catch(e){return null}},
 // m.plain: decrypted text ('' if none, null if this device can't read it); m.re: reply info
 async openMsg(m){if(m.plain!==undefined)return m;let p='';if(m.text)p=m.text.startsWith('g1.')?await this.openG(m.text):await this.open(m.text);
  m.plain=p;m.re=null;m.lp=null;m.f=null;m.cg=null;m.nw=null;if(p&&p.charCodeAt(0)===123&&p.startsWith('{"v":2')){try{const o=JSON.parse(p);m.plain=o.t||'';m.re=o.re||null;m.lp=o.lp||null;if(o.cg&&typeof o.cg.id==='string')m.cg=o.cg;if(o.f&&m.enc&&o.f.k)m.f=o.f;m.nw=newsPost(o.nw)}catch(e){}}return m},
 openAll(ms){return Promise.all(ms.map(m=>this.openMsg(m)))}};

/* ---------- other people's keys ---------- */
// Someone who logs in on a new device without linking it gets a new key. Always lock messages for their newest key
// (an open app could still have the old one), and show a note in the chat when a key changed, like Signal's safety number.
const Keys={_at:new Map(),
 ln:()=>'p2m-keys-'+meId(),cn:()=>'p2m-keych-'+meId(),
 async fresh(ids){const now=Date.now(),need=[...new Set(ids)].filter(id=>id&&id!==meId()&&id!=='ai'&&now-(this._at.get(id)||0)>20000);
  if(need.length){try{const r=await list('users',{filter:need.map(id=>'id='+q(id)).join('||'),perPage:50,fields:'id,pubkey'});
   for(const x of r.items||[]){this._at.set(x.id,now);const u=USERS.get(x.id);if(u)u.pubkey=x.pubkey;else await user(x.id)}}catch(e){}}
  let ch=false;for(const id of ids)if(this.check(USERS.get(id)))ch=true;return ch},
 // true when this person's key is different from the one we saw before
 check(u){if(!u||!u.id||!u.pubkey||u.id===meId()||u.id==='ai'||!AUTH)return false;const seen=LS.get(this.ln())||{},o=seen[u.id];if(o===u.pubkey)return false;
  seen[u.id]=u.pubkey;LS.set(this.ln(),seen);if(!o)return false;
  const c=LS.get(this.cn())||{};c[u.id]=(c[u.id]||[]).concat(new Date().toISOString()).slice(-5);LS.set(this.cn(),c);return true},
 changes(uid){return(LS.get(this.cn())||{})[uid]||[]}};

/* ---------- chats ---------- */
const convKey=m=>m.group?'g:'+m.group:'u:'+(m.from===meId()?m.to:m.from);
// A News post shared in a chat ({nw}): only these fields, each with a size limit; anything else is dropped.
function newsPost(n){
 if(!n||typeof n!=='object'||!/^[a-f0-9]{20}$/.test(n.id||''))return null;
 const str=(v,k)=>typeof v==='string'?v.slice(0,k):'',url=v=>typeof v==='string'&&/^https:\/\/[^\s"<>]+$/.test(v)&&v.length<=1500?v:'';
 const out={id:n.id,t:str(n.t,300),s:str(n.s,80),d:str(n.d,400),i:url(n.i),u:url(n.u),st:Number.isFinite(n.st)?Math.round(n.st):0,m:str(n.m,1000)};
 return out.t?out:null
}
const Chat={
 recent:()=>list('messages',{sort:'-created',perPage:300,fields:'id,from,to,group,text,image,video,enc,created,collectionId'}),
 groups:async()=>Grp.openAll(await all('groups',{sort:'-updated'})),
 dm:(uid,before)=>list('messages',{filter:'((from='+q(meId())+'&&to='+q(uid)+')||(from='+q(uid)+'&&to='+q(meId())+'))'+(before?'&&created<'+q(before):''),sort:'-created',perPage:60}),
 grp:(gid,before)=>list('messages',{filter:'group='+q(gid)+(before?'&&created<'+q(before):''),sort:'-created',perPage:60}),
 // cid: our own record id, so sending the same message again (after a dropped connection) can't store it twice
 async send({to,group,text,re,file,lp,cid,cg,nw}){let body={from:meId()};if(cid)body.id=cid;let plain=text||'',sealed=null;nw=newsPost(nw);
  // photos/videos are locked on this device; the key rides inside the encrypted text
  if(file&&await Media.ok()){await Safe.check(file.blob,file.kind);sealed=await Media.seal(file.blob,file.kind,file.name)}
  if((plain&&(re||lp||cg||nw))||sealed)plain=JSON.stringify({v:2,t:plain,re:re||undefined,lp:lp||undefined,f:sealed?sealed.meta:undefined,cg:cg||undefined,nw:nw||undefined});
  if(plain)await Keys.fresh(group?group.members:[to]);
  if(plain){if(group){const g=group;const pubs={};for(const id of g.members){const u=await user(id);if(u&&u.pubkey)pubs[id]=u.pubkey}
    const k=await E2E.key();pubs[meId()]=k.pub;body.text=await E2E.sealG(plain,pubs)}
   else{const u=await user(to);let pub=to===meId()?(await E2E.key()).pub:u&&u.pubkey;if(!pub){try{const f=await one('users',to);USERS.set(to,f);pub=f.pubkey}catch(e){}}
    if(!pub)throw new Error(t('This person needs to open Nefima once before you can message them.'));body.text=await E2E.seal(plain,pub)}}
  if(group)body.group=group.id;else body.to=to;
  if(file){const fd=new FormData();for(const [k,v] of Object.entries(body))fd.append(k,v);if(sealed)fd.append('enc',sealed.blob,'file.bin');else fd.append(file.kind,file.blob,file.name);body=fd}
  let r;try{r=await make('messages',body)}catch(e){
   // already stored by an earlier try (the reply got lost): use that one instead of a copy
   if(cid&&e.status>=400&&e.status<500){let x=null;try{x=await one('messages',cid)}catch(e2){}if(x&&x.from===meId())r=x}if(!r)throw e}
  if(sealed){r.f=sealed.meta;Media.prime(r,'enc',file.blob)}return r},
 del:id=>kill('messages',id),
 group:async id=>Grp.open(await one('groups',id)),
 // new groups get a locked name + picture once the server can take them
 async createGroup(name,members,img){if(await Media.caps('egroups'))return Grp.create(name,members,img);const fd=new FormData();fd.append('name',name);[meId(),...members].forEach(m=>fd.append('members',m));fd.append('admins',meId());if(img)fd.append('image',img,'group.jpg');return make('groups',fd)},
 // b: {name} / {pic: blob} / {members, admins} ...
 async updateGroup(id,b){const g=S.groups.get(id)||await this.group(id);if(g&&g.meta)return Grp.patch(g,b);
  if(b.pic){const fd=new FormData();fd.append('image',b.pic,'group.jpg');b=fd}return Grp.open(await edit('groups',id,b))}};

/* ---------- friends ---------- */
const Friends={
 async list(){const [out,inn]=await Promise.all([all('follows',{filter:'follower='+q(meId()),fields:'id,following'}),all('follows',{filter:'following='+q(meId()),fields:'id,follower'})]);
  const back=new Set(inn.map(f=>f.follower));const ids=out.map(f=>f.following).filter(id=>back.has(id));
  await Promise.all(ids.map(user));return ids.map(id=>USERS.get(id)).filter(u=>u&&!u.gone)},
 requests:()=>all('friend_requests',{sort:'-created'}),
 request:to=>req('/api/p2/friend/request',{body:{to}}),
 accept:id=>req('/api/p2/friend/accept',{body:{id}}),
 decline:id=>req('/api/p2/friend/decline',{body:{id}}),
 async remove(uid){const f=await list('follows',{filter:'follower='+q(meId())+'&&following='+q(uid)});for(const x of f.items)await kill('follows',x.id)},
 async search(term){term=term.trim().replace(/^@/,'').toLowerCase();if(term.length<2)return[];
  const r=await list('users',{filter:'(username~'+q(term)+'||name~'+q(term)+')&&id!='+q(meId()),perPage:30,sort:'username',fields:'id,username,name,avatar,collectionId,collectionName,pubkey,verified,mod,reviewer,ambassador'});
  r.items.forEach(u=>{if(!USERS.has(u.id))USERS.set(u.id,u)});return r.items},
 blocks:()=>all('blocks',{filter:'blocker='+q(meId())}),
 block:uid=>make('blocks',{blocker:meId(),blocked:uid}),
 unblock:id=>kill('blocks',id)};

/* ---------- calls (server side) ---------- */
const CallAPI={
 start:b=>req('/api/p2/call/start',{body:b,retry:2}),
 join:id=>req('/api/p2/call/join',{body:{call:id},retry:8}),
 leave:id=>req('/api/p2/call/leave',{body:{call:id},retry:4}),
 async signal(call,to,kind,data){const d=data?JSON.stringify(data):'';
  if(CallAPI.direct!==false){try{const r=await req('/api/p2/call/signal',{body:{call,to,kind,data:d},retry:3});CallAPI.direct=true;return r}catch(e){if(e.status!==404)throw e;CallAPI.direct=false}}
  return make('signals',{call,from:meId(),to,kind,data:d})},
 async ice(){if(CallAPI._ice&&CallAPI._ice.t>Date.now())return CallAPI._ice.v;let v=[];try{const r=(await req('/api/p2/call/ice',{retry:4})).iceServers;if(Array.isArray(r))v=r}catch(e){}if(!v.length)return[{urls:'stun:stun.l.google.com:19302'}];CallAPI._ice={v,t:Date.now()+1800e3};return v},
 async history(){try{return await req('/api/p2/call/history',{retry:2})}catch(e){if(e.status!==404)throw e}return list('calls',{sort:'-created',perPage:80})},
 signalsSince:(call,since)=>list('signals',{filter:'call='+q(call)+'&&to='+q(meId())+'&&created>='+q(since),sort:'created',perPage:200})};

/* ---------- realtime: one live connection, with automatic reconnect ---------- */
const RT={es:null,id:'',subs:['messages','calls','signals','friend_requests','groups','notices','reminders','announcements','p2'],h:new Set(),state:'off',last:0,retry:0,log:[],
 on(f){this.h.add(f);return()=>this.h.delete(f)},
 emit(topic,d){this.last=Date.now();for(const f of this.h)try{f(topic,d)}catch(e){console.error(e)}},
 note(s){this.log.unshift(new Date().toLocaleTimeString()+' '+s);this.log.length=Math.min(this.log.length,20)},
 start(){if(!AUTH)return;if(window.P2_FAKE_RT){this.state='open';window.P2_FAKE_RT((tp,d)=>this.emit(tp,d));return}
  if(this.es)return;let es;try{es=this.es=new EventSource(API+'/api/realtime')}catch(e){return}this.state='connecting';
  es.addEventListener('PB_CONNECT',async e=>{try{this.id=JSON.parse(e.data).clientId;await req('/api/realtime',{body:{clientId:this.id,subscriptions:this.subs}});this.state='open';this.retry=0;this.last=Date.now();this.note('connected');this.emit('_open',{})}catch(x){this.state='error';this.note('subscribe failed '+(x&&x.message))}});
  for(const s of this.subs)es.addEventListener(s,e=>{let d;try{d=JSON.parse(e.data)}catch(x){return}this.emit(s,d)});
  es.onerror=()=>{if(es.readyState===2){this.note('dropped');this.state='off';this.es=null;clearTimeout(this.rt);this.rt=setTimeout(()=>this.start(),Math.min(15000,1000*2**this.retry++))}}},
 stop(){if(this.es){this.es.close();this.es=null}this.state='off';this.id=''},
 kick(){if(!AUTH)return;if(!this.es||this.es.readyState===2){this.stop();this.start()}}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)RT.kick()});
window.addEventListener('online',()=>RT.kick());

/* ---------- notifications ---------- */
const isIOS=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const pushOK=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const Push={
 state(){if(!pushOK())return isIOS()&&!standalone()?'ios':'unsupported';if(Notification.permission==='denied')return'blocked';return LS.get('paul2-push')===meId()&&Notification.permission==='granted'?'on':'off'},
 reg:()=>navigator.serviceWorker.register('/sw.js'),
 async enable(){if(Notification.permission!=='granted'&&await Notification.requestPermission()!=='granted')throw Object.assign(new Error('blocked'),{blocked:1});
  const reg=await Push.reg();await navigator.serviceWorker.ready;const {key}=await req('/api/p2/push/key');
  const k=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-key.length%4)%4)),c=>c.charCodeAt(0));
  let sub=await reg.pushManager.getSubscription();if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:k});const j=sub.toJSON();
  await req('/api/p2/push/sub',{body:{endpoint:j.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth,lang:LANG,old:LS.get('p2m-oldpush')||undefined}});LS.set('p2m-oldpush',null);LS.set('paul2-push',meId());return true},
 async disable(){try{const reg=await navigator.serviceWorker.getRegistration('/');const sub=reg&&await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe()}catch(e){}LS.set('paul2-push',null)},
 test:()=>req('/api/p2/push/test',{method:'POST'}),
 async clear(tag){try{const reg=await navigator.serviceWorker.getRegistration('/');if(!reg)return;for(const n of await reg.getNotifications(tag?{tag}:{}))n.close()}catch(e){}}};
if('serviceWorker' in navigator&&!window.P2_FAKE&&LS.get('paul2-push'))Push.reg().catch(()=>{});

/* ---------- pictures ---------- */
async function shrink(f,max,square){const url=URL.createObjectURL(f);try{const img=new Image();img.src=url;await img.decode();let w=img.naturalWidth,h=img.naturalHeight,sx=0,sy=0,sw=w,sh=h;
 if(square){const m=Math.min(w,h);sx=(w-m)/2;sy=(h-m)/2;sw=sh=m;w=h=Math.min(m,max)}else{const k=Math.min(1,max/Math.max(w,h));w=Math.round(w*k);h=Math.round(h*k)}
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(img,sx,sy,sw,sh,0,0,w,h);
 return await new Promise(r=>c.toBlob(r,'image/jpeg',.86))}finally{URL.revokeObjectURL(url)}}

/* ---------- visitor stats (GoatCounter): only on the real site. Screens and a few actions are counted,
   never who you are, who you talk to, or what you write. No cookies. ---------- */
const STATS={on:OLDSITE||/(^|\.)nefima\.com$/.test(location.hostname),q:[],last:''};
if(STATS.on){const s=document.createElement('script');s.async=true;s.dataset.goatcounter='https://'+(OLDSITE?'paul2':'nefima')+'.goatcounter.com/count';s.dataset.goatcounterSettings='{"no_onload":true}';s.src='https://gc.zgo.at/count.js';
 s.onload=()=>{const q=STATS.q.splice(0);q.forEach(f=>f())};document.head.appendChild(s)}
function stat(path,title,event){if(!STATS.on)return;if(path==='signup'){try{if(sessionStorage.p2su)return;sessionStorage.p2su=1}catch(e){}}if(!event){if(path===STATS.last)return;STATS.last=path}
 const go=()=>{try{window.goatcounter.count({path,title:title||path,event:!!event})}catch(e){}};if(window.goatcounter&&window.goatcounter.count)go();else STATS.q.push(go)}
