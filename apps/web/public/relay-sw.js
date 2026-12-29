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
const shell = "relay-offline-v1";
self.addEventListener("install", e=>e.waitUntil(caches.open(shell).then(cache=>cache.addAll(["/offline.html","/offline.js","/offline.css"]))));
self.addEventListener("activate", e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url)
  if(u.origin!==self.location.origin||e.request.method!=="GET")return
  if(["/offline.js","/offline.css"].includes(u.pathname)){
    e.respondWith(caches.open(shell).then(async cache=>(await cache.match(u.pathname))||fetch(e.request)))
  }else if(e.request.mode==="navigate"&&/^\/(?:$|network|chat|operations)(?:\/|$)/.test(u.pathname)){
    e.respondWith(fetch(e.request).catch(async()=>await (await caches.open(shell)).match("/offline.html")||Response.error()))
  }
})
