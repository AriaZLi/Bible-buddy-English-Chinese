// Offline support.
// - App shell: network first, falls back to any cached copy.
// - Bible text, pictures, voices and the Firebase library: cache first.
// - "bb-offline" holds the full offline download made from the ? window; it survives app updates.
const CACHE = "bb-v10";
const OFFLINE = "bb-offline";
const SHELL = ["./", "index.html", "style.css", "app.js", "store.js", "firebase-config.js", "data/books.json", "manifest.webmanifest", "icons/icon.svg"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== OFFLINE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const firebaseLib = url.origin === "https://www.gstatic.com" && url.pathname.startsWith("/firebasejs/");
  if (url.origin !== location.origin && !firebaseLib) return;
  const cacheFirst = firebaseLib || /\/(data\/b|img|audio)\//.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (cacheFirst) {
      const hit = await caches.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    }
    try {
      const res = await fetch(e.request, { cache: "no-cache" });
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    } catch {
      return (await caches.match(e.request)) || (await caches.match(e.request, { ignoreSearch: true })) || (await caches.match("index.html"));
    }
  })());
});
