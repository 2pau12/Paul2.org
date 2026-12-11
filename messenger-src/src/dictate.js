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

const Dict={rec:null,on:false,base:'',fin:'',
 ok:()=>!!SR,
 async start(ta,btn){if(this.on)return this.stop();
  if(!SR){toast(t('This browser can’t do dictation. Try Chrome, Edge or Safari.'));return}
  const r=new SR();r.lang='en-US';r.continuous=true;r.interimResults=true;r.maxAlternatives=1;
  try{if(SR.available&&'processLocally' in r&&await SR.available({langs:['en-US'],processLocally:true})==='available')r.processLocally=true}catch(e){}
  this.rec=r;this.on=true;this.fin='';const s=ta.selectionStart??ta.value.length;this.base=[ta.value.slice(0,s),ta.value.slice(ta.selectionEnd??s)];
  btn.classList.add('rec');btn.setAttribute('aria-label',t('Stop dictation'));ta.classList.add('dict');
  const show=(interim)=>{const mid=cleanSpeech(this.fin+' '+interim);const pre=this.base[0],post=this.base[1];
   ta.value=pre+(pre&&!/\s$/.test(pre)&&mid?' ':'')+mid+(post&&mid&&!/^\s/.test(post)?' ':'')+post;ta.dispatchEvent(new Event('input'))};
  r.onresult=e=>{if(this.skip)return;let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const x=e.results[i];if(x.isFinal)this.fin+=' '+x[0].transcript;else interim+=' '+x[0].transcript}show(interim)};
  r.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed')toast(t('Allow the microphone to use dictation.'));else if(e.error==='network')toast(t('Dictation needs an internet connection.'));else if(e.error!=='no-speech'&&e.error!=='aborted')toast(t('Dictation stopped. Try again.'))};
  r.onend=()=>{this.on=false;btn.classList.remove('rec');btn.setAttribute('aria-label',t('Dictate (English)'));ta.classList.remove('dict');if(!this.skip)show('');this.skip=false;this.rec=null;ta.focus()};
  try{r.start();if(!LS.get('p2m-dict-tip')){LS.set('p2m-dict-tip',1);toast(t('Speak in English. Tap the microphone again when you’re done.'))}}catch(e){r.onend()}},
 stop(skip){if(!this.rec)return;this.skip=!!skip;try{skip?this.rec.abort():this.rec.stop()}catch(e){}}};
