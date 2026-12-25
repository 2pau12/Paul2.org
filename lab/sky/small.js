// The small live map that other people put on their website (embed.html makes the line of code for it): one town or airport, the planes around it,
// and when the space station can be seen from there next. The helper writes the place and the sentences into small.html, see framed_page in server/p2sky.py.
// It stores nothing and asks nobody but our server. While nobody sees it, it rests.
if (typeof globalThis === 'undefined') window.globalThis = window;
const html = document.documentElement, $ = (s) => document.querySelector(s), here = document.body.dataset, HOME = 'https://oradaro.com/';
globalThis.book = JSON.parse($('#book').textContent); // before the other programs: they read it while they load
const get = (...names) => Promise.all(names.map((n) => import(`./${n}.js`)));
get('ground', 'flight', 'words', 'tongue', 'things', 'brand').then(begin, () => { $('#say').textContent = 'oradaro.com'; setTimeout(() => location.reload(), 3e4); }); // no connection: the page has long been loaded by then

function begin([{ RAD, makeSpot, planeLook, planeNow, life, clamp, norm360 }, { read, route }, { planeWords, far, high, speed, hm, day, wind, cap, inTime }, { tr, town, lang, de }, { planeThing, big, ICONS }, { logo }]) {
  const lat = +here.lat, lon = +here.lon, spot = makeSpot(lat, lon), port = here.port, [place, own] = here.name.split('|'), name = [town(place, here.land), own].filter(Boolean).join(' ');
  const of = de(name), set = (e, x) => { if (e.textContent !== x) e.textContent = x; }, to = (page, q) => `${HOME}${page}?${q ? q + '&' : ''}${lang === 'en' || page ? '' : `lang=${lang}&`}ref=embed`, folder = lang === 'en' ? '' : lang + '/';
  const OVER = 10, NEAR = 40, SHORT = 68, LONG = 150; // km: what counts as over the town, and as near it. How much the short side of the map shows, and the long side at most
  let planes = [], lag = 0, heard = 0, failed = 0, off = false, timer = 0, touched = Date.now(), seen = typeof IntersectionObserver === 'undefined';
  const now = () => Date.now() + lag, rests = () => Date.now() - touched > 18e5, calm = matchMedia('(prefers-reduced-motion: reduce)');
  html.dir = 'ltr'; document.title = tr("What's flying over {0} right now", of); $('#map').setAttribute('aria-label', document.title); set($('#say'), tr('Listening for planes'));

  /* ---------- the look ---------- */
  const LOOK = {
    dark: { ground: '#15181c', green: '#17201c', built: '#1f2429', water: '#0c1f35', river: '#133150', road: '#414953', border: 'rgba(255,255,255,.36)', ink: '#dfe3e7', halo: 'rgba(6,8,11,.88)', ring: 'rgba(255,198,41,.6)', trail: '255,255,255', edge: 'rgba(4,6,9,.7)', dim: 'rgba(214,221,228,.8)', under: 'rgba(21,24,28,.72)' },
    light: { ground: '#f4f4f1', green: '#e2ebdb', built: '#e4e4e2', water: '#bcd2e4', river: '#a9c4da', road: '#c6cbd3', border: 'rgba(77,88,102,.62)', ink: '#23282f', halo: 'rgba(255,255,255,.92)', ring: 'rgba(150,104,0,.75)', trail: '40,48,58', edge: '#3b434d', dim: '#3b434d', under: 'rgba(244,244,241,.74)' },
  };
  const device = matchMedia('(prefers-color-scheme: light)'); let C = LOOK.dark;
  function look() { const l = html.dataset.look === 'auto' ? (device.matches ? 'light' : 'dark') : html.dataset.look; html.dataset.now = l; C = LOOK[l]; paper = null; stamps.clear(); }

  /* ---------- the map ---------- */
  const map = $('#map'), x = map.getContext('2d'), WIDE = Math.cos(lat * RAD) * 6371.0088, north = (a) => Math.asinh(Math.tan(a * RAD)) * WIDE, NORTH = north(lat); let W = 0, H = 0, D = 1, s = 1, ground = null, paper = null, called = null; // called: where its own name stands
  const at = (q) => ({ x: W / 2 + (((q.lon - lon + 540) % 360) - 180) * RAD * WIDE * s, y: H / 2 - (north(q.lat) - NORTH) * s }); // km around the middle, as on every map of this kind
  function size() { const r = $('#box').getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); D = Math.min(3, devicePixelRatio || 1); s = Math.max(Math.min(W, H) / SHORT, Math.max(W, H) / LONG); map.width = Math.round(W * D); map.height = Math.round(H * D); paper = null; draw(); }
  const font = (px, w = 500) => `${w} ${px}px Archivo, system-ui, sans-serif`;
  function sign(p, text, a, b) { // like at an airport: black on yellow
    p.font = font(10, 700); const w = Math.ceil(p.measureText(text).width) + 8; p.fillStyle = '#ffc629'; p.fillRect(a - w / 2, b - 7, w, 14); p.fillStyle = '#0f1012'; p.fillText(text, a, b + .5); return w;
  }
  function print() { // everything that doesn't move
    paper = document.createElement('canvas'); paper.width = map.width; paper.height = map.height; const p = paper.getContext('2d'); p.scale(D, D); p.fillStyle = C.ground; p.fillRect(0, 0, W, H); p.lineJoin = p.lineCap = 'round'; p.textAlign = 'center'; p.textBaseline = 'middle';
    const k = s * .05, line = (l, close) => { let a = 0, b = 0; for (let i = 0; i < l.length; i += 2) { a += l[i]; b += l[i + 1]; p[i ? 'lineTo' : 'moveTo'](W / 2 + a * k, H / 2 - b * k); } if (close) p.closePath(); }; // the ground comes in steps of 50 m
    if (ground) {
      for (const n of ['green', 'built', 'water']) { p.fillStyle = C[n]; for (const area of ground[n]) { p.beginPath(); for (const l of area) line(l, true); p.fill(); } }
      for (const [n, w] of [['river', 1], ['road', 1], ['border', 1.1]]) { p.strokeStyle = C[n]; p.lineWidth = w; p.beginPath(); for (const l of ground[n]) line(l); p.stroke(); }
    }
    p.strokeStyle = C.ring; p.lineWidth = 1.2; p.setLineDash([3, 4]); p.beginPath(); p.arc(W / 2, H / 2, OVER * s, 0, 7); p.stroke(); p.setLineDash([]); // over the town: that is meant by it
    const full = [], free = (a, b, w, h) => { const o = [a - w / 2, b - h / 2, a + w / 2, b + h / 2]; if (o[0] < 2 || o[1] < 2 || o[2] > W - 2 || o[3] > H - 16 || full.some((q) => o[0] < q[2] && o[2] > q[0] && o[1] < q[3] && o[3] > q[1])) return false; full.push(o); return true; };
    p.font = font(14, 650); const own = p.measureText(name).width, side = own < W * .7, ports = ((ground && ground.ports) || []).filter((q) => q[2] !== port).map(([a, b, code]) => [W / 2 + a * k, H / 2 - b * k, code]); full.push([W / 2 - 10, H / 2 - 10, W / 2 + 10, H / 2 + 10]);
    const [mine] = [[0, 19], [0, -19], [own / 2 + 13, 0], [-own / 2 - 13, 0]].map(([a, b]) => { const o = [W / 2 + a - own / 2 - 4, H / 2 + b - 9, W / 2 + a + own / 2 + 4, H / 2 + b + 9]; return { o, a: W / 2 + a, b: H / 2 + b, n: ports.filter(([u, v]) => u + 19 > o[0] && u - 19 < o[2] && v + 9 > o[1] && v - 9 < o[3]).length + (o[0] < 4 || o[2] > W - 4 ? 9 : 0) }; }).sort((a, b) => a.n - b.n); if (side) full.push(mine.o); // its own name stands where it hides no airport: Kennedy next to "New York City"
    if (ground) {
      for (const [u, v, code] of ports) if (free(u, v, 38, 18)) sign(p, code, u, v);
      for (const [a, b, n, land] of ground.towns) { if (Math.hypot(a, b) < 120) continue; const t = town(n, land), u = W / 2 + a * k, v = H / 2 - b * k; p.font = font(12); if (free(u, v, p.measureText(t).width + 10, 18)) write(p, t, u, v, font(12)); }
    }
    p.fillStyle = '#ffc629'; p.strokeStyle = '#0f1012'; p.lineWidth = 2; p.beginPath(); p.arc(W / 2, H / 2, 5.5, 0, 7); p.fill(); p.stroke(); called = side ? mine : null;
  }
  function write(p, t, a, b, f) { p.font = f; p.textAlign = 'center'; p.textBaseline = 'middle'; p.lineJoin = 'round'; p.strokeStyle = C.halo; p.lineWidth = 3; p.strokeText(t, a, b); p.fillStyle = C.ink; p.fillText(t, a, b); }

  /* ---------- the planes ---------- */
  const FIRST = ICONS.indexOf('a320'), CELL = 88, COLS = 6, sheet = new Image(), stamps = new Map(); sheet.onload = () => { stamps.clear(); draw(); }; sheet.src = '/art/flock1.webp'; // all planes from above, in the order of things.js
  function stamp(thing) { // one kind of plane as large as it is needed, with a thin edge, so that a white one is also seen on light ground
    let c = stamps.get(thing); if (c || !sheet.complete || !sheet.naturalWidth) return c; const i = ICONS.indexOf(thing) - FIRST, w = Math.round((W < 420 ? 30 : 35) * crowd * big(thing)), m = 3; c = document.createElement('canvas'); c.w = w + m * 2; c.width = c.height = Math.ceil(c.w * D);
    const p = c.getContext('2d'), put = (g, a, b) => g.drawImage(sheet, (i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL, m + a, m + b, w, w), e = document.createElement('canvas'); e.width = e.height = c.width; const q = e.getContext('2d'); q.scale(D, D); put(q, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = thing === 'heli' ? C.dim : C.edge; q.fillRect(0, 0, c.w, c.w);
    p.scale(D, D); for (let a = 0; a < 8; a++) p.drawImage(e, Math.cos(a * Math.PI / 4) * .9, Math.sin(a * Math.PI / 4) * .9, c.w, c.w); put(p, 0, 0); stamps.set(thing, c); return c;
  }
  let chosen = '', tapped = 0, held = 0, crowd = 1, drawn = [];
  const alive = (t) => planes.filter((p) => t - p.at < Math.min(life(p), 3e5) && (p.ft > 300 || planeThing(p) === 'heli'));
  function draw() {
    if (!W) return; if (!paper) print(); const t = now(), d = new Date(t); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(paper, 0, 0); x.setTransform(D, 0, 0, D, 0, 0); drawn = [];
    for (const p of alive(t)) {
      const q = planeNow(p, d), o = at(q), age = clamp((Date.now() - p.came) / 1500, 0, 1), rest = (1 - age) * (1 - age); if (p.dx) { o.x += p.dx * rest; o.y += p.dy * rest; } // new positions are reached smoothly, not with a jump
      if (o.x < -30 || o.y < -30 || o.x > W + 30 || o.y > H + 30) continue; o.p = p; o.track = q.track; drawn.push(o);
    }
    drawn.sort((a, b) => a.p.ft - b.p.ft); let eye = null; const c = drawn.length > 26 ? .76 : drawn.length < 21 ? 1 : crowd; if (c !== crowd) { crowd = c; stamps.clear(); } // over New York they are drawn smaller
    for (const o of drawn) { // the way it came, about the last forty seconds
      const v = o.p.kt * 1.852 / 3600 * 45 * s + 16, a = o.track * RAD, u = o.x - Math.sin(a) * v, w = o.y + Math.cos(a) * v, g = x.createLinearGradient(o.x, o.y, u, w); g.addColorStop(0, `rgba(${C.trail},.5)`); g.addColorStop(1, `rgba(${C.trail},0)`); x.strokeStyle = g; x.lineWidth = 1.4; x.beginPath(); x.moveTo(o.x, o.y); x.lineTo(u, w); x.stroke();
    }
    for (const o of drawn) {
      if (o.p.hex === chosen) { eye = o; x.fillStyle = C.under; x.strokeStyle = '#ffc629'; x.lineWidth = 2; x.beginPath(); x.arc(o.x, o.y, 21, 0, 7); x.fill(); x.stroke(); }
      const c = stamp(planeThing(o.p)); if (!c) continue; x.save(); x.translate(o.x, o.y); x.rotate(o.track * RAD); x.drawImage(c, -c.w / 2, -c.w / 2, c.w, c.w); x.restore();
    }
    if (called) write(x, name, called.a, called.b, font(14, 650)); // above the planes: they come in to Heathrow right over the word "London"
    const r = eye && map.getBoundingClientRect(); if (r) brand.look(r.left + eye.x, r.top + eye.y); else brand.look(); // the two o's of our name look at the plane that is talked about
  }
  map.onclick = (e) => { const r = map.getBoundingClientRect(), near = drawn.map((o) => ({ o, d: Math.hypot(e.clientX - r.left - o.x, e.clientY - r.top - o.y) })).sort((a, b) => a.d - b.d)[0]; if (near && near.d < 34) { chosen = near.o.p.hex; tapped = Date.now(); say(); draw(); } };
  map.onmousemove = (e) => { const r = map.getBoundingClientRect(); map.style.cursor = drawn.some((o) => Math.hypot(e.clientX - r.left - o.x, e.clientY - r.top - o.y) < 24) ? 'pointer' : ''; };

  /* ---------- what it says ---------- */
  function say() {
    const t = new Date(now()), all = alive(+t).map((p) => ({ p, r: planeLook(p, t, spot) })).sort((a, b) => a.r.ground - b.r.ground), over = all.filter((o) => o.r.ground < OVER).length, near = all.filter((o) => o.r.ground < NEAR).length, deaf = !heard || off || Date.now() - heard > 36e4, n = !port && over ? over : near;
    $('#n').hidden = deaf || !n; set($('#n'), String(n));
    set($('#say'), rests() ? tr('The planes are taking a break') : deaf ? (off ? tr('The planes are taking a break') : failed > 1 ? tr('No connection to the planes') : tr('Listening for planes')) : !n ? tr('No plane is near {0} right now', of) : port ? tr('{0?plane is|planes are} around {1} airport right now', n, of) : over ? tr('{0?plane is|planes are} over {1} right now', n, of) : tr('{0?plane is|planes are} near {1} right now', n, of));
    const mine = all.find((o) => o.p.hex === chosen), first = all[0]; if (deaf || !first) chosen = ''; else if (!mine || (Date.now() - tapped > 45e3 && Date.now() - held > 6e3 && first.r.ground < mine.r.ground * .8)) { chosen = first.p.hex; held = Date.now(); } // the closest one, but not a new one every second
    const o = all.find((q) => q.p.hex === chosen), card = $('#card'); card.hidden = !o; if (!o) return; const w = planeWords(o.p), way = route(o.p);
    const there = drawn.some((d) => d.p.hex === chosen && d.x > 0 && d.y > 0 && d.x < W && d.y < H), facts = `${tr('{0} high', high(o.r.m / 1000))}, ${speed(o.p.kt * 1.852, 10)}`; set($('#t'), w.title); set($('#r'), there ? way || w.id : tr('The closest one is {0} away.', far(o.r.ground))); set($('#f'), there ? facts : way || facts); const link = w.number ? to('', 'flight=' + encodeURIComponent(w.number.replace(/\s/g, ''))) : to(''); if (card.href !== link) card.href = link;
  }

  /* ---------- from our server ---------- */
  async function load() {
    clearTimeout(timer); if (!seen || document.hidden || rests()) return; let wait = 3e4;
    try {
      const r = await fetch(`/now/over/${lat}/${lon}`); if (!r.ok) throw new Error(String(r.status)); const j = await r.json(), t = Date.now(); failed = 0; off = !j.ok && j.wait > 6e4; wait = j.wait;
      if (j.ok) {
        const by = $('#by a'), own = /^Fly/.test(j.src); by.href = own ? 'https://flyitalyadsb.com' : 'https://adsb.lol'; set(by, tr('Planes: {0}', own ? 'FlyItalyADSB, CC BY-SA 4.0' : 'ADSB.lol (ODbL)'));
        const old = new Map(planes.map((p) => [p.hex, p])), was = new Date(now()); lag = j.now - t; const is = new Date(now()); planes = read(j, j.planes, 0); heard = t;
        for (const p of planes) { p.wide = true; p.came = t; const o = old.get(p.hex); if (o && W) { const a = at(planeNow(o, was)), b = at(planeNow(p, is)); if (Math.hypot(a.x - b.x, a.y - b.y) < 60) { p.dx = a.x - b.x; p.dy = a.y - b.y; } } } // wide: they are flown on for five minutes, as on the large map from afar
      }
    } catch { failed++; }
    clearTimeout(timer); timer = setTimeout(load, wait); say(); draw();
  }
  async function dig(n = 0) { try { const r = await fetch(`/now/ground/${here.ground}/${lat}/${lon}`); if (!r.ok) throw new Error(String(r.status)); ground = await r.json(); paper = null; draw(); } catch { if (n < 5) setTimeout(() => dig(n + 1), 8000 * 2 ** n); } }

  /* ---------- the space station ---------- */
  // The same program as on station.html works out here when one really sees it: in the dark, in sunlight up there and high enough.
  let pass = null; const local = Math.abs(-new Date().getTimezoneOffset() / 60 - lon / 15) < 3.2; // somebody far away would read our times wrongly: then it says how long it still takes
  function station() {
    if (typeof Worker === 'undefined') return; let w; try { w = new Worker(new URL('./sats-worker.js', import.meta.url), { type: 'module' }); } catch { return; }
    const ask = () => w.postMessage({ do: 'passes', key: 'iss', ids: [25544], lat, lon, h: 0, bright: true, from: Date.now() - 72e4, hours: 96, high: 15 });
    w.onerror = (e) => { e.preventDefault(); w.terminate(); }; w.onmessage = ({ data }) => { if (data.is === 'loaded') ask(); else if (data.is === 'passes') { pass = data.list; stationSays(); } };
    fetch('/live/stations.gz').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((b) => w.postMessage({ do: 'load', data: b }, [b])).catch(() => w.terminate()); setInterval(() => { if (!document.hidden && seen) ask(); }, 36e5);
  }
  function stationSays() {
    const t = Date.now(), p = pass && pass.find((q) => q.end.t > t), box = $('#iss'); box.hidden = !p; if (!p) return; const on = p.start.t <= t; box.href = to(`${folder}station.html`);
    set($('#it'), tr('Space station')); set($('#ir'), on ? tr('You can see it now') : local ? `${cap(day(p.start.t, t, true))}, ${hm(p.start.t)}` : cap(inTime(p.start.t - t))); const more = $('#id'); set(more, on ? tr('until {0}', hm(p.end.t)) : tr('Look {0}', wind(p.start.az).to)); more.hidden = false; more.hidden = box.scrollWidth > box.clientWidth; // half a word helps nobody
  }

  /* ---------- begin ---------- */
  const brand = logo(); $('#home').prepend(brand.el); $('#home').href = to(''); set($('#more'), tr('See more on {0}', 'oradaro.com'));
  look(); (device.addEventListener ? device.addEventListener.bind(device, 'change') : device.addListener.bind(device))(() => { look(); draw(); });
  if (typeof ResizeObserver === 'undefined') { addEventListener('resize', size); size(); } else new ResizeObserver(size).observe($('#box'));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { paper = null; draw(); });
  let begun = false; const wake = () => { touched = Date.now(); if (!begun) { begun = true; dig(); setTimeout(station, 2500); } load(); };
  for (const k of ['pointermove', 'pointerdown', 'touchstart', 'keydown']) addEventListener(k, () => { const r = rests(); touched = Date.now(); if (r) load(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && seen) wake(); });
  if (seen) wake(); else new IntersectionObserver((l) => { const is = l[l.length - 1].isIntersecting; if (is && !seen) { seen = true; wake(); } else seen = is; }, { rootMargin: '80px' }).observe(document.body);
  let last = 0, said = 0; const step = (t) => { requestAnimationFrame(step); if (!seen || document.hidden || t - last < (calm.matches ? 2000 : 80)) return; last = t; draw(); if (t - said > 1000) { said = t; say(); if (pass) stationSays(); } }; requestAnimationFrame(step);
}
