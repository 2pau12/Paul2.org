// Groups have at most 4 people, so group calls work well (Paul2, Dec 21). The server checks it too.
const GMAX=4;
const g4w=i=>({en:['A group can have up to 4 people, so group calls work well.','This group is full (4 people).'],
 nl:['Een groep kan maximaal 4 mensen hebben, zodat groepsgesprekken goed werken.','Deze groep is vol (4 mensen).'],
 fr:['Un groupe peut compter 4 personnes au maximum, pour que les appels de groupe fonctionnent bien.','Ce groupe est complet (4 personnes).'],
 de:['Eine Gruppe kann höchstens 4 Personen haben, damit Gruppenanrufe gut funktionieren.','Diese Gruppe ist voll (4 Personen).'],
 ro:['Un grup poate avea cel mult 4 persoane, ca apelurile de grup să meargă bine.','Acest grup este plin (4 persoane).'],
 it:['Un gruppo può avere al massimo 4 persone, così le chiamate di gruppo funzionano bene.','Questo gruppo è pieno (4 persone).']}[LANG]||[])[i]||['A group can have up to 4 people, so group calls work well.','This group is full (4 people).'][i];
/* ================= contacts, profiles, groups ================= */
const isFriend=id=>!!(S.friends&&S.friends.some(f=>f.id===id));
const reqWith=id=>S.reqs.find(r=>r.from===id||r.to===id);
function personRow(u,end,go){return'<div class="row" '+(go?'data-go="'+go+'" style="cursor:pointer"':'')+'>'+sav(u)+'<span class="mid"><span class="top"><span class="nm">'+esc(uname(u))+'</span>'+vb(u)+'</span><span class="sub"><span>'+esc(uhandle(u))+'</span></span></span><span class="end">'+(end||'')+'</span></div>'}

function contactList(el){const inc=S.reqs.filter(r=>r.to===meId()),out=S.reqs.filter(r=>r.from===meId());
 el.innerHTML='<div class="shead"><h1>'+t('Contacts')+'</h1><button class="pbtn" type="button" data-go="#/add" title="'+t('Add friends')+'" aria-label="'+t('Add friends')+'">'+I('userplus')+'<span>'+t('Add friends')+'</span></button></div>'+
  '<label class="search">'+I('search')+'<input type="search" id="fq" placeholder="'+t('Search contacts')+'" autocomplete="off"></label><div class="sbody" id="flist"></div>';fitHead(el);
 const fill=()=>{const term=($('#fq').value||'').trim().toLowerCase();let h=(!term||P2Services.w(0).toLowerCase().includes(term))?P2Services.selfRow():'';
  if(!term){h+='<button class="row" type="button" data-go="#/add"><span class="av" style="background:var(--accent)">'+I('userplus')+'</span><span class="mid"><span class="nm">'+t('Add friends')+'</span><span class="sub"><span>'+t('Search by @username')+'</span></span></span></button>'+inviteRow();
   h+='<button class="row" type="button" data-go="#/newgroup"><span class="av" style="background:var(--accent)">'+I('users')+'</span><span class="mid"><span class="nm">'+t('New group')+'</span></span></button>';
   if(inc.length)h+='<div class="sec">'+t('Friend requests')+' · '+inc.length+'</div>'+inc.map(r=>{const u=USERS.get(r.from);return personRow(u,'<button class="btn sm" type="button" data-acc="'+r.id+'">'+t('Accept')+'</button><button class="btn sm ghost" type="button" data-dec="'+r.id+'">'+t('Decline')+'</button>','#/p/'+u.id)}).join('');
   if(out.length)h+='<div class="sec">'+t('Sent requests')+'</div>'+out.map(r=>{const u=USERS.get(r.to);return personRow(u,'<button class="btn sm ghost" type="button" data-dec="'+r.id+'">'+t('Cancel')+'</button>','#/p/'+u.id)}).join('')}
  let fs=(S.friends||[]).slice().sort((a,b)=>uname(a).localeCompare(uname(b)));if(term)fs=fs.filter(u=>uname(u).toLowerCase().includes(term)||(u.username||'').includes(term));
  h+='<div class="sec">'+t('Friends')+(S.friends?' · '+fs.length:'')+'</div>';
  h+=!S.friends?skeleton():fs.length?fs.map(u=>personRow(u,'<button class="pbtn sm" type="button" data-go="#/u/'+u.id+'">'+I('chat')+'<span>'+t('Message')+'</span></button>','#/p/'+u.id)).join(''):'<div class="blank" style="padding:20px">'+t('No friends yet.')+'</div>';
  $('#flist').innerHTML=h;
  $$('#flist [data-acc]').forEach(b=>b.onclick=e=>{e.stopPropagation();busy(b,async()=>{try{await Friends.accept(b.dataset.acc);await Promise.all([loadReqs(),loadFriends()]);badges();contactList(el);toast(t('You’re now friends'))}catch(x){toast(x.message)}})});
  $$('#flist [data-dec]').forEach(b=>b.onclick=e=>{e.stopPropagation();busy(b,async()=>{try{await Friends.decline(b.dataset.dec);await loadReqs();badges();contactList(el)}catch(x){toast(x.message)}})})};
 $('#fq').oninput=fill;fill()}

