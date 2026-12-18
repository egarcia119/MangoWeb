const CACHE = "mangoweb-shell-v7";
const LEGACY_CACHES = ["mango-shell-v2", "mangoweb-shell-v3", "mangoweb-shell-v4", "mangoweb-shell-v5", "mangoweb-shell-v6"];
const FILES = ["./","./index.html","./manifest.json","./css/styles.css","./js/app.js","./js/database.js","./js/dates.js","./assets/icon.svg","./assets/icon-192.png","./assets/icon-512.png"];

self.addEventListener("install",event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>(key.startsWith("mangoweb-")||LEGACY_CACHES.includes(key))&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET"||new URL(request.url).origin!==self.location.origin) return;
  if(request.mode==="navigate") {
    event.respondWith(fetch(request).then(response=>{
      const copy=response.clone();
      caches.open(CACHE).then(cache=>cache.put("./index.html",copy));
      return response;
    }).catch(()=>caches.match("./index.html")));
    return;
  }
  event.respondWith(caches.match(request).then(cached=>{
    if(cached) return cached;
    return fetch(request).then(response=>{
      if(response.ok) { const copy=response.clone(); caches.open(CACHE).then(cache=>cache.put(request,copy)); }
      return response;
    });
  }));
});