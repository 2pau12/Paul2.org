/* ================= Nefima as an app on iPhone and iPad =================
   In the app from the App Store (ios/ in this repo) this page fills the screen, and the app does what a page can't: ring
   when Nefima is closed, real notifications, the number on the icon. The page asks with NAT.ask('…'), the app tells the page
   things with NEFIMA_TELL({t:'…'}); the app's half is ios/App/PageController.swift. In a browser none of this runs. */
const NAT={on:!!window.NEFIMA_APP,alerts:'off',told:{},
 async ask(t,m){try{return await webkit.messageHandlers.nefima.postMessage(Object.assign({},m,{t}))}catch(e){return null}},
 // what the app keeps a copy of (the login, the keys, who has unread messages): only sent when it changed
 say(t,m,name){const s=JSON.stringify(m);if(this.told[name||t]===s)return;this.told[name||t]=s;this.ask(t,m)},
 login(){this.say('login',{v:AUTH})},
 keys(){const id=meId(),v=id&&LS.get('paul2-e2e-'+id);if(v)this.say('keys',{id,v},'keys-'+id)},
 prefs(){this.say('prefs',{receipts:PREFS.receipts!==false,lang:LANG,theme:PREFS.theme==='system'?'':PREFS.theme})},
 unread(){if(me()&&S.loaded)this.say('unread',{chats:[...S.convs.values()].filter(c=>c.unread&&c.kind!=='o'&&!PREFS.muted[c.key]).map(c=>c.key).sort()})},
 person:u=>({id:u.id,name:u.name||'',username:u.username||'',avatar:u.avatar||'',collectionId:u.collectionId||'users'}),
 // before anything is drawn
 async start(){const h=await this.ask('hello')||{};this.alerts=h.alerts||'off';
  // iOS cleared the page's storage (it does that when a phone is full): the app still has the login and the keys
  if(!AUTH){const r=await this.ask('restore');if(r&&r.login&&r.login.token&&r.login.record){const id=r.login.record.id;AUTH=r.login;USERS.set(id,AUTH.record);
   if(r.keys&&!LS.get('paul2-e2e-'+id))LS.set('paul2-e2e-'+id,r.keys);LS.set('paul2-auth',AUTH)}}
  this.login();this.keys();this.prefs();this.call(h.call);if(h.go)history.replaceState(null,'',h.go)},
 // logged in and everything is on the screen: now iOS may ask whether Nefima may send notifications (it only asks once)
 async ready(){if(this.alerts==='off'&&!LS.get('p2m-alertask')){LS.set('p2m-alertask',1);this.state(await this.ask('alerts',{v:'ask'}))}},
 state(v){if(!v||v===this.alerts)return;this.alerts=v;if(!me()||!$('#app'))return;fillChats();if(ROUTE.view==='settings'&&['notifications','help'].includes(ROUTE.id))drawMain()},
 // the app runs the call; the page only knows that there is one (chess during a call, "already in a call")
 call(c){const was=CALL.c;CALL.c=c||null;CALL.out=!!(c&&c.out);CALL.t0=c&&c.since||0;
  if(c&&!was)this.quiet();if(!c&&was){S.callsAt=0;if(ROUTE.tab==='calls'&&$('#app'))setTimeout(()=>{if(ROUTE.tab==='calls')drawSide()},1500)}},
 // nothing else makes a sound during a call
 quiet(){if(Dict.on)Dict.stop(true);Rec.release();$$('video,audio').forEach(v=>{try{v.pause()}catch(e){}})},
 // the texts that speak of a browser, in an app's words
 W:{
  'Your browser is blocking notifications for Nefima.':{en:'Notifications for Nefima are turned off in the Settings app.',nl:'Meldingen van Nefima staan uit in de app Instellingen.',fr:'Les notifications de Nefima sont désactivées dans l’app Réglages.',de:'Mitteilungen von Nefima sind in den iOS-Einstellungen ausgeschaltet.',ro:'Notificările Nefima sunt oprite în aplicația Configurări.',it:'Le notifiche di Nefima sono disattivate nell’app Impostazioni.'},
  'Turn on to get alerts for messages and calls, even when Nefima is closed.':{en:'Turn on to get new messages and missed calls. Calls always ring, also when this is off.',nl:'Zet aan voor nieuwe berichten en gemiste oproepen. Oproepen gaan altijd over, ook als dit uit staat.',fr:'Active pour recevoir les nouveaux messages et les appels manqués. Les appels sonnent toujours, même si c’est désactivé.',de:'Einschalten für neue Nachrichten und verpasste Anrufe. Anrufe klingeln immer, auch wenn das hier aus ist.',ro:'Activează pentru mesaje noi și apeluri pierdute. Apelurile sună mereu, chiar dacă e oprit.',it:'Attiva per ricevere i nuovi messaggi e le chiamate perse. Le chiamate squillano sempre, anche se è disattivato.'},
  'Notifications never show what a message says, because only you and the people you chat with can read it.':{en:'Messages reach this device locked and are only opened here, so Apple and Nefima can’t read them. You can hide the text on the lock screen in the Settings app.',nl:'Berichten komen vergrendeld op dit apparaat aan en gaan pas hier open, dus Apple en Nefima kunnen ze niet lezen. In de app Instellingen kun je de tekst op het toegangsscherm verbergen.',fr:'Les messages arrivent verrouillés sur cet appareil et ne s’ouvrent qu’ici : ni Apple ni Nefima ne peuvent les lire. Tu peux cacher le texte sur l’écran verrouillé dans l’app Réglages.',de:'Nachrichten kommen verschlüsselt auf diesem Gerät an und werden erst hier geöffnet. Apple und Nefima können sie also nicht lesen. Den Text auf dem Sperrbildschirm kannst du in den iOS-Einstellungen ausblenden.',ro:'Mesajele ajung blocate pe acest dispozitiv și se deschid doar aici, deci Apple și Nefima nu le pot citi. Poți ascunde textul pe ecranul blocat din aplicația Configurări.',it:'I messaggi arrivano bloccati su questo dispositivo e si aprono solo qui, quindi Apple e Nefima non possono leggerli. Puoi nascondere il testo sulla schermata di blocco nell’app Impostazioni.'},
  'Not connected. Messages still arrive, but a little later. Reload the page if this stays.':{en:'Not connected. Messages still arrive, but a little later. Close Nefima and open it again if this stays.',nl:'Niet verbonden. Berichten komen nog aan, maar iets later. Sluit Nefima en open het opnieuw als dit zo blijft.',fr:'Pas connecté. Les messages arrivent quand même, un peu plus tard. Ferme Nefima et rouvre-le si ça dure.',de:'Nicht verbunden. Nachrichten kommen trotzdem an, nur etwas später. Schließe Nefima und öffne es neu, wenn das so bleibt.',ro:'Neconectat. Mesajele ajung totuși, puțin mai târziu. Închide Nefima și deschide-l din nou dacă rămâne așa.',it:'Non connesso. I messaggi arrivano comunque, un po’ più tardi. Chiudi Nefima e riaprilo se resta così.'},
  'Your browser supports calls.':{en:'Ready for calls.',nl:'Klaar om te bellen.',fr:'Prêt pour les appels.',de:'Bereit für Anrufe.',ro:'Gata pentru apeluri.',it:'Pronto per le chiamate.'},
  'The Google login got interrupted. Please try again in the same browser.':{en:'The Google login got interrupted. Please try again.',nl:'Het inloggen met Google werd onderbroken. Probeer het opnieuw.',fr:'La connexion Google a été interrompue. Réessaie.',de:'Die Google-Anmeldung wurde unterbrochen. Versuch es noch einmal.',ro:'Conectarea cu Google a fost întreruptă. Încearcă din nou.',it:'L’accesso con Google è stato interrotto. Riprova.'},
  'Messages must be encrypted. Reload the page and try again.':{en:'Messages must be encrypted. Close Nefima, open it again and try once more.',nl:'Berichten moeten versleuteld zijn. Sluit Nefima, open het opnieuw en probeer het nog eens.',fr:'Les messages doivent être chiffrés. Ferme Nefima, rouvre-le et réessaie.',de:'Nachrichten müssen verschlüsselt sein. Schließe Nefima, öffne es neu und versuch es noch einmal.',ro:'Mesajele trebuie să fie criptate. Închide Nefima, deschide-l din nou și mai încearcă o dată.',it:'I messaggi devono essere crittografati. Chiudi Nefima, riaprilo e riprova.'},
  'Chats and files stay in this browser. Clearing site data removes them.':{en:'Chats and files stay on this device. Deleting the app removes them.',nl:'Chats en bestanden blijven op dit apparaat. De app verwijderen wist ze.',fr:'Les discussions et fichiers restent sur cet appareil. Supprimer l’app les efface.',de:'Chats und Dateien bleiben auf diesem Gerät. Wenn du die App löschst, sind sie weg.',ro:'Conversațiile și fișierele rămân pe acest dispozitiv. Se șterg dacă ștergi aplicația.',it:'Chat e file restano su questo dispositivo. Eliminando l’app vengono rimossi.'},
  'This removes the messages and saved files from this browser.':{en:'This removes the messages and saved files from this device.',nl:'Dit verwijdert de berichten en bewaarde bestanden van dit apparaat.',fr:'Cela supprime les messages et fichiers enregistrés de cet appareil.',de:'Das entfernt die Nachrichten und gespeicherten Dateien von diesem Gerät.',ro:'Astfel se șterg mesajele și fișierele salvate de pe acest dispozitiv.',it:'Rimuove i messaggi e i file salvati da questo dispositivo.'},
  'Open Settings':{en:'Open the Settings app',nl:'Open de app Instellingen',fr:'Ouvrir l’app Réglages',de:'iOS-Einstellungen öffnen',ro:'Deschide aplicația Configurări',it:'Apri l’app Impostazioni'}}};

