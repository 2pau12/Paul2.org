/* The companion sites can request a user-approved action. Private keys never leave Messenger. */
const P2Services=(()=>{
 const words={
 en:['Message yourself','Approve in Paul2','Send this encrypted message on','Share your calendar with Plan?','Plan sees your events, to-dos and linked calendars (Smartschool, Google, Outlook: titles, times, places and short notes) to plan around them.','Approve','Return to the companion site after approving.','Sign in to the same Paul2 account and link this device first.','Add these study sessions to your calendar?','Remove Plan’s study sessions from your calendar?'],
 nl:['Bericht aan jezelf','Goedkeuren in Paul2','Verstuur dit versleutelde bericht op','Je agenda delen met Plan?','Plan ziet je afspraken, taken en gekoppelde agenda’s (Smartschool, Google, Outlook: titels, tijden, plaatsen en korte notities) om je planning erop af te stemmen.','Goedkeuren','Keer na goedkeuring terug naar de andere site.','Meld je aan met hetzelfde Paul2-account en koppel eerst dit apparaat.','Deze studiesessies aan je agenda toevoegen?','De studiemomenten van Plan uit je agenda verwijderen?'],
 fr:['Message à soi-même','Approuver dans Paul2','Envoyer ce message chiffré le','Partager votre calendrier avec Plan ?','Plan voit vos événements, tâches et calendriers liés (Smartschool, Google, Outlook : titres, horaires, lieux et courtes notes) pour planifier autour.','Approuver','Retournez au site après avoir approuvé.','Connectez-vous au même compte Paul2 et associez cet appareil.','Ajouter ces séances au calendrier ?','Retirer les séances d’étude de Plan de ton calendrier ?'],
 de:['Nachricht an dich selbst','In Paul2 bestätigen','Diese verschlüsselte Nachricht senden am','Deinen Kalender mit Plan teilen?','Plan sieht deine Termine, Aufgaben und verknüpften Kalender (Smartschool, Google, Outlook: Titel, Zeiten, Orte und kurze Notizen), um darum herum zu planen.','Bestätigen','Kehre nach der Bestätigung zur anderen Website zurück.','Melde dich beim selben Paul2-Konto an und verknüpfe dieses Gerät.','Diese Lernzeiten zum Kalender hinzufügen?','Die Lerneinheiten von Plan aus deinem Kalender entfernen?'],
 ro:['Mesaj către tine','Aprobă în Paul2','Trimite acest mesaj criptat la','Partajezi calendarul tău cu Plan?','Plan vede evenimentele, sarcinile și calendarele conectate (Smartschool, Google, Outlook: titluri, ore, locuri și note scurte) ca să planifice în jurul lor.','Aprobă','Revino pe site după aprobare.','Conectează-te la același cont Paul2 și asociază dispozitivul.','Adaugi aceste sesiuni în calendar?','Elimini sesiunile de studiu Plan din calendar?'],
 it:['Messaggio a te stesso','Approva in Paul2','Invia questo messaggio crittografato il','Condividere il tuo calendario con Plan?','Plan vede i tuoi eventi, le attività e i calendari collegati (Smartschool, Google, Outlook: titoli, orari, luoghi e brevi note) per pianificare intorno ad essi.','Approva','Torna al sito dopo aver approvato.','Accedi allo stesso account Paul2 e collega prima il dispositivo.','Aggiungere queste sessioni al calendario?','Rimuovere le sessioni di studio di Plan dal calendario?']};
 const w=i=>(words[LANG]||words.en)[i];
 const selfRow=()=>'<button class="row" type="button" data-go="#/u/'+meId()+'">'+sav(me())+'<span class="mid"><span class="nm">'+esc(w(0))+'</span></span></button>';
 const origin=()=>ROUTE.id==='athena'?'https://api.paul2.org':'';
 let pending=false;
 // Study sessions Plan put in the calendar: 'Plan · ' in their notes (before Dec 20: 'Athena · ').
 const PLAN_NOTE=/^(Athena|Plan · )/;
 function open(el){
  el.innerHTML='<div class="empty"><div class="card"><h2>'+esc(w(1))+'</h2><p>'+esc(w(6))+'</p></div></div>';
  if(origin()&&window.opener&&!pending)window.opener.postMessage({type:'p2-service-ready'},origin())
 }
 addEventListener('message',async event=>{
  const d=event.data||{},o=origin(),op=window.opener;
  if(!o||event.origin!==o||event.source!==op||ROUTE.view!=='service'||d.type!=='p2-service-request'||!me()||pending)return;
  if(!/^[a-z0-9-]{15,80}$/.test(d.nonce||''))return;
  const reply=(value)=>op.postMessage({type:'p2-service-result',nonce:d.nonce,...value},o);
  if(d.uid!==meId()){reply({error:w(7)});return}
  try{reply(await act(d,meId()))}catch(e){reply({error:e.message||w(7)})}
 });
 // Plan (inside paul2.org) and the old companion window share these actions. Each one asks the person first.
 async function act(d,who){
  if(who!==meId()||!me()?.verified||Link.needed())throw Error(w(7));
  if(pending)throw Error('');
  pending=true;
  try{
   if(d.action==='calendar'){
     // The whole calendar, so Athena can plan around it: own events, to-dos, and Smartschool lessons, tests and homework.
    if(!await confirmBox(w(3),w(4),w(5)))throw Error('');
    const rows=await all('calendar_events',{sort:'id'}),events=[],overrides=new Map(),done=new Set();let url='',feeds=null,partial=false;
    const two=n=>String(n).padStart(2,'0'),local=v=>{if(typeof v!=='string'||!v)return '';if(/^\d{4}-\d\d-\d\d$/.test(v))return v;const t=new Date(v);return isNaN(t)?'':t.getFullYear()+'-'+two(t.getMonth()+1)+'-'+two(t.getDate())+'T'+two(t.getHours())+':'+two(t.getMinutes())};
    for(const row of rows)try{
      const data=JSON.parse(await E2E.open(row.payload));if(!data){partial=true;continue}
      if(row.planner){url=data.url||'';if(Array.isArray(data.feeds))feeds=data.feeds}else if(data.sourceId&&data.changes)overrides.set(data.sourceId,data.changes);
      else if(data.todo){if(data.done){if(data.ref)done.add(data.ref)}else if(data.title)events.push({...data,id:row.id,kind:'todo',src:'paul2',start:data.due||'',end:''})}
      else if(data.start&&data.end)events.push({...data,id:row.id,kind:PLAN_NOTE.test(data.notes||'')?'athena':'event',src:'paul2'})
    }catch{partial=true}
    // Linked feeds: Smartschool, and Google or Outlook calendars where the student linked them (one after another).
    if(!feeds)try{const saved=LS.get('p2m-feeds-'+who);if(saved)feeds=JSON.parse(await E2E.open(saved))}catch{}
    if(!feeds&&!url)try{const saved=LS.get('p2m-planner-'+who);if(saved)url=await E2E.open(saved)}catch{partial=true}
    if(!Array.isArray(feeds)||!feeds.length)feeds=url?[{kind:'smartschool',url}]:[];
    for(const f of feeds.slice(0,5))try{
     const src=['google','outlook'].includes(f?.kind)?f.kind:'smartschool',feed=await req('/api/p2/planner',{body:{url:f.url}});if(feed.plannerError)throw Error();
     for(const item of feed.events||[]){const ch=overrides.get(item.sourceId);if(ch?.hidden||done.has(item.sourceId))continue;events.push({...item,...ch,id:item.sourceId,kind:item.task||(item.allDay||src!=='smartschool'?'event':'lesson'),src})}
    }catch{partial=true}
    if(meId()!==who)throw Error();
    // local() reads stored text, so the window is built from today's date here (a Date gave '' and dropped every event).
    const day=t=>t.getFullYear()+'-'+two(t.getMonth()+1)+'-'+two(t.getDate()),from=day(new Date(Date.now()-14*864e5)),to=day(new Date(Date.now()+200*864e5));
    const list=events.map(x=>({id:String(x.id||'').slice(0,80),title:String(x.title||'').slice(0,160),start:local(x.start),end:local(x.end),allDay:!!x.allDay,kind:x.kind,src:x.src,
      loc:String(x.location||'').slice(0,120),notes:x.kind==='athena'?'':String(x.notes||'').replace(/\s+/g,' ').trim().slice(0,300)}))
     .filter(x=>x.title&&(x.start?x.start.slice(0,10)<=to&&(x.end||x.start).slice(0,10)>=from:['todo','homework','test'].includes(x.kind)))
     .sort((a,b)=>(a.start||'9').localeCompare(b.start||'9'));
    return {ok:true,partial,events:list.slice(0,3000)}
   }else if(d.action==='plan'){
    // Athena sends its whole upcoming plan: new sessions are added, moved ones updated, dropped ones removed.
    const plan=Array.isArray(d.plan)?d.plan:null,remove=Array.isArray(d.remove)?d.remove:[],okId=x=>/^[a-z0-9]{15}$/.test(x||''),okT=x=>/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x);
    if(!plan||plan.length+remove.length===0||plan.length>300||remove.length>300||remove.some(x=>!okId(x))||plan.some(x=>!okId(x.id)||!x.title||!okT(x.start)||!okT(x.end)||!(x.end>x.start)))throw Error();
    if(!await confirmBox(plan.length?w(8):w(9),plan.length?plan.length+' × Plan'+(remove.length?' · −'+remove.length:''):'−'+remove.length+' × Plan',w(5)))throw Error('');
    let added=0,removed=0;const pub=(await E2E.key()).pub;
    const mine=async id=>{try{const r=await one('calendar_events',id);if(r.user!==who)return null;const data=JSON.parse(await E2E.open(r.payload));return data&&PLAN_NOTE.test(data.notes||'')?r:null}catch{return null}};
    for(const x of plan){if(meId()!==who)break;
     const payload=await E2E.seal(JSON.stringify({title:String(x.title).slice(0,160),start:x.start,end:x.end,allDay:false,location:'',notes:('Plan · '+String(x.notes||'')).slice(0,600),color:'#2b5cff'}),pub);
     try{await make('calendar_events',{id:x.id,user:who,payload})}catch(err){if(!await mine(x.id))throw err;await edit('calendar_events',x.id,{payload})}added++}
    for(const id of remove){if(meId()!==who)break;if(await mine(id)){await kill('calendar_events',id);removed++}}
    return {ok:true,added,removed}
   }else throw Error(w(7))
  }finally{pending=false}
 }
 return {open,selfRow,w,act}
})();
