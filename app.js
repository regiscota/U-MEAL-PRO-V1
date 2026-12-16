
/* =====================================================
   U-MEAL PRO
   APPLICATION PRINCIPALE
   Version 3.0 - SUPABASE AUTH
   ===================================================== */

(function () {
  'use strict';

  const UM = window.UM;
  const app = document.getElementById('app');

  if (!UM || !app) {
    document.body.innerHTML =
      '<h2>U-MEAL PRO : erreur de chargement des fichiers.</h2>';
    return;
  }

  const h = UM.h;
  let currentPage = 'accueil';

  /* =========================================
     AFFICHAGE DES MESSAGES
     ========================================= */

  function message(text) {
    app.innerHTML = '';

    app.appendChild(
      h('div', { className: 'card' },
        h('h2', null, 'U-MEAL PRO'),
        h('p', null, text)
      )
    );
  }

  function showLoginError(form, error) {
    let errorBox = form.querySelector('.login-error');

    if (!errorBox) {
      errorBox = h('div', {
        className: 'login-error card'
      });

      const button = form.querySelector('button[type="submit"]');

      form.insertBefore(errorBox, button);
    }

    errorBox.textContent =
      error.message || 'Une erreur est survenue.';
  }

  function makeField(label, name, type) {
    return h('div', { className: 'form-field' },
      h('label', { htmlFor: name }, label),
      h('input', {
        id: name,
        name: name,
        type: type || 'text',
        required: true,
        autocomplete: name === 'email' ? 'username' : 'current-password'
      })
    );
  }

  /* =========================================
     CONNEXION
     ========================================= */

  function renderLogin() {
    app.innerHTML = '';

    const form = h('form', { className: 'login-card' },
      h('h1', null, 'U-MEAL PRO'),
      h('h2', null, 'Connexion'),
      h('p', null, 'Connectez-vous à votre espace de travail.'),
      makeField('Adresse e-mail', 'email', 'email'),
      makeField('Mot de passe', 'password', 'password'),
      h('button', {
        type: 'submit',
        className: 'btn primary'
      }, 'Se connecter')
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      button.textContent = 'Connexion en cours...';

      try {
        const data = Object.fromEntries(new FormData(form));

        await UM.login(data.email, data.password);

        await renderApplication();

      } catch (error) {
        console.error(error);
        showLoginError(form, error);

        button.disabled = false;
        button.textContent = 'Se connecter';
      }
    });

    app.appendChild(
      h('div', { className: 'login-container' }, form)
    );
  }

  /* =========================================
     NAVIGATION
     ========================================= */

  function navigate(page) {
    if (!UM.pages || !UM.pages[page]) {
      message('Ce module est indisponible.');
      return;
    }

    currentPage = page;
    renderApplication();
  }

  UM.navigate = navigate;

  UM.refresh = function () {
    return renderApplication();
  };

  /* =========================================
     MENU LATERAL
     ========================================= */

  function renderSidebar() {
    const menu = h('nav', { className: 'nav-menu' });

    Object.entries(UM.pages || {}).forEach(([key, page]) => {
      menu.appendChild(
        h('button', {
          type: 'button',
          className: key === currentPage ? 'active' : '',
          onclick: () => navigate(key)
        }, page.title || key)
      );
    });

    return menu;
  }

  /* =========================================
     APPLICATION PRINCIPALE
     ========================================= */

  async function renderApplication() {
    const user = UM.user();

    if (!user) {
      renderLogin();
      return;
    }

    app.innerHTML = '';

    const layout = h('div', { className: 'app-layout' });

    const sidebar = h('aside', { className: 'sidebar' },
      h('div', { className: 'brand' },
        h('h2', null, 'U-MEAL PRO'),
        h('small', null, 'Système MEAL universel')
      ),
      renderSidebar()
    );

    const main = h('div', { className: 'main-area' });

    const topbar = h('header', { className: 'topbar' },
      h('strong', null, 'Bienvenue ' + user.name),
      h('button', {
        type: 'button',
        className: 'btn secondary',
        onclick: async () => {
          try {
            await UM.logout();
            currentPage = 'accueil';
            renderLogin();
          } catch (error) {
            console.error(error);
            alert('Erreur pendant la déconnexion : ' + error.message);
          }
        }
      }, 'Déconnexion')
    );

    const content = h('main', { className: 'content' });

    main.append(topbar, content);
    layout.append(sidebar, main);
    app.appendChild(layout);

    const page = UM.pages[currentPage] || UM.pages.accueil;

    if (page && typeof page.render === 'function') {
      try {
        await page.render(content);
      } catch (error) {
        console.error(error);

        content.appendChild(
          h('div', { className: 'card' },
            'Impossible de charger ce module : ' + error.message
          )
        );
      }
    } else {
      content.appendChild(
        h('div', { className: 'card' },
          'Module en cours de préparation.'
        )
      );
    }
  }

  /* =========================================
     DEMARRAGE
     ========================================= */

  async function start() {
    try {
      message('Initialisation de la plateforme...');

      await UM.init();

      if (UM.user()) {
        await renderApplication();
      } else {
        renderLogin();
      }

    } catch (error) {
      console.error(error);

      message(
        'Impossible de démarrer U-MEAL PRO : ' +
        (error.message || 'Erreur inconnue.')
      );
    }
  }

  /* =========================================
     SERVICE WORKER
     ========================================= */

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js')
        .catch(error => console.error(
          'Erreur Service Worker :', error
        ));
    });
  }

  start();

})();
