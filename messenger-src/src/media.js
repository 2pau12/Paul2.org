/* ================= end-to-end encrypted photos, videos, GIFs and stories =================
   Each file gets its own random key. The file is locked in the browser (AES-GCM) and only the
   locked bytes are uploaded. The key travels inside the (already end-to-end encrypted) message
   text, so only the people in the chat can open the file, on every linked device too.
   The server can't look at the pictures any more, so the nudity check runs on the phone:
   the sender's device refuses to send, the receiver's device blurs anything it flags.
   Files sent before this (image / video fields) still open the old way. */
const MIME_OK=/^(image\/(jpeg|png|webp|gif)|video\/(mp4|quicktime|webm|x-m4v|3gpp))$/;
const isPic=m=>!!(m&&(m.image||(m.f&&m.f.t==='image')));
const isVid=m=>!!(m&&(m.video||(m.f&&m.f.t==='video')));
const fkey=(rec,field)=>rec.id+'/'+field+'/'+(rec[field]||'');
const Media={_ok:null,_caps:{},_c:new Map(),_v:new Map(),
 // does the server take locked files yet? (needs the server update; until then the old way is used)
 async ok(){if(this._ok!==null)return this._ok;try{const r=await req('/api/p2/caps',{retry:1});this._caps=r||{};this._ok=!!(r&&r.emedia)}catch(e){if(e.status===0)return false;this._ok=false}return this._ok},
 async caps(k){await this.ok();return!!this._caps[k]},
 // a tiny blurry preview that rides along inside the encrypted text (shown while the real file loads)
 async info(blob,kind){const o={};try{let el,w,h;const url=URL.createObjectURL(blob);try{
   if(kind==='video'){el=document.createElement('video');el.muted=true;el.playsInline=true;el.preload='auto';el.src=url;
    await new Promise((ok,no)=>{el.onloadeddata=ok;el.onerror=no;setTimeout(ok,4000)});w=el.videoWidth;h=el.videoHeight;o.d=Math.round(el.duration||0)}
   else{el=new Image();el.src=url;await el.decode();w=el.naturalWidth;h=el.naturalHeight}
   if(w&&h){o.w=w;o.h=h;const k=40/Math.max(w,h),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));
    const x=c.getContext('2d');x.drawImage(el,0,0,c.width,c.height);o.th=c.toDataURL('image/jpeg',.55).split(',')[1]||''}}finally{URL.revokeObjectURL(url)}}catch(e){}return o},
 async seal(blob,kind,name){const C=crypto.subtle,raw=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12));
  const K=await C.importKey('raw',raw,'AES-GCM',false,['encrypt']);const ct=await C.encrypt({name:'AES-GCM',iv},K,await blob.arrayBuffer());
  const meta=Object.assign({t:kind,k:b64(raw),i:b64(iv),m:MIME_OK.test(blob.type)?blob.type:(kind==='video'?'video/mp4':'image/jpeg'),n:String(name||'').slice(0,40)},await this.info(blob,kind));
  return{blob:new Blob([ct],{type:'application/octet-stream'}),meta}},
 // keep the picture we just sent, so it doesn't have to be downloaded again
 prime(rec,field,blob){this._c.set(fkey(rec,field),Promise.resolve(URL.createObjectURL(blob)));this._v.set(fkey(rec,field),Promise.resolve(false))},
 // download + unlock -> a local blob: URL
 url(rec,field,meta){const key=fkey(rec,field);if(this._c.has(key))return this._c.get(key);
  const p=(async()=>{const r=await fetch(fileUrl(rec,rec[field],'',await fileToken()));if(!r.ok)throw new Error(t('Can’t reach the server. Check your connection.'));
   const K=await crypto.subtle.importKey('raw',unb64(meta.k),'AES-GCM',false,['decrypt']);const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(meta.i)},K,await r.arrayBuffer());
   return URL.createObjectURL(new Blob([pt],{type:MIME_OK.test(meta.m||'')?meta.m:'application/octet-stream'}))})();
  this._c.set(key,p);p.catch(()=>this._c.delete(key));return p},
 // the on-device check for a received file (cached); true = blur it
 flagged(rec,field,meta,url){const key=fkey(rec,field);if(this._v.has(key))return this._v.get(key);
  const p=(meta.t==='video'?Safe.video(url):Safe.image(url)).then(r=>r.bad).catch(()=>'?');this._v.set(key,p);return p},
 thumb:meta=>meta&&meta.th?'data:image/jpeg;base64,'+meta.th:'',
 ratio:meta=>meta&&meta.w&&meta.h?'aspect-ratio:'+meta.w+'/'+meta.h+';':'',
 // html for a locked file inside a chat bubble or story
 html(meta,cls){const th=this.thumb(meta);cls=cls||'pic';
  if(meta.t==='video')return'<div class="'+cls+' evid" data-e="v" style="'+this.ratio(meta)+'">'+(th?'<img class="eth" src="'+th+'" alt="">':'')+'<button class="eplay" type="button" aria-label="'+t('Play')+'">'+I('play')+'</button>'+(meta.d?'<span class="edur">'+Math.floor(meta.d/60)+':'+String(meta.d%60).padStart(2,'0')+'</span>':'')+'</div>';
  return'<div class="'+cls+' eimg" data-e="i" style="'+this.ratio(meta)+'">'+(th?'<img class="eth" src="'+th+'" alt="">':'')+'<span class="espin"></span></div>'},
 // fill every locked file under root: m(el) gives the record + meta for an element
 fill(root,find,opts){opts=opts||{};root.querySelectorAll('[data-e]:not([data-ew])').forEach(box=>{box.dataset.ew=1;const x=find(box);if(!x)return;const {rec,meta,mine}=x,field=x.field||'enc';
  const blur=async(url)=>{if(mine)return false;const f=await this.flagged(rec,field,meta,url);return f};
  const veil=(onShow)=>{const v=document.createElement('div');v.className='eveil';v.innerHTML='<span>'+I('eyeoff')+'<b>'+t('This may contain nudity')+'</b></span><button class="btn sm" type="button">'+t('Show anyway')+'</button>';
   v.querySelector('button').onclick=e=>{e.stopPropagation();v.remove();box.classList.remove('nsfw');if(onShow)onShow()};box.classList.add('nsfw');box.appendChild(v)};
  const fail=()=>{box.classList.add('efail');const s=box.querySelector('.espin');if(s)s.remove();if(!box.querySelector('.eerr')){const b=document.createElement('button');b.type='button';b.className='eerr';b.innerHTML=I('refresh')+'<span>'+t('Try again')+'</span>';
   b.onclick=e=>{e.stopPropagation();b.remove();box.classList.remove('efail');delete box.dataset.ew;box.insertAdjacentHTML('beforeend','<span class="espin"></span>');this.fill(root,find,opts)};box.appendChild(b)}};
  if(meta.t==='video'){const go=async()=>{const b=box.querySelector('.eplay');if(!b||b.disabled)return;b.disabled=true;b.classList.add('busy');
    try{const url=await this.url(rec,field,meta);const bad=await blur(url);const v=document.createElement('video');v.className='evv';v.src=url;v.controls=!opts.bare;v.playsInline=true;if(opts.video)opts.video(v);
     const start=()=>{box.querySelectorAll('.eth,.eplay,.edur').forEach(n=>n.remove());box.appendChild(v);v.play().catch(()=>{v.muted=true;v.play().catch(()=>{})})};
     if(bad===true||bad==='?'){b.remove();veil(start)}else start()}catch(e){b.disabled=false;b.classList.remove('busy');toast(e.message||t('Something went wrong'))}};
   box.querySelector('.eplay').onclick=e=>{e.stopPropagation();go()};if(opts.autoplay)go();return}
  (async()=>{try{const url=await this.url(rec,field,meta);const bad=await blur(url);const img=new Image();img.className='ereal';img.alt=t('Photo');img.src=url;await img.decode().catch(()=>{});
    const s=box.querySelector('.espin');if(s)s.remove();box.appendChild(img);box.classList.add('ready');if(opts.loaded)opts.loaded(img);
    if(bad===true||bad==='?')veil();else box.onclick=()=>{if(!box.classList.contains('nsfw'))lightbox(url)}}catch(e){fail()}})()})}};

