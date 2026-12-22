/* ================= linking a new device (QR code) ================= */
// Chats are end-to-end encrypted with a key that lives on your device. A new phone or computer gets that
// key from a device you already use: the new one shows a QR code holding a one-time public key, the old
// one scans it and sends the chat key sealed for that one-time key. The server only passes it along.
const Link={
 kn:()=>'paul2-e2e-'+meId(),
 needed(){const st=LS.get(this.kn());return !!(me()&&me().pubkey&&!LS.get('p2m-fresh-'+meId())&&(!st||!st.priv||st.pub!==me().pubkey))},
 // keep every key this device had, so messages sent to an older key still open
 keep(nw){const cur=LS.get(this.kn())||{},seen=new Set([nw.pub]),old=[];for(const o of [...(nw.old||[]),cur,...(cur.old||[])])if(o&&o.priv&&o.pub&&!seen.has(o.pub)){seen.add(o.pub);old.push({priv:o.priv,pub:o.pub})}
  LS.set(this.kn(),{priv:nw.priv,pub:nw.pub,old:old.slice(0,16)})},
 lib(){if(window.qrcode&&window.jsQR)return Promise.resolve();return new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/qr.js?v=1';s.onload=ok;s.onerror=()=>no(new Error(t('Can’t reach the server. Check your connection.')));document.head.appendChild(s)})},
 async hash(epub){const h=new Uint8Array(await crypto.subtle.digest('SHA-256',unb64(epub)));const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let o='';for(let i=0;i<6;i++)o+=A[h[i]&31];return o},
 fmt:c=>c.slice(0,4)+'-'+c.slice(4,8)+'-'+c.slice(8),
 async aes(priv,pub){const p=await crypto.subtle.importKey('raw',unb64(pub),{name:'ECDH',namedCurve:'P-256'},false,[]);return crypto.subtle.deriveKey({name:'ECDH',public:p},priv,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])},
 // ---- on the NEW device
 // Three ways in: the PIN backup (if there is one), a device you already use (QR or code), or a fresh key.
 async screen(){if($('#linkov'))return;const ov=document.createElement('div');ov.id='linkov';ov.className='linkov';document.body.appendChild(ov);
  ov.innerHTML='<div class="lcard"><div class="logo">'+logo()+'</div><div class="spin" style="margin:20px auto"></div></div>';
  const info=await Backup.info(),bk=!!(info&&info.has),st=LS.get(this.kn())||{};
  // had: this device had the account's key before (the account got a new key elsewhere); part: it has older keys from a backup
  const had=!!st.priv,part=!st.priv&&!!(st.old||[]).length;
  const qr='<div class="qrbox" id="qrbox"><div class="spin"></div></div><div class="lcode" id="lcode"></div>'+
   '<ol class="lsteps"><li>'+t('Open Nefima on a device you already use.')+'</li><li>'+t('Go to Settings, then Linked devices, then Link a device.')+'</li><li>'+t('Scan this code, or type the code under it.')+'</li></ol>'+
   '<div class="lwait" id="lwait">'+t('Waiting for your other device…')+'</div>';
  let h='<div class="lcard"><div class="logo">'+logo()+'</div>';
  if(bk&&!part)h+='<h2>'+t('Get your chats on this device')+'</h2><p>'+t('Enter your 4-digit PIN to unlock your chat backup. You’ll see all your messages, like on your other devices.')+'</p>'+
   '<form id="pinf" class="pinf" novalidate><input class="in pin" id="pin" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="4" placeholder="••••" aria-label="'+t('PIN')+'"><div class="err" id="pinerr"></div><button class="btn wide" type="submit" id="pingo">'+t('Unlock my chats')+'</button></form>'+
   '<div class="or">'+t('or')+'</div><button class="btn ghost wide" type="button" id="lqrb">'+I('screen','s')+t('Link with another device instead')+'</button><div id="lqr" class="hidden" style="margin-top:14px">'+qr+'</div>';
  else h+='<h2>'+t('Link this device?')+'</h2><p>'+(part?t('Your backup was unlocked, but you have a newer key on another device. Link to it to read your newest messages too.'):had?t('You set up Nefima on another device without linking it. Link this device to it to keep reading your chats here.'):t('To see your earlier messages here, link it to a phone or computer where you already use Nefima. This is optional.'))+'</p>'+qr+'<div class="or">'+t('or')+'</div>';
  h+='<button class="btn '+(bk&&!part?'ghost ':'')+'wide" type="button" id="lfresh"'+(bk&&!part?' style="margin-top:8px"':'')+'>'+t('Continue without linking')+'</button>'+
   '<p class="hint lskip">'+I('lock','s')+'<span>'+(part?t('You can chat right away. Messages from your backup stay readable, newer ones can’t be read on this device.'):t('You can chat right away, but earlier messages can’t be read on this device.'))+'</span></p>'+
   '<div class="switch"><button type="button" id="lout">'+t('Log out')+'</button></div></div>';
  ov.innerHTML=h;
  $('#lout').onclick=()=>{this.stop();ov.remove();Push.disable().catch(()=>{});setAuth(null)};
  $('#lfresh').onclick=async()=>{if(!await confirmBox(t('Continue without linking?'),t('This device gets a new security key. Messages from before can’t be read here. Your other devices will need to be linked to this one again, and your contacts will see that your key changed.'),t('Continue')))return;
   this.stop();LS.set('p2m-fresh-'+meId(),1);E2E._k=null;await E2E.key().catch(()=>{});ov.remove();location.reload()};
  if(bk&&!part){const f=$('#pinf');setTimeout(()=>{const i=$('#pin');if(i&&!matchMedia('(pointer:coarse)').matches)i.focus()},50);
   $('#lqrb').onclick=()=>{$('#lqrb').classList.add('hidden');$('#lqr').classList.remove('hidden');this.run()};
   $('#pin').oninput=e=>{const v=e.target.value.replace(/\D/g,'').slice(0,4);e.target.value=v;$('#pinerr').textContent='';if(v.length===4)f.requestSubmit()};
   f.onsubmit=e=>{e.preventDefault();const pin=$('#pin').value;if(!/^\d{4}$/.test(pin))return $('#pinerr').textContent=t('The PIN is 4 numbers.');if($('#pingo').disabled)return;busy($('#pingo'),async()=>{$('#pinerr').textContent='';
    try{const keys=await Backup.open(pin,info);Backup.restore(keys);this.stop();
     if(Link.needed()){ov.remove();return this.screen()}   // backup older than the account's key
     $('#pingo').textContent=t('Unlocked! Loading your chats…');setTimeout(()=>location.reload(),600)}
    catch(x){$('#pinerr').textContent=x.message;$('#pin').value='';if(x.gone)setTimeout(()=>{ov.remove();this.screen()},2500)}})}}
  else this.run()},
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
  const iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},await this.aes(kp.privateKey,epub),new TextEncoder().encode(JSON.stringify({priv:st.priv,pub:st.pub,old:(st.old||[]).slice(0,16)})));
  await req('/api/p2/link/'+id+'/fill',{body:{opub,iv:b64(iv),ct:b64(ct)}})}};

