/* ================= Thaleon: quick answers (weather, sums, time, facts) ================= */
const AIKEY='a:ai';
const SPARK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.34 10.03A7.6 7.6 0 1 1 13.97 4.66" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="12" r="2.7" fill="currentColor"/><circle cx="17.37" cy="6.63" r="1.55" fill="currentColor"/></svg>';
IC.calc='<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>';
const aiAv=cls=>'<span class="av ai '+(cls||'')+'">'+SPARK+'</span>';
function refreshAssistant(){
 if(!meId()||document.hidden)return;
 AI.log().sync()
}
window.addEventListener('focus',refreshAssistant);
window.addEventListener('online',refreshAssistant);
document.addEventListener('visibilitychange',refreshAssistant);
setInterval(()=>{if(CUR?.kind==='a')refreshAssistant()},7000);
/* Four-position model control. The select remains the single source of truth. */
const tierControls=(()=>{
 let open=null;
 const close=(focus=false)=>{if(!open)return;const {button,panel}=open;panel.hidden=true;button.setAttribute('aria-expanded','false');open=null;if(focus&&button.isConnected)button.focus()};
 document.addEventListener('pointerdown',e=>{if(open&&!open.wrap.contains(e.target))close()},true);
 document.addEventListener('keydown',e=>{if(open&&e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true)}},true);
 window.addEventListener('resize',()=>close());
 document.addEventListener('scroll',e=>{if(open&&!open.panel.contains(e.target))close()},true);
 function mount(select){
  const wrap=select.parentElement;
  if(select.tierSync){select.tierSync();return}
  const title=select.getAttribute('aria-label')||'Thaleon';
  const label=wrap.querySelector(':scope > span');
  const button=document.createElement('button');button.type='button';button.className='tierTrigger';
  button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls',select.id+'-tiers');
  const dot=document.createElement('i');dot.className='tierDot';dot.setAttribute('aria-hidden','true');
  button.append(dot,label);wrap.prepend(button);
  const panel=document.createElement('span');panel.className='tierPanel';panel.id=select.id+'-tiers';panel.hidden=true;panel.setAttribute('role','group');panel.setAttribute('aria-label',title);
  const heading=document.createElement('span');heading.className='tierHeading';heading.textContent=title;
  const active=document.createElement('strong');heading.append(active);
  const range=document.createElement('input');range.type='range';range.min='0';range.max=String(select.options.length-1);range.step='1';range.className='tierSlider';range.setAttribute('aria-label',title);
  const steps=document.createElement('span');steps.className='tierSteps';
  const buttons=Array.from(select.options).map((option,i)=>{
   const b=document.createElement('button');b.type='button';b.textContent=option.textContent;b.onclick=()=>commit(i);steps.append(b);return b
  });
  panel.append(heading,range,steps);wrap.append(panel);select.hidden=true;
  function paint(i){
   const name=select.options[i].textContent;
   range.value=String(i);range.setAttribute('aria-valuetext',name);range.style.setProperty('--tier-fill',i*100/(select.options.length-1)+'%');
   label.textContent=name;active.textContent=name;button.setAttribute('aria-label',(select.getAttribute('aria-label')||title)+': '+name);
   buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
  }
  function commit(i){if(select.selectedIndex!==i){select.selectedIndex=i;select.dispatchEvent(new Event('change',{bubbles:true}))}paint(select.selectedIndex)}
  range.addEventListener('input',()=>paint(+range.value));
  range.addEventListener('change',()=>commit(+range.value));
  select.tierSync=()=>paint(Math.max(0,select.selectedIndex));
  select.addEventListener('change',select.tierSync);
  button.onclick=()=>{
   if(open?.wrap===wrap){close();return}close();select.tierSync();panel.hidden=false;button.setAttribute('aria-expanded','true');
   const r=button.getBoundingClientRect(),width=panel.offsetWidth,height=panel.offsetHeight;
   panel.style.left=Math.max(8,Math.min(r.right-width,document.documentElement.clientWidth-width-8))+'px';
   panel.style.top=Math.max(8,r.bottom+8+height<=window.innerHeight-8?r.bottom+8:r.top-height-8)+'px';
   open={wrap,button,panel}
  };
  select.tierSync()
 }
 return {mount,sync:select=>{if(select)mount(select)}}
})();

