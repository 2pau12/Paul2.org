/* ================= chat backup with a PIN ================= */
// Your chat keys, locked with a PIN and kept on the server, so a new phone or computer can read everything
// after you log in and type the PIN (like Signal's PIN or WhatsApp's encrypted backup).
// PBKDF2 (1,000,000 rounds) turns the 4-digit PIN into two keys: "auth" proves the PIN to the server, "k" stays here.
// The backup is locked with k mixed with a "share" the server only gives out after the right PIN, made with a
// server secret that isn't in the database. So the server never gets the PIN or the chat key, a stolen copy of
// the database can't be used to guess PINs, and 10 wrong PINs in a row delete the backup.
const Backup={ITERS:1000000,
 ln:()=>'p2m-bk-'+meId(),   // {salt,iters,auth,k,share,fp}: lets this device keep the backup up to date without asking for the PIN again
 // {has,...} / null if the server doesn't do backups yet
 async info(){try{return await req('/api/p2/backup')}catch(e){return null}},
 async derive(pin,salt,iters){const C=crypto.subtle,base=await C.importKey('raw',new TextEncoder().encode(String(pin).normalize('NFKC')),'PBKDF2',false,['deriveBits']);
  const bits=new Uint8Array(await C.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unb64(salt),iterations:iters},base,512));return{auth:b64(bits.slice(0,32)),k:b64(bits.slice(32))}},
 // the lock key: HKDF of the PIN key and the server's share
 async key(k,share,use){const C=crypto.subtle,base=await C.importKey('raw',unb64(k),'HKDF',false,['deriveKey']),sh=new Uint8Array(String(share).match(/../g).map(h=>parseInt(h,16)));
  return C.deriveKey({name:'HKDF',hash:'SHA-256',salt:sh,info:new TextEncoder().encode('paul2-backup-v1')},base,{name:'AES-GCM',length:256},false,[use])},
 async lock(k,share,obj){const K=await this.key(k,share,'encrypt'),iv=crypto.getRandomValues(new Uint8Array(12));
  return{iv:b64(iv),ct:b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},K,new TextEncoder().encode(JSON.stringify(obj))))}},
 async unlock(k,share,iv,ct){const K=await this.key(k,share,'decrypt');return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv)},K,unb64(ct))))},
 keys(){const st=LS.get(Link.kn())||{};return{priv:st.priv,pub:st.pub,old:(st.old||[]).slice(0,16)}},
 fp:st=>[st.pub,...(st.old||[]).map(o=>o.pub)].join(','),
 has(){return !!(LS.get(this.ln())||{}).k},
 // make or replace the backup with a new PIN
 async set(pin){const st=this.keys();if(!st.priv)throw new Error(t('This device doesn’t have your chat key either.'));
  const {salt,share}=await req('/api/p2/backup/new',{method:'POST'}),d=await this.derive(pin,salt,this.ITERS),L=await this.lock(d.k,share,st);
  await req('/api/p2/backup',{body:{salt,iters:this.ITERS,auth:d.auth,iv:L.iv,ct:L.ct}});LS.set(this.ln(),{salt,iters:this.ITERS,auth:d.auth,k:d.k,share,fp:this.fp(st)})},
 // the keys in the backup (throws "Wrong PIN" with the tries left)
 async open(pin,info){const d=await this.derive(pin,info.salt,info.iters);let r;
  try{r=await req('/api/p2/backup/open',{body:{auth:d.auth}})}
  catch(e){if(e.status===403){const left=e.data&&e.data.left,x=new Error(left?t('Wrong PIN. {n} tries left.',{n:left}):t('Wrong PIN. The backup was deleted after 10 wrong tries.'));if(!left)x.gone=1;throw x}
   if(e.status===429)throw new Error(t('Too many tries. Wait an hour and try again.'));throw e}
  const st=await this.unlock(d.k,r.share,r.iv,r.ct);LS.set(this.ln(),{salt:info.salt,iters:info.iters,auth:d.auth,k:d.k,share:r.share,fp:''});return st},
 // put the backup's keys on this device, next to the ones it already has
 restore(bk){const cur=LS.get(Link.kn())||{},mine=me().pubkey,list=[{priv:bk.priv,pub:bk.pub},...(bk.old||[])].filter(o=>o&&o.priv&&o.pub);
  const now=cur.priv&&cur.pub===mine?cur:list.find(o=>o.pub===mine);
  if(now)Link.keep({priv:now.priv,pub:now.pub,old:list.filter(o=>o.pub!==now.pub)});
  else{const seen=new Set(),old=[];for(const o of [...list,...(cur.priv?[cur]:[]),...(cur.old||[])])if(o&&o.priv&&!seen.has(o.pub)){seen.add(o.pub);old.push({priv:o.priv,pub:o.pub})}LS.set(Link.kn(),{old:old.slice(0,16)})}
  E2E._k=null;E2E._o=null},
 // keep the backup up to date when this device's keys change
 async sync(){const b=LS.get(this.ln());if(!b||!b.k||!b.share)return;const st=this.keys();if(!st.priv||st.pub!==(me()||{}).pubkey)return;const fp=this.fp(st);if(fp===b.fp)return;
  try{const L=await this.lock(b.k,b.share,st);await req('/api/p2/backup',{body:{salt:b.salt,iters:b.iters,auth:b.auth,iv:L.iv,ct:L.ct}});b.fp=fp;LS.set(this.ln(),b)}catch(e){}},
 async off(){await req('/api/p2/backup',{method:'DELETE'});LS.set(this.ln(),null)},
 // ---- screens
 pinSheet(o){return new Promise(res=>{const s=sheet('<h3>'+esc(o.title)+'</h3><p class="hint" style="margin-top:0">'+esc(o.text)+'</p><form id="bkf" novalidate>'+
   '<label class="field"><span>'+t('PIN')+'</span><input class="in pin" id="bp1" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]*" maxlength="4" placeholder="••••"></label>'+
   (o.confirm?'<label class="field"><span>'+t('Type it again')+'</span><input class="in pin" id="bp2" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]*" maxlength="4" placeholder="••••"></label>':'')+
   '<div class="err" id="bker"></div><div class="btns">'+(o.extra||'')+'<button class="btn" type="submit" id="bkgo">'+esc(o.ok)+'</button></div></form>',{x:true});
  const f=$('#bkf'),er=m=>{$('#bker').textContent=m||''};setTimeout(()=>{const i=$('#bp1');if(i)i.focus()},60);
  const obs=new MutationObserver(()=>{if(!document.body.contains(s)){obs.disconnect();res(null)}});obs.observe(document.body,{childList:true,subtree:true});
  if(o.wire)o.wire(s);for(const i of s.querySelectorAll('.pin'))i.oninput=()=>{i.value=i.value.replace(/\D/g,'').slice(0,4);er('');if(i.value.length===4){const n=s.querySelectorAll('.pin');const j=[...n].indexOf(i);if(n[j+1]&&!n[j+1].value)n[j+1].focus()}};
  f.onsubmit=e=>{e.preventDefault();const p=$('#bp1').value;if(!/^\d{4}$/.test(p))return er(t('The PIN is 4 numbers.'));if(o.confirm&&p!==$('#bp2').value)return er(t('The two PINs aren’t the same.'));
   busy($('#bkgo'),async()=>{er('');try{await o.go(p);obs.disconnect();closeSheet();res(true)}catch(x){er(x.message)}})}})},
 async setup(){const ok=await this.pinSheet({title:t('Create a PIN'),text:t('Pick 4 numbers. Your chat keys are backed up, locked with this PIN. On a new phone or computer, log in and type it to see all your messages. Nefima can’t see or reset your PIN, so pick one you’ll remember.'),ok:t('Turn on backup'),confirm:1,go:p=>this.set(p)});
  if(ok)toast(t('Chat backup is on'));return ok},
 // this device doesn't know the PIN yet: unlock the backup (which also brings older messages here)
 async enter(info){const ok=await this.pinSheet({title:t('Enter your PIN'),text:t('Unlock your chat backup on this device. Messages from the backup become readable here, and the backup stays up to date.'),ok:t('Unlock'),
   extra:'<button class="btn ghost" type="button" id="bkfg">'+t('Forgot PIN?')+'</button>',
   wire:s=>{$('#bkfg').onclick=async()=>{closeSheet();if(await confirmBox(t('Make a new PIN?'),t('The old backup is replaced by the keys on this device. Older messages that only the old backup could open are lost.'),t('Make a new PIN'),{danger:1}))this.setup().then(()=>this.refresh())}},
   go:async p=>{const keys=await this.open(p,info);Backup.restore(keys);await E2E.key();await this.sync()}});
  if(ok){toast(t('Backup unlocked'));setTimeout(()=>location.reload(),900)}return ok},
 async change(){const ok=await this.pinSheet({title:t('Change PIN'),text:t('Pick 4 new numbers. Your old PIN stops working.'),ok:t('Save'),confirm:1,go:p=>this.set(p)});if(ok){toast(t('PIN changed'));this.refresh()}},
 refresh(){const g=$('#bkgrp');if(g&&g.parentNode)sDevices(g.parentNode)},
 // asked once per device, a little after the app opens
 async nudge(){if(this.has()||LS.get('p2m-bknudge-'+meId())||Link.needed())return;const info=await this.info();if(!info||info.has)return;
  setTimeout(()=>{if($('.scrim')||$('#linkov')||$('#auth'))return;LS.set('p2m-bknudge-'+meId(),1);
   const s=sheet('<div style="text-align:center">'+I('key')+'</div><h3 style="text-align:center">'+t('Never lose your chats')+'</h3><p>'+t('Create a 4-digit PIN to back up your chat keys. When you get a new phone or computer, log in and type your PIN to see all your messages.')+'</p>'+
    '<div class="btns"><button class="btn ghost" type="button" id="bkno">'+t('Not now')+'</button><button class="btn" type="button" id="bkyes">'+t('Create a PIN')+'</button></div>');
   $('#bkno').onclick=closeSheet;$('#bkyes').onclick=()=>{closeSheet();this.setup()}},2500)}};
