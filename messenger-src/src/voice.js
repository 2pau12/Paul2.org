/* ================= Hey Thaleon: talk to Thaleon hands-free, on phones and computers =================
   Say "Hey Thaleon" while Paul2 is open, then ask. The phrase is recognised on this device
   (vendor/thaleon/wake-worker.js, made by thaleon-wake/): no sound leaves the device until it hears it.
   Then the question is written down by Paul2's own server (/api/p2/stt, open Whisper model), answered in
   the normal Thaleon chat (AI.send) and read out in Thaleon's voice (/api/p2/thaleon/tts: open Piper voices
   whose training data allows commercial use). A blue light runs around the edge of the screen while you
   talk and while Thaleon answers, and goes away when it's done.
   Hey Thaleon is switched on per device (a phone and a computer can differ); the voice and the light
   follow the account (PREFS.thvoice, PREFS.thspeed, PREFS.thglow). */

// Thaleon's voices, per app language: [model, name, 'f'|'m', accent]. Only voices on Piper's commercial-use list.
const TH_VOICES={
 en:[['en_US-joe-medium','Joe','m'],['en_US-kathleen-medium','Kathleen','f'],['en_US-norman-medium','Norman','m'],['en_US-kristin-medium','Kristin','f'],
  ['en_US-john-medium','John','m'],['en_GB-cori-high','Cori','f','British'],['en_US-mike-medium','Mike','m'],['en_US-ljspeech-high','LJ','f']],
 nl:[['nl_NL-pim-medium','Pim','m'],['nl_BE-nathalie-medium','Nathalie','f','Flemish'],['nl_NL-ronnie-medium','Ronnie','m'],['nl_BE-rdh-medium','Rdh','m','Flemish'],['nl_NL-alex-medium','Alex','m']],
 fr:[['fr_FR-siwis-medium','Siwis','f']],
 de:[['de_DE-thorsten-medium','Thorsten','m'],['de_DE-kerstin-medium','Kerstin','f']],
 ro:[['ro_RO-mihai-medium','Mihai','m']],
 it:[['it_IT-paola-medium','Paola','f'],['it_IT-serena-medium','Serena','f']]};
const TH_WAKE_V='2';
// The microphone, 16 kHz for the wake word and for Whisper. Low-pass, then resample, in 80 ms pieces.
const TH_WORKLET=`class P2ThMic extends AudioWorkletProcessor{
 constructor(){super();this.step=sampleRate/16000;this.t=0;this.prev=0;this.out=new Float32Array(1280);this.n=0;
  const w=2*Math.PI*Math.min(7000,sampleRate*0.45)/sampleRate,al=Math.sin(w)/(2*0.7071),c=Math.cos(w),a0=1+al;
  this.b0=(1-c)/2/a0;this.b1=(1-c)/a0;this.b2=this.b0;this.a1=-2*c/a0;this.a2=(1-al)/a0;this.x1=this.x2=this.y1=this.y2=0}
 process(inp){const ch=inp[0]&&inp[0][0];if(!ch)return true;
  for(let i=0;i<ch.length;i++){const x=ch[i],y=this.b0*x+this.b1*this.x1+this.b2*this.x2-this.a1*this.y1-this.a2*this.y2;
   this.x2=this.x1;this.x1=x;this.y2=this.y1;this.y1=y;
   while(this.t<1){this.out[this.n++]=this.prev+(y-this.prev)*this.t;this.t+=this.step;
    if(this.n===1280){let q=0;for(const v of this.out)q+=v*v;this.port.postMessage({pcm:this.out,rms:Math.sqrt(q/1280)},[this.out.buffer]);this.out=new Float32Array(1280);this.n=0}}
   this.t-=1;this.prev=y}
  return true}}
registerProcessor('p2-th-mic',P2ThMic);`;

