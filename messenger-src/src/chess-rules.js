/* ---------- chess rules (shared: the app, the fake server and the real server hook use this same file) ---------- */
// Squares 0..63: a1=0, b1=1 ... h8=63. White pieces are upper case (PNBRQK), black lower case.
// Moves are written like "e2e4" or "e7e8q" (promotion). A game is the list of moves from the start.
// Kept to plain ES2015 so it runs inside PocketBase (goja) too.
var CR = (function () {
  var N = [-17, -15, -10, -6, 6, 10, 15, 17], K = [-9, -8, -7, -1, 1, 7, 8, 9];
  var DIAG = [-9, -7, 7, 9], ORTH = [-8, -1, 1, 8];
  function fileOf(s) { return s & 7; }
  function rankOf(s) { return s >> 3; }
  function sqName(s) { return 'abcdefgh'[s & 7] + ((s >> 3) + 1); }
  function sqOf(n) { return 'abcdefgh'.indexOf(n[0]) + (n.charCodeAt(1) - 49) * 8; }
  function isW(p) { return p && p === p.toUpperCase(); }
  function colorOf(p) { return !p ? '' : isW(p) ? 'w' : 'b'; }
  // one step from s in direction d, or -1 when it falls off the board (also stops a1->h1 wrap)
  function step(s, d) {
    var t = s + d;
    if (t < 0 || t > 63) return -1;
    if (Math.abs(fileOf(t) - fileOf(s)) > 2) return -1;
    return t;
  }
  function start() {
    var b = [], back = 'RNBQKBNR', i;
    for (i = 0; i < 64; i++) b.push('');
    for (i = 0; i < 8; i++) { b[i] = back[i]; b[8 + i] = 'P'; b[48 + i] = 'p'; b[56 + i] = back[i].toLowerCase(); }
    var st = { b: b, turn: 'w', castle: 'KQkq', ep: -1, half: 0, ply: 0, seen: {} };
    st.seen[key(st)] = 1;
    return st;
  }
  function key(st) { return st.b.map(function (p) { return p || '.'; }).join('') + st.turn + st.castle + st.ep; }
  function attacked(b, s, by) {
    // is square s attacked by colour `by`?
    var i, t, p;
    for (i = 0; i < 8; i++) { t = step(s, N[i]); if (t >= 0 && b[t] === (by === 'w' ? 'N' : 'n')) return true; }
    for (i = 0; i < 8; i++) { t = step(s, K[i]); if (t >= 0 && b[t] === (by === 'w' ? 'K' : 'k')) return true; }
    var pd = by === 'w' ? [-9, -7] : [7, 9];
    for (i = 0; i < 2; i++) { t = step(s, pd[i]); if (t >= 0 && b[t] === (by === 'w' ? 'P' : 'p')) return true; }
    var lines = [[DIAG, 'BQ'], [ORTH, 'RQ']];
    for (var L = 0; L < 2; L++) {
      var ds = lines[L][0], ok = lines[L][1];
      for (i = 0; i < 4; i++) {
        t = s;
        for (;;) {
          t = step(t, ds[i]);
          if (t < 0) break;
          p = b[t];
          if (!p) continue;
          if (colorOf(p) === by && ok.indexOf(p.toUpperCase()) >= 0) return true;
          break;
        }
      }
    }
    return false;
  }
  function kingSq(b, c) { return b.indexOf(c === 'w' ? 'K' : 'k'); }
  function inCheck(st, c) { c = c || st.turn; return attacked(st.b, kingSq(st.b, c), c === 'w' ? 'b' : 'w'); }
  // moves that follow the piece rules, before checking if they leave the own king in check
  function pseudo(st) {
    var b = st.b, me = st.turn, them = me === 'w' ? 'b' : 'w', out = [], s, i, t, p, up;
    function add(f, to) {
      var pc = b[f];
      if ((pc === 'P' && rankOf(to) === 7) || (pc === 'p' && rankOf(to) === 0)) {
        'qrbn'.split('').forEach(function (x) { out.push({ f: f, t: to, p: x }); });
      } else out.push({ f: f, t: to, p: '' });
    }
    for (s = 0; s < 64; s++) {
      p = b[s];
      if (!p || colorOf(p) !== me) continue;
      up = p.toUpperCase();
      if (up === 'P') {
        var dir = me === 'w' ? 8 : -8, home = me === 'w' ? 1 : 6;
        t = s + dir;
        if (t >= 0 && t < 64 && !b[t]) {
          add(s, t);
          if (rankOf(s) === home && !b[t + dir]) add(s, t + dir);
        }
        var caps = me === 'w' ? [7, 9] : [-9, -7];
        for (i = 0; i < 2; i++) {
          t = step(s, caps[i]);
          if (t < 0) continue;
          if ((b[t] && colorOf(b[t]) === them) || t === st.ep) add(s, t);
        }
      } else if (up === 'N' || up === 'K') {
        var ds = up === 'N' ? N : K;
        for (i = 0; i < 8; i++) {
          t = step(s, ds[i]);
          if (t >= 0 && colorOf(b[t]) !== me) add(s, t);
        }
        if (up === 'K') {
          var r = me === 'w' ? 0 : 56, ks = me === 'w' ? 'K' : 'k', qs = me === 'w' ? 'Q' : 'q', rook = me === 'w' ? 'R' : 'r';
          if (s === r + 4 && !attacked(b, s, them)) {
            if (st.castle.indexOf(ks) >= 0 && b[r + 7] === rook && !b[r + 5] && !b[r + 6] && !attacked(b, r + 5, them) && !attacked(b, r + 6, them)) out.push({ f: s, t: r + 6, p: '' });
            if (st.castle.indexOf(qs) >= 0 && b[r] === rook && !b[r + 1] && !b[r + 2] && !b[r + 3] && !attacked(b, r + 3, them) && !attacked(b, r + 2, them)) out.push({ f: s, t: r + 2, p: '' });
          }
        }
      } else {
        var dirs = up === 'B' ? DIAG : up === 'R' ? ORTH : DIAG.concat(ORTH);
        for (i = 0; i < dirs.length; i++) {
          t = s;
          for (;;) {
            t = step(t, dirs[i]);
            if (t < 0) break;
            if (!b[t]) { add(s, t); continue; }
            if (colorOf(b[t]) === them) add(s, t);
            break;
          }
        }
      }
    }
    return out;
  }
  // board after a move (no legality check); returns a new state
  function apply(st, m) {
    var b = st.b.slice(), pc = b[m.f], up = pc.toUpperCase(), me = st.turn, cap = b[m.t];
    b[m.t] = m.p ? (me === 'w' ? m.p.toUpperCase() : m.p) : pc;
    b[m.f] = '';
    if (up === 'P' && m.t === st.ep && !cap) { b[m.t + (me === 'w' ? -8 : 8)] = ''; cap = 'p'; }
    if (up === 'K' && Math.abs(m.t - m.f) === 2) {
      if (m.t > m.f) { b[m.f + 1] = b[m.f + 3]; b[m.f + 3] = ''; } else { b[m.f - 1] = b[m.f - 4]; b[m.f - 4] = ''; }
    }
    var c = st.castle;
    function drop(x) { c = c.replace(x, ''); }
    if (pc === 'K') { drop('K'); drop('Q'); }
    if (pc === 'k') { drop('k'); drop('q'); }
    [[0, 'Q'], [7, 'K'], [56, 'q'], [63, 'k']].forEach(function (x) { if (m.f === x[0] || m.t === x[0]) drop(x[1]); });
    var ep = up === 'P' && Math.abs(m.t - m.f) === 16 ? (m.f + m.t) / 2 : -1;
    var n = { b: b, turn: me === 'w' ? 'b' : 'w', castle: c, ep: ep, half: up === 'P' || cap ? 0 : st.half + 1, ply: st.ply + 1, seen: st.seen, last: m };
    return n;
  }
  function legal(st) {
    var me = st.turn;
    return pseudo(st).filter(function (m) { return !inCheck(apply(st, m), me); }).map(function (m) {
      m.uci = sqName(m.f) + sqName(m.t) + m.p;
      return m;
    });
  }
  // play one move like "e2e4"; null when it isn't allowed
  function play(st, uci) {
    if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
    var ms = legal(st), m = null;
    for (var i = 0; i < ms.length; i++) if (ms[i].uci === uci) m = ms[i];
    if (!m) return null;
    var n = apply(st, m), seen = {};
    for (var k in st.seen) seen[k] = st.seen[k];
    // a pawn move or capture can never repeat an earlier position, so forget the old ones
    if (n.half === 0) seen = {};
    var kk = key(n);
    seen[kk] = (seen[kk] || 0) + 1;
    n.seen = seen;
    n.rep = seen[kk];
    n.san = san(st, m, n);
    return n;
  }
  // "Nf3", "exd5", "O-O", "e8=Q+"... for the move list
  function san(st, m, n) {
    var pc = st.b[m.f].toUpperCase(), s;
    if (pc === 'K' && Math.abs(m.t - m.f) === 2) s = m.t > m.f ? 'O-O' : 'O-O-O';
    else {
      var cap = !!st.b[m.t] || (pc === 'P' && m.t === st.ep);
      if (pc === 'P') s = (cap ? 'abcdefgh'[fileOf(m.f)] + 'x' : '') + sqName(m.t) + (m.p ? '=' + m.p.toUpperCase() : '');
      else {
        var others = pseudo(st).filter(function (x) { return x.t === m.t && x.f !== m.f && st.b[x.f] === st.b[m.f] && !inCheck(apply(st, x), st.turn); });
        var dis = '';
        if (others.length) {
          var sameF = others.some(function (x) { return fileOf(x.f) === fileOf(m.f); }), sameR = others.some(function (x) { return rankOf(x.f) === rankOf(m.f); });
          dis = !sameF ? 'abcdefgh'[fileOf(m.f)] : !sameR ? String(rankOf(m.f) + 1) : sqName(m.f);
        }
        s = pc + dis + (cap ? 'x' : '') + sqName(m.t);
      }
    }
    if (inCheck(n)) s += legal(n).length ? '+' : '#';
    return s;
  }
  // too few pieces left for anyone to ever checkmate (K v K, K+minor v K, K+B v K+B same colour squares)
  function noMaterial(b, c) {
    var pcs = [], i;
    for (i = 0; i < 64; i++) if (b[i] && b[i].toUpperCase() !== 'K') pcs.push([b[i], i]);
    if (c) {
      // can colour c still mate? (used when the other side runs out of time)
      var mine = pcs.filter(function (x) { return colorOf(x[0]) === c; });
      if (!mine.length) return true;
      if (mine.length === 1 && 'NB'.indexOf(mine[0][0].toUpperCase()) >= 0 && pcs.length === 1) return true;
      return false;
    }
    if (!pcs.length) return true;
    if (pcs.length === 1 && 'NB'.indexOf(pcs[0][0].toUpperCase()) >= 0) return true;
    if (pcs.every(function (x) { return x[0].toUpperCase() === 'B'; })) {
      var col = pcs.map(function (x) { return (fileOf(x[1]) + rankOf(x[1])) & 1; });
      return col.every(function (x) { return x === col[0]; });
    }
    return false;
  }
  // '' while the game goes on, else how it ended by the rules
  function status(st) {
    if (!legal(st).length) return inCheck(st) ? 'mate' : 'stalemate';
    if (noMaterial(st.b)) return 'material';
    if (st.rep >= 3) return 'repetition';
    if (st.half >= 100) return 'fifty';
    return '';
  }
  function replay(moves) {
    var st = start(), list = String(moves || '').split(' ').filter(Boolean), sans = [];
    for (var i = 0; i < list.length; i++) {
      var n = play(st, list[i]);
      if (!n) return null;
      sans.push(n.san);
      st = n;
    }
    st.sans = sans;
    st.list = list;
    return st;
  }

  /* ---------- a game between two people (the server keeps it; the app shows it) ---------- */
  // g: {host, guest, white, tc (seconds each), inc (seconds added per move), state: open|play|over|no|gone,
  //     moves: "e2e4 e7e5 ...", wt/bt: milliseconds left when the clock last stopped, last: when it started (ms),
  //     result: w|b|d|'' , reason, draw: who offered a draw, created (ms)}
  var EXPIRE = 24 * 3600e3;
  var TCS = [60, 180, 300, 600, 900, 1800, 3600], INCS = [0, 1, 2, 3, 5, 10];
  function sideOf(g, uid) { return uid === g.white ? 'w' : uid === g.host || uid === g.guest ? 'b' : ''; }
  function plyOf(g) { return String(g.moves || '').split(' ').filter(Boolean).length; }
  // the clocks only run once both players made their first move
  function clocks(g, now) {
    var w = g.wt, b = g.bt, n = plyOf(g);
    if (g.state === 'play' && n >= 2) {
      var used = Math.max(0, now - g.last);
      if (n % 2 === 0) w -= used; else b -= used;
    }
    return { w: Math.max(0, w), b: Math.max(0, b), turn: n % 2 === 0 ? 'w' : 'b' };
  }
  function end(g, result, reason, now) {
    var c = clocks(g, now);
    g.wt = c.w; g.bt = c.b; g.last = now;
    g.state = 'over'; g.result = result; g.reason = reason; g.draw = ''; g.undo = '';
  }
  function fail(msg) { var e = new Error(msg); e.chess = 1; throw e; }
  // one action by `me`; changes g, or throws with a message for the person
  function act(g, me, b, now) {
    var a = b && b.a, side = sideOf(g, me);
    if (!side && me !== g.host && me !== g.guest) fail("This isn't your game.");
    if (a === 'answer') {
      if (me !== g.guest) fail('Only the person you challenged can answer.');
      if (g.state !== 'open') fail('This challenge was already answered.');
      if (now - g.created > EXPIRE) { g.state = 'gone'; fail('This challenge has expired.'); }
      if (!b.yes) { g.state = 'no'; return g; }
      g.state = 'play';
      g.white = b.coin ? g.host : g.guest;
      g.wt = g.bt = g.tc * 1000;
      g.last = now;
      g.moves = '';
      return g;
    }
    if (a === 'cancel') {
      if (me !== g.host || g.state !== 'open') fail('This challenge was already answered.');
      g.state = 'gone';
      return g;
    }
    if (g.state !== 'play') fail('This game is over.');
    side = sideOf(g, me);
    var n = plyOf(g), turn = n % 2 === 0 ? 'w' : 'b', c = clocks(g, now);
    // whoever's clock ran out loses (a draw when the other side has nothing left that could mate)
    if (n >= 2 && c[turn] <= 0) {
      var other = turn === 'w' ? 'b' : 'w', stx = replay(g.moves);
      end(g, stx && noMaterial(stx.b, other) ? 'd' : other, 'time', now);
      if (a === 'flag') return g;
      fail('Time ran out.');
    }
    if (a === 'flag') fail('There is still time on the clock.');
    if (a === 'resign') {
      // before both played a move, leaving just cancels the game
      if (n < 2) end(g, '', 'abort', now);
      else end(g, side === 'w' ? 'b' : 'w', 'resign', now);
      return g;
    }
    if (a === 'draw') {
      if (g.draw && g.draw !== me) {
        if (b.yes) end(g, 'd', 'agree', now);
        else g.draw = '';
      } else if (b.yes !== false) g.draw = me;
      else g.draw = '';
      return g;
    }
    if (a === 'undo') {
      // asking to take back your last move; the other player allows (yes) or refuses (no)
      if (g.undo && g.undo !== me) {
        if (!b.yes) { g.undo = ''; return g; }
        var who = g.undo, wside = sideOf(g, who), back = turn === wside ? 2 : 1, hist = String(g.hist || '').split(';').filter(Boolean);
        if (n - back < 0 || hist.length < n) { g.undo = ''; fail('There is no move to take back.'); }
        var to = n - back, snap = hist[to].split(',');
        g.moves = String(g.moves).split(' ').filter(Boolean).slice(0, to).join(' ');
        g.hist = hist.slice(0, to).join(';');
        // the clocks go back to how they were when that move was about to be played
        g.wt = Number(snap[0]); g.bt = Number(snap[1]);
        g.last = now; g.undo = ''; g.draw = '';
        return g;
      }
      if (b.yes === false) { if (g.undo === me) g.undo = ''; return g; }
      var mineN = side === 'w' ? Math.ceil(n / 2) : Math.floor(n / 2);
      if (!mineN) fail('There is no move to take back.');
      g.undo = me;
      return g;
    }
    if (a !== 'move') fail('Unknown action.');
    if (side !== turn) fail("It's not your turn.");
    if (Number(b.n) !== n) fail('The board changed. Try again.');
    var st = replay(g.moves), nx = st && play(st, String(b.m || ''));
    if (!nx) fail("That move isn't allowed.");
    // clocks as they were just before this move, for taking it back later
    g.hist = (g.hist ? g.hist + ';' : '') + Math.round(g.wt) + ',' + Math.round(g.bt);
    if (n >= 2) {
      if (turn === 'w') g.wt = c.w + g.inc * 1000; else g.bt = c.b + g.inc * 1000;
    }
    g.moves = (g.moves ? g.moves + ' ' : '') + b.m;
    g.undo = '';
    g.last = now;
    if (g.draw && g.draw !== me) g.draw = '';
    var s = status(nx);
    if (s === 'mate') end(g, turn, 'mate', now);
    else if (s) end(g, 'd', s, now);
    return g;
  }
  return {
    start: start, play: play, legal: legal, replay: replay, status: status, inCheck: inCheck, sqName: sqName, sqOf: sqOf,
    colorOf: colorOf, act: act, clocks: clocks, plyOf: plyOf, sideOf: sideOf, EXPIRE: EXPIRE, TCS: TCS, INCS: INCS
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CR;
