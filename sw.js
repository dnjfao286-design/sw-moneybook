/* 승우의 가계부 v2 PWA 서비스 워커 — no-store 네트워크 우선, 오프라인 폴백 */
var CACHE_NAME = 'sw-moneybook-v3';
var PRECACHE = ['./', './index.html', './manifest.json', './version.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(PRECACHE.map(function (u) {
        return fetch(u, { cache: 'no-store' }).then(function (res) {
          if (res && res.ok) return cache.put(u, res);
        }).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; })
            .map(function (k) { return caches.delete(k); })
      );
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; // Apps Script API · Chart.js CDN 등은 브라우저가 직접

  // version.json 은 항상 네트워크에서 (자동 새로고침 판단용) — 캐시하지 않음
  if (url.pathname.slice(-12) === 'version.json') {
    event.respondWith(fetch(req, { cache: 'no-store' }).catch(function () {
      return caches.match('./version.json');
    }));
    return;
  }

  // 문서·스크립트·매니페스트: no-store 네트워크 우선, 실패 시 캐시 폴백
  event.respondWith(
    fetch(req, { cache: 'no-store' }).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
