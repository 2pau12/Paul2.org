/* ================= Map (Paul2, Dec 21) =================
   Search places and addresses, see photos, ratings, menus and opening hours (open now or not, in the place's own
   time), rate and review, add photos, save and share places, and get directions on foot, by bike or by car.
   Places come from OpenStreetMap through our server (/api/p2/places/*). Ratings, reviews and photos are Paul2
   users' own (place_reviews, place_photos). Saved places are end-to-end encrypted (place_saved).
   Hey Thaleon uses it too (places-voice.js). */
const MAPDARK='https://tiles.openfreemap.org/styles/dark';
const Places=(()=>{
const st={root:null,map:null,ready:false,mode:'',shown:'',text:'',cat:'',res:null,list:[],sel:null,det:null,place:null,tz:'',
 me:null,meM:null,selM:null,wid:null,pins:new Map(),cache:new Map(),filt:{open:0,sort:'',vg:0,v:0,gf:0,h:0,k:0,wc:0,os:0,to:0,de:0},
 snap:'peek',stok:0,dtok:0,btok:0,pushed:0,allRev:0,poi:[],pulled:0,user:false,hrs:0};
const PID=/^[nwr]\d{1,12}$/,FOOD=new Set(['restaurant','fast_food','cafe','bar','pub','biergarten','ice_cream','food_court','bakery','pastry']);
const dec=s=>{try{return decodeURIComponent(s)}catch(e){return s}};
const spin='<span class="pspin" aria-hidden="true"></span>';
const nav=h=>{st.pushed++;go(h)};
const hav=(a,b)=>{const r=Math.PI/180,la1=a.lat*r,la2=(b.la!=null?b.la:b.lat)*r,dla=la2-la1,dlo=((b.lo!=null?b.lo:b.lon)-a.lon)*r;
 const x=Math.sin(dla/2)**2+Math.cos(la1)*Math.cos(la2)*Math.sin(dlo/2)**2;return 2*6371e3*Math.asin(Math.min(1,Math.sqrt(x)))};
const tm=m=>{m=Math.round(m);return String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
const avgTxt=a=>(Math.round(a*10)/10).toFixed(1).replace('.',LANG==='en'?'.':',');
const isFood=p=>!!p&&(FOOD.has(p.k)||!!p.m||(!!p.c&&p.ty==='amenity'));
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch(e){return u}};
const localTz=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){return''}};
const wdName=(ms,tz)=>{try{return new Date(ms).toLocaleDateString(LOC(),{weekday:'short',timeZone:tz||undefined})}catch(e){return new Date(ms).toLocaleDateString(LOC(),{weekday:'short'})}};
const dayName=i=>new Date(Date.UTC(2024,0,1+i,12)).toLocaleDateString(LOC(),{weekday:'long',timeZone:'UTC'});   // 1 Jan 2024 was a Monday
const findP=id=>st.cache.get(id)||(st.res&&(st.res.places||[]).find(x=>x.id===id))||SV.all().find(x=>x.id===id)||null;
const dtxt=p=>{const d=st.me?hav(st.me,p):p.d;return d!=null&&isFinite(d)?Nav.fmtD(d):''};
const title=p=>p.n||p.a||pkind(p)[2]||W('address');

/* ---------- opening hours: "Open · Closes 22:00", "Closed · Opens Tue 11:00", in the place's own time ---------- */
function stateOf(p,tz){return p&&p.h?Hours.at(p.h,tz==null?st.tz:tz):{open:null}}
function hoursLine(p,tz){const s=stateOf(p,tz);if(s.open==null)return'';tz=tz==null?st.tz:tz;
 if(s.open){if(s.always)return'<em class="ok">'+esc(W('always'))+'</em>';
  if(s.until&&s.soon)return'<em class="warn">'+esc(W('closesSoon'))+'</em> · '+tm(s.untilMin);
  return'<em class="ok">'+esc(W('open'))+'</em>'+(s.until?' · '+esc(W('closes',{t:tm(s.untilMin)})):'')}
 if(s.from&&s.soon)return'<em class="warn">'+esc(W('opensSoon'))+'</em> · '+tm(s.fromMin);
 const nx=!s.from?'':s.fromDay===0?W('opens',{t:tm(s.fromMin)}):W('opensDay',{d:s.fromDay===1?W('tomorrow'):wdName(s.from,tz),t:tm(s.fromMin)});
 return'<em class="no">'+esc(W('closed'))+'</em>'+(nx?' · '+esc(nx):'')}
function starsHtml(a,cls){let h='<span class="pstars'+(cls?' '+cls:'')+'" role="img" aria-label="'+avgTxt(a)+' / 5">';for(let i=1;i<=5;i++)h+=plI(a>=i-.25?'star':a>=i-.75?'starhalf':'starline');return h+'</span>'}