const Hey={st:'off',err:'',worker:null,ctx:null,stream:null,node:null,pre:[],rec:[],hits:0,lv:0,raf:0,nf:0.004,token:0,src:null,an:null,
 enabled(){return !!meId()&&LS.get('p2m-hey-'+meId())===true},
 glowOn(){return PREFS.thglow!==false},
 voices(){return TH_VOICES[LANG]||TH_VOICES.en},
 voice(){const v=(PREFS.thvoice||{})[LANG],l=this.voices();return l.some(x=>x[0]===v)?v:l[0][0]},
 speed(){const s=+PREFS.thspeed;return s>=0.8&&s<=1.25?s:1},
 // ---------- switching on and off ----------
 async setOn(on){if(!meId())return;LS.set('p2m-hey-'+meId(),!!on);if(on){const ok=await this.start();if(!ok){LS.set('p2m-hey-'+meId(),false);return false}}else this.stop();this.status();return true},
 tick(){const want=this.enabled()&&me()?.verified&&!document.querySelector('.thsetup');if(want&&this.st==='off'&&!this.starting)this.start();else if(!want&&this.st!=='off'&&!document.querySelector('.thsetup'))this.stop()},
 async start(){if(this.ctx)return true;this.starting=true;this.err='';
  try{
   if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode||!window.Worker||!window.WebAssembly){this.err=t('This browser can’t listen for “Hey Thaleon”. Try Chrome, Edge or Safari.');return false}
   let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}
   catch(e){this.err=t('Allow the microphone to use “Hey Thaleon”.');return false}
   const A=actx();try{if(A.state==='suspended')await A.resume()}catch(e){}
   if(!Hey.mod){Hey.mod=URL.createObjectURL(new Blob([TH_WORKLET],{type:'text/javascript'}));await A.audioWorklet.addModule(Hey.mod)}
   const src=A.createMediaStreamSource(stream),node=new AudioWorkletNode(A,'p2-th-mic',{numberOfInputs:1,numberOfOutputs:1}),mute=A.createGain();mute.gain.value=0;
   src.connect(node);node.connect(mute);mute.connect(A.destination);node.port.onmessage=e=>this.audio(e.data);
   const w=new Worker('/vendor/thaleon/wake-worker.js?v='+TH_WAKE_V);
   w.onmessage=e=>this.fromWorker(e.data);w.onerror=()=>{this.err=t('“Hey Thaleon” couldn’t start on this device.');this.status()};
   w.postMessage({type:'init',v:TH_WAKE_V});
   Object.assign(this,{ctx:A,stream,node,srcNode:src,mute,worker:w,st:'idle',pre:[],hits:0});
   stream.getAudioTracks().forEach(tr=>tr.onended=()=>{this.stop();if(this.enabled())setTimeout(()=>this.tick(),1500)});
   return true}
  finally{this.starting=false;this.status()}},
 stop(){this.end(true);try{this.node&&this.node.disconnect();this.srcNode&&this.srcNode.disconnect();this.mute&&this.mute.disconnect()}catch(e){}
  if(this.stream)this.stream.getTracks().forEach(x=>x.stop());if(this.worker)this.worker.terminate();
  Object.assign(this,{ctx:null,stream:null,node:null,worker:null,st:'off',ready:false});this.status()},
 paused(){return (typeof inCall==='function'&&inCall())||(typeof Dict!=='undefined'&&Dict.on)},
 // ---------- audio in ----------
 audio(d){const {pcm,rms}=d;
  if(this.st==='idle'){
   if(rms<this.nf*2.5)this.nf=this.nf*0.97+rms*0.03;
   this.pre.push(pcm);if(this.pre.length>25)this.pre.shift();   // the last 2 s: the wake phrase itself, checked again by speech to text
   if(!this.paused()&&this.ready)this.worker.postMessage({type:'audio',pcm:pcm.slice()});
   return}
  if(this.st!=='listen')return;
  this.rec.push(pcm);this.mic=rms;
  const th=Math.max(0.012,this.nf*3.5),n=this.rec.length-this.n0;
  if(rms>th){this.voiced++;this.quiet=0}else this.quiet++;
  if(!this.started&&this.voiced>=2)this.started=true;
  if(this.started&&this.quiet>=12)return this.heard();
  if(!this.started&&n>=75)return this.end();          // nothing said within 6 s
  if(n>=150)return this.heard()},                      // 12 s at most
 fromWorker(d){
  if(d.type==='ready'){this.ready=true;this.status();return}
  if(d.type==='error'){this.err=t('“Hey Thaleon” couldn’t start on this device.');this.status();return}
  if(d.type!=='score'||this.st!=='idle')return;
  const th=+LS.get('p2m-hey-th')||0.5;
  this.hits=d.s>=th?this.hits+1:0;
  if(d.s>=Math.min(0.9,th+0.3)||this.hits>=2)this.wake()},
 // ---------- one conversation turn ----------
 wake(){if(this.st!=='idle'||this.paused())return;if(AI.wait)return;
  this.worker.postMessage({type:'reset'});this.hits=0;this.token++;
  this.listen(this.pre.slice(),true);this.pre=[];this.chime('wake')},
 listen(pre,verify){this.st='listen';this.rec=pre||[];this.n0=this.rec.length;this.verify=!!verify;this.voiced=0;this.quiet=0;this.started=false;this.mic=0;this.show('listen',t('Listening…'))},
 async heard(){const tok=this.token,pcm=Hey.join(this.rec);this.rec=[];this.st='think';this.show('think',t('Thinking…'));
  let text='';
  let heardHey=true;
  try{const r=await req('/api/p2/stt',{body:{audio:Hey.wav(pcm),lang:LANG}});if(this.verify){text=Hey.afterWake(r.text);heardHey=text!==null}else text=Hey.clean(r.text||'')}
  catch(e){if(tok===this.token)this.fail(e.message);return}
  if(tok!==this.token)return;
  if(!heardHey)return this.end();   // the words didn't start with "Hey Thaleon" ("Italian food..."): a false wake, stay quiet
  if(!text||text.length<2){this.chime('none');return this.end()}
  this.show('think',text);
  let reply='';try{reply=await this.handle(text)}catch(e){reply=e.message||t('Something went wrong.')}
  if(tok!==this.token)return;
  if(reply)await this.say(reply,tok);
  if(tok!==this.token)return;
  if(/[?？]\s*$/.test(reply||'')){this.chime('wake');return this.listen()}   // Thaleon asked something back
  this.end()},
 fail(msg){this.chime('none');this.show('think',msg||t('Something went wrong.'));clearTimeout(this.ft);this.ft=setTimeout(()=>{if(this.st==='think')this.end()},2600)},
 end(off){this.token++;clearTimeout(this.ft);if(typeof HeyApp!=='undefined')HeyApp.pending=null;this.stopVoice();this.rec=[];if(this.st!=='off'&&!off)this.st=this.ctx?'idle':'off';this.show(null)},
 // a timer going off: three chimes, then Thaleon says it (also when "Hey Thaleon" is switched off)
 async announce(text){if(this.st!=='idle'&&this.st!=='off')return;const tok=++this.token;
  for(let i=0;i<3;i++){this.chime('wake');await new Promise(r=>setTimeout(r,700))}
  if(tok!==this.token)return;await this.say(text,tok);if(tok===this.token)this.end()},
 // what was said -> what Thaleon says back
 async handle(text){
  // the rest of the app first: tabs, messages, News, calls, settings, timers (voice-app.js), then the Map (places.js)
  const app=await HeyApp.run(text);if(app!=null)return app;
  if(typeof Places!=='undefined'&&Places.voice){const r=await Places.voice(text);if(r!=null)return r}
  if(/^(stop|cancel|never ?mind|nothing|be quiet|that'?s all|stopp?en?|annuleer|laat maar|arr[eê]te|annule|laisse tomber|hör auf|abbrechen|vergiss es|gata|anulează|las[ăa]|basta|annulla|lascia stare)[.!]*$/i.test(text))return '';
  let m=text.match(/^(?:please\s+|can you\s+|could you\s+)?(video\s?call|call|ring|phone|bel|videobel|appelle|appeler|ruf|anrufen|videoanruf|sună|suna|apelează|apeleaza|chiama|videochiama)(?:-[lo]|-le|-i)?\s+(.+?)(?:\s+(?:an|op))?(?:\s+(?:please|alsjeblieft|svp|s'il te plaît|bitte|te rog|per favore))?[.!?]*$/i);
  if(m){const who=m[2].replace(/^(to|naar|à|an|pe|a)\s+/i,''),f=this.friend(who);
   if(!f)return t('I can’t find {name} in your contacts.',{name:who});
   Call.start({to:f.id},/video/i.test(m[1]));return t('Calling {name}.',{name:uname(f)})}
  m=text.match(/^(?:please\s+)?(?:play|put on|speel|zet .+ op|joue|mets|spiel|spiele|cântă|canta|pune|suona|metti)\s+(.+?)(?:\s+on spotify|\s+op spotify|\s+sur spotify|\s+auf spotify|\s+pe spotify|\s+su spotify)?[.!?]*$/i);
  if(m&&!/\b(game|spel|jeu|spiel|joc|gioco|chess|schaak|échecs|schach|șah|scacchi)\b/i.test(m[1]))return this.music(text,m[1]);
  // "good morning": the date, today's plan and the weather; "what's on my plan today": just the plan
  if(Hey.MORNING.test(text))return this.morning(text,true);
  if(Hey.TODAY.test(text)&&!Hey.NOTPLAN.test(text)&&Hey.planToday())return this.morning(text,false,Hey.TOMORROW.test(text));
  m=text.match(/\b(?:weather|weer|météo|meteo|temps|wetter|vremea|vreme|tempo)\b.*?\b(?:in|à|a|au|en|în|la|voor|für)\s+(\p{L}[\p{L}' .-]{1,40}?)(?:\s+(?:today|tomorrow|vandaag|morgen|aujourd'hui|demain|heute|azi|mâine|maine|oggi|domani))?[.!?]*$/iu);
  if(m)LS.set('p2m-th-city-'+meId(),m[1].trim());   // the morning summary uses the last place asked about
  await this.toThaleon();
  const am=await AI.send(text,{voice:true});
  if(am&&am.plain)return Hey.weatherSpeech(am.plain);
  return t('Have a look at the screen.')},
 MORNING:/^(?:good ?morning|morning summary|my morning|goedemorgen|goeiemorgen|bonjour|bon matin|guten morgen|moin|bună dimineața|buna dimineata|bună dimineaţa|buongiorno)(?:\s+thaleon)?[.!]*$/iu,
 TODAY:/^(?:what'?s|what is|what do i have|what have i got|do i have anything|anything|wat (?:staat|heb ik|is er)|heb ik|qu'?est-ce que|qu'?ai-je|ai-je|was (?:steht|habe ich|hab ich|ist)|habe ich|ce (?:am|e|este|program)|am ceva|cosa (?:ho|c'è)|che cosa ho|ho qualcosa)\b.*\b(?:today|vandaag|aujourd'hui|heute|azi|astăzi|astazi|oggi|tomorrow|morgen|demain|mâine|maine|domani)\b/iu,
 TOMORROW:/\b(?:tomorrow|morgen|demain|mâine|maine|domani)\b/iu,
 NOTPLAN:/\b(?:weather|weer|météo|meteo|wetter|vremea|vreme|tempo|temperature|temperatuur|news|nieuws|nouvelles|actualités|nachrichten|știri|stiri|notizie)\b/iu,
 // spoken in the Thaleon chat too, so it can be read back
 async local(said,reply,acts){await this.toThaleon();
  if(CUR?.kind==='a'){const um=AI.msg(meId(),said),am=AI.msg('ai',reply,acts?{acts}:{});AI.push(um);AI.push(am);CUR.msgs.push(um,am);await Conv.paint();Conv.bottom(true);AI.sync()}
  return reply},
 // today's events and to-dos, read-only, from the planner (window.P2_FAKE_TODAY only in the local test rig)
 planToday(){return typeof Cal!=='undefined'&&typeof Cal.today==='function'?day=>Cal.today(day):window.P2_FAKE&&window.P2_FAKE_TODAY||null},
 async morning(said,greet,tomorrow){const now=new Date(),h=now.getHours(),out=[],day=new Date(now.getFullYear(),now.getMonth(),now.getDate()+(tomorrow?1:0)),iso=day.getFullYear()+'-'+String(day.getMonth()+1).padStart(2,'0')+'-'+String(day.getDate()).padStart(2,'0');
  if(greet)out.push(t(h<12?'Good morning!':h<18?'Good afternoon!':'Good evening!'));
  if(!tomorrow)out.push(t('It’s {date}.',{date:now.toLocaleDateString(LOC(),{weekday:'long',day:'numeric',month:'long'})}));
  const plan=Hey.planToday();if(plan)try{out.push(this.dayText(await plan(iso),tomorrow))}catch(e){}
  const city=greet&&LS.get('p2m-th-city-'+meId());
  if(city)try{const r=await req('/api/p2/ai/ask',{body:{q:'weather in '+city+' today',history:[],lang:LANG,voice:true}});if(r&&/°C/.test(r.text||''))out.push(Hey.weatherSpeech(r.text))}catch(e){}
  return this.local(said,out.join(' '))},
 dayText(d,tomorrow){const ev=Array.isArray(d?.events)?d.events.filter(e=>e&&e.title):[],td=Array.isArray(d?.todos)?d.todos.filter(x=>x&&x.title):[],parts=[];
  const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' '+t('and')+' '+a[a.length-1],at=e=>e.allDay||!e.start?e.title:String(e.start).slice(-5).replace(/^0/,'')+' '+e.title;
  if(!ev.length)parts.push(tomorrow?t('Nothing is planned tomorrow.'):t('Nothing is planned today.'));
  else parts.push((ev.length===1?(tomorrow?t('Tomorrow you have one thing:'):t('Today you have one thing:')):tomorrow?t('Tomorrow you have {n} things:',{n:ev.length}):t('Today you have {n} things:',{n:ev.length}))+' '+list(ev.slice(0,8).map(at))+'.');
  if(td.length)parts.push((td.length===1?t('One to-do:'):t('{n} to-dos:',{n:td.length}))+' '+list(td.slice(0,6).map(x=>x.title))+'.');
  return parts.join(' ')},
 // the weather answer is a small table on screen; out loud it becomes sentences
 weatherSpeech(s){const L=String(s||'').split('\n').map(x=>x.trim()).filter(Boolean),out=[];
  for(const l of L){const m=l.match(/^(\d{1,2}):(\d\d)\s+(-?\d+)\s*°C(?:\s*·\s*([^·]+?))?(?:\s*·.*)?$/);
   if(m){const d=new Date();d.setHours(+m[1],+m[2],0,0);const hr=LANG==='en'?d.toLocaleTimeString('en-US',{hour:'numeric',minute:m[2]==='00'?undefined:'2-digit'}):+m[1]+(m[2]==='00'?'':':'+m[2]);
    out.push(m[4]&&!/\d/.test(m[4])?t('At {h}: {temp} degrees, {what}.',{h:hr,temp:m[3],what:m[4].trim()}):t('At {h}: {temp} degrees.',{h:hr,temp:m[3]}))}
   else if(!out.length&&l.includes('·'))out.push(l.replace(/\s*·\s*/g,', ')+'.')}
  return out.length>1?out.join(' '):s},
 friend(name){const n=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]/g,'').trim(),q=n(name);if(!q)return null;
  let best=null,score=0;
  for(const f of S.friends||[]){for(const cand of [uname(f),f.name,f.username,(f.name||'').split(' ')[0]]){const c=n(cand);if(!c)continue;
   const s=c===q?1:c.startsWith(q)||q.startsWith(c)?0.85:Hey.sim(c,q);if(s>score){score=s;best=f}}}
  return score>=0.72?best:null},
 sim(a,b){const m=a.length,n=b.length;if(!m||!n)return 0;const d=Array.from({length:m+1},(_,i)=>[i]);for(let j=1;j<=n;j++)d[0][j]=j;
  for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return 1-d[m][n]/Math.max(m,n)},
 async toThaleon(){if(CUR?.kind==='a'&&!CUR.loading)return;go('#/a/ai');for(let i=0;i<80&&!(CUR?.kind==='a'&&!CUR.loading&&$('#mlist'));i++)await new Promise(r=>setTimeout(r,50))},
 // Spotify only lets its own apps play music by voice, so Thaleon opens Spotify's search and you tap play.
 async music(said,what){const url='https://open.spotify.com/search/'+encodeURIComponent(what.trim());
  return this.local(said,t('Here’s {what} on Spotify. Tap the button to play it.',{what:what.trim()}),[{url,label:t('Open in Spotify')}])},
 // ---------- Thaleon speaks ----------
 async say(text,tok){text=Hey.speakable(text);if(!text)return;this.st='speak';this.show('speak',null);
  const parts=Hey.sentences(text);let next=this.tts(parts[0]);
  for(let i=0;i<parts.length;i++){const buf=await next;if(tok!==this.token)return;next=i+1<parts.length?this.tts(parts[i+1]):null;
   // the pill shows the sentence being said, so a question like “Send … to Mila?” can be read too
   if(buf){this.show('speak',parts[i]);await this.play(buf,tok)}else{const rest=parts.slice(i).join(' ');this.show('speak',rest);await this.speakLocal(rest,tok);return}
   if(tok!==this.token)return}},
 async tts(text){try{const r=await req('/api/p2/thaleon/tts',{body:{text,lang:LANG,voice:this.voice(),speed:this.speed()}});
   if(!r.audio)return null;const b=Uint8Array.from(atob(r.audio),c=>c.charCodeAt(0));return await actx().decodeAudioData(b.buffer)}catch(e){return null}},
 play(buf,tok){return new Promise(ok=>{const A=actx();try{if(A.state==='suspended')A.resume()}catch(e){}
  const s=A.createBufferSource(),an=A.createAnalyser();an.fftSize=512;s.buffer=buf;s.connect(an);an.connect(A.destination);
  this.src=s;this.an=an;this.abuf=new Float32Array(an.fftSize);s.onended=()=>{if(this.src===s){this.src=null;this.an=null}ok()};s.start()})},
 // before the server has Thaleon's voices (or if it can't be reached): the device's own voice
 speakLocal(text,tok){return new Promise(ok=>{if(!window.speechSynthesis||tok!==this.token)return ok();
  const u=new SpeechSynthesisUtterance(text);u.lang=SRLANG();u.rate=this.speed();u.onend=u.onerror=()=>{this.local=false;ok()};this.local=true;speechSynthesis.speak(u)})},
 stopVoice(){try{if(this.src){const s=this.src;this.src=null;this.an=null;s.onended&&s.onended();s.stop()}}catch(e){}if(this.local){try{speechSynthesis.cancel()}catch(e){}this.local=false}},
 async sample(id,btn){const v=this.voices().find(x=>x[0]===id);if(!v)return;btn&&btn.classList.add('busy');
  try{const txt=t('Hi, I’m Thaleon. Say “Hey Thaleon” whenever you need me.');const r=await req('/api/p2/thaleon/tts',{body:{text:txt,lang:LANG,voice:id,speed:this.speed()}}).catch(e=>e);
   if(!r||!r.audio){toast(t('Thaleon’s voices arrive with the next server update.'));return}
   this.stopVoice();const b=Uint8Array.from(atob(r.audio),c=>c.charCodeAt(0));const buf=await actx().decodeAudioData(b.buffer);const tok=++this.token;
   this.show('speak',null,true);await this.play(buf,tok);if(tok===this.token)this.show(null)}
  finally{btn&&btn.classList.remove('busy')}},
 // ---------- the light around the screen + the small status pill ----------
 show(mode,text,quiet){let g=$('#p2thlight'),p=$('#thpill');
  if(!g){document.body.insertAdjacentHTML('beforeend','<div class="thglow" id="p2thlight" aria-hidden="true"><b><i></i></b><i></i></div><div class="thpill" id="thpill" role="status" aria-live="polite"><span class="thsp">'+SPARK+'</span><span class="tx"></span><button type="button" class="thx" aria-label="'+esc(t('Stop'))+'">'+I('x')+'</button></div>');
   g=$('#p2thlight');p=$('#thpill');p.querySelector('.thx').onclick=()=>this.end();
   const app=navigator.standalone||matchMedia('(display-mode: standalone)').matches;g.style.setProperty('--th-r',app&&matchMedia('(pointer:coarse)').matches?(IOS?'46px':'26px'):'0px')}
  this.mode=mode;
  g.className='thglow'+(mode&&this.glowOn()?' on '+mode:'');
  p.className='thpill'+(mode&&!quiet?' on '+mode:'');
  if(text!=null)p.querySelector('.tx').textContent=text;else if(mode==='speak')p.querySelector('.tx').textContent=t('Thaleon is talking…');
  if(mode)this.lift(p);
  if(mode&&!this.raf)this.raf=requestAnimationFrame(()=>this.frame());
  if(!mode)document.removeEventListener('keydown',Hey.esc,true);else document.addEventListener('keydown',Hey.esc,true)},
 // the pill sits just above a typing box at the bottom (Thaleon chat, Plan), never on top of it
 lift(p){let up=0;try{for(const el of document.elementsFromPoint(innerWidth/2,innerHeight-28)){if(el.closest('#thpill,#p2thlight'))continue;
   for(let n=el;n&&n!==document.body;n=n.parentElement){const r=n.getBoundingClientRect();if(r.height>240)break;
    if(n.querySelector('textarea,input:not([type=hidden]):not([type=checkbox]):not([type=radio])'))up=Math.max(up,innerHeight-r.top)}   // the whole bar, notes above the box included
   break}}catch(e){}
  p.style.bottom=up?Math.round(up+12)+'px':''},
 esc(e){if(e.key==='Escape'&&Hey.mode){e.preventDefault();Hey.end()}},
 frame(){this.raf=0;const g=$('#p2thlight');if(!g||!this.mode){this.lv=0;if(g)g.style.setProperty('--lv','0');return}
  let target=0;
  if(this.mode==='listen')target=Math.min(1,Math.sqrt((this.mic||0)*14));
  else if(this.mode==='speak'){if(this.an){this.an.getFloatTimeDomainData(this.abuf);let q=0;for(const v of this.abuf)q+=v*v;target=Math.min(1,Math.sqrt(Math.sqrt(q/this.abuf.length)*9))}
   else if(this.local)target=0.35+0.25*Math.sin(performance.now()/140)}
  else if(this.mode==='think')target=0.18+0.12*Math.sin(performance.now()/260);
  this.lv+=(target-this.lv)*(target>this.lv?0.55:0.14);
  g.style.setProperty('--lv',this.lv.toFixed(3));this.raf=requestAnimationFrame(()=>this.frame())},
 chime(kind){if(kind==='none'&&!PREFS.sounds)return;try{const A=actx();if(A.state==='suspended')A.resume();const t0=A.currentTime+0.01,g=A.createGain();g.connect(A.destination);g.gain.value=0;
  const notes=kind==='wake'?[[660,0,.11],[990,.09,.16]]:[[520,0,.12],[390,.1,.16]];
  for(const [f,s,l] of notes){const o=A.createOscillator();o.type='sine';o.frequency.value=f;o.connect(g);o.start(t0+s);o.stop(t0+s+l+.04);g.gain.setValueAtTime(0,t0+s);g.gain.linearRampToValueAtTime(.08,t0+s+.015);g.gain.exponentialRampToValueAtTime(.0005,t0+s+l)}}catch(e){}},
 // ---------- helpers ----------
 join(chunks){const n=chunks.reduce((a,c)=>a+c.length,0),o=new Float32Array(n);let i=0;for(const c of chunks){o.set(c,i);i+=c.length}return o},
 wav(pcm){const n=pcm.length,b=new ArrayBuffer(44+n*2),v=new DataView(b),s=(o,x)=>{for(let i=0;i<x.length;i++)v.setUint8(o+i,x.charCodeAt(i))};
  s(0,'RIFF');v.setUint32(4,36+n*2,true);s(8,'WAVE');s(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);s(36,'data');v.setUint32(40,n*2,true);
  for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.max(-1,Math.min(1,pcm[i]))*32767,true);
  const u=new Uint8Array(b);let str='';for(let i=0;i<u.length;i+=0x8000)str+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(str)},
 // drop what is left of "Hey Thaleon" at the start of what was written down
 // "Hey" must really be there: "Thaleon" alone, or a look-alike like "Italian", doesn't count
 NAME:/^(?:t?h?a+l+[ae]*[iy]?[oa]n|t?h?al+ion|th?e ?lion|a lion|leon|tally ?on|thalia|italian|d[ae]l[ei]?on|talon)\b/i,
 afterWake(s){const w=String(s||'').trim().split(/\s+/).filter(Boolean),plain=x=>x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z]/g,'');
  for(let i=0;i<Math.min(w.length,10);i++){const a=plain(w[i]),next=w.slice(i+1).join(' ').replace(/^[\s,.!?…-]+/,'');
   const strong=/^(hey|hee|hei|hej|ehi|ehy|hay|heey|heyy|hej)$/.test(a)||(a==='he'&&/[éè]/i.test(w[i])),weak=/^(he|hi|eh|ei|ok|okay|a)$/.test(a);
   if(strong||(weak&&Hey.NAME.test(next)))return Hey.clean(w.slice(i).join(' '));
   if(i<1&&/^(?:t?h?a+l+[ae]*[iy]?[oa]n|t?h?al+ion)\b/i.test(w.join(' ')))return Hey.clean(w.join(' '))}   // speech to text sometimes drops a quick "hey"
  return null},
 clean(s){s=String(s||'').trim().replace(/^[\s,.!?…-]+/,'');
  s=s.replace(/^((hey|hé|hee|hei|hej|ehi|ehy|hay|heey|heyy|hi|ey|a|ok(ay)?)[\s,.!-]*)?(t?h?al+e?[iy]?[oa]n|leon|lion|t?h?al+ion|the lion|tally on|taleon|thalia|italian)\b[\s,.!?…-]*/i,'');
  return s.replace(/^[\s,.!?…-]+/,'').trim()},
 speakable(s){return String(s||'').replace(/```[\s\S]*?```/g,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/https?:\/\/\S+/g,'').replace(/[*_#`>|~]+/g,'')
  .replace(/^\s*[-•]\s+/gm,'').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu,'').replace(/\s*°\s*C\b/g,' '+t('degrees')).replace(/(\d)\s*km\/h\b/g,'$1 '+t('kilometres per hour')).replace(/\n{2,}/g,'. ').replace(/\n/g,', ').replace(/\s{2,}/g,' ').replace(/([.!?])\s*\./g,'$1').trim()},
 sentences(s){const raw=s.split(/(?<=[.!?…])\s+/),out=[];for(const x of raw){if(out.length&&(out[out.length-1].length<40||x.length<12)&&out[out.length-1].length+x.length<260)out[out.length-1]+=' '+x;else out.push(x)}
  return out.flatMap(x=>x.length<=300?[x]:x.match(/.{1,280}(\s|$)/g)).map(x=>x.trim()).filter(Boolean)},
 status(){const el=$('#heyst');if(!el)return;
  el.textContent=this.err||(this.st==='off'?(this.enabled()?t('Starting…'):t('Off')):!this.ready?t('Getting ready…'):this.paused()?t('Paused during calls and dictation.'):t('Listening for “Hey Thaleon”.'));
  el.classList.toggle('red',!!this.err)}};
