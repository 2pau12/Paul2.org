/* ================= round 3: ticks, official Paul2 chat, link previews, stories, admin ================= */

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

/* ---------- the official Paul2 chat (announcements to everyone) ---------- */
const OFFKEY='o:paul2';
const Official={
 list:(before)=>list('announcements',{sort:'-created',perPage:60,filter:before?'created<'+q(before):''}),
 msg:a=>({id:a.id,collectionId:a.collectionId||'announcements',collectionName:'announcements',from:'paul2',to:'',group:'',plain:a.text||'',re:null,created:a.created,image:a.image||'',video:a.video||'',poster:a.poster||'',_o:1}),
 // text alone goes as JSON; a photo or video (+ a poster frame for videos) as a form
 send:(text,file)=>{if(!file)return req('/api/p2/broadcast',{body:{text}});const fd=new FormData();fd.append('text',text||'');fd.append(file.kind,file.blob,file.name);if(file.poster)fd.append('poster',file.poster,'poster.jpg');return req('/api/p2/broadcast',{body:fd})},
 del:id=>kill('announcements',id)};
const officialAv=cls=>'<span class="av off '+(cls||'')+'">'+logo()+'</span>';
const VB='<span class="vb" title="Paul2" aria-label="'+'Paul2'+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.6l2.6 1.9 3.2-.1 1 3 2.6 1.9-1 3.1 1 3.1-2.6 1.9-1 3-3.2-.1L12 22.4l-2.6-1.9-3.2.1-1-3-2.6-1.9 1-3.1-1-3.1 2.6-1.9 1-3 3.2.1z"/><path d="m8 12.3 2.7 2.7L16.2 9.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
// moderators (reviewer) get a yellow check so they stand apart from Paul2's blue one
const VBY=VB.replace('class="vb" title="Paul2" aria-label="Paul2"','class="vb mod" title="Moderator" aria-label="Moderator"');
const vb=u=>(u&&u.mod?VB:u&&u.reviewer?VBY:'')+(u&&u.ambassador?AMB():'');
function officialInfo(){sheet('<div style="display:flex;flex-direction:column;align-items:center;text-align:center">'+officialAv('xl')+'<h3 style="margin:12px 0 4px;display:flex;gap:6px;justify-content:center;align-items:center">Paul2'+VB+'</h3><p class="hint" style="margin:0 0 14px">'+t('Official announcements')+'</p></div>'+
 '<p>'+t('This is the official Paul2 account. Only the Paul2 team can post here, and these messages go to everyone. The blue check means it’s really us.')+'</p>'+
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

/* ---------- stories ---------- */
const ST={list:[],loaded:false,seen:LS.get('p2m-sseen')||{},views:new Map(),mine:new Map()};
const Story={
 async load(){try{const r=await all('stories',{sort:'created',filter:'created>='+q(pbDate(Date.now()-864e5))});await Promise.all(r.map(x=>SealS.open(x)));ST.list=r;all('story_views',{filter:'viewer='+q(meId())+'&&created>='+q(pbDate(Date.now()-864e5))}).then(vs=>{for(const v of vs)ST.mine.set(v.story,v)}).catch(()=>{});await Promise.all([...new Set(r.map(s=>s.user))].map(user))}catch(e){if(!ST.loaded)ST.list=[]}ST.loaded=true;
  const now=Date.now(),keep={};for(const [k,v] of Object.entries(ST.seen))if(now-v<2*864e5)keep[k]=v;ST.seen=keep;LS.set('p2m-sseen',keep)},
 byUser(){const m=new Map();for(const s of ST.list){if(Date.now()-dt(s.created)>864e5)continue;if(!m.has(s.user))m.set(s.user,[]);m.get(s.user).push(s)}return m},
 seen:s=>s.user===meId()||!!ST.seen[s.id],
 markSeen(s){if(s.user===meId())return;if(!ST.seen[s.id]){ST.seen[s.id]=Date.now();LS.set('p2m-sseen',ST.seen)}if(!ST.mine.has(s.id)){const p=make('story_views',{story:s.id,viewer:meId()}).then(v=>{if(v&&v.id)ST.mine.set(s.id,v);return v}).catch(()=>null);ST.mine.set(s.id,{p})}},
 liked:s=>{const v=ST.mine.get(s.id);return!!(v&&v.liked)},
 async like(s,on){let v=ST.mine.get(s.id);if(v&&v.p)v=await v.p;if(!v||!v.id)v=await make('story_views',{story:s.id,viewer:meId(),liked:on});else v=await edit('story_views',v.id,{liked:on});ST.mine.set(s.id,v);return v},
 active:uid=>ST.list.some(s=>s.user===uid&&Date.now()-dt(s.created)<864e5),
 unseen:uid=>ST.list.some(s=>s.user===uid&&Date.now()-dt(s.created)<864e5&&!Story.seen(s)),
 views:id=>all('story_views',{filter:'story='+q(id),sort:'-created'}),
 del:id=>kill('stories',id)};
const SBG=['#2b5cff','#7c3aed','#db2777','#ea580c','#16a34a','#0f766e','#111827'];
function storyRow(){if(S.filter!=='all'||S.term.trim())return'';const by=Story.byUser();const mine=by.get(meId())||[];
 const others=[...by.entries()].filter(([u])=>u!==meId()&&!S.blocks.has(u)).map(([u,ss])=>({u,ss,unseen:ss.some(s=>!Story.seen(s))})).sort((a,b)=>b.unseen-a.unseen||b.ss[b.ss.length-1].created.localeCompare(a.ss[a.ss.length-1].created));
 return'<div class="stories" role="list" aria-label="'+t('Stories')+'"><button class="st me" type="button" role="listitem" data-st="'+meId()+'"><span class="ring'+(mine.length?' seen':' none')+'">'+av(me(),'lg')+'<span class="plus">'+I('plus')+'</span></span><span class="nm">'+t('Your story')+'</span></button>'+
  others.map(o=>{const u=USERS.get(o.u);return'<button class="st" type="button" role="listitem" data-st="'+o.u+'"><span class="ring'+(o.unseen?'':' seen')+'">'+av(u,'lg')+'</span><span class="nm">'+esc((uname(u)||'').split(' ')[0])+'</span></button>'}).join('')+'</div>'}
function wireStories(root){root.querySelectorAll('[data-st]').forEach(b=>b.onclick=e=>{const id=b.dataset.st;const by=Story.byUser();
 if(id===meId()){const mine=by.get(id)||[];if(!mine.length||e.target.closest('.plus'))return storyNew();return menu([{icon:'eye',label:t('View your story'),run:()=>storyView(id)},{icon:'plus',label:t('Add to your story'),run:storyNew}],t('Your story'))}
 storyView(id)})}
function storyNew(){const s=sheet('<h3>'+t('Add to your story')+'</h3><p class="hint" style="margin-top:-4px">'+t('Your friends can see it for 24 hours.')+'</p>'+
 '<div class="menu"><button type="button" id="sn1">'+I('image')+'<span>'+t('Photo or video')+'</span></button><button type="button" id="sn2">'+I('text')+'<span>'+t('Text')+'</span></button></div><input type="file" id="snf" accept="image/*,video/*" hidden>');
 $('#sn1').onclick=()=>$('#snf').click();$('#sn2').onclick=storyText;$('#snf').onchange=e=>{const f=e.target.files[0];if(f)storyMedia(f)}}
function storyMedia(f){const isV=/^video\//.test(f.type);if(isV&&f.size>60*1024*1024)return toast(t('That video is too big (max 60 MB).'));if(!isV&&f.size>25*1024*1024)return toast(t('That picture is too big.'));
 const url=URL.createObjectURL(f);sheet('<h3>'+t('Add to your story')+'</h3><div class="spv">'+(isV?'<video src="'+url+'" controls playsinline></video>':'<img src="'+url+'" alt="">')+'</div>'+
  '<input class="in" id="scap" placeholder="'+t('Add a caption')+'" maxlength="700"><p class="hint" id="shint"></p><div class="btns"><button class="btn" type="button" id="sgo">'+I('send','s')+t('Share to your story')+'</button></div>');
 const hint=()=>{const h=$('#shint');if(h)h.innerHTML=(Media._ok===false?t('Your friends can see it for 24 hours. Photos and videos are checked for safety and are not end-to-end encrypted.'):t('Your friends can see it for 24 hours.')+' '+mediaHint())+(isV?' '+t('Videos can be up to 30 seconds.'):'')};hint();
 Media.ok().then(ok=>{hint();if(ok)Safe.load().catch(()=>{})});
 $('#sgo').onclick=()=>busy($('#sgo'),async()=>{try{const fd=new FormData();fd.append('user',meId());const cap=$('#scap').value.trim();
  const blob=isV||f.type==='image/gif'?f:await shrink(f,1600),kind=isV?'video':'image';
  if(await Media.ok()){await Safe.check(blob,kind);const sl=await Media.seal(blob,kind,isV?'video':'photo');fd.append('sealed',await E2E.sealG(JSON.stringify({v:1,t:cap,f:sl.meta}),await SealS.pubs()));fd.append('enc',sl.blob,'file.bin')}
  else{if(cap)fd.append('text',cap);if(isV)fd.append('video',f,f.name||'video.mp4');else fd.append('image',blob,f.type==='image/gif'?'story.gif':'story.jpg')}
  await make('stories',fd);closeSheet();URL.revokeObjectURL(url);toast(t('Added to your story'));stat('story','Story posted',1);await Story.load();fillChats()}catch(e){toast(e.message)}})}
function storyText(){let bg=SBG[0];const s=sheet('<h3>'+t('Text story')+'</h3><div class="stxt" id="stb" style="background:'+bg+'"><textarea id="stt" maxlength="700" placeholder="'+t('Type something')+'" autofocus></textarea></div>'+
 '<div class="sbg">'+SBG.map((c,i)=>'<button type="button" data-c="'+c+'" style="background:'+c+'"'+(i?'':' class="on"')+' aria-label="'+c+'"></button>').join('')+'</div>'+
 '<p class="hint">'+t('Your friends can see it for 24 hours.')+'</p><div class="btns"><button class="btn" type="button" id="sgo">'+I('send','s')+t('Share to your story')+'</button></div>');
 s.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{bg=b.dataset.c;$('#stb').style.background=bg;s.querySelectorAll('[data-c]').forEach(x=>x.classList.toggle('on',x===b))});
 $('#sgo').onclick=()=>busy($('#sgo'),async()=>{const tx=$('#stt').value.trim();if(!tx)return toast(t('Type something first.'));try{await make('stories',await Media.ok()?{user:meId(),bg,sealed:await E2E.sealG(JSON.stringify({v:1,t:tx,bg}),await SealS.pubs())}:{user:meId(),text:tx,bg});closeSheet();toast(t('Added to your story'));stat('story','Story posted',1);await Story.load();fillChats()}catch(e){toast(e.message)}})}

// full-screen viewer: tap right = next, tap left = back, hold = pause
async function storyView(uid){const by=Story.byUser();const order=[uid,...[...by.keys()].filter(u=>u!==uid&&u!==meId()&&!S.blocks.has(u)&&by.get(u).some(s=>!Story.seen(s)))];
 let ui=0,si=0,timer=0,t0=0,left=0,paused=false;const tok=await fileToken();
 const el=document.createElement('div');el.id='story';el.className='story';document.body.appendChild(el);document.documentElement.classList.add('storyon');const tc=$('meta[name=theme-color]');if(tc)tc.content='#000000';
 const close=()=>{clearTimeout(timer);el.remove();document.documentElement.classList.remove('storyon');barColor();document.removeEventListener('keydown',key);fillChats()};
 const key=e=>{if(e.key==='Escape')close();else if(e.key==='ArrowRight')next();else if(e.key==='ArrowLeft')prev()};document.addEventListener('keydown',key);
 const cur=()=>(by.get(order[ui])||[])[si];
 const show=()=>{clearTimeout(timer);const ss=by.get(order[ui])||[];if(!ss.length)return close();if(si===0&&order[ui]!==meId()){const f=ss.findIndex(s=>!Story.seen(s));if(f>0&&!el.dataset.moved)si=f}
  const s=ss[si],u=USERS.get(s.user),mine=s.user===meId();Story.markSeen(s);
  let media='';if(s.f)media=Media.html(s.f,'smedia');else if(s.video)media='<video src="'+esc(fileUrl(s,s.video,'',tok))+'" playsinline autoplay'+(s.poster?' poster="'+esc(fileUrl(s,s.poster,'',tok))+'"':'')+'></video>';
  else if(s.image)media='<img src="'+esc(fileUrl(s,s.image,/\.gif$/i.test(s.image)?'':'1080x0',tok))+'" alt="">';
  const textOnly=!s.image&&!s.video&&!s.f,cap=s.plain==null?'🔒 '+t('This story can’t be read on this device.'):s.plain;
  el.innerHTML='<div class="sframe" style="'+(textOnly?'background:'+esc(s.bg||SBG[0]):'')+'"><div class="sbars">'+ss.map((x,i)=>'<i><b style="width:'+(i<si?100:0)+'%"></b></i>').join('')+'</div>'+
   '<div class="shd">'+av(u,'sm')+'<span><b>'+(mine?t('Your story'):esc(uname(u)))+vb(u)+'</b><small>'+esc(ago(s.created))+'</small></span>'+(mine?'<button class="ibtn" type="button" id="sdel" aria-label="'+t('Delete')+'">'+I('trash')+'</button>':'')+'<button class="ibtn" type="button" id="sx" aria-label="'+t('Close')+'">'+I('x')+'</button></div>'+
   '<div class="sbody2">'+(textOnly?'<div class="stext">'+rich(cap)+'</div>':media)+'</div>'+(!textOnly&&cap?'<div class="scap">'+rich(cap)+'</div>':'')+
   '<div class="snav"><button type="button" class="sp" aria-label="'+t('Back')+'"></button><button type="button" class="sn" aria-label="'+t('Next')+'"></button></div>'+
   (mine?'<button class="sviews" type="button" id="svw">'+I('eye','s')+'<span id="svn">'+t('Seen by …')+'</span></button>':
    '<div class="sreply"><button class="slike'+(Story.liked(s)?' on':'')+'" type="button" id="slk" aria-label="'+t('Like')+'" aria-pressed="'+Story.liked(s)+'">'+I('heart')+'</button><input class="in" id="srp" placeholder="'+esc(t('Reply to {n}…',{n:(uname(u)||'').split(' ')[0]}))+'" maxlength="1000" enterkeyhint="send"><button class="send" type="button" id="srs" aria-label="'+t('Send')+'">'+I('send')+'</button></div>')+'</div>';
  $('#sx').onclick=close;el.querySelector('.sp').onclick=prev;el.querySelector('.sn').onclick=next;
  const hold=el.querySelector('.snav');hold.addEventListener('pointerdown',()=>pause(true));['pointerup','pointercancel','pointerleave'].forEach(k=>hold.addEventListener(k,()=>pause(false)));
  if(mine){$('#sdel').onclick=async()=>{pause(true);if(!await confirmBox(t('Delete this story?'),'',t('Delete'),{danger:1}))return pause(false);try{await Story.del(s.id);ST.list=ST.list.filter(x=>x.id!==s.id);by.get(order[ui]).splice(si,1);if(si>=by.get(order[ui]).length)si--;if(si<0)return close();show()}catch(e){toast(e.message)}};
   Story.views(s.id).then(vs=>{ST.views.set(s.id,vs);const n=$('#svn');if(n&&cur()===s)n.innerHTML='<span class="svt">'+esc(vs.length?t('Seen by {n}',{n:cnum(vs.length)}):t('No views yet'))+'</span>'+(vs.some(v=>v.liked)?'<span class="slc">'+I('heart','s')+cnum(vs.filter(v=>v.liked).length)+'</span>':'')}).catch(()=>{});
   $('#svw').onclick=async()=>{pause(true);const vs=ST.views.get(s.id)||[];await Promise.all(vs.map(v=>user(v.viewer)));
    vs.sort((a,b)=>(b.liked?1:0)-(a.liked?1:0));const sh=sheet('<h3>'+I('eye')+' '+(vs.length?t('Seen by {n}',{n:cnum(vs.length)}):t('No views yet'))+'</h3>'+vs.map(v=>{const x=USERS.get(v.viewer);return'<div class="row" style="padding:0">'+av(x,'sm')+'<span class="mid"><span class="nm">'+esc(uname(x))+'</span><span class="sub"><span>'+esc(ago(v.created))+'</span></span></span>'+(v.liked?'<span class="vlk" title="'+t('Like')+'">'+I('heart')+'</span>':'')+'</div>'}).join(''));
    sh.parentNode.addEventListener('click',e=>{if(e.target===sh.parentNode||e.target.closest('[data-close]'))pause(false)})}}
  else{const inp=$('#srp');inp.onfocus=()=>pause(true);inp.onblur=()=>{if(!inp.value)pause(false)};
   const send=async()=>{const tx=inp.value.trim();if(!tx)return;inp.value='';try{await Chat.send({to:s.user,text:tx,re:{id:'',st:s.id,su:s.user,n:t('Story')+' · '+uname(u),s:(s.plain||(isVid(s)?t('Video'):t('Photo'))).slice(0,120)}});toast(t('Reply sent'));loadConvs().then(()=>fillChats())}catch(e){toast(e.message)}inp.blur();pause(false)};
   $('#srs').onclick=send;const lk=$('#slk');lk.onclick=async()=>{const on=!lk.classList.contains('on');lk.classList.toggle('on',on);lk.setAttribute('aria-pressed',on);if(on){lk.classList.remove('pop');void lk.offsetWidth;lk.classList.add('pop')}try{await Story.like(s,on)}catch(e){lk.classList.toggle('on',!on);toast(e.message)}};inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();send()}}}
  const v=el.querySelector('video');paused=false;
  if(v){v.onloadedmetadata=()=>{left=Math.min(31,(v.duration||8))*1000;run()};v.onended=next;v.play().catch(()=>{v.muted=true;v.play().catch(()=>{})});left=0}
  else if(s.f){left=0;const vid=v=>{v.onloadedmetadata=()=>{if(cur()!==s)return;left=Math.min(31,(v.duration||8))*1000;run()};v.onended=()=>{if(cur()===s)next()}};
   Media.fill(el,()=>({rec:s,meta:s.f,mine}),{bare:1,autoplay:1,video:vid,loaded:()=>{if(cur()===s&&!left){left=6000;run()}}})}
  else{left=6000+(textOnly?Math.min(6000,(cap||'').length*40):0);run()}};
 const bar=()=>{const b=el.querySelectorAll('.sbars b')[si];return b};
 const run=()=>{if(paused||!left)return;t0=Date.now();const b=bar();if(b){b.style.transition='none';const done=parseFloat(b.dataset.done||0);b.style.width=done+'%';void b.offsetWidth;b.style.transition='width '+left+'ms linear';b.style.width='100%'}timer=setTimeout(next,left)};
 const pause=p=>{if(p===paused)return;paused=p;const v=el.querySelector('video');const b=bar();
  if(p){clearTimeout(timer);if(v)v.pause();if(b&&left){const used=Date.now()-t0;const w=b.getBoundingClientRect().width/b.parentNode.getBoundingClientRect().width*100;b.style.transition='none';b.style.width=w+'%';b.dataset.done=w;left=Math.max(200,left-used)}}
  else{if(v)v.play().catch(()=>{});run()}};
 const next=()=>{const ss=by.get(order[ui])||[];el.dataset.moved=1;if(si<ss.length-1){si++;show()}else if(ui<order.length-1){ui++;si=0;delete el.dataset.moved;show()}else close()};
 const prev=()=>{el.dataset.moved=1;if(si>0){si--;show()}else if(ui>0){ui--;si=0;show()}else show()};
 let sy=0;el.addEventListener('touchstart',e=>{sy=e.touches[0].clientY},{passive:true});el.addEventListener('touchend',e=>{if(e.changedTouches[0].clientY-sy>90)close()},{passive:true});
 show()}
