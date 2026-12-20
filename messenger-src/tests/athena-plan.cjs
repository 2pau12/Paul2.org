// Athena planner checks. Run against the unpacked server: node athena-plan.cjs /path/to/unpacked/athena
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const dir=process.argv[2]||'athena';
const ctx={window:{ATHENA_I18N:{en:{}}},lang:'en',crypto:require('crypto').webcrypto,TextEncoder,TextDecoder,AbortController,btoa,atob,setTimeout,clearTimeout,console,notify(){},addEventListener(){},
 Date:class extends Date{constructor(...a){super(...(a.length?a:['2026-12-17T15:40:00']))}static now(){return new Date('2026-12-17T15:40:00').getTime()}}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(dir,'workspace.js'),'utf8')+';this.ATH=ATH',ctx);
const A=ctx.ATH,D=A.D;
function project(){
 const p=A.newProject('Test');
 p.exams=[{id:'bio',title:'Biology',date:'2027-01-12',time:'',hours:null,files:[],topics:['cells','photosynthesis','genetics'].map((n,i)=>({id:'t'+i,name:n,level:i===1?'weak':'ok'}))},
  {id:'his',title:'History',date:'2027-01-15',time:'',hours:null,files:[],topics:['revolution','napoleon'].map((n,i)=>({id:'h'+i,name:n,level:'ok'}))}];
 p.rank=['his','bio'];p.settings.minutes=90;p.settings.start='16:30';p.settings.daysOff=['2026-12-24','2026-12-25'];
 return p
}
let p=project();A.schedule(p);const s=p.plan.sessions;
assert(s.length>10,'plan has sessions');
assert.strictEqual(p.plan.short,0,'everything fits');
// Spread out: a session at least every 7 days until each test, not everything in the first week.
for(const e of p.exams){const days=[...new Set(s.filter(x=>x.exam===e.id).map(x=>x.date))].sort();
 let prev='2026-12-17';for(const d of days.concat(e.date)){assert(D.diff(prev,d)<=7,e.title+': gap before '+d);prev=d}}
// Daily budget, days off, sessions before the test, no crumbs.
const byDay={};for(const x of s){byDay[x.date]=(byDay[x.date]||0)+x.min;assert(x.min>=10,'no tiny sessions: '+x.min);assert(x.date<p.exams.find(e=>e.id===x.exam).date,'before the test')}
for(const [d,m] of Object.entries(byDay))assert(m<=100,'budget on '+d+': '+m);
assert(!byDay['2026-12-24']&&!byDay['2026-12-25'],'days off stay free');
// Final review the day before each test.
for(const e of p.exams)assert(s.some(x=>x.exam===e.id&&x.kind==='final'&&x.date===D.add(e.date,-1)),'final review for '+e.title);
// Weakest subject (bottom of the rank) and weak topics get more time.
const per=id=>s.filter(x=>x.exam===id).reduce((n,x)=>n+x.min,0)/p.exams.find(e=>e.id===id).topics.length;
assert(per('bio')>per('his'),'weaker subject gets more time per topic');
const topicMin=n=>s.filter(x=>x.exam==='bio'&&x.topic===n).reduce((a,x)=>a+x.min,0);
assert(topicMin('photosynthesis')>topicMin('cells'),'weak topic gets more time');
// "Finish early" packs the work into the first part.
const q=project();q.settings.pace='early';A.schedule(q);
const last=id=>q.plan.sessions.filter(x=>x.exam===id&&x.kind==='learn').map(x=>x.date).sort().at(-1);
assert(last('bio')<'2027-01-02','finish early: learning done well before the test, got '+last('bio'));
// Personal use only: the list is ranked by what matters most, so the goal at the top gets the most time (as the setup text says).
{const g=A.newProject('Goals');g.exams=[{id:'es',title:'Spanish',type:'language',date:'2027-02-01',topics:[],files:[]},{id:'gt',title:'Guitar',type:'goal',date:'2027-02-01',topics:[],files:[]}];g.rank=['es','gt'];
 const was=A.S.purpose;A.S.purpose='personal';const w=A.weights(g);assert(w.es>w.gt,'personal: the top goal gets more time '+JSON.stringify(w));
 A.S.purpose='school';const v=A.weights(g);assert(v.es<v.gt,'school: the strongest (top) gets less time');A.S.purpose=was}
