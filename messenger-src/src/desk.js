/* ================= Thaleon anywhere on the PC: Paul2 for Windows (desktop/ in the repo) =================
   Paul2 (Dec 21): "a Jarvis for PC and laptop", "built into the Paul2 app on PC and laptop", "one can turn it on in
   settings". Paul2 for Windows runs this same app in a window that hides to the tray. Switched on in Settings > Thaleon
   ("Thaleon anywhere on this PC"), a shortcut (Alt+Space by default) or "Hey Thaleon" drops a bar down at the top of
   the screen, wherever you are. You talk or type in it. Thaleon can write into the box you were typing in (an email in
   Smartschool, a form), send Paul2 messages, open Spotify's search, pause/skip music, open apps and websites,
   and everything Hey Thaleon already does. Nothing here runs in a normal browser: only when window.p2desk exists
   (desktop/preload-app.js gives it to paul2.org alone).
   Paul2's limits (Dec 21): no moves on chess.com and no Kahoot answers: that's cheating there and gets accounts banned. */
const DW={
 en:{set:'Thaleon anywhere on this PC',setb:'Shortcut and drop-down bar',setd:'Press the shortcut anywhere, even when Paul2 is closed, then talk or type. “Hey Thaleon” opens the same bar.',keyh:'Shortcut',copi:'The Copilot key too',copid:'On laptops that have one.',boot:'Start Paul2 with Windows',bootd:'It waits in the tray, so the shortcut always works.',ollama:'Use the AI model on this PC',ollamad:'Ollama is running here, so writing is faster.',taken:'Another app uses this shortcut. Pick another one.',get:'Get Paul2 for Windows',getd:'Use Thaleon anywhere on your PC with a shortcut, even when Paul2 is closed: it writes in the box you’re in, sends messages, opens apps and plays music.',
  chess:'I won’t play moves for you on chess.com or other chess sites. Using help during a game is cheating there and gets accounts banned. After the game I can help you understand it.',
  quiz:'I won’t answer Kahoot or other quizzes for you. That’s cheating, and they can ban you for it.',
  writing:'Writing…',wrote:'Done. It’s in the box. Check it, then send it yourself.',copied:'It’s on your clipboard. Press Ctrl+V where you want it.',
  pass:'That’s a password box, so I won’t type there.',nowrite:'I couldn’t write that. Try again in a moment.',
  spotify:'Opening {what} in Spotify. Press play.',open:'Opening {what}.',login:'Log in to Paul2 first.',done:'Done.',
  mic:'Allow the microphone for Thaleon in Windows Settings, Privacy, Microphone.'},
 nl:{set:'Thaleon overal op deze pc',setb:'Sneltoets en uitklapbalk',setd:'Druk overal op de sneltoets, ook als Paul2 gesloten is, en praat of typ. “Hey Thaleon” opent dezelfde balk.',keyh:'Sneltoets',copi:'Ook de Copilot-toets',copid:'Op laptops die er een hebben.',boot:'Paul2 starten met Windows',bootd:'Het wacht in het systeemvak, zodat de sneltoets altijd werkt.',ollama:'Het AI-model op deze pc gebruiken',ollamad:'Ollama draait hier, dus schrijven gaat sneller.',taken:'Een andere app gebruikt deze sneltoets. Kies een andere.',get:'Paul2 voor Windows downloaden',getd:'Gebruik Thaleon overal op je pc met een sneltoets, ook als Paul2 gesloten is: het schrijft in het vak waarin je zit, verstuurt berichten, opent apps en speelt muziek.',
  chess:'Ik speel geen zetten voor je op chess.com of andere schaaksites. Hulp tijdens een partij is daar valsspelen en accounts worden ervoor verbannen. Na de partij help ik je die graag begrijpen.',
  quiz:'Ik beantwoord geen Kahoot of andere quizzen voor je. Dat is valsspelen en je kan er voor verbannen worden.',
  writing:'Aan het schrijven…',wrote:'Klaar. Het staat in het vak. Lees het na en verstuur het zelf.',copied:'Het staat op je klembord. Druk op Ctrl+V waar je het wil.',
  pass:'Dat is een wachtwoordvak, daar typ ik niet in.',nowrite:'Dat kon ik niet schrijven. Probeer het zo meteen opnieuw.',
  spotify:'Ik open {what} in Spotify. Druk op afspelen.',open:'Ik open {what}.',login:'Log eerst in bij Paul2.',done:'Klaar.',
  mic:'Sta de microfoon toe voor Thaleon in Windows-instellingen, Privacy, Microfoon.'},
 fr:{set:'Thaleon partout sur ce PC',setb:'Raccourci et barre déroulante',setd:'Appuie sur le raccourci n’importe où, même quand Paul2 est fermé, puis parle ou écris. « Hey Thaleon » ouvre la même barre.',keyh:'Raccourci',copi:'Aussi la touche Copilot',copid:'Sur les portables qui en ont une.',boot:'Lancer Paul2 avec Windows',bootd:'Il attend dans la barre des tâches, donc le raccourci marche toujours.',ollama:'Utiliser le modèle d’IA de ce PC',ollamad:'Ollama tourne ici, donc l’écriture est plus rapide.',taken:'Une autre application utilise ce raccourci. Choisis-en un autre.',get:'Télécharger Paul2 pour Windows',getd:'Utilise Thaleon partout sur ton PC avec un raccourci, même quand Paul2 est fermé : il écrit dans la case où tu es, envoie des messages, ouvre des applis et lance de la musique.',
  chess:'Je ne joue pas de coups pour toi sur chess.com ou d’autres sites d’échecs. Se faire aider pendant une partie, c’est de la triche là-bas et les comptes sont bannis. Après la partie, je peux t’aider à la comprendre.',
  quiz:'Je ne réponds pas aux Kahoot ou autres quiz à ta place. C’est de la triche et tu peux être banni.',
  writing:'J’écris…',wrote:'C’est fait. C’est dans la case. Relis-le, puis envoie-le toi-même.',copied:'C’est dans ton presse-papiers. Appuie sur Ctrl+V là où tu le veux.',
  pass:'C’est une case de mot de passe, je n’écris pas dedans.',nowrite:'Je n’ai pas pu l’écrire. Réessaie dans un instant.',
  spotify:'J’ouvre {what} dans Spotify. Appuie sur lecture.',open:'J’ouvre {what}.',login:'Connecte-toi d’abord à Paul2.',done:'C’est fait.',
  mic:'Autorise le micro pour Thaleon dans Paramètres Windows, Confidentialité, Microphone.'},
 de:{set:'Thaleon überall auf diesem PC',setb:'Tastenkürzel und Ausklappleiste',setd:'Drück das Tastenkürzel irgendwo, auch wenn Paul2 geschlossen ist, und sprich oder tippe. „Hey Thaleon“ öffnet dieselbe Leiste.',keyh:'Tastenkürzel',copi:'Auch die Copilot-Taste',copid:'Auf Laptops, die eine haben.',boot:'Paul2 mit Windows starten',bootd:'Es wartet im Infobereich, damit das Tastenkürzel immer funktioniert.',ollama:'Das KI-Modell auf diesem PC nutzen',ollamad:'Ollama läuft hier, also geht Schreiben schneller.',taken:'Eine andere App nutzt dieses Tastenkürzel. Wähl ein anderes.',get:'Paul2 für Windows herunterladen',getd:'Nutze Thaleon überall auf deinem PC mit einem Tastenkürzel, auch wenn Paul2 geschlossen ist: Es schreibt in das Feld, in dem du bist, schickt Nachrichten, öffnet Apps und spielt Musik.',
  chess:'Ich spiele keine Züge für dich auf chess.com oder anderen Schachseiten. Hilfe während einer Partie ist dort Betrug, und Konten werden dafür gesperrt. Nach der Partie helfe ich dir gern, sie zu verstehen.',
  quiz:'Ich beantworte keine Kahoot- oder anderen Quizfragen für dich. Das ist Betrug, und du kannst dafür gesperrt werden.',
  writing:'Ich schreibe…',wrote:'Fertig. Es steht im Feld. Lies es durch und schick es selbst ab.',copied:'Es ist in deiner Zwischenablage. Drück Strg+V, wo du es haben willst.',
  pass:'Das ist ein Passwortfeld, da tippe ich nichts ein.',nowrite:'Das konnte ich nicht schreiben. Versuch es gleich noch einmal.',
  spotify:'Ich öffne {what} in Spotify. Drück auf Play.',open:'Ich öffne {what}.',login:'Melde dich zuerst bei Paul2 an.',done:'Fertig.',
  mic:'Erlaube das Mikrofon für Thaleon in den Windows-Einstellungen, Datenschutz, Mikrofon.'},
 ro:{set:'Thaleon oriunde pe acest PC',setb:'Scurtătură și bară derulantă',setd:'Apasă scurtătura oriunde, chiar și când Paul2 e închis, apoi vorbește sau scrie. „Hey Thaleon” deschide aceeași bară.',keyh:'Scurtătură',copi:'Și tasta Copilot',copid:'Pe laptopurile care o au.',boot:'Pornește Paul2 odată cu Windows',bootd:'Așteaptă în zona de notificări, ca scurtătura să meargă mereu.',ollama:'Folosește modelul AI de pe acest PC',ollamad:'Ollama rulează aici, deci scrisul merge mai repede.',taken:'Altă aplicație folosește scurtătura asta. Alege alta.',get:'Descarcă Paul2 pentru Windows',getd:'Folosește Thaleon oriunde pe PC cu o scurtătură, chiar și când Paul2 e închis: scrie în căsuța în care ești, trimite mesaje, deschide aplicații și pune muzică.',
  chess:'Nu mut piese pentru tine pe chess.com sau alte site-uri de șah. Ajutorul în timpul unei partide e trișat acolo și conturile sunt blocate. După partidă te ajut cu drag să o înțelegi.',
  quiz:'Nu răspund la Kahoot sau alte quizuri în locul tău. E trișat și poți fi blocat pentru asta.',
  writing:'Scriu…',wrote:'Gata. E în căsuță. Citește-l, apoi trimite-l tu.',copied:'E în clipboard. Apasă Ctrl+V unde vrei.',
  pass:'E o căsuță de parolă, nu scriu acolo.',nowrite:'N-am putut scrie asta. Încearcă din nou imediat.',
  spotify:'Deschid {what} în Spotify. Apasă play.',open:'Deschid {what}.',login:'Mai întâi conectează-te la Paul2.',done:'Gata.',
  mic:'Permite microfonul pentru Thaleon în Setări Windows, Confidențialitate, Microfon.'},
 it:{set:'Thaleon ovunque su questo PC',setb:'Scorciatoia e barra a discesa',setd:'Premi la scorciatoia ovunque, anche quando Paul2 è chiuso, poi parla o scrivi. “Hey Thaleon” apre la stessa barra.',keyh:'Scorciatoia',copi:'Anche il tasto Copilot',copid:'Sui portatili che lo hanno.',boot:'Avvia Paul2 con Windows',bootd:'Aspetta nell’area di notifica, così la scorciatoia funziona sempre.',ollama:'Usa il modello di IA di questo PC',ollamad:'Ollama è attivo qui, quindi la scrittura è più veloce.',taken:'Un’altra app usa questa scorciatoia. Scegline un’altra.',get:'Scarica Paul2 per Windows',getd:'Usa Thaleon ovunque sul PC con una scorciatoia, anche quando Paul2 è chiuso: scrive nella casella in cui sei, manda messaggi, apre app e mette musica.',
  chess:'Non gioco mosse per te su chess.com o altri siti di scacchi. Farsi aiutare durante una partita lì è barare e gli account vengono bannati. Dopo la partita ti aiuto volentieri a capirla.',
  quiz:'Non rispondo a Kahoot o ad altri quiz al posto tuo. È barare e possono bannarti.',
  writing:'Sto scrivendo…',wrote:'Fatto. È nella casella. Rileggilo e poi invialo tu.',copied:'È negli appunti. Premi Ctrl+V dove lo vuoi.',
  pass:'È una casella per la password, lì non scrivo.',nowrite:'Non sono riuscito a scriverlo. Riprova tra un attimo.',
  spotify:'Apro {what} su Spotify. Premi play.',open:'Apro {what}.',login:'Prima accedi a Paul2.',done:'Fatto.',
  mic:'Consenti il microfono per Thaleon in Impostazioni di Windows, Privacy, Microfono.'}};
