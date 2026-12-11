/* ================= feedback =================
   A small button at the top of the chat list opens a short form. Feedback goes to the Paul2 team
   (moderators read it in Settings › Admin). It is not end-to-end encrypted, and the form says so. */
IC.feedback='<path d="M20.5 11.2a8.3 8.3 0 0 1-12.1 7.4L3.6 20l1.3-4.6A8.3 8.3 0 1 1 20.5 11.2z"/><path d="M12.2 14.6s-3-1.8-3-3.8a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2-3 3.8-3 3.8z"/>';
const FB_KINDS=()=>[['idea','💡',t('Idea')],['bug','🐞',t('Bug')],['love','❤️',t('Love it')],['other','💬',t('Other')]];
const fbBtn=()=>'<button class="ibtn fbb" type="button" id="fbB" title="'+t('Send feedback')+'" aria-label="'+t('Send feedback')+'">'+I('feedback')+'</button>';
function fbDevice(){const ua=navigator.userAgent;const os=isIOS()?(/iPad/.test(ua)||navigator.maxTouchPoints>1&&/Mac/.test(ua)?'iPad':'iPhone'):/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'Mac':/Linux/.test(ua)?'Linux':'?';
 const br=/Edg\//.test(ua)?'Edge':/OPR\//.test(ua)?'Opera':/Firefox\//.test(ua)?'Firefox':/Chrome\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':'';
 return [os,standalone()?t('app'):br,LANG,innerWidth+'×'+innerHeight].filter(Boolean).join(' · ').slice(0,120)}
function feedbackSheet(){let kind='idea';const where=(ROUTE.view==='u'||ROUTE.view==='g'?'chat':ROUTE.view==='a'?'kovi':ROUTE.view||ROUTE.tab)+(ROUTE.view==='settings'&&ROUTE.id?'/'+ROUTE.id:'');
 const s=sheet('<h3>'+t('Send feedback')+'</h3><p class="hint" style="margin:-4px 0 12px">'+t('Ideas, bugs, anything. Paul2 reads every one.')+'</p>'+
  '<div class="fbk" role="radiogroup">'+FB_KINDS().map(([k,e,l])=>'<button type="button" role="radio" data-k="'+k+'" class="'+(k===kind?'on':'')+'" aria-checked="'+(k===kind)+'"><span class="fe">'+e+'</span>'+esc(l)+'</button>').join('')+'</div>'+
  '<textarea class="in fbt" id="fbt" rows="4" maxlength="2000" placeholder="'+t('What’s on your mind?')+'" autofocus></textarea>'+
  '<p class="hint fbn">'+I('info','s')+t('Feedback goes to the Paul2 team and isn’t end-to-end encrypted. Don’t put passwords or private things in it.')+'</p>'+
  '<div class="btns"><button class="btn ghost" type="button" data-close>'+t('Cancel')+'</button><button class="btn" type="button" id="fbgo">'+I('send','s')+t('Send')+'</button></div>');
 s.classList.add('fbsheet');
 s.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{kind=b.dataset.k;s.querySelectorAll('[data-k]').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-checked',x===b)})});
 $('#fbgo').onclick=()=>busy($('#fbgo'),async()=>{const text=$('#fbt').value.trim();if(text.length<3){toast(t('Write a few words first.'));$('#fbt').focus();return}
  try{await make('feedback',{user:meId(),kind,text,screen:where.slice(0,80),device:fbDevice()});closeSheet();toast(t('Thanks! Your feedback was sent.'));stat('feedback','Feedback sent',1)}
  catch(e){toast(e.status===404?t('Feedback isn’t ready on the server yet. Try again later.'):e.message)}})}

/* Admin: read feedback */
async function adminFeedback(box,status){if(!box)return;status=status||'open';
 if(!box.dataset.w){box.dataset.w=1;box.innerHTML='<div class="group"><div class="gt">'+t('Feedback')+' <span id="fbcount"></span></div><div style="padding:4px 16px 12px">'+seg('fbst',[['open',t('New')],['done',t('Done')]],'open')+'</div><div id="fblist"><div class="item"><span class="t"><small>'+t('Loading…')+'</small></span></div></div></div>';wireSeg('fbst',v=>adminFeedback(box,v))}
 box.dataset.st=status;const L=$('#fblist');let rs=[];
 try{rs=await all('feedback',{filter:'status='+q(status),sort:'-created',expand:'user'})}catch(e){L.innerHTML='<div class="item"><span class="t"><small>'+esc(e.status===404?t('Run p2update on the server to turn feedback on.'):e.message)+'</small></span></div>';return}
 if(!$('#fblist'))return;if(status==='open'){const c=$('#fbcount');if(c)c.textContent=rs.length?'· '+rs.length:''}
 if(!rs.length){L.innerHTML='<div class="blank" style="padding:28px 16px">'+I('feedback')+'<b>'+(status==='open'?t('No new feedback'):t('Nothing here yet'))+'</b>'+(status==='open'?t('When someone sends feedback, it shows up here.'):'')+'</div>';return}
 const K=Object.fromEntries(FB_KINDS().map(([k,e,l])=>[k,e+' '+l]));
 L.innerHTML=rs.map(r=>{const u=(r.expand||{}).user||USERS.get(r.user);if(u&&u.id&&!USERS.has(u.id))USERS.set(u.id,u);
  return'<div class="fbi"><div class="rephd">'+av(u,'sm')+'<span class="t"><b>'+(u?esc(uname(u)):t('Deleted account'))+vb(u)+'</b><small>'+(u&&u.username?'@'+esc(u.username)+' · ':'')+esc(shortWhen(r.created))+'</small></span><span class="tag fk-'+esc(r.kind)+'">'+esc(K[r.kind]||r.kind)+'</span></div>'+
   '<p class="fbtx">'+esc(r.text)+'</p><small class="fbmeta">'+esc([r.screen,r.device].filter(Boolean).join(' · '))+'</small>'+
   '<div class="repact">'+(u&&u.id?'<button class="btn sm ghost" type="button" data-go="#/p/'+esc(u.id)+'">'+t('Profile')+'</button>':'')+
   (status==='open'?'<button class="btn sm ghost" type="button" data-fd="'+esc(r.id)+'" data-v="done">'+I('check','s')+t('Mark done')+'</button>':'<button class="btn sm ghost" type="button" data-fd="'+esc(r.id)+'" data-v="open">'+t('Move back to new')+'</button>')+
   '<button class="btn sm ghost" type="button" data-fx="'+esc(r.id)+'">'+I('trash','s')+t('Delete')+'</button></div></div>'}).join('');
 L.querySelectorAll('[data-fd]').forEach(b=>b.onclick=()=>busy(b,async()=>{try{await edit('feedback',b.dataset.fd,{status:b.dataset.v});adminFeedback(box,status)}catch(e){toast(e.message)}}));
 L.querySelectorAll('[data-fx]').forEach(b=>b.onclick=async()=>{if(!await confirmBox(t('Delete this feedback?'),''))return;try{await kill('feedback',b.dataset.fx);adminFeedback(box,status)}catch(e){toast(e.message)}})}
// new feedback while the Admin screen is open
function fbLive(){const box=$('#admfb');if(box&&box.dataset.w)adminFeedback(box,box.dataset.st||'open')}
