// Offline-Speicher für die Arbeitszeit-App (nur wenn als eigene Web-App gehostet)
const C="arbeitszeit-v16";
const FILES=["./","index.html","calc.js","jspdf.umd.min.js","pdfcrypt.js","pdfzoom.js","anleitung.js","aussehen.js","manifest.webmanifest","icon-192.png","icon-512.png","apple-touch-icon.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!=="arbeitszeit-export").map(x=>caches.delete(x)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET") return;
  // Kalender-Export: die App legt die .ics in "arbeitszeit-export" ab, hier wird sie als echte Datei (text/calendar) ausgeliefert
  if(new URL(e.request.url).pathname.endsWith("/kalender-export.ics")){
    e.respondWith(caches.open("arbeitszeit-export").then(c=>c.match("kalender-export.ics")).then(r=>r||new Response("Keine Kalenderdatei vorhanden.",{status:404,headers:{"Content-Type":"text/plain; charset=utf-8"}})));
    return;
  }
  // immer frisch vom Server holen (nicht aus dem Browser-Zwischenspeicher), offline aus dem Cache
  const same=new URL(e.request.url).origin===self.location.origin;
  e.respondWith((same?fetch(e.request.url,{cache:"no-cache"}):fetch(e.request)).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r;}).catch(()=>caches.match(e.request,{ignoreSearch:true})));
});
