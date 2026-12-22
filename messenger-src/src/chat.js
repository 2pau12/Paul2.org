/* ================= one conversation ================= */
let CUR=null;
// last text sent (per chat) so a double tap or a doubled Enter doesn't send it twice
const SENT={k:'',at:0};
// one bubble per message id: the live event and the send reply can both bring the same message in
function dedupe(c){if(!c||!c.msgs)return;const seen=new Set();c.msgs=c.msgs.filter(x=>{if(!x.id||x._tmp)return true;if(seen.has(x.id))return false;seen.add(x.id);return true})}
// Original Nefima expressions. The wire format stays plain Unicode.
const P2Faces=(()=>{
 const keys='😀 😂 😍 😎 🥲 😴 😡 🤯 🥳 😘 😭 🙄 🤔 😅 😊 🥺'.split(' ');
 const names={
 en:'Grinning|Laughing|In love|Cool|Happy tear|Sleeping|Angry|Mind blown|Party|Kiss|Crying|Eye roll|Thinking|Relieved|Blushing|Pleading',
 nl:'Grijns|Lachen|Verliefd|Cool|Blije traan|Slapen|Boos|Verbluft|Feest|Kus|Huilen|Ogen rollen|Nadenken|Opgelucht|Blozen|Smeken',
 de:'Grinsen|Lachen|Verliebt|Cool|Freudenträne|Schlafen|Wütend|Überwältigt|Party|Kuss|Weinen|Augenrollen|Nachdenken|Erleichtert|Erröten|Flehen',
 fr:'Grand sourire|Rire|Amoureux|Cool|Larme de joie|Sommeil|En colère|Stupéfait|Fête|Bisou|Pleurs|Yeux au ciel|Réflexion|Soulagé|Rougir|Suppliant',
 it:'Sorriso|Risata|Innamorato|Forte|Lacrima di gioia|Sonno|Arrabbiato|Sbalordito|Festa|Bacio|Pianto|Occhi al cielo|Pensieroso|Sollevato|Arrossito|Implorante',
 ro:'Zâmbet larg|Râs|Îndrăgostit|Cool|Lacrimă de bucurie|Somn|Furios|Uimit|Petrecere|Sărut|Plâns|Ochi dați peste cap|Pe gânduri|Ușurat|Îmbujorat|Rugător'
 };
 const colors=['ffca48','71d9ff','ff95ae','5ae1c2','b9a2ff','8dbaff','ff795a','ffac50','b09aff','ffa5c3','80c9ff','d1b3ff','ffcc5e','76e0cc','ffb565','88cdff'];
 const face=(emoji,i)=>{
  const ink='#192248',white='#fff',water='#28acff',red='#ed2158';
  const p=(d,f=ink)=>'<path d="'+d+'" fill="'+f+'"/>',line=d=>'<path d="'+d+'" stroke="'+ink+'" fill="none" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',dot=(x,y,r,f=ink)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+f+'"/>';
  const heart=(x,y)=>'<g transform="translate('+x+' '+y+')">'+p('M0 5C-12-2-4-10 0-5C4-10 12-2 0 5',red)+'</g>';
  const tear=x=>p('M'+x+' 21q-9 12 0 12q9 0 0-12',water)+dot(x-1,29,1,white);
  let eyes=dot(16,21,2.7)+dot(32,21,2.7),mouth=line('M18 29q6 7 12 0'),extra='';
  const happy=line('M11 22q4-8 9 0m8 0q5-8 9 0'),laugh=p('M13 26H35C34 41 14 41 13 26')+p('M17 33q7-5 14 0q-7 7-14 0','#ff718b');
  if([0,1,8,13].includes(i))mouth=laugh;
  if([1,8,13,14].includes(i))eyes=happy;
  if(i===1)extra=tear(7)+tear(41);
  if(i===2)eyes=heart(15,21)+heart(33,21);
  if(i===3)eyes=p('M6 17H42L40 24Q34 31 27 24L25 20H23L21 24Q14 31 8 24Z')+p('M11 19h6l-4 5h-2M29 19h6l-4 5h-2','#6977aa');
  if(i===4)extra=tear(38);
  if(i===5){eyes=line('M11 20q4 6 9 0m8 0q5 6 9 0');mouth=dot(24,32,3.8);extra=line('M32 6h9l-8 8h9')}
  if(i===6){eyes+=line('M10 15l10 4m8 0l10-4');mouth=line('M18 33q6-7 12 0')}
  if(i===7){mouth=dot(24,32,5);extra=p('M8 14L3 4l13 3L22 0l6 7L42 2l-4 12','#ff7045')+p('M14 13l9-8 6 6 6-2-3 5','#ffe260')}
  if(i===8)extra=p('M5 18L9 1L23 10Z','#4860fa')+dot(9,3,3,'#ff5771')+dot(41,9,3,'#ffa91a')+dot(4,29,2,'#36e2c6');
  if(i===9){eyes=dot(15,21,3)+line('M28 22q4-6 8 0');mouth=line('M22 27q9 1 2 4q6 4-2 4');extra=heart(39,31)}
  if(i===10){eyes=line('M10 21q5-5 10 0m8 0q5-5 10 0')+p('M12 22h6v19l-6-4M30 22h6v15l-6 4',water);mouth=dot(24,32,5)}
  if(i===11||i===15){eyes=[15,33].map(x=>dot(x,20,7,white)+dot(x,i===11?16:21,i===11?3:5.7)+dot(x-2,18,1.8,white)).join('');mouth=i===11?line('M20 32h8'):line('M20 33q4-4 8 0')}
  if(i===12){eyes+=line('M10 16l8-2m10 3l8 1');mouth=line('M18 30l9-2');extra=p('M15 43q-2-6 6-9l10-3q4 1 0 5l-4 2q6 7-12 5','#f59540')}
  if(i===13)extra='<g transform="translate(0 -17)">'+tear(39)+'</g>';
  if(i===14)extra=dot(11,28,3,'#ff7b78')+dot(37,28,3,'#ff7b78');
  return '<span class="p2face" role="img" aria-label="'+(names[LANG]||names.en).split('|')[i]+'"><span>'+emoji+'</span><svg aria-hidden="true" viewBox="0 0 48 48">'+p('M24 3C10 3 3 11 3 24S11 45 24 45C29 45 32 44 35 42L44 44L42 34C49 16 39 3 24 3','#'+colors[i])+p('M4 28Q10 47 35 38L42 34L44 44L35 42Q10 52 4 28','#35226927')+p('M9 15Q12 6 24 7Q14 10 9 15','#ffffffa8')+eyes+mouth+extra+'</svg></span>'
 };
 const segment=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
 const render=html=>html.replace(/<a\b[^>]*>.*?<\/a>|<[^>]*>|[^<]+/gs,part=>{
  if(part.startsWith('<')||!segment||!keys.some(e=>part.includes(e)))return part;
  let out='';for(const {segment:s} of segment.segment(part)){const i=keys.indexOf(s);out+=i<0?s:face(s,i)}return out
 });
 return {keys,face,render}
})();
const EMOJI='😀 😂 🥲 😊 😍 😘 😎 🤔 🙄 😴 😭 😡 🥳 🤯 😅 🙏 👍 👎 👏 🙌 💪 👀 🔥 ✨ 🎉 ❤️ 💙 💜 💯 ✅ ❌ ⭐ ☕ 🍕 🎮 ⚽ 📚 🎵 🌙'.split(' ');

