/* ================= log in, sign up, two-step code ================= */
function authScreen(mode,o={}){stat('/'+mode);let el=$('#auth');if(!el){el=document.createElement('div');el.id='auth';el.className='auth';document.body.appendChild(el)}
 const langSel='<div class="langsel"><select id="al" aria-label="'+t('Language')+'">'+LANGS.map(([k,n])=>'<option value="'+k+'"'+(k===LANG?' selected':'')+'>'+n+'</option>').join('')+'</select></div>';
 const head=(h,p)=>'<div class="logo">'+logo()+'</div><h1>'+h+'</h1><p class="lead">'+p+'</p>';
 // in the app from the App Store. The sign is Apple's own: iPhones and iPads have it as a letter
 const apple=x=>NAT.on?'<button class="gbtn apple" type="button" id="ap"><span class="aplogo">\uf8ff</span>'+t(x)+'</button>':'';
 let h='';
 if(mode==='login')h=head(wordmark(),t('Private chats and calls, news and Thaleon AI. No ads, ever.'))+
  apple('Continue with Apple')+'<button class="gbtn" type="button" id="gg">'+GOOGLE+t('Continue with Google')+'</button><div class="or">'+t('or')+'</div>'+
  '<form id="f" novalidate><label class="field"><span>'+t('Email or username')+'</span><input class="in" name="ident" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>'+
  '<label class="field"><span>'+t('Password')+'</span><input class="in" name="pw" type="password" autocomplete="current-password" required></label>'+
  '<div class="err" id="er">'+esc(o.error||'')+'</div><button class="btn wide" type="submit" id="go" style="margin-top:6px">'+t('Log in')+'</button></form>'+
  '<div class="switch"><button type="button" id="fp">'+t('Forgot password?')+'</button></div><div class="switch">'+t('New here?')+' <button type="button" id="su">'+t('Create an account')+'</button></div>';
 else if(mode==='signup')h='<button class="ibtn back" type="button" id="bk" aria-label="'+t('Back')+'">'+I('back')+'</button>'+head(t('Create your account'),t('Free, private, and no ads.'))+
  '<label class="check"><input type="checkbox" id="age"><span>'+t('I’m 13 or older and I accept the rules and the privacy policy.')+' <a href="#" id="rp">'+t('Read them')+'</a></span></label>'+
  apple('Sign up with Apple')+'<button class="gbtn" type="button" id="gg">'+GOOGLE+t('Sign up with Google')+'</button><div class="or">'+t('or with email')+'</div>'+
  '<form id="f" novalidate><label class="field"><span>'+t('Email')+'</span><input class="in" name="em" type="email" autocomplete="email" required></label>'+
  '<label class="field"><span>'+t('Username')+'</span><input class="in" name="un" maxlength="20" autocapitalize="off" spellcheck="false" placeholder="'+t('e.g. sam_23')+'" required><span class="hint">'+t('Letters, numbers and _ only. Friends find you with it.')+'</span></label>'+
  '<label class="field"><span>'+t('Password')+'</span><input class="in" name="pw" type="password" autocomplete="new-password" minlength="8" required><span class="hint">'+t('At least 8 characters.')+'</span></label>'+
  '<label class="field"><span>'+t('Invited by (optional)')+'</span><input class="in" name="inv" maxlength="21" autocapitalize="off" spellcheck="false" placeholder="@username" value="'+esc(Invite.pending().u?'@'+Invite.pending().u:'')+'"><span class="hint">'+t('The @username of the friend who told you about Nefima.')+'</span></label>'+
  '<div class="err" id="er"></div><button class="btn wide" type="submit" id="go">'+t('Create account')+'</button></form>';
 else if(mode==='forgot')h='<button class="ibtn back" type="button" id="bk" aria-label="'+t('Back')+'">'+I('back')+'</button>'+head(t('Reset your password'),t('We’ll email you a link to set a new password.'))+
  '<form id="f" novalidate><label class="field"><span>'+t('Email')+'</span><input class="in" name="em" type="email" autocomplete="email" required></label><div class="err" id="er"></div><button class="btn wide" type="submit" id="go">'+t('Send link')+'</button></form>';
 else if(mode==='mfa')h='<button class="ibtn back" type="button" id="bk" aria-label="'+t('Back')+'">'+I('back')+'</button>'+head(t('Two-step login'),o.email?t('We sent a 6-digit code to {e}.',{e:esc(o.email)}):t('Your account has two-step login. Enter your email and we’ll send you a code.'))+
  '<form id="f" novalidate>'+(o.email?'':'<label class="field"><span>'+t('Email')+'</span><input class="in" name="em" type="email" autocomplete="email" required></label>')+
  '<div id="cbox"'+(o.otpId?'':' class="hidden"')+'><label class="field"><span>'+t('Code')+'</span><input class="in code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="······"></label></div>'+
  '<div class="err" id="er">'+esc(o.error||'')+'</div><button class="btn wide" type="submit" id="go">'+(o.otpId?t('Log in'):t('Send code'))+'</button></form>'+(o.otpId?'<div class="switch"><button type="button" id="rs">'+t('Send a new code')+'</button></div>':'')+
  '<p class="hint" style="text-align:center;margin-top:14px">'+t('No email? Check your spam folder. The code works for 5 minutes.')+'</p>';
 else if(mode==='verify')h=head(t('Confirm your email'),t('We sent a link to {e}. Open it to confirm this email is yours, then come back here.',{e:'<b>'+esc((me()||{}).email||'')+'</b>'}))+
  '<button class="btn wide" type="button" id="vok">'+t('I’ve confirmed it')+'</button><div class="err" id="er"></div><button class="btn ghost wide" type="button" id="vre" style="margin-top:10px">'+t('Send the email again')+'</button>'+
  '<p class="hint" style="text-align:center;margin-top:14px">'+t('No email? Check your spam folder.')+'</p><div class="switch"><button type="button" id="vlo">'+t('Use another account')+'</button></div>';
 else if(mode==='sent')h=head(o.title,o.text)+'<button class="btn wide" type="button" id="bk">'+t('Back to log in')+'</button>';
 el.innerHTML=langSel+'<div class="card">'+h+(mode==='login'?'<p class="legal">'+t('By continuing you accept the rules and the privacy policy.')+' <a href="#" id="rp">'+t('Read them')+'</a></p>':'')+'</div>';
 $('#al').onchange=e=>{LANG=e.target.value;LS.set('p2m-lang',LANG);document.documentElement.lang=LANG;authScreen(mode,o)};
 const er=m=>{$('#er').textContent=m||''};
 const ageNeed=()=>{const a=$('#age'),c=a.closest('.check');er(t('Please confirm you’re 13 or older first.'));c.classList.add('need');try{c.scrollIntoView({block:'center',behavior:'smooth'})}catch(e){}try{a.focus({preventScroll:true})}catch(e){}a.onchange=()=>{c.classList.remove('need');er('')}};const bk=$('#bk');if(bk)bk.onclick=()=>authScreen('login');
 const rp=$('#rp');if(rp)rp.onclick=e=>{e.preventDefault();rulesDoc();setTimeout(()=>{const s=$('.sheet');if(s)s.insertAdjacentHTML('beforeend','<button class="btn ghost wide" type="button" id="ppx" style="margin-top:8px">'+t('Privacy policy')+'</button>');const p=$('#ppx');if(p)p.onclick=privacyDoc},0)};
 const gg=$('#gg');if(gg)gg.onclick=()=>{if(mode==='signup'&&!$('#age').checked)return ageNeed();if(mode==='signup')Invite.keep(f.inv.value);busy(gg,async()=>{try{await Auth.google(true)}catch(e){er(e.message)}})};
 const ap=$('#ap');if(ap)ap.onclick=()=>{if(mode==='signup'&&!$('#age').checked)return ageNeed();if(mode==='signup')Invite.keep(f.inv.value);busy(ap,async()=>{er('');try{const r=await Auth.apple(true);if(!r)return;if(r.mfaId)return authScreen('mfa',{mfaId:r.mfaId});if(r.error)return er(r.error);done(r.auth)}catch(e){er(e.message)}})};
 const f=$('#f');
 const done=a=>{setAuth(a);startApp(a.meta&&a.meta.isNew)};
 if(mode==='login'){$('#su').onclick=()=>authScreen('signup');$('#fp').onclick=()=>authScreen('forgot');
  f.onsubmit=e=>{e.preventDefault();let id=f.ident.value.trim();const pw=f.pw.value;if(!/.@/.test(id))id=id.replace(/^@/,'').toLowerCase();if(!id||!pw)return er(t('Fill in your email and password.'));
   busy($('#go'),async()=>{er('');try{done(await Auth.password(id,pw))}catch(x){if(x.data&&x.data.mfaId){const email=id.includes('@')?id:'';if(email){try{const r=await Auth.otpRequest(email);return authScreen('mfa',{mfaId:x.data.mfaId,email,otpId:r.otpId})}catch(y){return er(y.message)}}return authScreen('mfa',{mfaId:x.data.mfaId})}
    er(x.status===400?t('That email/username and password don’t match.'):x.message)}})}}
 if(mode==='signup')Invite.peek(f.inv);
 if(mode==='signup')f.onsubmit=e=>{e.preventDefault();if(!$('#age').checked)return ageNeed();const em=f.em.value.trim(),un=f.un.value.trim().toLowerCase().replace(/^@/,''),pw=f.pw.value;
  if(!/^\S+@\S+\.\S+$/.test(em))return er(t('That email doesn’t look right.'));if(!/^[a-z0-9_]{3,20}$/.test(un))return er(t('Usernames are 3 to 20 letters, numbers or _.'));if(pw.length<8)return er(t('Your password needs at least 8 characters.'));
  const inv=Invite.clean(f.inv.value);if(inv&&inv===un)return er(t('You can’t invite yourself.'));
  busy($('#go'),async()=>{er('');try{await Auth.signup({email:em,username:un,password:pw,passwordConfirm:pw,age_ok:true,name:'',inviter:inv?(Invite.pending().u===inv&&Invite.pending().c||inv):''});Invite.done();stat('signup','New account',1);try{await Auth.verify(em)}catch(x){}const a=await Auth.password(em,pw);done(Object.assign(a,{meta:{isNew:true}}))}
   catch(x){const d=x.data&&x.data.data||{};er(d.email?t('This email is already used. Try logging in.'):d.username?t('That username is taken. Try another one.'):x.message)}})};
 if(mode==='forgot')f.onsubmit=e=>{e.preventDefault();const em=f.em.value.trim();if(!em)return;busy($('#go'),async()=>{try{await Auth.reset(em);authScreen('sent',{title:t('Check your email'),text:t('If an account uses {e}, we sent it a link to set a new password.',{e:esc(em)})})}catch(x){er(x.message)}})};
 if(mode==='verify'){const ok=async()=>{await Auth.refresh();if(me()&&me().verified){startApp(o.isNew);return true}return false};
  $('#vok').onclick=()=>busy($('#vok'),async()=>{er('');if(!await ok())er(t('Not confirmed yet. Open the link in the email first.'))});
  $('#vre').onclick=()=>busy($('#vre'),async()=>{try{await Auth.verify(me().email);toast(t('Email sent. Check your inbox (and spam).'))}catch(x){er(x.message)}});
  $('#vlo').onclick=()=>setAuth(null);
  clearInterval(window._vt);window._vt=setInterval(async()=>{if(!$('#vok')){clearInterval(window._vt);return}if(!document.hidden&&await ok())clearInterval(window._vt)},5000)}
 if(mode==='mfa'){const rs=$('#rs');if(rs)rs.onclick=()=>busy(rs,async()=>{try{const r=await Auth.otpRequest(o.email);authScreen('mfa',Object.assign({},o,{otpId:r.otpId,error:''}));toast(t('New code sent'))}catch(x){er(x.message)}});
  f.onsubmit=e=>{e.preventDefault();busy($('#go'),async()=>{er('');try{
   if(!o.otpId){const em=o.email||f.em.value.trim();if(!em)return;const r=await Auth.otpRequest(em);return authScreen('mfa',Object.assign({},o,{email:em,otpId:r.otpId}))}
   const code=f.code.value.trim();if(!code)return;done(await Auth.otpLogin(o.otpId,code,o.mfaId))}catch(x){er(x.status===400?t('That code isn’t right or has expired.'):x.message)}})};
  const c=f.code||f.em;if(c)setTimeout(()=>c.focus(),50)}}