function ago(s){const m=Math.round((Date.now()-dt(s))/60000);if(m<1)return t('Just now');if(m<60)return t('{n} min ago',{n:m});const h=Math.round(m/60);return h<24?t('{n} h ago',{n:h}):shortWhen(s)}

/* ---------- admin (moderators) ---------- */
async function sAdmin(w){if(!me().mod){w.innerHTML='';return go('#/settings')}
 w.innerHTML='<div class="group"><div class="gt">'+t('Message everyone')+'</div><div class="item">'+officialAv('sm')+'<span class="t"><b style="display:flex;gap:5px;align-items:center">Paul2'+VB+'</b><small>'+t('Send an announcement to every Paul2 user. It shows up in their chats from the official Paul2 account, with the blue check.')+'</small></span></div>'+
  '<div style="padding:4px 16px 16px"><button class="btn wide" type="button" data-go="#/o/paul2">'+I('send','s')+t('Write to everyone')+'</button></div></div><div id="admfb"></div>'+
  '<div class="group"><div class="gt">'+t('Reported accounts')+'</div><div style="padding:4px 16px 12px">'+seg('rst',[['open',t('Open')],['done',t('Handled')]],'open')+'</div><div id="replist"><div class="item"><span class="t"><small>'+t('Loading…')+'</small></span></div></div></div><div id="admgif"></div>';
 wireSeg('rst',v=>adminReports(v));adminReports('open');adminFeedback($('#admfb'));adminGifKey($('#admgif'))}