function friendBtn(u){if(u.id===meId())return'';if(isFriend(u.id))return'<button class="btn sm ghost" type="button" data-go="#/u/'+u.id+'">'+I('chat','s')+t('Message')+'</button>';
 const r=reqWith(u.id);if(r&&r.from===meId())return'<button class="btn sm ghost" type="button" disabled>'+t('Requested')+'</button>';
 if(r)return'<button class="btn sm" type="button" data-accept="'+r.id+'">'+t('Accept')+'</button>';
 return'<button class="btn sm" type="button" data-add="'+u.id+'">'+I('userplus','s')+t('Add')+'</button>'}
function wireFriendBtns(root,after){root.querySelectorAll('[data-add]').forEach(b=>b.onclick=e=>{e.stopPropagation();busy(b,async()=>{try{const r=await Friends.request(b.dataset.add);await Promise.all([loadReqs(),r.accepted?loadFriends():0]);toast(r.accepted?t('You’re now friends'):t('Friend request sent'));after&&after()}catch(x){toast(x.message)}})});
 root.querySelectorAll('[data-accept]').forEach(b=>b.onclick=e=>{e.stopPropagation();busy(b,async()=>{try{await Friends.accept(b.dataset.accept);await Promise.all([loadReqs(),loadFriends()]);badges();toast(t('You’re now friends'));after&&after()}catch(x){toast(x.message)}})})}

function addFriends(el){el.innerHTML='<header class="chead"><button class="ibtn back" type="button" data-go="#/contacts" aria-label="'+t('Back')+'">'+I('back')+'</button><span class="who"><b style="font-size:17px">'+t('Add friends')+'</b></span></header>'+
 '<div class="pane"><div class="wrap"><p class="hint" style="margin:6px 2px 12px">'+t('Search for someone’s @username or name. They need to accept your request before you can chat or call.')+'</p><label class="search" style="display:block;margin:0 0 28px">'+I('search')+'<input type="search" id="uq" placeholder="@username" autocomplete="off" autocapitalize="off" spellcheck="false" autofocus></label>'+
 '<div class="group" id="ures" style="display:none"></div><div class="group"><div class="gt">'+t('Your username')+'</div><div class="item">'+av(me(),'sm')+'<span class="t"><b>@'+esc(me().username||'')+'</b><small>'+t('Share it so friends can find you.')+'</small></span><button class="btn sm ghost" type="button" id="cpu">'+I('copy','s')+t('Copy')+'</button></div>'+inviteRow('item')+'</div></div></div>';
 $('#cpu').onclick=()=>navigator.clipboard&&navigator.clipboard.writeText('@'+me().username).then(()=>toast(t('Copied')));
 let tm=0;const inp=$('#uq'),res=$('#ures');
 const run=async()=>{const term=inp.value;if(term.trim().replace(/^@/,'').length<2){res.style.display='none';return}let us;try{us=await Friends.search(term)}catch(e){return}if(inp.value!==term)return;res.style.display='';
  res.innerHTML=us.length?us.map(u=>'<div class="item" data-go="#/p/'+u.id+'" style="cursor:pointer">'+av(u,'sm')+'<span class="t"><b>'+esc(uname(u))+'</b><small>@'+esc(u.username)+'</small></span>'+friendBtn(u)+'</div>').join(''):'<div class="item"><span class="t"><small>'+t('Nobody found with that name.')+'</small></span></div>';
  wireFriendBtns(res,run)};
 inp.oninput=()=>{clearTimeout(tm);tm=setTimeout(run,250)};setTimeout(()=>inp.focus(),50)}

