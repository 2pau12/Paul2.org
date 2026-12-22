// node messenger-src/tests/public-links.cjs   (needs playwright)
// The App Store links to nefima.com/#/privacy and nefima.com/#/support: they have to open without an account, in every language.
const {chromium}=require('playwright');const fs=require('fs');
const PAGE=fs.readFileSync(require('path').join(__dirname,'../../index.html'));
(async()=>{const b=await chromium.launch();let fail=0;const ok=(n,c,x='')=>{console.log((c?'ok   ':'FAIL ')+n,c?'':x);if(!c)fail++};
 const titles=new Set();
 await Promise.all(['en','nl','fr','de','ro','it'].map(async lang=>{
  const ctx=await b.newContext({locale:lang});
  await ctx.route('**/*',r=>r.request().url().split('#')[0]==='https://nefima.com/'?r.fulfill({contentType:'text/html',body:PAGE}):r.abort());
  const p=await ctx.newPage(),read=()=>p.evaluate(()=>{const s=document.querySelector('.sheet');return s&&{title:s.querySelector('h3').innerText.trim(),text:s.innerText,mail:!!s.querySelector('a[href^="mailto:"]'),list:s.querySelectorAll('ol li').length}});
  await p.goto('https://nefima.com/#/privacy');await p.waitForSelector('.sheet .legalDoc');let s=await read();
  ok(lang+' privacy',s.text.includes('Paul Zatschler')&&s.mail&&s.text.length>3000,s.title+' '+s.text.length);titles.add(s.title);
  // from here only the part after # changes, like following a link in an open page
  await p.evaluate(()=>location.hash='#/rules');await p.waitForSelector('.sheet ol');s=await read();
  ok(lang+' rules',s.list===7&&s.mail,JSON.stringify(s).slice(0,200));
  await p.goto('about:blank');
  await p.goto('https://nefima.com/#/support');await p.waitForSelector('.sheet .legalDoc');s=await read();
  ok(lang+' support',s.mail&&!s.list&&s.text.length<400,s.text);
  await ctx.close()}));
 ok('each in its own language',titles.size===6,[...titles].join(', '));
 await b.close();process.exit(fail?1:0)})();