/* ---------- the page: map, search box, chips and a panel (side panel on a computer, sheet on a phone) ---------- */
function parse(){const raw=location.hash.replace(/^#\/?/,'').split('/'),a=raw[1]||'';
 if(a==='s')return{mode:'search',arg:dec(raw.slice(2).join('/'))};
 if(a==='c')return{mode:'cat',arg:raw[2]||''};
 if(PID.test(a))return{mode:'place',arg:a};
 return{mode:'home',arg:''}}
async function open(el){
 const fresh=!st.root||!el.contains(st.root);if(fresh)build(el);
 if(!fresh&&st.shown===location.hash)return;st.shown=location.hash;
 const r=parse();st.mode=r.mode;st.root.dataset.mode=r.mode;$('#parea').hidden=true;
 if(r.mode==='place')return showPlace(r.arg);
 st.sel=null;st.det=null;st.place=null;st.allRev=0;mark();
 if(r.mode==='search'){if(st.res&&st.text===r.arg&&!st.cat)return showList(fresh);return run(r.arg,'')}
 if(r.mode==='cat'&&CATOK(r.arg)){if(st.res&&st.cat===r.arg&&!st.text)return showList(fresh);return run('',r.arg)}
 if(st.res||st.text||st.cat){st.res=null;st.list=[];st.text='';st.cat='';paint()}
 home()}
const CATOK=c=>PCHIPS.some(x=>x[0]===c);
function leave(){if(!st.root&&!st.map)return;st.btok++;st.stok++;st.dtok++;unwatch();
 try{if(st.map)st.map.remove()}catch(e){}
 st.map=null;st.ready=false;st.pins.clear();st.meM=st.selM=null;st.root=null;st.shown='';window.removeEventListener('resize',onResize)}
function build(el){leave();
 const mic=Dict.ok()?'<button class="mic" type="button" id="pmic" title="'+t('Dictate')+'" aria-label="'+t('Dictate')+'">'+I('mic')+'</button>':'';
 el.innerHTML='<div class="pmap" id="pmap" data-mode="home">'+
  '<div class="pmapc" id="pmapc"></div>'+
  '<div class="pside" id="pside">'+
   '<div class="ptop" id="ptop"><form class="psf" id="psf" role="search" autocomplete="off"><div class="box">'+
    '<button class="ibtn pback" type="button" id="pback" aria-label="'+t('Back')+'">'+I('back')+'</button><span class="psic">'+I('search')+'</span>'+
    '<input id="pq" type="search" enterkeyhint="search" maxlength="200" placeholder="'+esc(W('search'))+'" aria-label="'+esc(W('search'))+'">'+
    '<button class="ibtn pclr" type="button" id="pclr" aria-label="'+esc(W('clear'))+'" hidden>'+I('x')+'</button>'+mic+'</div></form>'+
    '<div class="pchips" id="pchips" role="toolbar" aria-label="'+esc(W('filters'))+'"></div></div>'+
   '<div class="psheet" id="psheet"><div class="pgrab" id="pgrab" role="button" tabindex="0" aria-label="'+esc(W('map'))+'"><i></i></div><div class="pbody" id="pbody"></div></div>'+
  '</div>'+
  '<button class="pfab" type="button" id="ploc" aria-label="'+esc(W('locate'))+'" title="'+esc(W('locate'))+'">'+I('locate')+'</button>'+
  '<button class="parea" type="button" id="parea" hidden>'+I('search')+'<span>'+esc(W('area'))+'</span></button>'+
 '</div>';
 st.root=$('#pmap',el);hrow($('#pchips'),true);
 const f=$('#psf'),inp=$('#pq'),clr=$('#pclr'),mb=$('#pmic');
 f.onsubmit=e=>{e.preventDefault();const v=inp.value.trim();if(!v)return;inp.blur();submit(v)};
 inp.oninput=()=>{clr.hidden=!inp.value};
 inp.onfocus=()=>{if(!isWide()&&st.snap==='full')setSnap('half')};
 clr.onclick=()=>{inp.value='';clr.hidden=true;if(st.mode!=='home')nav('#/map');else inp.focus()};
 $('#pback').onclick=()=>back();
 if(mb){mb.onclick=()=>{st.dictFrom=inp.value;Dict.start(inp,mb)};
  // dictation done: search right away
  new MutationObserver(()=>{const on=mb.classList.contains('rec')||mb.classList.contains('busy');if(on){st.dicting=1;return}
   if(st.dicting){st.dicting=0;const v=inp.value.trim();clr.hidden=!v;if(v&&v!==String(st.dictFrom||'').trim())submit(v)}}).observe(mb,{attributes:true,attributeFilter:['class']})}
 $('#ploc').onclick=()=>locate(true,true);
 $('#parea').onclick=()=>{$('#parea').hidden=true;run(st.text,st.cat,{area:1})};
 st.root.addEventListener('keydown',e=>{if(e.key==='Escape'&&st.mode!=='home'&&!$('#scrim')){e.preventDefault();back()}});
 grab();window.addEventListener('resize',onResize);
 setSnap('peek');mapInit();
 if(!st.pulled){st.pulled=1;SV.pull()}}
function onResize(){if(st.root&&!isWide())setSnap(st.snap)}
function back(){if(st.pushed>0){st.pushed--;history.back();return}
 location.replace(st.mode==='place'&&st.res?(st.cat&&!st.text?'#/map/c/'+st.cat:'#/map/s/'+encodeURIComponent(st.text)):'#/map')}
function submit(v){recent(v);const h='#/map/s/'+encodeURIComponent(v);if(location.hash===h){st.shown='';st.res=null;run(v,'')}else nav(h)}
function recent(v){const k='p2m-map-recent-'+meId();let L=(LS.get(k)||[]).filter(x=>x.toLowerCase()!==v.toLowerCase());L.unshift(v);LS.set(k,L.slice(0,8))}

/* ---------- the panel ---------- */
// Rows that scroll sideways (category chips, photos, buttons). Paul2 (Dec 21, PC): "there is no way for me to scroll this".
// A mouse can't swipe, so on a PC they get round arrows at the ends, dragging with the mouse and, for the chips,
// the mouse wheel. Phones and touchpads keep swiping as before.
function hrow(el,wheel){if(!el||el._hr)return;el._hr=1;
 const box=document.createElement('div');box.className='prow'+(wheel?' pcr':'');el.before(box);box.append(el);
 const arrow=d=>{const b=document.createElement('button');b.type='button';b.className='prb '+d;b.tabIndex=-1;b.setAttribute('aria-hidden','true');b.innerHTML=I('chev');
  b.onclick=()=>el.scrollBy({left:(d==='l'?-1:1)*Math.max(120,el.clientWidth*.7),behavior:'smooth'});box.append(b);return b};
 const L=arrow('l'),R=arrow('r');
 const upd=()=>{const max=el.scrollWidth-el.clientWidth,l=max>2&&el.scrollLeft>2,r=max>2&&el.scrollLeft<max-2;L.hidden=!l;R.hidden=!r;box.classList.toggle('ml',l);box.classList.toggle('mr',r)};
 el.addEventListener('scroll',upd,{passive:true});
 if(window.ResizeObserver)new ResizeObserver(upd).observe(el);
 new MutationObserver(()=>{el.scrollLeft=0;upd()}).observe(el,{childList:true});
 requestAnimationFrame(upd);
 if(wheel)el.addEventListener('wheel',e=>{if(e.ctrlKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY))return;const max=el.scrollWidth-el.clientWidth;if(max<=2)return;
  const d=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?el.clientWidth:1);if(d<0&&el.scrollLeft<=0||d>0&&el.scrollLeft>=max-1)return;
  e.preventDefault();el.scrollLeft+=d},{passive:false});
 let x0=0,s0=0,moved=false,id=null,snap=false;
 el.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.button!==0)return;x0=e.clientX;s0=el.scrollLeft;moved=false;id=e.pointerId;snap=!/none/.test(getComputedStyle(el).scrollSnapType||'none')});
 el.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;const dx=e.clientX-x0;
  if(!moved&&Math.abs(dx)>6){moved=true;el.classList.add('pdrag');try{el.setPointerCapture(id)}catch(_){}}
  if(moved)el.scrollLeft=s0-dx});
 const up=e=>{if(e.pointerId!==id)return;id=null;
  // photos stop at a photo: a drag goes on to the next (or back to the one before), like a swipe
  let to=null;if(moved&&snap){const d=el.scrollLeft-s0,r0=el.getBoundingClientRect().left,max=el.scrollWidth-el.clientWidth,
   at=[...el.children].map(c=>Math.round(el.scrollLeft+c.getBoundingClientRect().left-r0));
   if(d>30)to=Math.min(max,at.find(x=>x>s0+2)??max);else if(d<-30)to=Math.max(0,[...at].reverse().find(x=>x<s0-2)??0);else to=s0}
  el.classList.remove('pdrag');if(to!=null)el.scrollTo({left:to,behavior:'smooth'});
  if(moved)setTimeout(()=>{moved=false},0)};
 el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
 el.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopPropagation();moved=false}},true);   // a drag isn't a tap on a chip or photo
 el.addEventListener('dragstart',e=>e.preventDefault())}
function body(h,snap,keep){const b=$('#pbody');if(!b)return;const y=keep?b.scrollTop:0;b.innerHTML=h;b.scrollTop=y;
 if(snap&&!keep&&!isWide()){const o={peek:0,half:1,full:2};if(st.mode==='home'||o[snap]>o[st.snap])setSnap(snap)}}
// the sheet's height once it has settled (it may still be sliding to its new size)
function sheetH(){const s=$('#psheet');if(!s||isWide())return 0;const pm=$('#pmap');return pm&&pm.classList.contains('drag')?s.offsetHeight:snapPx(st.snap||'peek')}
function snapPx(n){const m=$('#pmap');if(!m)return 120;const H=m.clientHeight,tp=$('#ptop'),top=tp?tp.offsetTop+tp.offsetHeight:96;
 return n==='full'?Math.max(160,H-top-8):n==='half'?Math.round(Math.min(H*.5,H-top-8)):Math.min(Math.round(H*.3),st.mode==='home'?150:128)}
function setSnap(n){st.snap=n;const s=$('#psheet'),pm=$('#pmap');if(!s||!pm||isWide())return;pm.style.setProperty('--sh',snapPx(n)+'px');s.dataset.snap=n}
// phones: drag the sheet up and down by its handle; a tap goes one step up
function grab(){const s=$('#psheet'),g=$('#pgrab'),pm=$('#pmap');let y0=0,h0=0,on=false,moved=false,pt=0;
 g.addEventListener('pointerdown',e=>{if(isWide())return;on=true;moved=false;pt=Date.now();y0=e.clientY;h0=s.offsetHeight;pm.classList.add('drag');try{g.setPointerCapture(e.pointerId)}catch(x){}});
 // screen readers tap with a plain click
 g.addEventListener('click',()=>{if(isWide()||Date.now()-pt<800)return;setSnap(st.snap==='full'?'half':'full')});
 g.addEventListener('pointermove',e=>{if(!on)return;const dy=y0-e.clientY;if(Math.abs(dy)>5)moved=true;pm.style.setProperty('--sh',Math.max(64,Math.min(snapPx('full'),h0+dy))+'px')});
 const up=()=>{if(!on)return;on=false;pm.classList.remove('drag');
  if(!moved)return setSnap(st.snap==='peek'?'half':st.snap==='half'?'full':'half');
  const h=s.offsetHeight;setSnap(['peek','half','full'].map(n=>[n,Math.abs(snapPx(n)-h)]).sort((a,b)=>a[1]-b[1])[0][0]);
  if(st.map)setTimeout(()=>st.map&&st.map.resize(),260)};
 g.addEventListener('pointerup',up);g.addEventListener('pointercancel',up);
 g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSnap(st.snap==='full'?'half':'full')}})}

