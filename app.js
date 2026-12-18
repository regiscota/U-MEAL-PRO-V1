
/* =====================================================
   U-MEAL PRO
   APPLICATION PRINCIPALE
   Version 4.0
   Compatible core.js 6.0
   Compatible ui.js 3.0
   Compatible pages.js 3.0
   SUPABASE AUTH + NAVIGATION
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

  function showMessage(title, text) {
    clearApp();

    app.appendChild(
      h('div', { className: 'card' },
        h('h2', null, title),
        h('p', null, text)
      )
    );
  }

  function showApplicationError(container, error) {
    const message = error && error.message
      ? error.message
      : 'Une erreur inconnue est survenue.';

    container.appendChild(
      h('div', { className: 'card' },
        h('h3', null, 'Erreur'),
        h('p', null, message)
      )
    );
  }

  // ==================================================
  // 2. CHAMPS DE CONNEXION
  // ==================================================

  function makeField(label, name, type) {
    return h('div', { className: 'form-field' },
      h('label', { htmlFor: name }, label),
      h('input', {
        id: name,
        name,
        type: type || 'text',
        required: true,
        autocomplete: name === 'email'
          ? 'username'
          : 'current-password'
      })
    );
  }

  function showLoginError(form, error) {
    let errorBox = form.querySelector('.login-error');

    if (!errorBox) {
      errorBox = h('div', {
        className: 'login-error card',
        role: 'alert'
      });

      const button = form.querySelector(
        'button[type="submit"]'
      );

      form.insertBefore(errorBox, button);
    }

    errorBox.textContent =
      error && error.message
        ? error.message
        : 'Impossible de se connecter. Vérifiez vos informations.';
  }

  // ==================================================
  // 3. ECRAN DE CONNEXION
  // ==================================================

  function renderLogin() {
    clearApp();

    loginInProgress = false;

    const form = h('form', {
      className: 'login-card',
      autocomplete: 'on'
    },
      h('h1', null, 'U-MEAL PRO'),
      h('h2', null, 'Connexion'),
      h('p', null,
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
      h('button', {
        type: 'submit',
        className: 'btn primary'
      }, 'Se connecter')
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      if (loginInProgress) return;

      loginInProgress = true;

      const button = form.querySelector(
        'button[type="submit"]'
      );

      button.disabled = true;
      button.textContent = 'Connexion en cours...';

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

        await UM.login(email, password);

        if (!UM.user()) {
          throw new Error(
            'Connexion effectuée, mais le profil utilisateur est indisponible. Vérifiez votre profil Supabase.'
          );
        }

        currentPage = 'accueil';

        await renderApplication();

      } catch (error) {
        console.error(
          'Erreur de connexion U-MEAL PRO :',
          error
        );

        showLoginError(form, error);

        loginInProgress = false;
        button.disabled = false;
        button.textContent = 'Se connecter';
      }
    });

    app.appendChild(
      h('div', {
        className: 'login-container'
      }, form)
    );
  }

  // ==================================================
  // 4. NAVIGATION
  // ==================================================

  function navigate(page) {
    if (!UM.pages || !UM.pages[page]) {
      showMessage(
        'Module indisponible',
        'Le module demandé n’existe pas ou n’est pas encore activé.'
      );

      return;
    }

    currentPage = page;

    return renderApplication();
  }

  UM.navigate = navigate;

  // ==================================================
  // 5. ACTUALISATION
  // ==================================================

  UM.refresh = function () {
    return renderApplication();
  };

  // ==================================================
  // 6. MENU LATERAL
  // ==================================================

  function renderSidebar() {
    const menu = h('nav', {
      className: 'nav-menu',
      'aria-label': 'Navigation principale'
    });

    Object.entries(UM.pages || {}).forEach(
      ([key, page]) => {
        const button = h('button', {
          type: 'button',
          className: key === currentPage ? 'active' : '',
          'aria-current': key === currentPage
            ? 'page'
            : null,
          onclick: () => navigate(key)
        }, page.title || key);

        menu.appendChild(button);
      }
    );

    return menu;
  }

  // ==================================================
  // 7. DECONNEXION
  // ==================================================

  async function logout() {
    const confirmed = window.confirm(
      'Voulez-vous vraiment vous déconnecter de U-MEAL PRO ?'
    );

    if (!confirmed) return;

    try {
      await UM.logout();

      currentPage = 'accueil';

      renderLogin();

    } catch (error) {
      console.error(
        'Erreur de déconnexion :',
        error
      );

      window.alert(
        'Erreur pendant la déconnexion : ' +
        (error.message || 'Erreur inconnue.')
      );
    }
  }

  // ==================================================
  // 8. APPLICATION PRINCIPALE
  // ==================================================

  async function renderApplication() {
    const renderId = ++rendering;
    const user = UM.user();

    if (!user) {
      renderLogin();
      return;
    }

    clearApp();

    const layout = h('div', {
      className: 'app-layout'
    });

    const sidebar = h('aside', {
      className: 'sidebar'
    },
      h('div', { className: 'brand' },
        h('h2', null, 'U-MEAL PRO'),
        h('small', null, 'Système MEAL universel')
      ),
      renderSidebar()
    );

    const main = h('div', {
      className: 'main-area'
    });

    const topbar = h('header', {
      className: 'topbar'
    },
      h('strong', null,
        'Bienvenue ' + userDisplayName(user)
      ),
      h('button', {
        type: 'button',
        className: 'btn secondary',
        onclick: logout
      }, 'Déconnexion')
    );

    const content = h('main', {
      className: 'content'
    });

    main.append(
      topbar,
      content
    );

    layout.append(
      sidebar,
      main
    );

    app.appendChild(layout);

    const page =
      UM.pages[currentPage] ||
      UM.pages.accueil;

    if (!page || typeof page.render !== 'function') {
      content.appendChild(
        h('div', { className: 'card' },
          'Ce module est en cours de préparation.'
        )
      );

      return;
    }

    try {
      await page.render(content);

      // Ignore le résultat si une autre page
      // a été affichée entre-temps.
      if (renderId !== rendering) return;

    } catch (error) {
      if (renderId !== rendering) return;

      console.error(
        'Erreur de chargement du module :',
        error
      );

      showApplicationError(content, error);
    }
  }

  // ==================================================
  // 9. DEMARRAGE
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
  // 10. SERVICE WORKER / PWA
  // ==================================================

  if ('serviceWorker' in navigator) {
    window.addEventListener(
      'load',
      function () {
        navigator.serviceWorker
          .register('./sw.js')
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
  // 11. LANCEMENT
  // ==================================================

  start();

})();


