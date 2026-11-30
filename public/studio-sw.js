// 내집쇼츠 Studio service worker (scope: /admin). Registered only from admin pages.
// - Makes the Studio installable as a home-screen app (start_url /admin).
// - Shows admin Web Push alerts. The payload never contains customer data (see supabase/functions/njs-admin-push).
// - No fetch handler / no caching: the Studio always loads fresh data from Supabase.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = data.title || '내집쇼츠 Studio';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '새 방문예약이 접수됐어요',
      icon: '/icons/studio-192.png',
      badge: '/icons/studio-192.png',
      tag: data.tag || 'njs-new-visit',
      renotify: true,
      data: { url: data.url || '/admin/requests' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/admin/requests', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).pathname.startsWith('/admin')) {
          await client.focus();
          if ('navigate' in client) await client.navigate(target);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