/* ---------- start page: try Hey Thaleon, recent searches, saved places ---------- */
function home(){st.filt={open:0,sort:'',vg:0,v:0,gf:0,h:0,k:0,wc:0,os:0,to:0,de:0};st.noneOpen=0;chips('cat');const inp=$('#pq');if(inp&&document.activeElement!==inp){inp.value='';$('#pclr').hidden=true}
 const rc=LS.get('p2m-map-recent-'+meId())||[],sv=SV.all();
 let h='<p class="ptry">'+I('thaleon')+'<span>'+esc(W('try'))+'</span></p>';
 if(rc.length)h+='<div class="phsec"><div class="psech"><h3>'+esc(W('recent'))+'</h3><button class="lnk" type="button" id="prcx">'+esc(W('clear'))+'</button></div>'+
  rc.slice(0,6).map(x=>'<button class="prc" type="button" data-q="'+esc(x)+'">'+I('clock')+'<span>'+esc(x)+'</span></button>').join('')+'</div>';
 h+='<div class="phsec"><div class="psech"><h3>'+esc(W('savedPlaces'))+'</h3></div>'+(sv.length?sv.slice(0,60).map(item).join(''):'<p class="pnone">'+esc(W('noSaved'))+'</p>')+'</div>';
 body(h,'peek');
 $$('.prc').forEach(b=>b.onclick=()=>submit(b.dataset.q));
 const x=$('#prcx');if(x)x.onclick=()=>{LS.set('p2m-map-recent-'+meId(),null);home()};
 wireItems()}

/* ---------- chips: kinds of places on the start page, filters with results ---------- */
function chips(kind){const el=$('#pchips');if(!el)return;el.dataset.k=kind;
 if(kind==='cat')el.innerHTML=PCHIPS.map(([k,ic])=>'<button class="pchip" type="button" data-cat="'+k+'">'+plI(ic)+'<span>'+esc(W('c_'+k))+'</span></button>').join('');
 else if(kind==='filt'){const f=st.filt,food=foodSearch(),n=['vg','v','gf','h','k','wc','os','to','de'].filter(k=>f[k]).length;
  const b=(k,l,on,ic)=>'<button class="pchip'+(on?' on':'')+'" type="button" data-f="'+k+'" aria-pressed="'+(!!on)+'">'+(ic||'')+'<span>'+esc(l)+'</span></button>';
  el.innerHTML=b('more',W('filters')+(n?' · '+n:''),n,I('tune'))+b('open',W('openNow'),f.open)+b('top',W('top'),f.sort==='top')+b('near',W('near'),f.sort==='near')+
   (food?b('vg',W('vg'),f.vg)+b('v',W('v'),f.v):'')+b('wc',W('wc'),f.wc)}
 else el.innerHTML='';
 el.onclick=e=>{const c=e.target.closest('.pchip');if(!c)return;if(c.dataset.cat)return nav('#/map/c/'+c.dataset.cat);const k=c.dataset.f;
  if(k==='more')return filterSheet();if(k==='top'||k==='near')st.filt.sort=st.filt.sort===k?'':k;else st.filt[k]=st.filt[k]?0:1;showList(false)}}
function foodSearch(){const r=st.res;if(!r)return false;if(['food','cafe','bar'].includes(st.cat))return true;const it=r.intent||{};
 if(it.dish||['food','cafe','bar','bakery','sweets'].includes(it.cat))return true;const L=r.places||[];return L.length>0&&L.filter(isFood).length>=L.length/2}
function filterSheet(){const f=st.filt,food=foodSearch();
 const row=(k,l)=>'<label class="item"><span class="t"><b>'+esc(l)+'</b></span><span class="sw'+(f[k]?' on':'')+'"><input type="checkbox" data-k="'+k+'"'+(f[k]?' checked':'')+'><i></i></span></label>';
 const el=sheet('<h3>'+esc(W('filters'))+'</h3><div class="group">'+row('open',W('openNow'))+(food?row('vg',W('vg'))+row('v',W('v'))+row('gf',W('gf'))+row('h',W('h'))+row('k',W('k'))+row('to',W('to'))+row('de',W('de'))+row('os',W('os')):'')+row('wc',W('wc'))+'</div>'+
  '<div class="btns"><button class="btn" type="button" data-close>'+t('Done')+'</button></div>');
 $$('input[data-k]',el).forEach(i=>i.onchange=()=>{f[i.dataset.k]=i.checked?1:0;i.parentNode.classList.toggle('on',i.checked);showList(false)})}

/* ---------- search ---------- */
// the server understands the words ("schnitzel", "toilet paper", "swimming", "Walibi", "Narcissenlaan 17 Gent")
async function ask(text,cat,o={}){const m=st.map,b={q:String(text||'').slice(0,200),lang:LANG};if(cat)b.cat=cat;
 if(m&&!o.voice){const c=m.getCenter(),z=m.getZoom(),bb=m.getBounds();b.at={lat:c.lat,lon:c.lng};
  // a category looks in what you see on the map, unless that's only a few streets (then around the middle of it)
  const hk=hav({lat:bb.getNorth(),lon:c.lng},{lat:bb.getSouth(),lon:c.lng}),wk=hav({lat:c.lat,lon:bb.getWest()},{lat:c.lat,lon:bb.getEast()});
  if((o.area||(cat&&z>=12.5&&Math.min(hk,wk)>=1500))&&bb.getNorth()-bb.getSouth()<2.9&&bb.getEast()-bb.getWest()<2.9)b.bbox=[bb.getSouth(),bb.getWest(),bb.getNorth(),bb.getEast()]}
 if(st.me){b.loc={lat:st.me.lat,lon:st.me.lon};if(!b.at)b.at=b.loc}
 if(o.voice)b.voice=true;
 let r;try{r=await req('/api/p2/places/search',{body:b,retry:1})}catch(e){return{fail:1,old:e.status===404?1:0,msg:e.status===404?W('srvOld'):e.status>=500?W('fail'):e.message,places:[]}}
 if(r.need==='loc'&&!st.me&&!o.again){if(await locate(true,false))return ask(text,cat,Object.assign({},o,{again:1}))}
 (r.places||[]).forEach(p=>{if(!st.cache.has(p.id))st.cache.set(p.id,p)});return r}
async function run(text,cat,o={}){const tok=++st.stok;st.text=text||'';st.cat=cat||'';st.sel=null;st.res=null;
 const inp=$('#pq');if(inp&&document.activeElement!==inp){inp.value=st.text||(st.cat?W('c_'+st.cat):'');$('#pclr').hidden=!inp.value}
 chips('filt');body('<div class="pload">'+spin+'<span>'+esc(W('searching'))+'</span></div>','half');
 const r=await ask(text,cat,o);if(tok!==st.stok)return r;
 if(r.fail){body('<p class="pnone">'+esc(r.msg||W('fail'))+'</p><p class="pnone"><button class="btn sm" type="button" id="pretry">'+esc(t('Try again'))+'</button></p>','half');$('#pretry').onclick=()=>run(text,cat,o);return r}
 if(r.need==='loc'){body('<p class="pnone">'+esc(W('needLoc'))+'</p><p class="pnone"><button class="btn sm" type="button" id="plocb">'+I('locate')+'<span>'+esc(W('locate'))+'</span></button></p>','half');
  $('#plocb').onclick=async()=>{if(await locate(true,true))run(text,cat,o)};return r}
 show(r,text,cat);return r}
// show an answer on the map and in the list (also used by Hey Thaleon)
function show(r,text,cat){st.res=r;st.text=text||'';st.cat=cat||'';st.tz=r.tz||'';const auto=!!(r.intent&&r.intent.open&&!st.filt.open);if(auto)st.filt.open=1;
 let L=filtered();st.noneOpen=0;
 // "open now?" but nothing is: show them all and say so, rather than an empty list
 if(auto&&!L.length&&(r.places||[]).length){st.filt.open=0;L=filtered();st.noneOpen=1}
 // one clear answer (an address, "Walibi"): straight to the place
 if(L.length===1||(r.intent&&r.intent.named&&L.length&&(r.places||[]).length<=2)){const p=L[0];st.cache.set(p.id,p);st.list=L;paint();st.shown='';location.replace('#/map/'+p.id);return}
 showList(true)}
