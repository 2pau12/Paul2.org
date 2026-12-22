// node messenger-src/tests/chat-end.cjs   (needs playwright)
// The newest message of a chat stays in view when a photo loads late or a phone's keyboard opens. Whoever scrolled up stays there.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const at=f=>fs.readFileSync(path.join(__dirname,'../..',f),'utf8');
const PAGE=at('index.html').replace('<body>',()=>'<body><script>'+at('messenger-src/src/chess-rules.js')+'</script><script>'+at('messenger-src/mock.js')+'</script>');
const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1';
(async()=>{const b=await chromium.launch();let fail=0;const ok=(n,c,x='')=>{console.log((c?'ok   ':'FAIL ')+n,c?'':JSON.stringify(x));if(!c)fail++};
 const chat=async({height=874,late=0,to='#/u/u_mila'})=>{const c=await b.newContext({viewport:{width:402,height},userAgent:IPHONE,isMobile:true,hasTouch:true}),p=await c.newPage();
  p.on('pageerror',e=>ok('no page errors',false,e.message));
  await p.route('http://localhost/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({contentType:'text/html',body:PAGE}):r.fulfill({status:404,body:''}));
  await p.addInitScript(late=>{
   // an iPhone's keyboard makes only the visible part smaller, the page keeps its height
   const v=new EventTarget(),H=innerHeight;Object.assign(v,{height:H,width:innerWidth,offsetTop:0,offsetLeft:0,scale:1});Object.defineProperty(window,'visualViewport',{value:v});
   window.keyboard=async open=>{const f=document.querySelector('.main textarea');open?f.focus():f.blur();for(const h of open?[H-74,H-174,H-336]:[H-174,H]){v.height=h;v.dispatchEvent(new Event('resize'));await new Promise(r=>setTimeout(r,40))}};
   window.box=()=>document.querySelector('.main .msgs');window.hidden=()=>Math.round(box().scrollHeight-box().scrollTop-box().clientHeight);
   if(late)new MutationObserver(()=>{for(const i of document.querySelectorAll('.msgs img.pic'))if(!i.late){i.late=1;const s=i.src;i.removeAttribute('src');setTimeout(()=>{i.src=s},late)}}).observe(document,{childList:true,subtree:true})},late);
  await p.goto('http://localhost/?as=paul2'+to);await p.waitForSelector('.main textarea');await p.waitForTimeout(700);return p};
 const wait=(p,ms)=>p.waitForTimeout(ms),hidden=p=>p.evaluate(()=>hidden()),top=p=>p.evaluate(()=>box().scrollTop);
 await Promise.all([
  (async()=>{const p=await chat({late:1200});await wait(p,1200);const h=await hidden(p);ok('a photo that loads late',h<2,h)})(),
  (async()=>{const p=await chat({late:1500});await p.evaluate(()=>keyboard(true));await wait(p,1500);const h=await hidden(p);ok('the keyboard, then the photo',h<2,h)})(),
  (async()=>{const p=await chat({});await wait(p,500);await p.evaluate(()=>keyboard(true));await wait(p,300);const a=await hidden(p);await p.evaluate(()=>keyboard(false));await wait(p,500);const z=await hidden(p);ok('the keyboard opens and closes',a<2&&z<2,[a,z])})(),
  (async()=>{const p=await chat({height:600,late:1500});await p.evaluate(()=>{box().scrollTop=40});await wait(p,1500);const t=await top(p);ok('scrolled up, then the photo',t===40,t)})(),
  (async()=>{const p=await chat({height:700});await wait(p,500);await p.evaluate(()=>{box().scrollTop=30});await wait(p,100);await p.evaluate(()=>keyboard(true));await wait(p,500);const t=await top(p);ok('scrolled up, then the keyboard',t===30,t)})(),
  (async()=>{const p=await chat({});await wait(p,500);await p.fill('.main textarea','one\ntwo\nthree\nfour\nfive');await p.click('#snd');await wait(p,1500);const h=await hidden(p),said=await p.evaluate(()=>[...document.querySelectorAll('.msgs .m')].pop().innerText);ok('a message you send',h<2&&said.includes('five'),[h,said])})(),
  (async()=>{const p=await chat({height:600,to:'#/a/ai'});const t=await top(p);ok('Thaleon opens at its top',t===0,t)})()]);
 await b.close();process.exit(fail?1:0)})();
