/* ================= round 3: ticks, official Nefima chat, link previews, admin ================= */

/* ---------- ✓ sent  ✓✓ delivered  ✓✓ read ---------- */
const Rcpt={map:new Map(),q:new Map(),t:0,off:false,sent:LS.get('p2m-rcpt')||{},said:new Map(),
 // someone who wrote after my message has seen it
 saw(key,from,at){if(!key||!from||from===meId())return;at=String(at||'').replace('T',' ');let m=this.said.get(key);if(!m){m=new Map();this.said.set(key,m)}if(at>(m.get(from)||''))m.set(from,at)},
 key:x=>x.group?'g:'+x.group:'u:'+x.user,
 async load(){try{const rs=await all('receipts',{filter:'user!='+q(meId()),fields:'id,user,peer,group,delivered,read'});this.map.clear();rs.forEach(x=>this.put(x))}catch(e){}},
 put(x){if(!x||x.user===meId())return;const k=this.key(x);let m=this.map.get(k);if(!m){m=new Map();this.map.set(k,m)}
  const o=m.get(x.user)||{d:'',r:''};if((x.delivered||'')>o.d)o.d=x.delivered;if((x.read||'')>o.r)o.r=x.read;m.set(x.user,o)},
 // my message m in chat `key`: 'wait' | 'sent' | 'dlv' | 'read'
 state(m,key){if(!m||m._tmp)return'wait';if(key===AIKEY)return'read';if(!/^[ug]:/.test(key||''))return'sent';const mm=this.map.get(key);let ids;
  if(key[0]==='g'){const g=S.groups.get(key.slice(2));ids=((g&&g.members)||[]).filter(x=>x!==meId())}else ids=[key.slice(2)];
  const sd=this.said.get(key);if(!ids.length||(!mm&&!sd))return'sent';const c=String(m.created||'').replace('T',' ');let dl=true,rd=true;
  for(const id of ids){const x=(mm&&mm.get(id))||{d:'',r:''},w=(sd&&sd.get(id))||'';const xr=PREFS.receipts!==false?x.r:'',r=w>xr?w:xr;if(!(x.d>=c||r>=c))dl=false;if(!(r>=c))rd=false}
  return rd?'read':dl?'dlv':'sent'},
 icon(st,cls){const tl={wait:t('Sending…'),sent:t('Sent'),dlv:t('Delivered'),read:t('Read')}[st];
  return'<span class="tk '+st+(cls?' '+cls:'')+'" title="'+esc(tl)+'" aria-label="'+esc(tl)+'">'+I(st==='wait'?'clock':st==='sent'?'check':'checks')+'</span>'},
 // queue my own "delivered/read up to" for a chat
 mark(key,d,r){if(this.off||!key||!/^[ug]:[a-z0-9_]+$/.test(key))return;d=String(d||'').replace('T',' ');r=PREFS.receipts!==false?String(r||'').replace('T',' '):'';if(r>d)d=r;
  const cur=this.q.get(key)||{d:'',r:''},s=this.sent[key]||{};let ch=false;
  if(d&&d>cur.d&&d>(s.d||'')){cur.d=d;ch=true}if(r&&r>cur.r&&r>(s.r||'')){cur.r=r;ch=true}
  if(!ch)return;this.q.set(key,cur);clearTimeout(this.t);this.t=setTimeout(()=>this.flush(),600)},
 async flush(){if(!this.q.size||!me())return;const items=[...this.q].map(([chat,v])=>({chat,d:v.d,r:v.r}));this.q.clear();
  try{await req('/api/p2/receipts',{body:{items}});for(const it of items){const s=this.sent[it.chat]=this.sent[it.chat]||{};if(it.d>(s.d||''))s.d=it.d;if(it.r&&it.r>(s.r||''))s.r=it.r}LS.set('p2m-rcpt',this.sent)}
  catch(e){if(e.status===404){this.off=true;return}if(!e.status)setTimeout(()=>items.forEach(it=>this.mark(it.chat,it.d,it.r)),5000)}},
 live(x){this.put(x);const k=this.key(x);if(CUR&&CUR.key===k)Conv.ticks();const c=S.convs.get(k);if(c&&c.last&&c.last.from===meId())fillChats()}};

