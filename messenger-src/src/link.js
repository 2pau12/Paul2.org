/* ================= linking a new device (QR code) ================= */
// Chats are end-to-end encrypted with a key that lives on your device. A new phone or computer gets that
// key from a device you already use: the new one shows a QR code holding a one-time public key, the old
// one scans it and sends the chat key sealed for that one-time key. The server only passes it along.
const Link={
 kn:()=>'paul2-e2e-'+meId(),
 needed(){const st=LS.get(this.kn());return !!(me()&&me().pubkey&&!LS.get('p2m-fresh-'+meId())&&(!st||!st.priv||st.pub!==me().pubkey))},
 // keep every key this device had, so messages sent to an older key still open
 keep(nw){const cur=LS.get(this.kn())||{},seen=new Set([nw.pub]),old=[];for(const o of [...(nw.old||[]),cur,...(cur.old||[])])if(o&&o.priv&&o.pub&&!seen.has(o.pub)){seen.add(o.pub);old.push({priv:o.priv,pub:o.pub})}
  LS.set(this.kn(),{priv:nw.priv,pub:nw.pub,old:old.slice(0,8)})},
 lib(){if(window.qrcode&&window.jsQR)return Promise.resolve();return new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/qr.js?v=1';s.onload=ok;s.onerror=()=>no(new Error(t('Can’t reach the server. Check your connection.')));document.head.appendChild(s)})},
 async hash(epub){const h=new Uint8Array(await crypto.subtle.digest('SHA-256',unb64(epub)));const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let o='';for(let i=0;i<6;i++)o+=A[h[i]&31];return o},
 fmt:c=>c.slice(0,4)+'-'+c.slice(4,8)+'-'+c.slice(8),
 async aes(priv,pub){const p=await crypto.subtle.importKey('raw',unb64(pub),{name:'ECDH',namedCurve:'P-256'},false,[]);return crypto.subtle.deriveKey({name:'ECDH',public:p},priv,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])},
 // ---- on the NEW device
 async screen(){if($('#linkov'))return;const ov=document.createElement('div');ov.id='linkov';ov.className='linkov';document.body.appendChild(ov);
  ov.innerHTML='<div class="lcard"><div class="logo">'+logo()+'</div><h2>'+t('Link this device')+'</h2><p>'+t('Your chats are end-to-end encrypted, and the key is on your other phone or computer. Link this device to read your messages here.')+'</p>'+
   '<div class="qrbox" id="qrbox"><div class="spin"></div></div><div class="lcode" id="lcode"></div>'+
   '<ol class="lsteps"><li>'+t('Open Paul2 on a device you already use.')+'</li><li>'+t('Go to Settings, then Linked devices, then Link a device.')+'</li><li>'+t('Scan this code, or type the code under it.')+'</li></ol>'+
   '<div class="lwait" id="lwait">'+t('Waiting for your other device…')+'</div>'+
   '<div class="btns"><button class="btn ghost" type="button" id="lfresh">'+t('I don’t have my other device')+'</button><button class="btn ghost" type="button" id="lout">'+t('Log out')+'</button></div></div>';
  $('#lout').onclick=()=>{this.stop();ov.remove();Push.disable().catch(()=>{});setAuth(null)};
  $('#lfresh').onclick=async()=>{if(!await confirmBox(t('Start without your old messages?'),t('This device gets a new key. Old messages stay unreadable here, and your other devices need to be linked again to read new ones.'),t('Start fresh'),{danger:1}))return;
   this.stop();LS.set('p2m-fresh-'+meId(),1);E2E._k=null;await E2E.key().catch(()=>{});ov.remove();location.reload()};
  this.run()},
 async run(){this.stop();const kp=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveKey']);const epub=b64(await crypto.subtle.exportKey('raw',kp.publicKey));
  let id;try{id=(await req('/api/p2/link/new',{body:{epub}})).id}catch(e){$('#lwait').textContent=e.message;return}
  const code=id+await this.hash(epub);$('#lcode').textContent=this.fmt(code);
  try{await this.lib();const q=qrcode(0,'M');q.addData('p2link:'+id+'.'+epub);q.make();$('#qrbox').innerHTML=q.createSvgTag({cellSize:5,margin:2,scalable:true})}catch(e){$('#qrbox').textContent=''}
  const start=Date.now();
  this.timer=setInterval(async()=>{if(!$('#linkov'))return this.stop();
   if(Date.now()-start>570000){return this.run()} // codes last 10 minutes: make a new one
   let r;try{r=await req('/api/p2/link/'+id)}catch(e){return}
   if(!r.done)return;this.stop();
   try{const k=await this.aes(kp.privateKey,r.opub);const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(r.iv)},k,unb64(r.ct));const st=JSON.parse(new TextDecoder().decode(pt));
    if(!st||!st.priv||st.pub!==me().pubkey)throw new Error('mismatch');
    this.keep(st);E2E._k=null;E2E._o=null;$('#lwait').textContent=t('Linked! Loading your chats…');setTimeout(()=>location.reload(),700)}
   catch(e){$('#lwait').textContent=t('That didn’t work. Try again.');setTimeout(()=>this.run(),1500)}},2000)},
 stop(){clearInterval(this.timer);this.timer=0},
 // ---- on the device that already has the key
 async scan(){const st=LS.get(this.kn());if(!st||!st.priv){toast(t('This device doesn’t have your chat key either.'));return}
  const s=sheet('<h3>'+t('Link a device')+'</h3><p class="hint" style="margin-top:0">'+t('Point your camera at the QR code on the new device, or type the code under it.')+'</p>'+
   '<div class="scanbox"><video id="scv" playsinline muted></video><div class="scframe"></div><div class="scmsg" id="scmsg"></div></div>'+
   '<label class="field" style="margin-top:12px"><span>'+t('Code')+'</span><input class="in" id="lcin" maxlength="14" placeholder="XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" spellcheck="false" style="font-family:ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase"></label>'+
   '<div class="err" id="lerr"></div><div class="btns"><button class="btn" type="button" id="lgo">'+t('Link')+'</button></div>');
  let stream=null,done=false,raf=0;const end=()=>{done=true;cancelAnimationFrame(raf);if(stream)stream.getTracks().forEach(x=>x.stop())};
  const obs=new MutationObserver(()=>{if(!document.body.contains(s)){end();obs.disconnect()}});obs.observe(document.body,{childList:true,subtree:true});
  const finish=async(id,epub)=>{if(done)return;end();$('#lerr').textContent='';try{await this.send(id,epub,st);closeSheet();toast(t('Device linked. Your chats are now on it too.'))}catch(e){done=false;$('#lerr').textContent=e.message}};
  $('#lgo').onclick=()=>busy($('#lgo'),async()=>{const c=$('#lcin').value.toUpperCase().replace(/[^A-Z0-9]/g,'');if(c.length!==12){$('#lerr').textContent=t('The code has 12 letters and numbers.');return}
   try{const r=await req('/api/p2/link/'+c.slice(0,6));if(await this.hash(r.epub)!==c.slice(6))throw new Error(t('That code doesn’t match. Check it and try again.'));await finish(c.slice(0,6),r.epub)}catch(e){$('#lerr').textContent=e.message}});
  try{await this.lib();stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});const v=$('#scv');if(!v){end();return}v.setAttribute('playsinline','');v.setAttribute('autoplay','');v.muted=true;v.srcObject=stream;try{await v.play()}catch(e){}
   let last=0;
   const cv=document.createElement('canvas'),cx=cv.getContext('2d',{willReadFrequently:true});
   const tick=()=>{if(done)return;const now=performance.now();if(v.videoWidth&&now-last>180){last=now;
     // the middle of the picture, where the frame is, at a size the phone can check quickly
     const sz=Math.min(v.videoWidth,v.videoHeight),sx=(v.videoWidth-sz)/2,sy=(v.videoHeight-sz)/2,w=Math.min(720,sz),h=w;cv.width=w;cv.height=h;cx.drawImage(v,sx,sy,sz,sz,0,0,w,h);
     const r=jsQR(cx.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'attemptBoth'});const m=r&&/^p2link:([A-Z0-9]{6})\.([A-Za-z0-9+/=]{80,100})$/.exec(r.data);
     if(m){$('#scmsg').textContent=t('Linking…');req('/api/p2/link/'+m[1]).then(x=>{if(x.epub!==m[2])throw new Error(t('That code doesn’t match. Check it and try again.'));return finish(m[1],m[2])}).catch(e=>{$('#lerr').textContent=e.message});return}}
    raf=requestAnimationFrame(tick)};tick()}
  catch(e){const m=$('#scmsg');if(m)m.textContent=t('No camera? Type the code instead.')}},
 async send(id,epub,st){const kp=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveKey']);const opub=b64(await crypto.subtle.exportKey('raw',kp.publicKey));
  const iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},await this.aes(kp.privateKey,epub),new TextEncoder().encode(JSON.stringify({priv:st.priv,pub:st.pub,old:(st.old||[]).slice(0,8)})));
  await req('/api/p2/link/'+id+'/fill',{body:{opub,iv:b64(iv),ct:b64(ct)}})}};

function sDevices(w){w.innerHTML='<div class="group" style="padding:16px"><p style="margin:0 0 12px">'+t('Use Paul2 on your phone and your computer at the same time. Your messages, sent and received, show up on every linked device, still end-to-end encrypted.')+'</p>'+
 '<button class="btn wide" type="button" id="lnk">'+I('screen','s')+t('Link a device')+'</button><p class="hint" style="margin:12px 0 0">'+t('On the new device, log in to Paul2. It shows a QR code: scan it here.')+'</p></div>';$('#lnk').onclick=()=>Link.scan()}
