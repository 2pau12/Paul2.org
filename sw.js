// Nefima is offline: this takes the place of the app's worker (messenger-src/sw-app.js) in browsers that still have it,
// stops the alerts, clears what the app kept and removes itself.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  try { const s = await self.registration.pushManager.getSubscription(); if (s) await s.unsubscribe(); } catch (_) {}
  try { indexedDB.deleteDatabase('p2m'); } catch (_) {}
  try { for (const k of await caches.keys()) await caches.delete(k); } catch (_) {}
  await self.registration.unregister();
})()));
