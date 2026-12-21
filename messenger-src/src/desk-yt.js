/* ---------- Thaleon and YouTube, in Paul2 for Windows (Paul2, Dec 21) ----------
   "open YouTube and show me a video of your choice", "show me a random video on my For You", "show me something
   different", "search for … and then show me the 2nd video", "full screen", "skip 30 seconds", "pause the video".
   YouTube opens in Paul2's own YouTube window (desktop/yt.js), where Thaleon numbers the videos it sees.
   Own words in 6 languages (YW), so the app's i18n keys stay untouched. */
const YW={
 en:{home:'Here’s YouTube. Say a number, like “the 2nd one”.',list:'Here are videos for {q}. Say a number, like “the 2nd one”.',
  n:'Number {n}: {title}.',fy:'From your For You: {title}.',pick:'I picked this one: {title}.',next:'Next: {title}.',
  empty:'Your For You is empty in this window. Sign in to YouTube there once (top right), then ask again.',
  none:'There’s no number {n} on this page.',nolist:'Open YouTube or search first, then say a number.',
  consent:'YouTube asks about cookies first. Choose in the window, then ask me again.',fail:'YouTube didn’t answer. Try again in a moment.',
  nowin:'YouTube isn’t open.',a:'a video',
  topics:['amazing science experiments','funny animals compilation','satisfying videos','incredible football goals','relaxing nature 4k','how it’s made','space explained','street food tour','magic tricks explained','lego builds']},
 nl:{home:'Hier is YouTube. Zeg een nummer, zoals “de 2e”.',list:'Hier zijn video’s over {q}. Zeg een nummer, zoals “de 2e”.',
  n:'Nummer {n}: {title}.',fy:'Uit je Voor jou: {title}.',pick:'Ik koos deze: {title}.',next:'Volgende: {title}.',
  empty:'Je Voor jou is leeg in dit venster. Log daar één keer in bij YouTube (rechtsboven) en vraag het dan opnieuw.',
  none:'Er is geen nummer {n} op deze pagina.',nolist:'Open eerst YouTube of zoek iets, en zeg dan een nummer.',
  consent:'YouTube vraagt eerst over cookies. Kies in het venster en vraag het me dan opnieuw.',fail:'YouTube antwoordt niet. Probeer het zo meteen opnieuw.',
  nowin:'YouTube is niet open.',a:'een video',
  topics:['verbazingwekkende wetenschapsexperimenten','grappige dieren','satisfying video’s','mooiste voetbalgoals','ontspannende natuur 4k','hoe wordt het gemaakt','de ruimte uitgelegd','street food','goocheltrucs uitgelegd','lego bouwen']},
 fr:{home:'Voici YouTube. Dis un numéro, comme « la 2e ».',list:'Voici des vidéos sur {q}. Dis un numéro, comme « la 2e ».',
  n:'Numéro {n} : {title}.',fy:'De ta page Pour toi : {title}.',pick:'J’ai choisi celle-ci : {title}.',next:'Suivante : {title}.',
  empty:'Ta page Pour toi est vide dans cette fenêtre. Connecte-toi une fois à YouTube (en haut à droite), puis redemande.',
  none:'Il n’y a pas de numéro {n} sur cette page.',nolist:'Ouvre d’abord YouTube ou fais une recherche, puis dis un numéro.',
  consent:'YouTube demande d’abord pour les cookies. Choisis dans la fenêtre, puis redemande-moi.',fail:'YouTube ne répond pas. Réessaie dans un instant.',
  nowin:'YouTube n’est pas ouvert.',a:'une vidéo',
  topics:['expériences scientifiques incroyables','animaux drôles','vidéos satisfaisantes','plus beaux buts de foot','nature relaxante 4k','comment c’est fabriqué','l’espace expliqué','street food','tours de magie expliqués','constructions lego']},
 de:{home:'Hier ist YouTube. Sag eine Nummer, zum Beispiel „das 2.“.',list:'Hier sind Videos zu {q}. Sag eine Nummer, zum Beispiel „das 2.“.',
  n:'Nummer {n}: {title}.',fy:'Aus deinen Empfehlungen: {title}.',pick:'Ich habe dieses ausgesucht: {title}.',next:'Als Nächstes: {title}.',
  empty:'Deine Startseite ist in diesem Fenster leer. Melde dich dort einmal bei YouTube an (oben rechts) und frag dann noch mal.',
  none:'Auf dieser Seite gibt es keine Nummer {n}.',nolist:'Öffne zuerst YouTube oder such etwas, dann sag eine Nummer.',
  consent:'YouTube fragt zuerst nach Cookies. Wähl im Fenster und frag mich dann noch mal.',fail:'YouTube antwortet nicht. Versuch es gleich noch mal.',
  nowin:'YouTube ist nicht offen.',a:'ein Video',
  topics:['erstaunliche Wissenschaftsexperimente','lustige Tiere','satisfying Videos','unglaubliche Fußballtore','entspannende Natur 4k','wie es gemacht wird','das Weltall erklärt','Street Food','Zaubertricks erklärt','Lego bauen']},
 ro:{home:'Iată YouTube. Spune un număr, de exemplu „al 2-lea”.',list:'Iată videoclipuri despre {q}. Spune un număr, de exemplu „al 2-lea”.',
  n:'Numărul {n}: {title}.',fy:'Din Pentru tine: {title}.',pick:'L-am ales pe acesta: {title}.',next:'Următorul: {title}.',
  empty:'Pagina ta Pentru tine e goală în această fereastră. Conectează-te o dată la YouTube acolo (dreapta sus), apoi întreabă din nou.',
  none:'Nu există numărul {n} pe această pagină.',nolist:'Deschide mai întâi YouTube sau caută ceva, apoi spune un număr.',
  consent:'YouTube întreabă mai întâi despre cookie-uri. Alege în fereastră, apoi întreabă-mă din nou.',fail:'YouTube nu răspunde. Încearcă din nou imediat.',
  nowin:'YouTube nu e deschis.',a:'un videoclip',
  topics:['experimente științifice uimitoare','animale amuzante','videoclipuri satisfăcătoare','cele mai frumoase goluri','natură relaxantă 4k','cum se face','spațiul explicat','street food','trucuri de magie explicate','construcții lego']},
 it:{home:'Ecco YouTube. Di’ un numero, come “il 2°”.',list:'Ecco i video su {q}. Di’ un numero, come “il 2°”.',
  n:'Numero {n}: {title}.',fy:'Dai tuoi Per te: {title}.',pick:'Ho scelto questo: {title}.',next:'Il prossimo: {title}.',
  empty:'La tua pagina Per te è vuota in questa finestra. Accedi una volta a YouTube lì (in alto a destra), poi chiedi di nuovo.',
  none:'Non c’è il numero {n} in questa pagina.',nolist:'Apri prima YouTube o cerca qualcosa, poi di’ un numero.',
  consent:'YouTube chiede prima dei cookie. Scegli nella finestra, poi chiedimelo di nuovo.',fail:'YouTube non risponde. Riprova tra un attimo.',
  nowin:'YouTube non è aperto.',a:'un video',
  topics:['esperimenti scientifici incredibili','animali divertenti','video soddisfacenti','gol incredibili','natura rilassante 4k','come è fatto','lo spazio spiegato','street food','trucchi di magia spiegati','costruzioni lego']}};
