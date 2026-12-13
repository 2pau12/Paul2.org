/* ================= Thaleon: quick answers (weather, sums, time, facts) ================= */
// The chat lives only on this device (localStorage). Each question goes to /api/p2/ai/ask on our own
// server. Show PC processing details before the first send. Save preferences per account and device.
const AIKEY='a:ai';
const SPARK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.34 10.03A7.6 7.6 0 1 1 13.97 4.66" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="12" r="2.7" fill="currentColor"/><circle cx="17.37" cy="6.63" r="1.55" fill="currentColor"/></svg>';
IC.calc='<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>';
const aiAv=cls=>'<span class="av ai '+(cls||'')+'">'+SPARK+'</span>';
// Messages remain browser-local. Attachments are isolated by account and thread.
const Threads={
 key(){return 'p2m-threads-'+meId()},
 legacy(){return 'p2m-ai-'+meId()},
 rows(){
  const rows=LS.get(this.key());
  if(rows?.length)return rows;
  const old=LS.get(this.legacy())||[];
  return [{id:'first',title:old[0]?.plain?.slice(0,55)||'',updated:old.at(-1)?.created||''}]
 },
 write(rows){
  try{localStorage.setItem(this.key(),JSON.stringify(rows));return true}
  catch(_){toast(t('Could not save this chat on this device.'));return false}
 },
 current(){
  const rows=this.rows(),id=sessionStorage.getItem(this.key()+'-tab')||LS.get(this.key()+'-last');
  return rows.find(r=>r.id===id)||rows[0]
 },
 address(id=this.current().id){return this.legacy()+(id==='first'?'':'-'+id)},
 change(id,values){
  const rows=this.rows(),row=rows.find(r=>r.id===id);
  if(!row)return false;
  Object.assign(row,values);
  return this.write(rows)
 },
 title(){return this.current().title||t('New chat')},
 async open(id){
  if(AI.wait)return toast(t('One moment, Thaleon is still answering.'));
  if(!this.rows().some(r=>r.id===id))return;
  if(Dict.on)Dict.stop(true);
  Cal.forgetSelection();
  closeSheet();sessionStorage.setItem(this.key()+'-tab',id);LS.set(this.key()+'-last',id);
  CUR=null;await openChat('a','ai');AI.sync()
 },
 create(){
  if(AI.wait)return toast(t('One moment, Thaleon is still answering.'));
  const fresh={id:newId(),title:'',updated:new Date().toISOString()};
  if(this.write([fresh,...this.rows()]))return this.open(fresh.id)
 },
 rename(row){
  const owner=meId();
  const box=sheet(`<h3>${t('Rename')}</h3><form><input class="in" autofocus required maxlength="90" value="${esc(row.title)}" placeholder="${t('New chat')}"><div class="btns"><button type="button" class="btn ghost" data-close>${t('Cancel')}</button><button class="btn">${t('Save')}</button></div></form>`);
  $('form',box).onsubmit=ev=>{
   ev.preventDefault();const title=$('input',box).value.trim();
   if(owner!==meId()||!title||!this.change(row.id,{title}))return;
   closeSheet();this.bar();this.history()
  }
 },
 history(){
  const rows=this.rows().sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));
  const box=sheet(`<h3>${t('Chat history')}</h3><p>${t('Chats and files stay in this browser. Clearing site data removes them.')}</p>
   <button class="btn newthread">${I('plus')} ${t('New chat')}</button>
   <div class="threadlist">${rows.map(r=>`<div class="threadrow ${r.id===this.current().id?'chosen':''}">
   <button class="threadpick"><b>${esc(r.title||t('New chat'))}</b><small>${r.updated?new Date(r.updated).toLocaleString(LOC(),{dateStyle:'medium',timeStyle:'short'}):''} ${r.files?.length?' · '+t('Files')+' ('+r.files.length+')':''}</small></button>
   <button class="threadrename">${t('Rename')}</button>
   <button class="ibtn threaddelete" aria-label="${t('Delete')}">${I('trash','s')}</button></div>`).join('')}</div>`);
  $('.newthread',box).onclick=()=>this.create();
  $$('.threadrow',box).forEach((el,i)=>{
   $('.threadpick',el).onclick=()=>this.open(rows[i].id);
   $('.threadrename',el).onclick=()=>this.rename(rows[i]);
   $('.threaddelete',el).onclick=()=>this.remove(rows[i],true)
  })
 },
 async remove(row,drop){
  const owner=meId();
  if(AI.wait)return toast(t('One moment, Thaleon is still answering.'));
  if(!await confirmBox(drop?t('Delete chat?'):t('Clear this chat?'),t('This removes the messages and saved files from this browser.'),t('Delete'),{danger:true})||owner!==meId())return;
  const selected=this.current().id;
  try{
   for(const f of row.files||[])await this.store(row.id,f.id,null,owner);
   if(meId()!==owner)return;
   const rows=this.rows().filter(r=>r.id!==row.id);
   if(!drop)rows.unshift({id:row.id,title:row.title});
   if(!rows.length)rows.push({id:newId(),title:''});
   if(!this.write(rows))return;
   LS.set(this.address(row.id),null);
   LS.set(this.address(row.id)+'-draft',null);
   await this.open(rows.some(r=>r.id===selected)?selected:rows[0].id)
  }catch(_){toast(t('Something went wrong.'))}
 },
 bar(){
  const el=$('#threadbar');if(!el)return;
  const active=this.current();
  el.innerHTML=`<button class="thistory" aria-label="${t('Chat history')}">${I('clock','s')}<span>${t('Chat history')}</span></button>
   <button class="threadtitle" title="${t('Rename')}">${esc(this.title())}</button>
   ${active.files?.length?`<button class="tfiles" aria-label="${t('Files')}">${I('doc','s')} ${active.files.length}</button>`:''}
   <button class="tnew">${I('plus','s')}${t('New chat')}</button>`;
  $('.thistory',el).onclick=()=>this.history();
  $('.threadtitle',el).onclick=()=>this.rename(active);
  $('.tnew',el).onclick=()=>this.create();
  if($('.tfiles',el))$('.tfiles',el).onclick=()=>this.library(active)
 },
 async store(thread,id,value,owner=meId()){
  const fallback='p2m-attach-'+owner+'-'+thread+'-'+id;
  // Some embedded browsers cannot open IndexedDB. Use local storage for
  // small files only, and surface write errors instead of claiming success.
  if(value===undefined&&localStorage.getItem(fallback)!==null)return LS.get(fallback);
  if(value===null&&localStorage.getItem(fallback)!==null){localStorage.removeItem(fallback);return}
  try{return await new Promise((ok,no)=>{
   const open=indexedDB.open('paul2-thaleon-files',1);
   open.onupgradeneeded=()=>open.result.createObjectStore('files');
   open.onerror=open.onblocked=()=>no(Error());
   open.onsuccess=()=>{
    try{const db=open.result,tx=db.transaction('files',value===undefined?'readonly':'readwrite');
    const files=tx.objectStore('files'),key=[owner,thread,id];
    const request=value===undefined?files.get(key):value===null?files.delete(key):files.put(value,key);
    tx.oncomplete=()=>{db.close();ok(request.result)};
    tx.onabort=()=>{db.close();no(Error())}
    }catch(error){no(error)}
   }
  })}catch(error){
   if(!value||value.data.file.length>1000000)throw error;
   localStorage.setItem(fallback,JSON.stringify(value))
  }
 },
 async remember(c){
  const row=this.current(),snapshot=c.attachment.snapshot(),owner=meId();
  if(!snapshot)return;
  if(snapshot.id&&row.active===snapshot.id)return;
  const id=snapshot.id||newId();
  try{
   await this.store(row.id,id,{...snapshot,id},owner);
   if(meId()!==owner||c!==CUR)return;
   const files=[{id,name:snapshot.data.name},...(row.files||[]).filter(f=>f.id!==id)];
   if(!this.change(row.id,{files,active:id}))await this.store(row.id,id,null,owner);
   else c.attachment.identify(id,snapshot.data);
   this.bar()
  }catch(_){toast(t('Could not save this file on this device.'))}
 },
 async restore(c,row,id){
  const owner=meId();
  if(!id)return;
  const attachment=c.attachment;
  attachment.lock(true);
  try{
   const saved=await this.store(row.id,id);
   if(owner!==meId()||CUR!==c||attachment!==c.attachment)return;
   if(!saved)throw Error();
   attachment.restore(saved);
   this.change(row.id,{active:id})
  }catch(_){if(c===CUR)toast(t('Could not open this file on this device.'))}
  finally{attachment.lock(false)}
 },
 library(row){
  const box=sheet(`<h3>${t('Files')}</h3><p>${t('Select a file to use it in this chat.')}</p>
   ${row.files.map(f=>`<div class="threadrow"><button class="threadpick"><b>${esc(f.name)}</b></button><button class="ibtn" aria-label="${t('Delete')}">${I('trash','s')}</button></div>`).join('')}`);
  $$('.threadrow',box).forEach((el,i)=>{
   const f=row.files[i];
   $('.threadpick',el).onclick=()=>{closeSheet();this.restore(CUR,row,f.id)};
   $('.ibtn',el).onclick=async()=>{
    const owner=meId();
    if(!await confirmBox(t('Delete'),f.name,t('Delete'),{danger:true})||owner!==meId())return;
    try{
     await this.store(row.id,f.id,null);
     if(owner!==meId())return;
     if(row.active===f.id)CUR?.attachment?.reset();
     this.change(row.id,{files:row.files.filter(x=>x.id!==f.id),active:row.active===f.id?null:row.active});this.bar()
    }catch(_){toast(t('Something went wrong.'))}
   }
  })
 },
 memory(ms,text){
  const words=s=>new Set(s.toLowerCase().match(/[\p{L}\d]{3,}/gu)||[]);
  const query=words(text);
  return ms.filter(m=>!m.err).slice(0,-6).filter(m=>m.from===meId()).map((m,i)=>{
   const tokens=words(m.plain);
   const score=[...query].filter(w=>tokens.has(w)).length*5+Number(/\b(my|i am|i like|remember|mijn|mein|mon|mi chiamo|meu)\b/i.test(m.plain))*2;
   return {i,score,text:m.plain.slice(0,500)}
  }).sort((a,b)=>b.score-a.score||b.i-a.i).slice(0,8).sort((a,b)=>a.i-b.i).map(m=>m.text)
 }
};


