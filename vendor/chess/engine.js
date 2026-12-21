'use strict';
/* Chess engine for games against Thaleon (first written for the Athena chess trainer). Runs in a Web Worker in the browser (and in Node for the tests).
   Alpha-beta search with quiescence, check extension and simple piece-square evaluation.
   Levels 1-6 go from beginner to club player by limiting depth and adding mistakes on purpose.
   Squares 0..63: a1=0, b1=1 ... h8=63 (same as chess-rules.js). Moves are UCI strings like "e2e4" or "e7e8q". */
const ENGINE=(()=>{
const P=1,N=2,B=3,R=4,Q=5,K=6;
const VAL=[0,100,320,330,500,900,0];
const MATE=100000,INF=1e9;
// Tomasz Michniewski's simplified evaluation tables, written from White's side with a8 first.
const T8={
 1:[0,0,0,0,0,0,0,0,50,50,50,50,50,50,50,50,10,10,20,30,30,20,10,10,5,5,10,25,25,10,5,5,0,0,0,20,20,0,0,0,5,-5,-10,0,0,-10,-5,5,5,10,10,-20,-20,10,10,5,0,0,0,0,0,0,0,0],
 2:[-50,-40,-30,-30,-30,-30,-40,-50,-40,-20,0,0,0,0,-20,-40,-30,0,10,15,15,10,0,-30,-30,5,15,20,20,15,5,-30,-30,0,15,20,20,15,0,-30,-30,5,10,15,15,10,5,-30,-40,-20,0,5,5,0,-20,-40,-50,-40,-30,-30,-30,-30,-40,-50],
 3:[-20,-10,-10,-10,-10,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,10,10,5,0,-10,-10,5,5,10,10,5,5,-10,-10,0,10,10,10,10,0,-10,-10,10,10,10,10,10,10,-10,-10,5,0,0,0,0,5,-10,-20,-10,-10,-10,-10,-10,-10,-20],
 4:[0,0,0,0,0,0,0,0,5,10,10,10,10,10,10,5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,0,0,0,5,5,0,0,0],
 5:[-20,-10,-10,-5,-5,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,5,5,5,0,-10,-5,0,5,5,5,5,0,-5,0,0,5,5,5,5,0,-5,-10,5,5,5,5,5,0,-10,-10,0,5,0,0,0,0,-10,-20,-10,-10,-5,-5,-10,-10,-20],
 6:[-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-20,-30,-30,-40,-40,-30,-30,-20,-10,-20,-20,-20,-20,-20,-20,-10,20,20,0,0,0,0,20,20,20,30,10,0,0,10,30,20],
 7:[-50,-40,-30,-20,-20,-30,-40,-50,-30,-20,-10,0,0,-10,-20,-30,-30,-10,20,30,30,20,-10,-30,-30,-10,30,40,40,30,-10,-30,-30,-10,30,40,40,30,-10,-30,-30,-10,20,30,30,20,-10,-30,-30,-30,0,0,0,0,-30,-30,-50,-30,-30,-30,-30,-30,-30,-50]
};
// PS[colour][type][square]: material + table, from that colour's point of view. Type 7 = king in the endgame.
const PS=[0,1].map(c=>[0,1,2,3,4,5,6,7].map(t=>{const a=new Int16Array(64);if(t)for(let s=0;s<64;s++){const r=s>>3,f=s&7,i=c?r*8+f:(7-r)*8+f;a[s]=(VAL[t===7?6:t]||0)+T8[t][i]}return a}));
// Move tables, so no square ever wraps around the board edge.
const sqs=[...Array(64).keys()],on=(f,r)=>f>=0&&f<8&&r>=0&&r<8;
const jumps=d=>sqs.map(s=>d.map(([a,b])=>[(s&7)+a,(s>>3)+b]).filter(([f,r])=>on(f,r)).map(([f,r])=>r*8+f));
const KN=jumps([[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]),KG=jumps([[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]]);
const DIRS=[[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,1],[1,-1],[-1,-1]];
const RAY=sqs.map(s=>DIRS.map(([a,b])=>{const out=[];let f=(s&7)+a,r=(s>>3)+b;while(on(f,r)){out.push(r*8+f);f+=a;r+=b}return out}));
// Zobrist keys (32 bit) to spot repeated positions.
let seed=0x9e3779b9;const rnd=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0};
const ZP=[...Array(16)].map(()=>sqs.map(rnd)),ZC=[...Array(16)].map(rnd),ZE=[...Array(8)].map(rnd),ZS=rnd();
const name=s=>'abcdefgh'[s&7]+((s>>3)+1),sqOf=n=>'abcdefgh'.indexOf(n[0])+(n.charCodeAt(1)-49)*8;
const LET={P:1,N:2,B:3,R:4,Q:5,K:6};

function fromFen(fen){
 const [bd,turn,cas,ep,half]=String(fen||'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1').split(' ');
 const b=new Int8Array(64);let r=7,f=0;
 for(const ch of bd){if(ch==='/'){r--;f=0}else if(ch>='1'&&ch<='8')f+=+ch;else{const t=LET[ch.toUpperCase()];b[r*8+f]=t|(ch===ch.toUpperCase()?0:8);f++}}
 const pos={b,side:turn==='b'?1:0,castle:(cas||'').split('').reduce((n,c)=>n|({K:1,Q:2,k:4,q:8}[c]||0),0),ep:ep&&ep!=='-'?sqOf(ep):-1,half:+half||0,k:[0,0],stack:[],hist:[],hash:0};
 for(let s=0;s<64;s++)if((b[s]&7)===K)pos.k[b[s]>>3]=s;
 pos.hash=hashOf(pos);return pos
}
function hashOf(pos){let h=0;for(let s=0;s<64;s++)if(pos.b[s])h^=ZP[pos.b[s]][s];h^=ZC[pos.castle];if(pos.ep>=0)h^=ZE[pos.ep&7];if(pos.side)h^=ZS;return h>>>0}
function attacked(b,s,by){
 const f=s&7;
 if(by===0){if(f>0&&s-9>=0&&b[s-9]===P)return true;if(f<7&&s-7>=0&&b[s-7]===P)return true}
 else{if(f<7&&s+9<64&&b[s+9]===(P|8))return true;if(f>0&&s+7<64&&b[s+7]===(P|8))return true}
 const o=by?8:0;
 for(const t of KN[s])if(b[t]===(N|o))return true;
 for(const t of KG[s])if(b[t]===(K|o))return true;
 for(let d=0;d<8;d++){for(const t of RAY[s][d]){const p=b[t];if(!p)continue;if((p>>3)===by){const ty=p&7;if(ty===Q||(d<4?ty===R:ty===B))return true}break}}
 return false
}
const inCheck=pos=>attacked(pos.b,pos.k[pos.side],pos.side^1);
function gen(pos,caps){
 const b=pos.b,me=pos.side,out=[],add=(f,t,pr,fl)=>out.push({f,t,pc:b[f],cap:fl===1?(P|(me?0:8)):b[t],pr:pr||0,fl:fl||0,sc:0});
 const promo=(f,t)=>{if(caps){add(f,t,Q);return}for(const x of [Q,N,R,B])add(f,t,x)};
 for(let s=0;s<64;s++){
  const p=b[s];if(!p||(p>>3)!==me)continue;const ty=p&7;
  if(ty===P){
   const dir=me?-8:8,r=s>>3,last=me?0:7,first=me?6:1,fwd=s+dir;
   if(!b[fwd]){if((fwd>>3)===last)promo(s,fwd);else if(!caps){add(s,fwd);if(r===first&&!b[fwd+dir])add(s,fwd+dir)}}
   for(const df of [-1,1]){const f=(s&7)+df;if(f<0||f>7)continue;const t=fwd+df,q=b[t];
    if(q&&(q>>3)!==me){if((t>>3)===last)promo(s,t);else add(s,t)}else if(t===pos.ep&&!q)add(s,t,0,1)}
  }else if(ty===N||ty===K){
   for(const t of (ty===N?KN:KG)[s]){const q=b[t];if(!q){if(!caps)add(s,t)}else if((q>>3)!==me)add(s,t)}
   if(ty===K&&!caps){
    const o=me?56:0,them=me^1,cr=pos.castle>>(me*2);
    if(s===o+4){
     if(cr&1&&!b[o+5]&&!b[o+6]&&b[o+7]===(R|(me*8))&&!attacked(b,o+4,them)&&!attacked(b,o+5,them)&&!attacked(b,o+6,them))add(s,o+6,0,2);
     if(cr&2&&!b[o+3]&&!b[o+2]&&!b[o+1]&&b[o]===(R|(me*8))&&!attacked(b,o+4,them)&&!attacked(b,o+3,them)&&!attacked(b,o+2,them))add(s,o+2,0,2)
    }
   }
  }else{
   const d0=ty===B?4:0,d1=ty===R?4:8;
   for(let d=d0;d<d1;d++)for(const t of RAY[s][d]){const q=b[t];if(!q){if(!caps)add(s,t);continue}if((q>>3)!==me)add(s,t);break}
  }
 }
 return out
}
const CMASK=sqs.map(s=>15^(s===0?2:s===7?1:s===56?8:s===63?4:s===4?3:s===60?12:0));
function make(pos,m){
 const b=pos.b,me=pos.side;let h=pos.hash;
 pos.stack.push([m,pos.castle,pos.ep,pos.half,pos.hash]);pos.hist.push(pos.hash);
 h^=ZP[m.pc][m.f];b[m.f]=0;
 if(m.fl===1){const cs=m.t+(me?8:-8);h^=ZP[b[cs]][cs];b[cs]=0}
 else if(m.cap)h^=ZP[m.cap][m.t];
 const np=m.pr?(m.pr|(me*8)):m.pc;b[m.t]=np;h^=ZP[np][m.t];
 if(m.fl===2){const o=me?56:0,[rf,rt]=m.t>m.f?[o+7,o+5]:[o,o+3],rk=b[rf];b[rf]=0;b[rt]=rk;h^=ZP[rk][rf]^ZP[rk][rt]}
 if((m.pc&7)===K)pos.k[me]=m.t;
 h^=ZC[pos.castle];pos.castle&=CMASK[m.f]&CMASK[m.t];h^=ZC[pos.castle];
 if(pos.ep>=0)h^=ZE[pos.ep&7];
 pos.ep=(m.pc&7)===P&&Math.abs(m.t-m.f)===16?(m.f+m.t)>>1:-1;if(pos.ep>=0)h^=ZE[pos.ep&7];
 pos.half=(m.pc&7)===P||m.cap?0:pos.half+1;
 pos.side^=1;h^=ZS;pos.hash=h>>>0
}
function unmake(pos){
 const [m,castle,ep,half,hash]=pos.stack.pop();pos.hist.pop();
 const b=pos.b;pos.side^=1;const me=pos.side;
 b[m.f]=m.pc;
 if(m.fl===1){b[m.t]=0;b[m.t+(me?8:-8)]=m.cap}else b[m.t]=m.cap;
 if(m.fl===2){const o=me?56:0,[rf,rt]=m.t>m.f?[o+7,o+5]:[o,o+3];b[rf]=b[rt];b[rt]=0}
 if((m.pc&7)===K)pos.k[me]=m.f;
 pos.castle=castle;pos.ep=ep;pos.half=half;pos.hash=hash
}
const uci=m=>name(m.f)+name(m.t)+(m.pr?'xpnbrq'[m.pr]:'');
function legalMoves(pos){const out=[];for(const m of gen(pos,false)){make(pos,m);if(!attacked(pos.b,pos.k[pos.side^1],pos.side))out.push(m);unmake(pos)}return out}
function playUci(pos,u){const m=legalMoves(pos).find(x=>uci(x)===u);if(!m)throw Error('illegal '+u);make(pos,m);return m}
function load(fen,moves){const pos=fromFen(fen);for(const u of moves||[])playUci(pos,u);pos.stack=[];return pos}

/* ---------- evaluation (centipawns, from the side to move) ---------- */
function evaluate(pos){
 const b=pos.b;let mat=[0,0],minor=[0,0],queens=0,pawns=[0,0],s,score=0;
 for(s=0;s<64;s++){const p=b[s];if(!p)continue;const c=p>>3,t=p&7;if(t===Q)queens++;if(t===N||t===B)minor[c]++;if(t===P)pawns[c]++;if(t!==K&&t!==P)mat[c]+=VAL[t]}
 const end=queens===0||(mat[0]+mat[1]<=2600);
 for(s=0;s<64;s++){const p=b[s];if(!p)continue;const c=p>>3,t=p&7;const v=PS[c][t===K&&end?7:t][s];score+=c?-v:v}
 // Bishop pair, and mop-up: with a lone king, push it to the edge and bring the other king close.
 for(const c of [0,1])if(minor[c]>=2&&b.some((p,i)=>p===(B|(c*8))))score+=(c?-1:1)*(countB(b,c)>=2?30:0);
 for(const c of [0,1]){const o=c^1;if(mat[o]===0&&pawns[o]===0&&mat[c]>=500){const ek=pos.k[o],mk=pos.k[c];const cd=Math.max(3-(ek&7),(ek&7)-4)+Math.max(3-(ek>>3),(ek>>3)-4);
  const kd=Math.abs((ek&7)-(mk&7))+Math.abs((ek>>3)-(mk>>3));score+=(c?-1:1)*(10*cd+4*(14-kd))}}
 return pos.side?-score:score
}
function countB(b,c){let n=0;for(let s=0;s<64;s++)if(b[s]===(B|(c*8)))n++;return n}

/* ---------- search ---------- */
const STOP={};
let nodes=0,deadline=Infinity,killers=[],rootBest=null,pvFirst=null;
function order(ms,ply){
 for(const m of ms){m.sc=0;if(pvFirst&&ply===0&&m.f===pvFirst.f&&m.t===pvFirst.t&&m.pr===pvFirst.pr)m.sc=1e6;else if(m.cap)m.sc=1e5+10*VAL[m.cap&7]-VAL[m.pc&7];else if(m.pr)m.sc=9e4;
  else{const k=killers[ply];if(k&&k[0]&&k[0].f===m.f&&k[0].t===m.t)m.sc=8e4;else if(k&&k[1]&&k[1].f===m.f&&k[1].t===m.t)m.sc=7e4}}
 ms.sort((a,b)=>b.sc-a.sc)
}
function repeated(pos){const h=pos.hash,H=pos.hist;for(let i=H.length-2,n=0;i>=0&&n<pos.half;i-=2,n+=2)if(H[i]===h)return true;return false}
function qs(pos,alpha,beta,ply){
 if((++nodes&2047)===0&&Date.now()>deadline)throw STOP;
 const stand=evaluate(pos);if(stand>=beta)return stand;if(stand>alpha)alpha=stand;if(ply>40)return stand;
 const ms=gen(pos,true);order(ms,99);
 for(const m of ms){make(pos,m);if(attacked(pos.b,pos.k[pos.side^1],pos.side)){unmake(pos);continue}
  const sc=-qs(pos,-beta,-alpha,ply+1);unmake(pos);if(sc>=beta)return sc;if(sc>alpha)alpha=sc}
 return alpha
}
function search(pos,depth,alpha,beta,ply){
 if((++nodes&2047)===0&&Date.now()>deadline)throw STOP;
 if(ply&&(pos.half>=100||repeated(pos)))return 0;
 const chk=inCheck(pos);if(chk&&ply<30)depth++;
 if(depth<=0)return qs(pos,alpha,beta,ply);
 const ms=gen(pos,false);order(ms,ply);let legal=0,best=-INF;
 for(const m of ms){
  make(pos,m);if(attacked(pos.b,pos.k[pos.side^1],pos.side)){unmake(pos);continue}legal++;
  const sc=-search(pos,depth-1,-beta,-alpha,ply+1);unmake(pos);
  if(sc>best){best=sc;if(ply===0)rootBest=m;if(sc>alpha){alpha=sc;if(sc>=beta){if(!m.cap){const k=killers[ply]=killers[ply]||[];if(!k[0]||k[0].f!==m.f||k[0].t!==m.t){k[1]=k[0];k[0]=m}}break}}}
 }
 if(!legal)return chk?-MATE+ply:0;
 return best
}
// Best move by iterative deepening until the depth or the time runs out.
function think(pos,maxDepth,ms){
 nodes=0;deadline=Date.now()+ms;killers=[];pvFirst=null;let best=null,score=0,depth=0;
 for(let d=1;d<=maxDepth;d++){
  try{rootBest=null;const sc=search(pos,d,-INF,INF,0);if(rootBest){best=rootBest;score=sc;depth=d;pvFirst=best}if(Math.abs(sc)>MATE-200)break}
  catch(e){if(e!==STOP)throw e;break}
 }
 if(!best){const l=legalMoves(pos);best=l[0]||null}
 return {m:best,score,depth,nodes}
}
// Score of every legal move (full window), for weaker levels and for game reviews.
function rootScores(pos,depth,ms=60000){
 nodes=0;deadline=Date.now()+ms;killers=[];pvFirst=null;
 const out=[];for(const m of legalMoves(pos)){make(pos,m);let sc;try{sc=-search(pos,depth-1,-INF,INF,1)}finally{unmake(pos)}out.push({m,sc})}
 return out.sort((a,b)=>b.sc-a.sc)
}
// Levels: depth, random noise on each move's score, and a chance of a real mistake.
const LEVELS=[null,{d:1,noise:150,blunder:.25,margin:500},{d:2,noise:90,blunder:.12,margin:300},{d:2,noise:40,blunder:.05,margin:180},{d:3,noise:20,blunder:.02,margin:120},{d:4,ms:1500,noise:6},{d:6,ms:2500,noise:0}];
const RATING=[0,450,800,1050,1300,1550,1800];
function best(fen,moves,level=3,rand=Math.random){
 const pos=load(fen,moves),L=LEVELS[Math.min(6,Math.max(1,level|0))];
 if(!legalMoves(pos).length)return {uci:'',score:0};
 if(L.ms){const r=think(pos,L.d,L.ms);
  // a little variety in the opening, so games are not all the same
  if((moves||[]).length<8&&L.noise){const all=rootScores(pos,2,800).filter(x=>x.sc>=r.score-L.noise*2);const pick=all[Math.floor(rand()*all.length)];if(pick)return {uci:uci(pick.m),score:pick.sc}}
  return {uci:uci(r.m),score:r.score,depth:r.depth}}
 const all=rootScores(pos,L.d);
 if(rand()<L.blunder){const ok=all.filter(x=>x.sc>all[0].sc-L.margin&&x.sc>-MATE+500);const pick=ok[Math.floor(rand()*ok.length)];if(pick)return {uci:uci(pick.m),score:pick.sc}}
 let top=all[0],bs=-INF;for(const x of all){const v=x.sc+(rand()*2-1)*L.noise;if(v>bs){bs=v;top=x}}
 return {uci:uci(top.m),score:top.sc}
}
// Review one side's moves: for each move, the best move, how much the played move lost, and what went wrong.
function analyse(fen,moves,side,depth=3,onStep){
 const pos=fromFen(fen),out=[],clip=v=>Math.max(-1500,Math.min(1500,v));
 for(let i=0;i<moves.length;i++){
  if(pos.side===side){
   const all=rootScores(pos,depth),played=all.find(x=>uci(x.m)===moves[i]);
   if(played){const top=all[0],loss=Math.max(0,clip(top.sc)-clip(played.sc));const r={i,best:uci(top.m),bestScore:top.sc,score:played.sc,loss};
    if(loss>=50&&uci(top.m)!==moves[i]){
     r.bestCap=top.m.cap&7;r.bestMate=top.sc>MATE-200?Math.ceil((MATE-top.sc)/2):0;
     make(pos,played.m);const rep=think(pos,2,1500);if(rep.m){r.reply=uci(rep.m);r.replyCap=rep.m.cap&7;r.allowsMate=played.sc<-MATE+200?Math.ceil((MATE+played.sc)/2):0}unmake(pos)}
    out.push(r)}
   onStep?.(i+1,moves.length)
  }
  playUci(pos,moves[i])
 }
 return out
}
// Average loss per move (capped) -> rough rating. Few moves = less sure.
const TABLE=[[20,2100],[35,1800],[50,1550],[70,1300],[100,1050],[150,800],[250,500]];
function ratingOf(rows){
 if(!rows.length)return 800;
 const acpl=rows.reduce((n,r)=>n+Math.min(r.loss,600),0)/rows.length;
 for(let i=0;i<TABLE.length;i++){const [a,r]=TABLE[i];if(acpl<=a){if(!i)return r;const [pa,pr]=TABLE[i-1];return Math.round((pr+(r-pr)*(acpl-pa)/(a-pa))/10)*10}}
 return 400
}
const levelFor=r=>r<650?1:r<950?2:r<1200?3:r<1450?4:r<1700?5:6;
function perft(pos,d){if(!d)return 1;let n=0;for(const m of legalMoves(pos)){make(pos,m);n+=perft(pos,d-1);unmake(pos)}return n}
return {fromFen,load,legalMoves,uci,best,analyse,ratingOf,levelFor,RATING,perft,evaluate,think,MATE};
})();

if(typeof module!=='undefined'&&module.exports)module.exports=ENGINE;
else self.onmessage=e=>{
 const q=e.data||{};let r;
 try{
  if(q.cmd==='best')r=ENGINE.best(q.fen,q.moves,q.level);
  else if(q.cmd==='analyse'){const rows=ENGINE.analyse(q.fen,q.moves,q.side,q.depth||3,(a,b)=>self.postMessage({id:q.id,progress:a/b}));r={rows,rating:ENGINE.ratingOf(rows)}}
  else if(q.cmd==='check'){const pos=ENGINE.load(q.fen,q.moves);r={score:ENGINE.think(pos,q.depth||4,q.ms||1500).score}}
  else r={error:'cmd'}
 }catch(err){r={error:String(err.message||err)}}
 self.postMessage({id:q.id,...r})
};
