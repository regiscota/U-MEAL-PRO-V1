
/* =========================================================
   U-MEAL PRO
   MODULE D'ADMINISTRATION GENERALE
   Version 1.2.0

   Compatible :
   - core.js 7.1.0
   - pages.js 5.1+
   - app.js 5.8+
   - Supabase Auth + PostgreSQL + RLS

   FONCTIONS :
   - Tableau de bord administratif
   - Compte connecté
   - Organisation active
   - Organisations accessibles
   - Appartenances et rôles
   - Contrôle des permissions
   - Informations sur la sécurité Supabase

   IMPORTANT :
   - Aucune duplication du module importation.js
   - Aucune modification de UM.pages.importation
   - Aucune modification de UM.importEngine
   - Aucune écriture directe dans Supabase
   - Les droits restent contrôlés par core.js et RLS
   ========================================================= */

(function (window) {
  'use strict';

  if (!window.UM) {
    console.error('[U-MEAL PRO] administration.js : UM indisponible.');
    return;
  }

  const UM = window.UM;
  const VERSION = '1.2.0';

  /* =====================================================
     OUTILS DE SECURITE ET DE FORMATAGE
     ===================================================== */

  function safeCall(fn, fallback) {
    try {
      return typeof fn === 'function' ? fn() : fallback;
    } catch (error) {
      console.warn('[Administration]', error);
      return fallback;
    }
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function asArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function getCurrentUser() {
    return safeCall(() => UM.user(), null);
  }

  function getCurrentOrganization() {
    return safeCall(() => UM.organization(), null);
  }

  function getOrganizations() {
    return asArray(safeCall(() => UM.organizations(), []));
  }

  function getMemberships() {
    return asArray(UM.state && UM.state.memberships);
  }

  function isSuperAdmin() {
    return Boolean(safeCall(() => UM.isSuper(), false));
  }

  function isOrganizationAdmin() {
    return Boolean(safeCall(() => UM.isOrgAdmin(), false));
  }

  function can(permission) {
    return Boolean(safeCall(() => UM.can(permission), false));
  }

  function getValue(object, keys, fallback) {
    if (!object || typeof object !== 'object') return fallback;

    for (const key of keys) {
      if (
        object[key] !== undefined &&
        object[key] !== null &&
        object[key] !== ''
      ) {
        return object[key];
      }
    }

    return fallback;
  }

  function getOrganizationName(org) {
    return getValue(
      org,
      ['name', 'organization_name', 'nom', 'title'],
      'Organisation sans nom'
    );
  }

  function getUserName(user) {
    return getValue(
      user,
      ['full_name', 'name', 'display_name', 'email'],
      'Utilisateur connecté'
    );
  }

  function getUserEmail(user) {
    return getValue(user, ['email'], 'Non renseigné');
  }

  function getUserRole(user) {
    if (isSuperAdmin()) return 'super_admin';

    return getValue(
      user,
      ['platform_role', 'global_role', 'role'],
      'user'
    );
  }

  function getOrganizationRole(membership) {
    return getValue(membership, ['role'], 'member');
  }

  function formatDate(value) {
    if (!value) return 'Non renseignée';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return escapeHTML(value);
    }

    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  }

  function getOrganizationId(org) {
    return getValue(org, ['id', 'organization_id'], null);
  }

  function getMembershipOrganizationId(membership) {
    return getValue(
      membership,
      ['organization_id', 'organizationId'],
      null
    );
  }

  /* =====================================================
     RECUPERATION DES INFORMATIONS
     ===================================================== */

  function getAdministrationData() {
    const user = getCurrentUser();
    const organization = getCurrentOrganization();
    const organizations = getOrganizations();
    const memberships = getMemberships();

    return {
      user,
      organization,
      organizations,
      memberships,
      superAdmin: isSuperAdmin(),
      organizationAdmin: isOrganizationAdmin(),
      ready: Boolean(safeCall(() => UM.isReady(), false))
    };
  }

  /* =====================================================
     STYLES
     ===================================================== */

  function buildStyles() {
    return `
      <style>
        .umeal-admin {
          --admin-green: #356B35;
          --admin-brown: #79502F;
          --admin-burgundy: #713C45;
          --admin-white: #FFFFFF;
          color: var(--text-color, #263238);
          width: 100%;
          box-sizing: border-box;
          font-family: inherit;
        }

        .umeal-admin *,
        .umeal-admin *::before,
        .umeal-admin *::after {
          box-sizing: border-box;
        }

        .umeal-admin-header {
          background: linear-gradient(135deg, #356B35, #244B2A);
          color: white;
          border-radius: 14px;
          padding: 24px;
          margin-bottom: 20px;
        }

        .umeal-admin-header h2 {
          margin: 0 0 8px;
          font-size: 23px;
          font-weight: 750;
        }

        .umeal-admin-header p {
          margin: 0;
          opacity: .92;
          line-height: 1.6;
        }

        .umeal-admin-version {
          display: inline-block;
          margin-top: 14px;
          padding: 5px 10px;
          border: 1px solid rgba(255,255,255,.35);
          border-radius: 20px;
          font-size: 11px;
        }

        .umeal-admin-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
          gap: 14px;
          margin-bottom: 20px;
        }

        .umeal-admin-card {
          background: var(--card-bg, #fff);
          border: 1px solid var(--border-color, #e4e7e4);
          border-radius: 12px;
          padding: 18px;
          min-width: 0;
        }

        .umeal-admin-card h3 {
          margin: 0 0 12px;
          font-size: 15px;
          font-weight: 700;
        }

        .umeal-admin-stat-label {
          color: var(--muted-color, #718078);
          font-size: 12px;
          margin-bottom: 7px;
        }

        .umeal-admin-stat-value {
          font-size: 27px;
          font-weight: 800;
          color: var(--admin-green);
          overflow-wrap: anywhere;
        }

        .umeal-admin-section {
          margin-bottom: 20px;
        }

        .umeal-admin-section-title {
          font-size: 17px;
          font-weight: 750;
          margin: 0 0 12px;
        }

        .umeal-admin-info {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 12px;
        }

        .umeal-admin-info-item {
          padding: 12px;
          background: var(--surface-bg, #f7f9f7);
          border-radius: 9px;
          min-width: 0;
        }

        .umeal-admin-info-label {
          display: block;
          color: var(--muted-color, #718078);
          font-size: 11px;
          margin-bottom: 5px;
        }

        .umeal-admin-info-value {
          display: block;
          font-weight: 650;
          font-size: 13px;
          overflow-wrap: anywhere;
        }

        .umeal-admin-badge {
          display: inline-block;
          padding: 5px 9px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 700;
          background: #e6f2e7;
          color: #285b2c;
        }

        .umeal-admin-badge.brown {
          background: #f3ece5;
          color: #79502F;
        }

        .umeal-admin-badge.burgundy {
          background: #f5e9ec;
          color: #713C45;
        }

        .umeal-admin-table-wrap {
          width: 100%;
          overflow-x: auto;
        }

        .umeal-admin table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
        }

        .umeal-admin th,
        .umeal-admin td {
          padding: 12px 10px;
          text-align: left;
          border-bottom: 1px solid var(--border-color, #e4e7e4);
          vertical-align: top;
        }

        .umeal-admin th {
          background: var(--surface-bg, #f7f9f7);
          font-weight: 750;
        }

        .umeal-admin-empty {
          padding: 16px;
          text-align: center;
          color: var(--muted-color, #718078);
          background: var(--surface-bg, #f7f9f7);
          border-radius: 9px;
        }

        .umeal-admin-notice {
          padding: 14px;
          border-left: 4px solid var(--admin-brown);
          background: #f7f1eb;
          color: #5f4734;
          border-radius: 7px;
          line-height: 1.6;
          font-size: 13px;
        }

        .umeal-admin-security {
          padding: 14px;
          border-left: 4px solid var(--admin-green);
          background: #edf5ed;
          color: #285b2c;
          border-radius: 7px;
          font-size: 13px;
          line-height: 1.6;
        }

        .umeal-admin-error {
          padding: 16px;
          border-radius: 10px;
          background: #f8e9eb;
          color: #713C45;
          border: 1px solid #e9cbd1;
        }

        @media(max-width: 600px) {
          .umeal-admin-header {
            padding: 18px;
          }

          .umeal-admin-header h2 {
            font-size: 20px;
          }

          .umeal-admin-card {
            padding: 14px;
          }
        }
      </style>
    `;
  }

  /* =====================================================
     COMPOSANTS HTML
     ===================================================== */

  function renderInfoItem(label, value) {
    return `
      <div class="umeal-admin-info-item">
        <span class="umeal-admin-info-label">${escapeHTML(label)}</span>
        <span class="umeal-admin-info-value">${escapeHTML(value)}</span>
      </div>
    `;
  }

  function renderUserCard(data) {
    const user = data.user || {};
    const role = getUserRole(user);

    return `
      <div class="umeal-admin-card">
        <h3>Compte connecté</h3>

        <div class="umeal-admin-info">
          ${renderInfoItem('Nom', getUserName(user))}
          ${renderInfoItem('Adresse e-mail', getUserEmail(user))}
          ${renderInfoItem('Identifiant', getValue(user, ['id', 'user_id'], 'Non disponible'))}
          ${renderInfoItem('Rôle global', role)}
        </div>

        <p style="margin:14px 0 0">
          <span class="umeal-admin-badge ${data.superAdmin ? '' : 'brown'}">
            ${data.superAdmin ? 'Super administrateur' : 'Utilisateur authentifié'}
          </span>
        </p>
      </div>
    `;
  }

  function renderActiveOrganization(data) {
    const org = data.organization;

    if (!org) {
      return `
        <div class="umeal-admin-card">
          <h3>Organisation active</h3>
          <div class="umeal-admin-empty">
            Aucune organisation active n'est disponible dans le contexte actuel.
          </div>
        </div>
      `;
    }

    return `
      <div class="umeal-admin-card">
        <h3>Organisation active</h3>

        <div class="umeal-admin-info">
          ${renderInfoItem('Nom', getOrganizationName(org))}
          ${renderInfoItem('Identifiant', getOrganizationId(org) || 'Non disponible')}
          ${renderInfoItem('Code', getValue(org, ['code', 'organization_code'], 'Non renseigné'))}
          ${renderInfoItem('Statut', getValue(org, ['status', 'statut'], 'Non renseigné'))}
        </div>
      </div>
    `;
  }

  function renderOrganizations(data) {
    const organizations = data.organizations;

    if (!organizations.length) {
      return `
        <div class="umeal-admin-empty">
          Aucune organisation accessible n'a été retournée par le moteur central.
        </div>
      `;
    }

    return `
      <div class="umeal-admin-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Organisation</th>
              <th>Code</th>
              <th>Statut</th>
              <th>Identifiant</th>
            </tr>
          </thead>
          <tbody>
            ${organizations.map(org => `
              <tr>
                <td><strong>${escapeHTML(getOrganizationName(org))}</strong></td>
                <td>${escapeHTML(getValue(org, ['code', 'organization_code'], '—'))}</td>
                <td>${escapeHTML(getValue(org, ['status', 'statut'], 'Non renseigné'))}</td>
                <td>${escapeHTML(getOrganizationId(org) || '—')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderMemberships(data) {
    const memberships = data.memberships;

    if (!memberships.length) {
      return `
        <div class="umeal-admin-empty">
          Aucune appartenance organisationnelle n'est présente dans le profil chargé.
          Cela ne signifie pas nécessairement que le compte n'a aucun droit :
          le rôle super_admin est géré globalement.
        </div>
      `;
    }

    return `
      <div class="umeal-admin-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Organisation ID</th>
              <th>Rôle</th>
              <th>Statut</th>
              <th>Date d'adhésion</th>
            </tr>
          </thead>
          <tbody>
            ${memberships.map(item => `
              <tr>
                <td>${escapeHTML(getMembershipOrganizationId(item) || '—')}</td>
                <td><span class="umeal-admin-badge brown">${escapeHTML(getOrganizationRole(item))}</span></td>
                <td>${escapeHTML(getValue(item, ['status', 'statut'], 'Non renseigné'))}</td>
                <td>${escapeHTML(formatDate(getValue(item, ['created_at', 'joined_at'], null)))}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderRoles(data) {
    const roles = [
      {
        name: 'super_admin',
        description: 'Administration globale de la plateforme.',
        active: data.superAdmin
      },
      {
        name: 'org_admin',
        description: 'Administration d’une organisation selon les droits accordés.',
        active: data.organizationAdmin
      },
      {
        name: 'member',
        description: 'Membre d’une organisation.',
        active: false
      },
      {
        name: 'project_manager',
        description: 'Rôle fonctionnel de gestion de projet.',
        active: false
      },
      {
        name: 'meal_manager',
        description: 'Rôle fonctionnel de suivi-évaluation.',
        active: false
      },
      {
        name: 'field_officer',
        description: 'Rôle fonctionnel de terrain.',
        active: false
      },
      {
        name: 'data_officer',
        description: 'Rôle fonctionnel de gestion des données.',
        active: false
      },
      {
        name: 'viewer',
        description: 'Consultation des informations autorisées.',
        active: false
      }
    ];

    return `
      <div class="umeal-admin-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Rôle</th>
              <th>Description</th>
              <th>État du compte</th>
            </tr>
          </thead>
          <tbody>
            ${roles.map(role => `
              <tr>
                <td><strong>${escapeHTML(role.name)}</strong></td>
                <td>${escapeHTML(role.description)}</td>
                <td>
                  ${role.active
                    ? '<span class="umeal-admin-badge">Actif pour ce compte</span>'
                    : '<span class="umeal-admin-badge brown">Non confirmé</span>'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="umeal-admin-notice" style="margin-top:12px">
        Les rôles fonctionnels présentés ici sont informatifs.
        Les rôles actuellement autorisés par le schéma Supabase
        pour les profils sont <strong>super_admin</strong> et
        <strong>user</strong>, et ceux des appartenances sont
        <strong>org_admin</strong> et <strong>member</strong>.
        Aucun rôle supplémentaire n'est enregistré par ce module.
      </div>
    `;
  }

  /* =====================================================
     CONSTRUCTION DE LA PAGE
     ===================================================== */

  function buildAdministrationHTML() {
    const data = getAdministrationData();

    if (!data.user) {
      return `
        ${buildStyles()}
        <div class="umeal-admin">
          <div class="umeal-admin-error">
            <strong>Compte non disponible.</strong>
            Le moteur central n'a pas encore fourni les informations
            de l'utilisateur connecté. Vérifie la session Supabase Auth.
          </div>
        </div>
      `;
    }

    return `
      ${buildStyles()}

      <div class="umeal-admin">

        <header class="umeal-admin-header">
          <h2>Administration générale</h2>
          <p>
            Gestion et consultation des informations administratives
            de la plateforme U-MEAL PRO.
          </p>
          <span class="umeal-admin-version">
            Module Administration — Version ${VERSION}
          </span>
        </header>

        <section class="umeal-admin-grid">
          <div class="umeal-admin-card">
            <div class="umeal-admin-stat-label">Organisations accessibles</div>
            <div class="umeal-admin-stat-value">${data.organizations.length}</div>
          </div>

          <div class="umeal-admin-card">
            <div class="umeal-admin-stat-label">Appartenances chargées</div>
            <div class="umeal-admin-stat-value">${data.memberships.length}</div>
          </div>

          <div class="umeal-admin-card">
            <div class="umeal-admin-stat-label">Niveau d'administration</div>
            <div class="umeal-admin-stat-value" style="font-size:19px">
              ${data.superAdmin ? 'SUPER ADMIN' : data.organizationAdmin ? 'ORG ADMIN' : 'UTILISATEUR'}
            </div>
          </div>
        </section>

        <section class="umeal-admin-section">
          <h3 class="umeal-admin-section-title">Compte et identité</h3>
          ${renderUserCard(data)}
        </section>

        <section class="umeal-admin-section">
          <h3 class="umeal-admin-section-title">Organisation active</h3>
          ${renderActiveOrganization(data)}
        </section>

        <section class="umeal-admin-section">
          <h3 class="umeal-admin-section-title">Organisations accessibles</h3>
          <div class="umeal-admin-card">
            ${renderOrganizations(data)}
          </div>
        </section>

        <section class="umeal-admin-section">
          <h3 class="umeal-admin-section-title">Appartenances organisationnelles</h3>
          <div class="umeal-admin-card">
            ${renderMemberships(data)}
          </div>
        </section>

        <section class="umeal-admin-section">
          <h3 class="umeal-admin-section-title">Rôles et permissions</h3>
          <div class="umeal-admin-card">
            ${renderRoles(data)}
          </div>
        </section>

        <section class="umeal-admin-section">
          <h3 class="umeal-admin-section-title">Sécurité et connexion Supabase</h3>

          <div class="umeal-admin-security">
            <strong>Architecture de sécurité active</strong><br>
            L'authentification est prise en charge par le moteur central.
            Les accès aux données restent soumis aux politiques RLS de Supabase.
            Ce module ne contient aucune clé service_role et ne contourne
            aucune règle de sécurité.
          </div>
        </section>

        <section class="umeal-admin-section">
          <h3 class="umeal-admin-section-title">Fonctionnalités administratives</h3>

          <div class="umeal-admin-card">
            <div class="umeal-admin-notice">
              Les opérations de création, modification, désactivation,
              suppression d'organisations et gestion des comptes sont
              volontairement en développement dans cette version.
              Elles nécessitent des fonctions serveur et des politiques
              RLS explicitement validées avant toute activation.
            </div>
          </div>
        </section>

        <footer style="text-align:center;padding:16px;color:var(--muted-color,#718078);font-size:11px">
          U-MEAL PRO — Administration ${VERSION}
        </footer>

      </div>
    `;
  }

  /* =====================================================
     FONCTION DE RENDU COMPATIBLE AVEC LA NAVIGATION
     ===================================================== */

  function renderAdministrationPage(container) {
    try {
      const html = buildAdministrationHTML();

      if (container && typeof container === 'object') {
        container.innerHTML = html;
      }

      return html;

    } catch (error) {
      console.error(
        '[U-MEAL PRO] Erreur du module Administration :',
        error
      );

      const errorHTML = `
        ${buildStyles()}
        <div class="umeal-admin">
          <div class="umeal-admin-error">
            <strong>Erreur d'affichage du module Administration.</strong>
            <p>${escapeHTML(error && error.message ? error.message : 'Erreur inconnue')}</p>
            <p>Vérifie la console du navigateur pour obtenir les détails techniques.</p>
          </div>
        </div>
      `;

      if (container && typeof container === 'object') {
        container.innerHTML = errorHTML;
      }

      return errorHTML;
    }
  }

  /* =====================================================
     ENREGISTREMENT DES PAGES
     ===================================================== */

  UM.pages = UM.pages || {};

  UM.pages.administration = renderAdministrationPage;

  UM.pages.utilisateurs = function renderUsersPage(container) {
    const html = `
      ${buildStyles()}
      <div class="umeal-admin">
        <header class="umeal-admin-header">
          <h2>Gestion des utilisateurs</h2>
          <p>Consultation des informations disponibles sur les comptes et appartenances.</p>
          <span class="umeal-admin-version">Module Administration ${VERSION}</span>
        </header>

        <div class="umeal-admin-card">
          <h3>Informations des utilisateurs</h3>
          <div class="umeal-admin-notice">
            La gestion complète des utilisateurs, invitations,
            changements de rôle et désactivations nécessite
            des opérations sécurisées côté serveur.
            Ces opérations sont en développement.
          </div>
        </div>
      </div>
    `;

    if (container && typeof container === 'object') {
      container.innerHTML = html;
    }

    return html;
  };

  /* =====================================================
     API PUBLIQUE DU MODULE
     ===================================================== */

  UM.administration = {
    version: VERSION,
    render: renderAdministrationPage,
    getCurrentUser,
    getCurrentOrganization,
    getOrganizations,
    getMemberships,
    isSuperAdmin,
    isOrganizationAdmin,
    can,
    getData: getAdministrationData
  };

  /* =====================================================
     VERIFICATION ANTI-CONFLIT
     ===================================================== */

  if (
    UM.pages.importation &&
    typeof UM.pages.importation === 'function'
  ) {
    console.info(
      '[U-MEAL PRO] Importation conservée : administration.js ne la remplace pas.'
    );
  } else {
    console.warn(
      '[U-MEAL PRO] La page importation n’est pas enregistrée au moment du chargement.'
    );
  }

  console.info(
    '[U-MEAL PRO] Module Administration ' + VERSION + ' chargé.'
  );

})(window);