const AI={wait:false,
 choice:()=>LS.get('p2m-thaleon-pc-'+meId()),
 pc(){return this.choice()!==false},
 picker(){
  return '<label class="modelpick"><span>'+esc(this.pc()?'Qwen3 8B':t('Basic'))+'</span><select id="aimodel" aria-label="'+esc(t('AI model'))+'"><option value="pc">Qwen3 8B</option><option value="basic"'+(this.pc()?'':' selected')+'>'+esc(t('Basic'))+'</option></select></label>'
 },
 setModel(pc){
  LS.set('p2m-thaleon-pc-'+meId(),pc);
  if(CUR?.kind==='a'){Conv.head();this.notice();if(pc)CUR.attachment?.notice()}
 },
 notice(){
  const el=$('#pcnotice');if(!el)return;
  el.hidden=!this.pc()||LS.get('p2m-pc-context-notice-'+meId())===true;
  el.textContent=el.hidden?'':t('Qwen3 shares your question, recent messages and relevant older details from this chat with Paul2’s PC.')
 },
 badge(m){const label={vision:'Qwen3 VL 4B · Paul2',pc:t('Qwen3 8B · Runs on Paul2’s PC'),basic:t('Basic'),tool:t('Built-in tool')}[m.mode];return label?'<small style="display:block;color:var(--muted);font-size:12px;margin:0 0 4px">'+esc(label)+'</small>':''},
 k:()=>Threads.address(),
 all(){return LS.get(this.k())||[]},
 save(ms,id=Threads.current().id){
  try{
   localStorage.setItem(Threads.address(id),JSON.stringify(ms));
   const row=Threads.rows().find(r=>r.id===id);
   if(row)Threads.change(id,{title:row.title||ms[0]?.plain?.slice(0,55)||'',updated:new Date().toISOString()});
   Threads.bar()
  }catch(_){toast(t('Could not save this chat on this device.'))}
 },
 push(m,id=Threads.current().id){const ms=LS.get(Threads.address(id))||[];ms.push(m);this.save(ms,id)},
 conv(){const ms=this.all(),last=ms[ms.length-1]||null;return{key:AIKEY,kind:'a',id:'ai',last,at:last?last.created:'',unread:0}},
 msg(from,text,x){return Object.assign({id:'ai'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),from,plain:text,re:null,created:pbDate(Date.now()).replace('Z','')+'Z',image:'',video:''},x||{})},
 me(){if(!USERS.has('ai'))USERS.set('ai',{id:'ai',name:'Thaleon',username:''})},
 list(){this.me();return{items:this.all().slice().reverse()}},
 sync(){const cv=this.conv();S.convs.set(AIKEY,cv);fillChats()},
 ideas:()=>[t('What’s the weather in Brussels today?'),t('What is 15 × 24?'),t('What’s the biggest country in the world?'),t('Name all the continents'),t('What time is it in Tokyo?')],
 hero(){return'<div class="aihero">'+aiAv('xl')+'<h2>Thaleon</h2><p>'+t('Ask quick questions, like you would search online.')+'</p><div class="aiideas">'+
  this.ideas().map(x=>'<button class="aiidea" type="button">'+esc(x)+'</button>').join('')+'</div></div>'},
 wireHero(root){root.querySelectorAll('.aiidea').forEach(b=>b.onclick=()=>this.send(b.textContent))},
 typing(on){const l=$('#mlist');if(!l)return;const x=$('#aityp');if(x)x.remove();if(on&&CUR&&CUR.kind==='a'){l.insertAdjacentHTML('beforeend','<div class="m first" id="aityp" aria-label="'+t('Thaleon is thinking…')+'"><span class="vav">'+aiAv('xs spin')+'</span><div class="b aityping"><span></span><span></span><span></span></div></div>')}},
 async send(text){const c=CUR;if(!c||c.kind!=='a')return;text=(text||'').trim();if(!text)return;
  if(!me().verified){toast(t('Confirm your email to send messages.'));return}
  if(this.wait){toast(t('One moment, Thaleon is still answering.'));return}
  const pc=this.pc();
  if(!pc&&c.attachment?.value())return c.attachment.requirePC();
  if(pc){LS.set('p2m-pc-context-notice-'+meId(),true);this.notice()}
  const ta=$('#ta');if(ta&&ta.value.trim()===text){ta.value='';ta.dispatchEvent(new Event('input'))}
  const study=c.attachment?.value();
  if(!study&&Cal.command(text))return;
  if(!study&&/^(?:(?:please|can you|could you|thaleon)[, ]+)*(?:schedule\b|(?:add|put|set|plan|zet|voeg|ajoute|mets|trag|füge|adaugă|aggiungi|metti)\b.*(?:calendar|agenda|kalender|calendrier|evento|event\b|afspraak|termin))/iu.test(text))return Cal.ask(text);
  const owner=meId(),thread=Threads.current().id,memory=Threads.memory(this.all(),text);
  const hist=this.all().filter(m=>!m.err).slice(-6).map(m=>({r:m.from==='ai'?'a':'u',t:m.plain||''}));
  Nav.unlock();const um=this.msg(meId(),study?c.attachment.snapshot().data.name+' · '+text:text);this.push(um);c.msgs.push(um);this.wait=true;if(study)await Threads.remember(c);if(owner!==meId()||CUR!==c){this.wait=false;return}await Conv.paint();this.typing(true);Conv.bottom(true);this.sync();stat('ai-question','Asked Thaleon',1);
  const lastAI=this.all().filter(m=>m.from==='ai'&&!m.err).slice(-1)[0];
  const ctx=lastAI&&lastAI.places?{places:lastAI.places,pick:lastAI.pick,asked:!!lastAI.asked}:null;
  let am;try{let body={q:text,study,memory,history:hist,lang:LANG,ctx,pcOptIn:pc,hasSource:!!lastAI?.src?.url},r=study?await c.attachment.send(payload=>req('/api/p2/ai/ask',{body:payload}),body):await req('/api/p2/ai/ask',{body});
   if(r.need==='loc'){const loc=await this.where();if(loc)r=await req('/api/p2/ai/ask',{body:Object.assign(body,{loc})});else r={text:t('I need your location for that. Allow it, or tell me the city.')}}
   am=this.msg('ai',r.text,{mode:study&&study.format!=='txt64'?'vision':r.mode||null,src:r.kind==='source'?lastAI?.src||null:r.src||null,err:r.retry?1:0,acts:r.acts||null,places:r.places||null,pick:r.pick,asked:r.asked?1:0,dir:r.dir,nav:r.nav?1:0})}
  catch(e){am=this.msg('ai',e.status===404?t('Thaleon isn’t switched on yet. Try again a bit later.'):e.message,{err:1})}
  this.wait=false;if(owner!==meId())return;this.push(am,thread);if(CUR===c||CUR?.kind==="a"&&Threads.current().id===thread){
   const view=$('#msgs'),y=view?.scrollTop||0,follow=!view||view.scrollHeight-y-view.clientHeight<80;
   CUR.msgs.push(am);await Conv.paint();
   if(CUR===c&&view){if(follow)Conv.bottom(true);else{view.scrollTop=y;$('#jump')?.classList.remove('hidden')}}
  }this.sync();blip('in');
  // "take me there": open the directions straight away
  if(am.nav&&Array.isArray(am.places)&&am.places[am.dir||0]&&CUR===c)setTimeout(()=>Nav.open(am.places[am.dir||0]),450)},
 where(){return new Promise(ok=>{if(!navigator.geolocation)return ok(null);navigator.geolocation.getCurrentPosition(p=>ok({lat:+p.coords.latitude.toFixed(3),lon:+p.coords.longitude.toFixed(3)}),()=>ok(null),{enableHighAccuracy:false,timeout:12000,maximumAge:600000})})},
 // directions open the phone's own maps app, which starts from where you are
 dirUrl(p){const d=p.lat+','+p.lon;return IOS?'https://maps.apple.com/?daddr='+d+'&q='+encodeURIComponent(p.name):'https://www.google.com/maps/dir/?api=1&destination='+d},
 extras(m){let h='';const safe=u=>/^https:\/\//.test(u||'');
  if(Array.isArray(m.places)&&m.places.length){h+='<div class="aiplaces">'+m.places.map((p,i)=>{if(typeof p.lat!=='number'||typeof p.lon!=='number')return'';
   const big=m.dir===i;return'<div class="aiplace'+(big?' go':'')+'">'+(m.places.length>1?'<span class="n">'+(i+1)+'</span>':'')+'<div class="pi"><b>'+esc(p.name)+'</b>'+
    ([p.cuisine,p.addr].filter(Boolean).length?'<small>'+esc([p.cuisine,p.addr].filter(Boolean).join(' · '))+'</small>':'')+(p.hours?'<small>'+I('clock','s')+esc(p.hours)+'</small>':'')+
    '<span class="pb"><button class="aibtn pri" type="button" data-nav="'+esc(m.id)+':'+i+'">'+I('send','s')+t('Directions')+'</button>'+
    (safe(p.menu)?'<a class="aibtn" href="'+esc(p.menu)+'" target="_blank" rel="noopener noreferrer">'+t('Menu')+'</a>':'')+
    (safe(p.site)?'<a class="aibtn" href="'+esc(p.site)+'" target="_blank" rel="noopener noreferrer">'+t('Website')+'</a>':'')+'</span></div></div>'}).join('')+'</div>'}
  if(Array.isArray(m.acts)&&m.acts.length)h+='<span class="aiacts">'+m.acts.map(a=>safe(a.url)?'<a class="aibtn pri" href="'+esc(a.url)+'" target="_blank" rel="noopener noreferrer">'+I('link','s')+esc(a.label||a.url)+'</a>':
   /^#\/[a-z0-9\/]*$/.test(a.go||'')?'<a class="aibtn pri" href="'+esc(a.go)+'" data-go="'+esc(a.go)+'">'+t('Open')+': '+esc(t(a.label||''))+'</a>':'').join('')+'</span>';
  return h},
 info(){const s=sheet('<div style="display:flex;flex-direction:column;align-items:center;text-align:center">'+aiAv('xl')+'<h3 style="margin:12px 0 4px">Thaleon</h3><p class="hint" style="margin:0 0 14px">'+t('Quick answers')+'</p></div>'+
  '<div class="group"><label class="item"><span class="t"><b>'+t('Use Qwen3 8B when available')+'</b><small>'+t('Qwen3 shares your question, recent messages and relevant older details from this chat with Paul2’s PC.')+'</small></span>'+sw('aipc',this.pc())+'</label></div>'+
  '<div class="group">'+[['sun',t('Weather anywhere, today and tomorrow')],['calc',t('Sums and percentages')],['clock',t('The time in any city')],['globe',t('Quick facts: countries, history, science, words')],['send',t('Restaurants anywhere, with directions')]].map(([i,l])=>'<div class="item">'+I(i)+'<span class="t"><b style="font-weight:500">'+l+'</b></span></div>').join('')+'</div>'+
  '<p>'+t('Thaleon can make mistakes. Tap its name to choose a model. Lookups may send search terms to external sources. Avoid sharing sensitive details.')+'</p>'+
  '<p class="hint">'+t('It can make mistakes, so check important things. Weather by MET Norway + GeoNames (CC BY 4.0). Facts from Wikipedia, Wikidata, the World Bank and Wiktionary. Maps, restaurants and routes from OpenStreetMap.')+'</p>'+
  '<div class="btns"><button class="btn dangerghost" type="button" id="aiclr">'+I('trash','s')+t('Clear this chat')+'</button></div>');
  $('#aipc').onchange=e=>this.setModel(e.target.checked);
  $('#aiclr').onclick=()=>Threads.remove(Threads.current(),false)},
 del(id){this.save(this.all().filter(m=>m.id!==id));if(CUR&&CUR.kind==='a')Conv.remove(id);this.sync()}};