async function profilePage(el,id){if(id===meId())return go('#/settings/account');el.innerHTML='<div class="pane"></div>';const u=await user(id);if(ROUTE.view!=='p'||ROUTE.id!==id)return;
 el.innerHTML='<header class="chead"><button class="ibtn back" type="button" data-go="#/contacts" aria-label="'+t('Back')+'">'+I('back')+'</button><span class="who"><b style="font-size:17px">'+t('Profile')+'</b></span></header><div class="pane"><div class="wrap identityWrap">'+profileBody(u)+'</div></div>';wireProfile(el,u,()=>profilePage(el,id))}
function profileBody(u){const fr=isFriend(u.id),r=reqWith(u.id),blocked=S.blocks.has(u.id),self=u.id===meId();
 let acts='';if(self)acts='<button class="act" type="button" data-go="#/settings/account">'+I('edit')+t('Edit')+'</button>';
 else if(fr&&!blocked)acts='<button class="act" type="button" data-go="#/u/'+u.id+'">'+I('chat')+t('Message')+'</button><button class="act" type="button" data-c="0">'+I('phone')+t('Voice')+'</button><button class="act" type="button" data-c="1">'+I('video')+t('Video')+'</button>';
 else if(!blocked&&!u.gone)acts=r&&r.from===meId()?'<button class="act" type="button" data-cancel="'+r.id+'">'+I('clock')+t('Requested')+'</button>':r?'<button class="act" type="button" data-accept="'+r.id+'">'+I('usercheck')+t('Accept')+'</button><button class="act red" type="button" data-cancel="'+r.id+'">'+I('x')+t('Decline')+'</button>':'<button class="act" type="button" data-add="'+u.id+'">'+I('userplus')+t('Add friend')+'</button>';
 return'<div class="profile-top identityCard contactIdentity"><div class="identityPhoto">'+sav(u,'xxl')+identityName(u)+'</div>' +(u.ambassador?'<div class="ambline">'+AMB()+'<span>'+t('Ambassador')+' · '+t('Brought friends to Paul2')+'</span></div>':'')+(u.bio?'<div class="bio">'+rich(u.bio)+'</div>':'')+'<div class="identityStats"></div><div class="actions">'+acts+'</div></div>'+
  (self||u.gone?'':'<div class="group">'+(fr?'<button class="item red" type="button" data-unf>'+I('userx')+'<span class="t"><b>'+t('Remove friend')+'</b></span></button>':'')+
  '<button class="item red" type="button" data-block>'+I('block')+'<span class="t"><b>'+(blocked?t('Unblock'):t('Block'))+'</b><small>'+(blocked?'':t('They can’t message or call you, or send requests.'))+'</small></span></button><button class="item red" type="button" data-rep>'+I('flag')+'<span class="t"><b>'+t('Report')+'</b></span></button></div>')}
