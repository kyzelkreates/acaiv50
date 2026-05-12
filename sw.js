/**
 * AnxietyCore — sw.js
 * Service Worker v15.0 — Mobile-first PWA refactor cache bust
 *
 * CHANGE from v10: Version bumped → all old caches purged on install.
 * Installed PWAs receive updated CSS/JS immediately on next load.
 *
 * Strategy:
 *   - Shell (index.html, core JS): Network-first (always fresh on connection)
 *   - Static assets (fonts, images): Cache-first with 7-day TTL
 *   - Supabase API: Never intercepted
 *   - Offline: Serve cached shell
 */
'use strict';

var CACHE_VERSION = 'anxietycore-v15.0';   // ← bumped — busts all v10 caches
var SHELL_CACHE   = CACHE_VERSION + '-shell';
var ASSET_CACHE   = CACHE_VERSION + '-assets';

// Shell — cached for offline but always revalidated on network
var SHELL_FILES = [
  '/',
  '/index.html',
  '/manifest.json',
  '/config.js',
  '/storage.js',
  '/data.js',
  '/access-control.js',
  '/settings-engine.js',
  '/auth.js',
  '/auth_guard.js',
  '/intelligence_engine.js',
  '/app.js',
  '/phase2.js',
  '/phase3.js',
  '/phase4.js',
  '/phase5.js',
  '/phase6.js',
  '/phase7.js',
  '/phase8.js',
  '/phase9.js',
  '/phase10.js',
  '/phase11.js',
  '/phase12.js',
  '/phase13.js',
  '/phase14.js',
  '/phase15.js',
  '/portal.js',
  '/sw.js'
];

// ── INSTALL: pre-cache shell, activate immediately ──────────────────
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      return Promise.allSettled(
        SHELL_FILES.map(function (url) {
          return cache.add(new Request(url, { cache: 'reload' })).catch(function (err) {
            console.warn('[sw v15] pre-cache failed:', url, err.message);
          });
        })
      );
    }).then(function () {
      // Skip waiting — new SW takes over immediately
      return self.skipWaiting();
    })
  );
});

// ── ACTIVATE: purge ALL old caches ──────────────────────────────────
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (key) {
          // Delete any cache that isn't our current version
          return key !== SHELL_CACHE && key !== ASSET_CACHE;
        }).map(function (key) {
          console.log('[sw v15] Purging old cache:', key);
          return caches.delete(key);
        })
      );
    }).then(function () {
      // Claim all clients immediately — installed PWA gets new CSS now
      return self.clients.claim();
    })
  );
});

// ── FETCH: routing strategy ──────────────────────────────────────────
self.addEventListener('fetch', function (event) {
  var req = event.request;
  var url;
  try { url = new URL(req.url); }
  catch (e) { return; }

  // Never intercept: non-GET, Supabase, external APIs
  if (
    req.method !== 'GET' ||
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('supabase.io') ||
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('cdn.jsdelivr.net') ||
    url.pathname.includes('/auth/')
  ) {
    return;
  }

  // Shell files: network-first (always try to get latest)
  var isShell = SHELL_FILES.some(function (f) {
    return url.pathname === f ||
           (url.pathname === '/' && f === '/index.html') ||
           url.pathname.endsWith('.html') ||
           url.pathname.endsWith('.js');
  });

  if (isShell) {
    event.respondWith(_networkFirst(req, SHELL_CACHE));
    return;
  }

  // Static assets: cache-first (images, fonts, icons)
  if (url.pathname.match(/\.(png|jpg|jpeg|gif|svg|webp|ico|woff|woff2|ttf|otf)$/)) {
    event.respondWith(_cacheFirst(req, ASSET_CACHE));
    return;
  }

  // Everything else: network-first with offline fallback
  event.respondWith(_networkFirst(req, SHELL_CACHE));
});

// ── STRATEGIES ───────────────────────────────────────────────────────

