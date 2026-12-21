/* ================= settings ================= */
const CONTACT=window.P2_CONTACT||'website@paul2.org';
const SECTIONS=[['account','user','Account','Profile, password and security'],['notifications','bell','Notifications','Alerts for messages and calls'],
 ['appearance','palette','Appearance','Theme, colour, wallpaper, text size'],['chats','chat','Chats','Enter to send, sounds, emoji'],['privacy','lock','Privacy','Blocked people, encryption'],['devices','monitor','Linked devices','Chat backup PIN, more phones and computers'],['language','globe','Language',''],['help','help','Help','Connection check, rules, support']];
const ADMIN_SEC=['admin','flag','Admin','Questions, feedback, reports, message everyone'];
const REVIEW_SEC=['reports','flag','Moderation','Questions, feedback and reports'];
// Paul2 (mod) gets the full Admin page; a moderator (reviewer) only gets the reports
const secs=()=>{const u=me();const x=u&&u.mod?ADMIN_SEC:u&&u.reviewer?REVIEW_SEC:null;return x?[SECTIONS[0],x].concat(SECTIONS.slice(1)):SECTIONS};
function settingsMenu(el){const sel=ROUTE.id==='profile'?'account':ROUTE.id||(isWide()?'account':'');
 el.innerHTML='<div class="shead"><h1>'+t('Settings')+'</h1></div><div class="sbody">'+
  secs().map(([k,i,l,s])=>'<button class="row'+(sel===k?' on':'')+'" type="button" data-go="#/settings/'+k+'" style="min-height:60px"><span class="av sm sico">'+I(i)+'</span><span class="mid"><span class="nm" style="font-weight:500">'+t(l)+'</span>'+(s||k==='language'?'<span class="sub"><span>'+(k==='language'?esc((LANGS.find(x=>x[0]===LANG)||[])[1]||''):t(s))+'</span></span>':'')+'</span></button>').join('')+
  '<button class="row" type="button" id="lo" style="min-height:60px;color:var(--danger)"><span class="av sm sico red">'+I('logout')+'</span><span class="mid"><span class="nm" style="font-weight:500">'+t('Log out')+'</span></span></button>'+
  '<p class="hint" style="text-align:center;padding:16px">Paul2 · '+t('No ads, ever.')+'</p></div>';
 $('#lo').onclick=logout}
async function logout(){if(!await confirmBox(t('Log out?'),t('Your encryption key stays on this device, so your chats can still be read when you log back in here.'),t('Log out')))return;await Push.disable();setAuth(null)}
function pageHead(title){return'<header class="chead"><button class="ibtn back" type="button" data-go="#/settings" aria-label="'+t('Back')+'">'+I('back')+'</button><span class="who"><b style="font-size:17px">'+esc(title)+'</b></span></header>'}
const sw=(id,on)=>'<span class="sw"><input type="checkbox" id="'+id+'"'+(on?' checked':'')+'><i></i></span>';
const seg=(id,opts,cur)=>'<div class="seg" id="'+id+'">'+opts.map(([v,l])=>'<button type="button" data-v="'+v+'"'+(String(cur)===String(v)?' class="on"':'')+'>'+esc(l)+'</button>').join('')+'</div>';
function wireSeg(id,fn){const s=$('#'+id);if(s)s.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{s.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));fn(b.dataset.v)})}

function settingsPage(el,id){if(id==='profile')return go('#/settings/account');const sec=secs().find(s=>s[0]===id);if(!sec)return go('#/settings');
 el.innerHTML=pageHead(t(sec[2]))+'<div class="pane"><div class="wrap" id="sp"></div></div>';const w=$('#sp');
 ({account:sAccount,notifications:sNotif,appearance:sLook,chats:sChats,privacy:sPrivacy,devices:sDevices,language:sLang,help:sHelp,admin:sAdmin,reports:sReports})[id](w)}

