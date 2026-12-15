(function () {
  'use strict';

  const UM = window.UM;
  const root = document.getElementById('app');

  if (!UM || !root) {
    document.body.innerHTML =
      '<p style="padding:30px;color:red">Erreur : moteur U-MEAL PRO introuvable.</p>';
    return;
  }

  let activePage = 'accueil';

  const menu = [
    { title: 'ESPACE PRINCIPAL', items: [
      ['accueil', 'Accueil'],
      ['organisations', 'Organisations'],
      ['projets', 'Projets'],
      ['utilisateurs', 'Utilisateurs']
    ]},
    { title: 'BÉNÉFICIAIRES', items: [
      ['beneficiaires', 'Bénéficiaires'],
      ['groupements', 'Groupements']
    ]},
    { title: 'PLANIFICATION ET RÉSULTATS', items: [
      ['cadre_logique', 'Cadre logique'],
      ['theorie_changement', 'Théorie du changement'],
      ['planification', 'Planification'],
      ['activites', 'Activités'],
      ['indicateurs', 'Indicateurs']
    ]},
    { title: 'SUIVI-ÉVALUATION', items: [
      ['collecte', 'Collecte des données'],
      ['importation', 'Import Kobo / Excel'],
      ['analyse', 'Analyse des données'],
      ['evaluations', 'Évaluations'],
      ['tableaux_bord', 'Tableaux de bord']
    ]},
    { title: 'REDEVABILITÉ ET APPRENTISSAGE', items: [
      ['redevabilite', 'Redevabilité'],
      ['apprentissage', 'Apprentissage']
    ]},
    { title: 'OPÉRATIONS', items: [
      ['distributions', 'Distributions'],
      ['formations', 'Formations'],
      ['missions', 'Missions'],
      ['finances', 'Finances'],
      ['logistique', 'Logistique'],
      ['risques', 'Gestion des risques']
    ]},
    { title: 'RAPPORTS ET PARAMÈTRES', items: [
      ['rapports', 'Rapports'],
      ['parametres', 'Paramètres'],
      ['sauvegardes', 'Sauvegardes']
    ]}
  ];

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;',
      '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function message(text, type) {
    if (UM.toast) UM.toast(text, type || 'info');
    else alert(text);
  }

  function showError(error) {
    root.innerHTML = `
      <div class="card" style="margin:30px">
        <h2>Erreur au démarrage</h2>
        <p>${esc(error)}</p>
        <button class="btn btn-primary" id="retryApp">Réessayer</button>
      </div>`;
    document.getElementById('retryApp').onclick = start;
  }

  async function hasAdministrator() {
    const users = await UM.all('users');
    return users.some(u =>
      u.role === 'super_admin' || u.role === 'org_admin'
    );
  }

  function renderFirstAdmin() {
    root.innerHTML = `
      <div class="login-container">
        <div class="login-card">
          <div class="brand">
            <h1>U-MEAL PRO</h1>
            <p>Système universel de gestion de projets</p>
          </div>
          <h2>Créer le premier administrateur</h2>
          <p>Crée ton compte Super Administrateur pour commencer.</p>
          <form id="adminForm">
            <label>Nom complet</label>
            <input id="adminName" required>
            <label>Adresse e-mail</label>
            <input id="adminEmail" type="email" required>
            <label>Mot de passe</label>
            <input id="adminPassword" type="password" minlength="10" required>
            <label>Confirmer le mot de passe</label>
            <input id="adminConfirm" type="password" minlength="10" required>
            <button class="btn btn-primary" style="width:100%;margin-top:20px">
              Créer mon compte
            </button>
          </form>
          <p class="muted">Choisis un mot de passe unique et conserve-le en lieu sûr.</p>
        </div>
      </div>`;

    document.getElementById('adminForm').onsubmit = async event => {
      event.preventDefault();

      const name = document.getElementById('adminName').value.trim();
      const email = document.getElementById('adminEmail').value.trim();
      const password = document.getElementById('adminPassword').value;
      const confirm = document.getElementById('adminConfirm').value;
      const button = event.submitter;

      if (password !== confirm) {
        message('Les mots de passe ne correspondent pas.', 'error');
        return;
      }

      if (password.length < 10) {
        message('Le mot de passe doit contenir au moins 10 caractères.', 'error');
        return;
      }

      button.disabled = true;
      button.textContent = 'Création en cours...';

      try {
        await UM.createAdmin({ name, email, password });
        message('Compte créé. Connecte-toi maintenant.', 'success');
        renderLogin();
      } catch (error) {
        message(error.message || 'Erreur de création du compte.', 'error');
        button.disabled = false;
        button.textContent = 'Créer mon compte';
      }
    };
  }

  function renderLogin() {
    root.innerHTML = `
      <div class="login-container">
        <div class="login-card">
          <div class="brand">
            <h1>U-MEAL PRO</h1>
            <p>Gestion universelle des organisations et projets</p>
          </div>
          <h2>Connexion</h2>
          <form id="loginForm">
            <label>Adresse e-mail</label>
            <input id="loginEmail" type="email" required autocomplete="username">
            <label>Mot de passe</label>
            <input id="loginPassword" type="password" required autocomplete="current-password">
            <button class="btn btn-primary" style="width:100%;margin-top:20px">
              Se connecter
            </button>
          </form>
        </div>
      </div>`;

    document.getElementById('loginForm').onsubmit = async event => {
      event.preventDefault();

      const email = document.getElementById('loginEmail').value.trim();
      const password = document.getElementById('loginPassword').value;
      const button = event.submitter;

      button.disabled = true;
      button.textContent = 'Connexion...';

      try {
        const success = await UM.login(email, password);

        if (!success) {
          message('Adresse e-mail ou mot de passe incorrect.', 'error');
          button.disabled = false;
          button.textContent = 'Se connecter';
          return;
        }

        await restoreOrganization();
        activePage = 'accueil';
        await renderApp();
      } catch (error) {
        message(error.message || 'Erreur de connexion.', 'error');
        button.disabled = false;
        button.textContent = 'Se connecter';
      }
    };
  }

  async function restoreOrganization() {
    if (!UM.isSuper || !UM.isSuper()) return;

    const id = sessionStorage.getItem('umeal_org');
    if (!id) return;

    const organization = await UM.get('orgs', id);
    if (organization) UM.state.organization = organization;
  }

  function renderNavigation() {
    return menu.map(section => `
      <div class="nav-section">
        <div class="nav-title">${esc(section.title)}</div>
        <div class="nav-menu">
          ${section.items.map(item => `
            <button class="nav-item ${activePage === item[0] ? 'active' : ''}"
                    data-page="${esc(item[0])}">
              ${esc(item[1])}
            </button>
          `).join('')}
        </div>
      </div>
    `).join('');
  }

  async function organizationSelector() {
    if (!UM.isSuper || !UM.isSuper()) return '';

    const organizations = await UM.all('orgs');
    const selected = UM.orgId || '';

    return `
      <label for="organizationSelect">Organisation</label>
      <select id="organizationSelect">
        <option value="">Espace général</option>
        ${organizations.map(org => `
          <option value="${esc(org.id)}"
            ${org.id === selected ? 'selected' : ''}>
            ${esc(org.name)}
          </option>
        `).join('')}
      </select>`;
  }

  function renderShell() {
    const user = UM.user || {};
    const organization = UM.org || null;

    root.innerHTML = `
      <div class="app-layout">
        <aside class="sidebar">
          <div class="brand">
            <h2>U-MEAL PRO</h2>
            <small>Gestion universelle</small>
          </div>
          ${renderNavigation()}
          <div class="sidebar-footer">
            <button class="btn btn-outline" id="logoutButton">
              Déconnexion
            </button>
          </div>
        </aside>

        <main class="main-area">
          <header class="topbar">
            <div>
              <strong>${esc(user.name || 'Utilisateur')}</strong>
              <span class="muted">${esc(user.role || '')}</span>
            </div>
            <div id="orgSelectorArea">
              ${esc(organization?.name || 'Aucune organisation sélectionnée')}
            </div>
          </header>
          <section class="content" id="pageContent">
            Chargement...
          </section>
        </main>
      </div>`;

    root.querySelectorAll('[data-page]').forEach(button => {
      button.addEventListener('click', () => navigate(button.dataset.page));
    });

    document.getElementById('logoutButton').onclick = async () => {
      if (!confirm('Veux-tu vraiment te déconnecter ?')) return;
      await UM.logout();
      renderLogin();
    };
  }

  async function renderActivePage() {
    const content = document.getElementById('pageContent');
    if (!content) return;

    const page = UM.pages[activePage];

    if (!page || typeof page.render !== 'function') {
      content.innerHTML = `
        <div class="card">
          <h2>Module en préparation</h2>
          <p>Ce module sera développé progressivement.</p>
        </div>`;
      return;
    }

    try {
      content.innerHTML = '';
      await page.render(content);
    } catch (error) {
      console.error('Erreur de page :', error);
      content.innerHTML = `
        <div class="card">
          <h2>Impossible d'afficher cette page</h2>
          <p>${esc(error.message || 'Erreur inconnue')}</p>
        </div>`;
    }
  }

  async function renderApp() {
    renderShell();

    const area = document.getElementById('orgSelectorArea');

    if (area && UM.isSuper && UM.isSuper()) {
      area.innerHTML = await organizationSelector();

      const select = document.getElementById('organizationSelect');

      if (select) {
        select.addEventListener('change', async () => {
          const id = select.value;

          if (id) {
            await UM.switchOrg(id);
          } else {
            sessionStorage.removeItem('umeal_org');
            UM.state.organization = null;
          }

          await renderApp();
        });
      }
    }

    await renderActivePage();
  }

  function navigate(id) {
    activePage = id;
    renderApp();
  }

  UM.navigate = navigate;

  UM.refresh = async function () {
    await renderApp();
  };

  async function start() {
    try {
      root.innerHTML = `
        <div class="initial-loading">
          <div class="loading-logo">U-MEAL PRO</div>
          <p>Initialisation de l'application...</p>
        </div>`;

      await UM.init();

      if (!await hasAdministrator()) {
        renderFirstAdmin();
        return;
      }

      await UM.restoreSession();

      if (UM.user) {
        await restoreOrganization();
        await renderApp();
      } else {
        renderLogin();
      }
    } catch (error) {
      console.error('Erreur au démarrage :', error);
      showError(error.message || 'Impossible de démarrer U-MEAL PRO.');
    }
  }

  window.addEventListener('error', event => {
    console.error('Erreur JavaScript :', event.message);
  });

  window.addEventListener('unhandledrejection', event => {
    console.error('Erreur asynchrone :', event.reason);
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js')
        .then(function () {
          console.log('U-MEAL PRO : service worker enregistré.');
        })
        .catch(function (error) {
          console.error('Erreur service worker :', error);
        });
    });
  }

  start();

})();
