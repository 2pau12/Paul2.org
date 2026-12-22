/* ================= app shell, state and routing ================= */
const S={convs:new Map(),groups:new Map(),friends:null,reqs:[],blocks:new Map(),calls:null,notices:[],filter:'all',term:'',loaded:false,read:null};
let ROUTE={tab:'chats',view:'',id:'',sub:''};
const isWide=()=>matchMedia('(min-width:760px)').matches;
const go=h=>{if(location.hash===h)route();else location.hash=h};
// Tabs replace the current history entry: the back swipe (iPhone/Android edge swipe, trackpad swipe)
// then leaves a chat instead of flipping between Chats, Thaleon, Calls and the other tabs.
const tabGo=h=>{if(location.hash===h)route();else location.replace(h)};

function parseRoute(){let h=decodeURIComponent(location.hash||'').replace(/^#\/?/,'');
 // Home is News, like X's home timeline (Paul2, Dec 21). Plan and the Map were removed: old links to them open the chats.
 if(h==='')h='news';
 if(h.startsWith('community')||h==='games'||/^(plan|calendar|map)(\/|$)/.test(h))h='chats';
 const p=h.split('/');const r={tab:'chats',view:p[0],id:p[1]||'',sub:p[2]||''};
 if(p[0]==='search'){r.tab='search';r.id=p.slice(1).join('/');r.sub=''}else if(p[0]==='news')r.tab=p[1]==='saved'?'bookmarks':'news';else if(p[0]==='a')r.tab='thaleon';else if(p[0]==='u'||p[0]==='g'||p[0]==='o')r.tab='chats';else if(p[0]==='calls')r.tab='calls';else if(p[0]==='contacts'||p[0]==='p'||p[0]==='add'||p[0]==='invite')r.tab='contacts';
 else if(p[0]==='notifications')r.tab='notifications';else if(p[0]==='profile')r.tab='profile';else if(p[0]==='settings')r.tab='settings';else if(p[0]==='new'||p[0]==='newgroup'||p[0]==='join'||p[0]==='chess')r.tab='chats';
 return r}

function shell(){if($('#app'))return;ptrInit();setTimeout(instBtn,0);setTimeout(sideFold,0);setTimeout(Hub.rail,0);document.body.insertAdjacentHTML('beforeend',
 '<div id="app"><nav class="rail" aria-label="'+t('Main')+'"><div class="logo">'+logo()+'</div><button class="rbtn inst hidden" type="button" id="rinst" title="'+t('Get Nefima for your computer')+'">'+I('download')+'<span class="rl">'+t('Get app')+'</span></button>'+
  // X's order: Home (News), Search, Notifications, Chats, Thaleon, then the rest. Settings is a row only in the phone's slide-out menu.
 [['news','home','Home'],['search','search','Search'],['notifications','bell','Notifications'],['chats','chat','Chats'],['thaleon','thaleon','Thaleon'],['bookmarks','bookmark','Bookmarks'],['calls','phone','Calls'],['contacts','users','Contacts'],['settings','settings','Settings']].map(([k,i,l])=>'<button class="rbtn'+(k==='settings'?' phoneOnly':'')+'" type="button" data-tab="'+k+'" title="'+tabT(l)+'">'+I(i)+'<span class="rl">'+tabL(l)+'</span><span class="badge hidden"></span></button>').join('')+
 '<div class="grow"></div><div class="rbtn me accountStamp"></div></nav>'+
 '<section class="side" id="side"></section><main class="main" id="main"></main><aside class="drawer" id="drawer"></aside>'+
 '<nav class="tabs" aria-label="'+t('Main')+'">'+[['news','home','Home'],['search','search','Search'],['thaleon','thaleon','Thaleon'],['notifications','bell','Notifications'],['chats','chat','Chats']].map(([k,i,l])=>'<button class="tab" type="button" data-tab="'+k+'" aria-label="'+tabT(l)+'" title="'+tabT(l)+'">'+I(i)+'<span>'+tabL(l)+'</span><span class="badge hidden"></span></button>').join('')+'</nav></div>');
 $('#app').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b){const k=b.dataset.tab;if(k==='search')return newsSearch();tabGo(k==='thaleon'?'#/a/ai':k==='bookmarks'?'#/news/saved':k==='settings'&&isWide()?'#/settings/account':'#/'+k);return}
  const g=e.target.closest('[data-go]');if(g){e.preventDefault();go(g.dataset.go)}})}

// Thaleon is a name, the same in every language; its tooltip says "Ask Thaleon" in the user's language
const NAVW={Home:{en:'Home',nl:'Home',fr:'Accueil',de:'Startseite',it:'Home',ro:'Acasă'},Search:{en:'Search',nl:'Zoeken',fr:'Rechercher',de:'Suchen',it:'Cerca',ro:'Caută'}};
const tabL=l=>NAVW[l]?NAVW[l][LANG]||NAVW[l].en:l==='Notifications'?Notif.w(0):Hub.label(l)||(l==='Thaleon'?'Thaleon':t(l)),tabT=l=>l==='Thaleon'?t('Ask Thaleon'):tabL(l);
// the gear next to the picture and name opens Settings; the picture and name themselves are not clickable
function railMe(){if(me())$$('.phMe').forEach(x=>{x.innerHTML=av(me(),'sm')});const b=$('.rail .me');if(b&&me())b.innerHTML=av(me(),'sm')+'<span class="rl person"><b>'+esc(uname(me()))+'</b><small>'+esc(uhandle(me()))+'</small></span><button class="ibtn meSet'+(ROUTE.tab==='settings'?' on':'')+'" type="button" data-tab="settings" title="'+t('Settings')+'" aria-label="'+t('Settings')+'">'+I('settings')+'</button>'}
function badges(){const rk=new Set(REM.list.filter(x=>!x.done&&Rem.due(x)).map(x=>x.chat)),n=[...S.convs.values()].reduce((a,c)=>a+(c.unread&&c.kind!=='o'&&!PREFS.muted[c.key]?1:0),0)+[...rk].filter(k=>!(S.convs.get(k)||{}).unread).length,r=S.reqs.filter(x=>x.to===meId()).length,m=S.missed||0;
 const set=(k,v)=>$$('[data-tab="'+k+'"] .badge').forEach(b=>{b.textContent=v>99?'99+':v;b.classList.toggle('hidden',!v)});
 set('chats',n);set('notifications',Notif.count());set('contacts',r);set('calls',m);document.title=(n?'('+n+') ':'')+'Nefima'}

