/* Paul2 calendar: timed instants, or local dates with an exclusive end. */
const Cal=(()=>{
 const pad=n=>String(n).padStart(2,'0'), date=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),
  time=d=>pad(d.getHours())+':'+pad(d.getMinutes()),local=d=>date(d)+'T'+time(d),
  read=v=>new Date(v.length===10?v+'T00:00':v), add=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n),
  fmt=(d,o)=>d.toLocaleDateString(LOC(),o), col='calendar_events', link=()=>'p2m-planner-'+meId();
 let weekly=false,day,root,uid,events=[],school=[],seq=0,err='',loading=false;
 function reset(){seq++;root=null;events=[];school=[];day=null;uid=null;err='';loading=false}
 function current(n){return n===seq&&uid===meId()&&root?.isConnected}
 async function open(el){
  reset();uid=meId();weekly=LS.get('p2m-week-'+uid)===true;day=add(new Date(),0);
  el.innerHTML='<section class="cal"></section>';root=el.firstChild;
  await reload()
 }
 async function feed(url){
  const r=await req('/api/p2/planner',{body:{url}});
  return r.events.map(e=>({...e,school:true}))
 }
 async function reload(refreshSchool=true){
  const n=++seq;loading=true;err='';draw();
  try{
   if(!await Media.caps('calendar'))throw Error();
   const rows=await all(col,{sort:'id'});if(!current(n))return;
   const list=[];
   for(const row of rows){
    const data=JSON.parse(await E2E.open(row.payload));
    if(!current(n))return;
    if(data?.start&&data.end)list.push({...data,id:row.id,school:false});else err=t('Some events could not be decrypted.')
   }
   events=list;
   const saved=LS.get(link());
   if(saved&&refreshSchool){
    draw();
    try{
     const url=await E2E.open(saved);if(!url||!current(n))throw Error();
     const next=await feed(url);if(current(n))school=next
    }catch(_){if(current(n))err=t('Could not refresh Smartschool. Check your link.')}
   }else if(!saved)school=[]
  }catch(_){if(current(n))err=t('Calendar unavailable. Try again later.')}
  if(current(n)){loading=false;draw()}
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
 function draw(){
  if(!root||uid!==meId())return;
  const week=add(day,-((day.getDay()+6)%7)),today=date(new Date());
  const full=[...events,...school].map((e,id)=>({e,id,a:read(e.start),b:read(e.end)}));
  const hour=weekly?64:90,mins=d=>d.getHours()*60+d.getMinutes();
  // Each date gets independent slices so overnight events can change lanes at midnight.
  const days=Array.from({length:7},(_,i)=>{
   const d=add(week,i),next=add(d,1),v=date(d);
   const items=full.filter(x=>x.a<next&&x.b>d).map(x=>({...x}));
   const timed=items.filter(x=>!x.e.allDay),daily=items.filter(x=>x.e.allDay);
   for(const x of timed){
    x.top=x.a<d?0:mins(x.a)*hour/60;
    x.bottom=Math.max(x.top+(weekly?39:48),x.b>=next?24*hour:mins(x.b)*hour/60);
    x.range=(x.a<d?'00:00':time(x.a))+' – '+(x.b>=next?'24:00':time(x.b))
   }
   return {d,v,items,timed,daily,count:lanes(timed)}
  });
  const selected=days.find(x=>x.v===date(day)),visible=weekly?days:[selected];
  function card(x){
   const e=x.e,style=e.allDay?'':`top:${x.top}px;height:${x.bottom-x.top-3}px;left:${100*x.lane/x.width}%;width:calc(${100/x.width}% - 4px)`;
   const details=(e.allDay?t('All day'):x.range)+(e.location?' · '+e.location:'');
   return `<button class="calitem${e.school?' school':''}" data-event="${x.id}" style="${style}" title="${esc(e.title+' · '+details)}">
    <b>${esc(e.title)}</b><span>${esc(details)}</span>
    ${e.school?'<small>Smartschool</small>':''}</button>`
  }
  function dateButton({v,d,items}){
   return `<button data-day="${v}" aria-pressed="${v===date(day)}" class="${v===today?'today':''}">${fmt(d,{weekday:'short'})}<b>${d.getDate()}</b><span>${items.some(x=>!x.e.school)?'<i></i>':''}${items.some(x=>x.e.school)?'<i class="mint"></i>':''}</span></button>`
  }
  const short=d=>fmt(d,{day:'numeric',month:'short'});
  const label=weekly?short(week)+' – '+short(days[6].d):fmt(day,{weekday:'long',day:'numeric',month:'short'});
  root.classList.toggle('weekly',weekly);
  root.innerHTML=`<header><button class="ibtn" data-go="#/chats" aria-label="${t('Chats')}">${I('back')}</button>
   <h1>${t('Calendar')}</h1><button class="btn ghost sm" id="school" ${loading?'disabled':''}>${I(LS.get(link())?'check':'link')} Smartschool</button>
   <button class="ibtn" id="reloadcal" aria-label="${t('Refresh')}" ${loading?'disabled':''}>${I('refresh')}</button></header>
   <div class="calwrap"><div class="calbar"><label>${fmt(day,{month:'long',year:'numeric'})}${I('down')}<input type="date" value="${date(day)}" aria-label="${t('Calendar')}"></label>
   <button class="btn ghost sm" data-day="${today}">${t('Today')}</button><button class="ibtn prev" data-day="${date(add(day,-7))}" aria-label="${t('Previous week')}">${I('chev')}</button>
   <button class="ibtn" data-day="${date(add(day,7))}" aria-label="${t('Next week')}">${I('chev')}</button></div>
   <div class="calmode"><div><button data-mode="day" aria-pressed="${!weekly}">${t('Day')}</button><button data-mode="week" aria-pressed="${weekly}">${t('Week')}</button></div><strong>${label}</strong></div>
   <div class="calweek">${days.map(dateButton).join('')}</div>
   <div class="calbar actions">
   <button id="calask" class="btn ghost">${I('thaleon')}${t('Ask Thaleon')}</button><button id="calnew" class="btn">${I('plus')}${t('New event')}</button></div>
   ${err?'<p role="alert">'+esc(err)+'</p>':''}
   ${!weekly&&!selected.items.length?'<p>'+(loading?'…':t('Nothing planned for this day.'))+'</p>':''}
   ${visible.some(x=>x.daily.length)?'<div class="caldays">'+visible.map(x=>weekly?'<div>'+x.daily.map(card).join('')+'</div>':x.daily.map(card).join('')).join('')+'</div>':''}
   <div class="calbody"><div class="calgrid" style="min-width:${weekly?0:selected.count*133+55}px">
   ${Array.from({length:24},(_,i)=>`<button data-hour="${i}">${pad(i)}:00</button>`).join('')}
   <div class="callanes">${visible.map(x=>`<div data-column="${x.v}">${x.timed.map(card).join('')}</div>`).join('')}</div></div></div>
   ${weekly?`<div class="calagenda">${days.map(x=>`<div class="calrow">${dateButton(x)}<div>${x.items.length?[...x.daily,...x.timed].map(card).join(''):'—'}</div></div>`).join('')}</div>`:''}</div>`;
  const first=Math.min(...visible.map(x=>x.timed[0]?.top??Infinity));
  $('.calbody',root).scrollTop=Math.max(0,(Number.isFinite(first)?first:8*hour)-20);
  $$('[data-mode]',root).forEach(b=>b.onclick=()=>{
   weekly=b.dataset.mode==='week';LS.set('p2m-week-'+uid,weekly);draw()
  });
  $$('[data-day]',root).forEach(b=>b.onclick=()=>jump(b.dataset.day));
  $$('[data-event]',root).forEach(b=>b.onclick=()=>editor(full[b.dataset.event].e));
  $$('[data-hour]',root).forEach(b=>b.onclick=ev=>{
   if(weekly){
    const rect=$('.callanes',root).getBoundingClientRect();
    if(ev.clientX>=rect.left)return create(+b.dataset.hour,days[Math.min(6,Math.floor(7*(ev.clientX-rect.left)/rect.width))].d)
   }
   create(+b.dataset.hour,day)
  });
  $('.calbar input',root).onchange=e=>{if(e.target.value)jump(e.target.value)};
  $('#calnew').onclick=()=>create(9);$('#calask').onclick=()=>ask('',day);
  $('#school').onclick=connect;$('#reloadcal').onclick=()=>reload()
 }
 function jump(v){day=add(read(v),0);draw()}
 function create(hour,d=day){editor({start:date(d)+'T'+pad(hour)+':00'})}
 function connect(){
  if(loading)return;
  const saved=LS.get(link()),id=meId();
  const box=sheet(`<h3>Smartschool</h3><p>${t('Paste your private Planner ICS link. Paul2 reads it when you open or refresh Calendar. School events are read-only.')}</p>
  <input class="in" placeholder="https://…smartschool.be/planner/sync/ics/…" type="password" autocomplete="off" maxlength="1024" aria-label="Smartschool ICS">
  <div class="btns">${saved?'<button class="btn dangerghost">'+t('Disconnect')+'</button>':''}<button class="btn sync">${t('Connect')}</button></div>`);
  if(saved)$('.dangerghost',box).onclick=()=>{if(id!==meId())return;seq++;loading=false;LS.set(link(),null);school=[];err='';closeSheet();draw()};
  const btn=$('.sync',box);
  btn.onclick=()=>busy(btn,async()=>{
   try{
    const url=$('input',box).value.trim();
    if(!/^((https|webcal):\/\/)[a-z0-9-]+\.smartschool\.be\/planner\/sync\/ics\/[a-z0-9_-]+\/[a-z0-9_-]+\/?$/i.test(url))throw Error();
    if(!box.isConnected||id!==meId())return;
    const next=await feed(url);
    if(!box.isConnected||meId()!==id)return;
    const payload=await E2E.seal(url,(await E2E.key()).pub);
    if(!box.isConnected||meId()!==id)return;
    LS.set(link(),payload);if(LS.get(link())!==payload)throw Error();
    school=next;err='';seq++;loading=false;closeSheet();draw()
   }catch(_){toast(t('Could not refresh Smartschool. Check your link.'))}
  })
 }
 function ask(text='',created){
  const pc=AI.pc(),id=meId(),anchor=created instanceof Date?created:created?dt(created):new Date();
  const box=sheet(`<h3>${t('Add with Thaleon')}</h3><p>${t('Only the text below and its reference date are sent for review. Check the draft before saving.')}</p>
  <p>${pc?t('Qwen3 8B · Runs on Paul2’s PC'):t('Basic')} · ${fmt(anchor,{dateStyle:'medium'})}</p>
  <textarea class="in caltext" maxlength="500" placeholder="${t('Football tomorrow at 5 pm at the park')}">${esc(text.slice(0,500))}</textarea>
  <div class="btns"><button class="btn ghost">${t('New event')}</button><button class="btn draft">${t('Preview')}</button></div>`);
  $('.ghost',box).onclick=()=>editor({});
  const btn=$('.draft',box);
  btn.onclick=()=>busy(btn,async()=>{
   const q=$('textarea',box).value.trim();if(!q||id!==meId())return;
   try{
    if(!await Media.caps('calendar')||!box.isConnected||id!==meId())throw Error();
    const r=await req('/api/p2/ai/ask',{body:{calendar:true,q,lang:LANG,pcOptIn:pc,anchor:local(anchor)}});
    if(!box.isConnected||id!==meId())return;
    if(r.kind!=='calendar')throw Error();
    const {start,end,title,location,allDay}=JSON.parse(r.text);
    editor({start,end,title,location,allDay},r.mode==='pc'?'Qwen3 8B':t('Basic'))
   }catch(_){if(box.isConnected)toast(t('Could not create a draft. Enter the event manually.'))}
  })
 }
 function editor(e,model){
  const id=meId(),valid=v=>v&&Number.isFinite(+read(v)),a=valid(e.start)?read(e.start):null,
   b=valid(e.end)&&read(e.end)>a?read(e.end):a?new Date(+a+3600000):null;
  function field(k,label,v,type='text'){
   return `<label>${label}<input class="in" name="${k}" type="${type}" value="${esc(v)}" maxlength="160" ${k!=='place'?'required':''}></label>`
  }
  const box=sheet(`<h3>${e.school?'Smartschool':model?t('Preview')+' · '+model:e.id?t('Calendar'):t('New event')}</h3>
   <form class="calform"><fieldset ${e.school?'disabled':''}>
    ${field('subject',t('Title'),e.title)}
    <label class="calcheck"><input type="checkbox" name="whole" ${e.allDay?'checked':''}>${t('All day')}</label>
    ${field('from',t('Start'),'','date')}${field('until',t('End'),'','date')}
    ${field('place',t('Location'),e.location)}
    <label>${t('Notes')}<textarea class="in caltext" maxlength="2000" name="notes">${esc(e.notes)}</textarea></label>
   </fieldset>${e.school?'':`<div class="btns">${e.id?'<button class="btn dangerghost" type="button">'+t('Delete')+'</button>':''}<button class="btn" type="submit">${t('Save')}</button></div>`}</form>`);
  const form=$('form',box),f=form.elements;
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
  if(e.school)return;
  async function write(data){
   try{
    if(!await Media.caps('calendar')||id!==meId())throw Error();
    if(data){
     const payload=await E2E.seal(JSON.stringify(data),(await E2E.key()).pub);
     if(id!==meId()||!box.isConnected)return;
     if(e.id)await edit(col,e.id,{payload});else await make(col,{user:id,payload})
    }else await kill(col,e.id);
    if(id!==meId())return;
    if(box.isConnected)closeSheet();
    toast(data?t('Saved'):t('Deleted'));
    if(root){if(data)day=add(read(data.start),0);await reload(loading)}
   }catch(_){toast(t('Calendar unavailable. Try again later.'))}
  }
  form.onsubmit=ev=>{
   ev.preventDefault();
   const title=f.subject.value.trim(),allDay=f.whole.checked,start=read(f.from.value),end=read(f.until.value);
   if(!title){f.subject.focus();return}
   if((allDay?add(end,1):end)<=start)return toast(t('End must be after start.'));
   const btn=$('[type=submit]',form);if(btn.disabled)return;btn.disabled=true;
   busy(btn,()=>write({title,allDay,location:f.place.value.trim(),notes:f.notes.value,
    start:allDay?date(start):start.toISOString(),end:allDay?date(add(end,1)):end.toISOString()})).finally(()=>btn.disabled=false)
  };
  if(e.id)$('.dangerghost',box).onclick=async()=>{
   if(await confirmBox(t('Delete'),e.title,t('Delete'),{danger:true}))await write(null)
  }
 }
 return {open,reset,ask}
})();
