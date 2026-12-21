/* Fake Paul2 server for local testing: data in localStorage, live updates over BroadcastChannel.
   Open index.html?as=paul2 (or mila, sam...) - each tab can be a different person. */
(function(){
const AS=new URLSearchParams(location.search).get('as')||'paul2';
// every tab gets its own copy of the app's own storage, the fake server's data is shared
const raw={get:Storage.prototype.getItem,set:Storage.prototype.setItem,rm:Storage.prototype.removeItem};
const pk=k=>(/^p2fake|^paul2-e2e-/.test(k)?k:AS+':'+k);
Storage.prototype.getItem=function(k){return raw.get.call(this,pk(k))};Storage.prototype.setItem=function(k,v){return raw.set.call(this,pk(k),v)};Storage.prototype.removeItem=function(k){return raw.rm.call(this,pk(k))};
const J=k=>{try{return JSON.parse(raw.get.call(localStorage,k))}catch(e){return null}},W=(k,v)=>raw.set.call(localStorage,k,JSON.stringify(v));
const bc=new BroadcastChannel('p2fake');let listener=null;
const now=(o=0)=>new Date(Date.now()+o).toISOString().replace('T',' ');
const rid=()=>Math.random().toString(36).slice(2,9)+Math.random().toString(36).slice(2,9);
const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf))),unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function sealFrom(privJwk,myPub,theirPub,text){const C=crypto.subtle;const priv=await C.importKey('jwk',privJwk,{name:'ECDH',namedCurve:'P-256'},false,['deriveKey']);
 const pub=await C.importKey('raw',unb64(theirPub),{name:'ECDH',namedCurve:'P-256'},false,[]);const k=await C.deriveKey({name:'ECDH',public:pub},priv,{name:'AES-GCM',length:256},false,['encrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));return['e1',myPub,theirPub,b64(iv),b64(await C.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(text)))].join('.')}
async function sealG(privJwk,myPub,pubs,text){const C=crypto.subtle;const priv=await C.importKey('jwk',privJwk,{name:'ECDH',namedCurve:'P-256'},false,['deriveKey']);
 const raw32=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12));const K=await C.importKey('raw',raw32,'AES-GCM',false,['encrypt']);const ct=await C.encrypt({name:'AES-GCM',iv},K,new TextEncoder().encode(text));const keys={};
 for(const [uid,p] of Object.entries(pubs)){const pub=await C.importKey('raw',unb64(p),{name:'ECDH',namedCurve:'P-256'},false,[]);const s=await C.deriveKey({name:'ECDH',public:pub},priv,{name:'AES-GCM',length:256},false,['encrypt']);const wi=crypto.getRandomValues(new Uint8Array(12));keys[uid]=b64(wi)+':'+b64(await C.encrypt({name:'AES-GCM',iv:wi},s,raw32))}
 return['g1',myPub,b64(iv),b64(ct),btoa(JSON.stringify(keys))].join('.')}
function pic(w,h,a,b,label){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,w,h);g.addColorStop(0,a);g.addColorStop(1,b);x.fillStyle=g;x.fillRect(0,0,w,h);
 x.fillStyle='rgba(255,255,255,.25)';for(let i=0;i<6;i++){x.beginPath();x.arc(w*(.15+i*.15),h*(.75-((i%2)*.2)),h*(.18+(i%3)*.05),0,7);x.fill()}
 x.fillStyle='rgba(0,0,0,.18)';x.beginPath();x.moveTo(0,h);x.lineTo(w*.35,h*.45);x.lineTo(w*.6,h*.8);x.lineTo(w*.8,h*.55);x.lineTo(w,h*.9);x.lineTo(w,h);x.fill();
 if(label){x.fillStyle='#fff';x.font='bold '+Math.round(h/7)+'px sans-serif';x.fillText(label,w*.06,h*.2)}return c.toDataURL('image/jpeg',.85)}