// Done sessions survive a rebuild.
s[0].done=true;const id=s[0].id;A.schedule(p);assert(p.plan.sessions.some(x=>x.id===id&&x.done),'done session kept');

// Goals that are not tests: chess with a level test first, a language, workouts on gym days.
{
 const g=project();
 g.exams.push({id:'ch',type:'chess',title:'Chess',goal:'Beat my brother',serious:'serious',date:'2027-02-28',time:'',hours:null,files:[],topics:[],chess:{format:'blitz'}},
  {id:'nl',type:'language',title:'Dutch',goal:'Hold a conversation',serious:'casual',date:'2027-03-31',time:'',hours:20,files:[],topics:['greetings','family','present tense'].map((n,i)=>({id:'d'+i,name:n,level:'ok'}))},
  {id:'fit',type:'fitness',title:'Workout',goal:'10 pull-ups',date:'2027-03-31',time:'',hours:null,files:[],topics:[],fit:{gym:true,days:[0,2,4],from:'18:00',to:'21:00',per:3,min:60},
   program:{sessions:[{name:'A',exercises:[{name:'Squat',sets:3,reps:'8'}]},{name:'B',exercises:[{name:'Pull-up',sets:4,reps:'5'}]}]}});
 A.schedule(g);const ss=g.plan.sessions,of=id=>ss.filter(x=>x.exam===id);
 const chess=of('ch');assert(chess.length>5,'chess sessions');assert.strictEqual(chess[0].tool,'chess:test','the level test comes first');
 assert(chess.filter(x=>x.tool==='chess:tactics').length>chess.filter(x=>x.tool==='chess:endgames').length,'blitz: more tactics than endgames');
 // Flashcards and quizzes only once the student asked for them (Paul2, Dec 20).
 assert(of('nl').some(x=>x.tool==='translate')&&!ss.some(x=>x.tool==='cards'||x.tool==='quiz'||/flashcard/i.test(x.task)),'no flashcards or quizzes before they are asked for');
 A.S.extras={cards:true,quiz:true};A.schedule(g);
 assert(g.plan.sessions.some(x=>x.exam==='nl'&&x.tool==='cards')&&g.plan.sessions.some(x=>/flashcard/i.test(x.task)),'language: flashcards once asked');
 assert(g.plan.sessions.some(x=>x.tool==='quiz'),'quizzes once asked');
 A.S.extras={};A.schedule(g);
 const wk=of('fit');assert(wk.length>=30,'about three workouts a week: '+wk.length);
 for(const x of wk){assert([0,2,4].includes(D.wd(x.date)),'workout on a gym day');assert(x.start>='18:00'&&x.end<='21:00','workout in gym hours')}
 assert.deepStrictEqual(JSON.parse(JSON.stringify(wk.slice(0,2).map(x=>x.topic))),['A','B'],'workouts rotate the program');
 for(const x of ss.filter(x=>x.kind!=='workout'))for(const y of wk)if(x.date===y.date)assert(x.end<=y.start||x.start>=y.end,'study never overlaps a workout '+x.date);
 // Tests first: the casual language goal gets less time per day than a serious one would.
 const f=A.feasible(g,g.exams.find(e=>e.id==='nl'));assert(f&&f.perDay>0&&['ok','tight','no'].includes(f.verdict),'feasibility');
 // Fit a new goal in without moving anything else.
 const before=JSON.stringify(g.plan.sessions.filter(x=>x.exam!=='ch').map(x=>x.id+x.date+x.start));
 g.exams.find(e=>e.id==='ch').chess.rating=1200;A.schedule(g,{only:'ch'});
 assert.strictEqual(JSON.stringify(g.plan.sessions.filter(x=>x.exam!=='ch').map(x=>x.id+x.date+x.start)),before,'only: the rest of the plan stays');
 assert(!g.plan.sessions.some(x=>x.tool==='chess:test'),'no level test once the level is known');
}
// Rest: enough sleep and free time, and lighter days.
{
 const r=project();r.settings.minutes=240;r.settings.end='23:30';r.settings.start='16:30';
 r.settings.rest={on:true,sleep:9,wake:'07:00',free:180,days:{'w4':{sleep:10},'2026-12-29':{free:600},'2026-12-30':{free:300}}};
 r.exams.push({id:'gym',type:'fitness',title:'Workout',goal:'Fitter',date:'2027-01-14',time:'',hours:null,files:[],topics:[],fit:{gym:true,days:[1],from:'19:00',to:'23:00',per:1,min:60}});
 A.schedule(r);const rs=r.plan.sessions,day=d=>rs.filter(x=>x.date===d);
 assert(rs.length>5,'still a plan');
 // Bedtime 22:00 (wake 07:00 minus 9h), so nothing after 21:30; on Fridays 10h sleep, so nothing after 20:30.
 for(const x of rs){assert(x.end<='21:30','nothing after bedtime minus 30 minutes: '+x.date+' '+x.end);if(D.wd(x.date)===4)assert(x.end<='20:30','more sleep on Fridays: '+x.date+' '+x.end)}
 // 16:30 to 22:00 is 5h30; with 3h free time at most 2h30 goes to study and training.
 const dates=[...new Set(rs.map(x=>x.date))];
 for(const d of dates){const m=day(d).reduce((n,x)=>n+x.min,0);assert(m<=150,'free time kept on '+d+': '+m+' minutes planned')}
 assert(day('2026-12-29').length===0,'a whole free evening has nothing planned');
 assert(day('2026-12-30').reduce((n,x)=>n+x.min,0)<=30,'more free time on one day: '+day('2026-12-30').reduce((n,x)=>n+x.min,0));
 // Tuesdays: the workout counts as time taken, so study + workout stays within the room.
 for(const d of dates.filter(d=>D.wd(d)===1)){const w=day(d).filter(x=>x.kind==='workout').reduce((n,x)=>n+x.min,0);if(w)assert(day(d).reduce((n,x)=>n+x.min,0)<=150,'workout day keeps free time '+d)}
 assert.strictEqual(A.room(r,'2026-12-21'),150);assert.strictEqual(A.room(r,'2026-12-29'),0);
 r.settings.rest.on=false;assert.strictEqual(A.restOf(r.settings,'2026-12-21'),null,'rest rules off');
}
// The Paul2 calendar: lessons, appointments and homework shape the plan (only once the student connects it).
(async()=>{
 const store=new Map();
 ctx.fetch=async(url,o)=>{const b=JSON.parse(o.body);let r={revision:1};
  if(url.endsWith('/state')&&!b.payload)r={revision:0,key:'test-key',payload:''};
  if(url.endsWith('/file')){if(b.op==='put')store.set(b.id,b.payload);if(b.op==='get')r={payload:store.get(b.id)};if(b.op==='del')store.delete(b.id)}
  return {ok:true,status:200,json:async()=>r}};
 vm.runInContext('token="t"',ctx);
 await A.load();assert(!A.Cal.on,'calendar is off until the student connects it');
 const lessons=['2026-12-18','2026-12-21','2026-12-22'].flatMap(d=>[['08:25','10:05'],['10:20','12:00'],['12:55','16:50']].map(([a,b],i)=>({id:d+i,title:'Lesson '+i,start:d+'T'+a,end:d+'T'+b,kind:'lesson',src:'smartschool'})));
 await A.Cal.set([...lessons,
  {id:'fb',title:'Football',start:'2026-12-21T17:00',end:'2026-12-21T18:30',kind:'event',src:'paul2'},
  {id:'hw',title:'French exercises p. 34',start:'2026-12-22',end:'2026-12-23',allDay:true,kind:'homework',src:'smartschool'},
  {id:'ts',title:'Toets wiskunde: hoofdstuk 3',start:'2027-01-08T10:20',end:'2027-01-08T11:10',kind:'event',src:'paul2'},
  {id:'ath',title:'Biology · cells',start:'2026-12-18T17:00',end:'2026-12-18T17:45',kind:'athena',src:'paul2'},
  {id:'td',title:'Buy a calculator',start:'',end:'',kind:'todo',src:'paul2'},
  {id:'bad',title:'Broken',start:'tomorrow',kind:'lesson'}]);
 const C=A.Cal,J=x=>JSON.parse(JSON.stringify(x));// values from the vm realm
 assert.strictEqual(C.list.length,lessons.length+4,'Athena\'s own sessions and broken items are left out');
 assert.strictEqual(C.list.find(e=>e.id==='ts').kind,'test','a test in the student\'s own calendar is seen as a test');
 assert.deepStrictEqual(J(C.tests('2026-12-17','2027-02-01').map(e=>e.id)),['ts']);
 assert.deepStrictEqual(J(C.busy('2026-12-21')),[[505,605],[620,720],[775,1010],[1020,1110]],'lessons and football are busy time');
 assert.strictEqual(C.busy('2026-12-22').length,3,'homework is a deadline, not busy time');
 assert.deepStrictEqual(J(C.dueSoon('2026-12-21').map(e=>e.id)),['hw'],'homework due the next day');
 assert(C.todos('2027-01-01').some(e=>e.id==='td'),'undated to-dos are listed');
 const c=project();A.schedule(c);
 for(const x of c.plan.sessions){const a=D.min(x.start),b=D.min(x.end);for(const [s0,s1] of C.busy(x.date))assert(!(a<s1&&b>s0),'session '+x.date+' '+x.start+' clashes with the calendar')}
 const on=d=>c.plan.sessions.filter(x=>x.date===d);
 assert(on('2026-12-18').every(x=>x.start>='16:55'),'after school on Friday');
 assert(on('2026-12-21').reduce((n,x)=>n+x.min,0)<=60+10,'Monday leaves 30 minutes for homework due Tuesday');
 assert(on('2026-12-21').every(x=>x.end<='17:00'||x.start>='18:35'),'around football');
 // Stored encrypted, read back after a reload, gone after disconnecting.
 assert(store.has('p2calendar-v1')&&!store.get('p2calendar-v1').includes('Football'),'calendar stored encrypted');
 A.Files.cache.clear();await C.load();assert.strictEqual(C.list.length,lessons.length+4,'calendar loads again');
 // Plans told to Thaleon are busy time. The night after is checked against the first lesson: up an hour before school.
 const t=project();t.settings.plans=[{id:'pa',date:'2026-12-21',from:'19:00',to:'01:00',what:'Party'}];A.schedule(t);
 assert(t.plan.sessions.filter(x=>x.date==='2026-12-21').every(x=>x.end<='19:00'),'nothing planned during the party');
 assert.deepStrictEqual(J(A.plansOn(t,'2026-12-22')),[[0,60]],'a party past midnight also takes the next morning');
 const night=J(A.nightAfter(t,t.settings.plans[0]));
 assert.deepStrictEqual([night.school,night.wake,night.bed,night.sleep],['08:25','07:25','01:30',355],'up at 07:25, in bed at 01:30: 5h55 of sleep');
 assert.strictEqual(A.schoolOn(t,'2026-12-19'),'','no school on Saturday');
 // A session started or moved by hand keeps its place; sessions dropped with "do less that day" are not planned again.
 const u=project();A.schedule(u);const today=D.today(),pin=u.plan.sessions.find(x=>x.date>today&&x.kind==='learn');
 Object.assign(pin,{date:today,start:'06:00',end:D.hm(360+pin.min),pin:true});A.schedule(u);
 assert(u.plan.sessions.some(x=>x.id===pin.id&&x.date===today&&x.start==='06:00'),'the pinned session stays where it was put');
 assert(!u.plan.sessions.some(x=>x.unit===pin.unit&&x.id!==pin.id&&!x.done&&x.min>=pin.min&&D.min(x.start)<0),'its time is not planned twice');
 const drop=u.plan.sessions.find(x=>!x.pin&&x.kind==='review'),total=id=>u.plan.sessions.filter(x=>x.unit===id).reduce((n,x)=>n+x.min,0);
 u.plan.dropped={[drop.unit]:total(drop.unit)};A.schedule(u);
 assert.strictEqual(total(drop.unit),0,'dropped sessions stay dropped after a rebuild');
 await C.off();assert(!C.on&&!store.has('p2calendar-v1')&&!C.busy('2026-12-21').length,'disconnect forgets the calendar');
 const v=project();assert.strictEqual(A.schoolOn(v,'2026-12-21'),'08:30','without a calendar school starts at 08:30 on weekdays');
 v.settings.school='08:00';assert.strictEqual(A.schoolOn(v,'2026-12-21'),'08:00');assert.strictEqual(A.schoolOn(v,'2026-12-20'),'','not on Sunday');
 // Smart review (FSRS): longer gaps for easier answers, never past the day before the test; old box cards keep what they learned.
 const card={f:'la maison',b:'het huis'},iv=A.intervals(card);
 assert.strictEqual(iv[0],0,'again comes back in this session');assert(iv[1]>=1&&iv[1]<iv[2]&&iv[2]<iv[3],'hard < good < easy: '+iv);
 assert(A.intervals(card,'2026-12-20').slice(1).every(n=>n<=2),'capped at the day before the test');
 A.review(card,2);assert(card.s>2&&card.s<3&&card.due===D.add(D.today(),iv[2])&&card.seen===1,'good on a new card: stability about 2.3 days');
 const known={s:30,df:4,last:'2026-11-27',due:'2026-12-17'},kiv=A.intervals(known);assert(kiv[2]>30,'a remembered card waits longer: '+kiv[2]);
 const lapse={s:30,df:4,last:'2026-11-27'};A.review(lapse,0);assert(lapse.s<30&&lapse.lapses===1&&lapse.due===D.today(),'a forgotten card comes back now with less stability');
 const old={box:3,due:'2026-12-17'};assert.strictEqual(A.memory(old).s,4,'box 3 = 4 days');A.review(old,2);assert(!('box' in old)&&old.s>4,'migrated from the box system');
 const st=A.deckStats([{f:1},card,known]);assert.deepStrictEqual([st.new,st.learning,st.known],[1,1,1]);assert(st.recall>.8&&st.recall<=1);
 assert.deepStrictEqual([...A.forecast([{f:1},{due:'2026-12-19'},{due:'2027-02-01'}])],[1,0,1,0,0,0,0]);
 // Language subjects are recognised in every app language, history of a country is not a language.
 assert.deepStrictEqual(['French test','Frans','Latijn hoofdstuk 3','Englisch','History of France','Greek mythology','Biology'].map(A.langOf),['French','French','Latin','English','','','']);
 // Report card: tests and exams mixed by the subject's rule, the real report percentage wins once its period is over, hours weigh the overall.
 const r=A.blankReport();assert.deepStrictEqual([...r.periods.map(x=>x.from+'/'+x.to)],['2026-09-01/2026-12-31','2027-01-01/2027-03-31','2027-04-01/2027-06-30']);
 r.subjects=[{id:'fr',name:'French',dw:40,ex:60,exams:['p1','p3'],hours:2},{id:'ma',name:'Maths',dw:50,ex:50,exams:['p1'],hours:4}];
 r.grades=[{sub:'fr',date:'2026-10-01',score:12,max:20,kind:'dw'},{sub:'fr',date:'2026-11-01',score:15,max:20,kind:'dw'},{sub:'fr',date:'2026-12-15',score:30,max:50,kind:'exam'},{sub:'ma',date:'2026-10-10',score:18,max:20,kind:'dw'}];
 const fr=A.periodScore(r,r.subjects[0],'p1');assert(Math.abs(fr.dw-.675)<1e-9&&Math.abs(fr.ex-.6)<1e-9&&Math.abs(fr.total-.63)<1e-9,'40% tests + 60% exams');
 assert(Math.abs(A.overall(r)-(.63*2+.9*4)/6)<1e-9,'overall weighs subjects by hours');
 r.official['fr:p1']=.7;assert.strictEqual(A.periodScore(r,r.subjects[0],'p1').total,.7,'the real report card wins');
 assert(Math.abs(A.periodScore(r,r.subjects[0],'p1','2026-12-10').total-.675)<1e-9,'but only from the end of its period on the line chart (before that: the grades so far)');
 assert.strictEqual(A.periodOf(r,'2027-02-10'),'p2');assert.strictEqual(A.subjectFor(r,'Frans toets hoofdstuk 4')?.id,'fr','a Dutch test title finds the French subject');
 // School reports the student added: the school's own percentages from that date on, its total for the overall.
 delete r.official['fr:p1'];
 r.cards=[{id:'k1',name:'Autumn report',date:'2026-10-30',overall:null,subjects:[{sid:'fr',name:'French',pct:.6,dw:.6,ex:null,comment:'',parts:[]}]},
  {id:'k2',name:'Christmas report',date:'2026-12-18',overall:.74,subjects:[{sid:'fr',name:'French',pct:.66,dw:.7,ex:.62,comment:'Good work',parts:[]},{sid:'ma',name:'Maths',pct:.8,dw:null,ex:null,comment:'',parts:[]}]}];
 assert.strictEqual(A.periodScore(r,r.subjects[0],'p1','2026-10-30').total,.6,'the autumn report counts from its date');
 assert.strictEqual(A.periodScore(r,r.subjects[0],'p1','2026-11-05').total,.675,'a later test counts after the autumn report');
 const fk=A.periodScore(r,r.subjects[0],'p1');assert(fk.total===.66&&fk.dw===.7&&fk.ex===.62&&fk.card,'the latest report of the period wins');
 assert(Math.abs(A.periodScore(r,r.subjects[0],'p1','2026-10-01').total-.6)<1e-9,'before any report: the grades');
 assert.strictEqual(A.periodOverall(r,'p1'),.74,'the report total is the period total');assert.strictEqual(A.overall(r),.74,'and the overall');
 r.grades.push({sub:'ma',date:'2026-12-19',score:10,max:20,kind:'dw'});assert(A.periodOverall(r,'p1','2026-12-20')!==.74,'a grade after the report counts again');r.grades.pop();r.cards=[];
 // Dictated topic names: "Passey Compose" is the passé composé, English grammar words stay English.
 assert.deepStrictEqual(['Passey Compose','passe compose','the passey compose tense','Imperative','Composer','Plus que parfait','Akusativ'].map(A.fixTopic),['Passé composé','Passé composé','the passé composé tense','Imperative','Composer','Plus-que-parfait','Akkusativ']);
 const tp={exams:[{id:'e',topics:[{name:'Passey Compose'},{name:'Passé composé'}]}],plan:{sessions:[{exam:'e',topic:'Passey Compose',task:'Learn Passey Compose'}]}};
 assert(A.fixTopics(tp)&&tp.exams[0].topics.length===1&&tp.plan.sessions[0].topic==='Passé composé'&&tp.plan.sessions[0].task==='Learn Passé composé','old plans are renamed');
 // Learning from grades: a weak subject gets more study time, a strong one a bit less.
 A.S.report=r;
 assert(A.gradeFactor('French exam')>1&&A.gradeFactor('Maths test')===.85&&A.gradeFactor('Biology')===1,'grade factors');
 const g=project();g.exams.push({id:'fr1',title:'French',date:'2027-01-14',time:'',hours:null,files:[],topics:[{id:'f0',name:'verbs',level:'ok'}]},{id:'ma1',title:'Maths',date:'2027-01-14',time:'',hours:null,files:[],topics:[{id:'m0',name:'algebra',level:'ok'}]});
 g.rank=['his','bio','fr1','ma1'];const w1=A.weights(g);A.S.report=A.blankReport();const w0=A.weights(g);
 assert(w1.fr1/w0.fr1>1.05&&w1.ma1/w0.ma1<1,'grades move study time: '+JSON.stringify([w1,w0]));
 // User test (Dec 18): after a grade, today stays as the student saw it; what was done today uses up today's time; no 10-minute leftovers.
 {
  A.S.report=A.blankReport();const u=project();A.schedule(u);const t=D.today(),on=x=>x.date===t;
  const first=u.plan.sessions.filter(on);assert(first.length>=1,'sessions today');first[0].done=true;
  const ids=first.slice(1).map(x=>x.id).join();
  u.exams[1].topics[0].level='weak';A.schedule(u,{keepToday:true});
  assert.strictEqual(u.plan.sessions.filter(x=>on(x)&&!x.done).map(x=>x.id).join(),ids,'keepToday: the rest of today is unchanged');
  A.schedule(u);const today=u.plan.sessions.filter(on).reduce((n,x)=>n+x.min,0);
  assert(today<=u.settings.minutes+10,'done + new sessions today stay within the day: '+today);
  const d=u.plan.sessions.find(x=>x.done),unit=A.units(u).find(x=>x.id===d.unit);d.min=unit.min-10;A.schedule(u);
  assert(!u.plan.sessions.some(x=>!x.done&&x.unit===d.unit),'a studied part with 10 minutes left is not planned again');
 }
 console.log('athena plan: ok',s.length,'sessions; calendar ok; plans, sleep check, pinned and dropped sessions ok; FSRS, report card, grade factors ok')
})().catch(e=>{console.error(e);process.exit(1)});

