/* ================= Hey Thaleon: talk to Thaleon hands-free, on phones and computers =================
   Say "Hey Thaleon" while Paul2 is open, then ask. The phrase is recognised on this device
   (vendor/thaleon/wake-worker.js, made by thaleon-wake/): no sound leaves the device until it hears it.
   Then the question is written down by Paul2's own server (/api/p2/stt, open Whisper model), answered in
   the normal Thaleon chat (AI.send) and read out in Thaleon's voice (/api/p2/thaleon/tts: open Piper voices
   whose training data allows commercial use). A blue light runs around the edge of the screen while you
   talk and while Thaleon answers, and goes away when it's done.
   Hey Thaleon is switched on per device (a phone and a computer can differ); the voice and the light
   follow the account (PREFS.thvoice, PREFS.thspeed). While it listens and talks, a pill at the bottom shows the words
   and blue bars that move with the voice (Paul2 picked it on Dec 21 instead of the light around the screen). */

// Thaleon's voices, per app language: [model, name, 'f'|'m', accent]. Only voices on Piper's commercial-use list.
const TH_VOICES={
 en:[['en_US-joe-medium','Joe','m'],['en_US-kathleen-medium','Kathleen','f'],['en_US-norman-medium','Norman','m'],['en_US-kristin-medium','Kristin','f'],
  ['en_US-john-medium','John','m'],['en_GB-cori-high','Cori','f','British'],['en_US-mike-medium','Mike','m'],['en_US-ljspeech-high','LJ','f']],
 nl:[['nl_NL-pim-medium','Pim','m'],['nl_BE-nathalie-medium','Nathalie','f','Flemish'],['nl_NL-ronnie-medium','Ronnie','m'],['nl_BE-rdh-medium','Rdh','m','Flemish'],['nl_NL-alex-medium','Alex','m']],
 fr:[['fr_FR-siwis-medium','Siwis','f']],
 de:[['de_DE-thorsten-medium','Thorsten','m'],['de_DE-kerstin-medium','Kerstin','f']],
 ro:[['ro_RO-mihai-medium','Mihai','m']],
 it:[['it_IT-paola-medium','Paola','f'],['it_IT-serena-medium','Serena','f']]};
