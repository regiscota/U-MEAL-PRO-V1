/* ============================================================================
 * U-MEAL PRO V1
 * REGISTRE DES PAGES & ADAPTATEUR D'ESPACE PERSONNEL
 * Fichier : pages.js
 * VERSION : 2.2.0
 * Compatible : core.js v7.3.5 / app.js v3.2.0 / ui.js v2.1.0 / responsabilites.js v1.9.6
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const PAGES_VERSION = '2.2.0';
  const WRAPPED_FLAG = '__umPagesWrapped';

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

    if (
      shell &&
      uiMod &&
      typeof uiMod.renderShell === 'function'
    ) {
      try {
        uiMod.renderShell(shell, activeRoute);
      } catch (error) {
        console.error(
          '[U-MEAL PRO] Erreur de rendu de la structure :',
          error
        );
      }
    }
  }

  // ============================================================
  // NORMALISATION DES DÉFINITIONS DE PAGE
  // ============================================================

  function normalizePageDefinition(name, pageDef) {
    const key = clean(name);

    if (!key || !pageDef) {
      throw new Error('Définition de page invalide.');
    }

    // Une page peut être déclarée directement comme fonction.
    if (typeof pageDef === 'function') {
      return {
        title: key,
        render: pageDef
      };
    }

    if (
      typeof pageDef !== 'object' ||
      typeof pageDef.render !== 'function'
    ) {
      throw new Error(
        `La page "${key}" doit être une fonction ou posséder une méthode render().`
      );
    }

    return Object.assign({}, pageDef);
  }

  // ============================================================
  // ADAPTATEUR DE RENDU
  // ============================================================

  function wrapPage(name, pageDef) {
    const key = clean(name);
    const definition = normalizePageDefinition(key, pageDef);

    if (definition[WRAPPED_FLAG]) {
      return definition;
    }

    const originalRender = definition.render;

    const wrappedRender = async function (container, ...args) {
      renderShellIfPresent(key);

      return await originalRender.call(
        definition,
        container,
        ...args
      );
    };

    Object.defineProperty(wrappedRender, WRAPPED_FLAG, {
      value: true,
      configurable: false,
      enumerable: false
    });

    definition.render = wrappedRender;

    Object.defineProperty(definition, WRAPPED_FLAG, {
      value: true,
      configurable: true,
      enumerable: false
    });

    return definition;
  }

  // ============================================================
  // ENREGISTREMENT
  // ============================================================

  function registerPage(name, pageDef) {
    const key = clean(name);

    if (!key) {
      throw new Error('Nom de page manquant.');
    }

    const um = getUM();

    if (!um) {
      throw new Error('Le noyau U-MEAL PRO est indisponible.');
    }

    um.pages = um.pages || {};

    const definition = normalizePageDefinition(key, pageDef);
    const existing = um.pages[key];

    const merged = Object.assign(
      {},
      existing && typeof existing === 'object' ? existing : {},
      definition
    );

    const registered = wrapPage(key, merged);

    um.pages[key] = registered;

    return registered;
  }

  // ============================================================
  // RÉCUPÉRATION
  // ============================================================

  function getPage(name) {
    const um = getUM();
    const key = clean(name);

    if (!key || !um?.pages) return null;

    const page = um.pages[key];

    if (typeof page === 'function') {
      return normalizePageDefinition(key, page);
    }

    if (page && typeof page.render === 'function') {
      return page;
    }

    return null;
  }

  // ============================================================
  // LISTE DES PAGES VALIDES
  // ============================================================

  function listPages() {
    const um = getUM();

    if (!um?.pages) return [];

    return Object.keys(um.pages).filter(name => {
      const page = um.pages[name];

      return (
        typeof page === 'function' ||
        Boolean(page && typeof page.render === 'function')
      );
    });
  }

  // ============================================================
  // ADAPTATION DES PAGES EXISTANTES
  // ============================================================

  function adaptExistingPages() {
    const um = getUM();

    if (!um) return;

    um.pages = um.pages || {};

    Object.keys(um.pages).forEach(name => {
      const current = um.pages[name];

      try {
        if (
          typeof current === 'function' ||
          (current && typeof current.render === 'function')
        ) {
          um.pages[name] = wrapPage(name, current);
        }
      } catch (error) {
        console.error(
          `[U-MEAL PRO] Page "${name}" non adaptée :`,
          error
        );
      }
    });
  }

  // ============================================================
  // PAGE PAR DÉFAUT : RESPONSABILITÉS
  // ============================================================

  function ensureDefaultResponsabilitesPage() {
    const um = getUM();

    if (!um) return;

    um.pages = um.pages || {};

    const existing = um.pages.responsabilites;

    // Ne jamais écraser le véritable module déjà chargé.
    if (existing) {
      try {
        um.pages.responsabilites = wrapPage(
          'responsabilites',
          existing
        );
      } catch (error) {
        console.error(
          '[U-MEAL PRO] Définition de la page responsabilités invalide :',
          error
        );
      }

      return;
    }

    registerPage('responsabilites', {
      title: 'Responsabilités et missions',
      version: PAGES_VERSION,

      render: async function (container) {
        if (!container) return;

        const org =
          typeof um.organization === 'function'
            ? um.organization()
            : null;

        container.innerHTML = `
          <div style="
            border:1px solid #e5e7eb;
            border-left:4px solid #356B35;
            border-radius:8px;
            padding:16px;
            background:#fff;
            font-family:inherit;
          ">
            <h3 style="margin:0 0 6px;color:#356B35;">
              Espace personnel U-MEAL PRO
            </h3>

            <p style="margin:0;color:#4b5563;font-size:13px;">
              Module <code>responsabilites.js</code> en attente de chargement.
              ${
                org
                  ? `Organisation active : <strong>${escapeHtml(org.name || org.id)}</strong>.`
                  : 'Aucune organisation active.'
              }
            </p>
          </div>
        `;
      }
    });
  }

  // ============================================================
  // INITIALISATION DU REGISTRE
  // ============================================================

  adaptExistingPages();
  ensureDefaultResponsabilitesPage();

  const um = getUM();

  const pagesModule = {
    version: PAGES_VERSION,
    registerPage,
    getPage,
    listPages,
    renderShellIfPresent,
    adaptExistingPages
  };

  if (um) {
    um.modules = um.modules || {};
    um.modules.pages = pagesModule;
  }

  window.UMPages = pagesModule;

  console.info(
    `[U-MEAL PRO] Registre des pages v${PAGES_VERSION} chargé.`
  );

})();