{
 const r=A.blankReport(),s={id:'math',name:'Maths',dw:30,ex:70,exams:['p1','p2']};r.subjects=[s];
 const add=(date,score,max,kind='dw')=>r.grades.push({date,sub:s.id,score,max,kind});
 const close=(x,v)=>assert(Math.abs(x-v)<1e-10,x+' vs '+v);
 add('2026-10-01',90,100);add('2026-12-10',60,100,'exam');
 close(A.yearScore(r,s),.69);
 r.official['math:p1']=.8;close(A.yearScore(r,s),.8);
 add('2027-01-05',0,5);close(A.yearScore(r,s),.3*80/105+.7*.8);
 close(A.overall(r),A.yearScore(r,s));
 add('2027-02-20',100,100,'exam');close(A.yearScore(r,s),.3*80/105+.7*.9);
 s.carry=false;close(A.yearScore(r,s,'2027-01-05'),0);close(A.yearScore(r,s),.7);
 close(A.yearScore(r,s,'2026-12-31'),.8);
 delete r.official['math:p1'];s.carry=true;
 r.cards=[{date:'2026-12-15',overall:.81,subjects:[{sid:s.id,pct:.8}]}];
 close(A.overall(r,'2026-12-15'),.81);
 close(A.overall(r,'2027-01-05'),.3*80/105+.7*.8+.01*200/205);
 Object.assign(ctx,{navigator:{},URLSearchParams,location:{search:""}});A.S.report=r;vm.runInContext(fs.readFileSync(path.join(dir,'learn.js'),'utf8'),ctx);
 const L=ctx.window.athenaLearn({ATH:A,P:()=>({stage:'draft'}),T:A.T,D});
 L.fromChat({report:{subjects:[{name:'Maths',dw:70,ex:30,carry:false}]}});
 assert(s.dw===70&&s.ex===30&&!s.carry);
 L.fromChat({report:{subjects:[{name:'*',ex:65,carry:true}]}});
 assert(s.dw===35&&s.ex===65&&s.carry&&r.defaultDw===35);
 assert(L.gradeCommand('Set Maths to 70% exams and 30% tests'));assert(s.dw===30&&s.ex===70);
 assert(L.gradeCommand('Maths resets each trimester'));assert(!s.carry);
 assert(L.gradeCommand('Maths continues across terms'));assert(s.carry);
 assert(L.gradeCommand('mY TOTAL GRADE ARE 70% exams and 30% tests'));assert(s.dw===30&&s.ex===70&&r.defaultDw===30);
 assert(L.gradeCommand('My overall grades are 40% tests and 60% exams'));assert(s.dw===40&&s.ex===60&&r.defaultDw===40);
 assert(!L.gradeCommand('Did I get 70% on my test?'));
 console.log('Grade weighting, carry/reset, chat and report replacement passed');
}
