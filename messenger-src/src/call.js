/* ================= calls (WebRTC, up to 4 people, directly between devices) ================= */
const CALL={c:null,local:null,screen:null,pcs:new Map(),waiting:[],seen:new Set(),t0:0,muted:false,camOff:true,front:true,deaf:false,sink:LS.get('p2m-sink')||'',inc:null,rang:new Set(),mini:false,strip:false};
const inCall=()=>!!CALL.c;
const Call={
 async start(target,video){if(inCall())return toast(t('You’re already in a call.'));if(!me().verified)return toast(t('Confirm your email to make calls.'));
  if(!navigator.mediaDevices||!window.RTCPeerConnection)return toast(t('This browser can’t make calls. Try Chrome, Safari or Firefox.'));
  try{CALL.local=await media(video)}catch(e){return mediaErr(e)}CALL.camOff=!video;CALL.muted=false;CALL.deaf=false;
  let c;try{c=await CallAPI.start(Object.assign({video:!!video},target))}catch(e){stopLocal();return toast(e.message)}
  await Promise.all((c.members||[]).map(user));
  if((c.joined||[]).length&&!(c.joined||[]).includes(meId()))return this.join(c,true);
  stat(video?'call-video':'call-voice',video?'Video call started':'Voice call started',1);CALL.c=c;CALL.t0=0;CALL.out=true;tone('out');wake(1);draw();sigPoll();
  clearTimeout(CALL.noAns);CALL.noAns=setTimeout(()=>{if(CALL.c&&CALL.c.id===c.id&&!CALL.t0&&(CALL.c.joined||[]).length<2){toast(t('No answer'));this.hangup()}},75000)},
 async join(c,have){stopTone();closeInc();
  if(!have){if(!navigator.mediaDevices)return toast(t('This browser can’t make calls. Try Chrome, Safari or Firefox.'));try{CALL.local=await media(c.video)}catch(e){mediaErr(e);return this.decline(c)}CALL.camOff=!c.video;CALL.muted=false;CALL.deaf=false}
  const c0=c;try{c=await CallAPI.join(c.id)}catch(e){stopLocal();CALL.c=null;draw();if(/ended/i.test(e.message||'')&&c0.from!==meId())return missedCard(c0);return toast(e.message)}
  stat('call-answered','Call answered',1);CALL.c=c;CALL.out=false;CALL.t0=Date.now();await Promise.all((c.members||[]).map(user));wake(1);draw();sigPoll();
  for(const p of c.joined||[])if(p!==meId())peer(p);   // the newcomer calls everyone already in
  for(const s of CALL.waiting.splice(0))this.onSignal(s)},
 async decline(c){closeInc();stopTone();try{await CallAPI.leave(c.id)}catch(e){}},
 async hangup(quiet){const c=CALL.c;if(!c)return;for(const p of CALL.pcs.keys())CallAPI.signal(c.id,p,'bye').catch(()=>{});if(!quiet)try{await CallAPI.leave(c.id)}catch(e){}else CallAPI.leave(c.id).catch(()=>{});end();S.callsAt=0},
 async onEvent(d){const c=d&&d.record;if(!c||!me())return;const j=c.joined||[];
  if(CALL.c&&c.id===CALL.c.id){CALL.c=Object.assign(CALL.c,c);
   if(c.ended||(!c.group&&j.length<2&&c.answered&&CALL.t0)){end();toast(t('Call ended'));return}
   if(j.length>1&&!CALL.t0){stopTone();CALL.t0=Date.now()}if(j.length>1)stopTone();
   for(const p of [...CALL.pcs.keys()])if(!j.includes(p)){const x=CALL.pcs.get(p);x.pc&&x.pc.close();CALL.pcs.delete(p)}
   await Promise.all(j.map(user));draw();return}
  if(CALL.inc&&CALL.inc.id===c.id&&(c.ended||(!c.group&&c.answered&&!j.includes(meId())))){closeInc();stopTone();return}
  // only ring for calls that are still ringing. The server ends unanswered calls after a minute,
  // so no clock check here (a phone or PC clock that is a few minutes off used to hide every call)
  const old=c.created&&Date.now()-dt(c.created)>15*60e3;
  if(c.from!==meId()&&!c.ended&&!j.includes(meId())&&!old&&(d.action==='create'||!c.answered))this.ring(c)},
 async ring(c){if(inCall()||CALL.rang.has(c.id)||S.blocks.has(c.from))return;CALL.rang.add(c.id);CALL.inc=c;const u=await user(c.from);let g=null;
  if(c.group){g=S.groups.get(c.group);if(!g)try{g=await Chat.group(c.group);S.groups.set(g.id,g)}catch(e){}}
  if(CALL.inc!==c)return;closeInc(true);const el=document.createElement('div');el.id='inc';el.className='call inc';
  el.innerHTML=(g?gav(g):av(u))+'<b>'+esc(g?g.name:uname(u))+'</b><span>'+(g?esc(uname(u))+' · ':'')+(c.video?t('Incoming video call'):t('Incoming voice call'))+'</span>'+
   '<div class="cbar"><span class="lab"><button class="cb big red" type="button" id="dec" aria-label="'+t('Decline')+'">'+I('phoneoff')+'</button>'+t('Decline')+'</span><span class="lab"><button class="cb big green" type="button" id="acc" aria-label="'+t('Accept')+'">'+I(c.video?'video':'phone')+'</button>'+t('Accept')+'</span></div>';
  document.body.appendChild(el);barColor();tone('in');
  $('#dec').onclick=()=>this.decline(c);$('#acc').onclick=()=>this.join(c);
  setTimeout(()=>{if(CALL.inc===c){closeInc();stopTone()}},75000)},
 async onSignal(s){if(!s||!s.id||CALL.seen.has(s.id))return;if(s.to&&s.to!==meId())return;
  if(!CALL.c||s.call!==CALL.c.id){if(s.kind!=='bye'&&(!CALL.c||CALL.inc))CALL.waiting.push(s);return}
  CALL.seen.add(s.id);
  if(!CALL.local&&s.kind!=='bye'){CALL.waiting.push(s);return}
  if(s.kind==='bye'){const st=CALL.pcs.get(s.from);if(st){st.pc&&st.pc.close();CALL.pcs.delete(s.from)}if(!CALL.c.group&&CALL.pcs.size===0&&CALL.t0){end();toast(t('Call ended'))}else draw();return}
  const st=await peer(s.from),pc=st.pc;let d=null;try{d=s.data?JSON.parse(s.data):null}catch(e){return}
  try{if(s.kind==='offer'||s.kind==='answer'){const clash=d.type==='offer'&&(st.making||pc.signalingState!=='stable');st.ignore=!st.polite&&clash;if(st.ignore)return;
    await pc.setRemoteDescription(d);for(const c of st.q.splice(0))await pc.addIceCandidate(c).catch(()=>{});
    if(d.type==='offer'){await pc.setLocalDescription();send(s.from,'offer',pc.localDescription)}}
   else if(s.kind==='ice'&&d){if(!pc.remoteDescription)st.q.push(d);else await pc.addIceCandidate(d).catch(()=>{})}}catch(e){console.warn('signal',e)}},
 // backup when the live connection misses a ringing call (phones pause it in the background)
 async poll(){if(window.P2_FAKE_NOPOLL||!me()||document.hidden||inCall()||CALL.inc)return;
  try{const r=await list('calls',{filter:'ended=false&&answered=false&&from!='+q(meId()),sort:'-created',perPage:1});const c=(r.items||[])[0];if(c&&!(c.joined||[]).includes(meId()))this.onEvent({action:'create',record:c})}catch(e){}},
 // tapped a call alert. A phone that just woke up may have no internet for a moment, so try a few times
 async openLink(id,answer){if(!id||(CALL.c&&CALL.c.id===id))return;if(CALL.inc&&CALL.inc.id===id){if(answer)this.join(CALL.inc);return}let c=null;
  for(let i=0;i<10&&!c;i++){try{c=await one('calls',id)}catch(e){if(e&&e.status&&e.status!==0)break;await new Promise(r=>setTimeout(r,1500))}}
  if(!c){toast(t('Can’t reach the server. Check your connection.'));return}if(c.ended){if(c.from!==meId())missedCard(c);else toast(t('This call has ended.'));return}
  if((c.joined||[]).includes(meId())||inCall())return;
  // tapping the call alert answers it straight away (the tap is the answer, like a phone)
  if(answer&&c.from!==meId()){CALL.rang.add(c.id);return this.join(c)}
  CALL.rang.delete(c.id);this.ring(c)}};