// moderators (users.reviewer): reports only, no broadcast, feedback or keys
async function sReports(w){if(!me().reviewer&&!me().mod){w.innerHTML='';return go('#/settings')}
 w.innerHTML='<div class="group"><div class="item"><span class="av sm sico">'+I('shield')+'</span><span class="t"><b style="display:flex;gap:5px;align-items:center">'+t('You’re a moderator')+VBY+'</b><small>'+t('Check what people report. Mark it handled when it’s fine, or ban an account that breaks the rules.')+'</small></span></div></div>'+
  '<div class="group"><div class="gt">'+t('Reported accounts')+'</div><div style="padding:4px 16px 12px">'+seg('rst',[['open',t('Open')],['done',t('Handled')]],'open')+'</div><div id="replist"><div class="item"><span class="t"><small>'+t('Loading…')+'</small></span></div></div></div>';
 wireSeg('rst',v=>adminReports(v));adminReports('open')}
async function adminReports(status){const box=$('#replist');if(!box)return;let rs=[];
 try{rs=await all('reports',{filter:'status='+q(status),sort:'-created',expand:'reporter,target'})}catch(e){box.innerHTML='<div class="item"><span class="t"><small>'+esc(e.message)+'</small></span></div>';return}
 if(!$('#replist'))return;
 if(!rs.length){box.innerHTML='<div class="blank" style="padding:28px 16px">'+I('shield')+'<b>'+(status==='open'?t('No open reports'):t('Nothing here yet'))+'</b>'+(status==='open'?t('When someone reports an account or a message, it shows up here.'):'')+'</div>';return}
 const by=new Map();for(const r of rs){const k=r.target||'?';if(!by.has(k))by.set(k,[]);by.get(k).push(r)}
 const RS=Object.fromEntries(REASONS());const tok=rs.some(r=>r.media)?await fileToken():'';
 box.innerHTML=[...by.entries()].map(([tid,list])=>{const tu=(list[0].expand||{}).target||USERS.get(tid);if(tu&&tu.id)USERS.set(tu.id,Object.assign(USERS.get(tu.id)||{},tu));
  return'<div class="rep"><div class="rephd">'+av(tu,'sm')+'<span class="t"><b>'+(tu?esc(uname(tu)):t('Unknown account'))+vb(tu)+'</b><small>'+(tu&&tu.username?'@'+esc(tu.username)+' · ':'')+t('{n} reports',{n:list.length})+(tu&&tu.banned?' · <span class="tag red">'+t('Banned')+'</span>':'')+'</small></span></div>'+
   list.map(r=>{const rp=(r.expand||{}).reporter;return'<div class="repit"><div class="rr"><span class="tag">'+esc(RS[r.reason]||r.reason)+'</span><small>'+esc(shortWhen(r.created))+' · '+t('by {n}',{n:rp?'@'+esc(rp.username||''):'?'})+'</small></div>'+(r.note?'<p>'+esc(r.note)+'</p>':'')+(r.snapshot?'<pre>'+esc(r.snapshot)+'</pre>':'')+(r.media?(/\.(mp4|mov|webm|m4v|3gp)$/i.test(r.media)?'<video class="repmedia" controls playsinline preload="metadata" src="'+esc(fileUrl(r,r.media,'',tok))+'"></video>':'<img class="repmedia" src="'+esc(fileUrl(r,r.media,'',tok))+'" alt="" loading="lazy">'):'')+'</div>'}).join('')+
   '<div class="repact">'+(tid!=='?'?'<button class="btn sm ghost" type="button" data-go="#/p/'+esc(tid)+'">'+t('Profile')+'</button>':'')+
   (status==='open'?'<button class="btn sm ghost" type="button" data-done="'+esc(list.map(r=>r.id).join(','))+'">'+I('check','s')+t('Mark handled')+'</button>':'')+
   (tid!=='?'&&!(tu&&(tu.mod||tu.reviewer))?(tu&&tu.banned?'<button class="btn sm ghost" type="button" data-ban="'+esc(tid)+'" data-v="0">'+t('Unban')+'</button>':'<button class="btn sm danger" type="button" data-ban="'+esc(tid)+'" data-v="1">'+I('block','s')+t('Ban account')+'</button>'):'')+'</div></div>'}).join('');
 box.querySelectorAll('[data-done]').forEach(b=>b.onclick=()=>busy(b,async()=>{try{for(const id of b.dataset.done.split(','))await edit('reports',id,{status:'done'});toast(t('Marked as handled'));adminReports(status)}catch(e){toast(e.message)}}));
 box.querySelectorAll('[data-ban]').forEach(b=>b.onclick=async()=>{const ban=b.dataset.v==='1';let reason='';
  if(ban){const s=sheet('<h3>'+t('Ban this account?')+'</h3><p>'+t('They can’t log in or send messages any more. They get a notice with your reason.')+'</p><input class="in" id="brs" maxlength="300" placeholder="'+t('Reason (they will see this)')+'" autofocus><div class="btns"><button class="btn ghost" type="button" data-close>'+t('Cancel')+'</button><button class="btn danger" type="button" id="bgo">'+t('Ban account')+'</button></div>',{x:false});
   $('#bgo').onclick=()=>busy($('#bgo'),async()=>{try{await req('/api/p2/mod/ban',{body:{user:b.dataset.ban,banned:true,reason:$('#brs').value.trim()}});closeSheet();toast(t('Account banned'));adminReports(status)}catch(e){toast(e.message)}});return}
  busy(b,async()=>{try{await req('/api/p2/mod/ban',{body:{user:b.dataset.ban,banned:false}});toast(t('Account unbanned'));adminReports(status)}catch(e){toast(e.message)}})})}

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
 const sh=$('#invs');if(sh)sh.onclick=()=>navigator.share({title:g.name,text:t('Join {n} on Paul2',{n:g.name}),url}).catch(()=>{});
 const rr=$('#invr');if(rr)rr.onclick=async()=>{if(!await confirmBox(t('Make a new link?'),t('The old link stops working. People already in the group stay.'),t('Make a new link')))return;inviteSheet(g,adm,true)};stat('group-invite','Invite link opened',1)}
