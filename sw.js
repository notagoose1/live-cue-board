// Live Cue Board service worker — offline after the first load.
//
// Strategy:
// - App shell (HTML/CSS/JS/icons): cache-first, refreshed in the background.
// - Editable project files (config/, themes/, sounds/index.json,
//   cue-lists/*.json): network-first so edits show up on reload/rescan,
//   falling back to the cached copy offline.
// - Project sound files (sounds/*): cache-first once fetched, so a sound
//   that has loaded once keeps playing with no network.
// Bump CACHE_VERSION when you change the app code files.
var CACHE_VERSION = "live-cue-board-v6";
var SHELL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "settings/settings.js",
  "settings/app-state.js",
  "theme/theme.css",
  "css/app.css",
  "js/device-storage.js",
  "js/file-helpers.js",
  "js/app-state.js",
  "js/playback.js",
  "js/library-and-cues.js",
  "js/project-files.js",
  "js/views.js",
  "js/controls.js",
  "icons/icon.svg",
];

self.addEventListener("install", function (event) {
  // Cache each shell file on its own: one missing file (for example the
  // PNG icons, which do not always make it into the GitHub repo) must
  // never take down the whole offline cache. cache.addAll is atomic —
  // a single 404 rejects everything.
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function (cache) {
      return Promise.all(SHELL.map(function (path) {
        return cache.add(path).catch(function () { /* keep going */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE_VERSION ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isEditableProjectFile(url) {
  return /\/(settings|theme|cue-lists)\//.test(url.pathname) ||
    /\/sounds\/index\.json$/.test(url.pathname);
}

function isProjectSound(url) {
  return /\/sounds\//.test(url.pathname) && !/index\.json$/.test(url.pathname);
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // legacy linked sounds stream direct

  if (isEditableProjectFile(url)) {
    // Network-first: file edits appear without a rebuild; cache is the
    // offline fallback.
    event.respondWith(
      fetch(request).then(function (response) {
        var copy = response.clone();
        caches.open(CACHE_VERSION).then(function (cache) {
          cache.put(request, copy);
        });
        return response;
      }).catch(function () {
        return caches.match(request, { ignoreSearch: true });
      })
    );
    return;
  }

  // Shell + project sounds: cache-first, update shell in background.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (cached) {
      var network = fetch(request).then(function (response) {
        if (response.ok) {
          var copy = response.clone();
          caches.open(CACHE_VERSION).then(function (cache) {
            cache.put(request, copy);
          });
        }
        return response;
      }).catch(function () { return cached; });
      if (cached) {
        if (!isProjectSound(url)) event.waitUntil(network.catch(function () {}));
        return cached;
      }
      return network;
    })
  );
});