function identityName(u){return '<div class="identityName"><h2 class="vbn">'+esc(uname(u))+vb(u)+'</h2><div class="u">'+esc(uhandle(u))+'</div></div>'}
function accountProfile(u){
 const row=(key,icon,label,value)=>'<button class="item accountEditRow" type="button" data-account-edit="'+key+'">'+I(icon)+'<span class="t"><b>'+t(label)+'</b>'+(value?'<small>'+esc(value)+'</small>':'')+'</span>'+I('chev','chev')+'</button>';
 return '<section class="accountIdentity group"><div class="accountPerson">'+av(u,'xl')+identityName(u)+'</div><div class="identityStats"></div></section><div class="group accountFields"><div class="gt">'+t('Profile')+'</div>'+row('avatar','camera','Profile picture','')+row('name','user','Name',u.name||'')+row('username','at','Username',u.username?'@'+u.username:'')+row('bio','edit','Description',u.bio||'')+'</div>'
}
function accountEdit(w,key){
 const u=me(),owner=u.id,labels={name:'Name',username:'Username',bio:'Description',avatar:'Profile picture'},label=t(labels[key]);
 if(!labels[key])return;
 const value=u[key]||'',photo=key==='avatar',handle=key==='username';
 const control=photo?'<div class="accountPhotoEditor">'+av(u,'xxl')+'<div><button class="btn ghost" type="button" data-pick>'+t('Change picture')+'</button><button class="plainAction red" type="button" data-remove'+(u.avatar?'':' hidden')+'>'+t('Remove picture')+'</button></div></div><input hidden type="file" accept="image/jpeg,image/png,image/webp" id="accountFile">':key==='bio'?'<label class="field"><span>'+label+'</span><textarea rows="4" class="in" id="accountValue" maxlength="160" placeholder="'+t('A few words about you')+'">'+esc(value)+'</textarea></label>':'<label class="field"><span>'+label+'</span><input class="in" id="accountValue" maxlength="'+(handle?20:40)+'" value="'+esc(value)+'" '+(handle?'autocapitalize="off" spellcheck="false"':'')+'>'+(handle?'<span class="hint">'+t('Letters, numbers and _ only. You can change it once every 30 days.')+'</span>':'')+'</label>';
 const box=sheet('<div class="profileEditor"><h3>'+label+'</h3><form>'+control+'<div class="err" role="alert"></div><div class="btns"><button class="btn ghost" type="button" data-close>'+t('Cancel')+'</button><button class="btn" type="submit" id="accountSave">'+t('Save')+'</button></div></form></div>');
 const form=$('form',box),save=$('#accountSave',box),field=$('#accountValue',box),err=$('.err',box);
 let pending=null,remove=false,url='',saving=false;
 if(handle){
  const hint=field.nextElementSibling,original=hint.textContent,until=Date.parse(String(u.username_changed||'').replace(' ','T'))+2592000000;
  const tick=()=>{const left=Math.ceil((until-Date.now())/1000);field.disabled=left>0;if(!saving)save.disabled=field.disabled;
   if(!field.disabled){hint.textContent=original;return}
   const unit=(n,k)=>new Intl.NumberFormat(LANG,{style:'unit',unit:k,unitDisplay:'short'}).format(n);
   hint.textContent=Hub.strings()[3]+' '+[unit(Math.floor(left/86400),'day'),unit(Math.floor(left/3600)%24,'hour'),unit(Math.floor(left/60)%60,'minute'),unit(left%60,'second')].join(' ')+' · '+new Date(until).toLocaleDateString(LANG,{day:'numeric',month:'short',year:'numeric'});
   setTimeout(()=>{if(field.isConnected)tick()},1000)
  };tick()
 }
 if(photo){
  const pick=$('[data-pick]',box),clear=$('[data-remove]',box),input=$('#accountFile',box),preview=$('.accountPhotoEditor .av',box);
  const paint=()=>{if(url){URL.revokeObjectURL(url);url=''}if(pending){url=URL.createObjectURL(pending);const img=new Image();img.src=url;img.alt='';preview.replaceChildren(img)}else if(remove)preview.innerHTML=I('user');clear.hidden=!(pending||u.avatar&&!remove)};
  pick.onclick=()=>input.click();input.onchange=()=>{if(input.files[0]){pending=input.files[0];remove=false;paint()}input.value=''};
  clear.onclick=()=>{pending=null;remove=true;paint()};
  const cleanup=new MutationObserver(()=>{if(!box.isConnected){if(url)URL.revokeObjectURL(url);cleanup.disconnect()}});cleanup.observe(document.body,{childList:true})
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(saving||meId()!==owner||(handle&&field.disabled))return;
  saving=true;save.disabled=true;err.textContent='';
  const locked=$$('button',box).filter(b=>b!==save&&!b.matches('[data-close]'));locked.forEach(b=>b.disabled=true);
  try{
   let body;
   if(photo){if(pending){body=new FormData();body.append('avatar',await shrink(pending,512,true),'avatar.jpg')}else if(remove)body={avatar:null};else {closeSheet();return}}
   else{const v=field.value.trim();body={[key]:handle?v.toLowerCase().replace(/^@/,''):v};if(body[key]===value){closeSheet();return}
    if(handle&&!/^[a-z0-9_]{3,20}$/.test(body[key]))throw new Error(t('Usernames are 3 to 20 letters, numbers or _.'))}
   if(meId()!==owner||!box.isConnected)return;
   const updated=await edit('users',owner,body);if(meId()!==owner)return;
   setMe(updated);railMe();drawSide();if(box.isConnected)closeSheet();if(w.isConnected)sAccount(w);toast(t('Saved'))
  }catch(x){err.textContent=x.message}finally{saving=false;save.disabled=!!(handle&&field.disabled);locked.forEach(b=>b.disabled=false)}
 };
}

