/* ShopPOS service worker: makes the app installable. Network-first so you always get the latest version.
   Firebase data is never cached here, and the app does not sell offline. */
const C="shoppos-v3";
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(["app.html","app.js","manifest.webmanifest","icon-192.png","icon-512.png","icon-maskable-512.png"])).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET"||new URL(r.url).origin!==location.origin||/\/admin(\.html|\.js)?$/.test(new URL(r.url).pathname))return;
  e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r).then(m=>m||caches.match("app.html"))))});
