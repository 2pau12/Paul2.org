/* ---------- The morning briefing (Paul2, Dec 21: "morning summary briefing") ----------
   "Good morning" / "morning briefing" already says the date, today's plan and the weather (Hey.morning in voice.js).
   This adds who wrote to you, the top news and a goodbye; on the PC it's offered the first time you use it in the
   morning (desk-pc.js). Own words in 6 languages (BW), so the app's i18n keys stay untouched. */
const BW={
 en:{one:'You have one new message, from {who}.',many:'You have {n} new messages, from {who}.',none:'No new messages.',news:'In the news:',more:'Say “tell me more about the first one” to hear more.',city:'Tell me your city once, like “what’s the weather in Bucharest?”, and the weather will be in your briefing too.',bye:'Have a good day!',and:'and'},
 nl:{one:'Je hebt één nieuw bericht, van {who}.',many:'Je hebt {n} nieuwe berichten, van {who}.',none:'Geen nieuwe berichten.',news:'In het nieuws:',more:'Zeg “vertel meer over de eerste” om meer te horen.',city:'Zeg één keer je stad, zoals “wat is het weer in Boekarest?”, dan zit het weer ook in je briefing.',bye:'Fijne dag!',and:'en'},
 fr:{one:'Tu as un nouveau message, de {who}.',many:'Tu as {n} nouveaux messages, de {who}.',none:'Pas de nouveaux messages.',news:'Dans l’actualité :',more:'Dis « dis-m’en plus sur le premier » pour en savoir plus.',city:'Dis-moi une fois ta ville, comme « quel temps fait-il à Bucarest ? », et la météo sera aussi dans ton briefing.',bye:'Bonne journée !',and:'et'},
 de:{one:'Du hast eine neue Nachricht, von {who}.',many:'Du hast {n} neue Nachrichten, von {who}.',none:'Keine neuen Nachrichten.',news:'In den Nachrichten:',more:'Sag „erzähl mir mehr über die erste“, um mehr zu hören.',city:'Sag mir einmal deine Stadt, etwa „wie ist das Wetter in Bukarest?“, dann ist das Wetter auch in deinem Briefing.',bye:'Einen schönen Tag!',and:'und'},
 ro:{one:'Ai un mesaj nou, de la {who}.',many:'Ai {n} mesaje noi, de la {who}.',none:'Niciun mesaj nou.',news:'În știri:',more:'Spune „spune-mi mai multe despre prima” ca să afli mai mult.',city:'Spune-mi o dată orașul tău, de exemplu „cum e vremea în București?”, și vremea va fi și în rezumatul tău.',bye:'O zi bună!',and:'și'},
 it:{one:'Hai un nuovo messaggio, da {who}.',many:'Hai {n} nuovi messaggi, da {who}.',none:'Nessun nuovo messaggio.',news:'Nelle notizie:',more:'Di’ “dimmi di più sulla prima” per saperne di più.',city:'Dimmi una volta la tua città, come “che tempo fa a Bucarest?”, e il meteo sarà anche nel tuo briefing.',bye:'Buona giornata!',and:'e'}};
const bw=(k,o)=>{let s=(BW[LANG]||BW.en)[k]||BW.en[k]||k;for(const x in o||{})s=s.split('{'+x+'}').join(o[x]);return s};
const Brief={
 // what comes after the date, plan and weather
 async more(){const out=[];
  if(!LS.get('p2m-th-city-'+meId()))out.push(bw('city'));
  try{const list=[...S.convs.values()].filter(c=>c.unread>0&&c.kind!=='a'&&c.last);
   const n=list.reduce((a,c)=>a+c.unread,0),names=[...new Set(list.map(c=>convName(c)))].slice(0,4);
   const who=names.length<2?names.join(''):names.slice(0,-1).join(', ')+' '+bw('and')+' '+names[names.length-1];
   out.push(!n?bw('none'):n===1?bw('one',{who}):bw('many',{n,who}))}catch(e){}
  try{const r=await req('/api/p2/keryx',{body:{query:'',seen:[],mode:'top',offset:0,lang:LANG}});
   const items=(r&&Array.isArray(r.items)?r.items:[]).filter(x=>x&&x.title).slice(0,3);
   if(items.length&&typeof HeyApp!=='undefined'){HeyApp.news={items,until:Date.now()+15*60000};
    out.push(bw('news')+' '+items.map(x=>HeyApp.title(x)+'.').join(' ')+' '+bw('more'))}}catch(e){}
  out.push(bw('bye'));
  return out}};
