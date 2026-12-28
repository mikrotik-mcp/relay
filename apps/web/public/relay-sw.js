self.addEventListener("push", (e) => {
  const message = e.data?.json();
  e.waitUntil(
    self.registration.showNotification("Relay", {
      body: message?.body,
      icon: "/relay-icon.svg",
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/network"));
});
