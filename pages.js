/* ============================================================================
 * U-MEAL PRO V1
 * REGISTRE DES PAGES & ADAPTATEUR D'ESPACE PERSONNEL
 * Fichier : pages.js
 * VERSION : 2.1.0
 * Compatible : core.js v7.3.2 / app.js v3.1.0 / ui.js v2.1.0 / responsabilites.js v1.9.6
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const PAGES_VERSION = '2.1.0';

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

  function renderShellIfPresent(activeRoute) {
    const um = getUM();
    if (typeof document === 'undefined') return;
    const shell = document.getElementById('um-shell-root');
    const uiMod = um?.modules?.ui || window.UMUI;
    if (shell && uiMod && typeof uiMod.renderShell === 'function') {
      uiMod.renderShell(shell, activeRoute);
    }
  }

  function registerPage(name, pageDef) {
    const key = clean(name);
    if (!key || !pageDef || typeof pageDef.render !== 'function') {
      throw new Error('Définition de page invalide.');
    }
    const um = getUM();
    if (!um) return null;
    um.pages = um.pages || {};
    um.pages[key] = Object.assign({}, um.pages[key] || {}, pageDef, {
      render: async (container) => {
        renderShellIfPresent(key);
        return await pageDef.render(container);
      }
    });
    return um.pages[key];
  }

  function getPage(name) {
    const um = getUM();
    return um?.pages?.[clean(name)] || null;
  }

  function listPages() {
    const um = getUM();
    return Object.keys(um?.pages || {});
  }

  function ensureDefaultResponsabilitesPage() {
    const um = getUM();
    if (!um) return;
    um.pages = um.pages || {};

    const existing = um.pages.responsabilites;
    if (existing && typeof existing.render === 'function' && !existing.__umWrapped) {
      const origRender = existing.render.bind(existing);
      um.pages.responsabilites = Object.assign({}, existing, {
        __umWrapped: true,
        render: async (container) => {
          renderShellIfPresent('responsabilites');
          return await origRender(container);
        }
      });
      return;
    }

    if (!existing) {
      um.pages.responsabilites = {
        title: 'Responsabilités et missions',
        version: PAGES_VERSION,
        __umWrapped: true,
        render: async (container) => {
          renderShellIfPresent('responsabilites');
          if (!container) return;
          const org = typeof um.organization === 'function' ? um.organization() : null;
          container.innerHTML = `
            <div style="border:1px solid #e5e7eb;border-left:4px solid #356B35;border-radius:8px;padding:16px;background:#fff;font-family:inherit;">
              <h3 style="margin:0 0 6px;color:#356B35;">Espace personnel U-MEAL PRO</h3>
              <p style="margin:0;color:#4b5563;font-size:13px;">
                Module <code>responsabilites.js</code> en attente de chargement.
                ${org ? `Organisation active : <strong>${escapeHtml(org.name || org.id)}</strong>.` : 'Aucune organisation active.'}
              </p>
            </div>
          `;
        }
      };
    }
  }

  ensureDefaultResponsabilitesPage();

  const um = getUM();
  if (um) {
    um.modules = um.modules || {};
    um.modules.pages = {
      version: PAGES_VERSION,
      registerPage,
      getPage,
      listPages,
      renderShellIfPresent
    };
  }

  window.UMPages = {
    version: PAGES_VERSION,
    registerPage,
    getPage,
    listPages,
    renderShellIfPresent
  };
})();
