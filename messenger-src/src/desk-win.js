/* ---------- Windows, tabs and games by voice, in Paul2 for Windows (Paul2, Dec 21) ----------
   "make it full screen, or close it, or move it to the left, make it smaller, bottom left… so one can lie in bed and
   control everything with Thaleon"; "open Fortnite: it goes to the Epic Games launcher and clicks play; close Fortnite
   closes it; exit Fortnite just switches away".
   "it" is the window in front. A window can also be named: "move Spotify to the right", "go to Opera".
   Own words in 6 languages (WW), so the app's i18n keys stay untouched. */
const WW={
 en:{waAsk:'Send “{text}” to {name} on WhatsApp?',waNo:'I couldn’t find WhatsApp on this PC. Install it, or open WhatsApp Web once in your browser.',waCall:'The chat with {name} is open on WhatsApp. The call button is at the top right.',waWho:'Who, on WhatsApp?',nowin:'I can’t find {name} on the screen.',nogame:'I can’t find {name} in Epic Games or Steam.',game:'Starting {name}.',old:'Get the new Paul2 for Windows for that: Settings, Thaleon.',newer:'A new Paul2 for Windows is ready',newerd:'Download it and install it over this one. Your settings stay.'},
 nl:{waAsk:'“{text}” naar {name} sturen op WhatsApp?',waNo:'Ik vind WhatsApp niet op deze pc. Installeer het, of open WhatsApp Web één keer in je browser.',waCall:'Het gesprek met {name} staat open in WhatsApp. De belknop staat rechtsboven.',waWho:'Wie, op WhatsApp?',nowin:'Ik vind {name} niet op het scherm.',nogame:'Ik vind {name} niet in Epic Games of Steam.',game:'{name} start.',old:'Haal daarvoor de nieuwe Paul2 voor Windows: Instellingen, Thaleon.',newer:'Een nieuwe Paul2 voor Windows is klaar',newerd:'Download hem en installeer hem over deze heen. Je instellingen blijven.'},
 fr:{waAsk:'Envoyer « {text} » à {name} sur WhatsApp ?',waNo:'Je ne trouve pas WhatsApp sur ce PC. Installe-le, ou ouvre WhatsApp Web une fois dans ton navigateur.',waCall:'La discussion avec {name} est ouverte sur WhatsApp. Le bouton d’appel est en haut à droite.',waWho:'Qui, sur WhatsApp ?',nowin:'Je ne trouve pas {name} à l’écran.',nogame:'Je ne trouve pas {name} dans Epic Games ou Steam.',game:'Je lance {name}.',old:'Pour ça, prends le nouveau Paul2 pour Windows : Réglages, Thaleon.',newer:'Un nouveau Paul2 pour Windows est prêt',newerd:'Télécharge-le et installe-le par-dessus celui-ci. Tes réglages restent.'},
 de:{waAsk:'„{text}“ an {name} auf WhatsApp schicken?',waNo:'Ich finde WhatsApp nicht auf diesem PC. Installier es, oder öffne WhatsApp Web einmal im Browser.',waCall:'Der Chat mit {name} ist in WhatsApp offen. Der Anruf-Knopf ist oben rechts.',waWho:'Wen, auf WhatsApp?',nowin:'Ich finde {name} nicht auf dem Bildschirm.',nogame:'Ich finde {name} nicht in Epic Games oder Steam.',game:'{name} startet.',old:'Dafür brauchst du das neue Paul2 für Windows: Einstellungen, Thaleon.',newer:'Ein neues Paul2 für Windows ist bereit',newerd:'Lade es herunter und installiere es über dieses. Deine Einstellungen bleiben.'},
 ro:{waAsk:'Trimit „{text}” către {name} pe WhatsApp?',waNo:'Nu găsesc WhatsApp pe acest PC. Instalează-l sau deschide WhatsApp Web o dată în browser.',waCall:'Conversația cu {name} e deschisă în WhatsApp. Butonul de apel e sus în dreapta.',waWho:'Cui, pe WhatsApp?',nowin:'Nu găsesc {name} pe ecran.',nogame:'Nu găsesc {name} în Epic Games sau Steam.',game:'Pornesc {name}.',old:'Pentru asta ia noul Paul2 pentru Windows: Setări, Thaleon.',newer:'Un nou Paul2 pentru Windows e gata',newerd:'Descarcă-l și instalează-l peste acesta. Setările rămân.'},
 it:{waAsk:'Invio “{text}” a {name} su WhatsApp?',waNo:'Non trovo WhatsApp su questo PC. Installalo, oppure apri WhatsApp Web una volta nel browser.',waCall:'La chat con {name} è aperta su WhatsApp. Il pulsante di chiamata è in alto a destra.',waWho:'Chi, su WhatsApp?',nowin:'Non trovo {name} sullo schermo.',nogame:'Non trovo {name} in Epic Games o Steam.',game:'Avvio {name}.',old:'Per questo serve il nuovo Paul2 per Windows: Impostazioni, Thaleon.',newer:'È pronto un nuovo Paul2 per Windows',newerd:'Scaricalo e installalo sopra questo. Le impostazioni restano.'}};