async function joinPage(el,tok){const G=ROUTE.sub&&/^[A-Za-z0-9_-]{20,60}$/.test(ROUTE.sub)?ROUTE.sub:'';el.innerHTML='<header class="chead"><button class="ibtn back" type="button" data-go="#/chats" aria-label="'+t('Back')+'">'+I('back')+'</button><span class="who"><b style="font-size:17px">'+t('Join group')+'</b></span></header><div class="empty"><div class="card" id="jc"><p>'+t('Loading…')+'</p></div></div>';
 let p;try{p=await req('/api/p2/group/peek?t='+encodeURIComponent(tok))}catch(e){const c=$('#jc');if(c)c.innerHTML=I('link')+'<h2>'+t('Link not working')+'</h2><p>'+esc(e.message)+'</p><button class="btn" type="button" data-go="#/chats">'+t('Go to chats')+'</button>';return}
 if(p.meta){let o=null;if(G)try{o=await Grp.unlock(Grp.unb64u(G),p.meta)}catch(e){}p.name=o&&o.n?o.n:t('Group')}
 const c=$('#jc');if(!c)return;
 c.innerHTML='<span class="av xl" style="background:'+hue(p.id)+';margin:0 auto 12px">'+I('users')+'</span><h2>'+esc(p.name)+'</h2><p>'+t('Group')+' · '+t('{n} members',{n:p.members})+'</p>'+
  (p.member?'<button class="btn wide" type="button" data-go="#/g/'+esc(p.id)+'">'+t('Open chat')+'</button>':p.full?'<p class="hint">'+t('This group is full (20 people).')+'</p>':'<button class="btn wide" type="button" id="jgo">'+t('Join group')+'</button><p class="hint" style="margin-top:10px">'+t('Everyone in the group will see your name and username.')+'</p>');
 const j=$('#jgo');if(j)j.onclick=()=>busy(j,async()=>{try{const r=await req('/api/p2/group/join',{body:{t:tok}});if(G)Grp.linkKey(r.id,G);const g=await Chat.group(r.id);S.groups.set(g.id,g);if(!S.convs.has('g:'+g.id))S.convs.set('g:'+g.id,{key:'g:'+g.id,kind:'g',id:g.id,at:g.created,unread:0});stat('group-join','Joined via link',1);toast(t('You joined {n}',{n:g.name}));go('#/g/'+g.id)}catch(e){toast(e.message)}})}