function sAccount(w){const u=me();
 w.innerHTML=accountProfile(u)+'<div class="group"><div class="gt">'+t('Email')+'</div><div class="item emailItem">'+I('mail')+'<span class="t"><b>'+esc(u.email||'—')+'</b>'+(u.verified?'<small class="emailStatus verified">'+I('check','s')+'<span>'+t('Confirmed')+'</span></small>':'<small class="emailStatus">'+t('Not confirmed yet')+'</small>')+'</span>'+(u.verified?'':'<button class="btn sm" type="button" id="av">'+t('Send again')+'</button>')+'</div></div>'+
  '<div class="group"><div class="gt">'+t('Two-step login')+'</div><label class="item">'+I('key')+'<span class="t"><b>'+t('Email code when logging in')+'</b><small>'+t('After your password or Google, you also type a 6-digit code we email you. This keeps your account safe even if someone learns your password.')+'</small></span>'+sw('tf',u.twofa)+'</label></div>'+
  '<div class="group"><div class="gt">'+t('Password')+'</div><button class="item" type="button" id="pw">'+I('lock')+'<span class="t"><b>'+t('Change password')+'</b><small>'+t('We email you a link to set a new password.')+'</small></span>'+I('chev','chev')+'</button></div>'+
  '<div class="group"><div class="gt">'+t('Your data')+'</div><button class="item" type="button" id="ex">'+I('download')+'<span class="t"><b>'+t('Download my data')+'</b><small>'+t('A file with your account, friends and messages (messages stay encrypted).')+'</small></span></button>'+
  '<button class="item" type="button" id="lo2">'+I('logout')+'<span class="t"><b>'+t('Log out')+'</b></span></button><button class="item red" type="button" id="del">'+I('trash')+'<span class="t"><b>'+t('Delete account')+'</b><small>'+t('Removes your account, messages and pictures for good.')+'</small></span></button></div>';
 Hub.following(w,u);$$('[data-account-edit]',w).forEach(b=>b.onclick=()=>accountEdit(w,b.dataset.accountEdit));
 const a=$('#av');if(a)a.onclick=()=>busy(a,async()=>{try{await Auth.verify(u.email);toast(t('Email sent. Check your inbox (and spam).'))}catch(e){toast(e.message)}});
 $('#tf').onchange=async e=>{const on=e.target.checked;e.target.checked=!on;if(on)twofaOn(()=>sAccount(w));else{if(!await confirmBox(t('Turn off two-step login?'),t('You’ll only need your password or Google to log in.'),t('Turn off'),{danger:1}))return;try{setMe(await edit('users',meId(),{twofa:false}));sAccount(w);toast(t('Two-step login is off'))}catch(x){toast(x.message)}}};
 $('#pw').onclick=async()=>{if(!u.email)return;if(!await confirmBox(t('Change password'),t('We’ll email a link to {e}.',{e:u.email}),t('Send link')))return;try{await Auth.reset(u.email);toast(t('Email sent. Check your inbox (and spam).'))}catch(e){toast(e.message)}};
 $('#ex').onclick=()=>busy($('#ex'),async()=>{try{const d=await req('/api/p2/export');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));a.download='paul2-my-data.json';a.click()}catch(e){toast(e.message)}});
 $('#lo2').onclick=logout;
 $('#del').onclick=()=>{const s=sheet('<h3>'+t('Delete account')+'</h3><p>'+t('This removes your account, your messages and your pictures. It can’t be undone. Type DELETE to confirm.')+'</p><input class="in" id="dc" autocapitalize="characters" autofocus><div class="btns"><button class="btn ghost" type="button" data-close>'+t('Cancel')+'</button><button class="btn danger" type="button" id="dg" disabled>'+t('Delete for good')+'</button></div>');
  $('#dc').oninput=e=>{$('#dg').disabled=e.target.value.trim().toUpperCase()!=='DELETE'};
  $('#dg').onclick=()=>busy($('#dg'),async()=>{try{await kill('users',meId());closeSheet();LS.set('paul2-e2e-'+meId(),null);await Push.disable();setAuth(null);toast(t('Your account was deleted.'))}catch(e){toast(e.message)}})}}

