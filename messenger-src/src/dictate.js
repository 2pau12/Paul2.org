/* ================= dictation (in the app's language): talk, and the text appears cleaned up ================= */
// Uses the browser's own speech recognition (on the device when the browser can, otherwise the
// browser maker's speech service). Afterwards we tidy it up: no "um"/"uh", no stutters or repeated
// words, spoken punctuation ("comma", "question mark", "new line") and capitals.
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const SRLANG=()=>({en:'en-US',nl:'nl-NL',fr:'fr-FR',de:'de-DE',ro:'ro-RO',it:'it-IT'})[LANG]||'en-US';
/* live loudness bars in the message box while dictating (newest bar on the right, like a voice memo).
   With a microphone stream we measure the real sound. Android's speech engine needs the microphone for
   itself, so there the bars jump each time it hears words instead. */
const Wave={el:null,lv:[],raf:0,an:null,src:null,own:null,kickv:0,sm:0,
 async start(ta,stream){this.stop();const box=ta.closest('.box');if(!box)return;const el=this.el=document.createElement('div');el.className='dwave';el.setAttribute('aria-hidden','true');
  box.appendChild(el);box.classList.add('dwon');this.ta=ta;this.lv=[];this.sm=0;
  if(!stream&&!/Android/i.test(navigator.userAgent)&&navigator.mediaDevices)try{stream=this.own=await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){}
  if(this.el!==el){if(this.own){this.own.getTracks().forEach(x=>x.stop());this.own=null}return}
  if(stream)try{const A=actx();A.resume&&A.resume();this.src=A.createMediaStreamSource(stream);this.an=A.createAnalyser();this.an.fftSize=1024;this.src.connect(this.an);this.buf=new Float32Array(this.an.fftSize)}catch(e){this.an=null}
  let last=0;const tick=now=>{if(this.el!==el)return;this.raf=requestAnimationFrame(tick);

   const n=Math.max(8,Math.floor((el.clientWidth+3)/6));if(el.children.length!==n){el.innerHTML='<i></i>'.repeat(n);while(this.lv.length<n)this.lv.unshift(0);this.lv=this.lv.slice(-n)}
   if(now-last<70)return;last=now;
   let v;if(this.an){this.an.getFloatTimeDomainData(this.buf);let q=0;for(const x of this.buf)q+=x*x;v=Math.min(1,Math.pow(Math.sqrt(q/this.buf.length)*5,.8))}else{this.kickv*=.8;v=this.kickv*(.7+Math.random()*.3)}
   this.sm=this.sm*.35+v*.65;this.lv.push(this.sm);this.lv.shift();
   const bars=el.children;for(let i=0;i<bars.length;i++)bars[i].style.height=(3+Math.round(this.lv[i]*22))+'px'};
  this.raf=requestAnimationFrame(tick)},
 kick(){this.kickv=.55+Math.random()*.45},
 stop(){cancelAnimationFrame(this.raf);if(this.src)try{this.src.disconnect()}catch(e){}this.src=this.an=null;if(this.own){this.own.getTracks().forEach(x=>x.stop());this.own=null}
  if(this.el){const b=this.el.parentNode;this.el.remove();if(b)b.classList.remove('dwon')}this.el=null}};
