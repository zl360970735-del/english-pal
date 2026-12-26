/* EnglishPal v2 Service Worker — 离线缓存 */
const CACHE = "englishpal-v2.2";
const ASSETS = [
  ".", "index.html", "styles.css",
  "js/00-polyfill.js", "js/state.js", "js/speech.js", "js/session.js", "js/path.js",
  "js/vocab.js", "js/stats.js", "js/main.js",
  "data/courses.json",
  "manifest.webmanifest", "icons/icon.svg", "icons/icon-maskable.svg",
  "icons/icon-192.png", "icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

/* 网络优先，失败回退缓存（保证课程更新能及时生效） */
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() =>
      caches.match(e.request).then((hit) => hit || (e.request.mode === "navigate" ? caches.match("index.html") : undefined))
    )
  );
});