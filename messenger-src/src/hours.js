/* ================= opening hours (OpenStreetMap "opening_hours") ================= */
// Reads the common part of the OpenStreetMap opening hours format, e.g. "Mo-Fr 08:00-18:00; Sa 09:00-14:00; Su off",
// "Mo-Sa 11:30-14:00,17:30-23:00", "24/7", "Tu-Su 18:00-02:00", "Apr-Oct: 10:00-18:00", "Su,PH off", "Dec 24 10:00-14:00".
// Everything is worked out in the place's own time zone, so a restaurant in Bucharest shows the right "open now" from Brussels.
// Public holidays (PH, SH) can't be known here: rules for only those days are skipped. Anything it can't read gives null (unknown).
const Hours=(()=>{
 const WD=['Mo','Tu','We','Th','Fr','Sa','Su'],MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 const EVENT=/^(sunrise|sunset|dawn|dusk)$/i,MODS={off:'off',closed:'off',open:'open',unknown:'unknown'};
 const cache=new Map();
 // tokens: times, numbers, words, comments and signs
 function lex(s){const out=[],re=/\s*(?:(\d{1,2}):(\d{2})|(\d+)|([A-Za-z]+)|"([^"]*)"|(\S))/y;let m;re.lastIndex=0;
  while(re.lastIndex<s.length&&(m=re.exec(s))){if(m[0].trim()==='')break;
   if(m[1]!=null)out.push({k:'time',v:+m[1]*60+ +m[2]});else if(m[3]!=null)out.push({k:'num',v:+m[3],s:m[3]});
   else if(m[4]!=null)out.push({k:'word',v:m[4]});else if(m[5]!=null)out.push({k:'note',v:m[5]});else out.push({k:'sign',v:m[6]})}
  return out}
 const wd=x=>x&&x.k==='word'?WD.findIndex(d=>d.toLowerCase()===x.v.toLowerCase()):-1;
 const mon=x=>x&&x.k==='word'?MON.findIndex(d=>d.toLowerCase()===x.v.slice(0,3).toLowerCase()&&(x.v.length===3||/^(january|february|march|april|june|july|august|september|october|november|december)$/i.test(x.v))):-1;
 const sign=(x,c)=>x&&x.k==='sign'&&x.v===c;
 // one rule: [years] [months/dates[:]] [week n] [weekdays[nth]] [times] [off|open|unknown] ["comment"]
 function rule(T,i){const r={wd:null,ph:false,mon:null,years:null,weeks:null,times:null,mod:'',note:'',add:false,ev:false,bad:false};
  const peek=()=>T[i],next=()=>T[i++];
  if(T[i]&&T[i].k==='num'&&T[i].v===24&&sign(T[i+1],'/')&&T[i+2]&&T[i+2].v===7){i+=3;r.times=[[0,1440]]}
  // years: 2026 or 2026-2027
  while(peek()&&peek().k==='num'&&peek().s.length===4){const a=next().v;let b=a;if(sign(peek(),'-')&&T[i+1]&&T[i+1].k==='num'&&T[i+1].s.length===4){i++;b=next().v}(r.years=r.years||[]).push([a,b]);if(sign(peek(),','))i++}
  // months and dates: Apr-Oct, Dec 24, Dec 24-26, Apr 01-Oct 31, Jan,Mar
  while(mon(peek())>=0){const m1=mon(next());let d1=0,m2=m1,d2=0;
   if(peek()&&peek().k==='num'&&peek().v<=31){d1=next().v;d2=d1}
   if(sign(peek(),'-')){i++;if(mon(peek())>=0){m2=mon(next());d2=peek()&&peek().k==='num'&&peek().v<=31?next().v:0}else if(peek()&&peek().k==='num'&&d1){d2=next().v}else{r.bad=true;break}}
   (r.mon=r.mon||[]).push([(m1+1)*100+(d1||1),(m2+1)*100+(d2||(d1&&m2===m1?d1:31))]);if(sign(peek(),','))i++;else break}
  if(sign(peek(),':'))i++;
  // week 1-26
  if(peek()&&peek().k==='word'&&/^week$/i.test(peek().v)){i++;while(peek()&&peek().k==='num'){const a=next().v;let b=a;if(sign(peek(),'-')){i++;b=peek()&&peek().k==='num'?next().v:a}(r.weeks=r.weeks||[]).push([a,b]);if(sign(peek(),',')&&T[i+1]&&T[i+1].k==='num')i++;else break}}
  // weekdays and holidays: Mo-Fr, Sa,Su, We[1,3], Su,PH
  for(;;){const x=peek();if(!x)break;const d=wd(x);
   if(d>=0){i++;let e=d;if(sign(peek(),'-')&&wd(T[i+1])>=0){i++;e=wd(next())}const one={a:d,b:e,nth:null};
    if(sign(peek(),'[')){i++;one.nth=[];while(peek()&&!sign(peek(),']')){const y=next();if(y.k==='num')one.nth.push(sign(T[i-2],'-')?-y.v:y.v)}i++}
    (r.wd=r.wd||[]).push(one)}
   else if(x.k==='word'&&/^(PH|SH)$/i.test(x.v)){i++;r.ph=true;r.wd=r.wd||[];if(sign(peek(),'-')&&T[i+1]&&T[i+1].k==='num'){i+=2}}
   else break;
   if(sign(peek(),',')&&(wd(T[i+1])>=0||(T[i+1]&&T[i+1].k==='word'&&/^(PH|SH)$/i.test(T[i+1].v))))i++;else break}
  if(sign(peek(),':'))i++;
  // times: 08:00-12:00,13:00-17:00 or 18:00+ or 22:00-02:00
  while(peek()&&(peek().k==='time'||(peek().k==='word'&&EVENT.test(peek().v)))){const a=next();if(a.k!=='time'){r.ev=true}let s=a.k==='time'?a.v:0,e=null;
   if(sign(peek(),'-')){i++;const b=next();if(!b)return [r,i,true];if(b.k==='time')e=b.v;else if(b.k==='word'&&EVENT.test(b.v))r.ev=true;else{r.bad=true}if(sign(peek(),'+'))i++}
   else if(sign(peek(),'+')){i++;e=-1}else{r.bad=true}
   if(e!==null&&e!==-1&&e<=s)e+=1440;(r.times=r.times||[]).push([s,e==null?s:e,e===-1?1:0]);
   if(sign(peek(),',')&&T[i+1]&&(T[i+1].k==='time'||(T[i+1].k==='word'&&EVENT.test(T[i+1].v))))i++;else break}
  // off / closed / open / unknown, then a comment
  if(peek()&&peek().k==='word'&&MODS[peek().v.toLowerCase()]){r.mod=MODS[next().v.toLowerCase()]}
  if(peek()&&peek().k==='note')r.note=next().v;
  // a comma followed by new days starts another rule that adds to this one ("Mo-Fr 08:00-12:00, We 14:00-18:00")
  if(sign(peek(),',')){i++;return [r,i,false,true]}
  if(peek())r.bad=true;
  return [r,i]}
 function parse(src){src=String(src||'').trim();if(cache.has(src))return cache.get(src);
  const out={src,rules:[],ok:false,partial:false};
  if(src&&src.length<=600){
   for(const part of src.split(/\s*(?:;|\|\|)\s*/)){if(!part)continue;const T=lex(part);let i=0,add=false,guard=0;
    while(i<T.length&&guard++<20){const [r,j,broken,more]=rule(T,i);r.add=add;i=j;
     if(broken||r.bad){out.partial=true;break}
     if(r.times||r.wd||r.mon||r.mod||r.note||r.years||r.weeks)out.rules.push(r);if(!more)break;add=true}}
   out.ok=out.rules.some(r=>!r.ev&&(r.times||r.mod==='off'||r.wd||r.mon))}
  if(cache.size>400)cache.clear();cache.set(src,out);return out}
 // the date and time where the place is
 function local(ms,tz){const o={};if(!isFinite(ms))ms=Date.now();try{for(const p of new Intl.DateTimeFormat('en-GB',{timeZone:tz||undefined,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',weekday:'short'}).formatToParts(new Date(ms)))o[p.type]=p.value}
  catch(e){return tz?local(ms,''):{y:2000,m:1,d:3,min:0,wd:0}}
  return{y:+o.year,m:+o.month,d:+o.day,min:(+o.hour%24)*60+ +o.minute,wd:WD.findIndex(x=>o.weekday&&o.weekday.startsWith(x))}}
 const dim=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();
 // a calendar day (y, m 1-12, d) moved by n days, with its weekday (0 = Monday)
 function shift(day,n){const x=new Date(Date.UTC(day.y,day.m-1,day.d+n));return{y:x.getUTCFullYear(),m:x.getUTCMonth()+1,d:x.getUTCDate(),wd:(x.getUTCDay()+6)%7}}
 function isoWeek(day){const x=new Date(Date.UTC(day.y,day.m-1,day.d));const n=(x.getUTCDay()+6)%7;x.setUTCDate(x.getUTCDate()-n+3);const f=new Date(Date.UTC(x.getUTCFullYear(),0,4));return 1+Math.round(((x-f)/864e5-3+((f.getUTCDay()+6)%7))/7)}
 function matches(r,day){
  if(r.years&&!r.years.some(([a,b])=>day.y>=a&&day.y<=b))return false;
  if(r.mon){const v=day.m*100+day.d;if(!r.mon.some(([a,b])=>a<=b?v>=a&&v<=b:v>=a||v<=b))return false}
  if(r.weeks){const w=isoWeek(day);if(!r.weeks.some(([a,b])=>w>=a&&w<=b))return false}
  if(r.wd){if(!r.wd.length)return false;   // only holidays: we can't know them
   if(!r.wd.some(o=>{const inR=o.a<=o.b?day.wd>=o.a&&day.wd<=o.b:day.wd>=o.a||day.wd<=o.b;if(!inR)return false;if(!o.nth||!o.nth.length)return true;
    const k=Math.ceil(day.d/7),back=Math.ceil((dim(day.y,day.m)-day.d+1)/7);return o.nth.some(n=>n>0?n===k:-n===back)}))return false}
  return true}
 // the opening times of one day: spans in minutes from that midnight (can run past 24:00), or null if unknown
 function dayOf(p,day){let spans=null,unk=false,note='',hit=false;
  for(const r of p.rules){if(!matches(r,day))continue;hit=true;
   let v;if(r.ev||r.mod==='unknown'){unk=true;v=[]}else{unk=false;v=r.mod==='off'?[]:r.times?r.times.map(x=>x.slice()):(r.wd||r.mon||r.years||r.weeks||r.mod==='open')?[[0,1440]]:null}
   if(v===null){if(r.note)note=r.note;continue}
   spans=r.add&&spans?spans.concat(v):v;if(r.note)note=r.note}
  return{spans:spans||[],unk:unk||(!hit&&p.rules.every(r=>r.ev)),note}}
 // all open spans that touch this day: its own plus what runs on from the day before
 function around(p,day){const prev=dayOf(p,shift(day,-1)),cur=dayOf(p,day);
  const sp=cur.spans.map(x=>[x[0],x[1],x[2]]);for(const x of prev.spans)if(x[1]>1440)sp.push([0,x[1]-1440,x[2]]);
  return{spans:sp.sort((a,b)=>a[0]-b[0]),unk:cur.unk,note:cur.note}}
 // state at a moment: {open: true/false/null, until: ms and untilMin (closing, minutes after that day's midnight there),
 // from: ms, fromDay (0 today, 1 tomorrow...) and fromMin (next opening), always (never closes), end (open end, "18:00+"), soon, note}
 function at(src,tz,ms){const p=typeof src==='object'&&src&&src.rules?src:parse(src);ms=ms==null?Date.now():ms;
  if(!p.ok)return{open:null,note:''};
  const L=local(ms,tz),day={y:L.y,m:L.m,d:L.d,wd:L.wd},now=L.min,out={open:false,note:''};
  const base=ms-now*60000;   // that day's midnight there (close enough; ignores a clock change during the day)
  const cur=around(p,day);out.note=cur.note;if(cur.unk)return{open:null,note:cur.note};
  const inside=cur.spans.find(x=>x[0]<=now&&(now<x[1]||(x[2]&&now>=x[0])));
  if(inside){out.open=true;if(inside[2]){out.end=true;return out}
   // follow the opening on through the next days ("24/7", "Mo-Su 00:00-24:00", "Fr 18:00-24:00; Sa 00:00-03:00")
   let end=inside[1];
   for(let k=1;k<=8&&end>=k*1440;k++){const rel=end-k*1440,c=dayOf(p,shift(day,k)).spans.find(x=>x[0]<=rel&&x[1]>rel);if(!c)break;end=k*1440+c[1]}
   if(end>=1440*8){out.always=true;return out}
   out.until=base+end*60000;out.untilMin=end;out.soon=out.until-ms<=30*60000;return out}
  for(let k=0;k<8;k++){const a=k?around(p,shift(day,k)):cur;if(a.unk&&k)break;
   const s=a.spans.map(x=>x[0]).filter(x=>k||x>now).sort((x,y)=>x-y)[0];
   if(s!=null){out.from=base+(k*1440+s)*60000;out.fromDay=k;out.fromMin=s;out.soon=out.from-ms<=60*60000;break}}
  return out}
 // this week (Monday first) for the hours table: [{wd, today, spans:[[from,to],...], unk, note}]
 function week(src,tz,ms){const p=parse(src);if(!p.ok)return null;const L=local(ms==null?Date.now():ms,tz),today={y:L.y,m:L.m,d:L.d,wd:L.wd},mon=shift(today,-today.wd);
  return WD.map((_,i)=>{const d=shift(mon,i),x=dayOf(p,d);return{wd:i,today:i===today.wd,spans:x.spans.map(s=>[s[0],s[1],s[2]]),unk:x.unk,note:x.note}})}
 return{parse,at,week,local,WD}})();