function wireProfile(root,u,again){
 if(!u.gone&&!S.blocks.has(u.id))Hub.following(root,u);
 root.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>Call.start({to:u.id},b.dataset.c==='1'));
 wireFriendBtns(root,again);
 root.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=()=>busy(b,async()=>{try{await Friends.decline(b.dataset.cancel);await loadReqs();badges();again()}catch(e){toast(e.message)}}));
 const unf=root.querySelector('[data-unf]');if(unf)unf.onclick=async()=>{if(!await confirmBox(t('Remove {n} as a friend?',{n:uname(u)}),t('You won’t be able to message or call each other until one of you sends a new request.'),t('Remove'),{danger:1}))return;try{await Friends.remove(u.id);await loadFriends();again();if(CUR&&CUR.id===u.id)Conv.composer()}catch(e){toast(e.message)}};
 const bl=root.querySelector('[data-block]');if(bl)bl.onclick=async()=>{const on=S.blocks.has(u.id);
  if(!on&&!await confirmBox(t('Block {n}?',{n:uname(u)}),t('They won’t be able to message you, call you or send you friend requests.'),t('Block'),{danger:1}))return;
  try{if(on){await Friends.unblock(S.blocks.get(u.id));S.blocks.delete(u.id)}else{const b=await Friends.block(u.id);S.blocks.set(u.id,b.id)}again();if(CUR&&CUR.id===u.id){Conv.head();Conv.composer()}toast(on?t('Unblocked'):t('Blocked'))}catch(e){toast(e.message)}};
 const rp=root.querySelector('[data-rep]');if(rp)rp.onclick=()=>report(null,u.id)}

function drawerHead(title){return'<header class="chead"><button class="ibtn" type="button" id="dx" aria-label="'+t('Close')+'">'+I('x')+'</button><span class="who"><b style="font-size:17px">'+esc(title)+'</b></span></header>'}
function closeDrawerBtn(){const b=$('#dx');if(b)b.onclick=()=>go('#/'+ROUTE.view+'/'+ROUTE.id)}
function muteItem(key){const m=PREFS.muted[key];return'<label class="item">'+I(m?'belloff':'bell')+'<span class="t"><b>'+t('Mute notifications')+'</b><small>'+t('No sound or banner on this device')+'</small></span><span class="sw"><input type="checkbox" id="mute"'+(m?' checked':'')+'><i></i></span></label>'}
function wireMute(key){const m=$('#mute');if(m)m.onchange=()=>{const mu=Object.assign({},PREFS.muted);if(m.checked)mu[key]=1;else delete mu[key];savePrefs({muted:mu});fillChats();badges()}}
async function userInfo(d,id){const u=await user(id);d.innerHTML=drawerHead(t('Contact info'))+'<div class="pane"><div class="wrap" style="padding-top:0">'+profileBody(u).replace('<div class="group">','<div class="group">'+muteItem('u:'+id).replace('class="item"','class="item" style="color:var(--text)"')+remindItem('u:'+id))+'</div></div>';
 closeDrawerBtn();wireMute('u:'+id);wireRemind('u:'+id);wireProfile(d,u,()=>userInfo(d,id))}

