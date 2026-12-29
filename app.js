
/* ============================================================================
 * U-MEAL PRO V1
 * ORCHESTRATION APPLICATIVE, ROUTAGE & CYCLE DE VIE
 * Fichier : app.js
 * VERSION : 3.2.0
 * Compatible : core.js v7.3.2 / sauvegarde.js v2.1.0
 *              responsabilites.js v1.9.6
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const APP_VERSION = '3.2.0';
  const ROUTE_STORAGE_KEY = 'umeal_v1_active_route';

  const state = {
    initialized: false,
    initializing: false,
    mounting: false,
    mountToken: 0,
    activeRoute: 'responsabilites',
    containerId: 'app-root',
    lastError: null
  };

  function getUM() {
    return window.UM || null;
  }

  function clean(value) {
    return String(value ?? '').trim();
  }

  function escapeHtml(value) {
    const um = getUM();

    if (typeof um?.escapeHtml === 'function') {
      return um.escapeHtml(value);
    }

    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    })[char]);
  }

  function applyThemeTokens() {
    if (!document.documentElement) return;

    const root = document.documentElement;

    root.style.setProperty('--umeal-green', '#356B35');
    root.style.setProperty('--umeal-brown', '#79502F');
    root.style.setProperty('--umeal-burgundy', '#713C45');
  }

  function resolveContainer(target) {
    if (target && target.nodeType === 1) return target;

    if (typeof target === 'string' && target) {
      const element =
        document.getElementById(target) ||
        document.querySelector(target);

      if (element) return element;
    }

    return (
      document.getElementById(state.containerId) ||
      document.getElementById('app-root') ||
      document.getElementById('app') ||
      document.querySelector('[data-um-app]') ||
      null
    );
  }

  function persistRoute(route) {
    try {
      localStorage.setItem(ROUTE_STORAGE_KEY, route);
    } catch (_) {}
  }

  function restoreRoute() {
    try {
      return clean(localStorage.getItem(ROUTE_STORAGE_KEY)) || null;
    } catch (_) {
      return null;
    }
  }

  function getAvailableRoutes() {
    const um = getUM();
    const pages = um?.pages;

    if (!pages || typeof pages !== 'object') return [];

    return Object.keys(pages).filter((key) =>
      typeof pages[key]?.render === 'function'
    );
  }

  function resolvePage(route) {
    const um = getUM();
    const pages = um?.pages || {};

    if (
      pages[route] &&
      typeof pages[route].render === 'function'
    ) {
      return {
        key: route,
        page: pages[route]
      };
    }

    if (
      pages.responsabilites &&
      typeof pages.responsabilites.render === 'function'
    ) {
      return {
        key: 'responsabilites',
        page: pages.responsabilites
      };
    }

    const fallbackKey = Object.keys(pages).find((key) =>
      typeof pages[key]?.render === 'function'
    );

    if (!fallbackKey) return null;

    return {
      key: fallbackKey,
      page: pages[fallbackKey]
    };
  }

  function renderFallback(container, title, message) {
    if (!container) return;

    container.innerHTML = `
      <div style="
        border:1px solid #e5e7eb;
        border-left:4px solid #713C45;
        border-radius:8px;
        padding:16px;
        background:#fff;
        font-family:inherit;
      ">
        <h3 style="margin:0 0 8px;color:#713C45;">
          ${escapeHtml(title)}
        </h3>
        <p style="margin:0;color:#4b5563;font-size:13px;">
          ${escapeHtml(message)}
        </p>
      </div>
    `;
  }

  function notify(message, type) {
    const um = getUM();

    if (typeof um?.toast === 'function') {
      try {
        um.toast(message, type || 'error');
      } catch (_) {}
    }
  }

  async function navigate(route, targetContainer) {
    const container = resolveContainer(targetContainer);

    if (!container) {
      state.lastError = 'Conteneur applicatif introuvable.';
      return false;
    }

    const desired =
      clean(route) ||
      state.activeRoute ||
      'responsabilites';

    const resolved = resolvePage(desired);

    if (!resolved) {
      state.lastError = 'Aucun module applicatif enregistré.';

      renderFallback(
        container,
        'Modules indisponibles',
        'Aucune page fonctionnelle n’a été enregistrée. Vérifiez le chargement des modules JavaScript.'
      );

      return false;
    }

    const token = ++state.mountToken;

    state.mounting = true;
    state.lastError = null;

    try {
      const result = resolved.page.render(container);

      if (result && typeof result.then === 'function') {
        await result;
      }

      if (token !== state.mountToken) return false;

      state.activeRoute = resolved.key;
      persistRoute(resolved.key);

      return true;

    } catch (error) {
      if (token !== state.mountToken) return false;

      const message =
        error?.message ||
        'Erreur inconnue pendant le chargement du module.';

      state.lastError = message;

      notify(message, 'error');

      renderFallback(
        container,
        'Erreur de chargement',
        message
      );

      return false;

    } finally {
      if (token === state.mountToken) {
        state.mounting = false;
      }
    }
  }

  function bindEvents() {
    if (window.__umAppBound) return;

    window.__umAppBound = true;

    window.addEventListener('um:organizationChanged', () => {
      const container = resolveContainer();

      if (container) {
        navigate(state.activeRoute, container).catch(() => {});
      }
    });

    window.addEventListener('um:connectivityChanged', (event) => {
      const um = getUM();
      const online = Boolean(event?.detail?.online);

      notify(
        online
          ? 'Connexion rétablie — synchronisation en cours.'
          : 'Mode hors connexion activé — brouillons locaux conservés.',
        online ? 'info' : 'warn'
      );

      if (online) {
        const saveModule = um?.modules?.sauvegarde;

        if (typeof saveModule?.flushQueue === 'function') {
          saveModule.flushQueue().catch(() => {});
        }
      }
    });

    window.addEventListener('um:syncFlushed', (event) => {
      const flushed = Number(event?.detail?.flushed || 0);

      if (flushed > 0) {
        notify(
          `${flushed} opération(s) synchronisée(s) avec Supabase.`,
          'success'
        );
      }
    });

    document.addEventListener('click', (event) => {
      const target = event.target;

      const link = target?.closest?.('[data-um-route]');

      if (!link) return;

      event.preventDefault();

      const route = clean(
        link.getAttribute('data-um-route')
      );

      if (route) {
        navigate(route).catch(() => {});
      }
    });
  }

  async function init(options) {
    const opts = options || {};

    if (state.initializing) {
      return {
        version: APP_VERSION,
        initialized: false,
        message: 'Initialisation déjà en cours.'
      };
    }

    state.initializing = true;

    try {
      applyThemeTokens();
      bindEvents();

      if (opts.containerId) {
        state.containerId =
          clean(opts.containerId) || state.containerId;
      }

      const um = getUM();

      if (!um) {
        throw new Error(
          'Le noyau U-MEAL PRO est introuvable. Vérifiez le chargement de core.js.'
        );
      }

      if (typeof um.init === 'function') {
        await um.init(opts.supabaseClient || null);
      }

      const routes = getAvailableRoutes();

      if (routes.length === 0) {
        throw new Error(
          'Aucun module n’est enregistré. Vérifiez le chargement des fichiers JavaScript.'
        );
      }

      const requestedRoute =
        clean(opts.route) ||
        restoreRoute() ||
        'responsabilites';

      const container = resolveContainer(
        opts.container || opts.containerId
      );

      if (!container) {
        throw new Error(
          `Conteneur "${state.containerId}" introuvable dans la page HTML.`
        );
      }

      const rendered = await navigate(
        requestedRoute,
        container
      );

      if (!rendered) {
        throw new Error(
          state.lastError || 'Impossible de charger la page initiale.'
        );
      }

      state.initialized = true;

      return {
        version: APP_VERSION,
        initialized: true,
        activeRoute: state.activeRoute,
        routes: getAvailableRoutes()
      };

    } catch (error) {
      state.lastError =
        error?.message || 'Erreur d’initialisation.';

      const container = resolveContainer();

      renderFallback(
        container,
        'Initialisation impossible',
        state.lastError
      );

      notify(state.lastError, 'error');

      return {
        version: APP_VERSION,
        initialized: false,
        error: state.lastError,
        routes: getAvailableRoutes()
      };

    } finally {
      state.initializing = false;
    }
  }

  function registerApp() {
    const um = getUM();

    if (!um) return false;

    um.app = {
      version: APP_VERSION,
      state,
      init,
      navigate,
      getAvailableRoutes,
      applyThemeTokens
    };

    return true;
  }

  window.UMApp = {
    version: APP_VERSION,
    init,
    navigate,
    getAvailableRoutes
  };

  registerApp();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', registerApp, {
      once: true
    });
  }

})();
