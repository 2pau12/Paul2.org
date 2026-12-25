// "Share": a picture of what is over somebody at this moment, and a link that opens the same thing for a friend.
// The picture is painted here, on the device. A messenger shows one under the link, too, and gets it from our server: for a single thing there is a ready one, and for
// somebody's sky the server paints it from a list of what stands where in the picture. The page sends that list only when somebody really shares it. Neither says where somebody is.
import { tr, lang } from './tongue.js';
import { drawLogo } from './brand.js';
import { count } from './count.js';
import { drawAbove, drawPlane, big, fit, isPlane, ready } from './things.js';
import { save } from './remind.js';
import { inApp, apple } from './words.js';
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

/* ---------- the picture ---------- */
const W = 1080, H = 1350, EDGE = 64, WIDE = W - EDGE * 2, YELLOW = '#ffc629', BLACK = '#0f1012', SITE = 'oradaro.com';
const letters = (x, size, weight, wide) => { x.font = `${weight} ${size}px Archivo, system-ui, sans-serif`; x.fontStretch = wide ? 'semi-expanded' : 'normal'; x.letterSpacing = `${(-size * (wide ? .022 : .01)).toFixed(1)}px`; };
const sign = (x, text, right, y, size) => { const w = x.measureText(text).width, p = size * .3, a = right === null ? EDGE : right - w - p * 2; x.fillStyle = BLACK; x.beginPath(); if (x.roundRect) x.roundRect(a, y - size * .92, w + p * 2, size * 1.24, size * .16); else x.rect(a, y - size * .92, w + p * 2, size * 1.24); x.fill(); x.fillStyle = YELLOW; x.fillText(text, a + p, y); x.fillStyle = BLACK; return w + p * 2; }; // yellow on black, like the way to a gate