// gifPick() (GIF search + these stickers) lives in gifs.js

/* pull down to refresh (touch, side lists) */
function ptrInit(){if(window.__ptr)return;window.__ptr=1;let sb=null,y0=0,d=0,on=false,run=false,bx=0,bt=0;const TH=64;
 const ind=()=>{let e=$('#ptr');if(!e){e=document.createElement('div');e.id='ptr';e.setAttribute('aria-hidden','true');e.innerHTML='<i></i>';document.body.appendChild(e)}return e};
 const place=(el,y)=>{el.style.left=bx+'px';el.style.top=(bt+y/2-20)+'px'};
 const reset=()=>{const el=$('#ptr');if(sb){sb.style.transition='transform .25s';sb.style.transform=''}if(el){el.classList.remove('show','spin','ready');el.style.opacity=0}const s0=sb;setTimeout(()=>{if(s0)s0.style.transition=''},260);sb=null;on=false;d=0};
 document.addEventListener('touchstart',e=>{if(run||e.touches.length>1)return;const s=e.target.closest&&e.target.closest('.side .sbody');if(!s||s.scrollTop>0||document.body.classList.contains('open')||$('#scrim'))return;sb=s;y0=e.touches[0].clientY;d=0;on=false;const r=s.getBoundingClientRect();bx=r.left+r.width/2;bt=r.top},{passive:true});
 document.addEventListener('touchmove',e=>{if(!sb||run)return;const dy=e.touches[0].clientY-y0;if(!on&&(dy<=4||sb.scrollTop>0)){if(dy<0)sb=null;return}
  on=true;if(e.cancelable)e.preventDefault();d=Math.max(0,Math.min(120,dy*.5));sb.style.transition='';sb.style.transform='translateY('+d+'px)';const el=ind();el.classList.add('show');el.classList.toggle('ready',d>=TH);el.style.opacity=Math.min(1,d/TH);el.querySelector('i').style.transform='rotate('+(d*5)+'deg)';place(el,d)},{passive:false});
 const end=async()=>{if(!sb||run)return;if(!on||d<TH)return reset();run=true;const el=ind();sb.style.transition='transform .2s';sb.style.transform='translateY(56px)';place(el,56);el.classList.add('spin');el.style.opacity=1;
  try{await Promise.all([loadAll(),new Promise(r=>setTimeout(r,600))]);drawSide();stat('pull-refresh','Pull to refresh',1)}catch(x){}const s1=$('.side .sbody');if(s1)sb=s1;reset();run=false};
 document.addEventListener('touchend',end);document.addEventListener('touchcancel',()=>{if(!run)reset()})}