async function seed(){const C=crypto.subtle;
 const P=[['paul2','Paul',1],['mila','Mila Jansen',0],['sam','Sam de Vries',0],['noor','Noor El Amrani',1],['lucas','Lucas Peeters',0],['emma','Emma Dubois',0],['jules','Jules Martin',0],['zoe','Zoë Bakker',0],['kevin','Kevin Deals',0],['cla','claudio spagnoli',0]];
 const db={users:{},messages:[],groups:{},follows:[],friend_requests:[],blocks:[],calls:[],signals:[],notices:[],reports:[],files:{},keys:{},receipts:[],announcements:[],stories:[],story_views:[]};
 for(const [un,name,pic1] of P){const kp=await C.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveKey']);const pub=b64(await C.exportKey('raw',kp.publicKey));const id='u_'+un;
  db.users[id]={id,collectionId:'_pb_users_auth_',collectionName:'users',username:un,name,email:un+'@example.com',verified:true,avatar:'',bio:'',pubkey:pub,twofa:false,prefs:{},created:now(-90*864e5)};
  db.keys[id]={priv:await C.exportKey('jwk',kp.privateKey),pub};raw.set.call(localStorage,'paul2-e2e-'+id,JSON.stringify(db.keys[id]))}
 db.users.u_paul2.bio='Making paul2.org';db.users.u_paul2.mod=true;db.users.u_cla.reviewer=true;db.users.u_mila.ambassador=true;db.users.u_sam.invited_by='u_paul2';db.users.u_jules.invited_by='u_paul2';db.users.u_jules.verified=false;db.users.u_noor.ambassador=true;db.users.u_mila.bio='Coffee, books and long walks ☕';
 db.files['u_noor/av.jpg']=pic(256,256,'#f07c1e','#e5407a');db.users.u_noor.avatar='av.jpg';
 db.files['u_paul2/av.jpg']=pic(256,256,'#2b5cff','#7c3aed');db.users.u_paul2.avatar='av.jpg';
 db.files['u_lucas/av.jpg']=pic(256,256,'#0f9d8a','#1fa855');db.users.u_lucas.avatar='av.jpg';
 const fr=(a,b)=>{db.follows.push({id:rid(),follower:a,following:b},{id:rid(),follower:b,following:a})};
 ['u_mila','u_sam','u_noor','u_lucas','u_emma','u_zoe'].forEach(u=>fr('u_paul2',u));fr('u_mila','u_sam');fr('u_paul2','u_cla');fr('u_mila','u_noor');
 db.friend_requests.push({id:rid(),from:'u_jules',to:'u_paul2',created:now(-3600e3)});
 const g1={id:'g_trip',collectionId:'groups',collectionName:'groups',name:'Weekend trip 🏕️',members:['u_paul2','u_mila','u_sam','u_noor'],admins:['u_paul2'],image:'',created:now(-6*864e5),updated:now(-864e5)};
 const g2={id:'g_fam',collectionId:'groups',collectionName:'groups',name:'Study group',members:['u_paul2','u_lucas','u_emma','u_zoe'],admins:['u_lucas'],image:'',created:now(-20*864e5),updated:now(-2*864e5)};
 db.files['g_trip/g.jpg']=pic(256,256,'#0ea5e9','#1fa855');g1.image='g.jpg';db.groups[g1.id]=g1;db.groups[g2.id]=g2;
 const dm=async(from,to,text,ago,extra)=>{const k=db.keys[from];db.messages.push(Object.assign({id:rid(),collectionId:'messages',collectionName:'messages',from,to,group:'',text:text?await sealFrom(k.priv,k.pub,db.users[to].pubkey,text):'',image:'',video:'',created:now(-ago*60e3)},extra||{}))};
 const gm=async(from,g,text,ago,extra)=>{const k=db.keys[from];const pubs={};for(const m of g.members)pubs[m]=db.users[m].pubkey;db.messages.push(Object.assign({id:rid(),collectionId:'messages',collectionName:'messages',from,to:'',group:g.id,text:text?await sealG(k.priv,k.pub,pubs,text):'',image:'',video:'',created:now(-ago*60e3)},extra||{}))};
 const day=1440;
 await dm('u_mila','u_paul2','Hey! Are you coming on Saturday?',day+200);await dm('u_paul2','u_mila','Yes! What time?',day+190);await dm('u_mila','u_paul2','Around 7. Bring snacks 😄',day+185);
 await dm('u_paul2','u_mila','Deal 👍',day+180);await dm('u_mila','u_paul2','Did you finish the new website?',42);await dm('u_paul2','u_mila','Almost. It’s a proper messenger now, with calls and everything',40);
 await dm('u_mila','u_paul2','No way, show me!',38);const im=rid();db.files[im+'/photo.jpg']=pic(900,640,'#1e3a8a','#7c3aed','Paul2');await dm('u_paul2','u_mila','Here’s a sneak peek',37,{id:im,image:'photo.jpg'});
 await dm('u_mila','u_paul2','🔥🔥🔥',36);await dm('u_mila','u_paul2','That looks really clean. Can we try a video call tonight?',3);
 await gm('u_sam',g1,'Who’s driving on Friday?',300);await gm('u_noor',g1,'I can take 3 people 🚗',290);await gm('u_paul2',g1,'I’ll bring the tent',250);
 const ph=rid();db.files[ph+'/lake.jpg']=pic(800,600,'#0ea5e9','#22c55e');await gm('u_mila',g1,'Look at this lake, it’s right next to the campsite',25,{id:ph,image:'lake.jpg'});await gm('u_sam',g1,'Perfect for swimming',12);
 await dm('u_sam','u_paul2','Can you send me the link to the playlist?',3*day);await dm('u_paul2','u_sam','Sure, here: https://example.com/playlist',3*day-5);
 await dm('u_noor','u_paul2','Thanks for yesterday!',2*day);await dm('u_lucas','u_paul2','See you at practice',5*day);
 await gm('u_lucas',g2,'Exam is moved to Thursday',2*day+30);await gm('u_emma',g2,'Ugh. Ok, library tomorrow at 2?',2*day+20);await gm('u_zoe',g2,'I’m in',2*day+10);
 // round 3 sample data: ticks, an announcement, stories, reports
 db.receipts.push({id:rid(),user:'u_mila',peer:'u_paul2',group:'',delivered:now(-60e3),read:now(-36*60e3)},{id:rid(),user:'u_sam',peer:'u_paul2',group:'',delivered:now(-2*864e5),read:''},
  {id:rid(),user:'u_mila',peer:'',group:'g_trip',delivered:now(-60e3),read:now(-60e3)},{id:rid(),user:'u_sam',peer:'',group:'g_trip',delivered:now(-60e3),read:now(-60e3)},{id:rid(),user:'u_noor',peer:'',group:'g_trip',delivered:now(-60e3),read:''});
 db.announcements.push({id:rid(),collectionId:'announcements',collectionName:'announcements',author:'u_paul2',text:'Welcome to Paul2 👋\nPrivate messages and calls, no ads, ever. Tip: tap ⋯ on any message and pick Remind me later.',created:now(-3*864e5)});
 const sto=(user,mins,o)=>{const x=Object.assign({id:rid(),collectionId:'stories',collectionName:'stories',user,image:'',video:'',poster:'',text:'',bg:'',viewers:db.follows.filter(f=>f.follower===user).map(f=>f.following).filter(v=>db.follows.some(f=>f.follower===v&&f.following===user)),created:now(-mins*60e3)},o);if(o.pic){x.image='s.jpg';db.files[x.id+'/s.jpg']=o.pic;delete x.pic}db.stories.push(x)};
 sto('u_mila',130,{pic:pic(720,1280,'#f97316','#db2777','Sunset'),text:'Best evening of the year 🌅'});sto('u_mila',40,{text:'Who wants to go camping next weekend? ⛺',bg:'#16a34a'});
 sto('u_sam',25,{text:'New playlist is out 🎧',bg:'#7c3aed'});sto('u_noor',300,{pic:pic(720,1280,'#0ea5e9','#1e3a8a','Beach')});
 db.reports.push({id:rid(),collectionId:'reports',reporter:'u_mila',target:'u_kevin',message:'',post:'',reason:'spam',note:'Keeps sending me crypto links',snapshot:'(chat message, as shown to the reporter)\nInvest 100 euro now and get 10x back!! https://crypto-deals.example',status:'open',created:now(-50*60e3)},
  {id:rid(),collectionId:'reports',reporter:'u_sam',target:'u_kevin',message:'',post:'',reason:'mean',note:'',snapshot:'@kevin · Kevin Deals\nDM me for deals',status:'open',created:now(-20*60e3)});
 db.feedback=[{id:'fb_q1',collectionId:'feedback',user:'u_mila',kind:'question',text:'Can I stop getting alerts from one group without leaving it?',screen:'chats',device:'iPhone · app · nl · 390×844',status:'open',last:now(-12*60e3),lastby:'staff',replies:1,created:now(-50*60e3)},
  {id:'fb_q2',collectionId:'feedback',user:'u_sam',kind:'question',text:'Is there a way to move my chats to a new phone? I am getting one for Christmas 🎄',screen:'settings/devices',device:'Android · Chrome · en · 412×915',status:'open',last:now(-6*60e3),lastby:'user',replies:0,created:now(-6*60e3)},
  {id:rid(),collectionId:'feedback',user:'u_mila',kind:'idea',text:'Could you add voice messages? Like hold the mic button and it records 🎤',screen:'chat',device:'iPhone · app · nl · 390×844',status:'open',last:now(-35*60e3),lastby:'user',replies:0,created:now(-35*60e3)},
  {id:rid(),collectionId:'feedback',user:'u_sam',kind:'bug',text:'When I rotate my phone during a video call the picture goes black for a second.',screen:'chat',device:'Android · Chrome · en · 412×915',status:'open',created:now(-3*3600e3)},
  {id:rid(),collectionId:'feedback',user:'u_noor',kind:'love',text:'Love that there are no ads. Told my whole class about it!',screen:'chats',device:'Windows · Edge · en · 1536×730',status:'open',created:now(-26*3600e3)}];
 db.support_replies=[{id:'sr_1',collectionId:'support_replies',feedback:'fb_q1',author:'u_cla',staff:true,text:'Hi Mila! Yes: open the group, tap its name at the top and turn on "Mute notifications". You stay in the group and can still read everything.',created:now(-12*60e3)}];
 db.calls.push({id:rid(),collectionId:'calls',from:'u_mila',group:'',members:['u_mila','u_paul2'],joined:[],video:true,answered:true,ended:true,created:now(-day*1-300*60e3)},
  {id:rid(),collectionId:'calls',from:'u_paul2',group:'',members:['u_paul2','u_sam'],joined:[],video:false,answered:true,ended:true,created:now(-2*day*60e3)},
  {id:rid(),collectionId:'calls',from:'u_noor',group:'',members:['u_noor','u_paul2'],joined:[],video:false,answered:false,ended:true,created:now(-95*60e3)},
  {id:rid(),collectionId:'calls',from:'u_sam',group:'g_trip',members:g1.members,joined:[],video:true,answered:true,ended:true,created:now(-4*day*60e3)});
 return db}
