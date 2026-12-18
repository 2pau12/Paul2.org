// Run with node --test messenger-src/tests/assistant-files.cjs
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const box={crypto,TextEncoder,TextDecoder,atob,btoa};
vm.runInNewContext(fs.readFileSync(__dirname+'/../src/assistant-files.js','utf8')+'\nthis.ThFiles=ThFiles',box);
const F=box.ThFiles;const plain=x=>JSON.parse(JSON.stringify(x));
const page=(n,body)=>'[Page '+n+']\n'+body;
const bio=[page(1,'Cells are the basic unit of life.'),page(2,'Mitochondria produce ATP through cellular respiration. The mitochondria is the powerhouse of the cell.'),
 page(3,'Photosynthesis happens in chloroplasts and turns light into chemical energy.'),...Array.from({length:60},(_,i)=>page(i+4,('Filler paragraph about plants number '+i+'. ').repeat(30)))].join('\n\n');
const vocab='hund - dog\nkatze - cat\nhaus - house\nbaum - tree';
function chat(){
 let at=1;const rows=[];
 const add=(...r)=>r.forEach(m=>rows.push({id:'m'+at,at:at++,...m}));
 add({r:'u',t:'hello',c:'c1'},{r:'a',t:'hi',c:'c1'});
 add(...F.records('c1',{name:'biology.pdf',text:bio,pages:63}));
 add(...F.records('c1',{name:'german vocab.txt',text:vocab}));
 add({r:'u',t:'other chat question',c:'c2'});
 return rows
}
test('files are split into parts and joined again, per conversation',()=>{
 const rows=chat(),docs=F.collect(rows,'c1');
 assert.equal(docs.length,2);
 assert.equal(docs[0].text,bio);assert.equal(docs[1].text,vocab);
 assert.ok(rows.filter(r=>r.doc&&r.doc.name==='biology.pdf').length>1,'long file uses several parts');
 assert.ok(rows.every(r=>!r.x||r.x.length<=F.PART));
 assert.equal(F.collect(rows,'c2').length,0);
 assert.equal(F.collect(rows,'main').length,0)
});
test('conversation list: newest first, titled by first question, old records are main',()=>{
 const rows=[{id:'o',at:0,r:'u',t:'old question'},...chat()];
 const list=F.list(rows);
 assert.deepEqual(plain(list.map(x=>x.c)),['c2','c1','main']);
 assert.equal(list[1].title,'hello');assert.equal(list[2].title,'old question')
});
test('a specific question gets the matching page, from a file sent long ago',()=>{
 const docs=F.collect(chat(),'c1'),r=F.pick(docs,'What do mitochondria produce?',22000);
 assert.ok(r.ref);
 const text=r.files.map(f=>f.parts.join('\n')).join('\n');
 assert.match(text,/Mitochondria produce ATP/);assert.match(text,/\[Page 2\]/);
 assert.deepEqual(plain(r.fileNames),['biology.pdf','german vocab.txt'])
});
test('whole-file questions cover every file, beginning to end',()=>{
 const docs=F.collect(chat(),'c1'),r=F.pick(docs,'Summarize my files',22000);
 assert.equal(r.files.length,2);
 const b=r.files[0].parts.join('\n');
 assert.match(b,/Page 1\]/);assert.match(b,/Page (5\d|6\d)\]/);
 assert.match(r.files[1].parts.join(''),/katze - cat/);
 assert.ok(r.files.reduce((n,f)=>n+f.parts.join('').length,0)<=22000)
});
test('unrelated questions do not send files; follow-ups do',()=>{
 const docs=F.collect(chat(),'c1');
 assert.equal(F.pick(docs,'What is the weather in Paris?',22000).files.length,0);
 assert.equal(F.pick(docs,'and the second one?',22000,true).ref,true);
 assert.equal(F.pick(docs,'What does katze mean',3500).files[0].name,'german vocab.txt')
});
test('a file named in the question is the one that is read',()=>{
 const r=F.pick(F.collect(chat(),'c1'),'make flashcards from german vocab',22000);
 assert.deepEqual(plain(r.files.map(f=>f.name)),['german vocab.txt'])
});
test('a follow-up only counts when it points back',()=>{
 const docs=F.collect(chat(),'c1');
 assert.equal(F.pick(docs,'Who painted the Mona Lisa?',22000,true).ref,false);
 assert.equal(F.pick(docs,'explain that more simply',22000,true).ref,true)
});
