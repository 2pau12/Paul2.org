/* Exercise the exact feed card markup without depending on external media playback. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const hub=fs.readFileSync(path.join(__dirname,'../src/hub.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'../src/style.css'),'utf8');
const a=hub.indexOf('  const extraWords=({'),b=hub.indexOf('  let appending=false;',a),c=hub.indexOf('   const url=',hub.indexOf('  function story(x){')),d=hub.indexOf('   const find=',c);
assert(a>=0&&b>a&&c>=0&&d>c);
const render=new Function('x','locale',`const LANG=locale,el={},esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),I=n=>n,w=n=>String(n),relative=()=>'',date=()=>'',area={},regions={of:()=>''},topic=v=>v,archiveWords=[];${hub.slice(a,b)}${hub.slice(c,d)}return el.innerHTML;`);
const x={source:'Al Jazeera',title:'5.7 magnitude earthquake hits eastern Turkiye',topic:'World',id:'a'.repeat(20),url:'https://www.aljazeera.com/video/example',stamp:1797741600,detail:'Surveillance footage from a restaurant.',mediaAvailable:true,videoAtSource:true};
for(const lang of ['en','de','nl','fr','it','ro']){
 const html=render({...x,embedVideoId:'9VP9LVPAw5s'},lang);
 assert(html.includes('https://i.ytimg.com/vi/9VP9LVPAw5s/hqdefault.jpg'));
 assert(html.includes('href="https://www.youtube.com/watch?v=9VP9LVPAw5s"'));
 assert(html.includes('class="newsPlayHere"')&&html.includes('aria-expanded="false"'));
 assert(html.includes('<button type="button" class="newsVideoPoster"')&&!html.includes('newsVideoWatch'));
 assert(!html.includes('<iframe')&&!html.includes('autoplay=1'));assert(!html.includes('undefined'));
 assert(!render({...x,embedVideoId:'https://example.com/evil'},lang).includes('<iframe'));
 // Paul2 (2026-12-20): no "visuals at the source" box; the picture or video sits in the post.
 const sourceOnly=render(x,lang);assert(!sourceOnly.includes('newsMediaSource')&&!sourceOnly.includes('<img')&&!sourceOnly.includes('<video'));
 const photo=render({...x,image:'https://example.com/approved.jpg'},lang);assert(photo.includes('<img class="newsPhoto"')&&photo.includes('width="16" height="9"')&&!photo.includes('newsMediaSource'));
 // Paul2 (2026-12-20): an AI summary says it was shortened by AI and may contain mistakes.
 // The Source link at the top stays the only link to the publisher (no extra "read at the source" link).
 const summary=render({...x,detailKind:'summary'},lang),note=summary.slice(summary.indexOf('<small class="newsAiNote">'),summary.indexOf('</small>',summary.indexOf('<small class="newsAiNote">')));
 assert(note.length>30&&!note.includes('<a')&&/Thaleon/.test(note));
 assert.equal(summary.split('href="https://www.aljazeera.com/video/example"').length-1,1);
 assert(sourceOnly.includes('<small class="newsAiNote" hidden>'));
 const direct=render({...x,video:'https://example.com/approved.mp4'},lang);assert(direct.includes('<video playsinline controls')&&!direct.includes('newsMediaSource'));
}
assert(/\.newsVideoEmbed\{[^}]*aspect-ratio:16\/9;min-height:200px/.test(css));
assert(/\.newsVideoEmbed>iframe\{[^}]*width:100%;height:100%/.test(css));
// Exercise opening and closing the player without external requests.
const start=hub.indexOf('   if(embed){'),end=hub.indexOf('   let displayed=',start);
const behavior=new Function('embed','x','extraWords','find','stableChange','document',hub.slice(start,end));
let attrs={},preview={},poster={querySelector:()=>preview},box={children:[poster],replaceChildren(...nodes){this.children=nodes}},play={getAttribute:k=>attrs[k],setAttribute:(k,v)=>attrs[k]=v};
behavior('9VP9LVPAw5s',x,['','','','Video from','Play here','Close player'],s=>({'.newsVideoEmbed':box,'.newsVideoPoster':poster,'.newsPlayHere':play})[s],f=>f(),{createElement:tag=>({tag})});
assert.equal(box.children[0],poster);
play.onclick();const frame=box.children[0];assert(frame.src==='https://www.youtube-nocookie.com/embed/9VP9LVPAw5s?playsinline=1&autoplay=1&rel=0'&&frame.allowFullscreen&&frame.referrerPolicy==='strict-origin-when-cross-origin');
assert.equal(attrs['aria-expanded'],'true');
play.onclick();assert.equal(box.children[0],poster);assert.equal(attrs['aria-expanded'],'false');preview.onerror();assert(preview.hidden);
// Paul2 (2026-12-20): videos play inside the post; tapping the picture opens the player, not YouTube.
poster.onclick();assert.equal(box.children[0].src,'https://www.youtube-nocookie.com/embed/9VP9LVPAw5s?playsinline=1&autoplay=1&rel=0');assert.equal(attrs['aria-expanded'],'true');
console.log('Six locale preview cards, direct link, opt-in player, close/retry, direct media and unsafe ID rejection passed');
