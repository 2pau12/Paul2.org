/* ---------- Hey Thaleon around the whole app (Paul2, Dec 21: "integrate hey thaleon more into everything") ----------
   Open any tab, send and read messages, hear the news, ask about the story on screen, answer a call,
   change settings and set timers, all by voice. Each skill gets what was said (without "Hey Thaleon") and
   returns what Thaleon says back ('' = nothing to say), or null when the sentence isn't for it. */
const HeyApp={
 pending:null,   // a message waiting for "yes", or a name waiting for its message
 news:null,      // the headlines just read out, for "tell me more about the second one"
 timers:[],
 async run(text){
  const s=text.trim(),l=s.toLowerCase().replace(/[’`]/g,"'");
  for(const f of [this.confirm,this.ringing,this.incall,this.timer,this.nav,this.send,this.readNew,this.headlines,this.more,this.explain,this.settings]){
   const r=await f.call(this,s,l);if(r!=null)return r}
  return null},
 YES:/^(?:yes|yeah|yep|yup|sure|ok(?:ay)?|send(?: it)?|do it|go ahead|ja|jawel|jazeker|doe maar|verstuur|oui|ouais|vas-y|envoie|bien sûr|genau|klar|schick|da|sigur|trimite|sì|si|certo|manda|invia)\b/i,
 NO:/^(?:no|nope|don'?t|cancel|stop|never ?mind|nee|neen|niet|annuleer|non|annule|nein|abbrechen|nu|anulează|lasă|no grazie|annulla)\b/i,

 // ---------- "yes" / "no" to the question just asked ----------
 async confirm(s,l){const p=this.pending;if(!p)return null;
  if(Date.now()>p.until){this.pending=null;return null}
  if(p.kind==='compose'){this.pending=null;if(this.NO.test(l))return t('Okay, I won’t send it.');return this.ask(p.to,s)}
  if(this.YES.test(l)){this.pending=null;return this.deliver(p)}
  if(this.NO.test(l)){this.pending=null;return t('Okay, I won’t send it.')}
  this.pending=null;return null},

 // ---------- an incoming call: "answer" / "decline" ----------
 async ringing(s,l){if(typeof CALL==='undefined'||!CALL.inc||inCall())return null;const c=CALL.inc;
  if(/^(?:answer|accept|pick up|take it|opnemen|neem op|aannemen|réponds|décroche|accepte|annehmen|abheben|geh ran|răspunde|raspunde|acceptă|rispondi|accetta)\b/i.test(l)){Call.join(c);return ''}
  if(/^(?:decline|reject|ignore|hang up|not now|weigeren|weiger|negeer|niet opnemen|refuse|rejette|ignore|ablehnen|nicht jetzt|respinge|refuză|ignoră|rifiuta|ignora)\b/i.test(l)){Call.decline(c);return t('Declined.')}
  return null},

 // ---------- in a call (Paul2, Dec 21: BingBing also works while in a call): "hang up", "mute", "unmute" ----------
 async incall(s,l){if(typeof CALL==='undefined'||typeof inCall!=='function'||!inCall())return null;l=l.replace(/[.!?]+$/,'').replace(/\s+please$/,'');
  if(/^(?:hang up|end (?:the |this )?call|stop (?:the |this )?call|leave (?:the |this )?call|ophangen|hang op|leg (?:de verbinding )?neer|beëindig (?:het |dit )?gesprek|gesprek beëindigen|raccroche|raccrocher|termine l'appel|quitte l'appel|auflegen|leg auf|anruf beenden|beende den anruf|închide|inchide|închide apelul|inchide apelul|încheie apelul|incheie apelul|riattacca|termina (?:la )?chiamata|chiudi (?:la )?chiamata)$/.test(l)){await Call.hangup();return ''}
  const mute=/^(?:mute(?: me| myself| (?:the |my )?mic(?:rophone)?)?|microphone off|mic off|dempen|demp (?:mijn )?microfoon|microfoon uit|zet (?:mijn )?microfoon uit|coupe (?:le |mon )?micro|mets-moi en sourdine|sourdine|stummschalten|schalte mich stumm|mikro(?:fon)? aus|oprește microfonul|opreste microfonul|pune-mă pe mut|pune-ma pe mut|silenzia(?:mi)?(?: il microfono)?|disattiva (?:il )?microfono|muto)$/,
   unmute=/^(?:unmute(?: me| myself| (?:the |my )?mic(?:rophone)?)?|microphone on|mic on|microfoon aan|zet (?:mijn )?microfoon aan|réactive (?:le |mon )?micro|enlève la sourdine|stummschaltung aufheben|mikro(?:fon)? an|pornește microfonul|porneste microfonul|riattiva (?:il )?microfono|togli (?:il )?muto)$/;
  const on=unmute.test(l)?true:mute.test(l)?false:null;if(on===null)return null;
  CALL.muted=!on;CALL.local&&CALL.local.getAudioTracks().forEach(x=>x.enabled=on);if(typeof draw==='function')draw();
  return on?t('Your microphone is on.'):t('Your microphone is off.')},

 // ---------- tabs: "open News", "go to my calendar", "go back" ----------
 TABS:[
  ['chats',/^(?:my )?(?:chats?|messages|conversations|berichten|gesprekken|discussions|conversations|unterhaltungen|chaturi|conversații|mesaje|chat|messaggi|conversazioni)$/],
  ['news',/^(?:the )?(?:news|nieuws|het nieuws|actualités|les actualités|infos|les infos|nachrichten|die nachrichten|news-?feed|știri|stiri|știrile|stirile|notizie|le notizie)$/],
  ['bookmarks',/^(?:my )?(?:bookmarks|saved(?: stories| posts)?|bladwijzers|opgeslagen|favoris|enregistrements|lesezeichen|gespeichert|marcaje|salvate|segnalibri|salvati)$/],
  ['plan',/^(?:my |mijn |mon |ma |mein(?:en)? |planul |il |la )?(?:plan|planning|planner|calendar|agenda|kalender|calendrier|calendario|calendarul|to-?do(?: list)?|to-?dos|takenlijst|takenlijstje|liste de tâches|aufgaben(?:liste)?|sarcini|lista de sarcini|cose da fare)$/],
  ['thaleon',/^(?:the )?(?:thaleon|chat with thaleon|thaleon chat)$/],
  ['calls',/^(?:my )?(?:calls|call history|recent calls|oproepen|belgeschiedenis|appels|historique des appels|anrufe|anrufliste|apeluri|istoricul apelurilor|chiamate|registro chiamate)$/],
  ['contacts',/^(?:my )?(?:contacts|friends|contacten|vrienden|amis|kontakte|freunde|contacte|prieteni|contatti|amici)$/],
  ['settings',/^(?:the )?(?:settings|instellingen|paramètres|réglages|les paramètres|einstellungen|die einstellungen|setări|setari|setările|impostazioni|le impostazioni)$/],
  ['thaleon-settings',/^(?:thaleon(?:'s)? settings|voice settings|settings (?:for|of) thaleon|thaleon(?:-| )instellingen|paramètres de thaleon|thaleon-einstellungen|setările thaleon|impostazioni di thaleon)$/]],
 async nav(s,l){
  if(/^(?:go |ga |va |geh |du-te |torna )?(?:back|terug|retour|zurück|înapoi|inapoi|indietro)[.!]*$/i.test(l)){history.back();return ''}
  const m=l.match(/^(?:please |can you |could you )?(?:open(?: up)?|go to|show(?: me)?|take me to|switch to|bring up|ga naar|toon(?: me)?|laat (?:me )?\S+ zien|ouvre|va (?:à|aux|sur|dans)|montre(?:-moi)?|affiche|öffne|geh (?:zu|zur|zum|in)|zeig(?:e)?(?: mir)?|deschide|du-mă la|mergi la|arată(?:-mi)?|apri|vai (?:a|su|alle?|nella?)|mostra(?:mi)?)\s+(.+?)[.!?]*$/i);
  if(!m)return null;const what=m[1].replace(/^(?:the|de|het|le|la|les|die|den|das|il|lo|i|gli|le)\s+/,'').trim();
  for(const [k,re] of this.TABS)if(re.test(what)){
   if(k==='thaleon-settings'){go('#/settings/thaleon');return ''}
   const b=document.querySelector('#app [data-tab="'+k+'"]');if(b)b.click();else go(k==='thaleon'?'#/a/ai':k==='bookmarks'?'#/news/saved':'#/'+k);return ''}
  // "open my chat with Mila", "open Mila"
  const who=what.replace(/^(?:my |mijn |mon |ma |mein |il mio |la mia )?(?:chat|conversation|gesprek|conversație|conversazione|messages?)\s+(?:with|met|avec|mit|cu|con)\s+/,'');
  const c=this.who(who,true);if(c){go(c.hash);return ''}
  return null},

 // a friend or a group by (part of) its name; strict = the whole text must be the name
 who(name,strict,withScore){const n=x=>String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim(),q=n(name).replace(/^(?:to|naar|aan|a|à|an|lui|pe|cu)\s+/,'').replace(/'?s$/,'');
  if(!q)return null;let best=null,score=0;
  const cands=[];for(const f of S.friends||[])cands.push({hash:'#/u/'+f.id,key:'u:'+f.id,name:uname(f),names:[uname(f),f.name,f.username,(f.name||'').split(' ')[0]]});
  for(const g of S.groups.values())if(g&&g.name)cands.push({hash:'#/g/'+g.id,key:'g:'+g.id,name:g.name,names:[g.name]});
  for(const c of cands)for(const x of c.names){const v=n(x);if(!v)continue;const sc=v===q?1:!strict&&(v.startsWith(q)||q.startsWith(v))?0.85:Hey.sim(v,q);if(sc>score){score=sc;best=c}}
  if(withScore)return score>=(strict?0.8:0.72)?{c:best,score}:null;
  return score>=(strict?0.8:0.72)?best:null},

 // ---------- messages: "send Mila: I'm on my way", "tell Sam I'm late", in an open chat "reply: see you soon" ----------
 async send(s,l){
  let to=null,msg='';
  const r=s.match(/^(?:please |can you |could you )?(?:reply|answer|respond|antwoord|beantwoord|réponds|reponds|antworte|răspunde|raspunde|rispondi)(?:\s+(?:with|met|avec|mit|cu|con|that|dat|que|dass|că|che))?[\s:,]+(.+)$/i);
  if(r&&CUR&&(CUR.kind==='u'||CUR.kind==='g')){to={hash:'#/'+CUR.kind+'/'+CUR.id,key:CUR.key,name:convName(CUR)};msg=r[1]}
  else{
   const m=s.match(/^(?:please |can you |could you )?(?:send(?: a message| a text)?(?: to)?|text|message|write(?: to)?|tell|stuur(?: een bericht)?(?: naar| aan)?|app|schrijf(?: naar| aan)?|zeg (?:tegen|aan)|laat|envoie(?: un message)?(?: à| a)?|écris(?: à| a)?|dis à|dis a|schreib(?: eine nachricht)?(?: an)?|schick(?: eine nachricht)?(?: an)?|sende(?: eine nachricht)?(?: an)?|sag|trimite(?:-i)?(?: un mesaj)?(?: lui| la| către)?|scrie(?:-i)?(?: lui)?|spune(?:-i)?(?: lui)?|scrivi(?: un messaggio)?(?: a)?|manda(?: un messaggio)?(?: a)?|invia(?: un messaggio)?(?: a)?|di' a|dì a|di a)\s+(.+)$/i);
   if(!m)return null;
   // the name is the first one to three words that match a friend or a group
   const words=m[1].split(/\s+/);
   // the closest match wins, so "send Mila Jansen I am on my way" keeps the "I" (a longer name only wins a tie)
   let top=0;for(let k=Math.min(3,words.length);k>=1;k--){const r=this.who(words.slice(0,k).join(' ').replace(/[,:;.!?]+$/,''),true,true);if(r&&r.score>top){top=r.score;to=r.c;msg=words.slice(k).join(' ')}}
   if(!to){if(/^(?:send|stuur|envoie|schick|sende|trimite|manda|invia)\b/i.test(s)){const name=words[0].replace(/[,:;.!?]+$/,'');return /^(?:me|mij|moi|mir|mie|mi|a|an|the|een|de|het|un|une|le|la|ein|eine|einen|die|der|das|o|il|lo)$/i.test(name)?null:t('I can’t find {name} in your contacts.',{name})}return null}
   if(/^(?:send|stuur|laat)$/i.test(s.split(/\s+/)[0])&&/^(?:weten|know)\b/i.test(msg))msg=msg.replace(/^(?:weten|know)\s*/i,'');
  }
  msg=msg.replace(/^[\s:,.-]+/,'').replace(/^(?:a message|a text|een bericht|un message|eine nachricht|un mesaj|un messaggio)\s*/i,'').replace(/^(?:saying|that|dat|que|qu'|dass|că|ca|che|:)\s*/i,'').replace(/^[\s:,.-]+/,'').trim();
  if(!msg){this.pending={kind:'compose',to,until:Date.now()+60000};return t('What should I send to {name}?',{name:to.name})}
  return this.ask(to,msg)},
 ask(to,msg){msg=msg.trim().replace(/\s+/g,' ');if(msg&&!/[.!?…]$/.test(msg))msg=msg[0].toUpperCase()+msg.slice(1);else if(msg)msg=msg[0].toUpperCase()+msg.slice(1);
  this.pending={kind:'send',to,msg,until:Date.now()+60000};return t('Send “{text}” to {name}?',{text:msg,name:to.name})},
 async deliver(p){
  if(!CUR||CUR.key!==p.to.key){go(p.to.hash);for(let i=0;i<100&&!(CUR&&CUR.key===p.to.key&&!CUR.loading&&$('#ta'));i++)await new Promise(r=>setTimeout(r,50))}
  if(!CUR||CUR.key!==p.to.key)return t('I couldn’t open that chat.');
  try{await Conv.send(p.msg)}catch(e){return t('That didn’t send. Try again in a moment.')}
  return t('Sent.')},

 // ---------- "any new messages?" ----------
 async readNew(s,l){
  if(!/(?:(?:any|do i have|got any|new|unread) (?:new |unread )?messages|read (?:me )?(?:my )?(?:new |unread )?messages|what'?s new in (?:my )?chats|nieuwe berichten|ongelezen berichten|lees (?:mijn )?berichten|nouveaux messages|messages non lus|lis(?:-moi)? mes messages|neue nachrichten|ungelesene nachrichten|lies (?:mir )?(?:meine )?nachrichten|mesaje noi|mesaje necitite|citește(?:-mi)? mesajele|citeste(?:-mi)? mesajele|nuovi messaggi|messaggi non letti|leggi(?:mi)? i (?:miei )?messaggi)/i.test(l))return null;
  const list=[...S.convs.values()].filter(c=>c.unread>0&&c.kind!=='a'&&c.last).sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
  if(!list.length)return t('No new messages.');
  const total=list.reduce((a,c)=>a+c.unread,0),out=[total===1?t('You have one new message.'):t('You have {n} new messages.',{n:total})];
  for(const c of list.slice(0,5)){const m=c.last,name=convName(c),line=m=>{let x=this.say(m);x=/[.!?…]$/.test(x)?x:x+'.';
    if(c.kind==='g'&&m.from&&m.from!==meId()){const u=USERS.get(m.from);if(u)x=uname(u)+': '+x}return x};
   // two or three new ones from one chat are all read out ("running late" before "save me a seat"), more than that only the last
   const all=c.unread>1&&c.unread<4&&list.length<4?await this.unseen(c):null;
   out.push(all?t('{name} sent {n} messages: {text}',{name,n:c.unread,text:all.map(line).join(' ')}):c.unread>1?t('{name} sent {n} messages. The last one: {text}',{name,n:c.unread,text:line(m)}):t('{name}: {text}',{name,text:line(m)}))}
  if(list.length>5)out.push(t('And more in your chats.'));
  return out.map(x=>/[.!?…]$/.test(x)?x:x+'.').join(' ')},
 async unseen(c){try{const ids=new Set((c.unseen||[]).map(u=>u.id)),r=await fetchMsgs(c);const ms=(r.items||[]).filter(m=>ids.has(m.id));
   if(ms.length!==c.unread)return null;await E2E.openAll(ms);return ms.sort((a,b)=>String(a.created).localeCompare(String(b.created)))}catch(e){return null}},
 say(m){if(m.plain===null)return t('Encrypted message');if(m.doc)return t('a file');if(m.nw)return t('a News post');
  if(isVid(m))return m.plain||t('a video');if(isPic(m))return m.plain||t('a photo');return String(m.plain||'').slice(0,300)},

 // ---------- the news ----------
 async headlines(s,l){
  if(!/^(?:what'?s|what is|tell me|give me|read(?: me)?|any)? ?(?:in )?(?:the |today'?s )?(?:news|headlines|top stories)(?: today| for today)?[.!?]*$|^(?:wat is|wat zijn|vertel|lees(?: me)?|geef)? ?(?:het )?(?:nieuws|de koppen|de krantenkoppen|het belangrijkste nieuws)(?: van vandaag| vandaag)?[.!?]*$|^(?:quelles sont |c'est quoi |lis(?:-moi)? )?(?:les )?(?:infos|nouvelles|actualités|actus|titres)(?: du jour)?[.!?]*$|^(?:was gibt'?s neues|was sind die nachrichten|lies(?: mir)? die nachrichten(?: vor)?|die nachrichten|nachrichten|schlagzeilen)[.!?]*$|^(?:care sunt |citește(?:-mi)? |spune-mi )?(?:știrile|stirile|știri|stiri|titlurile)(?: zilei| de azi)?[.!?]*$|^(?:che notizie ci sono|quali sono le notizie|leggi(?:mi)? le notizie|le notizie|notizie|i titoli)(?: di oggi)?[.!?]*$/i.test(l))return null;
  let r;try{r=await req('/api/p2/keryx',{body:{query:'',seen:[],mode:'top',offset:0,lang:LANG}})}catch(e){return t('I can’t reach the news right now.')}
  const items=(r&&Array.isArray(r.items)?r.items:[]).filter(x=>x&&x.title).slice(0,3);
  if(!items.length)return t('I can’t reach the news right now.');
  this.news={items,until:Date.now()+15*60000};
  const nth=[t('First:'),t('Second:'),t('Third:')];
  return [t('Here are the top stories.')].concat(items.map((x,i)=>nth[i]+' '+this.title(x)+(x.source?' ('+x.source+')':'')+'.')).concat(t('Want to hear more about one of them?')).join(' ')},
 tr(x){const r=x.translated;return r&&r.lang===LANG&&r.translated?r.translated:null},
 title(x){return String((this.tr(x)||{}).title||x.title||'').replace(/[.!?…]+$/,'')},
 async more(s,l){const n=this.news;if(!n||Date.now()>n.until)return null;
  if(this.NO.test(l)){this.news=null;return ''}
  const ord=[/\b(?:first|1st|one|1|eerste|één|een|premi(?:er|ère)|erste[nrs]?|primul|prima|primo|unu)\b/,/\b(?:second|2nd|two|2|tweede|twee|deuxième|seconde?|zweite[nrs]?|zwei|al doilea|a doua|doi|secondo|seconda|due)\b/,/\b(?:third|3rd|three|3|derde|drie|troisième|trois|dritte[nrs]?|drei|al treilea|a treia|trei|terzo|terza|tre)\b/];
  // "the second one": "one" is also the first, so the later numbers are checked first
  let i=/\b(?:last|laatste|dernier|dernière|letzte[nrs]?|ultim[ua]l?|ultim[oa])\b/.test(l)?n.items.length-1:[2,1,0].find(k=>ord[k].test(l));
  if(i==null&&this.YES.test(l))return t('Which one: the first, the second or the third?');
  if(i==null||!n.items[i])return null;const x=n.items[i];
  let d=String((this.tr(x)||{}).detail||x.detail||x.brief||'').replace(/\s+/g,' ').trim();
  if(d.length>700){const cut=d.slice(0,700),e=Math.max(cut.lastIndexOf('. '),cut.lastIndexOf('! '),cut.lastIndexOf('? '));d=e>200?cut.slice(0,e+1):cut+'…'}
  return this.title(x)+'. '+(d||t('There’s no summary for this one yet.'))},

 // ---------- "explain this": the News story on screen ----------
 async explain(s,l){
  if(!['news','bookmarks'].includes(ROUTE.tab))return null;
  if(!/^(?:explain|summari[sz]e|simplify|what does (?:this|that|it) mean|what(?:'s| is) (?:this|that|it) about|tell me more(?: about (?:this|it))?|leg (?:dit|het|dat|uit)|wat betekent (?:dit|dat)|vat .{0,20}samen|waar gaat (?:dit|dat|het) over|explique|résume|simplifie|qu'est-ce que (?:ça|cela|c'est) veut dire|de quoi (?:ça|cela) parle|erklär|fass .{0,20}zusammen|was bedeutet (?:das|dies)|worum geht(?:'s| es)|explică|explica|rezumă|rezuma|ce înseamnă|despre ce e|spiega|riassumi|semplifica|cosa significa|di cosa parla)\b/i.test(l)&&!/\b(?:this|that) (?:story|article|post|news)\b|\b(?:dit|dat) (?:artikel|bericht|nieuws)\b|\bcet? (?:article|post)\b|\bdiese[rnms]? (?:artikel|beitrag|meldung)\b|\b(?:acest|această) (?:articol|știre)\b|\bquest[oa] (?:articolo|notizia|post)\b/i.test(l))return null;
  let card=null,best=1e9;
  for(const el of $$('.newsStory')){const r=el.getBoundingClientRect();if(r.bottom<80||r.top>innerHeight-80)continue;const d=Math.abs(r.top-90);if(d<best){best=d;card=el}}
  if(!card||!card.dataset.story)return null;
  const tier=AI.tier();let r;
  try{r=await req('/api/p2/ai/ask',{body:{q:s,story:card.dataset.story,history:[],lang:LANG,tier,pcOptIn:tier!=='easy',voice:true}})}catch(e){return e.message||t('Something went wrong.')}
  const text=String(r&&r.text||'');const qa=card.querySelector('.newsQA');
  if(qa&&text){qa.hidden=false;const b=document.createElement('b'),p=document.createElement('p');b.textContent=s.charAt(0).toUpperCase()+s.slice(1);p.textContent=text;(qa.firstChild||qa).append(b,p)}
  return text||t('Something went wrong.')},

 // ---------- settings ----------
 async settings(s,l){
  const off=/\b(?:off|uit|disable|désactive|éteins|aus|ausschalten|dezactivează|oprește|opreste|spegni|disattiva)\b/i.test(l),on=!off&&/\b(?:on|aan|enable|active|allume|an|einschalten|activează|porneste|pornește|accendi|attiva)\b/i.test(l);
  if(/\b(?:dark mode|dark theme|night mode|donkere modus|donker thema|nachtmodus|mode sombre|thème sombre|mode nuit|dunkelmodus|dunkler modus|dunkles design|modul întunecat|mod întunecat|tema întunecată|modalità scura|tema scuro)\b/i.test(l)){savePrefs({theme:off?'light':'dark'});return off?t('Light mode is on.'):t('Dark mode is on.')}
  if(/\b(?:light mode|light theme|lichte modus|licht thema|mode clair|thème clair|heller modus|helles design|modul luminos|tema luminoasă|modalità chiara|tema chiaro)\b/i.test(l)){savePrefs({theme:off?'dark':'light'});return off?t('Dark mode is on.'):t('Light mode is on.')}
  if(/\b(?:speak|talk|praat|spreek|parle|sprich|rede|vorbește|vorbeste|parla)\b.*\b(?:slower|more slowly|slowly|langzamer|trager|rustiger|plus lentement|moins vite|langsamer|mai încet|mai incet|più piano|più lentamente|più lento)\b/i.test(l))return this.speed(-1);
  if(/\b(?:speak|talk|praat|spreek|parle|sprich|rede|vorbește|vorbeste|parla)\b.*\b(?:faster|more quickly|quicker|sneller|plus vite|schneller|mai repede|più veloce|più velocemente)\b/i.test(l))return this.speed(1);
  if(/\b(?:normal speed|normale snelheid|vitesse normale|normale geschwindigkeit|viteză normală|velocità normale)\b/i.test(l)){savePrefs({thspeed:1});return t('This is my normal speed.')}
  if(/\b(?:stop listening|don'?t listen|turn off hey thaleon|luister niet meer|stop met luisteren|n'écoute plus|arrête d'écouter|hör (?:nicht mehr|auf) zu|nu mai asculta|nu mai asculți|smetti di ascoltare|non ascoltare più)\b/i.test(l)){setTimeout(()=>Hey.setOn(false),2500);return t('Okay, I’ll stop listening. You can turn me back on in Settings.')}
  // "use Kathleen's voice", "change your voice", "another voice"
  if(/\b(?:voice|stem|voix|stimme|vocea|voce)\b/i.test(l)&&/\b(?:use|change|switch|another|different|other|new|gebruik|verander|wissel|andere|utilise|change|autre|nimm|wechsle|ändere|andere|folosește|schimbă|alta|usa|cambia|altra)\b/i.test(l)){
   const vs=Hey.voices(),named=vs.find(v=>new RegExp('\\b'+v[1].toLowerCase()+'\\b').test(l)),cur=vs.findIndex(v=>v[0]===Hey.voice()),next=named||vs[(cur+1)%vs.length];
   savePrefs({thvoice:Object.assign({},PREFS.thvoice||{},{[LANG]:next[0]})});return t('This is my new voice: {name}.',{name:next[1]})}
  return null},
 speed(dir){const steps=[0.88,1,1.12],cur=steps.reduce((a,b)=>Math.abs(b-Hey.speed())<Math.abs(a-Hey.speed())?b:a),i=Math.max(0,Math.min(2,steps.indexOf(cur)+dir));
  if(steps[i]===cur)return dir<0?t('This is already my slowest.'):t('This is already my fastest.');savePrefs({thspeed:steps[i]});return dir<0?t('Okay, I’ll speak slower.'):t('Okay, I’ll speak faster.')},

 // ---------- timers: "set a timer for 10 minutes", "how long is left", "cancel the timer" ----------
 async timer(s,l){
  if(!/\b(?:timer|timers|minuteur|minuteurs|wekker|kookwekker|cronometru|temporizator|countdown)\b/i.test(l))return null;
  const key='p2m-timers-'+meId();this.timers=(LS.get(key)||[]).filter(x=>x.end>Date.now());
  if(/\b(?:cancel|stop|delete|remove|annuleer|stop|verwijder|annule|arrête|supprime|abbrechen|stopp|lösche|anulează|oprește|opreste|șterge|annulla|ferma|cancella)\b/i.test(l)){
   if(!this.timers.length)return t('There’s no timer running.');this.timers=[];LS.set(key,[]);this.arm();return t('The timer is off.')}
  if(/\b(?:how (?:long|much time)|left|remaining|hoelang|hoe lang|nog|combien de temps|reste|wie lange|noch|cât (?:timp )?mai|rămas|quanto (?:tempo )?manca|rimane)\b/i.test(l)&&!/\d/.test(l)){
   if(!this.timers.length)return t('There’s no timer running.');const left=Math.round((Math.min(...this.timers.map(x=>x.end))-Date.now())/1000);return t('{time} left.',{time:this.dur(left)})}
  const words={a:1,an:1,one:1,een:1,één:1,un:1,une:1,ein:1,eine:1,einen:1,o:1,unu:1,uno:1,una:1,two:2,twee:2,deux:2,zwei:2,două:2,doua:2,doi:2,due:2,three:3,drie:3,trois:3,drei:3,trei:3,tre:3,five:5,vijf:5,cinq:5,fünf:5,cinci:5,cinque:5,ten:10,tien:10,dix:10,zehn:10,zece:10,dieci:10,fifteen:15,vijftien:15,quinze:15,fünfzehn:15,cincisprezece:15,quindici:15,twenty:20,twintig:20,vingt:20,zwanzig:20,douăzeci:20,venti:20,thirty:30,dertig:30,trente:30,dreißig:30,treizeci:30,trenta:30,half:0.5,halve:0.5,demi:0.5,halbe:0.5,jumătate:0.5,mezz:0.5};
  l=l.replace(/\b(?:half an hour|half hour|een half uur|half uur|une demi-heure|demi-heure|eine halbe stunde|halbe stunde|o jumătate de oră|jumătate de oră|mezz'ora|mezzora|mezz’ora)\b/g,'30 minutes');
  let sec=0;const re=/(\d+(?:[.,]\d+)?|[a-zăâîșțéèüö]+)\s*(?:-|\s)?(hours?|hrs?|uur|uren|heures?|h|stunden?|ore|oră|ora|minutes?|mins?|minuten|minuut|minuti|minuto|minute|secondes?|seconds?|secs?|seconden|sekunden?|secunde|secundă|secondi|secondo)\b/gi;let m;
  while((m=re.exec(l))){const n=/^\d/.test(m[1])?parseFloat(m[1].replace(',','.')):words[m[1]];if(!n)continue;const u=m[2].toLowerCase();sec+=n*(/^(?:h|hr|hour|uur|heure|stund|ore|oră|ora)/.test(u)?3600:/^(?:min)/.test(u)?60:1)}
  if(!sec){if(/\b(?:set|start|zet|mets|lance|stell|starte|pune|setează|imposta|avvia)\b/i.test(l))return t('For how long?');return null}
  sec=Math.min(Math.round(sec),24*3600);this.timers.push({end:Date.now()+sec*1000,len:sec});LS.set(key,this.timers);this.arm();
  return t('Timer set for {time}.',{time:this.dur(sec)})},
 dur(sec){const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60,p=[];
  if(h)p.push(h===1?t('1 hour'):t('{n} hours',{n:h}));if(m)p.push(m===1?t('1 minute'):t('{n} minutes',{n:m}));if(s&&!h)p.push(s===1?t('1 second'):t('{n} seconds',{n:s}));
  return p.join(' '+t('and')+' ')||t('{n} seconds',{n:0})},
 arm(){clearTimeout(this.tt);this.tt=0;if(!meId())return;const key='p2m-timers-'+meId(),list=(LS.get(key)||[]).filter(x=>x.end>Date.now()-60000);
  if(!list.length)return;const next=list.reduce((a,b)=>a.end<b.end?a:b),wait=Math.max(0,next.end-Date.now());
  this.tt=setTimeout(()=>{LS.set(key,(LS.get(key)||[]).filter(x=>x.end!==next.end));this.ring(next);this.arm()},Math.min(wait,2147000000))},
 ring(x){const msg=t('Your {time} timer is done.',{time:this.dur(x.len||0)});toast(msg,8000);
  if(window.Notification&&Notification.permission==='granted'&&document.hidden)try{new Notification('Thaleon',{body:msg,tag:'p2-timer'})}catch(e){}
  Hey.announce(msg)}};
setInterval(()=>{if(!HeyApp.tt)HeyApp.arm()},20000);setTimeout(()=>HeyApp.arm(),3000);
