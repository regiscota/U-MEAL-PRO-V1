/* ============================================================================
 * U-MEAL PRO V1
 * ORCHESTRATION APPLICATIVE, ROUTAGE & CYCLE DE VIE
 * Fichier : app.js
 * VERSION : 3.1.0
 * Compatible : core.js v7.3.2 / sauvegarde.js v2.1.0 / responsabilites.js v1.9.6
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const APP_VERSION = '3.1.0';
  const ROUTE_STORAGE_KEY = 'umeal_v1_active_route';

  const state = {
    initialized: false,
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

  function applyThemeTokens() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const root = document.documentElement;
    root.style.setProperty('--umeal-green', '#356B35');
    root.style.setProperty('--umeal-brown', '#79502F');
    root.style.setProperty('--umeal-burgundy', '#713C45');
  }

  function resolveContainer(target) {
    if (target && target.nodeType === 1) return target;
    if (typeof target === 'string' && target) {
      const el = document.getElementById(target) || document.querySelector(target);
      if (el) return el;
    }
    return (
      document.getElementById(state.containerId) ||
      document.getElementById('app') ||
      document.querySelector('[data-um-app]') ||
      null
    );
  }

  function persistRoute(route) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(ROUTE_STORAGE_KEY, route);
      }
    } catch (_) {}
  }

  function restoreRoute() {
    try {
      if (typeof localStorage === 'undefined') return null;
      const saved = clean(localStorage.getItem(ROUTE_STORAGE_KEY));
      return saved || null;
    } catch (_) {
      return null;
    }
  }

  function getAvailableRoutes() {
    const um = getUM();
    const pages = um?.pages && typeof um.pages === 'object' ? um.pages : {};
    return Object.keys(pages);
  }

  function resolvePage(route) {
    const um = getUM();
    const pages = um?.pages || {};
    if (pages[route] && typeof pages[route].render === 'function') {
      return { key: route, page: pages[route] };
    }
    if (pages.responsabilites && typeof pages.responsabilites.render === 'function') {
      return { key: 'responsabilites', page: pages.responsabilites };
    }
    const fallbackKey = Object.keys(pages).find((k) => typeof pages[k]?.render === 'function');
    return fallbackKey ? { key: fallbackKey, page: pages[fallbackKey] } : null;
  }

  function renderFallback(container, title, message) {
    const um = getUM();
    const esc = typeof um?.escapeHtml === 'function'
      ? um.escapeHtml
      : (v) => String(v ?? '').replace(/[&<>"']/g, '');

    container.innerHTML = `
      <div style="border:1px solid #e5e7eb;border-left:4px solid #713C45;border-radius:8px;padding:16px;background:#fff;font-family:inherit;">
        <h3 style="margin:0 0 6px;color:#713C45;">${esc(title)}</h3>
        <p style="margin:0;color:#4b5563;font-size:13px;">${esc(message)}</p>
      </div>
    `;
  }

  async function navigate(route, targetContainer) {
    const um = getUM();
    const container = resolveContainer(targetContainer);
    if (!container) {
      state.lastError = 'Conteneur applicatif introuvable.';
      return false;
    }

    const desired = clean(route) || state.activeRoute || 'responsabilites';
    const resolved = resolvePage(desired);
    if (!resolved) {
      renderFallback(
        container,
        'Module indisponible',
        `Aucun module enregistré ne correspond à « ${desired} ».`
      );
      return false;
    }

    const token = ++state.mountToken;
    state.mounting = true;
    state.activeRoute = resolved.key;
    state.lastError = null;
    persistRoute(resolved.key);

    try {
      await resolved.page.render(container);
      if (token !== state.mountToken) return false;
      return true;
    } catch (error) {
      if (token !== state.mountToken) return false;
      const msg = error?.message || 'Erreur lors du rendu de la page.';
      state.lastError = msg;
      if (um && typeof um.toast === 'function') {
        try { um.toast(msg, 'error'); } catch (_) {}
      }
      renderFallback(container, 'Erreur de chargement', msg);
      return false;
    } finally {
      if (token === state.mountToken) {
        state.mounting = false;
      }
    }
  }

  function bindEvents() {
    if (typeof window === 'undefined' || window.__umAppBound) return;
    window.__umAppBound = true;

    window.addEventListener('um:organizationChanged', () => {
      const container = resolveContainer();
      if (!container) return;
      navigate(state.activeRoute, container).catch(() => {});
    });

    window.addEventListener('um:connectivityChanged', (event) => {
      const um = getUM();
      const online = Boolean(event?.detail?.online);
      if (um && typeof um.toast === 'function') {
        try {
          um.toast(
            online
              ? 'Connexion rétablie — synchronisation en cours.'
              : 'Mode hors connexion activé — brouillons locaux conservés.',
            online ? 'info' : 'warn'
          );
        } catch (_) {}
      }
      if (online) {
        const saveMod = um?.modules?.sauvegarde;
        if (saveMod && typeof saveMod.flushQueue === 'function') {
          saveMod.flushQueue().catch(() => {});
        }
      }
    });

    window.addEventListener('um:syncFlushed', (event) => {
      const um = getUM();
      const flushed = Number(event?.detail?.flushed || 0);
      if (flushed > 0 && um && typeof um.toast === 'function') {
        try {
          um.toast(`${flushed} opération(s) synchronisée(s) avec Supabase.`, 'success');
        } catch (_) {}
      }
    });

    document.addEventListener('click', (event) => {
      const link = event.target?.closest?.('[data-um-route]');
      if (!link) return;
      event.preventDefault();
      const route = clean(link.getAttribute('data-um-route'));
      if (route) navigate(route).catch(() => {});
    });
  }

  async function init(options) {
    const opts = options || {};
    applyThemeTokens();
    bindEvents();

    if (opts.containerId) state.containerId = clean(opts.containerId) || state.containerId;

    const um = getUM();
    if (um && typeof um.init === 'function') {
      await um.init(opts.supabaseClient || null);
    }

    const initialRoute = clean(opts.route) || restoreRoute() || 'responsabilites';
    state.initialized = true;

    const container = resolveContainer(opts.container);
    if (container) {
      await navigate(initialRoute, container);
    }

    return {
      version: APP_VERSION,
      activeRoute: state.activeRoute,
      routes: getAvailableRoutes()
    };
  }

  const um = getUM();
  if (um) {
    um.app = {
      version: APP_VERSION,
      state,
      init,
      navigate,
      getAvailableRoutes,
      applyThemeTokens
    };
  }

  window.UMApp = {
    version: APP_VERSION,
    init,
    navigate,
    getAvailableRoutes
  };
})();
