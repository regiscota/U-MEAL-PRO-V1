


'use strict';

/* =====================================================
   U-MEAL PRO
   SERVICE WORKER
   VERSION 16.0

   CACHE INTELLIGENT ET VERSIONNEMENT
   MODE HORS CONNEXION
   COMPATIBLE GITHUB PAGES ET SOUS-DOSSIERS

   CORRECTIONS V16 :
   - Icônes officielles déplacées dans assets/
   - Préchargement des icônes PWA 192 et 512
   - Mise à jour du cache pour forcer le renouvellement
   - Conservation des protections et fonctions V15
   ===================================================== */


/* =====================================================
   1. CONFIGURATION
   ===================================================== */

const SW_VERSION = '16.0';

const CACHE_NAME = 'umeal-pro-v16';

const CACHE_PREFIX = 'umeal-pro-';

const APP_BASE_URL = self.registration.scope;

const INDEX_URL = new URL(
  'index.html',
  APP_BASE_URL
).href;


/* =====================================================
   2. RESSOURCES ESSENTIELLES
   ===================================================== */

const APP_FILES = [
  './',
  './index.html',
  './style.css',
  './seed.js',
  './config.js',
  './core.js',
  './ui.js',
  './pages.js',
  './projets.js',
  './dashboard.js',
  './cartography.js',
  './importation.js',
  './qualite.js',
  './administration.js',
  './mediatheque.js',
  './publications.js',
  './app.js',
  './manifest.webmanifest'
];


/* =====================================================
   3. ICÔNES PWA
   ===================================================== */

const OPTIONAL_FILES = [
  './assets/icon-pnd.192.png',
  './assets/icon-pnd.512.png'
];


/* =====================================================
   4. OUTILS GÉNÉRAUX
   ===================================================== */

function getAppUrl(file) {
  return new URL(file, APP_BASE_URL).href;
}


function isCacheable(response) {
  return Boolean(
    response &&
    response.status === 200 &&
    response.type === 'basic'
  );
}


function isSameApplication(url) {
  return (
    url.origin === self.location.origin &&
    url.href.startsWith(APP_BASE_URL)
  );
}


function isApplicationResource(url) {
  return isSameApplication(url);
}


function getResourceType(request, url) {
  const pathname = url.pathname.toLowerCase();
  const destination = request.destination || '';

  if (
    destination === 'script' ||
    /\.(js|mjs)$/i.test(pathname)
  ) {
    return 'script';
  }

  if (
    destination === 'style' ||
    /\.css$/i.test(pathname)
  ) {
    return 'style';
  }

  if (
    destination === 'image' ||
    /\.(png|jpg|jpeg|svg|webp|ico|gif)$/i.test(pathname)
  ) {
    return 'image';
  }

  if (
    destination === 'font' ||
    destination === 'manifest' ||
    /\.(woff2?|ttf|otf|webmanifest)$/i.test(pathname)
  ) {
    return 'static';
  }

  return 'other';
}


/* =====================================================
   5. RESSOURCES À NE JAMAIS METTRE EN CACHE
   ===================================================== */

function isProtectedApi(url) {
  const protectedPaths = [
    '/rest/',
    '/auth/',
    '/storage/',
    '/functions/',
    '/graphql'
  ];

  return protectedPaths.some(path =>
    url.pathname.includes(path)
  );
}


function isExternalService(url) {
  return url.origin !== self.location.origin;
}


/* =====================================================
   6. CACHE EXACT
   ===================================================== */

async function getExactCachedResource(cache, request) {
  return await cache.match(request);
}


/* =====================================================
   7. MISE EN CACHE D'UNE RESSOURCE
   ===================================================== */

async function cacheResource(cache, file) {
  const resourceUrl = getAppUrl(file);

  try {
    const response = await fetch(
      resourceUrl,
      {
        cache: 'reload',
        credentials: 'same-origin'
      }
    );

    if (!isCacheable(response)) {
      console.warn(
        'U-MEAL PRO : ressource non mise en cache :',
        resourceUrl,
        response.status
      );

      return false;
    }

    await cache.put(
      resourceUrl,
      response.clone()
    );

    return true;

  } catch (error) {
    console.warn(
      'U-MEAL PRO : ressource indisponible :',
      resourceUrl,
      error
    );

    return false;
  }
}


/* =====================================================
   8. INSTALLATION
   ===================================================== */

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      console.info(
        'U-MEAL PRO : installation Service Worker V' +
        SW_VERSION
      );

      const cache = await caches.open(CACHE_NAME);

      const results = await Promise.all(
        APP_FILES.map(file =>
          cacheResource(cache, file)
        )
      );

      const failedFiles = APP_FILES.filter(
        (file, index) => !results[index]
      );

      if (failedFiles.length > 0) {
        console.warn(
          'U-MEAL PRO : ressources non disponibles :',
          failedFiles
        );
      }

      /*
       * Préchargement des icônes PWA.
       * Leur absence ne bloque pas l'installation
       * du Service Worker.
       */

      await Promise.all(
        OPTIONAL_FILES.map(file =>
          cacheResource(cache, file)
        )
      );

      await self.skipWaiting();
    })()
  );
});


