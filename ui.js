
/* ============================================================================
 * U-MEAL PRO V1
 * SHELL UI, NAVIGATION, SELECTEUR D'ORGANISATION & INDICATEURS
 * Fichier : ui.js
 * VERSION : 2.1.0
 * Compatible : core.js v7.3.2 / app.js v3.1.0 / sauvegarde.js v2.1.0
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const UI_VERSION = '2.1.0';

  const ROUTE_LABELS = {
    responsabilites: 'Espace personnel & missions',
    dashboard: 'Tableau de bord',
    inbox: 'Boîte de réception',
    missions: 'Missions',
    workflow: 'Workflow',
    admin: 'Administration'
  };

  function getUM() {
    return window.UM || null;
  }

  function clean(value) {
    return String(value ?? '').trim();
  }

  function escapeHtml(value) {
    const um = getUM();
    if (um && typeof um.escapeHtml === 'function') {
      return um.escapeHtml(value);
    }
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isOnline() {
    const um = getUM();
    if (um && um.state && typeof um.state.online === 'boolean') {
      return um.state.online;
    }
    return typeof navigator === 'undefined' || navigator.onLine !== false;
  }

  function getSyncBadge() {
    if (!isOnline()) {
      return { text: 'Hors connexion', cls: 'err' };
    }
    const um = getUM();
    const saveMod = um?.modules?.sauvegarde;
    if (saveMod && typeof saveMod.getSyncStatus === 'function') {
      try {
        const st = saveMod.getSyncStatus();
        if (st.state === 'syncing') return { text: 'Synchronisation…', cls: 'warn' };
        if (st.state === 'sync_failed') return { text: `Échec (${st.failed})`, cls: 'err' };
        if (st.state === 'pending') return { text: `En attente (${st.pending})`, cls: 'warn' };
      } catch (_) {}
    }
    return { text: 'Synchronisé', cls: 'ok' };
  }

  function renderStyles() {
    return `
      <style>
        .um-shell{--g:#356B35;--b:#79502F;--r:#713C45;font-family:inherit;color:#1f2937}
        .um-topbar{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:10px 14px;background:#fff;border:1px solid #e5e7eb;border-top:4px solid var(--g);border-radius:8px;margin-bottom:12px}
        .um-brand{display:flex;align-items:center;gap:10px}
        .um-brand strong{font-size:15px;color:var(--g)}
        .um-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
        .um-org-select{padding:6px 10px;border:1px solid #d1d5db;border-radius:6px;font-size:12.5px;background:#fff}
        .um-badge{font-size:12px;padding:4px 9px;border-radius:999px;border:1px solid #d1d5db;background:#f3f4f6}
        .um-badge.ok{background:#f0fdf4;color:#166534;border-color:#bbf7d0}
        .um-badge.warn{background:#fffbeb;color:#92400e;border-color:#fde68a}
        .um-badge.err{background:#fef2f2;color:#991b1b;border-color:#fecaca}
        .um-btn{background:var(--g);color:#fff;border:none;padding:6px 11px;border-radius:6px;cursor:pointer;font-size:12px}
        .um-btn.sec{background:var(--b)}
        .um-nav{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px}
        .um-nav-btn{border:1px solid #d1d5db;background:#fff;padding:6px 11px;border-radius:6px;cursor:pointer;font-size:12.5px}
        .um-nav-btn.is-active{background:var(--g);color:#fff;border-color:var(--g);font-weight:600}
      </style>
    `;
  }

  function renderShell(shellContainer, activeRoute) {
    if (!shellContainer) return;
    const um = getUM();
    const orgs = Array.isArray(um?.state?.organizations) ? um.state.organizations : [];
    const activeOrg = typeof um?.organization === 'function' ? um.organization() : null;
    const user = typeof um?.user === 'function' ? um.user() : null;
    const pages = um?.pages && typeof um.pages === 'object' ? Object.keys(um.pages) : ['responsabilites'];
    const badge = getSyncBadge();

    shellContainer.innerHTML = `
      ${renderStyles()}
      <div class="um-shell">
        <div class="um-topbar">
          <div class="um-brand">
            <strong>U-MEAL PRO V1</strong>
            <span style="font-size:12px;color:#6b7280;">${escapeHtml(user?.name || user?.email || 'Session active')}</span>
          </div>
          <div class="um-controls">
            <select class="um-org-select" data-um-org-select aria-label="Organisation active">
              <option value="">Organisation…</option>
              ${orgs.map((o) => `
                <option value="${escapeHtml(o.id)}" ${activeOrg?.id === o.id ? 'selected' : ''}>
                  ${escapeHtml(o.name || o.id)}
                </option>
              `).join('')}
            </select>
            <span class="um-badge ${escapeHtml(badge.cls)}">${escapeHtml(badge.text)}</span>
            <button type="button" class="um-btn sec" data-um-sync-now>Synchroniser</button>
          </div>
        </div>
        <nav class="um-nav" aria-label="Navigation principale">
          ${pages.map((route) => {
            const label = ROUTE_LABELS[route] || um?.pages?.[route]?.title || route;
            const isActive = route === activeRoute;
            return `<button type="button" class="um-nav-btn ${isActive ? 'is-active' : ''}" data-um-route="${escapeHtml(route)}">${escapeHtml(label)}</button>`;
          }).join('')}
        </nav>
      </div>
    `;

    if (shellContainer.dataset.umUiBound === '1') return;
    shellContainer.dataset.umUiBound = '1';

    shellContainer.addEventListener('change', (event) => {
      const sel = event.target?.closest?.('[data-um-org-select]');
      if (!sel) return;
      const orgId = clean(sel.value);
      const found = orgs.find((o) => o.id === orgId) || null;
      if (found && um && typeof um.setOrganization === 'function') {
        um.setOrganization(found);
      }
    });

    shellContainer.addEventListener('click', (event) => {
      const syncBtn = event.target?.closest?.('[data-um-sync-now]');
      if (!syncBtn) return;
      const saveMod = um?.modules?.sauvegarde;
      if (saveMod && typeof saveMod.flushQueue === 'function') {
        saveMod.flushQueue().catch(() => {});
      }
      window.dispatchEvent(new CustomEvent('um:organizationChanged', {
        detail: { organizationId: activeOrg?.id || null, organization: activeOrg || null }
      }));
    });
  }

  if (typeof window !== 'undefined' && !window.__umUiBound) {
    window.__umUiBound = true;
    const refreshBadges = () => {
      const shell = document.getElementById('um-shell-root');
      if (!shell) return;
      const currentRoute = window.UM?.app?.state?.activeRoute || 'responsabilites';
      renderShell(shell, currentRoute);
    };
    window.addEventListener('um:organizationChanged', refreshBadges);
    window.addEventListener('um:connectivityChanged', refreshBadges);
    window.addEventListener('um:syncFlushed', refreshBadges);
  }

  const um = getUM();
  if (um) {
    um.modules = um.modules || {};
    um.modules.ui = {
      version: UI_VERSION,
      renderShell,
      getSyncBadge
    };
  }

  window.UMUI = {
    version: UI_VERSION,
    renderShell,
    getSyncBadge
  };
})();