/* ---------- on-device picture check (NSFW MobileNetV2, runs in the browser, nothing is uploaded) ---------- */
const Safe={_m:null,
 load(){if(window.P2_FAKE_SAFE)return Promise.resolve(null);if(this._m)return this._m;
  this._m=(async()=>{if(!window.tf)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/tf.min.js?v=1';s.onload=ok;s.onerror=()=>no(new Error(t('Can’t reach the server. Check your connection.')));document.head.appendChild(s)});
   try{tf.enableProdMode()}catch(e){}try{await tf.ready()}catch(e){}return tf.loadLayersModel('vendor/nsfw/model.json?v=1')})();
  this._m.catch(()=>{this._m=null});return this._m},
 async score(el){if(window.P2_FAKE_SAFE)return window.P2_FAKE_SAFE(el);const m=await this.load();
  const out=tf.tidy(()=>{const x=tf.browser.fromPixels(el).toFloat().div(255);return m.predict(tf.image.resizeBilinear(x,[224,224],true).reshape([1,224,224,3]))});
  const v=await out.data();out.dispose();return{drawing:v[0],hentai:v[1],neutral:v[2],porn:v[3],sexy:v[4]}},
 // only clear nudity is stopped (swimwear and normal photos pass)
 bad:s=>s.porn>=0.6||s.hentai>=0.75||s.porn+s.hentai>=0.8,
 async image(src){const img=new Image();img.src=src;await img.decode();const c=document.createElement('canvas'),k=Math.min(1,448/Math.max(img.naturalWidth,img.naturalHeight));
  c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  const s=await this.score(c);return{bad:this.bad(s),s}},
 // a few frames spread over the video
 async video(src){const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=src;
  await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=()=>no(new Error('video'));setTimeout(ok,8000)});const d=isFinite(v.duration)?v.duration:0,c=document.createElement('canvas');let bad=false,s=null;
  for(const f of d>1?[.05,.3,.55,.8]:[0]){if(d>1){v.currentTime=d*f;await new Promise(r=>{v.onseeked=r;setTimeout(r,3000)})}if(!v.videoWidth)continue;const k=Math.min(1,448/Math.max(v.videoWidth,v.videoHeight));
   c.width=Math.round(v.videoWidth*k);c.height=Math.round(v.videoHeight*k);c.getContext('2d').drawImage(v,0,0,c.width,c.height);s=await this.score(c);if(this.bad(s)){bad=true;break}}
  return{bad,s,d}},
 // before sending: throws a friendly error when the file can't be sent
 async check(blob,kind){const url=URL.createObjectURL(blob);try{let r;try{r=kind==='video'?await this.video(url):await this.image(url)}catch(e){throw new Error(t('Couldn’t check this file on your device. Try again.'))}
  if(r.bad)throw new Error(t('This can’t be sent: it looks like it contains nudity.'));if(kind==='video'&&r.d>31)throw new Error(t('Videos can be up to 30 seconds.'));return r}finally{URL.revokeObjectURL(url)}}};