async function route(){if(!me())return;if(location.hash==='#/profile'||location.hash==='#/settings/profile')history.replaceState(null,'','#/settings/account');const r=ROUTE=parseRoute();shell();
 stat('/'+(({u:'chat',g:'group',o:'official',a:'ai',p:'profile',add:'add-friends',invite:'invite',call:'call-link',new:'new-chat',newgroup:'new-group',join:'join-group',chess:'chess'})[r.view]||(r.view==='settings'?'settings'+(r.id?'/'+r.id:''):r.view||'chats'))+(r.sub==='i'?'/info':''));
 $$('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===r.tab||(r.tab==='bookmarks'&&b.classList.contains('tab')&&b.dataset.tab==='news')));
 document.body.classList.toggle('hub-open',['news','search','profile'].includes(r.view));const detail=['news','search','profile','u','g','o','p','add','invite','join','chess'].includes(r.view)||(r.view==='settings'&&r.id)||r.view==='call';
 document.body.classList.toggle('open',!!detail);document.body.classList.toggle('subpage',['new','newgroup'].includes(r.view));document.body.classList.toggle('thaleon',r.view==='a');
 drawSide();await drawMain();if(me())drawDrawer()}   // an old login can end while the page is drawn
// #/privacy, #/rules and #/support work without an account too: the App Store links to them
function publicDoc(){const doc={'#/privacy':privacyDoc,'#/rules':rulesDoc,'#/support':me()?null:supportDoc}[location.hash];if(!doc)return;
 if(me())history.replaceState(null,'','#/chats');setTimeout(doc,me()?600:0)}
window.addEventListener('hashchange',()=>{closeSheet();publicDoc();route()});
window.addEventListener('resize',()=>{if(ROUTE.view==='settings'&&!ROUTE.id&&isWide())go('#/settings/account')});

/* ---------- side panel ---------- */
function drawSide(){const el=$('#side'),r=ROUTE;
 if(r.view==='profile'){el.innerHTML='';return}
 if(r.view==='new')return newChat(el);if(r.view==='newgroup')return newGroup(el);
 if(r.tab==='notifications')return Notif.list(el);
 if(r.tab==='chats')return chatList(el);if(r.tab==='calls')return callList(el);if(r.tab==='contacts')return contactList(el);if(r.tab==='settings')return settingsMenu(el)}

const CFILT=[['all','All','chat'],['unread','Unread','mail'],['groups','Groups','users'],['later','Later','clock']];
function chatList(el){
 if(!el.querySelector('.chatlist')){el.innerHTML='<div class="shead"><h1>'+t('Chats')+'</h1></div>'+
  '<label class="search">'+I('search')+'<input type="search" id="cq" placeholder="'+t('Search chats')+'" autocomplete="off" spellcheck="false"></label>'+
  // Paul2 (Dec 21): the filters in a dropdown, and a "New" dropdown (New chat, New group) under the search; no stories row
  '<div class="cbar"><button class="ddbtn" type="button" id="cfilt" aria-haspopup="menu"><span></span>'+I('chev')+'</button><button class="ddbtn pri" type="button" id="cnew" aria-haspopup="menu">'+I('plus')+'<span>'+t('New chat')+'</span>'+I('chev')+'</button></div>'+
  '<div class="sbody chatlist"><div id="banners"></div><div id="clist" role="list"></div></div>';
  fitHead(el);$('#cq').value=S.term;$('#cq').oninput=e=>{S.term=e.target.value;fillChats()};
  $('#cfilt').onclick=()=>menu(CFILT.map(([k,l,i])=>({icon:S.filter===k?'check':i,label:t(l),run:()=>{S.filter=k;fillChats()}})));
  $('#cnew').onclick=()=>menu([{icon:'chat',label:t('New chat'),run:()=>go('#/new')},{icon:'users',label:t('New group'),run:()=>go('#/newgroup')}])}
 fillChats()}
function convName(c){if(c.kind==='o')return'Nefima';if(c.kind==='a')return'Thaleon';if(c.kind==='g'){const g=S.groups.get(c.id);return g?g.name:t('Group')}return uname(USERS.get(c.id))}
function convAv(c,cls){return c.kind==='a'?aiAv(cls):c.kind==='o'?officialAv(cls):c.kind==='g'?gav(S.groups.get(c.id),cls):sav(USERS.get(c.id),cls)}
function snippet(m,c){if(!m)return c.kind==='g'?t('Group created'):c.kind==='a'?'<span>'+t('Weather, sums, quick facts. Ask anything.')+'</span>':'';let s;
 if(m.plain===null)s=I('lock')+'<span>'+t('Encrypted message')+'</span>';
 else if(m.doc)s=I('doc')+'<span>'+esc(m.doc.name||'')+'</span>';
 else if(m.nw)s=I('bulletin')+'<span>'+esc(m.nw.m||m.nw.t)+'</span>';
 else if(isVid(m))s=I('film')+'<span>'+esc(m.plain||t('Video'))+'</span>';
 else if(isPic(m))s=(isGif(m)?'<span class="gtag">GIF</span>':I('image'))+'<span>'+esc(m.plain||(isGif(m)?t('GIF'):t('Photo')))+'</span>';
 else s='<span>'+esc(m.plain||'')+'</span>';
 if(m.from===meId())s=Rcpt.icon(Rcpt.state(m,c.key))+s;else if(c.kind==='g'){const u=USERS.get(m.from);if(u)s='<span style="flex:none;max-width:40%">'+esc((u.name||u.username||'').split(' ')[0])+':</span>'+s}
 return s}
function fillChats(){const box=$('#clist');if(!box)return;$$('#side [data-f]').forEach(b=>b.classList.toggle('on',b.dataset.f===S.filter));
 const ban=$('#banners');if(ban)ban.innerHTML=banners();wireBanners();const cf=$('#cfilt span');if(cf){const f=CFILT.find(x=>x[0]===S.filter)||CFILT[0];cf.textContent=t(f[1])}
 if(!S.loaded){box.innerHTML=skeleton();return}
 // Nefima's messages to everyone are in Notifications now, not in the chats list (Paul2, Dec 21)
 let cs=[...S.convs.values()].filter(c=>c.kind!=='a'&&c.kind!=='o').sort((a,b)=>(b.at||'').localeCompare(a.at||''));
 const remOf=k=>REM.list.filter(r=>r.chat===k&&!r.done).sort((a,b)=>Rem.due(b)-Rem.due(a)||a.at.localeCompare(b.at))[0];
 if(S.filter==='unread')cs=cs.filter(c=>c.unread||(remOf(c.key)&&Rem.due(remOf(c.key))));if(S.filter==='groups')cs=cs.filter(c=>c.kind==='g');
 if(S.filter==='later')cs=cs.filter(c=>remOf(c.key)).sort((a,b)=>{const x=remOf(a.key),y=remOf(b.key);return Rem.due(y)-Rem.due(x)||x.at.localeCompare(y.at)});
 else cs.sort((a,b)=>!!(remOf(b.key)&&Rem.due(remOf(b.key)))-!!(remOf(a.key)&&Rem.due(remOf(a.key))));
 const term=S.term.trim().toLowerCase();if(term)cs=cs.filter(c=>convName(c).toLowerCase().includes(term)||(c.kind==='u'&&(USERS.get(c.id)||{}).username||'').includes(term));
 if(!cs.length&&S.filter==='later'&&!term){box.innerHTML='<div class="blank">'+I('clock')+'<b>'+t('Nothing for later')+'</b>'+t('Tap ⋯ on a message, or open a chat’s info, and pick Remind me later. It comes back right on time.')+'</div>';return}
 if(!cs.length){box.innerHTML=term||S.filter!=='all'?'<div class="blank">'+I('search')+'<b>'+t('Nothing found')+'</b></div>':
  '<div class="blank">'+I('bubbles')+'<b>'+t('No chats yet')+'</b>'+t('Add friends, then start a chat or a group.')+'<div style="margin-top:16px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn sm" type="button" data-go="#/add">'+I('userplus','s')+t('Add friends')+'</button><button class="btn sm ghost" type="button" data-go="#/new">'+t('New chat')+'</button></div></div>';return}
 const cur=ROUTE.view+':'+ROUTE.id;
 box.innerHTML=cs.map(c=>{const muted=PREFS.muted[c.key],rm=remOf(c.key),rd=rm&&Rem.due(rm);return'<button class="row'+(c.unread||rd?' unread':'')+(rd?' remdue':'')+(c.key===cur?' on':'')+'" type="button" role="listitem" data-go="#/'+c.kind+'/'+c.id+'">'+convAv(c,'lg')+
  '<span class="mid"><span class="top"><span class="nm">'+esc(convName(c))+'</span>'+(c.kind==='o'?VB:c.kind==='u'?vb(USERS.get(c.id)):'')+'<span class="tm">'+(c.at?shortWhen(c.at):'')+'</span></span><span class="sub">'+(Typing.who(c.key).length?'<span class="ctyp">'+Typing.dots()+esc(Typing.label(c.key))+'</span>':snippet(c.last,c))+
  '<span class="end" style="flex:none">'+(rm?'<span class="remtag'+(rd?' due':'')+'" title="'+esc(t('Reminder'))+'">'+I('clock','s')+(rd?t('Now'):esc(remShort(dt(rm.at))))+'</span>':'')+(muted?I('belloff','muted-ic'):'')+(c.unread?'<span class="badge'+(muted?'" style="background:var(--faint)':'')+'">'+(c.unread>99?'99+':c.unread)+'</span>':'')+'</span></span></span></button>'}).join('')}
const skeleton=()=>'<div aria-hidden="true">'+'<div class="row"><span class="av" style="background:var(--raise)"></span><span class="mid"><span style="height:12px;width:45%;background:var(--raise);border-radius:6px"></span><span style="height:10px;width:70%;background:var(--raise);border-radius:6px;margin-top:8px"></span></span></div>'.repeat(6)+'</div>';

function banners(){let h='';if(!me())return'';
 if(!me().verified)h+='<button class="banner warn" type="button" data-b="verify">'+I('mail')+'<span><b>'+t('Confirm your email')+'</b>'+t('Until then you can’t send messages or call. Tap to send the email again.')+'</span></button>';
 const ps=Push.state();if((ps==='off'||ps==='ios')&&!LS.get('p2m-nopushbanner'))h+='<button class="banner" type="button" data-b="push">'+I('bell')+'<span><b>'+t('Turn on notifications')+'</b>'+t('Get alerts for new messages and calls.')+'</span></button>';
 for(const n of S.notices)h+='<button class="banner warn" type="button" data-b="notice" data-id="'+n.id+'">'+I('info')+'<span><b>'+t('Message from Nefima')+'</b>'+esc(noticeText(n.text))+'</span></button>';
 if(legalNews())h+='<button class="banner" type="button" data-b="legal">'+I('doc')+'<span><b>'+esc(noteW(0))+'</b>'+esc(noteW(1))+'</span></button>';
 return h}
function wireBanners(){$$('#banners [data-b]').forEach(b=>b.onclick=async()=>{const k=b.dataset.b;
 if(k==='verify'){try{await Auth.verify(me().email);toast(t('Email sent. Check your inbox (and spam).'))}catch(e){toast(e.message)}}
 else if(k==='push')go('#/settings/notifications');
 else if(k==='legal'){legalRead();fillChats()}
 else if(k==='notice'){try{await kill('notices',b.dataset.id)}catch(e){}S.notices=S.notices.filter(n=>n.id!==b.dataset.id);fillChats()}})}

/* ---------- main area ---------- */
async function drawMain(){const el=$('#main'),r=ROUTE;
 el.classList.toggle('vega',r.view==='a');
 if(r.view!=='u'&&r.view!=='g'&&r.view!=='o'&&r.view!=='a')CUR=null;
 if(r.view!=='chess')Chess.close();
  if(r.view==='chess')return Chess.open(el,r.id);
 if(r.view==='news'||r.view==='search')return Hub.open(el,r.id);
 if(r.view==='u'||r.view==='g'||r.view==='o'||r.view==='a')return openChat(r.view,r.view==='o'?'nefima':r.view==='a'?'ai':r.id);
 if(r.view==='profile')return go('#/settings/account');
 if(r.view==='p')return profilePage(el,r.id);
 if(r.view==='join')return joinPage(el,r.id);
 if(r.view==='add')return addFriends(el);
 if(r.view==='invite')return invitePage(el);
 if(r.view==='settings'&&r.id)return settingsPage(el,r.id);
 if(r.view==='support'){const sid=r.id;history.replaceState(null,'','#/chats');ROUTE=parseRoute();document.body.classList.remove('open');emptyMain(el);return Sup.route(sid)}
 if(r.view==='call'){Call.openLink(r.id,r.sub==='a');history.replaceState(null,'','#/chats');ROUTE=parseRoute();document.body.classList.remove('open');return emptyMain(el)}
 emptyMain(el)}
function emptyMain(el){const r=ROUTE;let h,p;
 if(r.tab==='calls'){h=t('Calls');p=t('Call your friends and groups. Calls are end-to-end encrypted.')}
 else if(r.tab==='contacts'){h=t('Contacts');p=t('Find friends by their @username and send a friend request.')}
 else{h='Nefima';p=t('Pick a chat on the left, or start a new one.')}
 el.innerHTML='<div class="empty"><div class="card"><div class="logo">'+logo()+'</div><h2>'+esc(h)+'</h2><p>'+esc(p)+'</p><div class="lockline">'+I('lock')+t('Your messages are end-to-end encrypted')+'</div></div></div>'}

function drawDrawer(){const d=$('#drawer'),r=ROUTE;const on=(r.view==='u'||r.view==='g')&&r.sub==='i';d.classList.toggle('on',on);if(!on){d.innerHTML='';return}
 if(r.view==='g')groupInfo(d,r.id);else userInfo(d,r.id)}

/* ---------- loading data ---------- */
async function loadAll(){const tasks=[loadConvs(),loadFriends(),loadReqs(),loadBlocks(),loadNotices(),loadMissed(),Rem.load(),Rcpt.load(),Chess.probe(),Sup.load()];await Promise.allSettled(tasks);S.loaded=true;if(ROUTE.tab==='chats')fillChats();badges()}
async function loadConvs(){
 ReadSync.start();const owner=meId(),fresh=!S.read;
 const [r,gs,an]=await Promise.all([Chat.recent(),Chat.groups().catch(()=>[]),Official.list().then(x=>x.items||[]).catch(()=>[]),ReadSync.load()]);if(owner!==meId())return;S.ann=annMine(an);
 S.groups=new Map(gs.map(g=>[g.id,g]));const ms=r.items||[];await E2E.openAll(ms);
 if(owner!==meId())return;const first=fresh&&!S.read;S.read=S.read||{};const map=new Map();
 for(const g of gs)map.set('g:'+g.id,{key:'g:'+g.id,kind:'g',id:g.id,at:g.created||g.updated,last:null,unread:0});
 for(const m of ms){const k=convKey(m);if(m.group&&!S.groups.has(m.group))continue;let c=map.get(k);
  if(!c){c={key:k,kind:m.group?'g':'u',id:m.group||(m.from===meId()?m.to:m.from),at:'',last:null,unread:0};map.set(k,c)}
  if(!c.last||c.last.created<m.created){c.last=m;c.at=m.created}
  if(first){if(!S.read[k]||S.read[k]<m.created)S.read[k]=m.created}
  else if(m.from!==meId())ReadSync.add(c,m)}
 if(an.length){const om=an.map(Official.msg);const c={key:OFFKEY,kind:'o',id:'nefima',last:om[0],at:om[0].created,unread:0};
  for(const m of om){if(first){if(!S.read[OFFKEY]||S.read[OFFKEY]<m.created)S.read[OFFKEY]=m.created}else ReadSync.add(c,m)}map.set(OFFKEY,c)}
 // tell senders their messages reached this device (✓✓)
 const lastIn={};for(const m of ms)if(m.from!==meId()){const k=convKey(m);if(!lastIn[k]||lastIn[k]<m.created)lastIn[k]=m.created}
 for(const [k,at] of Object.entries(lastIn))Rcpt.mark(k,at);
 if(first)ReadSync.save();
 await Promise.all([...map.values()].filter(c=>c.kind==='u').map(c=>user(c.id)));
 const gUsers=new Set();ms.forEach(m=>{if(m.group)gUsers.add(m.from)});await Promise.all([...gUsers].map(user));
 if(owner!==meId())return;
 // A read event may have arrived while names were loading.
 for(const c of map.values())ReadSync.trim(c);
 map.set(AIKEY,AI.conv());

 S.convs=map}
// The first page is drawn before friends and requests have arrived. A page opened directly (a reload on Contacts, New chat,
// New group, Notifications or someone's profile) kept showing no friends until you left and came back. Draw it again once.
function afterFirstLoad(){const r=ROUTE,el=$('#side');if(!el)return;
 const q=el.querySelector('input[type=search]'),again=()=>{const x=$('#side input[type=search]');if(x)x.dispatchEvent(new Event('input'))};
 if(r.view==='new'||r.view==='newgroup')again();
 else if(r.tab==='contacts'){const v=q?q.value:'';drawSide();const x=$('#side input[type=search]');if(x&&v){x.value=v;again()}}
 else if(r.tab==='notifications')Notif.list(el);
 if(r.view==='p')drawMain();
 // a chat opened directly with someone who is no longer a friend: lock the message box now, as it is when opened from the list
 if(r.view==='u'&&CUR&&CUR.kind==='u'&&!$('#comp.locked')&&CUR.id!==meId()&&(S.blocks.has(CUR.id)||!S.friends.some(f=>f.id===CUR.id))&&!(USERS.get(CUR.id)||{}).gone)Conv.composer()}
async function loadFriends(){try{S.friends=await Friends.list()}catch(e){S.friends=S.friends||[]}}
async function loadReqs(){try{S.reqs=await Friends.requests();await Promise.all(S.reqs.map(r=>user(r.from===meId()?r.to:r.from)))}catch(e){}}
async function loadBlocks(){try{const b=await Friends.blocks();S.blocks=new Map(b.map(x=>[x.blocked,x.id]))}catch(e){}}
async function loadNotices(){try{S.notices=(await list('notices',{sort:'-created',perPage:5})).items||[]}catch(e){}}
// Only a chat key and the latest viewed timestamp cross devices. Peer ticks
// still follow PREFS.receipts. Never upload the first-install local baseline.
const ReadSync={
 id:'', confirmed:{}, pending:{}, busy:false, timer:0,
 start(){
  const id=meId();if(!id||this.id===id)return;
  clearTimeout(this.timer);this.id=id;this.confirmed={};this.busy=false;
  S.read=LS.get('p2m-read-'+id);
  if(!S.read&&LS.get('p2m-read')){
   S.read=LS.get('p2m-read');this.save();LS.set('p2m-read',null)
  }
  this.pending=LS.get('p2m-reading-'+id)||{}
 },
 save(){LS.set('p2m-read-'+this.id,S.read)},
 persist(){LS.set('p2m-reading-'+this.id,this.pending)},
 async load(){
  const id=this.id;
  try{
   if(!id||!await Media.caps('readsync')||id!==meId())return;
   this.flush();
   const rows=await all('read_positions',{fields:'user,chat,seen',sort:'id'});
   if(id!==meId())return;
   for(const row of rows)this.apply(row,false);
   if(rows.length)this.save()
  }catch(e){/* use the local position while offline or during rollout */}
 },
 queue(chat,seen){
  if(!this.id||this.id!==meId()||!/^([ug]:[a-z0-9]{15}|o:paul2)$/.test(chat))return;
  if((this.pending[chat]||'')>=seen||(this.confirmed[chat]||'')>=seen)return;
  this.pending[chat]=seen;this.persist();this.flush()
 },
 async flush(){
  const id=this.id;
  if(!id||id!==meId()||this.busy||!Object.keys(this.pending).length)return;
  this.busy=true;
  try{
   if(!await Media.caps('readsync'))return;
   while(id===meId()&&id===this.id){
    const chat=Object.keys(this.pending)[0];if(!chat)break;
    const seen=this.pending[chat];
    let result;
    try{result=await req('/api/p2/read-position',{body:{chat,seen}})}
    catch(e){if(![400,403,404].includes(e.status))throw e}
    if(id!==meId()||id!==this.id)return;
    if(this.pending[chat]===seen){delete this.pending[chat];this.persist()}
    if(result)this.apply(result)
   }
  }catch(e){if(this.id===id){clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush(),10000)}}
  finally{if(this.id===id)this.busy=false}
 },
 apply(row,live=true){
  if(!row||row.user!==meId()||row.user!==this.id||!row.seen)return;
  const key=row.chat,at=row.seen;
  if((this.confirmed[key]||'')<at)this.confirmed[key]=at;
  S.read=S.read||{};
  if((S.read[key]||'')>=at)return;
  S.read[key]=at;if(live)this.save();
  const c=S.convs.get(key);
  if(c)this.trim(c);
  const note=$('#note');
  if(note?.dataset.chat===key&&note.dataset.at<=at)note.classList.remove('on');
  if(c?.last&&c.last.created<=at)Push.clear('chat-'+c.id);
  if(live){badges();fillChats()}
 },
 trim(c){
  const at=S.read?.[c.key]||'';
  c.unseen=(c.unseen||[]).filter(m=>m.created>at);c.unread=c.unseen.length
 },
 add(c,m){
  if(m.created<=(S.read?.[c.key]||''))return false;
  const list=c.unseen||(c.unseen=[]);
  if(list.some(x=>x.id===m.id))return false;
  list.push({id:m.id,created:m.created});c.unread=list.length;return true
 }
};
function markRead(key,at){
 if(document.hidden||!at)return;
 ReadSync.start();at=String(at).replace('T',' ');
 Rcpt.mark(key,at,at);S.read=S.read||{};
 if((S.read[key]||'')<at){S.read[key]=at;ReadSync.save()}
 ReadSync.queue(key,at);
 const c=S.convs.get(key);
 if(c&&c.unread){ReadSync.trim(c);badges();fillChats()}
}
async function onLive(topic,d){
 if(topic==='messages'){const m=d.record;if(!m)return;
  if(d.action==='create'){await E2E.openMsg(m);if(m.group&&!S.groups.has(m.group)){try{S.groups.set(m.group,await Chat.group(m.group))}catch(e){return}}
   await user(m.from);const k=convKey(m);let c=S.convs.get(k);if(!c){c={key:k,kind:m.group?'g':'u',id:m.group||(m.from===meId()?m.to:m.from),unread:0};S.convs.set(k,c);await user(c.id)}
   if(!c.last||c.last.created<=m.created){c.last=m;c.at=m.created}Rcpt.saw(k,m.from,m.created);Typing.clear(k,m.from);
   const open=CUR&&CUR.key===k&&!document.hidden;if(m.from!==meId())Rcpt.mark(k,m.created);
   if(open){Conv.add(m);markRead(k,m.created)}
   else if(m.from!==meId()&&ReadSync.add(c,m)){if(!PREFS.muted[k]){blip('in');if(CUR&&CUR.key===k&&document.hidden){}else if(!document.hidden)inAppNote(c,m)}}
   if(CUR&&CUR.key===k&&!open)Conv.add(m);
   fillChats();badges()}
  else if(d.action==='delete'){Conv.remove(m.id);for(const c of S.convs.values())if(c.last&&c.last.id===m.id){loadConvs().then(()=>{fillChats();badges()});break}}}
 else if(topic==='calls'){Call.onEvent(d);if(d.record&&d.record.ended){S.callsAt=0;clearTimeout(S.mt);S.mt=setTimeout(()=>{loadMissed().then(()=>{if(ROUTE.tab==='calls')drawSide()})},1500)}}
 else if(topic==='signals'){if(d.action==='create')Call.onSignal(d.record)}
 else if(topic==='p2'){if(d.t==='readPosition')ReadSync.apply(d.record);else if(d.t==='call')Call.onEvent({action:d.action,record:d.record});else if(d.t==='sig')Call.onSignal(d.record);else if(d.t==='ping'&&window._ping)window._ping();else if(d.t==='rem'&&d.record)Rem.live(d.record);else if(d.t==='rcpt')Rcpt.live(d.record);else if(d.t==='typing')Typing.live(d);else if(d.t==='fb')fbLive();else if(d.t==='sup')Sup.live(d);else if(d.t==='inv')Invite.live(d);else if(d.t==='chess')Chess.live(d)}
 else if(topic==='reminders'){const r=d.record;if(!r)return;if(d.action==='delete'){REM.list=REM.list.filter(x=>x.id!==r.id);fillChats();badges()}else if(r.sent||r.done)Rem.live(r)}
 else if(topic==='friend_requests'){await loadReqs();if(d.action==='create'&&d.record.to===meId()){const u=await user(d.record.from);toast(t('{n} sent you a friend request',{n:uname(u)}));blip('in')}
  if(d.action==='delete'){await loadFriends()}badges();if(ROUTE.tab==='contacts')drawSide();if(ROUTE.view==='p')drawMain()}
 else if(topic==='groups'){const g=d.record;if(d.action==='delete'||!(g.members||[]).includes(meId())){S.groups.delete(g.id);S.convs.delete('g:'+g.id);if(CUR&&CUR.key==='g:'+g.id)go('#/chats')}
  else{await Grp.open(g);S.groups.set(g.id,g);if(!S.convs.has('g:'+g.id))S.convs.set('g:'+g.id,{key:'g:'+g.id,kind:'g',id:g.id,at:g.created,unread:0});await Promise.all((g.members||[]).map(user));if(CUR&&CUR.key==='g:'+g.id){CUR.group=g;Conv.head()}if($('#drawer.on'))drawDrawer()}
  fillChats()}
 else if(topic==='announcements'){const a=d.record;if(!a)return;
  if(d.action==='create'){(S.ann=S.ann||[]).unshift(a);const m=Official.msg(a);let c=S.convs.get(OFFKEY);if(!c){c={key:OFFKEY,kind:'o',id:'nefima',unread:0};S.convs.set(OFFKEY,c)}c.last=m;c.at=m.created;
   const open=CUR&&CUR.key===OFFKEY&&!document.hidden;if(open){Conv.add(m);markRead(OFFKEY,m.created)}else if(ReadSync.add(c,m)){blip('in');if(!document.hidden)inAppNote(c,m)}fillChats();badges()}
  else if(d.action==='delete'){Conv.remove(a.id);loadConvs().then(()=>{fillChats();badges()})}}
 else if(topic==='notices'){if(d.action==='create'){S.notices.unshift(d.record);fillChats()}}
 else if(topic==='_open'){/* reconnected: catch up on anything missed */catchUp()}}