function cleanSpeech(s){s=' '+String(s||'')+' ';
 // spoken punctuation (Italian: "virgola", "punto interrogativo", "a capo" ...)
 if(LANG==='it')s=s.replace(/\s+(nuovo paragrafo)\s+/gi,'\n\n').replace(/\s+(a capo|nuova riga)\s+/gi,'\n')
  .replace(/\s+punto interrogativo\b/gi,'?').replace(/\s+punto esclamativo\b/gi,'!').replace(/\s+virgola\b/gi,',').replace(/\s+due punti\b/gi,':')
  .replace(/\s+punto(?=\s*(?:\n|$))/gi,'.');
 s=s.replace(/\s+(new paragraph)\s+/gi,'\n\n').replace(/\s+(new line|next line)\s+/gi,'\n')
  .replace(/\s+(question mark)\b/gi,'?').replace(/\s+(exclamation (?:mark|point))\b/gi,'!')
  .replace(/\s+(full stop|period)(?=\s*(?:\n|$))/gi,'.').replace(/\s+full stop\b/gi,'.').replace(/\s+comma\b/gi,',').replace(/\s+colon\b/gi,':');
 // filler sounds
 s=s.replace(/(^|[\s,])(?:u+m+|u+h+m*|a+h+|h+m+|m+h*m+|e+h+m*)(?=[\s,.?!]|$)[,]?/gi,'$1');
 if(LANG==='en')s=s.replace(/(^|[\s,])(?:e+r+m+|e+r+)(?=[\s,.?!]|$)[,]?/gi,'$1');
 // "w- want", "I- I"  -> keep the full word
 s=s.replace(/\b([a-z]{1,4})-\s+(?=\1)/gi,'');
 // stutters: the same word or two words said again ("I I I want", "can you can you")
 for(let i=0;i<3;i++){s=s.replace(/\b(\w+(?:'\w+)?)(?:[\s,]+\1\b)+/gi,'$1').replace(/\b(\w+\s+\w+)(?:[\s,]+\1\b)+/gi,'$1')}
 s=s.replace(/[ \t]+/g,' ').replace(/\s+([,.?!:])/g,'$1').replace(/([,.?!:])(?=\w)/g,'$1 ').replace(/,{2,}/g,',').replace(/^[\s,]+|[\s,]+$/g,'');
 if(LANG==='en')s=s.replace(/\bi\b/g,'I').replace(/\bi'(m|ll|ve|d)\b/gi,"I'$1");
 s=s.replace(/(^|[.?!]\s+|\n)([a-z])/g,(m,a,b)=>a+b.toUpperCase());
 return s.trim()}

// Phones (iPhone Safari above all) end recognition on their own after a pause, a few seconds, or a
// short glitch. We keep listening until the person taps the mic again: each time the browser stops,
// the text so far is kept and a new round starts straight away.
// iPhone/iPad (and browsers without speech recognition): Apple's engine keeps cutting out inside web
// and home-screen apps, so there we record the audio and our own server writes it down (open Whisper
// model, in the app's language). The recording is never stored.
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const CANREC=!!(window.MediaRecorder&&navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);
// Independent short previews keep the final, continuous recording intact.
function speechPreview(stream,opts,active,request,display){
 let closed=false,timer,rec,chain=Promise.resolve(),pending=0,parts=[];
 function chunk(){
  if(closed||!active())return;
  try{
   const clip=rec=new MediaRecorder(stream,opts),data=[];
   clip.ondataavailable=ev=>{if(ev.data?.size)data.push(ev.data)};
   clip.onstop=()=>{
    if(closed||!active()||!data.length||pending>=2)return;
    const blob=new Blob(data,{type:clip.mimeType});
    if(blob.size<800||blob.size>750000)return;
    pending++;
    chain=chain.then(async()=>{
     if(closed||!active())return;
     const audio=await new Promise((ok,no)=>{const reader=new FileReader();reader.onerror=no;
      reader.onload=()=>ok(reader.result.split(',')[1]);reader.readAsDataURL(blob)});
     if(closed||!active())return;
     const result=await request(audio);
     if(!closed&&active()&&result.text?.trim()){parts.push(result.text.trim());display(parts.join(' '))}
    }).catch(()=>{}).finally(()=>pending--)
   };
   clip.start();
   timer=setTimeout(()=>{if(!closed&&clip.state==='recording'){clip.stop();chunk()}},4000)
  }catch(_){/* Some devices support only one recorder. Keep the final recording. */}
 }
 chunk();
 return ()=>{closed=true;clearTimeout(timer);if(rec?.state==='recording')rec.stop()}
}
const Rec={active:false,busy:false,mr:null,stream:null,timer:0,skip:false,ph:'',
 async toggle(ta,btn){if(this.busy)return;if(this.active)return this.stop();
  // iPhone home-screen apps ask for the microphone every time it is opened again, so we keep it for a few
  // minutes after dictating (muted in between) and only then let it go
  clearTimeout(this.idle);let stream=this.keep&&this.keep.getAudioTracks().some(x=>x.readyState==='live')?this.keep:null;if(stream)stream.getAudioTracks().forEach(x=>x.enabled=true);
  else try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});this.keep=stream}
  catch(e){toast(t('Allow the microphone to use dictation.'));return}
  const types=['audio/mp4','audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus'];const type=types.find(x=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(x));
  let mr;try{mr=type?new MediaRecorder(stream,{mimeType:type}):new MediaRecorder(stream)}catch(e){try{mr=new MediaRecorder(stream)}catch(e2){stream.getTracks().forEach(x=>x.stop());toast(t('This browser can’t do dictation. Try Chrome, Edge or Safari.'));return}}
  const chunks=[];this.mr=mr;this.ta=ta;this.btn=btn;this.stream=stream;this.active=true;this.skip=false;Dict.on=true;this.ph=ta.placeholder;
  mr.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
  mr.onstop=()=>this.done(new Blob(chunks,{type:mr.mimeType||type||'audio/mp4'}),ta,btn);
  mr.start();Wave.start(ta,stream);
  const preview=this.preview=document.createElement('div');preview.className='speechpreview';preview.setAttribute('aria-live','polite');
  ta.after(preview);
  this.endPreview=speechPreview(stream,type?{mimeType:type}:{},()=>this.active&&this.mr===mr&&ta.isConnected,
   audio=>req('/api/p2/stt',{body:{audio,lang:LANG,preview:true}}),
   text=>{preview.textContent=cleanSpeech(text);preview.scrollTop=preview.scrollHeight});
  btn.classList.add('rec');btn.setAttribute('aria-label',t('Stop dictation'));ta.placeholder=t('Listening…');
  toast(t('Paul2 transcribes audio as you speak and checks it again when you stop.'))
  this.timer=setTimeout(()=>this.stop(),60000)},
 release(){clearTimeout(this.idle);if(this.active)return;if(this.keep)this.keep.getTracks().forEach(x=>x.stop());this.keep=null},
 stop(skip){if(!this.active)return;this.endPreview?.();this.active=false;this.skip=!!skip;clearTimeout(this.timer);try{this.mr.stop()}catch(e){this.done(new Blob([]),this.ta,this.btn)}},
 async done(blob,ta,btn){this.endPreview?.();this.preview?.remove();Dict.on=false;Wave.stop();if(this.stream){this.stream.getAudioTracks().forEach(x=>x.enabled=false);this.stream=null}clearTimeout(this.idle);this.idle=setTimeout(()=>this.release(),IOS?300000:15000);btn.classList.remove('rec');btn.setAttribute('aria-label',t('Dictate'));
  if(this.skip){ta.placeholder=this.ph;return}
  if(blob.size<800){ta.placeholder=this.ph;toast(t('Nothing was recorded. Check that Paul2 may use the microphone, then try again.'));return}
  this.busy=true;btn.classList.add('busy');ta.placeholder=t('Writing it down…');
  try{const b64=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]||'');r.onerror=no;r.readAsDataURL(blob)});
   const r=await req('/api/p2/stt',{body:{audio:b64,lang:LANG}});const mid=cleanSpeech(r.text||'');
   if(!mid)toast(t('I didn’t catch any words. Speak a bit louder or closer to the phone.'));
   else if(ta.isConnected){const s=ta.selectionStart??ta.value.length,en=ta.selectionEnd??s,pre=ta.value.slice(0,s),post=ta.value.slice(en);
    const ins=(pre&&!/\s$/.test(pre)?' ':'')+mid+(post&&!/^\s/.test(post)?' ':'');ta.value=pre+ins+post;const c=(pre+ins).length;ta.setSelectionRange(c,c);ta.dispatchEvent(new Event('input'));ta.focus()}}
  catch(e){toast(e.status===404?t('Dictation isn’t switched on yet. Try again a bit later.'):e.message)}
  finally{this.busy=false;btn.classList.remove('busy');ta.placeholder=this.ph}}};