/* turn on two-step login: prove the email codes arrive first */
function twofaOn(done){const u=me();let otpId='';
 const s=sheet('<h3>'+I('key')+' '+t('Two-step login')+'</h3><p>'+t('We’ll send a 6-digit code to {e}. Type it here to turn on two-step login.',{e:u.email})+'</p><div id="tfb"><button class="btn wide" type="button" id="tfs">'+t('Send code')+'</button></div><div class="err" id="tfe"></div>');
 $('#tfs').onclick=()=>busy($('#tfs'),async()=>{try{otpId=(await Auth.otpRequest(u.email)).otpId;$('#tfb').innerHTML='<input class="in code" id="tfc" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="······" autofocus><div class="btns"><button class="btn" type="button" id="tfv">'+t('Turn on')+'</button></div><p class="hint">'+t('No email? Check your spam folder. The code works for 5 minutes.')+'</p>';$('#tfc').focus();
   const ok=()=>busy($('#tfv'),async()=>{$('#tfe').textContent='';try{const a=await Auth.otpLogin(otpId,$('#tfc').value.trim());AUTH.token=a.token;setMe(await edit('users',meId(),{twofa:true}));closeSheet();toast(t('Two-step login is on'));done()}catch(e){$('#tfe').textContent=e.status===400?t('That code isn’t right. Try again.'):e.message}});
   $('#tfv').onclick=ok;$('#tfc').onkeydown=e=>{if(e.key==='Enter')ok()}}catch(e){$('#tfe').textContent=e.message}})}

function sNotif(w){const st=Push.state();
 const status={on:[t('On'),t('You’ll get alerts for new messages and calls on this device.')],off:[t('Off'),t('Turn on to get alerts for messages and calls, even when Paul2 is closed.')],blocked:[t('Blocked'),t('Your browser is blocking notifications for Paul2.')],ios:[t('Needs Home Screen'),t('On iPhone and iPad, notifications only work when Paul2 is added to your Home Screen.')],unsupported:[t('Not available'),t('This browser can’t show notifications.')]}[st];
 let help='';
 if(st==='ios')help='<div class="group" style="padding:16px"><b>'+t('Add Paul2 to your Home Screen')+'</b><ol style="margin:10px 0 0;padding-left:20px;color:var(--muted)"><li>'+t('In Safari, tap Share (the square with the arrow).')+'</li><li>'+t('Choose Add to Home Screen.')+'</li><li>'+t('Open Paul2 from the new icon and turn notifications on here.')+'</li></ol></div>';
 if(st==='blocked')help='<div class="group" style="padding:16px"><b>'+t('How to allow notifications')+'</b><ol style="margin:10px 0 0;padding-left:20px;color:var(--muted)">'+(isIOS()?'<li>'+t('Open the Settings app, then Notifications.')+'</li><li>'+t('Find Paul2 and turn on Allow Notifications.')+'</li>':/Android/i.test(navigator.userAgent)?'<li>'+t('Tap the icon left of the address bar, then Permissions.')+'</li><li>'+t('Set Notifications to Allow, then reload.')+'</li>':'<li>'+t('Click the icon left of the address bar.')+'</li><li>'+t('Set Notifications to Allow, then reload the page.')+'</li>')+'</ol></div>';
 w.innerHTML='<div class="group"><label class="item">'+I(st==='on'?'bell':'belloff')+'<span class="t"><b>'+t('Notifications on this device')+' · '+status[0]+'</b><small>'+status[1]+'</small></span>'+(st==='on'||st==='off'?sw('pn',st==='on'):'')+'</label>'+
  (st==='on'?'<button class="item" type="button" id="pt">'+I('send')+'<span class="t"><b>'+t('Send a test notification')+'</b><small>'+t('Checks that alerts reach this device.')+'</small></span></button>':'')+'</div>'+help+
  callsClosed(st)+
  '<div class="group" id="nalg"'+(Hub.alerts.known()?'':' hidden')+'><div class="gt">'+esc(Hub.alerts.title())+'</div><label class="item">'+I('bell')+'<span class="t"><b>'+esc(Hub.alerts.label())+'</b><small>'+esc(Hub.alerts.hint())+'</small></span>'+sw('nal',Hub.alerts.cached())+'</label></div>'+
  '<div class="group"><div class="gt">'+t('In the app')+'</div><label class="item">'+I('sound')+'<span class="t"><b>'+t('Message sounds')+'</b></span>'+sw('snd',PREFS.sounds)+'</label></div>'+
  '<p class="hint" style="padding:0 4px">'+t('Notifications never show what a message says, because only you and the people you chat with can read it.')+'</p>';
 const pn=$('#pn');if(pn)pn.onchange=async e=>{const on=e.target.checked;try{if(on)await Push.enable();else await Push.disable();toast(on?t('Notifications are on'):t('Notifications are off'))}catch(x){toast(x.blocked?t('Your browser is blocking notifications for Paul2.'):x.message)}sNotif(w);fillChats()};
 const pt=$('#pt');if(pt)pt.onclick=()=>busy(pt,async()=>{try{const r=await Push.test();toast(r&&r.sent?t('Sent. It should appear in a few seconds.'):t('No device got it. Turn notifications off and on again.'))}catch(e){toast(e.status===404?t('The server needs an update for this test.'):e.message)}});
 const tc=$('#tcall');if(tc)tc.onclick=()=>busy(tc,async()=>{try{const reg=await navigator.serviceWorker.ready;reg.active.postMessage({type:'testcall',alert:{title:t('Test call'),body:t('Incoming voice call'),answer:t('Answer'),decline:t('Decline')}});toast(t('Your computer should show a test call now.'))}catch(e){toast(e.message)}});
 $('#snd').onchange=e=>savePrefs({sounds:e.target.checked});
 // Big-story alerts: the server keeps the choice. The row stays hidden while the server does not know alerts yet.
 const nal=$('#nal'),nalg=$('#nalg');
 if(nal){Hub.alerts.set().then(on=>{if(!nal.isConnected)return;nal.checked=on;nalg.hidden=false}).catch(()=>{});
  nal.onchange=async()=>{const on=nal.checked;nal.disabled=true;let note='';
   try{if(on&&Push.state()==='off')try{await Push.enable()}catch(x){note=x.blocked?t('Your browser is blocking notifications for Paul2.'):x.message}
    const now=await Hub.alerts.set(on);if(note)toast(note);if(nal.isConnected){if(Push.state()!==st)return sNotif(w);nal.checked=now}}
   catch(x){toast(x.message);if(nal.isConnected)nal.checked=!on}
   finally{if(nal.isConnected)nal.disabled=false}}}}