setInterval(()=>Call.poll(),6000);

function send(to,kind,data){if(!CALL.c)return;CallAPI.signal(CALL.c.id,to,kind,data).catch(e=>console.warn('send',e))}
function sigPoll(){clearInterval(CALL.sp);CALL.since=pbDate(Date.now()-5000);CALL.sp=setInterval(async()=>{if(!CALL.c)return clearInterval(CALL.sp);
 try{const r=await CallAPI.signalsSince(CALL.c.id,CALL.since);for(const s of r.items||[]){if(s.created>CALL.since)CALL.since=s.created;Call.onSignal(s)}}catch(e){}
 // also keep the call record fresh (who joined/left)
 CALL.pn=(CALL.pn||0)+1;if(CALL.pn%2===0||!CALL.t0)try{Call.onEvent({action:'update',record:await one('calls',CALL.c.id)})}catch(e){}},2500)}
async function media(video){return navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:video?{facingMode:CALL.front?'user':'environment',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}}:false})}
async function peer(id){if(CALL.pcs.has(id)){const st=CALL.pcs.get(id);await st.ready;return st}let done;const st={pc:null,ready:new Promise(r=>done=r),stream:new MediaStream(),making:false,ignore:false,q:[],polite:meId()<id};CALL.pcs.set(id,st);
 const pc=st.pc=new RTCPeerConnection({iceServers:await CallAPI.ice()});done();
 const sv=CALL.screen&&CALL.screen.getVideoTracks()[0];
 if(CALL.local)CALL.local.getTracks().forEach(tr=>{if(sv&&tr.kind==='video')return;pc.addTrack(tr,CALL.local)});
 if(sv)pc.addTrack(sv,CALL.local);else if(!CALL.local||!CALL.local.getVideoTracks().length)pc.addTransceiver('video',{direction:'recvonly'});
 const sa=CALL.screen&&CALL.screen.getAudioTracks()[0];if(sa)st.scrA=pc.addTrack(sa,CALL.screen);
 // both sides make the same channel (negotiated, id 0), so no extra server message is needed
 try{const dc=st.dc=pc.createDataChannel('p2',{negotiated:true,id:0});dc.onopen=()=>tellState(st);dc.onmessage=e=>{try{const m=JSON.parse(e.data);if('scr' in m){st.scr=!!m.scr;st.v=m.v;draw()}}catch(x){}}}catch(e){}
 pc.onicecandidate=e=>{if(e.candidate)send(id,'ice',e.candidate)};
 pc.ontrack=e=>{if(!st.stream.getTracks().includes(e.track))st.stream.addTrack(e.track);e.track.onunmute=()=>draw();e.track.onmute=()=>draw();e.track.onended=()=>draw();draw()};
 pc.onnegotiationneeded=async()=>{try{st.making=true;await pc.setLocalDescription();send(id,'offer',pc.localDescription)}catch(e){}finally{st.making=false}};
 pc.onconnectionstatechange=()=>{const s=pc.connectionState;if(s==='connected'){stopTone();if(!CALL.t0)CALL.t0=Date.now();clearTimeout(st.fail)}
  if(s==='failed'){try{pc.restartIce()}catch(e){}}
  if(s==='disconnected'){clearTimeout(st.fail);st.fail=setTimeout(()=>{if(pc.connectionState==='disconnected')try{pc.restartIce()}catch(e){}},4000)}draw()};
 return st}
