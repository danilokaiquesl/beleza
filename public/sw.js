// Só mostra as notificações de avisos e abre o app ao tocar. Não guarda páginas
// em cache: o site novo aparece assim que publica.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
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
