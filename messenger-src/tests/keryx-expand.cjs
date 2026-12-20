/* Exercise the actual inline expansion handler. No AI or network is present. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../src/hub.js'),'utf8');
const start=source.indexOf('   function paintText(){'),end=source.indexOf('\n   paintText();',start);
assert(start>=0&&end>start);
class Node{
 constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.textContent=''}
 replaceChildren(...nodes){this.children=nodes}
 append(...nodes){this.children.push(...nodes)}
 setAttribute(key,v){this.attrs[key]=v}
 focus(){}
}
const run=new Function('x','locale',`
 const title=new Node('h2'),description=new Node('p'),previous=null;
 let displayed=x,displayLang=x.language,expanded=false;
 const url=x.url,archiveWords=['','','','Indexed headline'],extraWords=['Read source'];
 const find=s=>s==='.newsExpand'?description.children.find(n=>n.className==='newsExpand'):null;
 const w=n=>n===28?'Show more':'Show less',stableChange=f=>f();
 const document={createTextNode:s=>s,createElement:t=>new Node(t)};
 ${source.slice(start,end)}
 paintText();
 return {description,translate:(data,lang)=>{displayed=data;displayLang=lang;paintText()}};
 `.replace('const title=new Node','const Node=globalThis.TestNewsNode;const title=new Node'));
globalThis.TestNewsNode=Node;
const original='This is an example of a long original publisher excerpt that continues for more than sixteen words, so readers can open the rest without requesting a new summary. It has another sentence.';
const story={title:'Example',detail:original+'…',sourceTruncated:true,language:'en',url:'https://example.com/story',brief:'A different AI summary.'};
const a=run(story,'en'),p=a.description;
const button=()=>p.children.find(n=>n.className==='newsExpand'),link=()=>p.children.find(n=>n.className==='newsContinue');
assert(button().textContent.startsWith('…'));assert(original.startsWith(p.children[0]));assert(!p.children[0].includes('AI summary'));
button().onclick();assert.equal(p.children[0],original);assert.equal(link(),undefined);assert.equal(button().attrs['aria-expanded'],'true');
const translated='Dit is een vertaalde tekst die dezelfde informatie bevat. '.repeat(5).trim();
a.translate({...story,detail:translated+'…'},'nl');assert.equal(p.children[0],translated);assert.equal(p.lang,'nl');
button().onclick();assert(translated.startsWith(p.children[0]));assert.equal(button().attrs['aria-expanded'],'false');
a.translate(story,'en');assert(original.startsWith(p.children[0]));
const short=run({...story,detail:'Only a partial sentence…'},'en').description;
assert(!short.children.some(n=>n.className==='newsExpand'));assert(!short.children.some(n=>n.className==='newsContinue'));assert(short.children.includes('…'));
const minimal=run({...story,detail:'This is a short excerpt of exactly twenty two words which should not offer a misleading expansion button for just a few more.'},'en').description;
assert(!minimal.children.some(n=>n.className==='newsExpand'));
const long='The complete publisher excerpt can be shown without an additional request. '.repeat(8).trim();
const full=run({...story,sourceTruncated:false,detail:long,hasMore:false},'en').description;
full.children.find(n=>n.className==='newsExpand').onclick();assert.equal(full.children[0],long);assert(!full.children.some(n=>n.className==='newsContinue'));
const report='This original report contains enough words for a useful preview and a longer continuation that was prepared before opening the article. Its second sentence can be revealed without sending a question to the model. A third sentence explains who is involved and why the story matters, and a fourth says what is expected to happen next, so Show more reveals a real amount of extra information.';
const r=run({...story,sourceTruncated:false,hasMore:false,detailKind:'summary',detail:report},'en').description;
r.children.find(n=>n.className==='newsExpand').onclick();assert.equal(r.children[0],report);
assert(!/api\/p2\/ai|req\(|moreCache/.test(source.slice(start,end)));
console.log('Ellipsis opens exact excerpt, translated text remains exact, collapse and absence of duplicate source link passed without AI');
