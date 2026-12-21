// Run with node --test messenger-src/tests/hours.cjs
// Opening hours ("open now", closes at, opens at) in the place's own time zone.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const box={Intl,Date,Math,Map,String,Number,Array,Object,JSON};
vm.runInNewContext(fs.readFileSync(__dirname+'/../src/hours.js','utf8')+'\nthis.Hours=Hours',box);
const H=box.Hours;
// a moment given as wall-clock time in a zone: "2026-12-21 13:05" in Europe/Brussels (UTC+1 in winter)
const BXL='Europe/Brussels',BUC='Europe/Bucharest';
const when=(s,off)=>Date.parse(s.replace(' ','T')+':00'+(off||'+01:00'));
const hm=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');

test('a normal week with lunch and dinner',()=>{
 const h='Mo-Sa 11:30-14:00,17:30-23:00; Su 11:30-21:00';
 // Monday 21 Dec 2026
 let s=H.at(h,BXL,when('2026-12-21 12:00'));assert.equal(s.open,true);assert.equal(hm(s.untilMin),'14:00');
 s=H.at(h,BXL,when('2026-12-21 15:00'));assert.equal(s.open,false);assert.equal(s.fromDay,0);assert.equal(hm(s.fromMin),'17:30');
 s=H.at(h,BXL,when('2026-12-21 23:30'));assert.equal(s.open,false);assert.equal(s.fromDay,1);assert.equal(hm(s.fromMin),'11:30');
 s=H.at(h,BXL,when('2026-12-21 22:45'));assert.equal(s.open,true);assert.equal(s.soon,true);
 // Sunday 27 Dec
 s=H.at(h,BXL,when('2026-12-27 20:00'));assert.equal(s.open,true);assert.equal(hm(s.untilMin),'21:00');
});
test('days off, holidays and closed',()=>{
 const h='Mo-Fr 08:00-18:00; Sa 09:00-14:00; Su,PH off';
 assert.equal(H.at(h,BXL,when('2026-12-26 10:00')).open,true);    // Saturday
 const s=H.at(h,BXL,when('2026-12-27 10:00'));                     // Sunday: opens Monday 08:00
 assert.equal(s.open,false);assert.equal(s.fromDay,1);assert.equal(hm(s.fromMin),'08:00');
 assert.equal(H.at('Mo-Fr 10:00-18:00; Tu off',BXL,when('2026-12-22 12:00')).open,false);
 assert.equal(H.at('Mo-Fr 10:00-18:00; Tu closed',BXL,when('2026-12-22 12:00')).open,false);
 assert.equal(H.at('Mo-Fr 10:00-18:00; PH off',BXL,when('2026-12-22 12:00')).open,true);
});
test('past midnight and open all night',()=>{
 const h='Tu-Su 18:00-02:00';
 let s=H.at(h,BXL,when('2026-12-23 01:00'));assert.equal(s.open,true);assert.equal(hm(s.untilMin),'02:00');   // Wed 01:00, from Tuesday night
 s=H.at(h,BXL,when('2026-12-22 01:00'));assert.equal(s.open,false);                                          // Tue 01:00: Monday is closed
 s=H.at(h,BXL,when('2026-12-22 23:00'));assert.equal(s.open,true);assert.equal(s.untilMin,1560);
 s=H.at('24/7',BXL,when('2026-12-22 03:00'));assert.equal(s.open,true);assert.equal(s.always,true);
 s=H.at('Mo-Su 00:00-24:00',BXL,when('2026-12-22 03:00'));assert.equal(s.always,true);
 s=H.at('Fr 18:00-24:00; Sa 00:00-03:00',BXL,when('2026-12-25 23:00'));assert.equal(s.open,true);assert.equal(hm(s.untilMin),'03:00');
});
test('the place\'s time zone, not the phone\'s',()=>{
 // 22:30 in Brussels is 23:30 in Bucharest: a Bucharest place open until 23:00 is closed
 const ms=when('2026-12-21 22:30');
 assert.equal(H.at('Mo-Su 10:00-23:00',BXL,ms).open,true);
 assert.equal(H.at('Mo-Su 10:00-23:00',BUC,ms).open,false);
 assert.equal(H.at('Mo-Su 10:00-23:00',BUC,ms).fromDay,1);
});
test('months, dates, open end, lists and added rules',()=>{
 assert.equal(H.at('Apr-Oct: 10:00-18:00',BXL,when('2026-12-21 12:00')).open,false);
 assert.equal(H.at('Apr-Oct: 10:00-18:00',BXL,when('2026-07-21 12:00','+02:00')).open,true);
 assert.equal(H.at('Nov-Feb 09:00-17:00',BXL,when('2026-12-21 12:00')).open,true);
 assert.equal(H.at('Mo-Su 10:00-22:00; Dec 25 off',BXL,when('2026-12-25 12:00')).open,false);
 assert.equal(H.at('Mo-Su 10:00-22:00; Dec 24-26 12:00-14:00',BXL,when('2026-12-24 15:00')).open,false);
 assert.equal(H.at('Mo-Su 10:00-22:00; Dec 24-26 12:00-14:00',BXL,when('2026-12-23 15:00')).open,true);
 const e=H.at('Mo-Su 18:00+',BXL,when('2026-12-21 20:00'));assert.equal(e.open,true);assert.equal(e.end,true);
 assert.equal(H.at('Mo,We,Fr 10:00-12:00',BXL,when('2026-12-23 11:00')).open,true);
 assert.equal(H.at('Mo,We,Fr 10:00-12:00',BXL,when('2026-12-22 11:00')).open,false);
 assert.equal(H.at('Mo-Fr 08:00-12:00, We 14:00-18:00',BXL,when('2026-12-23 15:00')).open,true);
 assert.equal(H.at('Mo-Fr 08:00-12:00, We 14:00-18:00',BXL,when('2026-12-22 15:00')).open,false);
 assert.equal(H.at('Fr-Mo 10:00-16:00',BXL,when('2026-12-27 11:00')).open,true);
 assert.equal(H.at('Fr-Mo 10:00-16:00',BXL,when('2026-12-23 11:00')).open,false);
 assert.equal(H.at('Sa[1] 10:00-12:00',BXL,when('2026-12-05 11:00')).open,true);
 assert.equal(H.at('Sa[1] 10:00-12:00',BXL,when('2026-12-12 11:00')).open,false);
 assert.equal(H.at('Sa[-1] 10:00-12:00',BXL,when('2026-12-26 11:00')).open,true);
 assert.equal(H.at('10:00-18:00',BXL,when('2026-12-27 11:00')).open,true);
 assert.equal(H.at('Mo-Fr 9:00-17:00',BXL,when('2026-12-21 09:30')).open,true);
 assert.equal(H.at('Mo-Fr 08:00-12:00 || "by appointment"',BXL,when('2026-12-21 09:30')).open,true);
});
test('unknown things stay unknown',()=>{
 for(const h of ['','sunrise-sunset','"by appointment"','ask the owner','Mo-Fr 10:00','Mo-Fr 10:00-18:00 unknown'])
  assert.equal(H.at(h,BXL,when('2026-12-21 12:00')).open,null,h);
 assert.equal(H.parse('Mo-Fr 10:00-18:00; whatever').partial,true);
});
test('the week table, Monday first, with today marked',()=>{
 const w=H.week('Mo-Sa 11:30-14:00,17:30-23:00; Su off',BXL,when('2026-12-23 12:00'));
 assert.equal(w.length,7);assert.equal(w[2].today,true);
 assert.deepEqual(JSON.parse(JSON.stringify(w[0].spans.map(s=>[hm(s[0]),hm(s[1])]))),[['11:30','14:00'],['17:30','23:00']]);
 assert.equal(w[6].spans.length,0);
 assert.equal(H.week('nonsense here',BXL),null);
});