let catchT=0;function catchUp(){clearTimeout(catchT);catchT=setTimeout(async()=>{if(!me())return;try{await loadConvs();fillChats();badges();if(CUR)Conv.refresh()}catch(e){}},400)}
function inAppNote(c,m){const n=$('#note')||document.body.appendChild(Object.assign(document.createElement('button'),{id:'note',type:'button'}));
 n.dataset.chat=c.key;n.dataset.at=m.created;n.className='innote';n.innerHTML=convAv(c,'sm')+'<span><b>'+esc(convName(c))+'</b><span>'+(m.plain===null?t('Encrypted message'):esc(m.nw?m.nw.m||m.nw.t:m.plain||(isVid(m)?t('Video'):isPic(m)?t('Photo'):'')))+'</span></span>';
 n.onclick=()=>{n.classList.remove('on');go('#/'+c.kind+'/'+c.id)};requestAnimationFrame(()=>{if(n.dataset.at>(S.read?.[n.dataset.chat]||''))n.classList.add('on')});clearTimeout(n._t);n._t=setTimeout(()=>n.classList.remove('on'),4000)}

/* backup for the live connection: phones pause it in the background */
setInterval(()=>{if(!me()||document.hidden)return;if(RT.state!=='open'||Date.now()-RT.last>90e3)catchUp()},25e3);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&me()){catchUp();Call.poll();if(CUR)Push.clear('chat-'+CUR.id)}});

