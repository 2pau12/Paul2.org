/* ---------- The morning briefing (Paul2, Dec 21: "morning summary briefing") ----------
   "Good morning" / "morning briefing" says the date, today's plan and the weather (Hey.morning in voice.js).
   Paul2 (Dec 21): "when one says give me my morning summary it says some weird code stuff. I want what's on your plan,
   like the lessons one has for school, or if no school what one has planned, easy to understand; the to-dos of that
   day; the most breaking news; and visuals on the screen, like the drop-down".
   So: more ways to ask (Brief.ask, so it doesn't go to the chat AI), lessons told as subjects with the school day's
   start and end (codes like class groups, rooms and teacher initials left out), to-dos, who wrote to you, three top
   stories, and in Paul2 for Windows a card in the drop-down with all of it. Offered the first time you use the PC in
   the morning (desk-pc.js). Own words in 6 languages (BW), so the app's i18n keys stay untouched. */
const BW={
 en:{school:'School today: {n} lessons, from {from} to {to}: {list}.',school1:'School today: one lesson, {what}, from {from} to {to}.',also:'Also: {list}.',plan:'Planned today: {list}.',plan1:'Planned today: {what}.',free:'Nothing planned today.',todo:'To do today: {list}.',late:'Still open: {list}.',hLessons:'Lessons',hPlan:'Today',hTodo:'To do',hNews:'Top news',hMsg:'Messages',hWeather:'Weather',noCity:'Say “weather in” and your city once to add it.',one:'You have one new message, from {who}.',many:'You have {n} new messages, from {who}.',none:'No new messages.',news:'In the news:',more:'Say “tell me more about the first one” to hear more.',city:'Tell me your city once, like “what’s the weather in Bucharest?”, and the weather will be in your briefing too.',bye:'Have a good day!',and:'and'},
 nl:{school:'School vandaag: {n} lessen, van {from} tot {to}: {list}.',school1:'School vandaag: één les, {what}, van {from} tot {to}.',also:'Verder: {list}.',plan:'Gepland vandaag: {list}.',plan1:'Gepland vandaag: {what}.',free:'Vandaag staat er niets gepland.',todo:'Te doen vandaag: {list}.',late:'Nog open: {list}.',hLessons:'Lessen',hPlan:'Vandaag',hTodo:'Te doen',hNews:'Topnieuws',hMsg:'Berichten',hWeather:'Weer',noCity:'Zeg één keer “weer in” en je stad om het toe te voegen.',one:'Je hebt één nieuw bericht, van {who}.',many:'Je hebt {n} nieuwe berichten, van {who}.',none:'Geen nieuwe berichten.',news:'In het nieuws:',more:'Zeg “vertel meer over de eerste” om meer te horen.',city:'Zeg één keer je stad, zoals “wat is het weer in Boekarest?”, dan zit het weer ook in je briefing.',bye:'Fijne dag!',and:'en'},
 fr:{school:'École aujourd’hui : {n} cours, de {from} à {to} : {list}.',school1:'École aujourd’hui : un cours, {what}, de {from} à {to}.',also:'Aussi : {list}.',plan:'Prévu aujourd’hui : {list}.',plan1:'Prévu aujourd’hui : {what}.',free:'Rien de prévu aujourd’hui.',todo:'À faire aujourd’hui : {list}.',late:'Encore ouvert : {list}.',hLessons:'Cours',hPlan:'Aujourd’hui',hTodo:'À faire',hNews:'À la une',hMsg:'Messages',hWeather:'Météo',noCity:'Dis une fois « météo à » et ta ville pour l’ajouter.',one:'Tu as un nouveau message, de {who}.',many:'Tu as {n} nouveaux messages, de {who}.',none:'Pas de nouveaux messages.',news:'Dans l’actualité :',more:'Dis « dis-m’en plus sur le premier » pour en savoir plus.',city:'Dis-moi une fois ta ville, comme « quel temps fait-il à Bucarest ? », et la météo sera aussi dans ton briefing.',bye:'Bonne journée !',and:'et'},
 de:{school:'Schule heute: {n} Stunden, von {from} bis {to}: {list}.',school1:'Schule heute: eine Stunde, {what}, von {from} bis {to}.',also:'Außerdem: {list}.',plan:'Heute geplant: {list}.',plan1:'Heute geplant: {what}.',free:'Heute ist nichts geplant.',todo:'Heute zu tun: {list}.',late:'Noch offen: {list}.',hLessons:'Stunden',hPlan:'Heute',hTodo:'Zu tun',hNews:'Top-Nachrichten',hMsg:'Nachrichten',hWeather:'Wetter',noCity:'Sag einmal „Wetter in“ und deine Stadt, um es hinzuzufügen.',one:'Du hast eine neue Nachricht, von {who}.',many:'Du hast {n} neue Nachrichten, von {who}.',none:'Keine neuen Nachrichten.',news:'In den Nachrichten:',more:'Sag „erzähl mir mehr über die erste“, um mehr zu hören.',city:'Sag mir einmal deine Stadt, etwa „wie ist das Wetter in Bukarest?“, dann ist das Wetter auch in deinem Briefing.',bye:'Einen schönen Tag!',and:'und'},
 ro:{school:'Școală azi: {n} ore, de la {from} la {to}: {list}.',school1:'Școală azi: o oră, {what}, de la {from} la {to}.',also:'De asemenea: {list}.',plan:'Planificat azi: {list}.',plan1:'Planificat azi: {what}.',free:'Nimic planificat azi.',todo:'De făcut azi: {list}.',late:'Încă deschise: {list}.',hLessons:'Ore',hPlan:'Azi',hTodo:'De făcut',hNews:'Știri de top',hMsg:'Mesaje',hWeather:'Vremea',noCity:'Spune o dată „vremea în” și orașul tău ca să o adaugi.',one:'Ai un mesaj nou, de la {who}.',many:'Ai {n} mesaje noi, de la {who}.',none:'Niciun mesaj nou.',news:'În știri:',more:'Spune „spune-mi mai multe despre prima” ca să afli mai mult.',city:'Spune-mi o dată orașul tău, de exemplu „cum e vremea în București?”, și vremea va fi și în rezumatul tău.',bye:'O zi bună!',and:'și'},
 it:{school:'Scuola oggi: {n} lezioni, dalle {from} alle {to}: {list}.',school1:'Scuola oggi: una lezione, {what}, dalle {from} alle {to}.',also:'Inoltre: {list}.',plan:'In programma oggi: {list}.',plan1:'In programma oggi: {what}.',free:'Niente in programma oggi.',todo:'Da fare oggi: {list}.',late:'Ancora aperti: {list}.',hLessons:'Lezioni',hPlan:'Oggi',hTodo:'Da fare',hNews:'Notizie principali',hMsg:'Messaggi',hWeather:'Meteo',noCity:'Di’ una volta “meteo a” e la tua città per aggiungerlo.',one:'Hai un nuovo messaggio, da {who}.',many:'Hai {n} nuovi messaggi, da {who}.',none:'Nessun nuovo messaggio.',news:'Nelle notizie:',more:'Di’ “dimmi di più sulla prima” per saperne di più.',city:'Dimmi una volta la tua città, come “che tempo fa a Bucarest?”, e il meteo sarà anche nel tuo briefing.',bye:'Buona giornata!',and:'e'}};
