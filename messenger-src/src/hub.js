// News could not load: a calm message with a Try again button instead of the bare server text
function failBox(el,msg,again){el.innerHTML='<div class="blank">'+I('refresh')+'<b></b><span></span><div style="margin-top:14px"><button class="btn sm" type="button">'+esc(t('Try again'))+'</button></div></div>';$('b',el).textContent=msg;$('span',el).textContent='';$('button',el).onclick=again}
/* News (Keryx) and the navigation menu. */
const Hub=(()=>{
 const words={
 en:'News|Plan|More|For you|Top|Latest|Today|Upcoming|Saved|Following|Search stories|Interests|All topics|Follow|Unfollow|Save|Share|Source|Scheduled|Published|No stories found|Refresh|Choose your interests|Everything|Without politics|Politics only|Add to Plan|Ask Thaleon|Show more|Your briefing|Updated|No stories available yet|Follow a topic|Search or ask Thaleon…|Show less|No matching source information.|Choose shortcuts',
 de:'Nachrichten|Plan|Mehr|Für dich|Wichtig|Neu|Heute|Demnächst|Gespeichert|Abonniert|Beiträge suchen|Interessen|Alle Themen|Folgen|Entfolgen|Speichern|Teilen|Quelle|Geplant|Veröffentlicht|Keine Treffer|Aktualisieren|Deine Interessen|Alles|Ohne Politik|Nur Politik|Zum Plan hinzufügen|Thaleon fragen|Mehr anzeigen|Dein Überblick|Aktualisiert|Noch keine Beiträge|Thema folgen|Suchen oder Thaleon fragen…|Weniger|Keine passenden Informationen.|Navigation',
 nl:'Nieuws|Plan|Meer|Voor jou|Belangrijk|Nieuw|Vandaag|Binnenkort|Bewaard|Volgend|Zoeken|Interesses|Alle onderwerpen|Volgen|Ontvolgen|Bewaren|Delen|Bron|Gepland|Gepubliceerd|Geen resultaten|Vernieuwen|Kies je interesses|Alles|Zonder politiek|Alleen politiek|Toevoegen aan Plan|Vraag Thaleon|Meer|Je overzicht|Bijgewerkt|Nog geen berichten|Volg een onderwerp|Zoek of vraag Thaleon…|Minder|Geen informatie.|Navigatie',
 fr:'Actualités|Plan|Plus|Pour vous|À la une|Récent|Aujourd’hui|À venir|Enregistrés|Suivis|Rechercher|Intérêts|Tous les sujets|Suivre|Ne plus suivre|Enregistrer|Partager|Source|Prévu|Publié|Aucun résultat|Actualiser|Vos centres d’intérêt|Tout|Sans politique|Politique uniquement|Ajouter au Plan|Demander à Thaleon|Plus|Votre sélection|Mis à jour|Pas encore d’articles|Suivre un sujet|Rechercher ou demander à Thaleon…|Moins|Information indisponible.|Navigation',
 it:'Notizie|Piano|Altro|Per te|Principali|Ultime|Oggi|In arrivo|Salvati|Seguiti|Cerca|Interessi|Tutti|Segui|Non seguire|Salva|Condividi|Fonte|Previsto|Pubblicato|Nessun risultato|Aggiorna|Scegli interessi|Tutto|Senza politica|Solo politica|Aggiungi al Piano|Chiedi a Thaleon|Altro|Riepilogo|Aggiornato|Nessun articolo|Segui argomento|Cerca o chiedi a Thaleon…|Meno|Informazione non disponibile.|Navigazione',
 ro:'Știri|Plan|Mai mult|Pentru tine|Top|Recente|Azi|În curând|Salvate|Urmărite|Caută|Interese|Toate|Urmărește|Nu mai urmări|Salvează|Trimite|Sursa|Programat|Publicat|Fără rezultate|Actualizează|Alege interesele|Toate|Fără politică|Doar politică|Adaugă în Plan|Întreabă Thaleon|Mai mult|Rezumat|Actualizat|Nu există articole|Urmărește un subiect|Caută sau întreabă…|Mai puțin|Informații indisponibile.|Navigare'};
 const w=i=>(words[LANG]||words.en).split('|')[i],bookmarkLabel=()=>({en:'Bookmarks',de:'Lesezeichen',nl:'Bladwijzers',fr:'Favoris',it:'Segnalibri',ro:'Marcaje'}[LANG]||'Bookmarks'),label=k=>k==='Bookmarks'?bookmarkLabel():w(['News','Plan','More'].indexOf(k));
 const topics=['Space','Science','Environment','Technology','Politics','Economy','World'];
 const topic=k=>k==='World'?({de:'Welt',fr:'Monde',nl:'Wereld',it:'Mondo',ro:'Lume'}[LANG]||'World'):({de:['Weltraum','Wissenschaft','Umwelt','Technologie','Politik','Wirtschaft'],nl:['Ruimte','Wetenschap','Milieu','Technologie','Politiek','Economie'],fr:['Espace','Science','Environnement','Technologie','Politique','Économie'],it:['Spazio','Scienza','Ambiente','Tecnologia','Politica','Economia'],ro:['Spațiu','Știință','Mediu','Tehnologie','Politică','Economie']}[LANG]||topics)[topics.indexOf(k)]||k;
 const tabs=['personal','following','top','latest','today','upcoming','saved'];
 // ---- News that pulls you back (Paul2, Dec 21: "make the news feed pretty addicting") ----
 // New stories since you last looked (a pill in the feed, a number on News in the menu), the feed opens where
 // you left it, the biggest events of the moment on top, every publisher's report of one event, and alerts for
 // big stories for those who turn them on.
 const roDe=n=>parseInt(n)>=20?' de':'';
 const hookWords={
  en:[n=>n==='1'?'1 new story':n+' new stories','Top stories now',n=>n+' publishers report this',n=>'One story, '+n+' publishers','How different publishers report it. Newest first.','Big-story alerts','Get an alert when many publishers report the same big story. At most 3 a day, and none at night (22:00–07:00 in Belgium).','Turn on alerts','Turn off alerts','Not now','Big-story alerts are on','Big-story alerts are off','Never miss a big story','Type a subject, a person, a team or a place. For you then shows more stories about it.','e.g. Formula 1','Ask anything about this story. For example: “Explain it more simply” or “What does … mean?”','Your question…',n=>'Swipe in from the left edge, or tap this bar, to open the menu: '+n+'.','Got it'],
  de:[n=>n==='1'?'1 neuer Beitrag':n+' neue Beiträge','Jetzt wichtig',n=>n+' Quellen berichten darüber',n=>'Ein Thema, '+n+' Quellen','So berichten verschiedene Quellen darüber. Neueste zuerst.','Eilmeldungen','Du bekommst eine Mitteilung, wenn viele Quellen über dasselbe große Ereignis berichten. Höchstens 3 pro Tag, nachts keine (22:00–07:00 Uhr in Belgien).','Eilmeldungen einschalten','Eilmeldungen ausschalten','Nicht jetzt','Eilmeldungen sind an','Eilmeldungen sind aus','Verpasse keine große Nachricht','Gib ein Thema, eine Person, ein Team oder einen Ort ein. „Für dich“ zeigt dann mehr Beiträge dazu.','z. B. Formel 1','Frag alles zu diesem Beitrag. Zum Beispiel: „Erklär es einfacher“ oder „Was bedeutet …?“','Deine Frage…',n=>'Wische vom linken Rand herein oder tippe auf diesen Balken, um das Menü zu öffnen: '+n+'.','Verstanden'],
  nl:[n=>n==='1'?'1 nieuw bericht':n+' nieuwe berichten','Nu belangrijk',n=>n+' bronnen berichten hierover',n=>'Eén verhaal, '+n+' bronnen','Zo berichten verschillende bronnen erover. Nieuwste eerst.','Meldingen bij groot nieuws','Je krijgt een melding wanneer veel bronnen over hetzelfde grote nieuws berichten. Hoogstens 3 per dag, en ’s nachts geen (22:00–07:00 in België).','Meldingen aanzetten','Meldingen uitzetten','Niet nu','Meldingen bij groot nieuws staan aan','Meldingen bij groot nieuws staan uit','Mis geen groot nieuws','Typ een onderwerp, een persoon, een team of een plaats. ‘Voor jou’ toont dan meer berichten daarover.','bv. Formule 1','Vraag alles over dit bericht. Bijvoorbeeld: “Leg het simpeler uit” of “Wat betekent …?”','Je vraag…',n=>'Veeg vanaf de linkerrand of tik op dit streepje om het menu te openen: '+n+'.','Begrepen'],
  fr:[n=>n==='1'?'1 nouvel article':n+' nouveaux articles','À la une en ce moment',n=>n+' sources en parlent',n=>'Un sujet, '+n+' sources','Comment différentes sources en parlent. Les plus récents d’abord.','Alertes grandes actualités','Recevez une alerte quand de nombreuses sources parlent du même grand événement. Au maximum 3 par jour, aucune la nuit (22 h – 7 h en Belgique).','Activer les alertes','Désactiver les alertes','Plus tard','Les alertes sont activées','Les alertes sont désactivées','Ne manquez aucune grande actualité','Saisissez un sujet, une personne, une équipe ou un lieu. « Pour vous » affichera alors plus d’articles à ce sujet.','ex. Formule 1','Posez n’importe quelle question sur cet article. Par exemple : « Expliquez plus simplement » ou « Que veut dire … ? »','Votre question…',n=>'Balayez depuis le bord gauche ou touchez cette barre pour ouvrir le menu : '+n+'.','Compris'],
  it:[n=>n==='1'?'1 nuova notizia':n+' nuove notizie','In primo piano ora',n=>n+' fonti ne parlano',n=>'Una notizia, '+n+' fonti','Come ne parlano le diverse fonti. Prima le più recenti.','Avvisi per le grandi notizie','Ricevi un avviso quando molte fonti parlano della stessa grande notizia. Al massimo 3 al giorno, mai di notte (22:00–07:00 in Belgio).','Attiva gli avvisi','Disattiva gli avvisi','Non ora','Gli avvisi sono attivi','Gli avvisi sono disattivati','Non perderti le grandi notizie','Scrivi un argomento, una persona, una squadra o un luogo. «Per te» mostrerà più notizie al riguardo.','es. Formula 1','Chiedi qualsiasi cosa su questa notizia. Per esempio: «Spiegalo in modo più semplice» o «Che cosa significa …?»','La tua domanda…',n=>'Scorri dal bordo sinistro o tocca questa barra per aprire il menu: '+n+'.','Ho capito'],
  ro:[n=>n==='1'?'1 știre nouă':n+roDe(n)+' știri noi','Cele mai importante acum',n=>n+roDe(n)+' surse relatează',n=>'O știre, '+n+roDe(n)+' surse','Cum relatează diferite surse. Cele mai noi primele.','Alerte pentru știri importante','Primești o alertă când multe surse relatează aceeași știre importantă. Cel mult 3 pe zi, niciuna noaptea (22:00–07:00 în Belgia).','Activează alertele','Dezactivează alertele','Nu acum','Alertele sunt active','Alertele sunt oprite','Nu rata nicio știre importantă','Scrie un subiect, o persoană, o echipă sau un loc. „Pentru tine” va arăta mai multe știri despre el.','ex. Formula 1','Întreabă orice despre această știre. De exemplu: „Explică mai simplu” sau „Ce înseamnă …?”','Întrebarea ta…',n=>'Glisează de la marginea din stânga sau atinge această bară ca să deschizi meniul: '+n+'.','Am înțeles']};
 const hw=(i,n)=>{const v=(hookWords[LANG]||hookWords.en)[i];return typeof v==='function'?v(String(n)):v};
 // "All sides" (Paul2, Dec 21): one event as publishers in different countries report it, side by side.
 const sideWords={
  en:['All sides',n=>n==='1'?'1 publisher':n+' publishers',n=>n==='1'?'1 country':n+' countries','How publishers in different countries report the same event.','All countries',n=>n==='1'?'1 more report':n+' more reports','Only one publisher has reported this so far.','Stories are matched automatically, so one may not belong here.'],
  de:['Alle Perspektiven',n=>n==='1'?'1 Quelle':n+' Quellen',n=>n==='1'?'1 Land':n+' Länder','So berichten Quellen aus verschiedenen Ländern über dasselbe Ereignis.','Alle Länder',n=>n==='1'?'1 weiterer Beitrag':n+' weitere Beiträge','Bisher berichtet nur eine Quelle darüber.','Die Beiträge werden automatisch zugeordnet. Manchmal passt einer nicht dazu.'],
  nl:['Alle kanten',n=>n==='1'?'1 bron':n+' bronnen',n=>n==='1'?'1 land':n+' landen','Zo berichten bronnen uit verschillende landen over hetzelfde nieuws.','Alle landen',n=>n==='1'?'nog 1 bericht':'nog '+n+' berichten','Tot nu toe bericht maar één bron hierover.','Berichten worden automatisch bij elkaar gezet. Soms hoort er een niet bij.'],
  fr:['Tous les angles',n=>n==='1'?'1 source':n+' sources',n=>n+' pays','Comment des sources de différents pays parlent du même événement.','Tous les pays',n=>n==='1'?'1 autre article':n+' autres articles','Pour l’instant, une seule source en parle.','Les articles sont regroupés automatiquement. Il peut y avoir des erreurs.'],
  it:['Tutte le versioni',n=>n==='1'?'1 fonte':n+' fonti',n=>n==='1'?'1 Paese':n+' Paesi','Come le fonti di diversi Paesi raccontano lo stesso evento.','Tutti i Paesi',n=>n==='1'?'1 altro articolo':'altri '+n+' articoli','Per ora ne parla una sola fonte.','Le notizie sono raggruppate automaticamente. Qualcuna può essere fuori posto.'],
  ro:['Toate perspectivele',n=>n==='1'?'1 sursă':n+roDe(n)+' surse',n=>n==='1'?'1 țară':n+roDe(n)+' țări','Cum relatează surse din țări diferite același eveniment.','Toate țările',n=>n==='1'?'încă o știre':'încă '+n+roDe(n)+' știri','Deocamdată relatează o singură sursă.','Știrile sunt grupate automat. Uneori una poate fi greșit încadrată.']};
 const sideWord=(i,n)=>{const v=(sideWords[LANG]||sideWords.en)[i];return typeof v==='function'?v(String(n)):v};
 // The feed as it was when News was last open (this session only), so it opens at once, where you left it.
 let feedCache=null,badgeOn=false,badgeAt=0;
 const translationCache=new Map();
 // The number on News in the menu: stories that arrived since this person last looked at News.
 function badge(n){$$('[data-tab="news"] .badge').forEach(b=>{b.textContent=n>=30?'30+':n;b.classList.toggle('hidden',!n)})}
 async function badgeTick(){
  if(!me()||!me().verified||document.hidden||ROUTE.view==='news'||Date.now()-badgeAt<60000)return;
  const uid=meId(),seen=LS.get('newsseen-'+uid);if(!seen||!(seen.at>0))return;
  badgeAt=Date.now();
  try{const r=await req('/api/p2/keryx',{body:{mode:'personal',lang:LANG,topics:Array.isArray(seen.topics)?seen.topics:[],fresh:seen.at,count:true}});if(uid===meId()&&ROUTE.view!=='news')badge(Number(r.count)||0)}catch{}
 }
 function badgeStart(){
  setTimeout(badgeTick,6000);if(badgeOn)return;badgeOn=true;
  setInterval(badgeTick,180000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)badgeTick()})
 }
 function rail(){
  const nav=$('.rail');if(!nav||nav.querySelector('.hubFold'))return;
  badgeStart();
  const key='rail-'+meId(),saved=LS.get(key),prefs={hide:Array.isArray(saved?.hide)?saved.hide:[],small:saved?.small===true};
  if(typeof saved?.narrow==='boolean')prefs.narrow=saved.narrow;
  // Between phone and laptop width (a tablet held upright) the menu shows icons only unless the person opened it,
  // so the chat keeps its room. The logo opens and closes the names at every width.
  const tight=()=>innerWidth>=760&&innerWidth<900;
  const paint=()=>{nav.classList.toggle('compact',tight()?prefs.narrow!==false:prefs.small);for(const b of $$('[data-tab]',nav))b.hidden=false;LS.set(key,prefs)};
  let sized;addEventListener('resize',()=>{clearTimeout(sized);sized=setTimeout(()=>{if(nav.isConnected&&meId())paint()},160)});
  const b=document.createElement('button');b.className='rbtn hubFold';b.innerHTML=logo()+'<span class="rl">'+wordmark()+'</span>';b.title=t('Main');b.onclick=()=>{if(innerWidth<760)return drawer(false);if(tight())prefs.narrow=!nav.classList.contains('compact');else prefs.small=!prefs.small;paint()};nav.querySelector('.logo').replaceWith(b);
  paint()
  const edge=document.createElement('button'),shade=document.createElement('button');
  edge.className='railEdge';edge.ariaLabel=t('Main');shade.className='railShade';shade.ariaLabel=t('Close');
  nav.after(edge,shade);
  // Phones: nothing on screen says there is a menu, so the first time a note points at the bar on the edge.
  const tipKey='railtip-'+meId();let tipEl=null;
  const tipOff=()=>{LS.set(tipKey,1);edge.classList.remove('hint');if(tipEl){tipEl.remove();tipEl=null}};
  const tip=(n=0)=>{
   if(LS.get(tipKey)||tipEl||!nav.isConnected||n>120)return;
   if(innerWidth>=760||$('#scrim')||$('#auth')||ROUTE.view!=='chats'||document.body.classList.contains('open')||nav.classList.contains('opened'))return setTimeout(tip,1500,n+1);
   const names=['bookmarks','contacts'].map(k=>$('[data-tab="'+k+'"]:not([hidden]) .rl',nav)?.textContent).filter(Boolean).join(', ');
   tipEl=document.createElement('div');tipEl.className='railTip';tipEl.setAttribute('role','status');
   tipEl.innerHTML='<p>'+esc(hw(17,names))+'</p><button type="button" class="btn sm">'+esc(hw(18))+'</button>';
   edge.after(tipEl);edge.classList.add('hint');tipEl.onclick=tipOff
  };
  // no first-visit note any more: like X, your picture at the top left opens the menu (Dec 21)
  const drawer=on=>{
   if(on)tipOff();
   nav.classList.toggle('opened',on);edge.setAttribute('aria-expanded',String(on));
   if(on)b.focus({preventScroll:true});else if(nav.contains(document.activeElement))edge.focus({preventScroll:true})
  };
  edge.onclick=()=>drawer(true);shade.onclick=()=>drawer(false);
  nav.addEventListener('click',e=>{if(innerWidth<760&&e.target.closest('button'))drawer(false)},true);
  nav.addEventListener('keydown',e=>{if(e.key==='Escape')drawer(false)});
  // The left edge is also the phone's own "go back" swipe (iPhone, Android, Home Screen app). When that swipe
  // goes back a page, it must not open this menu as well: wait a moment, and skip (or undo) the menu if the page changed.
  let navAt=0,swipeAt=0;
  const moved=()=>{navAt=Date.now();if(Date.now()-swipeAt<900&&nav.classList.contains('opened'))drawer(false)};
  addEventListener('hashchange',moved);addEventListener('popstate',moved);
  for(const node of [edge,nav,shade]){
   let start,at=0;
   node.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null;at=Date.now()},{passive:true});
   node.addEventListener('touchcancel',()=>{start=null},{passive:true});
   // Phones (Paul2 Dec 21: "react faster with the swipes"): act while the finger is still moving, not when it lifts
   node.addEventListener('touchmove',e=>{if(!start||innerWidth>=760)return;const m=e.touches[0],x=m.clientX-start.clientX,y=m.clientY-start.clientY;
    if(!(Math.abs(x)>24&&Math.abs(x)>1.4*Math.abs(y)))return;start=null;
    if(x<0)return drawer(false);
    if(navAt>=at)return;
    setTimeout(()=>{if(navAt>=at)return;swipeAt=Date.now();drawer(true)},90)
   },{passive:true});
   node.addEventListener('touchend',e=>{if(!start)return;
    // Tablets held upright: a swipe to the right on the icons opens the menu with all the names, to the left closes it
    if(innerWidth>=760){if(!tight()){start=null;return}const end=e.changedTouches[0],x=end.clientX-start.clientX,y=end.clientY-start.clientY;start=null;
     if(Math.abs(x)>36&&Math.abs(x)>1.4*Math.abs(y)){prefs.narrow=x<0;paint()}return}const end=e.changedTouches[0],x=end.clientX-start.clientX,y=end.clientY-start.clientY;start=null;
    if(!(Math.abs(x)>36&&Math.abs(x)>1.4*Math.abs(y)))return;if(e.cancelable)e.preventDefault();
    if(x<0)return drawer(false);
    if(navAt>=at)return;
    setTimeout(()=>{if(navAt>=at)return;swipeAt=Date.now();drawer(true)},90)
   },{passive:false});
  }
 }
 const marks=/*PUBLISHER_MARKS*/{};
 const prefsPath='/api/p2/keryx/prefs';
 const strings=()=>({
 en:'Topics|Publishers|Show my current and future follows to other Nefima users|You can change your handle in|Nothing followed yet',
 de:'Themen|Quellen|Meine aktuellen und zukünftigen Abos anderen Nefima-Nutzern zeigen|Benutzername änderbar in|Noch keine Abos',
 nl:'Onderwerpen|Bronnen|Toon wat ik nu en later volg aan andere Nefima-gebruikers|Gebruikersnaam wijzigen over|Je volgt nog niets',
 fr:'Sujets|Sources|Afficher mes abonnements actuels et futurs aux autres utilisateurs de Nefima|Identifiant modifiable dans|Aucun abonnement',
 it:'Argomenti|Fonti|Mostra agli altri utenti Nefima cosa seguo ora e in futuro|Nome utente modificabile tra|Nessun abbonamento',
 ro:'Subiecte|Surse|Arată celorlalți utilizatori Nefima ce urmăresc acum și pe viitor|Nume modificabil peste|Nu urmărești nimic'
 }[LANG]).split('|');
 const cleanTopic=s=>s.normalize('NFC').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().replace(/^#+/,'').trim().replace(/\s+/g,' ').slice(0,120);
 const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
 // What you follow is also kept on this device, until you log out. News asks for your posts the moment it opens
 // instead of first waiting for this list to come from the server and be unlocked (Paul2, Dec 22: "one sees 3 dots").
 const keepPrefs=s=>LS.set('newsprefs-'+s.owner,{data:s.data,previous:s.previous,share:s.share});
 const keptPrefs=uid=>{const v=LS.get('newsprefs-'+uid);return v&&v.data&&['topics','watch','publishers','saved'].every(k=>Array.isArray(v.data[k]))&&typeof v.previous==='string'?{owner:uid,data:v.data,previous:v.previous,share:!!v.share}:null};
 async function readPrefs(){
  const owner=meId(),r=await req(prefsPath,{body:{}});
  const data={topics:[],watch:[],publishers:[],saved:[],...r.payload?JSON.parse(await E2E.open(r.payload)):{}};
  if(owner!==meId())throw Error(t('Try again'));
  const s={owner,data,previous:r.payload||'',share:!!r.share};keepPrefs(s);return s
 }
 async function writePrefs(state,json=JSON.stringify(state.data)){
  if(state.owner!==meId())throw Error(t('Try again'));
  const payload=await E2E.seal(json,(await E2E.key()).pub),{watch,publishers}=JSON.parse(json);
  if(state.owner!==meId())throw Error(t('Try again'));
  const r=await req(prefsPath,{body:{previous:state.previous,payload,share:state.share,...state.share?{watch,publishers}:{}}});
  state.previous=r.payload;keepPrefs({owner:state.owner,data:JSON.parse(json),previous:state.previous,share:state.share})
 }
 function topicForm(el,submit){
  el.innerHTML='<form class="topicCreate"><input class="in" required maxlength="120" placeholder="'+esc(hw(14))+'" aria-label="'+w(32)+'"><button class="btn" type="submit">'+w(13)+'</button></form>';
  const input=$('input',el);
  $('form',el).onsubmit=async e=>{e.preventDefault();const v=cleanTopic(input.value);if(!v){input.focus();return}await submit(v)}
 }
 async function following(root,u){
  const host=root.querySelector('.identityStats')||root.querySelector('.profile-top');if(!host)return;
  const self=u.id===meId(),button=document.createElement('button'),l=strings();
  button.className='followCount';button.hidden=true;host.append(button);
  let mine,list;
  try{
   if(self){mine=await readPrefs();list=mine.data}
   else list=await req('/api/p2/keryx/following',{body:{id:u.id}});
   if(!list?.watch||!list.publishers)return
  }catch{if(self){button.hidden=false;button.textContent=w(9)+' · '+t('Try again');button.onclick=()=>{button.remove();following(root,u)}}return}
  const count=()=>{button.hidden=false;button.innerHTML='<b>'+ (list.watch.length+list.publishers.length)+'</b> '+esc(w(9))};
  count();
  button.onclick=async()=>{
   button.disabled=true;
   try{
    mine=await readPrefs();
    list=self?mine.data:await req('/api/p2/keryx/following',{body:{id:u.id}});
    if(!list?.watch||!button.isConnected){button.hidden=true;return}
    count()
   }catch(e){toast(e.message);return}finally{button.disabled=false}
   const box=sheet('<h3>'+w(9)+'</h3><div class="followBody"></div>'),body=$('.followBody',box);
   let saving=false;
   async function change(action){
    if(saving)return;
    saving=true;const old=JSON.stringify(mine.data),share=mine.share;body.inert=true;
    try{action();await writePrefs(mine);count();draw()}
    catch(e){Object.assign(mine.data,JSON.parse(old));mine.share=share;toast(e.message);draw()}
    finally{saving=false;body.inert=false}
   }
   function modify(key,value,addOnly=false){
    const arr=mine.data[key],index=arr.findIndex(v=>same(v,value));
    if(index>=0&&addOnly)return;
    if(index<0&&key==='watch'&&arr.length>=25)return toast(l[0]+' · 25 / 25');
    return change(()=>{if(index<0)arr.unshift(value);else arr.splice(index,1)})
   }
   function draw(){
    const pos=body.scrollTop;body.replaceChildren();
    if(self){
     const label=document.createElement('label');label.className='shareFollows';
     const ck=document.createElement('input');ck.type='checkbox';ck.checked=mine.share;
     ck.onchange=()=>change(()=>{mine.share=ck.checked});label.append(ck,l[2]);body.append(label);
     const form=document.createElement('div');body.append(form);topicForm(form,v=>modify('watch',v,true))
    }
    for(const [i,key] of ['watch','publishers'].entries()){
     const title=document.createElement('h4');title.textContent=l[i]+' · '+list[key].length;body.append(title);
     for(const value of list[key]){
      const row=document.createElement('div'),label=document.createElement('span'),b=document.createElement('button');
      row.className='followRow';label.textContent=value;
      if(i&&Object.hasOwn(marks,value)){const img=new Image();img.alt='';img.src=marks[value];row.append(img)}
      const on=mine.data[key].some(v=>same(v,value));
      b.textContent=w(on?14:13);b.className='btn sm'+(on?' ghost':'');b.onclick=()=>modify(key,value);
      row.append(label,b);body.append(row)
     }
    }
    if(!list.watch.length&&!list.publishers.length)body.append(l[4]);body.scrollTop=pos
   }
   draw()
  }
 }
 let pending=null;
 // Search has its own page (Paul2, Dec 22), behind the magnifying glass: the search bar with news under it, and
 // suggestions of what could be meant that change with every letter.
 const findWords=()=>({en:['Recent searches','Clear','Did you mean'],de:['Letzte Suchen','Löschen','Meintest du'],nl:['Recent gezocht','Wissen','Bedoelde je'],fr:['Recherches récentes','Effacer','Vouliez-vous dire'],it:['Ricerche recenti','Cancella','Forse cercavi'],ro:['Căutări recente','Șterge','Ai vrut să scrii']}[LANG]||['Recent searches','Clear','Did you mean']);
 const HUBHASH=/^#\/(?:news(?:\/saved)?|search(?:\/.*)?)$/;
 const findHash=q=>'#/search'+(q?'/'+encodeURIComponent(q):'');
 // Letters without accents, words apart: "Romania" finds "România".
 const plainText=v=>String(v||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const startsIn=(v,q)=>(' '+plainText(v)).includes(' '+q);
 // Stories this session has already loaded: they answer a letter at once, before the server does.
 let findPool=new Map(),suggestOff=0;
 const findKeep=list=>{for(const x of list||[])if(x&&x.id&&!x.scheduled){findPool.delete(x.id);findPool.set(x.id,x)}while(findPool.size>300)findPool.delete(findPool.keys().next().value)};
 function command(text){
  if(!/\b(news|keryx|nachrichten|nieuws|actualités|notizie|știri)\b/i.test(text))return false;
  if(!/^(?:please |can you |could you |bitte |thaleon,? )?(?:show|find|search|open|follow|hide|save|zeige?|suche?|öffne|toon|zoek|montre|cherche|mostra|cerca|arată|news|keryx)\b/i.test(text))return false;
  pending={uid:meId(),text};go('#/news');return true
 }
 // News text: whole sentences only (Paul2, Dec 21: "the posts all end on ... in the middle of the sentence").
 // A sentence ends at . ! ? (plus closing quotes or brackets) when the next one starts with a capital letter, a digit
 // or a quote. Abbreviations (Mr., Dr., U.S., e.g.), initials and numbered days (am 3. Dezember) are not ends.
 const NEWS_ABBR=/(?:^|[\s(])(?:mr|mrs|ms|dr|prof|st|jr|sr|vs|etc|e\.g|i\.e|no|nr|ca|bzw|usw|z\.b|dhr|mevr|mme|sig|dott|ing|gen|lt|col|sgt|rev|hon|inc|ltd|co|corp|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\.$/i;
 function sentenceEnds(text){
  const ends=[],re=/[.!?\u3002\uff01\uff1f]+["'\u201d\u2019\u00bb)\]]*(?=\s+["'\u201c\u2018\u00ab(\[]?[\p{Lu}\p{N}])/gu;let m;
  while((m=re.exec(text))){
   const before=text.slice(Math.max(0,m.index-12),m.index+1);
   if(m[0][0]==='.'&&(/(?:^|[\s(.])\p{L}\.$/u.test(before)||/(?:^|\s)\d+\.$/.test(before)||NEWS_ABBR.test(before)))continue;
   ends.push(m.index+m[0].length)}
  return ends}
 // A text that stops mid-sentence ("…", "...", "[…]", "[+123 chars]", or cut for length) ends at its last full sentence.
 // With no full sentence left there is no text: the headline, picture and Source link stay.
 function wholeSentences(text,cut){
  text=String(text||'').trim();
  const mark=/\s*(?:\u2026|\.{3,}|\[(?:\u2026|\.{3}|\+\d+ chars)\]|\((?:\u2026|\.{3})\))$/u;
  if(mark.test(text)){text=text.replace(mark,'');cut=true}
  if(!cut||/[.!?\u3002\uff01\uff1f]["'\u201d\u2019\u00bb)\]]*$/u.test(text))return text;
  const ends=sentenceEnds(text);return ends.length?text.slice(0,ends.at(-1)):''}
 // The first whole sentences that fit in max characters (the preview of a post sent in a chat).
 function firstSentences(text,max){
  text=wholeSentences(text,String(text||'').length>=2000);if(text.length<=max)return text;
  const at=sentenceEnds(text).filter(i=>i<=max).at(-1);return at?text.slice(0,at):''}
 // News text end
 async function open(el,id){
  const finder=ROUTE.view==='search',asked=finder?cleanTopic(id||''):'';if(finder)id='';
  const uid=meId(),locale=LANG,alive=()=>me()&&uid===meId()&&locale===LANG&&wrap.isConnected;
  el.innerHTML='<div class="newsScroll'+(finder?' finderView':'')+'"><div class="newsPage"><div class="newsBar"><header class="hubHead"><h1>'+(finder?tabL('Search'):w(0))+'</h1><button class="ibtn" data-prefs title="'+w(32)+'" aria-label="'+w(32)+'">'+I('plus')+'</button></header><div class="newsTools"><form class="newsFind" role="search"><input type="search" maxlength="120" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" placeholder="'+w(10)+'" aria-label="'+w(10)+'"><button title="'+w(10)+'">'+I('search')+'</button></form><div class="newsTabs"></div></div></div><div class="newsContent" aria-live="polite"></div></div></div>';
  const wrap=$('.newsScroll',el),body=$('.newsContent',wrap),input=$('input',wrap),nav=$('.newsTabs',wrap);
  // On phones the title row scrolls away and only search + tabs stay pinned (the notch strip stays covered).
  const head=$('.hubHead',wrap),fitBar=()=>wrap.style.setProperty('--newsHeadSlide',finder?'0px':Math.max(0,head.offsetHeight-(parseFloat(getComputedStyle(head).paddingTop)||0))+'px');
  if(window.ResizeObserver)new ResizeObserver(fitBar).observe(head);else fitBar();
  let prefs={topics:[],saved:[],publishers:[],watch:[]},state,mode=finder?'top':id==='saved'?'saved':'personal',query='',seq=0,rows=new Set(),offset=0,single=/^[a-f0-9]{20}$/.test(id)?id:'',chain=Promise.resolve(),eventId='',since=0,freshCount=0,freshBusy=false,cacheLive=false,modern=false,edits=0;
  if(!finder)badge(0);
  const words2=({en:'Filters|All sources|From|Through|Photos or videos only|Apply|Clear',de:'Filter|Alle Quellen|Von|Bis|Nur Fotos oder Videos|Anwenden|Zurücksetzen',nl:'Filters|Alle bronnen|Van|Tot en met|Alleen foto’s of video’s|Toepassen|Wissen',fr:'Filtres|Toutes les sources|Du|Au|Photos ou vidéos uniquement|Appliquer|Effacer',it:'Filtri|Tutte le fonti|Da|A|Solo foto o video|Applica|Cancella',ro:'Filtre|Toate sursele|De la|Până la|Doar imagini sau videoclipuri|Aplică|Șterge'}[LANG]).split('|');
  const filter=document.createElement('button');filter.type='button';filter.className='newsFilter';filter.textContent=words2[0];
  $('.newsFind',wrap).append(filter);
  let filters={},observer=null;
  filter.onclick=()=>{
   const all=Object.keys(providers);
   const box=sheet('<h3>'+words2[0]+'</h3><form class="filterStories"><label>'+w(17)+'<select name="origin"><option value="">'+words2[1]+'</option>'+all.map(v=>'<option>'+v+'</option>').join('')+'</select></label><label>'+words2[2]+'<input type="date" name="since"></label><label>'+words2[3]+'<input type="date" name="until"></label><label><input type="checkbox" name="visual">'+words2[4]+'</label><div class="btns"><button type="button" class="btn ghost">'+words2[6]+'</button><button class="btn">'+words2[5]+'</button></div></form>');
   const f=$('.filterStories',box),e=f.elements;
   e.origin.disabled=!!publisher;e.origin.value=publisher||filters.source||'';e.since.value=filters.since||'';e.until.value=filters.until||'';e.visual.checked=!!filters.visual;
   (e.since.onchange=()=>e.until.min=e.since.value)();
   const commit=v=>{filters=v;const n=Object.values(v).filter(Boolean).length;filter.textContent=words2[0]+(n?' · '+n:'');filter.classList.toggle('active',!!n);closeSheet();single='';if(typing())find(input.value);else load()};
   $('.ghost',f).onclick=()=>commit({});
   f.onsubmit=ev=>{ev.preventDefault();commit({source:publisher?'':e.origin.value,visual:e.visual.checked,since:e.since.value,until:e.until.value})}
  };
  const relative=x=>{const sec=Math.min(0,x-Date.now()/1000),r=new Intl.RelativeTimeFormat(LANG,{numeric:'auto',style:'short'});return sec> -60?r.format(0,'second'):sec> -3600?r.format(Math.ceil(sec/60),'minute'):sec> -86400?r.format(Math.ceil(sec/3600),'hour'):sec> -604800?r.format(Math.ceil(sec/86400),'day'):new Date(x*1000).toLocaleDateString(LANG,{month:'short',day:'numeric',year:'numeric'})};
  const date=x=>new Date(x*1000).toLocaleString(LANG,{month:'short',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const api=async b=>req('/api/p2/keryx',{body:b});
  function save(){
   const data=JSON.stringify(prefs);edits++;
   chain=chain.then(()=>writePrefs(state,data)).catch(async e=>{
    toast(e.message);
    if(alive())try{state=await readPrefs();prefs=state.data;if(feedCache?.uid===uid)feedCache.state=state;load()}catch{}
   });return chain
  }
  function choices(){
   const box=sheet('<h3>'+w(32)+'</h3><p class="hint">'+esc(hw(13))+'</p><div class="newTopic"></div>');
   topicForm($('.newTopic',box),term=>{
    if(!watched(term)&&prefs.watch.length>=25)return toast(strings()[0]+' · 25 / 25');
    if(!watched(term))toggle('watch',term);
    closeSheet();switchTo('personal',term)
   });$('input',box).focus()
  }
  const providers={
   NASA:['www.nasa.gov/about/','The US agency for space exploration, aviation and Earth science.','Die US-Behörde für Raumfahrt, Luftfahrt und Erdforschung.','De Amerikaanse organisatie voor ruimtevaart, luchtvaart en aardonderzoek.','L’agence américaine pour l’espace, l’aviation et les sciences de la Terre.','Agenzia statunitense per lo spazio, il volo e le scienze della Terra.','Agenția americană pentru spațiu, aviație și studiul Pământului.'],
   'NASA JPL':['www.jpl.nasa.gov/who-we-are/','NASA’s Jet Propulsion Laboratory designs and operates robotic spacecraft and Mars rovers.','Das Jet Propulsion Laboratory der NASA entwickelt und betreibt Raumsonden und Marsrover.','Het Jet Propulsion Laboratory van NASA ontwikkelt en bestuurt ruimtesondes en Marsrovers.','Le Jet Propulsion Laboratory de la NASA conçoit et pilote des sondes et des robots martiens.','Il Jet Propulsion Laboratory della NASA progetta e gestisce sonde e rover marziani.','Jet Propulsion Laboratory al NASA proiectează și operează sonde și rovere marțiene.'],
   'European Parliament':['www.europarl.europa.eu/about-parliament/en','The elected representatives of EU citizens vote on laws and the EU budget with the Council.','Das Europäische Parlament vertritt die EU-Bürger und beschließt gemeinsam mit dem Rat Gesetze und den EU-Haushalt.','Het Europees Parlement vertegenwoordigt EU-burgers en beslist samen met de Raad over wetten en de EU-begroting.','Le Parlement européen représente les citoyens et vote les lois et le budget de l’UE avec le Conseil.','Il Parlamento europeo rappresenta i cittadini e vota leggi e bilancio UE con il Consiglio.','Parlamentul European reprezintă cetățenii și votează legile și bugetul UE împreună cu Consiliul.'],
   'GOV.UK':['www.gov.uk/help/about-govuk','The UK government’s website for public services, guidance and announcements.','Das Portal der britischen Regierung für öffentliche Dienste und Mitteilungen.','De Britse overheidswebsite voor diensten, advies en aankondigingen.','Le portail du gouvernement britannique pour les services et annonces publics.','Il sito del governo britannico per servizi e comunicazioni pubbliche.','Portalul guvernului britanic pentru servicii și anunțuri publice.'],
   'Federal Reserve':['www.federalreserve.gov/aboutthefed.htm','The US central bank sets monetary policy and supervises banks.','Die US-Zentralbank ist für Geldpolitik und Bankenaufsicht zuständig.','De Amerikaanse centrale bank voert monetair beleid en houdt toezicht op banken.','La banque centrale américaine mène la politique monétaire et supervise les banques.','La banca centrale statunitense gestisce la politica monetaria e vigila sulle banche.','Banca centrală americană stabilește politica monetară și supraveghează băncile.'],
   NIST:['www.nist.gov/about-nist','The US National Institute of Standards and Technology develops measurement methods and technical standards.','Das US-Institut NIST entwickelt Messverfahren und technische Standards.','Dit Amerikaanse instituut ontwikkelt meetmethoden en technische normen.','Cet institut américain développe des méthodes de mesure et des normes techniques.','Questo istituto americano sviluppa metodi di misura e standard tecnici.','Acest institut american dezvoltă metode de măsurare și standarde tehnice.'],
   NOAA:['www.noaa.gov/about-our-agency','The US National Oceanic and Atmospheric Administration studies oceans, weather and climate and issues forecasts and warnings.','Die US-Behörde NOAA erforscht Ozeane, Wetter und Klima und veröffentlicht Vorhersagen und Warnungen.','De Amerikaanse NOAA onderzoekt oceanen, weer en klimaat en geeft weerswaarschuwingen.','La NOAA étudie les océans, la météo et le climat et publie des alertes aux États-Unis.','La NOAA studia oceani, meteo e clima e pubblica avvisi negli Stati Uniti.','NOAA studiază oceanele, vremea și clima și emite avertizări în SUA.']
  };
  const li=Math.max(0,['en','de','nl','fr','it','ro'].indexOf(LANG));
  const intl={"VRT NWS": ["BE", "nl", "public", "www.vrt.be/vrtnws/nl/"], "RTBF": ["BE", "fr", "public", "www.rtbf.be/info"], "The Brussels Times": ["BE", "en", "paper", "www.brusselstimes.com"], "tagesschau": ["DE", "de", "public", "www.tagesschau.de"], "DER SPIEGEL": ["DE", "de", "magazine", "www.spiegel.de"], "DW": ["DE", "en", "public", "www.dw.com/en/"], "France 24": ["FR", "fr", "public", "www.france24.com/fr/"], "Le Monde": ["FR", "fr", "paper", "www.lemonde.fr"], "Ouest-France": ["FR", "fr", "paper", "www.ouest-france.fr"], "Mediapart": ["FR", "fr", "digital", "www.mediapart.fr"], "ANSA": ["IT", "it", "agency", "www.ansa.it"], "Il Post": ["IT", "it", "digital", "www.ilpost.it"], "Fanpage.it": ["IT", "it", "digital", "www.fanpage.it"], "NOS": ["NL", "nl", "public", "nos.nl"], "ORF": ["AT", "de", "public", "orf.at"], "EL PAÍS": ["ES", "es", "paper", "elpais.com"], "Notes from Poland": ["PL", "en", "digital", "notesfrompoland.com"], "Digi24": ["RO", "ro", "tv", "www.digi24.ro"], "BBC News": ["GB", "en", "public", "www.bbc.com/news"], "The Guardian": ["GB", "en", "paper", "www.theguardian.com"], "Sky News": ["GB", "en", "tv", "news.sky.com"], "NBC News": ["US", "en", "tv", "www.nbcnews.com"], "CBC News": ["CA", "en", "public", "www.cbc.ca/news"], "Al Jazeera": ["QA", "en", "tv", "www.aljazeera.com"], "The Indian Express": ["IN", "en", "paper", "indianexpress.com"], "The Japan Times": ["JP", "en", "paper", "www.japantimes.co.jp"], "ABC News Australia": ["AU", "en", "public", "www.abc.net.au/news"], "RNZ": ["NZ", "en", "public", "www.rnz.co.nz"], "Agência Brasil": ["BR", "pt", "agency", "agenciabrasil.ebc.com.br"], "Daily Maverick": ["ZA", "en", "digital", "www.dailymaverick.co.za"]};
  Object.assign(intl,{"ICIJ": ["US", "en", "digital", "www.icij.org"], "ProPublica": ["US", "en", "digital", "www.propublica.org"]});
  Object.assign(intl,{"Yle": ["FI", "fi", "public", "yle.fi"], "SVT Nyheter": ["SE", "sv", "public", "www.svt.se/nyheter/"], "NRK": ["NO", "no", "public", "www.nrk.no"], "Yonhap": ["KR", "en", "agency", "en.yna.co.kr"], "CNA": ["SG", "en", "tv", "www.channelnewsasia.com"], "Dawn": ["PK", "en", "paper", "www.dawn.com"], "The Daily Star": ["BD", "en", "paper", "www.thedailystar.net"], "Rappler": ["PH", "en", "digital", "www.rappler.com"], "Premium Times": ["NG", "en", "paper", "www.premiumtimesng.com"], "Buenos Aires Herald": ["AR", "en", "paper", "buenosairesherald.com"], "The Moscow Times": ["RU", "en", "paper", "www.themoscowtimes.com"], "The Portugal News": ["PT", "en", "paper", "www.theportugalnews.com"], "Mexico News Daily": ["MX", "en", "digital", "mexiconewsdaily.com"], "The Reykjavik Grapevine": ["IS", "en", "digital", "grapevine.is"]});
  Object.assign(intl,{'Reuters':['GB','en','agency','www.reuters.com'],'ABC News (US)':['US','en','tv','abcnews.com'],'BRUZZ':['BE','nl','digital','www.bruzz.be']});
  const regions=new Intl.DisplayNames([LANG],{type:'region'}),languages=new Intl.DisplayNames([LANG],{type:'language'});
  const area={'NASA':'US','NASA JPL':'US','NOAA':'US','NIST':'US','Federal Reserve':'US','European Parliament':'EU','GOV.UK':'GB'};
  const kinds={};
  for(const [name,[code,lang,kind,home]] of Object.entries(intl)){
   area[name]=code;
   const types={public:['Public broadcaster','Öffentlich-rechtlicher Rundfunk','Publieke omroep','Audiovisuel public','Servizio pubblico','Radiodifuzor public'],paper:['Newspaper','Zeitung','Krant','Journal','Quotidiano','Ziar'],digital:['Digital publication','Online-Medium','Online medium','Média numérique','Testata digitale','Publicație digitală'],tv:['News channel','Nachrichtensender','Nieuwszender','Chaîne d’information','Canale di notizie','Canal de știri'],magazine:['Magazine','Magazin','Tijdschrift','Magazine','Rivista','Revistă'],agency:['News agency','Nachrichtenagentur','Persbureau','Agence de presse','Agenzia di stampa','Agenție de presă']};
   const exile=name==='The Moscow Times'?['Russian independent newsroom based in the Netherlands since 2022','Unabhängige russische Redaktion, seit 2022 in den Niederlanden','Onafhankelijke Russische redactie, sinds 2022 in Nederland','Rédaction indépendante russe installée aux Pays-Bas depuis 2022','Redazione indipendente russa nei Paesi Bassi dal 2022','Redacție rusă independentă stabilită în Țările de Jos din 2022'][li]:'';
   const desc=exile||name+' · '+types[kind][li]+' · '+regions.of(code)+' · '+languages.of(lang);
   providers[name]=[home,...Array(6).fill(desc)];kinds[name]=exile||types[kind][li]
  }
  const copy=['Translated from|Original|Translating…|Retry translation|Publishers|Ask about','Übersetzt aus|Original|Wird übersetzt…|Erneut übersetzen|Quellen|Frage zu','Vertaald uit het|Origineel|Vertalen…|Opnieuw vertalen|Bronnen|Vraag over','Traduit depuis :|Original|Traduction…|Réessayer|Sources|Question sur','Tradotto da|Originale|Traduzione…|Riprova|Fonti|Domanda su','Tradus din|Original|Se traduce…|Reîncearcă|Surse|Întreabă despre'][li].split('|');
  const transWords={
   en:{from:l=>'Translated from '+l+' with Thaleon',original:'Show original',back:l=>'Translate to '+l,loading:'Translating with Thaleon…',pending:'Translation unavailable',retry:'Retry translation',changed:'Article updated · Refresh'},
   de:{from:l=>'Mit Thaleon übersetzt aus: '+l,original:'Original anzeigen',back:l=>'Übersetzen: '+l,loading:'Thaleon übersetzt…',pending:'Übersetzung nicht verfügbar',retry:'Erneut versuchen',changed:'Artikel aktualisiert · Neu laden'},
   nl:{from:l=>'Vertaald uit het '+l+' met Thaleon',original:'Origineel tonen',back:l=>'Vertalen naar '+l,loading:'Thaleon vertaalt…',pending:'Vertaling niet beschikbaar',retry:'Opnieuw proberen',changed:'Artikel bijgewerkt · Vernieuwen'},
   fr:{from:l=>'Traduit '+(/^[aeiouéèêëàâîïôùûh]/i.test(l)?'de l’':'du ')+l+' avec Thaleon',original:'Voir l’original',back:l=>'Traduire en '+l,loading:'Thaleon traduit…',pending:'Traduction indisponible',retry:'Réessayer',changed:'Article actualisé · Actualiser'},
   it:{from:l=>'Tradotto '+(/^[aeiouàèéìòù]/i.test(l)?'dall’':'dal ')+l+' con Thaleon',original:'Mostra originale',back:l=>'Traduci in '+l,loading:'Thaleon sta traducendo…',pending:'Traduzione non disponibile',retry:'Riprova',changed:'Articolo aggiornato · Ricarica'},
   ro:{from:l=>'Tradus din '+l+' cu Thaleon',original:'Arată originalul',back:l=>'Tradu în '+l,loading:'Thaleon traduce…',pending:'Traducere indisponibilă',retry:'Încearcă din nou',changed:'Articol actualizat · Reîncarcă'}
  }[locale]||{from:l=>'Translated from '+l+' with Thaleon',original:'Show original',back:l=>'Translate to '+l,loading:'Translating with Thaleon…',pending:'Translation unavailable',retry:'Retry translation',changed:'Article updated · Refresh'};
  const languageName=code=>{try{const name=languages.of(code)||code;return ['it','fr','ro'].includes(locale)?name.toLocaleLowerCase(locale):name}catch{return code}};
  const translationStarts=new WeakMap();
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  const directory=document.createElement('button');directory.className='directory';directory.textContent=copy[4];$('[data-prefs]',wrap).before(directory);
  // Alerts for big stories: off until this person turns them on. The bell stays hidden while the server
  // does not know them yet (before its update).
  const alertKey='newsalerts-'+uid,bell=document.createElement('button');
  let alertsOn=LS.get(alertKey)===true,alertsKnown=typeof LS.get(alertKey)==='boolean';
  bell.type='button';bell.className='ibtn newsBell';bell.innerHTML=I('bell');bell.title=hw(5);bell.setAttribute('aria-label',hw(5));bell.setAttribute('aria-haspopup','dialog');directory.before(bell);
  const paintBell=()=>{bell.hidden=!alertsKnown;bell.classList.toggle('on',alertsOn);bell.setAttribute('aria-pressed',String(alertsOn))};
  paintBell();
  const pushWhy=()=>({ios:t('On iPhone and iPad, notifications only work when Nefima is added to your Home Screen.'),blocked:t('Your browser is blocking notifications for Nefima.'),unsupported:t('This browser can’t show notifications.')}[Push.state()]||'');
  async function setAlerts(on){
   let note='';
   if(on&&Push.state()==='off')try{await Push.enable()}catch(e){note=e.blocked?t('Your browser is blocking notifications for Nefima.'):e.message}
   const r=await req('/api/p2/keryx/alerts',{body:{on}});
   if(!alive())return;
   alertsOn=!!r.on;alertsKnown=true;LS.set(alertKey,alertsOn);paintBell();$('.newsAsk',body)?.remove();toast(note||hw(alertsOn?10:11))
  }
  bell.onclick=()=>{
   const why=alertsOn?'':pushWhy();
   const box=sheet('<h3>'+hw(5)+'</h3><p class="hint">'+hw(6)+'</p>'+(why?'<p class="hint">'+why+'</p>':'')+'<div class="btns"><button type="button" class="btn'+(alertsOn?' ghost':'')+'" data-set>'+hw(alertsOn?8:7)+'</button></div>');
   const b=$('[data-set]',box);b.onclick=()=>busy(b,async()=>{if(b.disabled)return;b.disabled=true;try{await setAlerts(!alertsOn);closeSheet()}catch(e){b.disabled=false;toast(e.message)}})
  };
  // Offered once, a few posts down the feed, to people whose device can show alerts.
  function maybeAsk(){
   if(!alertsKnown||alertsOn||LS.get('newsalertask-'+uid)||!['on','off'].includes(Push.state())||mode!=='personal'||!plain()||$('.newsAsk',body))return;
   const stories=$$('.newsStory',body);if(stories.length<5)return;
   const card=document.createElement('section');card.className='newsAsk';
   card.innerHTML=I('bell')+'<div><b></b><p></p><div class="btns"><button type="button" class="btn sm" data-on></button><button type="button" class="btn ghost sm" data-no></button></div></div>';
   $('b',card).textContent=hw(12);$('p',card).textContent=hw(6);const yes=$('[data-on]',card),no=$('[data-no]',card);yes.textContent=hw(7);no.textContent=hw(9);
   const done=()=>{LS.set('newsalertask-'+uid,1);if(card.isConnected)stableChange(()=>card.remove())};
   no.onclick=done;
   yes.onclick=()=>busy(yes,async()=>{if(yes.disabled)return;yes.disabled=no.disabled=true;try{await setAlerts(true)}catch(e){toast(e.message)}done()});
   stableChange(()=>stories[3].after(card))
  }
  directory.onclick=()=>{
   const box=sheet('<h3>'+copy[4]+'</h3><div class="pubDirectory"></div>'),list=$('.pubDirectory',box);
   let last='';
   for(const name of Object.keys(providers).sort((a,b)=>regions.of(area[a]).localeCompare(regions.of(area[b]),LANG)||a.localeCompare(b))){
    if(last!==area[name]){last=area[name];const h=document.createElement('h4');h.textContent=regions.of(last);list.append(h)}
    const row=document.createElement('button');row.append(logo(name),document.createTextNode(name));if(prefs.publishers.includes(name))row.insertAdjacentHTML('beforeend',I('check','s'));
    row.onclick=()=>{closeSheet();visit(name)};list.append(row)
   }
  };

  let publisher='',prior=null,viaEvent=null,eventStory=null,translationQueue=Promise.resolve();
  function logo(name){
   const b=document.createElement('span');b.className='brandMark';b.innerHTML=I('globe');
   if(!Object.hasOwn(providers,name))return b;
   const img=new Image();img.alt='';img.referrerPolicy='no-referrer';
   img.onload=()=>b.replaceChildren(img);
   if(marks[name])img.src=marks[name];
   return b
  }
  function visit(name){
   if(!Object.hasOwn(providers,name))return;
   if(!publisher&&!eventId)stepIn();else if(eventId&&eventStory)viaEvent=eventStory;stopTyping();eventId='';publisher=name;filters={};filter.textContent=words2[0];filter.classList.remove('active');single='';query='';input.value='';mode='publisher';load()
  }
  // Every publisher's report of one event (the "All sides" button on a post and the cards on top).
  function cover(x){
   if(!publisher&&!eventId)stepIn();stopTyping();viaEvent=null;eventStory=x;publisher='';eventId=x.id;filters={};filter.textContent=words2[0];filter.classList.remove('active');single='';query='';input.value='';mode='event';load()
  }
  // Opening a publisher's page or "All sides" is one step in the browser's history, so the phone's back swipe and
  // the Back button of the browser close it like its own Back button does, instead of leaving News.
  // Back lands on the address this page was opened from. Another address means that the person went somewhere else
  // (the Search or Bookmarks tab): that is not Back, and closing the page here put the old address back, so the tab
  // they tapped never opened.
  let stepHash='';
  function stepIn(){prior={mode,query,single,filters,top:wrap.scrollTop,typed:typing()?input.value:''};stepHash=location.hash;try{history.pushState({p2news:1},'',location.hash)}catch{}}
  const stepOut=()=>{
   if(!wrap.isConnected)return removeEventListener('popstate',stepOut);
   if(alive()&&(publisher||eventId)&&location.hash===stepHash&&!(history.state&&history.state.p2news))back()
  };
  addEventListener('popstate',stepOut);
  // News opened on that extra step without its page (the menu was used meanwhile, or a reload): step back to the feed's own entry.
  if(history.state&&history.state.p2news&&HUBHASH.test(location.hash))try{history.back()}catch{}
  function leave(){if(history.state&&history.state.p2news)try{return history.back()}catch{}back()}
  // Back from a publisher's page or an event: the feed as it was, at the same place.
  function back(){
   // A publisher's page opened from "All sides" goes back to "All sides" first, not straight to the feed.
   if(publisher&&viaEvent){const x=viaEvent;viaEvent=null;try{history.pushState({p2news:1},'',location.hash)}catch{}
    eventStory=x;publisher='';eventId=x.id;filters={};filter.textContent=words2[0];filter.classList.remove('active');single='';query='';input.value='';mode='event';return load()}
   viaEvent=null;
   const p=prior||{mode:finder?'top':'personal',query:'',single:'',filters:{},top:0};prior=null;publisher='';eventId='';mode=p.mode;query=input.value=p.query;single=p.single;filters=p.filters;reflect();
   if(p.typed){input.value=p.typed;type()}
   const c=feedCache&&feedCache.uid===uid&&feedCache.lang===locale&&feedCache.mode===mode&&plain()?feedCache:null;
   if(c)load(false,false,c);else load().then(()=>wrap.scrollTop=p.top)
  }
  // All sides: one card per publisher with its own headline, one sentence and the link to the article. The post that
  // was tapped and its country come first, then the other countries, newest first.
  const areaOf=x=>area[x.source]||'EU';
  function sides(items){
   const tapped=items.find(x=>x.id===eventId),by=new Map();
   for(const x of [...items].sort((a,b)=>(b===tapped)-(a===tapped)||b.stamp-a.stamp))by.has(x.source)?by.get(x.source).push(x):by.set(x.source,[x]);
   const countries=[...new Set([...by.values()].map(l=>areaOf(l[0])))];
   const reports=countries.flatMap(c=>[...by.values()].filter(l=>areaOf(l[0])===c));
   const card=document.createElement('section');card.className='pubPage eventPage';
   card.innerHTML='<header><button class="ibtn" data-return aria-label="'+t('Back')+'">'+I('back')+'</button><h2></h2></header><p class="sidesCount"></p><p class="hint"></p>';
   $('h2',card).textContent=sideWord(0);$('.sidesCount',card).textContent=sideWord(1,by.size)+' · '+sideWord(2,countries.length);
   $('.hint',card).textContent=sideWord(by.size>1?3:6);$('[data-return]',card).onclick=leave;
   const chips=document.createElement('div');chips.className='newsChips sidesChips';
   const grid=document.createElement('div');grid.className='sidesGrid';
   const show=c=>{
    $$('button',chips).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.c===c)));
    grid.replaceChildren(...reports.filter(l=>!c||areaOf(l[0])===c).map(side))};
   if(countries.length>1)for(const c of ['',...countries]){
    const b=document.createElement('button');b.type='button';b.dataset.c=c;b.textContent=c?regions.of(c):sideWord(4);b.onclick=()=>show(c);chips.append(b)}
   const note=document.createElement('p');note.className='sidesNote';
   note.textContent=[by.size>1?sideWord(7):'',items.some(x=>x.detailKind==='summary')?extraWords[6]+'.':''].filter(Boolean).join(' ');
   body.append(card);if(chips.firstChild)body.append(chips);body.append(grid,note);show('')
  }
  function side([x,...others]){
   const el=document.createElement('article');el.className='sideCard';
   el.innerHTML='<b class="sideCountry"></b><header><button type="button" class="sidePub"><span><strong></strong><small></small></span></button></header><h3><button type="button"></button></h3><p></p><footer><a class="sourceLink" target="_blank" rel="noopener noreferrer"></a></footer>';
   const pub=$('.sidePub',el),head=$('h3 button',el),text=$('p',el),link=$('.sourceLink',el);
   $('.sideCountry',el).textContent=regions.of(areaOf(x));pub.prepend(logo(x.source));$('strong',pub).textContent=x.source;
   $('small',pub).textContent=[kinds[x.source],relative(x.stamp)].filter(Boolean).join(' · ');$('small',pub).title=date(x.stamp);
   pub.onclick=()=>visit(x.source);
   if(/^https:\/\//.test(x.url)){link.href=x.url;link.textContent=w(17)+' ↗';link.setAttribute('aria-label',w(17)+': '+x.source)}else link.remove();
   // One sentence at most: the headline and the link carry the publisher's side.
   const paint=(d,lang)=>{
    head.textContent=d.title;head.lang=text.lang=lang;
    const raw=String(d.detail||''),all=wholeSentences(raw,raw.length>=2000),first=all.slice(0,sentenceEnds(all)[0]??all.length);
    text.textContent=first.length<=260&&first!==d.title?first:'';text.hidden=!text.textContent};
   const from=String(x.language||'en').toLowerCase().split(/[-_]/)[0];
   paint(x,from);
   if(from!==locale)translateSide(x,from,el,paint);
   // The headline opens the whole post here, with its picture, Ask Thaleon and the rest.
   head.onclick=()=>stableChange(()=>{
    const full=document.createElement('div'),less=document.createElement('button');full.className='sideFull';
    less.type='button';less.className='newsExpand';less.textContent=w(34);
    less.onclick=()=>{stableChange(()=>full.replaceWith(el));head.focus({preventScroll:true})};
    full.append(less,story(x));el.replaceWith(full);less.focus({preventScroll:true})});
   if(others.length){
    const d=document.createElement('details'),s=document.createElement('summary');s.textContent=sideWord(5,others.length);d.append(s);
    for(const o of others){const a=document.createElement('a');a.target='_blank';a.rel='noopener noreferrer';if(/^https:\/\//.test(o.url))a.href=o.url;
     const done=readyTranslation(o,String(o.language||'en').toLowerCase().split(/[-_]/)[0]);a.textContent=(done||o).title+' ↗';d.append(a)}
    el.append(d)}
   return el
  }
  // A finished translation of a post: from this session, or sent along with the feed.
  const translationKey=(x,from)=>JSON.stringify([x.id,x.updated||0,from,locale,x.title,x.detail,x.brief,x.previous]);
  const goodTranslation=(x,from,r)=>!!r?.translated&&r.from===from&&(!r.lang||r.lang===locale)&&typeof r.translated.title==='string'&&!!r.translated.title.trim()&&['detail','brief','previous'].every(k=>!x[k]||typeof r.translated[k]==='string');
  function readyTranslation(x,from){
   const key=translationKey(x,from);
   if(!translationCache.has(key)&&goodTranslation(x,from,x.translated))translationCache.set(key,x.translated.translated);
   return translationCache.get(key)
  }
  function translateSide(x,from,el,paint){
   const b=document.createElement('button');b.type='button';b.className='translation';$('h3',el).before(b);
   if(x.noAI){b.textContent=extraWords[7];b.dataset.state='noai';b.disabled=true;return}
   let original=false,tries=0;
   const label=(text,state,click)=>{b.textContent=text;b.dataset.state=state;b.disabled=!click;b.onclick=click||null};
   const done=v=>stableChange(()=>{
    paint(original?x:v,original?from:locale);
    label(original?transWords.back(languageName(locale)):transWords.from(languageName(from))+' · '+transWords.original,original?'original':'translated',()=>{original=!original;done(v)})});
   const ready=readyTranslation(x,from);if(ready)return done(ready);
   const failed=()=>label(transWords.pending+' · '+transWords.retry,'error',()=>{tries=0;start()});
   const start=()=>{
    label(transWords.loading,'loading');
    // The same queue as the feed: one translation at a time, only for what is on screen.
    translationQueue=translationQueue.catch(()=>{}).then(async()=>{
     if(!alive()||!el.isConnected)return failed();
     try{
      const r=await api({translate:x.id,lang:locale,version:x.updated||0});
      if(goodTranslation(x,from,r)){translationCache.set(translationKey(x,from),r.translated);if(translationCache.size>120)translationCache.delete(translationCache.keys().next().value);return done(r.translated)}
      failed();if(['busy','translation','offline'].includes(r.error)&&++tries<3)setTimeout(()=>{if(alive()&&el.isConnected&&b.dataset.state==='error')start()},tries*8000)
     }catch{failed()}
    })};
   label(transWords.loading,'loading');
   if('IntersectionObserver' in window){const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();start()}},{root:wrap,rootMargin:'120px'});io.observe(el)}
   else queueMicrotask(start)
  }
  function profile(){
   const name=publisher,info=providers[name],history=[];
   const card=document.createElement('section');card.className='pubPage';
   card.innerHTML='<header><button class="ibtn" data-return aria-label="'+t('Back')+'">'+I('back')+'</button><h2>'+esc(name)+'</h2><button class="btn sm" data-follow></button></header><div class="pubLine"><a target="_blank" rel="noopener noreferrer" href="https://'+info[0]+'">'+info[0].split('/')[0]+' ↗</a><button class="btn ghost sm" data-about>'+I('thaleon','s')+w(27)+'</button></div><div hidden class="newsQA"><b>Thaleon</b><p>'+esc(info[li+1])+'</p><div class="pubLog" aria-live="polite"></div><form class="newsFind"><input maxlength="900" required><button aria-label="'+w(27)+'">'+I('send','s')+'</button></form></div>';
   $('h2',card).before(logo(name));
   $('[data-return]',card).onclick=leave;
   const follow=$('[data-follow]',card),qa=$('.newsQA',card),field=$('input',qa),log=$('.pubLog',qa);
   const paint=()=>{const on=prefs.publishers.includes(name);follow.textContent=w(on?14:13);follow.classList.toggle('ghost',on);follow.setAttribute('aria-pressed',String(on))};
   paint();follow.onclick=()=>{toggle('publishers',name);paint();refreshAside()};
   field.placeholder=hw(16);field.setAttribute('aria-label',copy[5]+' '+name);
   $('[data-about]',card).onclick=()=>{qa.hidden=!qa.hidden;if(!qa.hidden)field.focus({preventScroll:true})};
   $('form',qa).onsubmit=async e=>{
    e.preventDefault();const q=field.value.trim();if(!q||field.disabled)return;
    const u=document.createElement('b'),a=document.createElement('p');u.textContent=q;a.textContent='Thaleon …';log.append(u,a);field.value='';field.disabled=true;
    try{const tier=AI.tier(),r=await req('/api/p2/ai/ask',{body:{publisher:name,q,lang:LANG,history:history.slice(-6),tier,pcOptIn:tier!=='easy'}});a.textContent=r.text||w(35);history.push({r:'u',t:q},{r:'a',t:a.textContent});
     for(const ref of r.citations||[]){
      if(!/^https:\/\//.test(ref.url))continue;
      const link=document.createElement('a');link.href=ref.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=ref.label+' ↗';a.append(document.createElement('br'),link)
     }}
    catch(err){a.textContent=err.message}finally{field.disabled=false;log.scrollTop=log.scrollHeight}
   };body.append(card)
  }
  function reflect(){const n=Object.values(filters).filter(Boolean).length;filter.textContent=words2[0]+(n?' · '+n:'');filter.classList.toggle('active',!!n)}
  function switchTo(m,q=''){
   if(q&&!finder){chain.finally(()=>{if(wrap.isConnected&&uid===meId())go(findHash(q))});return}
   // a tab chosen on a publisher's page or in "All sides" also closes that page's step in the browser's history
   const sub=publisher||eventId;publisher='';eventId='';viaEvent=null;single='';query=q;input.value=q;mode=m;
   if(sub&&m!=='saved'&&history.state&&history.state.p2news)try{history.back()}catch{}
   load()}
  // A plain tab: no search, no single post, no publisher page, no event, no filters.
  const plain=()=>!query&&!single&&!publisher&&!eventId&&!Object.values(filters).some(Boolean);
  function toggle(key,a){const l=prefs[key];prefs[key]=l.includes(a)?l.filter(x=>x!==a):[a,...l].slice(0,key==='watch'?25:350);return save()}
  // Preserve the story being read when an asynchronous translation changes
  // the height of content higher up the feed (including Safari).
  function stableChange(change){
   const top=$('.newsBar',wrap).getBoundingClientRect().bottom;
   const anchor=$$('.newsStory',body).find(e=>e.getBoundingClientRect().bottom>top+1);
   const y=anchor?.getBoundingClientRect().top;
   change();
   if(anchor?.isConnected&&y!==undefined&&wrap.scrollTop>1){
    const delta=anchor.getBoundingClientRect().top-y;
    if(Math.abs(delta)>0.5)wrap.scrollTop+=delta
   }
  }
  const archiveWords=({
   en:['No matches in the sources collected so far.','Search more news on the web ↗','Indexed','Headline from the news index. Open the source for the article.','The wider news index is temporarily unavailable.'],
   de:['Keine Treffer in den bisher erfassten Quellen.','Weitere Nachrichten im Web suchen ↗','Erfasst','Überschrift aus dem Nachrichtenindex. Öffne den Originalartikel.','Der größere Nachrichtenindex ist derzeit nicht verfügbar.'],
   nl:['Geen treffers in de tot nu toe verzamelde bronnen.','Zoek meer nieuws op het web ↗','Geïndexeerd','Kop uit de nieuwsindex. Open de bron voor het artikel.','De bredere nieuwsindex is tijdelijk niet beschikbaar.'],
   fr:['Aucun résultat dans les sources collectées.','Chercher d’autres articles sur le Web ↗','Indexé','Titre issu de l’index. Ouvrez la source pour lire l’article.','L’index élargi est temporairement indisponible.'],
   it:['Nessun risultato nelle fonti raccolte finora.','Cerca altre notizie sul web ↗','Indicizzato','Titolo dall’indice delle notizie. Apri la fonte per leggere l’articolo.','L’indice esteso è temporaneamente indisponibile.'],
   ro:['Niciun rezultat în sursele colectate până acum.','Caută alte știri pe web ↗','Indexat','Titlu din indexul știrilor. Deschide sursa pentru articol.','Indexul extins este temporar indisponibil.']
  }[locale]);
  const extraWords=({
   en:['Visuals at the source','Watch video at the source','Watch on YouTube','Video from','Play here','Close player','Shortened by AI (Thaleon) · may contain mistakes','No translation: this publisher does not allow AI'],
   de:['Medien bei der Quelle','Video bei der Quelle ansehen','Auf YouTube ansehen','Video von','Hier abspielen','Player schließen','Von KI (Thaleon) gekürzt · kann Fehler enthalten','Keine Übersetzung: Dieses Medium erlaubt keine KI'],
   nl:['Media bij de bron','Bekijk video bij de bron','Bekijk op YouTube','Video van','Hier afspelen','Speler sluiten','Ingekort door AI (Thaleon) · kan fouten bevatten','Geen vertaling: deze uitgever staat geen AI toe'],
   fr:['Médias à la source','Voir la vidéo à la source','Regarder sur YouTube','Vidéo de','Lire ici','Fermer le lecteur','Raccourci par l’IA (Thaleon) · peut contenir des erreurs','Pas de traduction : ce média n’autorise pas l’IA'],
   it:['Media alla fonte','Guarda il video alla fonte','Guarda su YouTube','Video di','Riproduci qui','Chiudi lettore','Riassunto dall’IA (Thaleon) · può contenere errori','Nessuna traduzione: questa testata non permette l’IA'],
   ro:['Media la sursă','Urmărește clipul la sursă','Urmărește pe YouTube','Video de la','Redă aici','Închide playerul','Rezumat de AI (Thaleon) · poate conține greșeli','Fără traducere: această publicație nu permite AI']
  }[locale]);
  let appending=false;
  function story(x){
   const el=document.createElement('article');el.className='newsStory';el.dataset.story=x.id;
   const url=/^https:\/\//.test(x.url)?esc(x.url):'#';
   const source='<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+esc(x.source+' · '+x.title)+' ↗</a>';
   const media=u=>{try{const m=new URL(u);return m.protocol==='https:'&&!m.username&&!m.password&&(!m.port||m.port==='443')&&!!u}catch{return false}};
   const img=media(x.image),vid=media(x.video),embed=typeof x.embedVideoId==='string'&&/^[A-Za-z0-9_-]{11}$/.test(x.embedVideoId)?x.embedVideoId:'';
   // The publisher's own player (Al Jazeera, France 24): only these exact addresses, the same list as in keryx.py.
   const player=!embed&&!vid&&typeof x.embedUrl==='string'&&/^https:\/\/(?:players\.brightcove\.net\/\d{5,20}\/[\w-]{1,60}\/index\.html\?videoId=\d{5,20}|embed\.france24\.com\/[a-z]{2}\/video\/[\w-]{8,60})$/.test(x.embedUrl)?x.embedUrl:'';
   const watchUrl=embed?'https://www.youtube.com/watch?v='+embed:'';
   const posterUrl=embed?'https://i.ytimg.com/vi/'+embed+'/hqdefault.jpg':player&&img?x.image:'';
   const embedPlayer=embed||player?'<div class="newsVideoEmbed'+(x.videoShort?' tall':'')+'"><button type="button" class="newsVideoPoster" aria-label="'+esc(extraWords[4]+' — '+x.title)+'">'+(posterUrl?'<img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="'+esc(posterUrl)+'">':'')+'<span class="newsVideoPlay">'+I('play','s')+'</span></button></div><div class="newsVideoAttribution"><span>'+esc(extraWords[3]+' '+x.source)+'</span><div class="newsVideoActions"><button type="button" class="newsPlayHere" aria-expanded="false">'+esc(extraWords[4])+'</button>'+(embed?'<a href="'+watchUrl+'" target="_blank" rel="noopener noreferrer">'+esc(extraWords[2])+' ↗</a>':'')+'</div></div>':'';
   const thumb='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3 10h4v11H3zM7 11l5-8q.6-1 2 0 1.5 1 .3 6H20q2 0 1.5 3l-2 7q-.4 2-3 2H7Z"/></svg>';
   const voteButtons=[1,-1].map((v,i)=>'<button data-vote="'+v+'" aria-label="'+(([{en:'Upvote',de:'Gefällt mir',fr:'J’aime',nl:'Vind ik leuk',it:'Mi piace',ro:'Îmi place'},{en:'Downvote',de:'Gefällt mir nicht',fr:'Je n’aime pas',nl:'Vind ik niet leuk',it:'Non mi piace',ro:'Nu îmi place'}][i])[LANG])+'">'+thumb+'<span></span></button>').join('');
   el.innerHTML='<button class="newsAvatar" aria-label="'+esc(x.source)+'"></button><div class="newsMeta"><button class="publisherName">'+esc(x.source)+'</button><span>·</span>'+esc(regions.of(area[x.source]||'EU'))+' · '+esc(topic(x.topic))+'<span>·</span><time title="'+esc(date(x.stamp))+'">'+ (x.scheduled?w(18)+' '+esc(x.date):(x.indexed?archiveWords[2]+' · ':'')+relative(x.stamp))+'</time><a class="sourceLink" href="'+url+'" target="_blank" rel="noopener noreferrer">'+w(17)+' ↗</a></div><h2>'+esc(x.title)+'</h2><p></p>'+
   // An AI summary always says so, and that it can be wrong (Paul2, Dec 20). No second link to the
   // publisher here: the Source link at the top of the post is the only one (Paul2's Show more rules).
   '<small class="newsAiNote"'+(x.detailKind==='summary'?'':' hidden')+'>'+I('thaleon','s')+'<span>'+esc(extraWords[6])+'</span></small>'+
   // The publisher's own share picture or video sits in the post (no "visuals at the source" box).
   // Its box has a fixed 16:9 shape before it loads, so nothing below it moves.
   (embedPlayer?embedPlayer:vid?'<video playsinline controls preload="none" width="16" height="9" '+(img?'poster="'+esc(x.image)+'"':'')+' src="'+esc(x.video)+'"></video>':img?'<img class="newsPhoto" loading="lazy" decoding="async" width="16" height="9" referrerpolicy="no-referrer" alt="" src="'+esc(x.image)+'">':'')+
   (!embedPlayer&&(img||vid)?'<small class="newsMediaCredit">'+esc(x.mediaCredit||x.source)+'</small>':'')+
   (x.previous?'<details><summary>'+w(30)+' · '+date(x.updated)+'</summary>'+esc(x.previous)+'</details>':'')+
   (x.coverage>=2&&!eventId?'<button type="button" class="newsCover" title="'+esc(sideWord(3))+'">'+I('globe','s')+'<span>'+esc(sideWord(0)+' · '+sideWord(1,x.coverage))+'</span>'+I('chev','s')+'</button>':'')+
   '<footer><button data-ask>'+I('thaleon','s')+w(27)+'</button>'+voteButtons+'<button data-save aria-label="'+w(15)+'" title="'+w(15)+'"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6 3H18V21L12 17L6 21Z"/></svg></button><button data-share title="'+w(16)+'" aria-label="'+w(16)+'">'+I('send','s')+'</button>'+(x.scheduled?'<button data-add title="'+w(26)+'" aria-label="'+w(26)+'">'+I('calendar','s')+'</button>':'')+'</footer><div class="newsQA" hidden></div>';
   const find=s=>$(s,el),bookmark=find('[data-save]'),qa=find('.newsQA');
   find('.newsAvatar').append(logo(x.source));find('.newsAvatar').onclick=find('.publisherName').onclick=()=>visit(x.source);
   {const more=find('.newsCover');if(more)more.onclick=()=>cover(x)}
   if(img&&!vid&&!embedPlayer){const photo=find(':scope > img');photo.onerror=()=>stableChange(()=>{photo.remove();find('.newsMediaCredit')?.remove()});photo.alt=x.title;photo.tabIndex=0;photo.setAttribute('role','button');
    photo.onclick=()=>{const dialog=document.createElement('dialog');dialog.className='newsZoom';dialog.setAttribute('aria-label',find('h2').textContent);const close=document.createElement('button');close.textContent='×';close.ariaLabel=t('Close');dialog.append(close,photo.cloneNode(false));document.body.append(dialog);dialog.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.showModal()};
    photo.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();photo.click()}}
   }
   if(embedPlayer){
    // Never auto-load a cross-site player (it loads on a tap); a direct watch link remains available
    // even when YouTube cannot authenticate this embedded browsing context.
    const box=find('.newsVideoEmbed'),poster=find('.newsVideoPoster'),play=find('.newsPlayHere');
    const preview=poster.querySelector('img');if(preview)preview.onerror=()=>{preview.hidden=true};
    // Tapping the picture plays the video right here; "Watch on YouTube" stays below as the fallback.
    poster.onclick=()=>play.onclick();
    play.onclick=()=>stableChange(()=>{
     const opened=play.getAttribute('aria-expanded')==='true';
     if(opened){box.replaceChildren(poster);play.textContent=extraWords[4]}
     else{
      const frame=document.createElement('iframe');frame.title=extraWords[3]+' '+x.source+' — '+x.title;
      frame.referrerPolicy='strict-origin-when-cross-origin';frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
      // YouTube's privacy-enhanced player: no tracking cookies before play, and it asks people to sign in less often.
      frame.src=embed?'https://www.youtube-nocookie.com/embed/'+embed+'?playsinline=1&autoplay=1&rel=0':player+(player.includes('?')?'&':'?')+'autoplay=1';
      box.replaceChildren(frame);play.textContent=extraWords[5]
     }
     play.setAttribute('aria-expanded',String(!opened))
    })
   }
   let displayed=x,displayLang=x.language||'en',expanded=false;
   const title=find('h2'),description=find(':scope > p'),previous=find(':scope > details');
   function paintText(){
    // The whole text at once: every Thaleon summary and every short publisher text is shown in full (Paul2, Dec 21:
    // "I want more info"). Only a long publisher text opens with its first sentences and Show more. Never a half
    // sentence (wholeSentences). Expand only text already supplied by the feed; never invent a continuation.
    const raw=displayed.detail||'',text=wholeSentences(raw,raw.length>=2000);
    const words=Array.from(text.matchAll(/\S+/gu));
    let end=text.length;
    if(words.length>190){const at=sentenceEnds(text).find(i=>i>=words[70].index);if(at)end=at}
    const canExpand=end<text.length,indexed=x.indexed&&!text;
    title.textContent=displayed.title;title.lang=displayLang;
    const aiNote=find('.newsAiNote');if(aiNote)aiNote.hidden=x.detailKind!=='summary';
    // the same for programs: text written or translated by AI is marked in the page itself (AI Act, Article 50)
    const ai=(node,on)=>{if(node)node.setAttribute('data-ai-generated',on?'true':'false')};
    ai(title,displayed!==x);ai(description,displayed!==x||x.detailKind==='summary');
    description.hidden=!text&&!indexed;
    description.lang=indexed?locale:displayLang;
    description.replaceChildren(document.createTextNode(indexed?archiveWords[3]:expanded||!canExpand?text:text.slice(0,end).trimEnd()));
    const photo=find(':scope > img');if(photo)photo.alt=displayed.title;
    if(previous&&displayed.previous){previous.lastChild.textContent=displayed.previous;previous.lang=displayLang;const summary=find('details > summary');if(summary)summary.lang=locale}
    if(canExpand){
     const more=document.createElement('button');more.className='newsExpand';more.type='button';
     more.textContent=expanded?w(34):w(28);more.lang=locale;more.setAttribute('aria-expanded',String(expanded));
     more.onclick=()=>{expanded=!expanded;stableChange(paintText);find('.newsExpand')?.focus({preventScroll:true})};
     description.append(' ',more);
    }
   }
   paintText();
   if(vid&&!embed){const video=find('video');video.onerror=()=>stableChange(()=>{
    if(img){
     const photo=document.createElement('img');photo.className='newsPhoto';photo.width=16;photo.height=9;photo.src=x.image;photo.alt=displayed.title;photo.referrerPolicy='no-referrer';
     photo.onerror=()=>stableChange(()=>{photo.remove();find('.newsMediaCredit')?.remove()});
     video.replaceWith(photo)
    }else{video.remove();find('.newsMediaCredit')?.remove()}
   })}
   const votes=$$('[data-vote]',el);
   function paintVotes(){votes.forEach((v,i)=>{v.setAttribute('aria-pressed',String(x.mine===Number(v.dataset.vote)));v.querySelector('span').textContent=(i?x.down:x.up)||0})}
   paintVotes();
   votes.forEach(v=>v.onclick=async()=>{
    votes.forEach(k=>k.disabled=true);
    const value=Number(v.dataset.vote);
    try{const r=await api({vote:x.id,value:x.mine===value?0:value});if(!Number.isInteger(r.mine))throw Error(t('Try again'));Object.assign(x,{mine:r.mine,up:r.up,down:r.down});paintVotes()}
    catch(e){toast(e.message)}finally{votes.forEach(k=>k.disabled=false)}
   });
   function mark(){bookmark.setAttribute('aria-pressed',prefs.saved.includes(x.id))}
   mark();bookmark.onclick=async()=>{bookmark.disabled=true;const done=toggle('saved',x.id);mark();await done;if(!alive())return;bookmark.disabled=false;if(mode==='saved'&&!prefs.saved.includes(x.id))load()};
   // Send the post itself (not a link): what this person sees now, headline, picture and the start of the summary.
   const share=()=>{const text=(displayed.detail||x.detail||'').replace(/\s+/g,' ').trim();
    sharePost({id:x.id,t:String(displayed.title||x.title),s:x.source,st:x.stamp,u:/^https:\/\//.test(x.url)?x.url:'',
     i:img?x.image:embed?'https://i.ytimg.com/vi/'+embed+'/hqdefault.jpg':'',d:firstSentences(text,240)})};
   find('[data-share]').onclick=share;
   const hist=[];
   qa.innerHTML='<div></div><p class="qaHint">'+esc(hw(15))+'</p><form class="newsFind"><input required maxlength="850" placeholder="'+esc(hw(16))+'" aria-label="'+w(27)+'"><button aria-label="'+w(27)+'">'+I('send','s')+'</button></form>';
   // A publisher that doesn't allow AI (keryx.py ai_allowed): no translation and no questions to Thaleon about it.
   find('[data-ask]').hidden=!!x.noAI;
   find('[data-ask]').onclick=()=>{qa.hidden=!qa.hidden;if(!qa.hidden)$('input',qa).focus()};
   $('form',qa).onsubmit=async e=>{
    e.preventDefault();const field=$('input',qa),q=field.value.trim();if(!q||field.disabled)return;
    const action=/^(?:please |can you )?(save|follow|unfollow|share)(?: this(?: story)?)?[.!?]*$/i.exec(q)?.[1].toLowerCase();
    if(action){field.value='';if(action==='share')return share();if(action.endsWith('follow'))return visit(x.source);if(action==='save'){const k='saved';if(prefs[k].includes(x.id)!==(action!=='unfollow'))toggle(k,x.id);mark();return}}
    field.disabled=true;field.value='';qa.classList.add('asked');const a=document.createElement('p'),u=document.createElement('b');u.textContent=q;a.textContent='Thaleon …';qa.firstChild.append(u,a);
    try{const tier=AI.tier(),r=await req('/api/p2/ai/ask',{body:{q,story:x.id,history:hist.slice(-4),lang:LANG,tier,pcOptIn:tier!=='easy'}});a.textContent=r.text||w(35);hist.push({r:'u',t:q},{r:'a',t:a.textContent});a.insertAdjacentHTML('beforeend','<br>'+source)}
    catch(err){a.textContent=err.message}finally{field.disabled=false}
   };
   const from=String(x.language||'en').toLowerCase().split(/[-_]/)[0];
   if(from!==locale&&x.noAI){const status=document.createElement('button');status.type='button';status.className='translation';status.disabled=true;status.dataset.state='noai';status.textContent=extraWords[7];title.before(status)}
   else if(from!==locale){
    const status=document.createElement('button');status.type='button';status.className='translation';title.before(status);
    const sourceLang=languageName(from),targetLang=languageName(locale);
    const cacheKey=()=>JSON.stringify([x.id,x.updated||0,from,locale,x.title,x.detail,x.brief,x.previous]);
    let key=cacheKey(),translated=null,original=false,busy=false,attempts=0,retryTimer;
    // The server sends finished translations with the feed: the card opens translated, no flicker.
    {const r=x.translated;if(r&&r.from===from&&r.lang===locale&&r.translated&&typeof r.translated.title==='string'&&['detail','brief','previous'].every(k=>!x[k]||typeof r.translated[k]==='string'))translationCache.set(key,r.translated)}
    const visible=()=>{const r=el.getBoundingClientRect(),v=wrap.getBoundingClientRect();return r.bottom>v.top-220&&r.top<v.bottom+220};
    function updateStatus(text,state,click){status.textContent=text;status.dataset.state=state;status.onclick=click||null;status.disabled=state==='loading';status.setAttribute('aria-label',text)}
    function paint(){stableChange(()=>{
     displayed=original?x:translated;displayLang=original?from:locale;paintText();
     updateStatus(original?transWords.back(targetLang):transWords.from(sourceLang)+' · '+transWords.original,original?'original':'translated',()=>{original=!original;paint()})
    })}
    function unavailable(){stableChange(()=>{displayed=x;displayLang=from;paintText();updateStatus(transWords.pending+' · '+transWords.retry,'error',()=>{attempts=0;translate()})})}
    function accept(r){
     const data=r?.translated;
     if(!data||r.from!==from||r.lang&&r.lang!==locale||typeof data.title!=='string'||!data.title.trim())return false;
     return ['detail','brief','previous'].every(k=>!x[k]||typeof data[k]==='string'&&data[k].trim())
    }
    function retry(){
     if(!alive()||!el.isConnected)return;
     // Leave the original readable. Requeue a bounded retry without holding
     // up other articles while Thaleon is busy or the network is recovering.
     if(attempts>=4){unavailable();return}
     const delay=[3000,9000,22000,45000][attempts++];
     updateStatus(transWords.pending+' · '+transWords.retry,'error',()=>{attempts=0;translate()});
     clearTimeout(retryTimer);retryTimer=setTimeout(()=>{if(alive()&&el.isConnected&&visible())translate()},delay)
    }
    function translate(){
     if(busy||!alive()||!el.isConnected)return;
     clearTimeout(retryTimer);
     const cached=translationCache.get(key);
     if(cached){translated=cached;original=false;paint();return}
     busy=true;updateStatus(transWords.loading,'loading');
     translationQueue=translationQueue.catch(()=>{}).then(async()=>{
      if(!alive()||!el.isConnected){busy=false;return}
      let retryNeeded=false;
      try{
       const r=await api({translate:x.id,lang:locale,version:x.updated||0});
       if(!alive()||!el.isConnected)return;
       if(r.error==='changed'){
        const fresh=r.story;
        if(fresh?.id===x.id&&fresh.language===from&&typeof fresh.title==='string'&&typeof fresh.detail==='string'&&fresh.updated){
         stableChange(()=>{for(const k of ['title','detail','brief','previous','updated','sourceTruncated','hasMore','detailKind'])x[k]=fresh[k];key=cacheKey();displayed=x;paintText()});retryNeeded=true
        }else{updateStatus(transWords.changed,'error',()=>load(false,true))}
        return
       }
       if(!accept(r)){retryNeeded=['busy','translation','offline'].includes(r.error)||!r.error;if(!retryNeeded)unavailable();return}
       translated=r.translated;translationCache.set(key,translated);
       if(translationCache.size>120)translationCache.delete(translationCache.keys().next().value);
       attempts=0;original=false;paint()
      }catch(e){if(![400,401,403,404].includes(e.status))retryNeeded=true;else if(alive()&&el.isConnected)unavailable()}
      finally{busy=false;if(retryNeeded)retry()}
     })
    }
    updateStatus(transWords.loading,'loading');
    const start=()=>{if(status.dataset.state==='loading'&&!busy)translate()};
    translationStarts.set(el,start);
    const cached=translationCache.get(key);
    if(cached){translated=cached;paint()}
    else if('IntersectionObserver' in window){const io=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){io.disconnect();start()}},{root:wrap,rootMargin:'220px'});io.observe(el)}
    else queueMicrotask(start)
   }
   return el
  }
  const copy7=[
   'Pull to refresh|Release to refresh',
   'Zum Aktualisieren ziehen|Zum Aktualisieren loslassen',
   'Trek om te vernieuwen|Laat los om te vernieuwen',
   'Tirer pour actualiser|Relâcher pour actualiser',
   'Trascina per aggiornare|Rilascia per aggiornare',
   'Trage pentru actualizare|Eliberează pentru actualizare'
  ][li].split('|');
  function watched(t){return prefs.watch.find(v=>v.toLowerCase()===t.toLowerCase())}
  const indicator=document.createElement('div');indicator.className='newsPull';
  indicator.innerHTML='<div class="pullCapsule" aria-hidden="true"><div class="pullBrand">'+p2Brand()+'</div><div class="pullDots"><i></i><i></i><i></i></div><div class="pullDone">'+I('check','s')+'</div></div><span class="pullStatus" role="status" aria-live="polite"></span>';
  $('.newsBar',wrap).after(indicator);
  const status=$('.pullStatus',indicator),dots=$$('.pullDots i',indicator);
  // "N new stories": the feed is asked once a minute how many stories arrived since it was loaded. A tap puts
  // them on top; nothing moves under the reader before that.
  const pill=document.createElement('button');pill.type='button';pill.className='newsFresh';pill.hidden=true;$('.newsBar',wrap).append(pill);
  const pollable=()=>plain()&&['personal','following','latest'].includes(mode);
  function showPill(n){freshCount=n;pill.hidden=!n;if(n)pill.innerHTML='<svg class="ic s" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg><span>'+esc(hw(0,n>=30?'30+':n))+'</span>'}
  async function checkFresh(){
   if(!alive()||document.hidden||!since||!pollable()||freshBusy||refreshing||appending)return;
   const n=seq;
   try{const r=await api({...request(false),seen:[],fresh:since,count:true});if(alive()&&n===seq&&pollable()&&!freshBusy)showPill(Number(r.count)||0)}catch{}
  }
  async function showFresh(){
   if(freshBusy||!freshCount)return;
   freshBusy=true;pill.disabled=true;
   try{
    // More than a page of new stories: start the feed again from the top.
    if(freshCount>=20||!$('.newsStory',body)){await load();return}
    const n=seq,params={...request(false),seen:[],fresh:since},r=await api(params);
    if(!alive()||n!==seq)return;
    if(params.mode==='following')r.items=r.items.filter(x=>prefs.publishers.includes(x.source));
    const fresh=r.items.filter(x=>!rows.has(x.id)),first=$('.newsStory',body),part=document.createDocumentFragment();
    for(const x of fresh){rows.add(x.id);part.append(story(x))}
    first.before(part);
    if(r.now){since=r.now;LS.set('newsseen-'+uid,{at:since,topics:prefs.topics})}
    if(cacheLive&&feedCache){feedCache.items.unshift(...fresh);feedCache.since=since}
    showPill(0);wrap.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});refreshAside()
   }catch(e){toast(e.message)}finally{freshBusy=false;pill.disabled=false}
  }
  pill.onclick=showFresh;
  const freshTimer=setInterval(()=>{if(!wrap.isConnected)return clearInterval(freshTimer);checkFresh()},60000);
  const freshWake=()=>{if(!wrap.isConnected)return document.removeEventListener('visibilitychange',freshWake);if(!document.hidden)checkFresh()};
  document.addEventListener('visibilitychange',freshWake);
  wrap.addEventListener('scroll',()=>{if(cacheLive&&feedCache)feedCache.y=wrap.scrollTop},{passive:true});
  // What the feed is asked for, for the view that is open now.
  function request(append){
   if(eventId)return {event:eventId,mode:'search',query:'',seen:[],offset:append?offset:0,lang:locale};
   const d=new Date();d.setHours(0,0,0,0);const start=d/1000;d.setDate(d.getDate()+1);
   const params={query,seen:recent,mode:mode==='saved'?'saved':query?'search':mode,offset:append?offset:0,lang:locale};
   if(single)params.ids=[single];else if(mode==='saved'){params.ids=prefs.saved}else if(!query){
    if(mode==='today')Object.assign(params,{start,end:d/1000});
    if(['personal','top','today','latest','upcoming'].includes(mode))params.topics=prefs.topics;
    if(mode==='saved')params.ids=prefs.saved;
    if(mode==='following')params.publishers=prefs.publishers
   }
   if(!single){
    if(mode==='personal'&&!query)params.watch=prefs.watch;
    params.source=publisher||filters.source;params.visual=filters.visual;
    if(filters.since)params.start=Math.max(params.start||0,+new Date(filters.since+'T00:00:00')/1000);
    if(filters.until){const end=new Date(filters.until+'T00:00:00');end.setDate(end.getDate()+1);params.end=Math.min(params.end||Infinity,end/1000)}
   }
   return params
  }
  let pulling=null,refreshing=false,recent=[];
  function pullProgress(distance){
   const ratio=Math.max(0,Math.min(1,distance/78)),height=Math.max(0,Math.min(56,distance*.68));
   indicator.classList.add('dragging');indicator.style.height=height+'px';indicator.style.setProperty('--pull-scale',String(.76+.24*ratio));
   dots.forEach((dot,i)=>dot.style.setProperty('--dot-fill',String(Math.max(.18,Math.min(1,(ratio*3-i)*.85+.18)))));
   indicator.classList.toggle('ready',ratio===1);status.textContent=copy7[+(ratio===1)]
  }
  function resetPull(){pulling=null;indicator.classList.remove('dragging','ready','loading','complete');indicator.style.height='0px';status.textContent='';indicator.style.setProperty('--pull-scale','.76');dots.forEach(dot=>dot.style.setProperty('--dot-fill','.18'))}
  async function refreshFeed(){
   if(refreshing)return;
   refreshing=true;pulling=null;indicator.classList.remove('dragging','ready','complete');indicator.classList.add('loading');indicator.style.height='54px';indicator.style.setProperty('--pull-scale','1');status.textContent=w(21)+'…';
   try{
    const [ok]=await Promise.all([load(false,true),new Promise(r=>setTimeout(r,790))]);
    if(ok&&alive()){
     indicator.classList.remove('loading');indicator.classList.add('complete');status.textContent=w(30);
     await new Promise(r=>setTimeout(r,210))
    }
   }finally{refreshing=false;resetPull()}
  }
  const handle=$('.hubHead h1',wrap);
  handle.style.cursor='grab';handle.style.userSelect='none';handle.title=w(21);
  handle.onpointerdown=e=>{
   if(e.pointerType!=='mouse'||e.button!==0||wrap.scrollTop>0||refreshing)return;
   handle.setPointerCapture(e.pointerId);
   const y=e.clientY;
   handle.onpointermove=ev=>pullProgress(ev.clientY-y);
   handle.onlostpointercapture=()=>{handle.onpointermove=null;handle.onpointerup=null;if(!refreshing)resetPull()};
   handle.onpointerup=ev=>{handle.onpointerup=null;if(ev.clientY-y>=78)refreshFeed();else resetPull()}
  };
  wrap.addEventListener('touchstart',e=>{
   if(refreshing)return;
   resetPull();
   if(wrap.scrollTop>0||e.touches.length!==1||e.target.closest('input,textarea,video,iframe,.newsAside,.newsFind,.newsTabs,button')||typing()||$('#scrim'))return;
   const t=e.touches[0];pulling={x:t.clientX,y:t.clientY,ready:false}
  },{passive:true});
  wrap.addEventListener('touchmove',e=>{
   if(!pulling)return;
   if(e.touches.length!==1||wrap.scrollTop>0)return resetPull();
   const t=e.touches[0],dy=t.clientY-pulling.y,dx=Math.abs(t.clientX-pulling.x);
   if(dy<0||dx>Math.max(8,dy))return resetPull();
   if(dy<6&&!pulling.ready)return;
   if(e.cancelable)e.preventDefault();
   pulling.ready=dy>=78;pullProgress(dy)
  },{passive:false});
  wrap.addEventListener('touchend',()=>{if(pulling)pulling.ready?refreshFeed():resetPull()});
  wrap.addEventListener('touchcancel',()=>{if(pulling)resetPull()});
  async function load(append=false,rotate=false,cached=null){
   if(append&&appending)return;
   if(append)appending=true;
   const savedPage=mode==='saved'&&!single&&!publisher;
   if(!append){wrap.classList.toggle('bookmarksView',savedPage);
   handle.textContent=savedPage?bookmarkLabel():finder?tabL('Search'):w(0);$('[data-prefs]',wrap).hidden=savedPage;
   directory.hidden=savedPage;
   if(alive()&&ROUTE.view==='news'&&!single&&(!ROUTE.id||ROUTE.id==='saved')){
    const next=savedPage?'#/news/saved':'#/news';
    if(location.hash!==next){history.replaceState(history.state,'',next);ROUTE=parseRoute()}
    $$('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===ROUTE.tab||(savedPage&&b.classList.contains('tab')&&b.dataset.tab==='news')))
   }
   positionSearch();}
   if(!append)recent=rotate&&!query&&!single&&['personal','following'].includes(mode)?[...rows].slice(0,Math.min(10,Math.ceil(rows.size/2))):[];

   observer?.disconnect();const n=++seq,oldRows=rows,keep=rotate&&rows.size>0;if(!append){showPill(0);$('.briefList',aside).hidden=true;if(!keep){cacheLive=false;rows=new Set();body.innerHTML='<div class="newsLoad">…</div>'}else {const next=$('.newsNext',body);if(next)next.disabled=true}wrap.scrollTop=0}
   if(!append){const tabPosition=nav.scrollLeft;nav.innerHTML=tabs.map((m,i)=>'<button aria-pressed="'+(!query&&!single&&mode===m)+'">'+w([3,9,4,5,6,7,8][i])+'</button>').join('');
   nav.scrollLeft=tabPosition;$$('button',nav).forEach((b,i)=>b.onclick=()=>b.getAttribute('aria-pressed')==='true'?refreshFeed():switchTo(tabs[i]));}
   const params=request(append);
   try{
    const r=cached||await api(params);if(!alive()||n!==seq)return;
    if(r.now)modern=true;
    if(params.mode==='following')r.items=r.items.filter(x=>prefs.publishers.includes(x.source));

    if(eventId){
     // The comparison needs every report at once, not page by page.
     const all=r.items.slice();let last=r;
     for(let i=0;i<4&&last.more&&last.items.length;i++){last=await api({...params,offset:all.length});if(!alive()||n!==seq)return;all.push(...last.items)}
     rows=new Set(all.map(x=>x.id));cacheLive=false;body.replaceChildren();
     if(all.length)sides([...new Map(all.map(x=>[x.id,x])).values()]);
     else{const card=document.createElement('section');card.className='pubPage eventPage';card.innerHTML='<header><button class="ibtn" data-return aria-label="'+t('Back')+'">'+I('back')+'</button><h2></h2></header>';$('h2',card).textContent=sideWord(0);$('[data-return]',card).onclick=leave;body.append(card);body.insertAdjacentHTML('beforeend','<div class="newsLoad">'+esc(w(20))+'</div>')}
     refreshAside();placeTop();return true
    }
    if(!append){rows=new Set();body.replaceChildren();
     if(publisher)profile();
     if(finder&&plain())startPage(!!r.items.length);
     if((query||single)&&!savedPage){
     const bar=document.createElement('div');bar.className='newsChips';
     for(const term of (query?[query]:[])){
      const b=document.createElement('button');b.textContent=w(watched(term)?14:13)+' · '+term;
      b.onclick=()=>{if(!watched(term)&&prefs.watch.length>=25)return toast(w(11)+' · 25 / 25');toggle('watch',watched(term)||term);load()};bar.append(b)
     }body.append(bar)}
     if(!r.items.length){const empty=savedPage&&!prefs.saved.length?({en:'No bookmarks yet. Save stories in News to find them here.',de:'Noch keine Lesezeichen. Speichere Beiträge in Nachrichten, um sie hier zu finden.',nl:'Nog geen bladwijzers. Bewaar nieuwsberichten om ze hier terug te vinden.',fr:'Aucun favori. Enregistrez des articles pour les retrouver ici.',it:'Nessun segnalibro. Salva le notizie per ritrovarle qui.',ro:'Nu există marcaje. Salvează știri pentru a le găsi aici.'}[LANG]||'No bookmarks yet. Save stories in News to find them here.'):mode==='following'&&!query&&!prefs.publishers.length?({en:'Follow a publisher in For you to see their stories here.',de:'Folge einer Quelle unter Für dich, um ihre Beiträge hier zu sehen.',nl:'Volg een uitgever bij Voor jou om hier de berichten te zien.',fr:'Suivez une source dans Pour vous pour retrouver ses articles ici.',it:'Segui una fonte in Per te per vedere qui le sue notizie.',ro:'Urmărește o sursă din Pentru tine ca să vezi articolele aici.'}[LANG]||'Follow a publisher in For you to see their stories here.'):query?archiveWords[0]:w(r.last?20:31);body.insertAdjacentHTML('beforeend','<div class="newsLoad">'+esc(empty)+'</div>');if(finder&&query)meant(query,n)}
    }
    if(finder)findKeep(r.items);
    stableChange(()=>{$('.newsNext',body)?.remove();offset=params.offset+r.items.length;const known=rows;
    for(const x of r.items)if(!known.has(x.id)){known.add(x.id);body.append(story(x))}});
    if(cached)offset=cached.offset;
    if(!append){
     refreshAside();
     const tabFeed=plain()&&mode!=='saved'&&!finder;
     if(cached)since=cached.since;
     else if(!finder){
      if(r.now){since=r.now;LS.set('newsseen-'+uid,{at:since,topics:prefs.topics})}
      if(tabFeed)feedCache={uid,lang:locale,mode,state,items:r.items.slice(),offset,more:!!r.more,last:r.last,now:r.now,at:Date.now(),since,top:null,y:0}
     }
     cacheLive=tabFeed;
     if(tabFeed&&mode==='personal'){if(cached?.top){placeTop();fillTop(cached.top)}else loadTop()}else placeTop();
     maybeAsk()
    }else if(cacheLive&&feedCache&&!cached){feedCache.items.push(...r.items);feedCache.offset=offset;feedCache.more=!!r.more;feedCache.last=r.last}
    if(r.more){const next=document.createElement('button');next.className='btn ghost newsNext';next.textContent=w(28);next.onclick=()=>{next.disabled=true;load(true)};body.append(next);
     if('IntersectionObserver' in window){const obs=observer=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){obs.disconnect();if(n===seq&&alive())next.click()}},{root:wrap,rootMargin:'240px'});obs.observe(next)}}
    else if(typeof r.last==='number'&&r.last>0)body.insertAdjacentHTML('beforeend','<div class="newsLoad">'+w(30)+' · '+date(r.last)+'</div>');
    if(query&&!append&&!single&&!savedPage){const notice=document.createElement('div');notice.className='newsArchive';const status=r.archive&&r.archive!=='ok'?archiveWords[4]:'';if(status)notice.append(document.createTextNode(status+' '));const link=document.createElement('a');link.href='https://news.google.com/search?q='+encodeURIComponent(query);link.target='_blank';link.rel='noopener noreferrer';link.textContent=archiveWords[1];notice.append(link);const chips=$('.newsChips',body);if(chips&&r.items.length)chips.after(notice);else body.append(notice)}
    if(cached)wrap.scrollTop=cached.y||0;
    return true
   }catch(e){if(n===seq){if(append){const more=$('.newsNext',body);if(more)more.disabled=false;toast(e.message)}else if(keep){rows=oldRows;const more=$('.newsNext',body);if(more)more.disabled=false;refreshAside();toast(e.message)}else{failBox(body,e.message,()=>load());rows=new Set()}}}finally{if(append)appending=false}
  }
  // ---- The Search page ----
  const panel=document.createElement('section');panel.className='newsSuggest';panel.hidden=true;
  const clear=document.createElement('button');clear.type='button';clear.className='findClear';clear.hidden=true;clear.innerHTML=I('x','s');clear.title=findWords()[1];clear.setAttribute('aria-label',findWords()[1]);
  const recentKey='newsfinds-'+uid,recentFinds=()=>{const v=LS.get(recentKey);return Array.isArray(v)?v.filter(x=>typeof x==='string'):[]};
  // Someone is typing: the suggestions are open instead of the news.
  function typing(){return finder&&!panel.hidden}
  function stopTyping(){panel.hidden=true;panel.replaceChildren();wrap.classList.remove('finding');clear.hidden=!input.value}
  function find(q){
   q=cleanTopic(q);if(!q)return;
   LS.set(recentKey,[q,...recentFinds().filter(x=>!same(x,q))].slice(0,8));
   publisher='';eventId='';viaEvent=null;single='';mode='top';query=input.value=q;stopTyping();input.blur();
   // Every search is one step in the history: Back goes to the search before it.
   const hash=findHash(q);if(location.hash!==hash){history.pushState(null,'',hash);ROUTE=parseRoute()}
   return load()
  }
  function startPage(news){
   const list=recentFinds(),words=findWords();
   if(list.length){
    const row=document.createElement('section');row.className='findRecent';row.innerHTML='<header><h3></h3><button type="button"></button></header><div class="newsChips"></div>';
    $('h3',row).textContent=words[0];const wipe=$('header button',row);wipe.textContent=words[1];wipe.onclick=()=>{LS.set(recentKey,null);row.remove()};
    for(const q of list){const b=document.createElement('button');b.type='button';b.textContent=q;b.onclick=()=>find(q);$('.newsChips',row).append(b)}
    body.append(row)
   }
   if(news){const h=document.createElement('h3');h.className='findUnder';h.textContent=hw(1);body.append(h)}
  }
  // One request at a time: letters typed meanwhile are asked together as soon as the answer is there.
  const answers=new Map(),suggestRows=new Map();
  let wanted='',asking=false;
  async function ask(){
   if(asking||Date.now()<suggestOff)return;
   asking=true;
   try{
    while(alive()&&typing()&&wanted&&!answers.has(wanted)){
     const q=wanted,r=await req('/api/p2/keryx/suggest',{busy:1,body:{query:q,lang:locale}});
     // The server has just started and is still making its list: ask again in a moment.
     if(r.warming){await pause(1500);continue}
     answers.set(q,r);if(answers.size>80)answers.delete(answers.keys().next().value);findKeep(r.items);
     if(alive()&&typing()&&plainText(wanted).startsWith(plainText(q)))paintSuggest();
     await pause(60)
    }
   }catch(e){suggestOff=Date.now()+(e.status===404?600000:5000)}finally{asking=false}
  }
  // What the app itself knows: earlier searches, followed topics, names in stories that are already here.
  function guess(q){
   const terms=[];
   for(const v of [...recentFinds(),...prefs.watch,...[...answers.values()].flatMap(r=>r.terms||[])])if(startsIn(v,q))terms.push(v);
   const counts=new Map(),items=[];
   for(const x of [...findPool.values(),...(feedCache?.uid===uid?[...feedCache.items,...(feedCache.top||[])]:[])]){
    const from=String(x.language||'en').toLowerCase().split(/[-_]/)[0],title=(readyTranslation(x,from)||x).title,own=plainText(title+' '+x.title+' '+x.source+' '+(x.detail||''));
    if(!q.split(' ').every((p,i,a)=>(' '+own+' ').includes(' '+p+(i<a.length-1?' ':''))))continue;
    items.push(x);
    for(const m of String(title).slice(1).matchAll(/(?<=\s)\p{Lu}[\p{L}\p{N}-]+(?:\s+\p{Lu}[\p{L}\p{N}-]+){0,2}/gu))if(startsIn(m[0],q))counts.set(m[0],(counts.get(m[0])||0)+1)
   }
   terms.push(...[...counts].sort((a,b)=>b[1]-a[1]).map(v=>v[0]));
   return {terms,items:[...new Map(items.map(x=>[x.id,x])).values()].sort((a,b)=>b.stamp-a.stamp).slice(0,8),for:''}
  }
  function suggestRow(icon,text,click){
   const b=document.createElement('button');b.type='button';b.className='suggestTerm';b.innerHTML=typeof icon==='string'?I(icon):'';if(typeof icon!=='string')b.append(icon);
   const label=document.createElement('span');label.append(text);b.append(label);b.onclick=click;return b
  }
  function suggestStory(x){
   const old=suggestRows.get(x.id);if(old)return old;
   const b=document.createElement('button'),from=String(x.language||'en').toLowerCase().split(/[-_]/)[0],ready=from===locale?x:readyTranslation(x,from)||x,pic=picOf(x);
   b.type='button';b.className='suggestStory';b.innerHTML='<span class="suggestText"><small></small><strong></strong></span><span class="suggestPic"></span>';
   $('small',b).textContent=x.source+' · '+relative(x.stamp);$('strong',b).textContent=ready.title;$('strong',b).lang=ready===x?from:locale;
   const box=$('.suggestPic',b);
   if(pic){const img=new Image();img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';img.onerror=()=>box.replaceChildren(logo(x.source));img.src=pic;box.append(img)}else box.append(logo(x.source));
   // A tap opens the whole post in its place, with everything a post in News has.
   b.onclick=()=>{
    input.blur();
    const full=document.createElement('div'),less=document.createElement('button');full.className='sideFull';less.type='button';less.className='newsExpand';less.textContent=w(34);
    less.onclick=()=>{full.replaceWith(b);b.focus({preventScroll:true})};full.append(less,story(x));b.replaceWith(full);less.focus({preventScroll:true})};
   suggestRows.set(x.id,b);if(suggestRows.size>80)suggestRows.delete(suggestRows.keys().next().value);
   return b
  }
  function paintSuggest(){
   const text=wanted,q=plainText(text),r=answers.get(text)||guess(q),done=answers.has(text),out=[],used=new Set([q]);
   if(!(done&&r.for))out.push(suggestRow('search',text,()=>find(text)));
   for(const v of r.terms||[]){
    const k=plainText(v);if(!k||used.has(k))continue;used.add(k);
    let label=v;
    if(done&&r.for&&v===r.for){label=document.createDocumentFragment();const strong=document.createElement('b');strong.textContent=v;label.append(findWords()[2]+' ',strong,'?')}
    out.push(suggestRow('search',label,()=>find(v)));if(out.length>=6)break
   }
   const pubs=q?Object.keys(providers).filter(v=>startsIn(v,q)).slice(0,3):[];
   for(const v of pubs){
    const label=document.createDocumentFragment(),small=document.createElement('small');small.textContent=[kinds[v],regions.of(area[v]||'EU')].filter(Boolean).join(' · ');label.append(v,small);
    const row=suggestRow(logo(v),label,()=>visit(v));row.classList.add('suggestPub');out.push(row)
   }
   if(r.items?.length){
    const h=document.createElement('h3');h.textContent=w(0)+(done&&r.for?' · '+r.for:'');out.push(h);
    for(const x of r.items)out.push(suggestStory(x))
   }
   panel.replaceChildren(...out)
  }
  // Runs for every letter.
  function type(){
   const text=cleanTopic(input.value);clear.hidden=!input.value;
   if(!text){
    const open=typing();stopTyping();wanted='';
    if(query||publisher||eventId){query='';publisher='';eventId='';viaEvent=null;mode='top';if(location.hash!=='#/search'){history.replaceState(null,'','#/search');ROUTE=parseRoute()}load()}
    else if(open)wrap.scrollTop=0;
    return
   }
   if(text===wanted&&typing())return;
   wanted=text;panel.hidden=false;wrap.classList.add('finding');wrap.scrollTop=0;
   paintSuggest();ask()
  }
  // Nothing found: offer what could have been meant.
  async function meant(q,n){
   if(Date.now()<suggestOff)return;
   try{
    const r=answers.get(q)||await req('/api/p2/keryx/suggest',{busy:1,body:{query:q,lang:locale}});if(!r.warming)answers.set(q,r);
    if(!alive()||n!==seq)return;
    const terms=(r.terms||[]).filter(v=>plainText(v)!==plainText(q)).slice(0,4);if(!terms.length)return;
    const box=document.createElement('section');box.className='findRecent';box.innerHTML='<header><h3></h3></header><div class="newsChips"></div>';$('h3',box).textContent=findWords()[2]+' …?';
    for(const v of terms){const b=document.createElement('button');b.type='button';b.textContent=v;b.onclick=()=>find(v);$('.newsChips',box).append(b)}
    $('.newsLoad',body)?.after(box)
   }catch{}
  }
  function run(q){
   if(mode==='saved'&&!publisher){query=q.trim().slice(0,160);input.value=query;return load()}
   const s=q.trim().replace(/^(please |can you |could you |thaleon,? )/i,'');
   const m=/^(?:open |show (?:me )?)?(?:the )?(?:news |my )?(upcoming|latest|top|today|saved|following|personal)(?: news| stories)?[.!?]*$/i.exec(s);
   if(m)return switchTo(m[1].toLowerCase());
   if(/^(?:hide politics|no politics|without politics|politics only|show everything|ohne politik|zonder politiek)$/i.test(s.replace(/ news$/i,''))){
    prefs.topics=/everything/i.test(s)?[]:/only/i.test(s)?['Politics']:topics.filter(t=>t!=='Politics');prefs.ready=true;save();return switchTo('personal')
   }
   const term=cleanTopic(s.replace(/^(?:(?:show|find|search|open|follow|zeige?|suche?|toon|zoek) (?:me |mir )?)?(?:the |latest )?(?:news|keryx|nachrichten|nieuws|actualités|notizie|știri)\s*(?:about |on |for |über |over |: *)?/i,'').replace(/^follow /i,'').trim().slice(0,120));
   if(/^follow /i.test(s)&&term){const name=Object.keys(providers).find(k=>k.toLowerCase()===term.toLowerCase());if(name)return visit(name);if(!watched(term)){if(prefs.watch.length>=25)return toast(strings()[0]+' · 25 / 25');toggle('watch',term)}}
   switchTo('personal',term)
  }
  $('[data-prefs]',wrap).onclick=choices;
  const searchForm=$('.newsFind',wrap),aside=document.createElement('aside');
  aside.className='newsAside';aside.innerHTML='<div class="briefList"></div><section class="sourceList"></section>';
  wrap.append(aside);
  // The desktop briefing is also visible news, even when its full cards are below the fold.
  // Wait briefly so the visible main feed gets the first translation slots.
  let briefTimer;
  function startBriefTranslations(){
   clearTimeout(briefTimer);if(!wrap.classList.contains('hasAside'))return;
   briefTimer=setTimeout(()=>{if(alive()&&wrap.classList.contains('hasAside'))for(const story of $$('.newsStory',body).slice(1,4))translationStarts.get(story)?.()},160)
  }
  // "Top stories now": the biggest events of the moment, one card per event. On phones a row to swipe through on
  // top of For you, on wide screens a list in the side panel. Its place is kept free while it loads, so nothing jumps.
  const topNow=document.createElement('section');topNow.className='topNow';topNow.hidden=true;topNow.innerHTML='<h3></h3><div class="topStrip"></div>';$('h3',topNow).textContent=hw(1);
  // With a mouse the row gets round arrows and can be dragged, like the rows on the Map.
  hrow($('.topStrip',topNow))
  const safeUrl=u=>{try{const m=new URL(u);return m.protocol==='https:'&&!m.username&&!m.password&&(!m.port||m.port==='443')}catch{return false}};
  const picOf=x=>safeUrl(x.image)?x.image:typeof x.embedVideoId==='string'&&/^[A-Za-z0-9_-]{11}$/.test(x.embedVideoId)?'https://i.ytimg.com/vi/'+x.embedVideoId+'/hqdefault.jpg':'';
  let topSeq=0;
  function placeTop(){
   if(!(mode==='personal'&&plain())){topNow.hidden=true;topNow.remove();return}
   if(wrap.classList.contains('hasAside')){if(topNow.parentElement!==aside)aside.prepend(topNow)}
   else if(topNow.parentElement!==body||body.firstElementChild!==topNow)body.prepend(topNow)
  }
  function topCard(x){
   const b=document.createElement('button');b.type='button';b.className='topCard';
   const tr=x.translated,title=tr&&tr.lang===locale&&tr.translated&&typeof tr.translated.title==='string'&&tr.translated.title.trim()||x.title,pic=picOf(x);
   b.innerHTML='<span class="topPic"></span><span class="topText"><small></small><strong></strong>'+(x.coverage>=2?'<em></em>':'')+'</span>';
   const box=$('.topPic',b);
   if(pic){const img=new Image();img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';img.onerror=()=>{img.remove();box.append(logo(x.source))};img.src=pic;box.append(img)}else box.append(logo(x.source));
   $('small',b).textContent=x.source+' · '+relative(x.stamp);$('strong',b).textContent=title;
   if(x.coverage>=2)$('em',b).textContent=hw(2,x.coverage);
   b.onclick=()=>modern?cover(x):switchTo('top');
   return b
  }
  function fillTop(items){
   const strip=$('.topStrip',topNow);strip.replaceChildren(...items.slice(0,8).map(topCard));strip.scrollLeft=0;
   topNow.classList.remove('loading');topNow.hidden=!items.length
  }
  async function loadTop(){
   const n=++topSeq,strip=$('.topStrip',topNow);
   if(!$('.topCard',strip)){strip.innerHTML='<i></i><i></i><i></i><i></i>';topNow.classList.add('loading')}
   topNow.hidden=false;placeTop();
   try{
    const r=await api({mode:'top',query:'',seen:[],offset:0,lang:locale,topics:prefs.topics});
    if(!alive()||n!==topSeq)return;
    const items=(r.items||[]).filter(x=>!x.scheduled).slice(0,8);
    stableChange(()=>fillTop(items));if(cacheLive&&feedCache)feedCache.top=items
   }catch{if(alive()&&n===topSeq&&topNow.classList.contains('loading'))stableChange(()=>{topNow.hidden=true})}
  }
  const positionSearch=()=>{const wide=wrap.clientWidth>=885&&mode!=='saved';wrap.classList.toggle('hasAside',wide);const target=$('.newsTools',wrap);if(!finder&&searchForm.parentElement!==target)target.prepend(searchForm);searchForm.hidden=!finder&&mode!=='saved';if(topNow.isConnected)placeTop();startBriefTranslations()};
  if(finder){
   // The search bar takes the place of the title; the magnifying glass stands in front of the text.
   head.append(searchForm);$('[data-prefs]',wrap).before(searchForm);filter.before(clear);body.before(panel);
   input.oninput=type;clear.onclick=()=>{input.value='';type();input.focus()};
   wrap.addEventListener('touchmove',()=>{if(typing()&&document.activeElement===input)input.blur()},{passive:true});
   wrap.addEventListener('keydown',e=>{
    if(!typing())return;
    if(e.key==='Escape'&&e.target===input){e.preventDefault();input.value='';return type()}
    if(!['ArrowDown','ArrowUp'].includes(e.key)||e.target.closest('.sideFull'))return;
    const all=[input,...$$(':scope > button',panel)],at=all.indexOf(e.target);if(at<0)return;
    e.preventDefault();all[Math.max(0,Math.min(all.length-1,at+(e.key==='ArrowDown'?1:-1)))].focus()
   });
  }
  positionSearch();
  if(window.ResizeObserver)new ResizeObserver(positionSearch).observe(wrap);
  let briefObservers=[];
  function refreshAside(){
   for(const observer of briefObservers)observer.disconnect();briefObservers=[];
   const list=$('.briefList',aside),sources=$('.sourceList',aside),stories=$$('.newsStory',body);
   list.replaceChildren();list.hidden=stories.length<2;
   if(!list.hidden){
    const title=document.createElement('h3');title.textContent=w(29);list.append(title);
    for(const story of stories.slice(1,4)){
     const b=document.createElement('button'),small=document.createElement('small'),strong=document.createElement('strong');
     small.textContent=$('.publisherName',story).textContent+' · '+$('time',story).textContent;
     const heading=$('h2',story);
     const refresh=()=>{strong.textContent=heading.textContent;const seen=new Set();for(const link of $$('button',list)){const key=$('strong',link).textContent.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');link.hidden=seen.has(key);seen.add(key)}};
     refresh();const briefObserver=new MutationObserver(refresh);briefObserver.observe(heading,{childList:true});briefObservers.push(briefObserver);
     b.append(small,strong);b.onclick=()=>{story.scrollIntoView({block:'start'});$('.publisherName',story).focus({preventScroll:true})};list.append(b);refresh()
    }
   }
   startBriefTranslations();
   sources.replaceChildren();
   const heading=document.createElement('h3');heading.textContent=copy[4];sources.append(heading);
   const strict=mode==='following'&&!query&&!single&&!publisher;
   const names=strict?prefs.publishers.filter(n=>Object.hasOwn(providers,n)):[...new Set([...stories.map(x=>$('.publisherName',x).textContent),'VRT NWS','DW','Le Monde','ANSA','BBC News'])].filter(n=>Object.hasOwn(providers,n));
   for(const name of names.slice(0,4)){
    const b=document.createElement('button'),text=document.createElement('span'),country=document.createElement('small');
    country.textContent=regions.of(area[name]||'EU');text.textContent=name;text.append(country);b.append(logo(name),text);b.insertAdjacentHTML('beforeend',I('chev','s'));b.onclick=()=>visit(name);sources.append(b)
   }
   if(strict){sources.hidden=!names.length;return}
   sources.hidden=false;const all=document.createElement('button');all.className='allSources';all.textContent=words2[1]+' · '+Object.keys(providers).length;all.onclick=directory.onclick;sources.append(all)
  }
  searchForm.onsubmit=e=>{e.preventDefault();if(finder)return find(input.value);if(innerWidth<760)input.blur();run(input.value)};
  input.onsearch=()=>{if(!finder&&!input.value)switchTo(mode==='saved'?'saved':'personal')};
  // Whether this person asked for big-story alerts (also tells whether the server knows alerts yet).
  req('/api/p2/keryx/alerts',{body:{}}).then(r=>{if(!alive())return;alertsOn=!!r.on;alertsKnown=true;LS.set(alertKey,alertsOn);paintBell();maybeAsk()}).catch(()=>{});
  // Back in News within half an hour: the feed is there at once, at the post you were at. New stories are
  // offered on top ("N new stories") instead of the feed changing under you.
  const kept=!finder&&!id&&pending?.uid!==uid&&feedCache&&feedCache.uid===uid&&feedCache.lang===locale&&Date.now()-feedCache.at<30*60000?feedCache:null;
  if(kept){
   state=kept.state;prefs=state.data;mode=kept.mode;load(false,false,kept);checkFresh();
   // The follows and bookmarks may have changed on another device meanwhile.
   const before=edits;
   chain=chain.then(async()=>{const s=await readPrefs();if(alive()&&before===edits){state=s;prefs=s.data;kept.state=s}}).catch(()=>{});
   return
  }
  const known=keptPrefs(uid);
  if(known){
   // The posts are asked for at once with the list this device has. The list from the server, which may have changed
   // on another device, is read meanwhile, before anything is saved; only if it differs are the posts asked for again.
   state=known;prefs=state.data;const before=edits,feedOf=d=>JSON.stringify([d.topics,d.watch,d.publishers]);
   chain=chain.then(async()=>{const s=await readPrefs();if(!alive()||before!==edits)return;const changed=feedOf(s.data)!==feedOf(prefs);state=s;prefs=s.data;if(feedCache?.uid===uid)feedCache.state=s;if(changed&&!finder&&!id&&!query)load()}).catch(()=>{});
  }else{
   try{state=await readPrefs();prefs=state.data}
   catch(e){failBox(body,e.message,()=>{if(['news','search'].includes(ROUTE.view))route()});return}
   if(!alive())return;
  }
  if(finder){if(asked&&!typing()){query=asked;if(!input.value)input.value=asked;clear.hidden=!input.value}load()}
  else if(pending?.uid===uid){const s=pending.text;pending=null;run(s)}else load()
 }
 // A News post sent in a chat is the post itself (Paul2, Dec 20): publisher, headline, picture and a short summary.
 // Tapping it opens the post in News. Older apps still get the headline and a link as text.
 const shareWords={
  en:['Send post','Add a message (optional)','Send','Sent','Nefima News','Search chats','Pick up to 10 chats.'],
  nl:['Bericht versturen','Voeg een bericht toe (optioneel)','Versturen','Verstuurd','Nefima Nieuws','Chats zoeken','Kies maximaal 10 chats.'],
  fr:['Envoyer l’article','Ajouter un message (facultatif)','Envoyer','Envoyé','Nefima Actualités','Rechercher','Choisissez au maximum 10 discussions.'],
  de:['Beitrag senden','Nachricht hinzufügen (optional)','Senden','Gesendet','Nefima Nachrichten','Chats suchen','Wähle bis zu 10 Chats.'],
  it:['Invia articolo','Aggiungi un messaggio (facoltativo)','Invia','Inviato','Nefima Notizie','Cerca chat','Scegli fino a 10 chat.'],
  ro:['Trimite articolul','Adaugă un mesaj (opțional)','Trimite','Trimis','Nefima Știri','Caută conversații','Alege cel mult 10 conversații.']};
 const sw=i=>(shareWords[LANG]||shareWords.en)[i];
 function card(nw){
  if(!nw||!/^[a-f0-9]{20}$/.test(nw.id||''))return '';
  const mark=typeof marks[nw.s]==='string'?'<img src="'+esc(marks[nw.s])+'" alt="" referrerpolicy="no-referrer">':I('globe','s');
  const when=nw.st>0?new Date(nw.st*1000).toLocaleDateString(LOC(),{day:'numeric',month:'short'}):'';
  const pic=/^https:\/\//.test(nw.i||'')?'<img class="nwimg" src="'+esc(nw.i)+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="16" height="9" onerror="this.remove()">':'';
  return '<div class="nwc" role="link" tabindex="0" data-news="'+nw.id+'" aria-label="'+esc(sw(4)+': '+nw.t)+'"><span class="nwh"><span class="brandMark">'+mark+'</span><b>'+esc(nw.s||'')+'</b>'+(when?'<small>'+esc(when)+'</small>':'')+'</span><b class="nwt">'+esc(nw.t||'')+'</b>'+pic+(wholeSentences(nw.d)?'<span class="nwd">'+esc(wholeSentences(nw.d))+'</span>':'')+'<small class="nwf">'+I('bulletin','s')+esc(sw(4))+'</small></div>'
 }
 function sharePost(nw){
  if(!me())return;
  if(!me().verified){toast(t('Confirm your email to send messages.'));return}
  const seen=new Set(),list=[];
  const add=(kind,id)=>{const k=kind+':'+id;if(seen.has(k)||(kind==='g'?!S.groups.get(id):kind==='u'&&id!==meId()&&(!USERS.get(id)||S.blocks?.has?.(id))))return;seen.add(k);list.push({kind,id,key:k})};
  add('u',meId());
  for(const c of [...S.convs.values()].filter(c=>c.kind==='u'||c.kind==='g').sort((a,b)=>String(b.at||'').localeCompare(String(a.at||''))))add(c.kind,c.id);
  for(const f of S.friends||[])add('u',f.id);
  const name=c=>c.kind==='u'&&c.id===meId()?P2Services.w(0):convName(c),pic=c=>c.kind==='u'&&c.id===meId()?av(me(),'sm'):convAv(c,'sm');
  const sel=new Set();
  const thumb=/^https:\/\//.test(nw.i||'')?'<img src="'+esc(nw.i)+'" alt="" referrerpolicy="no-referrer" onerror="this.remove()">':'';
  const box=sheet('<h3>'+esc(sw(0))+'</h3><div class="nwmini">'+thumb+'<span><small>'+esc(nw.s||'')+'</small><b>'+esc(nw.t||'')+'</b></span></div><label class="search" style="margin:4px 0 8px">'+I('search')+'<input type="search" placeholder="'+esc(sw(5))+'" autocomplete="off"></label><div class="pick nwpick"></div><textarea class="in nwmsg" rows="1" maxlength="1000" placeholder="'+esc(sw(1))+'"></textarea><div class="btns"><button class="btn" type="button" data-send disabled>'+I('send','s')+esc(sw(2))+'</button></div>');
  const find=$('input[type=search]',box),pick=$('.nwpick',box),go=$('[data-send]',box),note=$('.nwmsg',box);
  const fill=()=>{const q=find.value.trim().toLowerCase();
   pick.innerHTML=list.filter(c=>!q||name(c).toLowerCase().includes(q)||(c.kind==='u'&&(USERS.get(c.id)?.username||'').toLowerCase().includes(q))).slice(0,60).map(c=>'<button class="row'+(sel.has(c.key)?' sel':'')+'" type="button" data-k="'+esc(c.key)+'">'+pic(c)+'<span class="mid"><span class="nm">'+esc(name(c))+'</span></span><span class="tick">'+I('check')+'</span></button>').join('')||'<div class="blank" style="padding:20px">'+t('No friends yet.')+'</div>';
   $$('[data-k]',pick).forEach(b=>b.onclick=()=>{const k=b.dataset.k;if(sel.has(k))sel.delete(k);else if(sel.size<10)sel.add(k);else toast(sw(6));go.disabled=!sel.size;fill()})};
  find.oninput=fill;fill();
  note.oninput=()=>{note.style.height='auto';note.style.height=Math.min(120,note.scrollHeight)+'px'};
  go.onclick=()=>busy(go,async()=>{
   if(!sel.size||go.disabled)return;go.disabled=true;
   const m=note.value.trim().slice(0,1000),post={...nw,m},text=(m?m+'\n\n':'')+nw.t+'\n'+SITE+'/#/news/'+nw.id;
   let sent=0,fail='';
   for(const k of sel){const c=list.find(x=>x.key===k);if(!c)continue;
    try{await Chat.send({to:c.kind==='u'?c.id:null,group:c.kind==='g'?S.groups.get(c.id):null,text,nw:post,cid:newId()});sent++;
     const key=c.kind+':'+c.id,cv=S.convs.get(key);if(cv){cv.at=new Date().toISOString()}}
    catch(e){fail=e.message||t('Something went wrong.')}}
   if(sent){closeSheet();toast(sw(3)+(sel.size>1?' · '+sent+'/'+sel.size:''));try{fillChats()}catch{}}
   if(fail){toast(fail);go.disabled=false}
  })
 }
 // Big-story alerts for Settings > Notifications. Same switch as the bell in News.
 const alerts={title:()=>w(0),label:()=>hw(5),hint:()=>hw(6),known:()=>typeof LS.get('newsalerts-'+meId())==='boolean',cached:()=>LS.get('newsalerts-'+meId())===true,
  async set(on){const uid=meId(),r=await req('/api/p2/keryx/alerts',{body:on===undefined?{}:{on:!!on}});if(uid===meId())LS.set('newsalerts-'+uid,!!r.on);return !!r.on}};
 // Signing out: forget the feed that was kept for a quick return.
 function reset(){feedCache=null;findPool.clear();for(const k of Object.keys(localStorage))for(const name of ['newsfinds-','newsprefs-'])if(k.includes(name))LS.set(k.slice(k.indexOf(name)),null);translationCache.clear();badge(0)}
 return {following,strings,open,rail,command,label,card,sharePost,badge,reset,alerts}
})();