/* ---------- start ---------- */
// what parts that left the app (stories, Map, voice, study planner) once kept on this device
function dropOld(){try{for(const k of Object.keys(localStorage))if(/^(p2m-(sseen$|map-|nav-(mode|voice)$|hey-|th-city-|week-|tier-calendar-)|p2-brief-day-)/.test(k))localStorage.removeItem(k)}catch(e){}}
async function boot(){if(window.P2_AWAY)return;if(NAT.on)await NAT.start();if(await Move.take())return location.reload();dropOld();applyPrefs();if(!$('#loading'))document.body.insertAdjacentHTML('beforeend','<div class="loading" id="loading"><div class="lmid"><div class="logo">'+logo()+'</div><div class="lname">'+wordmark()+'</div></div><div class="lbar"><i></i></div></div>');
 const back=await Auth.googleBack();
 if(back&&back.auth)setAuth(back.auth);
 // Someone who is signed in sees the app at once, and the sign-in is renewed meanwhile. Waiting for that first cost
 // every opening one more trip to the server before anything showed (Paul2, Dec 22: "one sees 3 dots, and then one has
 // to wait like 10 seconds"). The app still waits where the answer decides which screen comes: an address that is not
 // confirmed yet, and the way back from Google.
 if(AUTH){const fresh=Auth.refresh().then(()=>{if(me()&&$('#app'))railMe()});if(!me().verified||back)await fresh}
 {const L=$('#loading');L.classList.add('out');setTimeout(()=>L.remove(),260)}
 if(back&&back.mfaId)return authScreen('mfa',{mfaId:back.mfaId});
 if(back&&back.error)return authScreen('login',{error:back.error});
 const jm=/^#\/join\/([A-Za-z0-9]{16,40}(?:\/[A-Za-z0-9_-]{20,60})?)/.exec(location.hash);if(jm)LS.set('p2m-join',jm[1]);
 const im=/^#\/invite\/([A-Za-z0-9_]{3,20})/.exec(location.hash);if(im&&!me()){LS.set('p2m-inv',{c:im[1]});history.replaceState(null,'','#/chats');return authScreen('signup')}
 if(!me()&&location.hash==='#/signup'){history.replaceState(null,'','#/chats');return authScreen('signup')}
 publicDoc();
 if(!me())return authScreen('login');
 startApp(back&&back.auth&&back.auth.meta&&back.auth.meta.isNew)}
