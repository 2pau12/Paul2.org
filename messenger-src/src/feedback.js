/* ================= support & feedback =================
   A small button at the top of the chat list opens the support window: ask the moderators a question,
   or send an idea or a bug. Each one is a small conversation: moderators (Paul2 = mod, reviewers like
   @cla) answer in Settings › Admin / Moderation, and the person sees the answer in the same window
   (Dec 21). It is not end-to-end encrypted, and the window says so. */
IC.feedback='<path d="M20.5 11.2a8.3 8.3 0 0 1-12.1 7.4L3.6 20l1.3-4.6A8.3 8.3 0 1 1 20.5 11.2z"/><path d="M12.2 14.6s-3-1.8-3-3.8a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2-3 3.8-3 3.8z"/>';
const FB_KINDS=()=>[['question','❓',t('Question')],['idea','💡',t('Idea')],['bug','🐞',t('Bug')],['love','❤️',t('Love it')],['other','💬',t('Other')]];
const fbBtn=()=>'<button class="ibtn fbb" type="button" id="fbB" title="'+t('Support')+'" aria-label="'+t('Support')+'">'+I('feedback')+'<i class="fbdot" hidden></i></button>';
function fbDevice(){const ua=navigator.userAgent;const os=isIOS()?(/iPad/.test(ua)||navigator.maxTouchPoints>1&&/Mac/.test(ua)?'iPad':'iPhone'):/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'Mac':/Linux/.test(ua)?'Linux':'?';
 const br=/Edg\//.test(ua)?'Edge':/OPR\//.test(ua)?'Opera':/Firefox\//.test(ua)?'Firefox':/Chrome\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':'';
 return [os,standalone()?t('app'):br,LANG,innerWidth+'×'+innerHeight].filter(Boolean).join(' · ').slice(0,120)}
const isStaff=()=>!!(me()&&(me().mod||me().reviewer));

/* my own conversations with the moderators, and which answers I haven't read yet */
const Sup={list:[],open:'',
 seenKey:()=>'p2m-sup-seen-'+meId(),
 seen(){return LS.get(Sup.seenKey())||{}},
 markSeen(f){if(!f)return;const s=Sup.seen();s[f.id]=f.last||f.created;LS.set(Sup.seenKey(),s);Sup.dot()},
 unread(f){return f.lastby==='staff'&&(f.last||'')>(Sup.seen()[f.id]||'')},
 async load(){if(!me())return;try{const r=await list('feedback',{filter:'user='+q(meId()),sort:'-last,-created',perPage:30});Sup.list=r.items||[]}catch(e){Sup.list=[]}Sup.dot();return Sup.list},
 dot(){const n=Sup.list.filter(Sup.unread).length;document.querySelectorAll('.fbdot').forEach(d=>d.hidden=!n);if(typeof badges==='function'&&$('#app'))badges()},
 // live: a new message in a conversation
 live(d){if(Sup.open===d.id)Sup.refresh&&Sup.refresh();
  if(d.from!==meId()){Sup.load();fbLive()}},
 // open from a link or an alert: #/support or #/support/<id>
 route(id){if(!id)return feedbackSheet();supportChat(id)}};