/* phones may refuse to play the other person's sound until the screen is tapped: then ask for a tap */
function playOut(v){if(!v.play)return;const p=v.play();if(p&&p.catch)p.catch(()=>{CALL.mutedOut=true;soundHint()})}
function unblockSound(){if(!CALL.mutedOut)return;CALL.mutedOut=false;(CALL.el?[...CALL.el.querySelectorAll('video')]:[]).forEach(v=>{if(v.paused)v.play().catch(()=>{CALL.mutedOut=true})});setTimeout(soundHint,300)}
function soundHint(){const c=CALL.el;if(!c)return;let b=c&&c.querySelector('#sndhint');if(!CALL.mutedOut){if(b)b.remove();return}
 if(!b){b=document.createElement('button');b.id='sndhint';b.type='button';b.className='sndhint';b.innerHTML=I('sound')+'<span>'+t('Tap to turn on the sound')+'</span>';b.onclick=e=>{e.stopPropagation();unblockSound()};c.querySelector('.ctop').appendChild(b)}}
function stopLocal(){for(const s of [CALL.local,CALL.screen])if(s)s.getTracks().forEach(x=>x.stop());CALL.local=CALL.screen=null}
function end(){stopTone();clearTimeout(CALL.noAns);clearInterval(CALL.sp);for(const st of CALL.pcs.values())try{st.pc&&st.pc.close()}catch(e){}CALL.pcs.clear();stopLocal();CALL.c=null;CALL.waiting=[];CALL.t0=0;CALL.mini=false;CALL.strip=false;document.body.classList.remove('callstrip');wake(0);draw();pipClose()}
function closeInc(keep){const e=$('#inc');if(e)e.remove();if(!keep)CALL.inc=null;barColor()}
async function wake(on){try{if(on&&navigator.wakeLock&&!CALL.lock)CALL.lock=await navigator.wakeLock.request('screen');if(!on&&CALL.lock){CALL.lock.release();CALL.lock=null}}catch(e){}}
function tone(kind){stopTone();try{const A=actx();A.resume&&A.resume();
 const beep=(f1,f2,len)=>{const g=A.createGain();g.gain.value=0;g.connect(A.destination);[f1,f2].forEach(f=>{const o=A.createOscillator();o.frequency.value=f;o.connect(g);o.start();o.stop(A.currentTime+len+.05)});const t0=A.currentTime;g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(.12,t0+.03);g.gain.setValueAtTime(.12,t0+len-.05);g.gain.linearRampToValueAtTime(0,t0+len)};
 const play=()=>{if(kind==='in'){beep(660,880,.35);setTimeout(()=>beep(660,880,.35),450);if(navigator.vibrate)navigator.vibrate([400,200,400])}else beep(440,480,1.2)};play();CALL.ringing=setInterval(play,kind==='in'?2400:3600)}catch(e){}}
