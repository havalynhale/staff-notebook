/* Opens instantly and works offline; a newer version is fetched in the background and used next time. */
const C='staff-1', FILES=['./','store.js','manifest.json','lib/vexflow.js','lib/jspdf.js','lib/svg2pdf.js','lib/peerjs.js','lib/title-400.woff2','lib/title-700.woff2','lib/ui.woff2','icon-180.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(caches.open(C).then(async c=>{
    const hit=await c.match(e.request,{ignoreSearch:true}), net=fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok)c.put(e.request,r.clone());return r});
    if(hit){e.waitUntil(net.catch(()=>{}));return hit}return net}));
});