// Computers: calls pop up as a small alert in the corner of the screen even when Paul2 is closed,
// as long as the browser keeps running in the background.
function callsClosed(st){const ua=navigator.userAgent;
 if(st!=='on'||isIOS()||/Android/i.test(ua)||!matchMedia('(pointer:fine)').matches)return'';
 const steps=[/Edg\//.test(ua)?t('Edge: Settings › System and performance › turn on “Continue running background extensions and apps when Microsoft Edge is closed”.'):/Chrome\//.test(ua)?t('Chrome: Settings › System › turn on “Continue running background apps when Google Chrome is closed”.'):t('Keep your browser running in the background. When the browser is fully closed, it can’t show calls.'),
  /Mac/.test(navigator.platform)?t('Mac: System Settings › Notifications › your browser › choose Alerts, so calls stay on screen.'):t('Windows: Settings › System › Notifications › keep your browser on and Do not disturb off.')];
 return '<div class="group"><div class="gt">'+t('Calls when Paul2 is closed')+'</div><button class="item" type="button" id="tcall">'+I('phone')+'<span class="t"><b>'+t('Show a test call')+'</b><small>'+t('See how an incoming call pops up on this computer.')+'</small></span></button>'+
  '<div style="padding:4px 16px 14px;color:var(--muted);font-size:14px">'+t('When someone calls, a small alert with Answer and Decline pops up in the corner of your screen, even when Paul2 is closed. Your browser has to keep running in the background for that:')+'<ol style="margin:8px 0 0;padding-left:20px">'+steps.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol></div></div>'}

function sLook(w){
 w.innerHTML='<div class="group"><div class="gt">'+t('Preview')+'</div><div class="preview"><div class="m first"><div class="b">'+t('Hey! Did you see the new design?')+'<span class="meta">10:41</span></div></div><div class="m me first"><div class="b">'+t('Yes, it looks great')+' 🎉<span class="meta">10:42'+I('check')+'</span></div></div></div></div>'+
  '<div class="group"><div class="gt">'+t('Theme')+'</div><div style="padding:6px 16px 16px">'+seg('th',[['system',t('System')],['light',t('Light')],['dark',t('Dark')]],PREFS.theme)+'</div></div>'+
  '<div class="group"><div class="gt">'+t('Colour')+'</div><div class="swatches">'+ACCENTS.map(([c,n])=>'<button class="swatch'+(PREFS.accent===c?' on':'')+'" type="button" data-c="'+c+'" style="background:'+(c==='mono'?'linear-gradient(135deg,#0f1419 50%,#ffffff 50%);box-shadow:inset 0 0 0 1px #cfd9de':c)+'" title="'+t(n)+'" aria-label="'+t(n)+'"></button>').join('')+
   '<label class="swatch" title="'+t('Custom')+'" style="background:conic-gradient(red,yellow,lime,aqua,blue,magenta,red);cursor:pointer"><input type="color" id="cc" value="'+(PREFS.accent==='mono'?'#0f1419':PREFS.accent)+'" style="opacity:0;width:100%;height:100%;cursor:pointer"></label></div></div>'+
  '<div class="group"><div class="gt">'+t('Chat wallpaper')+'</div><div class="walls">'+Object.entries(WALLS).map(([k,v])=>'<button class="wall'+(PREFS.wall===k?' on':'')+'" type="button" data-w="'+k+'" style="background-color:var(--chatbg);background-image:'+(v[1]||'none')+';background-size:'+(v[2]||'auto')+'"><span>'+t(v[0])+'</span></button>').join('')+'</div></div>'+
  '<div class="group"><div class="gt">'+t('Text size')+'</div><div style="padding:6px 16px 16px">'+seg('fs',[[14,t('Small')],[15,t('Normal')],[16,t('Large')],[18,t('Huge')]],PREFS.fs)+'</div></div>'+
  '<div class="group"><div class="gt">'+t('Message bubbles')+'</div><div style="padding:6px 16px 16px">'+seg('bb',[['round',t('Round')],['soft',t('Soft')],['square',t('Square')]],PREFS.bubble)+'</div></div>'+
  '<div class="group"><div class="gt">'+t('Chat list')+'</div><div style="padding:6px 16px 16px">'+seg('dn',[['normal',t('Comfortable')],['compact',t('Compact')]],PREFS.density)+'</div></div>'+
  '<button class="btn ghost wide" type="button" id="rs">'+t('Reset to default')+'</button>';
 wireSeg('th',v=>savePrefs({theme:v}));wireSeg('fs',v=>savePrefs({fs:+v}));wireSeg('bb',v=>savePrefs({bubble:v}));wireSeg('dn',v=>savePrefs({density:v}));
 w.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{savePrefs({accent:b.dataset.c,accentSet:true});sLook(w)});
 $('#cc').onchange=e=>{savePrefs({accent:e.target.value,accentSet:true});sLook(w)};
 w.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{savePrefs({wall:b.dataset.w});w.querySelectorAll('[data-w]').forEach(x=>x.classList.toggle('on',x===b))});
 $('#rs').onclick=()=>{const {muted}=PREFS;savePrefs(Object.assign({},PDEF,{muted}));sLook(w)}}

