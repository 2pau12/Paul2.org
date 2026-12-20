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
 assert(html.includes('https://www.youtube-nocookie.com/embed/9VP9LVPAw5s?playsinline=1'));
 assert(html.includes('href="https://www.youtube.com/watch?v=9VP9LVPAw5s"'));
 assert(html.includes('referrerpolicy="strict-origin-when-cross-origin"')&&html.includes('loading="lazy"')&&html.includes('allowfullscreen'));
 assert(!html.includes('autoplay=1'));assert(!html.includes('undefined'));
 assert(!render({...x,embedVideoId:'https://example.com/evil'},lang).includes('<iframe'));
 const sourceOnly=render(x,lang);assert(sourceOnly.includes('class="newsMediaSource" href="'+x.url+'"'));
 assert(render({...x,image:'https://example.com/approved.jpg'},lang).includes('class="newsMediaSource" href="'+x.url+'"'));
 const direct=render({...x,video:'https://example.com/approved.mp4'},lang);assert(direct.includes('<video playsinline controls')&&direct.includes('class="newsMediaSource" hidden'));
}
assert(/\.newsVideoEmbed\{[^}]*aspect-ratio:16\/9;min-height:200px/.test(css));
assert(/\.newsVideoEmbed>iframe\{[^}]*width:100%;height:100%/.test(css));
console.log('Six locale player cards, source fallback, mobile size reservation, direct videos and unsafe embed rejection passed');
