/* ================= "Remind me later": snooze a message or a chat =================
   The server only stores which chat (and message) and when, never the text. It sends the alert
   when the time comes; an open app also notices by itself. */
const REM={list:[],fired:new Set(),tm:0};
const Rem={
 async load(){try{const r=await list('reminders',{filter:'done=false',sort:'at',perPage:200});REM.list=r.items||[];for(const x of REM.list)if(x.sent)REM.fired.add(x.id);this.tick();fillChats();badges()}catch(e){}},
 forChat(key){return REM.list.filter(r=>r.chat===key&&!r.done)},
 due(r){return REM.fired.has(r.id)||r.sent||dt(r.at)<=new Date()},
 // chats with a reminder that went off and isn't opened yet
 firedCount(){return new Set(REM.list.filter(r=>!r.done&&this.due(r)).map(r=>r.chat)).size},
 async add(key,msg,at){if(!me().verified)return toast(t('Confirm your email first.'));
  try{const r=await make('reminders',{user:meId(),chat:key,msg:msg||'',at:pbDate(at.getTime())});stat('reminder-set','Reminder set',1);REM.list.push(r);REM.list.sort((a,b)=>a.at.localeCompare(b.at));this.tick();fillChats();
   toast(t('I’ll remind you {n}',{n:remWhen(at)}))}catch(e){toast(e.message)}},
 async clear(r){REM.list=REM.list.filter(x=>x.id!==r.id);REM.fired.delete(r.id);fillChats();badges();try{await kill('reminders',r.id)}catch(e){}},
 // opened the chat: reminders that went off are done
 seen(key){const done=REM.list.filter(r=>r.chat===key&&this.due(r));if(!done.length)return null;
  REM.list=REM.list.filter(r=>!done.includes(r));for(const r of done){REM.fired.delete(r.id);edit('reminders',r.id,{done:true}).catch(()=>{})}fillChats();badges();return done.find(r=>r.msg)||done[0]},
 fire(r){if(REM.fired.has(r.id)||r.done)return;REM.fired.add(r.id);const x=REM.list.find(y=>y.id===r.id);if(!x)REM.list.push(r);
  if(CUR&&CUR.key===r.chat&&!document.hidden){const m=this.seen(r.chat);if(m&&m.msg)flashMsg(m.msg)}
  const c=S.convs.get(r.chat)||{key:r.chat,kind:r.chat[0],id:r.chat.slice(2)};blip('in');
  if(!document.hidden)remNote(c);fillChats();badges()},
 tick(){clearTimeout(REM.tm);const next=REM.list.filter(r=>!this.due(r)).map(r=>dt(r.at).getTime()).sort((a,b)=>a-b)[0];
  for(const r of REM.list)if(!r.done&&!REM.fired.has(r.id)&&dt(r.at)<=new Date())this.fire(r);
  if(next)REM.tm=setTimeout(()=>this.tick(),Math.min(Math.max(1000,next-Date.now()+500),60e3))},
 live(r){if(r.done){REM.list=REM.list.filter(x=>x.id!==r.id);fillChats();badges();return}this.fire(r)}};
setInterval(()=>{if(me()&&REM.list.length)Rem.tick()},30e3);

/* when: "today 20:00", "tomorrow 09:00", "Mon 12 Dec 09:00" */
function remWhen(d){const n=new Date(),tm=d.toLocaleTimeString(LOC(),{hour:'2-digit',minute:'2-digit'});const tom=new Date(n);tom.setDate(n.getDate()+1);
 if(sameDay(d,n))return t('today at {n}',{n:tm});if(sameDay(d,tom))return t('tomorrow at {n}',{n:tm});
 return d.toLocaleDateString(LOC(),{weekday:'short',day:'numeric',month:'short'})+' '+tm}
function remShort(d){const n=new Date();if(sameDay(d,n))return d.toLocaleTimeString(LOC(),{hour:'2-digit',minute:'2-digit'});const tom=new Date(n);tom.setDate(n.getDate()+1);
 if(sameDay(d,tom))return t('Tomorrow');return d.toLocaleDateString(LOC(),{weekday:'short',day:'numeric'})}

