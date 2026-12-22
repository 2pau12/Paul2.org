/* ================= invite friends -> Ambassador badge ================= */
// Each person has a link paul2.org/#/invite/<their id>. Someone who signs up with it, or types the
// inviter's @username at sign-up, counts once their email is confirmed. 2 of them = the badge.
// The server decides everything (p2_invites.pb.js); this only shows it.
const AMB=()=>'<span class="vb amb" title="'+t('Ambassador')+'" aria-label="'+t('Ambassador')+'"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.6" fill="currentColor"/><g fill="#fff"><circle cx="9.5" cy="9.3" r="2.65"/><path d="M4.8 16.7c.5-2.6 2.4-4.2 4.7-4.2s4.2 1.6 4.7 4.2z"/><circle cx="15.5" cy="9.9" r="2.15" opacity=".8"/><path d="M15.4 16.7c-.2-1.4-.8-2.6-1.6-3.4.5-.3 1-.4 1.7-.4 1.9 0 3.5 1.4 3.8 3.8z" opacity=".8"/></g></svg></span>';
const Invite={
 url:code=>'https://paul2.org/#/invite/'+code,
 clean:v=>String(v||'').trim().toLowerCase().replace(/^.*#\/invite\//,'').replace(/^@/,''),
 pending:()=>LS.get('p2m-inv')||{},
 keep(v){const c=Invite.clean(v),p=Invite.pending();if(!c)return LS.set('p2m-inv',null);LS.set('p2m-inv',p.u===c?p:{u:c})},
 done(){LS.set('p2m-inv',null)},
 // sign-up screen opened from a link: show who invited you
 async peek(inp){const p=Invite.pending();if(!p.c||p.u||!inp)return;try{const r=await req('/api/p2/invite/peek?c='+encodeURIComponent(p.c),{noAuth:1});LS.set('p2m-inv',{c:r.id,u:r.username});if(!inp.value)inp.value='@'+r.username}catch(e){LS.set('p2m-inv',null)}},
 me:()=>req('/api/p2/invite/me'),
 // live: a friend confirmed their email, or the badge just arrived
 async live(d){if(d.ambassador&&!me().ambassador){try{await Auth.refresh()}catch(e){}if(me().ambassador){toast(t('You’re an Ambassador now. Thanks for bringing friends!'));blip('in')}}
  if(ROUTE.view==='invite')invitePage($('#main'))}};

function inviteRow(cls){const amb=me()&&me().ambassador;
 return cls?'<button class="item" type="button" data-go="#/invite"><span class="av sm" style="background:#7c5cff">'+I('users')+'</span><span class="t"><b>'+t('Invite friends')+'</b><small>'+(amb?t('Share your invite link'):t('Invite 2 friends to get the Ambassador badge'))+'</small></span>'+I('chev','chev')+'</button>'
 :'<button class="row" type="button" data-go="#/invite"><span class="av" style="background:#7c5cff">'+I('users')+'</span><span class="mid"><span class="nm">'+t('Invite friends')+'</span><span class="sub wrap"><span>'+(amb?t('Share your invite link'):t('Invite 2 friends to get the Ambassador badge'))+'</span></span></span></button>'}

async function invitePage(el){
 const head='<header class="chead"><button class="ibtn back" type="button" data-go="#/contacts" aria-label="'+t('Back')+'">'+I('back')+'</button><span class="who"><b style="font-size:17px">'+t('Invite friends')+'</b></span></header>';
 if(!el.querySelector('.invp'))el.innerHTML=head+'<div class="pane invp"><div class="wrap">'+skeleton()+'</div></div>';
 let d;try{d=await Invite.me()}catch(e){if(ROUTE.view==='invite')el.innerHTML=head+'<div class="pane invp"><div class="wrap"><div class="blank">'+esc(e.message)+'</div></div></div>';return}
 if(ROUTE.view!=='invite')return;
 const u=me(),need=d.need||2,n=Math.min(d.n||0,need),amb=!!(d.ambassador||u.ambassador),url=Invite.url(d.code);
 const steps=Array.from({length:need},(_,i)=>'<i class="'+(i<n||amb?'on':'')+'"></i>').join('');
 const fr=(d.friends||[]);
 el.innerHTML=head+'<div class="pane invp"><div class="wrap">'+
  '<div class="invhero"><span class="invbig">'+AMB()+'</span><h2>'+(amb?t('You’re an Ambassador'):t('Get the Ambassador badge'))+'</h2>'+
  '<p>'+(amb?t('Everyone sees the badge next to your name. Thanks for bringing friends to Nefima.'):t('When 2 friends join Nefima with your invite, you get this badge next to your name.'))+'</p>'+
  (amb?'<div class="invme">'+av(u,'sm')+'<b class="vbn"><span class="vbt">'+esc(uname(u))+'</span>'+vb(u)+'</b></div>':
   '<div class="invprog" role="progressbar" aria-valuemin="0" aria-valuemax="'+need+'" aria-valuenow="'+n+'"><div class="invbar">'+steps+'</div><b>'+t('{n} joined',{n:n+'/'+need})+'</b></div>')+'</div>'+
  '<div class="group"><div class="gt">'+t('Your invite link')+'</div><div class="item invlink"><span class="t"><b>'+esc(url.replace('https://',''))+'</b><small>'+t('Friends can also type @{u} when they sign up.').replace('{u}',esc(u.username||''))+'</small></span></div>'+
  '<div class="invacts"><button class="btn" type="button" id="invsh">'+I('send','s')+t('Share link')+'</button><button class="btn ghost" type="button" id="invcp">'+I('copy','s')+t('Copy')+'</button></div></div>'+
  (fr.length?'<div class="group"><div class="gt">'+t('Friends you invited')+'</div>'+fr.map(f=>'<div class="item">'+av(USERS.get(f.id)||f,'sm')+'<span class="t"><b>'+esc(f.name||f.username)+'</b><small>'+(f.verified?'@'+esc(f.username):t('Waiting for them to confirm their email'))+'</small></span>'+(f.verified?'<span class="invok">'+I('check','s')+'</span>':'<span class="invwait">'+I('clock','s')+'</span>')+'</div>').join('')+'</div>':'')+
  '<p class="hint" style="margin:0 4px 24px">'+t('A friend counts once they’ve confirmed their email. You can’t invite yourself or an account that already exists.')+'</p>'+
  '</div></div>';
 $('#invcp').onclick=()=>navigator.clipboard&&navigator.clipboard.writeText(url).then(()=>toast(t('Copied')));
 const sh=$('#invsh'),msg=t('Join me on Nefima, I use it to chat and call. Sign up with my invite:');
 sh.onclick=async()=>{stat('invite-share','Shared an invite link',1);if(navigator.share){try{await navigator.share({title:'Nefima',text:msg,url})}catch(e){}}else if(navigator.clipboard){await navigator.clipboard.writeText(msg+' '+url);toast(t('Copied'))}}}
