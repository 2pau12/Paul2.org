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
// Done sessions survive a rebuild.
s[0].done=true;const id=s[0].id;A.schedule(p);assert(p.plan.sessions.some(x=>x.id===id&&x.done),'done session kept');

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
 await C.off();assert(!C.on&&!store.has('p2calendar-v1')&&!C.busy('2026-12-21').length,'disconnect forgets the calendar');
 console.log('athena plan: ok',s.length,'sessions; calendar ok')
})().catch(e=>{console.error(e);process.exit(1)});