const ww=(k,o)=>{let s=(WW[LANG]||WW.en)[k]||WW.en[k]||k;for(const x in o||{})s=s.split('{'+x+'}').join(o[x]);return s};

const DeskWin={
 LATEST:'1.2.0',
 // ---------- WhatsApp: "open the chat with Mila on WhatsApp", "call Dad on WhatsApp", "send Mila on WhatsApp that I'm late" ----------
 WA:/\b(?:whats ?app|wa)\b/,pending:null,
 NAME:/^(?:the\s+)?(?:chat|conversation|group|gesprek|groep|discussion|groupe|unterhaltung|gruppe|conversația|conversatia|grupul|la chat|il gruppo)\s+(?:with|of|met|van|avec|de|mit|von|cu|con)\s+/,
 clean(n){return String(n||'').replace(this.NAME,'').replace(/^(?:my|mijn|mon|ma|mein\w*|al meu|a mea|mio|mia)\s+/,'').trim()},
 async wa(o){try{return await p2desk.wa(o)||{}}catch(e){return {}}},
 async whatsapp(text,l){if(!this.WA.test(l)||!window.p2desk)return null;if(this.old())return ww('old');
  const ON='(?:on|in|via|op|in|via|sur|par|auf|über|per|pe|prin|su|con|tramite)';
  let m;
  // "send Mila on WhatsApp that I'm late", "whatsapp Mila that …", "send on whatsapp to Mila: …"
  if((m=text.match(new RegExp('^(?:please\\s+)?(?:send|text|message|whatsapp|stuur|app|envoie|schick|schreib|trimite|invia|manda|scrivi)\\s+(?:a\\s+(?:message|whatsapp|bericht|message|nachricht|mesaj|messaggio)\\s+)?(?:'+ON+'\\s+whats ?app\\s+)?(?:to\\s+|naar\\s+|à\\s+|a\\s+|an\\s+|lui\\s+|către\\s+)?(.+?)\\s+(?:'+ON+'\\s+whats ?app\\s+)?(?:that|saying|dat|que|dass|că|ca|che|:)\\s+(.+)$','i')))&&this.WA.test(l)){
   const name=this.clean(m[1]).replace(new RegExp('\\s+'+ON+'\\s+whats ?app$','i'),'').trim(),msg=m[2].trim().replace(/^(?:i'?m|ik ben)\b/i,x=>x);
   if(!name)return ww('waWho');
   this.pending={op:'send',name,text:msg};return ww('waAsk',{text:msg,name})}
  // "call Dad on WhatsApp", "video call Mila on WhatsApp"
  if((m=l.match(new RegExp('^(?:please\\s+)?(?:(?:video ?)?call|ring|phone|bel|videobel|appelle|ruf\\w*|sună|suna|chiama|videochiama)\\s+(.+?)\\s+'+ON+'\\s+whats ?app$|^(?:whats ?app)\\s+(?:call|bel|appelle|ruf|sună|suna|chiama)\\s+(.+)$')))){
   const name=this.clean(m[1]||m[2]);if(!name)return ww('waWho');
   const r=await this.wa({op:'open',name});if(r.nowa)return ww('waNo');if(!r.ok)return ww('nowin',{name:'WhatsApp'});
   // with a model that can see the screen, Thaleon presses the call button itself (desk-pc.js); otherwise it says where it is
   if(typeof DeskPC!=='undefined'&&Desk.cfg&&Desk.cfg.see){const s=await DeskPC.screen('In WhatsApp, in the open chat with '+name+', click the voice call button (the phone icon at the top right). Confirm the call if WhatsApp asks.',{});if(s)return typeof s==='string'?s:s.text||''}
   return ww('waCall',{name})}
  // "open the chat with Mila on WhatsApp", "open WhatsApp with Mila", "go to Mila on WhatsApp"
  if((m=l.match(new RegExp('^(?:please\\s+)?(?:open|go to|show(?: me)?|switch to|ga naar|open|toon|ouvre|va sur|montre|öffne|geh zu|zeig|deschide|du-te la|arată|arata|apri|vai a|mostra)\\s+(.+?)\\s+'+ON+'\\s+whats ?app$|^(?:open|ouvre|öffne|deschide|apri)\\s+whats ?app\\s+(?:with|for|met|voor|avec|pour|mit|für|cu|pentru|con|per)\\s+(.+)$')))){
   const name=this.clean(m[1]||m[2]);
   const r=await this.wa({op:'open',name});if(r.nowa)return ww('waNo');if(!r.ok)return ww('nowin',{name:'WhatsApp'});return ''}
  if(/^(?:open|start|ga naar|ouvre|öffne|deschide|apri)\s+whats ?app$/.test(l)){const r=await this.wa({op:'open',name:''});return r.nowa?ww('waNo'):''}
  return null},
 // the answer to "Send … on WhatsApp?"
 async answer(l){const p=this.pending;if(!p)return null;this.pending=null;
  if(typeof DeskPC!=='undefined'&&DeskPC.YES.test(l)){const r=await this.wa(p);if(r.nowa)return ww('waNo');if(!r.ok)return ww('nowin',{name:'WhatsApp'});return ''}
  if(typeof DeskPC!=='undefined'&&DeskPC.NO.test(l))return typeof xw==='function'?xw('no'):'';
  return null},
 // the app on this PC is older than what this page needs (window control, YouTube in the browser)
 old(){return !(window.p2desk&&p2desk.win)},
 newer(c){const v=String(c&&c.v||window.p2desk&&p2desk.version||'0').split('.').map(Number),l=this.LATEST.split('.').map(Number);for(let i=0;i<3;i++){if((v[i]||0)!==l[i])return (v[i]||0)<l[i]}return false},
 IT:'it|this|that|this window|that window|the window|this one|this tab|the tab|l|le|la|les|lo|li|o|het|dit|dat|dit venster|het venster|le|la|ça|cette fenêtre|la fenêtre|es|das|das fenster|dieses fenster|asta|fereastra|asta fereastră|lo|questo|questa finestra|la finestra',
 // "left", "bottom left", "links onder" -> left, bl …
 POS:[['tl',/^(?:top|upper) left|left top|top-left|links ?boven|boven ?links|en haut à gauche|haut gauche|oben links|links oben|stânga sus|stanga sus|sus stânga|in alto a sinistra|alto a sinistra/],
  ['tr',/^(?:top|upper) right|right top|top-right|rechts ?boven|boven ?rechts|en haut à droite|haut droite|oben rechts|rechts oben|dreapta sus|sus dreapta|in alto a destra|alto a destra/],
  ['bl',/^(?:bottom|lower) left|left bottom|bottom-left|links ?onder|onder ?links|en bas à gauche|bas gauche|unten links|links unten|stânga jos|stanga jos|jos stânga|in basso a sinistra|basso a sinistra/],
  ['br',/^(?:bottom|lower) right|right bottom|bottom-right|rechts ?onder|onder ?rechts|en bas à droite|bas droite|unten rechts|rechts unten|dreapta jos|jos dreapta|in basso a destra|basso a destra/],
  ['left',/^left|links|gauche|stânga|stanga|sinistra/],['right',/^right|rechts|droite|dreapta|destra/],
  ['top',/^top|upper half|boven|haut|oben|sus|alto/],['bottom',/^bottom|lower half|onder|bas|unten|jos|basso/],
  ['center',/^(?:the )?(?:middle|center|centre)|midden|centre|milieu|mitte|centru|mijloc|centro|mezzo/]],
 pos(s){s=String(s||'').replace(/^(?:the|de|het|le|la|die|das|den|il)\s+/,'').replace(/\s+(?:side|half|corner|of the screen|kant|helft|hoek|côté|moitié|coin|seite|hälfte|ecke|parte|jumătate|colț|lato|metà|angolo)$/g,'').trim();
  for(const [k,re] of this.POS)if(re.test(s))return k;return null},
 target(t){t=String(t||'').trim().replace(/^(?:the|my|de|het|mijn|le|la|mon|ma|die|das|den|mein\w*|il|lo|mio|mia)\s+/,'').replace(/\s+(?:window|app|venster|fenêtre|fenster|fereastra|fereastră|finestra|game|spel|jeu|spiel|joc|gioco)$/,'').trim();
  return new RegExp('^(?:'+this.IT+')$').test(t)?'':t},
 async run(act,name){try{return await p2desk.win({act,name:name||''})||{}}catch(e){return {}}},
 // what to say after: nothing when it worked (you can see it), a short line when it didn't
 // nothing to say when it worked (you see it). A named window that isn't open: not ours ("close the chat" is the app's).
 async go(act,name){if(this.old())return ww('old');const r=await this.run(act,name);if(r.none)return name?null:ww('nowin',{name:'it'});return ''},
 async handle(text,l,ctx){
  if(!window.p2desk)return null;
  const wa=await this.whatsapp(text,l);if(wa!=null)return wa;
  l=l.replace(/^(?:please|can you|could you|kun je|kan je|peux-tu|kannst du|poți|poti|puoi)\s+/,'').replace(/\s+(?:please|alsjeblieft|svp|s'il te plaît|bitte|te rog|per favore)$/,'').trim();
  // "ferme-le", "închide-l", "chiudilo": the little word for "it" comes off the verb
  l=l.replace(/-(le|la|les|moi|l|o|mi)\b/g,' $1').replace(/^(chiudi|sposta|rendi|apri|mostra|metti|ingrandisci|rimpicciolisci|minimizza|massimizza|centra|ripristina|fai|fa)(lo|la|li|le)(?=\s|$)/,'$1 $2');
  let m;
  // games: "open Fortnite", "start Rocket League", "play Fortnite" (a game, not a song: only when that game is installed)
  if((m=l.match(/^(?:open|start|launch|run|play|boot up|load|speel|open|start|lance|ouvre|joue à|joue a|starte|öffne|spiel|spiele|deschide|pornește|porneste|joacă|joaca|apri|avvia|gioca a)\s+(.{2,40}?)$/))&&!this.old()&&!/\b(?:youtube|spotify|video|song|music|playlist|chess|schaak|game against|tegen)\b/.test(m[1])){
   const name=m[1].replace(/^(?:the|de|het|le|la|die|das|il)\s+/,'').replace(/\s+(?:game|spel|jeu|spiel|joc|gioco)$/,'');
   try{const r=await p2desk.game(name);if(r&&r.ok)return ww('game',{name:r.name||name});if(r&&r.fail)return ww('nogame',{name})}catch(e){}}
  // "show the desktop", "minimise everything"
  if(/^(?:show(?: me)? (?:the )?desktop|go to (?:the )?desktop|minimi[sz]e (?:everything|all(?: windows)?)|hide (?:everything|all windows)|toon (?:het )?bureaublad|alles minimaliseren|afficher le bureau|bureau|desktop anzeigen|alles minimieren|arată desktopul|arata desktopul|mostra (?:il )?desktop)$/.test(l))return this.go('desktop');
  // tabs and pages in the browser in front
  const TAB=[['newtab',/^(?:open )?(?:a )?new tab|nieuw tabblad|nouvel onglet|neuer tab|neues tab|filă nouă|fila noua|nuova scheda$/],['closetab',/^close (?:this |the )?tab|sluit (?:dit |het )?tabblad|ferme (?:l'|cet )?onglet|tab schließen|schließ den tab|închide fila|inchide fila|chiudi (?:la )?scheda$/],
   ['reopen',/^(?:reopen|bring back|undo close)(?: the)?(?: closed| last)? tab$/],['nexttab',/^(?:go to (?:the )?)?next tab|volgend tabblad|onglet suivant|nächster tab|fila următoare|scheda successiva$/],['prevtab',/^(?:go to (?:the )?)?(?:previous|last) tab|vorig tabblad|onglet précédent|vorheriger tab|fila anterioară|scheda precedente$/],
   ['back',/^(?:go )?back(?: a page)?|previous page|ga terug|vorige pagina|retour|page précédente|zurück|înapoi|inapoi|indietro$/],['forward',/^(?:go )?forward(?: a page)?|next page|ga vooruit|volgende pagina|page suivante|vorwärts|înainte|avanti$/],
   ['reload',/^(?:refresh|reload)(?: (?:the |this )?page)?|vernieuw(?: de pagina)?|actualise(?: la page)?|neu laden|aktualisieren|reîncarcă|reincarca|ricarica(?: la pagina)?$/],
   ['zoomin',/^zoom in|inzoomen|zoom avant|vergrößern|mărește|mareste|ingrandisci$/],['zoomout',/^zoom out|uitzoomen|zoom arrière|verkleinern|micșorează|micsoreaza|rimpicciolisci$/],['zoomreset',/^(?:reset (?:the )?zoom|normal zoom|zoom (?:to )?100(?: percent|%)?)$/],
   ['scrolldown',/^scroll(?: a bit)? down|scroll naar beneden|naar beneden scrollen|descends|défile vers le bas|runter ?scrollen|nach unten scrollen|scroll în jos|derulează în jos|scorri giù|scorri in basso$/],['scrollup',/^scroll(?: a bit)? up|scroll naar boven|naar boven scrollen|monte|défile vers le haut|hoch ?scrollen|nach oben scrollen|scroll în sus|derulează în sus|scorri su|scorri in alto$/],
   ['top',/^(?:scroll |go )?(?:to )?the top(?: of the page)?|helemaal naar boven|tout en haut|ganz nach oben|sus de tot|in cima$/],['bottom',/^(?:scroll |go )?(?:to )?the bottom(?: of the page)?|helemaal naar beneden|tout en bas|ganz nach unten|jos de tot|in fondo$/]];
  for(const [k,re] of TAB)if(re.test(l))return this.go(k);
  // full screen for a window (a YouTube video goes full screen in desk-yt.js first)
  if((m=l.match(/^(?:make |put |set |zet |mets |mach |fă |fa |metti )?(.*?)\s*(?:in |op |en |auf |pe |a |to )?(?:full ?screen|fullscreen|volledig scherm|beeldvullend|plein écran|plein ecran|vollbild|ecran complet|schermo intero)$/))&&!/^(?:exit|leave|close|stop|uit|quitte|beende|ieși|iesi|esci)\b/.test(l))return this.go('full',this.target(m[1]));
  if(/^(?:exit|leave|close|stop|end|get out of|undo) (?:the )?full ?screen|^(?:no|not) full ?screen|volledig scherm (?:uit|verlaten)|quitte le plein écran|vollbild (?:beenden|verlassen)|ieși din ecran complet|esci da schermo intero$/.test(l))return this.go('unfull');
  // "move it to the left", "put Spotify bottom right", "snap YouTube to the right half"
  if((m=l.match(/^(?:move|put|snap|drag|send|place|zet|verplaats|schuif|mets|déplace|deplace|setz|verschieb\w*|schieb|mută|muta|pune|sposta|metti)\s+(.+?)\s+(?:to |naar |in |op |à |a |nach |auf |în |in |pe |la |sulla |nella )?(?:the |de |het |la |le |die |den |il )?((?:top|upper|bottom|lower|left|right|middle|center|centre|links|rechts|boven|onder|midden|gauche|droite|haut|bas|milieu|oben|unten|mitte|stânga|stanga|dreapta|sus|jos|centru|sinistra|destra|alto|basso|centro)[\w\s-]*)$/))){
   if(/\b(?:screen|monitor|display|scherm|écran|bildschirm|ecran|schermo)\b/.test(m[2])&&/\b(?:other|next|second|2nd|ander\w*|autre|ander\w*|celălalt|altro)\b/.test(m[2]))return this.go('nextscreen',this.target(m[1]));
   const p=this.pos(m[2]);if(p)return this.go(p,this.target(m[1]))}
  if((m=l.match(/^(?:move|put|send|zet|verplaats|mets|déplace|verschieb\w*|mută|muta|sposta)\s+(.+?)\s+(?:to|on|naar|op|sur|à|auf|pe|sul|sullo)\s+(?:the |de |het |l'|le |den |il |lo )?(?:other|next|second|2nd|ander\w*|tweede|autre|deuxième|ander\w*|zweit\w*|celălalt|celalalt|al doilea|altro|secondo)\s+(?:screen|monitor|display|scherm|écran|bildschirm|ecran|schermo)$/)))return this.go('nextscreen',this.target(m[1]));
  // "bottom left", "to the left" on its own: the window in front
  if(/^(?:to |naar |à |nach |în |a )?(?:the |de |het |la |le |die |den |il )?(?:top|upper|bottom|lower|left|right)(?: (?:left|right|half|side|corner))?$|^(?:links|rechts) ?(?:boven|onder)?$|^(?:boven|onder) ?(?:links|rechts)$|^(?:en )?(?:haut|bas) (?:à )?(?:gauche|droite)$|^(?:oben|unten) (?:links|rechts)$|^(?:stânga|stanga|dreapta) (?:sus|jos)$|^(?:in )?(?:alto|basso) a (?:sinistra|destra)$/.test(l)){const p=this.pos(l.replace(/^(?:to|naar|à|nach|în|a)\s+/,''));if(p)return this.go(p,'')}
  // "make it smaller", "make YouTube bigger", "maximise it", "minimise Spotify"
  if((m=l.match(/^(?:make|maak|rends|fais|mach|fă|fa|rendi|fai)\s+(.+?)\s+(?:a bit |a little |much |way |iets |wat |veel |un peu |plus |etwas |viel |puțin |putin |mai |un po' |molto )?(smaller|bigger|larger|small|big|large|kleiner|groter|klein|groot|plus petit|plus grand|petit|grand|größer|kleiner|groß|mai mic|mai mare|mic|mare|più piccolo|più grande|piccolo|grande)$/))){
   const k=/^(?:smaller|small|kleiner|klein|plus petit|petit|mai mic|mic|più piccolo|piccolo)$/.test(m[2])?'smaller':'bigger';return this.go(k,this.target(m[1]))}
  if((m=l.match(/^(?:maximi[sz]e|maximaliseer|maximise|maximiere|maximizează|maximizeaza|massimizza|enlarge)\s*(.*)$/)))return this.go('max',this.target(m[1]));
  if((m=l.match(/^(?:minimi[sz]e|minimaliseer|minimise|minimiere|minimizează|minimizeaza|minimizza|hide)\s*(.*)$/))&&!/^(?:everything|all)/.test(m[1]))return this.go('min',this.target(m[1]));
  if((m=l.match(/^(?:restore|un-?maximi[sz]e|herstel|restaure|wiederherstellen|restaurează|restaureaza|ripristina)\s*(.*)$/)))return this.go('restore',this.target(m[1]));
  if((m=l.match(/^(?:center|centre|centreer|centre|zentrier\w*|centrează|centreaza|centra)\s*(.*)$/)))return this.go('center',this.target(m[1]));
  // "exit Fortnite" (out of the way, still running) and "close Fortnite" / "quit Fortnite" (closed)
  if((m=l.match(/^(?:exit|leave|get out of|switch away from|tab out of|verlaat|sors de|quitte un instant|verlass\w*|ieși din|iesi din|esci da)\s+(.+)$/))&&!/full ?screen/.test(m[1]))return this.go('exit',this.target(m[1]));
  if((m=l.match(/^(?:close|quit|kill|sluit|ferme|quitte|schließ\w*|schliess\w*|beende|închide|inchide|chiudi)\s+(.+)$/))&&!/\b(?:tab|tabblad|onglet|fila|scheda)\b/.test(m[1])){
   const t=this.target(m[1]);if(/^(?:the music|music|spotify music|de muziek)$/.test(t))return null;return this.go('close',t)}
  if(/^(?:close|sluit|ferme|schließ|schliess|închide|inchide|chiudi)$/.test(l))return this.go('close','');
  // "go to Spotify", "switch to Opera": the window, when it's open (otherwise "open …" starts it)
  if((m=l.match(/^(?:switch|go|jump|change|flip|ga|wissel|schakel|va|passe|bascule|geh|wechsle|wechsel|du-te|treci|comută|vai|passa)\s+(?:back\s+|terug\s+|zurück\s+|înapoi\s+)?(?:to|naar|à|a|au|zu|zum|zur|la|pe|in|su)\s+(.+)$/))&&!this.old()){
   const t=this.target(m[1]);if(!t||/^(?:the )?(?:desktop|top|bottom|next tab|previous tab|sleep)$/.test(t))return null;
   const r=await this.run('switch',t);if(r.ok)return '';return null}
  if((m=l.match(/^(?:bring up|bring back|show me|show|toon|montre|zeig|arată|arata|mostra)\s+(?:the |my |de |mijn |le |la |mon |ma |die |das |mein\w* |il |la mia |il mio )?(.+?)\s+(?:window|venster|fenêtre|fenster|fereastra|finestra)$/))&&!this.old()){
   const r=await this.run('switch',this.target(m[1]));if(r.ok)return '';return ww('nowin',{name:m[1]})}
  return null},
 // Settings > Thaleon: an older Paul2 for Windows than this page needs
 settings(c){if(!this.newer(c))return '';
  return '<a class="item" href="'+esc(Desk.DOWNLOAD)+'" download>'+I('download')+'<span class="t"><b>'+esc(ww('newer'))+'</b><small>'+esc(ww('newerd'))+'</small></span>'+I('chev','chev')+'</a>'}};
