// The privacy policy and rules have the same parts in all six languages, and the app translates exactly the
// sentences the server sends. Run: node messenger-src/tests/legal-texts.cjs
const fs=require('fs'),path=require('path'),assert=require('assert'),{execFileSync}=require('child_process');
const root=path.join(__dirname,'../..'),src=fs.readFileSync(path.join(__dirname,'../src/legal.js'),'utf8');
const {LEGAL,NOTES,noticeText}=new Function('LANG',src+';return{LEGAL,NOTES,noticeText}')('de');
const langs=['en','nl','fr','de','ro','it'];
for(const l of langs){const L=LEGAL[l];
 assert.equal(L.p.length,LEGAL.en.p.length,l+' policy');assert.equal(L.more.length,LEGAL.en.more.length,l+' rules');
 for(const k of ['p','more'])L[k].forEach(([h,b],i)=>{const e=LEGAL.en[k][i][1];assert(h.trim());
  assert.equal(Array.isArray(b),Array.isArray(e),l+' '+h);if(Array.isArray(b))assert.equal(b.length,e.length,l+' '+h);
  assert.equal(String(b).split('{mail}').length,String(e).split('{mail}').length,l+' contact in '+h)});
 assert.equal(NOTES[l].length,NOTES.en.length)}
const file=f=>execFileSync('tar',['xzOf',path.join(root,'p2server.tgz'),f],{encoding:'utf8',maxBuffer:1e8});
const names=execFileSync('tar',['tzf',path.join(root,'p2server.tgz')],{encoding:'utf8'}).split('\n'),find=n=>file(names.find(x=>x.endsWith(n)));
const utils=find('pb_hooks/p2_utils.js'),social=find('pb_hooks/p2_social.pb.js');
assert(utils.includes('"'+NOTES.en[2]+'"')&&utils.includes('"'+NOTES.en[3]+'"')&&social.includes('"'+NOTES.en[5]+'"'),'server sentences');
assert.equal(noticeText(NOTES.en[2]),NOTES.de[2]);assert.equal(noticeText(NOTES.en[5]+'spam'),NOTES.de[5]+'spam');assert.equal(noticeText('Hello'),'Hello');
console.log('ok');
