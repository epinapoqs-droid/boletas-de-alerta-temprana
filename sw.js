const CACHE_NAME = "boletas-ato-v12";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./access-gate.js",
  "./styles.css",
  "./config.js",
  "./db.js",
  "./excel-engine.js",
  "./ato-alertas.js",
  "./onedrive-auth.js",
  "./ato-app.js",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./vendor/exceljs.min.js",
  "./vendor/xlsx.full.min.js",
  "./vendor/msal-browser.min.js",
  "./templates/BOLETAATOFERTAIIICICLOYEDUCDIVERSIFICADA%20(6).xlsx"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      });
    })
  );
});
