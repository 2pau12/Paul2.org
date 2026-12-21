/* ---------- More of Thaleon in Paul2 for Windows (Paul2, Dec 21) ----------
   - websites in the browser you picked, searches with your search engine ("search for …", "google …",
     "search Netflix for …"), Wikipedia read out loud ("look up … on Wikipedia")
   - research: "research …" gathers Wikipedia and the news, writes a short report with sources into the Thaleon chat
   - the morning briefing, offered the first time you use the PC in the morning
   - only for @paul2: away mode ("I'll be away for two weeks"), PowerShell, the server, p2update (asks first)
   - screen control: "open Claude and go to project … and say …", "take over: …", "click …"
   Own words in 6 languages (XW), so the app's i18n keys stay untouched. */
const XW={
 en:{brH:'Open websites in',brDef:'Windows’ default browser',enH:'Search with',morn:'Morning briefing',mornd:'The first time you use your PC in the morning, Thaleon offers your briefing: plan, weather, messages and news.',
  see:'Screen control',seed:'Thaleon looks at your screen and clicks and types for you. Esc, or moving the mouse, stops it.',seeNo:'Needs a model that can see your screen (about 6 GB, in Ollama).',seeGet:'Download it',seeGetting:'Downloading… this takes a while. You can keep using your PC.',seeOk:'Ready ({m}).',seeFailDl:'The download didn’t work. Is Ollama running?',
  own:'Only for you (@paul2)',host:'Your server (for p2update)',hostd:'Like root@your-server-ip, or a name from your SSH config.',save:'Save',awayOn:'Away mode is on until {date}.',awayOff:'Away mode: say “I’ll be away for two weeks”.',awayStop:'Turn off away mode',
  search:'Here’s {engine} for {q}.',site:'Here’s {site} for {q}.',wikiOpen:'The article is open in your browser.',wikiNone:'I couldn’t find that on Wikipedia.',
  researching:'Researching {q}…',reportTitle:'Research: {q}',sources:'Sources',researchDone:'The full report with sources is in your Thaleon chat.',researchNone:'I couldn’t find enough about {q}.',openReport:'Open the report',
  owner:'That only works on Paul2’s own account.',
  awayAsk:'While you’re away I’ll keep this PC awake for {days} days: no sleep, Windows updates paused so it won’t restart, Ollama and Paul2 starting with Windows, and a check every 5 minutes that the AI models still answer. Windows will ask for permission once. Shall I?',
  awayDone:'Away mode is on until {date}. The PC stays awake and the AI models keep running.',awayUpd:'Windows updates aren’t paused yet: click “Pause updates” on the page I opened.',awayNoOllama:'I didn’t find Ollama, so make sure it starts with Windows.',awayTip:'One thing only you can do: in the BIOS, set “Restore on AC power loss” to On, so it starts again after a power cut.',
  back:'Welcome back! Away mode is off and the sleep settings are back to how they were.',noHost:'Add your server first: Settings, Thaleon, Your server.',
  shell:'Opening PowerShell.',ssh:'Connecting to your server in PowerShell.',updAsk:'Run p2update on {host}?',updDone:'Running p2update on your server. Watch the PowerShell window.',
  seeNoModel:'For that I need a model that can see your screen. Download it in Settings, Thaleon (about 6 GB).',seeNoOllama:'Screen control needs Ollama on this PC.',
  seeStop:'Stopped.',seeMouse:'You moved the mouse, so I stopped.',seeLimit:'I stopped: that took too many steps.',seeFail:'I couldn’t finish that.',seeWhat:'What should I do on your screen?',seeBusy:'I’m already busy on your screen. Press Esc to stop me.',
  opened:'I opened {what}.',no:'Okay, I won’t.',morningQ:'Good morning! Want your briefing?',morningBtn:'Hear it'},
 nl:{brH:'Websites openen in',brDef:'Standaardbrowser van Windows',enH:'Zoeken met',morn:'Ochtendbriefing',mornd:'De eerste keer dat je je pc ’s ochtends gebruikt, biedt Thaleon je briefing aan: planning, weer, berichten en nieuws.',
  see:'Scherm bedienen',seed:'Thaleon kijkt naar je scherm en klikt en typt voor je. Esc, of zelf de muis bewegen, stopt het.',seeNo:'Heeft een model nodig dat je scherm kan zien (ongeveer 6 GB, in Ollama).',seeGet:'Downloaden',seeGetting:'Bezig met downloaden… dit duurt even. Je kan je pc gewoon gebruiken.',seeOk:'Klaar ({m}).',seeFailDl:'Het downloaden lukte niet. Draait Ollama?',
  own:'Alleen voor jou (@paul2)',host:'Je server (voor p2update)',hostd:'Zoals root@ip-van-je-server, of een naam uit je SSH-config.',save:'Bewaren',awayOn:'Afwezigheidsmodus staat aan tot {date}.',awayOff:'Afwezigheidsmodus: zeg “ik ben twee weken weg”.',awayStop:'Afwezigheidsmodus uitzetten',
  search:'Hier is {engine} voor {q}.',site:'Hier is {site} voor {q}.',wikiOpen:'Het artikel staat open in je browser.',wikiNone:'Dat vond ik niet op Wikipedia.',
  researching:'Ik zoek {q} uit…',reportTitle:'Onderzoek: {q}',sources:'Bronnen',researchDone:'Het volledige verslag met bronnen staat in je Thaleon-chat.',researchNone:'Ik vond niet genoeg over {q}.',openReport:'Verslag openen',
  owner:'Dat werkt alleen op het eigen account van Paul2.',
  awayAsk:'Terwijl je weg bent hou ik deze pc {days} dagen wakker: geen slaapstand, Windows-updates gepauzeerd zodat hij niet herstart, Ollama en Paul2 starten met Windows, en elke 5 minuten kijk ik of de AI-modellen nog antwoorden. Windows vraagt één keer toestemming. Zal ik?',
  awayDone:'Afwezigheidsmodus staat aan tot {date}. De pc blijft wakker en de AI-modellen blijven draaien.',awayUpd:'De Windows-updates zijn nog niet gepauzeerd: klik op “Updates onderbreken” op de pagina die ik opende.',awayNoOllama:'Ik vond Ollama niet, zorg dat het met Windows start.',awayTip:'Eén ding kan alleen jij: zet in het BIOS “Restore on AC power loss” op On, zodat hij na een stroompanne weer start.',
  back:'Welkom terug! De afwezigheidsmodus staat uit en de slaapstand staat weer zoals voordien.',noHost:'Voeg eerst je server toe: Instellingen, Thaleon, Je server.',
  shell:'Ik open PowerShell.',ssh:'Ik maak verbinding met je server in PowerShell.',updAsk:'p2update uitvoeren op {host}?',updDone:'p2update draait op je server. Kijk mee in het PowerShell-venster.',
  seeNoModel:'Daarvoor heb ik een model nodig dat je scherm kan zien. Download het in Instellingen, Thaleon (ongeveer 6 GB).',seeNoOllama:'Scherm bedienen heeft Ollama nodig op deze pc.',
  seeStop:'Gestopt.',seeMouse:'Je bewoog de muis, dus ik stopte.',seeLimit:'Ik stopte: dat waren te veel stappen.',seeFail:'Dat kreeg ik niet klaar.',seeWhat:'Wat moet ik op je scherm doen?',seeBusy:'Ik ben al bezig op je scherm. Druk op Esc om me te stoppen.',
  opened:'Ik opende {what}.',no:'Oké, dan niet.',morningQ:'Goedemorgen! Wil je je briefing?',morningBtn:'Laat horen'},
 fr:{brH:'Ouvrir les sites dans',brDef:'Le navigateur par défaut de Windows',enH:'Rechercher avec',morn:'Briefing du matin',mornd:'La première fois que tu utilises ton PC le matin, Thaleon te propose ton briefing : planning, météo, messages et actus.',
  see:'Contrôle de l’écran',seed:'Thaleon regarde ton écran, clique et tape pour toi. Échap, ou bouger la souris, l’arrête.',seeNo:'Il faut un modèle qui voit ton écran (environ 6 Go, dans Ollama).',seeGet:'Le télécharger',seeGetting:'Téléchargement… ça prend du temps. Tu peux continuer à utiliser ton PC.',seeOk:'Prêt ({m}).',seeFailDl:'Le téléchargement n’a pas marché. Ollama tourne-t-il ?',
  own:'Seulement pour toi (@paul2)',host:'Ton serveur (pour p2update)',hostd:'Comme root@ip-de-ton-serveur, ou un nom de ta config SSH.',save:'Enregistrer',awayOn:'Le mode absence est actif jusqu’au {date}.',awayOff:'Mode absence : dis « je serai absent deux semaines ».',awayStop:'Désactiver le mode absence',
  search:'Voici {engine} pour {q}.',site:'Voici {site} pour {q}.',wikiOpen:'L’article est ouvert dans ton navigateur.',wikiNone:'Je n’ai pas trouvé ça sur Wikipédia.',
  researching:'Je me renseigne sur {q}…',reportTitle:'Recherche : {q}',sources:'Sources',researchDone:'Le rapport complet avec les sources est dans ton chat Thaleon.',researchNone:'Je n’ai pas trouvé assez sur {q}.',openReport:'Ouvrir le rapport',
  owner:'Ça ne marche que sur le compte de Paul2.',
  awayAsk:'Pendant ton absence, je garde ce PC éveillé {days} jours : pas de veille, mises à jour Windows en pause pour qu’il ne redémarre pas, Ollama et Paul2 au démarrage de Windows, et une vérification toutes les 5 minutes que les modèles d’IA répondent. Windows demandera l’autorisation une fois. Je le fais ?',
  awayDone:'Le mode absence est actif jusqu’au {date}. Le PC reste éveillé et les modèles d’IA continuent de tourner.',awayUpd:'Les mises à jour Windows ne sont pas encore en pause : clique sur « Suspendre les mises à jour » sur la page que j’ai ouverte.',awayNoOllama:'Je n’ai pas trouvé Ollama, vérifie qu’il démarre avec Windows.',awayTip:'Une chose que toi seul peux faire : dans le BIOS, mets « Restore on AC power loss » sur On, pour qu’il redémarre après une coupure de courant.',
  back:'Bon retour ! Le mode absence est désactivé et la mise en veille est comme avant.',noHost:'Ajoute d’abord ton serveur : Paramètres, Thaleon, Ton serveur.',
  shell:'J’ouvre PowerShell.',ssh:'Je me connecte à ton serveur dans PowerShell.',updAsk:'Lancer p2update sur {host} ?',updDone:'p2update tourne sur ton serveur. Regarde la fenêtre PowerShell.',
  seeNoModel:'Pour ça, il me faut un modèle qui voit ton écran. Télécharge-le dans Paramètres, Thaleon (environ 6 Go).',seeNoOllama:'Le contrôle de l’écran a besoin d’Ollama sur ce PC.',
  seeStop:'Arrêté.',seeMouse:'Tu as bougé la souris, alors je me suis arrêté.',seeLimit:'Je me suis arrêté : il fallait trop d’étapes.',seeFail:'Je n’ai pas pu finir.',seeWhat:'Que dois-je faire sur ton écran ?',seeBusy:'Je suis déjà occupé sur ton écran. Appuie sur Échap pour m’arrêter.',
  opened:'J’ai ouvert {what}.',no:'D’accord, je ne le fais pas.',morningQ:'Bonjour ! Tu veux ton briefing ?',morningBtn:'Écouter'},
 de:{brH:'Websites öffnen in',brDef:'Standardbrowser von Windows',enH:'Suchen mit',morn:'Morgen-Briefing',mornd:'Wenn du deinen PC morgens zum ersten Mal benutzt, bietet Thaleon dein Briefing an: Plan, Wetter, Nachrichten und News.',
  see:'Bildschirm steuern',seed:'Thaleon schaut auf deinen Bildschirm und klickt und tippt für dich. Esc, oder die Maus selbst bewegen, stoppt es.',seeNo:'Braucht ein Modell, das deinen Bildschirm sieht (etwa 6 GB, in Ollama).',seeGet:'Herunterladen',seeGetting:'Wird heruntergeladen… das dauert. Du kannst deinen PC weiter benutzen.',seeOk:'Bereit ({m}).',seeFailDl:'Der Download hat nicht geklappt. Läuft Ollama?',
  own:'Nur für dich (@paul2)',host:'Dein Server (für p2update)',hostd:'Wie root@ip-deines-servers, oder ein Name aus deiner SSH-Config.',save:'Speichern',awayOn:'Der Abwesenheitsmodus ist an bis {date}.',awayOff:'Abwesenheitsmodus: sag „ich bin zwei Wochen weg“.',awayStop:'Abwesenheitsmodus ausschalten',
  search:'Hier ist {engine} für {q}.',site:'Hier ist {site} für {q}.',wikiOpen:'Der Artikel ist in deinem Browser offen.',wikiNone:'Das habe ich auf Wikipedia nicht gefunden.',
  researching:'Ich recherchiere {q}…',reportTitle:'Recherche: {q}',sources:'Quellen',researchDone:'Der ganze Bericht mit Quellen ist in deinem Thaleon-Chat.',researchNone:'Ich habe nicht genug über {q} gefunden.',openReport:'Bericht öffnen',
  owner:'Das geht nur auf Paul2s eigenem Konto.',
  awayAsk:'Während du weg bist, halte ich diesen PC {days} Tage wach: kein Ruhezustand, Windows-Updates pausiert, damit er nicht neu startet, Ollama und Paul2 starten mit Windows, und alle 5 Minuten prüfe ich, ob die KI-Modelle noch antworten. Windows fragt einmal um Erlaubnis. Soll ich?',
  awayDone:'Der Abwesenheitsmodus ist an bis {date}. Der PC bleibt wach und die KI-Modelle laufen weiter.',awayUpd:'Die Windows-Updates sind noch nicht pausiert: klick auf der geöffneten Seite auf „Updates pausieren“.',awayNoOllama:'Ich habe Ollama nicht gefunden, sorg dafür, dass es mit Windows startet.',awayTip:'Eins kannst nur du: stell im BIOS „Restore on AC power loss“ auf On, damit er nach einem Stromausfall wieder startet.',
  back:'Willkommen zurück! Der Abwesenheitsmodus ist aus und der Ruhezustand ist wieder wie vorher.',noHost:'Trag zuerst deinen Server ein: Einstellungen, Thaleon, Dein Server.',
  shell:'Ich öffne PowerShell.',ssh:'Ich verbinde mich in PowerShell mit deinem Server.',updAsk:'p2update auf {host} ausführen?',updDone:'p2update läuft auf deinem Server. Schau ins PowerShell-Fenster.',
  seeNoModel:'Dafür brauche ich ein Modell, das deinen Bildschirm sieht. Lade es in Einstellungen, Thaleon herunter (etwa 6 GB).',seeNoOllama:'Bildschirm steuern braucht Ollama auf diesem PC.',
  seeStop:'Gestoppt.',seeMouse:'Du hast die Maus bewegt, also habe ich aufgehört.',seeLimit:'Ich habe aufgehört: das waren zu viele Schritte.',seeFail:'Das habe ich nicht geschafft.',seeWhat:'Was soll ich auf deinem Bildschirm tun?',seeBusy:'Ich bin schon auf deinem Bildschirm beschäftigt. Drück Esc, um mich zu stoppen.',
  opened:'Ich habe {what} geöffnet.',no:'Okay, dann nicht.',morningQ:'Guten Morgen! Willst du dein Briefing?',morningBtn:'Anhören'},
 ro:{brH:'Deschide site-urile în',brDef:'Browserul implicit din Windows',enH:'Caută cu',morn:'Rezumatul de dimineață',mornd:'Prima dată când folosești PC-ul dimineața, Thaleon îți oferă rezumatul: plan, vreme, mesaje și știri.',
  see:'Control al ecranului',seed:'Thaleon se uită la ecranul tău și dă clic și scrie pentru tine. Esc, sau mișcarea mouse-ului, îl oprește.',seeNo:'Are nevoie de un model care vede ecranul (cam 6 GB, în Ollama).',seeGet:'Descarcă-l',seeGetting:'Se descarcă… durează puțin. Poți folosi PC-ul în continuare.',seeOk:'Gata ({m}).',seeFailDl:'Descărcarea n-a mers. Rulează Ollama?',
  own:'Doar pentru tine (@paul2)',host:'Serverul tău (pentru p2update)',hostd:'De exemplu root@ip-ul-serverului, sau un nume din configurația SSH.',save:'Salvează',awayOn:'Modul plecat e activ până pe {date}.',awayOff:'Modul plecat: spune „voi fi plecat două săptămâni”.',awayStop:'Oprește modul plecat',
  search:'Iată {engine} pentru {q}.',site:'Iată {site} pentru {q}.',wikiOpen:'Articolul e deschis în browser.',wikiNone:'N-am găsit asta pe Wikipedia.',
  researching:'Mă documentez despre {q}…',reportTitle:'Cercetare: {q}',sources:'Surse',researchDone:'Raportul complet cu surse e în chatul tău cu Thaleon.',researchNone:'N-am găsit destule despre {q}.',openReport:'Deschide raportul',
  owner:'Asta merge doar pe contul lui Paul2.',
  awayAsk:'Cât ești plecat, țin PC-ul treaz {days} zile: fără somn, actualizările Windows puse pe pauză ca să nu repornească, Ollama și Paul2 pornesc cu Windows, și verific la fiecare 5 minute că modelele AI răspund. Windows va cere permisiunea o dată. Să fac asta?',
  awayDone:'Modul plecat e activ până pe {date}. PC-ul rămâne treaz și modelele AI merg mai departe.',awayUpd:'Actualizările Windows nu sunt încă pe pauză: apasă „Întrerupe actualizările” pe pagina pe care am deschis-o.',awayNoOllama:'N-am găsit Ollama, asigură-te că pornește cu Windows.',awayTip:'Un lucru doar tu poți face: în BIOS, pune „Restore on AC power loss” pe On, ca să pornească din nou după o pană de curent.',
  back:'Bine ai revenit! Modul plecat e oprit și setările de somn sunt ca înainte.',noHost:'Adaugă mai întâi serverul: Setări, Thaleon, Serverul tău.',
  shell:'Deschid PowerShell.',ssh:'Mă conectez la serverul tău în PowerShell.',updAsk:'Rulez p2update pe {host}?',updDone:'p2update rulează pe serverul tău. Urmărește fereastra PowerShell.',
  seeNoModel:'Pentru asta am nevoie de un model care vede ecranul. Descarcă-l în Setări, Thaleon (cam 6 GB).',seeNoOllama:'Controlul ecranului are nevoie de Ollama pe acest PC.',
  seeStop:'M-am oprit.',seeMouse:'Ai mișcat mouse-ul, așa că m-am oprit.',seeLimit:'M-am oprit: erau prea mulți pași.',seeFail:'N-am reușit să termin.',seeWhat:'Ce să fac pe ecranul tău?',seeBusy:'Sunt deja ocupat pe ecranul tău. Apasă Esc ca să mă oprești.',
  opened:'Am deschis {what}.',no:'Bine, nu fac.',morningQ:'Bună dimineața! Vrei rezumatul?',morningBtn:'Ascultă'},
 it:{brH:'Apri i siti in',brDef:'Il browser predefinito di Windows',enH:'Cerca con',morn:'Briefing del mattino',mornd:'La prima volta che usi il PC al mattino, Thaleon ti offre il briefing: piano, meteo, messaggi e notizie.',
  see:'Controllo dello schermo',seed:'Thaleon guarda il tuo schermo e clicca e scrive per te. Esc, o muovere il mouse, lo ferma.',seeNo:'Serve un modello che veda lo schermo (circa 6 GB, in Ollama).',seeGet:'Scaricalo',seeGetting:'Download in corso… ci vuole un po’. Puoi continuare a usare il PC.',seeOk:'Pronto ({m}).',seeFailDl:'Il download non è riuscito. Ollama è in esecuzione?',
  own:'Solo per te (@paul2)',host:'Il tuo server (per p2update)',hostd:'Come root@ip-del-server, o un nome dalla tua configurazione SSH.',save:'Salva',awayOn:'La modalità assenza è attiva fino al {date}.',awayOff:'Modalità assenza: di’ “starò via due settimane”.',awayStop:'Disattiva la modalità assenza',
  search:'Ecco {engine} per {q}.',site:'Ecco {site} per {q}.',wikiOpen:'L’articolo è aperto nel browser.',wikiNone:'Non l’ho trovato su Wikipedia.',
  researching:'Faccio ricerche su {q}…',reportTitle:'Ricerca: {q}',sources:'Fonti',researchDone:'Il rapporto completo con le fonti è nella tua chat con Thaleon.',researchNone:'Non ho trovato abbastanza su {q}.',openReport:'Apri il rapporto',
  owner:'Funziona solo sull’account di Paul2.',
  awayAsk:'Mentre sei via tengo questo PC acceso per {days} giorni: niente sospensione, aggiornamenti di Windows in pausa così non si riavvia, Ollama e Paul2 all’avvio di Windows, e ogni 5 minuti controllo che i modelli di IA rispondano. Windows chiederà il permesso una volta. Procedo?',
  awayDone:'La modalità assenza è attiva fino al {date}. Il PC resta acceso e i modelli di IA continuano a girare.',awayUpd:'Gli aggiornamenti di Windows non sono ancora in pausa: clicca “Sospendi aggiornamenti” nella pagina che ho aperto.',awayNoOllama:'Non ho trovato Ollama, assicurati che parta con Windows.',awayTip:'Una cosa puoi farla solo tu: nel BIOS imposta “Restore on AC power loss” su On, così si riaccende dopo un blackout.',
  back:'Bentornato! La modalità assenza è disattivata e la sospensione è come prima.',noHost:'Aggiungi prima il server: Impostazioni, Thaleon, Il tuo server.',
  shell:'Apro PowerShell.',ssh:'Mi collego al tuo server in PowerShell.',updAsk:'Eseguo p2update su {host}?',updDone:'p2update è in esecuzione sul server. Guarda la finestra di PowerShell.',
  seeNoModel:'Per questo mi serve un modello che veda lo schermo. Scaricalo in Impostazioni, Thaleon (circa 6 GB).',seeNoOllama:'Il controllo dello schermo ha bisogno di Ollama su questo PC.',
  seeStop:'Fermato.',seeMouse:'Hai mosso il mouse, quindi mi sono fermato.',seeLimit:'Mi sono fermato: servivano troppi passaggi.',seeFail:'Non sono riuscito a finire.',seeWhat:'Cosa devo fare sul tuo schermo?',seeBusy:'Sto già lavorando sul tuo schermo. Premi Esc per fermarmi.',
  opened:'Ho aperto {what}.',no:'Va bene, non lo faccio.',morningQ:'Buongiorno! Vuoi il tuo briefing?',morningBtn:'Ascolta'}};