async function openChat(kind,id){const el=$('#main'),key=kind==='o'?OFFKEY:kind+':'+id;
 if(CUR&&CUR.key===key&&el.querySelector('.msgs')){Conv.head();markRead(key,CUR.msgs.length?CUR.msgs[CUR.msgs.length-1].created:'');return}
 CUR={key,kind,id,msgs:[],more:true,re:null,loading:true,draft:(LS.get('p2m-drafts')||{})[key]||''};
 if(kind==='o'||kind==='a'){if(kind==='a'){AI.me();CUR.draft=LS.get(AI.k()+'-draft')||''}}else if(kind==='g'){CUR.group=S.groups.get(id);if(!CUR.group){try{CUR.group=await Chat.group(id);S.groups.set(id,CUR.group)}catch(e){el.innerHTML='<div class="empty"><div class="card"><h2>'+t('Group not found')+'</h2><p>'+t('You may have left this group.')+'</p></div></div>';return}}
  await Promise.all((CUR.group.members||[]).map(user))}else await user(id);
 if(!CUR||CUR.key!==key)return;
 el.innerHTML='<header class="chead" id="chead"></header>'+'<div class="msgs'+(kind==='a'?' ai-scroll':'')+'" id="msgs"><div class="inner" id="mlist"></div></div><button class="jumpdown hidden" type="button" id="jump" aria-label="'+t('Scroll down')+'">'+I('arrowdown')+'</button><div id="comp"></div>';
 Conv.head();Conv.composer();
 $('#mlist').innerHTML=topNote();
 const ms=$('#msgs');ms.addEventListener('scroll',()=>{const near=ms.scrollHeight-ms.scrollTop-ms.clientHeight<160;$('#jump')?.classList.toggle('hidden',near);if(ms.scrollTop<120&&CUR&&CUR.more&&!CUR.loading)Conv.older()},{passive:true});
 // At the end of a chat the newest message stays in view: a photo that loads later makes the chat longer, the keyboard
 // makes its window shorter. Whoever scrolled up stays where they are.
 let end=true,tall=0,cut=false;const left=()=>ms.scrollHeight-ms.scrollTop-ms.clientHeight;
 const keep=()=>{const h=ms.scrollHeight;if(h<tall)cut=true;tall=h;const slide=(ms.slide||0)-Date.now();
  if(slide>0)setTimeout(keep,slide);else if(end&&left()>1&&!$('.aihero'))ms.scrollTop=h};
 ms.addEventListener('scroll',()=>{if(cut)cut=false;/* the chat got shorter, nobody scrolled */else if(!(ms.slide>Date.now()))end=left()<80},{passive:true});
 if(window.ResizeObserver){const o=new ResizeObserver(keep);o.observe(ms);o.observe($('#mlist'))}
 $('#jump').onclick=()=>Conv.bottom(true);
 await Conv.load();Push.clear('chat-'+id);const rr=CUR&&CUR.key===key&&Rem.seen(key);if(rr&&rr.msg)flashMsg(rr.msg)}

