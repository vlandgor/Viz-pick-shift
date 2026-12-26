// The service worker of Viz Pick Web: it keeps the whole game on the phone, so it opens offline.
// tools/web/finish.mjs fills in the version and the files. One version is always used as a whole:
// a new one downloads next to the old one and takes over when src/platform/web.ts says so.
const PREFIX = "vizpickweb-";              // other pages on this address have caches too
const CACHE = PREFIX + "__VERSION__";
const FILES = __FILES__;

// the version in the address gets past the 10 minutes that GitHub Pages lets phones keep a file
const load = async (cache, file) => {
  const res = await fetch(`${file}?v=__VERSION__`, { cache: "no-store" });
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  await cache.put(file, res);
};
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => load(c, f)))));
});
self.addEventListener("message", e => { if (e.data === "start") self.skipWaiting(); });
self.addEventListener("activate", e => {
  // the version before this one stays: a page that is still open can ask for its files
  e.waitUntil(caches.keys().then(ks => Promise.all(
    ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).slice(0, -1).map(k => caches.delete(k)))));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request.mode === "navigate" ? "./" : e.request, { ignoreSearch: true });
    return hit || await caches.match(e.request, { ignoreSearch: true }) || fetch(e.request);
  })());
});