const TH_WAKE_V='3';   // 3: second wake word "BingBing" (Paul2, Dec 21)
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
 voices(){return TH_VOICES[LANG]||TH_VOICES.en},
 voice(lang){lang=lang||LANG;const v=(PREFS.thvoice||{})[lang],l=TH_VOICES[lang]||TH_VOICES.en;return l.some(x=>x[0]===v)?v:l[0][0]},
 LANGS6:['en','nl','fr','de','ro','it'],
 speed(){const s=+PREFS.thspeed;return s>=0.8&&s<=1.25?s:1},
 // ---------- switching on and off ----------
 async setOn(on){if(!meId())return;this.blocked=false;LS.set('p2m-hey-'+meId(),!!on);if(on){const ok=await this.start();if(!ok){LS.set('p2m-hey-'+meId(),false);return false}}else this.stop();this.status();return true},
 // Paul2 (Dec 21): don't keep asking for the microphone. It starts only while Paul2 is on the screen, and after
 // "Don't Allow" it waits until it's switched on again in Settings instead of asking again every few seconds.
 // Paul2 (Dec 21, Windows app): "it worked once and then it stopped". Whatever hangs (a voice that never says it's
 // done, a request that never answers, the sound card going to sleep), it heals itself here every 2 s.
 tick(){this.heal();const want=this.enabled()&&me()?.verified&&!document.querySelector('.thsetup');if(want&&this.st==='off'&&!this.starting&&!this.blocked&&!document.hidden)this.auto();else if(!want)this.hideTap();else if(!want&&this.st!=='off'&&!document.querySelector('.thsetup'))this.stop()},
 // Paul2 (Dec 21, iPhone): "every time I go onto the website it asks for mic perms". Safari keeps the microphone only
 // when it's set to Allow in Website Settings; otherwise it asks on every visit (a Home Screen app on every launch).
 // So on iPhone and iPad it starts listening by itself only when the microphone is allowed for good (or was already
 // allowed in this visit). Otherwise nothing pops up: the pill offers "Tap to start" and the question comes only
 // after that tap. Computers start by themselves as before (Paul2, Dec 21: "hey thaleon doesnt work on pc").
 async micState(){try{return (await navigator.permissions.query({name:'microphone'})).state||''}catch(e){return ''}},
 async auto(){if(this.asking)return;this.asking=true;
  try{const s=await this.micState();
   if(this.st!=='off'||this.starting||this.blocked||document.hidden)return;
   if(s==='denied'){this.blocked=true;this.err=t('Allow the microphone to use “Hey Thaleon”.');this.status();return}
   // a computer's browser keeps "Allow" for good after the first time, so there it simply starts (and asks once)
   if(s==='granted'||this.okVisit||!IOS){this.hideTap();await this.start();return}
   this.waitTap=true;this.status();if(!this.tapShown)this.tapOffer()}
  finally{this.asking=false}},
 tapOffer(){this.show('tap',t('Tap to start “{w}”',{w:Hey.wordName()}));const p=$('#thpill');if(!p)return;this.tapShown=true;
  p.onclick=e=>{if(e.target.closest('.thx')){this.hideTap();return}this.tapStart()};
  clearTimeout(this.tt);this.tt=setTimeout(()=>this.hideTap(),12000)},
 hideTap(){clearTimeout(this.tt);const p=$('#thpill');if(p&&this.mode==='tap'){p.onclick=null;this.show(null)}},
 async tapStart(){this.blocked=false;this.hideTap();const ok=await this.start();
  if(ok&&IOS&&!LS.get('p2m-hey-tip'))setTimeout(()=>{LS.set('p2m-hey-tip',1);toast(navigator.standalone?t('iPhone asks for the microphone each time you open Paul2 from the Home Screen. That’s Apple’s rule for web apps. In Safari it can be allowed for good: open paul2.org, tap the page menu next to the address, then Website Settings, Microphone, Allow.'):t('To stop iPhone asking for the microphone each time: tap the page menu next to the address, then Website Settings, Microphone, Allow.'),9000)},600)},
 async start(){if(this.ctx)return true;this.starting=true;this.err='';
  try{
   if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode||!window.Worker||!window.WebAssembly){this.err=t('This browser can’t listen for “Hey Thaleon”. Try Chrome, Edge or Safari.');return false}
   let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}
   catch(e){this.err=t('Allow the microphone to use “Hey Thaleon”.');if(e&&e.name==='NotAllowedError')this.blocked=true;return false}
   const A=actx();try{if(A.state==='suspended')await A.resume()}catch(e){}
   if(!Hey.mod){Hey.mod=URL.createObjectURL(new Blob([TH_WORKLET],{type:'text/javascript'}));await A.audioWorklet.addModule(Hey.mod)}
   const src=A.createMediaStreamSource(stream),node=new AudioWorkletNode(A,'p2-th-mic',{numberOfInputs:1,numberOfOutputs:1}),mute=A.createGain();mute.gain.value=0;
   src.connect(node);node.connect(mute);mute.connect(A.destination);node.port.onmessage=e=>this.audio(e.data);
   const w=new Worker('/vendor/thaleon/wake-worker.js?v='+TH_WAKE_V);
   w.onmessage=e=>this.fromWorker(e.data);w.onerror=()=>{this.err=t('“Hey Thaleon” couldn’t start on this device.');this.status()};
   w.postMessage({type:'init',v:TH_WAKE_V});
   Object.assign(this,{ctx:A,stream,node,srcNode:src,mute,worker:w,st:'idle',pre:[],hits:0,lastAudio:Date.now(),okVisit:true,waitTap:false});
   stream.getAudioTracks().forEach(tr=>tr.onended=()=>{this.stop();if(this.enabled())setTimeout(()=>this.tick(),1500)});
   return true}
  finally{this.starting=false;this.status()}},
 stop(){this.end(true);try{this.node&&this.node.disconnect();this.srcNode&&this.srcNode.disconnect();this.mute&&this.mute.disconnect()}catch(e){}
  if(this.stream)this.stream.getTracks().forEach(x=>x.stop());if(this.worker)this.worker.terminate();
  Object.assign(this,{ctx:null,stream:null,node:null,worker:null,st:'off',ready:false});this.status()},
 heal(){const now=Date.now();
  if(['listen','think','speak'].includes(this.st)&&this.since&&now-this.since>(this.st==='think'?150000:40000))this.end();   // stuck: back to listening for the phrase
  if(this.ctx&&this.st!=='off'){
   if(this.ctx.state!=='running')try{this.ctx.resume()}catch(e){}
   // the browser keeps sound off until the first click on the page (Chrome, Opera GX): no sound comes in, so offer the tap
   if(this.ctx.state==='suspended'&&!document.hidden){this.lastAudio=now;this.waitTap=true;this.status();if(!this.tapShown&&this.st==='idle')this.tapOffer();return}
   if(this.waitTap&&this.ctx.state==='running'){this.waitTap=false;this.hideTap();this.status()}
   const tr=this.stream&&this.stream.getAudioTracks()[0];
   if(this.lastAudio&&now-this.lastAudio>12000&&!document.hidden||tr&&tr.readyState==='ended'){this.lastAudio=0;this.stop()}}},   // the microphone went quiet: start it again (tick does)
 // Paul2 (Dec 21): BingBing also works in a call. Only dictation pauses it, and on iPhone and iPad a call too (there a
 // second microphone could take the microphone away from the call).
 paused(){return (typeof Dict!=='undefined'&&Dict.on)||IOS&&typeof inCall==='function'&&inCall()},
 // ---------- audio in ----------
 audio(d){const {pcm,rms}=d;this.lastAudio=Date.now();this.rms=rms;
  if(this.st==='idle'){
   if(rms<this.nf*2.5)this.nf=this.nf*0.97+rms*0.03;
   this.pre.push(pcm);if(this.pre.length>25)this.pre.shift();   // the last 2 s: the wake phrase itself, checked again by speech to text
   if(!this.paused()&&this.ready)this.worker.postMessage({type:'audio',pcm:pcm.slice()});
   return}
  if(this.st==='speak')return this.barge(pcm,rms);
  if(this.st!=='listen')return;
  this.rec.push(pcm);this.mic=rms;this.k++;
  const th=Math.max(0.012,this.nf*3.5),n=this.rec.length-this.n0;
  // right after the wake phrase, its last sound isn't the question yet: people say "Hey Thaleon", wait for the
  // chime, then ask (Paul2, Dec 21: "hey thaleon doesnt work on pc"). Before, that pause ended the turn.
  if(rms>th){if(!this.verify||this.k>5)this.voiced++;this.quiet=0}else this.quiet++;
  if(!this.started&&this.voiced>=2){this.started=true;this.s0=this.rec.length}
  if(this.started&&this.quiet>=(this.endQuiet||12))return this.heard();
  if(!this.started){if(!this.verify&&this.rec.length>10)this.rec.shift();   // before you start talking only the last 0.8 s is kept (no wake word to keep)
   if((this.verify?n:this.k)>=(this.talking?250:75))this.end();   // nothing said within 6 s (20 s in conversation mode)
   return}
  if(this.rec.length-this.s0>=150)return this.heard()},   // 12 s at most, from when you started talking (before, 12 s of silence in
                                                          // conversation mode went to speech to text, which can make up words)
 fromWorker(d){
  if(d.type==='ready'){this.ready=true;this.status();return}
  if(d.type==='error'){this.err=t('“Hey Thaleon” couldn’t start on this device.');this.status();return}
  if(d.type!=='score'||this.st!=='idle')return;
  const th=+LS.get('p2m-hey-th')||0.5;
  let sc=d.s,w=d.w||'thaleon';
  if(d.all){sc=0;for(const [k,v] of Object.entries(d.all))if(Hey.wordOk(k)&&v>sc){sc=v;w=k}}else if(!Hey.wordOk(w))sc=0;   // only the chosen wake word
  d={s:sc};this.heardWord=w;
  this.hits=d.s>=th?this.hits+1:0;
  if(d.s>=Math.min(0.9,th+0.3)||this.hits>=2)this.wake()},
 // ---------- one conversation turn ----------
 // Paul2 (Dec 21): it woke up when nobody said "Hey Thaleon". So a wake is first checked in silence: the last
 // 2 s (the phrase itself) go to speech to text, and only when those words are "Hey Thaleon" does the chime
 // sound and the pill show. Meanwhile it keeps recording, so nothing said right after the phrase is lost.
 wake(){if(this.st!=='idle'||this.paused())return;if(AI.wait)return;
  this.worker.postMessage({type:'reset'});this.hits=0;const tok=++this.token,pre=this.pre.slice();
  this.listen(pre,true,true);this.pre=[];
  this.check=(async()=>{let ok=true;
   let heard=null;try{const r=await req('/api/p2/stt',{body:{audio:Hey.wav(Hey.join(pre)),lang:LANG,preview:true}});heard=String(r.text||'').trim();ok=Hey.afterWake(heard,true)!==null}catch(e){}   // can't check: let the question decide
   this.lastWake={at:Date.now(),text:heard,ok};this.status();   // shown in Settings > Thaleon, to see what it heard
   if(tok!==this.token)return false;
   if(!ok){this.end();return false}
   this.chime('wake');if(this.st==='listen'){this.show('listen',t('Listening…'));if(!this.started)this.n0=this.rec.length}   // the 6 s to start talking count from the chime
   return true})()},
 listen(pre,verify,quiet){this.st='listen';this.since=Date.now();this.rec=pre||[];this.n0=this.rec.length;this.s0=0;this.k=0;this.verify=!!verify;this.voiced=0;this.quiet=0;this.started=false;this.mic=0;
  if(!quiet){this.check=null;this.show('listen',t('Listening…'))}},
 async heard(){let tok=this.token;const pcm=Hey.join(this.rec),held=this.held;this.rec=[];this.st='think';this.since=Date.now();
  let sure=false;if(this.check){if(!(await this.check))return;sure=true}this.check=null;if(tok!==this.token)return;
  this.show('think',t('Thinking…'));
  let text='';
  let heardHey=true;
  try{const r=await req('/api/p2/stt',{body:{audio:Hey.wav(pcm),lang:'auto'}});this.spoken=Hey.LANGS6.includes(r.lang)?r.lang:LANG;this.replyLang=null;if(this.verify){text=Hey.afterWake(r.text);heardHey=text!==null;if(!heardHey&&sure){text=Hey.clean(r.text||'');heardHey=true}}else text=Hey.clean(r.text||'')}
  catch(e){if(tok!==this.token)return;if(held){this.held=null;return this.goOn()}this.fail(e.message);return}
  if(tok!==this.token)return;
  // talked over Thaleon: nothing clear, or only Thaleon's own voice coming back, and it goes on where it stopped
  if(held){this.held=null;
   if(!text||text.length<2||Hey.echo(text,this.saying)){this.bk=Math.min(3,(this.bk||1)*1.4);return this.goOn()}
   this.bk=Math.max(1,(this.bk||1)/1.2);tok=++this.token;this.stopVoice();this.extra=null}
  if(!heardHey)return this.end();   // the words didn't start with "Hey Thaleon" ("Italian food..."): a false wake, stay quiet
  if((!text||text.length<2)&&this.verify&&!this.again){this.again=true;return this.listen()}   // only "Hey Thaleon" so far: now listen for the question
  this.again=false;
  if(!text||text.length<2){this.chime('none');return this.end()}
  this.show('think',text);
  let reply='';try{reply=await this.handle(text)}catch(e){reply=e.message||t('Something went wrong.')}
  if(tok!==this.token)return;
  if(reply)await this.say(reply,tok);
  if(tok!==this.token)return;
  if(/[?？]\s*$/.test(reply||'')){this.extra=null;this.chime('wake');return this.listen()}   // Thaleon asked something back
  // conversation mode (Paul2, Dec 21): after the answer it keeps listening, no "Hey Thaleon" needed, until "stop"
  if(Hey.talkOn()&&!Hey.STOP.test(text)){if(this.extra)this.keep=this.extra;this.extra=null;this.talking=true;return this.listen()}
  const extra=this.extra||this.keep;this.extra=null;this.keep=null;this.end();if(extra)this.offer(extra)},
 talkOn(){return !!PREFS.thtalk},
 // Paul2 (Dec 21): "bingbing works better than thalon so use bing bing as default". Settings > Thaleon > Wake word.
 word(){return ['bingbing','thaleon','both'].includes(PREFS.thword)?PREFS.thword:'both'},   // both work; the app shows BingBing
 wordOk(w){const c=Hey.word();return c==='both'||c===w},
 wordName(){return Hey.word()==='thaleon'?'Hey Thaleon':'BingBing'},
 // what ends a conversation: "stop", "stop listening", "that's all", "bye"... in the six languages
 STOP:/^(?:(?:ok(?:ay)?|thanks?|thank you|bedankt|merci|danke|mulțumesc|multumesc|grazie)[\s,.!]*)?(?:stop(?:\s+listening)?|stopp?(?:en)?|stop met luisteren|hou op|cancel|never ?mind|nothing|be quiet|that'?s (?:all|it)|bye|goodbye|see you|dat is alles|dat was het|laat maar|doei|arr[eê]te(?:\s+d'écouter)?|c'est tout|au revoir|laisse tomber|hör auf(?:\s+zuzuhören)?|das war'?s|tschüss|abbrechen|gata|ajunge|asta e tot|la revedere|nu mai asculta|basta|smetti(?:\s+di ascoltare)?|è tutto|arrivederci|annulla)[\s.!]*$/iu,
 // a link or places go with the answer: the pill stays for a few seconds, a tap opens them
 offer({label,run}){const p=$('#thpill');if(!p)return;const tok=this.token;
  p.className='thpill on done';p.querySelector('.tx').textContent=label;
  const go=e=>{if(e.target.closest('.thx'))return;p.onclick=null;this.show(null);run()};p.onclick=go;
  clearTimeout(this.ot);this.ot=setTimeout(()=>{if(tok===this.token&&/ done/.test(p.className)){p.onclick=null;this.show(null)}},8000)},
 fail(msg){this.chime('none');this.show('think',msg||t('Something went wrong.'));clearTimeout(this.ft);this.ft=setTimeout(()=>{if(this.st==='think')this.end()},2600)},
 end(off){const keep=this.keep;this.keep=null;this.talking=false;this.held=null;this.bg=null;this.token++;this.check=null;this.again=false;this.replyLang=null;this.spoken=null;clearTimeout(this.ft);clearTimeout(this.ot);const pp=$('#thpill');if(pp)pp.onclick=null;if(typeof HeyApp!=='undefined')HeyApp.pending=null;this.stopVoice();this.rec=[];if(this.st!=='off'&&!off)this.st=this.ctx?'idle':'off';this.show(null);if(keep&&!off)this.offer(keep)},
 // a timer going off: three chimes, then Thaleon says it (also when "Hey Thaleon" is switched off)
 async announce(text){if(this.st!=='idle'&&this.st!=='off')return;const tok=++this.token;
  for(let i=0;i<3;i++){this.chime('wake');await new Promise(r=>setTimeout(r,700))}
  if(tok!==this.token)return;await this.say(text,tok);if(tok===this.token)this.end()},
 // what was said -> what Thaleon says back
 async handle(text){
  // the rest of the app first: tabs, messages, News, calls, settings, timers (voice-app.js), then the Map (places.js)
  const app=await HeyApp.run(text);if(app!=null)return app;
  if(typeof Places!=='undefined'&&Places.voice){const r=await Places.voice(text);if(r!=null)return r}
  if(typeof ThChess!=='undefined'){const r=await ThChess.voice(text);if(r!=null)return r}   // "let's play chess": a game against Thaleon (chess-thaleon.js)
  if(/^(stop|cancel|never ?mind|nothing|be quiet|that'?s all|stopp?en?|annuleer|laat maar|arr[eê]te|annule|laisse tomber|hör auf|abbrechen|vergiss es|gata|anulează|las[ăa]|basta|annulla|lascia stare)[.!]*$/i.test(text)||Hey.STOP.test(text))return '';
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
  // News and Plan commands open their own screen with a preview to save; everything else is answered where you are
  if(typeof Hub!=='undefined'&&Hub.command(text))return '';
  if(typeof Cal!=='undefined'&&Cal.command(text))return t('Have a look at the screen.');
  const am=await this.ask(text,this.spoken);if(!am)return '';if(this.spoken&&this.spoken!==LANG)this.replyLang=this.spoken;
  if(am.places?.length||am.acts?.length)this.extra={label:t('Tap to see it in Thaleon'),run:()=>go('#/a/ai')};
  return am.say||Hey.weatherSpeech(am.plain||'')||t('Something went wrong.')},
 // Paul2 (Dec 21): asking Thaleon doesn't switch to the Thaleon tab. The question and answer are saved in the
 // Thaleon chat (read them there later), the answer is said out loud and shown in the pill.
 async ask(text,lang){if(!me()?.verified||AI.wait)return null;lang=lang||LANG;
  const tier=AI.tier(),pc=tier!=='easy',all=AI.all(),talk=all.filter(m=>!m.err&&!m.doc);
  const hist=talk.slice(pc?-12:-6).map(m=>({r:m.from==='ai'?'a':'u',t:m.plain||''})),lastAI=talk.filter(m=>m.from==='ai').slice(-1)[0];
  const body={q:text,memory:AI.memory(all,text),history:hist,lang,ctx:lastAI&&lastAI.places?{places:lastAI.places,pick:lastAI.pick,asked:!!lastAI.asked}:null,tier,pcOptIn:pc,hasSource:!!lastAI?.src?.url,voice:true};
  const owner=meId();let r;AI.wait=true;
  try{r=await req('/api/p2/ai/ask',{body});
   if(r.need==='loc'){const loc=await AI.where();r=loc?await req('/api/p2/ai/ask',{body:Object.assign(body,{loc})}):{text:t('I need your location for that. Allow it, or tell me the city.')}}}
  catch(e){r={text:e.status===404?t('Thaleon isn’t switched on yet. Try again a bit later.'):e.message,retry:1}}
  finally{AI.wait=false}
  if(owner!==meId())return null;
  const um=AI.msg(meId(),text),am=AI.msg('ai',r.text||'',{mode:r.mode||null,src:r.kind==='source'?lastAI?.src||null:r.src||null,err:r.retry?1:0,acts:r.acts||null,places:r.places||null,pick:r.pick,asked:r.asked?1:0,dir:r.dir,nav:r.nav?1:0});
  AI.push(um);AI.push(am);
  if(CUR?.kind==='a'&&!CUR.loading){CUR.msgs.push(um,am);await Conv.paint();Conv.bottom(true)}
  AI.sync();stat('ai-question','Asked Thaleon',1);
  return Object.assign({},am,{say:typeof r.say==='string'?r.say:''})},
 MORNING:/^(?:good ?morning|morning summary|my morning|(?:my |the |a )?(?:morning |daily )?briefing|brief me|give me (?:my|the) (?:morning )?(?:briefing|summary)|goedemorgen|goeiemorgen|ochtendbriefing|ochtendoverzicht|bonjour|bon matin|(?:mon )?briefing du matin|guten morgen|moin|morgenbriefing|(?:mein )?morgen-briefing|bună dimineața|buna dimineata|bună dimineaţa|rezumatul (?:de )?dimineții|rezumatul diminetii|buongiorno|briefing (?:del mattino|mattutino)|riepilogo del mattino)(?:\s+thaleon)?[.!]*$/iu,
 TODAY:/^(?:what'?s|what is|what do i have|what have i got|do i have anything|anything|wat (?:staat|heb ik|is er)|heb ik|qu'?est-ce que|qu'?ai-je|ai-je|was (?:steht|habe ich|hab ich|ist)|habe ich|ce (?:am|e|este|program)|am ceva|cosa (?:ho|c'è)|che cosa ho|ho qualcosa)\b.*\b(?:today|vandaag|aujourd'hui|heute|azi|astăzi|astazi|oggi|tomorrow|morgen|demain|mâine|maine|domani)\b/iu,
 TOMORROW:/\b(?:tomorrow|morgen|demain|mâine|maine|domani)\b/iu,
 NOTPLAN:/\b(?:weather|weer|météo|meteo|wetter|vremea|vreme|tempo|temperature|temperatuur|news|nieuws|nouvelles|actualités|nachrichten|știri|stiri|notizie)\b/iu,
 // spoken in the Thaleon chat too, so it can be read back
 async local(said,reply,acts){const um=AI.msg(meId(),said),am=AI.msg('ai',reply,acts?{acts}:{});AI.push(um);AI.push(am);
  if(CUR?.kind==='a'&&!CUR.loading){CUR.msgs.push(um,am);await Conv.paint();Conv.bottom(true)}AI.sync();
  return reply},
 // today's events and to-dos, read-only, from the planner (window.P2_FAKE_TODAY only in the local test rig)
 planToday(){return typeof Cal!=='undefined'&&typeof Cal.today==='function'?day=>Cal.today(day):window.P2_FAKE&&window.P2_FAKE_TODAY||null},
 async morning(said,greet,tomorrow){const now=new Date(),h=now.getHours(),out=[],day=new Date(now.getFullYear(),now.getMonth(),now.getDate()+(tomorrow?1:0)),iso=day.getFullYear()+'-'+String(day.getMonth()+1).padStart(2,'0')+'-'+String(day.getDate()).padStart(2,'0');
  if(greet)out.push(t(h<12?'Good morning!':h<18?'Good afternoon!':'Good evening!'));
  if(!tomorrow)out.push(t('It’s {date}.',{date:now.toLocaleDateString(LOC(),{weekday:'long',day:'numeric',month:'long'})}));
  const plan=Hey.planToday();if(plan)try{out.push(this.dayText(await plan(iso),tomorrow))}catch(e){}
  const city=greet&&LS.get('p2m-th-city-'+meId());
  if(city)try{const r=await req('/api/p2/ai/ask',{body:{q:'weather in '+city+' today',history:[],lang:LANG,voice:true}});if(r&&/°C/.test(r.text||''))out.push(r.say||Hey.weatherSpeech(r.text))}catch(e){}
  if(greet&&typeof Brief!=='undefined')try{out.push(...await Brief.more())}catch(e){}   // new messages and the top news (brief.js)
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
 // Spotify only lets its own apps play music by voice, so Thaleon opens Spotify's search and you tap play.
 async music(said,what){const url='https://open.spotify.com/search/'+encodeURIComponent(what.trim());
  this.extra={label:t('Open in Spotify'),run:()=>Hey.spotify(what.trim(),url)};
  return this.local(said,t('Here’s {what} on Spotify. Tap the button to play it.',{what:what.trim()}),[{url,label:t('Open in Spotify')}])},
 // on a phone the Spotify app opens straight on the search (spotify: link); without the app, Spotify's website
 spotify(what,url){if(!matchMedia('(pointer:coarse)').matches)return window.open(url,'_blank','noopener');
  let left=false;const away=()=>{if(document.hidden)left=true};document.addEventListener('visibilitychange',away);
  location.href='spotify:search:'+encodeURIComponent(what);
  setTimeout(()=>{document.removeEventListener('visibilitychange',away);if(!left&&!document.hidden)window.open(url,'_blank','noopener')},1600)},
 // ---------- Thaleon speaks ----------
 async say(text,tok){text=Hey.speakable(text);if(!text)return;this.st='speak';this.show('speak',null);this.saying=text;this.bg=null;
  const parts=Hey.sentences(text);let next=this.tts(parts[0]);
  for(let i=0;i<parts.length;i++){const buf=await next;if(tok!==this.token)return;next=i+1<parts.length?this.tts(parts[i+1]):null;
   // the pill shows the sentence being said, so a question like “Send … to Mila?” can be read too
   this.since=Date.now();if(buf){this.sayText=parts[i];if(!this.held)this.show('speak',parts[i]);await this.play(buf,tok)}else{const rest=parts.slice(i).join(' ');this.sayText=rest;if(!this.held)this.show('speak',rest);await this.speakLocal(rest,tok);return}
   if(tok!==this.token)return}},
 // short answers ("Okay.", "Here’s YouTube.") come back often: kept for this visit, so they're said straight away
 async tts(text){const lang=this.replyLang||LANG,voice=this.voice(lang),speed=this.speed(),key=lang+'|'+voice+'|'+speed+'|'+text,C=this.said||(this.said=new Map());
  if(C.has(key)){const b=C.get(key);C.delete(key);C.set(key,b);return b}
  try{const r=await req('/api/p2/thaleon/tts',{body:{text,lang,voice,speed}});
   if(!r.audio)return null;const b=Uint8Array.from(atob(r.audio),c=>c.charCodeAt(0)),buf=await actx().decodeAudioData(b.buffer);
   if(text.length<=140){C.set(key,buf);if(C.size>60)C.delete(C.keys().next().value)}
   return buf}catch(e){return null}},
 // one sentence in Thaleon's voice. It can be paused (you talked over it) and go on from where it stopped.
 play(buf,tok){return new Promise(res=>{if(tok!==this.token)return res();const p=this.pl={buf,res,off:0,s:null};if(!this.held)this.run(p)})},
 run(p){const A=actx();try{if(A.state==='suspended')A.resume()}catch(e){}
  const s=A.createBufferSource(),an=A.createAnalyser();an.fftSize=1024;s.buffer=p.buf;s.connect(an);an.connect(A.destination);
  const fin=()=>{if(p.s!==s)return;p.s=null;clearTimeout(p.w);if(this.src===s){this.src=null;this.an=null}if(this.pl===p)this.pl=null;p.res()};
  p.s=s;p.at=A.currentTime-p.off;p.w=setTimeout(fin,(p.buf.duration-p.off)*1000+1500);
  this.src=s;this.an=an;this.abuf=new Float32Array(an.fftSize);s.onended=fin;s.start(0,p.off)},
 // before the server has Thaleon's voices (or if it can't be reached): the device's own voice
 speakLocal(text,tok){if(!window.speechSynthesis)return Promise.resolve();const parts=Hey.sentences(text);
  return (async()=>{for(const p of parts){if(tok!==this.token)return;this.since=Date.now();await this.speakOne(p,tok)}})()},
 // (this.dev: the device's voice is talking. Not this.local, which is the method that saves a spoken answer in the chat.)
 speakOne(text,tok){return new Promise(res=>{if(tok!==this.token)return res();
  let done=false;const lp=this.lp={held:!!this.held},fin=()=>{if(done)return;done=true;if(this.lp===lp)this.lp=null;res()};lp.res=fin;
  lp.go=()=>{if(tok!==this.token)return fin();
   const u=new SpeechSynthesisUtterance(text);u.lang=({en:'en-US',nl:'nl-NL',fr:'fr-FR',de:'de-DE',ro:'ro-RO',it:'it-IT'})[this.replyLang||LANG]||SRLANG();u.rate=this.speed();
   let over=false;const ok=()=>{if(over)return;over=true;clearTimeout(w);clearInterval(q);this.dev=false;this.utt=null;if(!lp.held)fin()};   // paused: said again when it goes on
   const w=setTimeout(()=>{try{speechSynthesis.cancel()}catch(e){}ok()},2500+text.length*110/this.speed());
   let seen=false;const q=setInterval(()=>{if(speechSynthesis.speaking)seen=true;else if(seen||!speechSynthesis.pending)ok()},400);
   u.onend=u.onerror=ok;this.utt=u;this.dev=true;speechSynthesis.speak(u)};
  if(!lp.held)lp.go()})},
 stopVoice(){const p=this.pl;this.pl=null;if(p){const s=p.s;p.s=null;clearTimeout(p.w);if(s)try{s.onended=null;s.stop()}catch(e){}p.res()}this.src=null;this.an=null;
  const lp=this.lp;this.lp=null;if(this.dev||lp){try{speechSynthesis.cancel()}catch(e){}this.dev=false}if(lp)lp.res()},
 // ---------- talking over Thaleon ----------
 // Paul2 (Dec 21): "when it talks and you say something, it stops talking and then listens to what you have to say
 // and then does what you just said". The microphone keeps going while Thaleon talks. A voice clearly louder than
 // Thaleon's own voice coming back through the speakers pauses it and is written down: if it was nothing (a cough,
 // Thaleon's own words), Thaleon goes on from where it stopped. Always on, no setting (Paul2: Settings must stay simple);
 // after a few false stops it gets less sensitive by itself (this.bk). PREFS.thbarge===false would switch it off.
 bargeOn(){return PREFS.thbarge!==false},
 barge(pcm,rms){let b=this.bg;if(!b||b.tok!==this.token)b=this.bg={tok:this.token,pre:[],win:[],n:0};
  b.pre.push(pcm);if(b.pre.length>8)b.pre.shift();   // the start of what you said
  if(!this.bargeOn()||this.paused()||this.held)return;
  // how loud Thaleon's voice comes back into the microphone: learnt in the first half second of it talking
  if(this.voiceOn()){b.win.push(rms);if(b.win.length>44)b.win.shift()}
  const w=b.win.slice(0,-4).sort((x,y)=>x-y);if(w.length<6)return;
  const th=Math.max(this.dev?0.03:0.02,this.nf*5,w[Math.floor(w.length*0.8)]*2.2)*(this.bk||1);
  b.n=rms>th?b.n+1:Math.max(0,b.n-1);
  if(b.n>=3)this.interrupt(b)},   // about a quarter of a second of you talking
 voiceOn(){if(this.dev)return true;if(!this.an||!this.abuf)return false;this.an.getFloatTimeDomainData(this.abuf);let q=0;for(const v of this.abuf)q+=v*v;
  this.oe=Math.max(Math.sqrt(q/this.abuf.length),(this.oe||0)*0.6);return this.oe>0.004},
 interrupt(b){this.bg=null;this.hush();this.held={tok:this.token};
  this.st='listen';this.since=Date.now();this.rec=b.pre.slice(-6);this.n0=0;this.s0=0;this.k=9;this.verify=false;this.voiced=3;this.quiet=0;this.started=true;this.mic=0;this.check=null;
  this.show('listen',t('Listening…'))},
 hush(){const p=this.pl;if(p&&p.s){const s=p.s;p.off=Math.min(p.buf.duration,actx().currentTime-p.at);p.s=null;clearTimeout(p.w);this.src=null;this.an=null;try{s.onended=null;s.stop()}catch(e){}}
  if(this.lp){this.lp.held=true;try{speechSynthesis.cancel()}catch(e){}}},
 // it was nothing: Thaleon goes on, a little before where it stopped
 goOn(){if(!['think','listen'].includes(this.st))return;this.st='speak';this.since=Date.now();this.bg=null;this.show('speak',this.sayText||null);
  const p=this.pl;if(p&&!p.s){p.off=Math.max(0,p.off-0.6);this.run(p)}
  const lp=this.lp;if(lp&&lp.held){lp.held=false;lp.go()}},
 // the words written down are mostly the ones Thaleon is saying: its own voice, not you
 echo(heard,said){if(Hey.STOP.test(heard))return false;const w=x=>String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(y=>y.length>1);
  const h=w(heard),s=new Set(w(said));if(!h.length)return true;return h.filter(x=>s.has(x)).length/h.length>=0.6},
 async sample(id,btn){const v=this.voices().find(x=>x[0]===id);if(!v)return;btn&&btn.classList.add('busy');
  try{const txt=t('Hi, I’m Thaleon. Say “{w}” whenever you need me.',{w:Hey.wordName()});const r=await req('/api/p2/thaleon/tts',{body:{text:txt,lang:LANG,voice:id,speed:this.speed()}}).catch(e=>e);
   if(!r||!r.audio){toast(t('Thaleon’s voices arrive with the next server update.'));return}
   this.stopVoice();const b=Uint8Array.from(atob(r.audio),c=>c.charCodeAt(0));const buf=await actx().decodeAudioData(b.buffer);const tok=++this.token;
   this.show('speak',null,true);await this.play(buf,tok);if(tok===this.token)this.show(null)}
  finally{btn&&btn.classList.remove('busy')}},
 // ---------- the voice pill: the words, and blue bars that move with your voice and Thaleon's ----------
 show(mode,text,quiet){let p=$('#thpill');
  if(!p){document.body.insertAdjacentHTML('beforeend','<div class="thpill" id="thpill" role="status" aria-live="polite"><span class="thsp">'+SPARK+'</span><span class="tx"></span><span class="thwave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><button type="button" class="thx" aria-label="'+esc(t('Stop'))+'">'+I('x')+'</button></div>');
   p=$('#thpill');p.querySelector('.thx').onclick=()=>this.end()}
  if((mode==='tap')!==(this.mode==='tap'))p.querySelector('.thsp').innerHTML=mode==='tap'?I('mic'):SPARK;   // a microphone on "Tap to start"
  this.mode=mode;
  p.className='thpill'+(mode&&!quiet?' on '+mode:'');
  if(text!=null)p.querySelector('.tx').textContent=text;else if(mode==='speak')p.querySelector('.tx').textContent=t('Thaleon is talking…');
  if(mode)this.lift(p);
  if(mode&&!this.raf)this.raf=requestAnimationFrame(()=>this.frame());
  if(!mode)document.removeEventListener('keydown',Hey.esc,true);else document.addEventListener('keydown',Hey.esc,true)},
 // the pill sits just above a typing box at the bottom (Thaleon chat, Plan), never on top of it
 lift(p){let up=0;try{for(const el of document.elementsFromPoint(innerWidth/2,innerHeight-28)){if(el.closest('#thpill'))continue;
   for(let n=el;n&&n!==document.body;n=n.parentElement){const r=n.getBoundingClientRect();if(r.height>240)break;
    if(n.querySelector('textarea,input:not([type=hidden]):not([type=checkbox]):not([type=radio])'))up=Math.max(up,innerHeight-r.top)}   // the whole bar, notes above the box included
   break}
  // in a call (BingBing works there now): above the call buttons, never on top of hang up
  const cb=document.getElementById('cbar');if(cb){const r=cb.getBoundingClientRect();if(r.height&&r.bottom>innerHeight-160)up=Math.max(up,innerHeight-r.top)}}catch(e){}
  p.style.bottom=up?Math.round(up+12)+'px':''},
 esc(e){if(e.key==='Escape'&&Hey.mode){e.preventDefault();Hey.end()}},
 frame(){this.raf=0;const g=$('#thpill');if(!g||!this.mode){this.lv=0;if(g)g.style.setProperty('--lv','0');return}
  let target=0;
  if(this.mode==='listen')target=Math.min(1,Math.sqrt((this.mic||0)*14));
  else if(this.mode==='speak'){if(this.an){this.an.getFloatTimeDomainData(this.abuf);let q=0;for(const v of this.abuf)q+=v*v;target=Math.min(1,Math.sqrt(Math.sqrt(q/this.abuf.length)*9))}
   else if(this.dev)target=0.35+0.25*Math.sin(performance.now()/140)}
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
 // the words before the question must be "Hey Thaleon" (see afterWake)
 NAME:/^(?:t?h?a+l+[ae]*[iy]?[oa]n|t?h?al+ion|th?e ?lion|a lion|leon|tally ?on|thalia|italian|d[ae]l[ei]?on|talon)\b/i,
 // "Hey Thaleon" as speech to text writes it: a hey-word, then a word (or two run together) that sounds like Thaleon.
 // "Hey Taylor", "Hey Sally", "Italian food" and "Thalia" don't count (Paul2: only "Hey Thaleon" may wake it).
 afterWake(s,phrase){const w=String(s||'').trim().split(/\s+/).filter(Boolean),plain=x=>x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z]/g,'');
  const hey=a=>/^(hey|hee|hei|hej|ehi|ehy|hay|heey|heyy|he|hi|eh|ei|ey|ok|okay|a)$/.test(a);
  for(let i=0;i<Math.min(w.length,phrase?6:10);i++){const a=plain(w[i]);
   const th=Hey.wordOk('thaleon'),bb=Hey.wordOk('bingbing');
   if(th&&hey(a)&&Hey.isName(plain(w[i+1]||''),plain(w[i+2]||'')))return Hey.clean(w.slice(i).join(' '));
   if(th&&i===0&&Hey.isName(a,plain(w[1]||''),true))return Hey.clean(w.join(' '))   // speech to text sometimes drops a quick "hey"
   if(bb&&Hey.isBing(a,plain(w[i+1]||'')))return Hey.clean(w.slice(i).join(' '))}
  return null},
 // "BingBing" (Paul2, Dec 21; the default wake word since "bingbing works better"). Written as "BingBing",
 // "Bing Bing", "Bing, bing", "Bing-bing".
 // "Bing" once, "bing bong", "ping pong", "bling bling", "bingo" and "Ben Ben" don't count.
 isBing(a,b){const one='b(?:ing|eng|in+g?)';return new RegExp('^'+one+one+'s?$').test(a)||new RegExp('^'+one+'$').test(a)&&new RegExp('^'+one+'s?$').test(b||'')},
 isName(a,b,strict){const sim=x=>{x=x.replace(/^(?:st|s|i)(?=t?h?al)/,'t').replace(/^th/,'t').replace(/^d/,'t').replace(/ll/g,'l').replace(/y/g,'i');return /^t.*n$/.test(x)?Hey.sim(x,'taleon'):0};   // starts like "Th", ends on "n": not Sally, Galleon, talent
   // Paul2's own "Hey Thaleon" gets written "Hey Stallion" and "Salion" by speech to text (Dec 21), so those count
  const need=strict?0.8:0.65;if(a.length>=4&&sim(a)>=need)return true;
  return !!b&&a.length<=4&&(a+b).length>=6&&sim(a+b)>=need},   // "the leon", "tal eon"
 clean(s){s=String(s||'').trim().replace(/^[\s,.!?…-]+/,'');
  s=s.replace(/^(?:(?:hey|hé|hi|ok(?:ay)?)[\s,.!-]*)?b(?:ing|eng|in+g?)[\s,.!-]*b(?:ing|eng|in+g?)s?\b[\s,.!?…-]*/i,'');   // "BingBing, ..." 
  s=s.replace(/^((hey|hé|hee|hei|hej|ehi|ehy|hay|heey|heyy|hi|ey|a|ok(ay)?)[\s,.!-]*)?(s?t?h?al+e?[iy]?[oa]n|leon|lion|s?t?h?al+ion|the lion|tally on|taleon|thalia|italian)\b[\s,.!?…-]*/i,'');
  return s.replace(/^[\s,.!?…-]+/,'').trim()},
 speakable(s){return String(s||'').replace(/```[\s\S]*?```/g,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/https?:\/\/\S+/g,'').replace(/[*_#`>|~]+/g,'')
  .replace(/^\s*[-•]\s+/gm,'').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu,'').replace(/\s*°\s*C\b/g,' '+t('degrees')).replace(/(\d)\s*km\/h\b/g,'$1 '+t('kilometres per hour')).replace(/\n{2,}/g,'. ').replace(/\n/g,', ').replace(/\s{2,}/g,' ').replace(/([.!?])\s*\./g,'$1').trim()},
 sentences(s){const raw=s.split(/(?<=[.!?…])\s+/),out=[];for(const x of raw){const l=out.length&&out[out.length-1];if(l&&(l.length<40||x.length<12)&&l.length+x.length<(out.length===1?90:260))out[out.length-1]+=' '+x;else out.push(x)}   // the first piece short: Thaleon starts talking sooner
  return out.flatMap(x=>x.length<=300?[x]:x.match(/.{1,280}(\s|$)/g)).map(x=>x.trim()).filter(Boolean)},
 status(){const el=$('#heyst');if(!el)return;
  const tap=(this.st==='off'||this.ctx&&this.ctx.state==='suspended')&&this.enabled()&&this.waitTap&&!this.err;el.classList.toggle('tap',tap);
  el.onclick=tap?e=>{e.preventDefault();e.stopPropagation();this.tapStart()}:null;
  el.textContent=this.err||(tap?t('Tap here to start listening.'):this.st==='off'?(this.enabled()?t('Starting…'):t('Off')):!this.ready?t('Getting ready…'):this.paused()?(typeof Dict!=='undefined'&&Dict.on?t('Paused while you dictate.'):t('Paused during calls and dictation.')):t('Listening for “{w}”.',{w:Hey.wordName()}));
  el.classList.toggle('red',!!this.err);
  // what it heard the last time it woke up (Paul2, Dec 21: "hey thaleon doesnt work on pc"), and a bar that moves with the mic
  const lw=this.lastWake,lt=$('#heylast');
  if(lt){const fresh=lw&&Date.now()-lw.at<600000&&this.st!=='off';lt.hidden=!fresh;
   if(fresh)lt.textContent=lw.text==null?t('Last time: the words couldn’t be checked.'):!lw.text?t('Last time: no clear words.'):lw.ok?t('Last time it heard: “{text}”',{text:lw.text.slice(0,80).replace(/[.!?…]+$/,'')}):t('Last time it heard: “{text}”. That isn’t the wake word, so it stayed quiet.',{text:lw.text.slice(0,80).replace(/[.!?…]+$/,'')})}
  const lv=$('#heylv');if(lv){lv.hidden=!this.ctx||this.st==='off';clearInterval(this.lvT);if(!lv.hidden)this.lvT=setInterval(()=>{const b=$('#heylv i');if(!b){clearInterval(this.lvT);return}b.style.width=Math.min(100,Math.round(Math.sqrt(this.rms||0)*260))+'%'},120)}}};
setInterval(()=>Hey.tick(),2000);
// back after a while (an iPhone app opened again from the background): offer the tap again
document.addEventListener('visibilitychange',()=>{if(document.hidden)Hey.away=Date.now();else if(Hey.away&&Date.now()-Hey.away>300000)Hey.tapShown=false});
document.addEventListener('keydown',()=>{try{if(ACX&&ACX.state==='suspended')ACX.resume()}catch(e){}},{passive:true});

/* ---------- Settings > Thaleon ---------- */
function sThaleon(w){
 const vrow=([id,name,g,acc])=>'<button class="item thvoice'+(Hey.voice()===id?' on':'')+'" type="button" data-v="'+esc(id)+'">'+I(Hey.voice()===id?'check':'sound')+'<span class="t"><b>'+esc(name)+'</b><small>'+t(g==='f'?'Female voice':'Male voice')+(acc?' · '+t(acc):'')+'</small></span><span class="ibtn thplay" role="button" tabindex="0" data-p="'+esc(id)+'" aria-label="'+esc(t('Listen'))+'">'+I('play')+'</span></button>';
 w.innerHTML='<div class="group"><div class="gt">Hey Thaleon</div>'+
  '<label class="item">'+I('mic')+'<span class="t"><b>'+t('Listen for “{w}”',{w:Hey.wordName()})+'</b><small>'+t('Say “{w}” while Paul2 is open, then ask anything. The phrase is recognised on this device: nothing is sent until you say it.',{w:Hey.wordName()})+'</small><small id="heyst" class="heyst"></small><span class="heylv" id="heylv" hidden><i></i></span><small id="heylast" class="heylast" hidden></small></span>'+sw('hey',Hey.enabled())+'</label>'+
  '<div class="item thword">'+I('mic')+'<span class="t"><b>'+t('Wake word')+'</b><div style="margin-top:8px">'+seg('thword',[['bingbing','BingBing'],['thaleon','Hey Thaleon'],['both',t('Both')]],Hey.word())+'</div></span></div>'+
  '<label class="item">'+I('chat')+'<span class="t"><b>'+t('Keep the conversation going')+'</b><small>'+t('After answering, Thaleon keeps listening, so you can ask a follow-up or debate without saying “{w}” again. Say “stop” when you’re done.',{w:Hey.wordName()})+'</small></span>'+sw('thtalk',Hey.talkOn())+'</label>'+
  '<div class="item">'+I('info')+'<span class="t"><small>'+(IOS?t('On iPhone and iPad it listens while Paul2 is open on the screen. When the phone is locked, use “Hey Siri, Thaleon” (below).')+'</small><small class="thtry">'+(navigator.standalone?t('iPhone asks for the microphone each time you open Paul2 from the Home Screen. That’s Apple’s rule for web apps. In Safari it can be allowed for good: open paul2.org, tap the page menu next to the address, then Website Settings, Microphone, Allow.'):t('To stop iPhone asking for the microphone each time: tap the page menu next to the address, then Website Settings, Microphone, Allow.')):t('On a computer it keeps listening while Paul2 is open, also in a tab in the background.'))+'</small><small class="thtry">'+t('Try: “{w}, good morning”, “{w}, call Anna”, “{w}, play Coldplay” or “{w}, what’s the weather in Brussels?”',{w:Hey.wordName()})+'</small><small class="thtry">'+t('It works all over the app: “open News”, “send Anna: I’m on my way”, “any new messages?”, “what’s the news?”, “explain this” on a News story, “answer” when a call rings, “set a timer for 10 minutes”, “dark mode”, “speak slower”.')+'</small></span></div>'+
  '</div>'+
  '<div class="group"><div class="gt">'+t('Thaleon’s voice')+'</div>'+Hey.voices().map(vrow).join('')+
  '<p class="hint" style="padding:6px 16px 12px">'+t('Voices are made with Piper, an open speech engine, from recordings that may be used freely.')+(LANG==='fr'?' SIWIS (CC BY 4.0).':LANG==='it'&&Hey.voice().includes('serena')?' Serena: MLS (CC BY 4.0).':'')+'</p></div>'+
  // the speed has its own row, like Theme and Text size, so the three buttons always fit side by side
  '<div class="group"><div class="gt">'+t('Speed')+'</div><div style="padding:6px 16px 16px">'+seg('thspd',[[0.88,t('Slower')],[1,t('Normal')],[1.12,t('Faster')]],[0.88,1,1.12].reduce((a,b)=>Math.abs(b-Hey.speed())<Math.abs(a-Hey.speed())?b:a))+'</div></div>'+
  '<div class="group"><div class="gt">'+t('Hey Siri, Thaleon')+'</div><button class="item" type="button" id="thsiri">'+I('phone')+'<span class="t"><b>'+t('Ask Thaleon from a locked iPhone')+'</b><small>'+t('A shortcut lets you say “Hey Siri, Thaleon” and ask, without opening Paul2.')+'</small></span>'+I('chev','chev')+'</button></div>';
 Hey.status();
 $('#thtalk').onchange=e=>savePrefs({thtalk:e.target.checked});
 wireSeg('thword',v=>{savePrefs({thword:v});sThaleon(w)});
 $('#hey').onchange=async e=>{const on=e.target.checked;if(on){e.target.checked=false;heySetup()}else{await Hey.setOn(false)}};
 w.querySelectorAll('.thvoice').forEach(b=>b.onclick=e=>{const p=e.target.closest('[data-p]');if(p){e.preventDefault();return Hey.sample(p.dataset.p,p)}
  savePrefs({thvoice:Object.assign({},PREFS.thvoice||{},{[LANG]:b.dataset.v})});sThaleon(w);Hey.sample(b.dataset.v)});
 wireSeg('thspd',v=>savePrefs({thspeed:+v}));
 $('#thsiri').onclick=siriSetup;
 if(typeof Desk!=='undefined')Desk.settings(w)}   // Thaleon anywhere on this PC (desk.js)
// Switching it on is one short setup: the microphone, the voice, the light.
function heySetup(){
 const el=sheet('<div class="thsetup"><h3>Hey Thaleon</h3><p>'+t('Two quick steps, then just say “{w}”.',{w:Hey.wordName()})+'</p>'+
  '<ol class="thsteps"><li><b>'+t('Microphone')+'</b><span>'+t('Paul2 listens for the phrase on this device only.')+'</span><button class="btn sm" type="button" id="thmic">'+I('mic','s')+t('Allow')+'</button></li>'+
  '<li><b>'+t('Thaleon’s voice')+'</b><span>'+t('Tap a name to hear it.')+'</span><div class="thvs">'+Hey.voices().map(([id,name])=>'<button type="button" class="chip'+(Hey.voice()===id?' on':'')+'" data-v="'+esc(id)+'">'+esc(name)+'</button>').join('')+'</div></li>'+
  '</ol>'+
  '<div class="btns"><button class="btn ghost" type="button" data-no>'+t('Cancel')+'</button><button class="btn" type="button" id="thdone" disabled>'+t('Turn on')+'</button></div></div>',{x:false});
 const done=el.querySelector('#thdone'),mic=el.querySelector('#thmic');
 const ready=()=>{mic.classList.add('ok');mic.innerHTML=I('check','s')+t('Allowed');done.disabled=false};
 mic.onclick=async()=>{const ok=await Hey.setOn(true);if(ok)ready();else toast(Hey.err||t('Allow the microphone to use “Hey Thaleon”.'))};
 el.querySelectorAll('.thvs [data-v]').forEach(b=>b.onclick=()=>{el.querySelectorAll('.thvs .chip').forEach(x=>x.classList.toggle('on',x===b));savePrefs({thvoice:Object.assign({},PREFS.thvoice||{},{[LANG]:b.dataset.v})});Hey.sample(b.dataset.v)});
 el.querySelector('[data-no]').onclick=()=>{closeSheet();Hey.setOn(false);refreshThaleonPage()};
 done.onclick=()=>{closeSheet();toast(t('Say “{w}” to start.',{w:Hey.wordName()}));refreshThaleonPage()}}
function refreshThaleonPage(){const w=$('#sp');if(w&&ROUTE.view==='settings'&&ROUTE.id==='thaleon')sThaleon(w)}
// "Hey Siri, Thaleon": a personal key for a Shortcut, so a locked iPhone can ask Thaleon (answers are read out by Siri)
async function siriSetup(){
 const el=sheet('<h3>'+t('Hey Siri, Thaleon')+'</h3><p>'+t('Apple doesn’t let apps listen while an iPhone is locked, so this uses a Siri Shortcut that asks Thaleon for you.')+'</p><div id="thkey" class="thkey"><button class="btn" type="button" id="thnewkey">'+t('Make my Siri key')+'</button></div>'+
  '<ol class="thsteps siri"><li>'+t('Open the Shortcuts app and tap +. Name the shortcut “Thaleon”.')+'</li><li>'+t('Add the action “Dictate Text”.')+'</li><li>'+t('Add “Get Contents of URL” with this address, Method POST, Request Body JSON, and two text fields: key = your Siri key, q = Dictated Text.')+'<span class="thurl"><code>https://api.paul2.org/api/p2/thaleon/siri</code><button class="btn sm line" type="button" id="thcopyurl">'+I('copy','s')+t('Copy')+'</button></span></li><li>'+t('Add “Speak Text” with the Contents of URL.')+'</li><li>'+t('Say “Hey Siri, Thaleon”, then ask.')+'</li></ol>'+
  '<p class="hint">'+t('Anyone with the key can ask Thaleon as you, so keep it private. Making a new key stops the old one.')+'</p>',{x:true});
 el.querySelector('#thcopyurl').onclick=()=>{navigator.clipboard?.writeText('https://api.paul2.org/api/p2/thaleon/siri');toast(t('Copied'))};
 el.querySelector('#thnewkey').onclick=e=>busy(e.target,async()=>{try{const r=await req('/api/p2/thaleon/siri-key',{body:{}});
  el.querySelector('#thkey').innerHTML='<code class="k">'+esc(r.key)+'</code><button class="btn sm" type="button" id="thcopy">'+I('copy','s')+t('Copy')+'</button>';
  el.querySelector('#thcopy').onclick=()=>{navigator.clipboard?.writeText(r.key);toast(t('Copied'))}}catch(er){toast(er.status===404?t('This arrives with the next server update.'):er.message)}})}
