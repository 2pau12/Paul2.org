// node messenger-src/tests/long-messages.cjs [folder for pictures]   (needs playwright)
// Nothing in a chat is wider than the screen: long texts, replies with a long quote, long words and links, sent and received.
// Tapping a quote jumps to the message, and what stands in a quote's id never becomes part of the page's code.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const at=f=>fs.readFileSync(path.join(__dirname,'../..',f),'utf8');
const LONG='This is a long made-up message about a walk in the forest, with enough words to fill many lines on a phone. '.repeat(5).trim();
const Q='Did anybody see where I left the green umbrella with the wooden handle yesterday evening?',WORD='Donaudampfschifffahrtsgesellschaft'.repeat(5),URL_='https://example.com/'+'a-very-long-address/'.repeat(9);
const re=(id,s)=>({id,n:'Mila Jansen with a really long name that goes on and on and on',s});
const v2=o=>JSON.stringify(Object.assign({v:2},o));
const cases=[Q,LONG,v2({t:LONG,re:re('umbrella',Q)}),v2({t:'Yes',re:re('umbrella',Q)}),v2({t:'Yes',re:re('umbrella',WORD)}),WORD,URL_,v2({t:URL_,re:re('umbrella',URL_)}),
 v2({t:LONG,lp:{u:URL_,t:Q+Q,d:LONG,s:'example.com'}}),v2({t:'Look',re:re('x onpointerdown=window.HACKED=1 y',Q)})];
const extra=['u_mila:u_paul2','u_paul2:u_mila'].map((x,s)=>{const[f,to]=x.split(':');return cases.map((c,i)=>`await dm('${f}','${to}',${JSON.stringify(c)},${2-s-i/100}${!s&&!i?",{id:'umbrella'}":''});`).join('')}).join('')
 +cases.map((c,i)=>`await gm('u_paul2',g1,${JSON.stringify(c)},${1-i/100});await gm('u_noor',g1,${JSON.stringify(c)},${.5-i/100});`).join('');
const MARK=" await dm('u_sam','u_paul2','Can you send me";
const mock=at('messenger-src/mock.js');if(!mock.includes(MARK))throw new Error('mock.js changed: no place for the test messages');
const PAGE=at('index.html').replace('<body>',()=>'<body><script>'+at('messenger-src/src/chess-rules.js')+'</script><script>'+mock.replace(MARK,()=>extra+MARK)+'</script>');
(async()=>{const b=await chromium.launch();let fail=0;const ok=(n,c,x='')=>{console.log((c?'ok   ':'FAIL ')+n,c?'':JSON.stringify(x));if(!c)fail++};
 for(const[w,h]of[[320,568],[390,844],[414,896],[430,932],[820,1180],[1366,768]])for(const to of['#/u/u_mila','#/g/g_trip']){
  const c=await b.newContext({viewport:{width:w,height:h},isMobile:w<900,hasTouch:w<900,deviceScaleFactor:2}),p=await c.newPage();p.on('pageerror',e=>ok('no page errors',false,e.message));
  await p.route('http://localhost/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({contentType:'text/html',body:PAGE}):r.fulfill({status:404,body:''}));
  await p.goto('http://localhost/?as=paul2'+to);await p.waitForSelector('.main .m .quote');await p.waitForTimeout(700);
  const r=await p.evaluate(()=>{const box=document.querySelector('.main .msgs .inner').getBoundingClientRect(),bad=[];
   for(const m of document.querySelectorAll('.main .m')){const M=m.getBoundingClientRect(),B=m.querySelector('.b');for(const e of[B,...B.querySelectorAll('*')]){const r=e.getBoundingClientRect(),b=B.getBoundingClientRect();
    if(r.width&&(r.left<box.left-1||r.right>box.right+1||r.left<M.left-1||r.right>M.right+1||r.left<b.left-1||r.right>b.right+1)){bad.push([m.className,e.className||e.tagName,Math.round(r.left),Math.round(r.right),m.innerText.slice(0,30)]);break}}}
   return{n:document.querySelectorAll('.main .m').length,bad}});
  ok(`${w} ${to}: everything inside its bubble and the screen`,r.n>=20&&!r.bad.length,r);
  if(process.argv[2]){await p.evaluate(()=>{const q=[...document.querySelectorAll('.main .m.me .quote')][0];q.closest('.m').scrollIntoView({block:'center'})});await p.waitForTimeout(200);await p.screenshot({path:path.join(process.argv[2],`${w}${to.slice(2,3)}.png`)})}
  if(w===390&&to.includes('/u/')){
   const q=await p.evaluate(()=>{const qs=[...document.querySelectorAll('.main .quote')];const own=qs.map(q=>q.getAttributeNames().filter(a=>a!=='class'&&a!=='data-q'));qs[0].click();return{own:own.flat(),flash:(document.querySelector('.m.flash')||{dataset:{}}).dataset.id}});
   ok('a quote id stays data',!q.own.length,q.own);ok('tapping a quote jumps to its message',q.flash==='umbrella',q)}
  await c.close()}
 await b.close();process.exit(fail?1:0)})();
