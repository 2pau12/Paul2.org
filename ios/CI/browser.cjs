// The other side of the call test: a real browser with the Nefima page, logged in as Mila, with a pretend camera and microphone.
// browser.cjs <folder>. The test tells it what to do with a file "do" (call, video, answer, hangup) and reads "seen.json".
// It also puts https in front of the server, because the page inside the app may only talk to https.
const fs=require('fs'),http=require('http'),https=require('https');
const dir=process.argv[2],{chromium}=require(process.env.PLAYWRIGHT||'playwright-core');
const HOST='https://localhost:8443',login=n=>JSON.parse(fs.readFileSync(dir+'/'+n+'.json','utf8'));
https.createServer({key:fs.readFileSync(dir+'/tls.key'),cert:fs.readFileSync(dir+'/tls.pem')},(q,r)=>{
  if(q.url==='/'||q.url.startsWith('/?')){r.setHeader('content-type','text/html');return r.end(fs.readFileSync(dir+'/live.html'))}
  if(!q.url.startsWith('/api/')){r.statusCode=404;return r.end()}
  const p=http.request({host:'127.0.0.1',port:8090,path:q.url,method:q.method,headers:q.headers},s=>{r.writeHead(s.statusCode,s.headers);s.pipe(r)});
  p.on('error',()=>{r.statusCode=502;r.end()});r.on('close',()=>p.destroy());q.pipe(p)}).listen(8443,'127.0.0.1');
const page=async(b,who,other)=>{const c=await b.newContext({ignoreHTTPSErrors:true,viewport:{width:1280,height:800},permissions:['microphone','camera']}),p=await c.newPage();
  p.on('pageerror',e=>console.log(who,'ERROR',e.message));p.on('console',m=>{if(m.type()==='error')console.log(who,'console',m.text().slice(0,200))});
  await p.addInitScript(l=>{if(!localStorage.getItem('paul2-auth'))localStorage.setItem('paul2-auth',JSON.stringify(l));localStorage.setItem('p2m-lang','"en"');
    window.PCS=[];const P=RTCPeerConnection;window.RTCPeerConnection=function(...a){const p=new P(...a);PCS.push(p);return p};RTCPeerConnection.prototype=P.prototype;
    window.LOOK=async()=>{const o={state:'',audio:0,video:0,frames:0,sent:0,incall:!!document.querySelector('#call'),rings:!!document.querySelector('#acc'),chat:(document.querySelector('.msgs')?.innerText||'').slice(-80)};
      for(const p of PCS){if(p.connectionState==='closed')continue;o.state=p.connectionState;for(const s of (await p.getStats()).values()){
        if(s.type==='inbound-rtp'){if(s.kind==='audio'){o.audio+=s.bytesReceived;o.loud=s.totalAudioEnergy}else{o.video+=s.bytesReceived;o.frames+=s.framesDecoded||0;o.size=(s.frameWidth||0)+'x'+(s.frameHeight||0)}}
        else if(s.type==='outbound-rtp')o.sent+=s.bytesSent;else if(s.type==='candidate-pair'&&s.nominated)o.pair=s.state}}
      return o}},login(who));
  await p.goto(HOST+'/#/u/'+login(other).record.id);return p};
(async()=>{const b=await chromium.launch({channel:process.env.PLAYWRIGHT?undefined:'chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
  const p=await page(b,'mila','paul');await p.waitForTimeout(3000);console.log('browser ready',await p.title());
  const press=async n=>{try{await p.locator(n).first().click({timeout:5000});console.log('pressed',n)}catch(e){console.log('could not press',n,e.message.split('\n')[0]);await p.screenshot({path:dir+'/browser-lost.png'})}};
  for(let n=0;;n++){
    if(fs.existsSync(dir+'/do')){const w=fs.readFileSync(dir+'/do','utf8').trim();fs.unlinkSync(dir+'/do');console.log('do',w);
      if(w==='call')await press('button[aria-label="Voice call"]:visible');
      if(w==='video')await press('button[aria-label="Video call"]:visible');
      if(w==='answer'){for(let i=0;i<60&&!(await p.evaluate(()=>LOOK())).rings;i++)await p.waitForTimeout(250);await press('#acc')}
      if(w==='hangup')await press('#call [data-k="end"]');
      if(w==='stop'){await b.close();process.exit(0)}}
    const s=await p.evaluate(()=>LOOK()).catch(e=>({error:e.message}));fs.writeFileSync(dir+'/seen.tmp',JSON.stringify(s));fs.renameSync(dir+'/seen.tmp',dir+'/seen.json');
    if(n%10===0)console.log(JSON.stringify(s));await p.waitForTimeout(250)}})().catch(e=>{console.log(e.message);process.exit(1)});
