// node messenger-src/tests/chess.cjs : checks the chess rules (move counts from known positions) and the game actions
const assert = require('assert');
const CR = require('../src/chess-rules.js');
function perft(st, d) { if (!d) return 1; let n = 0; for (const m of CR.legal(st)) n += perft(CR.play(st, m.uci), d - 1); return n; }
function fen(f) { const [p, t, c, e] = f.split(' '); const b = Array(64).fill(''); let r = 7, x = 0; for (const ch of p) { if (ch === '/') { r--; x = 0 } else if (/\d/.test(ch)) x += +ch; else { b[r * 8 + x] = ch; x++ } } return { b, turn: t, castle: c === '-' ? '' : c, ep: e === '-' ? -1 : CR.sqOf(e), half: 0, ply: 0, seen: {} }; }
assert.deepStrictEqual([1, 2, 3].map(d => perft(CR.start(), d)), [20, 400, 8902]);
assert.strictEqual(perft(fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'), 3), 97862);
assert.strictEqual(perft(fen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -'), 4), 43238);
assert.strictEqual(CR.status(CR.replay('f2f3 e7e5 g2g4 d8h4')), 'mate');
assert.strictEqual(CR.status(CR.replay('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')), 'repetition');
const g = { host: 'a', guest: 'b', tc: 60, inc: 2, state: 'open', created: 0, moves: '' };
assert.throws(() => CR.act(g, 'a', { a: 'answer', yes: true }, 1000), /Only the person/);
CR.act(g, 'b', { a: 'answer', yes: true, coin: true }, 1000);
assert.strictEqual(g.white, 'a');
CR.act(g, 'a', { a: 'move', m: 'e2e4', n: 0 }, 2000);
assert.throws(() => CR.act(g, 'a', { a: 'move', m: 'd2d4', n: 1 }, 2500), /not your turn/);
CR.act(g, 'b', { a: 'move', m: 'e7e5', n: 1 }, 5000);
CR.act(g, 'a', { a: 'move', m: 'g1f3', n: 2 }, 15000);
assert.strictEqual(g.wt, 52000);
assert.throws(() => CR.act(g, 'a', { a: 'flag' }, 20000), /still time/);
CR.act(g, 'a', { a: 'flag' }, 16000 + 61000);
assert.deepStrictEqual([g.state, g.result, g.reason], ['over', 'w', 'time']);
console.log('chess ok');
