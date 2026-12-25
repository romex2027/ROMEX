// ROMEX: telefona bildiriş (push) üçin service worker
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json(); } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title || "ROMEX", { body: d.body || "", icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: "romex" }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window" }).then(l => l.length ? l[0].focus() : clients.openWindow("/#kargo")));
});