function sChats(w){
 w.innerHTML='<div class="group"><label class="item">'+I('send')+'<span class="t"><b>'+t('Enter sends the message')+'</b><small>'+t('Shift + Enter makes a new line.')+'</small></span>'+sw('en',PREFS.enter)+'</label>'+
  '<label class="item">'+I('smile')+'<span class="t"><b>'+t('Big emoji')+'</b><small>'+t('Messages with only emoji are shown larger.')+'</small></span>'+sw('be',PREFS.bigemoji)+'</label>'+
  '<label class="item">'+I('sound')+'<span class="t"><b>'+t('Message sounds')+'</b></span>'+sw('snd2',PREFS.sounds)+'</label>'+
  '<label class="item">'+I('link')+'<span class="t"><b>'+t('Link previews')+'</b><small>'+t('Show a card with the title and picture of links you send. The preview is made when you send it and travels encrypted with the message.')+'</small></span>'+sw('lpv',PREFS.linkprev!==false)+'</label></div>'+
  '<div class="group"><button class="item" type="button" data-go="#/settings/appearance">'+I('palette')+'<span class="t"><b>'+t('Wallpaper and colours')+'</b></span>'+I('chev','chev')+'</button></div>';
 $('#en').onchange=e=>savePrefs({enter:e.target.checked});$('#be').onchange=e=>savePrefs({bigemoji:e.target.checked});$('#snd2').onchange=e=>savePrefs({sounds:e.target.checked});$('#lpv').onchange=e=>savePrefs({linkprev:e.target.checked})}