/* blue story ring around profile pictures */
function sav(u,cls){const a=av(u,cls);if(!u||!ST.list.length||!Story.active(u.id)||S.blocks.has(u.id))return a;return'<span class="sring'+(Story.unseen(u.id)?'':' seen')+'" data-st="'+u.id+'" role="button" aria-label="'+t('Stories')+'">'+a+'</span>'}
document.addEventListener('click',e=>{const r=e.target.closest&&e.target.closest('.sring[data-st],.quote[data-st]');if(!r||r.closest('.stories'))return;e.preventDefault();e.stopPropagation();const uid=r.dataset.st;
 if(r.classList.contains('quote')&&!ST.list.some(x=>x.id===r.dataset.sid&&Date.now()-dt(x.created)<864e5))return toast(t('This story has expired.'));
 if(!Story.active(uid))return toast(t('This story has expired.'));storyView(uid)},true);

/* 1234 -> 1.2K, 25000 -> 25K, in the user's language */
function cnum(n){try{return new Intl.NumberFormat(LANG||undefined,{notation:'compact',maximumFractionDigits:1}).format(n)}catch(e){return n>=1e6?(Math.floor(n/1e5)/10)+'M':n>=1e3?(Math.floor(n/100)/10)+'K':String(n)}}

/* install as a computer app (Chrome / Edge install prompt, otherwise short steps) */
const INST={ev:null};
addEventListener('beforeinstallprompt',e=>{e.preventDefault();INST.ev=e;instBtn()});
addEventListener('appinstalled',()=>{INST.ev=null;LS.set('p2m-installed',1);instBtn();closeSheet();toast(t('Paul2 is installed on this computer.'));stat('app-installed-pc','Installed on computer',1)});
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
   if(await confirmBox(t('A new version of Paul2 is ready.'),t('Get Paul2 for your computer'),t('Update')))location.replace(path+location.hash);
   return
  }
  if(INST.ev&&!navigator.userActivation?.isActive){
   if(!await confirmBox(t('Get Paul2 for your computer'),t('Paul2 opens in its own window, like a normal app, and gets its own icon.'),t('Get app')))return
  }
 }catch{
  toast(({en:'Could not check the live version. Try again online.',de:'Versionsprüfung fehlgeschlagen. Bitte online erneut versuchen.',nl:'Versiecontrole mislukt. Probeer het online opnieuw.',fr:'Vérification impossible. Réessayez en ligne.',it:'Verifica non riuscita. Riprova online.',ro:'Verificarea versiunii a eșuat. Reîncearcă online.'})[LANG]);return
 }finally{clearTimeout(timer);INST.checking=false}
 if(INST.ev){const e=INST.ev;INST.ev=null;try{await e.prompt();const r=await e.userChoice;if(r&&r.outcome==='accepted'){LS.set('p2m-installed',1);instBtn()}}catch(x){}return}
 const ua=navigator.userAgent,edge=/Edg\//.test(ua),chrome=!edge&&/Chrome\//.test(ua)&&!/OPR\//.test(ua),safari=!/Chrome|Chromium|Edg/.test(ua)&&/Safari\//.test(ua);
 const step=edge?t('In Edge: click ⋯ at the top right, then Apps, then Install Paul2.'):chrome?t('In Chrome: click the install icon at the right of the address bar, or ⋮ then Cast, save and share, then Install page as app.'):safari?t('In Safari: choose File, then Add to Dock.'):t('This browser can’t install apps. Open paul2.org in Microsoft Edge or Google Chrome.');
 sheet('<h3>'+I('download')+' '+t('Get Paul2 for your computer')+'</h3><p>'+t('Paul2 opens in its own window, like a normal app, and gets its own icon.')+'</p><div class="inststep">'+esc(step)+'</div><div class="btns"><button class="btn ghost" type="button" data-close>'+t('Close')+'</button></div>')}

