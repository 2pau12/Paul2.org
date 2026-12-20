/* Paul2 calendar: timed instants, or local dates with an exclusive end. */
const Cal=(()=>{
 const pad=n=>String(n).padStart(2,'0'), date=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),
  time=d=>pad(d.getHours())+':'+pad(d.getMinutes()),local=d=>date(d)+'T'+time(d),
  read=v=>new Date(v.length===10?v+'T00:00':v), add=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n),
  fmt=(d,o)=>d.toLocaleDateString(LOC(),o), col='calendar_events', link=()=>'p2m-planner-'+meId(), feedsKey=()=>'p2m-feeds-'+meId();
 let weekly=false,day,root,uid,events=[],school=[],feeds=[],seq=0,err='',loading=false;
 let clockTimer,planner=null,snapshot='',checking=false;
 const fingerprint=rows=>JSON.stringify(rows.map(r=>[r.id,r.payload,r.notifyAt]));
 async function checkCalendar(){
  const n=seq;
  if(!current(n)||document.hidden||loading||checking||$('#scrim')||root.querySelector(':active'))return;
  checking=true;
  try{
   const rows=await all(col,{sort:'id'});
   if(current(n)&&!root.querySelector(':active')&&!$('#scrim')&&fingerprint(rows)!==snapshot)await reload(true,rows)
  }catch{}finally{checking=false}
 }
 window.addEventListener('focus',checkCalendar);
 window.addEventListener('online',checkCalendar);
 document.addEventListener('visibilitychange',checkCalendar);
 setInterval(checkCalendar,15000);
 // One encrypted row holds every linked feed. `url` stays the first feed so older readers keep working.
 async function storePlanner(list){
  const owner=meId(),n=seq;
  if(!await Media.caps('plannerSync'))return;
  if(!current(n))throw Error();
  const payload=await E2E.seal(JSON.stringify({url:list[0]?.url||'',feeds:list.map(f=>({kind:f.kind,url:f.url}))}),(await E2E.key()).pub);
  if(!current(n))throw Error();
  const result=planner?await edit(col,planner.id,{payload}):await make(col,{user:owner,planner:true,payload});
  if(!current(n))throw Error();
  planner=result
 }
 function reset(){feeds=[];planner=null;snapshot="";clearTimeout(clockTimer);seq++;root=null;events=[];school=[];day=null;uid=null;err='';loading=false}
 function current(n){return n===seq&&uid===meId()&&root?.isConnected}
 async function open(el){
  reset();uid=meId();weekly=LS.get('p2m-week-'+uid)===true;day=add(new Date(),0);
  el.innerHTML='<section class="cal"></section>';root=el.firstChild;
  await reload();
  if(root===el.firstChild&&Hub.draft){const d=Hub.draft;Hub.draft=null;if(d.owner===uid)editor(d.event)}
  if(root===el.firstChild&&ROUTE.id==='tasks')return showTasks();
  if(root===el.firstChild&&ROUTE.id==='links')return connect();
  if(root===el.firstChild&&ROUTE.id){
   const e=combined().find(e=>e.id===ROUTE.id);
   if(e){jump(e.start);e.school?details(e):editor(e)}
  }
 }
 const kinds={smartschool:'Smartschool',google:'Google Calendar (Gmail)',outlook:'Outlook'};
 function label(f){
  const same=feeds.filter(x=>x.kind===f.kind);
  return kinds[f.kind]+(same.length>1?' '+(same.indexOf(f)+1):'')
 }
 function plannerError(code,kind='smartschool',name=kinds[kind]){
  const school=kind==='smartschool';
  const messages={
   link:school?t('Copy the full Planner ICS link, not the Planner page.'):kind==='google'?t('Copy the Secret address in iCal format from Google Calendar settings.'):t('Copy the ICS link from Outlook’s Publish a calendar settings.'),
   expired:school?t('Smartschool declined this link. Create a new ICS profile.'):kind==='google'?t('Google declined this link. Copy the secret address again.'):t('Outlook declined this link. Publish the calendar again and copy the new ICS link.'),
   busy:school?t('Smartschool did not respond. Try again in a minute.'):t('{n} did not respond. Try again in a minute.',{n:name}),
   size:school?t('Select fewer items in the ICS profile.'):t('This calendar is too big to import.'),
   format:t('The link did not return a readable calendar.'),storage:t('Cannot save the link on this device.'),
   limit:t('You can link up to 5 calendars.'),twice:t('This calendar is already linked.'),
   server:t('Planner service unavailable. Check the Paul2 server update.')};
  return messages[code]||messages.server
 }
 // Only private iCal links from these hosts are accepted; the server checks them again.
 function feedURL(value){
  const text=value.trim().replace(/[\u200b-\u200d\ufeff]/g,'').replace(/^webcal:/i,'https:').replace(/^(?!https:)/i,'https://');
  let m=text.match(/^https:\/\/([a-z0-9-]{1,63}\.smartschool\.be)(\/planner\/sync\/ics\/[\w-]+\/[\w-]+(?:\.ics)?\/?)(?:[?#].*)?$/i);
  if(m)return {kind:'smartschool',url:'https://'+m[1].toLowerCase()+m[2]};
  m=text.match(/^https:\/\/(?:calendar|www)\.google\.com(\/calendar\/ical\/(?!\.\.?\/)[\w.%@+-]{1,200}\/(?:private-[0-9a-f]{16,64}|public)\/basic\.ics)(?:[?#].*)?$/i);
  if(m)return {kind:'google',url:'https://calendar.google.com'+m[1]};
  m=text.match(/^https:\/\/(outlook\.live\.com|outlook\.office365\.com|outlook\.office\.com)(\/owa\/calendar(?:\/(?!\.\.?\/)[\w.%@+=-]{1,200}){2,4}\/(?:calendar|reachcalendar)\.ics)(?:[?#].*)?$/i);
  if(m)return {kind:'outlook',url:'https://'+m[1].toLowerCase()+m[2]};
  throw {planner:'link'}
 }
 function feedList(value){
  const list=[];
  for(const item of Array.isArray(value?.feeds)?value.feeds:value?.url?[{url:value.url}]:[]){
   try{const f=feedURL(String(item?.url||''));if(!list.some(x=>x.url===f.url))list.push(f)}catch{}
  }
  return list.slice(0,5)
 }
 async function feed(f){
  const r=await req('/api/p2/planner',{body:{url:f.url}});
  if(r.plannerError||!Array.isArray(r.events))throw {planner:r.plannerError||'server'};
  const source=label(f);
  return {skipped:r.skipped,events:r.events.map(e=>({...e,title:e.title||source,school:true,feed:f.url,kind:f.kind,source}))}
 }
 // Read every feed one after another; a feed that fails keeps the events it showed before.
 async function readFeeds(list,n){
  const next=[],problems=[];let skipped=false;
  for(const f of list){
   try{const r=await feed(f);if(!current(n))return;next.push(...r.events);skipped||=!!r.skipped}
   catch(_){
    if(!current(n))return;
    next.push(...school.filter(e=>e.feed===f.url));
    problems.push((list.length>1?label(f)+': ':'')+plannerError(_.status===429?'busy':_.planner,f.kind,label(f)))
   }
  }
  return {next,problem:problems.join(' ')||(skipped?t('Some calendar entries could not be imported.'):'')}
 }
 async function cacheFeeds(list){
  const pub=(await E2E.key()).pub;
  const first=list[0]?await E2E.seal(list[0].url,pub):null,all=list.length?await E2E.seal(JSON.stringify(list),pub):null;
  LS.set(link(),first);LS.set(feedsKey(),all);
  if(LS.get(feedsKey())!==all)throw {planner:'storage'}
 }
 async function reload(refreshSchool=true,found){
  const scroll=found&&$(".calbody",root)?.scrollTop;
  const n=++seq;loading=true;err='';draw();
  try{
   if(!await Media.caps('calendar'))throw Error();
   const rows=found||await all(col,{sort:'id'});if(!current(n))return;
   const list=[];
   planner=rows.find(row=>row.planner)||null;
   let linked=null;
   if(planner){
    const value=JSON.parse(await E2E.open(planner.payload));
    if(!current(n))return;
    if(typeof value?.url!=='string'){err=t('Some events could not be decrypted.');school=[];linked=[]}
    else{linked=feedList(value);await cacheFeeds(linked);if(!current(n))return}
   }else{
    try{
     const cached=LS.get(feedsKey()),legacy=LS.get(link());
     linked=cached?JSON.parse(await E2E.open(cached)):legacy?[{url:await E2E.open(legacy)}]:[];
     linked=feedList({feeds:linked})
    }catch{linked=[]}
    if(!current(n))return
   }
   feeds=linked;
   for(const row of rows){
    if(row.planner)continue;
    let data;
    try{data=JSON.parse(await E2E.open(row.payload))}catch{}
    if(!current(n))return;
    if(data?.todo||data?.colors||(data?.start&&data.end)||(data?.sourceId&&data.changes))list.push({...data,id:row.id,notifyAt:row.notifyAt||0,school:false});else err=t('Some events could not be decrypted.')
   }
   events=list;
   snapshot=fingerprint(rows);
   if(feeds.length&&refreshSchool){
    draw();
    try{
     if(!planner)await storePlanner(feeds);
     if(!current(n))return;
     const r=await readFeeds(feeds,n);if(!r||!current(n))return;
     school=r.next;err=r.problem;await reconcile(r.next)
    }catch(_){if(current(n))err=plannerError(_.planner)}
   }else if(!feeds.length)school=[]
  }catch(_){if(current(n))err=t('Calendar unavailable. Try again later.')}
  if(current(n)){loading=false;draw();if(scroll!=null)$('.calbody',root).scrollTop=scroll;if(pending){const spec=pending;pending=null;dispatch(spec)}}
 }
 // Allocate lanes per connected cluster, reusing each lane as soon as it frees up.
 function lanes(items){
  let ends=[],group=[],max=0;
  function finish(){for(const it of group)it.width=ends.length;max=Math.max(max,ends.length);group=[];ends=[]}
  for(const it of items.sort((a,b)=>a.top-b.top||b.bottom-a.bottom)){
   if(ends.every(end=>end<=it.top))finish();
   const free=ends.findIndex(end=>end<=it.top);
   it.lane=free<0?ends.length:free;ends[it.lane]=it.bottom;group.push(it)
  }
  finish();return max
 }
 const palette=[
  ['Red','#e64755','red rood rode rouge rot rote roșu rosu rosso'],
  ['Orange','#ef8524','orange oranje portocaliu arancione'],
  ['Yellow','#e5b414','yellow geel gele jaune gelb gelbe galben giallo'],
  ['Green','#19a671','green groen groene vert verte grün grüne verde'],
  ['Blue','#3975ef','blue blauw blauwe bleu bleue blau blaue albastru blu'],
  ['Indigo','#6155ce','indigo indaco'],
  ['Purple','#aa52cf','purple violet paars paarse lila violett mov viola'],
  ['Pink','#e9539b','pink roze rose rosa roz']
 ];
 const lesson=e=>e.school&&e.kind==='smartschool';
 const validColor=c=>/^#[0-9a-f]{6}$/i.test(c||''),key=e=>e.sourceId||e.id;
 let pending=null,last=null;
 const alarm=e=>e?.lead==null?0:+read(e.start)-e.lead*60000;
 async function reconcile(next){
  const n=seq,byID=new Map(next.map(e=>[e.sourceId,e]));
  for(const row of events){
   if(!current(n))return;
   if(row.changes?.lead==null||row.changes.hidden)continue;
   const source=byID.get(row.sourceId),at=source?alarm({...source,...row.changes}):0;
   const notifyAt=at>Date.now()?at:0;
   if(notifyAt!==row.notifyAt){await edit(col,row.id,{notifyAt});row.notifyAt=notifyAt}
  }
 }
 function dispatch(spec){
  if(spec.uid!==meId())return;
  if(spec.op)return act(spec);
  if(!spec.up)return showColors(spec);
  const items=combined().filter(e=>+read(e.start)>Date.now()).sort((a,b)=>read(a.start)-read(b.start));
  const named=items.filter(e=>e.title&&spec.q.includes(e.title.toLowerCase()));
  let list=named.length?named:spec.lessons&&items.some(lesson)?items.filter(lesson):items;
  if(!list.length)return toast(t('No matching events.'));
  if(last?.uid===uid&&/\b(this|that|it|after that)\b/.test(spec.q)){
   const i=list.findIndex(e=>key(e)===last.key);
   if(i>=0)list=list.slice(i+Number(spec.q.includes('after that')))
  }
  if(!list.length)return toast(t('No matching events.'));
  const pick=e=>{
   last={uid,key:key(e)};
   if(spec.rem)editor({...e,lead:spec.lead??e.lead??30});
   else if(e.school)details(e);else editor(e)
  };
  if(list.length===1||/\b(next|volgende|nächste\w*|prochain\w*|prossim\w*|următor\w*|that|this|it)\b/.test(spec.q))return pick(list[0]);
  const box=sheet(`<h3>${t('Calendar')}</h3>${list.map(e=>`<button class="btn ghost" style="width:100%;margin:4px 0">${esc(e.title)} · ${shortDate(read(e.start))} ${time(read(e.start))}</button>`).join('')}`);
  $$('button.ghost',box).forEach((b,i)=>b.onclick=()=>pick(list[i]))
 }
 function combined(){
  const overrides=new Map(events.filter(e=>e.sourceId).map(e=>[e.sourceId,e]));
  const lessons=school.filter(e=>e.start&&!overrides.get(e.sourceId)?.changes?.hidden).map(original=>{
   const custom=overrides.get(original.sourceId);
   return {...original,...custom?.changes,original,id:custom?.id,school:true}
  });
  const colors=new Map();
  for(const row of events)if(row.colors)for(const [id,value] of Object.entries(row.colors))colors.set(id,value);
  return [...events.filter(e=>!e.todo&&!e.sourceId&&!e.colors),...lessons].map(e=>{
   const value=colors.get(key(e));
   return value&&value[1]>(e.colorAt||0)?{...e,color:value[0],colorAt:value[1]}:e
  })
 }
 function picker(e){
  const value=validColor(e.color)?e.color:'';
  return `<div class="calcolors"><b>${t('Color')}</b><div>
   <button type="button" class="natural" data-color="" aria-label="${t('Default')}">${I('x')}</button>
   ${palette.map(([label,hex])=>`<button type="button" data-color="${hex}" style="--sw:${hex}" title="${t(label)}" aria-label="${t(label)}"></button>`).join('')}
   <input type="color" aria-label="${t('Color')}" value="${value||palette[4][1]}"></div></div>`
 }
 function tasks(){
  const local=events.filter(e=>e.todo),done=new Set(local.filter(e=>e.done).map(e=>e.ref));
  const synced=school.filter(e=>e.task&&!done.has(e.sourceId)).map(e=>({...e,due:e.start,ref:e.sourceId}));
  return [...local.filter(e=>!e.done),...synced].sort((a,b)=>(a.due?+read(a.due):Infinity)-(b.due?+read(b.due):Infinity))
 }
 async function writeTask(record,previous,box){
  const n=seq,id=uid;
  if(!current(n)||!box.isConnected)return;
  try{
   const payload=await E2E.seal(JSON.stringify({todo:true,...record}),(await E2E.key()).pub);
   if(!current(n)||!box.isConnected)return;
   if(previous?.id)await edit(col,previous.id,{payload});
   else await make(col,{user:id,payload});
   if(!current(n))return;
   await reload(false);
   if(box.isConnected&&uid===id)showTasks()
  }catch(_){toast(t('Calendar unavailable. Try again later.'))}
 }
 function showTasks(){
  const items=tasks(),hidden=events.filter(e=>e.changes?.hidden);
  let previous;
  const box=sheet(`<h3>${t('To-do list')}</h3>
   <div class="taskactions"><button class="btn ghost sm" id="taskask">${I('thaleon')} ${t('Ask Thaleon')}</button><button class="btn sm" id="newtask">${I('plus')} ${t('New task')}</button></div>
   <div class="tasklist">${items.map(e=>{
    const d=e.due?read(e.due):null;
    const group=d?date(d):'';
    const heading=group===previous?'':`<h4 class="taskday">${d?fmt(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'}):t('No due date')}</h4>`;
    previous=group;
    return `${heading}<div class="taskrow"><input type="checkbox" aria-label="${esc(e.title)}"><button>
     <small>${e.school?esc(e.source)+' · ':''}${e.task==='test'?t('Test'):e.task==='homework'?t('Homework'):t('Task')}</small>
     <b>${esc(e.title)}</b>${d?'<time>'+(e.due.length>10?time(d):t('All day'))+'</time>':''}
     <span>${esc([e.location,e.notes,e.extra].filter(Boolean).join('\n'))}</span></button></div>`
   }).join('')||'<p>'+t('All caught up!')+'</p>'}</div>
   ${hidden.length?`<details><summary>${t('Hidden lessons')}</summary>${hidden.map(e=>`<button class="btn ghost sm restoretask">${t('Restore')} · ${esc(school.find(x=>x.sourceId===e.sourceId)?.title||t('Linked calendar'))}</button>`).join('')}</details>`:''}`);
  $('#newtask',box).onclick=()=>taskForm({});
  $('#taskask',box).onclick=()=>ask('',new Date(),true);
  $$('.taskrow',box).forEach((row,i)=>{
   const e=items[i],check=$('input',row);
   $('button',row).onclick=()=>e.school?details(e):taskForm(e);
   check.onchange=async()=>{
    for(const input of $$('input',box))input.disabled=true;
    await writeTask({done:true,ref:e.ref||''},e,box);
    if(box.isConnected){check.checked=false;for(const input of $$('input',box))input.disabled=false}
   }
  });
  $$('.restoretask',box).forEach((b,i)=>b.onclick=()=>persist(hidden[i],null,box).catch(()=>toast(t('Something went wrong.'))))
 }
 function taskForm(e){
  const box=sheet(`<h3>${e.id?t('Edit'):t('New task')}</h3><form class="calform">
   <label>${t('Title')}<input class="in" name="titleText" maxlength="160" required value="${esc(e.title)}"></label>
   <label>${t('Due date')}<input class="in" type="date" name="due" value="${e.due?date(read(e.due)):''}"></label>
   <label>${t('Due time')}<input class="in" type="time" name="dueTime" value="${e.due?.length>10?time(read(e.due)):''}"></label>
   <label>${t('Notes')}<textarea class="in caltext" name="notes" maxlength="3000">${esc(e.notes)}</textarea></label>
   <div class="btns"><button type="button" class="btn ghost">${t('Cancel')}</button><button class="btn" type="submit">${t('Save')}</button></div></form>`);
  const fields=$('form',box).elements;
  fields.dueTime.oninput=()=>fields.due.required=!!fields.dueTime.value;
  fields.dueTime.oninput();
  $('.ghost',box).onclick=showTasks;
  $('form',box).onsubmit=async ev=>{
   ev.preventDefault();const f=ev.target.elements,b=$('[type=submit]',box);
   if(!f.titleText.value.trim()||b.disabled)return;
   b.disabled=true;
   await writeTask({title:f.titleText.value.trim(),due:f.dueTime.value?read(f.due.value+'T'+f.dueTime.value).toISOString():f.due.value,notes:f.notes.value.trim()},e,box);
   b.disabled=false
  }
 }
 function targetDate(q,base){
  const exact=q.match(/\b(\d{4}-\d\d-\d\d)\b/);
  if(exact)return date(read(exact[1]))===exact[1]?read(exact[1]):null;
  if(/\b(tomorrow|morgen|demain|domani|mâine)\b/.test(q))return add(base,1);
  if(/\b(today|vandaag|heute|aujourd'hui|oggi|azi)\b/.test(q))return add(base,0);
  const days=['sunday zondag sonntag dimanche domenica duminică','monday maandag montag lundi lunedì luni','tuesday dinsdag dienstag mardi martedì marți','wednesday woensdag mittwoch mercredi mercoledì miercuri','thursday donderdag donnerstag jeudi giovedì joi','friday vrijdag freitag vendredi venerdì vineri','saturday zaterdag samstag samedi sabato sâmbătă'];
  const words=q.match(/\p{L}+/gu)||[];
  for(const word of words.reverse()){
   const i=days.findIndex(d=>d.split(' ').includes(word));
   if(i>=0)return add(base,(7+i-base.getDay())%7||7)
  }
  return null
 }
 function actionSpec(text,q){
  const todo=/\b(to[ -]?dos?|task(?:s)?|takenlijst|aufgabenliste|tâches?|compiti|sarcini)\b/.test(q);
  if(todo&&/\b(add|put|create|new|voeg|zet|maak|ajoute|füge|erstelle|aggiungi|adaugă)\b/.test(q)){
   const clock=q.match(/\s+(?:at|by|om|um|à|alle|la)\s+([01]?\d|2[0-3])(?::([0-5]\d))?\s*(am|pm)?\b/);
   const d=targetDate(q,new Date())||(clock?new Date():null);
   if(clock)d.setHours(clock[3]?+clock[1]%12+(clock[3]==='pm'?12:0):+clock[1],+(clock[2]||0),0,0);
   const title=(clock?text.slice(0,clock.index)+text.slice(clock.index+clock[0].length):text).replace(/^.*?\b(?:add|put|create|new|voeg|zet|maak|ajoute|füge|erstelle|aggiungi|adaugă)\s+/i,'')
    .replace(/^(?:a |an |new |my )*(?:to[ -]?do(?: list)?|task|taak|tâche|aufgabe|compito|sarcină)\b\s*[:,-]?\s*/i,'')
    .replace(/\s+(?:to|on|aan|op) (?:my |the |mijn )?(?:to[ -]?do(?: list)?|tasks|takenlijst).*$/i,'').trim();
   return {op:'addTask',title:d?title.replace(/\s+(?:(?:by|for|on|due) )?(?:tomorrow|today|morgen|vandaag|demain|domani|mâine|\d{4}-\d\d-\d\d|(?:mon|tues|wednes|thurs|fri|satur|sun)day)[.!?]?$/i,''):title,due:clock?local(d):d?date(d):''}
  }
  if(todo&&/show|list|what|toon|liste|zeige|montre|mostra|arată/.test(q))return {op:'tasks'};
  const verb=q.match(/^(?:(?:please|can you|could you|thaleon|kun je|bitte|peux-tu|puoi)[, ]+)*(delete|remove|cancel|verwijder|wis|lösche|supprime|elimina|șterge|move|reschedule|postpone|shift|edit|rename|change|update|verplaats|wijzig|verschiebe|ändere|déplace|modifie|sposta|modifica|mută|schimbă)\s+(.+)/u);
  if(!verb)return;
  return {op:/^(delete|remove|cancel|verwijder|wis|lösche|supprime|elimina|șterge)$/.test(verb[1])?'delete':'edit',verb:verb[1],target:verb[2],text}
 }
 function act(spec){
  if(spec.op==='tasks')return showTasks();
  if(spec.op==='addTask')return taskForm(spec);
  const all=combined().sort((a,b)=>read(a.start)-read(b.start));
  const wanted=spec.target.split(/\s+(?:to|naar|op|auf|um|à|vers|al|la|by|at)\s+/)[0];
  const next=/\b(next|volgende|nächste\w*|prochain\w*|prossim\w*)\b/.test(wanted);
  const words=wanted.match(/\p{L}+/gu)||[];
  const score=e=>{
   const title=e.title.toLowerCase().trim();
   if(title&&wanted.includes(title))return 100+title.length;
   return (title.match(/\p{L}+/gu)||[]).filter(w=>w.length>2&&words.includes(w)).length
  };
  let choices=all;
  if(next)choices=choices.filter(e=>read(e.start)>new Date());
  if(/\b(lesson|class|les|cours|stunde|lezione)\b/.test(wanted))choices=choices.filter(lesson);
  const best=Math.max(0,...choices.map(score));
  if(best)choices=choices.filter(e=>score(e)===best);
  if(next&&choices.length)choices=choices.slice(0,1);
  if(last?.uid===uid&&/^(it|that|this|dit|dat|es|ça)\b/.test(wanted))choices=choices.filter(e=>key(e)===last.key);
  if(!choices.length)return toast(t('No matching events.'));
  const pick=async e=>{
   last={uid,key:key(e)};
   const when=fmt(read(e.start),{dateStyle:'medium'})+(e.allDay?'':' · '+time(read(e.start)));
   if(spec.op==='delete'){
    const n=seq;
    if(await confirmBox(t('Delete'),e.title+' · '+when+(e.school?'\n'+t('Changes apply only to your Paul2 calendar.') :''),t('Delete'),{danger:true})&&current(n)){
     try{await persist(e,e.school?{...e,hidden:true,lead:null}:null)}
     catch(_){toast(t('Something went wrong.'))}
    }
    return
   }
   const draft={...e},a=read(e.start),b=read(e.end);
   const name=spec.text.match(/\b(?:rename|change the name of)\s+.+?\s+to\s+(.+)/i);
   const place=spec.text.match(/\b(?:location|room|place)\s+(?:of .+? )?to\s+(.+)/i);
   const delta=spec.q.match(/\b(?:by|back|forward|later|earlier|in)\s+(\d+)\s*(minutes?|min|hours?|days?)\b/);
   if(name)draft.title=name[1].slice(0,160);
   else if(place)draft.location=place[1].slice(0,160);
   else{
    const target=spec.target.split(/\s+(?:to|naar|auf|vers|al|la)\s+/).pop();
    const d=/next week|volgende week|nächste woche/.test(target)?add(a,7):targetDate(target,new Date())||new Date(a);
    d.setHours(a.getHours(),a.getMinutes(),0,0);
    const m=target.match(/(?:^|\s)(?:at |om |um |à |alle )?(\d{1,2})(?::(\d\d))?\s*(am|pm)?(?:[.!?]?$|\s+(?:on |tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday))/);
    if(delta){
     const n=Number(delta[1])*(/earlier/.test(spec.q)?-1:1);
     if(delta[2].startsWith('day'))d.setDate(d.getDate()+n);
     else if(!e.allDay)d.setMinutes(d.getMinutes()+n*(delta[2].startsWith('hour')?60:1))
    }else if(m&&+m[1]<24&&+(m[2]||0)<60&&!e.allDay)
     d.setHours(m[3]?+m[1]%12+(m[3]==='pm'?12:0):+m[1],+(m[2]||0));
    const length=target.match(/\b(?:for|duration to|last)\s+(\d+)\s*(minutes?|min|hours?)\b/);
    const durationMs=length&&+length[1]>0&&+length[1]<1441?+length[1]*(length[2].startsWith('hour')?3600000:60000):b-a;
    draft.start=e.allDay?date(d):d.toISOString();
    draft.end=e.allDay?date(add(d,Math.round((b-a)/86400000))):new Date(+d+durationMs).toISOString()
   }
   editor(draft,'Thaleon')
  };
  if(choices.length===1&&(best||next||/^(it|this|that)\b/.test(wanted)))return pick(choices[0]);
  const box=sheet(`<h3>${t('Calendar')}</h3><p>${esc(spec.text)}</p><div class="tasklist">${choices.map(e=>`<button class="choice"><b>${esc(e.title)}</b><small>${fmt(read(e.start),{dateStyle:'medium'})} · ${time(read(e.start))}</small></button>`).join('')}</div>`);
  $$('.choice',box).forEach((b,i)=>b.onclick=()=>pick(choices[i]))
 }


 function command(text,inCalendar=false){
  const q=text.toLowerCase().normalize('NFC'),tokens=q.match(/#[a-f0-9]{6}|\p{L}+/gu)||[];
  const rainbow=/rainbow|regenboog|regenbogen|arc.en.ciel|curcubeu|arcobaleno/.test(q);
  const colors=rainbow?palette.slice(0,7).map(p=>p[1]):[...new Set(tokens.map(w=>validColor(w)?w:palette.find(p=>p[2].split(' ').includes(w))?.[1]).filter(Boolean))];
  const lessons=/\b(?:lessons?|classes|lessen|cours|unterricht|stunden|schulstunden|lezioni|lezione|lecții|lectii|orele|smartschool)\b/i.test(q);
  const calendar=lessons||/calendar|events?|meetings?|agenda|afspraak|afspraken|kalender|termine?|calendrier|événements?|eveniment|eventi|evento/.test(q);
  const action=actionSpec(text,q);
  if(action&&(!colors.length||action.op!=='edit')&&(inCalendar||calendar||action.op==='tasks'||action.op==='addTask'||/^(it|that|this)\b/.test(action.target||'')&&last?.uid===meId()||/^(rename|reschedule|postpone)$/.test(action.verb)||/reschedule|verplaats|verschiebe|déplace|sposta|appointment|dinner|lunch|practice|school|training|party|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d:\d\d/.test(q))){
   const spec={...action,q,uid:meId()};
   if(!root?.isConnected||loading){pending=spec;if(!root?.isConnected)go('#/calendar')}else dispatch(spec);
   return true
  }
  const rem=/remind|notify|notification|herinner|erinner|rappelle|préviens|ricorda|amintește/.test(q);
  if(rem||(!colors.length&&/next(?! to)|volgende|nächste|prochain|prossim|următor/.test(q)&&(calendar||/what.s next|what is next/.test(q)))){
   const m=q.match(/\b(\d+|a|an|one|een|ein\w*|un\w*|o)\s*(min\w*|hour\w*|hr\w*|uur|stund\w*|heure\w*|or[aeă]|day\w*|dag\w*|tag\w*|jour\w*|giorn\w*|zi\w*)\b/);
   const lead=m?(Number(m[1])||(/^\d+$/.test(m[1])?0:1))*(/^min/.test(m[2])?1:/^(hour|hr|uur|stund|heure|or)/.test(m[2])?60:1440):undefined;
   const spec={q,up:true,rem,lead,lessons,uid:meId()};
   if(!root?.isConnected||loading){pending=spec;if(!root?.isConnected)go('#/calendar')}else dispatch(spec);
   return true
  }
  const change=/\b(?:change|make|set|turn|paint|colou?r|recolou?r|alternate|switch|maak|kleur|verander|färbe|mach|ändere|mets|colore|changez|cambia|rendi|colora|schimbă|fă)\b/u.test(q);
  if(!colors.length||(!calendar&&!change)||/^(?:schedule|add|plan|create|book)\b/.test(q))return false;
  if(!change&&!rainbow&&!/\b(?:vary|alternate|between|each|every|all)\b/.test(q))return false;
  if(!calendar&&!/^(?:(?:can you|please|could you|thaleon)[ ,]+)*(?:change|make|set|turn|paint|colou?r|recolou?r)\b/.test(q))return false;
  const spec={q,colors,lessons,uid:meId()};
  if(!root||!root.isConnected||loading){pending=spec;if(!root||!root.isConnected)go('#/calendar')}
  else showColors(spec);
  return true
 }
 function showColors({q,colors,lessons,uid:owner}){
  if(owner!==meId()||!root)return;
  const names=combined().filter(e=>key(e)).sort((a,b)=>read(a.start)-read(b.start)||String(key(a)).localeCompare(String(key(b))));
  const many=/\b(?:all|every|each|alle|elke|ieder|jede\w*|tous|toutes|chaque|tutti|tutte|ogni|toate|fiecare)\b/.test(q);
  const matches=names.filter(e=>e.title&&q.includes(e.title.trim().toLowerCase()));
  const max=matches.reduce((n,e)=>Math.max(n,e.title.trim().length),0);
  const selected=new Set(many?(lessons?names.filter(lesson):names):max?matches.filter(e=>e.title.trim().length===max):lessons?names.filter(lesson):[]);
  const box=sheet(`<h3>Thaleon · ${t('Color')}</h3><p>${esc(q)}</p>
    <p>${t('Changes apply only to your Paul2 calendar.')}</p>
    <div class="colorlist"></div><div class="btns"><button class="btn ghost" data-close>${t('Cancel')}</button><button class="btn apply"></button></div>`);
  const list=$('.colorlist',box),btn=$('.apply',box);
  function paint(){
   let i=0;
   for(const node of list.children){
    const checked=$('input',node).checked;
    node.style.setProperty('--sw',checked?colors[i++%colors.length]:'transparent')
   }
   btn.disabled=!i;btn.textContent=t('Save')+' ('+i+')'
  }
  const options=selected.size?[...selected]:names;
  list.innerHTML=options.map(e=>`<label><input type="checkbox" ${selected.has(e)?'checked':''}><i></i><span>${esc(e.title)}<small>${shortDate(read(e.start))} · ${e.allDay?t('All day'):time(read(e.start))}${e.school?' · '+esc(e.source):''}</small></span></label>`).join('');
  if(!options.length)list.textContent=t('No events found.');
  list.onchange=paint;paint();
  btn.onclick=()=>busy(btn,async()=>{
   const items=options.filter((e,i)=>$('input',list.children[i]).checked);
   if(!items.length||owner!==meId())return;
   const now=Date.now(),updates=new Map(items.map((e,i)=>[key(e),[colors[i%colors.length],now]]));
   const batches=[];
   for(const row of events.filter(e=>e.colors)){
    const map={...row.colors};let changed=false;
    for(const id of Object.keys(map))if(updates.has(id)){map[id]=updates.get(id);updates.delete(id);changed=true}
    if(changed)batches.push([row.id,map])
   }
   const entries=[...updates];
   for(let i=0;i<entries.length;i+=120)batches.push([null,Object.fromEntries(entries.slice(i,i+120))]);
   try{
    btn.disabled=true;
    const pub=(await E2E.key()).pub;
    for(const [id,colors] of batches){
     const payload=await E2E.seal(JSON.stringify({colors}),pub);
     if(owner!==meId()||!box.isConnected)throw Error();
     if(id)await edit(col,id,{payload});else await make(col,{user:owner,payload})
    }
    toast(t('Saved'))
   }catch(_){toast(t('Check which changes were saved.'))}
   finally{if(box.isConnected)closeSheet();if(owner===meId()&&root)await reload(false)}
  })
 }
 function draw(){
  if(!root||uid!==meId())return;
  const week=add(day,-((day.getDay()+6)%7)),today=date(new Date());
  const full=combined().map((e,id)=>({e,id,a:read(e.start),b:read(e.end)}));
  const hour=weekly?64:90,mins=d=>d.getHours()*60+d.getMinutes();
  // Each date gets independent slices so overnight events can change lanes at midnight.
  const days=Array.from({length:7},(_,i)=>{
   const d=add(week,i),next=add(d,1),v=date(d);
   const items=full.filter(x=>x.a<next&&x.b>d).map(x=>({...x,v}));
   const timed=items.filter(x=>!x.e.allDay),daily=items.filter(x=>x.e.allDay);
   for(const x of timed){
    x.top=x.a<d?0:mins(x.a)*hour/60;
    x.bottom=Math.max(x.top+(weekly?39:48),x.b>=next?24*hour:mins(x.b)*hour/60);
    x.range=(x.a<d?'00:00':time(x.a))+' – '+(x.b>=next?'24:00':time(x.b))
   }
   return {d,v,items,timed,daily,count:lanes(timed)}
  });
  const dated=tasks().filter(e=>e.due&&!e.school);
  const due=x=>dated.filter(e=>date(read(e.due))===x.v).map(e=>`<button class="daytask" data-task="${dated.indexOf(e)}">✓ ${e.due.length>10?time(read(e.due)):t('All day')} · ${esc(e.title)}</button>`).join('');
  const selected=days.find(x=>x.v===date(day)),visible=weekly?days:[selected];
  function card(x){
   const e=x.e,style=e.allDay?'':`top:${x.top}px;height:${x.bottom-x.top-3}px;left:${100*x.lane/x.width}%;width:calc(${100/x.width}% - 4px)`;
   const details=(e.allDay?t('All day'):x.range)+(e.location?' · '+e.location:'');
   return `<button class="calitem${e.school?' school '+e.kind:''}" data-event="${x.id}" data-slice="${x.v}" style="${style};${validColor(e.color)?'--tone:'+e.color:''}" title="${esc(e.title+' · '+details)}">
    <b>${esc(e.title)}</b><span>${esc(details)}</span>
    ${e.school?'<small>'+esc(e.source)+'</small>':''}
    <i class="calgrip" aria-hidden="true">⠿</i>${e.allDay?'':'<i class="calstretch" aria-hidden="true"></i>'}</button>`
  }
  function dateButton({v,d,items}){
   return `<button data-day="${v}" aria-pressed="${v===date(day)}" class="${v===today?'today':''}">${fmt(d,{weekday:'short'})}<b>${d.getDate()}</b><span>${items.some(x=>!x.e.school)?'<i></i>':''}${items.some(x=>x.e.school)?'<i class="mint"></i>':''}</span></button>`
  }
  const short=d=>fmt(d,{day:'numeric',month:'short'});
  const label=weekly?short(week)+' – '+short(days[6].d):fmt(day,{weekday:'long',day:'numeric',month:'short'});
  root.classList.toggle('weekly',weekly);
  root.innerHTML=`<header><button class="ibtn" data-go="#/plan" aria-label="Plan">${I('back')}</button>
   <h1>${t('Calendar')}</h1>
   <div class="calmode"><div><button data-mode="day" aria-pressed="${!weekly}">${t('Day')}</button><button data-mode="week" aria-pressed="${weekly}">${t('Week')}</button></div></div>
   <button id="calnew" class="ibtn" aria-label="${t('New event')}" title="${t('New event')}">${I('plus')}</button>
   <button id="caloptions" class="ibtn" aria-label="${t('Calendar options')}" title="${t('Calendar options')}">${I('more')}</button></header>
   <div class="calwrap"><div class="calbar"><label>${fmt(day,{month:'long',year:'numeric'})}${I('down')}<input type="date" value="${date(day)}" aria-label="${t('Calendar')}"></label>
   <button class="btn ghost sm" data-day="${today}">${t('Today')}</button><button class="ibtn prev" data-day="${date(add(day,-7))}" aria-label="${t('Previous week')}">${I('chev')}</button>
   <button class="ibtn" data-day="${date(add(day,7))}" aria-label="${t('Next week')}">${I('chev')}</button></div>
   <div class="calweek" aria-label="${label}">${days.map(dateButton).join('')}</div>
   ${err?'<p role="alert">'+esc(err)+'</p>':''}
   ${!weekly&&!selected.items.length&&!due(selected)?'<p>'+(loading?'…':t('Nothing planned for this day.'))+'</p>':''}
   ${visible.some(x=>due(x))?'<div class="daytasks">'+visible.map(x=>'<div>'+due(x)+'</div>').join('')+'</div>':''}
   ${visible.some(x=>x.daily.length)?'<div class="caldays">'+visible.map(x=>weekly?'<div>'+x.daily.map(card).join('')+'</div>':x.daily.map(card).join('')).join('')+'</div>':''}
   <div class="calbody"><div class="calgrid" style="min-width:${weekly?0:selected.count*133+55}px">
   ${Array.from({length:24},(_,i)=>`<button data-hour="${i}">${pad(i)}:00</button>`).join('')}
   <div class="callanes">${visible.map(x=>`<div data-column="${x.v}">${x.timed.map(card).join('')}</div>`).join('')}</div></div></div>
   ${weekly?`<div class="calagenda">${days.map(x=>`<div class="calrow">${dateButton(x)}<div>${due(x)}${x.items.length?[...x.daily,...x.timed].map(card).join(''):due(x)?'':'—'}</div></div>`).join('')}</div>`:''}</div>`;
  $$('[data-task]',root).forEach(b=>b.onclick=()=>taskForm(dated[b.dataset.task]));
  clearTimeout(clockTimer);
  const view=root;
  function tick(){
   if(view!==root||!view.isConnected)return;
   const now=new Date(),v=date(now);
   if(v!==today){if(date(day)===today)day=add(now,0);draw();return}
   $$('.calnow',view).forEach(el=>el.remove());
   const column=$('[data-column="'+v+'"]',view);
   if(column){
    const line=document.createElement('time');
    line.className='calnow';line.style.top=mins(now)*hour/60+'px';line.innerHTML='<span>'+time(now)+'</span>';
    column.append(line);
    const row=$('.calrow .today',view)?.nextElementSibling;
    if(row){
     const bar=line.cloneNode(true);bar.style.top='';
     const after=$$('[data-event]',row).find(b=>full[b.dataset.event].a>now);
     row.insertBefore(bar,after||null)
    }
   }
   clockTimer=setTimeout(tick,60000-now.getSeconds()*1000-now.getMilliseconds()+20)
  }
  tick();
  const first=Math.min(...visible.map(x=>x.timed[0]?.top??Infinity));
  const sc=$('.calbody',root);
  sc.scrollTop=Math.max(0,visible.some(x=>x.v===today)?mins(new Date())*hour/60-sc.clientHeight*.38:(Number.isFinite(first)?first:8*hour)-20);
  $$('[data-mode]',root).forEach(b=>b.onclick=()=>{
   weekly=b.dataset.mode==='week';LS.set('p2m-week-'+uid,weekly);draw()
  });
  $$('[data-day]',root).forEach(b=>b.onclick=()=>jump(b.dataset.day));
  $$('[data-event]',root).forEach(b=>drag(b,full[b.dataset.event],hour,days));
  $$('[data-hour]',root).forEach(b=>b.onclick=ev=>{
   if(weekly){
    const rect=$('.callanes',root).getBoundingClientRect();
    if(ev.clientX>=rect.left)return create(+b.dataset.hour,days[Math.min(6,Math.floor(7*(ev.clientX-rect.left)/rect.width))].d)
   }
   create(+b.dataset.hour,day)
  });
  $('.calbar input',root).onchange=e=>{if(e.target.value)jump(e.target.value)};
  $('#calnew').onclick=()=>create(9);
  $('#caloptions').onclick=()=>menu([
   {icon:'check',label:t('To-do list')+' · '+tasks().length,run:showTasks},
   {icon:'thaleon',label:t('Ask Thaleon'),run:()=>ask('',day)},
   {icon:feeds.length?'check':'link',label:t('Linked calendars')+(feeds.length?' · '+feeds.length:''),run:()=>connect()},
   {icon:'refresh',label:t('Refresh'),run:()=>reload()}
  ],t('Calendar'))
 }
 function jump(v){day=add(read(v),0);draw()}
 function create(hour,d=day){editor({start:date(d)+'T'+pad(hour)+':00'})}
 const help={
  smartschool:()=>'<p>Planner → ⚙ Beheer → Planner delen (ICS-export) → Profiel toevoegen</p>',
  google:()=>'<p>'+t('Google Calendar on a computer: Settings → pick your calendar → Integrate calendar → copy the Secret address in iCal format.')+'</p><p>'+t('Google and Outlook can take a few hours to show new changes here.')+'</p>',
  outlook:()=>'<p>'+t('Outlook on the web: Settings → Calendar → Shared calendars → Publish a calendar → Can view all details → Publish → copy the ICS link.')+'</p><p>'+t('Google and Outlook can take a few hours to show new changes here.')+'</p>'
 };
 const hints={smartschool:'https://…smartschool.be/planner/sync/ics/…',google:'https://calendar.google.com/calendar/ical/…/basic.ics',outlook:'https://outlook.live.com/owa/calendar/…/calendar.ics'};
 function connect(kind='smartschool'){
  if(loading)return;
  const id=meId(),n=seq;
  const box=sheet(`<h3>${t('Linked calendars')}</h3>
  ${feeds.length?`<div class="feedlist">${feeds.map(f=>`<div class="feedrow ${f.kind}"><i></i><span><b>${esc(label(f))}</b><small>${esc(f.url.replace(/^https:\/\//,'').slice(0,34))}…</small></span><button class="btn dangerghost sm">${t('Disconnect')}</button></div>`).join('')}</div>`:''}
  <h4>${t('Add a calendar')}</h4>
  <div class="feedkinds"><div>${Object.entries(kinds).map(([k,v])=>`<button data-kind="${k}" aria-pressed="${k===kind}">${v}</button>`).join('')}</div></div>
  ${help[kind]()}<p>${t('Paste your private calendar link. Paul2 reads it when you open or refresh Calendar. Edits stay in Paul2.')}</p>
  <input class="in" placeholder="${hints[kind]}" type="password" autocomplete="off" maxlength="1024" aria-label="${kinds[kind]} ICS"><p role="alert" class="feederror"></p>
  <div class="btns"><button class="btn sync">${t('Connect')}</button></div>`);
  $$('[data-kind]',box).forEach(b=>b.onclick=()=>connect(b.dataset.kind));
  const done=async list=>{
   await storePlanner(list);if(id!==meId())return;
   await cacheFeeds(list);feeds=list;
   if(box.isConnected)closeSheet();
   await reload()
  };
  $$('.feedrow .dangerghost',box).forEach((b,i)=>b.onclick=()=>busy(b,async()=>{
   if(id!==meId()||n!==seq)return;
   const gone=feeds[i];
   try{school=school.filter(e=>e.feed!==gone.url);await done(feeds.filter(f=>f!==gone))}
   catch(_){toast(t('Something went wrong.'))}
  }));
  const btn=$('.sync',box);
  btn.onclick=()=>busy(btn,async()=>{
   try{
    if(btn.disabled)return;
    btn.disabled=true;
    $('.feederror',box).textContent='';
    const f=feedURL($('input',box).value);
    kind=f.kind;
    if(feeds.some(x=>x.url===f.url))throw {planner:'twice'};
    if(feeds.length>=5)throw {planner:'limit'};
    if(!box.isConnected||id!==meId())return;
    const r=await req('/api/p2/planner',{body:{url:f.url}});
    if(r.plannerError||!Array.isArray(r.events))throw {planner:r.plannerError||'server'};
    if(!box.isConnected||meId()!==id)return;
    await done([...feeds,f])
   }catch(_){if(box.isConnected)$('.feederror',box).textContent=plannerError(_.status===429?'busy':_.planner,kind)}
   finally{btn.disabled=false}
  })
 }
 function ask(text='',created,taskMode=false){
  const id=meId(),anchor=created instanceof Date?created:created?dt(created):new Date();
  const box=sheet(`<h3>${taskMode?t('To-do list'):t('Ask Thaleon')}</h3><p>${t('Only the text below and its reference date are sent for review. Check the draft before saving.')}</p>
  <p>${AI.picker('caltier')} · ${fmt(anchor,{dateStyle:'medium'})}</p>
  <div class="box calvoice"><textarea class="in caltext" maxlength="500" placeholder="${t('Football tomorrow at 5 pm at the park')}">${esc(text.slice(0,500))}</textarea>${Dict.ok()?'<button class="ibtn" aria-label="'+t('Dictate')+'">'+I('mic')+'</button>':''}</div>
  <div class="btns"><button class="btn ghost">${taskMode?t('New task'):t('New event')}</button><button class="btn draft">${t('Preview')}</button></div>`);
  const tierSelect=$('#caltier',box);tierSelect.onchange=()=>{AI.setModel(tierSelect.value,true);tierControls.sync(tierSelect)};tierControls.mount(tierSelect);
  const mic=$('.calvoice button',box);
  if(mic)mic.onclick=()=>{
   Dict.start($('textarea',box),mic);
   const observer=new MutationObserver(()=>{if(!box.isConnected){observer.disconnect();if(Dict.on)Dict.stop(true)}});
   observer.observe(document.body,{childList:true,subtree:true})
  };
  $('.ghost',box).onclick=()=>taskMode?taskForm({}):editor({});
  const btn=$('.draft',box);
  btn.onclick=()=>busy(btn,async()=>{
   const q=$('textarea',box).value.trim();if(!q||id!==meId())return;
   if(command(q,true))return;
   if(taskMode)return taskForm({title:q.slice(0,160)});
   try{
    if(!await Media.caps('calendar')||!box.isConnected||id!==meId())throw Error();
    const r=await req('/api/p2/ai/ask',{body:{calendar:true,q,lang:LANG,tier:tierSelect.value,pcOptIn:tierSelect.value!=='easy',anchor:local(anchor)}});
    if(!box.isConnected||id!==meId())return;
    if(r.kind!=='calendar')throw Error();
    const {start,end,title,location,allDay}=JSON.parse(r.text);
    editor({start,end,title,location,allDay},AI.modelName(r.mode))
   }catch(_){if(box.isConnected&&id===meId()){toast(t('Could not create a draft. Enter the event manually.'));editor({title:q.slice(0,160)})}}
  })
 }
 // A drag previews the exact interval, including across day and DST boundaries.
 function drag(b,x,hour,days){
  let suppress=false;
  b.onclick=()=>{if(!suppress)details(x.e)};
  b.onpointerdown=down=>{
   if(!down.isPrimary||down.button!==0||loading)return;
   const resize=!!down.target.closest('.calstretch'),agenda=b.closest('.calrow'),allDay=x.e.allDay;
   if(down.pointerType==='touch'&&!down.target.closest('.calgrip,.calstretch'))return;
   const box=b.getBoundingClientRect(),body=$('.calbody',root),scroll=body.scrollTop;
   const pointer=down.pointerId,owner=uid,version=seq;
   let ghost,info,start,end;
   b.setPointerCapture(pointer);
   function move(ev){
    if(ev.pointerId!==pointer)return;
    const dx=ev.clientX-down.clientX,dy=ev.clientY-down.clientY;
    if(!ghost&&Math.hypot(dx,dy)<6)return;
    if(!ghost){
     suppress=true;ghost=b.cloneNode(true);ghost.removeAttribute('data-event');ghost.classList.add('calghost');
     info=document.createElement('div');info.className='calhint';document.body.append(ghost,info);b.classList.add('dragging')
    }
    const hit=document.elementFromPoint(ev.clientX,ev.clientY);
    const target=hit?.closest('.calrow')?.querySelector('[data-day]')||hit?.closest('.calweek [data-day]');
    const column=weekly&&!agenda?$$('.calweek [data-day]',root).find(c=>{
     const r=c.getBoundingClientRect();return ev.clientX>=r.left&&ev.clientX<=r.right
    }):null;
    const v=(target||column)?.dataset.day;
    const from=b.closest('[data-column]')?.dataset.column||agenda?.querySelector('[data-day]').dataset.day||b.dataset.slice;
    const shift=v?days.findIndex(d=>d.v===v)-days.findIndex(d=>d.v===from):0;
    const step=agenda||allDay?64:hour;
    const delta=Math.round((dy+(agenda?0:body.scrollTop-scroll))*4/step)*15;
    start=new Date(x.a);end=new Date(x.b);
    if(resize){
     end=new Date(Math.max(+x.a+900000,+x.b+delta*60000))
    }else{
     start.setDate(start.getDate()+shift);
     if(!target&&!agenda&&!allDay)start.setMinutes(start.getMinutes()+delta);
     if(allDay)end.setDate(end.getDate()+shift);
     else end=new Date(+start+(x.b-x.a))
    }
    Object.assign(ghost.style,{left:(box.left+(resize?0:dx))+'px',top:(box.top+(resize?0:dy))+'px',
      width:box.width+'px',height:(resize?Math.max(28,box.height+(end-x.b)*step/3600000):box.height)+'px'});
    const caption=shortDate(start)+(allDay?' · '+t('All day'):' · '+time(start)+' – '+(date(start)===date(end)?'':shortDate(end)+' ')+time(end)+' · '+duration(start,end));
    info.textContent=caption;info.style.top=Math.max(8,Math.min(innerHeight-62,ev.clientY-72))+'px';
    if(!allDay)$('span',ghost).textContent=time(start)+' – '+time(end)
   }
   function done(ev){
    if(ev.pointerId!==pointer)return;
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=b.onpointermove=null;
    if(!ghost)return;
    ghost.remove();info.remove();b.classList.remove('dragging');setTimeout(()=>suppress=false,300);
    if(ev.type!=='pointerup'||!current(version)||owner!==meId()||!b.isConnected||(+start===+x.a&&+end===+x.b))return;
    const data={...x.e,start:allDay?date(start):start.toISOString(),end:allDay?date(end):end.toISOString()};
    if(data.school&&!data.id)return editor(data);
    persist(data,data).catch(()=>toast(t('Calendar unavailable. Try again later.')))
   }
   b.onpointermove=move;b.onpointerup=b.onpointercancel=b.onlostpointercapture=done
  }
 }
 const shortDate=d=>fmt(d,{weekday:'short',day:'numeric',month:'short'});
 function duration(a,b){
  const n=Math.round((b-a)/60000);
  return n>=60?Math.floor(n/60)+' h'+(n%60?' '+n%60+' min':''):n+' min'
 }
 async function persist(e,data,box){
  const id=meId(),view=root;
  if(!await Media.caps('calendar')||id!==meId())throw Error();
  if(data){
   const {title,location,notes,allDay,start,end}=data;
   let record={title,location,notes,allDay,start,end,lead:data.lead??null};
   if(!e.school||data.color!==e.color){
    record.color=data.color||'';record.colorAt=data.color!==e.color?Date.now():e.colorAt||0
   }
   if(e.school){
    if(!e.sourceId)throw Error();
    // Only store changed fields. Newly published lesson details still flow through.
    const changes={};if(data.hidden)changes.hidden=true;
    if(e.school&&e.id&&e.colorAt&&data.color===e.color){changes.color=e.color;changes.colorAt=e.colorAt}
    for(const k of Object.keys(record))if(record[k]!==e.original[k]){
     if((k==='start'||k==='end')&&!allDay&&+read(record[k])===+read(e.original[k]))continue;
     changes[k]=record[k]
    }
    record={sourceId:e.sourceId,changes}
   }
   const payload=await E2E.seal(JSON.stringify(record),(await E2E.key()).pub);
   if(id!==meId()||(box&&!box.isConnected))return;
   const notifyAt=alarm(data)>Date.now()?alarm(data):0;
   if(e.id)await edit(col,e.id,{payload,notifyAt});else await make(col,{user:id,payload,notifyAt})
  }else await kill(col,e.id);
  if(id!==meId())return;
  if(box?.isConnected)closeSheet();
  toast(data?t('Saved'):e.school?t('Restored'):t('Deleted'));
  if(root&&root===view){
   day=add(read(data?.start||e.original?.start||date(day)),0);
   await reload(loading);
   if(data&&!data.allDay&&root===view){
    const sc=$('.calbody',root),d=read(data.start);
    sc.scrollTop=Math.max(0,(d.getHours()+d.getMinutes()/60)*(weekly?64:90)-90)
   }
  }
 }
 function details(e){
  if(!e.school)return editor(e);
  if(!e.start)return sheet(`<h3>${esc(e.title)}</h3><div class="lessontext">${esc(e.notes)}</div>`);
  const a=read(e.start),b=read(e.end);
  const when=shortDate(a)+(e.allDay?' · '+t('All day')+(add(a,1)<b?' – '+shortDate(add(b,-1)):''):
   ' · '+time(a)+' – '+(date(a)===date(b)?'':shortDate(b)+' ')+time(b)+' · '+duration(a,b));
  const box=sheet(`<div class="lesson"><small>${esc(e.source)}</small><h3>${esc(e.title)}</h3>
   <p>${esc(when)}</p><b>${esc(e.location)}</b><div class="lessontext"></div>
   ${e.id?`<details><summary>${t('Original lesson')}</summary><div>${esc([e.original.title,e.original.start,e.original.end,e.original.location,e.original.notes].filter(Boolean).join('\n'))}</div></details>`:''}
   <div class="btns">${e.id?`<button class="btn ghost">${t('Restore')}</button>`:''}${e.sourceId?`<button class="btn change">${t('Edit')}</button>`:''}</div></div>`);
  const notes=$('.lessontext',box);
  for(const part of [e.notes,e.extra,e.url].filter(Boolean).join('\n').split(/(https?:\/\/[^\s<>"']+)/gi)){
   if(/^https?:\/\//i.test(part)){
    const a=document.createElement('a');a.textContent=part;a.href=part;a.target='_blank';a.rel='noopener noreferrer';notes.append(a)
   }else notes.append(part)
  }
  if(e.sourceId)$('.change',box).onclick=()=>editor(e);
  if(e.id)$('.ghost',box).onclick=()=>busy($('.ghost',box),()=>persist(e,null,box).catch(()=>toast(t('Something went wrong.'))))
 }
 function editor(e,model){
  const id=meId(),valid=v=>v&&Number.isFinite(+read(v)),a=valid(e.start)?read(e.start):null,
   b=valid(e.end)&&read(e.end)>a?read(e.end):a?new Date(+a+3600000):null;
  function field(k,label,v,type='text'){
   return `<label>${label}<input class="in" name="${k}" type="${type}" value="${esc(v)}" maxlength="160" ${k!=='place'?'required':''}></label>`
  }
  const box=sheet(`<h3>${e.school?esc(e.source):model?t('Preview')+' · '+model:e.id?t('Calendar'):t('New event')}</h3>
   <form class="calform">${e.school?'<p>'+t('Changes apply only to your Paul2 calendar.')+'</p>':''}<fieldset>
    ${field('subject',t('Title'),e.title)}${picker(e)}
    <label class="calcheck"><input type="checkbox" name="whole" ${e.allDay?'checked':''}>${t('All day')}</label>
    ${field('from',t('Start'),'','date')}${field('until',t('End'),'','date')}
    <label>${t('Minutes before start')}<input class="in" name="lead" type="number" min="0" max="525600" step="1" placeholder="${t('Off')}" value="${e.lead??''}"></label>
    <div class="calleads">${[null,0,10,30,60,1440].map(v=>`<button type="button" class="btn ghost sm" data-lead="${v??''}">${v===null?t('Off'):v===1440?duration(new Date(0),new Date(86400000)):v+' min'}</button>`).join('')}</div>
    <small>${t('Reminder time is shared with Paul2. Saving enables notifications on this device.')}</small>
    ${field('place',t('Location'),e.location)}
    <label>${t('Notes')}<textarea class="in caltext" maxlength="3000" name="notes">${esc(e.notes)}</textarea></label>
   </fieldset><div class="btns">${e.id&&!e.school?'<button class="btn dangerghost" type="button">'+t('Delete')+'</button>':''}<button class="btn" type="submit">${t('Save')}</button></div></form>`);
  const form=$('form',box),f=form.elements;
  for(const b of $$('[data-lead]',box))b.onclick=()=>f.lead.value=b.dataset.lead;
  const custom=$('[type=color]',form);let color=e.color||'';
  function choose(v){
   color=v;
   if(v)custom.value=v;
   for(const b of $$('[data-color]',form)){
    b.setAttribute('aria-pressed',String(b.dataset.color===v));b.onclick=()=>choose(b.dataset.color)
   }
  }
  custom.oninput=()=>choose(custom.value);choose(color);
  function dates(start,end){
   const whole=f.whole.checked;
   for(const input of [f.from,f.until])input.type=whole?'date':'datetime-local';
   f.from.value=start?(whole?date(start):local(start)):'';
   f.until.value=end?(whole?date(end):local(end)):''
  }
  dates(a,e.allDay?(e.end&&b>a?add(b,-1):a):b);
  f.whole.onchange=()=>{
   const s=f.from.value?read(f.from.value):null,d=f.until.value?read(f.until.value):s&&new Date(s);
   if(!f.whole.checked&&s){s.setHours(9);if(d)d.setHours(10)}
   dates(s,d)
  };
  f.from.onchange=()=>{
   if(f.from.value&&(!f.until.value||f.until.value<=f.from.value))
    f.until.value=f.whole.checked?f.from.value:local(new Date(+read(f.from.value)+3600000))
  };
  const length=document.createElement('p');f.until.parentNode.after(length);
  function showLength(){
   const a=read(f.from.value),b=read(f.until.value);
   length.textContent=!f.whole.checked&&b>a?duration(a,b):''
  }
  form.onchange=showLength;showLength();
  const write=data=>persist(e,data,box).catch(()=>toast(t('Calendar unavailable. Try again later.')));
  form.onsubmit=ev=>{
   ev.preventDefault();
   const title=f.subject.value.trim(),allDay=f.whole.checked,start=read(f.from.value),end=read(f.until.value);
   if(!title){f.subject.focus();return}
   if((allDay?add(end,1):end)<=start)return toast(t('End must be after start.'));
   const btn=$('[type=submit]',form);if(btn.disabled)return;btn.disabled=true;
   const lead=f.lead.value===''?null:Number(f.lead.value);
   busy(btn,async()=>{
    if(lead!==null){
     if(+start-lead*60000<=Date.now())return toast(t('Choose a future reminder time.'));
     if(Push.state()==='off')try{await Push.enable()}catch(_){}
     if(Push.state()!=='on')return toast(Push.state()==='ios'?t('Add Paul2 to your Home Screen first.'):t('Turn on notifications'))
    }
    if(id===meId()&&box.isConnected)await write({title,color,lead,allDay,location:f.place.value.trim(),notes:f.notes.value,
    start:allDay?date(start):start.toISOString(),end:allDay?date(add(end,1)):end.toISOString()})}).finally(()=>btn.disabled=false)
  };
  if(e.id&&!e.school)$('.dangerghost',box).onclick=async()=>{
   if(await confirmBox(t('Delete'),e.title,t('Delete'),{danger:true}))await write(null)
  }
 }
 return {open,reset,ask,command,forgetSelection(){last=null;pending=null}}
})();
