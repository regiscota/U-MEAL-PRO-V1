

/* ============================================================================
 * U-MEAL PRO V1
 * SHELL UI, NAVIGATION, SELECTEUR D'ORGANISATION & INDICATEURS
 * Fichier : ui.js
 * VERSION : 2.2.1
 * Compatible : core.js v7.3.6+ / app.js v3.4.0
 * ============================================================================ */

(function () {
  'use strict';

  const UI_VERSION = '2.2.1';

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

  function isOnline() {
    const um = getUM();

    if (typeof um?.state?.online === 'boolean') {
      return um.state.online;
    }

    return typeof navigator === 'undefined' ||
      navigator.onLine !== false;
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

      if (indexA === -1 && indexB === -1) return 0;
      if (indexA === -1) return 1;
      if (indexB === -1) return -1;

      return indexA - indexB;
    });
  }

  function getPageTitle(route) {
    const page = getUM()?.pages?.[route];

    return (
      ROUTE_LABELS[route] ||
      page?.title ||
      route
    );
  }

  // ============================================================
  // SYNCHRONISATION
  // ============================================================

  function getSyncBadge() {
    if (!isOnline()) {
      return { text: 'Hors connexion', cls: 'err' };
    }

    const saveMod = getUM()?.modules?.sauvegarde;

    if (typeof saveMod?.getSyncStatus === 'function') {
      try {
        const status = saveMod.getSyncStatus() || {};

        if (status.state === 'syncing') {
          return { text: 'Synchronisation…', cls: 'warn' };
        }

        if (status.state === 'sync_failed') {
          return {
            text: `Échec (${Number(status.failed) || 0})`,
            cls: 'err'
          };
        }

        if (Number(status.failed) > 0) {
          return {
            text: `Échec (${Number(status.failed)})`,
            cls: 'err'
          };
        }

        if (Number(status.pending) > 0) {
          return {
            text: `En attente (${Number(status.pending)})`,
            cls: 'warn'
          };
        }
      } catch (error) {
        console.warn(
          '[U-MEAL PRO] Erreur de lecture du statut de synchronisation :',
          error
        );
      }
    }

    return { text: 'Synchronisé', cls: 'ok' };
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
        }

        .um-topbar{
          display:flex;
          flex-wrap:wrap;
          justify-content:space-between;
          align-items:center;
          gap:10px;
          padding:10px 14px;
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
        }

        .um-brand strong{
          font-size:15px;
          color:var(--g);
        }

        .um-controls{
          display:flex;
          flex-wrap:wrap;
          align-items:center;
          gap:8px;
        }

        .um-org-select{
          max-width:300px;
          min-width:180px;
          padding:7px 10px;
          border:1px solid #d1d5db;
          border-radius:6px;
          font-size:12.5px;
          background:#fff;
          color:#1f2937;
        }

        .um-badge{
          font-size:12px;
          padding:4px 9px;
          border-radius:999px;
          border:1px solid #d1d5db;
          background:#f3f4f6;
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
          padding:7px 11px;
          border-radius:6px;
          cursor:pointer;
          font-size:12px;
        }

        .um-btn.sec{
          background:var(--b);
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
        }

        .um-nav-btn{
          border:1px solid #d1d5db;
          background:#fff;
          color:#1f2937;
          padding:7px 11px;
          border-radius:6px;
          cursor:pointer;
          font-size:12.5px;
        }

        .um-nav-btn:hover{
          border-color:var(--g);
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

        @media(max-width:650px){
          .um-topbar{
            align-items:flex-start;
          }

          .um-controls{
            width:100%;
          }

          .um-org-select{
            flex:1;
            min-width:0;
            max-width:100%;
          }

          .um-nav{
            gap:5px;
          }
        }
      </style>
    `;
  }

  // ============================================================
  // NAVIGATION
  // ============================================================

  function navigateTo(route) {
    const key = clean(route);

    if (!key) return false;

    const um = getUM();
    const page = um?.pages?.[key];

    if (
      !page ||
      !(
        typeof page === 'function' ||
        typeof page.render === 'function'
      )
    ) {
      um?.toast?.('Cette page est indisponible.', 'warn');
      return false;
    }

    const app = window.UMApp || um?.app;

    if (typeof app?.navigate === 'function') {
      app.navigate(key);
      return true;
    }

    um?.toast?.('Gestionnaire de navigation indisponible.', 'error');
    return false;
  }

  // ============================================================
  // CHANGEMENT D'ORGANISATION
  // ============================================================

  async function handleOrganizationChange(select) {
    const um = getUM();

    if (typeof um?.setOrganization !== 'function') {
      um?.toast?.('Fonction de changement d’organisation indisponible.', 'error');
      return;
    }

    const orgId = clean(select?.value);

    if (!orgId) return;

    const found = getOrganizations().find(
      org => String(org.id) === orgId
    );

    if (!found) {
      um.toast?.('Organisation inaccessible ou supprimée.', 'error');
      refreshShell();
      return;
    }

    if (getActiveOrganization()?.id === found.id) {
      return;
    }

    if (select) select.disabled = true;

    try {
      await Promise.resolve(um.setOrganization(found));

      const active = getActiveOrganization();

      if (active?.id !== found.id) {
        throw new Error(
          'Le noyau n’a pas confirmé le changement d’organisation.'
        );
      }

      um.toast?.(
        `Organisation active : ${found.name || found.id}`,
        'success'
      );

      const app = window.UMApp || um.app;

      if (typeof app?.navigate === 'function') {
        await app.navigate(
          app.state?.activeRoute || 'accueil'
        );
      }

    } catch (error) {
      console.error(
        '[U-MEAL PRO] Changement d’organisation :',
        error
      );

      um.toast?.(
        error?.message || 'Impossible de changer d’organisation.',
        'error'
      );

    } finally {
      refreshShell();
    }
  }

  // ============================================================
  // SYNCHRONISATION MANUELLE
  // ============================================================

  async function handleSync(button) {
    const um = getUM();
    const saveMod = um?.modules?.sauvegarde;

    if (!isOnline()) {
      um?.toast?.(
        'La synchronisation nécessite une connexion Internet.',
        'warn'
      );
      return;
    }

    if (typeof saveMod?.flushQueue !== 'function') {
      um?.toast?.(
        'Le module de synchronisation est indisponible.',
        'error'
      );
      return;
    }

    if (button?.dataset.syncRunning === '1') return;

    if (button) {
      button.dataset.syncRunning = '1';
      button.disabled = true;
      button.textContent = 'Synchronisation…';
    }

    try {
      await Promise.resolve(saveMod.flushQueue());

      um?.toast?.(
        'Demande de synchronisation terminée.',
        'success'
      );

    } catch (error) {
      console.error('[U-MEAL PRO] Synchronisation :', error);

      um?.toast?.(
        error?.message || 'Échec de la synchronisation.',
        'error'
      );

    } finally {
      if (button) {
        button.dataset.syncRunning = '0';
        button.disabled = false;
        button.textContent = 'Synchroniser';
      }

      refreshShell();
    }
  }

  // ============================================================
  // ÉVÉNEMENTS DU SHELL
  // ============================================================

  function bindShellEvents(shellContainer) {
    if (shellContainer.dataset.umUiBound === '1') return;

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
        navigateTo(routeButton.dataset.umRoute);
      }
    });
  }

  // ============================================================
  // RENDU DU SHELL
  // ============================================================

  function renderShell(shellContainer, activeRoute) {
    if (!shellContainer) return;

    const um = getUM();
    const orgs = getOrganizations();
    const activeOrg = getActiveOrganization();

    const currentUser =
      typeof um?.user === 'function' ? um.user() : null;

    const pages = getAvailablePages();
    const badge = getSyncBadge();

    const route = clean(activeRoute) || 'accueil';

    shellContainer.innerHTML = `
      ${renderStyles()}

      <div class="um-shell">

        <div class="um-topbar">

          <div class="um-brand">
            <strong>U-MEAL PRO V1</strong>

            <span style="font-size:12px;color:#6b7280;">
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
              ${orgs.length ? '' : 'disabled'}
            >
              <option value="">Sélectionner une organisation</option>

              ${orgs.map(org => `
                <option
                  value="${escapeHtml(org.id)}"
                  ${activeOrg?.id === org.id ? 'selected' : ''}
                >
                  ${escapeHtml(org.name || org.id)}
                </option>
              `).join('')}
            </select>

            <span
              class="um-badge ${escapeHtml(badge.cls)}"
              data-um-sync-badge
            >
              ${escapeHtml(badge.text)}
            </span>

            <button
              type="button"
              class="um-btn sec"
              data-um-sync-now
            >
              Synchroniser
            </button>

          </div>
        </div>

        <nav class="um-nav" aria-label="Navigation principale">

          ${pages.map(pageRoute => `
            <button
              type="button"
              class="um-nav-btn ${pageRoute === route ? 'is-active' : ''}"
              data-um-route="${escapeHtml(pageRoute)}"
              ${pageRoute === route ? 'aria-current="page"' : ''}
            >
              ${escapeHtml(getPageTitle(pageRoute))}
            </button>
          `).join('')}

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

    if (shell) shell.innerHTML = '';
  }

  // ============================================================
  // ÉVÉNEMENTS GLOBAUX
  // ============================================================

  if (
    typeof window !== 'undefined' &&
    !window.__umUiBound221
  ) {
    window.__umUiBound221 = true;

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
    getOrganizations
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

 
