const CACHE='hamyar-zero-fad1352b09022fd3d016',SHELL=["./index.html","./account.css","./dashboard-mtd.js","./account-login-v2.mjs","./account-crypto.mjs","./account-config.mjs","./manifest.webmanifest","./192.png","./512.png","./Vazirmatn.woff2","./online-admin.html","./online-admin.css","./online-admin.mjs","./online-config.mjs","./fee-schema.mjs","./fee-xlsx.mjs","./fee-view.mjs"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('hamyar-zero-')&&k!==CACHE).map(k=>caches.delete(k))))])));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(e.request.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 if(u.pathname.includes('/reports/'))return; // encrypted reports are stored only in IndexedDB by the app
 const relative=u.pathname.slice(scope.pathname.length);
 if(e.request.mode==='navigate'){e.respondWith((async()=>{const c=await caches.open(CACHE);const cached=await c.match('./index.html');const fresh=fetch(e.request).catch(()=>null);const timer=new Promise(r=>setTimeout(()=>r(null),1500));const response=await Promise.race([fresh,timer]);return response?.ok?response:cached||await fresh||Response.error()})());return}
 if(SHELL.includes('./'+relative))e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match('./'+relative)||fetch(e.request)})());
});