async function sPrivacy(w){await loadBlocks();await Promise.all([...S.blocks.keys()].map(user));
 w.innerHTML='<div class="group"><div class="gt">'+t('Encryption')+'</div><div class="item">'+I('lock')+'<span class="t"><b>'+t('End-to-end encrypted')+'</b><small>'+t('Your messages are locked on your device with a key only you and the people you talk to have. Not even Paul2 can read them. Calls go directly between devices and are encrypted too.')+'</small></span></div>'+
  '<div class="item">'+I('image')+'<span class="t"><b>'+t('Photos and videos')+'</b><small>'+t('Photos, videos, GIFs and stories are end-to-end encrypted too. Your device checks them for nudity before sending (nothing is uploaded for that check), and the receiver’s device blurs anything that looks like nudity.')+'</small></span></div>'+
  '<div class="item">'+I('key')+'<span class="t"><b>'+t('Your key lives on this device')+'</b><small>'+t('On a new device, type your backup PIN or link it to one you already use to bring your chats along. If you skip both, older messages can’t be read there.')+'</small></span></div></div>'+
  '<div class="group"><div class="gt">'+t('Read receipts')+'</div><label class="item">'+I('checks')+'<span class="t"><b>'+t('Send read receipts')+'</b><small>'+t('Coloured ticks ✓✓ show when your message was read. If you turn this off, people won’t see when you’ve read their messages, and you won’t see theirs. ✓ sent and ✓✓ delivered still show.')+'</small></span>'+sw('rcp',PREFS.receipts!==false)+'</label>'+
  '<label class="item">'+I('text')+'<span class="t"><b>'+t('Show when I’m typing')+'</b><small>'+t('Others see bouncing dots while you type. If you turn this off, you won’t see theirs either.')+'</small></span>'+sw('typ',PREFS.typing!==false)+'</label></div>'+
  '<div class="group"><div class="gt">'+t('Blocked')+' · '+S.blocks.size+'</div>'+([...S.blocks.entries()].map(([uid,bid])=>{const u=USERS.get(uid);return'<div class="item">'+av(u,'sm')+'<span class="t"><b>'+esc(uname(u))+'</b><small>'+esc(uhandle(u))+'</small></span><button class="btn sm ghost" type="button" data-ub="'+bid+'" data-u="'+uid+'">'+t('Unblock')+'</button></div>'}).join('')||'<div class="item"><span class="t"><small>'+t('You haven’t blocked anyone.')+'</small></span></div>')+'</div>'+
  '<div class="group"><button class="item" type="button" id="pp">'+I('doc')+'<span class="t"><b>'+t('Privacy policy')+'</b></span>'+I('chev','chev')+'</button><button class="item" type="button" id="rl">'+I('shield')+'<span class="t"><b>'+t('Rules')+'</b></span>'+I('chev','chev')+'</button></div>';
 w.querySelectorAll('[data-ub]').forEach(b=>b.onclick=()=>busy(b,async()=>{try{await Friends.unblock(b.dataset.ub);S.blocks.delete(b.dataset.u);sPrivacy(w)}catch(e){toast(e.message)}}));
 $('#rcp').onchange=e=>{savePrefs({receipts:e.target.checked});if(CUR)Conv.ticks()};
 $('#typ').onchange=e=>{savePrefs({typing:e.target.checked});if(!e.target.checked){Typing.m.clear();fillChats();if(CUR)Typing.paint(CUR.key)}};
 $('#pp').onclick=privacyDoc;$('#rl').onclick=rulesDoc}

function sLang(w){w.innerHTML='<div class="group">'+LANGS.map(([k,n])=>'<button class="item" type="button" data-l="'+k+'">'+I('globe')+'<span class="t"><b>'+n+'</b></span>'+(LANG===k?I('check'):'')+'</button>').join('')+'</div>';
 w.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{setLang(b.dataset.l);const a=$('#app');if(a)a.remove();shell();railMe();route();badges()})}

async function sHelp(w){const row=(a,b,ok)=>'<div class="item"><span class="t"><b>'+a+'</b><small>'+b+'</small></span>'+(ok===true?'<span class="tag" style="color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,transparent)">'+I('check','s')+'OK</span>':ok===false?'<span class="tag" style="color:var(--danger);background:color-mix(in srgb,var(--danger) 12%,transparent)">'+t('Problem')+'</span>':'')+'</div>';
 w.innerHTML='<div class="group"><div class="gt">'+t('Connection check')+'</div><div id="hc">'+row(t('Checking…'),'')+'</div><button class="item" type="button" id="hr">'+I('refresh')+'<span class="t"><b>'+t('Run the check again')+'</b></span></button></div>'+
  '<div class="group"><button class="item" type="button" id="rl2">'+I('shield')+'<span class="t"><b>'+t('Rules')+'</b></span>'+I('chev','chev')+'</button><button class="item" type="button" id="pp2">'+I('doc')+'<span class="t"><b>'+t('Privacy policy')+'</b></span>'+I('chev','chev')+'</button><button class="item" type="button" id="fb2">'+I('feedback')+'<span class="t"><b>'+t('Support')+'</b><small>'+t('Ask the moderators a question, or send feedback')+'</small></span><i class="fbdot" hidden></i>'+I('chev','chev')+'</button></div>'+
  '<p class="hint" style="text-align:center">Paul2 · '+t('No ads, ever.')+'</p>';
 $('#rl2').onclick=rulesDoc;$('#pp2').onclick=privacyDoc;$('#fb2').onclick=feedbackSheet;Sup.dot();$('#hr').onclick=()=>sHelp(w);
 const out=[];let srv=false;try{await req('/api/health');srv=true}catch(e){}out.push(row(t('Server'),srv?t('Reachable'):t('Can’t reach the server. Check your internet.'),srv));
 let live=null;if(srv){live=await new Promise(res=>{const tm=setTimeout(()=>{window._ping=null;res(false)},6000);window._ping=()=>{clearTimeout(tm);window._ping=null;res(true)};req('/api/p2/rt/test',{method:'POST'}).catch(e=>{clearTimeout(tm);res(e.status===404?'old':false)})})}
 out.push(row(t('Live updates'),live===true?t('New messages and calls arrive instantly.'):live==='old'?t('The server needs an update for this test.'):t('Not connected. Messages still arrive, but a little later. Reload the page if this stays.'),live==='old'?undefined:live===true));
 // ready = the server handed out a relay (turn:) address, not only the free STUN fallback
 let ice=0;try{const v=(await req('/api/p2/call/ice')).iceServers;ice=Array.isArray(v)&&v.some(s=>[].concat(s&&s.urls||[]).some(u=>/^turns?:/.test(u)))}catch(e){}out.push(row(t('Calls'),ice?t('Call relay ready, so calls also work on mobile data.'):t('The call relay isn’t answering. Calls may fail on some networks.'),!!ice));
 out.push(row(t('Microphone and camera'),navigator.mediaDevices?t('Your browser supports calls.'):t('This browser can’t make calls. Try Chrome, Safari or Firefox.'),!!navigator.mediaDevices));
 const ps=Push.state();out.push(row(t('Notifications'),ps==='on'?t('On'):ps==='blocked'?t('Your browser is blocking notifications for Paul2.'):ps==='ios'?t('Add Paul2 to your Home Screen first.'):t('Off'),ps==='on'?true:ps==='blocked'?false:undefined));
 if(ROUTE.id==='help'&&$('#hc'))$('#hc').innerHTML=out.join('')}