// Network-first: try network, update cache, fall back to cache
function _networkFirst(req, cacheName) {
  return caches.open(cacheName).then(function (cache) {
    return fetch(req).then(function (response) {
      // Only cache valid responses
      if (response && response.status === 200) {
        cache.put(req, response.clone());
      }
      return response;
    }).catch(function () {
      // Offline — serve from cache
      return cache.match(req).then(function (cached) {
        if (cached) return cached;
        // Last resort: serve index.html
        return cache.match('/index.html').then(function (shell) {
          return shell || _offlineFallback();
        });
      });
    });
  });
}

// Cache-first: serve from cache, fetch in background
function _cacheFirst(req, cacheName) {
  return caches.open(cacheName).then(function (cache) {
    return cache.match(req).then(function (cached) {
      if (cached) {
        // Background revalidate
        fetch(req).then(function (response) {
          if (response && response.status === 200) cache.put(req, response.clone());
        }).catch(function () {});
        return cached;
      }
      return fetch(req).then(function (response) {
        if (response && response.status === 200) cache.put(req, response.clone());
        return response;
      }).catch(function () {
        return new Response('', { status: 503 });
      });
    });
  });
}

function _offlineFallback() {
  return new Response(
    '<!DOCTYPE html><html><head><meta charset="UTF-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    + '<title>AnxietyCore</title>'
    + '<style>*{margin:0;padding:0;box-sizing:border-box}'
    + 'body{background:#080808;color:#f7f2ea;font-family:-apple-system,sans-serif;'
    + 'display:flex;align-items:center;justify-content:center;'
    + 'min-height:100svh;padding:20px;text-align:center}'
    + '.inner{max-width:280px}.logo{font-size:2rem;margin-bottom:12px}'
    + 'h1{font-size:1.1rem;font-weight:800;color:#D4AF37;margin-bottom:8px}'
    + 'p{font-size:0.85rem;color:#a09080;line-height:1.6;margin-bottom:20px}'
    + 'button{background:linear-gradient(135deg,#D4AF37,#C49B2E);color:#000;'
    + 'border:none;padding:12px 24px;border-radius:10px;font-weight:700;'
    + 'font-size:0.9rem;cursor:pointer;min-height:44px}'
    + '</style></head><body>'
    + '<div class="inner">'
    + '<div class="logo">🧠</div>'
    + '<h1>You\'re offline</h1>'
    + '<p>AnxietyCore will reconnect as soon as your network is back.</p>'
    + '<button onclick="location.reload()">Try again</button>'
    + '</div></body></html>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

// ── PUSH NOTIFICATIONS ───────────────────────────────────────────────
self.addEventListener('push', function (event) {
  if (!event.data) return;
  var data;
  try { data = event.data.json(); }
  catch (e) { data = { title: 'AnxietyCore', body: event.data.text() }; }

  event.waitUntil(
    self.registration.showNotification(data.title || 'AnxietyCore', {
      body:    data.body    || 'Check in with your recovery today.',
      icon:    data.icon    || '/icon-192.png',
      badge:   data.badge   || '/icon-72.png',
      tag:     data.tag     || 'anxietycore',
      data:    data.data    || { url: '/' },
      vibrate: [100, 50, 100],
      requireInteraction: false
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
      for (var i = 0; i < cs.length; i++) {
        if (cs[i].url.includes(self.location.origin) && 'focus' in cs[i]) {
          cs[i].focus();
          cs[i].postMessage({ type: 'NOTIFICATION_CLICK', url: targetUrl });
          return;
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});

self.addEventListener('sync', function (event) {
  if (event.tag === 'anxietycore-sync-checkin') {
    event.waitUntil(
      clients.matchAll({ type: 'window' }).then(function (cs) {
        cs.forEach(function (c) { c.postMessage({ type: 'SYNC_OFFLINE_DATA' }); });
      })
    );
  }
});
