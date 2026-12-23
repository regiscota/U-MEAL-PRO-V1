/* =====================================================
   U-MEAL PRO
   APPLICATION PRINCIPALE
   Version 6.2

   Compatible core.js 7.0+
   Compatible ui.js 3.0+
   Compatible pages.js 5.0+
   Compatible importation.js 1.2+
   Compatible qualite.js 1.0+
   Compatible controle-qualite.js 1.2+
   Compatible administration.js 1.0+
   Compatible mediatheque.js 1.0+
   Compatible publications.js 1.0+
   Compatible synchro.js 1.0+
   Compatible validation.kobo.js 1.0+
   Compatible responsabilites.js 1.0+

   SUPABASE AUTH
   NAVIGATION UNIVERSELLE
   MENU ORGANISE PAR CATEGORIES
   ADMINISTRATION ACTIVEE
   MEDIATHEQUE ACTIVEE
   PUBLICATIONS ACTIVEE
   SYNCHRONISATION KOBO ACTIVEE
   CONTROLE QUALITE DES FICHIERS IMPORTES
   CONSULTATION QUALITE KOBO EN LECTURE SEULE
   VALIDATION DES SOUMISSIONS KOBO
   RESPONSABILITES ET AFFECTATIONS
   ESPACE PERSONNEL DES UTILISATEURS
   MODULES EN DEVELOPPEMENT IDENTIFIES
   RESPONSIVE ORDINATEUR + MOBILE
   RENDU SYNCHRONE ET ASYNCHRONE
   IDENTITE VISUELLE PWA
   EMBLEME MEAL CONSERVE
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
  // 2. REGISTRE UNIVERSEL DES MODULES
  // ==================================================

  const navigationGroups = [

    {
      title: 'ESPACE DE TRAVAIL',
      description: 'Vue générale et administration',
      icon: '▣',
      modules: [
        {
          key: 'accueil',
          title: 'Accueil',
          icon: '⌂',
          status: 'ready'
        },
        {
          key: 'organisations',
          title: 'Organisations',
          icon: '▣',
          status: 'ready'
        },
        {
          key: 'projets',
          title: 'Projets',
          icon: '▰',
          status: 'ready'
        },
        {
          key: 'utilisateurs',
          title: 'Administration',
          icon: '⚙',
          status: 'ready'
        },
        {
          key: 'parametres',
          title: 'Paramètres',
          icon: '⚙',
          status: 'ready'
        },
        {
          key: 'sauvegardes',
          title: 'Sauvegardes',
          icon: '▤',
          status: 'ready'
        }
      ]
    },

    // ==================================================
    // NOUVEAU GROUPE : RESPONSABILITES ET AFFECTATIONS
    // ==================================================

    {
      title: 'RESPONSABILITÉS ET AFFECTATIONS',
      description: 'Gestion des responsabilités, des équipes et des espaces personnels',
      icon: '👥',
      modules: [
        {
          key: 'responsabilites',
          title: 'Responsabilités et espace personnel',
          icon: '👤',
          status: 'ready'
        }
      ]
    },

    {
      title: 'PROGRAMMATION ET PLANIFICATION',
      description: 'Conception et organisation des interventions',
      icon: '▧',
      modules: [
        {
          key: 'groupements',
          title: 'Groupements et partenaires',
          icon: '♧',
          status: 'development'
        },
        {
          key: 'cadre_logique',
          title: 'Cadre logique',
          icon: '▧',
          status: 'development'
        },
        {
          key: 'theorie_changement',
          title: 'Théorie du changement',
          icon: '◎',
          status: 'development'
        },
        {
          key: 'planification',
          title: 'Planification opérationnelle',
          icon: '▦',
          status: 'development'
        }
      ]
    },

    {
      title: 'GESTION DES INTERVENTIONS',
      description: 'Bénéficiaires, activités et opérations',
      icon: '▦',
      modules: [
        {
          key: 'beneficiaires',
          title: 'Bénéficiaires',
          icon: '♙',
          status: 'ready'
        },
        {
          key: 'activites',
          title: 'Activités',
          icon: '▦',
          status: 'ready'
        },
        {
          key: 'collecte',
          title: 'Collecte des données',
          icon: '☷',
          status: 'development'
        },
        {
          key: 'distributions',
          title: 'Distributions',
          icon: '▣',
          status: 'development'
        },
        {
          key: 'formations',
          title: 'Formations',
          icon: '▤',
          status: 'development'
        },
        {
          key: 'missions',
          title: 'Missions de terrain',
          icon: '⌖',
          status: 'development'
        }
      ]
    },

    {
      title: 'SUIVI, ÉVALUATION ET QUALITÉ',
      description: 'Mesure des résultats, qualité et performance',
      icon: '▥',
      modules: [
        {
          key: 'indicateurs',
          title: 'Indicateurs',
          icon: '▥',
          status: 'ready'
        },
        {
          key: 'importation',
          title: 'Importation universelle des données',
          icon: '⇧',
          status: 'ready'
        },
        {
          key: 'synchro',
          title: 'Synchronisation KoboToolbox',
          icon: '↻',
          status: 'ready'
        },
        {
          key: 'controle_qualite',
          title: 'Contrôle qualité des fichiers importés',
          icon: '✓',
          status: 'ready'
        },
        {
          key: 'qualite',
          title: 'Consultation qualité des soumissions Kobo',
          icon: '☷',
          status: 'ready'
        },
        {
          key: 'validation_kobo',
          title: 'Validation des soumissions Kobo',
          icon: '✓',
          status: 'ready'
        },
        {
          key: 'analyse',
          title: 'Analyse des données',
          icon: '▥',
          status: 'development'
        },
        {
          key: 'evaluations',
          title: 'Évaluations',
          icon: '✓',
          status: 'development'
        },
        {
          key: 'tableaux_bord',
          title: 'Tableaux de bord',
          icon: '▥',
          status: 'development'
        }
      ]
    },

    {
      title: 'REDEVABILITÉ ET APPRENTISSAGE',
      description: 'Participation, retours et amélioration continue',
      icon: '◉',
      modules: [
        {
          key: 'redevabilite',
          title: 'Redevabilité',
          icon: '◉',
          status: 'development'
        },
        {
          key: 'apprentissage',
          title: 'Apprentissage',
          icon: '▱',
          status: 'development'
        },
        {
          key: 'risques',
          title: 'Gestion des risques',
          icon: '⚠',
          status: 'development'
        }
      ]
    },

    {
      title: 'RESSOURCES ET GESTION',
      description: 'Gestion financière et logistique',
      icon: '◈',
      modules: [
        {
          key: 'finances',
          title: 'Finances et budgets',
          icon: '◈',
          status: 'development'
        },
        {
          key: 'logistique',
          title: 'Logistique',
          icon: '▣',
          status: 'development'
        }
      ]
    },

    {
      title: 'CARTOGRAPHIE ET CONNAISSANCES',
      description: 'Données géographiques et documentation',
      icon: '⌖',
      modules: [
        {
          key: 'cartographie',
          title: 'Cartographie',
          icon: '⌖',
          status: 'ready'
        },
        {
          key: 'mediatheque',
          title: 'Médiathèque',
          icon: '▧',
          status: 'ready'
        },
        {
          key: 'publications',
          title: 'Publications',
          icon: '▤',
          status: 'ready'
        },
        {
          key: 'archivage',
          title: 'Archivage',
          icon: '▣',
          status: 'development'
        },
        {
          key: 'rapports',
          title: 'Rapports',
          icon: '▤',
          status: 'development'
        }
      ]
    }

  ];

  // ==================================================
  // 3. INDEX DES MODULES
  // ==================================================

  const moduleRegistry = {};

  navigationGroups.forEach(group => {
    group.modules.forEach(module => {
      moduleRegistry[module.key] = {
        ...module,
        group: group.title
      };
    });
  });

  const allModuleKeys = Object.keys(moduleRegistry);

  function getModule(key) {
    return moduleRegistry[key] || null;
  }

  function getPageTitle(key, page) {
    const registeredModule = getModule(key);

    if (registeredModule) {
      return registeredModule.title;
    }

    if (
      page &&
      typeof page === 'object' &&
      page.title
    ) {
      return page.title;
    }

    return key;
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

  function isDevelopmentModule(key) {
    const module = getModule(key);

    return Boolean(
      module &&
      module.status === 'development'
    );
  }

  // ==================================================
  // 4. STATISTIQUES DE NAVIGATION
  // ==================================================

  function getNavigationStats() {
    let available = 0;
    let development = 0;

    allModuleKeys.forEach(key => {
      const module = getModule(key);

      if (module.status === 'development') {
        development++;
      } else {
        available++;
      }
    });

    return {
      total: allModuleKeys.length,
      available,
      development
    };
  }

  // ==================================================
  // 5. CHAMPS DE CONNEXION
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
  // 6. ECRAN DE CONNEXION
  // ==================================================

  function renderLogin() {
    rendering++;
    mobileMenuOpen = false;
    loginInProgress = false;

    clearApp();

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
  // 7. NAVIGATION UNIVERSELLE
  // ==================================================

  function navigate(page) {
    const module = getModule(page);

    if (!module) {
      UM.toast(
        'Ce module ne figure pas dans le registre de navigation.',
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
  // 8. ACTUALISATION
  // ==================================================

  UM.refresh = function () {
    return renderApplication();
  };

  // ==================================================
  // 9. RENDU DU MENU LATERAL
  // ==================================================

  function renderSidebar() {
    const menu = h(
      'nav',
      {
        className: 'nav-menu',
        'aria-label': 'Navigation principale'
      }
    );

    navigationGroups.forEach(group => {

      const groupContainer = h(
        'section',
        {
          className: 'nav-group'
        }
      );

      const groupTitle = h(
        'div',
        {
          className: 'nav-group-title'
        },
        h(
          'span',
          {
            className: 'nav-group-icon',
            'aria-hidden': 'true'
          },
          group.icon
        ),
        h(
          'span',
          null,
          group.title
        )
      );

      groupContainer.appendChild(groupTitle);

      group.modules.forEach(module => {

        const isActive =
          module.key === currentPage;

        const isDevelopment =
          module.status === 'development';

        const button = h(
          'button',
          {
            type: 'button',
            className:
              'nav-item' +
              (isActive ? ' active' : '') +
              (isDevelopment ? ' nav-development' : ''),
            'aria-current': isActive
              ? 'page'
              : null,
            title:
              module.title +
              (
                isDevelopment
                  ? ' — En développement'
                  : ''
              )
          }
        );

        const icon = h(
          'span',
          {
            className: 'nav-icon',
            'aria-hidden': 'true'
          },
          module.icon
        );

        const label = h(
          'span',
          {
            className: 'nav-label'
          },
          module.title
        );

        button.append(icon, label);

        if (isDevelopment) {
          button.appendChild(
            h(
              'span',
              {
                className: 'nav-status',
                title: 'Module en développement'
              },
              'À venir'
            )
          );
        }

        addEvent(button, 'click', () => {
          navigate(module.key);
        });

        groupContainer.appendChild(button);
      });

      menu.appendChild(groupContainer);
    });

    return menu;
  }

  // ==================================================
  // 10. SELECTEUR D'ORGANISATION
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
  // 11. ETAT DE CONNEXION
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
  // 12. BARRE SUPERIEURE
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
  // 13. MENU MOBILE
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
  // 14. DECONNEXION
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
  // 15. PAGE DES MODULES EN DEVELOPPEMENT
  // ==================================================

  function renderDevelopmentPage(content, module) {
    const card = h(
      'section',
      {
        className: 'card development-page'
      }
    );

    const badge = h(
      'span',
      {
        className: 'development-badge'
      },
      'MODULE EN DÉVELOPPEMENT'
    );

    const icon = h(
      'div',
      {
        className: 'development-icon',
        'aria-hidden': 'true'
      },
      module.icon
    );

    const title = h(
      'h2',
      null,
      module.title
    );

    const description = h(
      'p',
      null,
      'Ce module fait partie de l’architecture universelle de U-MEAL PRO.'
    );

    const explanation = h(
      'p',
      null,
      'Son interface et ses fonctionnalités seront développées progressivement. Il sera intégré à votre espace de travail lorsqu’il sera opérationnel.'
    );

    const notice = h(
      'div',
      {
        className: 'development-notice',
        role: 'status'
      },
      h(
        'strong',
        null,
        'Préparation en cours'
      ),
      h(
        'p',
        null,
        'Aucune donnée ne sera créée, modifiée ou supprimée depuis cette page.'
      )
    );

    const backButton = makeButton(
      'Retour à l’accueil',
      'btn primary',
      () => navigate('accueil')
    );

    card.append(
      badge,
      icon,
      title,
      description,
      explanation,
      notice,
      backButton
    );

    content.replaceChildren(card);
  }

  // ==================================================
  // 16. INFORMATIONS DE NAVIGATION
  // ==================================================

  function renderNavigationInformation() {
    const stats = getNavigationStats();

    return h(
      'div',
      {
        className: 'navigation-information',
        'aria-label': 'État des modules'
      },
      h(
        'span',
        null,
        stats.total + ' modules'
      ),
      h(
        'span',
        null,
        stats.available + ' opérationnels'
      ),
      h(
        'span',
        null,
        stats.development + ' en développement'
      )
    );
  }

  // ==================================================
  // 17. APPLICATION PRINCIPALE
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
    // IDENTITE VISUELLE U-MEAL PRO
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

      renderNavigationInformation(),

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
          'Version 6.2'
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
    // VERIFICATION DE L'EMBLEME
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

    // ----------------------------------------------
    // VERIFICATION DU MODULE DEMANDE
    // ----------------------------------------------

    if (!getModule(currentPage)) {
      currentPage = 'accueil';
    }

    const module = getModule(currentPage);

    const page = UM.pages
      ? UM.pages[currentPage]
      : null;

    const pageTitle = getPageTitle(
      currentPage,
      page
    );

    // ----------------------------------------------
    // MODULE EN DEVELOPPEMENT
    // ----------------------------------------------

    if (
      module &&
      module.status === 'development'
    ) {
      if (renderId !== rendering) {
        return;
      }

      renderDevelopmentPage(
        content,
        module
      );

      closeMobileMenu();

      return;
    }

    // ----------------------------------------------
    // MODULE OPERATIONNEL
    // ----------------------------------------------

    const renderPage = getPageRenderer(page);

    if (!renderPage) {
      content.appendChild(
        h(
          'div',
          {
            className: 'card application-error',
            role: 'alert'
          },
          h(
            'h3',
            null,
            'Moteur du module indisponible'
          ),
          h(
            'p',
            null,
            'Le module "' +
            pageTitle +
            '" est déclaré opérationnel, mais son moteur JavaScript n’est pas chargé.'
          ),
          makeButton(
            'Réessayer',
            'btn secondary',
            () => renderApplication()
          )
        )
      );

      closeMobileMenu();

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
  // 18. EVENEMENTS DE CONNEXION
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
  // 19. RACCOURCIS CLAVIER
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
  // 20. SERVICE WORKER / PWA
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
  // 21. INITIALISATION
  // ==================================================

  registerConnectionEvents();
  registerKeyboardEvents();
  registerServiceWorker();

  // ==================================================
  // 22. LANCEMENT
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

  start();

  console.log(
    'U-MEAL PRO : application principale version 6.2 chargée.'
  );

  console.log(
    'U-MEAL PRO : ' +
    allModuleKeys.length +
    ' modules enregistrés dans la navigation.'
  );

})();
