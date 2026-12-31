/* ============================================================================
 * U-MEAL PRO V1
 * SHELL UI, NAVIGATION, SELECTEUR D'ORGANISATION & INDICATEURS
 * Fichier : ui.js
 * VERSION : 2.2.4
 * Compatible : core.js v7.3.8+ / app.js v3.4.2+
 *
 * CORRECTIONS V2.2.4 :
 * - Sécurisation contre les confirmations multiples de déconnexion
 * - Verrouillage immédiat du bouton avant confirmation
 * - Gestion des erreurs de confirmation
 * - Aucun rafraîchissement du shell après déconnexion réussie
 * - Conservation de toutes les fonctions de la version 2.2.3
 * ============================================================================ */

(function () {
  'use strict';

  const UI_VERSION = '2.2.4';

  const ROUTE_LABELS = {
    accueil: 'Accueil',
    responsabilites: 'Espace personnel & missions',
    dashboard: 'Tableau de bord',
    projets: 'Projets',
    cartographie: 'Cartographie',
    importation: 'Importation',
    qualite: 'Qualité',
    controle_qualite: 'Contrôle qualité',
    administration: 'Administration',
    utilisateurs: 'Utilisateurs',
    parametres: 'Paramètres',
    mediatheque: 'Médiathèque',
    publications: 'Publications',
    validation_kobo: 'Validation des soumissions Kobo'
  };

  const NAV_ORDER = [
    'accueil',
    'projets',
    'dashboard',
    'cartographie',
    'importation',
    'qualite',
    'controle_qualite',
    'administration',
    'utilisateurs',
    'parametres',
    'mediatheque',
    'publications',
    'validation_kobo',
    'responsabilites'
  ];

  let organizationChangeRunning = false;
  let syncRunning = false;
  let logoutRunning = false;

  function getUM() {
    return window.UM || null;
  }

  function clean(value) {
    return String(value ?? '').trim();
  }

  function sameId(a, b) {
    return clean(a) !== '' && clean(a) === clean(b);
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

  function isOnline() {
    const um = getUM();

    if (typeof um?.state?.online === 'boolean') {
      return um.state.online;
    }

    return typeof navigator === 'undefined' ||
      navigator.onLine !== false;
  }

  function notify(message, type) {
    const um = getUM();

    if (typeof um?.toast === 'function') {
      um.toast(message, type || 'info');
    } else {
      console.info('[U-MEAL PRO]', message);
    }
  }

  // ============================================================
  // ORGANISATIONS
  // ============================================================

  function getOrganizations() {
    const um = getUM();

    if (typeof um?.organizations === 'function') {
      try {
        const result = um.organizations();

        if (Array.isArray(result)) return result;
      } catch (error) {
        console.warn('[U-MEAL PRO] Lecture des organisations :', error);
      }
    }

    return Array.isArray(um?.state?.organizations)
      ? um.state.organizations
      : [];
  }

  function getActiveOrganization() {
    const um = getUM();

    if (typeof um?.organization === 'function') {
      try {
        return um.organization() || null;
      } catch (error) {
        console.warn('[U-MEAL PRO] Organisation active :', error);
      }
    }

    return um?.state?.organization || null;
  }

  // ============================================================
  // UTILISATEUR
  // ============================================================

  function getCurrentUser() {
    const um = getUM();

    if (typeof um?.user === 'function') {
      try {
        return um.user() || null;
      } catch (error) {
        console.warn('[U-MEAL PRO] Lecture utilisateur :', error);
      }
    }

    return um?.state?.user || null;
  }

  // ============================================================
  // PAGES
  // ============================================================

  function getAvailablePages() {
    const um = getUM();
    const registry = um?.pages || {};

    const names = Object.keys(registry).filter(name => {
      const page = registry[name];

      return (
        typeof page === 'function' ||
        typeof page?.render === 'function'
      );
    });

    return names.sort((a, b) => {
      const indexA = NAV_ORDER.indexOf(a);
      const indexB = NAV_ORDER.indexOf(b);

      if (indexA === -1 && indexB === -1) {
        return a.localeCompare(b, 'fr');
      }

      if (indexA === -1) return 1;
      if (indexB === -1) return -1;

      return indexA - indexB;
    });
  }

  function getPageTitle(route) {
    const page = getUM()?.pages?.[route];

    return ROUTE_LABELS[route] || page?.title || route;
  }

  function isPageAvailable(route) {
    const page = getUM()?.pages?.[route];

    return (
      typeof page === 'function' ||
      typeof page?.render === 'function'
    );
  }

  // ============================================================
  // SYNCHRONISATION
  // ============================================================

  function getSyncBadge() {
    if (!isOnline()) {
      return {
        text: 'Hors connexion',
        cls: 'err'
      };
    }

    const saveMod = getUM()?.modules?.sauvegarde;

    if (typeof saveMod?.getSyncStatus === 'function') {
      try {
        const status = saveMod.getSyncStatus() || {};

        const pending = Math.max(
          0,
          Number(status.pending) || 0
        );

        const failed = Math.max(
          0,
          Number(status.failed) || 0
        );

        if (status.state === 'syncing') {
          return {
            text: 'Synchronisation…',
            cls: 'warn'
          };
        }

        if (
          status.state === 'sync_failed' ||
          failed > 0
        ) {
          return {
            text: `Échec (${failed})`,
            cls: 'err'
          };
        }

        if (pending > 0) {
          return {
            text: `En attente (${pending})`,
            cls: 'warn'
          };
        }

      } catch (error) {
        console.warn(
          '[U-MEAL PRO] Lecture du statut de synchronisation :',
          error
        );
      }
    }

    return {
      text: 'Synchronisé',
      cls: 'ok'
    };
  }

  // ============================================================
  // STYLES
  // ============================================================

  function renderStyles() {
    return `
      <style>
        .um-shell{
          --g:#356B35;
          --b:#79502F;
          --r:#713C45;
          font-family:inherit;
          color:#1f2937;
          width:100%;
          min-width:0;
        }

        .um-shell *,
        .um-shell *::before,
        .um-shell *::after{
          box-sizing:border-box;
        }

        .um-topbar{
          display:flex;
          flex-wrap:wrap;
          justify-content:space-between;
          align-items:center;
          gap:12px;
          padding:12px 14px;
          background:#fff;
          border:1px solid #e5e7eb;
          border-top:4px solid var(--g);
          border-radius:8px;
          margin-bottom:12px;
        }

        .um-brand{
          display:flex;
          align-items:center;
          flex-wrap:wrap;
          gap:10px;
          min-width:0;
        }

        .um-brand strong{
          font-size:15px;
          color:var(--g);
          white-space:nowrap;
        }

        .um-user-label{
          font-size:12px;
          color:#6b7280;
          overflow-wrap:anywhere;
        }

        .um-controls{
          display:flex;
          flex-wrap:wrap;
          align-items:center;
          gap:8px;
          min-width:0;
        }

        .um-org-select{
          max-width:300px;
          min-width:180px;
          padding:8px 10px;
          border:1px solid #d1d5db;
          border-radius:6px;
          font-size:12.5px;
          background:#fff;
          color:#1f2937;
        }

        .um-badge{
          display:inline-flex;
          align-items:center;
          justify-content:center;
          font-size:12px;
          padding:5px 10px;
          border-radius:999px;
          border:1px solid #d1d5db;
          background:#f3f4f6;
          white-space:nowrap;
        }

        .um-badge.ok{
          background:#f0fdf4;
          color:#166534;
          border-color:#bbf7d0;
        }

        .um-badge.warn{
          background:#fffbeb;
          color:#92400e;
          border-color:#fde68a;
        }

        .um-badge.err{
          background:#fef2f2;
          color:#991b1b;
          border-color:#fecaca;
        }

        .um-btn{
          background:var(--g);
          color:#fff;
          border:none;
          padding:8px 12px;
          border-radius:6px;
          cursor:pointer;
          font-size:12px;
          font-weight:600;
          transition:opacity .15s ease;
        }

        .um-btn.sec{
          background:var(--b);
        }

        .um-btn.logout{
          background:var(--r);
        }

        .um-btn:hover:not(:disabled){
          opacity:.9;
        }

        .um-btn:disabled{
          opacity:.6;
          cursor:not-allowed;
        }

        .um-nav{
          display:flex;
          flex-wrap:wrap;
          gap:6px;
          margin-bottom:14px;
          min-width:0;
        }

        .um-nav-btn{
          border:1px solid #d1d5db;
          background:#fff;
          color:#1f2937;
          padding:8px 11px;
          border-radius:6px;
          cursor:pointer;
          font-size:12.5px;
          transition:
            background .15s ease,
            color .15s ease,
            border-color .15s ease;
        }

        .um-nav-btn:hover{
          border-color:var(--g);
          color:var(--g);
        }

        .um-nav-btn.is-active{
          background:var(--g);
          color:#fff;
          border-color:var(--g);
          font-weight:600;
        }

        .um-nav-btn:focus-visible,
        .um-btn:focus-visible,
        .um-org-select:focus-visible{
          outline:2px solid var(--g);
          outline-offset:2px;
        }

        .um-empty-nav{
          width:100%;
          padding:10px 12px;
          background:#f9fafb;
          border:1px solid #e5e7eb;
          border-radius:6px;
          color:#6b7280;
          font-size:12px;
        }

        @media(max-width:650px){
          .um-topbar{
            align-items:flex-start;
            flex-direction:column;
          }

          .um-brand,
          .um-controls{
            width:100%;
          }

          .um-controls{
            display:grid;
            grid-template-columns:minmax(0,1fr) auto;
          }

          .um-org-select{
            grid-column:1 / -1;
            width:100%;
            min-width:0;
            max-width:100%;
          }

          .um-badge{
            justify-self:start;
          }

          .um-btn{
            justify-self:end;
          }

          .um-nav{
            flex-wrap:nowrap;
            overflow-x:auto;
            overflow-y:hidden;
            padding:2px 1px 8px;
            scrollbar-width:thin;
            -webkit-overflow-scrolling:touch;
          }

          .um-nav-btn{
            flex:0 0 auto;
            white-space:nowrap;
          }
        }
      </style>
    `;
  }

  // ============================================================
  // NAVIGATION
  // ============================================================

  async function navigateTo(route) {
    const key = clean(route);

    if (!key) return false;

    const um = getUM();

    if (!isPageAvailable(key)) {
      notify('Cette page est indisponible.', 'warn');
      return false;
    }

    const app = window.UMApp || um?.app;

    if (typeof app?.navigate !== 'function') {
      notify('Gestionnaire de navigation indisponible.', 'error');
      return false;
    }

    try {
      await Promise.resolve(app.navigate(key));
      refreshShell();
      return true;

    } catch (error) {
      console.error('[U-MEAL PRO] Navigation :', error);

      notify(
        error?.message || 'Impossible d’ouvrir cette page.',
        'error'
      );

      return false;
    }
  }

  // ============================================================
  // CHANGEMENT D'ORGANISATION
  // ============================================================

  async function handleOrganizationChange(select) {
    const um = getUM();

    if (organizationChangeRunning) {
      refreshShell();
      return;
    }

    if (typeof um?.setOrganization !== 'function') {
      notify(
        'Fonction de changement d’organisation indisponible.',
        'error'
      );
      refreshShell();
      return;
    }

    const orgId = clean(select?.value);

    if (!orgId) {
      refreshShell();
      return;
    }

    const found = getOrganizations().find(
      org => sameId(org.id, orgId)
    );

    if (!found) {
      notify(
        'Organisation inaccessible ou supprimée.',
        'error'
      );
      refreshShell();
      return;
    }

    const current = getActiveOrganization();

    if (sameId(current?.id, found.id)) {
      return;
    }

    organizationChangeRunning = true;

    if (select) {
      select.disabled = true;
    }

    try {
      const result = await Promise.resolve(
        um.setOrganization(found)
      );

      if (result === false) {
        throw new Error(
          'Le noyau a refusé le changement d’organisation.'
        );
      }

      const active = getActiveOrganization();

      if (!sameId(active?.id, found.id)) {
        throw new Error(
          'Le noyau n’a pas confirmé le changement d’organisation.'
        );
      }

      notify(
        `Organisation active : ${found.name || found.id}`,
        'success'
      );

      const app = window.UMApp || um.app;

      const currentRoute =
        app?.state?.activeRoute || 'accueil';

      if (isPageAvailable(currentRoute)) {
        if (typeof app?.navigate === 'function') {
          await Promise.resolve(app.navigate(currentRoute));
        }
      } else if (typeof app?.navigate === 'function') {
        await Promise.resolve(app.navigate('accueil'));
      }

    } catch (error) {
      console.error(
        '[U-MEAL PRO] Changement d’organisation :',
        error
      );

      notify(
        error?.message || 'Impossible de changer d’organisation.',
        'error'
      );

    } finally {
      organizationChangeRunning = false;
      refreshShell();
    }
  }

  // ============================================================
  // SYNCHRONISATION MANUELLE
  // ============================================================

  async function handleSync(button) {
    const um = getUM();
    const saveMod = um?.modules?.sauvegarde;

    if (syncRunning) return;

    if (!isOnline()) {
      notify(
        'La synchronisation nécessite une connexion Internet.',
        'warn'
      );
      return;
    }

    if (typeof saveMod?.flushQueue !== 'function') {
      notify(
        'Le module de synchronisation est indisponible.',
        'error'
      );
      return;
    }

    syncRunning = true;

    if (button) {
      button.disabled = true;
      button.textContent = 'Synchronisation…';
      button.setAttribute('aria-busy', 'true');
    }

    try {
      const result = await Promise.resolve(
        saveMod.flushQueue()
      );

      if (result === false) {
        throw new Error(
          'La synchronisation n’a pas abouti.'
        );
      }

      const badge = getSyncBadge();

      if (badge.cls === 'err') {
        notify(
          'Synchronisation terminée avec des erreurs. Consultez le statut.',
          'warn'
        );
      } else if (badge.cls === 'warn') {
        notify(
          'Synchronisation exécutée. Des éléments restent en attente.',
          'warn'
        );
      } else {
        notify(
          'Synchronisation terminée.',
          'success'
        );
      }

    } catch (error) {
      console.error('[U-MEAL PRO] Synchronisation :', error);

      notify(
        error?.message || 'Échec de la synchronisation.',
        'error'
      );

    } finally {
      syncRunning = false;

      if (button) {
        button.disabled = false;
        button.textContent = 'Synchroniser';
        button.removeAttribute('aria-busy');
      }

      refreshShell();
    }
  }

  // ============================================================
  // DÉCONNEXION SÉCURISÉE
  // ============================================================

  async function handleLogout(button) {
    const um = getUM();

    /*
     * Le verrou est activé immédiatement.
     * Cela empêche plusieurs confirmations
     * en cas de double clic.
     */
    if (logoutRunning) return;

    if (typeof um?.logout !== 'function') {
      notify(
        'La fonction de déconnexion UM.logout() est indisponible.',
        'error'
      );
      return;
    }

    logoutRunning = true;

    if (button) {
      button.disabled = true;
      button.textContent = 'Vérification…';
      button.setAttribute('aria-busy', 'true');
    }

    let logoutSucceeded = false;

    try {
      const confirmed = typeof um.confirm === 'function'
        ? await Promise.resolve(
            um.confirm('Voulez-vous vraiment vous déconnecter ?')
          )
        : window.confirm(
            'Voulez-vous vraiment vous déconnecter ?'
          );

      if (!confirmed) {
        return;
      }

      if (button) {
        button.textContent = 'Déconnexion…';
      }

      await Promise.resolve(um.logout());

      logoutSucceeded = true;

      /*
       * Le noyau émet normalement um:authChanged
       * avec SIGNED_OUT.
       *
       * Le shell est effacé immédiatement.
       * Aucun nouveau rendu du shell authentifié
       * ne doit être déclenché dans le finally.
       */
      clearShell();

    } catch (error) {
      console.error('[U-MEAL PRO] Déconnexion :', error);

      notify(
        error?.message || 'La déconnexion a échoué.',
        'error'
      );

    } finally {
      logoutRunning = false;

      if (!logoutSucceeded) {
        refreshShell();
      }
    }
  }

  // ============================================================
  // ÉVÉNEMENTS DU SHELL
  // ============================================================

  function bindShellEvents(shellContainer) {
    if (!shellContainer || shellContainer.dataset.umUiBound === '1') {
      return;
    }

    shellContainer.dataset.umUiBound = '1';

    shellContainer.addEventListener('change', event => {
      const select = event.target?.closest?.(
        '[data-um-org-select]'
      );

      if (select) {
        handleOrganizationChange(select);
      }
    });

    shellContainer.addEventListener('click', event => {
      const logoutButton = event.target?.closest?.(
        '[data-um-logout]'
      );

      if (logoutButton) {
        event.preventDefault();
        handleLogout(logoutButton);
        return;
      }

      const syncButton = event.target?.closest?.(
        '[data-um-sync-now]'
      );

      if (syncButton) {
        event.preventDefault();
        handleSync(syncButton);
        return;
      }

      const routeButton = event.target?.closest?.(
        '[data-um-route]'
      );

      if (routeButton) {
        event.preventDefault();

        if (!routeButton.disabled) {
          navigateTo(routeButton.dataset.umRoute);
        }
      }
    });
  }

  // ============================================================
  // RENDU DU SHELL
  // ============================================================

  function renderShell(shellContainer, activeRoute) {
    if (!shellContainer) return;

    const um = getUM();

    if (!um) {
      shellContainer.innerHTML = `
        <div class="um-shell">
          <p>Initialisation de U-MEAL PRO en cours…</p>
        </div>
      `;
      return;
    }

    const currentUser = getCurrentUser();

    /*
     * Ne jamais afficher le shell authentifié
     * lorsque la session utilisateur est absente.
     */
    if (!currentUser) {
      clearShell();
      return;
    }

    const orgs = getOrganizations();
    const activeOrg = getActiveOrganization();
    const pages = getAvailablePages();
    const badge = getSyncBadge();

    const route = clean(activeRoute) || 'accueil';

    const syncDisabled =
      !isOnline() ||
      syncRunning ||
      typeof um.modules?.sauvegarde?.flushQueue !== 'function';

    shellContainer.innerHTML = `
      ${renderStyles()}

      <div class="um-shell">

        <div class="um-topbar">

          <div class="um-brand">

            <strong>U-MEAL PRO V1</strong>

            <span class="um-user-label">
              ${escapeHtml(
                currentUser?.name ||
                currentUser?.full_name ||
                currentUser?.email ||
                'Session active'
              )}
            </span>

          </div>

          <div class="um-controls">

            <select
              class="um-org-select"
              data-um-org-select
              aria-label="Organisation active"
              ${!orgs.length || organizationChangeRunning ? 'disabled' : ''}
            >

              <option value="">
                Sélectionner une organisation
              </option>

              ${orgs.map(org => `
                <option
                  value="${escapeHtml(org.id)}"
                  ${sameId(activeOrg?.id, org.id) ? 'selected' : ''}
                >
                  ${escapeHtml(org.name || org.id)}
                </option>
              `).join('')}

            </select>

            <span
              class="um-badge ${escapeHtml(badge.cls)}"
              data-um-sync-badge
              role="status"
              aria-live="polite"
            >
              ${escapeHtml(badge.text)}
            </span>

            <button
              type="button"
              class="um-btn sec"
              data-um-sync-now
              ${syncDisabled ? 'disabled' : ''}
            >
              ${syncRunning ? 'Synchronisation…' : 'Synchroniser'}
            </button>

            <button
              type="button"
              class="um-btn logout"
              data-um-logout
              ${logoutRunning ? 'disabled' : ''}
              aria-label="Se déconnecter de U-MEAL PRO"
            >
              ${logoutRunning ? 'Déconnexion…' : 'Se déconnecter'}
            </button>

          </div>

        </div>

        <nav
          class="um-nav"
          aria-label="Navigation principale"
        >

          ${
            pages.length
              ? pages.map(pageRoute => `
                  <button
                    type="button"
                    class="um-nav-btn ${pageRoute === route ? 'is-active' : ''}"
                    data-um-route="${escapeHtml(pageRoute)}"
                    ${pageRoute === route ? 'aria-current="page"' : ''}
                  >
                    ${escapeHtml(getPageTitle(pageRoute))}
                  </button>
                `).join('')
              : `
                <div class="um-empty-nav">
                  Aucun module disponible.
                </div>
              `
          }

        </nav>

      </div>
    `;

    bindShellEvents(shellContainer);
  }

  // ============================================================
  // ACTUALISATION
  // ============================================================

  function refreshShell() {
    if (typeof document === 'undefined') return;

    const shell = document.getElementById('um-shell-root');

    if (!shell) return;

    const app = window.UMApp || getUM()?.app;

    const currentRoute =
      app?.state?.activeRoute ||
      'accueil';

    renderShell(shell, currentRoute);
  }

  function clearShell() {
    if (typeof document === 'undefined') return;

    const shell = document.getElementById('um-shell-root');

    if (shell) {
      shell.innerHTML = '';
      delete shell.dataset.umUiBound;
    }
  }

  // ============================================================
  // ÉVÉNEMENTS GLOBAUX
  // ============================================================

  if (
    typeof window !== 'undefined' &&
    !window.__umUiBound224
  ) {
    window.__umUiBound224 = true;

    [
      'um:organizationChanged',
      'um:connectivityChanged',
      'um:syncFlushed',
      'um:syncStarted',
      'um:syncFailed',
      'um:organizationsLoaded',
      'um:authChanged'
    ].forEach(eventName => {
      window.addEventListener(eventName, refreshShell);
    });
  }

  // ============================================================
  // ENREGISTREMENT
  // ============================================================

  const um = getUM();

  const uiModule = {
    version: UI_VERSION,
    renderShell,
    refreshShell,
    clearShell,
    getSyncBadge,
    navigateTo,
    getAvailablePages,
    getOrganizations,
    getActiveOrganization,
    handleLogout
  };

  if (um) {
    um.modules = um.modules || {};
    um.modules.ui = uiModule;
  }

  window.UMUI = uiModule;

  console.info(
    `[U-MEAL PRO] Interface UI v${UI_VERSION} chargée.`
  );

})();


