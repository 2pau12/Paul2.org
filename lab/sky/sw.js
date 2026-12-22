// Only for the message in the evening. This file keeps nothing and changes nothing on the page.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { /* an empty one */ }
  e.waitUntil(self.registration.showNotification(String(d.title || 'Oradaro'), { body: String(d.body || ''), icon: '/icon-192.png', badge: '/badge.png', tag: String(d.tag || 'oradaro'), data: { to: String(d.to || '/') } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const to = new URL((e.notification.data || {}).to || '/', self.location.origin); if (to.origin !== self.location.origin) return;
  e.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) {
      if (new URL(c.url).pathname !== '/') continue; // only the map itself knows what to do with it
      try { await c.focus(); c.postMessage({ to: to.hash }); return; } catch { /* that window is gone */ }
    }
    await self.clients.openWindow(to.href);
  })());
});