const dw=(k,o)=>{let s=(DW[LANG]||DW.en)[k]||DW.en[k]||k;for(const x in o||{})s=s.split('{'+x+'}').join(o[x]);return s};

const Desk={on:!!(window.p2desk&&p2desk.on),active:false,cfg:null,ctx:null,ctxWait:null,last:'',lastAt:0,hot:false,typing:false,run:null,
 DOWNLOAD:'https://github.com/2pau12/paul2.org/releases/latest/download/Paul2-Setup.exe',
 LANGNAME:{en:'English',nl:'Dutch',fr:'French',de:'German',ro:'Romanian',it:'Italian'},
 init(){if(!this.on)return;document.documentElement.classList.add('desk');
  // the window is usually hidden in the tray: the page must still count as "on screen", or Hey Thaleon stops listening
  // (only while "Thaleon anywhere on this PC" is on; otherwise the window acts like Paul2 in a browser)
  try{const H=Object.getOwnPropertyDescriptor(Document.prototype,'hidden'),V=Object.getOwnPropertyDescriptor(Document.prototype,'visibilityState');
   Object.defineProperty(Document.prototype,'hidden',{configurable:true,get(){return Desk.active?false:H.get.call(this)}});
   Object.defineProperty(Document.prototype,'visibilityState',{configurable:true,get(){return Desk.active?'visible':V.get.call(this)}})}catch(e){}
  const apply=c=>{if(!c)return;this.cfg=c;this.active=!!c.bar;document.documentElement.classList.toggle('deskbar',this.active);refreshThaleonPage()};
  p2desk.get().then(apply).catch(()=>{});p2desk.on('cfg',apply);
  p2desk.on('go',h=>{if(typeof h==='string'&&h.startsWith('#/'))go(h)});
  Hey.endQuiet=9;   // faster (Paul2, Dec 21): 0.7 s of quiet ends the question instead of 1 s
  const show=Hey.show.bind(Hey),handle=Hey.handle.bind(Hey),offer=Hey.offer.bind(Hey),wake=Hey.wake.bind(Hey),say=Hey.say.bind(Hey),end=Hey.end.bind(Hey);
  Hey.show=(mode,text,quiet)=>{show(mode,text,quiet);if(this.active)this.mirror(mode,text,quiet)};
  Hey.wake=()=>{if(!this.active)return wake();if(!Hey.enabled())return;const was=Hey.st;wake();if(was==='idle'&&Hey.st==='listen'){this.ctx=null;this.ctxWait=p2desk.context().then(c=>this.ctx=c).catch(()=>null)}};
  Hey.say=async(text,tok)=>{this.last=Hey.speakable(text);const r=await say(text,tok);this.lastAt=Date.now();return r};
  Hey.offer=o=>{if(this.active){this.run=o.run;p2desk.bar({mode:'done',text:o.label,offer:o.label,keep:8000})}offer(o)};
  Hey.end=off=>{end(off);this.after()};
  Hey.handle=async text=>{const before=location.hash;text=this.tidyAsk(text);
   let r=this.active?await this.handle(text):null;if(r==null)r=await handle(text);
   if(this.active&&location.hash!==before&&r!==t('Sent.'))p2desk.showApp();   // (a message sent by voice doesn't need the window)   // "open my chats", "show the news": the app window comes up
   return r};
  p2desk.on('hotkey',()=>this.hotkey());
  p2desk.on('ctx',c=>{this.ctx=c;if(this.ctxRes)this.ctxRes(c)});
  p2desk.on('typing',()=>{this.typing=true;if(Hey.st==='listen'){Hey.token++;Hey.st=Hey.ctx?'idle':'off';Hey.rec=[];this.after()}});
  p2desk.on('typed',text=>this.typed(text));
  p2desk.on('cancel',()=>{this.typing=false;Hey.end()});
  p2desk.on('offer',()=>{const r=this.run;this.run=null;if(!(r&&r.noApp))p2desk.showApp();if(r)r()});
  // screen control: each step it takes keeps the turn alive; the morning briefing on the day's first use
  p2desk.on('pcstep',()=>{Hey.since=Date.now()});
  p2desk.on('morning',()=>{if(typeof DeskPC!=='undefined')DeskPC.morning()});
  p2desk.on('hey',on=>Hey.setOn(!!on));
  // the bars in the drop-down move with your voice and with Thaleon's
  let lv=0;setInterval(()=>{const m=Hey.mode;if(!m||!this.active){lv=0;return}let x=0;
   if(m==='listen')x=Math.min(1,Math.sqrt((Hey.mic||0)*14));
   else if(m==='speak'){if(Hey.an&&Hey.abuf){Hey.an.getFloatTimeDomainData(Hey.abuf);let q=0;for(const v of Hey.abuf)q+=v*v;x=Math.min(1,Math.sqrt(Math.sqrt(q/Hey.abuf.length)*9))}else if(Hey.local)x=0.35+0.25*Math.sin(performance.now()/140)}
   else if(m==='think')x=0.18+0.12*Math.sin(performance.now()/260);
   lv+=(x-lv)*(x>lv?0.55:0.14);p2desk.lv(+lv.toFixed(3))},40);
  // the tray menu shows whether Hey Thaleon is on; a call while the window is hidden brings it up
  let sent='',ring=false;setInterval(()=>{const s=JSON.stringify({hey:!!Hey.enabled(),user:!!me()});if(s!==sent){sent=s;p2desk.state(JSON.parse(s))}
   const inc=typeof CALL!=='undefined'&&!!CALL.inc;if(inc&&!ring)p2desk.showApp();ring=inc},1000)},
 // the drop-down shows what the in-app pill would show
 mirror(mode,text,quiet){if(mode==='tap')return;
  if(!mode||quiet){if(this.typing)return;
   if(this.last&&Date.now()-this.lastAt<4000){const s=this.last;this.last='';p2desk.bar({mode:'done',text:s,keep:Math.min(12000,3000+s.length*40)});return}
   p2desk.bar({mode:null});return}
  p2desk.bar({mode,text:text!=null?String(text):mode==='speak'?t('Thaleon is talking…'):mode==='listen'?t('Listening…'):undefined})},
 // the shortcut: listen straight away (no "Hey Thaleon" needed); typing in the bar stops the listening
 async hotkey(){if(!this.active)return;this.typing=false;this.ctx=null;this.ctxWait=new Promise(r=>{this.ctxRes=r;setTimeout(()=>r(null),1800)});
  if(!me()?.verified){p2desk.bar({mode:'done',text:dw('login'),keep:4000});p2desk.showApp();return}
  Hey.end();
  if(!Hey.ctx){this.hot=true;const ok=await Hey.start();if(!ok){p2desk.bar({mode:'done',text:Hey.err||dw('mic'),keep:6000});return}}
  if(this.typing)return;
  Hey.token++;Hey.chime('wake');Hey.listen(null,false,false)},
 // typed in the bar: the same as saying it, but the answer is shown instead of read out
 async typed(text){text=String(text||'').trim();if(!text)return;this.typing=true;
  Hey.token++;Hey.stopVoice();const tok=Hey.token;Hey.st='think';Hey.since=Date.now();Hey.spoken=null;Hey.mode='think';
  p2desk.bar({mode:'think',text});
  let reply='';try{reply=await Hey.handle(text)}catch(e){reply=e.message||t('Something went wrong.')}
  if(tok!==Hey.token)return;
  Hey.st=Hey.ctx?'idle':'off';Hey.show(null);
  const extra=Hey.extra;Hey.extra=null;if(extra)this.run=extra.run;
  const s=Hey.speakable(reply)||dw('done');
  p2desk.bar({mode:'done',text:s,offer:extra?extra.label:null,ask:/[?？]\s*$/.test(s),keep:Math.min(15000,3500+s.length*45)});
  this.typing=false;this.after()},
 // the microphone was only switched on for the shortcut: switch it off again when the turn is over
 after(){if(!this.hot||!Hey.ctx)return;setTimeout(()=>{if(this.hot&&Hey.ctx&&!Hey.enabled()&&['idle','off'].includes(Hey.st)&&!this.typing){this.hot=false;Hey.stop()}},500)},
 // ---------- Settings > Thaleon: "Thaleon anywhere on this PC" (in the Windows app), or where to get the Windows app ----------
 settings(w){if(!w)return;
  if(!this.on){if(!/Windows/.test(navigator.userAgent)||matchMedia('(pointer:coarse)').matches)return;
   w.insertAdjacentHTML('beforeend','<div class="group"><div class="gt">'+esc(dw('set'))+'</div><a class="item" href="'+esc(this.DOWNLOAD)+'" rel="noopener">'+I('download')+'<span class="t"><b>'+esc(dw('get'))+'</b><small>'+esc(dw('getd'))+'</small></span>'+I('chev','chev')+'</a></div>');return}
  const c=this.cfg||{},keys=c.keys||[['Alt+Space','Alt + Space']],on=!!c.bar;
  let h='<div class="group" id="deskset"><div class="gt">'+esc(dw('set'))+'</div>'+
   '<label class="item">'+I('thaleon')+'<span class="t"><b>'+esc(dw('setb'))+'</b><small>'+esc(dw('setd'))+'</small>'+(on&&c.keyOk===false?'<small class="heyst red">'+esc(dw('taken'))+'</small>':'')+'</span>'+sw('deskbar',on)+'</label>';
  if(on){h+='<div class="gt" style="padding-top:10px">'+esc(dw('keyh'))+'</div>'+keys.map(([k,l])=>'<button class="item deskkey'+(c.key===k?' on':'')+'" type="button" data-k="'+esc(k)+'">'+I(c.key===k?'check':'key')+'<span class="t"><b>'+esc(l)+'</b></span></button>').join('')+
   '<label class="item">'+I('key')+'<span class="t"><b>'+esc(dw('copi'))+'</b><small>'+esc(dw('copid'))+'</small></span>'+sw('deskcopi',!!c.copilot)+'</label>'+
   '<label class="item">'+I('monitor')+'<span class="t"><b>'+esc(dw('boot'))+'</b><small>'+esc(dw('bootd'))+'</small></span>'+sw('deskboot',!!c.startup)+'</label>'+
   (c.ollama?'<label class="item">'+I('settings')+'<span class="t"><b>'+esc(dw('ollama'))+'</b><small>'+esc(dw('ollamad'))+'</small></span>'+sw('deskai',!!c.localAI)+'</label>':'')+
   (typeof DeskPC!=='undefined'?DeskPC.settings(c):'')}
  h+='</div>';
  const old=w.querySelector('#deskset');if(old)old.outerHTML=h;else w.insertAdjacentHTML('afterbegin',h);   // first on the page, so it's easy to find
  const set=async o=>{try{const n=await p2desk.set(o);if(n){this.cfg=n;this.active=!!n.bar;document.documentElement.classList.toggle('deskbar',this.active)}}catch(e){}this.settings(w)};
  const q=id=>w.querySelector('#'+id);
  q('deskbar').onchange=e=>set({bar:e.target.checked});
  if(on){q('deskcopi').onchange=e=>set({copilot:e.target.checked});q('deskboot').onchange=e=>set({startup:e.target.checked});
   if(q('deskai'))q('deskai').onchange=e=>set({localAI:e.target.checked});
   w.querySelectorAll('.deskkey').forEach(b=>b.onclick=()=>set({key:b.dataset.k}));
   if(typeof DeskPC!=='undefined')DeskPC.bind(w,set,()=>this.settings(w))}},
 // "send to dad on Paul2 that I love him" -> "send to dad that I love him"
 tidyAsk(s){s=String(s||'');
  // "send to dad that I love him" -> the message says "I love you"
  const m=s.match(/^((?:please\s+)?(?:send|tell|text|message)\b.*?\bthat\s+)(.+)$/i);
  if(m)s=m[1]+m[2].replace(/\b(?:he|she)'s\b/gi,"you're").replace(/\b(?:he|she) is\b/gi,'you are').replace(/\bhim\b/gi,'you').replace(/\bher([.!?]*)$/i,'you$1').replace(/\bhis\b/gi,'your');
  return s.replace(/\s+(?:on|via|in|through|with|using|op|met|sur|par|avec|auf|über|mit|pe|prin|cu|su|tramite|con)\s+(?:the\s+)?paul\s?2(?:\.org)?(?:\s+app)?\b/ig,'').replace(/\s{2,}/g,' ').trim()},
 async getCtx(){if(this.ctx)return this.ctx;try{const c=await this.ctxWait;if(c)return c}catch(e){}try{this.ctx=await p2desk.context()}catch(e){}return this.ctx||{}},
 // ---------- what only the computer can do; null = let the app and Thaleon answer ----------
 CHESSDO:/\b(?:make|do|doe|fais|mach|fă|fai)\b.*\b(?:move|zet|coup|zug|mutare|mossa)\b|\b(?:best|beste[n]?|meilleur|cea mai bună|cea mai buna|migliore)\s+(?:move|zet|coup|zug|mutare|mossa)\b.*\b(?:here|now|for me|hier|nu|voor mij|ici|maintenant|pour moi|jetzt|für mich|aici|acum|pentru mine|qui|ora|per me)\b|\b(?:chess\.com|lichess)\b.*\b(?:move|zet|play|win|coup|zug|mossa|mutare)\b/i,
 CHESSSITE:/chess\.com|lichess|chess24|chesskid|schaak|échecs|schach|scacchi/i,
 CHESSWORD:/\b(?:move|moves|zet|zetten|coup|zug|züge|mutare|mossa|play|speel|joue|spiel)\b/i,
 QUIZSITE:/kahoot|quizizz|blooket|gimkit|wooclap|mentimeter|socrative|quizlet/i,
 QUIZ:/\b(?:kahoot|quizizz|blooket|gimkit|wooclap|mentimeter|socrative|quizlet)\b/i,
 QUIZDO:/\b(?:answer|antwoord|click|klik|right|correct|juiste|goede|réponse|reponse|antwort|richtige|răspuns|raspuns|corect|risposta|giusta|win|cheat)\w*/i,
 MEDIA:[
  ['next',1,/^(?:next|skip)(?: (?:song|track|one|it))?$|^(?:volgende|volgend)(?: (?:nummer|liedje|lied|track))?$|^(?:skip|sla over)$|^(?:suivant|chanson suivante|morceau suivant)$|^(?:nächste[rsn]?|weiter)(?: (?:lied|song|titel))?$|^(?:următoarea|urmatoarea|următorul|urmatorul)(?: (?:melodie|piesă|piesa))?$|^(?:prossim[ao]|salta)(?: (?:canzone|brano))?$/],
  ['prev',1,/^(?:previous|last|go back a)(?: (?:song|track|one))$|^previous$|^(?:vorige)(?: (?:nummer|liedje|lied|track))?$|^(?:précédent|precedent|chanson précédente)$|^(?:vorherige[rsn]?|zurück)(?: (?:lied|song|titel))$|^(?:anterioara|anterioară|piesa anterioară)$|^(?:precedente|canzone precedente)$/],
  ['playpause',1,/^(?:pause|resume|play|continue|unpause|stop)(?: (?:the )?(?:music|song|video|spotify|it))?$|^(?:pauze|pauzeer|hervat|speel verder|ga verder|stop)(?: (?:de )?(?:muziek|het liedje|spotify))?$|^(?:pause|reprends|mets en pause|arrête)(?: (?:la )?(?:musique|chanson))?$|^(?:pausiere|pause|weiter|fortsetzen|stopp)(?: (?:die )?(?:musik))?$|^(?:pauză|pauza|pune pauză|continuă|continua|oprește|opreste)(?: (?:muzica))?$|^(?:pausa|metti in pausa|riprendi|continua|ferma)(?: (?:la )?(?:musica))?$/],
  ['volup',5,/^(?:volume up|louder|turn it up|turn up(?: the)?(?: volume| music)?|harder|luider|zet (?:het )?(?:luider|harder)|volume omhoog|plus fort|monte le son|lauter|mach lauter|mai tare|dă mai tare|da mai tare|più forte|alza(?: il volume)?)$/],
  ['voldown',5,/^(?:volume down|quieter|softer|turn it down|turn down(?: the)?(?: volume| music)?|zachter|stiller|zet (?:het )?zachter|volume omlaag|moins fort|baisse le son|leiser|mach leiser|mai încet|mai incet|dă mai încet|più piano|abbassa(?: il volume)?)$/],
  ['mute',1,/^(?:mute|unmute|be quiet music|dempen|geluid uit|geluid aan|coupe le son|remets le son|stumm|stummschalten|ton an|pe mut|oprește sunetul|muto|disattiva audio|riattiva audio)$/]],
 PLAY:/^(?:please\s+)?(?:play|put on|speel|joue|mets|spiel|spiele|cântă|canta|pune|suona|metti)\s+(.+?)(?:\s+(?:on|op|sur|auf|pe|su|in|in de|en)\s+spotify)?[.!?]*$/i,
 ZET:/^zet\s+(.+?)\s+op(?:\s+spotify)?[.!?]*$/i,
 OPEN:/^(?:please\s+|can you\s+|could you\s+)?(?:open(?: up)?|start|launch|run|go to|ga naar|start|ouvre|lance|va sur|öffne|starte|geh auf|deschide|pornește|porneste|du-te pe|apri|avvia|vai su)\s+(?:the\s+|de\s+|het\s+|le\s+|la\s+|l'|die\s+|das\s+|den\s+|il\s+|lo\s+)?(.+?)(?:\s+(?:app|website|site|pagina|seite))?[.!]*$/i,
 SITES:{youtube:'https://www.youtube.com/',gmail:'https://mail.google.com/',google:'https://www.google.com/',smartschool:'https://www.smartschool.be/',
  outlook:'https://outlook.live.com/',hotmail:'https://outlook.live.com/',netflix:'https://www.netflix.com/','chess.com':'https://www.chess.com/',lichess:'https://lichess.org/',
  wikipedia:'https://www.wikipedia.org/',whatsapp:'https://web.whatsapp.com/',instagram:'https://www.instagram.com/',x:'https://x.com/',twitter:'https://x.com/',
  tiktok:'https://www.tiktok.com/',reddit:'https://www.reddit.com/',github:'https://github.com/','google translate':'https://translate.google.com/',
  translate:'https://translate.google.com/',twitch:'https://www.twitch.tv/','google drive':'https://drive.google.com/',drive:'https://drive.google.com/',
  'google docs':'https://docs.google.com/',spotify:'spotify:',discord:'https://discord.com/app',amazon:'https://www.amazon.com/'},
 APPS:{notepad:'notepad',kladblok:'notepad','bloc-notes':'notepad',editor:'notepad',calculator:'calc',rekenmachine:'calc',calculatrice:'calc',rechner:'calc',taschenrechner:'calc',calculator2:'calc',calcolatrice:'calc',
  'file explorer':'explorer',explorer:'explorer',verkenner:'explorer',bestanden:'explorer','my files':'explorer',paint:'mspaint',word:'winword',excel:'excel',powerpoint:'powerpnt',
  'task manager':'taskmgr',taakbeheer:'taskmgr',claude:'claude','claude app':'claude','windows settings':'ms-settings:','windows-instellingen':'ms-settings:','snipping tool':'snippingtool',knipprogramma:'snippingtool'},
 async handle(text){const l=text.toLowerCase().replace(/[’`]/g,"'").replace(/[.!?]+$/,'').trim();
  const ctx=await this.getCtx(),title=String(ctx.title||'');
  // a game against Thaleon itself (in Paul2): hints and "make the best move" are fine there
  // your own move by voice in a Paul2 game on screen ("knight to c3"): before Spotify can take "play e4"
  if(typeof ThChess!=='undefined'&&/^paul2\b|^paul2$/i.test(title.replace(/\s+-.*$/,'')||'paul2')){const r=ThChess.sayMove(text);if(r!=null)return r}
  if(typeof ThChess!=='undefined'&&ThChess.inGame()&&/^paul2\b|^paul2$/i.test(title.replace(/\s+-.*$/,'')||'paul2')&&(ThChess.HINT.test(l)||this.CHESSDO.test(l))){const r=await ThChess.hint(text);if(r!=null)return r}
  if(this.CHESSDO.test(l)||this.CHESSSITE.test(title)&&this.CHESSWORD.test(l))return dw('chess');
  if((this.QUIZ.test(l)||this.QUIZSITE.test(title))&&this.QUIZDO.test(l))return dw('quiz');
  // a "yes" to Thaleon's question, @paul2's own commands, then YouTube (desk-pc.js, desk-yt.js)
  const pc=typeof DeskPC!=='undefined'?DeskPC:null;
  if(pc){let r=pc.pending?await pc.handle(text,l,ctx,true):null;if(r==null)r=await pc.mine(l);if(r!=null)return r}
  if(typeof DeskYT!=='undefined'){const r=await DeskYT.handle(text,l,ctx);if(r!=null)return r}
  for(const [k,n,re] of this.MEDIA)if(re.test(l)){await p2desk.media(k,n);return ''}
  let m=text.match(this.ZET)||text.match(this.PLAY);
  if(m&&!/\b(?:game|spel|jeu|spiel|joc|gioco|chess|schaak|échecs|schach|șah|scacchi)\b/i.test(m[1])){const what=m[1].trim();await p2desk.open('spotify:search:'+encodeURIComponent(what));return dw('spotify',{what})}
  m=l.match(this.OPEN);
  if(m){const k=m[1].trim().replace(/^my\s+/,''),site=this.SITES[k],app=this.APPS[k];
   if(site){await p2desk.open(site);return ''}
   if(app){await p2desk.app(app);return ''}
   if(/^(?:paul\s?2|paul2\.org|thaleon)$/.test(k)){p2desk.showApp();return ''}
   if(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?$/.test(k)){await p2desk.open('https://'+k);return ''}}
  if(/^(?:show|open)\s+(?:the\s+)?(?:paul\s?2|app)$|^(?:toon|open)\s+paul\s?2$/.test(l)){p2desk.showApp();return ''}
  // searches, Wikipedia, research, and doing things on the screen (desk-pc.js)
  if(pc){const r=await pc.handle(text,l,ctx);if(r!=null)return r}
  if(ctx.password&&(this.literal(text)||this.WRITE.test(l)))return dw('pass');
  if(this.literal(text))return this.write(text,ctx,true);
  if(this.wantsWrite(text,l,ctx))return this.write(text,ctx,false);
  return null},
 // "type hello, see you at eight": typed exactly as said
 literal(s){return /^(?:type|dictate)\s*[:,]?\s+(?!(?:a|an|the|my|me|een|un|une|ein|eine)\b)\S/i.test(s)},
 WRITE:/\b(?:write|type|draft|compose|reply|respond|fill in|translate|e-?mail|mail|message|letter|excuse|essay|schrijf|typ|antwoord|beantwoord|vertaal|bericht|brief|excuus|verontschuldiging|briefje|mailtje|tekst|écris|ecris|rédige|redige|réponds|traduis|lettre|courriel|schreib\w*|antworte|übersetz\w*|nachricht|entschuldigung|scrie|răspunde|raspunde|tradu\w*|scrisoare|scuză|scuza|scrivi|rispondi|traduci|lettera|scusa|giustificazione)\b/i,
 QUESTION:/^(?:what|how|why|who|when|where|which|is|are|does|do|wat|hoe|waarom|wie|wanneer|waar|welke|is|qu'|que|quoi|comment|pourquoi|qui|quand|où|was|warum|wer|wann|wo|welche|ce|cum|de ce|cine|când|unde|cosa|come|perché|chi|quando|dove|quale)\b/i,
 SENDTO:/^(?:please\s+)?(?:send|text|message|tell|stuur|zeg|envoie|dis|schick|sag|trimite|spune|manda|invia|di')\b/i,
 wantsWrite(text,l,ctx){if(ctx.password)return false;
  if(/\bpaul\s?2\b/i.test(text))return false;
  if(!this.WRITE.test(l))return false;
  if(this.QUESTION.test(l)&&!/\b(?:write|schrijf|écris|ecris|schreib|scrie|scrivi|type|typ)\b/i.test(l))return false;   // "what does excuse mean?" is a question
  // "send Mila I'm late" goes to Paul2; "send an email to my teacher" is written in the box
  if(this.SENDTO.test(l)&&!/\b(?:e-?mail|mail|mailtje|courriel|smartschool|teacher|leerkracht|leraar|juf|meester|professeur|prof|lehrer\w*|profesor\w*|insegnante|professor\w*)\b/i.test(l)){
   const w=l.replace(this.SENDTO,'').trim().replace(/^(?:a message|a text|een bericht|un message|eine nachricht|un mesaj|un messaggio)\s+/,'').replace(/^(?:to|naar|aan|à|a|an|pe|lui)\s+/,'').split(/\s+/);
   for(let k=3;k>=1;k--)if(HeyApp.who(w.slice(0,k).join(' '),true))return false}
  if(ctx.editable===false&&!/^(?:write|type|draft|schrijf|typ|écris|ecris|rédige|schreib|scrie|scrivi)\b/i.test(l))return false;
  return true},
 // write it with the model, then put it in the box that had the cursor (Ctrl+V); it also stays on the clipboard
 async write(text,ctx,exact){
  if(ctx.password)return dw('pass');
  let out='';
  if(exact)out=text.replace(/^(?:type|dictate)\s*[:,]?\s+/i,'').trim();
  else{Hey.show('think',dw('writing'));out=this.tidy(await this.compose(text,ctx))}
  if(!out)return dw('nowrite');
  const r=await p2desk.type(out);
  return r==='typed'?dw('wrote'):r==='password'?dw('pass'):dw('copied')},
 async compose(text,ctx){
  const lang=Hey.spoken||LANG,name=(me()?.name||'').trim(),where=String(ctx.title||'').slice(0,140);
  const sys='You write text that will be pasted straight into a text box on the person’s computer (an email, a message, a form, a document). '+
   'Reply with ONLY that text: no title, no intro like "Here is", no notes, no quotes, no markdown, no subject line. '+
   'Write it in '+(this.LANGNAME[lang]||'English')+' unless the request names another language. '+
   'Keep it natural and as short as the request needs. If you need a name that isn’t given, leave it out (for example "Beste leerkracht" or "Dear teacher"). Don’t invent facts or dates that weren’t said.'+
   (name?' If a signature fits, sign as '+name+'.':'');
  const ask='The box is in this window: '+(where||'unknown')+(ctx.field?' (field: '+String(ctx.field).slice(0,60)+')':'')+'\nRequest: '+text;
  // a model on this computer (Ollama) answers fastest; otherwise Thaleon on Paul2's server
  try{const r=await p2desk.local({system:sys,prompt:ask});if(r&&r.text)return r.text}catch(e){}
  const tier=AI.tier();
  try{const r=await req('/api/p2/ai/ask',{body:{q:sys+'\n\n'+ask,history:[],lang,tier,pcOptIn:tier!=='easy'}});return r&&!r.retry&&r.kind!=='unknown'?r.text||'':''}catch(e){return ''}},
 tidy(s){s=String(s||'').replace(/<think>[\s\S]*?<\/think>/g,'').replace(/```\w*\n?|```/g,'').trim();
  s=s.replace(/^(?:here(?:'s| is)|hier is|voici|hier ist|iată|iata|ecco)\b[^\n]*:\s*\n+/i,'');
  s=s.replace(/^(?:subject|onderwerp|objet|betreff|subiect|oggetto)\s*:[^\n]*\n+/i,'');
  s=s.replace(/^\*\*|\*\*$/g,'').replace(/\*\*([^*]+)\*\*/g,'$1');
  if(/^["“„«].*["”»]$/s.test(s))s=s.slice(1,-1);
  return s.trim().slice(0,6000)}};
Desk.init();