/* the time picker */
function remindPick(key,msg){const now=new Date(),at=(h,m,plusDays)=>{const d=new Date();d.setDate(d.getDate()+(plusDays||0));d.setHours(h,m||0,0,0);return d};
 const opts=[[t('In 1 hour'),new Date(+now+36e5)],[t('In 3 hours'),new Date(+now+3*36e5)]];
 if(now.getHours()<19)opts.push([t('This evening'),at(20,0)]);
 opts.push([t('Tomorrow morning'),at(9,0,1)]);
 const mon=at(9,0,((8-now.getDay())%7)||7);opts.push([t('Next week'),mon]);
 const old=msg?REM.list.find(r=>r.chat===key&&r.msg===msg&&!r.done):REM.list.find(r=>r.chat===key&&!r.msg&&!r.done);
 menu(opts.map(([l,d])=>({icon:'clock',label:l+' · '+remWhen(d),run:()=>{if(old)Rem.clear(old);Rem.add(key,msg,d)}})).concat([
  {icon:'calendar',label:t('Pick a date and time'),run:()=>remindCustom(key,msg,old)},
  old&&{icon:'x',label:t('Cancel reminder')+' ('+remWhen(dt(old.at))+')',red:1,run:()=>{Rem.clear(old);toast(t('Reminder removed'))}}]),
  I('clock')+' '+(msg?t('Remind me about this message'):t('Remind me about this chat')))}
function remindCustom(key,msg,old){const d=new Date(Date.now()+864e5);d.setMinutes(0,0,0);const v=new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);
 const s=sheet('<h3>'+I('calendar')+' '+t('Pick a date and time')+'</h3><input class="in" type="datetime-local" id="remdt" value="'+v+'" min="'+new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,16)+'"><div class="row-btns" style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn ghost" type="button" id="remno">'+t('Cancel')+'</button><button class="btn" type="button" id="remok">'+t('Save')+'</button></div>');
 $('#remno').onclick=closeSheet;
 $('#remok').onclick=()=>{const val=$('#remdt').value;const at=val?new Date(val):null;if(!at||isNaN(at)||at<=new Date())return toast(t('Pick a time in the future.'));closeSheet();if(old)Rem.clear(old);Rem.add(key,msg,at)}}

/* a reminder went off while the app is open */
function remNote(c){const n=$('#note')||document.body.appendChild(Object.assign(document.createElement('button'),{id:'note',type:'button'}));
 n.className='innote rem';n.innerHTML='<span class="remic">'+I('clock')+'</span><span><b>'+t('Reminder')+'</b><span>'+esc(convName(c))+'</span></span>';
 n.onclick=()=>{n.classList.remove('on');go('#/'+c.kind+'/'+c.id)};requestAnimationFrame(()=>n.classList.add('on'));clearTimeout(n._t);n._t=setTimeout(()=>n.classList.remove('on'),8000)}

/* scroll to a message and make it flash */
function flashMsg(id,tries){const tg=$('.m[data-id="'+id+'"]');if(!tg){if((tries||0)<8)setTimeout(()=>flashMsg(id,(tries||0)+1),400);return}
 tg.scrollIntoView({block:'center',behavior:'smooth'});tg.classList.remove('flash');void tg.offsetWidth;tg.classList.add('flash')}

/* reminder line for the chat info drawer */
function remindItem(key){const rs=Rem.forChat(key);const next=rs.filter(r=>!Rem.due(r)).sort((a,b)=>a.at.localeCompare(b.at))[0];
 return'<button class="item" type="button" id="remB" style="color:var(--text);width:100%;text-align:left">'+I('clock')+'<span class="t"><b>'+t('Remind me later')+'</b><small>'+(next?t('Next reminder: {n}',{n:remWhen(dt(next.at))}):t('Get a reminder about this chat'))+'</small></span>'+I('chev','s')+'</button>'}
function wireRemind(key){const b=$('#remB');if(b)b.onclick=()=>remindPick(key,'')}
