
'use strict';

/* =====================================================
   U-MEAL PRO
   SERVICE WORKER
   Version 6.0
   Cache, navigation et fonctionnement hors connexion
   ===================================================== */


/* =====================================================
   1. CONFIGURATION
   ===================================================== */

const CACHE_NAME = 'umeal-pro-v6';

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
  './manifest.webmanifest'
];

const OPTIONAL_FILES = [
  './icon-192.png',
  './icon-512.png'
];


/* =====================================================
   2. INSTALLATION
   ===================================================== */

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      // Les fichiers essentiels doivent être disponibles.
      await cache.addAll(APP_FILES);

      // Les icônes sont facultatives.
      await Promise.all(
        OPTIONAL_FILES.map(async file => {
          try {
            await cache.add(file);
          } catch (error) {
            console.warn(
              'U-MEAL PRO : fichier facultatif indisponible :',
              file
            );
          }
        })
      );

      await self.skipWaiting();
    })()
  );
});


/* =====================================================
   3. ACTIVATION ET NETTOYAGE
   ===================================================== */

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();

      await Promise.all(
        cacheNames
          .filter(name =>
            name.startsWith('umeal-pro-') &&
            name !== CACHE_NAME
          )
          .map(name => caches.delete(name))
      );

      await self.clients.claim();
    })()
  );
});


/* =====================================================
   4. VERIFICATION DES REPONSES
   ===================================================== */

function isCacheable(response) {
  return (
    response &&
    response.status === 200 &&
    response.type === 'basic'
  );
}


/* =====================================================
   5. NAVIGATION : RESEAU PUIS CACHE
   ===================================================== */

async function handleNavigation(request) {
  try {
    const response = await fetch(request);

    if (isCacheable(response)) {
      const cache = await caches.open(CACHE_NAME);

      await cache.put('./index.html', response.clone());
    }

    return response;

  } catch (error) {
    const cachedPage = await caches.match('./index.html');

    if (cachedPage) {
      return cachedPage;
    }

    return new Response(
      `
      <!DOCTYPE html>
      <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>U-MEAL PRO - Hors connexion</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            background: #F3F6F5;
            color: #263532;
            padding: 30px;
            text-align: center;
          }
          main {
            max-width: 500px;
            margin: 60px auto;
            padding: 25px;
            background: white;
            border-radius: 12px;
          }
          h1 { color: #356B35; }
          button {
            padding: 12px 20px;
            border: 0;
            border-radius: 8px;
            background: #356B35;
            color: white;
            cursor: pointer;
          }
        </style>
      </head>
      <body>
        <main>
          <h1>U-MEAL PRO</h1>
          <h2>Connexion indisponible</h2>
          <p>
            La page de l'application n'est pas disponible
            actuellement.
          </p>
          <p>
            Vérifiez votre connexion Internet puis réessayez.
          </p>
          <button onclick="location.reload()">
            Réessayer
          </button>
        </main>
      </body>
      </html>
      `,
      {
        status: 503,
        headers: {
          'Content-Type': 'text/html; charset=utf-8'
        }
      }
    );
  }
}


/* =====================================================
   6. RESSOURCES LOCALES : CACHE PUIS RESEAU
   ===================================================== */

async function handleLocalResource(request) {
  const cachedResponse = await caches.match(request);

  if (cachedResponse) {
    return cachedResponse;
  }

  try {
    const response = await fetch(request);

    if (isCacheable(response)) {
      const cache = await caches.open(CACHE_NAME);

      await cache.put(request, response.clone());
    }

    return response;

  } catch (error) {
    return new Response(
      'Ressource indisponible hors connexion.',
      {
        status: 503,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8'
        }
      }
    );
  }
}


/* =====================================================
   7. INTERCEPTION DES REQUETES
   ===================================================== */

self.addEventListener('fetch', event => {
  const request = event.request;

  // Ne gérer que les requêtes GET.
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  // Ne jamais intercepter les services externes.
  // Supabase reste géré directement par le navigateur.
  if (url.origin !== self.location.origin) {
    return;
  }

  // Navigation vers une page.
  if (request.mode === 'navigate') {
    event.respondWith(
      handleNavigation(request)
    );

    return;
  }

  // Ne pas mettre en cache les chemins d'API.
  if (
    url.pathname.includes('/rest/') ||
    url.pathname.includes('/auth/') ||
    url.pathname.includes('/storage/') ||
    url.pathname.includes('/functions/')
  ) {
    return;
  }

  // Ne traiter que les ressources utiles de l'application.
  const isStaticResource =
    request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'image' ||
    request.destination === 'font' ||
    request.destination === 'manifest' ||
    /\.(js|css|png|jpg|jpeg|svg|webp|ico|woff2?|ttf|webmanifest)$/i
      .test(url.pathname);

  if (!isStaticResource) {
    return;
  }

  event.respondWith(
    handleLocalResource(request)
  );
});


/* =====================================================
   FIN DU SERVICE WORKER
   U-MEAL PRO VERSION 6.0
   ===================================================== */