async function sDevices(w){const info=await Backup.info(),has=!!(info&&info.has),here=Backup.has();
 const bk=!info?'':'<div class="group" id="bkgrp"><div class="gt">'+t('Chat backup')+'</div><div class="item">'+I('key')+'<span class="t"><b>'+(has?t('Backup is on'):t('Backup is off'))+'</b><small>'+
  (has?(here?t('Your chat keys are backed up, locked with your PIN. On a new device, log in and type your PIN to see all your messages.'):t('There’s a backup, but this device doesn’t know the PIN yet. Enter it to keep the backup up to date and read older messages here.')):t('Create a PIN to back up your chat keys. A new phone or computer then only needs your PIN to show all your messages.'))+'</small></span></div>'+
  '<div style="padding:4px 16px 16px;display:flex;gap:8px;flex-wrap:wrap">'+(has?(here?'<button class="btn sm" type="button" id="bkch">'+t('Change PIN')+'</button>':'<button class="btn sm" type="button" id="bken">'+t('Enter your PIN')+'</button>')+'<button class="btn sm ghost" type="button" id="bkoff">'+t('Turn off backup')+'</button>':'<button class="btn sm" type="button" id="bkon">'+t('Create a PIN')+'</button>')+'</div></div>';
 w.innerHTML=bk+'<div class="group" style="padding:16px"><p style="margin:0 0 12px">'+t('Use Nefima on your phone and your computer at the same time. Your messages, sent and received, show up on every linked device, still end-to-end encrypted.')+'</p>'+
 '<button class="btn wide" type="button" id="lnk">'+I('screen','s')+t('Link a device')+'</button><p class="hint" style="margin:12px 0 0">'+t('On the new device, log in to Nefima. It shows a QR code: scan it here.')+'</p></div>';$('#lnk').onclick=()=>Link.scan();
 const on=(id,f)=>{const b=$('#'+id);if(b)b.onclick=f};
 on('bkon',()=>Backup.setup().then(ok=>ok&&Backup.refresh()));on('bkch',()=>Backup.change());on('bken',()=>Backup.enter(info));
 on('bkoff',async()=>{if(!await confirmBox(t('Turn off chat backup?'),t('The backup is deleted from the server. A new device will only see your messages if you link it to one you already use.'),t('Turn off'),{danger:1}))return;try{await Backup.off();toast(t('Chat backup is off'));Backup.refresh()}catch(e){toast(e.message)}})}