function stopTone(){if(CALL.ringing){clearInterval(CALL.ringing);CALL.ringing=null}if(navigator.vibrate)try{navigator.vibrate(0)}catch(e){}}
function mediaErr(e){const n=e&&e.name;if(n!=='NotAllowedError'&&n!=='SecurityError')return toast(t('Your microphone or camera isn’t working.'));
 const ua=navigator.userAgent,ioApp=/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua),an=/Android/i.test(ua);
 const st=isIOS()&&ioApp?[t('Open your iPhone’s Settings app.'),t('Go to Apps and pick your browser (for example Chrome).'),t('Turn on Microphone and Camera.'),t('Come back and call again.')]
  :an?[t('Tap the icon left of the address bar (lock or sliders).'),t('Tap Permissions and set Microphone and Camera to Allow.'),t('Already allowed? Go to Settings > Apps > Chrome > Permissions and allow them.'),t('Reload the page and call again.')]
  :isIOS()?(standalone()?[t('Open your iPhone’s Settings app.'),t('Go to Apps > Safari.'),t('Set Microphone and Camera to Ask or Allow.'),t('Come back and call again.')]:[t('Tap aA (or the page icon) left of the address bar.'),t('Tap Website Settings.'),t('Set Microphone and Camera to Allow.'),t('Call again.')])
  :[t('Click the lock or settings icon left of the address bar.'),t('Set Microphone and Camera to Allow.'),t('Reload the page and call again.')];
 sheet('<h3>'+I('micoff')+' '+t('Microphone blocked')+'</h3><p>'+t('To call, Nefima needs your microphone (and camera for video). Your browser is blocking it right now.')+'</p><ol>'+st.map(x=>'<li>'+x+'</li>').join('')+'</ol>')}

