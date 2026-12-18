// Athena chess trainer: engine move generation (perft), tactics and levels, opening lines, endgame drills.
// Run: node messenger-src/tests/athena-chess.cjs <folder with athena/chess-*.js>   (the files live inside p2server.tgz)
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const dir=process.argv[2]||'athena';
const E=require(path.resolve(dir,'chess-worker.js'));
const perft=(fen,d)=>E.perft(E.fromFen(fen),d);
// Known perft counts (chessprogramming.org)
assert.deepStrictEqual([1,2,3,4].map(d=>perft(undefined,d)),[20,400,8902,197281]);
assert.deepStrictEqual([1,2,3].map(d=>perft('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',d)),[48,2039,97862]);
assert.deepStrictEqual([1,2,3,4].map(d=>perft('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',d)),[14,191,2812,43238]);
assert.deepStrictEqual([1,2,3].map(d=>perft('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',d)),[6,264,9467]);
assert.deepStrictEqual([1,2,3].map(d=>perft('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',d)),[44,1486,62379]);
// The trainer's data, loaded the way the browser does it.
const ctx={window:{},setInterval:()=>0,console};vm.createContext(ctx);
for(const f of ['chess-rules.js','chess-pieces.js','chess.js'])vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),ctx,{filename:f});
const CH=ctx.window.athenaChess({T:s=>s,esc:s=>s,ic:()=>'',P:()=>({exams:[]}),save(){},draw(){},schedule(){},typeOf:e=>e.type,D:{today:()=>'2026-12-18'},notify(){}});
const CR=vm.runInContext('CR',ctx);
for(const o of CH.OPENINGS){assert.ok(CR.replay(o.moves),'opening '+o.id+' is legal');assert.strictEqual(o.moves.split(' ').length%2===0||o.side==='w'||o.side==='b',true)}
// Every starter tactic: the engine finds the solution, and it is legal.
for(const z of CH.STARTERS){const pos=E.fromFen(z.fen),r=E.think(pos,5,4000);assert.strictEqual(E.uci(r.m),z.best,'puzzle '+z.theme+' '+z.fen);assert.ok(CR.play(CH.crFrom(z.fen),z.best))}
// Endgame drills start legal and the engine can defend; FEN round trip.
for(const d of CH.DRILLS){const st=CH.crFrom(d.fen);assert.strictEqual(CH.fenOf(st).split(' ').slice(0,3).join(' '),d.fen.split(' ').slice(0,3).join(' '));assert.ok(CR.legal(st).length>0);assert.ok(E.best(d.fen,[],6).uci)}
// The engine at level 6 mates with king and queen against a lone king within the drill's limit.
{let fen='8/8/8/4k3/8/8/8/4K2Q w - - 0 1',moves=[],st=CH.crFrom(fen);
 for(let i=0;i<120&&!CR.status(st);i++){const u=E.best(fen,moves,6).uci;st=CR.play(st,u);moves.push(u)}
 assert.strictEqual(CR.status(st),'mate','engine mates K+Q v K, got '+CR.status(st)+' after '+moves.length);
 assert.ok(moves.length/2<=40,'mate within 40 moves: '+moves.length/2)}
// Levels: every level gives a legal move fast enough to play blitz.
for(let L=1;L<=6;L++){const t0=Date.now(),r=E.best(undefined,['e2e4','e7e5','g1f3'],L);assert.ok(CR.play(CR.replay('e2e4 e7e5 g1f3'),r.uci),'level '+L);assert.ok(Date.now()-t0<4000,'level '+L+' too slow')}
// Review: a hung queen is marked as a blunder and explained as a capture.
{const rows=E.analyse(undefined,['e2e4','e7e5','d1h5','b8c6','h5f7'],0,3);const q=rows.find(r=>r.i===4);assert.ok(q.loss>=300,'Qxf7?? loses the queen');assert.strictEqual(q.replyCap,5)}
// Rating table: fewer lost centipawns -> higher rating; level follows rating.
assert.ok(E.ratingOf([{loss:10}])>E.ratingOf([{loss:60}])&&E.ratingOf([{loss:60}])>E.ratingOf([{loss:200}]));
assert.deepStrictEqual([500,800,1100,1300,1600,2000].map(E.levelFor),[1,2,3,4,5,6]);
console.log('athena chess: ok perft, '+CH.STARTERS.length+' tactics, '+CH.OPENINGS.length+' openings, '+CH.DRILLS.length+' endgames');
