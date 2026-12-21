/* Paul2 Plan: the calendar and to-do list, changed by telling Thaleon (Paul2, Dec 21).
   Timed events are instants; whole-day events are local dates with an exclusive end.
   Thaleon only reads the sentence and the time. The app finds the items itself, so the Plan stays end-to-end encrypted. */
const Cal=(()=>{
 const pad=n=>String(n).padStart(2,'0'), date=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),
  time=d=>pad(d.getHours())+':'+pad(d.getMinutes()),local=d=>date(d)+'T'+time(d),
  read=v=>new Date(v.length===10?v+'T00:00':v), add=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n),
  fmt=(d,o)=>d.toLocaleDateString(LOC(),o), col='calendar_events', link=()=>'p2m-planner-'+meId(), feedsKey=()=>'p2m-feeds-'+meId();
 let weekly=false,day,root,uid,events=[],school=[],feeds=[],seq=0,err='',loading=false;
 let clockTimer,planner=null,snapshot='',checking=false,telling=false,pending=null;
 // Study sessions the old study planner added ('Plan · ' or 'Athena' in their notes) stay stored, but Plan no longer shows them.
 const STUDY=/^(Athena|Plan · )/;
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
 function reset(){
  if(Dict.on&&root?.querySelector('.planbar .rec'))Dict.stop(true);
  feeds=[];planner=null;snapshot="";clearTimeout(clockTimer);seq++;root=null;events=[];school=[];day=null;uid=null;err='';loading=false;telling=false
 }
 function current(n){return n===seq&&uid===meId()&&root?.isConnected}
 const here=id=>id===meId()&&root?.isConnected;
 async function open(el){
  reset();uid=meId();weekly=LS.get('p2m-week-'+uid)===true;day=add(new Date(),0);
  el.innerHTML='<section class="cal plan"><div class="calview"></div></section>';root=el.firstChild;
  // The Thaleon box stays put while the calendar above it redraws, so nothing typed is lost.
  root.append(bar());pull(root);
  const view=root;
  await reload();
  if(root!==view||!view.isConnected)return;
  if(Hub.draft){const d=Hub.draft;Hub.draft=null;if(d.owner===uid&&d.event?.title&&ok(d.event.start))return offer([{type:'add',data:made(d.event)}])}
  if(ROUTE.id==='tasks')return showTasks();
  if(ROUTE.id==='links')return connect();
  if(ROUTE.id){
   const e=combined().find(e=>e.id===ROUTE.id)||tasks().find(e=>e.id===ROUTE.id);
   if(e){if(e.start)jump(e.start);details(e)}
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
 // quiet: keep showing the current Plan until the new one is ready (pull to refresh).
 async function reload(refreshSchool=true,found,quiet=false){
  const scroll=found&&$(".calbody",root)?.scrollTop;
  const n=++seq;loading=true;err='';if(!quiet)draw();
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
    if(!quiet)draw();
    try{
     if(!planner)await storePlanner(feeds);
     if(!current(n))return;
     const r=await readFeeds(feeds,n);if(!r||!current(n))return;
     school=r.next;err=r.problem;await reconcile(r.next)
    }catch(_){if(current(n))err=plannerError(_.planner)}
   }else if(!feeds.length)school=[]
  }catch(_){if(current(n))err=t('Calendar unavailable. Try again later.')}
  if(current(n)){loading=false;draw();if(scroll!=null)$('.calbody',root).scrollTop=scroll;if(pending){const spec=pending;pending=null;if(Date.now()-spec.at<120000)dispatch(spec)}}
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
  if(spec.tell!=null)return tell(spec.tell,spec.anchor);
  if(spec.look!=null){day=add(new Date(),spec.look);return draw()}
  if(!spec.up)return showColors(spec);
  const items=combined().filter(e=>+read(e.start)>Date.now()).sort((a,b)=>read(a.start)-read(b.start));
  const named=items.filter(e=>e.title&&spec.q.includes(e.title.toLowerCase()));
  const list=named.length?named:spec.lessons&&items.some(lesson)?items.filter(lesson):items;
  if(!list.length)return toast(t('No matching events.'));
  jump(list[0].start);details(list[0])
 }
 function combined(ev=events,sc=school){
  const overrides=new Map(ev.filter(e=>e.sourceId).map(e=>[e.sourceId,e]));
  const lessons=sc.filter(e=>e.start&&!overrides.get(e.sourceId)?.changes?.hidden).map(original=>{
   const custom=overrides.get(original.sourceId);
   return {...original,...custom?.changes,original,id:custom?.id,school:true}
  });
  const colors=new Map();
  for(const row of ev)if(row.colors)for(const [id,value] of Object.entries(row.colors))colors.set(id,value);
  return [...ev.filter(e=>!e.todo&&!e.sourceId&&!e.colors&&!STUDY.test(e.notes||'')),...lessons].map(e=>{
   const value=colors.get(key(e));
   return value&&value[1]>(e.colorAt||0)?{...e,color:value[0],colorAt:value[1]}:e
  })
 }
 function tasks(ev=events,sc=school){
  const local=ev.filter(e=>e.todo),done=new Set(local.filter(e=>e.done).map(e=>e.ref));
  const hidden=new Set(ev.filter(e=>e.changes?.hidden).map(e=>e.sourceId));
  const synced=sc.filter(e=>e.task&&!done.has(e.sourceId)&&!hidden.has(e.sourceId)).map(e=>({...e,due:e.start,ref:e.sourceId}));
  return [...local.filter(e=>!e.done),...synced].sort((a,b)=>(a.due?+read(a.due):Infinity)-(b.due?+read(b.due):Infinity))
 }
 /* Read only, for "Hey Thaleon, what's on my plan today?": what Plan shows for one day (today unless a YYYY-MM-DD is given),
    with no prompts and no UI. Own items, moved or hidden linked items and the linked calendars, like Plan itself.
    events: {title,start,end,allDay,location,src}, start/end 'HH:MM' on that day ('' when it began earlier, ends later or is all day).
    todos: open to-dos due that day or earlier, {title,due:'YYYY-MM-DD',time:'HH:MM' or '',late,src}. src: plan, smartschool, google or outlook. */
 async function today(v){
  const id=meId(),none={events:[],todos:[]};
  v=v==null?date(new Date()):String(v);
  if(!id||!/^\d{4}-\d\d-\d\d$/.test(v)||!ok(v)||!await Media.caps('calendar'))return none;
  let ev=events,sc=school;
  // Plan already open with everything loaded: use it. Otherwise read the encrypted rows and the linked calendars once.
  if(!(uid===id&&root?.isConnected&&!loading&&day)){
   const rows=await all(col,{sort:'id'});
   ev=[];let linked=null;
   for(const row of rows){
    let data;try{data=JSON.parse(await E2E.open(row.payload))}catch{continue}
    if(row.planner){linked=feedList(data);continue}
    if(data?.todo||data?.colors||(data?.start&&data.end)||(data?.sourceId&&data.changes))ev.push({...data,id:row.id,school:false})
   }
   if(!linked)try{const cached=LS.get(feedsKey());linked=cached?feedList({feeds:JSON.parse(await E2E.open(cached))}):[]}catch{linked=[]}
   sc=[];
   for(const f of linked)try{sc.push(...(await feed(f)).events)}catch{}
   if(id!==meId())return none
  }
  const d=read(v),next=add(d,1),src=e=>e.school?e.kind||'smartschool':'plan';
  const events_=combined(ev,sc).filter(e=>!e.task&&read(e.start)<next&&read(e.end)>d)
   .sort((a,b)=>!!b.allDay-!!a.allDay||read(a.start)-read(b.start))
   .map(e=>{const a=read(e.start),b=read(e.end),timed=!e.allDay;
    return {title:String(e.title||''),start:timed&&a>=d?time(a):'',end:timed&&b<next?time(b):'',allDay:!!e.allDay,location:String(e.location||''),src:src(e)}});
  const todos=tasks(ev,sc).filter(e=>e.due&&read(e.due)<next).map(e=>{const at=read(e.due);
   return {title:String(e.title||''),due:date(at),time:e.due.length>10?time(at):'',late:+at<+d,src:src(e)}});
  return {events:events_,todos}
 }
 // Ticking off stays a tap. A ticked to-do keeps its title, so it can still be read back later.
 async function tickOff(e,check,box){
  const id=meId();
  check.disabled=true;
  try{
   const payload=await E2E.seal(JSON.stringify(e.todo?{todo:true,done:true,ref:'',title:e.title,due:e.due||''}:{todo:true,done:true,ref:e.ref||e.sourceId||''}),(await E2E.key()).pub);
   if(id!==meId())return;
   if(e.todo&&e.id)await edit(col,e.id,{payload});else await make(col,{user:id,payload});
   if(!here(id))return;
   await reload(false);
   if(box?.isConnected&&here(id))showTasks()
  }catch(_){if(check.isConnected){check.checked=false;check.disabled=false}toast(t('Calendar unavailable. Try again later.'))}
 }
 function todoHTML(items){
  let previous;
  return items.map(e=>{
   const d=e.due?read(e.due):null,group=d?date(d):'';
   const heading=group===previous?'':`<h4 class="taskday">${d?fmt(d,{weekday:'long',day:'numeric',month:'long'}):t('No due date')}</h4>`;
   previous=group;
   return `${heading}<div class="taskrow"><input type="checkbox" aria-label="${esc(e.title)}"><button type="button">
    ${e.school?'<small>'+esc(e.source)+' · '+(e.task==='test'?t('Test'):e.task==='homework'?t('Homework'):t('Task'))+'</small>':''}
    <b>${esc(e.title)}</b>${d?'<time>'+(e.due.length>10?time(d):t('All day'))+'</time>':''}
    <span>${esc([e.location,e.notes,e.extra].filter(Boolean).join('\n'))}</span></button></div>`
  }).join('')||'<p>'+t('All caught up!')+'</p>'
 }
 function wireTodos(list,items,box){
  if(!list)return;
  $$('.taskrow',list).forEach((row,i)=>{
   const e=items[i],check=$('input',row);
   $('button',row).onclick=()=>details(e);
   check.onchange=()=>tickOff(e,check,box)
  })
 }
 function showTasks(){
  const items=tasks();
  const box=sheet(`<h3>${t('To-do list')}</h3><div class="tasklist">${todoHTML(items)}</div><p class="plannote">${t('To add or change something, tell Thaleon.')}</p>`);
  wireTodos($('.tasklist',box),items,box)
 }
 function showHidden(){
  const hidden=events.filter(e=>e.changes?.hidden);
  const box=sheet(`<h3>${t('Hidden items')}</h3>${hidden.map(e=>`<button class="btn ghost sm restoretask">${t('Restore')} · ${esc(school.find(x=>x.sourceId===e.sourceId)?.title||t('Linked calendar'))}</button>`).join('')||'<p>'+t('All caught up!')+'</p>'}`);
  $$('.restoretask',box).forEach((b,i)=>b.onclick=()=>busy(b,()=>persist({...hidden[i],school:true},null,box).catch(()=>toast(t('Something went wrong.')))))
 }

 /* ---- Telling Thaleon: "add dentist Friday from 3 to 4 and buy milk", "move gym to 6", "football is cancelled" ---- */
 const ok=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d(T\d\d:\d\d)?$/.test(v)&&Number.isFinite(+read(v));
 const due=v=>ok(v)?(v.length>10?read(v).toISOString():v):'';
 // Words without accents or case, so "Réunion" matches "reunion" and "dentist" matches "dentists".
 const words=s=>String(s||'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+/gu)||[];
 const alike=(a,b)=>a===b||a.length>3&&b.length>3&&(a.startsWith(b)||b.startsWith(a));
 function onDay(x,v){
  const d=read(v);
  if(x.todo)return !!x.due&&date(read(x.due))===v;
  return read(x.start)<add(d,1)&&read(x.end)>d
 }
 function ends(x){
  if(x.end)return +read(x.end);
  if(x.due)return x.due.length===10?+add(read(x.due),1):+read(x.due);
  return Infinity
 }
 // Best title match first; among equals, the next one that has not ended yet, then the latest one before now.
 function locate(f,pool){
  const want=words(f.title),now=Date.now();
  let list=pool.filter(x=>x.title&&(!f.date||onDay(x,f.date)));
  if(want.length){
   const fit=x=>{const have=words(x.title),hit=want.filter(w=>have.some(h=>alike(h,w))).length;return hit/want.length+hit/Math.max(1,have.length)/10};
   const scored=list.map(x=>[x,fit(x)]).filter(([,s])=>s>=.5),best=Math.max(0,...scored.map(([,s])=>s));
   list=scored.filter(([,s])=>s>best-1e-9).map(([x])=>x)
  }
  const at=x=>x.start?+read(x.start):x.due?+read(x.due):Infinity,live=x=>ends(x)>=now;
  return list.sort((a,b)=>live(b)-live(a)||(live(a)?at(a)-at(b):at(b)-at(a)))
 }
 // Thaleon's local times become what is stored: instants for timed events, whole days with an exclusive end.
 function made(o){
  const a=read(o.start),allDay=o.allDay===true||o.start.length===10;
  let start,end;
  if(allDay){const last=ok(o.end)?read(o.end.slice(0,10)):a;start=date(a);end=date(add(last>a?last:a,1))}
  else{const b=ok(o.end)&&o.end.length>10?read(o.end):null;start=a.toISOString();end=(b>a?b:new Date(+a+3600000)).toISOString()}
  return {title:String(o.title).slice(0,160),location:String(o.location||'').slice(0,160),notes:String(o.notes||'').slice(0,3000),
   allDay,start,end,lead:Number.isInteger(o.remind)&&o.remind>=0?o.remind:null,color:'',colorAt:0}
 }
 function moved(e,o){
  const a=read(e.start),b=read(e.end),data={...e};
  if(o.title)data.title=String(o.title).slice(0,160);
  if(o.location)data.location=String(o.location).slice(0,160);
  if(o.remind==='off')data.lead=null;else if(Number.isInteger(o.remind)&&o.remind>=0)data.lead=o.remind;
  if(ok(o.start)||ok(o.end)){
   let s=new Date(a),allDay=!!e.allDay;
   if(ok(o.start)){
    s=read(o.start);
    // A new day without a time keeps the time it had; a time makes a whole-day event a timed one.
    if(o.start.length===10){if(!allDay)s.setHours(a.getHours(),a.getMinutes(),0,0)}else allDay=false
   }
   let f=null;
   if(ok(o.end))f=allDay?add(read(o.end.slice(0,10)),1):o.end.length>10?read(o.end):null;
   if(!f||f<=s)f=allDay?add(s,Math.max(1,Math.round((b-a)/86400000))):new Date(+s+(e.allDay?3600000:b-a));
   Object.assign(data,allDay?{allDay:true,start:date(s),end:date(f)}:{allDay:false,start:s.toISOString(),end:f.toISOString()})
  }
  return data
 }
 function resolve(ops){
  const out=[],seen=new Set();
  const named=f=>(f.title?'“'+f.title+'”':'')+(f.date?(f.title?' · ':'')+shortDate(read(f.date)):'');
  for(const o of ops.slice(0,12)){
   if(!o||typeof o!=='object')continue;
   if(o.op==='add'&&o.kind==='todo'&&o.title){out.push({type:'todo',data:{title:String(o.title).slice(0,160),due:due(o.due)}});continue}
   if(o.op==='add'&&o.title&&ok(o.start)){out.push({type:'add',data:made(o)});continue}
   if(!['change','delete','done'].includes(o.op))continue;
   const f=o.find&&typeof o.find==='object'?o.find:{},find={title:String(f.title||'').slice(0,120),date:ok(f.date)?f.date.slice(0,10):''};
   if(!find.title&&!find.date)continue;
   const pool=o.op==='done'?tasks():[...combined(),...tasks().filter(x=>x.todo)];
   let found=locate(find,pool);
   // "Clear Thursday": every item that day. Without a name, change and done need exactly one.
   if(!find.title&&o.op!=='delete'&&found.length!==1)found=[];
   for(const item of find.title?found.slice(0,1):found.slice(0,20)){
    const k=o.op+':'+(item.todo?'t'+item.id:key(item));
    if(seen.has(k))continue;seen.add(k);
    out.push(o.op==='change'?{type:'change',item,data:item.todo?{title:o.title?String(o.title).slice(0,160):item.title,due:ok(o.start)?due(o.start):item.due||''}:moved(item,o)}:{type:o.op,item})
   }
   if(!found.length)out.push({type:'miss',find:named(find)})
  }
  return out
 }
 const shortDate=d=>fmt(d,{weekday:'short',day:'numeric',month:'short'});
 function duration(a,b){
  const n=Math.round((b-a)/60000);
  return n>=60?Math.floor(n/60)+' h'+(n%60?' '+n%60+' min':''):n+' min'
 }
 // Short "when" for one line: Fri 18 Dec 15:00–16:00, Fri 18 Dec, or the to-do's due day.
 function when(x){
  if(x.todo&&!x.start)return x.due?shortDate(read(x.due))+(x.due.length>10?' '+time(read(x.due)):''):t('No due date');
  const a=read(x.start),b=read(x.end);
  return shortDate(a)+(x.allDay?(add(a,1)<b?' – '+shortDate(add(b,-1)):''):' '+time(a)+'–'+(date(a)===date(b)?'':shortDate(b)+' ')+time(b))
 }
 const bell=lead=>t('Reminder')+' · '+(lead==null?t('Off'):lead?duration(new Date(0),new Date(lead*60000)):'0 min');
 function line(c){
  const x=c.item,d=c.data,changes=[];
  if(c.type==='change'){
   if(x.todo){if((d.due||'')!==(x.due||''))changes.push(when(x)+' → '+when({todo:true,due:d.due}))}
   else{
    if(d.start!==x.start||d.end!==x.end||d.allDay!==x.allDay)changes.push(when(x)+' → '+when(d));
    if((d.location||'')!==(x.location||''))changes.push(d.location);
    if((d.lead??null)!==(x.lead??null))changes.push(bell(d.lead??null))
   }
  }
  const [mark,title,note]=
   c.type==='add'?['+',d.title,[t('New event'),when(d),d.location,d.lead!=null&&bell(d.lead)]]:
   c.type==='todo'?['+',d.title,[t('To-do list'),d.due&&when({todo:true,due:d.due})]]:
   c.type==='change'?['→',x.title!==d.title?x.title+' → '+d.title:x.title,[t('Edit'),...(changes.length?changes:[when(x)]),x.school&&x.source]]:
   c.type==='delete'?['−',x.title,[t('Delete'),when(x),x.school&&x.source]]:
   c.type==='done'?['✓',x.title,[t('Done'),x.school&&x.source]]:
   ['?',c.find,[t('Not found in your Plan')]];
  return `<li class="${c.type}"><i aria-hidden="true">${mark}</i><span><b>${esc(title)}</b><small>${esc(note.filter(Boolean).join(' · '))}</small></span></li>`
 }
 function say(text){const p=$('.planbar .note',root);if(p){p.textContent=text;p.hidden=!text}}
 function bar(){
  const form=document.createElement('form'),hint=t('Tell Thaleon what to change');
  form.className='comp planbar';
  form.innerHTML='<p class="note info" role="status" hidden></p><div class="inner"><div class="box"><textarea rows="1" maxlength="800" enterkeyhint="'+(PREFS.enter?'send':'enter')+'" placeholder="'+esc(hint)+'" aria-label="'+esc(hint)+'"></textarea>'+
   (Dict.ok()?'<button class="mic" type="button" title="'+t('Dictate')+'" aria-label="'+t('Dictate')+'">'+I('mic')+'</button>':'')+'</div>'+
   '<button class="send" type="submit" aria-label="'+t('Send')+'">'+I('send')+'</button></div>';
  const ta=$('textarea',form),mic=$('.mic',form),send=$('.send',form);
  const fit=()=>{ta.style.height='0px';ta.style.height=Math.max(42,Math.min(ta.scrollHeight+1,140))+'px'};
  ta.oninput=()=>{fit();say('')};
  ta.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&PREFS.enter){e.preventDefault();if(!e.repeat)form.requestSubmit()}};
  if(mic)mic.onclick=()=>Dict.start(ta,mic);
  // Keep the keyboard open when the send button is pressed, like in chats.
  send.addEventListener('pointerdown',e=>{if(document.activeElement===ta)e.preventDefault()});
  form.onsubmit=e=>{e.preventDefault();if(Dict.on)Dict.stop(true);const q=ta.value.trim();if(q)tell(q)};
  return form
 }
 async function tell(q,anchor){
  const id=meId(),form=$('.planbar',root);
  if(!form||telling)return;
  const ta=$('textarea',form),send=$('.send',form);
  if(ta.value!==q){ta.value=q;ta.dispatchEvent(new Event('input'))}
  // Colours stay a quick command on this device: "make football red".
  const colors=colorSpec(q.toLowerCase().normalize('NFC'));
  if(colors)return showColors({...colors,uid:id});
  telling=true;say('');form.classList.add('busy');send.disabled=true;
  try{
   if(!await Media.caps('calendar'))throw Error();
   const tier=AI.tier(true);
   const r=await req('/api/p2/ai/ask',{body:{calendar:true,plan:true,q:q.slice(0,800),lang:LANG,tier,pcOptIn:tier!=='easy',anchor:local(anchor||new Date())}});
   if(!here(id))return;
   if(r.kind!=='plan')throw Error();
   const {ops,reply}=JSON.parse(r.text),changes=resolve(Array.isArray(ops)?ops:[]);
   if(!changes.some(c=>c.type!=='miss'))return say(changes.length?t('Not found in your Plan')+': '+changes.map(c=>c.find).join(', '):String(reply||'')||t('Thaleon found nothing to change. Try saying it differently.'));
   offer(changes,q)
  }catch(_){if(here(id))say(t('Thaleon is taking a break. Try again in a minute.'))}
  finally{telling=false;if(form.isConnected){form.classList.remove('busy');send.disabled=false}}
 }
 // Nothing changes before Save: every change is listed first, including what Thaleon could not find.
 function offer(changes,q=''){
  const id=meId(),ready=changes.filter(c=>c.type!=='miss');
  // A "Saved" from the last change must not cover the new preview.
  $('#toast')?.classList.remove('on');
  const box=sheet(`<h3>${q?'Thaleon':esc(Hub.label('Plan'))}</h3>${q?'<p class="planq">'+esc(q)+'</p>':''}
   <ul class="planops">${changes.map(line).join('')}</ul>${q?'<p class="plannote">'+t('Only this sentence and the date go to Thaleon, not your Plan.')+'</p>':''}
   <div class="btns"><button class="btn ghost" type="button" data-close>${t('Cancel')}</button><button class="btn apply" type="button">${t('Save')+(ready.length>1?' ('+ready.length+')':'')}</button></div>`);
  const btn=$('.apply',box);
  btn.onclick=()=>busy(btn,async()=>{
   if(btn.disabled||!here(id))return;
   btn.disabled=true;
   const warn=await apply(ready);
   if(!here(id))return;
   if(box.isConnected)closeSheet();
   const ta=$('.planbar textarea',root);
   if(q&&ta&&ta.value.trim()===q.trim()){ta.value='';ta.dispatchEvent(new Event('input'))}
   toast(warn||t('Saved'));
   // Show where the first change landed, scrolled to its time.
   const first=ready.find(c=>c.data?.start||c.item?.start),at=first&&(first.data?.start||first.item.start);
   if(at)day=add(read(at),0);
   await reload(false);
   if(at&&at.length>10&&here(id)){const sc=$('.calbody',root),d=read(at);if(sc)sc.scrollTop=Math.max(0,(d.getHours()+d.getMinutes()/60)*(weekly?64:90)-90)}
  })
 }
 async function apply(list){
  const id=meId();let failed=0,warn='';
  if(list.some(c=>c.data?.lead!=null&&alarm(c.data)>Date.now())){
   if(Push.state()==='off')try{await Push.enable()}catch(_){}
   if(Push.state()!=='on')warn=Push.state()==='ios'?t('Add Paul2 to your Home Screen first.'):t('Turn on notifications')
  }
  const pub=(await E2E.key()).pub,seal=x=>E2E.seal(JSON.stringify(x),pub);
  for(const c of list){
   if(id!==meId())return '';
   const e=c.item,d=c.data;
   try{
    if(c.type==='add')await make(col,{user:id,payload:await seal({title:d.title,location:d.location,notes:d.notes,allDay:d.allDay,start:d.start,end:d.end,lead:d.lead,color:'',colorAt:0}),notifyAt:alarm(d)>Date.now()?alarm(d):0});
    else if(c.type==='todo')await make(col,{user:id,payload:await seal({todo:true,title:d.title,due:d.due,notes:''})});
    else if(c.type==='change'&&e.todo)await edit(col,e.id,{payload:await seal({todo:true,title:d.title,due:d.due,notes:e.notes||''})});
    else if(c.type==='change')await save(e,d);
    else if(c.type==='delete'&&e.school)await save(e,{...e,hidden:true,lead:null});
    else if(c.type==='delete')await kill(col,e.id);
    else if(c.type==='done'&&e.todo)await edit(col,e.id,{payload:await seal({todo:true,done:true,ref:'',title:e.title,due:e.due||''})});
    else if(c.type==='done')await make(col,{user:id,payload:await seal({todo:true,done:true,ref:e.ref||e.sourceId||''})})
   }catch(_){failed++}
  }
  return failed?t('Check which changes were saved.'):warn
 }
 // From anywhere in the app (the Thaleon chat, "Add with Thaleon" on a message, voice): Plan opens and shows the changes.
 function later(spec){
  spec.uid=meId();spec.at=Date.now();
  if(!root?.isConnected||loading){pending=spec;if(!root?.isConnected)go('#/plan')}else dispatch(spec)
 }
 function ask(text='',created){
  const anchor=created instanceof Date?created:created?dt(created):new Date();
  later({tell:(t('Add to my Plan:')+' '+String(text).trim()).slice(0,800),anchor:Number.isFinite(+anchor)?anchor:new Date()})
 }

 /* ---- Sentences in the Thaleon chat that belong to Plan ---- */
 // Whole words in any language (JavaScript's \b only knows a-z, so "adaugă" or "lunedì" would never end a word).
 const word=list=>new RegExp('(?:^|[^\\p{L}\\p{N}])(?:'+list+')(?=$|[^\\p{L}\\p{N}])','u');
 const PLACE=word('calendar|events?|meetings?|agenda|afspraak|afspraken|kalender|termine?|calendrier|événements?|evenimente?|eventi|evento|plan|planner|planning|planul|piano|to[ -]?dos?|tasks?|takenlijst|taken|aufgaben?|aufgabenliste|tâches?|compiti|attività|sarcini|sarcina');
 const WHEN=word("appointment|dentist|doctor|dinner|lunch|practice|training|party|meeting|birthday|tomorrow|today|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morgen|vandaag|vanavond|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|heute|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|demain|aujourd'hui|ce soir|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|domani|oggi|stasera|lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica|mâine|azi|diseară|luni|marți|miercuri|joi|vineri|sâmbătă|duminică|\\d{1,2}(?::\\d\\d)?\\s?(?:am|pm|h|uur|uhr)|\\d{1,2}:\\d\\d");
 const CHANGE=new RegExp('^(?:(?:hey|ok|okay|please|can you|could you|would you|thaleon|kun je|kan je|wil je|bitte|kannst du|peux-tu|tu peux|puoi|poți)[, ]+)*(?:add|put|set|schedule|book|move|reschedule|postpone|shift|rename|cancel|delete|remove|remind me|tick off|cross off|voeg|zet|plan|verplaats|verzet|verwijder|wis|schrap|herinner me|füge|trag|plane|verschiebe|verlege|lösche|entferne|streiche|erinnere mich|ajoute|mets|planifie|déplace|décale|supprime|annule|rappelle-moi|aggiungi|metti|pianifica|sposta|elimina|cancella|ricordami|adaugă|pune|programează|mută|șterge|anulează|amintește-mi)(?=$|[^\\p{L}\\p{N}])','u');
 const DONE=word('(?:is|are|ist|est|è|e) (?:done|finished|cancelled|canceled|klaar|gedaan|erledigt|fait|fini|fatto|gata)');
 const LOOK=/^(?:what(?:'s| is| do i have)|wat (?:staat|heb|is)|was (?:steht|habe|ist)|qu'(?:est-ce|ai-je|y a-t-il)|que (?:dois|ai)|cosa (?:ho|c'è)|ce (?:am|e|scrie))(?=$|[^\p{L}\p{N}])/u;
 function colorSpec(q){
  const tokens=q.match(/#[a-f0-9]{6}|\p{L}+/gu)||[];
  const rainbow=/rainbow|regenboog|regenbogen|arc.en.ciel|curcubeu|arcobaleno/.test(q);
  const colors=rainbow?palette.slice(0,7).map(p=>p[1]):[...new Set(tokens.map(w=>validColor(w)?w:palette.find(p=>p[2].split(' ').includes(w))?.[1]).filter(Boolean))];
  const lessons=/\b(?:lessons?|classes|lessen|cours|unterricht|stunden|schulstunden|lezioni|lezione|lecții|lectii|orele|smartschool)\b/i.test(q);
  const calendar=lessons||/calendar|events?|meetings?|agenda|afspraak|afspraken|kalender|termine?|calendrier|événements?|eveniment|eventi|evento/.test(q);
  const change=word('change|make|set|turn|paint|colou?r|recolou?r|alternate|switch|maak|kleur|verander|färbe|mach|ändere|mets|colore|changez|cambia|rendi|colora|schimbă|fă').test(q);
  if(!colors.length||(!calendar&&!change)||/^(?:schedule|add|plan|create|book)\b/.test(q))return null;
  if(!change&&!rainbow&&!/\b(?:vary|alternate|between|each|every|all)\b/.test(q))return null;
  if(!calendar&&!/^(?:(?:can you|please|could you|thaleon)[ ,]+)*(?:change|make|set|turn|paint|colou?r|recolou?r)\b/.test(q))return null;
  return {q,colors,lessons}
 }
 function command(text){
  const q=text.toLowerCase().normalize('NFC').replace(/[’‘]/g,"'").trim();
  const colors=colorSpec(q);
  if(colors){later(colors);return true}
  if(CHANGE.test(q)&&(PLACE.test(q)||WHEN.test(q))||DONE.test(q)&&PLACE.test(q)){later({tell:text.trim().slice(0,800)});return true}
  if(LOOK.test(q)&&PLACE.test(q)){later({look:/tomorrow|morgen|demain|domani|mâine/.test(q)?1:0});return true}
  if(/next(?! to)|volgende|nächste|prochain|prossim|următor/.test(q)&&(PLACE.test(q)||/what.s next|what is next/.test(q))){
   later({q,up:true,lessons:/\b(?:lessons?|classes|lessen|cours|unterricht|stunden|lezioni|lecții|lectii|orele|smartschool)\b/i.test(q)});return true
  }
  return false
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
    toast(t('Saved'));
    const ta=$('.planbar textarea',root);
    if(ta&&ta.value.trim().toLowerCase().normalize('NFC')===q){ta.value='';ta.dispatchEvent(new Event('input'))}
   }catch(_){toast(t('Check which changes were saved.'))}
   finally{if(box.isConnected)closeSheet();if(owner===meId()&&root)await reload(false)}
  })
 }
 function draw(){
  if(!root||uid!==meId())return;
  const view=$('.calview',root);if(!view)return;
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
  const todo=tasks(),dated=todo.filter(e=>e.due&&!e.school);
  const due=x=>dated.filter(e=>date(read(e.due))===x.v).map(e=>`<button class="daytask" data-task="${dated.indexOf(e)}">✓ ${e.due.length>10?time(read(e.due)):t('All day')} · ${esc(e.title)}</button>`).join('');
  const selected=days.find(x=>x.v===date(day)),visible=weekly?days:[selected];
  const empty=!loading&&!full.length&&!todo.length;
  function card(x){
   const e=x.e,style=e.allDay?'':`top:${x.top}px;height:${x.bottom-x.top-3}px;left:${100*x.lane/x.width}%;width:calc(${100/x.width}% - 4px)`;
   const details=(e.allDay?t('All day'):x.range)+(e.location?' · '+e.location:'');
   return `<button class="calitem${e.school?' school '+e.kind:''}" data-event="${x.id}" data-slice="${x.v}" style="${style};${validColor(e.color)?'--tone:'+e.color:''}" title="${esc(e.title+' · '+details)}">
    <b>${esc(e.title)}</b><span>${esc(details)}</span>
    ${e.school?'<small>'+esc(e.source)+'</small>':''}</button>`
  }
  function dateButton({v,d,items}){
   return `<button data-day="${v}" aria-pressed="${v===date(day)}" class="${v===today?'today':''}">${fmt(d,{weekday:'short'})}<b>${d.getDate()}</b><span>${items.some(x=>!x.e.school)?'<i></i>':''}${items.some(x=>x.e.school)?'<i class="mint"></i>':''}</span></button>`
  }
  const short=d=>fmt(d,{day:'numeric',month:'short'});
  const label=weekly?short(week)+' – '+short(days[6].d):fmt(day,{weekday:'long',day:'numeric',month:'short'});
  const count=todo.length>99?'99+':todo.length;
  root.classList.toggle('weekly',weekly);
  view.innerHTML=`<header><h1>${esc(Hub.label('Plan'))}</h1>
   <div class="calmode"><div><button data-mode="day" aria-pressed="${!weekly}">${t('Day')}</button><button data-mode="week" aria-pressed="${weekly}">${t('Week')}</button></div></div>
   <button id="caltodo" class="ibtn" aria-label="${t('To-do list')} · ${todo.length}" title="${t('To-do list')}">${I('check')}${todo.length?'<span class="badge">'+count+'</span>':''}</button>
   <button id="caloptions" class="ibtn" aria-label="${t('Calendar options')}" title="${t('Calendar options')}">${I('more')}</button></header>
   <div class="planmain"><div class="calwrap"><div class="calbar"><label>${fmt(day,{month:'long',year:'numeric'})}${I('down')}<input type="date" value="${date(day)}" aria-label="${t('Calendar')}"></label>
   <button class="btn ghost sm" data-day="${today}">${t('Today')}</button><button class="ibtn prev" data-day="${date(add(day,-7))}" aria-label="${t('Previous week')}">${I('chev')}</button>
   <button class="ibtn" data-day="${date(add(day,7))}" aria-label="${t('Next week')}">${I('chev')}</button></div>
   <div class="calweek" aria-label="${label}">${days.map(dateButton).join('')}</div>
   ${err?'<p role="alert">'+esc(err)+'</p>':''}
   ${!weekly&&!selected.items.length&&!due(selected)?'<p>'+(loading?'…':t('Nothing planned for this day.'))+'</p>':''}
   ${empty?'<p class="planhint">'+t('Plan with one sentence. Type or say it in the box below, for example: “Dentist on Friday from 3 to 4 and buy milk”.')+'</p>':''}
   ${visible.some(x=>due(x))?'<div class="daytasks">'+visible.map(x=>'<div>'+due(x)+'</div>').join('')+'</div>':''}
   ${visible.some(x=>x.daily.length)?'<div class="caldays">'+visible.map(x=>weekly?'<div>'+x.daily.map(card).join('')+'</div>':x.daily.map(card).join('')).join('')+'</div>':''}
   <div class="calbody"><div class="calgrid" style="min-width:${weekly?0:selected.count*133+55}px">
   ${Array.from({length:24},(_,i)=>`<span class="calhour">${pad(i)}:00</span>`).join('')}
   <div class="callanes">${visible.map(x=>`<div data-column="${x.v}">${x.timed.map(card).join('')}</div>`).join('')}</div></div></div>
   ${weekly?`<div class="calagenda">${days.map(x=>`<div class="calrow">${dateButton(x)}<div>${due(x)}${x.items.length?[...x.daily,...x.timed].map(card).join(''):due(x)?'':'—'}</div></div>`).join('')}</div>`:''}</div>
   <aside class="plantodo" aria-label="${t('To-do list')}"><h2>${t('To-do list')}</h2><div class="tasklist">${todoHTML(todo)}</div></aside></div>`;
  $$('[data-task]',view).forEach(b=>b.onclick=()=>details(dated[b.dataset.task]));
  clearTimeout(clockTimer);
  const shown=root;
  function clock(){
   if(shown!==root||!view.isConnected)return;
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
   clockTimer=setTimeout(clock,60000-now.getSeconds()*1000-now.getMilliseconds()+20)
  }
  clock();
  const first=Math.min(...visible.map(x=>x.timed[0]?.top??Infinity));
  const sc=$('.calbody',view);
  sc.scrollTop=Math.max(0,visible.some(x=>x.v===today)?mins(new Date())*hour/60-sc.clientHeight*.38:(Number.isFinite(first)?first:8*hour)-20);
  $$('[data-mode]',view).forEach(b=>b.onclick=()=>{
   weekly=b.dataset.mode==='week';LS.set('p2m-week-'+uid,weekly);draw()
  });
  $$('[data-day]',view).forEach(b=>b.onclick=()=>jump(b.dataset.day));
  $$('[data-event]',view).forEach(b=>b.onclick=()=>details(full[b.dataset.event].e));
  wireTodos($('.plantodo .tasklist',view),todo);
  $('.calbar input',view).onchange=e=>{if(e.target.value)jump(e.target.value)};
  $('#caltodo',view).onclick=showTasks;
  const hidden=events.filter(e=>e.changes?.hidden).length;
  $('#caloptions',view).onclick=()=>menu([
   {icon:feeds.length?'check':'link',label:t('Linked calendars')+(feeds.length?' · '+feeds.length:''),run:()=>connect()},
   hidden&&{icon:'eye',label:t('Hidden items')+' · '+hidden,run:showHidden},
   {icon:'refresh',label:t('Refresh'),run:()=>reload()}
  ],esc(Hub.label('Plan')))
 }
 function jump(v){day=add(read(v),0);draw()}
 // Pull down on a phone to refresh, with the same animation as News.
 function pull(host){
  let sc=null,kind='',y0=0,x0=0,d=0,on=false,run=false,bar=null;
  host.addEventListener('touchstart',e=>{
   if(run||e.touches.length>1)return;
   const s=e.target.closest('.calbody,.calagenda');
   if(!s||s.scrollTop>0||$('#scrim'))return;
   sc=s;kind=s.classList.contains('calagenda')?'.calagenda':'.calbody';y0=e.touches[0].clientY;x0=e.touches[0].clientX;d=0;on=false
  },{passive:true});
  host.addEventListener('touchmove',e=>{
   if(!sc||run)return;
   const p=e.touches[0],dy=p.clientY-y0,dx=Math.abs(p.clientX-x0);
   if(!on){if(dy<0||dx>Math.max(8,dy)||sc.scrollTop>0){sc=null;return}if(dy<6)return;on=true;bar=pullBar();sc.before(bar.el)}
   if(e.cancelable)e.preventDefault();d=dy;bar.progress(dy)
  },{passive:false});
  host.addEventListener('touchend',async()=>{
   if(!sc||run)return;
   const b=bar;sc=null;
   if(!on||d<78){on=false;b?.el.remove();return}
   run=true;b.loading();
   try{
    await Promise.all([reload(true,null,true),new Promise(r=>setTimeout(r,790))]);
    const top=root&&$(kind,root);if(top&&!b.el.isConnected)top.before(b.el);
    b.done();await new Promise(r=>setTimeout(r,210))
   }catch{}
   finally{b.el.remove();run=false;on=false;d=0}
  });
  host.addEventListener('touchcancel',()=>{if(!run){bar?.el.remove();sc=null;on=false}})
 }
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
 async function save(e,data){
  const id=meId();
  if(!await Media.caps('calendar')||id!==meId())throw Error();
  if(!data)return kill(col,e.id);
  const {title,location,notes,allDay,start,end}=data;
  let record={title,location,notes,allDay,start,end,lead:data.lead??null};
  if(!e.school||data.color!==e.color){
   record.color=data.color||'';record.colorAt=data.color!==e.color?Date.now():e.colorAt||0
  }
  if(e.school){
   if(!e.sourceId)throw Error();
   // Only store changed fields. Newly published details of linked items still flow through.
   const changes={};if(data.hidden)changes.hidden=true;
   if(e.id&&e.colorAt&&data.color===e.color){changes.color=e.color;changes.colorAt=e.colorAt}
   for(const k of Object.keys(record))if(record[k]!==e.original[k]){
    if((k==='start'||k==='end')&&!allDay&&+read(record[k])===+read(e.original[k]))continue;
    changes[k]=record[k]
   }
   record={sourceId:e.sourceId,changes}
  }
  const payload=await E2E.seal(JSON.stringify(record),(await E2E.key()).pub);
  if(id!==meId())throw Error();
  const notifyAt=alarm(data)>Date.now()?alarm(data):0;
  if(e.id)await edit(col,e.id,{payload,notifyAt});else await make(col,{user:id,payload,notifyAt})
 }
 async function persist(e,data,box){
  const id=meId(),view=root;
  await save(e,data);
  if(id!==meId())return;
  if(box?.isConnected)closeSheet();
  toast(data?t('Saved'):e.school?t('Restored'):t('Deleted'));
  if(root&&root===view)await reload(loading)
 }
 // Read only. Changes go through Thaleon; "Change with Thaleon" puts the item into the box below.
 function details(e){
  const todo=e.todo&&!e.start;
  let at;
  if(todo)at=e.due?shortDate(read(e.due))+' · '+(e.due.length>10?time(read(e.due)):t('All day')):t('No due date');
  else{
   const a=read(e.start),b=read(e.end);
   at=shortDate(a)+(e.allDay?' · '+t('All day')+(add(a,1)<b?' – '+shortDate(add(b,-1)):''):
    ' · '+time(a)+' – '+(date(a)===date(b)?'':shortDate(b)+' ')+time(b)+' · '+duration(a,b))
  }
  const box=sheet(`<div class="lesson"><small>${esc(e.school?e.source:todo?t('To-do list'):Hub.label('Plan'))}</small><h3>${esc(e.title)}</h3>
   <p>${esc(at)}</p>${e.location?'<b>'+esc(e.location)+'</b>':''}<div class="lessontext"></div>
   ${!todo&&e.lead!=null?'<p>'+esc(bell(e.lead))+'</p>':''}
   ${e.school&&e.id?`<details><summary>${t('Original')}</summary><div>${esc([e.original.title,e.original.start,e.original.end,e.original.location,e.original.notes].filter(Boolean).join('\n'))}</div></details>`:''}
   <p class="plannote">${t('To add or change something, tell Thaleon.')}</p>
   <div class="btns">${e.school&&e.id?`<button class="btn ghost restore" type="button">${t('Restore')}</button>`:''}<button class="btn change" type="button">${t('Change with Thaleon')}</button></div></div>`);
  const notes=$('.lessontext',box);
  for(const part of [e.notes,e.extra,e.url].filter(Boolean).join('\n').split(/(https?:\/\/[^\s<>"']+)/gi)){
   if(/^https?:\/\//i.test(part)){
    const a=document.createElement('a');a.textContent=part;a.href=part;a.target='_blank';a.rel='noopener noreferrer';notes.append(a)
   }else notes.append(part)
  }
  $('.change',box).onclick=()=>{
   closeSheet();
   const ta=$('.planbar textarea',root);if(!ta)return;
   ta.value=e.title+' ('+when(e)+') ';ta.dispatchEvent(new Event('input'));ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length)
  };
  if(e.school&&e.id)$('.restore',box).onclick=()=>busy($('.restore',box),()=>persist(e,null,box).catch(()=>toast(t('Something went wrong.'))))
 }
 return {open,reset,ask,command,today,tell:text=>later({tell:String(text||'').trim().slice(0,800)})}
})();