if(NAT.on){
 const web={t,badges,applyPrefs,set:LS.set,idb:Grp.idb};
 t=(s,v)=>NAT.W[s]?NAT.W[s][LANG]||NAT.W[s].en:web.t(s,v);
 LS.set=(k,v)=>{web.set.call(LS,k,v);if(k==='paul2-auth')NAT.login();else if(k.startsWith('paul2-e2e-'))NAT.keys()};
 applyPrefs=()=>{web.applyPrefs();NAT.prefs()};
 badges=()=>{web.badges();NAT.unread()};
 Grp.idb=(id,raw)=>{web.idb.call(Grp,id,raw);NAT.say('group',{id,k:b64(raw)},'group-'+id)};

 /* notifications: iOS shows them, the app opens the text (ios/Notify) */
 Push.state=()=>NAT.alerts;
 Push.enable=async()=>{NAT.state(await NAT.ask('alerts',{v:'on'}));if(NAT.alerts==='blocked')throw Object.assign(new Error('blocked'),{blocked:1});return true};
 // logging out ends them too, but that is the app's own work
 Push.disable=async chosen=>{if(chosen)NAT.state(await NAT.ask('alerts',{v:'off'}))};
 Push.clear=async tag=>{const id=String(tag||'').slice(5);if(id)NAT.ask('read',{chat:(S.groups.has(id)?'g:':'u:')+id})};

 /* calls: the app rings, talks and draws them (ios/Calls) */
 Call.start=async(target,video)=>{if(inCall())return NAT.ask('callscreen');if(!me().verified)return toast(t('Confirm your email to make calls.'));
  let to,title,people;
  if(target.group){let g=S.groups.get(target.group);if(!g)try{g=await Chat.group(target.group)}catch(e){return toast(e.message)}
   to='g:'+g.id;title=g.name;people=(await Promise.all((g.members||[]).filter(x=>x!==meId()).map(user))).filter(Boolean)}
  else{const u=await user(target.to);to='u:'+u.id;title=uname(u);people=[u]}
  stat(video?'call-video':'call-voice',video?'Video call started':'Voice call started',1);NAT.quiet();NAT.ask('call',{to,title,people:people.map(NAT.person),video:!!video})};
 Call.onEvent=async d=>{const c=d&&d.record;if(!c||!me()||c.ended||c.from===meId())return;
  const old=c.created&&Date.now()-dt(c.created)>15*60e3;if(!old&&!(c.joined||[]).includes(meId())&&(d.action==='create'||!c.answered))Call.ring(c)};
 Call.ring=async c=>{if(inCall()||CALL.rang.has(c.id)||S.blocks.has(c.from))return;CALL.rang.add(c.id);const u=await user(c.from);let g=null;
  if(c.group){g=S.groups.get(c.group);if(!g)try{g=await Chat.group(c.group);S.groups.set(g.id,g)}catch(e){}}
  NAT.ask('ring',{c,who:NAT.person(u),title:g?g.name:uname(u)})};
 Call.openLink=async id=>{let c=null;try{c=await one('calls',id)}catch(e){}if(!c)return toast(t('Can’t reach the server. Check your connection.'));
  if(c.ended){if(c.from!==meId())missedCard(c);else toast(t('This call has ended.'));return}CALL.rang.delete(c.id);Call.ring(c)};
 Call.join=c=>Call.ring(c);Call.onSignal=Call.decline=async()=>{};
 Call.hangup=async quiet=>{if(!quiet)NAT.ask('hangup')};      // quiet: the page is only starting over, the call goes on
 draw=()=>{};Chess.callAside=()=>{if(CALL.c)NAT.ask('small')};
 // the call lies over the page, so the app asks
 Chess.callAsk=async g=>{if(!Chess.inCallWith(g.host))return;
  const yes=await NAT.ask('ask',{title:t('{n} challenges you to a game of chess',{n:uname(USERS.get(g.host))}),text:Chess.tcLabel(g.tc,g.inc)+' · '+t('each'),yes:t('Accept'),no:t('Decline')});
  try{await Chess.act(g.id,{a:'answer',yes:!!yes});if(yes)Chess.focus(g.id)}catch(e){toast(e.message)}};
 mediaErr=e=>{const n=e&&e.name;if(n==='NotAllowedError'||n==='SecurityError')NAT.ask('blocked',{k:'mic'});else toast(t('Your microphone or camera isn’t working.'))};

 /* Google only logs people in through a real browser window. The app opens one and brings the answer back. */
 Auth.google=async age=>{const m=await Auth.methods(),p=((m.oauth2||{}).providers||[]).find(x=>x.name==='google');if(!p)throw new Error(t('Google login isn’t available right now.'));
  const state='app.'+newId()+newId(),u=new URL(p.authURL+encodeURIComponent(location.origin+'/'));
  LS.set('paul2-oauth',{provider:'google',state,verifier:p.codeVerifier,age:!!age,at:Date.now()});u.searchParams.set('state',state);u.searchParams.set('prompt','select_account');
  const r=await NAT.ask('weblogin',{url:u.toString()});
  if(r&&r.url){location.replace('/'+new URL(r.url).search);return new Promise(()=>{})}
  LS.set('paul2-oauth',null);if(r&&r.error)throw new Error(r.error)};

 /* Apple's own login sheet. Only in the app: Apple asks for it where Google is offered too. null = changed their mind */
 Auth.apple=async age=>{const m=await Auth.methods();if(!((m.oauth2||{}).providers||[]).some(x=>x.name==='apple'))throw new Error(t('Apple login isn’t available right now.'));
  const r=await NAT.ask('apple');if(r&&r.code)return Auth.oauth({provider:'apple',code:r.code},age,r.name?{name:r.name}:null);if(r&&r.error)throw new Error(r.error);return null};

 // the app fetches new versions of this page itself
 checkUpdate=async()=>{};

 /* what the app has to say */
 window.NEFIMA_TELL=m=>{
  if(m.t==='go'){if(me()&&/^#\//.test(m.h||''))go(m.h)}
  else if(m.t==='call')NAT.call(m.c);
  else if(m.t==='alerts')NAT.state(m.v);
  else if(m.t==='chess')Chess.fromCall();
  else if(m.t==='newer')newVersion()};

 // small taps you can feel, like in any other app
 document.addEventListener('click',e=>{const b=e.target.closest('.tabs .tab,.rail .rbtn,.seg button,.sw,.comp .send');if(b)NAT.ask('haptic',{k:b.matches('.send')?'tap':'pick'})},true)}
