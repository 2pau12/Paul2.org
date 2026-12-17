/* The companion sites can request a user-approved action. Private keys never leave Messenger. */
const P2Services=(()=>{
 const words={
 en:['Message yourself','Approve in Paul2','Send this encrypted message on','Share the calendar with Athena?','Only calendar dates, titles and times are shared.','Approve','Return to the companion site after approving.','Sign in to the same Paul2 account and link this device first.','Add these study sessions to your calendar?'],
 nl:['Bericht aan jezelf','Goedkeuren in Paul2','Verstuur dit versleutelde bericht op','Agenda delen met Athena?','Alleen agendadatums, titels en tijden worden gedeeld.','Goedkeuren','Keer na goedkeuring terug naar de andere site.','Meld je aan met hetzelfde Paul2-account en koppel eerst dit apparaat.','Deze studiesessies aan je agenda toevoegen?'],
 fr:['Message à soi-même','Approuver dans Paul2','Envoyer ce message chiffré le','Partager le calendrier avec Athena ?','Seuls les dates, titres et horaires sont partagés.','Approuver','Retournez au site après avoir approuvé.','Connectez-vous au même compte Paul2 et associez cet appareil.','Ajouter ces séances au calendrier ?'],
 de:['Nachricht an dich selbst','In Paul2 bestätigen','Diese verschlüsselte Nachricht senden am','Kalender mit Athena teilen?','Nur Termine, Titel und Zeiten werden geteilt.','Bestätigen','Kehre nach der Bestätigung zur anderen Website zurück.','Melde dich beim selben Paul2-Konto an und verknüpfe dieses Gerät.','Diese Lernzeiten zum Kalender hinzufügen?'],
 ro:['Mesaj către tine','Aprobă în Paul2','Trimite acest mesaj criptat la','Partajezi calendarul cu Athena?','Se partajează doar datele, titlurile și orele.','Aprobă','Revino pe site după aprobare.','Conectează-te la același cont Paul2 și asociază dispozitivul.','Adaugi aceste sesiuni în calendar?'],
 it:['Messaggio a te stesso','Approva in Paul2','Invia questo messaggio crittografato il','Condividere il calendario con Athena?','Vengono condivisi solo date, titoli e orari.','Approva','Torna al sito dopo aver approvato.','Accedi allo stesso account Paul2 e collega prima il dispositivo.','Aggiungere queste sessioni al calendario?']};
 const w=i=>(words[LANG]||words.en)[i];
 const selfRow=()=>'<button class="row" type="button" data-go="#/u/'+meId()+'">'+sav(me())+'<span class="mid"><span class="nm">'+esc(w(0))+'</span></span></button>';
 const origin=()=>['kronos','athena'].includes(ROUTE.id)?'https://'+ROUTE.id+'.paul2.org':'';
 let pending=false;
 function open(el){
  el.innerHTML='<div class="empty"><div class="card"><h2>'+esc(w(1))+'</h2><p>'+esc(w(6))+'</p></div></div>';
  if(origin()&&window.opener&&!pending)window.opener.postMessage({type:'p2-service-ready'},origin())
 }
 addEventListener('message',async event=>{
  const d=event.data||{},o=origin(),op=window.opener;
  if(!o||event.origin!==o||event.source!==op||ROUTE.view!=='service'||d.type!=='p2-service-request'||!me()||pending)return;
  if(!/^[a-z0-9-]{15,80}$/.test(d.nonce||''))return;
  const reply=(value)=>op.postMessage({type:'p2-service-result',nonce:d.nonce,...value},o);
  if(d.uid!==meId()||!me().verified||Link.needed()){reply({error:w(7)});return}
  pending=true;const who=meId();
  try{
   if(o.includes('kronos.')&&d.action==='schedule'){
    const text=String(d.text||''),to=String(d.to||''),due=Number(d.due);
    if(!text.trim()||text.length>1400||!Number.isSafeInteger(due)||due<Date.now()+30000)throw Error();
    const contacts=await Friends.list();
    if(to!==who&&!contacts.some(p=>p.id===to))throw Error();
    const dest=to===who?me():await one('users',to);
    if(!await confirmBox(w(2)+' '+new Date(due).toLocaleString(LOC()),uname(dest)+'\n\n'+text,w(5)))throw Error();
    if(meId()!==who)throw Error();
    const key=await E2E.key(),pub=to===who?key.pub:(await one('users',to)).pubkey;
    if(!pub)throw Error();
    const envelope=await E2E.seal(text,pub);
    const r=await req('/api/p2/kronos',{body:{action:'schedule',to,due,envelope}});
    reply({ok:true,id:r.id})
   }else if(o.includes('athena.')&&d.action==='calendar'){
    if(!await confirmBox(w(3),w(4),w(5)))throw Error();
    const rows=await all('calendar_events',{sort:'id'}),events=[],overrides=new Map();let url='',partial=false;
    for(const row of rows)try{
      const data=JSON.parse(await E2E.open(row.payload));if(!data){partial=true;continue}
      if(row.planner)url=data.url||'';else if(data.sourceId&&data.changes)overrides.set(data.sourceId,data.changes);
      else if(data.start&&data.end&&!data.todo)events.push(data)
    }catch{partial=true}
    if(!url)try{const saved=LS.get('p2m-planner-'+who);if(saved)url=await E2E.open(saved)}catch{partial=true}
    if(url)try{const feed=await req('/api/p2/planner',{body:{url}});if(feed.plannerError)throw Error();for(const item of feed.events||[])if(item.start&&!item.task&&!overrides.get(item.sourceId)?.hidden)events.push({...item,...overrides.get(item.sourceId)})}catch{partial=true}
    if(meId()!==who)throw Error();
    reply({ok:true,partial,events:events.filter(x=>x.start&&x.end).map(x=>({title:String(x.title||'').slice(0,160),start:x.start,end:x.end,allDay:!!x.allDay})).slice(0,2000)})
   }else if(o.includes('athena.')&&d.action==='plan'){
    // Athena sends its whole upcoming plan: new sessions are added, moved ones updated, dropped ones removed.
    const plan=Array.isArray(d.plan)?d.plan:null,remove=Array.isArray(d.remove)?d.remove:[],okId=x=>/^[a-z0-9]{15}$/.test(x||''),okT=x=>/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x);
    if(!plan||plan.length+remove.length===0||plan.length>300||remove.length>300||remove.some(x=>!okId(x))||plan.some(x=>!okId(x.id)||!x.title||!okT(x.start)||!okT(x.end)||!(x.end>x.start)))throw Error();
    if(!await confirmBox(w(8),plan.length+' × Athena'+(remove.length?' · −'+remove.length:''),w(5)))throw Error();
    let added=0,removed=0;const pub=(await E2E.key()).pub;
    const mine=async id=>{try{const r=await one('calendar_events',id);if(r.user!==who)return null;const data=JSON.parse(await E2E.open(r.payload));return data&&/^Athena/.test(data.notes||'')?r:null}catch{return null}};
    for(const x of plan){if(meId()!==who)break;
     const payload=await E2E.seal(JSON.stringify({title:String(x.title).slice(0,160),start:x.start,end:x.end,allDay:false,location:'',notes:('Athena · '+String(x.notes||'')).slice(0,600),color:'#2b5cff'}),pub);
     try{await make('calendar_events',{id:x.id,user:who,payload})}catch(err){if(!await mine(x.id))throw err;await edit('calendar_events',x.id,{payload})}added++}
    for(const id of remove){if(meId()!==who)break;if(await mine(id)){await kill('calendar_events',id);removed++}}
    reply({ok:true,added,removed})
   }else throw Error()
  }catch(e){reply({error:e.message||w(7)})}finally{pending=false}
 });
 return {open,selfRow,w}
})();
