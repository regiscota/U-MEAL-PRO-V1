

'use strict';

/* =====================================================
   U-MEAL PRO
   SERVICE WORKER
   Version 13.0

   Cache intelligent, mises à jour et mode hors connexion
   Importation universelle et contrôle qualité
   Compatible GitHub Pages et sous-dossiers
   ===================================================== */


/* =====================================================
   1. CONFIGURATION
   ===================================================== */

// IMPORTANT : incrémenter cette version à chaque mise à
// jour importante du Service Worker ou de ses ressources.
const SW_VERSION = '13.0';
const CACHE_NAME = 'umeal-pro-v13';

// Adresse de base réelle de l'application.
// Compatible avec GitHub Pages et ses sous-dossiers.
const APP_BASE_URL = self.registration.scope;

const INDEX_URL = new URL(
  'index.html',
  APP_BASE_URL
).href;

const APP_FILES = [
  './',
  './index.html',
  './style.css',
  './seed.js',
  './config.js',
  './core.js',
  './ui.js',
  './pages.js',
  './dashboard.js',
  './cartography.js',
  './importation.js',
  './qualite.js',
  './app.js',
  './manifest.webmanifest'
];

const OPTIONAL_FILES = [
  './icon-192.png',
  './icon-512.png'
];


/* =====================================================
   2. OUTILS
   ===================================================== */

function getAppUrl(file) {
  return new URL(file, APP_BASE_URL).href;
}


function isCacheable(response) {
  return (
    response &&
    response.status === 200 &&
    response.type === 'basic'
  );
}


async function cacheResource(cache, file) {
  const resourceUrl = getAppUrl(file);

  try {
    const response = await fetch(resourceUrl, {
      cache: 'no-cache'
    });

    if (isCacheable(response)) {
      await cache.put(
        resourceUrl,
        response.clone()
      );

      return true;
    }

    console.warn(
      'U-MEAL PRO : ressource non mise en cache :',
      resourceUrl,
      response.status
    );

    return false;

  } catch (error) {
    console.warn(
      'U-MEAL PRO : ressource non disponible :',
      resourceUrl,
      error
    );

    return false;
  }
}


/* =====================================================
   3. INSTALLATION
   ===================================================== */

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      console.info(
        'U-MEAL PRO : installation du Service Worker v' +
        SW_VERSION
      );

      const cache = await caches.open(CACHE_NAME);

      // Mise en cache indépendante des ressources.
      // Un fichier manquant ne bloque pas toute l'installation.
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
          'U-MEAL PRO : certaines ressources essentielles ' +
          'n’ont pas été mises en cache :',
          failedFiles
        );
      }

      // Les icônes sont mises en cache séparément.
      await Promise.all(
        OPTIONAL_FILES.map(file =>
          cacheResource(cache, file)
        )
      );

      // Active rapidement la nouvelle version.
      await self.skipWaiting();
    })()
  );
});


/* =====================================================
   4. ACTIVATION ET NETTOYAGE
   ===================================================== */

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();

      // Supprime uniquement les anciens caches U-MEAL PRO.
      // Aucune suppression des données IndexedDB ou Supabase.
      await Promise.all(
        cacheNames
          .filter(name =>
            name.startsWith('umeal-pro-') &&
            name !== CACHE_NAME
          )
          .map(name =>
            caches.delete(name)
          )
      );

      // Prend immédiatement le contrôle des pages ouvertes.
      await self.clients.claim();

      console.info(
        'U-MEAL PRO : Service Worker v' +
        SW_VERSION +
        ' activé. Cache : ' +
        CACHE_NAME
      );
    })()
  );
});


/* =====================================================
   5. PAGE HORS CONNEXION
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
          box-shadow: 0 4px 20px rgba(0,0,0,.08);
        }

        h1 {
          color: #356B35;
        }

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
   6. NAVIGATION : RESEAU PUIS CACHE
   ===================================================== */

async function handleNavigation(request) {
  try {
    const response = await fetch(request, {
      cache: 'no-cache'
    });

    if (isCacheable(response)) {
      const cache = await caches.open(CACHE_NAME);

      // Conserve la page d'accueil comme solution hors ligne.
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
   7. RESSOURCES : RESEAU PUIS CACHE
   ===================================================== */

async function handleNetworkFirst(request) {
  const cache = await caches.open(CACHE_NAME);

  try {
    // Demande une ressource actualisée au réseau.
    const response = await fetch(request, {
      cache: 'no-cache'
    });

    if (isCacheable(response)) {
      await cache.put(
        request,
        response.clone()
      );
    }

    return response;

  } catch (error) {
    // En cas de coupure, utilise la dernière version en cache.
    const cachedResponse = await cache.match(request);

    if (cachedResponse) {
      return cachedResponse;
    }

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
   8. IMAGES : CACHE PUIS RESEAU
   ===================================================== */

async function handleCacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);

  // Recherche normale puis sans paramètres d'URL.
  let cachedResponse = await cache.match(request);

  if (!cachedResponse) {
    cachedResponse = await cache.match(
      request,
      { ignoreSearch: true }
    );
  }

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
   9. INTERCEPTION DES REQUETES
   ===================================================== */

self.addEventListener('fetch', event => {
  const request = event.request;

  // Seulement les requêtes GET.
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

  // Ne pas mettre en cache les API.
  if (
    url.pathname.includes('/rest/') ||
    url.pathname.includes('/auth/') ||
    url.pathname.includes('/storage/') ||
    url.pathname.includes('/functions/')
  ) {
    return;
  }

  // JavaScript et CSS.
  const isScriptOrStyle =
    request.destination === 'script' ||
    request.destination === 'style' ||
    /\.(js|css)$/i.test(url.pathname);

  // Images et icônes.
  const isImage =
    request.destination === 'image' ||
    /\.(png|jpg|jpeg|svg|webp|ico)$/i.test(url.pathname);

  // Polices et manifeste.
  const isOtherStatic =
    request.destination === 'font' ||
    request.destination === 'manifest' ||
    /\.(woff2?|ttf|webmanifest)$/i.test(url.pathname);

  // JavaScript, CSS et manifeste : priorité au réseau.
  if (isScriptOrStyle || isOtherStatic) {
    event.respondWith(
      handleNetworkFirst(request)
    );

    return;
  }

  // Images : priorité au cache.
  if (isImage) {
    event.respondWith(
      handleCacheFirst(request)
    );
  }
});


/* =====================================================
   FIN DU SERVICE WORKER
   U-MEAL PRO VERSION 13.0
   ===================================================== */