/* ---------- call screen ---------- */
function draw(){let el=CALL.el;if(!inCall()){if(el)el.remove();CALL.el=null;CALL.strip=false;document.body.classList.remove('callstrip');clearInterval(CALL.tick);CALL.tick=0;barColor();return}
 const c=CALL.c,g=c.group&&S.groups.get(c.group),others=(c.joined||[]).filter(x=>x!==meId()),connected=[...CALL.pcs.values()].some(s=>s.pc.connectionState==='connected');
 const peers=others.length?others:(c.members||[]).filter(x=>x!==meId()).slice(0,1);
 if(!el){el=CALL.el=document.createElement('div');el.id='call';el.className='call';el.innerHTML='<div class="ctop"><b id="ctitle"></b><span id="cstat"></span><div class="e2"></div><div class="shr" id="cshr"></div></div><div class="grid" id="cgrid"></div><div class="cbar" id="cbar"></div>';document.body.appendChild(el);
  el.querySelector('.e2').innerHTML=I('lock')+t('End-to-end encrypted');miniDrag(el);
  el.addEventListener('click',e=>{unblockSound();if(CALL.mini&&!CALL.pip&&!CALL.dragged&&!e.target.closest('button')){CALL.mini=false;draw()}else if(CALL.strip&&!e.target.closest('button,.chcall')){CALL.strip=false;draw()}CALL.dragged=false})}
 const Q=s=>el.querySelector(s);
 el.classList.toggle('mini',CALL.mini&&!CALL.pip);
  // phones: the call becomes a strip at the top so the rest of Nefima (a chess board, a chat) can be used
  const strip=CALL.strip&&!CALL.pip&&!isWide();el.classList.toggle('strip',strip);document.body.classList.toggle('callstrip',strip);miniPlace();barColor();
 Q('#ctitle').textContent=g?g.name:uname(USERS.get(peers[0]));
 const stat=()=>{const s=Q('#cstat');if(!s||!CALL.c)return;s.textContent=!CALL.t0||!others.length?(CALL.out?t('Ringing…'):t('Connecting…')):connected?dur((Date.now()-CALL.t0)/1000):t('Connecting…')};stat();
 if(!CALL.tick)CALL.tick=setInterval(()=>{const s=CALL.el&&CALL.el.querySelector('#cstat');if(!s){clearInterval(CALL.tick);CALL.tick=0;return}const on=CALL.c&&[...CALL.pcs.values()].some(x=>x.pc&&x.pc.connectionState==='connected');if(CALL.t0&&on)s.textContent=dur((Date.now()-CALL.t0)/1000)},1000);
 // tiles: keep the same <video> elements so sound never stops while redrawing
 const grid=Q('#cgrid');const want=peers;grid.className='grid n'+Math.min(4,Math.max(1,want.length));
 for(const tile of [...grid.querySelectorAll('.tile')])if(!want.includes(tile.dataset.u))tile.remove();
 for(const id of want){let tile=grid.querySelector('.tile[data-u="'+id+'"]');const st=CALL.pcs.get(id),u=USERS.get(id);
  if(!tile){tile=document.createElement('div');tile.className='tile';tile.dataset.u=id;tile.innerHTML=av(u)+'<video autoplay playsinline autopictureinpicture></video><span class="nm"></span>';grid.appendChild(tile)}
  const v=tile.querySelector('video');if(st&&v.srcObject!==st.stream){v.srcObject=st.stream;playOut(v)}
  v.muted=CALL.deaf;if(CALL.sink&&v.setSinkId)v.setSinkId(CALL.sink).catch(()=>{});
  const hasV=!!(st&&st.v!==false&&st.stream.getVideoTracks().some(x=>x.readyState==='live'&&!x.muted));tile.classList.toggle('vid',hasV);tile.classList.toggle('scr',hasV&&!!(st&&st.scr));
  const state=st&&st.pc?st.pc.connectionState:'';tile.querySelector('.nm').innerHTML=(st&&st.scr&&hasV?I('screen'):'')+esc(uname(u))+(st&&st.scr&&hasV?' · '+t('Sharing screen'):'')+(state&&state!=='connected'&&state!=='new'?' · '+(state==='failed'||state==='disconnected'?t('Reconnecting…'):t('Connecting…')):'')}
 // self view
 grid.classList.toggle('hasscr',!!grid.querySelector('.tile.scr'));
 Q('#cshr').innerHTML=CALL.screen?'<span>'+I('screen')+t('You’re sharing your screen')+'</span><button type="button" data-k="screen">'+t('Stop sharing')+'</button>':'';
 let self=Q('#cself');const myV=CALL.screen||(CALL.local&&CALL.local.getVideoTracks().length&&!CALL.camOff?CALL.local:null);
 if(myV){if(!self){self=document.createElement('div');self.id='cself';self.className='self';self.innerHTML='<video autoplay playsinline muted></video>';grid.appendChild(self)}const sv=self.querySelector('video');if(sv.srcObject!==myV)sv.srcObject=myV;self.classList.toggle('back',!CALL.front||!!CALL.screen)}
 else if(self)self.remove();
 const hasCamTrack=CALL.local&&CALL.local.getVideoTracks().length;
 const pipOK=!CALL.pip&&(window.documentPictureInPicture||(document.pictureInPictureEnabled&&grid.querySelector('.tile.vid video')));
 Q('#cbar').innerHTML=
  '<button class="cb'+(CALL.muted?' on':'')+'" type="button" data-k="mute" title="'+(CALL.muted?t('Unmute'):t('Mute'))+'" aria-label="'+(CALL.muted?t('Unmute'):t('Mute'))+'">'+I(CALL.muted?'micoff':'mic')+'</button>'+
  '<button class="cb'+(!CALL.camOff&&hasCamTrack?' on':'')+'" type="button" data-k="cam" title="'+t('Camera')+'" aria-label="'+t('Camera')+'">'+I(!CALL.camOff&&hasCamTrack?'video':'videooff')+'</button>'+
  (hasCamTrack&&!CALL.camOff&&matchMedia('(pointer:coarse)').matches?'<button class="cb" type="button" data-k="flip" title="'+t('Switch camera')+'" aria-label="'+t('Switch camera')+'">'+I('flip')+'</button>':'')+
  (navigator.mediaDevices&&navigator.mediaDevices.getDisplayMedia&&!matchMedia('(pointer:coarse)').matches?'<button class="cb'+(CALL.screen?' on':'')+'" type="button" data-k="screen" title="'+t('Share screen')+'" aria-label="'+t('Share screen')+'">'+I('screen')+'</button>':'')+
  '<button class="cb'+(CALL.deaf?' on':'')+'" type="button" data-k="sound" title="'+t('Sound')+'" aria-label="'+t('Sound')+'">'+I(CALL.deaf?'soundoff':'sound')+'</button>'+
  (pipOK?'<button class="cb" type="button" data-k="pip" title="'+t('Pop out')+'" aria-label="'+t('Pop out')+'">'+I('pip')+'</button>':'')+
  (CALL.pip?'<button class="cb" type="button" data-k="back" title="'+t('Back to Nefima')+'" aria-label="'+t('Back to Nefima')+'">'+I('expand')+'</button>':isWide()?'<button class="cb" type="button" data-k="mini" title="'+(CALL.mini?t('Full screen'):t('Minimize'))+'" aria-label="'+(CALL.mini?t('Full screen'):t('Minimize'))+'">'+I(CALL.mini?'expand':'minimize')+'</button>':'<button class="cb" type="button" data-k="strip" title="'+(CALL.strip?t('Full screen'):t('Minimize'))+'" aria-label="'+(CALL.strip?t('Full screen'):t('Minimize'))+'">'+I(CALL.strip?'expand':'minimize')+'</button>')+
    (CALL.c&&!CALL.c.group&&Chess.on!==false?'<button class="cb chessb" type="button" data-k="chess" title="'+t('Play chess')+'" aria-label="'+t('Play chess')+'">'+I('chess')+'</button>':'')+
  '<button class="cb red" type="button" data-k="end" title="'+t('Hang up')+'" aria-label="'+t('Hang up')+'">'+I('phoneoff')+'</button>';
 el.querySelectorAll('.cbar [data-k],.shr [data-k]').forEach(b=>b.onclick=()=>({mute:()=>{CALL.muted=!CALL.muted;CALL.local&&CALL.local.getAudioTracks().forEach(x=>x.enabled=!CALL.muted);draw()},cam:camToggle,flip:flipCam,screen:shareScreen,sound:soundPick,mini:()=>{CALL.mini=!CALL.mini;draw()},strip:()=>{CALL.strip=!CALL.strip;draw()},chess:()=>Chess.fromCall(),pip:pipOpen,back:pipBack,end:()=>Call.hangup()})[b.dataset.k]())}