async function groupInfo(d,id){let g=S.groups.get(id);if(!g)return;await Promise.all((g.members||[]).map(user));const adm=isAdminOf(g);
 const ms=(g.members||[]).slice().sort((a,b)=>(g.admins||[]).includes(b)-(g.admins||[]).includes(a)||uname(USERS.get(a)).localeCompare(uname(USERS.get(b))));
 d.innerHTML=drawerHead(t('Group info'))+'<div class="pane"><div class="wrap" style="padding-top:0"><div class="profile-top">'+(adm?'<label class="avpick">'+gav(g,'xxl')+'<span class="cam">'+I('camera')+'</span><input type="file" accept="image/*" id="gimg" hidden></label>':gav(g,'xxl'))+
  '<h2>'+esc(g.name)+'</h2><div class="u">'+t('Group')+' · '+t('{n} members',{n:ms.length})+'</div>'+(adm?'<button class="btn sm ghost" type="button" id="gren" style="margin-top:8px">'+I('edit','s')+t('Rename')+'</button>':'')+'</div>'+
  '<div class="actions"><button class="act" type="button" data-gc="0">'+I('phone')+t('Voice')+'</button><button class="act" type="button" data-gc="1">'+I('video')+t('Video')+'</button></div>'+
  '<div class="group">'+muteItem('g:'+id)+remindItem('g:'+id)+'<button class="item" type="button" id="ginv">'+I('link')+'<span class="t"><b>'+t('Invite link')+'</b><small>'+t('Anyone with the link can join this group')+'</small></span>'+I('chev','chev')+'</button></div>'+
  '<div class="group"><div class="gt">'+t('{n} members',{n:ms.length})+'</div>'+(adm&&ms.length<GMAX?'<button class="item" type="button" id="gadd"><span class="av sm" style="background:var(--accent)">'+I('userplus')+'</span><span class="t"><b>'+t('Add members')+'</b></span></button>':'')+
  ms.map(mid=>{const u=USERS.get(mid),isA=(g.admins||[]).includes(mid);return'<button class="item" type="button" data-m="'+mid+'">'+av(u,'sm')+'<span class="t"><b>'+esc(mid===meId()?t('You'):uname(u))+'</b><small>'+esc(uhandle(u))+'</small></span>'+(isA?'<span class="tag">'+t('Admin')+'</span>':'')+'</button>'}).join('')+'</div>'+
  '<div class="group"><button class="item red" type="button" id="gleave">'+I('leave')+'<span class="t"><b>'+t('Leave group')+'</b></span></button></div></div></div>';
 closeDrawerBtn();wireMute('g:'+id);wireRemind('g:'+id);$('#ginv').onclick=()=>inviteSheet(g,adm);
 d.querySelectorAll('[data-gc]').forEach(b=>b.onclick=()=>Call.start({group:id},b.dataset.gc==='1'));
 const upd=async(body,msg)=>{try{const r=await Chat.updateGroup(id,body);S.groups.set(id,r);if(CUR&&CUR.key==='g:'+id){CUR.group=r;Conv.head()}fillChats();groupInfo(d,id);if(msg)toast(msg)}catch(e){toast(e.message)}};
 const gi=$('#gimg');if(gi)gi.onchange=async e=>{const f=e.target.files[0];if(!f)return;upd({pic:await shrink(f,512,true)})};
 const rn=$('#gren');if(rn)rn.onclick=()=>{const s=sheet('<h3>'+t('Rename group')+'</h3><input class="in" id="gn" maxlength="40" value="'+esc(g.name)+'" autofocus><div class="btns"><button class="btn" type="button" id="gs">'+t('Save')+'</button></div>');$('#gs').onclick=()=>{const v=$('#gn').value.trim();if(v){closeSheet();upd({name:v})}}};
 const ga=$('#gadd');if(ga)ga.onclick=()=>pickPeople(t('Add members'),(S.friends||[]).filter(f=>!(g.members||[]).includes(f.id)),GMAX-ms.length,async ids=>{if(ids.length)await upd({members:[...g.members,...ids]},t('Added'))});
 d.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{const mid=b.dataset.m;if(mid===meId())return;const u=USERS.get(mid),isA=(g.admins||[]).includes(mid);
  menu([{icon:'user',label:t('View profile'),run:()=>go('#/p/'+mid)},isFriend(mid)&&{icon:'chat',label:t('Message'),run:()=>go('#/u/'+mid)},
   adm&&!isA&&{icon:'crown',label:t('Make admin'),run:()=>upd({admins:[...g.admins,mid]})},adm&&isA&&{icon:'crown',label:t('Remove as admin'),run:()=>upd({admins:g.admins.filter(x=>x!==mid)})},
   adm&&{icon:'userx',label:t('Remove from group'),red:1,run:async()=>{if(await confirmBox(t('Remove {n} from the group?',{n:uname(u)}),'',t('Remove'),{danger:1}))upd({members:g.members.filter(x=>x!==mid),admins:(g.admins||[]).filter(x=>x!==mid)})}}],esc(uname(u)))});
 $('#gleave').onclick=async()=>{if(!await confirmBox(t('Leave {n}?',{n:g.name}),t('You won’t get messages from this group any more.'),t('Leave'),{danger:1}))return;
  try{await Chat.updateGroup(id,{members:g.members.filter(x=>x!==meId()),admins:(g.admins||[]).filter(x=>x!==meId())});S.groups.delete(id);S.convs.delete('g:'+id);go('#/chats');fillChats()}catch(e){toast(e.message)}}}