const bw=(k,o)=>{let s=(BW[LANG]||BW.en)[k]||BW.en[k]||k;for(const x in o||{})s=s.split('{'+x+'}').join(o[x]);return s};
const Brief={
 card:null,
 // "give me my morning summary", "can you give me my daily briefing", "what's my day look like", in 6 languages
 ASK:/\b(?:morning|daily|day'?s?|today'?s?)\s+(?:summary|briefing|brief|overview|rundown|update|report|recap)\b|\bbrief me\b|\b(?:my|the) (?:summary|briefing) for today\b|\bwhat(?:'s| does| is) my day look(?:ing)? like\b|\bhow does my day look\b|\b(?:ochtend|dag)(?:samenvatting|overzicht|briefing)\b|\bsamenvatting van (?:de|mijn|vandaag)\b|\brésumé (?:du matin|de (?:ma|la) journée|d'aujourd'hui)\b|\bbriefing du matin\b|\b(?:morgen|tages)(?:briefing|zusammenfassung|überblick)\b|\bzusammenfassung (?:des|meines) (?:tages|morgens)\b|\brezumat(?:ul)? (?:de )?(?:dimine[țt]ii|zilei|de azi)\b|\briepilogo (?:del mattino|della giornata|di oggi)\b/i,
 ask(text){const l=String(text||'').toLowerCase().replace(/[’`]/g,"'");return this.ASK.test(l)&&!/\b(?:write|schrijf|écris|schreib|scrie|scrivi|draft|e-?mail|send|stuur|envoie|schick|trimite|invia)\b/.test(l)},
 // Smartschool lesson titles carry codes ("5WEWI-A", "L.203", "(JANS)", "WISK"): keep the subject a person would say
 SUBJ:{wisk:'Wiskunde',wis:'Wiskunde',wi:'Wiskunde',ned:'Nederlands',nl:'Nederlands',fra:'Frans',fr:'Frans',eng:'Engels',en:'Engels',dui:'Duits',du:'Duits',ges:'Geschiedenis',gesch:'Geschiedenis',aar:'Aardrijkskunde',aardr:'Aardrijkskunde',lo:'Lichamelijke opvoeding',god:'Godsdienst',chem:'Chemie',che:'Chemie',fys:'Fysica',bio:'Biologie',eco:'Economie',inf:'Informatica',info:'Informatica',lat:'Latijn',gr:'Grieks',muz:'Muziek',pav:'PAV',zed:'Zedenleer',lvs:'Levensbeschouwing',stem:'STEM',wet:'Wetenschappen',natw:'Natuurwetenschappen',esp:'Spaans',spa:'Spaans'},
 lesson(t){t=String(t||'').replace(/\s+/g,' ').trim();
  const parts=t.split(/\s+[-–|·:]\s+|\s*\|\s*|\s*;\s*/).map(x=>x.replace(/\([^)]*\)|\[[^\]]*\]/g,'').trim()).filter(Boolean);
  const code=x=>/^(?:[A-Z0-9.\-_/]{1,8}|\d\w{0,6}|(?:lok(?:aal)?|room|zaal|r)\.?\s*[\w.\-]{1,6}|[A-Z]{2,5}\d*|\d+[A-Za-z]{1,6}\d*[A-Za-z\-]*)$/i.test(x)&&!/[a-z]{4,}/.test(x);
  let words=parts.filter(x=>!code(x));
  const pick=(words.length?words:parts).sort((a,b)=>(b.match(/[a-zà-ž]/g)||[]).length-(a.match(/[a-zà-ž]/g)||[]).length)[0]||t;
  let out=pick.replace(/\b(?:lok(?:aal)?|room|zaal)\.?\s*[\w.\-]+/gi,'').replace(/\b\d+[A-Z]{1,6}\d*[\w-]*\b/g,'').replace(/\s{2,}/g,' ').trim();
  const k=out.toLowerCase().replace(/[^a-z]/g,'');if(this.SUBJ[k]&&out.length<=6)out=this.SUBJ[k];
  return out||t},
 list(a){a=a.filter(Boolean);return a.length<2?a.join(''):a.slice(0,-1).join(', ')+' '+bw('and')+' '+a[a.length-1]},
 hm(s){return String(s||'').replace(/^0(\d)/,'$1')},
 // the plan part, spoken: lessons as subjects with the school day's hours, the rest with times, then the to-dos
 day(d,tomorrow){
  const ev=Array.isArray(d&&d.events)?d.events.filter(e=>e&&e.title):[],td=Array.isArray(d&&d.todos)?d.todos.filter(x=>x&&x.title):[];
  const lessons=ev.filter(e=>e.src==='smartschool'&&!e.allDay&&e.start),rest=ev.filter(e=>!lessons.includes(e));
  const out=[],card={lessons:lessons.map(e=>({t:this.hm(e.start),x:this.lesson(e.title),s:e.location?this.lesson(e.location)===e.location?e.location:'':''})),plan:rest.map(e=>({t:e.allDay||!e.start?'':this.hm(e.start),x:String(e.title)})),todos:td.map(x=>({t:x.time?this.hm(x.time):'',x:String(x.title),late:!!x.late}))};
  if(tomorrow)return null;   // tomorrow: voice.js says it its own way
  if(lessons.length){const subj=[];for(const e of card.lessons)if(subj[subj.length-1]!==e.x)subj.push(e.x);
   const from=this.hm(lessons[0].start),to=this.hm(lessons[lessons.length-1].end||lessons[lessons.length-1].start);
   out.push(subj.length===1?bw('school1',{what:subj[0],from,to}):bw('school',{n:lessons.length,from,to,list:this.list(subj.slice(0,9))}))}
  if(rest.length){const l=rest.slice(0,6).map(e=>e.allDay||!e.start?String(e.title):this.hm(e.start)+' '+e.title);
   out.push(lessons.length?bw('also',{list:this.list(l)}):l.length===1?bw('plan1',{what:l[0]}):bw('plan',{list:this.list(l)}))}
  if(!ev.length)out.push(bw('free'));
  const today_=td.filter(x=>!x.late),late=td.filter(x=>x.late);
  if(today_.length)out.push(bw('todo',{list:this.list(today_.slice(0,6).map(x=>x.title))}));
  if(late.length)out.push(bw('late',{list:this.list(late.slice(0,4).map(x=>x.title))}));
  this.card=Object.assign({at:Date.now(),date:new Date().toLocaleDateString(LOC(),{weekday:'long',day:'numeric',month:'long'})},card);this.show();
  return out.join(' ')},
 // what comes after the date, plan and weather: who wrote to you and the top news (no "say this or that" prompts)
 async more(){const out=[];if(!this.card||Date.now()-this.card.at>60000)this.card={at:Date.now(),date:new Date().toLocaleDateString(LOC(),{weekday:'long',day:'numeric',month:'long'})};const c=this.card;
  if(!LS.get('p2m-th-city-'+meId()))c.weather=bw('noCity');
  try{const list=[...S.convs.values()].filter(c=>c.unread>0&&c.kind!=='a'&&c.last);
   const n=list.reduce((a,c)=>a+c.unread,0),names=[...new Set(list.map(c=>convName(c)))].slice(0,4);
   const who=this.list(names);
   out.push(!n?bw('none'):n===1?bw('one',{who}):bw('many',{n,who}));c.msgs=n?(n===1?bw('one',{who}):bw('many',{n,who})):''}catch(e){}
  try{const r=await req('/api/p2/keryx',{body:{query:'',seen:[],mode:'top',offset:0,lang:LANG}});
   const items=(r&&Array.isArray(r.items)?r.items:[]).filter(x=>x&&x.title).slice(0,3);
   if(items.length&&typeof HeyApp!=='undefined'){HeyApp.news={items,until:Date.now()+15*60000};
    out.push(bw('news')+' '+items.map(x=>HeyApp.title(x)+'.').join(' '));
    c.news=items.map(x=>({x:HeyApp.title(x),s:String(x.source||''),img:/^https:\/\//.test(x.image||'')?x.image:''}))}}catch(e){}
  out.push(bw('bye'));this.show();
  return out},
 // Paul2 for Windows: the briefing as a card in the drop-down, while Thaleon reads it out
 show(){const c=this.card;if(!c||typeof Desk==='undefined'||!Desk.active||!window.p2desk||!p2desk.card)return;
  const sec=[];
  if(c.lessons&&c.lessons.length)sec.push({h:bw('hLessons'),i:'school',rows:c.lessons.map(r=>({t:r.t,x:r.x,s:r.s}))});
  if(c.plan&&c.plan.length)sec.push({h:bw('hPlan'),i:'cal',rows:c.plan});
  if(c.lessons&&!c.lessons.length&&c.plan&&!c.plan.length)sec.push({h:bw('hPlan'),i:'cal',rows:[{t:'',x:bw('free')}]});
  if(c.todos&&c.todos.length)sec.push({h:bw('hTodo'),i:'check',rows:c.todos.map(r=>({t:r.t,x:r.x,late:r.late}))});
  if(c.msgs)sec.push({h:bw('hMsg'),i:'msg',rows:[{t:'',x:c.msgs}]});
  if(c.news&&c.news.length)sec.push({h:bw('hNews'),i:'news',rows:c.news});
  if(c.weather)sec.push({h:bw('hWeather'),i:'sun',rows:[{t:'',x:c.weather}]});
  try{p2desk.card({title:c.date,sections:sec})}catch(e){}}};