const xw=(k,o)=>{let s=(XW[LANG]||XW.en)[k]||XW.en[k]||k;for(const x in o||{})s=s.split('{'+x+'}').join(o[x]);return s};

const DeskPC={pending:null,pulling:false,
 owner(){return String(me()?.username||'').toLowerCase()==='paul2'},
 YES:/^(?:yes|yeah|yep|yup|sure|ok(?:ay)?|do it|go ahead|go|please|carry on|continue|ja|jawel|jazeker|doe maar|ga je gang|ga verder|oui|ouais|vas-y|bien sûr|continue|genau|klar|mach|mach weiter|weiter|da|sigur|fă-o|fa-o|continuă|continua|sì|si|certo|vai|procedi|continua)\b/i,
 NO:/^(?:no|nope|don'?t|cancel|stop|never ?mind|nee|neen|niet|annuleer|stop|non|annule|arrête|nein|abbrechen|stopp|nu|anulează|anuleaza|oprește|opreste|no grazie|annulla|fermati)\b/i,
 SITEQ:{amazon:['Amazon','https://www.amazon.com/s?k='],netflix:['Netflix','https://www.netflix.com/search?q='],reddit:['Reddit','https://www.reddit.com/search/?q='],
  github:['GitHub','https://github.com/search?q='],twitch:['Twitch','https://www.twitch.tv/search?term='],tiktok:['TikTok','https://www.tiktok.com/search?q='],
  x:['X','https://x.com/search?q='],twitter:['X','https://x.com/search?q='],instagram:['Instagram','https://www.instagram.com/explore/search/keyword/?q='],
  ebay:['eBay','https://www.ebay.com/sch/i.html?_nkw='],'bol.com':['bol','https://www.bol.com/be/nl/s/?searchtext='],bol:['bol','https://www.bol.com/be/nl/s/?searchtext='],
  emag:['eMAG','https://www.emag.ro/search/'],imdb:['IMDb','https://www.imdb.com/find/?q='],pinterest:['Pinterest','https://www.pinterest.com/search/pins/?q='],
  linkedin:['LinkedIn','https://www.linkedin.com/search/results/all/?keywords='],soundcloud:['SoundCloud','https://soundcloud.com/search?q='],
  'google images':['Google Images','https://www.google.com/search?tbm=isch&q='],images:['Google Images','https://www.google.com/search?tbm=isch&q='],
  'google translate':['Google Translate','https://translate.google.com/?text='],translate:['Google Translate','https://translate.google.com/?text='],
  google:['Google','https://www.google.com/search?q='],bing:['Bing','https://www.bing.com/search?q='],duckduckgo:['DuckDuckGo','https://duckduckgo.com/?q='],ecosia:['Ecosia','https://www.ecosia.org/search?q='],
  spotify:['Spotify','spotify:search:']},
 ON:'(?:on|op|sur|auf|pe|su|in|at|bij)',
 // ---------- everything this file answers; null = not for it ----------
 async handle(text,l,ctx,first){
  if(first){const p=this.pending;this.pending=null;   // the answer to Thaleon's last question
   if(!p||Date.now()>p.until)return null;
   if(this.NO.test(l))return p.kind==='screen'?xw('seeStop'):xw('no');
   if(p.kind==='screen')return this.screen(null,{resume:true,answer:text});
   if(this.YES.test(l)){if(p.kind==='away')return this.awayGo(p.days);if(p.kind==='update')return this.term('update')}
   return null}
  let r;
  if((r=await this.research(text,l))!=null)return r;
  if((r=await this.wiki(text,l))!=null)return r;
  if((r=await this.search(text,l))!=null)return r;
  if((r=await this.screenAsk(text,l))!=null)return r;
  return null},
 // ---------- only for @paul2 ----------
 AWAY:/\b(?:i'?ll be|i will be|i'?m going to be|i am going to be|i'?m going|i am going|going)\s+(?:\w+\s+){0,2}away\b|\baway mode(?:\s+on)?$|^(?:turn on|start|switch on) away mode|\bkeep (?:my |the |this )?(?:pc|computer|laptop) (?:on|awake|running)\b|\b(?:make sure|ensure) (?:that )?(?:my |the |this )?(?:pc|computer|laptop) (?:doesn'?t|does not|won'?t|will not) (?:sleep|shut|turn off|stop|go to sleep)|\bik ben (?:\w+\s+){0,3}weg\b|\bik ga (?:\w+\s+){0,3}weg\b|afwezigheidsmodus(?: aan)?$|\bje (?:serai|vais être) absente?\b|\bje pars (?:pour )?\w+ (?:jours|semaines)|mode absence|\bich bin (?:\w+\s+){0,3}weg\b|\bich werde (?:\w+\s+){0,3}weg sein\b|abwesenheitsmodus(?: an)?$|\bvoi fi plecat[ăa]?\b|\bplec (?:pentru |pe )?\w+ (?:zile|săptămâni|saptamani)|modul plecat|\bsarò via\b|\bstarò via\b|\bsarò fuori\b|modalità assenza/,
 BACK:/^(?:i'?m back|i am back|(?:turn off|stop|end|switch off) away mode|away mode off|ik ben (?:weer )?terug|afwezigheidsmodus uit|je suis (?:de )?retour|désactive le mode absence|ich bin (?:wieder )?zurück|abwesenheitsmodus aus|m-am întors|m-am intors|am revenit|oprește modul plecat|sono tornat[oa]|disattiva (?:la )?modalità assenza)/,
 UPD:/\bp2 ?update\b|\bupdate (?:the |my )?(?:paul2 )?server\b|\bserver (?:updaten|bijwerken)\b/,
 SSH:/\b(?:connect|ssh|log ?in|sign in|verbind\w*|connecte\w*|verbinde\w*|conectează|conecteaza|collega\w*)\b.*\b(?:server|hetzner|serveur)\b|^ssh\b/,
 SHELL:/^(?:please\s+)?(?:open|start|launch|run|ga naar|ouvre|lance|öffne|starte|deschide|pornește|porneste|apri|avvia)\s+(?:a\s+|een\s+|un\s+|une\s+|ein\s+|eine\s+)?(?:new\s+)?(?:powershell|power shell|terminal|the terminal|windows terminal|command prompt|cmd|opdrachtprompt)$/,
 async mine(l){
  const upd=this.UPD.test(l),away=this.AWAY.test(l)&&!/\b(?:what|how|why|wat|hoe|comment|wie|cum|come)\b/.test(l.split(' ')[0]),back=this.BACK.test(l),ssh=this.SSH.test(l),sh=this.SHELL.test(l);
  if(!(upd||away||back||ssh||sh))return null;
  if(!this.owner())return xw('owner');
  if(back)return this.awayOff();
  if(away){const days=this.days(l);this.pending={kind:'away',days,until:Date.now()+90000};return xw('awayAsk',{days})}
  const host=Desk.cfg&&Desk.cfg.sshHost;
  if(upd){if(!host)return xw('noHost');this.pending={kind:'update',until:Date.now()+60000};return xw('updAsk',{host})}
  if(ssh){if(!host)return xw('noHost');return this.term('ssh')}
  return this.term('shell')},
 days(l){const W={a:1,one:1,two:2,three:3,four:4,een:1,'één':1,twee:2,drie:3,vier:4,un:1,une:1,deux:2,trois:3,quatre:4,ein:1,eine:1,einen:1,zwei:2,drei:3,'o':1,'două':2,doua:2,trei:3,patru:4,uno:1,una:1,due:2,tre:3,quattro:4};
  const m=l.match(/\b(\d{1,2}|a|an|one|two|three|four|een|één|twee|drie|vier|un|une|deux|trois|quatre|ein|eine|einen|zwei|drei|o|două|doua|trei|patru|uno|una|due|tre|quattro)\s+(days?|weeks?|months?|dagen|dag|weken|week|maand|jours?|semaines?|mois|tage?n?|wochen?|monate?n?|zile|zi|săptămâni|saptamani|săptămână|saptamana|luni|lună|luna|giorni|giorno|settimane|settimana|mesi|mese)\b/);
  if(!m)return 14;const n=+m[1]||W[m[1]]||1,u=m[2];
  return Math.min(60,/^(?:w|se|săp|sap)/.test(u)?n*7:/^(?:mo|maa|moi|lun|me)/.test(u)?n*30:n)},
 async awayGo(days){Hey.show('think',null);let r;try{r=await p2desk.away({on:true,days})}catch(e){}
  if(!r||!r.on)return xw('seeFail');
  const date=new Date(r.until).toLocaleDateString(LOC(),{weekday:'long',day:'numeric',month:'long'}),out=[xw('awayDone',{date})];
  if(!(r.done||[]).includes('updates'))out.push(xw('awayUpd'));
  if(r.ollama==='none')out.push(xw('awayNoOllama'));
  out.push(xw('awayTip'));
  try{Desk.cfg=await p2desk.get()}catch(e){}
  return out.join(' ')},
 async awayOff(){try{await p2desk.away({on:false})}catch(e){}try{Desk.cfg=await p2desk.get()}catch(e){}return xw('back')},
 async term(op){let r;try{r=await p2desk.term(op)}catch(e){}
  if(r==='nohost')return xw('noHost');if(r!=='ok')return xw('seeFail');
  return xw(op==='update'?'updDone':op==='ssh'?'ssh':'shell')},
 // ---------- searches and websites ----------
 site(name){name=name.replace(/^(?:the\s+)?/,'').replace(/\.com$/,m=>name==='bol.com'?m:'').trim();return this.SITEQ[name]?[name,...this.SITEQ[name]]:null},
 async open(url){try{await p2desk.open(url)}catch(e){}},
 async search(text,l){
  const S='(?:search|look up|find|look for|zoek(?: op)?|cherche|such\\w*|caută|cauta|cerca)';
  let m=l.match(new RegExp('^(?:please\\s+)?'+S+'\\s+(?:for\\s+|naar\\s+|nach\\s+|după\\s+|dupa\\s+)?(.+?)\\s+'+this.ON+'\\s+([a-z. ]{1,20})$'))
   ||l.match(/^(?:please\s+)?(?:search|zoek(?: op)?|cherche sur|such\w* (?:auf|in|bei)|caută pe|cauta pe|cerca su)\s+([a-z. ]{1,20}?)\s+(?:for|naar|pour|nach|după|dupa|per)\s+(.+)$/)&&(([a,b,c])=>[a,c,b])(l.match(/^(?:please\s+)?(?:search|zoek(?: op)?|cherche sur|such\w* (?:auf|in|bei)|caută pe|cauta pe|cerca su)\s+([a-z. ]{1,20}?)\s+(?:for|naar|pour|nach|după|dupa|per)\s+(.+)$/))
   ||l.match(/^(?:please\s+)?(?:open|go to|ga naar|ouvre|öffne|deschide|apri)\s+([a-z. ]{1,20}?)\s+(?:and|en|et|und|și|si|e)\s+(?:search|look|zoek|cherche|such\w*|caută|cauta|cerca)(?:\s+(?:for|naar|pour|nach|după|dupa|per))?\s+(.+)$/)&&(([a,b,c])=>[a,c,b])(l.match(/^(?:please\s+)?(?:open|go to|ga naar|ouvre|öffne|deschide|apri)\s+([a-z. ]{1,20}?)\s+(?:and|en|et|und|și|si|e)\s+(?:search|look|zoek|cherche|such\w*|caută|cauta|cerca)(?:\s+(?:for|naar|pour|nach|după|dupa|per))?\s+(.+)$/));
  if(m){const s=this.site(m[2]);
   if(s&&!/^(?:youtube|wikipedia|wiki)$/.test(s[0])){const q=m[1].trim();
    if(s[0]==='spotify'){await this.open('spotify:search:'+encodeURIComponent(q));return dw('spotify',{what:q})}
    await this.open(s[2]+encodeURIComponent(q));return xw('site',{site:s[1],q})}}
  // "google cats", "search the web for cats", "search for cats" (your search engine)
  m=l.match(/^(google|bing)\s+(?!it$)(.+)$/);
  if(m){const e=this.SITEQ[m[1]];await this.open(e[1]+encodeURIComponent(m[2]));return xw('search',{engine:e[0],q:m[2]})}
  m=l.match(/^(?:please\s+)?(?:search (?:the web |the internet |online |on the internet |on google |on the web )?for|search online|look up online|zoek (?:op internet |online |op het web |op google )?naar|cherche (?:sur internet |en ligne |sur google |sur le web )|recherche (?:sur internet |en ligne |sur google )|such (?:im internet |online |bei google |im web )?nach|caută (?:pe internet |online |pe google )|cauta (?:pe internet |online |pe google )|cerca (?:su internet |online |su google |sul web ))\s*(.+)$/);
  if(m&&m[1].length>1){const c=Desk.cfg||{},e=(c.engines||[]).find(x=>x[0]===c.engine)||['google','Google','https://www.google.com/search?q='];
   await this.open(e[2]+encodeURIComponent(m[1]));return xw('search',{engine:e[1],q:m[1]})}
  return null},
 // ---------- Wikipedia ----------
 W:'(?:wikipedia|wikipédia|wiki)',
 async wikiGet(q,lang,n,sentences){
  const u='https://'+lang+'.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search&gsrsearch='+encodeURIComponent(q)+'&gsrlimit='+n+'&prop=extracts|info&inprop=url&exintro=1&explaintext=1&exlimit='+n+'&redirects=1'+(sentences?'&exsentences='+sentences:'&exchars=1500');
  let r=null;try{r=await p2desk.wiki(u)}catch(e){}
  const pages=((r&&r.query&&r.query.pages)||[]).sort((a,b)=>(a.index||9)-(b.index||9));
  return pages.filter(p=>p.extract&&!/may refer to|kan verwijzen naar|peut désigner|steht für|se poate referi|può riferirsi/i.test(p.extract)).map(p=>({title:p.title,site:'Wikipedia',url:p.fullurl||'https://'+lang+'.wikipedia.org/wiki/'+encodeURIComponent(p.title.replace(/ /g,'_')),text:String(p.extract).replace(/\s+/g,' ').trim()}))},
 async wiki(text,l){
  const W=this.W,lang=Hey.spoken||LANG;
  if(new RegExp('\\brandom '+W+' (?:article|page)\\b|^(?:show me |open )?(?:a )?random '+W+'\\b|willekeurig '+W+'|'+W+' au hasard|zufällige[rn]? '+W+'|'+W+' aleator|'+W+' a caso').test(l)){
   let r=null;try{r=await p2desk.wiki('https://'+lang+'.wikipedia.org/api/rest_v1/page/random/summary')}catch(e){}
   if(!r||!r.extract)return xw('wikiNone');
   await this.open(r.content_urls&&r.content_urls.desktop&&r.content_urls.desktop.page||'https://'+lang+'.wikipedia.org/wiki/'+encodeURIComponent(r.title));
   return r.title+'. '+this.sentences(r.extract,3)+' '+xw('wikiOpen')}
  const m=l.match(new RegExp('^'+W+'\\s+(.+)$'))||l.match(new RegExp('^(?:please\\s+)?(?:look up|search|find|open|show me|zoek(?: op)?|cherche|such\\w*|caută|cauta|cerca)\\s+(.+?)\\s+'+this.ON+'\\s+'+W+'$'))
   ||l.match(new RegExp('^(?:please\\s+)?(?:search|zoek(?: op)?|cherche sur|such\\w* (?:auf|in)|caută pe|cauta pe|cerca su)\\s+'+W+'\\s+(?:for\\s+|naar\\s+|pour\\s+|nach\\s+|după\\s+|dupa\\s+|per\\s+)?(.+)$'))
   ||l.match(new RegExp('^(?:what does|what do(?:es)?|wat zegt|que dit|was sagt|ce spune|cosa dice)\\s+'+W+'\\s+(?:say\\s+|zeggen\\s+)?(?:about|over|sur|über|despre|su)\\s+(.+)$'))
   ||l.match(new RegExp('^(?:please\\s+)?(?:open|show(?: me)?|toon|ouvre|montre|öffne|zeig|deschide|arată|apri|mostra)\\s+(?:the\\s+|de\\s+|la\\s+|die\\s+|il\\s+)?'+W+'(?:\\s+(?:page|article|artikel|pagina|seite|articol|articolo))?\\s+(?:about|on|for|of|over|van|sur|de|über|zu|von|despre|su|di)\\s+(.+)$'));
  if(!m)return null;
  const q=m[1].replace(/[?.!]+$/,'').trim();if(!q)return null;
  let hits=await this.wikiGet(q,lang,1,3);if(!hits.length&&lang!=='en')hits=await this.wikiGet(q,'en',1,3);
  if(!hits.length)return xw('wikiNone');
  await this.open(hits[0].url);
  return hits[0].title+'. '+this.sentences(hits[0].text,3)+' '+xw('wikiOpen')},
 sentences(s,n){const parts=String(s||'').match(/[^.!?]+[.!?]+(?:\s|$)/g)||[String(s||'')];return parts.slice(0,n).join('').trim()},
 // ---------- research ----------
 RESEARCH:/^(?:please\s+|can you\s+|could you\s+)?(?:research|do (?:some |a )?research (?:on|about|into)|find out (?:everything |all |more |what you can )?(?:about|on)|look into|dig into|investigate|make (?:me )?a report (?:on|about)|onderzoek|zoek (?:alles )?uit (?:over )?|doe (?:wat )?onderzoek naar|maak een verslag over|fais (?:des |une )recherches? sur|renseigne-toi sur|fais un rapport sur|recherchier\w*(?: über| zu)?|mach (?:eine |mal eine )?recherche (?:zu|über)|schreib einen bericht über|cercetează|cerceteaza|documentează-te despre|documenteaza-te despre|fă un raport despre|fa un raport despre|fai (?:una |delle )?ricerc(?:a|he) su|informati su|fai un rapporto su)\s+(.+)$/,
 async research(text,l){const m=l.match(this.RESEARCH);if(!m)return null;
  const q=m[1].replace(/[?.!]+$/,'').replace(/^(?:about|on|over|sur|über|despre|su)\s+/,'').trim();if(q.length<2)return null;
  const lang=Hey.spoken||LANG;
  Hey.show('think',xw('researching',{q}));const alive=setInterval(()=>{Hey.since=Date.now()},5000);
  try{
   const news=async()=>{try{const r=await req('/api/p2/keryx',{body:{query:q,mode:'search',seen:[],offset:0,lang:LANG}});
     return (r&&Array.isArray(r.items)?r.items:[]).filter(x=>x&&x.title&&/^https:/.test(x.url||'')).slice(0,4).map(x=>({title:HeyApp.title(x),site:x.source||'News',url:x.url,date:x.date||(x.stamp?new Date(x.stamp*1000).toLocaleDateString(LOC()):''),text:String((HeyApp.tr(x)||{}).detail||x.detail||x.brief||'').replace(/\s+/g,' ').slice(0,900)}))}catch(e){return []}};
   const [a,b,c]=await Promise.all([this.wikiGet(q,lang,4),lang!=='en'?this.wikiGet(q,'en',3):Promise.resolve([]),news()]);
   const src=[...a,...b.filter(x=>!a.some(y=>y.title===x.title)),...c].slice(0,9);
   if(!src.length)return xw('researchNone',{q});
   const notes=src.map((s,i)=>'['+(i+1)+'] '+s.title+' ('+s.site+(s.date?', '+s.date:'')+'): '+s.text).join('\n\n').slice(0,9000);
   const sys='You write a short research report for the user, in '+(Desk.LANGNAME[lang]||'English')+', using ONLY the numbered notes. '+
    'Start with 2 or 3 sentences that answer the topic directly. Then a line that says "Key points:" (in that language) and 4 to 7 points, each starting with "• " and ending with the note numbers it comes from, like [1] or [2][4]. '+
    'If the notes disagree or something is unclear, end with a line that says "Open questions:" (in that language) and 1 or 2 points. Plain text: no markdown, no # headings, no tables. Don’t invent anything that isn’t in the notes.';
   let body='';
   try{const r=await p2desk.local({system:sys,prompt:'Topic: '+q+'\n\nNotes:\n'+notes});if(r&&r.text)body=Desk.tidy(r.text)}catch(e){}
   if(!body){const tier=AI.tier();try{const r=await req('/api/p2/ai/ask',{body:{q:sys+'\n\nTopic: '+q+'\n\nNotes:\n'+notes.slice(0,3500),history:[],lang,tier,pcOptIn:tier!=='easy'}});if(r&&!r.retry&&r.kind!=='unknown')body=Desk.tidy(r.text||'')}catch(e){}}
   if(!body)body=src[0].text+'\n\n'+src.slice(1,6).map(s=>'• '+s.title+(s.site!=='Wikipedia'?' ('+s.site+')':'')).join('\n');   // no model answered: the notes themselves
   const report=xw('reportTitle',{q})+'\n\n'+body+'\n\n'+xw('sources')+':\n'+src.map((s,i)=>'['+(i+1)+'] '+s.title+', '+s.site+': '+s.url).join('\n');
   await Hey.local(text,report);
   Hey.extra={label:xw('openReport'),run:()=>{go('#/a/ai');if(window.p2desk)p2desk.showApp()}};
   const first=body.split(/\n\s*\n|\n(?=•)/)[0].replace(/\[\d+\]/g,'');
   return this.sentences(first,3)+' '+xw('researchDone')}
  finally{clearInterval(alive)}},
 // ---------- screen control ----------
 SEE:/^(?:please\s+)?(?:take over|take control(?: of (?:my |the )?(?:screen|pc|computer))?|use my (?:screen|pc|computer|mouse)(?: to)?|control my (?:screen|pc|computer)(?: and)?|on (?:my|the) screen|do (?:this|it) on (?:my|the) screen|neem (?:het |mijn scherm )?over|op mijn scherm|bedien mijn (?:scherm|pc)|prends le contrôle(?: de mon écran)?|sur mon écran|übernimm(?: meinen bildschirm)?|auf meinem bildschirm|preia controlul|pe ecranul meu|prendi il controllo|sul mio schermo)\b[:,]?\s*(.*)$/,
 ONE:/^(?:please\s+)?(?:click|double[- ]?click|right[- ]?click|press the|tap (?:on )?the|scroll (?:up|down)|klik|dubbelklik|rechtsklik|scroll (?:omhoog|omlaag)|clique|double-clique|fais défiler|klick\w*|doppelklick\w*|scroll\w* (?:hoch|runter)|apasă|apasa|dă clic|da clic|fă clic|fa clic|derulează|deruleaza|clicca|fai clic|scorri)\b/,
 OPENTHEN:/^(?:please\s+)?(?:open|start|launch|ga naar|ouvre|lance|öffne|starte|deschide|apri|avvia)\s+(?:the\s+|de\s+|het\s+|le\s+|la\s+|die\s+|das\s+|il\s+)?([\w. -]{2,30}?)(?:\s+(?:app|website|site))?\s*,?\s+(?:and|en|et|und|și|si|e)\s+(?:then\s+|dan\s+|puis\s+|dann\s+|apoi\s+|poi\s+)?(.+)$/,
 async screenAsk(text,l){
  let m=text.trim().match(new RegExp(this.SEE.source,'i')),goal=null,opened=null;
  if(m){goal=m[1].trim();if(!goal)return xw('seeWhat')}
  else if(this.ONE.test(l))goal=text;
  else if((m=l.match(this.OPENTHEN))){
   const k=m[1].trim().replace(/^my\s+/,''),site=Desk.SITES[k],app=Desk.APPS[k];
   if(!(site||app||k==='claude'||k==='powershell'))return null;
   if(k==='powershell'&&!this.owner())return xw('owner');
   if(k==='claude')await p2desk.app('claude');else if(site)await this.open(site);else await p2desk.app(app);
   opened=k;goal=text;await new Promise(r=>setTimeout(r,3500))}   // let it open before Thaleon looks
  if(!goal)return null;
  const r=await this.screen(goal,{});
  if(opened&&/nomodel|noollama/.test(r.kind||''))return xw('opened',{what:opened.charAt(0).toUpperCase()+opened.slice(1)})+' '+r.text;
  return r.text},
 async screen(goal,o){
  if(o&&o.resume){const r=await this.screenRun({resume:true,answer:o.answer});return r.text}
  return this.screenRun({goal})},
 async screenRun(o){
  Hey.show('think',null);const alive=setInterval(()=>{Hey.since=Date.now()},4000);let r=null;
  try{r=await p2desk.screen(o)}catch(e){}finally{clearInterval(alive)}
  if(!r)return {text:xw('seeFail')};
  if(r.busy)return {text:xw('seeBusy')};
  if(r.nomodel)return {kind:r.ollama?'nomodel':'noollama',text:r.ollama?xw('seeNoModel'):xw('seeNoOllama')};
  if(r.refused)return {text:/kahoot|quiz|blooket|gimkit|wooclap|mentimeter|socrative/i.test(String(r.title||''))?dw('quiz'):dw('chess')};
  if(r.ask){this.pending={kind:'screen',until:Date.now()+120000};return {text:/[?？]\s*$/.test(r.ask)?r.ask:r.ask+'?'}}
  if(r.done)return {text:r.say||dw('done')};
  if(r.stopped)return {text:r.stopped==='mouse'?xw('seeMouse'):r.stopped==='steps'||r.stopped==='time'?xw('seeLimit'):xw('seeStop')};
  return {text:xw('seeFail')}},
 // ---------- the morning briefing, offered on the day's first use of the PC ----------
 morning(){if(!Desk.active||!me()?.verified||!(Desk.cfg&&Desk.cfg.morning))return;
  const now=new Date(),h=now.getHours();if(h<4||h>=12)return;
  const day=now.toDateString();if(LS.get('p2-brief-day-'+meId())===day)return;LS.set('p2-brief-day-'+meId(),day);
  Desk.run=Object.assign(()=>this.brief(),{noApp:true});
  p2desk.bar({mode:'done',text:xw('morningQ'),offer:xw('morningBtn'),keep:30000})},
 async brief(){const tok=++Hey.token;Hey.st='think';Hey.since=Date.now();Hey.show('think',null);
  let text='';try{text=await Hey.morning(Hey.speakable(xw('morningBtn')),true)}catch(e){}
  if(tok!==Hey.token)return;if(text)await Hey.say(text,tok);if(tok===Hey.token)Hey.end()},
 // ---------- Settings > Thaleon, under "Thaleon anywhere on this PC" ----------
 settings(c){const opt=(id,cls,on,label)=>'<button class="item '+cls+(on?' on':'')+'" type="button" data-v="'+esc(id)+'">'+I(on?'check':'globe')+'<span class="t"><b>'+esc(label)+'</b></span></button>';
  let h='<div class="gt" style="padding-top:10px">'+esc(xw('brH'))+'</div>'+(c.browsers||[['default','']]).map(([id,n])=>opt(id,'deskbr',(c.browser||'default')===id,id==='default'?xw('brDef'):n)).join('')+
   '<div class="gt" style="padding-top:10px">'+esc(xw('enH'))+'</div><div class="item deskeng">'+I('search')+'<span class="t"><select id="deskeng" aria-label="'+esc(xw('enH'))+'">'+(c.engines||[]).map(([id,n])=>'<option value="'+esc(id)+'"'+(c.engine===id?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></span></div>'+
   '<label class="item">'+I('sun')+'<span class="t"><b>'+esc(xw('morn'))+'</b><small>'+esc(xw('mornd'))+'</small></span>'+sw('deskmorn',!!c.morning)+'</label>'+
   '<div class="item">'+I('monitor')+'<span class="t"><b>'+esc(xw('see'))+'</b><small>'+esc(xw('seed'))+'</small>'+(c.see?'<small class="heyst">'+esc(xw('seeOk',{m:c.see}))+'</small>':c.ollama?'<small>'+esc(this.pulling?xw('seeGetting'):xw('seeNo'))+'</small>':'<small>'+esc(xw('seeNoOllama'))+'</small>')+'</span>'+(!c.see&&c.ollama&&!this.pulling?'<button class="btn sm" type="button" id="desksee">'+esc(xw('seeGet'))+'</button>':'')+'</div>';
  if(this.owner())h+='<div class="gt" style="padding-top:10px">'+esc(xw('own'))+'</div>'+
   '<div class="item">'+I('key')+'<span class="t"><b>'+esc(xw('host'))+'</b><small>'+esc(xw('hostd'))+'</small><input id="deskhost" type="text" spellcheck="false" autocomplete="off" placeholder="root@…" value="'+esc(c.sshHost||'')+'"></span><button class="btn sm" type="button" id="deskhostok">'+esc(xw('save'))+'</button></div>'+
   '<div class="item">'+I('moon')+'<span class="t"><b>'+esc(c.awayUntil?xw('awayOn',{date:new Date(c.awayUntil).toLocaleDateString(LOC(),{day:'numeric',month:'long'})}):xw('awayOff'))+'</b></span>'+(c.awayUntil?'<button class="btn sm" type="button" id="deskawayoff">'+esc(xw('awayStop'))+'</button>':'')+'</div>';
  return h},
 bind(w,set,redraw){const q=id=>w.querySelector('#'+id);
  w.querySelectorAll('.deskbr').forEach(b=>b.onclick=()=>set({browser:b.dataset.v}));
  if(q('deskeng'))q('deskeng').onchange=e=>set({engine:e.target.value});
  if(q('deskmorn'))q('deskmorn').onchange=e=>set({morning:e.target.checked});
  if(q('deskhostok'))q('deskhostok').onclick=()=>set({sshHost:q('deskhost').value.trim()});
  if(q('deskawayoff'))q('deskawayoff').onclick=async()=>{await this.awayOff();redraw()};
  if(q('desksee'))q('desksee').onclick=async()=>{this.pulling=true;redraw();let r=null;try{r=await p2desk.screen({pull:true})}catch(e){}this.pulling=false;if(!(r&&r.ok))toast(xw('seeFailDl'));set({})}}};
