// Athena planner checks. Run against the unpacked server: node athena-plan.cjs /path/to/unpacked/athena
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const dir=process.argv[2]||'athena';
const ctx={window:{ATHENA_I18N:{en:{}}},lang:'en',crypto:require('crypto').webcrypto,TextEncoder,TextDecoder,setTimeout,clearTimeout,console,notify(){},addEventListener(){},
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
console.log('athena plan: ok',s.length,'sessions');