async function swapVideo(track){for(const st of CALL.pcs.values()){if(!st.pc)continue;const pc=st.pc,ts=pc.getTransceivers();const tr=ts.find(x=>x.sender.track&&x.sender.track.kind==='video')||ts.find(x=>x.receiver.track&&x.receiver.track.kind==='video');
 if(tr){try{if(track&&(tr.direction==='recvonly'||tr.direction==='inactive'))tr.direction='sendrecv';await tr.sender.replaceTrack(track)}catch(e){}}else if(track)pc.addTrack(track,CALL.local)}}
async function camToggle(){const v=CALL.local.getVideoTracks()[0];if(v){CALL.camOff=!CALL.camOff;v.enabled=!CALL.camOff;tellState();return draw()}
 try{const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:CALL.front?'user':'environment',width:{ideal:1280},height:{ideal:720}}});const tr=s.getVideoTracks()[0];CALL.local.addTrack(tr);CALL.camOff=false;if(!CALL.screen)await swapVideo(tr)}catch(e){mediaErr(e)}tellState();draw()}
async function flipCam(){CALL.front=!CALL.front;const old=CALL.local.getVideoTracks()[0];
 try{if(old)old.stop();const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:CALL.front?'user':'environment',width:{ideal:1280},height:{ideal:720}}});const tr=s.getVideoTracks()[0];if(old)CALL.local.removeTrack(old);CALL.local.addTrack(tr);if(!CALL.screen)await swapVideo(tr)}catch(e){CALL.front=!CALL.front;mediaErr(e)}draw()}