let DB=null;const ready=(async()=>{DB=J('p2fake-db');if(!DB||new URLSearchParams(location.search).has('reset')){DB=await seed();W('p2fake-db',DB)}
 for(const [id,k] of Object.entries(DB.keys))if(!raw.get.call(localStorage,'paul2-e2e-'+id)&&raw.get.call(localStorage,'p2fake-nokey')!==id)raw.set.call(localStorage,'paul2-e2e-'+id,JSON.stringify(k))})();
const save=()=>W('p2fake-db',DB),load=()=>{DB=J('p2fake-db')||DB};
const err=(status,message,data)=>{const e=new Error(message);e.status=status;e.data=Object.assign({message},data||{});throw e};
const invFind=v=>{v=String(v||'').replace(/^.*#\/invite\//,'').replace(/^@/,'').toLowerCase();return DB.users[v]||Object.values(DB.users).find(u=>u.username===v&&u.verified&&!u.banned)||null};
const invCount=id=>{const u=DB.users[id];if(!u)return;const n=Object.values(DB.users).filter(x=>x.invited_by===id&&x.verified&&!x.banned).length;const earn=n>=2&&!u.ambassador;if(earn)u.ambassador=true;save();emit('p2','create',{t:'inv',n,ambassador:!!u.ambassador},[id])};
const emit=(topic,action,record,to)=>{const m={topic,action,record,to};bc.postMessage(m);deliver(m)};
function deliver(m){if(!listener)return;const a=J(AS+':paul2-auth');const me=a&&a.record&&a.record.id;if(!me)return;if(m.to&&!m.to.includes(me))return;
 setTimeout(()=>{if(m.topic==='p2')listener('p2',m.record);else listener(m.topic,{action:m.action,record:JSON.parse(JSON.stringify(m.record))})},window.P2_FAKE_LAG||30)}
bc.onmessage=e=>{load();deliver(e.data)};
const ids=s=>[...String(s||'').matchAll(/"([^"]*)"/g)].map(x=>x[1]);
const mutual=(a,b)=>DB.follows.some(f=>f.follower===a&&f.following===b)&&DB.follows.some(f=>f.follower===b&&f.following===a);
const uOut=u=>{const o=Object.assign({},u);return o};
async function parseBody(b){if(!(b instanceof FormData))return{json:b||{},files:{}};const json={},files={};for(const [k,v] of b.entries()){if(v instanceof Blob){files[k]=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r({name:(v.name||k)+'',data:fr.result});fr.readAsDataURL(v)})}else{if(json[k]!==undefined){json[k]=[].concat(json[k],v)}else json[k]=v}}
 for(const k of ['members','admins'])if(json[k]!==undefined&&!Array.isArray(json[k]))json[k]=[json[k]];return{json,files}}