async function startApp(isNew){if(!me().verified)return authScreen('verify',{isNew});stat(NAT.on?'app-open-ios':standalone()?'app-open-installed':'app-open','Opened the app',1);if(isNew)stat('signup','New account',1);$('#auth')&&$('#auth').remove();ReadSync.start();loadServerPrefs();shell();railMe();RT.on(onLive);RT.start();Viewing.start();
 if(window.crypto&&crypto.subtle){if(Link.needed())Link.screen();else E2E.key().then(()=>{Backup.sync();Backup.nudge()}).catch(()=>{})}
 const pj=LS.get('p2m-join');if(pj){LS.set('p2m-join',null);if(ROUTE.view!=='join')history.replaceState(null,'','#/join/'+pj)}
 route();await loadAll();if(ROUTE.view==='u'||ROUTE.view==='g')Conv.head();afterFirstLoad();Call.poll();if(NAT.on)NAT.ready();
 if(isNew)setTimeout(()=>{go('#/settings/account');toast(t('Welcome to Nefima! Pick a name and a picture.'))},300)}
window.onAuthChange=()=>{if(!me()){document.body.classList.remove('hub-open');Hub.reset();S.convs.clear();REM.list=[];REM.fired.clear();S.loaded=false;S.read=null;ReadSync.id='';clearTimeout(ReadSync.timer);CUR=null;Call.hangup&&Call.hangup(true);const a=$('#app');if(a)a.remove();authScreen('login')}};
/* keep the layout the size of the visible screen (phone keyboards) */
if(isIOS()&&standalone()){const de=document.documentElement;de.classList.add('iosapp');
 const gap=()=>{const full=innerWidth>innerHeight?Math.min(screen.width,screen.height):Math.max(screen.width,screen.height),g=full-innerHeight;de.style.setProperty('--gap',(g>0&&g<120?g:0)+'px');de.classList.toggle('shortvp',g>20&&g<120)};
 gap();addEventListener('resize',gap);addEventListener('orientationchange',()=>setTimeout(gap,300));document.addEventListener('visibilitychange',()=>setTimeout(gap,300))}