const isAdminOf=g=>!!(g&&(g.admins||[]).includes(meId()));

function pickPeople(title,people,max,done){const sel=new Set();
 const s=sheet('<h3>'+esc(title)+'</h3><label class="search" style="margin:4px 0 8px">'+I('search')+'<input type="search" id="pq" placeholder="'+t('Search')+'" autocomplete="off"></label><div class="pick" id="pl" style="max-height:50vh;overflow:auto;margin:0 -20px"></div><div class="btns"><button class="btn" type="button" id="pd">'+t('Done')+'</button></div>');
 const fill=()=>{const term=$('#pq').value.toLowerCase();$('#pl').innerHTML=people.filter(u=>!term||uname(u).toLowerCase().includes(term)||(u.username||'').includes(term)).map(u=>'<button class="row'+(sel.has(u.id)?' sel':'')+'" type="button" data-p="'+u.id+'">'+av(u,'sm')+'<span class="mid"><span class="nm">'+esc(uname(u))+'</span><span class="sub"><span>@'+esc(u.username||'')+'</span></span></span><span class="tick">'+I('check')+'</span></button>').join('')||'<div class="blank" style="padding:20px">'+t('No friends to add.')+'</div>';
  $$('#pl [data-p]').forEach(b=>b.onclick=()=>{const id=b.dataset.p;if(sel.has(id))sel.delete(id);else if(sel.size<max)sel.add(id);else toast(g4w(0));fill()})};
 $('#pq').oninput=fill;fill();$('#pd').onclick=()=>{closeSheet();done([...sel])}}

function newChat(el){el.innerHTML='<div class="shead"><button class="ibtn" type="button" data-go="#/chats" aria-label="'+t('Back')+'">'+I('back')+'</button><h1 style="font-size:19px">'+t('New chat')+'</h1></div><label class="search">'+I('search')+'<input type="search" id="nq" placeholder="'+t('Search friends')+'" autocomplete="off" autofocus></label><div class="sbody" id="nl"></div>';
 const fill=()=>{const term=$('#nq').value.toLowerCase();const fs=(S.friends||[]).filter(u=>!term||uname(u).toLowerCase().includes(term)||(u.username||'').includes(term)).sort((a,b)=>uname(a).localeCompare(uname(b)));
  $('#nl').innerHTML='<button class="row" type="button" data-go="#/newgroup"><span class="av" style="background:var(--accent)">'+I('users')+'</span><span class="mid"><span class="nm">'+t('New group')+'</span></span></button><button class="row" type="button" data-go="#/add"><span class="av" style="background:var(--accent)">'+I('userplus')+'</span><span class="mid"><span class="nm">'+t('Add friends')+'</span></span></button><div class="sec">'+t('Friends')+'</div>'+
   (P2Services.selfRow()+fs.map(u=>'<button class="row" type="button" data-go="#/u/'+u.id+'">'+sav(u)+'<span class="mid"><span class="nm">'+esc(uname(u))+'</span><span class="sub"><span>@'+esc(u.username||'')+'</span></span></span></button>').join('')||'<div class="blank" style="padding:20px">'+t('No friends yet.')+'</div>')};
 $('#nq').oninput=fill;fill();setTimeout(()=>$('#nq')&&$('#nq').focus(),50)}