function feedbackSheet(){let kind='question';const where=(ROUTE.view==='u'||ROUTE.view==='g'?'chat':ROUTE.view==='a'?'thaleon':ROUTE.view||ROUTE.tab)+(ROUTE.view==='settings'&&ROUTE.id?'/'+ROUTE.id:'');
 const s=sheet('<h3>'+t('Support')+'</h3><p class="hint" style="margin:-4px 0 12px">'+t('Ask the moderators a question, or send an idea or a bug. They answer you right here.')+'</p>'+
  '<div class="fbk" role="radiogroup">'+FB_KINDS().filter(x=>x[0]!=='love').map(([k,e,l])=>'<button type="button" role="radio" data-k="'+k+'" class="'+(k===kind?'on':'')+'" aria-checked="'+(k===kind)+'">'+esc(l)+'</button>').join('')+'</div>'+
  '<textarea class="in fbt" id="fbt" rows="4" maxlength="2000" placeholder="'+t('What’s on your mind?')+'" autofocus></textarea>'+
  '<p class="hint fbn">'+I('info','s')+t('Messages to support aren’t end-to-end encrypted. The Nefima team and the moderators can read them. Don’t put passwords or private things in them.')+'</p>'+
  '<div class="btns"><button class="btn ghost" type="button" data-close>'+t('Cancel')+'</button><button class="btn" type="button" id="fbgo">'+I('send','s')+t('Send')+'</button></div>'+
  '<div id="supmine"></div>');
 s.classList.add('fbsheet');
 s.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{kind=b.dataset.k;s.querySelectorAll('[data-k]').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-checked',x===b)})});
 $('#fbgo').onclick=()=>busy($('#fbgo'),async()=>{const text=$('#fbt').value.trim();if(text.length<3){toast(t('Write a few words first.'));$('#fbt').focus();return}
  try{const f=await make('feedback',{user:meId(),kind,text,screen:where.slice(0,80),device:fbDevice()});stat('feedback','Feedback sent',1);
   if(kind==='question'){Sup.list.unshift(f);supportChat(f.id,{sent:1})}else{closeSheet();toast(t('Thanks! Your feedback was sent.'))}}
  catch(e){toast(e.status===404?t('Feedback isn’t ready on the server yet. Try again later.'):e.message)}});
 // earlier conversations
 const mine=()=>{const box=$('#supmine');if(!box)return;const L=Sup.list.filter(f=>f.kind==='question'||f.replies>0);if(!L.length){box.innerHTML='';return}
  box.innerHTML='<div class="supl"><div class="gt">'+t('Your questions')+'</div>'+L.slice(0,12).map(f=>'<button type="button" class="suprow'+(Sup.unread(f)?' new':'')+'" data-sup="'+esc(f.id)+'"><span class="t"><b>'+esc(f.text.split('\n')[0].slice(0,90))+'</b><small>'+
   (f.lastby==='staff'?t('Answered')+' · ':f.replies?'':t('Waiting for an answer')+' · ')+esc(shortWhen(f.last||f.created))+'</small></span>'+(Sup.unread(f)?'<i class="udot"></i>':'')+I('chev','chev')+'</button>').join('')+'</div>';
  box.querySelectorAll('[data-sup]').forEach(b=>b.onclick=()=>supportChat(b.dataset.sup))};
 mine();Sup.load().then(mine)}

/* one conversation. Moderators see the person and can mark it done; the person sees "Nefima team". */
async function supportChat(id,o={}){let f=Sup.list.find(x=>x.id===id),R=[];
 const s=sheet('<div class="suphd"></div><div class="supmsgs noswipe" id="supm"><div class="sys">'+t('Loading…')+'</div></div>'+
  '<div class="supin"><textarea class="in" id="supt" rows="1" maxlength="2000" placeholder="'+t('Write a message')+'"></textarea><button class="ibtn sendb" type="button" id="supgo" aria-label="'+t('Send')+'">'+I('send')+'</button></div>');
 s.classList.add('supsheet');Sup.open=id;
 const obs=new MutationObserver(()=>{if(!document.body.contains(s)){Sup.open='';Sup.refresh=null;obs.disconnect()}});obs.observe(document.body,{childList:true});
 const staffView=()=>isStaff()&&f&&f.user!==meId();
 const head=()=>{const h=s.querySelector('.suphd');if(!f){h.innerHTML='';return}
  if(staffView()){const u=(f.expand||{}).user||USERS.get(f.user);const K=Object.fromEntries(FB_KINDS().map(([k,e,l])=>[k,l]));
   h.innerHTML='<div class="rephd">'+av(u,'sm')+'<span class="t"><b>'+(u?esc(uname(u)):t('Deleted account'))+vb(u)+'</b><small>'+(u&&u.username?'@'+esc(u.username)+' · ':'')+esc([f.screen,f.device].filter(Boolean).join(' · '))+'</small></span><span class="tag fk-'+esc(f.kind)+'">'+esc(K[f.kind]||f.kind)+'</span></div>'+
    '<div class="repact">'+(u&&u.id?'<button class="btn sm ghost" type="button" data-go="#/p/'+esc(u.id)+'">'+t('Profile')+'</button>':'')+
    (f.status==='open'?'<button class="btn sm ghost" type="button" id="supdone">'+I('check','s')+t('Mark done')+'</button>':'<button class="btn sm ghost" type="button" id="supdone">'+t('Move back to new')+'</button>')+'</div>';
   const d=$('#supdone');if(d)d.onclick=()=>busy(d,async()=>{try{const v=f.status==='open'?'done':'open';await edit('feedback',f.id,{status:v});f.status=v;head();fbLive();if(v==='done')toast(t('Marked done'))}catch(e){toast(e.message)}});
   h.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>closeSheet()))}
  else{h.innerHTML='<div class="rephd"><button class="ibtn supback" type="button" aria-label="'+t('Back')+'">'+I('back')+'</button><span class="av sm sico supav">'+I('feedback')+'</span><span class="t"><b>'+t('Nefima support')+'</b><small>'+t('The moderators answer here. You get an alert when they do.')+'</small></span></div>';h.querySelector('.supback').onclick=feedbackSheet}};
 const bubble=(text,when,mine,who)=>'<div class="m first'+(mine?' me':'')+'">'+(who?'<span class="who">'+who+'</span>':'')+'<div class="b"><span class="txt">'+esc(text)+'</span><span class="meta">'+esc(hhmm(when))+'</span></div></div>';
 const draw=()=>{const box=$('#supm');if(!box||!f)return;const staff=staffView();let lastDay='';
  const day=w=>{const d=shortWhen(w);const k=String(w).slice(0,10);if(k===lastDay)return'';lastDay=k;return'<div class="day">'+esc(/:/.test(d)?t('Today'):d)+'</div>'};
  const fu=(f.expand||{}).user||USERS.get(f.user);
  let h='<div class="e2e">'+I('info')+'<span>'+t('Not end-to-end encrypted. The Nefima team and the moderators can read this conversation.')+'</span></div>';
  h+=day(f.created)+bubble(f.text,f.created,!staff,staff?esc(uname(fu)):'');
  for(const r of R){const a=(r.expand||{}).author||USERS.get(r.author);const fromStaff=r.staff;
   const mine=staff?fromStaff:!fromStaff;
   h+=day(r.created)+bubble(r.text,r.created,mine,fromStaff?(esc(a?uname(a):'Nefima')+vb(a)+' <small>'+t('Moderator')+'</small>'):(staff?esc(uname(fu)):''))}
  if(!staff&&!R.some(r=>r.staff))h+='<div class="sys">'+(o.sent?t('Sent! A moderator will answer here soon.'):t('Waiting for a moderator to answer.'))+'</div>';
  box.innerHTML=h;box.scrollTop=box.scrollHeight};
 const load=async()=>{try{const [ff,rr]=await Promise.all([one('feedback',id,{expand:'user'}),all('support_replies',{filter:'feedback='+q(id),sort:'created',expand:'author'})]);f=ff;R=rr;
   const i=Sup.list.findIndex(x=>x.id===f.id);if(i>=0)Sup.list[i]=f;if(f.user===meId())Sup.markSeen(f)}
  catch(e){const box=$('#supm');if(box)box.innerHTML='<div class="sys">'+esc(e.status===404?t('This conversation was deleted.'):e.message)+'</div>';return}
  head();draw()};
 Sup.refresh=load;
 const ta=$('#supt');ta.oninput=()=>{ta.style.height='auto';ta.style.height=Math.min(140,ta.scrollHeight)+'px'};
 ta.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&PREFS.enter){e.preventDefault();$('#supgo').click()}};
 $('#supgo').onclick=()=>busy($('#supgo'),async()=>{const text=ta.value.trim();if(!text){ta.focus();return}
  try{await make('support_replies',{feedback:id,author:meId(),text});ta.value='';ta.oninput();o.sent=0;await load()}catch(e){toast(e.status===404?t('Run p2update on the server to turn support answers on.'):e.message)}});
 await load()}

