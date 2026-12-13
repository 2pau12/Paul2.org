// Paul2 service worker: shows alerts for messages and calls. It does not cache the site.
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

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch (_) { d = { title: 'Paul2', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(show(d));
});

async function show(d) {
  if (d.gid && d.gm) {
    const n = await groupName(d.gid, d.gm);
    if (n) { if (d.type === 'rem') d.body = n; else d.title = n; }
  }
  const call = d.type === 'call';
  const tag = d.tag || (d.call ? 'call-' + d.call : 'paul2');
  const opts = {
    body: d.body || '',
    tag,
    renotify: true,
    requireInteraction: call,
    icon: d.type === 'calendar' ? '/calendar-192.png' : '/icon-192.png',
    badge: d.type === 'calendar' ? '/calendar-badge.png' : '/icon-192.png',
    data: { url: d.url || 'https://paul2.org/', call: call },
  };
  if (call) {
    opts.vibrate = [500, 250, 500, 250, 500, 250, 500];
    opts.actions = [{ action: 'answer', title: d.answer || 'Answer' }];
  }
  return self.registration.showNotification(d.title || 'Paul2', opts);
}

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  let url = (e.notification.data && e.notification.data.url) || 'https://paul2.org/';
  // tapping an incoming-call alert (or its Answer button) answers the call
  if (e.notification.data && e.notification.data.call && /#\/call\/[a-z0-9]+$/i.test(url)) url += '/a';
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