const AI={wait:false,
 memory(ms,text){
  const words=s=>new Set(s.toLowerCase().match(/[\p{L}\d]{3,}/gu)||[]);
  const query=words(text);
  return ms.filter(m=>!m.err&&!m.doc).slice(0,-12).filter(m=>m.from===meId()).map((m,i)=>{
   const tokens=words(m.plain);
   const score=[...query].filter(w=>tokens.has(w)).length*5+Number(/\b(my|i am|i like|remember|mijn|mein|mon|mi chiamo|meu)\b/i.test(m.plain))*2;
   return {i,score,text:m.plain.slice(0,500)}
  }).sort((a,b)=>b.score-a.score||b.i-a.i).slice(0,8).sort((a,b)=>a.i-b.i).map(m=>m.text)
 },
 choice:()=>LS.get('p2m-thaleon-pc-'+meId()),
 tier(cal=false){
  const v=LS.get('p2m-tier-'+(cal?'calendar-':'chat-')+meId());
  return ['easy','medium','smart','deep'].includes(v)?v:this.choice()===false?'easy':cal?'smart':'deep'
 },
 pc(){return this.tier()!=='easy'},
 modelName(v){return ({easy:'Easy',medium:'Medium',smart:'Smart',deep:'Deep',pc:'Medium',basic:'Easy',tool:t('Built-in tool')})[v]||''},
 picker(id='aimodel'){
  const tier=this.tier(id==='caltier');
  return '<span class="modelpick"><span>'+this.modelName(tier)+'</span><select id="'+id+'" aria-label="'+esc(t('AI model'))+'">'+['easy','medium','smart','deep'].map(v=>'<option value="'+v+'"'+(v===tier?' selected':'')+'>'+this.modelName(v)+'</option>').join('')+'</select></span>'
 },
 setModel(v,cal=false){
  LS.set('p2m-tier-'+(cal?'calendar-':'chat-')+meId(),v);
  if(!cal&&CUR?.kind==='a'){const picker=$('#aimodel');if(picker){picker.value=v;tierControls.sync(picker)}this.notice()}
 },
 processingNote(){return ({en:'Paul2’s AI infrastructure processes your question and relevant messages from this chat.',de:'Paul2s KI-Infrastruktur verarbeitet deine Frage und relevante Nachrichten aus diesem Chat.',fr:'L’infrastructure IA de Paul2 traite votre question et les messages pertinents de cette conversation.',it:'L’infrastruttura IA di Paul2 elabora la domanda e i messaggi pertinenti della chat.',nl:'De AI-infrastructuur van Paul2 verwerkt je vraag en relevante berichten uit deze chat.',ro:'Infrastructura AI Paul2 procesează întrebarea și mesajele relevante din conversație.'})[LANG]||'Paul2 AI'},
 notice(){
  const el=$('#pcnotice');if(!el)return;
  el.hidden=!this.pc()||LS.get('p2m-pc-context-notice-'+meId())===true;
  el.textContent=el.hidden?'':this.processingNote()
 },
 badge(m){const label=this.modelName(m.mode);return label?'<small style="display:block;color:var(--muted);font-size:12px;margin:0 0 4px">'+esc(label)+'</small>':''},
 k:()=>'p2m-ai-'+meId(),
 wire(m){const {id,created,from,plain,mode,src,acts,places,pick,asked,dir,nav,travel,err,c,doc,x,fx}=m;
  return {id,at:+dt(created)||Date.now(),r:from==='ai'?'a':'u',t:plain,mode,src,acts,places,pick,asked,dir,nav,travel,err,c,doc,x,fx}},
 log(){
  const user=meId();
  if(this.owner!==user){
   this.cache?.close();this.owner=user;this.warned=false;
   this.cache=assistantLog(user,body=>req('/api/p2/thaleon/sync',{body}),()=>{
    const rows=LS.get('p2m-threads-'+user)||[{id:'first'}];
    return rows.flatMap(row=>LS.get(this.k()+(row.id==='first'?'':'-'+row.id))||[]).map(m=>this.wire(m))
   },()=>{
    if(meId()!==user)return;
    this.sync();
    if(CUR?.kind==='a'&&!CUR.loading){
     const el=$('#msgs'),near=el&&el.scrollHeight-el.scrollTop-el.clientHeight<90;
     CUR.msgs=this.all();Conv.paint().then(()=>{if(near&&CUR?.kind==='a')Conv.bottom(true)})
    }
   },()=>{if(!this.warned&&CUR?.kind==='a'){this.warned=true;toast(t('Sync paused. We’ll retry automatically.'))}});
   this.cache.sync()
  }
  return this.cache
 },
 // Conversations: every record carries c (old ones belong to 'main'). The current one is remembered per device.
 cid(){const v=LS.get('p2m-thaleon-conv-'+meId());if(typeof v==='string'&&v)return v;return ThFiles.list(this.log().read())[0]?.c||ThFiles.MAIN},
 setCid(c){LS.set('p2m-thaleon-conv-'+meId(),c)},
 convs(){const list=ThFiles.list(this.log().read()),cur=this.cid();if(!list.some(x=>x.c===cur))list.unshift({c:cur,title:'',at:Date.now(),n:0});return list},
 title(c){return this.convs().find(x=>x.c===(c||this.cid()))?.title||t('New chat')},
 open(c){if(this.wait)return toast(t('One moment, Thaleon is still answering.'));this.setCid(c);if(CUR?.kind==='a'){CUR.msgs=this.all();Conv.head();Conv.paint().then(()=>Conv.bottom(true))}this.sync()},
 fresh(){const cur=this.cid();if(!this.all().length&&cur!==ThFiles.MAIN&&!this.convs().some(x=>x.c===cur&&x.n))return this.open(cur);this.open(ThFiles.newId())},
 pickConv(){
  const cur=this.cid(),list=this.convs().filter(x=>x.n||x.file||x.c===cur);
  menu([{icon:'newchat',label:t('New chat'),run:()=>this.fresh()},...list.slice(0,30).map(x=>({icon:x.c===cur?'check':(x.file&&!x.n?'doc':'chat'),label:(x.title||t('New chat')),run:()=>this.open(x.c)}))],t('Thaleon chats'))
 },
 all(){if(!meId())return [];const c=this.cid();return this.log().read().filter(m=>ThFiles.conv(m)===c&&!(m.doc&&m.doc.i)).map(({r,t,at,x,...rest})=>({...rest,plain:rest.doc?'':t,from:r==='a'?'ai':meId(),created:pbDate(at),image:'',video:'',re:null}))},
 push(m){m.c=m.c||this.cid();this.log().append(this.wire(m))},
 // A file is read once and kept with this conversation. It is never pinned to the composer.
 async attach(f){const c=CUR;if(!c||c.kind!=='a'||!f)return;
  if(!me().verified){toast(t('Confirm your email to send messages.'));return}
  if(this.wait||this.reading)return toast(t('One moment, Thaleon is still answering.'));
  this.reading=true;const conv=this.cid(),owner=meId();toast(t('Reading {n}…',{n:f.name||''}));
  try{
   const doc=await ThFiles.read(f,body=>req('/api/p2/ai/file',{body}));
   if(owner!==meId())return;
   this.log().append(...ThFiles.records(conv,doc));
   if(doc.cut)toast(t('That file is very long. Thaleon kept the first 250,000 characters.'));
   if(CUR===c&&this.cid()===conv){c.msgs=this.all();await Conv.paint();Conv.bottom(true)}
   this.sync();Conv.head()
  }catch(e){toast(({large:t('That file is too big (max 10 MB).'),type:t('Thaleon can read PDF, Word, PowerPoint and text files.'),scan:t('This PDF is a scan without text, so Thaleon can’t read it.'),empty:t('That file has no text.'),busy:t('Thaleon can’t read files right now. Try again in a minute.')})[e.message]||e.message&&e.status!==undefined&&e.message||t('Couldn’t read that file.'))}
  finally{this.reading=false}},
 docs(){return ThFiles.collect(this.log().read(),this.cid())},
 conv(){const ms=this.all(),last=ms[ms.length-1]||null;return{key:AIKEY,kind:'a',id:'ai',last,at:last?last.created:'',unread:0}},
 // each message at least 1 ms after the last one, so a question and its answer made together keep their order
 msg(from,text,x){const now=Math.max(Date.now(),(this._t||0)+1);this._t=now;return Object.assign({id:'ai'+now.toString(36)+Math.random().toString(36).slice(2,6),from,plain:text,re:null,created:pbDate(now).replace('Z','')+'Z',image:'',video:''},x||{})},
 me(){if(!USERS.has('ai'))USERS.set('ai',{id:'ai',name:'Thaleon',username:''})},
 list(){this.me();this.log().sync();return{items:this.all().slice().reverse()}},
 sync(){const cv=this.conv();S.convs.set(AIKEY,cv);fillChats();const el=CUR?.kind==='a'&&$('#aiconv span');if(el)el.textContent=this.title()},
 ideas:()=>[t('What’s the weather in Brussels today?'),t('What is 15 × 24?'),t('What’s the biggest country in the world?'),t('Name all the continents'),t('What time is it in Tokyo?')],
 hero(){return'<div class="aihero">'+aiAv('xl')+'<h2>Thaleon</h2><p>'+t('Ask quick questions, like you would search online.')+'</p><div class="aiideas">'+
  this.ideas().map(x=>'<button class="aiidea" type="button">'+esc(x)+'</button>').join('')+'</div></div>'},
 wireHero(root){root.querySelectorAll('.aiidea').forEach(b=>b.onclick=()=>this.send(b.textContent))},
 typing(on){const l=$('#mlist');if(!l)return;const x=$('#aityp');if(x)x.remove();if(on&&CUR&&CUR.kind==='a'){l.insertAdjacentHTML('beforeend','<div class="m first" id="aityp" aria-label="'+t('Thaleon is thinking…')+'"><span class="vav">'+aiAv('xs spin')+'</span><div class="b aityping"><span></span><span></span><span></span></div></div>')}},
 async send(text,opt={}){const c=CUR;if(!c||c.kind!=='a')return;text=(text||'').trim();if(!text)return;
  if(!me().verified){toast(t('Confirm your email to send messages.'));return}
  if(this.wait){toast(t('One moment, Thaleon is still answering.'));return}
  const tier=this.tier(),pc=tier!=='easy';

  if(pc){LS.set('p2m-pc-context-notice-'+meId(),true);this.notice()}
  const ta=$('#ta');if(ta&&ta.value.trim()===text){ta.value='';ta.dispatchEvent(new Event('input'))}

  if(Hub.command(text))return;
  if(Cal.command(text))return;
  if(typeof ThChess!=='undefined'){const l=text.toLowerCase().replace(/[’`]/g,"'");if(ThChess.PLAY.test(l)||ThChess.HINT.test(l)&&ThChess.inGame()&&/^#\/chess\/thaleon/.test(location.hash)){const r=await ThChess.voice(text);if(r!=null){if(typeof r==='string'&&r&&!ThChess.PLAY.test(l))toast(r);return}}}   // "let's play chess": a game against Thaleon
  const owner=meId(),memory=this.memory(this.all(),text);
  const talk=this.all().filter(m=>!m.err&&!m.doc),hist=talk.slice(pc?-12:-6).map(m=>({r:m.from==='ai'?'a':'u',t:m.plain||''}));
  const prevAI=talk.filter(m=>m.from==='ai').slice(-1)[0],docs=this.docs();
  const shared=docs.length?ThFiles.pick(docs,text,pc?22000:3500,!!(prevAI&&prevAI.fx&&text.split(/\s+/).length<14)):null;
  Nav.unlock();const um=this.msg(meId(),text);this.push(um);c.msgs.push(um);this.wait=true;if(owner!==meId()||CUR!==c){this.wait=false;return}await Conv.paint();this.typing(true);Conv.bottom(true);this.sync();stat('ai-question','Asked Thaleon',1);
  const lastAI=this.all().filter(m=>m.from==='ai'&&!m.err).slice(-1)[0];
  const ctx=lastAI&&lastAI.places?{places:lastAI.places,pick:lastAI.pick,asked:!!lastAI.asked}:null;
  let am;try{let body={q:text,memory,history:hist,lang:LANG,ctx,tier,pcOptIn:pc,hasSource:!!lastAI?.src?.url};if(opt.voice)body.voice=true;
   if(shared&&shared.files.length){body.files=shared.files;body.fileNames=shared.fileNames}
   let r=await req('/api/p2/ai/ask',{body});
   if(r.need==='loc'){const loc=await this.where();if(loc)r=await req('/api/p2/ai/ask',{body:Object.assign(body,{loc})});else r={text:t('I need your location for that. Allow it, or tell me the city.')}}
   am=this.msg('ai',r.text,{fx:body.files?1:0,mode:r.mode||null,src:r.kind==='source'?lastAI?.src||null:r.src||null,err:r.retry?1:0,acts:r.acts||null,places:r.places||null,pick:r.pick,asked:r.asked?1:0,dir:r.dir,nav:r.nav?1:0,travel:['foot','bike','car'].includes(r.travel)?r.travel:null})}
  catch(e){am=this.msg('ai',e.status===404?t('Thaleon isn’t switched on yet. Try again a bit later.'):e.message,{err:1})}
  this.wait=false;if(owner!==meId())return;this.push(am);if(CUR===c||CUR?.kind==="a"){
   const view=$('#msgs'),y=view?.scrollTop||0,follow=!view||view.scrollHeight-y-view.clientHeight<80;
   CUR.msgs.push(am);await Conv.paint();
   if(CUR===c&&view){if(follow)Conv.bottom(true);else{view.scrollTop=y;$('#jump')?.classList.remove('hidden')}}
  }this.sync();blip('in');
  // "take me there": open the directions straight away
  if(am.nav&&Array.isArray(am.places)&&am.places[am.dir||0]&&CUR===c)setTimeout(()=>Nav.open(am.places[am.dir||0],0,{mode:am.travel}),450);return am},
 where(){return new Promise(ok=>{if(!navigator.geolocation)return ok(null);navigator.geolocation.getCurrentPosition(p=>ok({lat:+p.coords.latitude.toFixed(3),lon:+p.coords.longitude.toFixed(3)}),()=>ok(null),{enableHighAccuracy:false,timeout:12000,maximumAge:600000})})},
 // directions open the phone's own maps app, which starts from where you are
 extras(m){let h='';const safe=u=>/^https:\/\//.test(u||'');
  if(Array.isArray(m.places)&&m.places.length){h+='<div class="aiplaces">'+m.places.map((p,i)=>{if(typeof p.lat!=='number'||typeof p.lon!=='number')return'';
   const big=m.dir===i;return'<div class="aiplace'+(big?' go':'')+'">'+(m.places.length>1?'<span class="n">'+(i+1)+'</span>':'')+'<div class="pi"><b>'+esc(p.name)+'</b>'+
    ([p.cuisine?pcuis(p.cuisine):'',p.addr].filter(Boolean).length?'<small>'+esc([p.cuisine?pcuis(p.cuisine):'',p.addr].filter(Boolean).join(' · '))+'</small>':'')+
    // "Open · Closes 23:00" like on the Map, else the hours as the place wrote them
    (p.hours?'<small class="aihr">'+I('clock','s')+'<span>'+(Places.hoursLine({h:p.hours},'')||esc(p.hours))+'</span></small>':'')+
    '<span class="pb"><button class="aibtn pri" type="button" data-nav="'+esc(m.id)+':'+i+'">'+I('send','s')+t('Directions')+'</button>'+
    (safe(p.menu)?'<a class="aibtn" href="'+esc(p.menu)+'" target="_blank" rel="noopener noreferrer">'+t('Menu')+'</a>':'')+
    (safe(p.site)?'<a class="aibtn" href="'+esc(p.site)+'" target="_blank" rel="noopener noreferrer">'+t('Website')+'</a>':'')+
    (/^[nwr]\d{1,12}$/.test(p.id||'')?'<a class="aibtn" href="#/map/'+esc(p.id)+'" data-go="#/map/'+esc(p.id)+'">'+I('map','s')+esc(Places.word('map'))+'</a>':'')+'</span></div></div>'}).join('')+'</div>'}
  if(Array.isArray(m.acts)&&m.acts.length)h+='<span class="aiacts">'+m.acts.map(a=>safe(a.url)?'<a class="aibtn pri" href="'+esc(a.url)+'" target="_blank" rel="noopener noreferrer">'+I('link','s')+esc(a.label||a.url)+'</a>':
   /^#\/map\/s\/[A-Za-z0-9%._~!*'()-]{1,400}$/.test(a.go||'')?'<a class="aibtn pri" href="'+esc(a.go)+'" data-go="'+esc(a.go)+'">'+I('map','s')+esc(a.label||Places.word('map'))+'</a>':
   /^#\/[a-z0-9\/]*$/.test(a.go||'')?'<a class="aibtn pri" href="'+esc(a.go)+'" data-go="'+esc(a.go)+'">'+t('Open')+': '+esc(t(a.label||''))+'</a>':'').join('')+'</span>';
  return h},
 info(){const s=sheet('<div style="display:flex;flex-direction:column;align-items:center;text-align:center">'+aiAv('xl')+'<h3 style="margin:12px 0 4px">Thaleon</h3><p class="hint" style="margin:0 0 14px">'+t('Quick answers')+'</p></div>'+
  '<div class="group"><div class="item"><span class="t"><b>'+t('AI model')+'</b><small>'+this.processingNote()+'</small></span>'+this.picker('aipc')+'</div></div>'+
  '<div class="group">'+[['sun',t('Weather anywhere, today and tomorrow')],['calc',t('Sums and percentages')],['clock',t('The time in any city')],['globe',t('Quick facts: countries, history, science, words')],['send',t('Restaurants anywhere, with directions')]].map(([i,l])=>'<div class="item">'+I(i)+'<span class="t"><b style="font-weight:500">'+l+'</b></span></div>').join('')+'</div>'+
  '<p>'+t('Thaleon syncs your chat across devices using your Paul2 account. The server manages the encryption key for this chat.')+'</p>'+
  '<p>'+t('Thaleon can make mistakes. Tap its name to choose a model. Lookups may send search terms to external sources. Avoid sharing sensitive details.')+'</p>'+
  '<p class="hint">'+t('It can make mistakes, so check important things. Weather by MET Norway + GeoNames (CC BY 4.0). Facts from Wikipedia, Wikidata, the World Bank and Wiktionary. Maps, restaurants and routes from OpenStreetMap.')+'</p>'+
  '<div class="btns"><button class="btn dangerghost" type="button" id="aiclr">'+I('trash','s')+t('Clear this chat')+'</button></div>');
  $('#aipc').onchange=e=>this.setModel(e.target.value);tierControls.mount($('#aipc'));
  $('#aiclr').onclick=async()=>{
   const owner=meId(),log=this.log(),cur=this.cid(),ids=log.read().filter(x=>ThFiles.conv(x)===cur).map(x=>x.id);
   if(this.wait)return toast(t('One moment, Thaleon is still answering.'));
   closeSheet();
   if(await confirmBox(t('Clear this chat?'),t('This clears the conversation on all your devices.'),t('Delete'),{danger:true})&&owner===meId()){log.remove(ids);this.open(ThFiles.list(log.read())[0]?.c||ThFiles.newId())}
  }},
 del(id){const log=this.log(),m=log.read().find(x=>x.id===id);log.remove(m&&m.doc?log.read().filter(x=>x.doc&&x.doc.id===m.doc.id).map(x=>x.id):[id])}};
