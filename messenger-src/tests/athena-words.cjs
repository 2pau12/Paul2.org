// Plan: what Athena understands from plain sentences, without the AI. Run: node athena-words.cjs /path/to/unpacked/athena
// 1. How grades count ("Actually, my grades are 70% exams and 30% tests"), in six languages.
// 2. Flashcards and quizzes only when the student asks for them, and a "no" right before the word hides them again.
const fs=require('fs'),path=require('path'),assert=require('assert');const dir=process.argv[2]||'athena';
const learn=fs.readFileSync(path.join(dir,'learn.js'),'utf8'),views=fs.readFileSync(path.join(dir,'views.js'),'utf8');
const a=learn.indexOf('function gradeCommand(text){'),b=learn.indexOf('function fromChat(res){');assert(a>0&&b>a,'gradeCommand found');
const ATH={norm:s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')};
const R=()=>({subjects:[{name:'Latin'},{name:'Maths'},{name:'French'}]});
const T=(s,o)=>s;const fromChat=res=>[JSON.stringify(res.report.subjects[0])];
const gc=new Function('ATH','R','T','fromChat',learn.slice(a,b)+';return gradeCommand')(ATH,R,T,fromChat);
const cases=[
 ['Actually, my grades are 70% exams and 30% tests.','{"name":"*","ex":70,"dw":30}'],
 ['My grades are 70% exams and 30% tests','{"name":"*","ex":70,"dw":30}'],
 ['Latin is 70% exams and 30% tests','{"name":"Latin","ex":70,"dw":30}'],
 ['For maths, exams count 70% and tests 30%','{"name":"Maths","ex":70,"dw":30}'],
 ['Exams count for 70%, tests 30%','{"name":"*","ex":70,"dw":30}'],
 ['70/30 exams/tests for all subjects','{"name":"*","ex":70,"dw":30}'],
 ['Mijn punten zijn 70% examens en 30% toetsen','{"name":"*","ex":70,"dw":30}'],
 ['Maths: 60% exams, 40% daily work','{"name":"Maths","ex":60,"dw":40}'],
 ['French is 70 percent exams and 30 percent tests','{"name":"French","ex":70,"dw":30}'],
 ['Exams are 70%','{"name":"*","ex":70,"dw":30}'],
 ['Meine Noten sind 60% Prüfungen und 40% Tests','{"name":"*","ex":60,"dw":40}'],
 ['Les notes comptent 70 % examens et 30 % contrôles','{"name":"*","ex":70,"dw":30}'],
 ['I voti sono 70% esami e 30% verifiche','{"name":"*","ex":70,"dw":30}'],
 ['Notele mele sunt 70% examene si 30% teste','{"name":"*","ex":70,"dw":30}'],
 ['Latin should reset each trimester','{"name":"Latin","carry":false}'],
 ['My grades are 70% exams and 40% tests','Tests + Exams = 100%'],
 ['I got 14/20 on my French test',null],
 ['Chemistry is 70% exams and 30% tests',null],
 ['Can you plan 30% more time for tests?',null],
];
for(const [q,want] of cases)assert.strictEqual(gc(q),want,q);

const u0=views.indexOf('function unlock(text){'),u1=views.indexOf('\n}\n',u0)+2;assert(u0>0,'unlock found');
let st={};const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const unlock=new Function('S','norm',views.slice(u0,u1)+';return unlock')(()=>st,norm);
const asks=[["I'm not sure, can you make flashcards for this?",{cards:true}],["Make flashcards for chapter 3",{cards:true}],["No flashcards please",{cards:false}],["I don't want flashcards",{cards:false}],["What are flashcards?",{}],["Can you quiz me on Latin?",{quiz:true}],["Hide the quiz",{quiz:false}],["Maak flitskaarten voor Frans",{cards:true}],["Ik wil geen flitskaarten",{cards:false}],["Mach mir Karteikarten",{cards:true}],["Fais-moi des fiches de révision",{cards:true}],["Je ne veux pas de fiches",{cards:false}],["Plan my week, I can't study on Sunday",{}]];
for(const [t,want] of asks){st={};unlock(t);assert.deepStrictEqual(st.extras||{},want,t)}
console.log('athena words: '+cases.length+' grade sentences and '+asks.length+' flashcard/quiz requests understood');