function filtered(){const r=st.res;if(!r)return[];const f=st.filt;let L=(r.places||[]).slice();
 const ds=p=>new Set(String(p.dt||'').split(',').map(x=>x.replace('!','')).filter(Boolean)),cu=p=>String(p.c||'').toLowerCase();
 if(f.open)L=L.filter(p=>stateOf(p).open===true);
 if(f.vg)L=L.filter(p=>ds(p).has('vg')||/vegan/.test(cu(p)));
 if(f.v)L=L.filter(p=>ds(p).has('v')||ds(p).has('vg')||/vegetarian|vegan/.test(cu(p)));
 if(f.gf)L=L.filter(p=>ds(p).has('gf'));if(f.h)L=L.filter(p=>ds(p).has('h'));if(f.k)L=L.filter(p=>ds(p).has('k'));
 if(f.wc)L=L.filter(p=>p.wc==='yes'||p.wc==='limited');if(f.os)L=L.filter(p=>p.os==='yes');
 if(f.to)L=L.filter(p=>p.to==='yes'||p.to==='only');if(f.de)L=L.filter(p=>p.de==='yes');
 // top rated: a few good ratings beat one perfect one
 if(f.sort==='top'){const sc=p=>p.rt&&p.rt.n?(p.rt.avg*p.rt.n+3.5*2)/(p.rt.n+2):0;L.sort((a,b)=>sc(b)-sc(a))}
 else if(f.sort==='near'){const o=st.me||(st.map&&{lat:st.map.getCenter().lat,lon:st.map.getCenter().lng});if(o)L.sort((a,b)=>hav(o,a)-hav(o,b))}
 return L}
function showList(fitIt){const r=st.res;if(!r)return home();chips('filt');const L=st.list=filtered();
 let h='<div class="phead"><b>'+esc(L.length===1?W('result1'):W('results',{n:L.length}))+'</b></div>';
 if(st.noneOpen&&!st.filt.open)h+='<p class="pnote">'+esc(W('noneOpen'))+'</p>';
 else if(r.wider)h+='<p class="pnote">'+esc(W('wider'))+'</p>';else if(r.cut)h+='<p class="pnote">'+esc(W('cut'))+'</p>';
 if(!L.length)h+='<p class="pnone">'+esc((r.places||[]).length?W('noneFilter'):W('none'))+'</p>';
 h+=L.slice(0,80).map(item).join('');
 body(h,'half');wireItems();paint();if(fitIt)fit(L)}
function item(p){const [ic,col,kl]=pkind(p),rt=p.rt,hl=hoursLine(p),sub=FOOD.has(p.k)&&p.c?pcuis(p.c):kl,d=dtxt(p);
 const th=p.ph?'<img src="'+esc(fileUrl({collectionName:'place_photos',id:p.ph.id},p.ph.f,'160x160'))+'" alt="" loading="lazy">':plI(ic);
 const meta=[rt&&rt.n?'<span class="prt">'+plI('star')+'<b>'+avgTxt(rt.avg)+'</b> ('+rt.n+')</span>':'',sub&&title(p)!==sub?esc(sub):'',esc(d)].filter(Boolean).join(' · ');
 const ad=p.n?[p.a,p.a?'':p.pc].filter(Boolean).join(''):p.pc||'';
 return'<button class="pitem" type="button" data-id="'+esc(p.id)+'"><span class="pthumb'+(p.ph?' img':'')+'" style="--c:'+col+'">'+th+'</span><span class="ptx"><b>'+esc(title(p))+'</b>'+
  (meta?'<span class="prow">'+meta+'</span>':'')+(hl?'<span class="prow">'+hl+'</span>':'')+(ad?'<span class="prow pad">'+esc(ad)+'</span>':'')+'</span></button>'}
function wireItems(){$$('#pbody .pitem').forEach(b=>{b.onclick=()=>{const p=findP(b.dataset.id);if(p)st.cache.set(p.id,p);nav('#/map/'+b.dataset.id)};
 b.onmouseenter=()=>{const m=st.pins.get(b.dataset.id);if(m)m.getElement().classList.add('hot')};b.onmouseleave=()=>{const m=st.pins.get(b.dataset.id);if(m)m.getElement().classList.remove('hot')}})}

/* ---------- the map ---------- */
async function mapInit(){const tok=++st.btok;
 try{await Nav.lib()}catch(e){toast(e.message);return}
 const box=$('#pmapc');if(tok!==st.btok||!box)return;
 const v=LS.get('p2m-map-view'),dark=isDark();let m;
 try{m=st.map=new maplibregl.Map({container:box,style:dark?MAPDARK:MAPSTYLE,center:v&&v.c||[10.4,50.6],zoom:v&&typeof v.z==='number'?v.z:3.6,attributionControl:false,fadeDuration:0,maxPitch:0,dragRotate:false,pitchWithRotate:false})}
 catch(e){box.innerHTML='<p class="pnone">'+esc(W('noMap'))+'</p>';return}
 try{m.touchZoomRotate.disableRotation();m.keyboard.disableRotation()}catch(e){}
 m.addControl(new maplibregl.AttributionControl({compact:true,customAttribution:'<a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">'+esc(t('Report a map error'))+'</a>'}),isWide()?'bottom-right':'bottom-left');
 m.on('load',()=>{if(tok!==st.btok)return;layers(m,dark);st.ready=true;paint();meDot();if(st.place)mark();if(st.mode==='search'||st.mode==='cat')fit(st.list)});
 const user=e=>{if(e&&e.originalEvent)st.user=true};m.on('dragstart',user);m.on('zoomstart',user);
 m.on('moveend',()=>{const c=m.getCenter();LS.set('p2m-map-view',{c:[+c.lng.toFixed(5),+c.lat.toFixed(5)],z:+m.getZoom().toFixed(2)});
  if(st.user){st.user=false;if((st.text||st.cat)&&st.res&&st.mode!=='place')$('#parea').hidden=false}});
 m.on('click',clickMap);
 // the first time: where are you (the browser asks); later only when it's already allowed
 if(!v)locate(true,true);else locate(false,false)}
