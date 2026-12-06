// CA Event Centre 2.0 — Service Worker (Web Push + iOS 18.4+ Declarative Web Push fallback)
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "CA Event Centre", body: event.data ? event.data.text() : "" };
  }
  const n = payload.notification || payload;
  const title = n.title || "CA Event Centre";
  const navigate = n.navigate || (n.data && n.data.url) || "./";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: n.body || "",
      icon: "icon.svg",
      badge: "icon.svg",
      tag: n.tag || "ca-duty-alert",
      data: { url: navigate }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = new URL((event.notification.data && event.notification.data.url) || "./", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.focus();
          client.postMessage({ type: "CA_PUSH_NAVIGATE", url: targetUrl });
          return;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});

self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.type === "SHOW_DEMO_NOTIFICATION" && self.registration) {
    event.waitUntil(
      self.registration.showNotification(msg.title || "CA Event Centre", {
        body: msg.body || "",
        icon: "icon.svg",
        tag: msg.tag || "ca-demo-alert",
        data: { url: msg.navigate || "./" }
      })
    );
  }
});
