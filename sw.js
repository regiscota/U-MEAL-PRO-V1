

'use strict';

/* =====================================================
   U-MEAL PRO
   SERVICE WORKER
   Version 14.0

   CACHE INTELLIGENT RENFORCE
   MISE A JOUR DES RESSOURCES
   MODE HORS CONNEXION
   COMPATIBLE GITHUB PAGES ET SOUS-DOSSIERS

   CORRECTIONS :
   - Rechargement réseau renforcé des fichiers JS/CSS
   - Mise en cache des nouvelles ressources
   - Recherche de secours sans paramètres URL
   - Conservation de la dernière version disponible hors ligne
   - Nettoyage des anciens caches U-MEAL PRO
   - Protection des API Supabase
   ===================================================== */


/* =====================================================
   1. CONFIGURATION
   ===================================================== */

const SW_VERSION = '14.0';
const CACHE_NAME = 'umeal-pro-v14';

const APP_BASE_URL = self.registration.scope;

const INDEX_URL = new URL(
  'index.html',
  APP_BASE_URL
).href;


/* =====================================================
   2. RESSOURCES DE L'APPLICATION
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
  './dashboard.js',
  './cartography.js',
  './importation.js',
  './qualite.js',
  './administration.js',
  './app.js',
  './manifest.webmanifest'
];

const OPTIONAL_FILES = [
  './icon-192.png',
  './icon-512.png'
];


/* =====================================================
   3. OUTILS GENERAUX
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


async function findCachedResource(cache, request) {
  let response = await cache.match(request);

  if (!response) {
    response = await cache.match(
      request,
      { ignoreSearch: true }
    );
  }

  return response || null;
}


/* =====================================================
   4. MISE EN CACHE D'UNE RESSOURCE
   ===================================================== */

async function cacheResource(cache, file) {
  const resourceUrl = getAppUrl(file);

  try {
    const response = await fetch(resourceUrl, {
      cache: 'reload'
    });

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
   5. INSTALLATION
   ===================================================== */

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      console.info(
        'U-MEAL PRO : installation du Service Worker v' +
        SW_VERSION
      );

      const cache = await caches.open(CACHE_NAME);

      /*
       * Chaque ressource est traitée indépendamment.
       * Un fichier absent ne bloque pas toute l'installation.
       */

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
          'U-MEAL PRO : ressources non mises en cache :',
          failedFiles
        );
      }

      /*
       * Les icônes sont facultatives.
       */

      await Promise.all(
        OPTIONAL_FILES.map(file =>
          cacheResource(cache, file)
        )
      );

      /*
       * Active immédiatement la nouvelle version.
       */

      await self.skipWaiting();

    })()
  );
});


/* =====================================================
   6. ACTIVATION ET NETTOYAGE
   ===================================================== */

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();

      /*
       * Supprime uniquement les anciens caches U-MEAL PRO.
       * Ne touche pas aux autres applications.
       * Ne supprime ni IndexedDB ni Supabase.
       */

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

      /*
       * Prend immédiatement le contrôle des pages ouvertes.
       */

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
   7. PAGE HORS CONNEXION
   ===================================================== */

function offlinePage() {
  return new Response(
    `<!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="UTF-8">

      <meta
        name="viewport"
        content="width=device-width, initial-scale=1"
      >

      <meta
        name="theme-color"
        content="#356B35"
      >

      <title>U-MEAL PRO - Hors connexion</title>

      <style>
        * {
          box-sizing: border-box;
        }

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
   8. NAVIGATION : RESEAU PUIS CACHE
   ===================================================== */

async function handleNavigation(request) {
  try {
    /*
     * Recharge la page depuis le réseau en demandant
     * une revalidation des ressources HTTP.
     */

    const response = await fetch(request, {
      cache: 'reload'
    });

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
   9. JAVASCRIPT, CSS ET RESSOURCES STATIQUES
   RESEAU PRIORITAIRE
   ===================================================== */

async function handleNetworkFirst(request) {
  const cache = await caches.open(CACHE_NAME);

  try {
    /*
     * cache: reload force une nouvelle récupération
     * réseau au lieu de réutiliser directement
     * le cache HTTP du navigateur.
     */

    const response = await fetch(request, {
      cache: 'reload'
    });

    if (isCacheable(response)) {
      await cache.put(
        request,
        response.clone()
      );
    }

    return response;

  } catch (error) {
    /*
     * Si le réseau échoue, recherche la ressource
     * exacte dans le cache.
     */

    const cachedResponse = await findCachedResource(
      cache,
      request
    );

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
   10. IMAGES : CACHE PRIORITAIRE
   ===================================================== */

async function handleCacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);

  const cachedResponse = await findCachedResource(
    cache,
    request
  );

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
   11. IDENTIFICATION DES API A EXCLURE
   ===================================================== */

function isExternalApi(url) {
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


/* =====================================================
   12. INTERCEPTION DES REQUETES
   ===================================================== */

self.addEventListener('fetch', event => {
  const request = event.request;

  /*
   * Seules les requêtes GET sont interceptées.
   */

  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  /*
   * Les services externes ne sont jamais interceptés.
   * Supabase reste géré directement par l'application.
   */

  if (url.origin !== self.location.origin) {
    return;
  }

  /*
   * Les API ne sont jamais mises en cache.
   */

  if (isExternalApi(url)) {
    return;
  }

  /*
   * Navigation vers une page.
   */

  if (request.mode === 'navigate') {
    event.respondWith(
      handleNavigation(request)
    );

    return;
  }

  /*
   * JavaScript et CSS.
   */

  const isScriptOrStyle =
    request.destination === 'script' ||
    request.destination === 'style' ||
    /\.(js|css)$/i.test(url.pathname);

  /*
   * Images et icônes.
   */

  const isImage =
    request.destination === 'image' ||
    /\.(png|jpg|jpeg|svg|webp|ico|gif)$/i.test(
      url.pathname
    );

  /*
   * Polices et manifeste.
   */

  const isOtherStatic =
    request.destination === 'font' ||
    request.destination === 'manifest' ||
    /\.(woff2?|ttf|otf|webmanifest)$/i.test(
      url.pathname
    );

  /*
   * Les scripts, styles et ressources statiques
   * utilisent le réseau en priorité.
   */

  if (isScriptOrStyle || isOtherStatic) {
    event.respondWith(
      handleNetworkFirst(request)
    );

    return;
  }

  /*
   * Les images utilisent le cache en priorité.
   */

  if (isImage) {
    event.respondWith(
      handleCacheFirst(request)
    );
  }
});


/* =====================================================
   FIN DU SERVICE WORKER
   U-MEAL PRO VERSION 14.0
   ===================================================== */
