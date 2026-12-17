// Real SocialDads' service worker (Release 2.7): it only shows notifications. It doesn't cache the site, so updates arrive as before.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Real SocialDads', {
    body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: d.tag || undefined, data: { url: d.url || '' },
  }));
});
// Tapping one opens Real SocialDads at the right page (in the window that's already open, if there is one)
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.url) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => c.url.startsWith(self.registration.scope));
    if (open) { if (hash) open.postMessage({ open: hash }); return open.focus(); }
    return self.clients.openWindow(self.registration.scope + hash);
  }));
});