window.P2_FAKE_FILE=(rec,name)=>(DB&&DB.files[rec.id+'/'+name])||'';
window.P2_FAKE_RT=fn=>{listener=fn};
window.P2_FAKE=async(path,o,AUTH)=>{await ready;load();await new Promise(r=>setTimeout(r,window.P2_FAKE_DELAY||20));
 const method=(o.method||(o.body?'POST':'GET')).toUpperCase();const me=AUTH&&AUTH.token&&DB.users[AUTH.token.replace('tok_','')];const MEID=me&&me.id;
 const [p,qs]=path.split('?');const Q=new URLSearchParams(qs||'');const filter=Q.get('filter')||'';
 const {json:B,files:F}=await parseBody(o.body);const res=v=>JSON.parse(JSON.stringify(v));
 const auth=u=>({token:'tok_'+u.id,record:uOut(u)});
 let m;
 if(p==='/api/health')return{code:200,message:'API is healthy.'};
 if(p==='/api/collections/users/auth-methods')return{password:{enabled:true},oauth2:{enabled:true,providers:[{name:'google',displayName:'Google',state:'s',codeVerifier:'v',authURL:'#'}]},mfa:{enabled:true,duration:600},otp:{enabled:true,duration:300}};
 if(p==='/api/collections/users/auth-with-password'){const _i=String(B.identity||'').trim(),_n=_i.replace(/^@/,'').toLowerCase();const u=Object.values(DB.users).find(u=>u.email.toLowerCase()===_i.toLowerCase())||(/^[a-z0-9_]{3,20}$/.test(_n)?Object.values(DB.users).find(u=>u.username===_n):null);if(!u||B.password!=='password')err(400,'Failed to authenticate.');if(u.twofa)err(401,'Please complete the second authentication step.',{mfaId:'mfa_'+u.id});return auth(u)}
 if(p==='/api/collections/users/request-otp')return{otpId:'otp_'+(B.email||'')};
 if(p==='/api/collections/users/auth-with-otp'){if(B.password!=='123456')err(400,'Failed to authenticate.');const u=Object.values(DB.users).find(u=>'otp_'+u.email===B.otpId);if(!u)err(400,'Failed to authenticate.');return auth(u)}
 if(p==='/api/collections/users/auth-refresh'){if(!me)err(401,'');if(!me.verified){me.verified=true;save();invCount(me.invited_by)}return auth(me)}
 if(p==='/api/p2/invite/peek'){const r=invFind(Q.get('c'));if(!r)err(404,'This invite link doesn’t work any more.');return{id:r.id,username:r.username,name:r.name}}
 if(p==='/api/p2/invite/me'){const fr=Object.values(DB.users).filter(u=>u.invited_by===MEID&&!u.banned).map(u=>({id:u.id,username:u.username,name:u.name,verified:!!u.verified}));return{code:MEID,n:fr.filter(f=>f.verified).length,need:2,ambassador:!!me.ambassador,friends:fr}}
 if(p==='/api/collections/users/request-verification'||p==='/api/collections/users/request-password-reset')return{};
 if(p==='/api/files/token')return{token:'ft'};
 if(p==='/api/realtime')return{};
 if(p==='/api/collections/users/records'&&method==='POST'){if(Object.values(DB.users).some(u=>u.email===B.email))err(400,'Failed to create record.',{data:{email:{message:'Value must be unique.'}}});let by='';if(B.inviter){const r=invFind(B.inviter);if(!r)err(400,'Nobody has that username. Check it, or leave the field empty.');if(r.username===B.username||r.email===B.email)err(400,'You can’t invite yourself.');by=r.id}const u={id:'u_'+B.username,collectionId:'_pb_users_auth_',username:B.username,name:B.name||'',email:B.email,verified:false,avatar:'',bio:'',pubkey:'',twofa:false,prefs:{},invited_by:by};DB.users[u.id]=u;save();return res(u)}
 if(!me)err(401,'The request requires valid record authorization token.');
 if(p.startsWith('/api/p2/backup')){if(window.P2_OLD_SERVER)err(404,'Not found');DB.keybackups=DB.keybackups||{};const k=DB.keybackups[MEID];
  if(p==='/api/p2/backup/open'){if(!k)err(404,'There’s no backup for this account.');if(B.auth===k.auth){k.tries=0;save();return{iv:k.iv,ct:k.ct,share:k.share}}k.tries=(k.tries||0)+1;if(k.tries>=10){delete DB.keybackups[MEID];save();err(403,'Wrong PIN. The backup was deleted after 10 wrong tries.',{left:0})}save();err(403,'Wrong PIN.',{left:10-k.tries})}
  if(p==='/api/p2/backup/new'){const salt=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));DB.bkpend=DB.bkpend||{};DB.bkpend[MEID]=salt;const share=[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');DB.bkshare=DB.bkshare||{};DB.bkshare[salt]=share;save();return{salt,share}}
  if(method==='DELETE'){delete DB.keybackups[MEID];save();return{ok:true}}
  if(method==='POST'){const fresh=DB.bkpend&&DB.bkpend[MEID]===B.salt,upd=k&&k.salt===B.salt&&k.auth===B.auth;if(!fresh&&!upd)err(400,'Something went wrong. Try again.');if(fresh)delete DB.bkpend[MEID];DB.keybackups[MEID]={salt:B.salt,iters:B.iters,auth:B.auth,iv:B.iv,ct:B.ct,tries:0,updated:now(),share:(k&&k.salt===B.salt&&k.share)||DB.bkshare&&DB.bkshare[B.salt]};save();return{ok:true}}
  return k?{has:true,salt:k.salt,iters:k.iters,left:10-(k.tries||0),updated:k.updated}:{has:false}}
 if(p==='/api/p2/link/new'){const id=Math.random().toString(36).slice(2,8).toUpperCase().replace(/[^A-Z2-9]/g,'X');localStorage.setItem('mocklink:'+id,JSON.stringify({epub:B.epub}));return{id}}
 {const lm=/^\/api\/p2\/link\/([A-Z0-9]{6})(\/fill)?$/.exec(p);if(lm){const L=JSON.parse(localStorage.getItem('mocklink:'+lm[1])||'null');if(!L)throw Object.assign(new Error('This code has expired. Make a new one.'),{status:404});
  if(lm[2]){Object.assign(L,B);localStorage.setItem('mocklink:'+lm[1],JSON.stringify(L));return{ok:true}}return{epub:L.epub,done:!!L.ct,opub:L.opub,iv:L.iv,ct:L.ct}}}
 // the Map: a test page can plug in places, reviews, photos and saved places (window.P2_FAKE_PLACES)
 if(p.startsWith('/api/p2/places/')||/^\/api\/collections\/place_(reviews|photos|saved)\/records/.test(p)){if(window.P2_FAKE_PLACES)return window.P2_FAKE_PLACES(p,method,B,F,Q,MEID,me);err(404,'Not found')}
 if(p==='/api/p2/route'){if(window.P2_FAKE_ROUTE)return window.P2_FAKE_ROUTE(B);await new Promise(r=>setTimeout(r,500));
  // an L-shaped walk: east along the start street, then north/south to the place
  const a=[B.from.lat,B.from.lon],z=[B.to.lat,B.to.lon],c=[a[0],z[1]],line=[];for(let i=0;i<=10;i++)line.push([a[0],a[1]+(c[1]-a[1])*i/10]);for(let i=1;i<=10;i++)line.push([c[0]+(z[0]-c[0])*i/10,c[1]]);
  const dm=(p,q)=>Math.hypot((q[0]-p[0])*111000,(q[1]-p[1])*111000*Math.cos(p[0]*Math.PI/180)),d1=dm(a,c),d2=dm(c,z),sp={foot:1.3,bike:4.5,car:8}[B.mode]||1.3;
  return{mode:B.mode,dist:Math.round(d1+d2),dur:Math.round((d1+d2)/sp),line,steps:[{type:'depart',mod:'',name:'Rue du Marché aux Herbes',ref:'',dist:Math.round(d1),dur:0,at:a,bear:c[1]>a[1]?90:270},
   {type:'turn',mod:(c[1]>a[1])===(z[0]>c[0])?'left':'right',name:'Rue des Bouchers',ref:'',dist:Math.round(d2),dur:0,at:c,bear:0},{type:'arrive',mod:'',name:'',ref:'',dist:0,dur:0,at:z,bear:0}]}}
 if(p==='/api/p2/stt'){await new Promise(r=>setTimeout(r,1200));if(!B.audio)throw Object.assign(new Error('Nothing was recorded.'),{status:400});return{text:(typeof window.P2_FAKE_STT==='function'?window.P2_FAKE_STT(B):window.P2_FAKE_STT)||'um so what is the the weather in Paris tomorrow question mark'}}
 if(p==='/api/p2/ai/file'){if(window.P2_FAKE_DOC)return window.P2_FAKE_DOC(B);return{error:'read'}}
 if(p==='/api/p2/thaleon/tts'){if(window.P2_FAKE_TTS)return window.P2_FAKE_TTS(B);throw Object.assign(new Error('Not found.'),{status:404})}
 if(p==='/api/p2/thaleon/siri-key')return{key:'th_'+Math.random().toString(36).slice(2,10)+Math.random().toString(36).slice(2,10)};
 if(p==='/api/p2/ai/ask'){if(window.P2_FAKE_AI)return window.P2_FAKE_AI(B);await new Promise(r=>setTimeout(r,900));return{text:'(test answer) '+B.q,kind:'ai'}}
 if(p==='/api/p2/viewing'){window.__viewing=B.chat;return{ok:true}}
 // chess: the same rules file as the real server (load src/chess-rules.js before this file for chess)
    if(p.startsWith('/api/p2/chess/')){const CRx=window.CR;if(!CRx||window.P2_OLD_SERVER)err(404,'Not found');DB.chess=DB.chess||{};
     const tell=g=>emit('p2','',{t:'chess',record:g,now:Date.now()},[g.host,g.guest]);
     if(p==='/api/p2/chess/hi')return{ok:1};
     if(p==='/api/p2/chess/new'){const to=String(B.to||'');if(!DB.users[to]||to===MEID)err(400,'This person can\'t get messages.');if(!mutual(MEID,to))err(403,'You can only challenge people who accepted your friend request.');
      const tc=Number(B.tc),inc=Number(B.inc||0);if(!CRx.TCS.includes(tc)||!CRx.INCS.includes(inc))err(400,'Pick a time for each player.');
      const g={id:rid(),host:MEID,guest:to,white:'',tc,inc,state:'open',moves:'',wt:tc*1000,bt:tc*1000,last:0,born:Date.now(),result:'',reason:'',draw:'',undo:'',hist:'',v:1};DB.chess[g.id]=g;save();tell(g);return Object.assign(res(g),{now:Date.now()})}
     if(p==='/api/p2/chess/act'){const g=DB.chess[B.id];if(!g||(g.host!==MEID&&g.guest!==MEID))err(404,'This game doesn’t exist any more.');
      const x=Object.assign({},g,{created:g.born});let msg='';try{CRx.act(x,MEID,{a:B.a,yes:B.yes,m:B.m,n:B.n,coin:window.P2_CHESS_COIN!==undefined?window.P2_CHESS_COIN:Math.random()<.5},Date.now())}catch(e){msg=e.message}
      delete x.created;if(JSON.stringify(x)!==JSON.stringify(g))x.v=(g.v||0)+1;DB.chess[g.id]=x;save();tell(x);if(msg)err(400,msg);return Object.assign(res(x),{now:Date.now()})}
     err(404,'Not found')}
    if(p==='/api/p2/typing'){const [k,id]=String(B.chat||'').split(':');if(k==='u'){if(!mutual(MEID,id))return{ok:false};emit('p2','',{t:'typing',chat:'u:'+MEID,from:MEID},[id])}else if(k==='g'){const g=DB.groups[id];if(!g||!g.members.includes(MEID))return{ok:false};emit('p2','',{t:'typing',chat:'g:'+id,from:MEID},g.members.filter(x=>x!==MEID))}return{ok:true}}
 if(p==='/api/p2/gif/key'){if(window.P2_OLD_SERVER)err(404,'Not found');if(method==='POST'){if(!me.mod)err(403,'Only moderators can do this.');DB.gifkey=String(B.key||'');save();return{ok:true,key:DB.gifkey}}return{key:DB.gifkey===undefined?'test-key':DB.gifkey}}
 if(p==='/api/p2/caps'){if(window.P2_OLD_SERVER)err(404,'Not found');return{emedia:1,egroups:window.P2_OLD_GROUPS?0:1,bmedia:window.P2_OLD_BCAST?0:1,calendar:1,plannerSync:1}}
 if(p==='/api/p2/push/key')return{key:'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'};
 if(p==='/api/p2/push/sub')return{ok:true};
 if(p==='/api/p2/push/test')return{devices:1,sent:1,errors:[]};
 if(p==='/api/p2/rt/test'){emit('p2','',{t:'ping'},[MEID]);return{tabs:1}}
 if(p==='/api/p2/call/ice')return window.P2_ICE||{iceServers:[]};
 if(p==='/api/p2/receipts'){DB.receipts=DB.receipts||[];const out=[];for(const it of (B.items||[])){const [k,id]=String(it.chat).split(':');const peer=k==='u'?id:'',group=k==='g'?id:'';
   let r=DB.receipts.find(x=>x.user===MEID&&x.peer===peer&&x.group===group);if(!r){r={id:rid(),user:MEID,peer,group,delivered:'',read:''};DB.receipts.push(r)}
   const d=String(it.d||'').replace('T',' '),rr=String(it.r||'').replace('T',' ');if(rr>r.read)r.read=rr;if(d>r.delivered)r.delivered=d;if(r.read>r.delivered)r.delivered=r.read;out.push(r);
   const to=peer?[peer]:((DB.groups[group]||{}).members||[]).filter(x=>x!==MEID);emit('p2','',{t:'rcpt',record:res(r)},to)}save();return{items:res(out)}}
 if(p==='/api/p2/broadcast'){if(!me.mod)err(403,'Only moderators can do this.');const a={id:rid(),collectionId:'announcements',collectionName:'announcements',author:MEID,text:String(B.text||'').trim(),image:'',video:'',poster:'',created:now()};if(F.image&&F.video)err(400,'Send one photo or one video at a time.');if(!a.text&&!F.image&&!F.video)err(400,'Write a message first.');
  if(F.image){a.image='b.jpg';DB.files[a.id+'/b.jpg']=F.image.data}if(F.video){a.video='b.mp4';DB.files[a.id+'/b.mp4']=F.video.data;if(F.poster){a.poster='p.jpg';DB.files[a.id+'/p.jpg']=F.poster.data}}DB.announcements.push(a);save();emit('announcements','create',a);return Object.assign(res(a),{devices:7})}
 if(p.startsWith('/api/p2/preview')){const u=Q.get('url')||'';if(/youtu/.test(u))return{url:u,title:'Paul2 – private messaging, no ads',desc:'Paul2',image:'https://img.test/yt.jpg',site:'YouTube'};if(/example\.com/.test(u))return{url:u,title:'Example Domain',desc:'This domain is for use in illustrative examples in documents.',image:'https://img.test/ex.jpg',site:'example.com'};err(400,'This link can’t be previewed.')}
 if(p==='/api/p2/group/invite'){const g=DB.groups[B.group];if(!g||!g.members.includes(MEID))err(403,'You’re not in this group.');if(B.reset&&!g.admins.includes(MEID))err(403,'Only group admins can make a new link.');if(B.reset||!g.invite){g.invite=rid()+rid()+'x';save()}return{token:g.invite}}
 if(p.startsWith('/api/p2/group/peek')){const g=Object.values(DB.groups).find(x=>x.invite&&x.invite===Q.get('t'));if(!g)err(404,'This invite link doesn’t work any more. Ask for a new one.');return{id:g.id,name:g.name,meta:g.meta||'',members:g.members.length,member:g.members.includes(MEID),full:g.members.length>=20}}
 if(p==='/api/p2/group/join'){const g=Object.values(DB.groups).find(x=>x.invite&&x.invite===B.t);if(!g)err(404,'This invite link doesn’t work any more. Ask for a new one.');if(!g.members.includes(MEID)){g.members.push(MEID);save();emit('groups','update',g,g.members)}return{id:g.id}}
 if(p==='/api/p2/mod/ban'){if(!me.mod&&!me.reviewer)err(403,'Only moderators can do this.');const u=DB.users[B.user];if(!u)err(404,'');if(u.mod||u.reviewer)err(400,'You can\'t ban a moderator.');u.banned=!!B.banned;DB.reports.forEach(r=>{if(r.target===u.id)r.status='done'});save();return{ok:true}}
 if(p==='/api/p2/export')return{user:me,messages:DB.messages.filter(x=>x.from===MEID||x.to===MEID)};
 if(p==='/api/p2/friend/request'){if(mutual(MEID,B.to))err(400,'You’re already connected.');const inc=DB.friend_requests.find(r=>r.from===B.to&&r.to===MEID);if(inc){acceptFr(inc);return{ok:true,accepted:true}}
  if(!DB.friend_requests.some(r=>r.from===MEID&&r.to===B.to)){const r={id:rid(),from:MEID,to:B.to,created:now()};DB.friend_requests.push(r);save();emit('friend_requests','create',r,[MEID,B.to])}return{ok:true,pending:true}}
 function acceptFr(r){DB.friend_requests=DB.friend_requests.filter(x=>x.id!==r.id);for(const [a,b] of [[r.from,r.to],[r.to,r.from]])if(!DB.follows.some(f=>f.follower===a&&f.following===b))DB.follows.push({id:rid(),follower:a,following:b});save();emit('friend_requests','delete',r,[r.from,r.to])}
 if(p==='/api/p2/friend/accept'){const r=DB.friend_requests.find(x=>x.id===B.id);if(!r)err(404,'Not found');acceptFr(r);return{ok:true}}
 if(p==='/api/p2/friend/decline'){const r=DB.friend_requests.find(x=>x.id===B.id);if(r){DB.friend_requests=DB.friend_requests.filter(x=>x.id!==B.id);save();emit('friend_requests','delete',r,[r.from,r.to])}return{ok:true}}
 const callJSON=c=>res(c);
 if(p==='/api/p2/call/start'){let members,group='';if(B.group){const g=DB.groups[B.group];members=g.members;const open=DB.calls.find(c=>c.group===g.id&&!c.ended&&c.joined.length);if(open)return callJSON(open);group=g.id}else{if(!mutual(MEID,B.to))err(403,'You can only call people who accepted your friend request.');members=[MEID,B.to]}
  const c={id:rid(),collectionId:'calls',collectionName:'calls',from:MEID,group,members,joined:[MEID],video:!!B.video,answered:false,ended:false,created:now(),updated:now()};DB.calls.push(c);save();
  emit('p2','',{t:'call',action:'create',record:c},members.filter(x=>x!==MEID));emit('calls','create',c,members);return callJSON(c)}
 if(p==='/api/p2/call/history')return{items:res(DB.calls.filter(c=>c.members.includes(MEID)).sort((a,b)=>b.created.localeCompare(a.created)))};
 if(p==='/api/p2/call/join'){const c=DB.calls.find(x=>x.id===B.call);if(!c||c.ended)err(400,'This call has ended.');if(!c.joined.includes(MEID))c.joined.push(MEID);c.answered=true;c.updated=now();save();emit('calls','update',c,c.members);emit('p2','',{t:'call',action:'update',record:c},c.members);return callJSON(c)}
 if(p==='/api/p2/call/leave'){const c=DB.calls.find(x=>x.id===B.call);if(!c)return{};c.joined=c.joined.filter(x=>x!==MEID);if(!c.group&&(c.joined.length<2||!c.answered))c.ended=true;if(c.group&&!c.joined.length)c.ended=true;c.updated=now();save();emit('calls','update',c,c.members);emit('p2','',{t:'call',action:'update',record:c},c.members);return callJSON(c)}
 if(p==='/api/p2/call/signal'){const c=DB.calls.find(x=>x.id===B.call);if(!c)err(404,'');const s={id:rid(),call:B.call,from:MEID,to:B.to,kind:B.kind,data:B.data,created:now()};DB.signals.push(s);if(DB.signals.length>400)DB.signals=DB.signals.slice(-400);save();
  if(!window.P2_FAKE_NOSIGRT)emit('p2','',{t:'sig',record:s},[B.to]);return{id:s.id}}
 // Calendar: one private row list per user, and fake Smartschool / Google / Outlook feeds.
 if(p==='/api/p2/planner'){await new Promise(r=>setTimeout(r,300));const u=String(B.url||''),kind=/smartschool\.be/.test(u)?'s':/calendar\.google\.com/.test(u)?'g':/outlook\.(live|office365)\.com/.test(u)?'o':'';
  if(!kind)return{plannerError:'link'};if(/expired/.test(u))return{plannerError:'expired'};
  const d=n=>{const x=new Date();x.setDate(x.getDate()-((x.getDay()+6)%7)+n);return x},at=(n,h,m=0)=>{const x=d(n);x.setHours(h,m,0,0);return x.toISOString()},day=n=>{const x=d(n);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
  const ev=(id,title,a,b,extra={})=>({sourceId:kind+id,task:'',title,start:a,end:b,location:'',notes:'',extra:'',url:'',allDay:a.length===10,...extra});
  if(kind==='s')return{skipped:0,events:[0,1,2,3,4].flatMap(n=>[ev('m'+n,'Wiskunde',at(n,8,25),at(n,9,15),{location:'Lokaal 12'}),ev('n'+n,['Nederlands','Frans','Geschiedenis','Engels','Biologie'][n],at(n,9,15),at(n,10,5),{location:'Lokaal 4'})]).concat([ev('t','Toets wiskunde',at(3,10,20),at(3,11,10),{task:'test'}),ev('h','Huiswerk Frans',day(2),day(3),{task:'homework'})])};
  if(kind==='g')return{skipped:0,events:[ev('f1','Football practice',at(1,17,0),at(1,18,30),{location:'Sports park'}),ev('f2','Football practice',at(3,17,0),at(3,18,30),{location:'Sports park'}),ev('b','Mila’s birthday',day(5),day(6))]};
  return{skipped:0,events:[ev('w','Shift at the shop',at(5,10,0),at(5,14,0),{location:'Main street'}),ev('d','Dentist',at(2,16,0),at(2,16,30))]}}
 if((m=p.match(/^\/api\/collections\/calendar_events\/records(?:\/(\w+))?$/))){DB.cal=DB.cal||[];const id=m[1];
  if(method==='GET'&&!id)return{items:(Q.get('page')>1?[]:DB.cal.filter(x=>x.user===MEID)).map(x=>({...x}))};
  if(method==='POST'){const x={id:B.id||rid(),collectionId:'calendar_events',user:MEID,planner:!!B.planner,payload:B.payload||'',notifyAt:0,created:now()};DB.cal.push(x);save();return{...x}}
  const x=DB.cal.find(y=>y.id===id&&y.user===MEID);if(!x)err(404,'The requested resource wasn\'t found.');
  if(method==='PATCH'){Object.assign(x,B);save();return{...x}}
  if(method==='DELETE'){DB.cal=DB.cal.filter(y=>y!==x);save();return{}}
  return{...x}}
 if((m=p.match(/^\/api\/collections\/(\w+)\/records(?:\/([\w]+))?$/))){const [,col,id]=m;
  if(col==='users'){
   if(method==='GET'&&id){const u=DB.users[id];if(!u)err(404,'The requested resource wasn\'t found.');return res(u)}
   if(method==='GET'){const term=(filter.match(/username~"([^"]*)"/)||[])[1]||'';const items=Object.values(DB.users).filter(u=>u.id!==MEID&&(u.username.includes(term)||u.name.toLowerCase().includes(term)));return{items:res(items)}}
   if(method==='PATCH'){const u=DB.users[id];Object.assign(u,B);if(B.avatar===null||B.avatar==='')u.avatar='';if(F.avatar){u.avatar='av'+rid()+'.jpg';DB.files[u.id+'/'+u.avatar]=F.avatar.data}save();return res(u)}
   if(method==='POST'){if(Object.values(DB.users).some(u=>u.email===B.email))err(400,'Failed to create record.',{data:{email:{message:'Value must be unique.'}}});const u={id:'u_'+B.username,collectionId:'_pb_users_auth_',username:B.username,name:B.name||'',email:B.email,verified:false,avatar:'',bio:'',pubkey:'',twofa:false,prefs:{}};DB.users[u.id]=u;save();return res(u)}
   if(method==='DELETE'){delete DB.users[id];save();return{}}}
  if(col==='messages'){
   if(method==='GET'){let items=DB.messages.filter(x=>x.from===MEID||x.to===MEID||(x.group&&DB.groups[x.group]&&DB.groups[x.group].members.includes(MEID)));
    const gm=filter.match(/^group="([^"]+)"/);if(gm)items=items.filter(x=>x.group===gm[1]);else if(filter.startsWith('((from=')){const [a,b]=ids(filter);items=items.filter(x=>!x.group&&((x.from===a&&x.to===b)||(x.from===b&&x.to===a)))}
    const bf=filter.match(/created<"([^"]+)"/);if(bf)items=items.filter(x=>x.created<bf[1]);
    items.sort((a,b)=>b.created.localeCompare(a.created));return{items:res(items.slice(0,+(Q.get('perPage')||50)))}}
   if(method==='POST'){if(!me.verified)err(403,'Confirm your email first.');if(B.text&&!/^(e1|g1)\./.test(B.text))err(400,'Messages must be encrypted. Reload the page and try again.');
    if(!B.group&&!mutual(MEID,B.to))err(403,'You can only chat with people who accepted your friend request.');
    if(B.id&&DB.messages.some(y=>y.id===B.id))err(400,'Failed to create record.',{id:{code:'validation_not_unique',message:'Value must be unique.'}});
    const x={id:B.id||rid(),collectionId:'messages',collectionName:'messages',from:MEID,to:B.to||'',group:B.group||'',text:B.text||'',image:'',video:'',poster:'',enc:'',created:now()};
    if(F.enc){if(!x.text)err(400,'Reload the page and try again.');x.enc='file_'+rid().slice(0,10)+'.bin';DB.files[x.id+'/'+x.enc]=F.enc.data}
    for(const k of ['image','video'])if(F[k]){x[k]=k==='image'?(/\.gif$/i.test(F[k].name)?F[k].name.replace(/\.gif$/i,'').replace(/[^A-Za-z0-9]+/g,'_')+'_'+rid().slice(0,8)+'.gif':'p.jpg'):'v.mp4';DB.files[x.id+'/'+x[k]]=F[k].data}
    DB.messages.push(x);save();const to=x.group?DB.groups[x.group].members:[x.from,x.to];emit('messages','create',x,to);return res(x)}
   if(method==='DELETE'){const x=DB.messages.find(y=>y.id===id);if(!x||x.from!==MEID)err(404,'');DB.messages=DB.messages.filter(y=>y.id!==id);save();emit('messages','delete',x,x.group?DB.groups[x.group].members:[x.from,x.to]);return{}}}
  if(col==='groups'){
   if(method==='GET'&&id){const g=DB.groups[id];if(!g||!g.members.includes(MEID))err(404,'');return res(g)}
   if(method==='GET')return{items:res(Object.values(DB.groups).filter(g=>g.members.includes(MEID)))};
   if(method==='POST'){const gk=typeof B.gkeys==='string'?JSON.parse(B.gkeys||'{}'):(B.gkeys||{});const g={id:'g_'+rid(),collectionId:'groups',collectionName:'groups',name:B.meta?'':B.name,meta:B.meta||'',gfp:B.gfp||'',gkeys:gk,enc:'',members:B.members,admins:B.admins,image:'',created:now(),updated:now()};if(!g.meta&&!g.name)err(400,'Give the group a name.');if(F.image&&!g.meta){g.image='g.jpg';DB.files[g.id+'/g.jpg']=F.image.data}if(F.enc&&g.meta){g.enc='file_'+rid().slice(0,10)+'.bin';DB.files[g.id+'/'+g.enc]=F.enc.data}DB.groups[g.id]=g;save();emit('groups','create',g,g.members);return res(g)}
   if(method==='PATCH'){const g=DB.groups[id];const before=g.members.slice();if(typeof B.gkeys==='string')B.gkeys=JSON.parse(B.gkeys||'{}');if(B.gkeys)B.gkeys=Object.assign({},g.gkeys||{},B.gkeys);if(g.meta&&B.meta===undefined&&B.name)delete B.name;Object.assign(g,B);if(g.meta){g.name='';g.image=''}if(F.enc){g.enc='file_'+rid().slice(0,10)+'.bin';DB.files[g.id+'/'+g.enc]=F.enc.data}if(F.image){g.image='g'+rid()+'.jpg';DB.files[g.id+'/'+g.image]=F.image.data}g.updated=now();if(!g.members.length){delete DB.groups[id]}save();emit('groups',g.members.length?'update':'delete',g,[...new Set(before.concat(g.members))]);return res(g)}}
  if(col==='follows'){if(method==='GET'){const [v]=ids(filter);const items=filter.startsWith('follower=')&&filter.includes('following=')?DB.follows.filter(f=>f.follower===ids(filter)[0]&&f.following===ids(filter)[1]):filter.startsWith('follower=')?DB.follows.filter(f=>f.follower===v):DB.follows.filter(f=>f.following===v);return{items:res(items)}}
   if(method==='DELETE'){DB.follows=DB.follows.filter(f=>f.id!==id);save();return{}}}
  if(col==='chess'){const g=(DB.chess||{})[id];if(!g||(g.host!==MEID&&g.guest!==MEID))err(404,'Not found');return res(Object.assign({collectionId:'chess',collectionName:'chess'},g))}
     if(col==='reminders'){DB.reminders=DB.reminders||[];
   if(method==='GET')return{items:res(DB.reminders.filter(r=>r.user===MEID&&!r.done).sort((a,b)=>a.at.localeCompare(b.at)))};
   if(method==='POST'){if(!me.verified)err(403,'Confirm your email first.');const at=new Date(B.at.replace(' ','T'));if(!(at>Date.now()-60e3))err(400,'Pick a time in the future.');const r={id:rid(),collectionId:'reminders',collectionName:'reminders',user:MEID,chat:B.chat,msg:B.msg||'',at:B.at,sent:false,done:false,created:now()};DB.reminders.push(r);save();return res(r)}
   if(method==='PATCH'){const r=DB.reminders.find(x=>x.id===id&&x.user===MEID);if(!r)err(404,'');Object.assign(r,{done:!!B.done});save();return res(r)}
   if(method==='DELETE'){DB.reminders=DB.reminders.filter(x=>x.id!==id);save();return{}}}
  if(col==='friend_requests')return{items:res(DB.friend_requests.filter(r=>r.from===MEID||r.to===MEID))};
  if(col==='blocks'){if(method==='GET')return{items:res(DB.blocks.filter(b=>b.blocker===MEID))};if(method==='POST'){const b={id:rid(),blocker:MEID,blocked:B.blocked};DB.blocks.push(b);save();return b}if(method==='DELETE'){DB.blocks=DB.blocks.filter(b=>b.id!==id);save();return{}}}
  if(col==='notices')return{items:res(DB.notices.filter(n=>n.user===MEID))};
  if(col==='reports'){if(method==='POST'){const r=Object.assign({id:rid(),collectionId:'reports',status:'open',created:now(),media:''},B);if(B.message&&!r.target){const mm=DB.messages.find(x=>x.id===B.message);if(mm)r.target=mm.from}if(F.media){r.media=F.media.name;DB.files[r.id+'/'+r.media]=F.media.data;r.snapshot='(chat message, as shown to the reporter)\n'+(B.quote||'[not readable]')+'\n[encrypted photo/video: the reporter attached it below]'}DB.reports.push(r);save();return{id:rid()}}
   if(!me.mod&&!me.reviewer)err(403,'Only superusers can perform this action.');
   if(method==='PATCH'){const r=DB.reports.find(x=>x.id===id);Object.assign(r,B);save();return res(r)}
   const st=(filter.match(/status="([^"]+)"/)||[])[1];return{items:res(DB.reports.filter(r=>!st||r.status===st).sort((a,b)=>b.created.localeCompare(a.created)).map(r=>Object.assign({},r,{expand:{reporter:DB.users[r.reporter],target:DB.users[r.target]}})))}}
  if(col==='feedback'){DB.feedback=DB.feedback||[];if(window.P2_OLD_SERVER)err(404,'Not found');const staff=me.mod||me.reviewer;const staffIds=Object.values(DB.users).filter(u=>u.mod||u.reviewer).map(u=>u.id);
   if(method==='POST'){if(B.user!==MEID)err(400,'Failed to create record.');const f={id:rid(),collectionId:'feedback',collectionName:'feedback',user:MEID,kind:B.kind,text:B.text,screen:B.screen||'',device:B.device||'',status:'open',last:now(),lastby:'user',replies:0,created:now()};DB.feedback.push(f);save();emit('p2','',{t:'fb',id:f.id},staffIds);return res(f)}
   if(method==='GET'&&id){const f=DB.feedback.find(x=>x.id===id);if(!f||(!staff&&f.user!==MEID))err(404,'Not found');return res(Object.assign({},f,{expand:{user:DB.users[f.user]}}))}
   if(method==='GET'&&!staff&&!/user="/.test(filter))err(403,'');
   if(method==='PATCH'){if(!staff)err(403,'');const f=DB.feedback.find(x=>x.id===id);Object.assign(f,{status:B.status});save();return res(f)}
   if(method==='DELETE'){if(!me.mod)err(403,'');DB.feedback=DB.feedback.filter(x=>x.id!==id);DB.support_replies=(DB.support_replies||[]).filter(x=>x.feedback!==id);save();return{}}
   const st=(filter.match(/status="([^"]+)"/)||[])[1],uf=(filter.match(/user="([^"]+)"/)||[])[1];if(uf&&uf!==MEID&&!staff)err(403,'');
   return{items:res(DB.feedback.filter(f=>(!st||f.status===st)&&(!uf||f.user===uf)).sort((a,b)=>(b.last||b.created).localeCompare(a.last||a.created)).map(f=>Object.assign({},f,{expand:{user:DB.users[f.user]}})))}}
  if(col==='support_replies'){DB.support_replies=DB.support_replies||[];if(window.P2_OLD_SERVER)err(404,'Not found');const staff=me.mod||me.reviewer;const staffIds=Object.values(DB.users).filter(u=>u.mod||u.reviewer).map(u=>u.id);
   const fid=method==='POST'?B.feedback:(filter.match(/feedback="([^"]+)"/)||[])[1];const f=DB.feedback.find(x=>x.id===fid);if(!f||(!staff&&f.user!==MEID))err(404,'Not found');
   if(method==='POST'){if(B.author!==MEID||!(B.text||'').trim())err(400,'Failed to create record.');const r={id:rid(),collectionId:'support_replies',collectionName:'support_replies',feedback:f.id,author:MEID,text:B.text.slice(0,2000),staff:!!staff&&f.user!==MEID,created:now()};DB.support_replies.push(r);
    Object.assign(f,{last:r.created,lastby:r.staff?'staff':'user',replies:DB.support_replies.filter(x=>x.feedback===f.id).length});if(!r.staff)f.status='open';save();emit('p2','',{t:'sup',id:f.id,from:MEID},[...new Set(staffIds.concat([f.user]))]);return res(r)}
   return{items:res(DB.support_replies.filter(x=>x.feedback===f.id).sort((a,b)=>a.created.localeCompare(b.created)).map(x=>Object.assign({},x,{expand:{author:DB.users[x.author]}})))}}
  if(col==='receipts'){const my=new Set(Object.values(DB.groups).filter(g=>g.members.includes(MEID)).map(g=>g.id));return{items:res((DB.receipts||[]).filter(r=>r.user!==MEID&&(r.peer===MEID||my.has(r.group))))}}
  if(col==='announcements'){DB.announcements=DB.announcements||[];if(method==='DELETE'){if(!me.mod)err(403,'');const a=DB.announcements.find(x=>x.id===id);DB.announcements=DB.announcements.filter(x=>x.id!==id);save();if(a)emit('announcements','delete',a);return{}}
   const bf=(filter.match(/created<"([^"]+)"/)||[])[1];return{items:res(DB.announcements.filter(a=>!bf||a.created<bf).sort((a,b)=>b.created.localeCompare(a.created)).slice(0,+(Q.get('perPage')||50)))}}
  if(col==='stories'){DB.stories=DB.stories||[];
   if(method==='GET'){const since=(filter.match(/created>="([^"]+)"/)||[])[1]||'';return{items:res(DB.stories.filter(x=>(x.user===MEID||x.viewers.includes(MEID))&&x.created>=since).sort((a,b)=>a.created.localeCompare(b.created)))}}
   if(method==='POST'){const fr=DB.follows.filter(f=>f.follower===MEID).map(f=>f.following).filter(v=>DB.follows.some(f=>f.follower===v&&f.following===MEID));
    const x={id:rid(),collectionId:'stories',collectionName:'stories',user:MEID,image:'',video:'',poster:'',enc:'',sealed:B.sealed||'',text:B.sealed?'':(B.text||''),bg:B.bg||'',viewers:fr,created:now()};if(!x.text&&!x.sealed&&!F.image&&!F.video)err(400,'Add a photo, a video or some text.');
    if(F.enc){x.enc='file_'+rid().slice(0,10)+'.bin';DB.files[x.id+'/'+x.enc]=F.enc.data}
    if(F.image){x.image='s.jpg';DB.files[x.id+'/s.jpg']=F.image.data}if(F.video){x.video='v.mp4';DB.files[x.id+'/v.mp4']=F.video.data}DB.stories.push(x);save();emit('p2','',{t:'story',user:MEID,id:x.id},fr);return res(x)}
   if(method==='DELETE'){DB.stories=DB.stories.filter(x=>x.id!==id);save();return{}}}
  if(col==='story_views'){DB.story_views=DB.story_views||[];
   if(method==='POST'){const st=DB.stories.find(x=>x.id===B.story);if(!st||st.user===MEID)err(400,'');let v=DB.story_views.find(v=>v.story===B.story&&v.viewer===MEID);if(!v){v={id:rid(),collectionId:'story_views',story:B.story,viewer:MEID,liked:!!B.liked,created:now(),updated:now()};DB.story_views.push(v);save();emit('p2','',{t:'sview',story:st.id,viewer:MEID},[st.user])}return res(v)}
   if(method==='PATCH'){const v=DB.story_views.find(v=>v.id===id&&v.viewer===MEID);if(!v)err(404,'');v.liked=!!B.liked;v.updated=now();save();const st=DB.stories.find(x=>x.id===v.story);if(st)emit('p2','',{t:'sview',story:st.id,viewer:MEID},[st.user]);return res(v)}
   if(/viewer=/.test(filter||''))return{items:res(DB.story_views.filter(v=>v.viewer===MEID))};const sid=ids(filter)[0];const st=DB.stories.find(x=>x.id===sid);return{items:res(DB.story_views.filter(v=>v.story===sid&&(v.viewer===MEID||(st&&st.user===MEID))).sort((a,b)=>b.created.localeCompare(a.created)))}}
  if(col==='calls'){if(id){const c=DB.calls.find(x=>x.id===id);if(!c)err(404,'');return res(c)}let items=DB.calls.filter(c=>c.members.includes(MEID));
   if(filter.includes('answered=false')){const since=(filter.match(/created>="([^"]+)"/)||[])[1]||'';items=items.filter(c=>!c.ended&&!c.answered&&c.from!==MEID&&c.created>=since)}
   items.sort((a,b)=>b.created.localeCompare(a.created));return{items:res(items.slice(0,+(Q.get('perPage')||50)))}}
  if(col==='signals'){const [call,to,since]=ids(filter);return{items:res(DB.signals.filter(s=>s.call===call&&s.to===to&&s.created>=since).sort((a,b)=>a.created.localeCompare(b.created)))}}}
 console.warn('fake server: unknown',method,path);err(404,'Not found')};
// log straight in as ?as=<username>
const a=J(AS+':paul2-auth');if(!a||!a.token||a.token!=='tok_u_'+AS)raw.set.call(localStorage,AS+':paul2-auth',JSON.stringify({token:'tok_u_'+AS,record:{id:'u_'+AS,username:AS,verified:true}}));
if(new URLSearchParams(location.search).has('loggedout'))raw.rm.call(localStorage,AS+':paul2-auth');
})();
/* fake KLIPY results for local tests only (the real API isn't reachable here): plain grey boxes, never shipped */
window.P2_FAKE_GIFS=window.P2_FAKE_GIFS||(async(q,p)=>{await new Promise(r=>setTimeout(r,250));
 return{items:Array.from({length:12},(_,i)=>{const w=[480,360,400][i%3],h=[270,360,300][(i+p)%3];const cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d');x.fillStyle=i%2?'#cbd5e1':'#d6dde6';x.fillRect(0,0,w,h);
  x.fillStyle='#64748b';x.font='600 '+Math.round(h/9)+'px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('test GIF '+(i+1+(p-1)*12),w/2,h/2);const u=cv.toDataURL('image/webp',.8);
  return{slug:'fake-'+p+'-'+i,title:'test '+(i+1),prev:{url:u,w,h},full:{url:u,w,h,fmt:'webp'}}}),more:p<3}});