/* ---------- the official Nefima chat (announcements to everyone) ---------- */
const OFFKEY='o:paul2'; // stays: reading positions on the server use it
const Official={
 list:(before)=>list('announcements',{sort:'-created',perPage:60,filter:before?'created<'+q(before):''}),
 msg:a=>({id:a.id,collectionId:a.collectionId||'announcements',collectionName:'announcements',from:'paul2',to:'',group:'',plain:a.text||'',re:null,created:a.created,image:a.image||'',video:a.video||'',poster:a.poster||'',_o:1}),
 // text alone goes as JSON; a photo or video (+ a poster frame for videos) as a form
 send:(text,file)=>{if(!file)return req('/api/p2/broadcast',{body:{text}});const fd=new FormData();fd.append('text',text||'');fd.append(file.kind,file.blob,file.name);if(file.poster)fd.append('poster',file.poster,'poster.jpg');return req('/api/p2/broadcast',{body:fd})},
 del:id=>kill('announcements',id)};
const officialAv=cls=>'<span class="av off '+(cls||'')+'">'+logo()+'</span>';
const VB='<span class="vb" title="Nefima" aria-label="'+'Nefima'+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.6l2.6 1.9 3.2-.1 1 3 2.6 1.9-1 3.1 1 3.1-2.6 1.9-1 3-3.2-.1L12 22.4l-2.6-1.9-3.2.1-1-3-2.6-1.9 1-3.1-1-3.1 2.6-1.9 1-3 3.2.1z"/><path d="m8 12.3 2.7 2.7L16.2 9.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
// moderators (reviewer) get a yellow check so they stand apart from Paul2's blue one
const VBY=VB.replace('class="vb" title="Nefima" aria-label="Nefima"','class="vb mod" title="Moderator" aria-label="Moderator"');
const vb=u=>(u&&u.mod?VB:u&&u.reviewer?VBY:'')+(u&&u.ambassador?AMB():'');
function officialInfo(){sheet('<div style="display:flex;flex-direction:column;align-items:center;text-align:center">'+officialAv('xl')+'<h3 style="margin:12px 0 4px;display:flex;gap:6px;justify-content:center;align-items:center">Nefima'+VB+'</h3><p class="hint" style="margin:0 0 14px">'+t('Official announcements')+'</p></div>'+
 '<p>'+t('This is the official Nefima account. Only the Nefima team can post here, and these messages go to everyone. The blue check means it’s really us.')+'</p>'+
 '<p class="hint">'+t('Announcements are not end-to-end encrypted, because they are meant for everyone.')+'</p>')}

