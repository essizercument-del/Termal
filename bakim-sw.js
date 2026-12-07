// Bakım Takip: sayfanın kendisini önbellekte tutar, internet yokken de açılsın.
// Sadece bakim.html'i kapsar (Termal Takip'e karışmaz). Önce ağ, olmazsa önbellek.
var ONBELLEK = 'bakim-takip-v2';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok) { var c = r.clone(); caches.open(ONBELLEK).then(function (x) { x.put(u.pathname, c); }); }
    return r;
  }).catch(function () {
    return caches.match(u.pathname).then(function (r) { return r || Response.error(); });
  }));
});
