/* ================= GIF search (KLIPY) + animated emoji stickers =================
   Searches go straight from this device to KLIPY (their rules), with the key a moderator saved in
   Admin. The GIF you pick is downloaded here, then sent like a photo: locked on this device
   (end-to-end encrypted), so our server and KLIPY never learn who got which GIF.
   Without a key the picker shows the animated emoji stickers only. */
const GIF={key:null,at:0,cust:null,
 async getKey(){if(this.key!==null&&Date.now()-this.at<10*60e3)return this.key;try{const r=await req('/api/p2/gif/key');this.key=r.key||''}catch(e){this.key=this.key||''}this.at=Date.now();return this.key},
 // a random id for this device so KLIPY can rank results (never your account)
 customer(){if(!this.cust){this.cust=LS.get('p2m-gifid');if(!this.cust){this.cust=(crypto.randomUUID?crypto.randomUUID():String(Math.random()).slice(2));LS.set('p2m-gifid',this.cust)}}return this.cust},
 region(){const p=(navigator.language||'').split('-')[1];return p&&/^[a-z]{2}$/i.test(p)?p.toLowerCase():({nl:'be',fr:'be',de:'de',ro:'ro'})[LANG]||'us'},
 url(path,o){return'https://api.klipy.com/api/v1/'+encodeURIComponent(this.key)+'/gifs/'+path+(o?'?'+new URLSearchParams(o):'')},
 // only KLIPY https files with a real size get through
 file(f){if(!f||typeof f.url!=='string')return null;let u;try{u=new URL(f.url)}catch(e){return null}if(u.protocol!=='https:'||!/(^|\.)klipy\.com$/.test(u.hostname))return null;
  const w=+f.width,h=+f.height;return w>0&&h>0?{url:f.url,w,h}:null},
 item(it){if(!it||it.type==='ad'||!it.file)return null;const F=it.file,pick=(s,fm)=>{for(const x of fm){const r=this.file(F[s]&&F[s][x]);if(r)return Object.assign(r,{fmt:x})}return null};
  const prev=pick('sm',['webp','gif'])||pick('xs',['webp','gif']),full=pick('md',['webp','gif'])||pick('hd',['webp','gif'])||prev;
  return prev&&full?{slug:String(it.slug||''),title:String(it.title||'').slice(0,120),prev,full}:null},
 async page(q,p){if(window.P2_FAKE_GIFS)return window.P2_FAKE_GIFS(q,p);
  const o={page:p,per_page:24,customer_id:this.customer(),locale:this.region(),content_filter:'medium',format_filter:'webp,gif'};if(q)o.q=q;
  const r=await fetch(this.url(q?'search':'trending',o),{credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Object.assign(new Error(r.status===429?t('Too many searches. Wait a minute and try again.'):t('GIF search isn’t working right now.')),{status:r.status});
  const j=await r.json();const d=(j&&j.data)||{};return{items:(d.data||[]).map(x=>this.item(x)).filter(Boolean),more:d.has_next===true}},
 shared(g,q){if(!g.slug||window.P2_FAKE_GIFS)return;try{fetch(this.url('share/'+encodeURIComponent(g.slug)),{method:'POST',keepalive:true,credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify({customer_id:this.customer(),q:q||''})}).catch(()=>{})}catch(e){}}};
// a GIF from the search (or a sticker): shown without the coloured bubble
const isGif=m=>/^(klipy-|gif[-_])/i.test((m&&(m.image||(m.f&&m.f.n)))||'');
const GIF_IDEAS=['lol','bruh','cat','dance','yes','no','facepalm','wow','thank you','sad','hello','good night'];

async function gifPick(){if(!CUR||CUR.kind==='o'||CUR.kind==='a')return;const key=await GIF.getKey();const tab=LS.get('p2m-giftab')||'gif';
 const s=sheet('<div class="gpk"><div class="gtop"><div class="seg sm" id="gtab"><button type="button" data-v="gif">'+t('GIFs')+'</button><button type="button" data-v="emo">'+t('Stickers')+'</button></div><button class="ibtn" type="button" data-close aria-label="'+t('Close')+'">'+I('x')+'</button></div><div id="gbody"></div></div>',{x:false});
 s.classList.add('gsheet');
 const body=$('#gbody');let mode='',q='',pg=1,more=false,busyL=false,gen=0;
 const sendBlob=async(b,blob,name,done)=>{if(s.classList.contains('sending'))return;s.classList.add('sending');busy(b,async()=>{try{closeSheet();await Conv.send('',{kind:'image',blob,name});done&&done()}catch(e){s.classList.remove('sending');toast(e.message)}})};
 const stickers=()=>{body.innerHTML='<div class="gifs">'+GIFS.map(g=>'<button type="button" data-g="'+g+'" aria-label="'+gifChar(g)+'"><img src="/gif/'+g+'.gif" alt="" loading="lazy" decoding="async"></button>').join('')+'</div><p class="hint gcred">'+t('Animated emoji: Google Noto, CC BY 4.0')+'</p>';
  body.querySelectorAll('[data-g]').forEach(b=>b.onclick=async()=>{try{const r=await fetch('/gif/'+b.dataset.g+'.gif');if(!r.ok)throw new Error(t('Something went wrong'));sendBlob(b,new Blob([await r.blob()],{type:'image/gif'}),'gif-'+b.dataset.g+'.gif',()=>stat('gif','GIF sent',1))}catch(e){toast(e.message)}})};
 const tile=g=>'<button type="button" class="gt" data-i="'+esc(g.slug)+'" title="'+esc(g.title)+'" aria-label="'+esc(g.title||t('GIF'))+'" style="aspect-ratio:'+g.prev.w+'/'+g.prev.h+';background:'+hue(g.slug||'x')+'"><img src="'+esc(g.prev.url)+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></button>';
 const items=new Map();
 const load=async(reset)=>{if(busyL&&!reset)return;const my=++gen;busyL=true;const grid=$('#gg');if(!grid)return;if(reset){pg=1;items.clear();grid.innerHTML='<div class="gload">'+'<i></i>'.repeat(8)+'</div>';grid.scrollTop=0}
  try{const r=await GIF.page(q,pg);if(my!==gen||!$('#gg'))return;if(reset)grid.innerHTML='';const ld=grid.querySelector('.gload');if(ld)ld.remove();
   for(const g of r.items){if(items.has(g.slug))continue;items.set(g.slug,g);grid.insertAdjacentHTML('beforeend',tile(g))}more=r.more;pg++;
   if(!items.size)grid.innerHTML='<div class="blank" style="padding:28px 8px">'+I('search')+'<b>'+t('No GIFs found')+'</b>'+t('Try another word.')+'</div>'}
  catch(e){if(my===gen&&$('#gg'))grid.innerHTML='<div class="blank" style="padding:28px 8px"><b>'+esc(e.message)+'</b></div>'}finally{if(my===gen)busyL=false}};
 const search=()=>{if(!key){body.innerHTML='<div class="blank" style="padding:28px 12px">'+I('search')+'<b>'+t('GIF search is coming soon')+'</b>'+(me().mod?t('Add a KLIPY key in Settings › Admin to turn it on.'):t('For now, pick an animated sticker.'))+'</div>';return}
  body.innerHTML='<label class="search gq">'+I('search')+'<input type="search" id="gq" placeholder="'+t('Search KLIPY')+'" autocomplete="off" spellcheck="false" enterkeyhint="search"></label>'+
   '<div class="gchips">'+GIF_IDEAS.map(w=>'<button type="button" class="chip" data-w="'+esc(w)+'">'+esc(w)+'</button>').join('')+'</div><div class="ggrid" id="gg"></div><p class="hint gcred">'+t('Powered by KLIPY')+'</p>';
  const inp=$('#gq'),grid=$('#gg');let tm=0;inp.value=q;
  inp.oninput=()=>{clearTimeout(tm);tm=setTimeout(()=>{q=inp.value.trim();body.querySelectorAll('[data-w]').forEach(c=>c.classList.toggle('on',c.dataset.w===q));load(true)},350)};
  body.querySelectorAll('[data-w]').forEach(c=>c.onclick=()=>{q=q===c.dataset.w?'':c.dataset.w;inp.value=q;body.querySelectorAll('[data-w]').forEach(x=>x.classList.toggle('on',x.dataset.w===q));load(true)});
  grid.onscroll=()=>{if(more&&!busyL&&grid.scrollTop+grid.clientHeight>grid.scrollHeight-300)load()};
  grid.onclick=e=>{const b=e.target.closest('[data-i]');if(!b)return;const g=items.get(b.dataset.i);if(!g)return;
   if(s.classList.contains('sending'))return;b.classList.add('busy');
   (async()=>{try{const r=await fetch(g.full.url,{credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw 0;const bl=await r.blob();if(bl.size>15*1024*1024)throw 0;
     const type=/^image\/(gif|webp)$/.test(bl.type)?bl.type:(g.full.fmt==='webp'?'image/webp':'image/gif');
     sendBlob(b,new Blob([bl],{type}),'klipy-'+(g.slug||'gif').replace(/[^a-z0-9-]/gi,'').slice(0,40)+'.'+(type==='image/webp'?'webp':'gif'),()=>{GIF.shared(g,q);stat('gif-search','GIF sent',1)})}
    catch(x){b.classList.remove('busy');toast(t('Couldn’t load that GIF. Try another one.'))}})()};
  load(true);if(matchMedia('(pointer:fine)').matches)setTimeout(()=>inp.focus(),60)};
 const show=v=>{mode=v;LS.set('p2m-giftab',v);$$('#gtab button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));if(v==='emo')stickers();else search()};
 $$('#gtab button').forEach(b=>b.onclick=()=>{if(b.dataset.v!==mode)show(b.dataset.v)});show(tab==='emo'?'emo':'gif')}

/* Admin: the KLIPY key */
async function adminGifKey(box){if(!box)return;const k=await GIF.getKey();
 box.innerHTML='<div class="group"><div class="gt">'+t('GIF search')+'</div><div class="item">'+I('search')+'<span class="t"><b>'+t('KLIPY key')+'</b><small>'+t('GIF search uses KLIPY (free, no ads). Make an account at partner.klipy.com, create an app, and paste its API key here.')+'</small></span></div>'+
  '<div style="padding:0 16px 16px;display:flex;gap:8px"><input class="in" id="gkey" autocomplete="off" spellcheck="false" placeholder="'+t('Paste the key')+'" value="'+esc(k)+'" style="flex:1;min-width:0"><button class="btn" type="button" id="gks">'+t('Save')+'</button></div></div>';
 $('#gks').onclick=()=>busy($('#gks'),async()=>{try{const r=await req('/api/p2/gif/key',{body:{key:$('#gkey').value.trim()}});GIF.key=r.key||'';GIF.at=Date.now();toast(GIF.key?t('GIF search is on'):t('GIF search is off'))}catch(e){toast(e.message)}})}
