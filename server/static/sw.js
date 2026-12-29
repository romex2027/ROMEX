// ROMEX: telefona bildiriş (push) üçin service worker
const IOS = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && !/Chrome|Firefox/.test(navigator.userAgent);
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(clients.claim()));
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json(); } catch (_) {}
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => {
    const v = l.filter(c => c.visibilityState === "visible" && c.focused);
    v.forEach(c => c.postMessage({ poll: 1 }));
    if (v.length && !IOS) return; // sahypa göz öňünde açyk: özi täzelenýär, artykmaç bildiriş gerek däl
    return self.registration.showNotification(d.t || "ROMEX", { body: d.b || "", icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", tag: d.g || "romex", renotify: true, vibrate: [60, 40, 60], data: { u: d.u || "nn" } });
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const u = (e.notification.data || {}).u || "nn";
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => {
    if (!l.length) return clients.openWindow("/#" + u);
    l[0].postMessage({ open: u });
    return l[0].focus();
  }));
});
// Brauzer salgysyny täzelese, sahypa indiki açylanda täze salgyny özi ýazdyrýar
