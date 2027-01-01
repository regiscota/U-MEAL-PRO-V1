

/* ============================================================================
 * U-MEAL PRO V1
 * ORCHESTRATION APPLICATIVE, AUTHENTIFICATION, ROUTAGE & DIAGNOSTIC
 * Fichier : app.js
 * VERSION : 3.4.9
 * Compatible : core.js v7.3.8+ / ui.js v2.2.4+
 *
 * CORRECTIONS V3.4.9 :
 * - Suppression des navigations concurrentes pendant UM.init().
 * - L'événement organizationsLoaded ne déclenche plus de navigation
 *   pendant l'initialisation initiale.
 * - L'événement authChanged ne déclenche plus de rendu concurrent
 *   pendant UM.init().
 * - Annulation des anciens timers de navigation au démarrage.
 * - Diagnostic des montages interrompus et des changements de contexte.
 * - Conservation des fonctionnalités de la V3.4.8.
 * ============================================================================ */

(function () {
  'use strict';

  const APP_VERSION = '3.4.9';
  const ROUTE_STORAGE_KEY = 'umeal_v1_active_route';
  const EVENT_BIND_KEY = '__umAppBound349';
  const DIAGNOSTIC_KEY = '__umDiagnostic349';
  const LOGIN_LOGO_PATH = './icon-pnd.192.png';

  const state = {
    initialized: false,
    initializing: false,
    mounting: false,
    mountToken: 0,
    activeRoute: 'accueil',
    containerId: 'app-root',
    lastError: null,
    authRenderPromise: null,
    organizationRenderTimer: null,
    lastMountStatus: 'Aucun montage effectué.'
  };

  // ============================================================
  // OUTILS GÉNÉRAUX
  // ============================================================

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

    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    })[char]);
  }

  function notify(message, type) {
    getUM()?.toast?.(message, type || 'info');
  }

  function applyThemeTokens() {
    const root = document.documentElement;

    if (!root) return;

    root.style.setProperty('--umeal-green', '#356B35');
    root.style.setProperty('--umeal-brown', '#79502F');
    root.style.setProperty('--umeal-burgundy', '#713C45');
  }

  function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // ============================================================
  // CONTENEURS
  // ============================================================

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

  function resolveShellContainer() {
    return document.getElementById('um-shell-root');
  }

  function renderShell() {
    const ui = window.UMUI || getUM()?.modules?.ui;
    const shell = resolveShellContainer();

    if (shell && typeof ui?.renderShell === 'function') {
      ui.renderShell(shell, state.activeRoute);
    }
  }

  function clearShell() {
    const ui = window.UMUI || getUM()?.modules?.ui;

    if (typeof ui?.clearShell === 'function') {
      ui.clearShell();
      return;
    }

    const shell = resolveShellContainer();

    if (shell) shell.innerHTML = '';
  }

  // ============================================================
  // ROUTES
  // ============================================================

  function persistRoute(route) {
    try {
      localStorage.setItem(ROUTE_STORAGE_KEY, route);
    } catch (_) {}
  }

  function restoreRoute() {
    try {
      return clean(localStorage.getItem(ROUTE_STORAGE_KEY));
    } catch (_) {
      return '';
    }
  }

  function getAvailableRoutes() {
    const pages = getUM()?.pages || {};

    return Object.keys(pages).filter(key => {
      const page = pages[key];

      return (
        typeof page === 'function' ||
        typeof page?.render === 'function'
      );
    });
  }

  function resolveHomeRoute() {
    const routes = getAvailableRoutes();

    if (routes.includes('accueil')) return 'accueil';
    if (routes.includes('home')) return 'home';

    if (routes.includes('responsabilites')) {
      return 'responsabilites';
    }

    return routes[0] || null;
  }

  function resolvePage(route) {
    const pages = getUM()?.pages || {};
    const page = pages[route];

    if (
      page &&
      (
        typeof page === 'function' ||
        typeof page.render === 'function'
      )
    ) {
      return { key: route, page };
    }

    const home = resolveHomeRoute();

    if (home && pages[home]) {
      return {
        key: home,
        page: pages[home]
      };
    }

    return null;
  }

  function resolveInitialRoute(options) {
    const opts = options || {};
    const routes = getAvailableRoutes();

    if (opts.route) {
      const requested = clean(opts.route);

      if (routes.includes(requested)) {
        return requested;
      }
    }

    const stored = restoreRoute();

    if (stored && routes.includes(stored)) {
      return stored;
    }

    return resolveHomeRoute() || 'responsabilites';
  }

  // ============================================================
  // AFFICHAGE DE SECOURS
  // ============================================================

  function renderFallback(container, title, message) {
    if (!container) return;

    container.innerHTML = `
      <div style="
        max-width:650px;
        margin:30px auto;
        padding:22px;
        background:#fff;
        border:1px solid #e5e7eb;
        border-left:4px solid #713C45;
        border-radius:10px;
        font-family:inherit;
      ">
        <h3 style="margin:0 0 10px;color:#713C45;">
          ${escapeHtml(title)}
        </h3>

        <p style="margin:0;color:#4b5563;font-size:14px;">
          ${escapeHtml(message)}
        </p>
      </div>
    `;
  }

  // ============================================================
  // CONNEXION
  // ============================================================

  function renderLogin(container, errorMessage) {
    if (!container) return;

    clearShell();

    container.innerHTML = `
      <section style="
        min-height:75vh;
        display:flex;
        align-items:center;
        justify-content:center;
        padding:24px 14px;
        font-family:inherit;
      ">
        <div style="
          width:100%;
          max-width:420px;
          background:#fff;
          border:1px solid #e5e7eb;
          border-radius:14px;
          padding:28px;
          box-shadow:0 8px 30px rgba(0,0,0,.07);
        ">

          <div style="text-align:center;margin-bottom:25px;">

            <img
              id="um-login-logo"
              src="${LOGIN_LOGO_PATH}"
              alt="Logo officiel U-MEAL PRO"
              style="
                display:block;
                width:140px;
                height:140px;
                max-width:100%;
                margin:0 auto 16px;
                object-fit:contain;
              "
            >

            <div
              id="um-login-logo-fallback"
              style="
                display:none;
                width:70px;
                height:70px;
                margin:0 auto 16px;
                border-radius:14px;
                background:#356B35;
                color:white;
                align-items:center;
                justify-content:center;
                font-size:30px;
                font-weight:800;
              "
            >U</div>

            <h2 style="
              color:#356B35;
              margin:0 0 7px;
              font-size:23px;
            ">U-MEAL PRO V1</h2>

            <p style="
              color:#6b7280;
              margin:0;
              font-size:13px;
            ">Connectez-vous à votre espace de travail</p>
          </div>

          <form id="um-login-form">

            <label style="
              display:block;
              margin-bottom:7px;
              font-size:13px;
              font-weight:600;
            ">Adresse e-mail</label>

            <input
              id="um-login-email"
              type="email"
              autocomplete="username"
              required
              placeholder="Votre adresse e-mail"
              style="
                width:100%;
                box-sizing:border-box;
                padding:12px;
                border:1px solid #d1d5db;
                border-radius:7px;
                margin-bottom:17px;
                font-size:14px;
              "
            >

            <label style="
              display:block;
              margin-bottom:7px;
              font-size:13px;
              font-weight:600;
            ">Mot de passe</label>

            <input
              id="um-login-password"
              type="password"
              autocomplete="current-password"
              required
              placeholder="Votre mot de passe"
              style="
                width:100%;
                box-sizing:border-box;
                padding:12px;
                border:1px solid #d1d5db;
                border-radius:7px;
                margin-bottom:18px;
                font-size:14px;
              "
            >

            <div id="um-login-error" style="
              display:${errorMessage ? 'block' : 'none'};
              color:#991b1b;
              background:#fef2f2;
              border:1px solid #fecaca;
              border-radius:7px;
              padding:10px;
              margin-bottom:15px;
              font-size:13px;
            ">${escapeHtml(errorMessage || '')}</div>

            <button
              id="um-login-submit"
              type="submit"
              style="
                width:100%;
                border:0;
                border-radius:7px;
                background:#356B35;
                color:#fff;
                padding:13px;
                font-weight:700;
                font-size:14px;
                cursor:pointer;
              "
            >Se connecter</button>

          </form>

          <p style="
            text-align:center;
            color:#9ca3af;
            font-size:11px;
            margin:22px 0 0;
          ">
            U-MEAL PRO — Suivi, Évaluation, Redevabilité et Apprentissage
          </p>

        </div>
      </section>
    `;

    const logo = container.querySelector('#um-login-logo');
    const logoFallback = container.querySelector(
      '#um-login-logo-fallback'
    );

    if (logo) {
      logo.addEventListener('error', () => {
        logo.style.display = 'none';

        if (logoFallback) {
          logoFallback.style.display = 'flex';
        }

        console.error(
          `[U-MEAL PRO] Logo introuvable : ${LOGIN_LOGO_PATH}`
        );
      });

      if (logo.complete && logo.naturalWidth === 0) {
        logo.dispatchEvent(new Event('error'));
      }
    }

    const form = container.querySelector('#um-login-form');

    form?.addEventListener('submit', async event => {
      event.preventDefault();

      const email = clean(
        container.querySelector('#um-login-email')?.value
      );

      const password =
        container.querySelector('#um-login-password')?.value || '';

      const button =
        container.querySelector('#um-login-submit');

      const errorBox =
        container.querySelector('#um-login-error');

      if (!email || !password || !button || !errorBox) return;

      button.disabled = true;
      button.textContent = 'Connexion en cours...';
      errorBox.style.display = 'none';

      try {
        const um = getUM();

        if (typeof um?.login !== 'function') {
          throw new Error(
            'La fonction de connexion du noyau est indisponible.'
          );
        }

        await um.login(email, password);

        if (!um.user()) {
          throw new Error(
            'La session utilisateur n’a pas été établie.'
          );
        }

        await renderAuthenticatedApplication();

      } catch (error) {
        const message =
          error?.message || 'Échec de la connexion.';

        renderLogin(resolveContainer(), message);

      } finally {
        const currentButton =
          resolveContainer()?.querySelector('#um-login-submit');

        if (currentButton) {
          currentButton.disabled = false;
          currentButton.textContent = 'Se connecter';
        }
      }
    });
  }

  // ============================================================
  // ORGANISATIONS
  // ============================================================

  function getOrganizations() {
    const um = getUM();

    if (typeof um?.organizations === 'function') {
      const result = um.organizations();

      if (Array.isArray(result)) return result;
    }

    return Array.isArray(um?.state?.organizations)
      ? um.state.organizations
      : [];
  }

  function getActiveOrganization() {
    const um = getUM();

    if (typeof um?.organization === 'function') {
      return um.organization();
    }

    return um?.state?.organization || null;
  }

  function renderOrganizationState(container) {
    const um = getUM();

    if (!container || !um) return;

    renderShell();

    const loading = um.state?.organizationLoading;
    const error = um.state?.organizationLoadError;
    const organizations = getOrganizations();

    if (loading) {
      renderFallback(
        container,
        'Chargement de votre espace',
        'Récupération de vos organisations et de vos autorisations...'
      );
      return;
    }

    if (error) {
      renderFallback(
        container,
        'Chargement des organisations impossible',
        `${error} Vérifiez vos appartenances et les permissions Supabase.`
      );
      return;
    }

    if (!organizations.length) {
      renderFallback(
        container,
        'Aucune organisation accessible',
        'Votre compte est connecté, mais aucune organisation accessible n’a été trouvée. Vérifiez votre profil et vos appartenances.'
      );
      return;
    }

    renderFallback(
      container,
      'Sélectionnez votre organisation',
      'Votre compte est connecté. Choisissez une organisation dans le sélecteur situé en haut de la page pour ouvrir votre espace de travail.'
    );
  }

  async function ensureOrganizationContext() {
    const um = getUM();

    if (!um?.user()) return false;

    if (um.state?.organizationLoading) {
      const pending = um.state?._organizationLoadPromise;

      if (pending && typeof pending.then === 'function') {
        try {
          await pending;
        } catch (_) {}
      }

      let attempts = 0;

      while (
        um.state?.organizationLoading &&
        attempts < 100
      ) {
        await delay(50);
        attempts++;
      }
    }

    if (!um.user()) return false;

    if (um.state?.organizationLoadError) {
      return false;
    }

    if (
      um.state?.organizationReady === true &&
      getActiveOrganization()
    ) {
      return true;
    }

    if (
      typeof um.loadUserOrganizations === 'function' &&
      !um.state?.organizationLoading
    ) {
      try {
        await um.loadUserOrganizations();
      } catch (error) {
        console.error(
          '[U-MEAL PRO] Chargement des organisations :',
          error
        );
      }
    }

    return Boolean(
      um.user() &&
      um.state?.organizationReady === true &&
      !um.state?.organizationLoading &&
      !um.state?.organizationLoadError &&
      getActiveOrganization()
    );
  }

  // ============================================================
  // NAVIGATION
  // ============================================================

  async function navigate(route, targetContainer) {
    const container = resolveContainer(targetContainer);

    if (!container) {
      state.lastError = 'Conteneur applicatif introuvable.';
      state.lastMountStatus = state.lastError;
      return false;
    }

    const um = getUM();

    if (!um?.user()) {
      state.mountToken++;
      state.mounting = false;
      state.lastMountStatus = 'Affichage de la connexion.';
      renderLogin(container);
      return true;
    }

    if (
      um.state?.organizationLoading ||
      um.state?.organizationLoadError ||
      !um.state?.organizationReady ||
      !getActiveOrganization()
    ) {
      state.lastMountStatus =
        'Navigation suspendue : contexte organisationnel indisponible.';
      renderOrganizationState(container);
      return true;
    }

    const desired =
      clean(route) ||
      state.activeRoute ||
      resolveHomeRoute();

    const resolved = resolvePage(desired);

    if (!resolved) {
      state.lastError = 'Aucun module applicatif enregistré.';
      state.lastMountStatus = state.lastError;

      renderShell();

      renderFallback(
        container,
        'Modules indisponibles',
        'Aucune page fonctionnelle n’a été enregistrée. Vérifiez le chargement des modules JavaScript.'
      );

      return false;
    }

    const token = ++state.mountToken;
    const initialUserId = um.user()?.id || null;
    const initialOrgId = getActiveOrganization()?.id || null;

    state.mounting = true;
    state.lastError = null;
    state.lastMountStatus = `Montage de la page : ${resolved.key}`;

    try {
      const result =
        typeof resolved.page === 'function'
          ? resolved.page(container)
          : resolved.page.render(container);

      if (result && typeof result.then === 'function') {
        await result;
      }

      if (token !== state.mountToken) {
        state.lastMountStatus =
          `Montage de ${resolved.key} interrompu : un autre montage a pris la priorité.`;
        return false;
      }

      if (
        !um.user() ||
        um.user()?.id !== initialUserId ||
        getActiveOrganization()?.id !== initialOrgId
      ) {
        state.lastMountStatus =
          `Montage de ${resolved.key} interrompu : utilisateur ou organisation modifié.`;
        return false;
      }

      state.activeRoute = resolved.key;
      persistRoute(resolved.key);

      renderShell();

      state.lastMountStatus =
        `Page ${resolved.key} chargée avec succès.`;

      return true;

    } catch (error) {
      if (token !== state.mountToken) {
        state.lastMountStatus =
          `Erreur de montage de ${resolved.key}, remplacé par un autre montage.`;
        return false;
      }

      const message =
        error?.message ||
        'Erreur inconnue pendant le chargement du module.';

      state.lastError = message;
      state.lastMountStatus = `Échec du montage : ${message}`;

      renderShell();
      notify(message, 'error');

      renderFallback(
        container,
        'Erreur de chargement',
        message
      );

      console.error(
        `[U-MEAL PRO] Erreur pendant le montage de ${resolved.key} :`,
        error
      );

      return false;

    } finally {
      if (token === state.mountToken) {
        state.mounting = false;
      }
    }
  }

  // ============================================================
  // APPLICATION AUTHENTIFIÉE
  // ============================================================

  async function renderAuthenticatedApplication() {
    if (state.initializing && !state.initialized) {
      return false;
    }

    if (state.authRenderPromise) {
      return state.authRenderPromise;
    }

    state.authRenderPromise = (async () => {
      const um = getUM();

      if (!um?.user()) {
        renderLogin(resolveContainer());
        return false;
      }

      const container = resolveContainer();

      if (!container) return false;

      const hasOrganization = await ensureOrganizationContext();

      if (!hasOrganization) {
        renderOrganizationState(container);
        return false;
      }

      const initialRoute = resolveInitialRoute();

      return navigate(
        initialRoute || resolveHomeRoute() || 'responsabilites',
        container
      );
    })();

    try {
      return await state.authRenderPromise;
    } finally {
      state.authRenderPromise = null;
    }
  }

  // ============================================================
  // SYNCHRONISATION APRÈS CHARGEMENT DES ORGANISATIONS
  // ============================================================

  function scheduleOrganizationNavigation() {
    // IMPORTANT :
    // UM.init() est responsable du premier montage.
    // Les événements du core reçus pendant cette phase ne doivent
    // pas lancer une deuxième navigation.
    if (state.initializing && !state.initialized) {
      return;
    }

    if (state.organizationRenderTimer) {
      clearTimeout(state.organizationRenderTimer);
      state.organizationRenderTimer = null;
    }

    state.organizationRenderTimer = setTimeout(async () => {
      state.organizationRenderTimer = null;

      const um = getUM();

      if (!um?.user()) return;

      // Une nouvelle initialisation a pu commencer entre-temps.
      if (state.initializing && !state.initialized) return;

      const container = resolveContainer();

      if (!container) return;

      try {
        const ready = await ensureOrganizationContext();

        if (!um.user()) return;

        if (state.initializing && !state.initialized) return;

        if (
          ready &&
          um.state?.organizationLoading === false &&
          um.state?.organizationReady === true &&
          getActiveOrganization()
        ) {
          await navigate(
            state.activeRoute || resolveInitialRoute(),
            container
          );
        } else {
          renderOrganizationState(container);
        }

      } catch (error) {
        state.lastError =
          error?.message || 'Erreur de synchronisation des organisations.';

        state.lastMountStatus = state.lastError;

        renderOrganizationState(container);

        console.error(
          '[U-MEAL PRO] Synchronisation organisations :',
          error
        );
      }
    }, 0);
  }

  // ============================================================
  // ÉVÉNEMENTS
  // ============================================================

  function bindEvents() {
    if (window[EVENT_BIND_KEY]) return;

    window[EVENT_BIND_KEY] = true;

    window.addEventListener('um:authChanged', event => {
      const um = getUM();

      if (
        event.detail?.event === 'SIGNED_OUT' ||
        !um?.user()
      ) {
        state.mountToken++;
        state.mounting = false;
        state.activeRoute = 'accueil';
        state.authRenderPromise = null;
        state.lastMountStatus = 'Session fermée.';

        renderLogin(resolveContainer());
        return;
      }

      // Le premier rendu est géré exclusivement par init().
      if (state.initializing && !state.initialized) {
        return;
      }

      if (
        event.detail?.event === 'SIGNED_IN' ||
        event.detail?.event === 'USER_UPDATED'
      ) {
        renderAuthenticatedApplication().catch(error => {
          notify(
            error?.message || 'Erreur après authentification.',
            'error'
          );
        });
      }
    });

    window.addEventListener('um:organizationsLoaded', () => {
      const um = getUM();

      if (!um?.user()) return;

      // Ne pas concurrencer le montage initial de init().
      if (state.initializing && !state.initialized) return;

      scheduleOrganizationNavigation();
    });

    window.addEventListener('um:organizationChanged', () => {
      const um = getUM();

      if (!um?.user()) return;

      // Le changement d'organisation pendant UM.init() sera pris
      // en compte par le rendu initial, après la fin du chargement.
      if (state.initializing && !state.initialized) return;

      state.mountToken++;
      state.mounting = false;
      state.lastMountStatus =
        'Changement d’organisation : ancien montage invalidé.';

      scheduleOrganizationNavigation();
    });

    window.addEventListener('um:connectivityChanged', event => {
      const um = getUM();
      const online = Boolean(event?.detail?.online);

      notify(
        online
          ? 'Connexion rétablie — synchronisation en cours.'
          : 'Mode hors connexion activé — brouillons locaux conservés.',
        online ? 'info' : 'warn'
      );

      renderShell();

      if (online) {
        const saveModule = um?.modules?.sauvegarde;
        const organizationId =
          getActiveOrganization()?.id || null;

        if (
          organizationId &&
          typeof saveModule?.flushQueue === 'function'
        ) {
          saveModule.flushQueue(organizationId).catch(error => {
            console.error(
              '[U-MEAL PRO] Synchronisation différée :',
              error
            );
          });
        }
      }
    });

    window.addEventListener('um:syncFlushed', event => {
      const flushed = Number(event?.detail?.flushed || 0);

      if (flushed > 0) {
        notify(
          `${flushed} opération(s) synchronisée(s) avec Supabase.`,
          'success'
        );
      }

      renderShell();
    });

    document.addEventListener('click', event => {
      const link = event.target?.closest?.('[data-um-route]');

      if (!link) return;

      if (link.closest('#um-shell-root')) return;

      event.preventDefault();

      const route = clean(
        link.getAttribute('data-um-route')
      );

      if (route) {
        navigate(route).catch(() => {});
      }
    });
  }

  // ============================================================
  // DIAGNOSTIC VISUEL
  // ============================================================

  function getDiagnosticData() {
    const um = getUM();
    const app = window.UMApp || null;
    const coreState = um?.state || {};
    const appState = app?.state || state;

    const user =
      typeof um?.user === 'function'
        ? um.user()
        : coreState.user;

    const organizations = getOrganizations();
    const activeOrganization = getActiveOrganization();

    const supabaseClient =
      coreState.supabase ||
      coreState.client ||
      null;

    return {
      user,
      organizations,
      activeOrganization,
      supabaseClient,
      coreState,
      appState
    };
  }

  function diagnosticStatus(value) {
    return value
      ? '<span style="color:#15803d;font-weight:700">OUI</span>'
      : '<span style="color:#b91c1c;font-weight:700">NON</span>';
  }

  function renderDiagnostic() {
    if (!document.body) return;

    const data = getDiagnosticData();

    if (!data.coreState || !getUM()) return;

    let panel = document.getElementById(
      'um-diagnostic-panel'
    );

    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'um-diagnostic-panel';

      Object.assign(panel.style, {
        position: 'fixed',
        left: '8px',
        right: '8px',
        bottom: '8px',
        zIndex: '999999',
        maxHeight: '55vh',
        overflowY: 'auto',
        background: '#ffffff',
        color: '#222222',
        border: '2px solid #356B35',
        borderRadius: '10px',
        padding: '12px',
        fontSize: '12px',
        lineHeight: '1.6',
        fontFamily: 'Arial,sans-serif',
        boxShadow: '0 3px 15px rgba(0,0,0,.25)',
        boxSizing: 'border-box'
      });

      document.body.appendChild(panel);
    }

    const core = data.coreState;
    const app = data.appState;
    const user = data.user;
    const org = data.activeOrganization;

    const organizationCount = data.organizations.length;

    const organizationName =
      org?.name ||
      org?.organization_name ||
      org?.id ||
      'Aucune';

    const organizationLoading =
      Boolean(core.organizationLoading);

    const organizationReady =
      Boolean(core.organizationReady);

    const loadingPromise =
      Boolean(core._organizationLoadPromise);

    const appError =
      app?.lastError || state.lastError || '';

    const sessionError =
      core.sessionError || '';

    const organizationError =
      core.organizationLoadError || '';

    const statusLine = (label, value) => `
      <div style="
        display:flex;
        justify-content:space-between;
        gap:8px;
        border-bottom:1px solid #eeeeee;
        padding:3px 0;
      ">
        <span>${label}</span>
        <span>${value}</span>
      </div>
    `;

    const coreVersion =
      core.version ||
      getUM()?.version ||
      getUM()?.CORE_VERSION ||
      window.CORE_VERSION ||
      'Non disponible';

    panel.innerHTML = `
      <div style="
        display:flex;
        align-items:center;
        justify-content:space-between;
        gap:8px;
        margin-bottom:7px;
      ">
        <strong style="
          color:#356B35;
          font-size:14px;
        ">DIAGNOSTIC U-MEAL PRO</strong>

        <button
          id="um-diagnostic-close"
          type="button"
          style="
            border:0;
            border-radius:5px;
            padding:6px 10px;
            background:#713C45;
            color:white;
            font-weight:700;
          "
        >Masquer</button>
      </div>

      <div style="
        background:#f0fdf4;
        padding:7px;
        border-radius:6px;
        margin-bottom:8px;
      ">
        <strong>Version application :</strong>
        ${escapeHtml(APP_VERSION)}
        <br>
        <strong>Version noyau :</strong>
        ${escapeHtml(coreVersion)}
      </div>

      <strong style="color:#356B35">1. AUTHENTIFICATION</strong>

      ${statusLine(
        'Client Supabase',
        diagnosticStatus(!!data.supabaseClient)
      )}

      ${statusLine(
        'Utilisateur connecté',
        diagnosticStatus(!!user)
      )}

      ${statusLine(
        'Session active',
        diagnosticStatus(!!core.session)
      )}

      ${statusLine(
        'Identifiant utilisateur',
        escapeHtml(user?.id || 'Aucun')
      )}

      ${statusLine(
        'Adresse e-mail',
        escapeHtml(user?.email || 'Non disponible')
      )}

      <hr style="border:0;border-top:1px solid #ddd;margin:9px 0">

      <strong style="color:#356B35">2. ORGANISATIONS</strong>

      ${statusLine(
        'Chargement en cours',
        diagnosticStatus(organizationLoading)
      )}

      ${statusLine(
        'Chargement terminé',
        diagnosticStatus(organizationReady)
      )}

      ${statusLine(
        'Promise de chargement',
        diagnosticStatus(loadingPromise)
      )}

      ${statusLine(
        'Nombre d’organisations',
        `<strong>${organizationCount}</strong>`
      )}

      ${statusLine(
        'Organisation active',
        `<strong>${escapeHtml(organizationName)}</strong>`
      )}

      ${statusLine(
        'Identifiant du chargement',
        escapeHtml(core._organizationLoadUserId || 'Aucun')
      )}

      <hr style="border:0;border-top:1px solid #ddd;margin:9px 0">

      <strong style="color:#356B35">3. INITIALISATION</strong>

      ${statusLine(
        'Core initialisé',
        diagnosticStatus(!!core.initialized)
      )}

      ${statusLine(
        'Application initialisée',
        diagnosticStatus(!!app?.initialized)
      )}

      ${statusLine(
        'Initialisation en cours',
        diagnosticStatus(!!app?.initializing)
      )}

      ${statusLine(
        'Montage en cours',
        diagnosticStatus(!!app?.mounting)
      )}

      ${statusLine(
        'Dernier état du montage',
        escapeHtml(app?.lastMountStatus || 'Non disponible')
      )}

      ${statusLine(
        'Route active',
        escapeHtml(app?.activeRoute || 'Aucune')
      )}

      ${statusLine(
        'Nombre de pages enregistrées',
        escapeHtml(Object.keys(getUM()?.pages || {}).length)
      )}

      <hr style="border:0;border-top:1px solid #ddd;margin:9px 0">

      <strong style="color:#b91c1c">4. ERREURS DÉTECTÉES</strong>

      <div style="
        background:#fef2f2;
        border:1px solid #fecaca;
        padding:7px;
        border-radius:6px;
        margin-top:5px;
        overflow-wrap:anywhere;
      ">
        <strong>Session :</strong><br>
        ${escapeHtml(sessionError || 'Aucune erreur')}

        <br><br>

        <strong>Organisations :</strong><br>
        ${escapeHtml(organizationError || 'Aucune erreur')}

        <br><br>

        <strong>Application :</strong><br>
        ${escapeHtml(appError || 'Aucune erreur')}
      </div>

      <div style="
        margin-top:9px;
        text-align:center;
        color:#6b7280;
        font-size:10px;
      ">
        Actualisation automatique toutes les 2 secondes.
      </div>
    `;

    const closeButton = panel.querySelector(
      '#um-diagnostic-close'
    );

    closeButton?.addEventListener('click', () => {
      panel.remove();

      if (window[DIAGNOSTIC_KEY]?.timer) {
        clearInterval(window[DIAGNOSTIC_KEY].timer);
      }

      window[DIAGNOSTIC_KEY] = {
        active: false,
        timer: null
      };
    });
  }

  function startDiagnostic() {
    if (window[DIAGNOSTIC_KEY]?.active) {
      renderDiagnostic();
      return;
    }

    renderDiagnostic();

    const timer = setInterval(() => {
      renderDiagnostic();
    }, 2000);

    window[DIAGNOSTIC_KEY] = {
      active: true,
      timer
    };
  }

  // ============================================================
  // INITIALISATION
  // ============================================================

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
    state.initialized = false;
    state.lastError = null;
    state.lastMountStatus = 'Initialisation en cours.';

    if (state.organizationRenderTimer) {
      clearTimeout(state.organizationRenderTimer);
      state.organizationRenderTimer = null;
    }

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
          'Le noyau U-MEAL PRO est introuvable. Vérifiez core.js.'
        );
      }

      const container = resolveContainer(
        opts.container || opts.containerId
      );

      if (!container) {
        throw new Error(
          `Conteneur "${state.containerId}" introuvable dans index.html.`
        );
      }

      // Le premier rendu est piloté uniquement par cette initialisation.
      if (typeof um.init === 'function') {
        await um.init(opts.supabaseClient || null);
      }

      if (!um.user()) {
        renderLogin(container);

        state.initialized = true;
        state.lastMountStatus = 'Écran de connexion affiché.';

        return {
          version: APP_VERSION,
          initialized: true,
          authenticated: false,
          screen: 'login'
        };
      }

      const hasOrganization =
        await ensureOrganizationContext();

      if (!hasOrganization) {
        renderOrganizationState(container);

        state.initialized = true;
        state.lastMountStatus =
          'Utilisateur connecté ; contexte organisationnel non disponible.';

        return {
          version: APP_VERSION,
          initialized: true,
          authenticated: true,
          organization: null,
          routes: getAvailableRoutes()
        };
      }

      const requestedRoute = resolveInitialRoute(opts);

      const rendered = await navigate(
        requestedRoute,
        container
      );

      if (!rendered) {
        throw new Error(
          state.lastError ||
          state.lastMountStatus ||
          'Impossible de charger la page initiale.'
        );
      }

      state.initialized = true;
      state.lastError = null;

      return {
        version: APP_VERSION,
        initialized: true,
        authenticated: true,
        organization: getActiveOrganization()?.id || null,
        activeRoute: state.activeRoute,
        routes: getAvailableRoutes()
      };

    } catch (error) {
      state.lastError =
        error?.message || 'Erreur d’initialisation.';

      state.lastMountStatus =
        `Initialisation échouée : ${state.lastError}`;

      const container = resolveContainer();

      clearShell();

      renderFallback(
        container,
        'Initialisation impossible',
        state.lastError
      );

      notify(state.lastError, 'error');

      console.error(
        '[U-MEAL PRO] Erreur d’initialisation :',
        error
      );

      return {
        version: APP_VERSION,
        initialized: false,
        error: state.lastError,
        routes: getAvailableRoutes()
      };

    } finally {
      state.initializing = false;
      renderDiagnostic();
    }
  }

  // ============================================================
  // ENREGISTREMENT
  // ============================================================

  function registerApp() {
    const um = getUM();

    if (!um) return false;

    um.app = {
      version: APP_VERSION,
      state,
      init,
      navigate,
      getAvailableRoutes,
      renderAuthenticatedApplication,
      applyThemeTokens
    };

    return true;
  }

  window.UMApp = {
    version: APP_VERSION,
    state,
    init,
    navigate,
    getAvailableRoutes,
    renderAuthenticatedApplication
  };

  registerApp();

  // ============================================================
  // DÉMARRAGE DU DIAGNOSTIC
  // ============================================================

  function initializeDiagnostic() {
    startDiagnostic();
    registerApp();
  }

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      initializeDiagnostic,
      { once: true }
    );
  } else {
    initializeDiagnostic();
  }

  console.info(
    `[U-MEAL PRO] App v${APP_VERSION} chargée.`
  );

})();

