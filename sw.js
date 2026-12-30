// Garde l'app utilisable hors connexion. Les données passent par l'API GitHub et ne sont jamais mises ici.
const CACHE = "app-2", FICHIERS = ["./", "index.html", "style.css", "app.js", "titre.woff2", "texte.woff2", "manifest.webmanifest", "icone-rouge-180.png", "icone-rouge-192.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS))); self.skipWaiting(); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copie = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copie))); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