setInterval(()=>Hey.tick(),2000);
document.addEventListener('keydown',()=>{try{if(ACX&&ACX.state==='suspended')ACX.resume()}catch(e){}},{passive:true});

/* ---------- Settings > Thaleon ---------- */
function sThaleon(w){
 const vrow=([id,name,g,acc])=>'<button class="item thvoice'+(Hey.voice()===id?' on':'')+'" type="button" data-v="'+esc(id)+'">'+I(Hey.voice()===id?'check':'sound')+'<span class="t"><b>'+esc(name)+'</b><small>'+t(g==='f'?'Female voice':'Male voice')+(acc?' · '+t(acc):'')+'</small></span><span class="ibtn thplay" role="button" tabindex="0" data-p="'+esc(id)+'" aria-label="'+esc(t('Listen'))+'">'+I('play')+'</span></button>';
 w.innerHTML='<div class="group"><div class="gt">Hey Thaleon</div>'+
  '<label class="item">'+I('mic')+'<span class="t"><b>'+t('Listen for “Hey Thaleon”')+'</b><small>'+t('Say “Hey Thaleon” while Paul2 is open, then ask anything. The phrase is recognised on this device: nothing is sent until you say it.')+'</small><small id="heyst" class="heyst"></small></span>'+sw('hey',Hey.enabled())+'</label>'+
  '<div class="item">'+I('info')+'<span class="t"><small>'+(IOS?t('On iPhone and iPad it listens while Paul2 is open on the screen. When the phone is locked, use “Hey Siri, Thaleon” (below).'):t('On a computer it keeps listening while Paul2 is open, also in a tab in the background.'))+'</small><small class="thtry">'+t('Try: “Hey Thaleon, good morning”, “Hey Thaleon, call Anna”, “Hey Thaleon, play Coldplay” or “Hey Thaleon, what’s the weather in Brussels?”')+'</small><small class="thtry">'+t('It works all over the app: “open News”, “send Anna: I’m on my way”, “any new messages?”, “what’s the news?”, “explain this” on a News story, “answer” when a call rings, “set a timer for 10 minutes”, “dark mode”, “speak slower”.')+'</small></span></div>'+
  '<label class="item">'+I('sun')+'<span class="t"><b>'+t('Light around the screen')+'</b><small>'+t('A blue light runs around the edge while you talk to Thaleon and while it answers.')+'</small></span>'+sw('thglowsw',Hey.glowOn())+'</label></div>'+
  '<div class="group"><div class="gt">'+t('Thaleon’s voice')+'</div>'+Hey.voices().map(vrow).join('')+
  '<div class="item">'+I('sound')+'<span class="t"><b>'+t('Speed')+'</b></span>'+seg('thspd',[[0.88,t('Slower')],[1,t('Normal')],[1.12,t('Faster')]],[0.88,1,1.12].reduce((a,b)=>Math.abs(b-Hey.speed())<Math.abs(a-Hey.speed())?b:a))+'</div>'+
  '<p class="hint" style="padding:6px 16px 12px">'+t('Voices are made with Piper, an open speech engine, from recordings that may be used freely.')+(LANG==='fr'?' SIWIS (CC BY 4.0).':LANG==='it'&&Hey.voice().includes('serena')?' Serena: MLS (CC BY 4.0).':'')+'</p></div>'+
  '<div class="group"><div class="gt">'+t('Hey Siri, Thaleon')+'</div><button class="item" type="button" id="thsiri">'+I('phone')+'<span class="t"><b>'+t('Ask Thaleon from a locked iPhone')+'</b><small>'+t('A shortcut lets you say “Hey Siri, Thaleon” and ask, without opening Paul2.')+'</small></span>'+I('chev','chev')+'</button></div>';
 Hey.status();
 $('#hey').onchange=async e=>{const on=e.target.checked;if(on){e.target.checked=false;heySetup()}else{await Hey.setOn(false)}};
 $('#thglowsw').onchange=e=>savePrefs({thglow:e.target.checked});
 w.querySelectorAll('.thvoice').forEach(b=>b.onclick=e=>{const p=e.target.closest('[data-p]');if(p){e.preventDefault();return Hey.sample(p.dataset.p,p)}
  savePrefs({thvoice:Object.assign({},PREFS.thvoice||{},{[LANG]:b.dataset.v})});sThaleon(w);Hey.sample(b.dataset.v)});
 wireSeg('thspd',v=>savePrefs({thspeed:+v}));
 $('#thsiri').onclick=siriSetup}