/* iOS keeps the layout height when the keyboard opens, so only then size the app to the visible part. Otherwise the app fills the whole screen (a short --vh left a gap at the bottom). */
/* iOS also slides the page up to show the text box, sometimes after the keyboard is already open, and scrolling back fights its animation.
   So the app follows the visible part instead: same height, moved down by however far iOS slid. The newest messages stay in view. */
(function(){const vv=window.visualViewport;if(!vv)return;const de=document.documentElement;let raf=0,settle=0,base=innerHeight,lastWidth=innerWidth;
 const editing=()=>document.activeElement?.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),[contenteditable=true]');
 const f=()=>{raf=0;if(Math.abs(innerWidth-lastWidth)>60){base=innerHeight;lastWidth=innerWidth}
  if(!editing()&&!de.classList.contains('kb')&&vv.height>=innerHeight-30)base=innerHeight;
  const kb=vv.scale<1.05&&(vv.height<Math.max(innerHeight,base)-105)&&(editing()||de.classList.contains('kb'));
  const ms=$('.main .msgs'),h=Math.round(vv.height)+'px',top=kb?Math.max(0,Math.round(vv.offsetTop))+'px':'';
  if(kb===de.classList.contains('kb')&&(!kb||(de.style.getPropertyValue('--vh')===h&&de.style.getPropertyValue('--vtop')===top)))return;
  const bot=ms&&ms.clientHeight&&ms.scrollHeight-ms.scrollTop-ms.clientHeight<80;
  de.classList.toggle('kb',kb);
  if(kb){de.style.setProperty('--vh',h);de.style.setProperty('--vtop',top)}else{de.style.removeProperty('--vh');de.style.removeProperty('--vtop')}
  if(bot)requestAnimationFrame(()=>{if(ms.isConnected)ms.scrollTop=ms.scrollHeight})
 };
 const q=()=>{if(!raf)raf=requestAnimationFrame(f)};
 vv.addEventListener('resize',q);vv.addEventListener('scroll',q);
 for(const type of ['focusin','focusout','orientationchange','resize','pageshow'])window.addEventListener(type,()=>{q();clearTimeout(settle);settle=setTimeout(q,350)});
 f()})();