/* =====================================================
   9. ACTIVATION ET NETTOYAGE
   ===================================================== */

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();

      const oldCaches = cacheNames.filter(
        name =>
          name.startsWith(CACHE_PREFIX) &&
          name !== CACHE_NAME
      );

      await Promise.all(
        oldCaches.map(name =>
          caches.delete(name)
        )
      );

      await self.clients.claim();

      console.info(
        'U-MEAL PRO : Service Worker V' +
        SW_VERSION +
        ' activé.'
      );

      console.info(
        'U-MEAL PRO : cache actif :',
        CACHE_NAME
      );
    })()
  );
});


/* =====================================================
   10. PAGE HORS CONNEXION
   ===================================================== */

function offlinePage() {
  return new Response(
    `<!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport"
        content="width=device-width, initial-scale=1">
      <meta name="theme-color" content="#356B35">
      <title>U-MEAL PRO - Hors connexion</title>
      <style>
        * { box-sizing: border-box; }
        body {
          font-family: Arial, sans-serif;
          background: #F3F6F5;
          color: #263532;
          padding: 20px;
          text-align: center;
        }
        main {
          max-width: 500px;
          margin: 60px auto;
          padding: 30px 25px;
          background: white;
          border-radius: 12px;
          box-shadow: 0 4px 20px rgba(0,0,0,.08);
        }
        h1 { color: #356B35; }
        button {
          padding: 12px 20px;
          border: 0;
          border-radius: 8px;
          background: #356B35;
          color: white;
          cursor: pointer;
          font-size: 15px;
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
    </html>`,
    {
      status: 503,
      headers: {
        'Content-Type': 'text/html; charset=utf-8'
      }
    }
  );
}


/* =====================================================
   11. NAVIGATION : RÉSEAU PUIS CACHE
   ===================================================== */

async function handleNavigation(request) {
  try {
    const response = await fetch(
      request,
      { cache: 'reload' }
    );

    if (isCacheable(response)) {
      const cache = await caches.open(CACHE_NAME);

      await cache.put(
        INDEX_URL,
        response.clone()
      );
    }

    return response;

  } catch (error) {
    const cache = await caches.open(CACHE_NAME);

    const cachedPage = await cache.match(INDEX_URL);

    if (cachedPage) {
      return cachedPage;
    }

    return offlinePage();
  }
}


/* =====================================================
   12. JAVASCRIPT ET CSS
   RÉSEAU PRIORITAIRE
   ===================================================== */

async function handleNetworkFirst(request) {
  const cache = await caches.open(CACHE_NAME);

  try {
    const response = await fetch(
      request,
      { cache: 'reload' }
    );

    if (isCacheable(response)) {
      await cache.put(
        request,
        response.clone()
      );
    }

    return response;

  } catch (error) {
    const cachedResponse =
      await getExactCachedResource(cache, request);

    if (cachedResponse) {
      return cachedResponse;
    }

    console.warn(
      'U-MEAL PRO : ressource indisponible :',
      request.url,
      error
    );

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
   13. IMAGES : CACHE PRIORITAIRE
   ===================================================== */

async function handleCacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);

  const cachedResponse =
    await getExactCachedResource(cache, request);

  if (cachedResponse) {
    return cachedResponse;
  }

  try {
    const response = await fetch(request);

    if (isCacheable(response)) {
      await cache.put(
        request,
        response.clone()
      );
    }

    return response;

  } catch (error) {
    return new Response(
      'Image indisponible hors connexion.',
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
   14. AUTRES RESSOURCES STATIQUES
   ===================================================== */

async function handleStaticResource(request) {
  return handleNetworkFirst(request);
}


/* =====================================================
   15. INTERCEPTION DES REQUÊTES
   ===================================================== */

self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  if (isExternalService(url)) {
    return;
  }

  if (isProtectedApi(url)) {
    return;
  }

  if (!isApplicationResource(url)) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      handleNavigation(request)
    );

    return;
  }

  const resourceType = getResourceType(
    request,
    url
  );

  if (
    resourceType === 'script' ||
    resourceType === 'style'
  ) {
    event.respondWith(
      handleNetworkFirst(request)
    );

    return;
  }

  if (resourceType === 'image') {
    event.respondWith(
      handleCacheFirst(request)
    );

    return;
  }

  if (resourceType === 'static') {
    event.respondWith(
      handleStaticResource(request)
    );
  }
});


/* =====================================================
   16. FIN DU SERVICE WORKER
   ===================================================== */

console.info(
  'U-MEAL PRO : Service Worker V' +
  SW_VERSION +
  ' chargé.'
);
