/* ---------- Chess against Thaleon (Paul2, Dec 21: "say Thaleon let's play chess and then play a game of chess against Thaleon") ----------
   "Hey Thaleon, let's play chess" (or typed in the Windows bar) opens the same board as chess with friends, with
   Thaleon as the other player. The game stays on this device: the same rules file plays the server's part here
   (CR.act), Thaleon's moves come from a small engine in a Web Worker (/vendor/chess/engine.js, first written for the
   Athena chess trainer). No clock. Four levels (Easy, Medium, Hard, Expert), a take-back, draws, a new game. */
const CW={
 en:{moved:'{m}.',notyours:'It’s not your move yet.',illegal:'{m} isn’t possible here.',which:'Which one: from {a} or from {b}?',hint:'Try {m}: from {f} to {t}.',played:'I played {m} for you.',wait:'It’s my move. One moment.',nogame:'Say “let’s play chess” first.',over:'This game is over. Say “let’s play chess” for a new one.',lvl:'Level',easy:'Easy',medium:'Medium',hard:'Hard',expert:'Expert',yourMove:'Your move.',thinking:'Thaleon is thinking…',nodraw:'Thaleon wants to play on.',
  white:'Let’s play! You have white, so it’s your move.',black:'Let’s play! You have black. I’ll start.',back:'Your game is still going. It’s your move.',backT:'Your game is still going.',
  newlvl:'Thaleon now plays at {l}.',fail:'Thaleon’s chess couldn’t start. Try again in a moment.'},
 nl:{moved:'{m}.',notyours:'Je bent nog niet aan zet.',illegal:'{m} kan hier niet.',which:'Welke: van {a} of van {b}?',hint:'Probeer {m}: van {f} naar {t}.',played:'Ik heb {m} voor je gespeeld.',wait:'Ik ben aan zet. Even geduld.',nogame:'Zeg eerst “laten we schaken”.',over:'Deze partij is voorbij. Zeg “laten we schaken” voor een nieuwe.',lvl:'Niveau',easy:'Makkelijk',medium:'Gemiddeld',hard:'Moeilijk',expert:'Expert',yourMove:'Jij bent aan zet.',thinking:'Thaleon denkt na…',nodraw:'Thaleon speelt liever door.',
  white:'Komaan! Jij hebt wit, dus jij begint.',black:'Komaan! Jij hebt zwart. Ik begin.',back:'Je partij loopt nog. Jij bent aan zet.',backT:'Je partij loopt nog.',
  newlvl:'Thaleon speelt nu op {l}.',fail:'Thaleons schaak kon niet starten. Probeer het zo opnieuw.'},
 fr:{moved:'{m}.',notyours:'Ce n’est pas encore à toi de jouer.',illegal:'{m} n’est pas possible ici.',which:'Laquelle : de {a} ou de {b} ?',hint:'Essaie {m} : de {f} à {t}.',played:'J’ai joué {m} pour toi.',wait:'C’est à moi de jouer. Un instant.',nogame:'Dis d’abord « jouons aux échecs ».',over:'Cette partie est finie. Dis « jouons aux échecs » pour en commencer une autre.',lvl:'Niveau',easy:'Facile',medium:'Moyen',hard:'Difficile',expert:'Expert',yourMove:'À toi de jouer.',thinking:'Thaleon réfléchit…',nodraw:'Thaleon préfère continuer.',
  white:'C’est parti ! Tu as les blancs, à toi de jouer.',black:'C’est parti ! Tu as les noirs. Je commence.',back:'Ta partie continue. À toi de jouer.',backT:'Ta partie continue.',
  newlvl:'Thaleon joue maintenant en {l}.',fail:'Les échecs de Thaleon n’ont pas pu démarrer. Réessaie dans un instant.'},
 de:{moved:'{m}.',notyours:'Du bist noch nicht am Zug.',illegal:'{m} geht hier nicht.',which:'Welche: von {a} oder von {b}?',hint:'Versuch {m}: von {f} nach {t}.',played:'Ich habe {m} für dich gespielt.',wait:'Ich bin am Zug. Einen Moment.',nogame:'Sag zuerst „lass uns Schach spielen“.',over:'Diese Partie ist vorbei. Sag „lass uns Schach spielen“ für eine neue.',lvl:'Stufe',easy:'Leicht',medium:'Mittel',hard:'Schwer',expert:'Experte',yourMove:'Du bist am Zug.',thinking:'Thaleon denkt nach…',nodraw:'Thaleon spielt lieber weiter.',
  white:'Los geht’s! Du hast Weiß, also bist du am Zug.',black:'Los geht’s! Du hast Schwarz. Ich fange an.',back:'Deine Partie läuft noch. Du bist am Zug.',backT:'Deine Partie läuft noch.',
  newlvl:'Thaleon spielt jetzt auf {l}.',fail:'Thaleons Schach konnte nicht starten. Versuch es gleich noch einmal.'},
 ro:{moved:'{m}.',notyours:'Nu e încă rândul tău.',illegal:'{m} nu se poate aici.',which:'Care: de pe {a} sau de pe {b}?',hint:'Încearcă {m}: de pe {f} pe {t}.',played:'Am jucat {m} pentru tine.',wait:'E rândul meu. O clipă.',nogame:'Spune mai întâi „hai să jucăm șah”.',over:'Partida s-a terminat. Spune „hai să jucăm șah” pentru una nouă.',lvl:'Nivel',easy:'Ușor',medium:'Mediu',hard:'Greu',expert:'Expert',yourMove:'E rândul tău.',thinking:'Thaleon se gândește…',nodraw:'Thaleon vrea să joace mai departe.',
  white:'Hai să jucăm! Ai albele, deci începi tu.',black:'Hai să jucăm! Ai negrele. Încep eu.',back:'Partida ta continuă. E rândul tău.',backT:'Partida ta continuă.',
  newlvl:'Thaleon joacă acum la nivelul {l}.',fail:'Șahul lui Thaleon n-a putut porni. Încearcă din nou imediat.'},
 it:{moved:'{m}.',notyours:'Non tocca ancora a te.',illegal:'{m} non è possibile qui.',which:'Quale: da {a} o da {b}?',hint:'Prova {m}: da {f} a {t}.',played:'Ho giocato {m} per te.',wait:'Tocca a me. Un attimo.',nogame:'Prima di’ “giochiamo a scacchi”.',over:'Questa partita è finita. Di’ “giochiamo a scacchi” per una nuova.',lvl:'Livello',easy:'Facile',medium:'Medio',hard:'Difficile',expert:'Esperto',yourMove:'Tocca a te.',thinking:'Thaleon sta pensando…',nodraw:'Thaleon preferisce continuare.',
  white:'Giochiamo! Hai il bianco, quindi tocca a te.',black:'Giochiamo! Hai il nero. Comincio io.',back:'La tua partita è ancora in corso. Tocca a te.',backT:'La tua partita è ancora in corso.',
  newlvl:'Ora Thaleon gioca a livello {l}.',fail:'Gli scacchi di Thaleon non sono partiti. Riprova tra un attimo.'}};