function newGroup(el){const sel=new Set();let img=null;
 el.innerHTML='<div class="shead"><button class="ibtn" type="button" data-go="#/chats" aria-label="'+t('Back')+'">'+I('back')+'</button><h1 style="font-size:19px">'+t('New group')+'</h1></div>'+
  '<div style="display:flex;gap:12px;align-items:center;padding:4px 14px 12px"><label class="avpick" id="gp"><span class="av" style="background:var(--raise);color:var(--muted)">'+I('camera')+'</span><input type="file" accept="image/*" id="gi" hidden></label><input class="in" id="gname" maxlength="40" placeholder="'+t('Group name')+'"></div>'+
  '<p class="hint" style="margin:0 16px 8px">'+esc(g4w(0))+'</p><div class="pickbar" id="pb"></div><label class="search">'+I('search')+'<input type="search" id="gq" placeholder="'+t('Search friends')+'" autocomplete="off"></label><div class="sbody pick" id="gl"></div>'+
  '<div style="padding:10px 14px calc(14px + env(safe-area-inset-bottom));border-top:1px solid var(--line)"><button class="btn wide" type="button" id="gmk" disabled>'+t('Create group')+'</button></div>';
 const fill=()=>{const term=$('#gq').value.toLowerCase();const fs=(S.friends||[]).filter(u=>!term||uname(u).toLowerCase().includes(term)||(u.username||'').includes(term)).sort((a,b)=>uname(a).localeCompare(uname(b)));
  $('#gl').innerHTML=fs.map(u=>'<button class="row'+(sel.has(u.id)?' sel':'')+'" type="button" data-p="'+u.id+'">'+av(u,'sm')+'<span class="mid"><span class="nm">'+esc(uname(u))+'</span><span class="sub"><span>@'+esc(u.username||'')+'</span></span></span><span class="tick">'+I('check')+'</span></button>').join('')||'<div class="blank" style="padding:20px">'+t('Add friends first, then make a group with them.')+'</div>';
  $('#pb').innerHTML=[...sel].map(id=>'<span class="pchip">'+av(USERS.get(id),'xs')+esc(uname(USERS.get(id)).split(' ')[0])+'</span>').join('');
  $('#gmk').disabled=!sel.size||!$('#gname').value.trim();
  $$('#gl [data-p]').forEach(b=>b.onclick=()=>{const id=b.dataset.p;if(sel.has(id))sel.delete(id);else if(sel.size<GMAX-1)sel.add(id);else toast(g4w(0));fill()})};
 $('#gq').oninput=fill;$('#gname').oninput=fill;fill();
 $('#gi').onchange=async e=>{const f=e.target.files[0];if(!f)return;img=await shrink(f,512,true);$('#gp .av').outerHTML='<span class="av"><img src="'+URL.createObjectURL(img)+'" alt=""></span>'};
 $('#gmk').onclick=()=>busy($('#gmk'),async()=>{if(!me().verified)return toast(t('Confirm your email first.'));try{const g=await Chat.createGroup($('#gname').value.trim(),[...sel],img);S.groups.set(g.id,g);S.convs.set('g:'+g.id,{key:'g:'+g.id,kind:'g',id:g.id,at:g.created,unread:0});go('#/g/'+g.id)}catch(e){toast(e.message)}})}

