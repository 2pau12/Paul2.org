/* ================= Notifications (Paul2, Dec 21: "a notifications window too at the bottom", like X) =================
   One list of what needs you: friend requests, missed calls, reminders that are due and messages from Nefima.
   Nothing new is stored: it is built from what the app already loads (S.reqs, S.calls, REM.list, S.notices). */
const Notif=(()=>{
 const words={
  en:['Notifications','sent you a friend request','Missed call','Missed video call','Reminder','Message from Nefima','Nothing new','Friend requests, missed calls and reminders show up here.','Accept','Open','The Nefima team answered you'],
  nl:['Meldingen','stuurde je een vriendschapsverzoek','Gemiste oproep','Gemiste video-oproep','Herinnering','Bericht van Nefima','Niets nieuws','Vriendschapsverzoeken, gemiste oproepen en herinneringen komen hier.','Accepteren','Openen','Het Nefima-team heeft je geantwoord'],
  fr:['Notifications','t’a envoyé une demande d’ami','Appel manqué','Appel vidéo manqué','Rappel','Message de Nefima','Rien de nouveau','Les demandes d’ami, appels manqués et rappels apparaissent ici.','Accepter','Ouvrir','L’équipe Nefima t’a répondu'],
  de:['Mitteilungen','hat dir eine Freundschaftsanfrage geschickt','Verpasster Anruf','Verpasster Videoanruf','Erinnerung','Nachricht von Nefima','Nichts Neues','Freundschaftsanfragen, verpasste Anrufe und Erinnerungen erscheinen hier.','Annehmen','Öffnen','Das Nefima-Team hat dir geantwortet'],
  ro:['Notificări','ți-a trimis o cerere de prietenie','Apel ratat','Apel video ratat','Memento','Mesaj de la Nefima','Nimic nou','Cererile de prietenie, apelurile ratate și mementourile apar aici.','Acceptă','Deschide','Echipa Nefima ți-a răspuns'],
  it:['Notifiche','ti ha inviato una richiesta di amicizia','Chiamata persa','Videochiamata persa','Promemoria','Messaggio da Nefima','Niente di nuovo','Le richieste di amicizia, le chiamate perse e i promemoria compaiono qui.','Accetta','Apri','Il team Nefima ti ha risposto']};
 const w=i=>(words[LANG]||words.en)[i];
 // the number on the bell: friend requests to me, missed calls not seen yet, messages from Nefima, support answers not read yet
 const supNew=()=>{try{return Sup.list.filter(Sup.unread)}catch(e){return[]}};
 const count=()=>S.reqs.filter(r=>r.to===meId()).length+(S.missed||0)+(S.notices||[]).length+Math.min((S.convs.get(OFFKEY)||{}).unread||0,(S.ann||[]).length)+supNew().length;
 function items(){
  const out=[];
  for(const r of S.reqs.filter(r=>r.to===meId())){const u=USERS.get(r.from);if(u)out.push({at:r.created,html:row(av(u),'<b>'+esc(uname(u))+'</b> '+esc(w(1)),r.created,'<button class="btn sm" type="button" data-acc="'+r.id+'">'+esc(w(8))+'</button>','#/p/'+u.id)})}
  for(const c of (S.calls||[]).filter(c=>c.from!==meId()&&!c.answered&&c.ended).slice(0,30)){const g=c.group&&S.groups.get(c.group),u=g?null:USERS.get(c.from);
   out.push({at:c.created,html:row(g?gav(g):av(u),'<b>'+esc(g?g.name:uname(u))+'</b> · '+esc(w(c.video?3:2)),c.created,'',g?'#/g/'+g.id:u?'#/u/'+u.id:'#/calls')})}
  for(const x of REM.list.filter(x=>!x.done&&Rem.due(x))){const k=String(x.chat||''),cv=S.convs.get(k);
   out.push({at:x.at,html:row('<span class="av nbadge">'+I('clock')+'</span>','<b>'+esc(w(4))+'</b>'+(cv?' · '+esc(convName(cv)):''),x.at,'','#/'+k.replace(':','/'))})}
  // an answer from support: the Support button is only in Settings now, so an answer has to show up here
  for(const f of supNew())out.push({at:f.last||f.created,html:row('<span class="av nbadge">'+I('feedback')+'</span>','<b>'+esc(w(10))+'</b><span class="ntext">'+esc(String(f.text||'').slice(0,120))+'</span>',f.last||f.created,'','#/support/'+f.id)});
  for(const a of (S.ann||[]).slice(0,10))out.push({at:a.created,html:row(officialAv(''),'<b>Nefima</b>'+VB+'<span class="ntext">'+esc(String(a.text||'').slice(0,240))+'</span>',a.created,'','#/o/nefima')});
  for(const n of S.notices||[])out.push({at:n.created,html:row(officialAv(''),'<b>'+esc(w(5))+'</b><span class="ntext">'+esc(noticeText(n.text))+'</span>',n.created,'','',n.id)});
  return out.sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')))}
 function row(pic,text,at,end,go,notice){
  return'<div class="row nrow"'+(go?' data-go="'+esc(go)+'" role="button" tabindex="0"':notice?' data-notice="'+esc(notice)+'" role="button" tabindex="0"':'')+'>'+pic+'<span class="mid"><span class="ntxt">'+text+'</span><span class="sub"><span>'+esc(at?shortWhen(at):'')+'</span></span></span>'+(end?'<span class="end">'+end+'</span>':'')+'</div>'}
 async function list(el){
  el.innerHTML='<div class="shead"><h1>'+esc(w(0))+'</h1></div><div class="sbody" id="nlist">'+skeleton()+'</div>';fitHead(el);
  // missed calls count as seen once this page is open, like on the Calls page
  try{if(!S.calls||Date.now()-(S.callsAt||0)>3e4){const r=await CallAPI.history();S.calls=r.items||[];S.callsAt=Date.now()}
   await Promise.all(S.calls.map(c=>c.from&&c.from!==meId()?user(c.from):0))}catch(e){}
  S.missed=0;LS.set('p2m-callseen',new Date().toISOString());badges();
  if(ROUTE.tab!=='notifications')return;const box=$('#nlist');if(!box)return;
  const all=items();
  const oc=S.convs.get(OFFKEY);if(oc&&oc.unread&&oc.last)markRead(OFFKEY,oc.last.created);
  box.innerHTML=all.length?all.map(x=>x.html).join(''):'<div class="blank">'+I('bell')+'<b>'+esc(w(6))+'</b>'+esc(w(7))+'</div>';
  box.querySelectorAll('[data-acc]').forEach(b=>b.onclick=e=>{e.stopPropagation();busy(b,async()=>{try{await Friends.accept(b.dataset.acc);await Promise.all([loadReqs(),loadFriends()]);badges();list(el)}catch(err){toast(err.message)}})});
  box.querySelectorAll('[data-notice]').forEach(b=>b.onclick=async()=>{try{await kill('notices',b.dataset.notice)}catch(e){}S.notices=S.notices.filter(n=>n.id!==b.dataset.notice);badges();list(el)});
  box.querySelectorAll('[data-go][role=button]').forEach(b=>b.onkeydown=e=>{if(e.key==='Enter')go(b.dataset.go)})}
 return{list,count,w}})();
