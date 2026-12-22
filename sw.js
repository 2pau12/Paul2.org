// Nefima service worker: shows alerts for messages and calls. It does not cache the site.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Group names are end-to-end encrypted: the app keeps each group's key in IndexedDB so the alert
// can show the real name. The server only sends the locked name ("gm").
function groupKey(gid) {
  return new Promise((ok) => {
    try {
      const o = indexedDB.open('p2m', 1);
      o.onupgradeneeded = () => o.result.createObjectStore('gk');
      o.onerror = () => ok(null);
      o.onsuccess = () => {
        try {
          const r = o.result.transaction('gk').objectStore('gk').get(gid);
          r.onsuccess = () => ok(r.result || null);
          r.onerror = () => ok(null);
        } catch (_) { ok(null); }
      };
    } catch (_) { ok(null); }
  });
}
async function groupName(gid, gm) {
  try {
    const raw = await groupKey(gid);
    const p = String(gm || '').split('.');
    if (!raw || p[0] !== 'gm1' || p.length !== 3) return '';
    const u = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const k = await crypto.subtle.importKey('raw', u(raw), 'AES-GCM', false, ['decrypt']);
    const o = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u(p[1]) }, k, u(p[2]))));
    return String((o && o.n) || '').slice(0, 40);
  } catch (_) { return ''; }
}

// alerts always open the address this worker belongs to
const SITE = self.location.origin;
const API = /(^|\.)paul2\.org$/.test(self.location.hostname) ? 'https://api.paul2.org' : 'https://api.nefima.com';
const here = (u) => { try { const x = new URL(u); return /^(www\.)?(paul2\.org|nefima\.com)$/.test(x.hostname) ? SITE + '/' + x.search + x.hash : u; } catch (_) { return SITE + '/'; } };

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch (_) { d = { title: 'Nefima', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(show(d));
});

async function show(d) {
  if (d.gid && d.gm) {
    const n = await groupName(d.gid, d.gm);
    if (n) { if (d.type === 'rem') d.body = n; else d.title = n; }
  }
  const call = d.type === 'call';
  const tag = d.tag || (d.call ? 'call-' + d.call : 'nefima');
  const opts = {
    body: d.body || '',
    tag,
    renotify: true,
    requireInteraction: call,
    icon: d.type === 'calendar' ? '/calendar-192.png' : '/icon-192.png',
    badge: d.type === 'calendar' ? '/calendar-badge.png' : '/icon-192.png',
    data: { url: here(d.url), call: call, id: d.call || '', u: d.u || '', dk: d.dk || '', test: !!d.test },
  };
  if (call) {
    // A small alert in the corner of the screen that stays until it's answered, declined or the
    // caller gives up (then a "Missed call" alert with the same tag replaces it).
    opts.vibrate = [500, 250, 500, 250, 500, 250, 500];
    opts.actions = [{ action: 'answer', title: d.answer || 'Answer' }];
    if (d.dk || d.test) opts.actions.push({ action: 'decline', title: d.decline || 'Decline' });
    // Windows call-style alert with ringtone, where the browser supports it (ignored elsewhere)
    opts.scenario = 'incoming-call';
  }
  try { return await self.registration.showNotification(d.title || 'Nefima', opts); }
  catch (err) { if (!opts.scenario) throw err; delete opts.scenario; return self.registration.showNotification(d.title || 'Nefima', opts); }
}

// "Show a test call" in Settings > Notifications
self.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.type === 'testcall') e.waitUntil(show(Object.assign({}, d.alert, { type: 'call', call: 'test', test: true, url: SITE + '/#/settings/notifications' })));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const nd = e.notification.data || {};
  if (e.action === 'decline') {
    // decline without opening Nefima
    if (nd.test || !nd.dk) return;
    e.waitUntil(fetch(API + '/api/p2/call/decline', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ call: nd.id, u: nd.u, k: nd.dk }),
    }).catch(() => {}));
    return;
  }
  let url = (e.notification.data && e.notification.data.url) || SITE + '/';
  // tapping an incoming-call alert (or its Answer button) answers the call
  if (nd.call && !nd.test && /#\/call\/[a-z0-9]+$/i.test(url)) url += '/a';
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of open) {
      if (new URL(c.url).origin === self.location.origin) {
        await c.focus();
        c.postMessage({ type: 'open', url });
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
