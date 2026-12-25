// What the pages that answer one question live have in common (above.js: plane.html and helicopter.html, tonight.js: station.html, starlink.html and light.html, liftoff.js: rocket.html, crew.js: astronauts.html).
// Each page stands in its own language already. Only what changes is written by a script, and so is the place it answers for.
export const html = document.documentElement, page = html.dataset.page, $ = (s) => document.querySelector(s);
export const el = (tag, cls, ...x) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...x); return e; };
export const set = (e, x) => { if (e.textContent !== x) e.textContent = x; };
export const together = (x) => x.replace(/(\d) (km|m|min|mi|ft|mph)\b/g, '$1\u00a0$2'); // '40 km' is never torn apart at the end of a line
const keep = { get: (k) => { try { return JSON.parse(localStorage.getItem('sky-' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('sky-' + k, JSON.stringify(v)); } catch { /* private window */ } } };

// The language comes before every other file: they read it while they load
export async function load(...names) {
  if (html.lang !== 'en') try { globalThis.book = (await import(`./tongues/${html.lang}.js`)).default; } catch { /* then what changes is in English */ }
  return Promise.all(names.map((n) => import(`./${n}.js`)));
}

// How far this device's clock is off, in milliseconds. The server says the time in whole seconds, so less than 2.5 of them count as right
export async function clockOff() {
  try { const a = Date.now(), r = await fetch('data/zones.json', { method: 'HEAD', cache: 'no-store' }), b = Date.now(), off = Date.parse(r.headers.get('date')) + 500 - (a + b) / 2; return b - a < 4000 && Math.abs(off) > 2500 ? off : 0; } catch { return 0; }
}

// The program that knows all satellites, and their orbits from our server. heard(m) gets its answers, what comes back sends it questions.
// What doesn't come (a tunnel, a lift) is asked for again, after 2 seconds, 4, 8 and so on. And every twelve hours there are new orbits, for a page that stays open.
export function satellites(heard, failed = () => {}) {
  let worker = null, orbits = null, tries = 0, got = 0; const later = (f) => { failed(); setTimeout(f, 1000 * Math.min(30, Math.pow(2, ++tries))); };
  const give = () => { if (orbits) { const b = orbits.slice(0); worker.postMessage({ do: 'load', data: b }, [b]); } };
  const start = () => { const w = worker = new Worker('sats-worker.js', { type: 'module' }); w.onmessage = ({ data }) => heard(data); w.onerror = (e) => { e.preventDefault(); w.terminate(); later(() => { start(); give(); }); }; };
  const ask = () => fetch('live/sats.gz').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => { orbits = b; got = Date.now(); give(); }, () => later(ask));
  start(); ask(); setInterval(() => { if (!document.hidden && got && Date.now() - got > 432e5) { got = 0; ask(); } }, 6e4); return (m) => worker.postMessage(m);
}

// The place the map knows, or the large city of the time zone. moved(spot, town): now, and whenever somebody picks another one. From then on the map and the board know it, too.
// town: its name, as long as only that is known and not the exact spot
export async function place(moved) {
  const [{ makeSpot }, { nf }, { tr, town }, { search, loadTowns, townsReady }, { zoneCity }] = await Promise.all(['ground', 'words', 'tongue', 'search', 'zone'].map((n) => import(`./${n}.js`)));
  let known = false; const say = (id, x) => set($(id), x);
  const go = (lat, lon, name, only = '') => { known = true; say('#near-t', name); $('#here').hidden = name === tr('Your exact spot'); moved(makeSpot(lat, lon), only); };
  const own = (lat, lon, how, name) => { keep.set('spot', { lat: +lat.toFixed(5), lon: +lon.toFixed(5), h: 0, how, town: how === 'gps' ? '' : name }); say('#near-m', ''); go(lat, lon, how === 'gps' ? tr('Your exact spot') : name, how === 'gps' ? '' : name); };
  $('#here').onclick = () => {
    const no = () => say('#near-m', tr("This browser can't share your location. Search for your town instead.")); if (!navigator.geolocation) return no(); say('#near-m', tr('Finding your spot'));
    navigator.geolocation.getCurrentPosition((p) => own(p.coords.latitude, p.coords.longitude, 'gps'), no, { enableHighAccuracy: true, timeout: 20000, maximumAge: 15000 });
  };
  const q = $('#town-q'), list = $('#town-l'); q.onfocus = loadTowns;
  q.oninput = () => {
    const x = q.value.trim(); say('#town-m', ''); if (x.length < 2) return list.replaceChildren();
    loadTowns().then(() => {
      if (q.value.trim() !== x) return; if (!townsReady()) return say('#town-m', tr("The towns didn't load. Try again in a moment."));
      const hit = search(x, { only: true, town: (t, name, land) => ({ name, land, lat: t.lat, lon: t.lon }), point: (lat, lon) => ({ name: `${lat}, ${lon}`, land: '', lat, lon }) }).list.slice(0, 5); if (!hit.length) say('#town-m', tr('No town with this name. Try a larger one nearby.'));
      list.replaceChildren(...hit.map((h) => { const b = el('button', '', h.name, h.land ? el('span', '', h.land) : ''); b.type = 'button'; b.onclick = () => { q.value = ''; q.blur(); list.replaceChildren(); own(h.lat, h.lon, 'town', h.name); }; return el('li', '', b); }));
    });
  };
  $('#town').onsubmit = (e) => { e.preventDefault(); const b = list.querySelector('button'); if (b) b.click(); };
  const last = keep.get('spot'); if (last && Number.isFinite(last.lat) && Number.isFinite(last.lon)) return go(last.lat, last.lon, last.how === 'gps' ? tr('Your last spot') : town(last.town || '') || `${nf(last.lat, 2)}, ${nf(last.lon, 2)}`, last.how === 'town' ? town(last.town || '') : '');
  let z = null; try { z = await zoneCity(); } catch { /* then a place that stands for all */ } if (known) return; if (z) go(z.lat, z.lon, tr('Near {0}', town(z.town)), town(z.town)); else go(50.8467, 4.3525, town('Brussels'), town('Brussels'));
}
