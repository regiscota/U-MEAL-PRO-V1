

/* =========================================================
   U-MEAL PRO
   MODULE D'ADMINISTRATION GENERALE
   Version 1.3.0

   Compatible :
   - core.js 7.1.0
   - app.js 5.8+
   - Supabase Auth
   - Supabase PostgreSQL + RLS

   FONCTIONS :
   - Tableau de bord administratif
   - Consultation des profils Supabase
   - Consultation des appartenances
   - Association profils / organisations
   - Recherche et filtres
   - Actualisation des données

   SECURITE :
   - Client central UM.getSupabase()
   - Aucune clé secrète côté navigateur
   - Aucune écriture directe
   - Respect des politiques RLS

   IMPORTANT :
   - Ne modifie jamais UM.pages.importation
   - Ne modifie jamais UM.importEngine
   ========================================================= */

(function (window) {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error('[U-MEAL PRO] UM indisponible.');
    return;
  }

  const VERSION = '1.3.0';

  UM.pages = UM.pages || {};

  /* =====================================================
     OUTILS GENERAUX
     ===================================================== */

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function getUser() {
    try {
      return typeof UM.user === 'function' ? UM.user() : null;
    } catch (_) {
      return null;
    }
  }

  function getOrganization() {
    try {
      return typeof UM.organization === 'function'
        ? UM.organization()
        : null;
    } catch (_) {
      return null;
    }
  }

  function getOrganizations() {
    try {
      return typeof UM.organizations === 'function'
        ? UM.organizations() || []
        : [];
    } catch (_) {
      return [];
    }
  }

  function getMemberships() {
    return UM.state && Array.isArray(UM.state.memberships)
      ? UM.state.memberships
      : [];
  }

  function isSuperAdmin() {
    try {
      return typeof UM.isSuper === 'function' && UM.isSuper();
    } catch (_) {
      return false;
    }
  }

  function getSupabaseClient() {
    if (
      typeof UM.getSupabase === 'function'
    ) {
      return UM.getSupabase();
    }

    if (UM.state && UM.state.supabase) {
      return UM.state.supabase;
    }

    throw new Error(
      'Client Supabase indisponible. Vérifie core.js et la session.'
    );
  }

  function getRole(profile) {
    return profile.global_role || 'user';
  }

  function getOrganizationName(id) {
    const org = getOrganizations().find(item =>
      String(item.id) === String(id)
    );

    return org
      ? org.name || org.organization_name || 'Organisation'
      : 'Organisation non chargée';
  }

  function formatDate(value) {
    if (!value) return 'Non renseignée';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Non renseignée';
    }

    return date.toLocaleDateString('fr-FR');
  }

  function statusLabel(value) {
    return value === true ? 'Actif' : 'Inactif';
  }

  function statusBadge(value) {
    return value === true
      ? '<span class="adm-badge adm-active">Actif</span>'
      : '<span class="adm-badge adm-inactive">Inactif</span>';
  }

  /* =====================================================
     STYLES
     ===================================================== */

  function styles() {
    return `
      <style>
        .umeal-administration {
          width:100%;
          color:var(--text-color,#263238);
          font-family:inherit;
        }

        .umeal-administration *,
        .umeal-administration *::before,
        .umeal-administration *::after {
          box-sizing:border-box;
        }

        .adm-header {
          background:linear-gradient(135deg,#356B35,#244B2A);
          color:white;
          padding:24px;
          border-radius:14px;
          margin-bottom:20px;
        }

        .adm-header h2 {
          margin:0 0 8px;
          font-size:23px;
        }

        .adm-header p {
          margin:0;
          opacity:.92;
          line-height:1.6;
        }

        .adm-version {
          display:inline-block;
          margin-top:13px;
          padding:5px 10px;
          border:1px solid rgba(255,255,255,.4);
          border-radius:20px;
          font-size:11px;
        }

        .adm-grid {
          display:grid;
          grid-template-columns:repeat(auto-fit,minmax(180px,1fr));
          gap:14px;
          margin-bottom:20px;
        }

        .adm-card {
          background:var(--card-bg,#fff);
          border:1px solid var(--border-color,#e4e7e4);
          border-radius:12px;
          padding:17px;
          margin-bottom:15px;
          min-width:0;
        }

        .adm-stat-label {
          color:var(--muted-color,#718078);
          font-size:12px;
          margin-bottom:8px;
        }

        .adm-stat-value {
          color:#356B35;
          font-size:27px;
          font-weight:800;
        }

        .adm-section-title {
          font-size:17px;
          font-weight:750;
          margin:22px 0 12px;
        }

        .adm-toolbar {
          display:flex;
          flex-wrap:wrap;
          gap:10px;
          margin-bottom:14px;
        }

        .adm-toolbar input,
        .adm-toolbar select {
          flex:1 1 170px;
          min-width:0;
          padding:11px 12px;
          border:1px solid var(--border-color,#ddd);
          border-radius:8px;
          background:var(--card-bg,#fff);
          color:var(--text-color,#263238);
          font:inherit;
        }

        .adm-button {
          border:0;
          border-radius:8px;
          padding:11px 16px;
          background:#356B35;
          color:white;
          cursor:pointer;
          font-weight:700;
        }

        .adm-button:hover {
          background:#244B2A;
        }

        .adm-table-wrap {
          overflow-x:auto;
          width:100%;
        }

        .adm-table {
          width:100%;
          border-collapse:collapse;
          font-size:13px;
        }

        .adm-table th,
        .adm-table td {
          padding:12px 10px;
          border-bottom:1px solid var(--border-color,#e4e7e4);
          text-align:left;
          vertical-align:middle;
        }

        .adm-table th {
          background:var(--surface-bg,#f5f7f5);
          font-weight:750;
          white-space:nowrap;
        }

        .adm-badge {
          display:inline-block;
          padding:5px 9px;
          border-radius:20px;
          font-size:11px;
          font-weight:700;
          white-space:nowrap;
        }

        .adm-active {
          background:#e6f2e7;
          color:#285b2c;
        }

        .adm-inactive {
          background:#f5e9ec;
          color:#713C45;
        }

        .adm-role {
          background:#f3ece5;
          color:#79502F;
        }

        .adm-empty {
          padding:20px;
          text-align:center;
          color:var(--muted-color,#718078);
          background:var(--surface-bg,#f5f7f5);
          border-radius:9px;
        }

        .adm-alert {
          padding:14px;
          border-radius:8px;
          background:#f8e9eb;
          color:#713C45;
          line-height:1.6;
          margin:12px 0;
          overflow-wrap:anywhere;
        }

        .adm-info {
          padding:14px;
          border-left:4px solid #356B35;
          background:#edf5ed;
          color:#285b2c;
          border-radius:7px;
          font-size:13px;
          line-height:1.6;
        }

        .adm-loading {
          padding:25px;
          text-align:center;
          color:var(--muted-color,#718078);
        }

        .adm-small {
          font-size:11px;
          color:var(--muted-color,#718078);
        }

        @media(max-width:600px) {
          .adm-header {
            padding:18px;
          }

          .adm-header h2 {
            font-size:20px;
          }

          .adm-card {
            padding:13px;
          }
        }
      </style>
    `;
  }

  /* =====================================================
     REQUETES SUPABASE
     ===================================================== */

  async function loadUsers() {
    if (!isSuperAdmin()) {
      throw new Error(
        'Accès réservé au super administrateur.'
      );
    }

    const client = getSupabaseClient();

    /*
      On ne récupère que les champs connus du schéma
      et utilisés par core.js 7.1.0.
    */

    const profilesResult = await client
      .from('profiles')
      .select('id, full_name, global_role, active')
      .order('full_name', { ascending: true });

    if (profilesResult.error) {
      throw new Error(
        'Lecture des profils impossible : ' +
        profilesResult.error.message
      );
    }

    /*
      Les appartenances sont récupérées séparément.
      Aucune hypothèse de relation SQL n'est nécessaire.
    */

    const membershipsResult = await client
      .from('organization_members')
      .select('id, organization_id, user_id, role, active, created_at')
      .order('created_at', { ascending: false });

    if (membershipsResult.error) {
      throw new Error(
        'Lecture des appartenances impossible : ' +
        membershipsResult.error.message
      );
    }

    return {
      profiles: profilesResult.data || [],
      memberships: membershipsResult.data || []
    };
  }

  /* =====================================================
     CONSTRUCTION DES DONNEES UTILISATEURS
     ===================================================== */

  function buildUserRows(data) {
    const memberships = data.memberships;

    return data.profiles.map(profile => {
      const userMemberships = memberships.filter(item =>
        String(item.user_id) === String(profile.id)
      );

      return {
        ...profile,
        memberships: userMemberships
      };
    });
  }

  /* =====================================================
     TABLEAU UTILISATEURS
     ===================================================== */

  function renderUserTable(rows) {
    if (!rows.length) {
      return `
        <div class="adm-empty">
          Aucun utilisateur ne correspond aux critères de recherche.
        </div>
      `;
    }

    return `
      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead>
            <tr>
              <th>Nom complet</th>
              <th>Identifiant</th>
              <th>Rôle global</th>
              <th>Statut</th>
              <th>Organisations</th>
              <th>Nombre d'appartenances</th>
            </tr>
          </thead>

          <tbody>
            ${rows.map(user => {
              const names = user.memberships.map(item =>
                getOrganizationName(item.organization_id)
              );

              const uniqueNames = [...new Set(names)];

              return `
                <tr>
                  <td>
                    <strong>${escapeHTML(user.full_name || 'Nom non renseigné')}</strong>
                  </td>

                  <td>
                    <span class="adm-small">
                      ${escapeHTML(user.id)}
                    </span>
                  </td>

                  <td>
                    <span class="adm-badge adm-role">
                      ${escapeHTML(getRole(user))}
                    </span>
                  </td>

                  <td>${statusBadge(user.active)}</td>

                  <td>
                    ${uniqueNames.length
                      ? uniqueNames.map(name =>
                          `<div>${escapeHTML(name)}</div>`
                        ).join('')
                      : '<span class="adm-small">Aucune appartenance</span>'}
                  </td>

                  <td>${user.memberships.length}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  /* =====================================================
     TABLEAU DES APPARTENANCES
     ===================================================== */

  function renderMembershipTable(data) {
    if (!data.memberships.length) {
      return `
        <div class="adm-empty">
          Aucune appartenance organisationnelle retournée par Supabase.
        </div>
      `;
    }

    const profiles = data.profiles;

    return `
      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead>
            <tr>
              <th>Utilisateur</th>
              <th>Organisation</th>
              <th>Rôle</th>
              <th>Statut</th>
              <th>Date de création</th>
            </tr>
          </thead>

          <tbody>
            ${data.memberships.map(item => {
              const profile = profiles.find(user =>
                String(user.id) === String(item.user_id)
              );

              return `
                <tr>
                  <td>
                    ${escapeHTML(profile
                      ? profile.full_name || 'Nom non renseigné'
                      : item.user_id)}
                  </td>

                  <td>
                    ${escapeHTML(getOrganizationName(item.organization_id))}
                  </td>

                  <td>
                    <span class="adm-badge adm-role">
                      ${escapeHTML(item.role || 'Non renseigné')}
                    </span>
                  </td>

                  <td>${statusBadge(item.active)}</td>

                  <td>${escapeHTML(formatDate(item.created_at))}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  /* =====================================================
     FILTRAGE ET RECHERCHE
     ===================================================== */

  function filterUsers(rows, search, role, status) {
    const normalizedSearch = String(search || '')
      .trim()
      .toLowerCase();

    return rows.filter(user => {
      const searchable = [
        user.full_name,
        user.id,
        user.global_role
      ].join(' ').toLowerCase();

      const matchesSearch =
        !normalizedSearch ||
        searchable.includes(normalizedSearch);

      const matchesRole =
        !role || getRole(user) === role;

      const matchesStatus =
        !status ||
        (status === 'active' && user.active === true) ||
        (status === 'inactive' && user.active === false);

      return matchesSearch && matchesRole && matchesStatus;
    });
  }

  /* =====================================================
     PAGE UTILISATEURS
     ===================================================== */

  async function renderUsersPage(container) {
    if (!container) return;

    if (!isSuperAdmin()) {
      container.innerHTML = `
        ${styles()}
        <div class="umeal-administration">
          <div class="adm-alert">
            Accès refusé. Cette page est réservée au super administrateur.
          </div>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      ${styles()}
      <div class="umeal-administration">
        <header class="adm-header">
          <h2>Gestion des utilisateurs</h2>
          <p>Consultation des profils et appartenances enregistrés dans Supabase.</p>
          <span class="adm-version">Administration ${VERSION}</span>
        </header>

        <div class="adm-loading">
          Chargement des utilisateurs depuis Supabase...
        </div>
      </div>
    `;

    try {
      const data = await loadUsers();

      const rows = buildUserRows(data);

      container.innerHTML = `
        ${styles()}

        <div class="umeal-administration">

          <header class="adm-header">
            <h2>Gestion des utilisateurs</h2>
            <p>Comptes, rôles globaux et appartenances organisationnelles.</p>
            <span class="adm-version">Administration ${VERSION}</span>
          </header>

          <div class="adm-grid">

            <div class="adm-card">
              <div class="adm-stat-label">Profils retournés</div>
              <div class="adm-stat-value">${data.profiles.length}</div>
            </div>

            <div class="adm-card">
              <div class="adm-stat-label">Appartenances retournées</div>
              <div class="adm-stat-value">${data.memberships.length}</div>
            </div>

            <div class="adm-card">
              <div class="adm-stat-label">Profils actifs</div>
              <div class="adm-stat-value">
                ${data.profiles.filter(user => user.active === true).length}
              </div>
            </div>

            <div class="adm-card">
              <div class="adm-stat-label">Super administrateurs</div>
              <div class="adm-stat-value">
                ${data.profiles.filter(user => user.global_role === 'super_admin').length}
              </div>
            </div>

          </div>

          <h3 class="adm-section-title">Liste des utilisateurs</h3>

          <div class="adm-card">

            <div class="adm-toolbar">

              <input
                id="adm-user-search"
                type="search"
                placeholder="Rechercher par nom ou identifiant..."
                aria-label="Rechercher un utilisateur"
              >

              <select id="adm-role-filter" aria-label="Filtrer par rôle">
                <option value="">Tous les rôles</option>
                <option value="super_admin">super_admin</option>
                <option value="user">user</option>
              </select>

              <select id="adm-status-filter" aria-label="Filtrer par statut">
                <option value="">Tous les statuts</option>
                <option value="active">Actifs</option>
                <option value="inactive">Inactifs</option>
              </select>

              <button class="adm-button" id="adm-refresh-users" type="button">
                Actualiser
              </button>

            </div>

            <div id="adm-user-results">
              ${renderUserTable(rows)}
            </div>

            <p class="adm-small" id="adm-user-count">
              ${rows.length} utilisateur(s) affiché(s).
            </p>

          </div>

          <h3 class="adm-section-title">Appartenances organisationnelles</h3>

          <div class="adm-card">
            ${renderMembershipTable(data)}
          </div>

          <div class="adm-info">
            <strong>Protection Supabase :</strong>
            les informations affichées proviennent des tables
            <strong>profiles</strong> et
            <strong>organization_members</strong>.
            Les politiques RLS déterminent les données accessibles.
            Aucune modification de compte ou de rôle n'est effectuée
            par cette page.
          </div>

        </div>
      `;

      const searchInput = container.querySelector('#adm-user-search');
      const roleSelect = container.querySelector('#adm-role-filter');
      const statusSelect = container.querySelector('#adm-status-filter');
      const results = container.querySelector('#adm-user-results');
      const count = container.querySelector('#adm-user-count');
      const refreshButton = container.querySelector('#adm-refresh-users');

      function updateResults() {
        const filtered = filterUsers(
          rows,
          searchInput.value,
          roleSelect.value,
          statusSelect.value
        );

        results.innerHTML = renderUserTable(filtered);

        count.textContent =
          `${filtered.length} utilisateur(s) affiché(s) sur ${rows.length}.`;
      }

      searchInput.addEventListener('input', updateResults);
      roleSelect.addEventListener('change', updateResults);
      statusSelect.addEventListener('change', updateResults);

      refreshButton.addEventListener('click', async () => {
        refreshButton.disabled = true;
        refreshButton.textContent = 'Actualisation...';

        try {
          await renderUsersPage(container);
        } finally {
          refreshButton.disabled = false;
        }
      });

    } catch (error) {
      console.error('[U-MEAL PRO] Gestion des utilisateurs :', error);

      container.innerHTML = `
        ${styles()}

        <div class="umeal-administration">

          <header class="adm-header">
            <h2>Gestion des utilisateurs</h2>
            <p>Consultation des comptes Supabase.</p>
            <span class="adm-version">Administration ${VERSION}</span>
          </header>

          <div class="adm-alert">
            <strong>Impossible de charger les utilisateurs.</strong>
            <p>${escapeHTML(error.message || 'Erreur inconnue')}</p>
            <p>
              Vérifie les politiques RLS, les droits du compte
              super_admin et la connexion Supabase.
            </p>
          </div>

          <button
            class="adm-button"
            id="adm-retry-users"
            type="button"
          >
            Réessayer
          </button>

        </div>
      `;

      const retry = container.querySelector('#adm-retry-users');

      if (retry) {
        retry.addEventListener('click', () => {
          renderUsersPage(container);
        });
      }
    }
  }

  /* =====================================================
     PAGE ADMINISTRATION GENERALE
     ===================================================== */

  async function renderAdministrationPage(container) {
    if (!container) return;

    const user = getUser();
    const organization = getOrganization();
    const organizations = getOrganizations();
    const memberships = getMemberships();

    if (!user) {
      container.innerHTML = `
        ${styles()}
        <div class="umeal-administration">
          <div class="adm-alert">
            Aucun utilisateur connecté n'est disponible.
            Vérifie la session Supabase Auth.
          </div>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      ${styles()}

      <div class="umeal-administration">

        <header class="adm-header">
          <h2>Administration générale</h2>
          <p>Administration de la plateforme U-MEAL PRO.</p>
          <span class="adm-version">Module Administration ${VERSION}</span>
        </header>

        <div class="adm-grid">

          <div class="adm-card">
            <div class="adm-stat-label">Organisations accessibles</div>
            <div class="adm-stat-value">${organizations.length}</div>
          </div>

          <div class="adm-card">
            <div class="adm-stat-label">Appartenances chargées</div>
            <div class="adm-stat-value">${memberships.length}</div>
          </div>

          <div class="adm-card">
            <div class="adm-stat-label">Niveau d'accès</div>
            <div class="adm-stat-value" style="font-size:19px">
              ${isSuperAdmin() ? 'SUPER ADMIN' : 'UTILISATEUR'}
            </div>
          </div>

        </div>

        <h3 class="adm-section-title">Compte connecté</h3>

        <div class="adm-card">
          <p><strong>Nom :</strong>
            ${escapeHTML(user.full_name || 'Non renseigné')}
          </p>

          <p><strong>Identifiant :</strong>
            ${escapeHTML(user.id || 'Non disponible')}
          </p>

          <p><strong>Rôle global :</strong>
            ${escapeHTML(user.global_role || 'user')}
          </p>
        </div>

        <h3 class="adm-section-title">Organisation active</h3>

        <div class="adm-card">
          ${organization
            ? `
              <p><strong>Nom :</strong>
                ${escapeHTML(organization.name || organization.organization_name || 'Non renseigné')}
              </p>
              <p><strong>Code :</strong>
                ${escapeHTML(organization.code || 'Non renseigné')}
              </p>
              <p><strong>Statut :</strong>
                ${escapeHTML(organization.status || 'Non renseigné')}
              </p>
            `
            : '<div class="adm-empty">Aucune organisation active.</div>'}
        </div>

        <h3 class="adm-section-title">Organisations accessibles</h3>

        <div class="adm-card">
          ${organizations.length
            ? `
              <div class="adm-table-wrap">
                <table class="adm-table">
                  <thead>
                    <tr>
                      <th>Organisation</th>
                      <th>Code</th>
                      <th>Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${organizations.map(org => `
                      <tr>
                        <td>${escapeHTML(org.name || org.organization_name || 'Organisation')}</td>
                        <td>${escapeHTML(org.code || '—')}</td>
                        <td>${escapeHTML(org.status || 'Non renseigné')}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `
            : '<div class="adm-empty">Aucune organisation chargée dans le contexte actuel.</div>'}
        </div>

        <h3 class="adm-section-title">Sécurité et Supabase</h3>

        <div class="adm-info">
          Le module utilise le client central de core.js.
          Les accès aux profils et aux organisations sont soumis
          aux politiques RLS de Supabase.
          Les opérations privilégiées restent protégées côté serveur.
        </div>

        <h3 class="adm-section-title">Gestion des utilisateurs</h3>

        <div class="adm-card">
          <p>Consulte les profils, les rôles et les appartenances enregistrés dans Supabase.</p>

          <button
            type="button"
            class="adm-button"
            id="adm-open-users"
          >
            Consulter les utilisateurs
          </button>
        </div>

      </div>
    `;

    const button = container.querySelector('#adm-open-users');

    if (button) {
      button.addEventListener('click', () => {
        if (typeof UM.navigate === 'function') {
          UM.navigate('utilisateurs');
        } else {
          renderUsersPage(container);
        }
      });
    }
  }

  /* =====================================================
     ENREGISTREMENT DES PAGES
     ===================================================== */

  UM.pages.administration = renderAdministrationPage;
  UM.pages.utilisateurs = renderUsersPage;

  /* =====================================================
     API PUBLIQUE
     ===================================================== */

  UM.administration = {
    version: VERSION,
    render: renderAdministrationPage,
    renderUsers: renderUsersPage,
    loadUsers,
    getSupabaseClient,
    getCurrentUser: getUser,
    getCurrentOrganization: getOrganization,
    getOrganizations,
    getMemberships,
    isSuperAdmin
  };

  /* =====================================================
     PROTECTION CONTRE LES CONFLITS
     ===================================================== */

  console.info(
    '[U-MEAL PRO] Administration ' + VERSION + ' chargée.'
  );

  if (
    UM.pages.importation &&
    typeof UM.pages.importation === 'function'
  ) {
    console.info(
      '[U-MEAL PRO] Module importation préservé.'
    );
  }

})(window);