/* tapping a notification opens the right chat or call */
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{const d=e.data||{};if(d.type==='open'&&d.url){try{const h=new URL(d.url).hash;if(h)location.hash=h}catch(x){}}});
async function loadMissed(){try{const seen=LS.get('p2m-callseen')||'';const r=await CallAPI.history();S.calls=r.items||[];S.callsAt=Date.now();
 S.missed=S.calls.filter(c=>c.from!==meId()&&!c.answered&&c.ended&&(!seen||new Date(String(c.created).replace(' ','T'))>new Date(seen))).length;if(!seen)LS.set('p2m-callseen',new Date().toISOString()),S.missed=0;badges()}catch(e){}}

/* computers: fold the list on the left away (and back) so the chat or chess board gets the whole width */
function sideFold(flip){/* Paul2 Dec 21: no Hide/Show list button any more; a list folded earlier comes back */document.body.classList.remove('sidehide');$('#rside')?.remove();LS.set('p2m-sidehide',null);return;const b=$('#rside');if(!b)return;let on=!!LS.get('p2m-sidehide');if(flip){on=!on;LS.set('p2m-sidehide',on?1:null)}
 document.body.classList.toggle('sidehide',on);const l=on?t('Show list'):t('Hide list');b.title=l;b.setAttribute('aria-label',l);b.classList.toggle('on',on);b.querySelector('svg').outerHTML=I(on?'panelopen':'panel');b.querySelector('.rl').textContent=on?t('Show'):t('Hide');
 b.onclick=()=>{sideFold(true);if(Chess.cur)Chess.draw()}}

