/* ================= Vega: quick answers (weather, sums, time, facts) ================= */
// The chat lives only on this device (localStorage). Each question goes to /api/p2/ai/ask on our own
// server, which answers it and keeps nothing.
const AIKEY='a:ai';
const SPARK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.34 10.03A7.6 7.6 0 1 1 13.97 4.66" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="12" r="2.7" fill="currentColor"/><circle cx="17.37" cy="6.63" r="1.55" fill="currentColor"/></svg>';
IC.calc='<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>';
const aiAv=cls=>'<span class="av ai '+(cls||'')+'">'+SPARK+'</span>';
const AI={wait:false,
 k:()=>'p2m-ai-'+meId(),
 all(){return LS.get(this.k())||[]},
 save(ms){LS.set(this.k(),ms.slice(-200))},
 push(m){const ms=this.all();ms.push(m);this.save(ms)},
 conv(){const ms=this.all(),last=ms[ms.length-1]||null;return{key:AIKEY,kind:'a',id:'ai',last,at:last?last.created:'',unread:0}},
 msg(from,text,x){return Object.assign({id:'ai'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),from,plain:text,re:null,created:pbDate(Date.now()).replace('Z','')+'Z',image:'',video:''},x||{})},
 me(){if(!USERS.has('ai'))USERS.set('ai',{id:'ai',name:'Vega',username:''})},
 list(){this.me();return{items:this.all().slice().reverse()}},
 sync(){const cv=this.conv();S.convs.set(AIKEY,cv);fillChats()},
 ideas:()=>[t('What’s the weather in Brussels today?'),t('What is 15 × 24?'),t('What’s the biggest country in the world?'),t('Name all the continents'),t('What time is it in Tokyo?')],
 hero(){return'<div class="aihero">'+aiAv('xl')+'<h2>Vega</h2><p>'+t('Ask quick questions, like you would search online.')+'</p><div class="aiideas">'+
  this.ideas().map(x=>'<button class="aiidea" type="button">'+esc(x)+'</button>').join('')+'</div></div>'},
 wireHero(root){root.querySelectorAll('.aiidea').forEach(b=>b.onclick=()=>this.send(b.textContent))},
 typing(on){const l=$('#mlist');if(!l)return;const x=$('#aityp');if(x)x.remove();if(on&&CUR&&CUR.kind==='a'){l.insertAdjacentHTML('beforeend','<div class="m first" id="aityp" aria-label="'+t('Vega is thinking…')+'"><span class="vav">'+aiAv('xs spin')+'</span><div class="b aityping"><span></span><span></span><span></span></div></div>')}},
 async send(text){const c=CUR;if(!c||c.kind!=='a')return;text=(text||'').trim();if(!text)return;
  if(!me().verified){toast(t('Confirm your email to send messages.'));return}
  if(this.wait){toast(t('One moment, Vega is still answering.'));return}
  const ta=$('#ta');if(ta&&ta.value.trim()===text){ta.value='';ta.dispatchEvent(new Event('input'))}
  const hist=this.all().filter(m=>!m.err).slice(-6).map(m=>({r:m.from==='ai'?'a':'u',t:m.plain||''}));
  const um=this.msg(meId(),text);this.push(um);c.msgs.push(um);this.wait=true;await Conv.paint();this.typing(true);Conv.bottom(true);this.sync();stat('ai-question','Asked Vega',1);
  let am;try{const r=await req('/api/p2/ai/ask',{body:{q:text,history:hist,lang:LANG}});am=this.msg('ai',r.text,{src:r.src||null,err:r.retry?1:0})}
  catch(e){am=this.msg('ai',e.status===404?t('Vega isn’t switched on yet. Try again a bit later.'):e.message,{err:1})}
  this.wait=false;this.push(am);if(CUR===c){c.msgs.push(am);await Conv.paint();Conv.bottom(true)}this.sync();blip('in')},
 info(){const s=sheet('<div style="display:flex;flex-direction:column;align-items:center;text-align:center">'+aiAv('xl')+'<h3 style="margin:12px 0 4px">Vega</h3><p class="hint" style="margin:0 0 14px">'+t('Quick answers')+'</p></div>'+
  '<div class="group">'+[['sun',t('Weather anywhere, today and tomorrow')],['calc',t('Sums and percentages')],['clock',t('The time in any city')],['globe',t('Quick facts: countries, history, science, words')]].map(([i,l])=>'<div class="item">'+I(i)+'<span class="t"><b style="font-weight:500">'+l+'</b></span></div>').join('')+'</div>'+
  '<p>'+t('Vega runs on our own server in the EU. It doesn’t save your questions, and this chat stays on this device.')+'</p>'+
  '<p class="hint">'+t('It can make mistakes, so check important things. Weather by Open-Meteo, facts helped by Wikipedia.')+'</p>'+
  '<div class="btns"><button class="btn dangerghost" type="button" id="aiclr">'+I('trash','s')+t('Clear this chat')+'</button></div>');
  $('#aiclr').onclick=async()=>{if(!await confirmBox(t('Clear this chat?'),t('All questions and answers are removed from this device.'),t('Clear'),{danger:1}))return;this.save([]);if(CUR&&CUR.kind==='a'){CUR.msgs=[];await Conv.paint()}this.sync();toast(t('Chat cleared'))}},
 del(id){this.save(this.all().filter(m=>m.id!==id));if(CUR&&CUR.kind==='a')Conv.remove(id);this.sync()}};
