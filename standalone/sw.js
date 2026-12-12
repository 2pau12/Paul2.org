// Network-only. Never put credentials, chats or model responses in Cache Storage.
self.addEventListener('fetch',event=>{
 if(event.request.mode==='navigate' && new URL(event.request.url).pathname==='/'){
  const [message,retry]=({
   nl:['Je bent offline. Maak opnieuw verbinding.','Opnieuw proberen'],
   de:['Du bist offline. Stelle die Verbindung wieder her.','Erneut versuchen'],
   fr:['Vous êtes hors ligne. Reconnectez-vous.','Réessayer'],
   it:['Sei offline. Riconnettiti per usare Thaleon.','Riprova'],
   ro:['Ești offline. Reconectează-te pentru a folosi Thaleon.','Reîncearcă']
  })[navigator.language.slice(0,2)]||['You’re offline. Reconnect to use Thaleon.','Try again'];
  event.respondWith(fetch(event.request).catch(()=>new Response(
   '<!doctype html><meta name="viewport" content="width=device-width"><title>Thaleon</title><main style="font:1rem system-ui;text-align:center;padding:15vh 1em"><h1>Thaleon</h1><p>'+message+'</p><a href="/">'+retry+'</a></main>',
   {headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})))
 }
});