/* ---------- stories: the caption + file key are sealed for your friends ---------- */
const SealS={
 async pubs(){const fr=await Friends.list();const p={};for(const u of fr)if(u.pubkey)p[u.id]=u.pubkey;const k=await E2E.key();p[meId()]=k.pub;return p},
 async open(s){if(s.plain!==undefined)return s;s.plain=null;s.f=null;if(!s.sealed){s.plain=s.text||'';return s}
  const p=await E2E.openG(s.sealed);if(p==null)return s;try{const o=JSON.parse(p);s.plain=o.t||'';s.f=o.f||null;if(o.bg)s.bg=o.bg}catch(e){}return s}};

/* ---------- groups: name + picture locked with a group secret G ----------
   meta  = "gm1.iv.ct"  (AES-GCM with G over {n: name, i: picture key})
   gkeys = { userId: "wrapperPub.memberPub.iv.wrappedG.fp" }  (G wrapped for each member's device key)
   gfp   = fingerprint of G. Invite links carry G after the token (#/join/<token>/<G>), never sent to the server.
   Any member fills in G for people who are missing it; an admin's app locks old readable groups. */
const Grp={_g:new Map(),_h:new Set(),_up:new Set(),
 b64u:a=>b64(a).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),
 unb64u:s=>unb64(String(s).replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-String(s).length%4)%4)),
 async fp(raw){return b64(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)).slice(0,8))},
 aes:(raw,use)=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,[use]),
 async lock(raw,o){const iv=crypto.getRandomValues(new Uint8Array(12));return'gm1.'+b64(iv)+'.'+b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},await this.aes(raw,'encrypt'),new TextEncoder().encode(JSON.stringify(o))))},
 async unlock(raw,meta){const p=String(meta||'').split('.');if(p[0]!=='gm1'||p.length!==3)return null;
  try{return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(p[1])},await this.aes(raw,'decrypt'),unb64(p[2]))))}catch(e){return null}},
 async wrap(raw,tpub){const k=await E2E.key(),wi=crypto.getRandomValues(new Uint8Array(12));
  return[k.pub,tpub,b64(wi),b64(await crypto.subtle.encrypt({name:'AES-GCM',iv:wi},await E2E.shared(tpub),raw)),await this.fp(raw)].join('.')},
 async unwrap(entry){const p=String(entry||'').split('.');if(p.length!==5)return null;let priv=null;try{const k=await E2E.key();priv=p[1]===k.pub?k.priv:((await E2E.olds()).get(p[1])||null)}catch(e){}if(!priv)return null;
  try{return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(p[2])},await E2E.sharedWith(priv,p[1],p[0]),unb64(p[3])))}catch(e){return null}},
 // G of a group: from my wrapped copy, or from an invite link I opened
 async key(g){let raw=this._g.get(g.id)||null;if(raw&&g.gfp&&await this.fp(raw)!==g.gfp)raw=null;
  if(!raw){const e=(g.gkeys||{})[meId()];if(e)raw=await this.unwrap(e)}
  if(!raw){const lk=(LS.get('p2m-gk')||{})[g.id];if(lk)try{raw=this.unb64u(lk)}catch(e){}}
  if(raw&&g.gfp&&await this.fp(raw)!==g.gfp)raw=null;
  if(raw){this._g.set(g.id,raw);this.idb(g.id,raw)}return raw},
 // keep G where the notification worker can find it, so alerts show the group's name
 idb(gid,raw){try{const o=indexedDB.open('p2m',1);o.onupgradeneeded=()=>o.result.createObjectStore('gk');o.onsuccess=()=>{try{o.result.transaction('gk','readwrite').objectStore('gk').put(b64(raw),gid)}catch(e){}}}catch(e){}},
 linkKey(gid,G){const m=LS.get('p2m-gk')||{};m[gid]=G;LS.set('p2m-gk',m)},
 // fill in g.name / g._src from the locked meta (old readable groups pass through)
 async open(g){if(!g)return g;if(!g.meta){if(!this._up.has(g.id))this.upgrade(g);return g}
  const raw=await this.key(g);const o=raw?await this.unlock(raw,g.meta):null;
  g._enc=1;g._locked=!o;g.name=o&&o.n?String(o.n).slice(0,40):t('Group');g.ef=o&&o.i&&g.enc?o.i:null;g._src='';
  if(g.ef){try{g._src=await Media.url(g,'enc',g.ef)}catch(e){}}
  if(raw)this.heal(g,raw);return g},
 openAll(gs){return Promise.all(gs.map(g=>this.open(g)))},
 async entries(raw,ids,keep){const out=Object.assign({},keep||{}),fp=await this.fp(raw);
  for(const id of ids){const u=await user(id);if(!u||!u.pubkey)continue;const e=String(out[id]||'').split('.');if(e.length===5&&e[1]===u.pubkey&&e[4]===fp)continue;try{out[id]=await this.wrap(raw,u.pubkey)}catch(e){}}return out},
 // someone in the group can't open it yet (joined by an old link, new phone): wrap G for them
 async heal(g,raw){if(this._h.has(g.id))return;this._h.add(g.id);setTimeout(()=>this._h.delete(g.id),20000);
  try{if(g.gfp!==await this.fp(raw))return;const before=JSON.stringify(g.gkeys||{});const keys=await this.entries(raw,g.members||[],g.gkeys||{});
   if(JSON.stringify(keys)===before)return;const r=await edit('groups',g.id,{gkeys:keys});g.gkeys=r.gkeys}catch(e){}},
 async seal(raw,name,pic){const fd=new FormData();let i=null;
  if(pic){const s=await Media.seal(pic,'image','group');i=Object.assign({},s.meta);delete i.th;fd.append('enc',s.blob,'file.bin')}
  fd.append('meta',await this.lock(raw,{n:name,i}));fd.append('gfp',await this.fp(raw));fd.append('name','');return{fd,i}},
 async create(name,members,img){const raw=crypto.getRandomValues(new Uint8Array(32));if(img)await Safe.check(img,'image');
  const {fd}=await this.seal(raw,name,img);const ids=[meId(),...members];ids.forEach(m=>fd.append('members',m));fd.append('admins',meId());
  fd.append('gkeys',JSON.stringify(await this.entries(raw,ids)));const r=await make('groups',fd);this._g.set(r.id,raw);return this.open(r)},
 // rename / new picture / add people on a locked group
 async patch(g,b){const raw=await this.key(g);if(!raw)throw new Error(t('Something went wrong.'));let body=b;
  if(b.name!==undefined||b.pic){const pic=b.pic||null;if(pic)await Safe.check(pic,'image');
   const o=await this.unlock(raw,g.meta)||{};const n=b.name!==undefined?b.name:(o.n||g.name);
   if(pic){const s=await this.seal(raw,n,pic);body=s.fd}else{body={meta:await this.lock(raw,{n,i:o.i||null})}}}
  else if(b.members){const keys=await this.entries(raw,b.members.filter(x=>!(g.members||[]).includes(x)),g.gkeys||{});body=Object.assign({},b,{gkeys:keys})}
  const r=await edit('groups',g.id,body);return this.open(r)},
 // an admin's app locks a group that still has a readable name / picture
 async upgrade(g){this._up.add(g.id);if(!(g.admins||[]).includes(meId())||!await Media.caps('egroups'))return;
  try{const raw=crypto.getRandomValues(new Uint8Array(32));let pic=null;
   if(g.image){const r=await fetch(fileUrl(g,g.image));if(!r.ok)return;pic=await r.blob()}
   const {fd}=await this.seal(raw,g.name,pic);fd.append('gkeys',JSON.stringify(await this.entries(raw,g.members||[])));
   const r=await edit('groups',g.id,fd);this._g.set(g.id,raw);await this.open(r);Object.assign(g,r);if(S.groups.has(g.id))S.groups.set(g.id,g);fillChats()}catch(e){}}};