// what: { n: a number that stands on a sign before the words, head, sub, when: [time, day], sky: [{ thing, az, alt, turn }] or thing and face }
export async function poster(what) {
  const nice = (t) => (t || '').replace(/'/g, '’'), head = nice(what.head), sub = nice(what.sub), ask = nice(tr("What's over you?")), words = [what.n, head, sub, ...(what.when || []), ask].join(' '); await Promise.all([ready(what.sky ? 'icons' : what.thing), document.fonts && document.fonts.load('700 40px Archivo', words).catch(() => {})]);
  const c = el('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; x.fillStyle = YELLOW; x.fillRect(0, 0, W, H); x.fillStyle = BLACK; x.textBaseline = 'alphabetic';
  if (what.when) { x.textAlign = 'right'; letters(x, 38, 700); x.fillText(what.when[0], W - EDGE, 88); letters(x, 28, 520); x.fillText(what.when[1], W - EDGE, 124); x.textAlign = 'left'; }

  // The words, as large as they fit into two lines (three when they are long)
  let size = 104, lines, first; const lay = () => { letters(x, size, 740, true); first = what.n ? x.measureText(what.n).width + size * .82 : 0; lines = ['']; for (const w of head.split(' ')) { const k = lines.length - 1, t = lines[k] ? `${lines[k]} ${w}` : w; if (lines[k] && x.measureText(t).width + (k ? 0 : first) > WIDE) lines.push(w); else lines[k] = t; } return lines.every((l, i) => x.measureText(l).width + (i ? 0 : first) <= WIDE); };
  while (!(lay() && lines.length <= (size > 64 ? 2 : 3)) && size > 44) size -= 4;
  let y = 176 + size * .8; lines.forEach((l, i) => { if (i) y += size * 1.12; if (!i && what.n) sign(x, what.n, null, y, size); x.fillText(l, EDGE + (i ? 0 : first), y); });
  if (sub) { let s = 42; do letters(x, s--, 560); while (s > 24 && x.measureText(sub).width > WIDE); y += 66; x.fillText(sub, EDGE, y); }

  // A round piece of sky, as large as the words let it be
  const low = H - 158, r = Math.min(386, (low - y - 48) / 2), at = [W / 2, low - r - Math.max(0, (low - y - 48 - r * 2) / 2)]; x.beginPath(); x.arc(...at, r, 0, 7); x.fill();
  if (what.sky) {
    const deep = Math.min(85, ...what.sky.map((s) => s.alt)), w = Math.max(52, Math.min(120, 700 / Math.sqrt(what.sky.length))), all = what.sky.map((s) => { const d = (90 - s.alt) / (90 - deep) * (r - w * .6), a = s.az * Math.PI / 180; return { ...s, w: w * big(s.thing) ** .5, x: Math.sin(a) * d, y: -Math.cos(a) * d }; });
    for (let k = 0; k < 80; k++) for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) { // they make room for each other, all inside. So it doesn't tell the exact spot either, which one could work out from exact directions
      const a = all[i], b = all[j], dx = a.x - b.x || .1, dy = a.y - b.y || .1, d = Math.hypot(dx, dy), f = ((a.w + b.w) * .46 - d) / d * .25; if (f <= 0) continue; a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f;
      for (const o of [a, b]) { const h = Math.hypot(o.x, o.y), m = r - o.w * .54; if (h > m) { o.x *= m / h; o.y *= m / h; } }
    }
    what.placed = all.map((s) => [s.thing, s.x / r, s.y / r, s.turn / Math.PI * 180, s.w / r]);
    for (const s of all) for (const k of ['source-over', 'lighter']) { x.globalCompositeOperation = k; x.globalAlpha = k === 'lighter' ? .45 : 1; drawAbove(x, s.thing, at[0] + s.x, at[1] + s.y, s.w, s.turn); } x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; // a little brighter, on black
  } else if (isPlane(what.thing)) drawPlane(x, what.thing, ...at, r * 2.4, what.face || 68, 0);
  else { const [w, h] = fit(what.thing, r * 2.14, r * 1.74); x.drawImage(await ready(what.thing), at[0] - w / 2, at[1] - h / 2, w, h); }

  drawLogo(x, EDGE, 58, 330, BLACK, YELLOW, ...at); letters(x, 46, 740, true); const left = W - EDGE - sign(x, SITE, W - EDGE, H - 60, 46) - 24; for (let s = 46; s > 24 && EDGE + x.measureText(ask).width > left; s -= 2) letters(x, s, 740, true); x.fillText(ask, EDGE, H - 60);
  return c;
}

/* ---------- the link ---------- */
// oradaro.com/now/iss?iss.de opens the map with that on it. Behind the question mark: which ready picture the messenger shows, and the language of its words
export const address = (name, thing) => { const more = [thing, lang === 'en' ? '' : lang].filter(Boolean).join('.'); return `${location.origin}/now/${name}${more ? '?' + more : ''}`; };
// Somebody's sky gets a number of its own: this minute, so that our server knows whether the list can still be on its way, and six letters by chance. t: the time that stands in the picture
export function ownSky(t, twelve, right) {
  const id = (Math.floor(right / 6e4) % 36 ** 4).toString(36).padStart(4, '0') + [...crypto.getRandomValues(new Uint8Array(6))].map((n) => 'abcdefghijkmnpqrstuvwxyz23456789'[n % 32]).join(''), d = new Date(t), h = d.getHours(), two = (n) => String(n).padStart(2, '0');
  return { link: `${location.origin}/now/sky-${id}`, list: { id, l: lang, at: twelve ? `${h % 12 || 12}:${two(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}` : `${two(h)}:${two(d.getMinutes())}`, day: [d.getFullYear(), d.getMonth() + 1, d.getDate()] } };
}
function tell(what) { // for the messenger, which asks for the picture a moment later
  if (!what.list || !what.placed || what.told) return; what.told = true; const s = {}; for (const [k, ...v] of what.placed) (s[k] ||= []).push(...v.map((n, i) => Math.round(i === 2 ? ((n + 180) % 360 + 360) % 360 - 180 : n * 1000)));
  const send = (n) => fetch('/now/share', { method: 'POST', keepalive: true, body: JSON.stringify({ ...what.list, s }) }).then((r) => r.ok || r.status < 500 || Promise.reject(), () => Promise.reject()).catch(() => n && setTimeout(() => send(n - 1), 1500)); send(2);
}

/* ---------- the window ---------- */
export function makeShare() {
  let box = null, url = ''; const close = () => box && box.close(), hand = () => matchMedia('(pointer: coarse)').matches; // a phone or a tablet has a menu of its own for this. On a computer that one is small and odd: there the link is copied
  // what: as for poster(), and text and link for the friend
  function open(what) {
    if (!box) { box = el('dialog'); box.id = 'share'; box.addEventListener('click', (e) => { if (e.target === box) close(); }); box.addEventListener('close', () => { URL.revokeObjectURL(url); url = ''; }); document.body.append(box); }
    const x = el('button', 'text close', tr('Close')), h = el('h1', '', tr('Share')), im = el('img'), p = el('p', 'lead', what.text + ' '), a = el('b', '', what.link.replace(/^https?:\/\//, '')), link = el('button', 'main'), pic = el('button', 'soft'), say = el('p', 'dim', tr('The link shows this picture, but not where you are.')), menu = hand() && !!navigator.share;
    for (const b of [x, link, pic]) b.type = 'button'; x.onclick = close; h.id = 'share-h'; h.tabIndex = -1; h.autofocus = true; box.setAttribute('aria-labelledby', h.id); p.append(a); say.setAttribute('role', 'status'); im.alt = [what.n, what.head, what.sub].filter(Boolean).join(' '); im.width = W; im.height = H;
    let file = null; const made = poster(what).then((c) => new Promise((r) => c.toBlob(r, 'image/jpeg', .92))).then((b) => { file = new File([b], 'oradaro.jpg', { type: b.type }); URL.revokeObjectURL(url); im.src = url = URL.createObjectURL(b); });
    const files = () => { try { return menu && !!navigator.canShare && navigator.canShare({ files: [file || new File(['x'], 'oradaro.jpg', { type: 'image/jpeg' })] }); } catch { return false; } }; let told = false; const sent = () => { if (!told) count('share', true); told = true; };
    const copy = async () => { tell(what); let ok = true; try { await navigator.clipboard.writeText(what.link); } catch { getSelection().selectAllChildren(a); ok = document.execCommand('copy'); } if (!ok) return void (say.textContent = tr('Copy the link above.')); sent(); link.textContent = tr('Copied'); say.textContent = tr('Now paste it wherever you like.'); };
    const out = async (what1, or) => { if (what1.text) tell(what); try { await navigator.share(what1); sent(); close(); } catch (e) { if (e.name !== 'AbortError') or(); } }; // AbortError: they changed their mind
    // Both have to arrive. On Android the picture goes with the words and the link below it. On the iPhone WhatsApp and others take either a picture or words and the other would
    // be gone, so there the link goes, and the messenger shows the picture under it.
    const first = files() && !apple; link.textContent = !menu ? tr('Copy the link') : first ? tr('Send only the link') : tr('Send picture and link'); link.onclick = () => (menu ? out({ text: what.text, url: what.link }, copy) : copy()); if (first) { pic.className = 'main'; link.className = 'soft'; }
    const keep = () => { save(file, file.name); sent(); say.textContent = tr('The picture is in your downloads.'); }; pic.textContent = first ? tr('Send picture and link') : files() ? tr('Send only the picture') : tr('Save the picture'); if (inApp && !files()) { pic.hidden = true; say.textContent = tr('Hold your finger on the picture to save it.'); } pic.onclick = async () => { await made; if (!files()) keep(); else out({ files: [file], ...(first ? { text: `${what.text} ${what.link}` } : {}) }, keep); };
    const s = el('div', 'softs'); if (first) s.append(pic, link); else s.append(link, pic); const t = el('div', 'say'); t.append(p, s, say); box.replaceChildren(h, x, im, t); if (!box.open) box.showModal(); box.scrollTop = 0; h.focus(); return made;
  }
  return { open, close, get isOpen() { return !!box && box.open; } };
}
