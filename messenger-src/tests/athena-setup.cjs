// Plan: "I also use this for personal goals", "I chose the wrong one", "I'm not a student" reopen the setup window
// (school, personal use, or both), read from the person's own words in six languages without the AI.
// University was dropped (Paul2, Dec 20): mentioning it changes nothing. Run: node athena-setup.cjs /path/to/unpacked/athena
const fs=require('fs'),path=require('path'),assert=require('assert');const dir=process.argv[2]||'athena';
const src=fs.readFileSync(path.join(dir,'workspace.js'),'utf8');
const a=src.indexOf('const SETUP_RX='),b=src.indexOf('// end of setupIntent');assert(a>0&&b>a,'setupIntent found');
const setupIntent=new Function(src.slice(a,b)+';return setupIntent')();
// [text, edu, personal, 'again']; edu null = nothing to change
const cases=[
 ["oh actually I'm using this also for personal use",undefined,true],
 ["I chose the wrong one",undefined,undefined,'again'],
 ["can I change my setup?",undefined,undefined,'again'],
 ["I'm actually in university, not high school, I chose this wrong",undefined,undefined,'again'],
 ["Actually I'm still in high school",'school',undefined],
 ["I'm not a student, I just want to learn chess",'none',true],
 ["only personal goals please",'none',true],
 ["no personal stuff, only for school",undefined,false],
 ["I'd like to also use it for hobbies",undefined,true],
 ["can you make it school only, no personal stuff",undefined,false],
 ["Ik wil dit ook voor persoonlijke doelen gebruiken",undefined,true],
 ["ik heb verkeerd gekozen",undefined,undefined,'again'],
 ["Ik ben geen student, ik wil gewoon Spaans leren",'none',true],
 ["je veux aussi l'utiliser pour un usage personnel",undefined,true],
 ["j'ai mal choisi",undefined,undefined,'again'],
 ["je ne suis pas étudiant",'none',true],
 ["ich will es auch persönlich nutzen",undefined,true],
 ["ich habe falsch gewählt",undefined,undefined,'again'],
 ["ich bin kein Student",'none',true],
 ["voglio usarlo anche per uso personale",undefined,true],
 ["ho scelto male",undefined,undefined,'again'],
 ["non sono uno studente",'none',true],
 ["vreau să-l folosesc și pentru uz personal",undefined,true],
 ["am ales greșit",undefined,undefined,'again'],
 ["nu sunt student",'none',true],
 // Nothing to change: plans, tests, exams, university (no longer a choice), a personal best...
 ["Oh, I'm actually in university, not high school",null],["I'm a university student and I have 3 exams in January",null],["I study at uni",null],
 ["I'm in law school",null],["I picked school but I'm actually at university",null],["I'm in university now, not in high school anymore",null],
 ["Ik zit eigenlijk aan de unief, niet in het middelbaar",null],["ik studeer aan de universiteit",null],["En fait je suis à l'université, pas au lycée",null],
 ["je suis étudiante à la fac",null],["Eigentlich bin ich an der Uni, nicht in der Schule",null],["ich studiere an der Universität",null],
 ["In realtà sono all'università, non al liceo",null],["sono una studentessa universitaria",null],["De fapt sunt la facultate, nu la liceu",null],["sunt student la universitate",null],
 ["I'm at uni until 5 on Monday",null],["I have a university exam next week",null],["I want to master Spanish by June",null],["I'm at school until 4",null],
 ["I want to beat my personal best in the 5k",null],["I have a history test on Friday",null],["ik zit op school tot 4 uur",null],["ik heb een toets wiskunde vrijdag",null],
 ["j'ai un contrôle de maths vendredi",null],["ich habe am Freitag eine Mathearbeit",null],["ho una verifica di storia venerdì",null],["am un test la mate vineri",null],
 ["my personal trainer says more cardio",null],["I also want to work on my personal statement for university",null]
];
let bad=0;
for(const [t,edu,personal,again] of cases){const r=setupIntent(t);
 const ok=edu===null?r===null||!r.edu&&r.personal===undefined&&!r.again:r&&r.edu===edu&&r.personal===personal&&(again?r.again:true);
 if(!ok){bad++;console.log('FAIL',JSON.stringify(t),'->',JSON.stringify(r),'want',edu,personal,again||'')}}
assert.strictEqual(bad,0,bad+' setup sentences read wrong');
console.log('athena-setup: '+cases.length+' sentences ok');