const Conv={
 head(){if(!CUR)return;const h=$('#chead');if(!h)return;let name,sub,avh;
  if(CUR.kind==='a'){h.innerHTML='<button class="ibtn back" type="button" data-go="#/chats" aria-label="'+t('Back')+'">'+I('back')+'</button><button class="who" type="button" id="whoB">'+aiAv('sm')+'<span style="min-width:0"><b class="vbn">Thaleon</b></span></button><button class="aiconv" type="button" id="aiconv" title="'+t('Thaleon chats')+'" aria-label="'+t('Thaleon chats')+'"><span>'+esc(AI.title())+'</span>'+I('down','s')+'</button><button class="ibtn" type="button" id="ainew" title="'+t('New chat')+'" aria-label="'+t('New chat')+'">'+I('newchat')+'</button>'+AI.picker()+'<button class="ibtn" type="button" id="infoB" title="'+t('Info')+'" aria-label="'+t('Info')+'">'+I('more')+'</button>';$('#aimodel').onchange=e=>AI.setModel(e.target.value);tierControls.mount($('#aimodel'));$('#whoB').onclick=()=>AI.info();$('#infoB').onclick=()=>AI.info();$('#aiconv').onclick=()=>AI.pickConv();$('#ainew').onclick=()=>AI.fresh();return}
  if(CUR.kind==='o'){h.innerHTML='<button class="ibtn back" type="button" data-go="#/chats" aria-label="'+t('Back')+'">'+I('back')+'</button><button class="who" type="button" id="whoB">'+officialAv('sm')+'<span style="min-width:0"><b class="vbn">Nefima'+VB+'</b><small>'+t('Official announcements')+'</small></span></button>';$('#whoB').onclick=officialInfo;return}
  if(CUR.kind==='g'){const g=CUR.group=S.groups.get(CUR.id)||CUR.group;name=g.name;avh=gav(g,'sm');const ns=(g.members||[]).map(id=>id===meId()?t('You'):(uname(USERS.get(id))||'').split(' ')[0]);sub=ns.join(', ')}
  else{const u=USERS.get(CUR.id);name=uname(u);avh=sav(u,'sm');sub=uhandle(u)}
  const blocked=CUR.kind==='u'&&S.blocks.has(CUR.id);
  h.innerHTML='<button class="ibtn back" type="button" data-go="#/chats" aria-label="'+t('Back')+'">'+I('back')+'</button><button class="who" type="button" id="whoB">'+avh+'<span style="min-width:0"><b class="vbn"><span class="vbt">'+esc(name)+'</span>'+(CUR.kind==='u'?vb(USERS.get(CUR.id)):'')+'</b><small>'+esc(sub)+'</small></span></button>'+
   (CUR.kind==='u'&&!blocked&&CUR.id!==meId()&&Chess.on!==false?'<button class="ibtn" type="button" id="chessB" title="'+t('Play chess')+'" aria-label="'+t('Play chess')+'">'+I('chess')+'</button>':'')+
   (blocked||(CUR.kind==='u'&&CUR.id===meId())?'':'<button class="ibtn" type="button" data-call="1" title="'+t('Video call')+'" aria-label="'+t('Video call')+'">'+I('video')+'</button><button class="ibtn" type="button" data-call="0" title="'+t('Voice call')+'" aria-label="'+t('Voice call')+'">'+I('phone')+'</button>')+
   '<button class="ibtn" type="button" id="infoB" title="'+t('Info')+'" aria-label="'+t('Info')+'">'+I('more')+'</button>';
  const info=()=>go('#/'+CUR.kind+'/'+CUR.id+(ROUTE.sub==='i'&&isWide()?'':'/i'));
  $('#whoB').onclick=info;$('#infoB').onclick=info;if($('#chessB'))$('#chessB').onclick=()=>Chess.ask(CUR.id);
  h.querySelectorAll('[data-call]').forEach(b=>b.onclick=()=>Call.start(CUR.kind==='g'?{group:CUR.id}:{to:CUR.id},b.dataset.call==='1'));Typing.paint(CUR.key)},
 async load(){const c=CUR;try{const r=await fetchMsgs(c);if(CUR!==c)return;const ms=(r.items||[]).reverse();await E2E.openAll(ms);await Promise.all([...new Set(ms.map(m=>m.from))].map(user));if(CUR!==c)return;
   c.msgs=ms;c.more=(r.items||[]).length>=60;c.loading=false;await this.paint();this.bottom();if(CUR===c&&ms.length)markRead(c.key,ms[ms.length-1].created);
   // their newest key: a note appears if it changed since we last looked
   if(c.kind==='u'||c.kind==='g')Keys.fresh(c.kind==='u'?[c.id]:((c.group||{}).members||[])).then(ch=>{if(ch&&CUR===c){this.paint();this.bottom()}})}
  catch(e){c.loading=false;const l=$('#mlist');if(l)l.insertAdjacentHTML('beforeend','<div class="sys">'+esc(e.message)+'</div>')}},
 async refresh(){const c=CUR;if(!c||c.loading)return;try{const r=await fetchMsgs(c);if(CUR!==c)return;const ms=(r.items||[]).reverse();await E2E.openAll(ms);await Promise.all([...new Set(ms.map(m=>m.from))].map(user));
  const have=new Set(c.msgs.map(m=>m.id));const nu=ms.filter(m=>!have.has(m.id));const gone=c.msgs.length&&ms.length?c.msgs.filter(m=>m.created>=ms[0].created&&!ms.some(x=>x.id===m.id)):[];
  if(nu.length||gone.length){const keep=c.msgs.filter(m=>!gone.includes(m)&&m.created<(ms[0]||{}).created);c.msgs=keep.concat(ms);await this.paint();this.bottom()}if(CUR===c&&ms.length)markRead(c.key,ms[ms.length-1].created)}catch(e){}},
 async older(){const c=CUR;if(!c.msgs.length)return;c.loading=true;try{const r=await fetchMsgs(c,c.msgs[0].created);if(CUR!==c)return;const ms=(r.items||[]).reverse();await E2E.openAll(ms);await Promise.all([...new Set(ms.map(m=>m.from))].map(user));
  c.more=(r.items||[]).length>=60;const box=$('#msgs'),h0=box.scrollHeight;c.msgs=ms.concat(c.msgs);await this.paint();box.scrollTop+=box.scrollHeight-h0}catch(e){}finally{c.loading=false}},
 async paint(){const l=$('#mlist');if(!l||!CUR)return;dedupe(CUR);for(const x of CUR.msgs)if(x.from!==meId()&&!x._tmp)Rcpt.saw(CUR.key,x.from,x.created);const tok=CUR.msgs.some(m=>m.image||m.video)?await fileToken():'';
  let h=topNote();
  if(!CUR.msgs.length)h+=CUR.kind==='a'?AI.hero():'<div class="sys" style="margin-top:30px">'+t('No messages yet. Say hi!')+' 👋</div>';
  const kc=this.keyNotes();let prev=null;const ms=CUR.msgs;for(let i=0;i<ms.length;i++){const m=ms[i];while(kc.length&&kc[0].at<dt(m.created))h+=this.keyNote(kc.shift());
   // a row of messages this device can't open (sent before it got its key) becomes one line instead of a wall of locks
   if(m.plain===null&&ms[i+1]&&ms[i+1].plain===null){let j=i;while(j+1<ms.length&&ms[j+1].plain===null)j++;const n=j-i+1;
    if(!prev||!sameDay(dt(prev.created),dt(m.created)))h+='<div class="day">'+esc(dayLabel(dt(m.created)))+'</div>';
    h+='<div class="sys lockrun">'+I('lock','s')+'<span>'+t('{n} messages can’t be read on this device.',{n})+'</span><button type="button" class="lkhow">'+t('How to read them')+'</button></div>';prev=ms[j];i=j;continue}
   h+=this.html(m,prev,tok);prev=m}while(kc.length)h+=this.keyNote(kc.shift());l.innerHTML=h;this.wire(l);for(const b of l.querySelectorAll('.lkhow'))b.onclick=()=>lockHelp();if(CUR.kind==='u'||CUR.kind==='g')Typing.paint(CUR.key);if(CUR.kind==='a'){AI.wireHero(l);if(AI.wait)AI.typing(true)}},
 // "Mila has a new security key" notes, in time order
 keyNotes(){if(!CUR||(CUR.kind!=='u'&&CUR.kind!=='g'))return[];const ids=CUR.kind==='u'?[CUR.id]:((CUR.group||{}).members||[]).filter(x=>x!==meId());const out=[];
  for(const id of ids)for(const a of Keys.changes(id))out.push({id,at:new Date(a)});return out.sort((a,b)=>a.at-b.at)},
 keyNote(k){return'<div class="sys keych">'+I('key','s')+'<span>'+t('{n} has a new security key. They probably logged in on a new device without linking it.',{n:esc(uname(USERS.get(k.id)))})+'</span></div>'},
 html(m,prev,tok){const d=dt(m.created);let h='';if(!prev||!sameDay(dt(prev.created),d))h+='<div class="day">'+esc(dayLabel(d))+'</div>';
  const mine=m.from===meId(),first=!prev||prev.from!==m.from||h||(d-dt(prev.created))>5*60e3;
  let who='';if(!mine&&CUR.kind==='a')who='<span class="vav">'+aiAv('xs')+'</span>';if(first&&!mine&&CUR.kind==='g'){const u=USERS.get(m.from);who='<div class="who" style="color:'+nameColor(m.from)+'">'+esc(uname(u))+'</div>'}
  const meta='<span class="meta">'+hhmm(m.created)+(mine?Rcpt.icon(Rcpt.state(m,CUR.key)):'')+'</span>';const lpc=m.lp&&PREFS.linkprev!==false?LP.card(m.lp):'';const long=LONG(m.plain);const txt=s=>long?'<span class="tx clip">'+P2Faces.render(rich(s))+'</span><button class="more" type="button">'+t('Show more')+'</button>':P2Faces.render(rich(s));
  let body,cls='b';
  if(m.cg&&m.plain!==null){cls+=' chessb';body=Chess.card(m)+meta}
  else if(m.nw&&m.plain!==null){cls+=' newsb';body=Hub.card(m.nw)+(m.nw.m?'<span class="nwnote">'+P2Faces.render(rich(m.nw.m))+'</span>':'')+meta}
  else if(m.plain===null){cls+=' lock';body=I('lock','s')+' '+t('This message can’t be read on this device.')+meta}
  else{let quote='';if(m.re)quote='<span class="quote" data-q="'+esc(m.re.id||'')+'"><b>'+esc(m.re.n||'')+'</b><span>'+esc(m.re.s||'')+'</span></span>';
   let media='';if(m.image){const gif=/\.gif$/i.test(m.image);media='<img class="pic" src="'+esc(fileUrl(m,m.image,gif?'':'800x0',tok))+'" data-full="'+esc(fileUrl(m,m.image,'',tok))+'" alt="'+t('Photo')+'" loading="lazy">'}
   if(m.video)media='<video class="pic" controls playsinline preload="metadata" src="'+esc(fileUrl(m,m.video,'',tok))+'"'+(m.poster?' poster="'+esc(fileUrl(m,m.poster,'',tok))+'"':'')+'></video>';
   if(m.f)media=Media.html(m.f);
   if(m.doc){cls+=' aidoc';body='<span class="aifile">'+I('doc')+'<span><b>'+esc(m.doc.name||'')+'</b><small>'+(m.doc.pages?t('{n} pages',{n:m.doc.pages})+' · ':'')+t('Thaleon can use this file for the rest of this chat')+'</small></span></span>'+meta}
   const big=PREFS.bigemoji&&!media&&!quote&&onlyEmoji(m.plain);
   if(media){cls+=' media'+(m.plain?' withtext':'')+(!m.plain&&/^gif[-_][0-9a-f]{4}/i.test(m.image||(m.f&&m.f.n)||'')?' sticker':'')+(!m.plain&&isGif(m)&&!/^gif[-_][0-9a-f]{4}/i.test(m.image||(m.f&&m.f.n)||'')?' gifm':'');body=media+(m.plain?'<div class="txt">'+quote+txt(m.plain)+meta+'</div>':meta)}
   else if(m.doc){}
   else if(m.from==='ai')body=AI.badge(m)+txt(m.plain)+AI.extras(m)+(m.src&&/^https:\/\//.test(m.src.url||'')?'<a class="aisrc" href="'+esc(m.src.url)+'" target="_blank" rel="noopener noreferrer">'+I('link','s')+esc(m.src.name||'')+'</a>':'')+meta;
   else body=quote+lpc+(big?'<span style="font-size:2.4em;line-height:1.15">'+P2Faces.render(esc(m.plain))+'</span>':txt(m.plain))+meta;
   if(lpc)cls+=' haslp';
   if(big)cls+='" style="background:transparent;box-shadow:none;padding:0 2px;color:var(--text)'}
  if(m.err)cls+=' aierr';
  return h+'<div class="m'+(mine?' me':'')+(first?' first':'')+'" data-id="'+m.id+'">'+who+'<div class="'+cls+'">'+body+'</div><span class="mact"><button type="button" data-act aria-label="'+t('More')+'">'+I('moreh','s')+'</button></span></div>'},
 wire(root){root.querySelectorAll('.m[data-id]:not([data-w])').forEach(el=>{el.dataset.w=1;const id=el.dataset.id;
   const act=el.querySelector('[data-act]');if(act)act.onclick=e=>{e.stopPropagation();this.actions(id)};
   el.addEventListener('contextmenu',e=>{if(e.target.closest('a,video'))return;e.preventDefault();this.actions(id)});
   let lp=0;el.addEventListener('touchstart',e=>{if(e.target.closest('a,video'))return;lp=setTimeout(()=>{lp=0;if(navigator.vibrate)navigator.vibrate(10);this.actions(id)},480)},{passive:true});
   ['touchend','touchmove','touchcancel'].forEach(k=>el.addEventListener(k,()=>{clearTimeout(lp)},{passive:true}));
   if(el.querySelector('.chc'))Chess.wire(el);
   const nc=el.querySelector('[data-news]');if(nc){nc.onclick=()=>go('#/news/'+nc.dataset.news);nc.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();nc.click()}}}const img=el.querySelector('img.pic');if(img)img.onclick=()=>lightbox(img.dataset.full||img.src);
   if(el.querySelector('[data-e]'))Media.fill(el,()=>{const m=CUR&&CUR.msgs.find(x=>x.id===id);return m&&m.f?{rec:m,meta:m.f,mine:m.from===meId()}:null},{video:v=>v.classList.add('pic')});
   const mo=el.querySelector('.more');if(mo)mo.onclick=e=>{e.stopPropagation();const x=el.querySelector('.tx.clip');if(x)x.classList.remove('clip');mo.remove()};
   const qq=el.querySelector('.quote');if(qq)qq.onclick=()=>{const tg=$('.m[data-id="'+CSS.escape(qq.dataset.q)+'"]');if(tg){tg.scrollIntoView({block:'center',behavior:'smooth'});tg.classList.remove('flash');void tg.offsetWidth;tg.classList.add('flash')}}})},
 async add(m){if(!CUR||CUR.msgs.some(x=>x.id===m.id))return;if(m.from!==meId()){Rcpt.saw(CUR.key,m.from,m.created);setTimeout(()=>Conv.ticks(),0)}await E2E.openMsg(m);await user(m.from);
  if(!CUR||CUR.msgs.some(x=>x.id===m.id))return;
  const pend=CUR.msgs.findIndex(x=>x._tmp&&x.from===m.from&&x.plain===m.plain);if(pend>=0){CUR.msgs.splice(pend,1)}
  const prev=CUR.msgs[CUR.msgs.length-1];CUR.msgs.push(m);const l=$('#mlist');if(!l)return;
  if(pend>=0||(prev&&prev.created>m.created)){CUR.msgs.sort((a,b)=>a.created.localeCompare(b.created));return this.paint().then(()=>this.bottom(true))}
  const near=this.near();const tok=m.image||m.video?await fileToken():'';const empty=l.querySelector('.sys');if(empty&&CUR.msgs.length===1)empty.remove();
  l.insertAdjacentHTML('beforeend',this.html(m,prev,tok));this.wire(l);Typing.keepLast();if(near||m.from===meId())this.bottom(true)},
 ticks(){if(!CUR)return;$$('#mlist .m.me[data-id]').forEach(el=>{const m=CUR.msgs.find(x=>x.id===el.dataset.id);const tk=el.querySelector('.meta .tk');if(!m||!tk)return;const st=Rcpt.state(m,CUR.key);if(!tk.classList.contains(st))tk.outerHTML=Rcpt.icon(st)})},
 remove(id){if(!CUR)return;const i=CUR.msgs.findIndex(m=>m.id===id);if(i<0)return;CUR.msgs.splice(i,1);this.paint()},
 near(){const b=$('#msgs');return!b||b.scrollHeight-b.scrollTop-b.clientHeight<200},
 bottom(smooth){const b=$('#msgs');if(!b)return;
  // Thaleon's start screen opens at its top: on a short screen the note there was scrolled away under the header
  if(smooth)b.slide=Date.now()+700;
  const go=()=>b.scrollTo({top:b.querySelector('.aihero')?0:b.scrollHeight,behavior:smooth?'smooth':'auto'});go();if(!smooth){requestAnimationFrame(go);setTimeout(go,250)}},
 actions(id){const m=CUR&&CUR.msgs.find(x=>x.id===id);if(!m||m._tmp)return;const mine=m.from===meId();
  if(CUR.kind==='a')return menu([m.plain&&{icon:'copy',label:t('Copy text'),run:()=>{navigator.clipboard&&navigator.clipboard.writeText(m.plain).then(()=>toast(t('Copied')))}},{icon:'trash',label:t('Delete'),red:1,run:()=>AI.del(m.id)}]);
  if(CUR.kind==='o')return menu([m.plain&&{icon:'copy',label:t('Copy text'),run:()=>{navigator.clipboard&&navigator.clipboard.writeText(m.plain).then(()=>toast(t('Copied')))}},
   me().mod&&{icon:'trash',label:t('Delete for everyone'),red:1,run:async()=>{if(!await confirmBox(t('Delete this message?'),t('It will be removed for everyone.'),t('Delete'),{danger:1}))return;try{await Official.del(m.id);this.remove(m.id);loadConvs().then(()=>fillChats())}catch(e){toast(e.message)}}}]);
  menu([m.plain!==null&&{icon:'reply',label:t('Reply'),run:()=>this.reply(m)},
   {icon:'clock',label:REM.list.some(r=>r.chat===CUR.key&&r.msg===m.id&&!r.done)?t('Change reminder'):t('Remind me later'),run:()=>remindPick(CUR.key,m.id)},
   m.plain&&{icon:'copy',label:t('Copy text'),run:()=>{navigator.clipboard&&navigator.clipboard.writeText(m.plain).then(()=>toast(t('Copied')))}},
   (m.image||m.video)&&{icon:'download',label:t('Open full size'),run:async()=>window.open(fileUrl(m,m.image||m.video,'',await fileToken()),'_blank','noopener')},
   m.f&&{icon:'download',label:t('Save'),run:async()=>{try{const u=await Media.url(m,'enc',m.f);const a=document.createElement('a');a.href=u;a.download=(m.f.t==='video'?'Nefima video':'Nefima photo')+'.'+((m.f.m||'').split('/')[1]||'jpg').replace('quicktime','mov');document.body.appendChild(a);a.click();a.remove()}catch(e){toast(e.message)}}},
   mine&&{icon:'trash',label:t('Delete for everyone'),red:1,run:async()=>{if(!await confirmBox(t('Delete this message?'),t('It will be removed for everyone in this chat.'),t('Delete'),{danger:1}))return;try{await Chat.del(m.id);this.remove(m.id);loadConvs().then(()=>{fillChats()})}catch(e){toast(e.message)}}},
   !mine&&{icon:'flag',label:t('Report'),red:1,run:()=>report(m)}])},
 reply(m){const u=USERS.get(m.from);CUR.re={id:m.id,n:m.from===meId()?t('You'):uname(u),s:(m.nw?m.nw.m||m.nw.t:m.plain||(isVid(m)?t('Video'):isPic(m)?t('Photo'):'')).slice(0,120)};this.replyBar();$('#ta').focus()},
 replyBar(){const b=$('#rbar');if(!b)return;if(!CUR.re){b.innerHTML='';return}
  b.innerHTML='<div class="replybar">'+I('reply','s')+'<div><b>'+esc(CUR.re.n)+'</b><span>'+esc(CUR.re.s)+'</span></div><button class="ibtn" type="button" id="rx" aria-label="'+t('Cancel reply')+'">'+I('x','s')+'</button></div>';$('#rx').onclick=()=>{CUR.re=null;this.replyBar()}},
 composer(){const c=$('#comp');if(!c||!CUR)return;
  if(CUR.kind==='u'&&S.blocks.has(CUR.id)){c.className='comp locked';c.innerHTML=t('You blocked this person.')+' <button class="btn sm ghost" type="button" id="ub">'+t('Unblock')+'</button>';$('#ub').onclick=async()=>{try{await Friends.unblock(S.blocks.get(CUR.id));S.blocks.delete(CUR.id);Conv.head();Conv.composer()}catch(e){toast(e.message)}};return}
  if(CUR.kind==='u'&&CUR.id!==meId()&&S.friends&&!S.friends.some(f=>f.id===CUR.id)&&!USERS.get(CUR.id).gone){c.className='comp locked';c.innerHTML=t('You can message each other once you’re friends.')+' <button class="btn sm" type="button" data-go="#/p/'+CUR.id+'">'+t('View profile')+'</button>';return}
  if(CUR.kind==='o'&&!me().mod){c.className='comp locked';c.innerHTML=I('lock','s')+' '+t('Only Nefima can send messages here.');return}
  const off=CUR.kind==='o',ai=CUR.kind==='a';c.className='comp';
  c.innerHTML=(me().verified?'':'<div class="note">'+t('Confirm your email to send messages.')+'</div>')+(off?'<div class="note info">'+t('Everything you send here goes to every Nefima user.')+'</div>':'')+'<div class="inner">'+(ai?'':'<button class="ibtn" type="button" id="emo" aria-label="'+t('Emoji')+'">'+I('smile')+'</button>')+(off||ai?'':'<button class="ibtn gifb" type="button" id="gifb" aria-label="'+t('Send a GIF')+'"><span>GIF</span></button>')+'<button class="ibtn" type="button" id="att" aria-label="'+(ai?t('Add a file'):t('Attach a photo or video'))+'" title="'+(ai?t('Add a file'):t('Attach a photo or video'))+'">'+I('clip')+'</button>'+
   '<div class="box"><div id="lpbar"></div><div id="rbar"></div><textarea id="ta" rows="1" placeholder="'+(ai?t('Ask Thaleon'):t('Message'))+'" maxlength="'+(ai?4000:20000)+'" enterkeyhint="'+(PREFS.enter?'send':'enter')+'" aria-label="'+t('Message')+'"></textarea>'+(Dict.ok()?'<button class="mic" type="button" id="mic" title="'+t('Dictate')+'" aria-label="'+t('Dictate')+'">'+I('mic')+'</button>':'')+'</div>'+
   '<button class="send" type="button" id="snd" aria-label="'+t('Send')+'">'+I('send')+'</button><input type="file" id="file" accept="'+(ai?ThFiles.accept:'image/*,video/*')+'" hidden></div>';
  if(ai){
   c.insertAdjacentHTML('afterbegin','<div class="note info" id="pcnotice" hidden></div>');AI.notice()}
  const ta=$('#ta');ta.value=CUR.draft||'';const fit=()=>{
   const prev=ta.scrollTop;ta.style.height='0px';const h=Math.max(42,Math.min(ta.scrollHeight+1,180));ta.style.height=h+'px';if(ta.scrollHeight>ta.clientHeight&&ta.selectionEnd!==ta.value.length)ta.scrollTop=prev
  };fit();
  ta.oninput=()=>{fit();if(ai){LS.set(AI.k()+'-draft',ta.value||null);CUR.draft=ta.value;return}const d=LS.get('p2m-drafts')||{};if(ta.value)d[CUR.key]=ta.value;else delete d[CUR.key];LS.set('p2m-drafts',d);CUR.draft=ta.value;Typing.me(ta)};
  ta.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&PREFS.enter){e.preventDefault();if(!e.repeat)this.send().catch(()=>{})}if(e.key==='Escape'&&CUR.re){CUR.re=null;this.replyBar()}};
  $('#snd').addEventListener('pointerdown',e=>{if(document.activeElement===ta)e.preventDefault()});$('#snd').onclick=()=>{this.send().catch(()=>{})};if($('#att'))$('#att').onclick=()=>$('#file').click();if($('#gifb'))$('#gifb').onclick=()=>gifPick();if($('#mic'))$('#mic').onclick=()=>Dict.start(ta,$('#mic'));lpWatch(ta);
  $('#file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)ai?AI.attach(f):this.media(f)};
  if($('#emo'))$('#emo').onclick=e=>{e.stopPropagation();let p=$('.emoji');if(p){p.remove();return}p=document.createElement('div');p.className='emoji';p.innerHTML='<strong>Nefima</strong>'+P2Faces.keys.map((x,i)=>'<button type="button" data-char="'+x+'">'+P2Faces.face(x,i)+'</button>').join('')+'<hr>'+EMOJI.filter(x=>!P2Faces.keys.includes(x)).concat('🤩 😜 🥰 😮 🫶 👋 🥹 🫡 😬 💀 🎧 🚀 🌍 🌻 🏆 🍀'.split(' ')).map(x=>'<button type="button">'+x+'</button>').join('');$('#main').appendChild(p);
   p.onclick=ev=>{const b=ev.target.closest('button');if(!b)return;const s=ta.selectionStart??ta.value.length;ta.setRangeText(b.dataset.char||b.textContent,s,ta.selectionEnd??s,'end');ta.dispatchEvent(new Event('input'));ta.focus()};
   setTimeout(()=>document.addEventListener('click',function off(ev){if(!ev.target.closest('.emoji')){p.remove();document.removeEventListener('click',off)}}),0)};
  if(!ai)ta.addEventListener('paste',e=>{const f=[...(e.clipboardData||{}).files||[]][0];if(f&&/^image\//.test(f.type)){e.preventDefault();this.media(f)}});
  else ta.addEventListener('paste',e=>{const f=[...(e.clipboardData||{}).files||[]][0];if(f){e.preventDefault();AI.attach(f)}});
  const mz=$('#main');mz.ondragover=e=>{e.preventDefault()};mz.ondrop=e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(ai){if(f)AI.attach(f);return}if(f&&/^(image|video)\//.test(f.type))this.media(f)};
  this.replyBar();if(isWide())setTimeout(()=>ta.focus(),50)},
 async send(text,file){const c=CUR;if(!c)return;Typing.sentNow();if(Dict.on)Dict.stop(true);const ta=$('#ta');if(text==null)text=(ta?ta.value:'').trim();if(!text&&!file)return;
  // typing /chess and pressing Enter challenges the person in this chat
  if(!file&&/^\/(chess|schaak|schach|échecs|echecs|scacchi|șah|sah)$/i.test(text)&&c.kind==='u'&&c.id!==meId()){if(ta){ta.value='';ta.dispatchEvent(new Event('input'))}Chess.ask(c.id);return}
  // the same text twice within a moment (double tap, Enter + send button, iPad keyboard firing twice) is sent once
  if(!file){const k=c.key+'\n'+text,now=Date.now();if(SENT.k===k&&now-SENT.at<2500){if(ta&&ta.value.trim()===text){ta.value='';ta.dispatchEvent(new Event('input'))}return}SENT.k=k;SENT.at=now}
  if(c.kind==='o')return this.broadcast(text,file);if(c.kind==='a')return AI.send(text);stat(c.kind==='g'?'message-group':'message','Message sent',1);
  if(!me().verified){toast(t('Confirm your email to send messages.'));return}
  let lp=null;const url=!file&&PREFS.linkprev!==false&&LP.first(text);
  const re=c.re;if(!file&&ta?.value.trim()===text){ta.value='';ta.dispatchEvent(new Event('input'))}if(!file&&CUR===c){c.re=null;this.replyBar()}
  if(url&&url!==c.lpOff){lp=c.lp&&c.lp.u===url?c.lp:await Promise.race([LP.get(url),new Promise(r=>setTimeout(()=>r(null),2500))])}
  c.lp=null;c.lpOff='';const lb=$('#lpbar');if(lb)lb.innerHTML='';
  const cid=!file&&c.retry&&c.retry.text===text?c.retry.id:newId();c.retry=null;
  const tmp={id:'tmp'+Date.now(),_tmp:1,from:meId(),plain:text,re,lp,created:pbDate(Date.now()).replace('Z','')+'Z',image:'',video:''};
  if(!file){c.msgs.push(tmp);if(CUR===c){const l=$('#mlist');const prev=c.msgs[c.msgs.length-2];if(l){l.insertAdjacentHTML('beforeend',this.html(tmp,prev,''));l.lastElementChild.style.opacity=.6;this.bottom(true)}}}
  try{let m;try{m=await Chat.send({to:c.kind==='u'?c.id:null,group:c.kind==='g'?(S.groups.get(c.id)||c.group):null,text,re,file,lp,cid})}
   catch(e){const got=c.msgs.find(x=>x.id===cid);if(got)m=got;else{if(!file)c.retry={text,id:cid};throw e}}
   m.plain=text;m.re=re||null;m.lp=lp||null;blip('send');
   if(CUR===c){const i=c.msgs.indexOf(tmp);if(i>=0)c.msgs.splice(i,1);if(!c.msgs.some(x=>x.id===m.id)){c.msgs.push(m)}dedupe(c);await this.paint();this.bottom()}
   const cv=S.convs.get(c.key)||{key:c.key,kind:c.kind,id:c.id,unread:0};cv.last=m;cv.at=m.created;S.convs.set(c.key,cv);markRead(c.key,m.created);fillChats()}
  catch(e){SENT.k='';if(CUR===c){const i=c.msgs.indexOf(tmp);if(i>=0)c.msgs.splice(i,1);await this.paint();if(!file&&ta?.isConnected&&!ta.value){ta.value=text;ta.dispatchEvent(new Event('input'))}}toast(e.message);throw e}},
 async broadcast(text,file){const c=CUR;if(!file&&!await confirmBox(t('Send to everyone?'),t('Every Nefima user gets this message from the official Nefima account, with a notification.'),t('Send to everyone')))return;
  const ta=$('#ta');try{const r=await Official.send(text,file);if(file&&r&&!r.image&&!r.video)toast(t('The server needs an update before you can send photos or videos to everyone.'));if(ta&&!file){ta.value='';ta.dispatchEvent(new Event('input'))}stat('broadcast','Announcement sent',1);
   if(!(file&&r&&!r.image&&!r.video))toast(t('Sent to everyone')+(r&&r.devices?' · '+t('{n} devices notified',{n:r.devices}):''));if(CUR===c&&!c.msgs.some(x=>x.id===r.id)){c.msgs.push(Official.msg(r));await this.paint();this.bottom(true)}markRead(OFFKEY,r.created)}
  catch(e){toast(e.message);if(file)throw e}},
 // official Nefima chat: a photo or video for everyone (not encrypted, it's public), Paul2 / full admins only
 async offMedia(f){if(!me().mod)return;const isV=/^video\//.test(f.type),isGif=f.type==='image/gif';
  if(isV&&!/^video\/(mp4|quicktime|webm|x-m4v)$/.test(f.type))return toast(t('This video can’t be read. Try another one.'));
  if(isV&&f.size>100*1024*1024)return toast(t('That video is too big (max 100 MB).'));if(!isV&&f.size>25*1024*1024)return toast(t('That picture is too big.'));
  const url=URL.createObjectURL(f);const s=sheet('<h3>'+I(isV?'film':'image')+' '+t(isV?'Send video':'Send photo')+'</h3><div class="offprev">'+(isV?'<video src="'+url+'" controls playsinline></video>':'<img src="'+url+'" alt="">')+'</div>'+
   '<textarea class="in" id="cap" rows="2" placeholder="'+t('Add a caption')+'" maxlength="4000"></textarea><div class="offto">'+officialAv('sm')+'<span><b class="vbn">Nefima'+VB+'</b><small>'+t(isV?'This video goes to every Nefima user, with a notification.':'This photo goes to every Nefima user, with a notification.')+'</small></span></div>'+
   '<div class="btns"><button class="btn" type="button" id="go">'+I('send','s')+t('Send to everyone')+'</button></div>');
  const cap=$('#cap');setTimeout(()=>cap.focus(),50);
  $('#go').onclick=async()=>{const b=$('#go');await busy(b,async()=>{try{
   // an old server would drop the file and send only the text, so check first
   Media._ok=null;await Media.ok();if(!(Media._caps&&Media._caps.bmedia)){toast(t('The server needs an update before you can send photos or videos to everyone.'));return}
   let blob=f,name=f.name||(isV?'video.mp4':'photo.jpg'),poster=null;
   if(isV)poster=await vidPoster(url);else if(!isGif){blob=await shrink(f,2048);name='photo.jpg'}
   b.lastChild.textContent=t('Sending to everyone…');
   await this.broadcast(cap.value.trim(),{kind:isV?'video':'image',blob,name,poster});closeSheet();URL.revokeObjectURL(url)}catch(e){b.lastChild.textContent=t('Send to everyone')}})};
  s.parentNode.addEventListener('click',e=>{if(e.target===s.parentNode)URL.revokeObjectURL(url)})},
 async media(f){if(CUR&&CUR.kind==='o')return this.offMedia(f);if(CUR&&CUR.kind==='a')return;const isV=/^video\//.test(f.type),isGif=f.type==='image/gif';
  if(isV&&f.size>30*1024*1024)return toast(t('That video is too big (max 30 MB).'));if(!isV&&f.size>25*1024*1024)return toast(t('That picture is too big.'));
  const url=URL.createObjectURL(f);const s=sheet('<h3>'+I(isV?'film':'image')+' '+t(isV?'Send video':'Send photo')+'</h3><div style="border-radius:14px;overflow:hidden;background:var(--raise);margin:0 0 12px;display:grid;place-items:center;max-height:50vh">'+(isV?'<video src="'+url+'" controls playsinline style="max-width:100%;max-height:50vh"></video>':'<img src="'+url+'" alt="" style="max-width:100%;max-height:50vh;object-fit:contain">')+'</div>'+
   '<input class="in" id="cap" placeholder="'+t('Add a caption')+'" maxlength="2000" autofocus><p class="hint" id="mhint">'+mediaHint()+'</p><div class="btns"><button class="btn" type="button" id="go">'+I('send','s')+t('Send')+'</button></div>');
  Media.ok().then(ok=>{const h=$('#mhint');if(h)h.innerHTML=mediaHint();if(ok)Safe.load().catch(()=>{})});
  const cap=$('#cap');cap.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#go').click()}};
  $('#go').onclick=async()=>{const b=$('#go');await busy(b,async()=>{try{let blob=f,name=f.name||'file';if(!isV&&!isGif){blob=await shrink(f,1600);name='photo.jpg'}
   await this.send(cap.value.trim(),{kind:isV?'video':'image',blob,name});closeSheet();URL.revokeObjectURL(url)}catch(e){}})};
  s.parentNode.addEventListener('click',e=>{if(e.target===s.parentNode)URL.revokeObjectURL(url)})}};

// first frame of a video as a jpg, so phones show a picture before it plays (null if the browser can't)
function vidPoster(url){return new Promise(res=>{const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';let done=0;
 const end=b=>{if(done)return;done=1;v.removeAttribute('src');v.load();res(b)};setTimeout(()=>end(null),6000);
 v.onloadeddata=()=>{try{v.currentTime=Math.min(0.5,(v.duration||1)/4)}catch(e){end(null)}};v.onerror=()=>end(null);
 v.onseeked=()=>{try{const k=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight,1)),c=document.createElement('canvas');c.width=Math.round(v.videoWidth*k);c.height=Math.round(v.videoHeight*k);
  if(!c.width)return end(null);c.getContext('2d').drawImage(v,0,0,c.width,c.height);c.toBlob(b=>end(b&&b.size<2e6?b:null),'image/jpeg',.82)}catch(e){end(null)}};v.src=url})}
function lightbox(src){const el=document.createElement('div');el.className='lightbox';el.innerHTML='<img src="'+esc(src)+'" alt=""><button class="ibtn" type="button" aria-label="'+t('Close')+'">'+I('x')+'</button>';el.onclick=()=>el.remove();document.body.appendChild(el);
 const k=e=>{if(e.key==='Escape'){el.remove();document.removeEventListener('keydown',k)}};document.addEventListener('keydown',k)}

const REASONS=()=>[['spam',t('Spam or scam')],['mean',t('Bullying, hate or threats')],['nasty',t('Nudity, violence or gross')],['personal',t('Sharing private info')],['illegal',noteW(4)],['other',t('Something else')]];
function report(m,uid){const s=sheet('<h3>'+I('flag')+' '+t('Report')+'</h3><p>'+(m?t('A moderator will see this message so they can check it. The person won’t know who reported it.'):t('A moderator will look at this account. The person won’t know who reported it.'))+'</p>'+
 '<div class="menu" style="margin-top:0">'+REASONS().map(([k,l])=>'<button type="button" data-r="'+k+'">'+I('chev')+'<span>'+esc(l)+'</span></button>').join('')+'</div>');
 s.querySelectorAll('[data-r]').forEach(b=>b.onclick=async()=>{const body={reporter:meId(),reason:b.dataset.r};
  // the server knows five reasons; "illegal" travels as "other" with a note
  if(body.reason==='illegal'){body.reason='other';body.note='illegal'}
  if(m){body.message=m.id;body.quote=(m.plain||'').slice(0,1000)}else{body.target=uid}
  // an encrypted photo/video: the person reporting sends the readable file along, only moderators can open it
  let send=body;if(m&&m.f&&Media.ok&&await Media.ok()){try{const u=await Media.url(m,'enc',m.f);const blob=await (await fetch(u)).blob();send=new FormData();for(const [k,v] of Object.entries(body))send.append(k,v);send.append('media',blob,m.f.t==='video'?'video.'+(((m.f.m||'').split('/')[1]||'mp4').replace('quicktime','mov')):'photo.'+((m.f.m||'').split('/')[1]||'jpg'))}catch(e){}}
  try{await make('reports',send);closeSheet();toast(t('Thanks. A moderator will look at it.'))}catch(e){toast(e.message)}})}

function topNote(){if(CUR&&CUR.kind==='a')return'<div class="e2e">'+I('info')+'<span>'+t('Thaleon can make mistakes. Tap its name to choose a model. Lookups may send search terms to external sources. Avoid sharing sensitive details.')+'</span></div>';
 if(CUR&&CUR.kind==='o')return'<div class="e2e">'+I('info')+'<span>'+t('Official messages from the Nefima team. Only Nefima can post here.')+'</span></div>';
 return'<div class="e2e">'+I('lock')+'<span>'+(Media._ok===false?t('Messages and calls are end-to-end encrypted. Only the people in this chat can read them. Photos and videos are checked for safety and are not end-to-end encrypted.'):t('Messages, photos, videos and calls are end-to-end encrypted. Only the people in this chat can see them.'))+'</span></div>'}
function mediaHint(){return Media._ok===false?t('Photos and videos are checked for safety and are not end-to-end encrypted.'):t('End-to-end encrypted. Your device checks it for nudity before sending; nothing is uploaded for that check.')}
async function fetchMsgs(c,before){if(c.kind==='a')return before?{items:[]}:AI.list();if(c.kind==='o'){const r=await Official.list(before);return{items:(r.items||[]).map(Official.msg)}}return c.kind==='g'?Chat.grp(c.id,before):Chat.dm(c.id,before)}

/* why some messages are locked, and how to open them here */
async function lockHelp(){const info=await Backup.info(),bk=info&&info.has&&!Backup.has();
 const s=sheet('<h3>'+t('Locked messages')+'</h3><p>'+t('These messages were sent before this device got your chat key, so they can’t be opened here.')+'</p>'+
  '<p>'+(bk?t('Type your 4-digit PIN to unlock your chat backup, or link this device to one you already use.'):t('Link this device to one you already use to read them here.'))+'</p>'+
  '<div class="btns">'+(bk?'<button class="btn ghost" type="button" id="lhl">'+t('Link a device')+'</button><button class="btn" type="button" id="lhp">'+t('Enter your PIN')+'</button>':'<button class="btn" type="button" id="lhl">'+t('Linked devices')+'</button>')+'</div>');
 $('#lhl').onclick=()=>{closeSheet();go('#/settings/devices')};const p=$('#lhp');if(p)p.onclick=()=>{closeSheet();Backup.enter(info)}}