const yw=(k,o)=>{let s=(YW[LANG]||YW.en)[k]||YW.en[k]||k;if(typeof s!=='string')return s;for(const x in o||{})s=s.split('{'+x+'}').join(o[x]);return s};

const DeskYT={at:0,
 YT:/\b(?:youtube|you tube|yt)\b/,
 VIDEO:/\b(?:videos?|vids?|video's|filmpjes?|vidéos?|clips?|videoclip(?:uri|ul)?|filmchen)\b/,
 FY:/\b(?:fy|fyp|for ?you(?: page)?|my feed|feed|home ?page|start ?page|recommend\w*|suggest\w*|voor jou|aanbevol\w*|pour toi|recommand\w*|für dich|empfehl\w*|empfohlen\w*|pentru tine|recomand\w*|per te|consigliat\w*)\b/,
 CHOICE:/\b(?:random(?:ly)?|your choice|of your choosing|you choose|you pick|pick (?:one|a video|something)|surprise me|any video|anything|willekeurig\w*|naar keuze|jouw keuze|kies (?:jij|zelf|maar)|verras me|au hasard|aléatoire|ton choix|choisis|surprends-moi|zufällig\w*|deine wahl|such (?:du )?(?:eins|eines|was) aus|überrasch mich|aleatori\w*|la alegere|la alegerea ta|alege tu|surprinde-mă|surprinde-ma|a caso|casuale|tua scelta|scegli tu|sorprendimi)\b/,
 DIFF:/\b(?:something (?:else|different)|another (?:one|video|vid)|different (?:one|video)|a different one|not this one|skip this (?:one|video)|i don'?t like (?:this|it)|iets anders|een ander(?:e)?(?: video)?|nog een(?: andere)?|niet deze|quelque chose d'autre|autre chose|une autre|pas celle-là|etwas anderes|ein anderes|noch eins|nicht das|altceva|alt video|altul|nu asta|qualcos'altro|qualcosa di diverso|un altro|non questo)\b/,
 NEXT:/^(?:(?:show me |play )?(?:the )?next (?:one|video)|volgende(?: video)?|la suivante|vidéo suivante|nächstes(?: video)?|das nächste|următorul(?: video)?|urmatorul(?: video)?|il prossimo|prossimo video)$/,
 THEN:/\s+(?:and|en|et|und|și|si|e)\s+(?:then\s+|dan\s+|daarna\s+|puis\s+|ensuite\s+|dann\s+|danach\s+|apoi\s+|poi\s+)?(?=(?:show|play|open|put|click|pick|watch|choose|select|toon|laat|speel|kies|montre|joue|ouvre|choisis|zeig|spiel|öffne|nimm|wähl|arată|arata|pune|deschide|alege|mostra|fammi|riproduci|apri|scegli|metti)\b)/,
 SEARCH:[
  /^(?:please\s+)?(?:search|look up|find|look for|zoek(?: op)?|cherche|recherche|such\w*|caută|cauta|cerca)\s+(?:(?:on|op|sur|auf|pe|su|in)\s+(?:youtube|you tube|yt)\s+)?(?:for\s+|naar\s+|nach\s+|după\s+|dupa\s+)?(.+?)(?:\s+(?:on|op|sur|auf|pe|su|in)\s+(?:youtube|you tube|yt))?$/,
  /^(?:youtube|you tube)\s+(?!(?:open|aan|up)$)(.+)$/,
  /^(?:please\s+)?(?:play|show(?: me)?|put on|watch|speel|toon(?: me)?|laat (?:me )?(?:.+ )?zien|joue|montre(?:-moi)?|zeig(?: mir)?|spiel|arată(?:-mi)?|arata(?:-mi)?|pune|mostrami|fammi vedere|riproduci|metti)\s+(.+?)\s+(?:on|op|sur|auf|pe|su|in)\s+(?:youtube|you tube|yt)$/,
  /^(?:please\s+)?(?:show me|find me|give me|play me|play|toon me|laat me|zoek|montre-moi|trouve-moi|zeig mir|such mir|arată-mi|arata-mi|găsește-mi|mostrami|trovami|fammi vedere)\s+(?:a |an |some |een |een paar |un |une |des |ein |eine |einige |niște |un |dei |delle |qualche )?(?:videos?|vids?|video's|filmpjes?|vidéos?|clips?|videoclipuri)\s+(?:of|about|on|from|with|showing|van|over|met|de|sur|avec|à propos de|von|über|mit|zu|despre|cu|cu |di|su|con)\s+(.+)$/],
 ORD:[[1,'first|1st|eerste|1ste|premier|première|1er|1re|erste[nrs]?|primul|prima|primo|1°'],[2,'second|2nd|tweede|2de|2e|deuxième|deuxieme|seconde?|2ème|zweite[nrs]?|al doilea|a doua|al 2-lea|secondo|seconda|2°'],[3,'third|3rd|derde|3de|3e|troisième|troisieme|3ème|dritte[nrs]?|al treilea|a treia|al 3-lea|terzo|terza|3°'],[4,'fourth|4th|vierde|4de|4e|quatrième|4ème|vierte[nrs]?|al patrulea|a patra|al 4-lea|quarto|quarta|4°'],[5,'fifth|5th|vijfde|5de|5e|cinquième|5ème|fünfte[nrs]?|al cincilea|a cincea|al 5-lea|quinto|quinta|5°'],[6,'sixth|6th|zesde|6de|6e|sixième|6ème|sechste[nrs]?|al șaselea|al saselea|a șasea|a sasea|sesto|sesta'],[7,'seventh|7th|zevende|7de|7e|septième|siebte[nrs]?|al șaptelea|al saptelea|a șaptea|a saptea|settimo|settima'],[8,'eighth|8th|achtste|8ste|8e|huitième|achte[nrs]?|al optulea|a opta|ottavo|ottava'],[9,'ninth|9th|negende|9de|9e|neuvième|neunte[nrs]?|al nouălea|al noualea|a noua|nono|nona'],[10,'tenth|10th|tiende|10de|10e|dixième|zehnte[nrs]?|al zecelea|a zecea|decimo|decima']],
 NUMW:{one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,een:1,'één':1,twee:2,drie:3,vier:4,vijf:5,zes:6,zeven:7,acht:8,negen:9,tien:10,un:1,une:1,deux:2,trois:3,quatre:4,cinq:5,sept:7,huit:8,neuf:9,dix:10,eins:1,zwei:2,drei:3,'fünf':5,sechs:6,sieben:7,neun:9,zehn:10,unu:1,doi:2,trei:3,patru:4,cinci:5,'șase':6,sase:6,'șapte':7,sapte:7,opt:8,'nouă':9,noua:9,zece:10,uno:1,due:2,tre:3,quattro:4,cinque:5,sei:6,sette:7,otto:8,nove:9,dieci:10},
 LAST:/\b(?:the last|last one|last video|laatste|dernière|dernier|letzte[nrs]?|ultimul|ultima|ultimo)\b/,
 // "the 2nd one", "number 3", "nummer twee", "la troisième" -> 2, 3, 2, 3; "the last one" -> -1; nothing -> null
 ord(l){if(this.LAST.test(l))return -1;
  for(const [n,w] of this.ORD.slice().reverse())if(new RegExp('(?:^|[\\s\'’-])(?:'+w+')(?=$|[\\s.,!?])').test(l))return n;
  let m=l.match(/\b(?:number|nummer|numéro|numero|numărul|numarul|nr\.?|no\.?)\s+(\d{1,2}|\p{L}+)/u)||l.match(/#\s*(\d{1,2})\b/);
  if(m){const x=+m[1]||this.NUMW[m[1]];if(x)return x}
  m=l.match(/^(?:(?:show|play|open|click|watch|pick|take|toon|speel|kies|neem|montre|joue|prends|zeig|spiel|nimm|arată|arata|pune|alege|mostra|riproduci|scegli|metti)(?:\s+(?:me|mij|moi|mir|mi))?\s+)?(?:(?:the|de|het|la|le|il|lo|die|das|den|video|filmpje)\s+)?(\d{1,2}|\p{L}+)(?:\s+(?:one|video|vid|result|please|deze|ene|alsjeblieft|svp|bitte|te rog|per favore))?$/u);
  if(m){const x=+m[1]||this.NUMW[m[1]];if(x)return x}
  return null},
 short(s){s=String(s||'').replace(/\s+/g,' ').trim();if(s.length<=90)return s;const c=s.slice(0,90),i=c.lastIndexOf(' ');return (i>50?c.slice(0,i):c)+'…'},
 async run(op,a){this.at=Date.now();try{return await p2desk.yt(op,a)||{}}catch(e){return {error:1}}},
 // what Thaleon says about what happened in the YouTube window
 say(r,how){if(!r||r.error)return yw('fail');if(r.consent)return yw('consent');if(r.nolist)return yw('nolist');
  if(r.empty)return yw('empty');if(r.none)return yw('none',{n:this.lastN||''});
  if(r.title||r.n){const title=this.short(r.title)||yw('a');return yw(how||'n',{n:r.n,title})}
  return ''},
 recent(){return Date.now()-this.at<30*60000},
 async handle(text,l,ctx){
  if(!window.p2desk||!p2desk.yt)return null;
  l=l.replace(/\s+(?:please|alsjeblieft|svp|s'il te plaît|bitte|te rog|per favore)$/,'').trim();
  const yt=this.YT.test(l),vid=this.VIDEO.test(l);
  // the video that's playing (only when YouTube was used, or the sentence says "video")
  const c=await this.control(l,yt||vid);if(c!=null)return c;
  // "a random video on my For You", "a video of your choice"
  if((yt||vid||this.recent())&&(this.FY.test(l)&&(yt||vid)||this.CHOICE.test(l)&&(yt||vid)))return this.random(!this.FY.test(l));
  // "show me something different", "another one", "the next one"
  if(this.recent()&&this.DIFF.test(l)&&!/\b(?:search|zoek|cherche|such|caută|cauta|cerca)\b/.test(l))return this.say(await this.run('other'),'next');
  if(this.recent()&&this.NEXT.test(l))return this.say(await this.run('next'),'next');
  // "search for cats and then show me the 2nd video"
  const parts=l.split(this.THEN),first=parts[0],then=parts.length>1?parts.slice(1).join(' '):'';
  let q=null;for(const re of this.SEARCH){const m=first.match(re);if(m){q=m[1];break}}
  if(q!=null){q=q.replace(/^(?:a |an |some |een |un |une |ein |eine )?(?:videos?|vids?|filmpjes?|vidéos?)\s+(?:of|about|on|van|over|de|sur|von|über|despre|di|su)\s+/,'').replace(/\s+(?:videos?|vids?|filmpjes?|vidéos?)$/,'').trim();
   // "search for X" goes to YouTube only when it's about videos, or YouTube is what was used just now
   // (YouTube in front counts too; "search Netflix for …" and "… on Amazon" are other sites, see desk-pc.js)
   const other=!yt&&typeof DeskPC!=='undefined'&&(()=>{const m=first.match(/\s(?:on|op|sur|auf|pe|su|in)\s+([a-z. ]{1,20})$/)||first.match(/^(?:search|zoek(?: op)?|cherche sur|such\w* (?:auf|in|bei)|caută pe|cauta pe|cerca su)\s+([a-z. ]{1,20}?)\s+(?:for|naar|pour|nach|după|dupa|per)\s/);return !!(m&&DeskPC.site(m[1]))||/^(?:search|zoek|cherche|such|caută|cauta|cerca)\w*\s+(?:the web|the internet|online|op internet|sur internet|im internet|pe internet|su internet)\b/.test(first)})();
   const forYT=!other&&(yt||vid||(then&&this.ord(then)!=null)||/youtube/i.test(ctx&&ctx.title||''));
   if(forYT&&q&&!/^(?:youtube|you tube|yt)$/.test(q)){
    if(/^(?:something|anything|iets|quelque chose|etwas|ceva|qualcosa)$/.test(q))return this.random(true);
    const r=await this.run('search',q);if(r.consent||r.error)return this.say(r);
    let n=then?this.ord(then):null;
    if(n==null&&then&&/\b(?:play|watch|open|speel|joue|spiel|pune|riproduci|it|het|le|es|lo)\b/.test(then))n=1;
    // "show me a video of X": one video, so play the first; "show me videos of X": the list
    if(n==null&&/^(?:please\s+)?(?:show me|play me|play|give me|toon me|montre-moi|zeig mir|arată-mi|arata-mi|mostrami|fammi vedere)\s+(?:a|an|een|un|une|ein|eine|uno)\s+(?:video|vid|filmpje|vidéo|videoclip)\b/.test(first))n=1;
    if(n==null&&/\bon (?:youtube|you tube|yt)$/.test(first)&&/^(?:play|speel|joue|spiel|pune|riproduci|metti)\b/.test(first))n=1;
    if(n!=null){this.lastN=n;return this.say(await this.run('pick',n))}
    return r.count?yw('list',{q}):yw('fail')}}
  // "the 2nd one", "number 3" (after YouTube showed its numbers)
  if(!then&&l.split(/\s+/).length<=8&&!/\b(?:minutes?|seconds?|minuten|seconden|secondes|sekunden|minuti|secondi|secunde)\b/.test(l)){
   const n=this.ord(l);
   if(n!=null&&(this.recent()||yt||vid)){const st=await this.run('state');if(st.open&&st.list||yt||vid){this.lastN=n;return this.say(await this.run('pick',n))}}}
  // "open YouTube", "go to YouTube"
  if(/^(?:please\s+)?(?:open(?: up)?|start|launch|go to|show(?: me)?|ga naar|open|toon|ouvre|lance|va sur|öffne|starte|geh auf|deschide|pornește|porneste|du-te pe|apri|avvia|vai su)\s+(?:the\s+)?(?:youtube|you tube)(?:\s+(?:app|website|site))?$|^(?:youtube|you tube)(?:\s+(?:open|openen|aan|please))?$/.test(l)){
   const r=await this.run('home');if(r.consent||r.error)return this.say(r);return yw('home')}
  if(/^(?:close|stop|hide|sluit|ferme|schließ|schliess|închide|inchide|chiudi)\s+(?:the\s+)?(?:youtube|you tube)$/.test(l)){await this.run('close');return ''}
  return null},
 async random(choice){
  let r=await this.run('random');
  if(r.empty&&choice){   // nothing on the start page yet (not signed in): Thaleon picks a topic
   const topics=yw('topics'),q=topics[Math.floor(Math.random()*topics.length)];
   const s=await this.run('search',q);if(s.consent||s.error)return this.say(s);
   r=await this.run('pick',1+Math.floor(Math.random()*Math.min(5,s.count||1)));return this.say(r,'pick')}
  return this.say(r,choice?'pick':'fy')},
 // pause, play, full screen, skip ahead or back, YouTube's own next video, start over, subtitles
 async control(l,named){
  const FULL=/\b(?:full ?screen|fullscreen|volledig scherm|beeldvullend|plein écran|plein ecran|vollbild|ecran complet|ecran întreg|schermo intero)\b/;
  const SEC=l.match(/\b(\d{1,3}|a|an|one|half a|een|une?|eine?|o|un|mezzo)\s*(seconds?|secs?|minutes?|mins?|seconden|minuten|minuut|secondes|sekunden|minute|secunde|minut|secondi|minuti|minuto)\b/);
  let k=null,n=0;
  if(FULL.test(l))k=/\b(?:exit|leave|close|stop|off|uit|verlaat|sluit|quitte|sors|ferme|beend\w*|verlass\w*|ieși|iesi|închide|inchide|esci|chiudi)\b/.test(l)?'exitfull':'full';
  else if(SEC&&/\b(?:skip|forward|fast forward|ahead|jump|go|vooruit|spoel|doorspoelen|verder|avance|saute|vor|spul|spring|înainte|inainte|sari|avanti|salta|back|rewind|backward|terug|recule|retour|zurück|înapoi|inapoi|indietro)\b/.test(l)){
   const x=SEC[1];n=+x||(/^half/.test(x)?0.5:1);if(/^(?:m)/.test(SEC[2]))n*=60;
   if(/\b(?:back|rewind|backward|terug|recule|retour|zurück|înapoi|inapoi|indietro)\b/.test(l))n=-n;k='seek'}
  else if(/^(?:start (?:it )?over|from the (?:start|beginning)|restart(?: the video)?|opnieuw(?: beginnen)?|vanaf het begin|recommence|depuis le début|von vorne|nochmal von vorne|de la început|de la inceput|da capo|dall'inizio|ricomincia)$/.test(l))k='restart';
  else if(/\b(?:subtitles?|captions?|ondertitel\w*|sous-titres?|untertitel\w*|subtitrar\w*|sottotitoli)\b/.test(l))k='captions';
  else if(/^(?:pause|stop|resume|play|continue|unpause)(?: (?:the |this )?(?:video|youtube|it))?$|^(?:pauze|pauzeer|stop|hervat|speel verder|ga verder)(?: (?:de |het )?(?:video|filmpje|youtube))?$|^(?:pause|reprends|arrête|mets en pause)(?: (?:la )?(?:vidéo|youtube))?$|^(?:pausier\w*|pause|stopp|weiter|fortsetzen)(?: (?:das )?(?:video|youtube))?$|^(?:pauză|pauza|pune pauză|oprește|opreste|continuă|continua)(?: (?:videoclipul|video|youtube))?$|^(?:pausa|metti in pausa|ferma|riprendi|continua)(?: (?:il )?(?:video|youtube))?$/.test(l)){
   const st=await this.run('state');
   // plain "pause" goes to YouTube only when YouTube is what's playing (or was used last); otherwise it's the music
   if(!st.open||!st.video)return named&&/\b(?:video|youtube|filmpje|vidéo)\b/.test(l)?yw('nowin'):null;
   const stop=/^(?:pause|stop|pauze|pauzeer|arrête|mets en pause|pausier|stopp|pauză|pauza|pune pauză|oprește|opreste|pausa|metti in pausa|ferma)\b/.test(l);
   if(!st.playing&&stop)return null;
   if(!named&&!st.playing&&!this.recent())return null;
   k=stop?'pause':'play'}
  else if(/^(?:skip (?:this )?(?:video|ad)|next video on youtube)$/.test(l))k=null;
  if(!k)return null;
  if(k!=='seek'&&k!=='pause'&&k!=='play'&&!named&&!this.recent()){const st=await this.run('state');if(!st.open)return null}
  const r=await this.run('ctl',{k,n});
  if(r.nowindow)return named||k==='full'?yw('nowin'):null;
  return ''}};
