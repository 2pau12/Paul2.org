/* ================= chess challenges in chats ================= */
// A challenge is a normal encrypted chat message ({cg:{id,tc,inc}}) that points at a game on the server
// (collection "chess"). The server checks moves, runs the clocks and picks who plays white.
// The board opens at #/chess/<id>; it works next to a call (small call window on computers, a strip on phones).
// Paul2's chess logo: a pawn (traced from the picture Paul2 picked)
const CH_KNIGHT = '<path fill="currentColor" stroke="none" d="M10.69 22.01C8.87 21.92 7.86 21.81 7.17 21.62C6.74 21.51 6.7 21.45 6.72 20.88C6.73 20.35 6.79 20.21 7.15 19.95L7.32 19.83L7.41 19.88C7.89 20.17 9.68 20.35 11.97 20.35C14.34 20.35 16.04 20.18 16.61 19.89L16.71 19.84L16.85 19.93C17.23 20.18 17.31 20.37 17.31 20.94C17.31 21.47 17.28 21.51 16.79 21.64C16.19 21.79 15.4 21.89 14.09 21.97C13.67 22.0 11.05 22.03 10.69 22.01ZM10.61 20.23C9.99 20.21 9.38 20.16 8.92 20.11C7.5 19.95 7.12 19.76 7.14 19.23C7.16 18.91 7.32 18.65 7.74 18.3C8.06 18.03 8.29 17.79 8.41 17.62C8.46 17.52 8.52 17.45 8.52 17.45C8.53 17.45 8.58 17.47 8.64 17.5C9.14 17.71 10.32 17.83 11.96 17.83C13.64 17.83 14.83 17.72 15.36 17.51C15.45 17.47 15.53 17.45 15.53 17.45C15.54 17.46 15.57 17.52 15.62 17.6C15.7 17.73 15.93 17.97 16.41 18.42C16.77 18.75 16.89 18.95 16.89 19.25C16.89 19.7 16.62 19.88 15.72 20.03C14.71 20.2 12.17 20.3 10.61 20.23ZM11.13 17.72C10.41 17.7 9.52 17.62 9.11 17.53C8.54 17.41 8.37 17.28 8.37 16.93C8.37 16.72 8.46 16.59 8.68 16.48C8.85 16.4 8.87 16.39 9.07 16.08C10.24 14.28 10.71 11.82 10.18 10.25C10.14 10.14 10.12 10.04 10.12 10.04C10.13 10.03 10.4 10.04 10.72 10.06C11.29 10.09 13.24 10.08 13.73 10.04L13.93 10.03L13.84 10.29C13.32 11.86 13.78 14.2 14.96 16.07C15.16 16.38 15.18 16.4 15.34 16.48C15.8 16.71 15.79 17.24 15.31 17.42C14.72 17.65 12.88 17.78 11.13 17.72ZM10.98 9.98C10.05 9.94 9.51 9.85 9.34 9.72C9.08 9.52 9.11 9.07 9.39 8.86C9.53 8.75 9.73 8.69 9.83 8.72C10.34 8.88 12.94 8.9 14.0 8.76C14.36 8.71 14.45 8.72 14.63 8.86C14.96 9.09 14.95 9.6 14.61 9.78C14.29 9.95 12.52 10.04 10.98 9.98ZM10.66 8.72C10.25 8.69 9.9 8.64 9.84 8.61C9.72 8.55 9.82 8.43 10.09 8.33C10.32 8.25 10.42 8.16 10.46 8.02C10.51 7.86 10.48 7.75 10.33 7.63C10.16 7.49 10.14 7.47 10.14 7.35C10.14 7.27 10.16 7.24 10.22 7.19C10.26 7.16 10.33 7.1 10.37 7.07L10.45 7.01L10.37 6.94C9.99 6.61 9.77 6.34 9.59 5.99C8.75 4.32 9.75 2.34 11.6 2.02C11.9 1.97 12.46 2.01 12.75 2.09C13.7 2.37 14.4 3.09 14.66 4.05C14.72 4.28 14.73 4.37 14.73 4.73C14.73 5.36 14.61 5.78 14.27 6.28C14.13 6.49 13.7 6.95 13.64 6.95C13.57 6.95 13.63 7.07 13.74 7.13C13.97 7.26 13.97 7.43 13.74 7.6C13.41 7.84 13.5 8.16 13.94 8.33C14.23 8.44 14.32 8.54 14.18 8.61C14.0 8.71 11.57 8.78 10.66 8.72Z"/>';
IC.chess = CH_KNIGHT;
IC.panelopen = '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16M13.5 10l2 2-2 2"/>';
IC.panel = '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16M15.5 10l-2 2 2 2"/>';
IC.undo = '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>';
IC.trophy = '<path d="M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v4M8.5 20.5h7M9.5 18h5"/>';
const Chess = {
  G: new Map(),      // id -> game (as the server last told us)
  skew: 0,           // server clock minus ours (ms)
  on: null,          // does the server have chess? (null = not asked yet)
  cur: null,         // the board on screen: {id, sel, flip, pend, prom, drag}
  wait: new Map(),   // id -> promise of a fetch in progress
  async probe() {
    if (this.on !== null) return this.on;
    try {
      await req('/api/p2/chess/hi');
      this.on = true
    } catch (e) {
      this.on = e.status === 0 ? null : false
    }
    return this.on
  },
  now() {
    return Date.now() + this.skew
  },
  mine: g => g && (g.host === meId() || g.guest === meId()),
  opp: g => g.host === meId() ? g.guest : g.host,
  tcLabel(tc, inc) {
    return (tc >= 60 ? tc / 60 + ' min' : tc + ' s') + (inc ? ' + ' + inc + ' s' : '')
  },
  clock(ms) {
    ms = Math.max(0, ms);
    if (ms < 10e3) return (ms / 1000).toFixed(1);
    const s = Math.ceil(ms / 1000),
      h = Math.floor(s / 3600),
      m = Math.floor(s % 3600 / 60),
      x = String(s % 60).padStart(2, '0');
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x
  },
  // keep what the server said; the newest version wins
  keep(g, now) {
    if (!g || !g.id) return g;
    if (now) this.skew = now - Date.now();
    const old = this.G.get(g.id);
    if (old && old.state === 'over' && g.state !== 'over') return old;
    if (old && (old.v || 0) > (g.v || 0)) return old;
    this.G.set(g.id, g);
    return g
  },
  async get(id, fresh) {
    if (!fresh && this.G.has(id)) return this.G.get(id);
    if (this.wait.has(id)) return this.wait.get(id);
    const p = one('chess', id).then(r => {
      const g = this.keep(Object.assign(r, {
        created: r.born
      }));
      return g
    }).catch(() => null).finally(() => this.wait.delete(id));
    this.wait.set(id, p);
    return p
  },
  async act(id, body) {
    const r = await req('/api/p2/chess/act', {
      body: Object.assign({
        id
      }, body)
    });
    const g = this.keep(Object.assign(r, {
      created: r.born
    }), r.now);
    this.changed(g);
    return g
  },

  /* ----- sending a challenge ----- */
  ask(uid, pre) {
    if (!uid || uid === meId()) return;
    const u = USERS.get(uid);
    let tc = (pre && pre.tc) || LS.get('p2m-chess-tc') || 300,
      inc = pre && pre.inc !== undefined ? pre.inc : LS.get('p2m-chess-inc') || 0;
    if (!CR.TCS.includes(tc)) tc = 300;
    if (!CR.INCS.includes(inc)) inc = 0;
    const el = sheet('<div class="chask"><div class="chask-top"><span class="chask-ic">' + I('chess') + '</span><div><h3>' + t('Challenge {n} to chess', {
        n: esc(uname(u))
      }) + '</h3><p>' + t('Colours are picked at random when they accept.') + '</p></div></div>' +
      '<div class="chask-l">' + t('Time for each player') + '</div><div class="chips" id="chtc">' + CR.TCS.map(x => '<button type="button" class="chip' + (x === tc ? ' on' : '') + '" data-v="' + x + '">' + (x >= 60 ? x / 60 + ' min' : x + ' s') + '</button>').join('') + '</div>' +
      '<div class="chask-l">' + t('Extra seconds per move') + '</div><div class="chips" id="chinc">' + CR.INCS.map(x => '<button type="button" class="chip' + (x === inc ? ' on' : '') + '" data-v="' + x + '">' + (x ? '+' + x + ' s' : t('None')) + '</button>').join('') + '</div>' +
      '<div class="btns"><button class="btn ghost" type="button" data-close>' + t('Cancel') + '</button><button class="btn" type="button" id="chgo">' + I('chess') + '<span>' + t('Send challenge') + '</span></button></div></div>');
    const pick = (box, set) => box.onclick = e => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      box.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b));
      set(+b.dataset.v)
    };
    pick($('#chtc', el), v => tc = v);
    pick($('#chinc', el), v => inc = v);
    $('#chgo', el).onclick = e => busy(e.currentTarget, async () => {
      try {
        LS.set('p2m-chess-tc', tc);
        LS.set('p2m-chess-inc', inc);
        await this.send(uid, tc, inc);
        closeSheet()
      } catch (x) {
        toast(x.message)
      }
    })
  },
  async send(uid, tc, inc) {
    if (await this.probe() === false) throw new Error(t('The server needs an update before you can play chess.'));
    if (!me().verified) throw new Error(t('Confirm your email to send messages.'));
    const r = await req('/api/p2/chess/new', {
      body: {
        to: uid,
        tc,
        inc
      }
    });
    const g = this.keep(Object.assign(r, {
      created: r.born
    }), r.now);
    await this.post(uid, '♟️ ' + t('Chess challenge') + ' · ' + this.tcLabel(tc, inc), {
      id: g.id,
      tc,
      inc
    }, newId());
    stat('chess-challenge', 'Chess challenge', 1);
    return g
  },
  // a chess message in the chat with uid (challenge, or the result when cid is the game's result id)
  async post(uid, text, cg, cid) {
    const m = await Chat.send({
      to: uid,
      text,
      cg,
      cid
    });
    m.plain = text;
    m.cg = cg;
    m.re = null;
    m.lp = null;
    const key = 'u:' + uid;
    if (CUR && CUR.key === key) {
      await Conv.add(m);
      Conv.bottom(true)
    }
    const cv = S.convs.get(key) || {
      key,
      kind: 'u',
      id: uid,
      unread: 0
    };
    if (!cv.at || cv.at <= m.created) {
      cv.last = m;
      cv.at = m.created
    }
    S.convs.set(key, cv);
    fillChats();
    return m
  },
  // one result message per game: both apps try, the server keeps the first (same record id)
  async result(g) {
    if (!this.mine(g) || g.state !== 'over' || g.reason === 'abort') return;
    const done = LS.get('p2m-chess-done') || [];
    if (done.includes(g.id)) return;
    LS.set('p2m-chess-done', done.concat(g.id).slice(-200));
    try {
      await this.post(this.opp(g), '♟️ ' + this.endText(g, true), {
        id: g.id,
        r: 1
      }, 'r' + g.id.slice(1))
    } catch (e) {}
  },
  // "Mila won by checkmate", "Draw by stalemate"...
  endText(g, plain) {
    const W = g.result === 'w' ? g.white : g.result === 'b' ? this.blackOf(g) : '',
      who = W === meId() ? (plain ? uname(me()) : t('You')) : uname(USERS.get(W));
    const why = {
      mate: t('by checkmate'),
      resign: t('by resignation'),
      time: t('on time'),
      stalemate: t('by stalemate'),
      material: t('not enough pieces to win'),
      repetition: t('same position three times'),
      fifty: t('50 moves without a capture'),
      agree: t('by agreement')
    } [g.reason] || '';
    if (g.reason === 'abort') return t('Game cancelled');
    if (g.result === 'd') return t('Draw') + (why ? ' · ' + why : '');
    if (W === meId() && !plain) return t('You won') + ' · ' + why;
    return t('{n} won', {
      n: who
    }) + ' · ' + why
  },
  whiteOf: g => g.white,
  blackOf: g => g.white ? (g.white === g.host ? g.guest : g.host) : '',

  /* ----- the card in the chat ----- */
  card(m) {
    const g = this.G.get(m.cg.id);
    if (!g) this.get(m.cg.id).then(x => x && this.paintCards(x));
    return '<div class="chc' + (m.cg.r ? ' res' : '') + '" data-cg="' + esc(m.cg.id) + '" data-r="' + (m.cg.r ? 1 : '') + '">' + this.cardIn(g, m.cg) + '</div>'
  },
  cardIn(g, cg) {
    const tcl = this.tcLabel(g ? g.tc : cg.tc || 0, g ? g.inc : cg.inc || 0);
    if (!g) return '<div class="chc-top"><span class="chc-ic">' + I('chess') + '</span><div><b>' + t('Chess challenge') + '</b><small>' + esc(tcl) + '</small></div></div><div class="chc-st">' + t('Loading…') + '</div>';
    const o = USERS.get(this.opp(g)),
      on = esc(uname(o));
    if (cg.r) return '<div class="chc-top"><span class="chc-ic">' + I(g.result === 'd' ? 'chess' : 'trophy') + '</span><div><b>' + esc(this.endText(g)) + '</b><small>' + t('Chess') + ' · ' + esc(tcl) + ' · ' + t('{n} moves', {
      n: Math.ceil(CR.plyOf(g) / 2)
    }) + '</small></div></div><div class="chc-btns"><button type="button" class="btn ghost sm" data-ch="open">' + t('View game') + '</button>' + (this.mine(g) ? '<button type="button" class="btn ghost sm" data-ch="again">' + t('Rematch') + '</button>' : '') + '</div>';
    let st = '',
      btns = '',
      board = '';
    const expired = g.state === 'open' && this.now() - g.created > CR.EXPIRE;
    if (g.state === 'open' && !expired) {
      if (g.guest === meId()) {
        st = t('{n} challenges you to a game of chess', {
          n: on
        });
        btns = '<button type="button" class="btn ghost sm" data-ch="no">' + t('Decline') + '</button><button type="button" class="btn sm" data-ch="yes">' + t('Accept') + '</button>'
      } else {
        st = t('Waiting for {n} to accept…', {
          n: on
        });
        btns = '<button type="button" class="btn ghost sm" data-ch="cancel">' + t('Cancel') + '</button>'
      }
    } else if (expired || g.state === 'gone') st = expired ? t('This challenge has expired.') : t('Challenge cancelled');
    else if (g.state === 'no') st = g.guest === meId() ? t('You declined') : t('{n} declined', {
      n: on
    });
    else {
      const st0 = CR.replay(g.moves),
        turn = CR.plyOf(g) % 2 ? 'b' : 'w',
        mine = CR.sideOf(g, meId());
      board = this.mini(st0, mine === 'b');
      if (g.state === 'play') {
        st = '<span class="dot"></span>' + (turn === mine ? t('Your move') : t('{n}’s move', {
          n: on
        }));
        btns = '<button type="button" class="btn sm" data-ch="open">' + t('Open board') + '</button>'
      } else {
        st = esc(this.endText(g));
        btns = '<button type="button" class="btn ghost sm" data-ch="open">' + t('View game') + '</button>'
      }
    }
    return '<div class="chc-top"><span class="chc-ic">' + I('chess') + '</span><div><b>' + t('Chess challenge') + '</b><small>' + esc(tcl) + ' · ' + t('each') + '</small></div></div>' + board + '<div class="chc-st">' + st + '</div>' + (btns ? '<div class="chc-btns">' + btns + '</div>' : '')
  },
  // small picture of the board for the card
  mini(st, flip) {
    if (!st) return '';
    let h = '<div class="chmini' + (flip ? ' flip' : '') + '">';
    for (let r = 7; r >= 0; r--)
      for (let f = 0; f < 8; f++) {
        const s = flip ? (7 - r) * 8 + (7 - f) : r * 8 + f,
          p = st.b[s],
          lm = st.last && (st.last.f === s || st.last.t === s);
        h += '<i class="' + ((r + f) % 2 ? 'l' : 'd') + (lm ? ' lm' : '') + '">' + (p ? this.piece(p) : '') + '</i>'
      }
    return h + '</div>'
  },
  piece: p => '<svg viewBox="0 0 45 45" class="pc">' + CPIECE[p] + '</svg>',
  paintCards(g) {
    $$('.chc[data-cg="' + g.id + '"]').forEach(el => {
      el.innerHTML = this.cardIn(g, {
        id: g.id,
        r: el.dataset.r === '1'
      })
    })
  },
  wire(el) {
    const c = el.querySelector('.chc');
    if (!c || c.dataset.w) return;
    c.dataset.w = 1;
    c.addEventListener('click', async e => {
      const b = e.target.closest('[data-ch]');
      if (!b) {
        if (e.target.closest('.chmini')) go('#/chess/' + c.dataset.cg);
        return
      }
      e.stopPropagation();
      const id = c.dataset.cg,
        k = b.dataset.ch,
        g = this.G.get(id);
      if (k === 'open') return go('#/chess/' + id);
      if (k === 'again') return g && this.ask(this.opp(g), g);
      await busy(b, async () => {
        try {
          if (k === 'yes') {
            await this.act(id, {
              a: 'answer',
              yes: true
            });
            this.focus(id)
          } else if (k === 'no') await this.act(id, {
            a: 'answer',
            yes: false
          });
          else if (k === 'cancel') await this.act(id, {
            a: 'cancel'
          })
        } catch (x) {
          toast(x.message);
          this.get(id, true).then(x => x && this.changed(x))
        }
      })
    })
  },

  /* ----- live updates ----- */
  live(d) {
    const r = d.record;
    if (!r || !r.id) return;
    const old = this.G.get(r.id);
    const g = this.keep(Object.assign({}, r, {
      created: r.born
    }), d.now);
    if (g !== this.G.get(r.id)) return;
    const was = old ? old.state : '';
    this.changed(g);
    // they accepted: open the board for the one who sent the challenge
    if (was === 'open' && g.state === 'play' && g.host === meId()) {
      blip('in');
      this.focus(g.id, true)
    }
    // a challenge from the person you're on a call with
    if (!old && g.state === 'open' && g.guest === meId()) this.callAsk(g);
    if (old && CR.plyOf(g) > CR.plyOf(old)) this.tock(g);
    if (old && g.state === 'play' && CR.plyOf(g) < CR.plyOf(old)) toast(t('The move was taken back'));
    if (old && g.undo && !old.undo && g.undo !== meId()) blip('in')
  },
  changed(g) {
    this.paintCards(g);
    if (this.cur && this.cur.id === g.id) {
      this.cur.pend = null;
      this.draw()
    }
    if (g.state === 'over') this.result(g);
    const b = CALL.el && CALL.el.querySelector('.chcall[data-id="' + g.id + '"]');
    if (b && g.state !== 'open') b.remove()
  },
  // open the board; next to a call when there is one
  focus(id, soft) {
    if (soft && !(this.inCallWith(this.opp(this.G.get(id) || {}))) && !(CUR && CUR.kind === 'u' && CUR.id === this.opp(this.G.get(id) || {}))) {
      toast(t('{n} accepted your chess challenge', {
        n: uname(USERS.get(this.opp(this.G.get(id))))
      }));
      return
    }
    this.callAside();
    go('#/chess/' + id)
  },

  /* ----- calls ----- */
  inCallWith(uid) {
    return !!(uid && CALL.c && !CALL.c.group && (CALL.c.members || []).includes(uid))
  },
  callPeer() {
    return CALL.c && !CALL.c.group ? (CALL.c.members || []).find(x => x !== meId()) : ''
  },
  // make the call small so the board fits next to it
  callAside() {
    if (!CALL.c || CALL.pip) return;
    if (isWide()) {
      // bottom right, out of the board's way (unless the person already moved the small window)
      const was = CALL.mini;
      CALL.mini = true;
      callDraw();
      if (!was && !LS.get('p2m-minipos') && CALL.el) {
        LS.set('p2m-minipos', JSON.stringify({
          x: (innerWidth - CALL.el.offsetWidth - 24) / innerWidth,
          y: (innerHeight - CALL.el.offsetHeight - 24) / innerHeight
        }));
        miniPlace()
      }
      return
    }
    CALL.strip = true;
    callDraw()
  },
  // the chess button in a call
  fromCall() {
    const p = this.callPeer();
    if (!p) return;
    const g = [...this.G.values()].reverse().find(x => x.state === 'play' && this.opp(x) === p && this.mine(x));
    if (g) return this.focus(g.id);
    this.callAside();
    this.ask(p)
  },
  // a banner inside the call: "Mila challenges you to chess"
  callAsk(g) {
    if (!this.inCallWith(g.host) || !CALL.el) return;
    blip('in');
    const old = CALL.el.querySelector('.chcall');
    if (old) old.remove();
    const b = document.createElement('div');
    b.className = 'chcall';
    b.dataset.id = g.id;
    b.innerHTML = '<span class="chc-ic">' + I('chess') + '</span><span class="chcall-t"><b>' + esc(t('{n} challenges you to a game of chess', {
      n: uname(USERS.get(g.host))
    })) + '</b><small>' + esc(this.tcLabel(g.tc, g.inc)) + ' · ' + t('each') + '</small></span><button type="button" class="btn ghost sm" data-k="no">' + t('Decline') + '</button><button type="button" class="btn sm" data-k="yes">' + t('Accept') + '</button>';
    CALL.el.appendChild(b);
    b.onclick = async e => {
      const k = e.target.closest('[data-k]');
      if (!k) return;
      e.stopPropagation();
      b.remove();
      try {
        await this.act(g.id, {
          a: 'answer',
          yes: k.dataset.k === 'yes'
        });
        if (k.dataset.k === 'yes') this.focus(g.id)
      } catch (x) {
        toast(x.message)
      }
    }
  },

  /* ----- the board page ----- */
  async open(el, id) {
    clearInterval(this.tick);
    this.cur = {
      id,
      sel: -1,
      flip: false,
      pend: null,
      prom: null
    };
    el.innerHTML = '<div class="chpage"><div class="chead" id="chhead"></div><div class="chz" id="chz"><div class="chwait">' + t('Loading…') + '</div></div></div>';
    let g = await this.get(id, true);
    if (!this.cur || this.cur.id !== id) return;
    if (!g) {
      $('#chz').innerHTML = '<div class="chwait">' + t('This game doesn’t exist any more.') + '</div>';
      return
    }
    await Promise.all([user(g.host), user(g.guest)]);
    if (!this.cur || this.cur.id !== id) return;
    this.cur.flip = CR.sideOf(g, meId()) === 'b';
    this.draw(true);
    this.tick = setInterval(() => this.clocks(), 100);
    this.poll = 0
  },
  close() {
    clearInterval(this.tick);
    this.cur = null
  },
  // state for drawing: the server's game plus my move that is on its way
  view() {
    const c = this.cur,
      g = c && this.G.get(c.id);
    if (!g) return null;
    let moves = g.moves || '';
    if (c.pend) moves = (moves ? moves + ' ' : '') + c.pend;
    const st = CR.replay(moves) || CR.replay(g.moves);
    return {
      g,
      st
    }
  },
  draw(full) {
    const c = this.cur,
      v = this.view(),
      el = $('#chz');
    if (!c || !v || !el) return;
    const {
      g,
      st
    } = v;
    const me_ = CR.sideOf(g, meId()),
      oppId = this.opp(g),
      ou = USERS.get(oppId),
      turn = st.turn;
    const h = $('#chhead');
    if (full || !h.dataset.w) {
      h.dataset.w = 1;
      const inCall = this.inCallWith(oppId);
      h.innerHTML = '<button class="ibtn back" type="button" data-go="#/u/' + esc(oppId) + '" aria-label="' + t('Back') + '">' + I('back') + '</button><button class="who" type="button" data-go="#/u/' + esc(oppId) + '">' + sav(ou, 'sm') + '<span style="min-width:0"><b class="vbn"><span class="vbt">' + esc(uname(ou)) + '</span></b><small>' + t('Chess') + ' · ' + esc(this.tcLabel(g.tc, g.inc)) + '</small></span></button>' +
        (inCall ? '' : '<button class="ibtn" type="button" data-call="1" title="' + t('Video call') + '" aria-label="' + t('Video call') + '">' + I('video') + '</button><button class="ibtn" type="button" data-call="0" title="' + t('Voice call') + '" aria-label="' + t('Voice call') + '">' + I('phone') + '</button>') +
        '<button class="ibtn" type="button" id="chchat" title="' + t('Chat') + '" aria-label="' + t('Chat') + '">' + I('chat') + '</button>';
      h.querySelectorAll('[data-call]').forEach(b => b.onclick = async () => {
        await Call.start({
          to: oppId
        }, b.dataset.call === '1');
        this.callAside();
        this.draw(true)
      });
      $('#chchat').onclick = () => go('#/u/' + oppId)
    }
    const flip = c.flip;
    const bar = side => {
      const uid = side === 'w' ? g.white : this.blackOf(g),
        u = uid ? USERS.get(uid) : null;
      return '<div class="chp" data-side="' + side + '">' + sav(u, 'sm') + '<span class="chp-n"><b>' + esc(uid === meId() ? t('You') : uname(u)) + '</b><span class="chp-x">' + this.taken(st, side) + '</span></span><span class="chclk" data-side="' + side + '"></span></div>'
    };
    const top = flip ? 'w' : 'b',
      bot = flip ? 'b' : 'w';
    if (!g.white) {
      el.innerHTML = '<div class="chwait">' + this.cardIn(g, {
        id: g.id
      }) + '</div>';
      this.wire(el.parentNode);
      return
    }
    let sq = '';
    const legal = g.state === 'play' && me_ === turn && !c.pend ? CR.legal(st) : [];
    const targets = c.sel >= 0 ? legal.filter(m => m.f === c.sel) : [];
    const chk = CR.inCheck(st) ? st.b.indexOf(turn === 'w' ? 'K' : 'k') : -1;
    for (let r = 7; r >= 0; r--)
      for (let f = 0; f < 8; f++) {
        const s = flip ? (7 - r) * 8 + (7 - f) : r * 8 + f,
          p = st.b[s],
          tg = targets.find(m => m.t === s);
        const cls = ((r + f) % 2 ? 'l' : 'd') + (st.last && (st.last.f === s || st.last.t === s) ? ' lm' : '') + (s === c.sel ? ' sel' : '') + (s === chk ? ' chk' : '') + (tg ? (p ? ' cap' : ' tg') : '') + (p && CR.colorOf(p) === me_ && legal.some(m => m.f === s) ? ' my' : '');
        const lab = (f === 0 ? '<em class="rk">' + ((flip ? 7 - r : r) + 1) + '</em>' : '') + (r === 0 ? '<em class="fl">' + 'abcdefgh'[flip ? 7 - f : f] + '</em>' : '');
        sq += '<div class="sq ' + cls + '" data-s="' + s + '">' + lab + (p ? this.piece(p) : '') + '</div>'
      }
    let msg = '';
    if (g.state === 'play') {
      if (g.draw && g.draw !== meId()) msg = '<div class="chnote"><span>' + t('{n} offers a draw', {
        n: esc(uname(ou))
      }) + '</span><button type="button" class="btn ghost sm" data-c="drawno">' + t('Decline') + '</button><button type="button" class="btn sm" data-c="drawyes">' + t('Accept draw') + '</button></div>';
      else if (g.undo && g.undo !== meId()) msg = '<div class="chnote"><span>' + t('{n} wants to take back their last move', {
        n: esc(uname(ou))
      }) + '</span><button type="button" class="btn ghost sm" data-c="undono">' + t('Decline') + '</button><button type="button" class="btn sm" data-c="undoyes">' + t('Allow') + '</button></div>';
      else if (g.undo === meId()) msg = '<div class="chnote"><span>' + t('You asked to take back your move') + '</span><button type="button" class="btn ghost sm" data-c="undono">' + t('Cancel') + '</button></div>';
      else if (g.draw === meId()) msg = '<div class="chnote"><span>' + t('You offered a draw') + '</span></div>';
      else if (CR.plyOf(g) < 2) msg = '<div class="chnote soft"><span>' + (me_ === turn ? t('Your move. The clocks start after both of you moved once.') : t('Waiting for {n}’s first move…', {
        n: esc(uname(ou))
      })) + '</span></div>'
    }
    const over = g.state === 'over' ? '<div class="chover"><div class="chover-in"><span class="chc-ic big">' + I(g.result === 'd' || g.reason === 'abort' ? 'chess' : 'trophy') + '</span><b>' + esc(this.endText(g)) + '</b><div class="btns"><button type="button" class="btn ghost" data-c="hide">' + t('See board') + '</button><button type="button" class="btn" data-c="again">' + t('Rematch') + '</button></div></div></div>' : '';
    const n = CR.plyOf(g),
      myMoves = me_ === 'w' ? Math.ceil(n / 2) : Math.floor(n / 2),
      acts = g.state === 'play' ? '<button type="button" class="btn ghost sm" data-c="undo"' + (g.undo || !myMoves ? ' disabled' : '') + '>' + I('undo', 's') + '<span>' + t('Take back') + '</span></button><button type="button" class="btn ghost sm" data-c="draw"' + (g.draw === meId() || n < 2 ? ' disabled' : '') + '><span>' + t('Offer draw') + '</span></button><button type="button" class="btn ghost sm red" data-c="resign">' + I('flag', 's') + '<span>' + (n < 2 ? t('Cancel game') : t('Resign')) + '</span></button>' : '<button type="button" class="btn ghost sm" data-c="again">' + t('Rematch') + '</button>';
    const sans = st.sans || [];
    let ml = '';
    for (let i = 0; i < sans.length; i += 2) ml += '<span class="mv"><i>' + (i / 2 + 1) + '.</i>' + esc(sans[i]) + (sans[i + 1] ? ' ' + esc(sans[i + 1]) : '') + '</span>';
    el.innerHTML = '<div class="chcol">' + bar(top) + '<div class="chbw"><div class="chb' + (c.drag ? ' dragging' : '') + '" id="chb">' + sq + '</div>' + (c.prom ? this.promHtml(st) : '') + (c.hideOver ? '' : over) + '</div>' + bar(bot) + msg +
      '<div class="chacts">' + acts + '<button type="button" class="ibtn" data-c="flip" title="' + t('Turn the board') + '" aria-label="' + t('Turn the board') + '">' + I('flip') + '</button></div></div>' +
      '<div class="chside"><div class="chml">' + (ml || '<span class="chml-0">' + t('No moves yet') + '</span>') + '</div><div class="chcred">' + t('Pieces') + ': Colin M.L. Burnett</div></div>';
    const ml_ = el.querySelector('.chml');
    if (ml_) ml_.scrollLeft = ml_.scrollWidth, ml_.scrollTop = ml_.scrollHeight;
    this.clocks();
    this.wireBoard(el, legal)
  },
  // captured pieces as small icons, plus the material lead
  taken(st, side) {
    const start = {
        p: 8,
        n: 2,
        b: 2,
        r: 2,
        q: 1
      },
      val = {
        p: 1,
        n: 3,
        b: 3,
        r: 5,
        q: 9
      };
    const left = {
      w: {},
      b: {}
    };
    for (const p of st.b)
      if (p && p.toLowerCase() !== 'k') {
        const c = CR.colorOf(p);
        left[c][p.toLowerCase()] = (left[c][p.toLowerCase()] || 0) + 1
      }
    // `side` took the other colour's pieces
    const o = side === 'w' ? 'b' : 'w';
    let h = '',
      sc = 0;
    for (const k of ['q', 'r', 'b', 'n', 'p']) {
      const gone = Math.max(0, start[k] - (left[o][k] || 0));
      for (let i = 0; i < gone; i++) h += '<svg viewBox="0 0 45 45" class="pcx">' + CPIECE[o === 'w' ? k.toUpperCase() : k] + '</svg>';
      sc += val[k] * ((left[side][k] || 0) - (left[o][k] || 0))
    }
    return h + (sc > 0 ? '<span class="adv">+' + sc + '</span>' : '')
  },
  promHtml(st) {
    const c = this.cur,
      w = st.turn === 'w';
    return '<div class="chprom" id="chprom"><div>' + 'qrbn'.split('').map(x => '<button type="button" data-p="' + x + '">' + this.piece(w ? x.toUpperCase() : x) + '</button>').join('') + '</div></div>'
  },
  clocks() {
    const c = this.cur,
      g = c && this.G.get(c.id);
    if (!g || !$('#chz')) return;
    const k = CR.clocks(g, this.now()),
      run = g.state === 'play' && CR.plyOf(g) >= 2 && !c.pend;
    $$('#chz .chclk').forEach(el => {
      const s = el.dataset.side,
        ms = s === 'w' ? k.w : k.b;
      el.textContent = this.clock(ms);
      el.classList.toggle('run', run && k.turn === s);
      el.classList.toggle('low', g.state === 'play' && ms < 20e3 && g.tc >= 60);
      el.classList.toggle('turn', g.state === 'play' && k.turn === s)
    });
    // out of time: tell the server (it checks with its own clock)
    if (run && k[k.turn] <= 0 && Date.now() - (c.flagAt || 0) > 1500) {
      c.flagAt = Date.now();
      this.act(g.id, {
        a: 'flag'
      }).catch(() => this.get(g.id, true).then(x => x && this.changed(x)))
    }
    // fallback when live updates are down: ask every few seconds while waiting for the other player
    if (g.state === 'play' || g.state === 'open') {
      c.pollN = (c.pollN || 0) + 1;
      if (c.pollN % (RT.state === 'open' ? 100 : 30) === 0) this.get(g.id, true).then(x => {
        if (x && this.cur && this.cur.id === x.id) this.changed(x)
      })
    }
  },
  wireBoard(el, legal) {
    const c = this.cur,
      b = $('#chb', el);
    el.querySelectorAll('[data-c]').forEach(x => x.onclick = e => this.cmd(x.dataset.c, x));
    const pr = $('#chprom', el);
    if (pr) pr.onclick = e => {
      const x = e.target.closest('[data-p]');
      const m = c.prom;
      c.prom = null;
      if (x && m) this.move(m + x.dataset.p);
      else this.draw()
    };
    if (!b) return;
    const sqAt = (x, y) => {
      const r = b.getBoundingClientRect();
      if (x < r.left || y < r.top || x >= r.right || y >= r.bottom) return -1;
      const f = Math.floor((x - r.left) / r.width * 8),
        rr = 7 - Math.floor((y - r.top) / r.height * 8);
      return c.flip ? (7 - rr) * 8 + (7 - f) : rr * 8 + f
    };
    const tryMove = (f, to) => {
      const ms = legal.filter(m => m.f === f && m.t === to);
      if (!ms.length) return false;
      const uci = CR.sqName(f) + CR.sqName(to);
      if (ms.length > 1) {
        c.prom = uci;
        c.sel = -1;
        this.draw();
        return true
      }
      this.move(uci);
      return true
    };
    b.onpointerdown = e => {
      if (e.button) return;
      const s = sqAt(e.clientX, e.clientY);
      if (s < 0) return;
      if (c.sel >= 0 && c.sel !== s && tryMove(c.sel, s)) return;
      if (!legal.some(m => m.f === s)) {
        if (c.sel >= 0) {
          c.sel = -1;
          this.draw()
        }
        return
      }
      e.preventDefault();
      const again = c.sel === s;
      c.sel = s;
      this.draw();
      // drag the piece
      const nb = $('#chb'),
        cell = nb.querySelector('[data-s="' + s + '"]'),
        pc = cell && cell.querySelector('.pc');
      if (!pc) return;
      const size = cell.getBoundingClientRect().width;
      const ghost = pc.cloneNode(true);
      ghost.classList.add('ghost');
      ghost.style.width = ghost.style.height = size * 1.1 + 'px';
      let moved = false;
      const place = ev => {
        ghost.style.left = ev.clientX - size * .55 + 'px';
        ghost.style.top = ev.clientY - size * .55 + 'px'
      };
      const mv = ev => {
        if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
        if (!moved) {
          moved = true;
          document.body.appendChild(ghost);
          pc.style.opacity = .25
        }
        place(ev);
        const h = sqAt(ev.clientX, ev.clientY);
        nb.querySelectorAll('.hov').forEach(x => x.classList.remove('hov'));
        const hc = h >= 0 && nb.querySelector('[data-s="' + h + '"]');
        if (hc) hc.classList.add('hov')
      };
      const up = ev => {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        ghost.remove();
        if (!moved) {
          // a second tap on the same piece lets go of it
          if (again) {
            c.sel = -1;
            this.draw()
          }
          return
        }
        const to = sqAt(ev.clientX, ev.clientY);
        if (to >= 0 && to !== s && tryMove(s, to)) return;
        pc.style.opacity = '';
        nb.querySelectorAll('.hov').forEach(x => x.classList.remove('hov'))
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up)
    }
  },
  async move(uci) {
    const c = this.cur,
      g = c && this.G.get(c.id);
    if (!g) return;
    const n = CR.plyOf(g);
    c.sel = -1;
    c.pend = uci;
    this.draw();
    this.tock(g, uci);
    try {
      await this.act(g.id, {
        a: 'move',
        m: uci,
        n
      })
    } catch (e) {
      toast(e.message);
      if (this.cur === c) c.pend = null;
      const x = await this.get(g.id, true);
      if (x) this.changed(x);
      else this.draw()
    }
  },
  async cmd(k, btn) {
    const c = this.cur,
      g = c && this.G.get(c.id);
    if (!g) return;
    if (k === 'flip') {
      c.flip = !c.flip;
      return this.draw()
    }
    if (k === 'hide') {
      c.hideOver = true;
      return this.draw()
    }
    if (k === 'again') return this.ask(this.opp(g), g);
    try {
      if (k === 'resign') {
        const n = CR.plyOf(g);
        if (!await confirmBox(n < 2 ? t('Cancel this game?') : t('Resign this game?'), n < 2 ? '' : t('{n} wins the game.', {
            n: uname(USERS.get(this.opp(g)))
          }), n < 2 ? t('Cancel game') : t('Resign'), {
            danger: true
          })) return;
        await this.act(g.id, {
          a: 'resign'
        })
      } else if (k === 'undo' || k === 'undoyes') await this.act(g.id, {
        a: 'undo',
        yes: true
      });
      else if (k === 'undono') await this.act(g.id, {
        a: 'undo',
        yes: false
      });
      else if (k === 'draw') await this.act(g.id, {
        a: 'draw',
        yes: true
      });
      else if (k === 'drawyes') await this.act(g.id, {
        a: 'draw',
        yes: true
      });
      else if (k === 'drawno') await this.act(g.id, {
        a: 'draw',
        yes: false
      })
    } catch (e) {
      toast(e.message)
    }
  },
  // a short wooden "tock" when a piece lands (louder for a capture)
  tock(g, uci) {
    if (!PREFS.sounds) return;
    try {
      const A = actx();
      if (A.state === 'suspended') A.resume();
      const t0 = A.currentTime,
        len = .09,
        buf = A.createBuffer(1, Math.floor(A.sampleRate * len), A.sampleRate),
        d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6);
      const s = A.createBufferSource(),
        f = A.createBiquadFilter(),
        v = A.createGain();
      s.buffer = buf;
      f.type = 'bandpass';
      f.frequency.value = 900 + Math.random() * 120;
      f.Q.value = 4;
      v.gain.value = .5;
      s.connect(f).connect(v).connect(A.destination);
      s.start(t0)
    } catch (e) {}
  }
};