const Dict={rec:null,on:false,want:false,base:['',''],done:'',ta:null,btn:null,fails:0,
 srv:()=>CANREC&&(IOS||!SR),
 ok:()=>!!SR||CANREC,
 async start(ta,btn){if(this.srv())return Rec.toggle(ta,btn);if(this.on||this.want)return this.stop();
  if(!SR){toast(t('This browser can’t do dictation. Try Chrome, Edge or Safari.'));return}
  this.ta=ta;this.btn=btn;this.want=true;this.on=true;this.done='';this.fails=0;this.skip=false;this.last=Date.now();
  const s=ta.selectionStart??ta.value.length;this.base=[ta.value.slice(0,s),ta.value.slice(ta.selectionEnd??s)];
  btn.classList.add('rec');btn.setAttribute('aria-label',t('Stop dictation'));ta.classList.add('dict');Wave.start(ta,null);
  if(!LS.get('p2m-dict-tip')){LS.set('p2m-dict-tip',1);toast(t('Speak now. Tap the microphone again when you’re done.'))}
  this.round()},
 show(cur){const ta=this.ta;if(!ta)return;const mid=cleanSpeech(this.done+' '+cur);const pre=this.base[0],post=this.base[1];
  ta.value=pre+(pre&&!/\s$/.test(pre)&&mid?' ':'')+mid+(post&&mid&&!/^\s/.test(post)?' ':'')+post;ta.dispatchEvent(new Event('input'));ta.scrollTop=ta.scrollHeight},
 async round(){if(!this.want)return;const r=new SR();r.lang=SRLANG();r.continuous=true;r.interimResults=true;r.maxAlternatives=1;
  try{if(SR.available&&'processLocally' in r&&await SR.available({langs:[SRLANG()],processLocally:true})==='available')r.processLocally=true}catch(e){}
  if(!this.want)return;
  let text='',started=Date.now(),heard=false,fatal=false;this.rec=r;
  // rebuild from all results each time: iPhone repeats earlier results, so appending would double words
  r.onresult=e=>{if(this.skip)return;heard=true;Wave.kick();this.last=Date.now();let f='',x='';for(let i=0;i<e.results.length;i++){const q=e.results[i];if(q.isFinal)f+=' '+q[0].transcript;else x+=' '+q[0].transcript}text=f+' '+x;this.show(text)};
  r.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'){fatal=true;toast(t('Allow the microphone to use dictation.'))}else if(e.error==='network'){fatal=true;toast(t('Dictation needs an internet connection.'))}};
  r.onend=()=>{if(this.rec===r)this.rec=null;if(text.trim())this.done+=' '+text;
   if(this.want&&!fatal&&Date.now()-this.last<30000){this.fails=heard||Date.now()-started>1500?0:this.fails+1;
    if(this.fails<6){setTimeout(()=>this.round(),this.fails?300:60);return}toast(t('Dictation stopped. Try again.'))}
   this.finish()};
  try{r.start()}catch(e){this.rec=null;this.fails++;if(this.fails<6)setTimeout(()=>this.round(),300);else this.finish()}},
 finish(){Wave.stop();const ta=this.ta,btn=this.btn;this.want=false;this.on=false;this.rec=null;
  if(btn){btn.classList.remove('rec');btn.setAttribute('aria-label',t('Dictate'))}
  if(ta){ta.classList.remove('dict');if(!this.skip)this.show('');ta.focus()}this.skip=false},
 stop(skip){if(Rec.active)return Rec.stop(skip);if(!this.want&&!this.rec)return;this.skip=!!skip;this.want=false;const r=this.rec;
  if(r){try{skip?r.abort():r.stop()}catch(e){this.finish()}}else this.finish()}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)Rec.release()});