async function shareScreen(){if(CALL.screen){const scr=CALL.screen;CALL.screen=null;scr.getTracks().forEach(x=>x.stop());
  for(const st of CALL.pcs.values()){if(st.scrA&&st.pc)try{st.pc.removeTrack(st.scrA)}catch(e){}st.scrA=null}
  await swapVideo(CALL.local&&!CALL.camOff?CALL.local.getVideoTracks()[0]||null:null);tellState();return draw()}
 if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia)return toast(t('Phones can’t share their screen from a browser. Use a computer.'));
 try{CALL.screen=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:15,max:30}},audio:true,systemAudio:'include',selfBrowserSurface:'exclude',surfaceSwitching:'include'})}catch(e){CALL.screen=null;return draw()}
 if(!CALL.c){CALL.screen.getTracks().forEach(x=>x.stop());CALL.screen=null;return}
 const tr=CALL.screen.getVideoTracks()[0];try{tr.contentHint='detail'}catch(e){}tr.onended=()=>{if(CALL.screen)shareScreen()};await swapVideo(tr);
 const a=CALL.screen.getAudioTracks()[0];if(a)for(const st of CALL.pcs.values())if(st.pc)try{st.scrA=st.pc.addTrack(a,CALL.screen)}catch(e){}
 tellState();draw()}
function tellState(only){const m=JSON.stringify({scr:!!CALL.screen,v:!!CALL.screen||!!(!CALL.camOff&&CALL.local&&CALL.local.getVideoTracks().length)});for(const st of only?[only]:CALL.pcs.values())if(st.dc&&st.dc.readyState==='open')try{st.dc.send(m)}catch(e){}}

/* ---------- small call window: drag it anywhere (computers) ---------- */
function miniDrag(el){let d=null;
 el.addEventListener('pointerdown',e=>{if(!CALL.mini||CALL.pip||e.button||e.target.closest('button'))return;const r=el.getBoundingClientRect();d={x:e.clientX,y:e.clientY,l:r.left,t:r.top,moved:false};el.setPointerCapture(e.pointerId)});
 el.addEventListener('pointermove',e=>{if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(!d.moved&&Math.hypot(dx,dy)<5)return;d.moved=true;el.classList.add('drag');miniPlace(d.l+dx,d.t+dy)});
 const up=()=>{if(!d)return;if(d.moved){CALL.dragged=true;el.classList.remove('drag');const r=el.getBoundingClientRect();LS.set('p2m-minipos',JSON.stringify({x:r.left/innerWidth,y:r.top/innerHeight}))}d=null};
 el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up)}
// x,y = top-left corner. Default: top right, under the chat's top bar, away from the message box
function miniPlace(x,y){const el=CALL.el;if(!el)return;if(!CALL.mini||CALL.pip||!isWide()){el.style.left=el.style.top='';return}
 const w=el.offsetWidth||340,h=el.offsetHeight||240;
 // iPad Home Screen app: the app starts under a plain strip at the top; the small window stays below it too
 const top0=Math.max(0,Math.round(($('#app')||el).getBoundingClientRect().top)||0);
 if(x==null){let p=null;try{p=JSON.parse(LS.get('p2m-minipos')||'null')}catch(e){}if(p){x=p.x*innerWidth;y=p.y*innerHeight}else{x=innerWidth-w-20;y=top0+76}}
 el.style.left=Math.round(Math.max(8,Math.min(innerWidth-w-8,x)))+'px';el.style.top=Math.round(Math.max(top0+8,Math.min(innerHeight-h-8,y)))+'px'}
