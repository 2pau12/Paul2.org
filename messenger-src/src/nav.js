/* ================= Directions inside the app: walk, car or bike, turn by turn ================= */
// Map: OpenStreetMap (Leaflet, loaded only when needed). Route: FOSSGIS routing server with OpenStreetMap
// data, asked through our own server (/api/p2/route), so your location only goes to Paul2's server.
// Your position stays on this device; it's only sent to find the route (and a new one if you go off it).
const NAVSVG={
 left:'<path d="M14 19v-6a3 3 0 0 0-3-3H5"/><path d="m9 6-4 4 4 4"/>',
 right:'<path d="M10 19v-6a3 3 0 0 1 3-3h6"/><path d="m15 6 4 4-4 4"/>',
 sleft:'<path d="M15 20v-6L9 8"/><path d="M8 13V7h6"/>',
 sright:'<path d="M9 20v-6l6-6"/><path d="M10 7h6v6"/>',
 straight:'<path d="M12 20V5"/><path d="m7 10 5-5 5 5"/>',
 uturn:'<path d="M8 20V9a4 4 0 0 1 8 0v4"/><path d="m12 10 4 4 4-4"/>',
 round:'<circle cx="12" cy="9" r="4"/><path d="M12 13v7"/><path d="M15 6l3-3"/><path d="M15 3h3v3"/>',
 flag:'<path d="M6 21V4"/><path d="M6 4h11l-2 4 2 4H6"/>',
 walk:'<circle cx="13" cy="4" r="1.6"/><path d="m9 21 2-6 3 3v5"/><path d="M8.5 12 10 8l3-1 2 3 3 1"/><path d="m10 8-1.5 4"/>',
 car:'<path d="M5 16V11l2-5h10l2 5v5"/><path d="M3 16h18v3H3z"/><circle cx="7.5" cy="13" r=".6"/><circle cx="16.5" cy="13" r=".6"/>',
 bike:'<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h5l3 7"/><path d="M10 9 8 6H6"/><path d="M13 6h2"/>',
 voice:'<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/>',
 mute:'<path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 9 5 6M22 9l-5 6"/>',
 target:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'};
const navI=(k,c)=>'<svg class="'+(c||'')+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+NAVSVG[k]+'</svg>';
const VOICE_LANG={en:'en-US',nl:'nl-NL',fr:'fr-FR',de:'de-DE',ro:'ro-RO'};

const Nav={on:false,
 lib(){if(window.L&&window.L.map)return Promise.resolve();return new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/map.js?v=1';s.onload=ok;s.onerror=()=>no(new Error(t('Can’t reach the server. Check your connection.')));document.head.appendChild(s)})},
 extUrl(p){const d=p.lat+','+p.lon,m=this.mode;
  return IOS?'https://maps.apple.com/?daddr='+d+'&q='+encodeURIComponent(p.name||'')+'&dirflg='+(m==='car'?'d':'w'):
   'https://www.google.com/maps/dir/?api=1&destination='+d+'&travelmode='+(m==='car'?'driving':m==='bike'?'bicycling':'walking')},
 fmtD(m){if(m<1000)return(m<50?Math.max(5,Math.round(m/5)*5):Math.round(m/10)*10)+' m';const k=m/1000;return(k<10?k.toFixed(1):String(Math.round(k))).replace('.',LANG==='en'?'.':',')+' km'},
 fmtT(s){const m=Math.max(1,Math.round(s/60));return m<60?t('{m} min',{m}):t('{h} h {m} min',{h:Math.floor(m/60),m:m%60})},
 clock(ms){const d=new Date(ms);return d.toLocaleTimeString(LANG==='en'?'en-GB':LANG,{hour:'2-digit',minute:'2-digit'})},
 // ---------- turn instructions in the app's language
 cardinal(b){return[t('north'),t('northeast'),t('east'),t('southeast'),t('south'),t('southwest'),t('west'),t('northwest')][Math.round(((b%360)+360)%360/45)%8]},
 road(s){return s.name&&s.ref&&!s.name.includes(s.ref)?s.name+' ('+s.ref+')':(s.name||s.ref||'')},
 say(s,last){const r=this.road(s),m=s.mod||'',ty=s.type;let a,ic='straight';
  if(ty==='depart')return{txt:r?t('Head {d} on {r}',{d:this.cardinal(s.bear),r}):t('Head {d}',{d:this.cardinal(s.bear)}),ic:'straight'};
  if(ty==='arrive')return{txt:last?t('Arrive at {n}',{n:this.dest.name}):t('You have arrived'),ic:'flag'};
  if(ty==='roundabout'||ty==='rotary'){a=s.exit?t('At the roundabout, take exit {n}',{n:s.exit}):t('Enter the roundabout');return{txt:r?t('{a} onto {r}',{a,r}):a,ic:'round'}}
  if(ty==='exit roundabout'||ty==='exit rotary'){a=t('Leave the roundabout');return{txt:r?t('{a} onto {r}',{a,r}):a,ic:'round'}}
  const keep=/fork|merge|ramp/.test(ty);
  if(m==='uturn'){a=t('Make a U-turn');ic='uturn'}
  else if(m==='left'||m==='right'){a=keep?t(m==='left'?'Keep left':'Keep right'):t(m==='left'?'Turn left':'Turn right');ic=keep?'s'+m:m}
  else if(m==='slight left'||m==='slight right'){const d=m.split(' ')[1];a=keep?t(d==='left'?'Keep left':'Keep right'):t(d==='left'?'Turn slightly left':'Turn slightly right');ic='s'+d}
  else if(m==='sharp left'||m==='sharp right'){const d=m.split(' ')[1];a=t(d==='left'?'Turn sharp left':'Turn sharp right');ic=d}
  else{if(r)return{txt:t('Continue on {r}',{r}),ic:'straight'};return{txt:ty==='new name'||ty==='continue'?t('Continue'):t('Go straight'),ic:'straight'}}
  return{txt:r?t('{a} onto {r}',{a,r}):a,ic}},
 // ---------- screen
 async open(place,how){if(this.on)this.close();if(!place||typeof place.lat!=='number')return;
  this.dest={name:place.name||'',lat:place.lat,lon:place.lon};this.mode=LS.get('p2m-nav-mode')||'foot';this.voice=LS.get('p2m-nav-voice')!==0;
  this.on=true;this.follow=true;this.route=null;this.pos=null;this.off=0;this.spoken={};this.arrived=false;this.gesture=!!how;
  if(how)this.unlock();
  const ov=document.createElement('div');ov.className='navov';ov.id='navov';ov.setAttribute('role','dialog');ov.setAttribute('aria-label',t('Directions'));
  ov.innerHTML='<div class="navmapw"><div class="navmap" id="navmap"></div>'+
   '<div class="navtop"><div class="navturn"><span class="navic" id="navic">'+navI('straight')+'</span><div class="navtx"><b id="navd"></b><span id="navt">'+t('Finding your location…')+'</span></div></div>'+
   '<div class="navthen" id="navthen" hidden></div></div>'+
   '<button class="navfab navctr" type="button" id="navctr" hidden>'+navI('target')+'<span>'+t('Re-center')+'</span></button></div>'+
   '<div class="navbot"><div class="navsum"><div><b id="naveta">…</b><span id="navsub">'+esc(this.dest.name)+'</span></div>'+
   '<button class="navsnd" type="button" id="navvoice" aria-label="'+t(this.voice?'Voice on':'Voice off')+'">'+navI(this.voice?'voice':'mute')+'</button></div>'+
   '<div class="navmodes" role="radiogroup">'+[['foot','walk',t('Walk')],['car','car',t('Car')],['bike','bike',t('Bike')]].map(([m,ic,l])=>
    '<button type="button" role="radio" data-m="'+m+'" aria-checked="'+(m===this.mode)+'"'+(m===this.mode?' class="on"':'')+'>'+navI(ic)+l+'</button>').join('')+'</div>'+
   '<div class="navacts"><a class="btn ghost" id="navext" target="_blank" rel="noopener noreferrer" href="'+esc(this.extUrl(this.dest))+'">'+t('Open in Maps')+'</a>'+
   '<button class="btn danger" type="button" id="navend">'+t('End')+'</button></div></div>';
  document.body.appendChild(ov);this.ov=ov;barColor&&barColor();
  $('#navend').onclick=()=>this.close();
  $('#navvoice').onclick=()=>{this.voice=!this.voice;LS.set('p2m-nav-voice',this.voice?1:0);this.unlock();const b=$('#navvoice');b.innerHTML=navI(this.voice?'voice':'mute');b.setAttribute('aria-label',t(this.voice?'Voice on':'Voice off'));if(!this.voice&&window.speechSynthesis)speechSynthesis.cancel()};
  ov.querySelectorAll('.navmodes button').forEach(b=>b.onclick=()=>{this.unlock();if(b.dataset.m===this.mode)return;this.mode=b.dataset.m;LS.set('p2m-nav-mode',this.mode);
   ov.querySelectorAll('.navmodes button').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-checked',x===b)});this.arrived=false;$('#navext').href=this.extUrl(this.dest);this.spoken={};this.find(true)});
  $('#navctr').onclick=()=>{this.follow=true;$('#navctr').hidden=true;this.draw(true)};
  this.onkey=e=>{if(e.key==='Escape')this.close()};document.addEventListener('keydown',this.onkey);
  this.onvis=()=>{if(!document.hidden&&this.on)this.awake()};document.addEventListener('visibilitychange',this.onvis);
  history.pushState({nav:1},'');this.onpop=()=>{if(this.on)this.close(true)};window.addEventListener('popstate',this.onpop);
  this.awake();stat('directions','Directions in the app',1);
  try{await this.lib()}catch(e){toast(e.message);return this.close()}
  if(!this.on)return;
  const map=this.map=L.map('navmap',{zoomControl:false,attributionControl:true,tap:true}).setView([this.dest.lat,this.dest.lon],16);
  map.attributionControl.setPrefix(false);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · '+t('Routes by FOSSGIS')}).addTo(map);
  this.destM=L.marker([this.dest.lat,this.dest.lon],{icon:L.divIcon({className:'navpin',html:'<span></span>',iconSize:[30,40],iconAnchor:[15,38]}),keyboard:false}).addTo(map);
  map.on('dragstart',()=>{this.follow=false;$('#navctr').hidden=false});
  if(!navigator.geolocation){this.msg(t('Allow location to get directions.'));return}
  this.watch=navigator.geolocation.watchPosition(p=>this.moved(p),err=>{if(!this.pos)this.msg(err.code===1?t('Allow location to get directions.'):t('Can’t find your location. Try again outside.'))},{enableHighAccuracy:true,maximumAge:2000,timeout:20000})},
 close(fromPop){if(!this.on)return;this.on=false;if(this.watch!=null)navigator.geolocation.clearWatch(this.watch);this.watch=null;
  if(window.speechSynthesis)speechSynthesis.cancel();if(this.lock){this.lock.release().catch(()=>{});this.lock=null}
  document.removeEventListener('keydown',this.onkey);document.removeEventListener('visibilitychange',this.onvis);window.removeEventListener('popstate',this.onpop);
  if(this.map){this.map.remove();this.map=null}if(this.ov)this.ov.remove();this.ov=null;barColor&&barColor();if(!fromPop&&history.state&&history.state.nav)history.back()},
 awake(){if(navigator.wakeLock&&!this.lock)navigator.wakeLock.request('screen').then(l=>{this.lock=l;l.addEventListener('release',()=>{if(this.lock===l)this.lock=null})}).catch(()=>{})},
 msg(s){const x=$('#navt');if(x)x.textContent=s;const d=$('#navd');if(d)d.textContent=''},
 // phones only let a page talk after a tap, so the first tap says nothing out loud
 unlock(){try{if(window.speechSynthesis&&!this.unlocked){const u=new SpeechSynthesisUtterance(' ');u.volume=0;speechSynthesis.speak(u);this.unlocked=true}}catch(e){}},
 speak(s){if(!this.voice||!window.speechSynthesis||!s)return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(s);u.lang=VOICE_LANG[LANG]||'en-US';u.rate=1;speechSynthesis.speak(u)}catch(e){}},
 // ---------- position + route
 moved(p){if(!this.on)return;const c=p.coords,prev=this.pos;this.pos={lat:c.latitude,lon:c.longitude,acc:c.accuracy||50,head:typeof c.heading==='number'&&!isNaN(c.heading)?c.heading:null,at:Date.now()};
  if(this.pos.head==null&&prev&&this.dm(prev,this.pos)>4)this.pos.head=this.bear(prev,this.pos);else if(this.pos.head==null&&prev)this.pos.head=prev.head;
  if(!this.route&&!this.busy)return this.find();this.track()},
 async find(again){if(!this.pos||this.busy)return;this.busy=true;this.lastFind=Date.now();if(!this.route||again)this.msg(t('Finding the way…'));
  try{const r=await req('/api/p2/route',{body:{from:{lat:this.pos.lat,lon:this.pos.lon},to:{lat:this.dest.lat,lon:this.dest.lon},mode:this.mode}});if(!this.on)return;this.setRoute(r)}
  catch(e){if(this.on)this.msg(e.status===404?t('Directions in the app need a server update. Use Open in Maps for now.'):t(e.message))}
  finally{this.busy=false}},
 setRoute(r){const L1=r.line||[];if(L1.length<2){this.msg(t('No way found to get there.'));return}
  const cum=[0];for(let i=1;i<L1.length;i++)cum.push(cum[i-1]+this.dm({lat:L1[i-1][0],lon:L1[i-1][1]},{lat:L1[i][0],lon:L1[i][1]}));
  let j=0;const st=(r.steps||[]).map(s=>{let best=j,bd=1e12;for(let i=j;i<L1.length;i++){const d=this.dm({lat:s.at[0],lon:s.at[1]},{lat:L1[i][0],lon:L1[i][1]});if(d<bd){bd=d;best=i}if(bd<1&&i>best+3)break}j=best;return Object.assign({},s,{along:cum[best]})});
  this.route={line:L1,cum,total:cum[cum.length-1],dur:r.dur||0,steps:st,mode:r.mode};this.idx=0;this.off=0;this.spoken={};
  if(this.rl){this.rl.forEach(x=>x.remove())}
  this.rl=[L.polyline(L1,{color:'#fff',weight:11,opacity:.95,interactive:false}).addTo(this.map),L.polyline(L1,{color:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()||'#2b5cff',weight:7,opacity:1,interactive:false,dashArray:this.mode==='foot'?'1 11':null,lineCap:'round'}).addTo(this.map)];
  if(this.mode==='foot'){this.rl[0].setStyle({weight:0,opacity:0});this.rl[1].setStyle({weight:8})}
  if(this.follow)this.map.fitBounds(L.latLngBounds(L1).pad(.15),{animate:false});this.fitted=Date.now();this.track(true)},
 dm(a,b){const R=6371000,x=(b.lon-a.lon)*Math.PI/180*Math.cos((a.lat+b.lat)*Math.PI/360),y=(b.lat-a.lat)*Math.PI/180;return Math.sqrt(x*x+y*y)*R},
 bear(a,b){const y=Math.sin((b.lon-a.lon)*Math.PI/180)*Math.cos(b.lat*Math.PI/180),x=Math.cos(a.lat*Math.PI/180)*Math.sin(b.lat*Math.PI/180)-Math.sin(a.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*Math.cos((b.lon-a.lon)*Math.PI/180);return(Math.atan2(y,x)*180/Math.PI+360)%360},
 // where on the route are we: nearest point on the line, searched a little behind and ahead of the last spot
 snap(){const r=this.route,p=this.pos,L1=r.line,k=Math.cos(p.lat*Math.PI/180)*111320;let best={d:1e12,i:0,f:0};
  const from=Math.max(0,this.idx-10),to=Math.min(L1.length-1,this.idx+400);
  for(let i=from;i<to;i++){const ax=(L1[i][1]-p.lon)*k,ay=(L1[i][0]-p.lat)*110540,bx=(L1[i+1][1]-p.lon)*k,by=(L1[i+1][0]-p.lat)*110540;
   const dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy;let f=l2?-(ax*dx+ay*dy)/l2:0;f=Math.max(0,Math.min(1,f));const x=ax+f*dx,y=ay+f*dy,d=Math.sqrt(x*x+y*y);if(d<best.d)best={d,i,f}}
  this.idx=best.i;return{d:best.d,s:r.cum[best.i]+best.f*(r.cum[best.i+1]-r.cum[best.i])}},
 track(fresh){const r=this.route,p=this.pos;if(!r||!p||!this.map)return;const sn=this.snap(),s=sn.s;
  const limit={foot:35,bike:45,car:60}[this.mode]+Math.min(40,p.acc/2);
  if(sn.d>limit){this.off++;if(this.off>=2&&Date.now()-(this.lastFind||0)>8000){this.msg(t('Off route. Finding a new way…'));this.speak(t('Off route. Finding a new way…'));this.find();return}}else this.off=0;
  const left=Math.max(0,r.total-s),toDest=this.dm(p,this.dest);
  if(!this.arrived&&(left<20||toDest<Math.max(20,Math.min(40,p.acc)))){this.arrived=true;const tx=t('You have arrived');this.show({txt:tx+(this.dest.name?': '+this.dest.name:''),ic:'flag'},'',null);this.speak(tx);$('#naveta').textContent=tx;$('#navsub').textContent=this.dest.name;this.draw();return}
  if(this.arrived){this.draw();return}
  let i=r.steps.findIndex(x=>x.along>s+3&&x.type!=='depart');if(i<0)i=r.steps.length-1;const st=r.steps[i],toTurn=Math.max(0,st.along-s);
  const now=this.say(st,i===r.steps.length-1),nx=r.steps[i+1],then=nx&&nx.along-st.along<120&&nx.type!=='arrive'?this.say(nx,false):null;
  this.show(now,this.fmtD(toTurn),then);
  const secs=r.dur*(left/Math.max(1,r.total));$('#naveta').textContent=this.fmtT(secs)+' · '+this.fmtD(left);
  $('#navsub').textContent=t('Arrive {t}',{t:this.clock(Date.now()+secs*1000)})+(this.dest.name?' · '+this.dest.name:'');
  // talk: once a bit before the turn, once at the turn
  const far={foot:60,bike:120,car:400}[this.mode],near={foot:15,bike:25,car:60}[this.mode],low=x=>x.charAt(0).toLowerCase()+x.slice(1);
  if(fresh&&!this.spoken.start){this.spoken.start=1;this.speak(toTurn>near?t('In {d}, {a}',{d:this.fmtD(toTurn),a:low(now.txt)}):now.txt)}
  else if(toTurn<=near&&!this.spoken['n'+i]){this.spoken['n'+i]=1;this.spoken['f'+i]=1;this.speak(now.txt+(then?'. '+t('Then {a}',{a:low(then.txt)}):''))}
  else if(toTurn<=far&&toTurn>near*2&&!this.spoken['f'+i]){this.spoken['f'+i]=1;this.speak(t('In {d}, {a}',{d:this.fmtD(Math.round(toTurn/10)*10),a:low(now.txt)}))}
  this.draw()},
 show(now,d,then){const ic=$('#navic');if(!ic)return;ic.innerHTML=navI(now.ic);$('#navd').textContent=d;$('#navt').textContent=now.txt;
  const th=$('#navthen');if(then){th.hidden=false;th.innerHTML=t('Then')+' '+navI(then.ic,'s')}else th.hidden=true},
 draw(force){const p=this.pos;if(!p||!this.map)return;const ll=[p.lat,p.lon];
  const h=p.head!=null?'<i style="transform:rotate('+Math.round(p.head)+'deg)"></i>':'';
  if(!this.me){this.me=L.marker(ll,{icon:L.divIcon({className:'navme',html:'<span>'+h+'</span>',iconSize:[26,26],iconAnchor:[13,13]}),keyboard:false,interactive:false}).addTo(this.map);
   this.accC=L.circle(ll,{radius:p.acc,stroke:false,fillOpacity:.12,interactive:false}).addTo(this.map)}
  else{this.me.setLatLng(ll);const el=this.me.getElement();if(el)el.firstChild.innerHTML=h;this.accC.setLatLng(ll).setRadius(Math.min(p.acc,200))}
  // follow you after the first look at the whole route
  if(this.follow&&(force||!this.fitted||Date.now()-this.fitted>2500))this.map.setView(ll,force?Math.max(this.map.getZoom(),this.mode==='car'?16:17):this.map.getZoom()<15?(this.mode==='car'?16:17):this.map.getZoom(),{animate:true})}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-nav]');if(!b)return;e.preventDefault();const [id,i]=b.dataset.nav.split(':');
 const m=AI.all().find(x=>x.id===id),p=m&&Array.isArray(m.places)&&m.places[+i];if(p)Nav.open(p,1)});