/* ---------- call history ---------- */
async function callList(el){el.innerHTML='<div class="shead"><h1>'+t('Calls')+'</h1><button class="pbtn" type="button" id="ncall" title="'+t('New call')+'" aria-label="'+t('New call')+'">'+I('plus')+'<span>'+t('New call')+'</span></button></div><div class="sbody" id="calll">'+(S.calls?'':skeleton())+'</div>';fitHead(el);
 $('#ncall').onclick=()=>{const fs=(S.friends||[]).slice().sort((a,b)=>uname(a).localeCompare(uname(b)));
  const s=sheet('<h3>'+t('New call')+'</h3><div style="max-height:60vh;overflow:auto;margin:0 -20px">'+(fs.map(u=>'<div class="row">'+av(u,'sm')+'<span class="mid"><span class="nm">'+esc(uname(u))+'</span></span><span class="end"><button class="ibtn acc" type="button" data-v="0" data-u="'+u.id+'" aria-label="'+t('Voice call')+'">'+I('phone')+'</button><button class="ibtn acc" type="button" data-v="1" data-u="'+u.id+'" aria-label="'+t('Video call')+'">'+I('video')+'</button></span></div>').join('')||'<div class="blank">'+t('No friends yet.')+'</div>')+'</div>');
  s.querySelectorAll('[data-u]').forEach(b=>b.onclick=()=>{closeSheet();Call.start({to:b.dataset.u},b.dataset.v==='1')})};
 if(!S.calls||!S.callsUsers||Date.now()-(S.callsAt||0)>3e3){try{if(!S.calls||Date.now()-(S.callsAt||0)>3e3){const r=await CallAPI.history();S.calls=r.items||[];S.callsAt=Date.now()}S.callsUsers=1;await Promise.all(S.calls.map(c=>user(c.from)));await Promise.all(S.calls.map(c=>!c.group?user((c.members||[]).find(x=>x!==meId())):0));
  for(const c of S.calls)if(c.group&&!S.groups.has(c.group))try{S.groups.set(c.group,await Chat.group(c.group))}catch(e){}S.callsErr=''}catch(e){S.calls=S.calls||[];S.callsErr=e.message||String(e);S.callsAt=0;console.warn('calls',e)}}
 S.missed=0;LS.set('p2m-callseen',new Date().toISOString());badges();
 if(ROUTE.tab!=='calls')return;const box=$('#calll');if(!box)return;
 box.innerHTML=S.calls.length?S.calls.map(c=>{const out=c.from===meId(),missed=!out&&!c.answered,g=c.group&&S.groups.get(c.group),other=g?null:USERS.get(out?(c.members||[]).find(x=>x!==meId()):c.from);
  const ic=missed?I('phonex','s'):out?I('phoneout','s'):I('phonein','s');const lab=(missed?t('Missed'):out?t('Outgoing'):t('Incoming'))+' · '+(c.video?t('Video'):t('Voice'));
  return'<div class="row">'+(g?gav(g):av(other))+'<span class="mid"><span class="top"><span class="nm"'+(missed?' style="color:var(--danger)"':'')+'>'+esc(g?g.name:uname(other))+'</span><span class="tm">'+shortWhen(c.created)+'</span></span><span class="sub"'+(missed?' style="color:var(--danger)"':'')+'>'+ic+'<span>'+lab+'</span></span></span><span class="end"><button class="ibtn acc" type="button" data-cb="'+c.id+'" aria-label="'+t('Call back')+'">'+I(c.video?'video':'phone')+'</button></span></div>'}).join(''):
  (S.callsErr?'<div class="blank">'+I('info')+'<b>'+t('Couldn’t load your calls')+'</b>'+esc(S.callsErr)+'<div style="margin-top:14px"><button class="btn sm" type="button" id="crl">'+I('refresh','s')+t('Try again')+'</button></div></div>':'<div class="blank">'+I('phone')+'<b>'+t('No calls yet')+'</b>'+t('Start a call from a chat or with the button above.')+'</div>');const crl=$('#crl');if(crl)crl.onclick=()=>{S.callsAt=0;callList(el)};
 box.querySelectorAll('[data-cb]').forEach(b=>b.onclick=()=>{const c=S.calls.find(x=>x.id===b.dataset.cb);if(!c)return;if(c.group)Call.start({group:c.group},c.video);else Call.start({to:c.from===meId()?(c.members||[]).find(x=>x!==meId()):c.from},c.video)})}