addEventListener('resize',()=>{if(CALL.mini)miniPlace()});

/* ---------- pop out: the call floats above every app, also when Nefima is in the background ----------
   Chrome and Edge on computers: a real little window with all the buttons (Document Picture-in-Picture).
   Safari, Firefox and phones: only the other person's video floats (normal Picture-in-Picture). */
async function pipOpen(){if(!CALL.c||CALL.pip)return;
 if(window.documentPictureInPicture){try{
  const w=await documentPictureInPicture.requestWindow({width:340,height:300});CALL.pip=w;
  for(const n of document.querySelectorAll('style,link[rel=stylesheet]'))w.document.head.appendChild(n.cloneNode(true));
  w.document.documentElement.className=document.documentElement.className+' pipdoc';w.document.title='Nefima';
  CALL.mini=true;w.document.body.appendChild(CALL.el);draw();CALL.el.querySelectorAll('video').forEach(v=>{if(v.paused)playOut(v)});
  w.addEventListener('pagehide',()=>{CALL.pip=null;if(CALL.el){document.body.appendChild(CALL.el);CALL.el.querySelectorAll('video').forEach(v=>{if(v.paused)playOut(v)})}draw()});return}catch(e){CALL.pip=null;console.warn('pip',e)}}
 const v=CALL.el&&CALL.el.querySelector('.tile.vid video');
 if(v&&document.pictureInPictureEnabled&&v.requestPictureInPicture){try{await v.requestPictureInPicture();return}catch(e){}}
 toast(t('Pop-out works with video in this browser. On a computer, Chrome or Edge can pop out voice calls too.'))}
function pipClose(){const w=CALL.pip;CALL.pip=null;if(w)try{w.close()}catch(e){}if(document.pictureInPictureElement)document.exitPictureInPicture().catch(()=>{})}
function pipBack(){const w=CALL.pip;CALL.mini=false;try{window.focus()}catch(e){}if(w)w.close()}
// Chrome can open the pop-out by itself when you switch to another tab or app during a call
try{navigator.mediaSession.setActionHandler('enterpictureinpicture',()=>{if(CALL.c&&CALL.t0)pipOpen()})}catch(e){}
try{navigator.mediaSession.setActionHandler('hangup',()=>Call.hangup())}catch(e){}
try{navigator.mediaSession.setActionHandler('togglemicrophone',()=>{CALL.muted=!CALL.muted;CALL.local&&CALL.local.getAudioTracks().forEach(x=>x.enabled=!CALL.muted);draw()})}catch(e){}
async function soundPick(){let outs=[];try{if('setSinkId' in HTMLMediaElement.prototype)outs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audiooutput'&&d.label)}catch(e){}
 if(outs.length<2){CALL.deaf=!CALL.deaf;toast(CALL.deaf?t('Sound off: you can’t hear the others'):t('Sound on'));return draw()}
 const s=sheet('<h3>'+I('sound')+' '+t('Sound through')+'</h3><div class="menu">'+outs.map((d,i)=>'<button type="button" data-i="'+i+'">'+I('sound')+'<span>'+esc(d.label)+'</span>'+((CALL.sink||'default')===d.deviceId&&!CALL.deaf?I('check'):'')+'</button>').join('')+'<button type="button" data-i="off">'+I(CALL.deaf?'sound':'soundoff')+'<span>'+(CALL.deaf?t('Sound on'):t('Sound off'))+'</span></button></div>');
 s.parentNode.style.zIndex=1100;
 s.onclick=e=>{const b=e.target.closest('[data-i]');if(!b)return;closeSheet();if(b.dataset.i==='off'){CALL.deaf=!CALL.deaf}else{const d=outs[+b.dataset.i];CALL.sink=d.deviceId;LS.set('p2m-sink',d.deviceId);CALL.deaf=false;toast(t('Sound through')+' '+d.label)}draw()}}
window.addEventListener('beforeunload',()=>{if(CALL.c)Call.hangup(true)});
const callDraw = () => draw();