// Switching it on is one short setup: the microphone, the voice, the light.
function heySetup(){
 const el=sheet('<div class="thsetup"><h3>Hey Thaleon</h3><p>'+t('Three quick steps, then just say “Hey Thaleon”.')+'</p>'+
  '<ol class="thsteps"><li><b>'+t('Microphone')+'</b><span>'+t('Paul2 listens for the phrase on this device only.')+'</span><button class="btn sm" type="button" id="thmic">'+I('mic','s')+t('Allow')+'</button></li>'+
  '<li><b>'+t('Thaleon’s voice')+'</b><span>'+t('Tap a name to hear it.')+'</span><div class="thvs">'+Hey.voices().map(([id,name])=>'<button type="button" class="chip'+(Hey.voice()===id?' on':'')+'" data-v="'+esc(id)+'">'+esc(name)+'</button>').join('')+'</div></li>'+
  '<li><b>'+t('Light around the screen')+'</b><span>'+t('A blue light while you talk and while Thaleon answers.')+'</span>'+sw('thglow2',Hey.glowOn())+'</li></ol>'+
  '<div class="btns"><button class="btn ghost" type="button" data-no>'+t('Cancel')+'</button><button class="btn" type="button" id="thdone" disabled>'+t('Turn on')+'</button></div></div>',{x:false});
 const done=el.querySelector('#thdone'),mic=el.querySelector('#thmic');
 const ready=()=>{mic.classList.add('ok');mic.innerHTML=I('check','s')+t('Allowed');done.disabled=false};
 mic.onclick=async()=>{const ok=await Hey.setOn(true);if(ok)ready();else toast(Hey.err||t('Allow the microphone to use “Hey Thaleon”.'))};
 el.querySelectorAll('.thvs [data-v]').forEach(b=>b.onclick=()=>{el.querySelectorAll('.thvs .chip').forEach(x=>x.classList.toggle('on',x===b));savePrefs({thvoice:Object.assign({},PREFS.thvoice||{},{[LANG]:b.dataset.v})});Hey.sample(b.dataset.v)});
 el.querySelector('#thglow2').onchange=e=>savePrefs({thglow:e.target.checked});
 el.querySelector('[data-no]').onclick=()=>{closeSheet();Hey.setOn(false);refreshThaleonPage()};
 done.onclick=()=>{closeSheet();toast(t('Say “Hey Thaleon” to start.'));refreshThaleonPage()}}
