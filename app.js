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

  function message(text) {
    app.innerHTML = '';
    app.appendChild(
      h('div', { className: 'card' },
        h('h2', null, 'U-MEAL PRO'),
        h('p', null, text)
      )
    );
  }

  function errorMessage(error) {
    console.error(error);
    message(error.message || 'Une erreur est survenue.');
  }

  function makeField(label, name, type) {
    return h('div', { className: 'form-field' },
      h('label', { htmlFor: name }, label),
      h('input', {
        id: name,
        name: name,
        type: type || 'text',
        required: true
      })
    );
  }

  function renderSetup() {
    app.innerHTML = '';

    const form = h('form', { className: 'login-card' },
      h('h1', null, 'U-MEAL PRO'),
      h('h2', null, 'Créer le Super Administrateur'),
      makeField('Nom complet', 'name'),
      makeField('Adresse e-mail', 'email', 'email'),
      makeField('Mot de passe', 'password', 'password'),
      h('button', {
        type: 'submit',
        className: 'btn primary'
      }, 'Créer le compte')
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      try {
        const data = Object.fromEntries(new FormData(form));

        await UM.createAdmin(data);
        await UM.login(data.email, data.password);

        renderApplication();
      } catch (error) {
        errorMessage(error);
      }
    });

    app.appendChild(
      h('div', { className: 'login-container' }, form)
    );
  }

  function renderLogin() {
    app.innerHTML = '';

    const form = h('form', { className: 'login-card' },
      h('h1', null, 'U-MEAL PRO'),
      h('h2', null, 'Connexion'),
      makeField('Adresse e-mail', 'email', 'email'),
      makeField('Mot de passe', 'password', 'password'),
      h('button', {
        type: 'submit',
        className: 'btn primary'
      }, 'Se connecter')
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      try {
        const data = Object.fromEntries(new FormData(form));

        await UM.login(data.email, data.password);
        renderApplication();
      } catch (error) {
        errorMessage(error);
      }
    });

    app.appendChild(
      h('div', { className: 'login-container' }, form)
    );
  }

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
    renderApplication();
  };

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
        onclick: () => {
          UM.logout();
          renderLogin();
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

  async function start() {
    try {
      message('Initialisation de la plateforme...');

      await UM.init();

      const user = UM.user();

      if (user) {
        await renderApplication();
        return;
      }

      const hasAdmin = await UM.hasAdmin();

      if (!hasAdmin) {
        renderSetup();
      } else {
        renderLogin();
      }

    } catch (error) {
      errorMessage(error);
    }
  }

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
