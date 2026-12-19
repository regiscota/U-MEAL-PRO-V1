/* =========================================================
   U-MEAL PRO
   MODULE D'ADMINISTRATION GENERALE
   Version 1.0.0

   Compatible avec :
   - core.js 7.1.0
   - ui.js 3.0+
   - pages.js 5.1+
   - app.js 5.7+

   FONCTIONNALITES :
   - Tableau de bord administratif
   - Consultation des organisations
   - Consultation du compte connecté
   - Consultation des appartenances
   - Affichage des rôles et permissions
   - Identification du super administrateur
   - Isolation des organisations
   - Protection contre les opérations non autorisées

   IMPORTANT :
   Cette version est en consultation.
   Aucune création, suppression ou modification
   d'organisation ou de compte n'est simulée.
   ========================================================= */

(function () {
  'use strict';

  /* =====================================================
     1. VERIFICATION DU MOTEUR
     ===================================================== */

  const UM = window.UM;

  if (!UM) {
    console.error(
      'Administration U-MEAL PRO : moteur central absent.'
    );
    return;
  }

  if (!UM.pages) {
    UM.pages = {};
  }

  const VERSION = '1.0.0';

  /* =====================================================
     2. OUTILS DE SECURITE ET D'AFFICHAGE
     ===================================================== */

  function escapeHTML(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function text(value, fallback) {
    if (
      value === undefined ||
      value === null ||
      String(value).trim() === ''
    ) {
      return fallback || 'Non renseigné';
    }

    return String(value);
  }

  function dateFormat(value) {
    if (!value) return 'Non disponible';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Non disponible';
    }

    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  }

  function getCurrentUser() {
    return typeof UM.user === 'function'
      ? UM.user()
      : UM.state.user;
  }

  function getActiveOrganization() {
    return typeof UM.organization === 'function'
      ? UM.organization()
      : UM.state.organization;
  }

  function getOrganizations() {
    return typeof UM.organizations === 'function'
      ? UM.organizations()
      : [];
  }

  function isSuperAdmin() {
    return typeof UM.isSuper === 'function' &&
      UM.isSuper();
  }

  function isOrganizationAdmin() {
    return typeof UM.isOrgAdmin === 'function' &&
      UM.isOrgAdmin();
  }

  function hasPermission(permission) {
    return typeof UM.can === 'function' &&
      UM.can(permission);
  }

  function showNotice(message, type) {
    const colors = {
      info: '#2563eb',
      success: '#15803d',
      warning: '#b45309',
      error: '#b91c1c'
    };

    const color = colors[type || 'info'] || colors.info;

    return `
      <div style="
        padding:14px 16px;
        margin:12px 0;
        border-left:4px solid ${color};
        background:#f8fafc;
        border-radius:8px;
        color:#334155;
        font-size:13px;
        line-height:1.6;
      ">
        ${escapeHTML(message)}
      </div>
    `;
  }

  /* =====================================================
     3. STYLES DU MODULE
     ===================================================== */

  function styles() {
    return `
      <style>

        .um-admin {
          width:100%;
          color:#24352b;
          font-family:inherit;
        }

        .um-admin *,
        .um-admin *::before,
        .um-admin *::after {
          box-sizing:border-box;
        }

        .um-admin-header {
          background:linear-gradient(
            135deg,
            #356B35,
            #244c2b
          );
          color:#fff;
          padding:25px;
          border-radius:16px;
          margin-bottom:22px;
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:15px;
          flex-wrap:wrap;
        }

        .um-admin-header h2 {
          margin:0 0 7px;
          font-size:22px;
          font-weight:800;
        }

        .um-admin-header p {
          margin:0;
          opacity:.9;
          font-size:13px;
          line-height:1.6;
        }

        .um-admin-version {
          background:rgba(255,255,255,.16);
          padding:8px 13px;
          border-radius:20px;
          font-size:11px;
          font-weight:700;
        }

        .um-admin-stats {
          display:grid;
          grid-template-columns:repeat(
            auto-fit,
            minmax(180px,1fr)
          );
          gap:15px;
          margin-bottom:22px;
        }

        .um-admin-stat {
          background:#fff;
          border:1px solid #e5e7eb;
          border-radius:13px;
          padding:19px;
          box-shadow:0 3px 12px rgba(0,0,0,.035);
        }

        .um-admin-stat-label {
          font-size:12px;
          color:#64748b;
          font-weight:600;
          margin-bottom:9px;
        }

        .um-admin-stat-value {
          font-size:27px;
          font-weight:800;
          color:#356B35;
        }

        .um-admin-stat-description {
          margin-top:6px;
          font-size:11px;
          color:#94a3b8;
        }

        .um-admin-section {
          background:#fff;
          border:1px solid #e5e7eb;
          border-radius:14px;
          margin-bottom:20px;
          overflow:hidden;
        }

        .um-admin-section-header {
          padding:17px 20px;
          border-bottom:1px solid #edf0ed;
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:10px;
          flex-wrap:wrap;
        }

        .um-admin-section-header h3 {
          margin:0;
          font-size:15px;
          font-weight:800;
          color:#356B35;
        }

        .um-admin-section-body {
          padding:20px;
        }

        .um-admin-table-wrap {
          width:100%;
          overflow-x:auto;
        }

        .um-admin-table {
          width:100%;
          border-collapse:collapse;
          min-width:580px;
        }

        .um-admin-table th {
          background:#f5f8f4;
          color:#526252;
          font-size:11px;
          text-transform:uppercase;
          letter-spacing:.4px;
          padding:13px;
          text-align:left;
          white-space:nowrap;
        }

        .um-admin-table td {
          padding:13px;
          border-bottom:1px solid #edf0ed;
          font-size:12px;
          vertical-align:middle;
        }

        .um-admin-table tr:last-child td {
          border-bottom:none;
        }

        .um-admin-badge {
          display:inline-block;
          padding:5px 9px;
          border-radius:20px;
          font-size:10px;
          font-weight:800;
          white-space:nowrap;
        }

        .um-admin-badge-green {
          background:#dcfce7;
          color:#166534;
        }

        .um-admin-badge-brown {
          background:#f3e8dc;
          color:#79502F;
        }

        .um-admin-badge-burgundy {
          background:#fce7f3;
          color:#713C45;
        }

        .um-admin-badge-gray {
          background:#f1f5f9;
          color:#475569;
        }

        .um-admin-grid {
          display:grid;
          grid-template-columns:repeat(
            auto-fit,
            minmax(220px,1fr)
          );
          gap:13px;
        }

        .um-admin-info {
          background:#f8faf8;
          border:1px solid #e8eee8;
          border-radius:10px;
          padding:14px;
        }

        .um-admin-info-label {
          color:#64748b;
          font-size:11px;
          margin-bottom:7px;
          font-weight:600;
        }

        .um-admin-info-value {
          font-size:13px;
          font-weight:700;
          color:#24352b;
          overflow-wrap:anywhere;
        }

        .um-admin-actions {
          display:flex;
          gap:9px;
          flex-wrap:wrap;
        }

        .um-admin-btn {
          border:none;
          border-radius:8px;
          padding:10px 14px;
          font-size:12px;
          font-weight:700;
          cursor:pointer;
          background:#356B35;
          color:white;
        }

        .um-admin-btn:hover {
          opacity:.9;
        }

        .um-admin-btn-secondary {
          background:#79502F;
        }

        .um-admin-btn:disabled {
          opacity:.5;
          cursor:not-allowed;
        }

        .um-admin-empty {
          text-align:center;
          padding:25px 15px;
          color:#64748b;
          font-size:13px;
        }

        .um-admin-role-list {
          display:grid;
          grid-template-columns:repeat(
            auto-fit,
            minmax(180px,1fr)
          );
          gap:10px;
        }

        .um-admin-role {
          background:#fafafa;
          border:1px solid #e5e7eb;
          border-radius:9px;
          padding:12px;
        }

        .um-admin-role strong {
          display:block;
          font-size:12px;
          color:#356B35;
          margin-bottom:5px;
        }

        .um-admin-role span {
          font-size:11px;
          color:#64748b;
          line-height:1.5;
        }

        .um-admin-footer {
          text-align:center;
          padding:15px;
          color:#94a3b8;
          font-size:10px;
        }

        @media(max-width:600px) {

          .um-admin-header {
            padding:19px;
          }

          .um-admin-header h2 {
            font-size:19px;
          }

          .um-admin-section-body {
            padding:13px;
          }

          .um-admin-stat-value {
            font-size:23px;
          }

        }

      </style>
    `;
  }

  /* =====================================================
     4. CARTES STATISTIQUES
     ===================================================== */

  function statCard(label, value, description) {
    return `
      <div class="um-admin-stat">
        <div class="um-admin-stat-label">
          ${escapeHTML(label)}
        </div>

        <div class="um-admin-stat-value">
          ${escapeHTML(value)}
        </div>

        <div class="um-admin-stat-description">
          ${escapeHTML(description)}
        </div>
      </div>
    `;
  }

  /* =====================================================
     5. INFORMATIONS DU COMPTE
     ===================================================== */

  function renderUserInformation(user) {
    if (!user) {
      return showNotice(
        'Aucun utilisateur connecté.',
        'warning'
      );
    }

    const role = isSuperAdmin()
      ? 'Super administrateur'
      : isOrganizationAdmin()
        ? 'Administrateur d’organisation'
        : 'Membre';

    return `
      <div class="um-admin-grid">

        <div class="um-admin-info">
          <div class="um-admin-info-label">
            Nom complet
          </div>

          <div class="um-admin-info-value">
            ${escapeHTML(text(user.full_name))}
          </div>
        </div>

        <div class="um-admin-info">
          <div class="um-admin-info-label">
            Adresse électronique
          </div>

          <div class="um-admin-info-value">
            ${escapeHTML(text(user.email))}
          </div>
        </div>

        <div class="um-admin-info">
          <div class="um-admin-info-label">
            Identifiant utilisateur
          </div>

          <div class="um-admin-info-value">
            ${escapeHTML(text(user.id))}
          </div>
        </div>

        <div class="um-admin-info">
          <div class="um-admin-info-label">
            Niveau d'accès
          </div>

          <div class="um-admin-info-value">
            ${escapeHTML(role)}
          </div>
        </div>

        <div class="um-admin-info">
          <div class="um-admin-info-label">
            Statut du compte
          </div>

          <div class="um-admin-info-value">
            <span class="um-admin-badge um-admin-badge-green">
              ${user.active === true ? 'ACTIF' : 'NON CONFIRMÉ'}
            </span>
          </div>
        </div>

        <div class="um-admin-info">
          <div class="um-admin-info-label">
            Date de création
          </div>

          <div class="um-admin-info-value">
            ${escapeHTML(dateFormat(user.created_at))}
          </div>
        </div>

      </div>
    `;
  }

  /* =====================================================
     6. TABLEAU DES ORGANISATIONS
     ===================================================== */

  function renderOrganizations(organizations, activeOrganization) {
    if (!organizations.length) {
      return `
        <div class="um-admin-empty">
          Aucune organisation accessible pour ce compte.
        </div>
      `;
    }

    const rows = organizations.map(function (org) {
      const isActive = activeOrganization &&
        activeOrganization.id === org.id;

      return `
        <tr>

          <td>
            <strong>
              ${escapeHTML(text(org.name))}
            </strong>
          </td>

          <td>
            ${escapeHTML(text(org.code))}
          </td>

          <td>
            ${escapeHTML(text(org.country))}
          </td>

          <td>
            <span class="um-admin-badge ${
              org.active === true
                ? 'um-admin-badge-green'
                : 'um-admin-badge-gray'
            }">
              ${org.active === true ? 'Active' : 'Inactive'}
            </span>
          </td>

          <td>
            ${
              isActive
                ? '<span class="um-admin-badge um-admin-badge-brown">Organisation active</span>'
                : '<span class="um-admin-badge um-admin-badge-gray">Accessible</span>'
            }
          </td>

        </tr>
      `;
    }).join('');

    return `
      <div class="um-admin-table-wrap">

        <table class="um-admin-table">

          <thead>
            <tr>
              <th>Organisation</th>
              <th>Code</th>
              <th>Pays</th>
              <th>Statut</th>
              <th>Accès</th>
            </tr>
          </thead>

          <tbody>
            ${rows}
          </tbody>

        </table>

      </div>
    `;
  }

  /* =====================================================
     7. TABLEAU DES APPARTENANCES
     ===================================================== */

  function renderMemberships(memberships, organizations) {
    if (!memberships.length) {
      return `
        <div class="um-admin-empty">
          Aucune appartenance enregistrée dans le contexte chargé.
        </div>
      `;
    }

    const rows = memberships.map(function (membership) {
      const organization = organizations.find(function (org) {
        return org.id === membership.organization_id;
      });

      const role = text(membership.role, 'Non défini');

      return `
        <tr>

          <td>
            ${escapeHTML(
              organization
                ? organization.name
                : membership.organization_id
            )}
          </td>

          <td>
            <strong>${escapeHTML(role)}</strong>
          </td>

          <td>
            <span class="um-admin-badge ${
              membership.active === true
                ? 'um-admin-badge-green'
                : 'um-admin-badge-gray'
            }">
              ${membership.active === true ? 'Active' : 'Inactive'}
            </span>
          </td>

        </tr>
      `;
    }).join('');

    return `
      <div class="um-admin-table-wrap">

        <table class="um-admin-table">

          <thead>
            <tr>
              <th>Organisation</th>
              <th>Rôle</th>
              <th>Statut de l'appartenance</th>
            </tr>
          </thead>

          <tbody>
            ${rows}
          </tbody>

        </table>

      </div>
    `;
  }

  /* =====================================================
     8. ROLE ET PERMISSIONS
     ===================================================== */

  function renderRoles() {
    const roles = [
      {
        name: 'Super administrateur',
        description:
          'Administration générale de la plateforme et accès aux organisations autorisées.'
      },
      {
        name: 'Administrateur d’organisation',
        description:
          'Gestion des opérations autorisées dans son organisation.'
      },
      {
        name: 'Gestionnaire de projet',
        description:
          'Gestion des activités et opérations liées aux projets.'
      },
      {
        name: 'Responsable MEAL',
        description:
          'Suivi-évaluation, analyse, importation et validation selon les permissions.'
      },
      {
        name: 'Agent de terrain',
        description:
          'Saisie et mise à jour des données autorisées.'
      },
      {
        name: 'Collecteur',
        description:
          'Collecte et transmission des données autorisées.'
      },
      {
        name: 'Observateur',
        description:
          'Consultation des informations autorisées.'
      }
    ];

    return `
      <div class="um-admin-role-list">

        ${roles.map(function (role) {
          return `
            <div class="um-admin-role">
              <strong>${escapeHTML(role.name)}</strong>
              <span>${escapeHTML(role.description)}</span>
            </div>
          `;
        }).join('')}

      </div>
    `;
  }

  /* =====================================================
     9. ETAT ADMINISTRATIF
     ===================================================== */

  function renderAccessStatus() {
    const superAdmin = isSuperAdmin();
    const orgAdmin = isOrganizationAdmin();

    let status = 'Accès membre';
    let badge = 'um-admin-badge-gray';

    if (superAdmin) {
      status = 'Administration générale';
      badge = 'um-admin-badge-green';
    } else if (orgAdmin) {
      status = 'Administration organisationnelle';
      badge = 'um-admin-badge-brown';
    }

    return `
      <div class="um-admin-info">

        <div class="um-admin-info-label">
          Votre niveau d'administration
        </div>

        <div class="um-admin-info-value">
          <span class="um-admin-badge ${badge}">
            ${escapeHTML(status)}
          </span>
        </div>

      </div>
    `;
  }

  /* =====================================================
     10. ESPACE DES OPERATIONS NON ENCORE ACTIVEES
     ===================================================== */

  function renderPendingOperations() {
    return `
      <div class="um-admin-grid">

        <div class="um-admin-info">
          <div class="um-admin-info-label">
            Organisations
          </div>

          <div class="um-admin-info-value">
            <span class="um-admin-badge um-admin-badge-brown">
              Administration à connecter
            </span>
          </div>

          <p style="font-size:11px;color:#64748b;line-height:1.6;">
            La création et la modification nécessitent
            la validation des politiques RLS.
          </p>
        </div>

        <div class="um-admin-info">
          <div class="um-admin-info-label">
            Utilisateurs
          </div>

          <div class="um-admin-info-value">
            <span class="um-admin-badge um-admin-badge-brown">
              Administration à connecter
            </span>
          </div>

          <p style="font-size:11px;color:#64748b;line-height:1.6;">
            Les invitations et la gestion des comptes
            nécessitent un service sécurisé.
          </p>
        </div>

        <div class="um-admin-info">
          <div class="um-admin-info-label">
            Rôles et permissions
          </div>

          <div class="um-admin-info-value">
            <span class="um-admin-badge um-admin-badge-brown">
              Gestion à connecter
            </span>
          </div>

          <p style="font-size:11px;color:#64748b;line-height:1.6;">
            Les modifications de rôles doivent être
            contrôlées par Supabase.
          </p>
        </div>

      </div>
    `;
  }

  /* =====================================================
     11. RENDU PRINCIPAL
     ===================================================== */

  async function renderAdministrationPage() {

    if (!UM.isReady || !UM.isReady()) {
      return `
        ${styles()}

        <div class="um-admin">
          ${showNotice(
            'Le moteur U-MEAL PRO doit être initialisé avant le chargement de l’administration.',
            'warning'
          )}
        </div>
      `;
    }

    const user = getCurrentUser();

    if (!user) {
      return `
        ${styles()}

        <div class="um-admin">
          ${showNotice(
            'Vous devez être connecté pour accéder à cet espace.',
            'warning'
          )}
        </div>
      `;
    }

    const organizations = getOrganizations();
    const memberships = Array.isArray(UM.state.memberships)
      ? UM.state.memberships
      : [];

    const activeOrganization = getActiveOrganization();

    const superAdmin = isSuperAdmin();

    const activeOrganizations = organizations.filter(function (org) {
      return org.active === true;
    });

    const activeMemberships = memberships.filter(function (item) {
      return item.active === true;
    });

    const roleCount = activeMemberships.length;

    const organizationCount = organizations.length;

    const title = superAdmin
      ? 'Administration générale'
      : 'Administration organisationnelle';

    const accessMessage = superAdmin
      ? 'Vous disposez d’un accès super administrateur à la plateforme.'
      : 'Votre accès est limité aux organisations auxquelles votre compte appartient.';

    return `

      ${styles()}

      <div class="um-admin">

        <!-- EN-TETE -->

        <div class="um-admin-header">

          <div>

            <h2>
              Administration U-MEAL PRO
            </h2>

            <p>
              ${escapeHTML(title)}<br>
              ${escapeHTML(accessMessage)}
            </p>

          </div>

          <div class="um-admin-version">
            MODULE ${VERSION}
          </div>

        </div>

        <!-- STATISTIQUES -->

        <div class="um-admin-stats">

          ${statCard(
            'Organisations accessibles',
            organizationCount,
            'Organisations chargées pour ce compte'
          )}

          ${statCard(
            'Organisations actives',
            activeOrganizations.length,
            'Parmi les organisations accessibles'
          )}

          ${statCard(
            'Appartenances actives',
            roleCount,
            'Appartenances chargées pour ce compte'
          )}

          ${statCard(
            'Niveau d’accès',
            superAdmin ? 'SUPER' : 'MEMBRE',
            superAdmin
              ? 'Super administrateur'
              : 'Accès organisationnel'
          )}

        </div>

        <!-- INFORMATIONS UTILISATEUR -->

        <section class="um-admin-section">

          <div class="um-admin-section-header">

            <h3>
              Mon compte utilisateur
            </h3>

            ${renderAccessStatus()}

          </div>

          <div class="um-admin-section-body">

            ${renderUserInformation(user)}

          </div>

        </section>

        <!-- ORGANISATIONS -->

        <section class="um-admin-section">

          <div class="um-admin-section-header">

            <h3>
              Organisations accessibles
            </h3>

            <span class="um-admin-badge um-admin-badge-green">
              ${organizationCount} organisation(s)
            </span>

          </div>

          <div class="um-admin-section-body">

            ${renderOrganizations(
              organizations,
              activeOrganization
            )}

          </div>

        </section>

        <!-- APPARTENANCES -->

        <section class="um-admin-section">

          <div class="um-admin-section-header">

            <h3>
              Mes appartenances et mes rôles
            </h3>

          </div>

          <div class="um-admin-section-body">

            ${renderMemberships(
              memberships,
              organizations
            )}

          </div>

        </section>

        <!-- ROLE ET PERMISSIONS -->

        <section class="um-admin-section">

          <div class="um-admin-section-header">

            <h3>
              Référentiel des rôles U-MEAL PRO
            </h3>

          </div>

          <div class="um-admin-section-body">

            ${renderRoles()}

          </div>

        </section>

        <!-- OPERATIONS A CONNECTER -->

        <section class="um-admin-section">

          <div class="um-admin-section-header">

            <h3>
              Administration avancée
            </h3>

            <span class="um-admin-badge um-admin-badge-brown">
              En développement
            </span>

          </div>

          <div class="um-admin-section-body">

            ${showNotice(
              'Les opérations de modification sont volontairement désactivées dans cette version. Leur activation interviendra après validation des politiques de sécurité Supabase.',
              'warning'
            )}

            ${renderPendingOperations()}

          </div>

        </section>

        <!-- PIED DE PAGE -->

        <div class="um-admin-footer">

          U-MEAL PRO – SYSTÈME MEAL UNIVERSEL<br>

          UN POUR TOUS – TOUS POUR UN<br>

          Module d'administration ${VERSION}

        </div>

      </div>

    `;
  }

  /* =====================================================
     12. ENREGISTREMENT DU MODULE
     ===================================================== */

  /*
   * Le menu utilisateurs de app.js v5.7
   * peut maintenant ouvrir cet espace.
   */

  UM.pages.utilisateurs = renderAdministrationPage;

  /*
   * Alias supplémentaire pour une future entrée
   * de navigation Administration.
   */

  UM.pages.administration = renderAdministrationPage;

  /* =====================================================
     13. API DU MODULE
     ===================================================== */

  UM.administration = {

    version: VERSION,

    render: renderAdministrationPage,

    getCurrentUser: getCurrentUser,

    getOrganizations: getOrganizations,

    getMemberships: function () {
      return Array.isArray(UM.state.memberships)
        ? UM.state.memberships.slice()
        : [];
    },

    isSuperAdmin: isSuperAdmin,

    isOrganizationAdmin: isOrganizationAdmin,

    can: hasPermission

  };

  console.info(
    'U-MEAL PRO : module administration ' +
    VERSION +
    ' chargé.'
  );

})();
