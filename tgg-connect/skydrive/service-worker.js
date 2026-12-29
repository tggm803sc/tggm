// No CacheStorage, IndexedDB, offline file database or private-file interception.
// Installable application shell; a connection to the local server is required.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method==='GET'&&url.origin===self.location.origin&&url.pathname.startsWith('/skydrive/'))
    event.respondWith(fetch(event.request));
});
