/* ================= dictation (English): talk, and the text appears cleaned up ================= */
// Uses the browser's own speech recognition (on the device when the browser can, otherwise the
// browser maker's speech service). Afterwards we tidy it up: no "um"/"uh", no stutters or repeated
// words, spoken punctuation ("comma", "question mark", "new line") and capitals.
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
function cleanSpeech(s){s=' '+String(s||'')+' ';
 // spoken punctuation
 s=s.replace(/\s+(new paragraph)\s+/gi,'\n\n').replace(/\s+(new line|next line)\s+/gi,'\n')
  .replace(/\s+(question mark)\b/gi,'?').replace(/\s+(exclamation (?:mark|point))\b/gi,'!')
  .replace(/\s+(full stop|period)(?=\s*(?:\n|$))/gi,'.').replace(/\s+full stop\b/gi,'.').replace(/\s+comma\b/gi,',').replace(/\s+colon\b/gi,':');
 // filler sounds
 s=s.replace(/(^|[\s,])(?:u+m+|u+h+m*|e+r+m+|e+r+|a+h+|h+m+|m+h*m+|e+h+)(?=[\s,.?!]|$)[,]?/gi,'$1');
 // "w- want", "I- I"  -> keep the full word
 s=s.replace(/\b([a-z]{1,4})-\s+(?=\1)/gi,'');
 // stutters: the same word or two words said again ("I I I want", "can you can you")
 for(let i=0;i<3;i++){s=s.replace(/\b(\w+(?:'\w+)?)(?:[\s,]+\1\b)+/gi,'$1').replace(/\b(\w+\s+\w+)(?:[\s,]+\1\b)+/gi,'$1')}
 s=s.replace(/[ \t]+/g,' ').replace(/\s+([,.?!:])/g,'$1').replace(/([,.?!:])(?=\w)/g,'$1 ').replace(/,{2,}/g,',').replace(/^[\s,]+|[\s,]+$/g,'');
 s=s.replace(/\bi\b/g,'I').replace(/\bi'(m|ll|ve|d)\b/gi,"I'$1");
 s=s.replace(/(^|[.?!]\s+|\n)([a-z])/g,(m,a,b)=>a+b.toUpperCase());
 return s.trim()}

// Phones (iPhone Safari above all) end recognition on their own after a pause, a few seconds, or a
// short glitch. We keep listening until the person taps the mic again: each time the browser stops,
// the text so far is kept and a new round starts straight away.
const Dict={rec:null,on:false,want:false,base:['',''],done:'',ta:null,btn:null,fails:0,
 ok:()=>!!SR,
 async start(ta,btn){if(this.on||this.want)return this.stop();
  if(!SR){toast(t('This browser can’t do dictation. Try Chrome, Edge or Safari.'));return}
  this.ta=ta;this.btn=btn;this.want=true;this.on=true;this.done='';this.fails=0;this.skip=false;this.last=Date.now();
  const s=ta.selectionStart??ta.value.length;this.base=[ta.value.slice(0,s),ta.value.slice(ta.selectionEnd??s)];
  btn.classList.add('rec');btn.setAttribute('aria-label',t('Stop dictation'));ta.classList.add('dict');
  if(!LS.get('p2m-dict-tip')){LS.set('p2m-dict-tip',1);toast(t('Speak in English. Tap the microphone again when you’re done.'))}
  this.round()},
 show(cur){const ta=this.ta;if(!ta)return;const mid=cleanSpeech(this.done+' '+cur);const pre=this.base[0],post=this.base[1];
  ta.value=pre+(pre&&!/\s$/.test(pre)&&mid?' ':'')+mid+(post&&mid&&!/^\s/.test(post)?' ':'')+post;ta.dispatchEvent(new Event('input'))},
 async round(){if(!this.want)return;const r=new SR();r.lang='en-US';r.continuous=true;r.interimResults=true;r.maxAlternatives=1;
  try{if(SR.available&&'processLocally' in r&&await SR.available({langs:['en-US'],processLocally:true})==='available')r.processLocally=true}catch(e){}
  if(!this.want)return;
  let text='',started=Date.now(),heard=false,fatal=false;this.rec=r;
  // rebuild from all results each time: iPhone repeats earlier results, so appending would double words
  r.onresult=e=>{if(this.skip)return;heard=true;this.last=Date.now();let f='',x='';for(let i=0;i<e.results.length;i++){const q=e.results[i];if(q.isFinal)f+=' '+q[0].transcript;else x+=' '+q[0].transcript}text=f+' '+x;this.show(text)};
  r.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'){fatal=true;toast(t('Allow the microphone to use dictation.'))}else if(e.error==='network'){fatal=true;toast(t('Dictation needs an internet connection.'))}};
  r.onend=()=>{if(this.rec===r)this.rec=null;if(text.trim())this.done+=' '+text;
   if(this.want&&!fatal&&Date.now()-this.last<30000){this.fails=heard||Date.now()-started>1500?0:this.fails+1;
    if(this.fails<6){setTimeout(()=>this.round(),this.fails?300:60);return}toast(t('Dictation stopped. Try again.'))}
   this.finish()};
  try{r.start()}catch(e){this.rec=null;this.fails++;if(this.fails<6)setTimeout(()=>this.round(),300);else this.finish()}},
 finish(){const ta=this.ta,btn=this.btn;this.want=false;this.on=false;this.rec=null;
  if(btn){btn.classList.remove('rec');btn.setAttribute('aria-label',t('Dictate (English)'))}
  if(ta){ta.classList.remove('dict');if(!this.skip)this.show('');ta.focus()}this.skip=false},
 stop(skip){if(!this.want&&!this.rec)return;this.skip=!!skip;this.want=false;const r=this.rec;
  if(r){try{skip?r.abort():r.stop()}catch(e){this.finish()}}else this.finish()}};
