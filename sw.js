
'use strict';

/* =========================================
   U-MEAL PRO - SERVICE WORKER
   Version 5 - SUPABASE
   ========================================= */

const CACHE_NAME = 'umeal-pro-v5';

const APP_FILES = [
  './',
  './index.html',
  './style.css',
  './seed.js',
  './config.js',
  './core.js',
  './ui.js',
  './pages.js',
  './app.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

/* INSTALLATION */

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

/* ACTIVATION ET NETTOYAGE DES ANCIENS CACHES */

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key =>
            key.startsWith('umeal-pro-') &&
            key !== CACHE_NAME
          )
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

/* GESTION DES REQUETES */

self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Les ressources externes, notamment Supabase,
  // sont laissées au navigateur.
  if (url.origin !== self.location.origin) return;

  // Navigation : privilégier le réseau.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();

            caches.open(CACHE_NAME)
              .then(cache => cache.put('./index.html', copy));
          }

          return response;
        })
        .catch(async () => {
          return await caches.match('./index.html');
        })
    );

    return;
  }

  // Ressources locales : cache puis réseau.
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;

      return fetch(request).then(response => {
        if (response.ok) {
          const copy = response.clone();

          caches.open(CACHE_NAME)
            .then(cache => cache.put(request, copy));
        }

        return response;
      });
    })
  );
});

