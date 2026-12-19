


/* =====================================================
   U-MEAL PRO
   APPLICATION PRINCIPALE
   Version 5.6
   Compatible core.js 7.0
   Compatible ui.js 3.0
   Compatible pages.js 5.0
   Compatible importation.js 1.1+
   Compatible qualite.js 1.0+
   SUPABASE AUTH + NAVIGATION + RESPONSIVE
   RENDU SYNCHRONE ET ASYNCHRONE
   IDENTITE VISUELLE PWA
   EMBLEME MEAL AGRANDI
   ===================================================== */

(function () {
  'use strict';

  const UM = window.UM;
  const app = document.getElementById('app');

  if (!UM || !app) {
    document.body.textContent =
      'U-MEAL PRO : erreur de chargement des fichiers.';
    return;
  }

  const h = UM.h;

  let currentPage = 'accueil';
  let rendering = 0;
  let loginInProgress = false;
  let mobileMenuOpen = false;

  // ==================================================
  // 1. OUTILS GENERAUX
  // ==================================================

  function clearApp() {
    app.replaceChildren();
  }

  function userDisplayName(user) {
    if (!user) return 'Utilisateur';

    return (
      user.full_name ||
      user.name ||
      user.email ||
      'Utilisateur'
    );
  }

  function userRole(user) {
    if (!user) return 'Utilisateur';

    return (
      user.global_role ||
      user.platform_role ||
      user.role ||
      'Utilisateur'
    );
  }

  function showMessage(title, message) {
    clearApp();

    app.appendChild(
      h(
        'div',
        { className: 'card startup-message' },
        h('h2', null, title),
        h('p', null, message)
      )
    );
  }

  function showApplicationError(container, error) {
    const message =
      error && error.message
        ? error.message
        : 'Une erreur inconnue est survenue.';

    container.replaceChildren(
      h(
        'div',
        {
          className: 'card application-error',
          role: 'alert'
        },
        h('h3', null, 'Erreur de chargement'),
        h('p', null, message),
        h(
          'button',
          {
            type: 'button',
            className: 'btn secondary',
            onclick: () => renderApplication()
          },
          'Réessayer'
        )
      )
    );
  }

  function addEvent(element, eventName, callback) {
    element.addEventListener(eventName, callback);
    return element;
  }

  function makeButton(label, className, callback) {
    const button = h(
      'button',
      {
        type: 'button',
        className: className || 'btn secondary'
      },
      label
    );

    addEvent(button, 'click', callback);

    return button;
  }

  function isOnline() {
    return navigator.onLine;
  }

  function getOrganizations() {
    if (typeof UM.organizations !== 'function') {
      return [];
    }

    return UM.organizations() || [];
  }

  function getCurrentOrganization() {
    if (typeof UM.organization !== 'function') {
      return null;
    }

    return UM.organization();
  }

  function organizationName() {
    const organization = getCurrentOrganization();

    return organization
      ? organization.name || 'Organisation active'
      : 'Aucune organisation sélectionnée';
  }

  function isAuthenticated() {
    return (
      typeof UM.isAuthenticated === 'function'
        ? UM.isAuthenticated()
        : Boolean(UM.user())
    );
  }

  // ==================================================
  // 2. REGISTRE DES PAGES
  // ==================================================

  const pageLabels = {
    accueil: 'Accueil',
    organisations: 'Organisations',
    projets: 'Projets',
    beneficiaires: 'Bénéficiaires',
    activites: 'Activités',
    indicateurs: 'Indicateurs',
    parametres: 'Paramètres',
    sauvegardes: 'Sauvegardes',

    groupements: 'Groupements et partenaires',
    cadre_logique: 'Cadre logique',
    theorie_changement: 'Théorie du changement',
    planification: 'Planification opérationnelle',
    collecte: 'Collecte des données',

    importation: 'Importation universelle',
    qualite: 'Contrôle qualité des données',

    analyse: 'Analyse des données',
    evaluations: 'Évaluations',
    redevabilite: 'Redevabilité',
    apprentissage: 'Apprentissage',
    distributions: 'Distributions',
    formations: 'Formations',
    missions: 'Missions de terrain',
    finances: 'Finances et budgets',
    logistique: 'Logistique',
    risques: 'Gestion des risques',
    rapports: 'Rapports',
    tableaux_bord: 'Tableaux de bord',
    utilisateurs: 'Utilisateurs',

    cartographie: 'Cartographie',
    mediatheque: 'Médiathèque',
    publications: 'Publications',
    archivage: 'Archivage'
  };

  function getPageTitle(key, page) {
    if (
      page &&
      typeof page === 'object' &&
      page.title
    ) {
      return page.title;
    }

    return pageLabels[key] || key;
  }

  function getPageRenderer(page) {
    if (typeof page === 'function') {
      return page;
    }

    if (
      page &&
      typeof page === 'object' &&
      typeof page.render === 'function'
    ) {
      return page.render.bind(page);
    }

    return null;
  }

  function isPageAvailable(key) {
    return Boolean(
      UM.pages &&
      Object.prototype.hasOwnProperty.call(
        UM.pages,
        key
      ) &&
      getPageRenderer(UM.pages[key])
    );
  }

  // ==================================================
  // 3. CHAMPS DE CONNEXION
  // ==================================================

  function makeField(label, name, type) {
    const input = h(
      'input',
      {
        id: name,
        name: name,
        type: type || 'text',
        required: true,
        autocomplete:
          name === 'email'
            ? 'username'
            : 'current-password'
      }
    );

    return h(
      'div',
      { className: 'form-field' },
      h('label', { htmlFor: name }, label),
      input
    );
  }

  function showLoginError(form, error) {
    let errorBox = form.querySelector('.login-error');

    if (!errorBox) {
      errorBox = h(
        'div',
        {
          className: 'login-error card',
          role: 'alert',
          'aria-live': 'assertive'
        }
      );

      const button = form.querySelector(
        'button[type="submit"]'
      );

      if (button) {
        form.insertBefore(errorBox, button);
      } else {
        form.appendChild(errorBox);
      }
    }

    errorBox.textContent =
      error && error.message
        ? error.message
        : 'Impossible de se connecter. Vérifiez vos informations.';
  }

  // ==================================================
  // 4. ECRAN DE CONNEXION
  // ==================================================

  function renderLogin() {
    rendering++;
    mobileMenuOpen = false;
    loginInProgress = false;

    clearApp();

    // Icône officielle U-MEAL PRO agrandie.
    // Dimensions : 160 x 160 pixels.

    const loginIcon = h(
      'img',
      {
        className: 'login-brand-icon',
        src: './icon-192.png',
        alt: 'Icône officielle de U-MEAL PRO',
        width: 160,
        height: 160,
        loading: 'eager',
        decoding: 'async'
      }
    );

    // Dimensions explicites pour éviter
    // une réduction par les anciennes règles CSS.

    loginIcon.style.width = '160px';
    loginIcon.style.height = '160px';
    loginIcon.style.maxWidth = '100%';
    loginIcon.style.objectFit = 'contain';
    loginIcon.style.display = 'block';
    loginIcon.style.margin = '0 auto 16px';

    addEvent(loginIcon, 'error', function () {
      console.error(
        'U-MEAL PRO : icône de connexion introuvable.'
      );

      loginIcon.hidden = true;
    });

    const form = h(
      'form',
      {
        className: 'login-card',
        autocomplete: 'on'
      },

      loginIcon,

      h('h1', null, 'U-MEAL PRO'),
      h('h2', null, 'Connexion'),

      h(
        'p',
        null,
        'Connectez-vous à votre espace de travail.'
      ),

      makeField(
        'Adresse e-mail',
        'email',
        'email'
      ),

      makeField(
        'Mot de passe',
        'password',
        'password'
      ),

      h(
        'button',
        {
          type: 'submit',
          className: 'btn primary'
        },
        'Se connecter'
      ),

      h(
        'small',
        { className: 'login-footer' },
        'Plateforme universelle de suivi-évaluation, redevabilité et apprentissage.'
      )
    );

    addEvent(form, 'submit', async event => {
      event.preventDefault();

      if (loginInProgress) return;

      loginInProgress = true;

      const button = form.querySelector(
        'button[type="submit"]'
      );

      if (button) {
        button.disabled = true;
        button.textContent = 'Connexion en cours...';
      }

      try {
        const formData = new FormData(form);

        const email = String(
          formData.get('email') || ''
        ).trim();

        const password = String(
          formData.get('password') || ''
        );

        if (!email || !password) {
          throw new Error(
            'Veuillez renseigner votre adresse e-mail et votre mot de passe.'
          );
        }

        if (
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
          throw new Error(
            'Veuillez saisir une adresse e-mail valide.'
          );
        }

        await UM.login(email, password);

        if (!UM.user()) {
          throw new Error(
            'Connexion effectuée, mais le profil utilisateur est indisponible. Vérifiez votre profil Supabase.'
          );
        }

        loginInProgress = false;
        currentPage = 'accueil';

        await renderApplication();

      } catch (error) {
        console.error(
          'Erreur de connexion U-MEAL PRO :',
          error
        );

        showLoginError(form, error);

        loginInProgress = false;

        if (button) {
          button.disabled = false;
          button.textContent = 'Se connecter';
        }
      }
    });

    app.appendChild(
      h(
        'div',
        { className: 'login-container' },
        form
      )
    );
  }

  // ==================================================
  // 5. NAVIGATION
  // ==================================================

  function navigate(page) {
    if (!isPageAvailable(page)) {
      UM.toast(
        'Le module demandé est indisponible ou son fichier JavaScript n’est pas chargé.',
        'warning'
      );

      return Promise.resolve();
    }

    currentPage = page;
    mobileMenuOpen = false;

    return renderApplication();
  }

  UM.navigate = navigate;

  // ==================================================
  // 6. ACTUALISATION
  // ==================================================

  UM.refresh = function () {
    return renderApplication();
  };

  // ==================================================
  // 7. ICÔNES DU MENU
  // ==================================================

  const pageIcons = {
    accueil: '⌂',
    organisations: '▣',
    projets: '▰',
    beneficiaires: '♙',
    activites: '▦',
    indicateurs: '▥',
    parametres: '⚙',
    sauvegardes: '▤',

    groupements: '♧',
    cadre_logique: '▧',
    theorie_changement: '◎',
    planification: '▦',
    collecte: '☷',

    importation: '⇧',
    qualite: '✓',

    analyse: '▥',
    evaluations: '✓',
    redevabilite: '◉',
    apprentissage: '▱',
    distributions: '▣',
    formations: '▤',
    missions: '⌖',
    finances: '◈',
    logistique: '▣',
    risques: '⚠',
    rapports: '▤',
    tableaux_bord: '▥',
    utilisateurs: '♙',

    cartographie: '⌖',
    mediatheque: '▧',
    publications: '▤',
    archivage: '▣'
  };

  // ==================================================
  // 8. MENU LATERAL
  // ==================================================

  function renderSidebar() {
    const menu = h(
      'nav',
      {
        className: 'nav-menu',
        'aria-label': 'Navigation principale'
      }
    );

    Object.entries(UM.pages || {}).forEach(
      ([key, page]) => {
        const isActive = key === currentPage;
        const title = getPageTitle(key, page);

        const button = h(
          'button',
          {
            type: 'button',
            className: isActive
              ? 'active'
              : '',
            'aria-current': isActive
              ? 'page'
              : null,
            title: title
          }
        );

        const icon = h(
          'span',
          {
            className: 'nav-icon',
            'aria-hidden': 'true'
          },
          pageIcons[key] || '○'
        );

        const label = h(
          'span',
          { className: 'nav-label' },
          title
        );

        button.append(icon, label);

        addEvent(button, 'click', () => {
          navigate(key);
        });

        menu.appendChild(button);
      }
    );

    return menu;
  }

  // ==================================================
  // 9. SELECTEUR D'ORGANISATION
  // ==================================================

  function renderOrganizationSelector() {
    const organizations = getOrganizations();
    const activeOrganization =
      getCurrentOrganization();

    if (!organizations.length) {
      return h(
        'div',
        { className: 'organization-indicator' },
        h(
          'small',
          null,
          'Aucune organisation disponible'
        )
      );
    }

    if (organizations.length === 1) {
      return h(
        'div',
        { className: 'organization-indicator' },
        h(
          'small',
          null,
          'Organisation'
        ),
        h(
          'strong',
          null,
          organizationName()
        )
      );
    }

    const selector = h(
      'select',
      {
        className: 'organization-select',
        'aria-label': 'Sélectionner une organisation'
      }
    );

    organizations.forEach(organization => {
      const option = h(
        'option',
        {
          value: organization.id,
          selected:
            Boolean(
              activeOrganization &&
              activeOrganization.id === organization.id
            )
        },
        organization.name || organization.code
      );

      selector.appendChild(option);
    });

    addEvent(selector, 'change', async () => {
      const organizationId = selector.value;

      if (
        !organizationId ||
        typeof UM.switchOrg !== 'function'
      ) {
        UM.toast(
          'Le changement d’organisation n’est pas disponible.',
          'warning'
        );

        return;
      }

      selector.disabled = true;

      try {
        await UM.switchOrg(organizationId);

        currentPage = 'accueil';

        UM.toast(
          'Organisation sélectionnée.',
          'success'
        );

        await renderApplication();

      } catch (error) {
        console.error(
          'Erreur de changement d’organisation :',
          error
        );

        UM.toast(
          error.message ||
          'Impossible de changer d’organisation.',
          'error'
        );

        await renderApplication();

      } finally {
        selector.disabled = false;
      }
    });

    return h(
      'div',
      { className: 'organization-indicator' },
      h(
        'small',
        null,
        'Organisation active'
      ),
      selector
    );
  }

  // ==================================================
  // 10. ETAT DE CONNEXION
  // ==================================================

  function renderConnectionStatus() {
    const online = isOnline();

    return h(
      'div',
      {
        className:
          'connection-status ' +
          (online ? 'online' : 'offline'),
        role: 'status'
      },
      h(
        'span',
        {
          className: 'connection-dot',
          'aria-hidden': 'true'
        }
      ),
      h(
        'span',
        null,
        online
          ? 'Connecté'
          : 'Hors connexion'
      )
    );
  }

  // ==================================================
  // 11. BARRE SUPERIEURE
  // ==================================================

  function renderTopbar(user) {
    const menuButton = makeButton(
      '☰',
      'btn secondary mobile-menu-button',
      toggleMobileMenu
    );

    menuButton.setAttribute(
      'aria-label',
      'Ouvrir ou fermer le menu'
    );

    menuButton.setAttribute(
      'aria-expanded',
      String(mobileMenuOpen)
    );

    const identity = h(
      'div',
      { className: 'user-identity' },
      h(
        'strong',
        null,
        userDisplayName(user)
      ),
      h(
        'small',
        null,
        userRole(user)
      )
    );

    const connection = renderConnectionStatus();

    const logoutButton = makeButton(
      'Déconnexion',
      'btn secondary logout-button',
      logout
    );

    return h(
      'header',
      { className: 'topbar' },
      menuButton,
      renderOrganizationSelector(),
      connection,
      identity,
      logoutButton
    );
  }

  // ==================================================
  // 12. MENU MOBILE
  // ==================================================

  function toggleMobileMenu() {
    mobileMenuOpen = !mobileMenuOpen;

    const sidebar =
      app.querySelector('.sidebar');

    const button =
      app.querySelector('.mobile-menu-button');

    if (sidebar) {
      sidebar.classList.toggle(
        'mobile-open',
        mobileMenuOpen
      );
    }

    if (button) {
      button.setAttribute(
        'aria-expanded',
        String(mobileMenuOpen)
      );
    }
  }

  function closeMobileMenu() {
    mobileMenuOpen = false;

    const sidebar =
      app.querySelector('.sidebar');

    const button =
      app.querySelector('.mobile-menu-button');

    if (sidebar) {
      sidebar.classList.remove('mobile-open');
    }

    if (button) {
      button.setAttribute(
        'aria-expanded',
        'false'
      );
    }
  }

  // ==================================================
  // 13. DECONNEXION
  // ==================================================

  async function logout() {
    const confirmed = window.confirm(
      'Voulez-vous vraiment vous déconnecter de U-MEAL PRO ?'
    );

    if (!confirmed) return;

    try {
      await UM.logout();

      currentPage = 'accueil';
      mobileMenuOpen = false;

      renderLogin();

    } catch (error) {
      console.error(
        'Erreur de déconnexion :',
        error
      );

      UM.toast(
        'Erreur pendant la déconnexion : ' +
        (
          error.message ||
          'Erreur inconnue.'
        ),
        'error'
      );
    }
  }

  // ==================================================
  // 14. APPLICATION PRINCIPALE
  // ==================================================

  async function renderApplication() {
    const renderId = ++rendering;

    const user = UM.user();

    if (!user) {
      renderLogin();
      return;
    }

    clearApp();

    const layout = h(
      'div',
      { className: 'app-layout' }
    );

    // ----------------------------------------------
    // IDENTITE VISUELLE PRINCIPALE U-MEAL PRO
    // EMBLEME MEAL AGRANDI : 80 X 80 PIXELS
    // ----------------------------------------------

    const brandImage = h(
      'img',
      {
        className: 'brand-symbol-image',
        src: './icon-512.png',
        alt: 'Emblème Suivi-Évaluation, Redevabilité et Apprentissage de U-MEAL PRO',
        width: 80,
        height: 80,
        loading: 'eager',
        decoding: 'async'
      }
    );

    // Dimensions explicites pour garantir
    // un affichage agrandi de l'emblème.

    brandImage.style.width = '80px';
    brandImage.style.height = '80px';
    brandImage.style.minWidth = '80px';
    brandImage.style.minHeight = '80px';
    brandImage.style.maxWidth = '80px';
    brandImage.style.objectFit = 'contain';
    brandImage.style.flexShrink = '0';

    const brandSymbol = h(
      'div',
      { className: 'brand-symbol' },
      brandImage
    );

    const brandText = h(
      'div',
      { className: 'brand-text' },
      h('h2', null, 'U-MEAL PRO'),
      h(
        'small',
        null,
        'Système MEAL universel'
      )
    );

    const brand = h(
      'div',
      { className: 'brand' },
      brandSymbol,
      brandText
    );

    const sidebar = h(
      'aside',
      { className: 'sidebar' },

      brand,

      renderSidebar(),

      h(
        'div',
        { className: 'sidebar-footer' },
        h(
          'small',
          null,
          'U-MEAL PRO'
        ),
        h(
          'small',
          null,
          'Version 5.6'
        )
      )
    );

    const main = h(
      'div',
      { className: 'main-area' }
    );

    const topbar = renderTopbar(user);

    const content = h(
      'main',
      {
        className: 'content',
        id: 'page-content',
        'aria-live': 'polite'
      }
    );

    main.append(
      topbar,
      content
    );

    layout.append(
      sidebar,
      main
    );

    app.appendChild(layout);

    // ----------------------------------------------
    // VERIFICATION DU CHARGEMENT DE L'EMBLEME
    // ----------------------------------------------

    brandImage.addEventListener(
      'error',
      function () {
        console.error(
          'U-MEAL PRO : emblème introuvable : ./icon-512.png'
        );

        brandSymbol.classList.add(
          'brand-symbol-fallback'
        );

        brandSymbol.textContent = 'UM';
      },
      { once: true }
    );

    if (!isPageAvailable(currentPage)) {
      currentPage = 'accueil';
    }

    const page = UM.pages[currentPage];

    const pageTitle = getPageTitle(
      currentPage,
      page
    );

    const renderPage = getPageRenderer(page);

    if (!renderPage) {
      content.appendChild(
        h(
          'div',
          { className: 'card' },
          'Ce module est en cours de préparation ou son moteur n’est pas chargé.'
        )
      );

      return;
    }

    content.appendChild(
      h(
        'div',
        {
          className: 'card page-loading',
          role: 'status'
        },
        h(
          'p',
          null,
          'Chargement du module ' +
          pageTitle +
          '...'
        )
      )
    );

    try {
      const result = await renderPage(content);

      if (renderId !== rendering) {
        return;
      }

      if (
        result &&
        result !== content &&
        typeof result.nodeType === 'number'
      ) {
        content.replaceChildren(result);
      }

      closeMobileMenu();

    } catch (error) {
      if (renderId !== rendering) {
        return;
      }

      console.error(
        'Erreur de chargement du module ' +
        currentPage + ' :',
        error
      );

      showApplicationError(
        content,
        error
      );
    }
  }

  // ==================================================
  // 15. EVENEMENTS DE CONNEXION
  // ==================================================

  function registerConnectionEvents() {
    window.addEventListener(
      'online',
      () => {
        if (isAuthenticated()) {
          renderApplication();
        }
      }
    );

    window.addEventListener(
      'offline',
      () => {
        if (isAuthenticated()) {
          renderApplication();
        }
      }
    );
  }

  // ==================================================
  // 16. RACCOURCIS CLAVIER
  // ==================================================

  function registerKeyboardEvents() {
    document.addEventListener(
      'keydown',
      event => {
        if (event.key === 'Escape') {
          closeMobileMenu();
        }
      }
    );
  }

  // ==================================================
  // 17. DEMARRAGE
  // ==================================================

  async function start() {
    try {
      showMessage(
        'U-MEAL PRO',
        'Initialisation de la plateforme...'
      );

      await UM.init();

      if (UM.user()) {
        await renderApplication();
      } else {
        renderLogin();
      }

    } catch (error) {
      console.error(
        'Erreur de démarrage U-MEAL PRO :',
        error
      );

      showMessage(
        'Erreur de démarrage',
        error && error.message
          ? error.message
          : 'Impossible de démarrer U-MEAL PRO.'
      );
    }
  }

  // ==================================================
  // 18. SERVICE WORKER / PWA
  // ==================================================

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      return;
    }

    window.addEventListener(
      'load',
      function () {
        navigator.serviceWorker
          .register('./sw.js')
          .then(registration => {
            console.log(
              'U-MEAL PRO : Service Worker enregistré.',
              registration.scope
            );
          })
          .catch(error => {
            console.error(
              'Erreur Service Worker :',
              error
            );
          });
      }
    );
  }

  // ==================================================
  // 19. INITIALISATION
  // ==================================================

  registerConnectionEvents();
  registerKeyboardEvents();
  registerServiceWorker();

  // ==================================================
  // 20. LANCEMENT
  // ==================================================

  start();

  console.log(
    'U-MEAL PRO : application principale version 5.6 chargée.'
  );

})();