/* new version check: tabs and installed apps can stay open for days */
const BUILD='/*BUILD*/';let updLast=0,updShown=false;
async function checkUpdate(force){if(updShown||!/^[0-9a-f]{10}$/.test(BUILD))return;const now=Date.now();if(!force&&now-updLast<5*60e3)return;updLast=now;
 try{const r=await fetch('/?v='+now,{cache:'no-store'});if(!r.ok)return;const m=/name="p2-build" content="([0-9a-f]{10})"/.exec(await r.text());if(!m||m[1]===BUILD)return;
  const busyNow=(typeof inCall==='function'&&inCall())||$('#story')||$('#scrim')||($('#ta')&&$('#ta').value);
  if(document.hidden&&!busyNow){location.reload();return}
  updShown=true;const el=document.createElement('div');el.className='updbar';el.setAttribute('role','status');el.innerHTML='<span>'+t('A new version of Paul2 is ready.')+'</span><button class="btn" type="button">'+I('refresh','s')+t('Update')+'</button><button class="ibtn" type="button" aria-label="'+t('Close')+'">'+I('x','s')+'</button>';
  el.querySelector('.btn').onclick=()=>location.reload();el.querySelector('.ibtn').onclick=()=>el.remove();document.body.appendChild(el)}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdate()});setInterval(()=>checkUpdate(true),20*60e3);setTimeout(()=>checkUpdate(true),15e3);
