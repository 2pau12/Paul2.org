// embed.html: pick a town or an airport and how the small map looks, see it live, and copy the line of code for it. The map itself is small.html.
import { $, el, set, load } from './near.js';
(async () => {
  const [{ search, loadTowns, loadPorts, townsReady }, { tr, town, lang, de }, { zoneCity }, { count }] = await load('search', 'tongue', 'zone', 'count');
  const NAMES = $('#tongue'), LOOK = $('#look'), HIGH = $('#high'), q = $('#town-q'), list = $('#town-l'), books = { en: {}, [lang]: globalThis.book || {} };
  let at = null, turn = 0, typed = false; // at: { name: as our list has it, land, lat, lon, code: the letters of an airport, own: its name without the town }

  // 'São Paulo' -> 'sao-paulo': only for people who read the address, the server goes by the numbers
  const slug = (x) => x.toLowerCase().replace(/ł/g, 'l').replace(/ı/g, 'i').replace(/ø/g, 'o').replace(/ß/g, 'ss').replace(/đ/g, 'd').normalize('NFKD').replace(/[^\x00-\x7f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  async function line() { // everything goes by what is picked now
    const mine = ++turn, l = NAMES.value; if (!at) return; if (!books[l]) try { books[l] = (await import(`./tongues/${l}.js`)).default; } catch { /* then its title is in English */ }
    if (mine !== turn) return; const b = books[l] || {}, [own, of] = (b['@' + at.name] || '').split('|'), name = [own && (!of || !at.land || of === at.land) ? own : at.name, at.own].filter(Boolean).join(' '), what = "What's flying over {0} right now", title = (b[what] || what).replace('{0}', de(name, l));
    const path = `now/map/${at.code || `${slug(at.name) || 'town'}/${at.lat}/${at.lon}`}`, ask = [l === 'en' ? '' : 'lang=' + l, LOOK.value === 'auto' ? '' : 'look=' + LOOK.value].filter(Boolean).join('&'), url = path + (ask ? '?' + ask : ''), high = HIGH.value;
    const old = $('#show iframe'); if (old && old.dataset.url === url) old.style.height = high + 'px'; else { const f = el('iframe'); f.dataset.url = url; f.title = title; f.src = new URL(url, document.baseURI).href; f.style.cssText = `width:100%;height:${high}px;border:0;border-radius:12px`; $('#show').textContent = ''; $('#show').append(f); }
    const code = `<iframe src="https://oradaro.com/${url.replace('&', '&amp;')}" title="${title.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" style="width:100%;height:${high}px;border:0;border-radius:12px" loading="lazy"></iframe>`; if ($('#code').value !== code) { $('#code').value = code; set($('#done'), ''); fit(); }
  }
  function fit() { const c = $('#code'); c.style.height = 'auto'; c.style.height = c.scrollHeight + 2 + 'px'; } // all of it can be seen
  for (const s of [NAMES, LOOK, HIGH]) s.onchange = line; addEventListener('resize', fit);

  /* ---------- the place ---------- */
  const pick = (p, shown) => { at = p; q.value = ''; q.placeholder = shown; list.textContent = ''; set($('#town-m'), ''); line(); };
  function find() {
    const x = q.value.trim(); typed = true; set($('#town-m'), ''); if (x.length < 2) { list.textContent = ''; return; }
    Promise.all([loadTowns(), loadPorts()]).then(() => {
      if (q.value.trim() !== x) return; list.textContent = ''; if (!townsReady()) return set($('#town-m'), tr("The towns didn't load. Try again in a moment."));
      const hit = search(x, { only: true, town: (t, name, land) => ({ name, land, at: { name: t.en.split('|')[0], land: t.c, lat: t.lat, lon: t.lon } }), port: (a, land) => ({ code: a.code, name: a.name ? a.n : tr('{0} airport', a.n), land, at: { name: a.town, own: a.name, land: a.c, code: a.code } }), point: () => null }).list.filter(Boolean).slice(0, 6);
      if (!hit.length) return set($('#town-m'), tr('No town with this name. Try a larger one nearby.'));
      for (const h of hit) { const b = el('button', '', ...(h.code ? [el('b', '', h.code)] : []), el('span', '', h.name), el('span', '', h.land)); b.type = 'button'; b.onclick = () => pick(h.at, h.name); list.append(el('li', '', b)); }
    });
  }
  q.onfocus = () => { loadTowns(); loadPorts(); }; q.oninput = find; $('#town').onsubmit = (e) => { e.preventDefault(); const b = list.querySelector('button'); if (b) b.click(); };

  /* ---------- copy ---------- */
  $('#code').onfocus = () => $('#code').select();
  $('#copy').onclick = async () => {
    let ok = false; try { await navigator.clipboard.writeText($('#code').value); ok = true; } catch { $('#code').focus(); $('#code').select(); try { ok = document.execCommand('copy'); } catch { /* then by hand */ } }
    set($('#done'), ok ? tr('Copied. Now paste it into your page, where the map should be.') : tr("Copying didn't work. Select the text and copy it yourself.")); if (ok) count('embed-copy', true);
  };

  // It begins with the large city of this time zone
  const z = await zoneCity().catch(() => null); if (!typed && !at) { const p = z ? { name: z.town, land: '', lat: +z.lat.toFixed(2), lon: +z.lon.toFixed(2) } : { name: 'Brussels', land: 'BE', lat: 50.85, lon: 4.35 }; pick(p, town(p.name)); }
})();
