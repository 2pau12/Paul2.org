/* ---------- Hey Thaleon on the Map (Paul2, Dec 21) ----------
   "I'd like to eat some schnitzel today", "where can I buy toilet paper", "I want to go swimming", "let's go to Walibi",
   "take me to Narcissenlaan 17 by bike", then "the second one", "yes", "by car", "when do they close?", "call them",
   "save it", "what's on the menu?", and while on the way "how long still?", "go by bike instead", "stop navigation".
   Hey.handle() asks Places.voice(text) after the rest of the app: it returns what Thaleon says, or null when the
   sentence isn't about places. The server decides what's a place question (p2places.is_place_q). */
(()=>{
const low=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’`´]/g,"'").replace(/[.!?¿¡,;:"“”„«»]+/g,' ').replace(/\s+/g,' ').trim();
const rx=s=>new RegExp('(?:^| )(?:'+s+')(?= |$)');
// worth asking the map about (words already without accents)
const CUE=rx("eat|eating|hungry|hunger|food|lunch|dinner|breakfast|brunch|drink|coffee|beer|buy|get some|shop|store|supermarket|where|nearest|closest|near me|nearby|around here|go to|go swimming|going|take me|bring me|drive me|navigate|directions|route to|way to|let's go|lets go|want to go|wanna go|restaurant|restaurants|cafe|bar|pharmacy|swim|swimming|"+
 "eten|honger|lunchen|dineren|ontbijt|drinken|koffie|bier|kopen|halen|winkel|waar|dichtstbijzijnde|dichtbij|in de buurt|breng me|neem me|navigeer|route naar|weg naar|gaan we|laten we|ik wil naar|ik wil gaan|zwemmen|"+
 "manger|faim|dejeuner|diner|boire|cafe|acheter|magasin|ou|plus proche|pres d'ici|pres de moi|emmene moi|amene moi|conduis moi|itineraire|on va|allons|je veux aller|nager|piscine|"+
 "essen|hunger|mittagessen|abendessen|fruhstuck|fruehstueck|trinken|kaffee|kaufen|laden|geschaft|wo|nachste|naechste|in der nahe|in der naehe|bring mich|fuhr mich|fuehr mich|navigiere|weg zu|lass uns|ich will zu|ich mochte zu|schwimmen|"+
 "mananc|manca|foame|pranz|cina|bea|cafea|cumpar|cumpara|magazin|unde|cel mai apropiat|aproape|du-ma|du ma|duce-ma|hai sa mergem|vreau sa merg|inot|piscina|"+
 "mangiare|fame|pranzo|cena|colazione|bere|comprare|negozio|dove|piu vicino|qui vicino|portami|accompagnami|andiamo|voglio andare|nuotare|piscina");
// not for the map: weather, music, the planner, messages, reminders, the news
const NOTPL=rx("weather|forecast|temperature|weer|weerbericht|meteo|temps qu'il fait|wetter|vremea|vreme|che tempo fa|play|put on|speel|zet .+ op|joue|mets|spiel|spiele|canta|pune|suona|metti|music|muziek|musique|musik|muzica|musica|song|spotify|"+
 "remind|reminder|timer|alarm|calendar|agenda|plan|planner|to do|todo|message|text|herinner|wekker|kalender|bericht|rappelle|minuteur|calendrier|erinnere|wecker|termin|nachricht|aminteste|alarma|mesaj|ricordami|promemoria|sveglia|calendario|messaggio|"+
 "news|nieuws|nouvelles|actualites|nachrichten|stiri|notizie|good morning|goedemorgen|bonjour|guten morgen|buna dimineata|buongiorno");
const YES=/^(?:yes|yeah|yep|sure|ok|okay|please|go|go ahead|let's go|lets go|do it|take me|take me there|ja|jawel|graag|doe maar|oke|oui|ouais|vas y|d'accord|allons y|ja bitte|gerne|klar|los|da|sigur|hai|te rog|si|certo|andiamo|va bene)(?: |$)/;
const NO=/^(?:no|nope|not now|no thanks|nee|neen|niet|nee dank je|non|non merci|nein|nein danke|nu|nu multumesc|no grazie)(?: |$)/;
const GOW=rx("take me|bring me|drive me|go there|let's go|lets go|navigate|directions|route|breng me|neem me|ga ernaartoe|navigeer|emmene moi|amene moi|allons y|itineraire|bring mich|fuhr mich|fuehr mich|hinbringen|navigiere|du-ma|du ma|hai sa mergem|portami|andiamo|accompagnami");
const ORD=[[0,"first|1st|eerste|premier|premiere|erste|ersten|erstes|primul|prima|primo"],[1,"second|2nd|tweede|deuxieme|seconde|zweite|zweiten|zweites|al doilea|a doua|secondo|seconda"],[2,"third|3rd|derde|troisieme|dritte|dritten|drittes|al treilea|a treia|terzo|terza"],[3,"fourth|4th|vierde|quatrieme|vierte|vierten|al patrulea|a patra|quarto|quarta"],[4,"fifth|5th|vijfde|cinquieme|funfte|fuenfte|al cincilea|a cincea|quinto|quinta"],[-1,"last|laatste|dernier|derniere|letzte|letzten|ultimul|ultima|ultimo"]].map(([i,s])=>[i,rx(s)]);
const NEXT=rx("next|next one|another|another one|something else|volgende|een andere|iets anders|suivant|suivante|un autre|une autre|nachste|naechste|ein anderes|eine andere|urmatorul|urmatoarea|altul|alta|prossimo|prossima|un altro|un'altra");
const MODES=[['bike',rx("by bike|bike|bicycle|cycling|cycle|fiets|met de fiets|fietsen|velo|a velo|en velo|fahrrad|mit dem rad|mit dem fahrrad|radfahren|bicicleta|cu bicicleta|bici|in bici|bicicletta")],
 ['foot',rx("on foot|walk|walking|te voet|lopend|lopen|wandelen|a pied|marcher|zu fuss|laufen|pe jos|a piedi|camminare|a piedi")],
 ['car',rx("by car|car|drive|driving|auto|met de auto|rijden|voiture|en voiture|conduire|mit dem auto|autofahren|masina|cu masina|in auto|in macchina|macchina")]];
const modeOf=l=>{for(const [m,r] of MODES)if(r.test(l))return m;return''};
const HOWLONG=rx("how long|how far|how much longer|when will i|when do i get|arrival|eta|hoe lang|hoe ver|wanneer ben ik|wanneer kom ik|combien de temps|a quelle heure j'arrive|quand j'arrive|wie lange|wie weit|wann bin ich|wann komme ich|cat dureaza|cat mai|cand ajung|quanto tempo|quanto manca|quando arrivo|a che ora arrivo");
const HOURS=rx("when do they close|when does it close|when do they open|when does it open|is it open|are they open|still open|open now|opening hours|hours|tot hoe laat|wanneer sluit|wanneer opent|wanneer gaat .* open|is het open|nog open|openingstijden|quand ferme|quand ouvre|est ce ouvert|c'est ouvert|encore ouvert|horaires|wann schliesst|wann schließt|wann offnet|wann oeffnet|hat .* offen|noch offen|geoffnet|geöffnet|offnungszeiten|oeffnungszeiten|cand se inchide|cand se deschide|e deschis|este deschis|inca deschis|program|quando chiude|quando apre|e aperto|ancora aperto|orari");
const CALLW=rx("call them|call it|call the restaurant|call there|phone them|ring them|bel ze|bel hen|bel ze op|bel daar|appelle les|appelle-les|appelle la|appelle le|telephone leur|ruf sie an|ruf da an|ruf dort an|anrufen|suna-i|suna ii|suna acolo|chiamali|chiamalo|chiamala|telefona");
const SAVEW=rx("save it|save that|save this|save the place|bookmark it|bewaar|bewaar het|bewaar die|enregistre|enregistre le|garde le|speicher|speichere|speicher es|merk dir|salveaza|salveaza-l|salva|salvalo|salvala");
const MENUW=rx("menu|the menu|menukaart|kaart|carte|speisekarte|meniu|meniul|menu|cosa c'e da mangiare|what do they have|what's on the menu|wat hebben ze|qu'est ce qu'ils ont|was gibt es");
const RATEW=rx("rating|ratings|reviews|review|stars|is it good|how good|any good|beoordeling|beoordelingen|sterren|is het goed|avis|notes|c'est bien|bewertung|bewertungen|sterne|ist es gut|evaluari|recenzii|stele|e bun|recensioni|stelle|e buono");
const STOPNAV=rx("stop (?:the )?(?:navigation|directions|route|navigating)|end (?:the )?(?:navigation|route|directions)|cancel (?:the )?(?:navigation|route|directions)|stop navigatie|stop de navigatie|stop de route|stop met navigeren|arrete (?:la )?navigation|arrete le guidage|arrete l'itineraire|navigation beenden|navigation stoppen|route beenden|stopp die navigation|opreste navigatia|opreste traseul|ferma la navigazione|termina la navigazione|interrompi la navigazione");
const OPENMAP=/^(?:(?:open|show)(?: me)? (?:the |a )?map|map|the map|(?:open |toon |laat )?(?:de )?kaart(?: openen| zien| tonen)?|(?:ouvre |montre |affiche )?(?:la )?carte|(?:offne |oeffne |zeig |zeige )?(?:die )?karte(?: offnen| oeffnen| zeigen)?|(?:deschide |arata )?harta|(?:apri |mostra )?(?:la )?mappa)$/;
const ROADS=rx("closed roads|closed road|road closures|roadworks|road works|traffic|traffic jams|afgesloten wegen|afgesloten|wegwerkzaamheden|files|file|routes fermees|route fermee|travaux|bouchons|trafic|gesperrte strassen|strassensperrung|sperrung|baustellen|baustelle|stau|verkehr|drumuri inchise|drum inchis|lucrari|trafic|ambuteiaje|strade chiuse|strada chiusa|lavori|traffico|code");
const ROUTEW=rx("route|way|directions|road|roads|navigation|weg|wegen|itineraire|strasse|strassen|drum|drumuri|traseu|strada|strade|percorso");
const BUY=rx("buy|get|kopen|halen|acheter|trouver|kaufen|bekomme|bekommen|cumpar|cumpara|gasesc|comprare|compro|trovo");
const STOPBARE=/^(?:(?:please )?(?:stop|cancel|end)(?: it| that| now| please)?|that'?s enough|stopp?(?:en)?|stop maar|hou op|abbrechen|beenden|annuleer|arrete(?: tout)?|annule|opreste|oprește|gata|ferma|basta|annulla)$/;
const PV={pending:null};
const tm=m=>{m=Math.round(m);return String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
const dist=p=>{const S=Places.st;if(S.me){const r=Math.PI/180,a=S.me.lat*r,b=p.la*r,x=Math.sin((b-a)/2)**2+Math.cos(a)*Math.cos(b)*Math.sin((p.lo-S.me.lon)*r/2)**2;return 2*6371e3*Math.asin(Math.min(1,Math.sqrt(x)))}return p.d!=null?p.d:null};
const ON={en:'on ',nl:'op ',de:'am '};
function onDay(ms,tz){let d;try{d=new Date(ms).toLocaleDateString(LOC(),{weekday:'long',timeZone:tz||undefined})}catch(e){d=new Date(ms).toLocaleDateString(LOC(),{weekday:'long'})}return(ON[LANG]||'')+d}
// arrival time, with the day when it isn't today ("at 10:20 tomorrow" after a long drive)
function arr(secs){const ms=Date.now()+secs*1000,a=new Date(ms),b=new Date(),day=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime(),dd=Math.round((day(a)-day(b))/864e5);
 return Nav.clock(ms)+(dd===1?' '+W('tomorrow'):dd>1?' '+onDay(ms):'')}
function guessMode(p,it){if(it&&it.mode)return it.mode;const d=dist(p);if(d!=null&&d<=1500)return'foot';const last=LS.get('p2m-nav-mode');if(d!=null&&d<=15000&&last==='bike')return'bike';return d==null?(last||'foot'):'car'}
function hoursSay(p,tz){const s=Places.stateOf(p,tz);if(s.open==null)return W('vNoHours');if(s.always)return W('vAlways');
 if(s.open)return s.until?W('vOpenUntil',{t:tm(s.untilMin)}):W('vOpenNow');
 if(!s.from)return W('vClosed');if(s.fromDay===0)return W('vClosedAt',{t:tm(s.fromMin)});
 return W('vClosedDay',{d:s.fromDay===1?W('tomorrow'):onDay(s.from,tz),t:tm(s.fromMin)})}
// "For schnitzel, try Zum Löwen, 600 m away. People rate it 4.5 out of 5. It's open until 22:00. There are 7 more on the map. Shall I take you there?"
function describe(P,again){const p=P.list[P.i],it=P.intent||{},name=Places.title(p),dm=dist(p),d=dm!=null?Nav.fmtD(dm):'';
 let s=!d?W('vFoundAt',{name}):again?W('vFound',{name,dist:d}):it.nearest?W('vNearest',{name,dist:d}):it.dish&&it.what?W('vDish',{what:it.what,name,dist:d}):BUY.test(P.l)&&it.what?W('vBuy',{what:it.what,name,dist:d}):W('vFound',{name,dist:d});
 if(p.rt&&p.rt.n)s+=' '+W('vRated',{r:String(Math.round(p.rt.avg*10)/10).replace('.',LANG==='en'?'.':',')});
 if(p.h)s+=' '+hoursSay(p,P.tz);
 if(!again&&P.list.length>1){const n=Math.min(P.list.length,99)-1;s+=' '+(n===1?W('vMore1'):W('vMore',{n}))}
 Places.showOne(p,P.tz);
 P.until=Date.now()+90000;return s+' '+W('vAsk')}
async function goTo(p,mode){PV.pending=null;if(!p)return null;const name=Places.title(p);
 Places.goTo(p,mode,{quiet:true});
 const r=await Nav.wait(9000);
 if(!r)return Nav.on?W('vGoSoon',{name,mode:W(mode)}):W('vNoWay');
 return W('vGo',{mode:W(mode),name,dist:Nav.fmtD(r.total),time:Nav.fmtT(r.dur),at:arr(r.dur)})}
function callIt(p){if(!p.p)return W('vNoPhone',{name:Places.title(p)});setTimeout(()=>{location.href='tel:'+String(p.p).replace(/[^\d+]/g,'')},1800);return W('vCalling',{name:Places.title(p)})}
async function menuSay(p){Places.showOne(p);if(p.m)return W('vMenu');
 try{const d=await req('/api/p2/places/place?'+qs({id:p.id,lang:LANG}));if((d.menu)||(d.photos||[]).some(x=>x.kind==='menu'))return W('vMenu')}catch(e){}
 return W('vNoMenu',{name:Places.title(p)})}
async function rateSay(p){let R=p.rt&&p.rt.n?p.rt:null;
 if(!R){try{const d=await req('/api/p2/places/place?'+qs({id:p.id,lang:LANG}));if(d.rating&&d.rating.n)R=d.rating}catch(e){}}
 return R?W('vRating',{name:Places.title(p),r:String(R.avg).replace('.',LANG==='en'?'.':','),n:R.n}):W('vNoRating',{name:Places.title(p)})}
// an answer to what Thaleon just asked or showed
async function follow(l,P){const L=P.list;let i=null;
 for(const [k,r] of ORD)if(r.test(l)){i=k<0?L.length-1:k;break}
 const m=modeOf(l);
 if(i!=null){if(!L[i])return W('vLast');P.i=i;if(m||GOW.test(l))return goTo(L[i],m||guessMode(L[i],P.intent));return describe(P,true)}
 if(NEXT.test(l)){if(P.i+1>=L.length)return W('vLast');P.i++;return describe(P,true)}
 const p=L[P.i];
 if(NO.test(l)&&!m){PV.pending=null;return W('vOk')}
 if(m||YES.test(l)||GOW.test(l))return goTo(p,m||guessMode(p,P.intent));
 if(HOURS.test(l))return hoursSay(p,P.tz);
 if(CALLW.test(l))return callIt(p);
 if(SAVEW.test(l)){if(!Places.SV.has(p.id))Places.SV.toggle(p);return W('vSaved',{name:Places.title(p)})}
 if(RATEW.test(l))return rateSay(p);
 if(MENUW.test(l))return menuSay(p);
 if(HOWLONG.test(l)){const dm=dist(p);if(dm==null)return null;const mo=guessMode(p,P.intent),secs=dm*(mo==='car'?1.35:1.25)/(mo==='foot'?1.3:mo==='bike'?4.3:dm<4000?7.5:11)+(mo==='car'?60:0);
  return W('vEta',{dist:Nav.fmtD(dm),time:Nav.fmtT(secs)+' '+W(mo),at:arr(secs)})+' '+W('vAsk')}
 return null}
Places.voice=async function(text){const l=low(text);if(!l)return null;
 let P=PV.pending;if(P&&Date.now()>P.until)P=PV.pending=null;
 // on the way somewhere
 if(Nav.on){
  // "Hey Thaleon, stop" on the way: Thaleon isn't talking then, so it means the directions
  if(STOPNAV.test(l)||STOPBARE.test(l)){Nav.close();return W('vStop')}
  const m=modeOf(l);
  if(m&&m===Nav.mode&&l.split(' ').length<=4)return W('vOk');
  if(m&&m!==Nav.mode&&l.split(' ').length<=8&&!CUE.test(l.replace(/\b(?:go|gaan|aller|fahren|merg|andare)\b/g,''))){Nav.setMode(m);const r=await Nav.wait(9000,true);
   return r?W('vSwitch',{mode:W(m),time:Nav.fmtT(r.dur),at:arr(r.dur)}):W('vOk')}
  if(HOWLONG.test(l)&&Nav.leftNow){const x=Nav.leftNow;return W('vEta',{dist:Nav.fmtD(x.dist),time:Nav.fmtT(x.secs),at:arr(x.secs)})}}
 if(ROADS.test(l)&&(Nav.on||P||ROUTEW.test(l)))return W('routeNote');
 if(OPENMAP.test(l)){go('#/map');return ''}
 if(P){const r=await follow(l,P);if(r!=null)return r}
 if(NOTPL.test(l)||!CUE.test(l))return null;
 // the map needs to know where you are for "near me" and "the nearest"
 if(!Places.st.me)await Places.locate(true,false);
 const r=await Places.ask(text,'',{voice:true});
 if(r.skip)return null;
 if(r.fail)return r.old?W('srvOld'):W('vFail');
 if(r.need==='loc')return W('vNeedLoc');
 const L=(r.places||[]).slice(0,10),it=r.intent||{};
 if(!L.length||r.none)return it.named?W('vNotFound',{q:text.replace(/^.*?\b(?:to|naar|à|a|zu|zum|zur|nach|la|al|alla)\s+/i,'').slice(0,60)}):W('vNone');
 // "let's go to Walibi", "I want to go swimming", "take me to Narcissenlaan 17": straight there
 if(it.go){const p=L[0];if(it.named||L.length===1)Places.showOne(p,r.tz);else Places.showList(r,text);return goTo(p,guessMode(p,it))}
 if(it.named||L.length===1)Places.showOne(L[0],r.tz);else Places.showList(r,text);
 PV.pending={list:L,i:0,until:Date.now()+90000,tz:r.tz||'',intent:it,l};
 return describe(PV.pending,false)};
})();