function layers(m,dark){const ls=m.getStyle().layers||[];
 st.poi=ls.filter(l=>l['source-layer']==='poi'&&l.type==='symbol').map(l=>l.id);
 // labels next to the pins: a bold (else regular) font the map style already loads, never its italic water names
 const fonts=ls.filter(l=>l.type==='symbol'&&l.layout&&Array.isArray(l.layout['text-font'])&&l.layout['text-font'].every(f=>typeof f==='string')&&l.layout['text-font'][0]!=='literal').map(l=>l.layout['text-font']);
 const font=fonts.find(f=>/Bold/.test(f[0])&&!/Italic/.test(f[0]))||fonts.find(f=>/Regular/.test(f[0]))||fonts.find(f=>!/Italic/.test(f[0]))||['Noto Sans Regular'];
 m.addSource('pl',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
 m.addLayer({id:'pl-dot',type:'circle',source:'pl',filter:['==',['get','pin'],0],paint:{'circle-radius':['interpolate',['linear'],['zoom'],10,4,16,7],'circle-color':['get','col'],'circle-stroke-color':dark?'#000':'#fff','circle-stroke-width':1.5}});
 m.addLayer({id:'pl-lbl',type:'symbol',source:'pl',layout:{'text-field':['get','n'],'text-font':font,'text-size':12.5,'text-anchor':'left','text-justify':'left',
  'text-offset':['case',['==',['get','pin'],1],['literal',[1.15,-1.5]],['literal',[0.8,0]]],'text-max-width':10,'text-optional':true,'symbol-sort-key':['get','i']},
  paint:{'text-color':dark?'#e7e9ea':'#202124','text-halo-color':dark?'rgba(0,0,0,.85)':'rgba(255,255,255,.95)','text-halo-width':1.5}});
 m.on('mouseenter','pl-dot',()=>{m.getCanvas().style.cursor='pointer'});m.on('mouseleave','pl-dot',()=>{m.getCanvas().style.cursor=''})}
function pinEl(p){const [ic,col]=pkind(p),el=document.createElement('button');el.type='button';el.className='ppin';el.style.setProperty('--c',col);
 el.setAttribute('aria-label',title(p));el.innerHTML='<span class="ppin-in">'+plI(ic)+'</span>';
 el.addEventListener('click',e=>{e.stopPropagation();st.cache.set(p.id,p);if(st.sel!==p.id)nav('#/map/'+p.id)});return el}
function paint(){const m=st.map;if(!m||!st.ready)return;const L=st.mode==='home'?[]:st.list||[];
 const src=m.getSource('pl');if(src)src.setData({type:'FeatureCollection',features:L.slice(0,300).map((p,i)=>({type:'Feature',geometry:{type:'Point',coordinates:[p.lo,p.la]},properties:{id:p.id,n:p.n||p.a||'',col:pkind(p)[1],i,pin:i<20?1:0}}))});
 for(const mk of st.pins.values())mk.remove();st.pins.clear();
 L.slice(0,20).forEach(p=>st.pins.set(p.id,new maplibregl.Marker({element:pinEl(p),anchor:'bottom'}).setLngLat([p.lo,p.la]).addTo(m)));
 // the map's own shop and café icons step back while results are shown
 st.poi.forEach(id=>{try{m.setLayoutProperty(id,'visibility',L.length?'none':'visible')}catch(e){}});
 mark()}
function mark(){const m=st.map;if(!m||!st.ready)return;for(const [id,mk] of st.pins)mk.getElement().classList.toggle('on',id===st.sel);
 if(st.selM){st.selM.remove();st.selM=null}
 const p=st.sel&&st.place;if(p&&!st.pins.has(p.id)){const el=pinEl(p);el.classList.add('on');st.selM=new maplibregl.Marker({element:el,anchor:'bottom'}).setLngLat([p.lo,p.la]).addTo(m)}}
// room around the places on the map: the panel or sheet, the pin above its spot and its name to the right
function pad(){const pm=$('#pmap');if(!pm)return 40;const w=pm.clientWidth,h=pm.clientHeight;let p;
 if(isWide()){const s=$('#pside');p={left:(s?s.offsetWidth:400)+50,right:130,top:70,bottom:50}}
 else{const tp=$('#ptop');p={left:28,right:74,top:(tp?tp.offsetTop+tp.offsetHeight:100)+40,bottom:(sheetH()||120)+16}}
 if(p.left+p.right>w-80){const k=Math.max(0,w-80)/(p.left+p.right);p.left*=k;p.right*=k}
 if(p.top+p.bottom>h-80){const k=Math.max(0,h-80)/(p.top+p.bottom);p.top*=k;p.bottom*=k}
 return p}
function fit(L){const m=st.map;if(!m||!st.ready||!L||!L.length)return;
 if(L.length===1)return m.easeTo({center:[L[0].lo,L[0].la],zoom:Math.max(m.getZoom(),16),padding:pad(),duration:600});
 const b=new maplibregl.LngLatBounds();L.slice(0,12).forEach(p=>b.extend([p.lo,p.la]));
 // MapLibre adds the map's own padding (left from the last move) to this one: drop it first without moving what you see
 try{const P=m.getPadding();if(P.top||P.bottom||P.left||P.right){const c=m.getContainer();m.jumpTo({center:m.unproject([c.clientWidth/2,c.clientHeight/2]),padding:{top:0,bottom:0,left:0,right:0}})}
  m.fitBounds(b,{padding:pad(),maxZoom:17,duration:650})}catch(e){}}
function focus(p){const m=st.map;if(!m||!p)return;mark();if(!st.ready)return;
 try{m.easeTo({center:[p.lo,p.la],zoom:Math.max(m.getZoom(),p.ty==='place'?12:16),padding:pad(),duration:650})}catch(e){}}
function clickMap(e){const m=st.map;if(!m||!st.ready)return;
 const f=m.queryRenderedFeatures(e.point,{layers:['pl-dot']});
 if(f.length){const id=f[0].properties.id;if(findP(id))return nav('#/map/'+id)}
 const pf=st.poi.length?m.queryRenderedFeatures([[e.point.x-10,e.point.y-10],[e.point.x+10,e.point.y+10]],{layers:st.poi}):[];
 const pr=pf.length?pf[0].properties:null,nm=pr&&(pr['name:'+LANG]||pr.name);
 if(nm)return findAt(nm,e.lngLat);
 if(!isWide()&&st.mode!=='home'&&st.snap!=='peek')setSnap('peek')}
// a shop or café tapped on the map itself: find it by its name right there
async function findAt(name,ll){const tok=++st.stok;toast(W('searching'),1600);let r;
 try{r=await req('/api/p2/places/search',{body:{q:String(name).slice(0,200),lang:LANG,at:{lat:ll.lat,lon:ll.lng},bbox:[ll.lat-.004,ll.lng-.006,ll.lat+.004,ll.lng+.006]}})}catch(e){return toast(e.message)}
 if(tok!==st.stok)return;const o={lat:ll.lat,lon:ll.lng},best=(r.places||[]).map(x=>[x,hav(o,x)]).filter(x=>x[1]<160).sort((a,b)=>a[1]-b[1])[0];
 if(!best)return toast(W('none'));if(r.tz)st.tz=r.tz;st.cache.set(best[0].id,best[0]);nav('#/map/'+best[0].id)}

/* ---------- where you are ---------- */
function setMe(c){st.me={lat:c.latitude,lon:c.longitude,acc:c.accuracy||50,at:Date.now()};meDot()}
function meDot(){const m=st.map;if(!m||!st.me)return;
 if(!st.meM){const el=document.createElement('div');el.className='pme';el.setAttribute('aria-label',W('youHere'));el.innerHTML='<i></i>';st.meM=new maplibregl.Marker({element:el}).setLngLat([st.me.lon,st.me.lat]).addTo(m)}
 else st.meM.setLngLat([st.me.lon,st.me.lat])}
// ask=true may show the browser's question; center=true moves the map there
function locate(ask,center){return new Promise(res=>{const g=navigator.geolocation,btn=$('#ploc');if(!g){if(ask)toast(W('locFail'));return res(false)}
 const get=()=>{if(btn)btn.classList.add('busy');g.getCurrentPosition(p=>{if(btn)btn.classList.remove('busy');setMe(p.coords);
   if(center&&st.map)st.map.easeTo({center:[st.me.lon,st.me.lat],zoom:Math.max(st.map.getZoom(),15),padding:pad(),duration:800});watch();res(true)},
  err=>{if(btn)btn.classList.remove('busy');if(ask)toast(err.code===1?W('locOff'):W('locFail'),4500);res(false)},{enableHighAccuracy:true,timeout:15000,maximumAge:30000})};
 if(ask)return get();
 if(!navigator.permissions||!navigator.permissions.query)return res(false);
 navigator.permissions.query({name:'geolocation'}).then(s=>{if(s.state==='granted')get();else res(false)}).catch(()=>res(false))})}
function watch(){if(st.wid!=null||!st.root||!navigator.geolocation)return;st.wid=navigator.geolocation.watchPosition(p=>setMe(p.coords),()=>{},{enableHighAccuracy:false,maximumAge:20000,timeout:60000})}
function unwatch(){if(st.wid!=null&&navigator.geolocation)navigator.geolocation.clearWatch(st.wid);st.wid=null}

/* ---------- one place ---------- */
async function showPlace(id){st.sel=id;st.allRev=0;chips('none');const p=findP(id);st.det=null;
 const inp=$('#pq');if(inp&&document.activeElement!==inp){inp.value=p?title(p):'';$('#pclr').hidden=!inp.value}
 if(p){st.place=p;render(p,null);focus(p)}else{st.place=null;body('<div class="pload">'+spin+'</div>','half')}
 const tok=++st.dtok;let d=null;
 try{d=await req('/api/p2/places/place?'+qs({id,lang:LANG}))}
 catch(e){if(tok!==st.dtok)return;if(!p)body('<p class="pnone">'+esc(e.status===404||e.status===400?W('gone'):e.message)+'</p>','half');else render(p,{fail:1});return}
 if(tok!==st.dtok||st.sel!==id)return;
 if(!d||!d.place){if(!p)body('<p class="pnone">'+esc(W('gone'))+'</p>','half');return}
 const q2=Object.assign({},p||{},d.place);if(p){q2.rt=p.rt;q2.ph=p.ph}st.place=q2;st.cache.set(id,q2);st.det=d;rate(d);
 if(inp&&document.activeElement!==inp&&!inp.value){inp.value=title(q2);$('#pclr').hidden=false}
 render(q2,d,!!p);if(!p)focus(q2)}
// fresh ratings go back into the list too
function rate(d){const R=d&&d.rating;if(!R||!st.sel)return;const rt=R.n?{avg:R.avg,n:R.n}:null;
 [st.cache.get(st.sel),st.place,...((st.res&&st.res.places)||[]).filter(x=>x.id===st.sel)].forEach(x=>{if(x)x.rt=rt})}
async function refresh(){const id=st.sel;if(!id)return;const tok=++st.dtok;
 try{const d=await req('/api/p2/places/place?'+qs({id,lang:LANG}));if(tok!==st.dtok||st.sel!==id||!d.place)return;st.det=d;rate(d);render(st.place,d,true)}catch(e){}}
const guess=(dm,m)=>{const d=dm*(m==='car'?1.35:1.25);if(m==='foot')return d/1.3;if(m==='bike')return d/4.3;return d/(d<4000?7.5:d<20000?11:d<60000?16:23)+60};
function features(p){const out=[],ds=new Set(String(p.dt||'').split(',').map(x=>x.replace('!','')));
 ['vg','v','gf','h','k'].forEach(k=>{if(ds.has(k))out.push(W(k))});
 if(p.wc==='yes')out.push(W('wc'));else if(p.wc==='limited')out.push(W('wcPart'));
 if(p.to==='yes'||p.to==='only')out.push(W('to'));if(p.de==='yes')out.push(W('de'));if(p.os==='yes')out.push(W('os'));
 if(p.rs==='required')out.push(W('rsReq'));else if(p.rs==='yes'||p.rs==='recommended')out.push(W('rs'));
 if(p.wi&&p.wi!=='no')out.push(W('wi'));if(p.fee==='no')out.push(W('feeNo'));else if(p.fee==='yes')out.push(W('feeYes'));
 if(p.st&&/^\d/.test(p.st)&&p.k!=='restaurant')out.push(W('stars',{n:parseInt(p.st,10)}));
 return out}
function render(p,d,keep){const [ic,col,kl]=pkind(p),tz=(d&&d.tz)||st.tz||'',R=d&&d.rating,mine=d&&d.mine,photos=(d&&d.photos)||[];
 // pictures: people's own photos first, then free pictures (Wikimedia Commons, the place's website)
 const gal=[];photos.filter(x=>x.kind!=='menu').forEach(x=>gal.push({src:fileUrl(x,x.photo,'480x0'),cap:W('photoBy',{name:uname(x.user)}),ph:x.id}));
 ((d&&d.imgs)||[]).forEach(x=>gal.push({src:x.u,cap:x.site?W('photoFrom',{site:x.src||host(x.u)}):[x.by,x.lic,x.src].filter(Boolean).join(' · '),link:x.link||x.u}));
 let h='<div class="pdet">';
 h+=gal.length?'<div class="pgal">'+gal.slice(0,10).map((g,i)=>'<figure class="pgi" data-g="'+i+'"><img src="'+esc(g.src)+'" alt="" loading="'+(i<2?'eager':'lazy')+'" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"><figcaption>'+esc(g.cap)+'</figcaption></figure>').join('')+'</div>'
  :'<div class="pgal none" style="--c:'+col+'">'+plI(ic)+'</div>';
 const rr=R?(R.n?R:null):(p.rt&&p.rt.n?p.rt:null),sub=FOOD.has(p.k)&&p.c?pcuis(p.c):'';
 h+='<div class="phd"><h2>'+esc(title(p))+'</h2><div class="pmeta">'+[rr?'<button class="prt lnk" type="button" data-a="jump"><b>'+avgTxt(rr.avg)+'</b>'+starsHtml(rr.avg)+'<span>('+rr.n+')</span></button>':'',
  esc(kl&&kl!==title(p)?kl:''),esc(sub),esc(dtxt(p))].filter(Boolean).map((x,i,a)=>'<span class="pmi">'+x+(i<a.length-1?'<i>·</i>':'')+'</span>').join('')+'</div>';
 const hl=hoursLine(p,tz);if(hl)h+='<div class="pstat">'+hl+'</div>';h+='</div>';
 const saved=SV.has(p.id);
 const acts=[['dir',t('Directions'),'route'],p.p?['call',W('call'),'phone']:null,p.w?['site',t('Website'),'globe']:null,isFood(p)?['menu',W('menu'),'menubook']:null,['save',saved?W('saved'):W('save'),'bookmark'],['share',t('Share'),'share']].filter(Boolean);
 h+='<div class="pacts">'+acts.map(([k,l,icn],i)=>'<button class="pact'+(i===0?' pri':'')+(k==='save'&&saved?' on':'')+'" type="button" data-a="'+k+'"><span class="pai">'+I(icn)+'</span><span>'+esc(l)+'</span></button>').join('')+'</div>';
 // rough travel times from the distance; a tap gets the real route with the arrival time
 if(st.me){const dm=hav(st.me,p);h+='<div class="ptrav">'+[['foot','walk'],['bike','bike'],['car','car']].map(([m,ni])=>'<button class="ptm" type="button" data-m="'+m+'" aria-label="'+esc(t(m==='foot'?'Walk':m==='bike'?'Bike':'Car'))+'">'+navI(ni)+'<span>'+esc(Nav.fmtT(guess(dm,m)))+'</span></button>').join('')+
  '<button class="ibtn ptinfo" type="button" data-a="rinfo" aria-label="'+esc(W('routeNote'))+'">'+I('info')+'</button></div>'}
 const rows=[],ad=[p.a,p.pc].filter(Boolean).join(', ');
 if(ad)rows.push('<button class="pir" type="button" data-a="copy">'+I('pin')+'<span>'+esc(ad)+(p.lv?' · '+esc(W('level',{n:p.lv})):'')+'</span>'+I('copy','pir2')+'</button>');
 if(p.h){const wk=Hours.week(p.h,tz),s0=hl||esc(W('noHours'));
  rows.push('<details class="phrs"'+(st.hrs?' open':'')+'><summary class="pir">'+I('clock')+'<span>'+s0+'</span>'+I('down','pir2')+'</summary>'+
   (wk?'<table class="pwk">'+wk.map(r=>'<tr'+(r.today?' class="on"':'')+'><th>'+esc(dayName(r.wd))+'</th><td>'+(r.unk?'?':r.spans.length?r.spans.map(x=>tm(x[0])+(x[2]?'+':'–'+tm(x[1]))).join(', '):esc(W('closed')))+(r.note?' <small>'+esc(r.note)+'</small>':'')+'</td></tr>').join('')+'</table>':'<p class="pnote">'+esc(p.h)+'</p>')+
   '<p class="pnote sm">'+esc(W('hoursNote'))+(tz&&tz!==localTz()?' '+esc(W('tzNote',{tz:tz.replace(/_/g,' ')})):'')+'</p></details>')}
 if(p.p)rows.push('<a class="pir" href="tel:'+esc(String(p.p).replace(/[^\d+]/g,''))+'">'+I('phone')+'<span>'+esc(p.p)+'</span></a>');
 if(p.w)rows.push('<a class="pir" href="'+esc(p.w)+'" target="_blank" rel="noopener noreferrer">'+I('globe')+'<span>'+esc(host(p.w))+'</span></a>');
 const fe=features(p);if(fe.length)rows.push('<div class="pir">'+I('check')+'<span class="pfeat">'+fe.map(x=>'<i>'+esc(x)+'</i>').join('')+'</span></div>');
 if(rows.length)h+='<div class="pinfo">'+rows.join('')+'</div>';
 if(!d)h+='<div class="pload">'+spin+'</div>';
 else if(!d.fail){
  if(isFood(p)){const mu=p.m||d.menu||'',mp=photos.filter(x=>x.kind==='menu');
   h+='<section class="psec" id="pmenu"><h3>'+esc(W('menu'))+'</h3>'+(sub?'<p class="pnote">'+esc(W('cuisine'))+': '+esc(sub)+'</p>':'')+
    (mu?'<a class="pbtn" href="'+esc(mu)+'" target="_blank" rel="noopener noreferrer">'+I('menubook')+'<span>'+esc(W('menuSite'))+'</span></a>':'')+
    (mp.length?'<div class="pgrid">'+mp.map(thumb).join('')+'</div>':'')+(!mu&&!mp.length?'<p class="pnote">'+esc(W('menuNone'))+'</p>':'')+
    '<button class="pbtn" type="button" data-a="addmenu">'+I('camera')+'<span>'+esc(W('addPhoto'))+'</span></button></section>'}
  h+='<section class="psec" id="prate"><h3>'+esc(W('ratings'))+'</h3>';
  if(R&&R.n)h+='<div class="psum"><div class="pavg"><b>'+avgTxt(R.avg)+'</b>'+starsHtml(R.avg)+'<small>'+esc(R.n===1?W('oneRating'):W('nRatings',{n:R.n}))+'</small></div><div class="phist">'+
   [5,4,3,2,1].map(s=>'<div class="phr"><span>'+s+'</span><i><b style="width:'+Math.round((R.hist[s-1]||0)*100/Math.max(1,R.n))+'%"></b></i></div>').join('')+'</div></div>';
  else h+='<p class="pnote">'+esc(W('noRatings'))+'</p>';
  if(mine)h+='<div class="pmine"><div class="pmt">'+esc(W('yours'))+'</div>'+review(mine,1)+'</div>';
  else h+='<div class="pmine"><div class="pmt">'+esc(W('rate'))+'</div><div class="ptap" role="group" aria-label="'+esc(W('tapStars'))+'">'+[1,2,3,4,5].map(s=>'<button type="button" data-s="'+s+'" aria-label="'+s+' · '+esc(W('s'+s))+'">'+plI('starline')+'</button>').join('')+'</div></div>';
  const rv=(d.reviews||[]).filter(r=>!mine||r.id!==mine.id),nr=st.allRev?30:4;
  if(rv.length)h+='<div class="prevs">'+rv.slice(0,nr).map(r=>review(r)).join('')+(rv.length>nr?'<button class="lnk" type="button" data-a="allrev">'+esc(W('showAll',{n:rv.length}))+'</button>':'')+'</div>';
  h+='</section>';
  const pp=photos.filter(x=>x.kind!=='menu');
  h+='<section class="psec" id="pphotos"><h3>'+esc(W('photos'))+'</h3>'+(pp.length?'<div class="pgrid">'+pp.map(thumb).join('')+'</div>':'')+
   '<button class="pbtn" type="button" data-a="addphoto">'+I('camera')+'<span>'+esc(W('addPhoto'))+'</span></button></section>'}
 const osm=({n:'node',w:'way',r:'relation'})[p.id[0]];
 h+='<p class="posm">'+esc(W('osm'))+(osm?' · <a href="https://www.openstreetmap.org/'+osm+'/'+p.id.slice(1)+'" target="_blank" rel="noopener">'+esc(W('fix'))+'</a>':'')+'</p></div>';
 body(h,'half',keep);wireDetail(p,d,gal);const pb=$('#pbody');if(pb){hrow(pb.querySelector('.pgal:not(.none)'));hrow(pb.querySelector('.pacts'))}}
function review(r,own){const u=r.user||{};
 return'<div class="prev"><div class="prevh">'+av(u,'sm')+'<span class="prevn"><span class="prevt"><b>'+esc(uname(u))+'</b>'+vb(u)+'</span><span class="prevm">'+starsHtml(r.stars)+'<span>'+esc(shortWhen(r.created))+(r.updated&&r.created&&r.updated.slice(0,16)!==r.created.slice(0,16)?' · '+esc(W('edited')):'')+'</span></span></span>'+
  '<button class="ibtn" type="button" data-rm="'+esc(r.id)+'"'+(own?' data-own="1"':'')+' aria-label="'+esc(t('More'))+'">'+I('moreh')+'</button></div>'+(r.text?'<p>'+esc(r.text)+'</p>':'')+(r.hidden?'<p class="pnote">'+esc(W('onlyYou'))+'</p>':'')+'</div>'}
function thumb(x){return'<button class="pth" type="button" data-ph="'+esc(x.id)+'"><img src="'+esc(fileUrl(x,x.photo,'480x0'))+'" alt="" loading="lazy"></button>'}
function wireDetail(p,d,gal){const b=$('#pbody');if(!b)return;
 b.onclick=async e=>{const a=e.target.closest('[data-a]'),m=e.target.closest('[data-m]'),s=e.target.closest('.ptap [data-s]'),rm=e.target.closest('[data-rm]'),ph=e.target.closest('[data-ph]'),g=e.target.closest('.pgi');
  if(m)return goTo(p,m.dataset.m);
  if(s)return rateSheet(p,+s.dataset.s);
  if(rm)return reviewMenu(p,d,rm.dataset.rm,!!rm.dataset.own);
  if(ph){const x=((d&&d.photos)||[]).find(y=>y.id===ph.dataset.ph);if(x)photoView(x);return}
  if(g){const it=gal[+g.dataset.g];if(!it)return;if(it.ph){const x=((d&&d.photos)||[]).find(y=>y.id===it.ph);if(x)photoView(x)}else if(it.link)window.open(it.link,'_blank','noopener');return}
  if(!a)return;const k=a.dataset.a;
  if(k==='dir')return goTo(p);
  if(k==='call'){location.href='tel:'+String(p.p).replace(/[^\d+]/g,'');return}
  if(k==='site')return window.open(p.w,'_blank','noopener');
  if(k==='menu'){const x=$('#pmenu');if(x)x.scrollIntoView({behavior:'smooth',block:'start'});if(!isWide())setSnap('full');return}
  if(k==='jump'){const x=$('#prate');if(x)x.scrollIntoView({behavior:'smooth',block:'start'});if(!isWide())setSnap('full');return}
  if(k==='save'){const on=SV.toggle(p);a.classList.toggle('on',on);a.lastChild.textContent=on?W('saved'):W('save');return}
  if(k==='share')return share(p);
  if(k==='copy'){const v=[p.a,p.pc].filter(Boolean).join(', ');try{await navigator.clipboard.writeText(v);toast(W('addrCopied'))}catch(x){toast(v)}return}
  if(k==='rinfo')return toast(W('routeNote'),6000);
  if(k==='allrev'){st.allRev=1;return render(p,d,true)}
  if(k==='addphoto')return addPhoto(p);
  if(k==='addmenu')return addPhoto(p,'menu')};
 const det=$('.phrs',b);if(det)det.ontoggle=()=>{st.hrs=det.open?1:0}}

/* ---------- directions: on foot, by bike or by car, with the arrival time ---------- */
function goTo(p,mode,o){if(!p||typeof p.la!=='number')return;return Nav.open({name:title(p),lat:p.la,lon:p.lo},1,Object.assign({mode:mode||LS.get('p2m-nav-mode')||'foot'},o||{}))}

/* ---------- rate and review: tap 1 to 5 stars, then say more if you like ---------- */
function rateSheet(p,s0){const mine=st.det&&st.det.mine;let s=s0||(mine?mine.stars:0);
 const el=sheet('<h3>'+esc(title(p))+'</h3><div class="ptap big" role="radiogroup" aria-label="'+esc(W('tapStars'))+'">'+[1,2,3,4,5].map(i=>'<button type="button" role="radio" data-s="'+i+'" aria-label="'+i+' · '+esc(W('s'+i))+'">'+plI('starline')+'</button>').join('')+'</div>'+
  '<p class="pslbl" id="pslbl"></p><div class="box"><textarea id="prt" rows="3" maxlength="1500" placeholder="'+esc(W('reviewHint'))+'" aria-label="'+esc(W('reviewHint'))+'"></textarea>'+
  (Dict.ok()?'<button class="mic" type="button" title="'+t('Dictate')+'" aria-label="'+t('Dictate')+'">'+I('mic')+'</button>':'')+'</div>'+
  '<div class="btns"><button class="btn ghost" type="button" data-close>'+t('Cancel')+'</button><button class="btn" type="button" id="prpost">'+esc(W('post'))+'</button></div>'+
  (mine?'<button class="lnk red" type="button" id="prdel">'+esc(W('delRating'))+'</button>':''));
 el.classList.add('prsheet');const ta=$('#prt',el);if(mine)ta.value=mine.text||'';
 const fit2=()=>{ta.style.height='0px';ta.style.height=Math.max(84,Math.min(ta.scrollHeight+2,220))+'px'};ta.oninput=fit2;fit2();
 const draw=()=>{$$('.ptap button',el).forEach(b=>{const on=+b.dataset.s<=s;b.innerHTML=plI(on?'star':'starline');b.classList.toggle('on',on);b.setAttribute('aria-checked',String(+b.dataset.s===s))});
  $('#pslbl',el).textContent=s?W('s'+s):W('tapStars');$('#prpost',el).disabled=!s};
 $$('.ptap button',el).forEach(b=>b.onclick=()=>{s=+b.dataset.s;draw()});draw();
 const mic=$('.mic',el);if(mic)mic.onclick=()=>Dict.start(ta,mic);
 $('#prpost',el).onclick=e=>busy(e.currentTarget,async()=>{if(!s)return;const text=ta.value.trim().slice(0,1500);
  try{if(mine)await edit('place_reviews',mine.id,{stars:s,text});else await make('place_reviews',{place:p.id,name:title(p).slice(0,120),user:meId(),stars:s,text,lang:LANG});
   closeSheet();toast(W('thanks'));refresh()}
  catch(x){toast(me()&&me().verified===false&&(x.status===400||x.status===403)?W('verify'):x.message,4500)}});
 const del=$('#prdel',el);if(del)del.onclick=async()=>{closeSheet();if(!await confirmBox(W('delRatingQ'),'',t('Delete'),{danger:true}))return;try{await kill('place_reviews',mine.id);refresh()}catch(x){toast(x.message)}}}
function reviewMenu(p,d,id,own){const r=own?(d&&d.mine):((d&&d.reviews)||[]).find(x=>x.id===id);if(!r)return;const mod=me()&&(me().mod||me().reviewer);
 menu([own?{icon:'edit',label:W('editRating'),run:()=>rateSheet(p,r.stars)}:null,
  own||mod?{icon:'trash',label:own?W('delRating'):t('Delete'),red:true,run:async()=>{if(!await confirmBox(own?W('delRatingQ'):t('Delete')+'?','',t('Delete'),{danger:true}))return;try{await kill('place_reviews',r.id);refresh()}catch(x){toast(x.message)}}}:null,
  !own?{icon:'flag',label:t('Report'),run:()=>report('review',r.id)}:null])}
function report(kind,id){menu(REASONS().map(([k,l])=>({icon:'flag',label:l,run:async()=>{try{await req('/api/p2/places/report',{body:{[kind]:id,reason:k}});toast(W('reported'))}catch(x){toast(x.message)}}})),esc(t('Report')))}

/* ---------- photos: the place, food and drinks, or the menu ---------- */
function photoView(x){const own=x.user&&x.user.id===meId(),mod=me()&&(me().mod||me().reviewer);
 const el=sheet('<figure class="pview"><img src="'+esc(fileUrl(x,x.photo,'1080x0'))+'" alt=""><figcaption>'+esc(W('photoBy',{name:uname(x.user)}))+' · '+esc(shortWhen(x.created))+'</figcaption></figure>'+
  '<div class="btns">'+(own||mod?'<button class="btn ghost" type="button" id="pvdel">'+I('trash')+'<span>'+esc(W('delPhoto'))+'</span></button>':'')+(!own?'<button class="btn ghost" type="button" id="pvrep">'+I('flag')+'<span>'+esc(t('Report'))+'</span></button>':'')+'</div>',{wide:true});
 const dl=$('#pvdel',el);if(dl)dl.onclick=async()=>{closeSheet();if(!await confirmBox(W('delPhotoQ'),'',t('Delete'),{danger:true}))return;try{await kill('place_photos',x.id);refresh()}catch(y){toast(y.message)}};
 const rp=$('#pvrep',el);if(rp)rp.onclick=()=>{closeSheet();report('photo',x.id)}}
function addPhoto(p,kind){
 if(!kind)return menu([{icon:'pin',label:W('kplace'),run:()=>addPhoto(p,'place')},{icon:'image',label:W('kfood'),run:()=>addPhoto(p,'food')},isFood(p)?{icon:'menubook',label:W('kmenu'),run:()=>addPhoto(p,'menu')}:null],esc(W('photoWhat'))+'<small class="pnote">'+esc(W('photoRule'))+'</small>');
 const inp=document.createElement('input');inp.type='file';inp.accept='image/jpeg,image/png,image/webp,image/heic,image/*';
 inp.onchange=async()=>{const f=inp.files&&inp.files[0];if(!f)return;toast(t('Sending…'),60000);
  try{// a fresh JPEG: no location or camera data from the original file
   const blob=await shrink(f,1600);await Safe.check(blob,'image');
   const fd=new FormData();fd.append('place',p.id);fd.append('name',title(p).slice(0,120));fd.append('user',meId());fd.append('kind',kind);fd.append('photo',blob,'photo.jpg');
   await make('place_photos',fd);toast(W('photoAdded'));refresh()}
  catch(e){toast(e.message,4500)}};
 inp.click()}

/* ---------- share a place ---------- */
async function share(p){const url=location.origin+location.pathname+'#/map/'+p.id;
 try{if(navigator.share){await navigator.share({title:title(p),url});return}}catch(e){if(e&&e.name==='AbortError')return}
 try{await navigator.clipboard.writeText(url);toast(W('linkCopied'))}catch(e){toast(url,6000)}}

/* ---------- saved places: on this device, and end-to-end encrypted on the server for your other devices ---------- */
const SV={k:()=>'p2m-map-saved-'+meId(),id:'',
 all(){return LS.get(this.k())||[]},
 has(id){return this.all().some(x=>x.id===id)},
 set(L,ts){LS.set(this.k(),L.slice(0,300));LS.set(this.k()+'-t',ts||Date.now())},
 toggle(p){let L=this.all();const on=!L.some(x=>x.id===p.id);
  if(on)L.unshift({id:p.id,n:p.n||'',la:p.la,lo:p.lo,ty:p.ty||'',k:p.k||'',a:p.a||'',pc:p.pc||'',c:p.c||'',h:p.h||'',sp:p.sp||''});else L=L.filter(x=>x.id!==p.id);
  this.set(L);this.push();return on},
 push(){clearTimeout(this.pt);this.pt=setTimeout(()=>this.send().catch(()=>{}),1200)},
 async send(){if(!me())return;const k=await E2E.key();if(!k||!k.pub)return;
  const env=await E2E.seal(JSON.stringify({t:LS.get(this.k()+'-t')||Date.now(),list:this.all()}),k.pub);
  if(this.id)return edit('place_saved',this.id,{payload:env});
  try{const r=await make('place_saved',{user:meId(),payload:env});this.id=r.id}catch(e){await this.pull(1);if(this.id)await edit('place_saved',this.id,{payload:env})}},
 async pull(quiet){if(!me())return;try{const r=await list('place_saved',{filter:'user='+q(meId()),perPage:1}),rec=(r.items||[])[0];
  if(!rec){if(!quiet&&this.all().length)this.push();return}
  this.id=rec.id;const txt=await E2E.open(rec.payload);if(!txt)return;const j=JSON.parse(txt),mine=LS.get(this.k()+'-t')||0;
  if(j&&Array.isArray(j.list)&&(j.t||0)>mine){this.set(j.list,j.t);if(st.mode==='home'&&st.root)home()}else if(mine>(j.t||0)&&!quiet)this.push()}catch(e){}}};

return{open,leave,word:W,ask,show,goTo,locate,findP,title,stateOf,hoursLine,SV,st,hrow,
 // moderators: a reported review or photo from the Map, with a button to take it off
 repHtml(s){const m=String(s||'').match(/\[(review|photo):([a-z0-9]{15})(?:\/([^\]\s]{1,120}))?\]/);if(!m)return'';
  return(m[1]==='photo'&&m[3]?'<img class="repmedia" src="'+esc(fileUrl({collectionName:'place_photos',id:m[2]},m[3],'480x0'))+'" alt="" loading="lazy">':'')+
   '<div class="repact"><button class="btn sm danger" type="button" data-plrm="'+m[1]+':'+m[2]+'">'+I('trash','s')+esc(W('removeMap'))+'</button></div>'},
 repWire(box,done){box.querySelectorAll('[data-plrm]').forEach(b=>b.onclick=()=>busy(b,async()=>{const [k,id]=b.dataset.plrm.split(':');
  try{await kill(k==='review'?'place_reviews':'place_photos',id);toast(t('Done'));done&&done()}catch(e){toast(e.status===404?t('Done'):e.message)}}))},
 // Hey Thaleon: show one place on the map
 showOne(p,tz){if(!p)return;st.cache.set(p.id,p);if(tz)st.tz=tz;const h='#/map/'+p.id;if(location.hash===h){st.shown='';if(ROUTE&&ROUTE.view==='map')open($('#main'))}else nav(h)},
 // Hey Thaleon: show a list of answers on the map (already searched, so it isn't searched again)
 showList(r,text){st.res=r;st.text=text||'';st.cat='';st.tz=r.tz||'';(r.places||[]).forEach(p=>st.cache.set(p.id,p));const h='#/map/s/'+encodeURIComponent(st.text);
  if(location.hash===h){st.shown='';if(ROUTE&&ROUTE.view==='map')open($('#main'))}else nav(h)}};
})();