const cw=(k,o)=>{let s=(CW[LANG]||CW.en)[k]||CW.en[k]||k;for(const x in o||{})s=s.split('{'+x+'}').join(o[x]);return s};
const ThChess={ID:'thaleon',worker:null,n:0,wait:new Map(),busy:null,
 LEVELS:[[2,'easy'],[3,'medium'],[5,'hard'],[6,'expert']],
 key(){return 'p2m-th-chess-'+meId()},
 level(){const l=+LS.get('p2m-th-chess-lvl');return l>=1&&l<=6?l:3},
 levelName(l){l=l||this.level();const x=this.LEVELS.reduce((a,b)=>Math.abs(b[0]-l)<Math.abs(a[0]-l)?b:a);return cw(x[1])},
 user(){if(!USERS.has('thaleon'))USERS.set('thaleon',{id:'thaleon',name:'Thaleon',username:'thaleon'});return USERS.get('thaleon')},
 stored(){const g=LS.get(this.key());return g&&g.id==='thaleon'&&g.host===meId()?g:null},
 fresh(white){const now=Date.now(),me_=meId();
  return {id:'thaleon',local:1,host:me_,guest:'thaleon',white:white||(Math.random()<.5?me_:'thaleon'),tc:0,inc:0,state:'play',moves:'',hist:'',wt:1e12,bt:1e12,last:now,created:now,v:1,result:'',reason:'',draw:'',undo:''}},
 put(g){this.user();g.v=(g.v||0)+1;LS.set(this.key(),g);Chess.G.set('thaleon',g);return g},
 cur(){return Chess.G.get('thaleon')||this.stored()},
 // start or carry on: returns what Thaleon says
 start(o){o=o||{};if(o.level)LS.set('p2m-th-chess-lvl',o.level);
  let g=this.stored(),carry=!!(g&&g.state==='play'&&!o.fresh);
  if(!carry)g=this.fresh(o.white);
  this.put(g);go('#/chess/thaleon');setTimeout(()=>this.think(g),300);
  const mineW=g.white===meId(),st=CR.replay(g.moves),myTurn=st&&st.turn===(mineW?'w':'b');
  if(carry)return myTurn?cw('back'):cw('backT');
  return (mineW?cw('white'):cw('black'))+(o.level?' '+cw('newlvl',{l:this.levelName(o.level)}):'')},
 engine(q){if(!this.worker){this.worker=new Worker('/vendor/chess/engine.js?v=1');
   this.worker.onmessage=e=>{const d=e.data||{};if('progress' in d)return;const w=this.wait.get(d.id);if(w){this.wait.delete(d.id);w(d)}};
   this.worker.onerror=()=>{for(const w of this.wait.values())w({error:'load'});this.wait.clear();this.worker=null}}
  const id=++this.n;return new Promise(r=>{this.wait.set(id,r);this.worker.postMessage(Object.assign({id},q))})},
 // what you do on the board (move, take back, draw, resign): the rules check it here instead of on the server
 async act(body){const g=JSON.parse(JSON.stringify(this.cur()||this.fresh())),now=Date.now();
  CR.act(g,meId(),body,now);   // throws with a message for the person, like the server
  if(body.a==='undo'&&g.undo===meId()){this.busy=null;CR.act(g,'thaleon',{a:'undo',yes:true},now)}   // Thaleon always lets you take back
  if(body.a==='draw'&&g.draw===meId()){if(this.drawOk(g))CR.act(g,'thaleon',{a:'draw',yes:true},now);else{g.draw='';toast(cw('nodraw'))}}
  this.put(g);Chess.changed(g);setTimeout(()=>this.think(g),50);return g},
 // Thaleon's move: the engine thinks, then plays through the same rules
 async think(g){g=this.cur();if(!g||g.state!=='play')return;const st=CR.replay(g.moves);if(!st||st.turn!==CR.sideOf(g,'thaleon'))return;
  if(this.busy===g.moves)return;this.busy=g.moves;const t0=Date.now();
  let r;try{r=await this.engine({cmd:'best',fen:null,moves:g.moves?g.moves.split(' '):[],level:this.level()})}catch(e){r={error:1}}
  await new Promise(res=>setTimeout(res,Math.max(0,450-(Date.now()-t0))));
  if(this.busy===g.moves)this.busy=null;
  const now=this.cur();if(!now||now.moves!==g.moves||now.state!=='play')return;
  if(!r||!r.uci){if(r&&r.error)toast(cw('fail'));return}
  const x=JSON.parse(JSON.stringify(now));try{CR.act(x,'thaleon',{a:'move',m:r.uci,n:CR.plyOf(x)},Date.now())}catch(e){return}
  this.put(x);Chess.tock(x,r.uci);Chess.changed(x)},
 // Paul2 (Dec 21): "what's the best move?" / "make the best move" - only in a game against Thaleon itself.
 // Never for games against people, on any site or in Paul2 (that's cheating); desk.js refuses those.
 HINT:/\b(?:best move|good move|hint|tip|help me|what should i (?:play|do)|which move|beste zet|goede zet|hint|wat moet ik spelen|meilleur coup|bon coup|indice|que dois-je jouer|beste[nr]? zug|guten zug|tipp|was soll ich spielen|cea mai bună mutare|cea mai buna mutare|indiciu|ce să mut|mossa migliore|buona mossa|suggerimento|cosa devo giocare)\b/i,
 PLAYIT:/^(?:please\s+)?(?:make|play|do|doe|speel|zet|joue|fais|spiel|mach|fă|fa|joacă|joaca|gioca|fai)\b/i,
 inGame(){const g=this.stored();return !!(g&&g.state==='play')},
 async hint(text){const g=this.cur();if(!g)return cw('nogame');if(g.state!=='play')return cw('over');
  const st=CR.replay(g.moves),mine=CR.sideOf(g,meId());if(!st)return cw('nogame');if(st.turn!==mine)return cw('wait');
  if(!/^#\/chess\/thaleon/.test(location.hash))go('#/chess/thaleon');
  const r=await this.engine({cmd:'best',fen:null,moves:g.moves?g.moves.split(' '):[],level:6});if(!r||!r.uci)return cw('fail');
  const n=CR.play(st,r.uci),m=n&&n.san||r.uci,f=r.uci.slice(0,2),to=r.uci.slice(2,4);
  if(this.PLAYIT.test(String(text||'').trim())){const c=Chess.cur;if(c&&c.id==='thaleon'){c.hint=null;await Chess.move(r.uci)}else await this.act({a:'move',m:r.uci,n:CR.plyOf(g)});return cw('played',{m})}
  const c=Chess.cur;if(c&&c.id==='thaleon'){c.hint={f:CR.sqOf(f),t:CR.sqOf(to),at:g.moves};Chess.draw()}
  return cw('hint',{m,f,t:to})},
 // a draw only when Thaleon isn't ahead and the game has gone on a while
 drawOk(g){const st=CR.replay(g.moves);if(!st||CR.plyOf(g)<30)return false;const val={p:1,n:3,b:3,r:5,q:9};let w=0,b=0;
  for(const p of st.b){if(!p)continue;const v=val[p.toLowerCase()]||0;if(p===p.toUpperCase())w+=v;else b+=v}
  return (CR.sideOf(g,'thaleon')==='w'?w-b:b-w)<=0},
 // the board for a game against Thaleon: Thaleon's face, no call buttons, the level instead of a clock
 dress(){const c=Chess.cur,g=c&&Chess.G.get(c.id),el=$('#chz'),h=$('#chhead');if(!g||!g.local||!el)return;
  if(h){const who=h.querySelector('.who');if(who){const a=who.querySelector('.av,.sring');if(a&&!a.classList.contains('ai'))a.outerHTML=aiAv('sm');who.dataset.go='#/a/ai';const sm=who.querySelector('small');if(sm)sm.textContent=t('Chess')+' · '+this.levelName()}
   h.querySelectorAll('[data-call]').forEach(b=>b.remove());const bk=h.querySelector('.back');if(bk)bk.dataset.go='#/a/ai';const ch=$('#chchat');if(ch)ch.onclick=()=>go('#/a/ai')}
  const ts=CR.sideOf(g,'thaleon');el.querySelectorAll('.chp[data-side="'+ts+'"]').forEach(p=>{const a=p.querySelector('.av,.sring');if(a&&!a.classList.contains('ai'))a.outerHTML=aiAv('sm')});
  el.querySelectorAll('.chclk').forEach(x=>x.remove());
  if(c.hint&&c.hint.at!==g.moves)c.hint=null;
  if(c.hint)for(const q of [c.hint.f,c.hint.t])el.querySelector('#chb .sq[data-s="'+q+'"]')?.classList.add('chhint');
  const st=CR.replay(g.moves),note=el.querySelector('.chnote.soft span');
  if(g.state==='play'&&st){const mine=st.turn===CR.sideOf(g,meId());
   if(note)note.textContent=mine?cw('yourMove'):cw('thinking');
   else if(!el.querySelector('.chnote'))el.querySelector('.chacts')?.insertAdjacentHTML('beforebegin','<div class="chnote soft"><span>'+esc(mine?cw('yourMove'):cw('thinking'))+'</span></div>')}
  const acts=el.querySelector('.chacts');
  if(acts&&!el.querySelector('#chlvl')){acts.insertAdjacentHTML('afterend','<div class="chlvl"><span>'+esc(cw('lvl'))+'</span>'+seg('chlvl',this.LEVELS.map(([v,k])=>[v,cw(k)]),this.LEVELS.reduce((a,b)=>Math.abs(b[0]-this.level())<Math.abs(a[0]-this.level())?b:a)[0])+'</div>');
   wireSeg('chlvl',v=>{LS.set('p2m-th-chess-lvl',+v);toast(cw('newlvl',{l:this.levelName(+v)}));const sm=h&&h.querySelector('.who small');if(sm)sm.textContent=t('Chess')+' · '+this.levelName()})}},
 // "let's play chess", "play chess with me on hard", "laten we schaken", "jouons aux échecs", ...
 PLAY:/^(?:(?:hey |ok |okay )?(?:let'?s|lets|shall we|can we|could we|wanna|want to|do you want to|i want to|i'd like to|will you|would you)\s+)?(?:play|have)\s+(?:a\s+)?(?:game of\s+|round of\s+)?chess\b|^(?:start|new)\s+(?:a\s+)?(?:new\s+)?(?:game of\s+)?chess(?: game)?\b|^(?:laten we|zullen we|wil je|kunnen we|ik wil)\s+(?:een\s+)?(?:potje\s+|partijtje\s+)?schaken\b|^(?:speel|spelen)\s+(?:een\s+)?(?:potje\s+|partij\s+)?schaak\b|^schaken\b|^(?:on\s+)?(?:joue|jouons|jouer|fais|faisons)\s+(?:une\s+partie\s+)?(?:aux|d')\s*échecs\b|^(?:lass uns|wollen wir|willst du|ich will|spiel|spielen wir)\s+(?:eine\s+(?:partie\s+|runde\s+)?)?schach\b|^schach spielen\b|^(?:hai să|hai sa|să|sa|vreau să|vreau sa|joacă|joaca|jucăm|jucam)\s+(?:jucăm|jucam|joc|joci)?\s*(?:o\s+partidă\s+de\s+|o\s+partida\s+de\s+)?(?:șah|sah)\b|^(?:giochiamo|gioca|giocare|facciamo una partita)\s+(?:con me\s+)?a\s+scacchi\b/i,
 // ---------- your own move, said out loud (Paul2, Dec 21: "Hey Thaleon / BingBing, knight to c3") ----------
 // In any Paul2 game on screen where it's your move (against Thaleon or a friend): it's your move, Thaleon only plays
 // what you said. "knight to c3", "e4", "e2 to e4", "bishop takes f7", "castle kingside", "Nf3", in 6 languages.
 PIECE:[['N',/^(?:knight|night|knights|horse|paard|ridder|cavalier|springer|pferd|cal|calul|cavallo)$/],['B',/^(?:bishop|loper|fou|läufer|laufer|nebun|nebunul|alfiere)$/],
  ['R',/^(?:rook|tower|toren|tour|turm|turn|tură|tura|turnul|torre)$/],['Q',/^(?:queen|dame|koningin|reine|damă|dama|regină|regina|donna)$/],
  ['K',/^(?:king|koning|roi|könig|konig|rege|regele|re)$/],['P',/^(?:pawn|pion|pionul|bauer|pedone)$/]],
 NUMW:{one:1,two:2,three:3,four:4,for:4,five:5,six:6,seven:7,eight:8,een:1,'één':1,twee:2,drie:3,vier:4,vijf:5,zes:6,zeven:7,acht:8,un:1,deux:2,trois:3,quatre:4,cinq:5,six:6,sept:7,huit:8,eins:1,zwei:2,drei:3,'fünf':5,sechs:6,sieben:7,unu:1,doi:2,trei:3,patru:4,cinci:5,'șase':6,sase:6,'șapte':7,sapte:7,opt:8,uno:1,due:2,tre:3,quattro:4,cinque:5,sei:6,sette:7,otto:8},
 FILEW:{a:'a',ay:'a',be:'b',bee:'b',b:'b',c:'c',see:'c',sea:'c',ce:'c',d:'d',dee:'d',de:'d',e:'e',f:'f',ef:'f',eff:'f',g:'g',gee:'g',ge:'g',h:'h',age:'h',aitch:'h',ha:'h',ach:'h'},
 // the words -> squares like "c3" and pieces like "N"
 moveWords(text){let l=String(text||'').toLowerCase().replace(/[’`]/g,"'").replace(/[.,!?;:]/g,' ').replace(/-/g,' - ').replace(/\s+/g,' ').trim();
  l=l.replace(/^(?:hey |ok )?(?:thaleon|bing ?bing)\s*/,'').replace(/^(?:please |play |move |my move is |i play |i'll play |speel |zet |joue |spiel |zieh |mut |joacă |joaca |muta |gioca |muovi )/,'');
  const w=l.split(' ').filter(Boolean),out=[];
  for(let i=0;i<w.length;i++){const x=w[i],nx=w[i+1];
   if(/^[a-h][1-8]$/.test(x)){out.push(x);continue}
   const f=this.FILEW[x],n=nx&&(/^[1-8]$/.test(nx)?+nx:this.NUMW[nx]);
   if(f&&n&&n>=1&&n<=8){out.push(f+n);i++;continue}
   out.push(x)}
  return out},
 sayMove(text){const c=Chess.cur,g=c&&Chess.G.get(c.id);
  if(!g||g.state!=='play'||!/^#\/chess\//.test(location.hash))return null;
  const raw=String(text||'').trim(),l=raw.toLowerCase();
  if(this.HINT.test(l)||this.PLAY.test(l))return null;
  const st=CR.replay(g.moves);if(!st)return null;
  const ms=CR.legal(st),words=this.moveWords(raw),sq=words.filter(x=>/^[a-h][1-8]$/.test(x)),j=' '+words.join(' ')+' ';
  let cands=null,label=sq[0]||'';
  // the answer to "Which one: from b1 or from f3?"
  const wq=this.which;this.which=null;
  if(wq&&wq.moves===g.moves&&Date.now()<wq.until&&sq.length===1){const m=ms.find(x=>x.t===wq.to&&CR.sqName(x.f)===sq[0]&&(!x.p||x.p==='q'));if(m)cands=[m]}
  if(!cands){
  // castling
  const long=/\b(?:long|queen ?side|lange|grand|lung[aă]?|lungo|o o o)\b/.test(j),castle=/\b(?:castle[sd]?|castling|rokade|rocade|roque|rochade|rocad[aă]|rocada|arrocco|o o)\b/.test(j)||/^\s*o\s*-\s*o/.test(l)||/^0-0/.test(l);
  if(castle&&!sq.length){cands=ms.filter(m=>st.b[m.f].toUpperCase()==='K'&&Math.abs(m.t-m.f)===2&&(long?m.t<m.f:m.t>m.f));label=long?'O-O-O':'O-O'}
  else{
   // typed like "Nf3", "exd5", "e8=Q"
   const san=raw.replace(/[+#!?]/g,'').trim().match(/^([NBRQK])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([QRBNqrbn]))?$/);
   let piece=null;for(const x of words)for(const [P,re] of this.PIECE)if(re.test(x)&&!piece)piece=P;
   if(san){piece=san[1]||'P';sq.splice(0,sq.length,san[4]);if(san[2])sq.unshift(san[2]+(san[3]||''))}
   if(!sq.length)return null;
   if(!piece&&sq.length===1&&!/\b(?:to|takes|captures|naar|slaat|pakt|en|à|prend|nach|auf|schlägt|la|pe|ia|in|a|prende|mangia|move|zet|coup|zug|mutare|mossa)\b/.test(j)&&words.length>2)return null;   // "c3" alone is fine; a sentence with a square but no move words isn't a move
   const to=CR.sqOf(sq[sq.length-1]),from=sq.length>1&&sq[0].length===2?CR.sqOf(sq[0]):null,fromFile=sq.length>1&&sq[0].length===1?sq[0]:null;
   cands=ms.filter(m=>m.t===to&&(from==null||m.f===from)&&(!fromFile||'abcdefgh'[m.f&7]===fromFile)&&(!piece||st.b[m.f].toUpperCase()===piece));
   if(!piece&&from==null&&cands.length>1)cands=cands.filter(m=>st.b[m.f].toUpperCase()==='P').length===1?cands.filter(m=>st.b[m.f].toUpperCase()==='P'):cands;
   // "from b1" / "the g1 knight": a square said before "to"
   label=(piece&&piece!=='P'?piece:'')+sq[sq.length-1];
   const promo=/\b(?:knight|paard|cavalier|springer|cal|cavallo)\b/.test(j)&&piece!=='N'?'n':/\b(?:rook|toren|tour|turm|turn|torre)\b/.test(j)&&piece!=='R'?'r':/\b(?:bishop|loper|fou|läufer|nebun|alfiere)\b/.test(j)&&piece!=='B'?'b':'q';
   if(cands.some(m=>m.p))cands=cands.filter(m=>!m.p||m.p===(san&&san[5]?san[5].toLowerCase():promo))}}
  const mine=CR.sideOf(g,meId());
  if(st.turn!==mine)return cw('notyours');
  if(!cands.length)return cw('illegal',{m:label});
  const fs=[...new Set(cands.map(m=>m.f))];
  if(fs.length>1){this.which={to:cands[0].t,moves:g.moves,until:Date.now()+60000};return cw('which',{a:CR.sqName(fs[0]),b:CR.sqName(fs[1])})}
  const m=cands[0],n=CR.play(st,m.uci);
  if(c.id==='thaleon')c.hint=null;
  Chess.move(m.uci);
  return cw('moved',{m:n&&n.san||m.uci})},
 voice(text){const l=String(text||'').toLowerCase().replace(/[’`]/g,"'").trim();
  {const r=this.sayMove(text);if(r!=null)return r}
  if(this.HINT.test(l)&&this.inGame()&&(/^#\/chess\/thaleon/.test(location.hash)||/\b(?:chess|schaak|échecs|schach|șah|sah|scacchi|move|zet|coup|zug|mutare|mossa)\b/.test(l)))return this.hint(text);
  if(!this.PLAY.test(l)||/\bchess\s+(?:by|from|van|de|von|di)\b/.test(l))return null;   // "play Chess by Benny Andersson" is music
  if(!me())return null;
  let level=0;if(/\b(?:expert|hardest|very hard|as hard as|heel moeilijk|moeilijkst|très difficile|sehr schwer|foarte greu|difficilissim|esperto)\b/i.test(l))level=6;
  else if(/\b(?:hard|difficult|moeilijk|difficile|schwer|greu)\b/i.test(l))level=5;else if(/\b(?:medium|normal|gemiddeld|moyen|mittel|mediu|medio)\b/i.test(l))level=3;
  else if(/\b(?:easy|beginner|makkelijk|gemakkelijk|facile|débutant|leicht|anfänger|ușor|usor|principiante)\b/i.test(l))level=2;
  const fresh=/\b(?:new|another|again|opnieuw|nieuwe|nouvelle|encore|neue|nochmal|nou|altă|alta|nuova|ancora)\b/i.test(l);
  return this.start({level,fresh:fresh||!!level})}};
// hook the board up to the local game when its id is "thaleon"
(()=>{const C=Chess,_get=C.get.bind(C),_act=C.act.bind(C),_draw=C.draw.bind(C),_clocks=C.clocks.bind(C),_cmd=C.cmd.bind(C),_result=C.result.bind(C);
 C.get=async(id,fresh)=>{if(id!=='thaleon')return _get(id,fresh);ThChess.user();let g=ThChess.cur();if(!g)g=ThChess.put(ThChess.fresh());Chess.G.set('thaleon',g);setTimeout(()=>ThChess.think(g),400);return g};
 C.act=async(id,body)=>id==='thaleon'?ThChess.act(body):_act(id,body);
 C.draw=full=>{_draw(full);ThChess.dress()};
 C.clocks=()=>{const c=C.cur,g=c&&C.G.get(c.id);if(g&&g.local)return;return _clocks()};
 C.result=async g=>{if(g&&g.local)return;return _result(g)};
 C.cmd=async(k,btn)=>{const c=C.cur,g=c&&C.G.get(c.id);
  if(g&&g.local&&k==='again'){ThChess.start({fresh:true,white:g.white===meId()?'thaleon':meId()});C.cur&&(C.cur.hideOver=false);return}
  return _cmd(k,btn)};})();
