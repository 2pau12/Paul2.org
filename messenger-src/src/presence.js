/* ================= "is typing…" and quiet open chats =================
   Typing: while you type, the app tells the server at most every 3 s; the others in the chat get a
   live note (nothing is stored) and show three bouncing dots for ~6 s: in the chat, in the chat's
   header and in the chat list.
   Viewing: while a chat is open on screen, the app tells the server which one (every ~25 s, kept in
   the server's memory only). The server then skips the phone/computer alert for that chat. */
const Typing={m:new Map(),sent:0,sentKey:'',tick:0,
 // someone else is typing in chat k
 live(d){if(!d||!d.chat||!d.from||d.from===meId()||PREFS.typing===false)return;let s=this.m.get(d.chat);if(!s){s=new Map();this.m.set(d.chat,s)}
  const was=s.has(d.from);s.set(d.from,Date.now()+6500);user(d.from).then(()=>this.paint(d.chat,!was));
  clearInterval(this.tick);this.tick=setInterval(()=>this.sweep(),1000)},
 sweep(){const now=Date.now();let any=false;for(const [k,s] of this.m){let ch=false;for(const [u,at] of s)if(at<now){s.delete(u);ch=true}if(!s.size)this.m.delete(k);else any=true;if(ch)this.paint(k,true)}if(!any){clearInterval(this.tick);this.tick=0}},
 // their message arrived: stop their dots right away
 clear(k,from){const s=this.m.get(k);if(s&&s.delete(from)){if(!s.size)this.m.delete(k);this.paint(k,true)}},
 who(k){const s=this.m.get(k);return s?[...s.keys()]:[]},
 label(k,short){const w=this.who(k);if(!w.length)return'';if(k[0]==='u')return t('typing…');
  const n=w.map(id=>(uname(USERS.get(id))||'').split(' ')[0]);return n.length===1?t('{n} is typing…',{n:n[0]}):n.length===2?t('{n} are typing…',{n:n.join(' & ')}):t('Several people are typing…')},
 dots:()=>'<span class="tdots" aria-hidden="true"><i></i><i></i><i></i></span>',
 paint(k,list){if(list)fillChats();if(!CUR||CUR.key!==k)return;const l=$('#mlist');
  // header: "typing…" instead of @username / member names
  const sm=$('#chead .who small');if(sm){if(sm.dataset.orig==null)sm.dataset.orig=sm.innerHTML;const lb=this.label(k);sm.classList.toggle('typing',!!lb);sm.innerHTML=lb?'<span class="ttx">'+esc(lb)+'</span>':sm.dataset.orig;if(!lb)delete sm.dataset.orig}
  // in the chat: a bubble with bouncing dots after the last message
  if(!l)return;let el=$('#ttyp');const w=this.who(k);
  if(!w.length){if(el){el.classList.add('out');setTimeout(()=>el.remove(),180)}return}
  const near=Conv.near();const avs=k[0]==='g'?'<span class="tav">'+w.slice(0,3).map(id=>av(USERS.get(id),'xs')).join('')+'</span>':'';
  const h='<div class="m first ttyp" id="ttyp" role="status" aria-label="'+esc(this.label(k))+'">'+avs+'<div class="b tbub">'+this.dots()+'</div></div>';
  if(el){el.outerHTML=h}else l.insertAdjacentHTML('beforeend',h);if(near)Conv.bottom(true)},
 // keep the dots under the newest message
 keepLast(){const el=$('#ttyp'),l=$('#mlist');if(el&&l&&l.lastElementChild!==el)l.appendChild(el)},
 // I'm typing (called on every key press, sends at most every 3 s)
 me(ta){if(!CUR||(CUR.kind!=='u'&&CUR.kind!=='g')||!ta.value.trim()||PREFS.typing===false)return;const now=Date.now();
  if(this.sentKey===CUR.key&&now-this.sent<3000)return;this.sent=now;this.sentKey=CUR.key;req('/api/p2/typing',{body:{chat:CUR.key}}).catch(()=>{})},
 // I sent it: the next key press may tell them again straight away
 sentNow(){this.sent=0}};

const Viewing={cur:'',at:0,busy:false,
 want(){return me()&&!document.hidden&&CUR&&(CUR.kind==='u'||CUR.kind==='g')&&$('#mlist')?CUR.key:''},
 async sync(force){const w=this.want()||'';if(this.busy)return;if(w===this.cur&&!(w&&Date.now()-this.at>25e3)&&!force)return;
  this.busy=true;try{await req('/api/p2/viewing',{body:{chat:w}});this.cur=w;this.at=Date.now()}catch(e){if(e.status===404)this.off=true}finally{this.busy=false}},
 start(){if(this.on)return;this.on=1;const run=()=>{if(!this.off)this.sync()};setInterval(run,4000);
  document.addEventListener('visibilitychange',()=>setTimeout(run,document.hidden?0:300));addEventListener('hashchange',()=>setTimeout(run,400));addEventListener('pagehide',()=>{if(this.cur&&!this.off)try{req('/api/p2/viewing',{body:{chat:''}})}catch(e){}})}};