/* ---------- link previews ---------- */
const LP={c:new Map(),
 first:s=>((s||'').match(/\bhttps?:\/\/[^\s<]+[^\s<.,:;"')\]!?]/)||[])[0]||'',
 get(url){if(!url)return Promise.resolve(null);if(this.c.has(url))return this.c.get(url);
  const p=req('/api/p2/preview?url='+encodeURIComponent(url)).then(x=>x&&(x.title||x.desc)?{u:url,t:String(x.title||'').slice(0,200),d:String(x.desc||'').slice(0,300),i:/^https:\/\//.test(x.image||'')?x.image:'',s:String(x.site||'').slice(0,60)}:null).catch(()=>null);
  this.c.set(url,p);return p},
 ok:lp=>lp&&typeof lp==='object'&&/^https?:\/\//.test(lp.u||'')&&(lp.t||lp.d),
 card(lp,bar){if(!this.ok(lp))return'';const img=/^https:\/\//.test(lp.i||'')?'<img src="'+esc(lp.i)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">':'';
  return'<a class="lp'+(bar?' bar':'')+'" href="'+esc(lp.u)+'" target="_blank" rel="noopener noreferrer">'+img+'<span class="lpt">'+(lp.s?'<small>'+esc(lp.s)+'</small>':'')+(lp.t?'<b>'+esc(lp.t)+'</b>':'')+(lp.d?'<span>'+esc(lp.d)+'</span>':'')+'</span></a>'}};
// composer: show the preview above the text box while typing
function lpWatch(ta){let tm=0;const run=async()=>{if(!CUR||PREFS.linkprev===false)return;const url=LP.first(ta.value);const bar=$('#lpbar');if(!bar)return;
  if(!url||url===CUR.lpOff){CUR.lp=null;bar.innerHTML='';return}if(CUR.lp&&CUR.lp.u===url&&bar.innerHTML)return;
  const lp=await LP.get(url);if(!CUR||LP.first(ta.value)!==url||url===CUR.lpOff)return;CUR.lp=lp;
  bar.innerHTML=lp?'<div class="lpwrap">'+LP.card(lp,1)+'<button class="ibtn" type="button" id="lpx" aria-label="'+t('Remove preview')+'">'+I('x','s')+'</button></div>':'';
  const x=$('#lpx');if(x)x.onclick=()=>{CUR.lpOff=url;CUR.lp=null;bar.innerHTML=''}};
 ta.addEventListener('input',()=>{clearTimeout(tm);tm=setTimeout(run,450)});if(ta.value)setTimeout(run,50)}

/* ---------- show more on long messages ---------- */
const LONG=s=>s&&(s.length>700||(s.match(/\n/g)||[]).length>13);

function ago(s){const m=Math.round((Date.now()-dt(s))/60000);if(m<1)return t('Just now');if(m<60)return t('{n} min ago',{n:m});const h=Math.round(m/60);return h<24?t('{n} h ago',{n:h}):shortWhen(s)}

/* ---------- admin (moderators) ---------- */
async function sAdmin(w){if(!me().mod){w.innerHTML='';return go('#/settings')}
 w.innerHTML='<div id="admfb"></div>'+
  '<div class="group"><div class="gt">'+t('Reported accounts')+'</div><div style="padding:4px 16px 12px">'+seg('rst',[['open',t('Open')],['done',t('Handled')]],'open')+'</div><div id="replist"><div class="item"><span class="t"><small>'+t('Loading…')+'</small></span></div></div></div><div id="admgif"></div><div id="admios"></div>';
 wireSeg('rst',v=>adminReports(v));adminReports('open');adminFeedback($('#admfb'));adminGifKey($('#admgif'));adminApple($('#admios'))}
// The key from developer.apple.com that lets our server ring iPhones and iPads (p2_ios.pb.js). It goes in once and never comes back.
async function adminApple(box){let s;try{s=await req('/api/p2/ios/key')}catch(e){return}if(!box||!box.isConnected)return;let key='';
 box.innerHTML='<div class="group"><div class="gt">'+t('iPhone and iPad app')+'</div><div class="item">'+I('phone')+'<span class="t"><b>'+(s.ready?t('Calls and notifications are on'):t('Calls and notifications aren’t set up yet'))+'</b><small>'+
   (s.ready?t('Key {e}, {n} devices',{e:esc(s.kid),n:s.devices})+(s.problem?'<br>'+t('Last problem: {e}',{e:esc(s.problem)}):''):t('Our server needs a key from Apple to ring iPhones and iPads. Make one at developer.apple.com › Certificates, Identifiers & Profiles › Keys, with Apple Push Notifications service (APNs) ticked.'))+'</small></span></div>'+
  '<div style="padding:0 16px 16px;display:grid;gap:8px"><label class="btn ghost" style="cursor:pointer"><span id="apn" style="overflow:hidden;text-overflow:ellipsis">'+t('Choose the key file (.p8)')+'</span><input type="file" id="apf" accept=".p8" hidden></label>'+
  '<div style="display:flex;gap:8px"><input class="in" id="apk" placeholder="Key ID" aria-label="Key ID" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" style="flex:1;min-width:0"><input class="in" id="apt" placeholder="Team ID" aria-label="Team ID" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" value="'+esc(s.team||'')+'" style="flex:1;min-width:0"></div><button class="btn" type="button" id="aps">'+t('Save')+'</button></div></div>';
 // the file's name has the Key ID in it: AuthKey_ABC123DEFG.p8
 $('#apf').onchange=async e=>{const f=e.target.files[0];if(!f)return;key=f.size<4000?await f.text():'x';$('#apn').textContent=f.name;const m=/AuthKey_([A-Z0-9]{10})/.exec(f.name);if(m)$('#apk').value=m[1]};
 $('#aps').onclick=()=>busy($('#aps'),async()=>{try{await req('/api/p2/ios/key',{body:{key,kid:$('#apk').value,team:$('#apt').value}});toast(t('Saved'));adminApple(box)}catch(e){toast(e.message)}})}
// moderators (users.reviewer): support questions + feedback (to answer) and reports; no broadcast or keys
async function sReports(w){if(!me().reviewer&&!me().mod){w.innerHTML='';return go('#/settings')}
 w.innerHTML='<div class="group"><div class="item"><span class="av sm sico">'+I('shield')+'</span><span class="t"><b style="display:flex;gap:5px;align-items:center">'+t('You’re a moderator')+VBY+'</b><small>'+t('Answer people’s questions, and check what people report. Mark it handled when it’s fine, or ban an account that breaks the rules.')+'</small></span></div></div>'+
  '<div id="admfb"></div><div class="group"><div class="gt">'+t('Reported accounts')+'</div><div style="padding:4px 16px 12px">'+seg('rst',[['open',t('Open')],['done',t('Handled')]],'open')+'</div><div id="replist"><div class="item"><span class="t"><small>'+t('Loading…')+'</small></span></div></div></div>';
 wireSeg('rst',v=>adminReports(v));adminReports('open');adminFeedback($('#admfb'))}
async function adminReports(status){const box=$('#replist');if(!box)return;let rs=[];
 try{rs=await all('reports',{filter:'status='+q(status),sort:'-created',expand:'reporter,target'})}catch(e){box.innerHTML='<div class="item"><span class="t"><small>'+esc(e.message)+'</small></span></div>';return}
 if(!$('#replist'))return;
 if(!rs.length){box.innerHTML='<div class="blank" style="padding:28px 16px">'+I('shield')+'<b>'+(status==='open'?t('No open reports'):t('Nothing here yet'))+'</b>'+(status==='open'?t('When someone reports an account or a message, it shows up here.'):'')+'</div>';return}
 const by=new Map();for(const r of rs){const k=r.target||'?';if(!by.has(k))by.set(k,[]);by.get(k).push(r)}
 const RS=Object.fromEntries(REASONS());const tok=rs.some(r=>r.media)?await fileToken():'';
 box.innerHTML=[...by.entries()].map(([tid,list])=>{const tu=(list[0].expand||{}).target||USERS.get(tid);if(tu&&tu.id)USERS.set(tu.id,Object.assign(USERS.get(tu.id)||{},tu));
  return'<div class="rep"><div class="rephd">'+av(tu,'sm')+'<span class="t"><b>'+(tu?esc(uname(tu)):t('Unknown account'))+vb(tu)+'</b><small>'+(tu&&tu.username?'@'+esc(tu.username)+' · ':'')+t('{n} reports',{n:list.length})+(tu&&tu.banned?' · <span class="tag red">'+t('Banned')+'</span>':'')+'</small></span></div>'+
   list.map(r=>{const rp=(r.expand||{}).reporter;return'<div class="repit"><div class="rr"><span class="tag">'+esc(r.note==='illegal'?RS.illegal:RS[r.reason]||r.reason)+'</span><small>'+esc(shortWhen(r.created))+' · '+t('by {n}',{n:rp?'@'+esc(rp.username||''):'?'})+'</small></div>'+(r.note&&r.note!=='illegal'?'<p>'+esc(r.note)+'</p>':'')+(r.snapshot?'<pre>'+esc(r.snapshot)+'</pre>':'')+(r.media?(/\.(mp4|mov|webm|m4v|3gp)$/i.test(r.media)?'<video class="repmedia" controls playsinline preload="metadata" src="'+esc(fileUrl(r,r.media,'',tok))+'"></video>':'<img class="repmedia" src="'+esc(fileUrl(r,r.media,'',tok))+'" alt="" loading="lazy">'):'')+'</div>'}).join('')+
   '<div class="repact">'+(tid!=='?'?'<button class="btn sm ghost" type="button" data-go="#/p/'+esc(tid)+'">'+t('Profile')+'</button>':'')+
   (status==='open'?'<button class="btn sm ghost" type="button" data-done="'+esc(list.map(r=>r.id).join(','))+'">'+I('check','s')+t('Mark handled')+'</button>':'')+
   (tid!=='?'&&!(tu&&(tu.mod||tu.reviewer))?(tu&&tu.banned?'<button class="btn sm ghost" type="button" data-ban="'+esc(tid)+'" data-v="0">'+t('Unban')+'</button>':'<button class="btn sm danger" type="button" data-ban="'+esc(tid)+'" data-v="1">'+I('block','s')+t('Ban account')+'</button>'):'')+'</div></div>'}).join('');
 box.querySelectorAll('[data-done]').forEach(b=>b.onclick=()=>busy(b,async()=>{try{for(const id of b.dataset.done.split(','))await edit('reports',id,{status:'done'});toast(t('Marked as handled'));adminReports(status)}catch(e){toast(e.message)}}));
 box.querySelectorAll('[data-ban]').forEach(b=>b.onclick=async()=>{const ban=b.dataset.v==='1';let reason='';
  if(ban){const s=sheet('<h3>'+t('Ban this account?')+'</h3><p>'+t('They can’t log in or send messages any more. They get a notice with your reason.')+'</p><input class="in" id="brs" maxlength="300" placeholder="'+t('Reason (they will see this)')+'" autofocus><div class="btns"><button class="btn ghost" type="button" data-close>'+t('Cancel')+'</button><button class="btn danger" type="button" id="bgo">'+t('Ban account')+'</button></div>',{x:false});
   // the banned person gets this reason by email, so it can't be empty
   const brs=$('#brs'),bgo=$('#bgo');bgo.disabled=true;brs.oninput=()=>{bgo.disabled=brs.value.trim().length<4};
   $('#bgo').onclick=()=>busy($('#bgo'),async()=>{try{await req('/api/p2/mod/ban',{body:{user:b.dataset.ban,banned:true,reason:$('#brs').value.trim()}});closeSheet();toast(t('Account banned'));adminReports(status)}catch(e){toast(e.message)}});return}
  busy(b,async()=>{try{await req('/api/p2/mod/ban',{body:{user:b.dataset.ban,banned:false}});toast(t('Account unbanned'));adminReports(status)}catch(e){toast(e.message)}})});
}

/* ---------- missed call card (opened from an alert after the call ended) ---------- */
async function missedCard(c){const other=c.from===meId()?(c.members||[]).find(x=>x!==meId()):c.from;const u=await user(other);let g=null;if(c.group){g=S.groups.get(c.group);if(!g)try{g=await Chat.group(c.group)}catch(e){}}
 const s=sheet('<div style="display:flex;flex-direction:column;align-items:center;text-align:center">'+(g?gav(g,'xl'):av(u,'xl'))+'<h3 style="margin:14px 0 4px">'+t('Missed call')+'</h3><p class="hint" style="margin:0">'+esc(g?g.name:uname(u))+' · '+esc(shortWhen(c.created))+'</p></div>'+
  '<p style="text-align:center">'+t('The call ended before you could join. Call back now?')+'</p><div class="btns"><button class="btn ghost" type="button" data-close>'+t('Not now')+'</button><button class="btn" type="button" id="cbk">'+I(c.video?'video':'phone','s')+t('Call back')+'</button></div>',{x:false});
 $('#cbk').onclick=()=>{closeSheet();Call.start(c.group?{group:c.group}:{to:other},!!c.video)}}

/* ---------- secret group invite links ---------- */
// a locked group's link carries its secret after the token (the part after # never reaches any server)
const inviteUrl=(tok,G)=>location.origin+'/#/join/'+tok+(G?'/'+G:'');
async function inviteSheet(g,adm,reset){let tok;try{tok=(await req('/api/p2/group/invite',{body:{group:g.id,reset:!!reset}})).token}catch(e){return toast(e.message)}
 const raw=g.meta?await Grp.key(g):null;const url=inviteUrl(tok,raw?Grp.b64u(raw):'');
 sheet('<h3>'+I('link')+' '+t('Invite link')+'</h3><p>'+t('Anyone with this link can join {n}. Only share it with people you trust.',{n:esc(g.name)})+'</p>'+
  '<div class="invbox"><span id="invu">'+esc(url)+'</span></div>'+
  '<div class="btns"><button class="btn ghost" type="button" id="invc">'+I('copy','s')+t('Copy link')+'</button>'+(navigator.share?'<button class="btn" type="button" id="invs">'+I('send','s')+t('Share')+'</button>':'')+'</div>'+
  (adm?'<button class="btn wide line" type="button" id="invr" style="margin-top:10px">'+I('refresh','s')+t('Make a new link')+'</button><p class="hint">'+t('The old link stops working. People already in the group stay.')+'</p>':''));
 $('#invc').onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(url).then(()=>toast(t('Copied')),()=>toast(url))};
 const sh=$('#invs');if(sh)sh.onclick=()=>navigator.share({title:g.name,text:t('Join {n} on Nefima',{n:g.name}),url}).catch(()=>{});
 const rr=$('#invr');if(rr)rr.onclick=async()=>{if(!await confirmBox(t('Make a new link?'),t('The old link stops working. People already in the group stay.'),t('Make a new link')))return;inviteSheet(g,adm,true)};stat('group-invite','Invite link opened',1)}
async function joinPage(el,tok){const G=ROUTE.sub&&/^[A-Za-z0-9_-]{20,60}$/.test(ROUTE.sub)?ROUTE.sub:'';el.innerHTML='<header class="chead"><button class="ibtn back" type="button" data-go="#/chats" aria-label="'+t('Back')+'">'+I('back')+'</button><span class="who"><b style="font-size:17px">'+t('Join group')+'</b></span></header><div class="empty"><div class="card" id="jc"><p>'+t('Loading…')+'</p></div></div>';
 let p;try{p=await req('/api/p2/group/peek?t='+encodeURIComponent(tok))}catch(e){const c=$('#jc');if(c)c.innerHTML=I('link')+'<h2>'+t('Link not working')+'</h2><p>'+esc(e.message)+'</p><button class="btn" type="button" data-go="#/chats">'+t('Go to chats')+'</button>';return}
 if(p.meta){let o=null;if(G)try{o=await Grp.unlock(Grp.unb64u(G),p.meta)}catch(e){}p.name=o&&o.n?o.n:t('Group')}
 const c=$('#jc');if(!c)return;
 c.innerHTML='<span class="av xl" style="background:'+hue(p.id)+';margin:0 auto 12px">'+I('users')+'</span><h2>'+esc(p.name)+'</h2><p>'+t('Group')+' · '+t('{n} members',{n:p.members})+'</p>'+
  (p.member?'<button class="btn wide" type="button" data-go="#/g/'+esc(p.id)+'">'+t('Open chat')+'</button>':p.full?'<p class="hint">'+esc(g4w(1))+'</p>':'<button class="btn wide" type="button" id="jgo">'+t('Join group')+'</button><p class="hint" style="margin-top:10px">'+t('Everyone in the group will see your name and username.')+'</p>');
 const j=$('#jgo');if(j)j.onclick=()=>busy(j,async()=>{try{const r=await req('/api/p2/group/join',{body:{t:tok}});if(G)Grp.linkKey(r.id,G);const g=await Chat.group(r.id);S.groups.set(g.id,g);if(!S.convs.has('g:'+g.id))S.convs.set('g:'+g.id,{key:'g:'+g.id,kind:'g',id:g.id,at:g.created,unread:0});stat('group-join','Joined via link',1);toast(t('You joined {n}',{n:g.name}));go('#/g/'+g.id)}catch(e){toast(e.message)}})}

// gifPick() (GIF search + these stickers) lives in gifs.js

/* pull down to refresh (touch, side lists: chats, calls, contacts, settings), with the same capsule as News */
function ptrInit(){if(window.__ptr)return;window.__ptr=1;let sb=null,y0=0,x0=0,d=0,on=false,run=false,bar=null;const TH=78;
 const stop=()=>{if(on&&bar&&!run)bar.reset();sb=null;on=false;d=0};
 document.addEventListener('touchstart',e=>{if(run||e.touches.length>1)return;const s=e.target.closest&&e.target.closest('.side .sbody');
  if(!s||s.scrollTop>0||document.body.classList.contains('open')||$('#scrim')||e.target.closest('input,textarea,select'))return;
  sb=s;y0=e.touches[0].clientY;x0=e.touches[0].clientX;d=0;on=false},{passive:true});
 document.addEventListener('touchmove',e=>{if(!sb||run)return;const t=e.touches[0],dy=t.clientY-y0,dx=Math.abs(t.clientX-x0);
  if(!on){if(dy<0||dx>Math.max(8,dy)||sb.scrollTop>0){sb=null;return}if(dy<6)return;on=true;
   // One capsule just above the list; it opens with the finger and pushes the list down.
   const prev=sb.previousElementSibling;bar=prev&&prev.__bar;if(!bar){bar=pullBar();bar.el.__bar=bar;sb.before(bar.el)}}
  if(e.cancelable)e.preventDefault();d=dy;bar.progress(dy)},{passive:false});
 document.addEventListener('touchend',async()=>{if(!sb||run)return;if(!on||d<TH)return stop();
  run=true;const b=bar;b.loading();
  try{await Promise.all([loadAll(),new Promise(r=>setTimeout(r,790))]);b.done();await new Promise(r=>setTimeout(r,210));drawSide();stat('pull-refresh','Pull to refresh',1)}catch(x){}
  finally{b.reset();run=false;sb=null;on=false;d=0}});
 document.addEventListener('touchcancel',()=>{if(!run)stop()})}

const sav=av;

/* 1234 -> 1.2K, 25000 -> 25K, in the user's language */
function cnum(n){try{return new Intl.NumberFormat(LANG||undefined,{notation:'compact',maximumFractionDigits:1}).format(n)}catch(e){return n>=1e6?(Math.floor(n/1e5)/10)+'M':n>=1e3?(Math.floor(n/100)/10)+'K':String(n)}}

/* install as a computer app (Chrome / Edge install prompt, otherwise short steps) */
const INST={ev:null};
addEventListener('beforeinstallprompt',e=>{e.preventDefault();INST.ev=e;instBtn()});
addEventListener('appinstalled',()=>{INST.ev=null;LS.set('p2m-installed',1);instBtn();closeSheet();toast(t('Nefima is installed on this computer.'));stat('app-installed-pc','Installed on computer',1)});
const instOK=()=>!standalone()&&!isIOS()&&!/Android|Mobile/i.test(navigator.userAgent)&&!LS.get('p2m-installed');
function instBtn(){const b=$('#rinst');if(!b)return;b.classList.toggle('hidden',!instOK());b.onclick=instGo}
async function instGo(){
 if(INST.checking)return;
 INST.checking=true;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{
  const path='/?v='+Date.now();
  const response=await fetch(path,{cache:'no-store',redirect:'error',signal:controller.signal});
  if(!response.ok)throw Error();
  const version=/name="p2-build" content="([0-9a-f]{10})"/.exec(await response.text());
  if(!version)throw Error();
  if(version[1]!==BUILD){
   if(await confirmBox(t('A new version of Nefima is ready.'),t('Get Nefima for your computer'),t('Update')))location.replace(path+location.hash);
   return
  }
  if(INST.ev&&!navigator.userActivation?.isActive){
   if(!await confirmBox(t('Get Nefima for your computer'),t('Nefima opens in its own window, like a normal app, and gets its own icon.'),t('Get app')))return
  }
 }catch{
  toast(({en:'Could not check the live version. Try again online.',de:'Versionsprüfung fehlgeschlagen. Bitte online erneut versuchen.',nl:'Versiecontrole mislukt. Probeer het online opnieuw.',fr:'Vérification impossible. Réessayez en ligne.',it:'Verifica non riuscita. Riprova online.',ro:'Verificarea versiunii a eșuat. Reîncearcă online.'})[LANG]);return
 }finally{clearTimeout(timer);INST.checking=false}
 if(INST.ev){const e=INST.ev;INST.ev=null;try{await e.prompt();const r=await e.userChoice;if(r&&r.outcome==='accepted'){LS.set('p2m-installed',1);instBtn()}}catch(x){}return}
 const ua=navigator.userAgent,edge=/Edg\//.test(ua),chrome=!edge&&/Chrome\//.test(ua)&&!/OPR\//.test(ua),safari=!/Chrome|Chromium|Edg/.test(ua)&&/Safari\//.test(ua);
 const step=edge?t('In Edge: click ⋯ at the top right, then Apps, then Install Nefima.'):chrome?t('In Chrome: click the install icon at the right of the address bar, or ⋮ then Cast, save and share, then Install page as app.'):safari?t('In Safari: choose File, then Add to Dock.'):t('This browser can’t install apps. Open nefima.com in Microsoft Edge or Google Chrome.');
 sheet('<h3>'+I('download')+' '+t('Get Nefima for your computer')+'</h3><p>'+t('Nefima opens in its own window, like a normal app, and gets its own icon.')+'</p><div class="inststep">'+esc(step)+'</div><div class="btns"><button class="btn ghost" type="button" data-close>'+t('Close')+'</button></div>')}

/* new version check: tabs and installed apps can stay open for days */
const BUILD='/*BUILD*/';let updLast=0,updShown=false;
async function checkUpdate(force){if(updShown||!/^[0-9a-f]{10}$/.test(BUILD))return;const now=Date.now();if(!force&&now-updLast<5*60e3)return;updLast=now;
 try{const r=await fetch('/?v='+now,{cache:'no-store'});if(!r.ok)return;const m=/name="p2-build" content="([0-9a-f]{10})"/.exec(await r.text());if(!m||m[1]===BUILD)return;
  newVersion()}catch(e){}}
function newVersion(){const busyNow=(typeof inCall==='function'&&inCall())||$('#story')||$('#scrim')||($('#ta')&&$('#ta').value);
  if(document.hidden&&!busyNow){location.reload();return}
  if(updShown)return;updShown=true;const el=document.createElement('div');el.className='updbar';el.setAttribute('role','status');el.innerHTML='<span>'+t('A new version of Nefima is ready.')+'</span><button class="btn" type="button">'+I('refresh','s')+t('Update')+'</button><button class="ibtn" type="button" aria-label="'+t('Close')+'">'+I('x','s')+'</button>';
  el.querySelector('.btn').onclick=()=>location.reload();el.querySelector('.ibtn').onclick=()=>el.remove();document.body.appendChild(el)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdate()});setInterval(()=>checkUpdate(true),20*60e3);setTimeout(()=>checkUpdate(true),15e3);
