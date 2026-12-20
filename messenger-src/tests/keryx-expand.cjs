/* Exercise the actual News post text handler. No AI or network is present.
   Paul2 (Dec 21): a post never stops in the middle of a sentence with "…", and shows the whole summary at once. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../src/hub.js'),'utf8');
const start=source.indexOf('   function paintText(){'),end=source.indexOf('\n   paintText();',start);
const hStart=source.indexOf(' const NEWS_ABBR'),hEnd=source.indexOf(' // News text end');
assert(start>=0&&end>start&&hStart>=0&&hEnd>hStart);
class Node{
 constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.textContent=''}
 replaceChildren(...nodes){this.children=nodes}
 append(...nodes){this.children.push(...nodes)}
 setAttribute(key,v){this.attrs[key]=v}
 focus(){}
}
const run=new Function('x','locale',`
 const Node=globalThis.TestNewsNode;
 ${source.slice(hStart,hEnd)}
 const title=new Node('h2'),description=new Node('p'),previous=null;
 let displayed=x,displayLang=x.language,expanded=false;
 const url=x.url,archiveWords=['','','','Indexed headline'],extraWords=['Read source'];
 const find=s=>s==='.newsExpand'?description.children.find(n=>n.className==='newsExpand'):null;
 const w=n=>n===28?'Show more':'Show less',stableChange=f=>f();
 const document={createTextNode:s=>s,createElement:t=>new Node(t)};
 ${source.slice(start,end)}
 paintText();
 return {description,translate:(data,lang)=>{displayed=data;displayLang=lang;paintText()}};
 `);
globalThis.TestNewsNode=Node;
const text=p=>p.children.filter(n=>typeof n==='string').join('').trim();
const button=p=>p.children.find(n=>n.className==='newsExpand');

// A publisher excerpt that was cut off ends at its last full sentence, without "…" and without a Show more.
const cutOff='The city council approved the harbour plan on Monday. Thousands of homes lost electricity in the storm. Emergency crews spent the morning clearing fallen trees from…';
const story={title:'Example',detail:cutOff,sourceTruncated:true,language:'en',url:'https://example.com/story',brief:'A different AI summary.'};
const a=run(story,'en'),p=a.description;
assert.equal(text(p),'The city council approved the harbour plan on Monday. Thousands of homes lost electricity in the storm.');
assert(!text(p).includes('…')&&!button(p)&&!p.hidden);
assert(!text(p).includes('AI summary'));

// The same for a translation, and back.
a.translate({...story,detail:'De gemeenteraad keurde maandag het havenplan goed. Duizenden huizen zaten zonder stroom en de hulpdiensten…'},'nl');
assert.equal(text(p),'De gemeenteraad keurde maandag het havenplan goed.');assert.equal(p.lang,'nl');
a.translate(story,'en');assert(text(p).endsWith('in the storm.'));

// Only half a sentence: no text at all (headline, picture and Source stay).
const half=run({...story,detail:'Only a partial sentence…'},'en').description;
assert.equal(text(half),'');assert.equal(half.hidden,true);assert(!button(half));

// A complete short text is shown as it is, even without a final full stop.
const subtitle=run({...story,sourceTruncated:true,detail:'Storm leaves thousands without power'},'en').description;
assert.equal(text(subtitle),'Storm leaves thousands without power');

// A Thaleon summary (up to ~150 words) is shown whole at once: no Show more.
const report=('This original report explains what happened, where and who is involved, in plain words for a reader who has not followed the story. ').repeat(6).trim();
const r=run({...story,sourceTruncated:false,hasMore:false,detailKind:'summary',detail:report},'en').description;
assert.equal(text(r),report);assert(!button(r));

// A long publisher text (licensed full text) opens with whole sentences and Show more, then shows everything.
const long='The complete publisher text can be shown without an extra request to anyone. '.repeat(20).trim();
const full=run({...story,sourceTruncated:false,detail:long,hasMore:false},'en').description;
assert(text(full).endsWith('anyone.')&&text(full).length<long.length);
assert.equal(button(full).textContent,'Show more');assert.equal(button(full).attrs['aria-expanded'],'false');
button(full).onclick();assert.equal(text(full),long);assert.equal(button(full).textContent,'Show less');assert.equal(button(full).attrs['aria-expanded'],'true');
button(full).onclick();assert(text(full).length<long.length);

// A text cut at the server's length limit without a mark still ends on a full sentence.
const capped=('Officials gave an update on the repairs to the power network. ').repeat(40).slice(0,2400);
const c=run({...story,sourceTruncated:true,detail:capped},'en').description;
button(c).onclick();assert(text(c).endsWith('network.'));

// Old posts sent in a chat keep their first whole sentences too.
const fn=new Function(source.slice(hStart,hEnd)+';return firstSentences');const firstSentences=fn();
assert.equal(firstSentences('One short sentence here. Another sentence that is also short. And a third one that is much too long for the preview card.',90),'One short sentence here. Another sentence that is also short.');

assert(!/api\/p2\/ai|req\(|moreCache/.test(source.slice(start,end)));
console.log('Whole sentences only, full summaries, translations, long texts with Show more and chat previews passed without AI');