function refreshThaleonPage(){const w=$('#sp');if(w&&ROUTE.view==='settings'&&ROUTE.id==='thaleon')sThaleon(w)}
// "Hey Siri, Thaleon": a personal key for a Shortcut, so a locked iPhone can ask Thaleon (answers are read out by Siri)
async function siriSetup(){
 const el=sheet('<h3>'+t('Hey Siri, Thaleon')+'</h3><p>'+t('Apple doesn’t let apps listen while an iPhone is locked, so this uses a Siri Shortcut that asks Thaleon for you.')+'</p><div id="thkey" class="thkey"><button class="btn" type="button" id="thnewkey">'+t('Make my Siri key')+'</button></div>'+
  '<ol class="thsteps siri"><li>'+t('Open the Shortcuts app and tap +. Name the shortcut “Thaleon”.')+'</li><li>'+t('Add the action “Dictate Text”.')+'</li><li>'+t('Add “Get Contents of URL” with this address, Method POST, Request Body JSON, and two text fields: key = your Siri key, q = Dictated Text.')+'<code>https://api.paul2.org/api/p2/thaleon/siri</code></li><li>'+t('Add “Speak Text” with the Contents of URL.')+'</li><li>'+t('Say “Hey Siri, Thaleon”, then ask.')+'</li></ol>'+
  '<p class="hint">'+t('Anyone with the key can ask Thaleon as you, so keep it private. Making a new key stops the old one.')+'</p>',{x:true});
 el.querySelector('#thnewkey').onclick=e=>busy(e.target,async()=>{try{const r=await req('/api/p2/thaleon/siri-key',{body:{}});
  el.querySelector('#thkey').innerHTML='<code class="k">'+esc(r.key)+'</code><button class="btn sm" type="button" id="thcopy">'+I('copy','s')+t('Copy')+'</button>';
  el.querySelector('#thcopy').onclick=()=>{navigator.clipboard?.writeText(r.key);toast(t('Copied'))}}catch(er){toast(er.status===404?t('This arrives with the next server update.'):er.message)}})}