/* Admin / Moderation: questions and feedback. Moderators answer in the same conversation. */
async function adminFeedback(box,status){if(!box)return;status=status||'open';
 if(!box.dataset.w){box.dataset.w=1;box.innerHTML='<div class="group"><div class="gt">'+t('Support & feedback')+' <span id="fbcount"></span></div><div style="padding:4px 16px 12px">'+seg('fbst',[['open',t('New')],['done',t('Done')]],'open')+'</div><div id="fblist"><div class="item"><span class="t"><small>'+t('Loading…')+'</small></span></div></div></div>';wireSeg('fbst',v=>adminFeedback(box,v))}
 box.dataset.st=status;const L=$('#fblist');let rs=[];
 try{rs=await all('feedback',{filter:'status='+q(status),sort:'-last,-created',expand:'user'})}catch(e){L.innerHTML='<div class="item"><span class="t"><small>'+esc(e.status===404?t('Run p2update on the server to turn feedback on.'):e.status===403?t('Run p2update on the server so moderators can answer questions.'):e.message)+'</small></span></div>';return}
 if(!$('#fblist'))return;if(status==='open'){const c=$('#fbcount');if(c)c.textContent=rs.length?'· '+rs.length:''}
 if(!rs.length){L.innerHTML='<div class="blank" style="padding:28px 16px">'+I('feedback')+'<b>'+(status==='open'?t('No new questions or feedback'):t('Nothing here yet'))+'</b>'+(status==='open'?t('When someone asks a question or sends feedback, it shows up here.'):'')+'</div>';return}
 const K=Object.fromEntries(FB_KINDS().map(([k,e,l])=>[k,l]));
 L.innerHTML=rs.map(r=>{const u=(r.expand||{}).user||USERS.get(r.user);if(u&&u.id&&!USERS.has(u.id))USERS.set(u.id,u);
  const waiting=r.lastby!=='staff'&&(r.kind==='question'||r.replies>0);
  return'<div class="fbi'+(waiting&&status==='open'?' wait':'')+'"><div class="rephd">'+av(u,'sm')+'<span class="t"><b>'+(u?esc(uname(u)):t('Deleted account'))+vb(u)+'</b><small>'+(u&&u.username?'@'+esc(u.username)+' · ':'')+esc(shortWhen(r.last||r.created))+'</small></span><span class="tag fk-'+esc(r.kind)+'">'+esc(K[r.kind]||r.kind)+'</span></div>'+
   '<p class="fbtx">'+esc(r.text)+'</p><small class="fbmeta">'+esc([r.screen,r.device].filter(Boolean).join(' · '))+'</small>'+
   (r.replies||waiting?'<small class="fbst">'+(waiting?'<b>'+t('Waiting for an answer')+'</b>':t('Answered'))+(r.replies?' · '+t('{n} messages',{n:r.replies+1}):'')+'</small>':'')+
   '<div class="repact"><button class="btn sm'+(waiting?'':' ghost')+'" type="button" data-fr="'+esc(r.id)+'">'+I('send','s')+(r.replies?t('Open chat'):t('Answer'))+'</button>'+
   (status==='open'?'<button class="btn sm ghost" type="button" data-fd="'+esc(r.id)+'" data-v="done">'+I('check','s')+t('Mark done')+'</button>':'<button class="btn sm ghost" type="button" data-fd="'+esc(r.id)+'" data-v="open">'+t('Move back to new')+'</button>')+
   (me().mod?'<button class="btn sm ghost" type="button" data-fx="'+esc(r.id)+'">'+I('trash','s')+t('Delete')+'</button>':'')+'</div></div>'}).join('');
 L.querySelectorAll('[data-fr]').forEach(b=>b.onclick=()=>{const r=rs.find(x=>x.id===b.dataset.fr);if(r&&!Sup.list.some(x=>x.id===r.id))Sup.list.push(r);supportChat(b.dataset.fr)});
 L.querySelectorAll('[data-fd]').forEach(b=>b.onclick=()=>busy(b,async()=>{try{await edit('feedback',b.dataset.fd,{status:b.dataset.v});adminFeedback(box,status)}catch(e){toast(e.message)}}));
 L.querySelectorAll('[data-fx]').forEach(b=>b.onclick=async()=>{if(!await confirmBox(t('Delete this feedback?'),''))return;try{await kill('feedback',b.dataset.fx);adminFeedback(box,status)}catch(e){toast(e.message)}})}
// new feedback while the Admin screen is open
function fbLive(){const box=$('#admfb');if(box&&box.dataset.w)adminFeedback(box,box.dataset.st||'open')}