// The magnifying glass opens the Search page (Paul2, Dec 22). Tapped again there, it puts the cursor in the search bar.
function newsSearch(){const i=$('.finderView .newsFind input');if(i&&ROUTE.view==='search'&&!ROUTE.id&&!$('.finderView .pubPage')){i.closest('.newsScroll').scrollTop=0;return i.focus()}tabGo('#/search')}
// Phones, like X: your picture at the top left of each list opens the menu (a swipe from the left edge does too)
function phoneMe(){if(!me())return;for(const h of $$('#app .shead,#app .hubHead')){if(h.querySelector('.phMe')||h.querySelector('[aria-label="'+t('Back')+'"]'))continue;
 const b=document.createElement('button');b.type='button';b.className='phMe';b.setAttribute('aria-label',t('Main'));b.innerHTML=av(me(),'sm');
 b.onclick=e=>{e.stopPropagation();$('.railEdge')?.click()};h.prepend(b);
 if(h.classList.contains('hubHead')&&!h.querySelector('.phLogo'))h.insertAdjacentHTML('beforeend','<span class="phLogo" aria-hidden="true">'+logo()+'</span>')}}
new MutationObserver(()=>{if($('#app'))phoneMe()}).observe(document.documentElement,{childList:true,subtree:true});

// Nefima's messages to everyone: a new account only sees the ones sent after it was made (Paul2, Dec 22)
function annMine(list){const since=String((me()&&me().created)||'');return since?list.filter(a=>String(a.created||'')>=since):list}