function rulesDoc(){sheet('<h3>'+I('shield')+' '+t('Rules')+'</h3><p>'+t('Paul2 is for everyone aged 13 and up. Keep it kind:')+'</p><ol>'+[t('No bullying, hate, threats or discrimination.'),t('No nudity, sex, violence or gross pictures.'),t('No spam, ads or scams.'),t('Don’t share private info like addresses or phone numbers, not even someone else’s.'),t('Only share pictures you’re allowed to share.'),t('Don’t pretend to be someone else.'),t('Nothing illegal.')].map(x=>'<li>'+x+'</li>').join('')+'</ol><p>'+t('Press and hold a message (or use ⋯) to report it. Moderators can remove content and ban accounts.')+'</p>',{wide:1})}
function privacyDoc(){sheet('<h3>'+I('doc')+' '+t('Privacy policy')+'</h3><p class="hint">'+t('Last updated: 10 December 2026')+'</p>'+
 [[t('What we store'),t('Your email, username, name, picture and bio; who your friends are; your groups; and your messages, photos, videos and stories in locked (encrypted) form. We also store a list of your calls (who and when, never what was said).')],
  ['Thaleon',t('Thaleon syncs your chat across devices using your Paul2 account. The server manages the encryption key for this chat.')],
  [t('What we can’t see'),t('The text of your messages. It is encrypted on your device and can only be opened by the people in the chat. Calls go directly between devices or through our relay, encrypted.')],
  [t('Photos and videos'),t('These are locked on your device before they are uploaded, so our server only stores scrambled files that only the people in the chat can open. Your device checks them for nudity before sending, and the receiver’s device blurs anything that looks like nudity. If someone reports a photo or video, their app sends it to our moderators. Photos and videos sent before 11 December 2026 were stored without end-to-end encryption.')],
  [t('Notifications'),t('If you turn them on, your browser gives us an address to send alerts to. Alerts never contain your message text.')],
  [t('Stories'),t('Stories are shown to the friends you have when you post them and are deleted after 24 hours. They are end-to-end encrypted for those friends.')],
  [t('Link previews'),t('When you send a link, our server fetches that page’s title and picture once, so your message can show a preview. The preview then travels encrypted inside your message. You can turn this off in Settings > Chats.')],
  [t('Read receipts'),t('We keep up to what time you have received and read each chat, never the messages themselves. You can turn read receipts off in Settings > Privacy.')],
  [t('No ads, no selling'),t('There are no ads and we never sell or share your data. Everything is stored on our own server in the EU (Helsinki).')],
  [t('Your choices'),t('You can download your data or delete your account at any time in Settings > Account & security.')],
  [t('Contact'),t('Questions? Use Send feedback in the app, or email us at')+' <a href="mailto:'+esc(CONTACT)+'">'+esc(CONTACT)+'</a>.']].map(([h,p])=>'<b style="display:block;margin:14px 0 4px">'+h+'</b><p style="margin:0;color:var(--text)">'+p+'</p>').join(''),{wide:1})}
