// Só mostra as notificações de avisos e abre o app ao tocar. Não guarda páginas
// em cache: o site novo aparece assim que publica.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
// Aviso com o app fechado: o texto já vem pronto do site (src/server/push.ts).
self.addEventListener('push', (e) => {
  let n = {};
  try {
    n = e.data.json();
  } catch {
    // sem texto: mostra o aviso geral, porque o navegador exige mostrar algo
  }
  e.waitUntil(
    self.registration.showNotification(n.title || 'Me Mimei', {
      body: n.body || 'Você tem um aviso novo',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: n.tag,
      data: { url: n.url || '/avisos' },
    }),
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => 'focus' in c);
      if (!open) return self.clients.openWindow(url);
      return open.focus().then((c) => (c.navigate ? c.navigate(url) : undefined));
    }),
  );
});
