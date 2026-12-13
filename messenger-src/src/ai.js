/* ================= Thaleon: quick answers (weather, sums, time, facts) ================= */
// The chat lives only on this device (localStorage). Each question goes to /api/p2/ai/ask on our own
// server. Show PC processing details before the first send. Save preferences per account and device.
const AIKEY='a:ai';
const SPARK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.34 10.03A7.6 7.6 0 1 1 13.97 4.66" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="12" r="2.7" fill="currentColor"/><circle cx="17.37" cy="6.63" r="1.55" fill="currentColor"/></svg>';
IC.calc='<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>';
const aiAv=cls=>'<span class="av ai '+(cls||'')+'">'+SPARK+'</span>';
const AI={wait:false,
 choice:()=>LS.get('p2m-thaleon-pc-'+meId()),
 pc(){return this.choice()!==false},
 picker(){
  return '<label class="modelpick"><span>'+esc(this.pc()?'Qwen3 8B':t('Basic'))+'</span><select id="aimodel" aria-label="'+esc(t('AI model'))+'"><option value="pc">Qwen3 8B</option><option value="basic"'+(this.pc()?'':' selected')+'>'+esc(t('Basic'))+'</option></select></label>'
 },
 setModel(pc){
  LS.set('p2m-thaleon-pc-'+meId(),pc);
  if(CUR?.kind==='a'){Conv.head();this.notice()}
 },
 notice(){
  const el=$('#pcnotice');if(!el)return;
  el.hidden=!this.pc()||LS.get('p2m-pc-notice-'+meId())===true;
  el.textContent=el.hidden?'':t('Qwen3 runs on Paul2’s PC. Sending shares your question and up to six recent Thaleon messages. Choose Basic to keep them off that PC.')
 },
 badge(m){const label={pc:t('Qwen3 8B · Runs on Paul2’s PC'),basic:t('Basic'),tool:t('Built-in tool')}[m.mode];return label?'<small style="display:block;color:var(--muted);font-size:12px;margin:0 0 4px">'+esc(label)+'</small>':''},
 k:()=>'p2m-ai-'+meId(),
 all(){return LS.get(this.k())||[]},
 save(ms){LS.set(this.k(),ms.slice(-200))},
 push(m){const ms=this.all();ms.push(m);this.save(ms)},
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
  if(pc){LS.set('p2m-pc-notice-'+meId(),true);this.notice()}
  const ta=$('#ta');if(ta&&ta.value.trim()===text){ta.value='';ta.dispatchEvent(new Event('input'))}
  if(/^(?:(?:please|can you|could you|thaleon)[, ]+)*(?:schedule\b|(?:add|put|set|plan|zet|voeg|ajoute|mets|trag|füge|adaugă|aggiungi|metti)\b.*(?:calendar|agenda|kalender|calendrier|evento|event\b|afspraak|termin))/iu.test(text))return Cal.ask(text);
  const hist=this.all().filter(m=>!m.err).slice(-6).map(m=>({r:m.from==='ai'?'a':'u',t:m.plain||''}));
  Nav.unlock();const um=this.msg(meId(),text);this.push(um);c.msgs.push(um);this.wait=true;await Conv.paint();this.typing(true);Conv.bottom(true);this.sync();stat('ai-question','Asked Thaleon',1);
  const lastAI=this.all().filter(m=>m.from==='ai'&&!m.err).slice(-1)[0];
  const ctx=lastAI&&lastAI.places?{places:lastAI.places,pick:lastAI.pick,asked:!!lastAI.asked}:null;
  let am;try{let body={q:text,history:hist,lang:LANG,ctx,pcOptIn:pc,hasSource:!!lastAI?.src?.url},r=await req('/api/p2/ai/ask',{body});
   if(r.need==='loc'){const loc=await this.where();if(loc)r=await req('/api/p2/ai/ask',{body:Object.assign(body,{loc})});else r={text:t('I need your location for that. Allow it, or tell me the city.')}}
   am=this.msg('ai',r.text,{mode:r.mode||null,src:r.kind==='source'?lastAI?.src||null:r.src||null,err:r.retry?1:0,acts:r.acts||null,places:r.places||null,pick:r.pick,asked:r.asked?1:0,dir:r.dir,nav:r.nav?1:0})}
  catch(e){am=this.msg('ai',e.status===404?t('Thaleon isn’t switched on yet. Try again a bit later.'):e.message,{err:1})}
  this.wait=false;this.push(am);if(CUR===c){
   const view=$('#msgs'),y=view?.scrollTop||0,follow=!view||view.scrollHeight-y-view.clientHeight<80;
   c.msgs.push(am);await Conv.paint();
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
  '<div class="group"><label class="item"><span class="t"><b>'+t('Use Qwen3 8B when available')+'</b><small>'+t('When enabled, your question and up to six recent Thaleon messages may be processed on Paul2’s PC. Basic takes over if the PC is unavailable. This choice applies on this device.')+'</small></span>'+sw('aipc',this.pc())+'</label></div>'+
  '<div class="group">'+[['sun',t('Weather anywhere, today and tomorrow')],['calc',t('Sums and percentages')],['clock',t('The time in any city')],['globe',t('Quick facts: countries, history, science, words')],['send',t('Restaurants anywhere, with directions')]].map(([i,l])=>'<div class="item">'+I(i)+'<span class="t"><b style="font-weight:500">'+l+'</b></span></div>').join('')+'</div>'+
  '<p>'+t('Thaleon can make mistakes. Tap its name to choose a model. Lookups may send search terms to external sources. Avoid sharing sensitive details.')+'</p>'+
  '<p class="hint">'+t('It can make mistakes, so check important things. Weather by MET Norway + GeoNames (CC BY 4.0). Facts from Wikipedia, Wikidata, the World Bank and Wiktionary. Maps, restaurants and routes from OpenStreetMap.')+'</p>'+
  '<div class="btns"><button class="btn dangerghost" type="button" id="aiclr">'+I('trash','s')+t('Clear this chat')+'</button></div>');
  $('#aipc').onchange=e=>this.setModel(e.target.checked);
  $('#aiclr').onclick=async()=>{if(!await confirmBox(t('Clear this chat?'),t('All questions and answers are removed from this device.'),t('Clear'),{danger:1}))return;this.save([]);if(CUR&&CUR.kind==='a'){CUR.msgs=[];await Conv.paint()}this.sync();toast(t('Chat cleared'))}},
 del(id){this.save(this.all().filter(m=>m.id!==id));if(CUR&&CUR.kind==='a')Conv.remove(id);this.sync()}};
