// Paul2 service worker: shows alerts for messages and calls. It does not cache the site.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch (_) { d = { title: 'Paul2', body: e.data ? e.data.text() : '' }; }
  const call = d.type === 'call';
  const tag = d.tag || (d.call ? 'call-' + d.call : 'paul2');
  const opts = {
    body: d.body || '',
    tag,
    renotify: true,
    requireInteraction: call,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    data: { url: d.url || 'https://paul2.org/', call: call },
  };
  if (call) {
    opts.vibrate = [500, 250, 500, 250, 500, 250, 500];
    opts.actions = [{ action: 'answer', title: d.answer || 'Answer' }];
  }
  e.waitUntil(self.registration.showNotification(d.title || 'Paul2', opts));
});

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
