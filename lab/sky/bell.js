// The message in the evening: what flew over your markers today. Off until somebody switches it on.
import { call, trouble } from './account.js';

const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export function makeBell({ account, keep, changed }) {
  let busy = false, said = ''; const on = () => can && Notification.permission === 'granted' && !!account.me && keep.get('bell', '') === account.me.id;
  const worker = () => navigator.serviceWorker.register('sw.js', { scope: '/' }).then(() => navigator.serviceWorker.ready);
  const mine = async () => { const r = await navigator.serviceWorker.getRegistration('/'); return r && r.pushManager.getSubscription(); };
  async function give(sub) { // tells our server where this device can be reached
    const j = sub.toJSON(); return call('/now/bell', { token: account.me.token, body: { endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth }, zone: zone() } });
  }
  async function ring() { // straight from the tap: browsers only ask then
    if (busy || !account.me) return; busy = true; said = ''; changed();
    try {
      const p = await Notification.requestPermission(); if (p !== 'granted') { said = p === 'denied' ? 'Messages from this page are switched off in your browser. You can allow them in its settings for this page.' : ''; return; }
      const [w, k] = await Promise.all([worker(), call('/now/bell', {})]); if (!k.ok) { said = trouble(k, "That didn't work. Try again later."); return; }
      const key = bytes(k.data.key), old = await w.pushManager.getSubscription(), same = old && old.options && old.options.applicationServerKey && String(new Uint8Array(old.options.applicationServerKey)) === String(key); if (old && !same) await old.unsubscribe();
      const r = await give(same ? old : await w.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })); if (!r.ok) { said = trouble(r, "That didn't work. Try again later."); return; }
      keep.set('bell', account.me.id); keep.set('bell-at', Date.now());
    } catch { said = "Your browser can't receive messages from this page."; } finally { busy = false; changed(); }
  }
  async function hush(token) { // off on this device, on both ends
    const t = token || (account.me && account.me.token); keep.set('bell', ''); said = ''; changed(); if (!can) return;
    try { const s = await mine(); if (s) { if (t) await call('/now/bell', { method: 'DELETE', token: t, body: { endpoint: s.endpoint } }); await s.unsubscribe(); } } catch { /* already gone */ }
  }
  async function check() { // once a day: the address of a device can change, and so can the time zone
    if (!on() || Date.now() - keep.get('bell-at', 0) < 20 * 36e5) return;
    try { const s = await mine(); if (!s) { keep.set('bell', ''); changed(); return; } if ((await give(s)).ok) keep.set('bell-at', Date.now()); } catch { /* tomorrow again */ }
  }
  return {
    ring, hush, check, get on() { return on(); }, get busy() { return busy; },
    // what stands next to the switch; null = there is nothing to switch on this device
    get words() {
      if (said) return said; if (on()) return 'On. At 8 in the evening, on this device.'; if (can) return 'At 8 in the evening, on this device.';
      return apple ? 'On an iPhone or iPad this works from your Home Screen: tap Share, then Add to Home Screen, and open Oradaro from there.' : null;
    }, get can() { return can; },
  };
}
