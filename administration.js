/* =========================================================
   U-MEAL PRO
   MODULE D'ADMINISTRATION GENERALE
   Version 1.1.0

   Compatible avec :
   - core.js 7.1.0
   - ui.js 3.0+
   - pages.js 5.1+
   - app.js 5.8+

   CORRECTION PRINCIPALE :
   - Injection directe du contenu dans la page
   - Suppression du blocage sur "Chargement..."
   - Compatibilité avec le rendu de app.js
   - Conservation du mode consultation
   ========================================================= */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error('Administration : moteur central absent.');
    return;
  }

  if (!UM.pages) UM.pages = {};

  const VERSION = '1.1.0';

  /* =====================================================
     1. OUTILS
     ===================================================== */

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function text(value, fallback) {
    if (value == null || String(value).trim() === '') {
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
      : UM.state && UM.state.user;
  }

  function getActiveOrganization() {
    return typeof UM.organization === 'function'
      ? UM.organization()
      : UM.state && UM.state.organization;
  }

  function getOrganizations() {
    return typeof UM.organizations === 'function'
      ? UM.organizations() || []
      : [];
  }

  function getMemberships() {
    return UM.state && Array.isArray(UM.state.memberships)
      ? UM.state.memberships
      : [];
  }

  function isSuperAdmin() {
    return typeof UM.isSuper === 'function' && UM.isSuper();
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

  /*
   * IMPORTANT :
   * Cette fonction injecte réellement le HTML
   * dans l'élément transmis par app.js.
   */

  function renderInto(container, html) {
    if (container && typeof container === 'object') {
      container.innerHTML = html;
    }

    return html;
  }

  /* =====================================================
     2. STYLES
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
          background:linear-gradient(135deg,#356B35,#244c2b);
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
          grid-template-columns:repeat(auto-fit,minmax(180px,1fr));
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
          grid-template-columns:repeat(auto-fit,minmax(220px,1fr));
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

        .um-admin-empty {
          text-align:center;
          padding:25px 15px;
          color:#64748b;
          font-size:13px;
        }

        .um-admin-role-list {
          display:grid;
          grid-template-columns:repeat(auto-fit,minmax(180px,1fr));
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
          line-height:1.8;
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
     3. CARTES STATISTIQUES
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
     4. COMPTE UTILISATEUR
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
          <div class="um-admin-info-label">Nom complet</div>
          <div class="um-admin-info-value">
            ${escapeHTML(text(user.full_name))}
          </div>
        </div>

        <div class="um-admin-info">
          <div class="um-admin-info-label">Adresse électronique</div>
          <div class="um-admin-info-value">
            ${escapeHTML(text(user.email))}
          </div>
        </div>

        <div class="um-admin-info">
          <div class="um-admin-info-label">Identifiant utilisateur</div>
          <div class="um-admin-info-value">
            ${escapeHTML(text(user.id))}
          </div>
        </div>

        <div class="um-admin-info">
          <div class="um-admin-info-label">Niveau d'accès</div>
          <div class="um-admin-info-value">
            ${escapeHTML(role)}
          </div>
        </div>

        <div class="um-admin-info">
          <div class="um-admin-info-label">Statut du compte</div>
          <div class="um-admin-info-value">
            <span class="um-admin-badge ${
              user.active === true
                ? 'um-admin-badge-green'
                : 'um-admin-badge-gray'
            }">
              ${user.active === true ? 'ACTIF' : 'NON CONFIRMÉ'}
            </span>
          </div>
        </div>

        <div class="um-admin-info">
          <div class="um-admin-info-label">Date de création</div>
          <div class="um-admin-info-value">
            ${escapeHTML(dateFormat(user.created_at))}
          </div>
        </div>

      </div>
    `;
  }

  /* =====================================================
     5. ORGANISATIONS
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
          <td><strong>${escapeHTML(text(org.name))}</strong></td>
          <td>${escapeHTML(text(org.code))}</td>
          <td>${escapeHTML(text(org.country))}</td>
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
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  /* =====================================================
     6. APPARTENANCES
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
            <strong>
              ${escapeHTML(text(membership.role, 'Non défini'))}
            </strong>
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
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  /* =====================================================
     7. REFERENTIEL DES ROLES
     ===================================================== */

  function renderRoles() {
    const roles = [
      {
        name: 'Super administrateur',
        description: 'Administration générale de la plateforme et accès aux organisations autorisées.'
      },
      {
        name: 'Administrateur d’organisation',
        description: 'Gestion des opérations autorisées dans son organisation.'
      },
      {
        name: 'Gestionnaire de projet',
        description: 'Gestion des activités et opérations liées aux projets.'
      },
      {
        name: 'Responsable MEAL',
        description: 'Suivi-évaluation, analyse, importation et validation selon les permissions.'
      },
      {
        name: 'Agent de terrain',
        description: 'Saisie et mise à jour des données autorisées.'
      },
      {
        name: 'Collecteur',
        description: 'Collecte et transmission des données autorisées.'
      },
      {
        name: 'Observateur',
        description: 'Consultation des informations autorisées.'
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
     8. NIVEAU D'ACCES
     ===================================================== */

  function renderAccessStatus() {
    const superAdmin = isSuperAdmin();
    const orgAdmin = isOrganizationAdmin();

    const status = superAdmin
      ? 'Administration générale'
      : orgAdmin
        ? 'Administration organisationnelle'
        : 'Accès membre';

    const badge = superAdmin
      ? 'um-admin-badge-green'
      : orgAdmin
        ? 'um-admin-badge-brown'
        : 'um-admin-badge-gray';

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
     9. OPERATIONS EN DEVELOPPEMENT
     ===================================================== */

  function renderPendingOperations() {
    const operations = [
      {
        title: 'Organisations',
        description: 'La création et la modification nécessitent la validation des politiques RLS.'
      },
      {
        title: 'Utilisateurs',
        description: 'Les invitations et la gestion des comptes nécessitent un service sécurisé.'
      },
      {
        title: 'Rôles et permissions',
        description: 'Les modifications de rôles doivent être contrôlées par Supabase.'
      }
    ];

    return `
      <div class="um-admin-grid">
        ${operations.map(function (item) {
          return `
            <div class="um-admin-info">
              <div class="um-admin-info-label">
                ${escapeHTML(item.title)}
              </div>

              <div class="um-admin-info-value">
                <span class="um-admin-badge um-admin-badge-brown">
                  En développement
                </span>
              </div>

              <p style="font-size:11px;color:#64748b;line-height:1.6;">
                ${escapeHTML(item.description)}
              </p>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  /* =====================================================
     10. CONSTRUCTION DU CONTENU
     ===================================================== */

  function buildAdministrationHTML() {
    const user = getCurrentUser();

    if (typeof UM.isReady === 'function' && !UM.isReady()) {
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
    const memberships = getMemberships();
    const activeOrganization = getActiveOrganization();
    const superAdmin = isSuperAdmin();

    const activeOrganizations = organizations.filter(function (org) {
      return org.active === true;
    });

    const activeMemberships = memberships.filter(function (item) {
      return item.active === true;
    });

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

        <div class="um-admin-header">
          <div>
            <h2>Administration U-MEAL PRO</h2>
            <p>
              ${escapeHTML(title)}<br>
              ${escapeHTML(accessMessage)}
            </p>
          </div>

          <div class="um-admin-version">
            MODULE ${VERSION}
          </div>
        </div>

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
            activeMemberships.length,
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

        <section class="um-admin-section">
          <div class="um-admin-section-header">
            <h3>Mon compte utilisateur</h3>
            ${renderAccessStatus()}
          </div>

          <div class="um-admin-section-body">
            ${renderUserInformation(user)}
          </div>
        </section>

        <section class="um-admin-section">
          <div class="um-admin-section-header">
            <h3>Organisations accessibles</h3>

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

        <section class="um-admin-section">
          <div class="um-admin-section-header">
            <h3>Mes appartenances et mes rôles</h3>
          </div>

          <div class="um-admin-section-body">
            ${renderMemberships(memberships, organizations)}
          </div>
        </section>

        <section class="um-admin-section">
          <div class="um-admin-section-header">
            <h3>Référentiel des rôles U-MEAL PRO</h3>
          </div>

          <div class="um-admin-section-body">
            ${renderRoles()}
          </div>
        </section>

        <section class="um-admin-section">
          <div class="um-admin-section-header">
            <h3>Administration avancée</h3>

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

        <div class="um-admin-footer">
          U-MEAL PRO – SYSTÈME MEAL UNIVERSEL<br>
          UN POUR TOUS – TOUS POUR UN<br>
          Module d'administration ${VERSION}
        </div>

      </div>
    `;
  }

  /* =====================================================
     11. RENDU PRINCIPAL CORRIGE
     ===================================================== */

  /*
   * app.js transmet l'élément HTML à remplir.
   * Le module doit donc injecter le résultat dedans.
   *
   * Le retour HTML est conservé pour compatibilité.
   */

  function renderAdministrationPage(container) {
    try {
      const html = buildAdministrationHTML();

      return renderInto(container, html);

    } catch (error) {
      console.error(
        'Erreur du module Administration :',
        error
      );

      const errorHTML = `
        ${styles()}

        <div class="um-admin">
          ${showNotice(
            'Une erreur est survenue pendant le chargement du module Administration. Veuillez actualiser la page.',
            'error'
          )}
        </div>
      `;

      return renderInto(container, errorHTML);
    }
  }

  /* =====================================================
     12. ENREGISTREMENT DU MODULE
     ===================================================== */

  UM.pages.utilisateurs = renderAdministrationPage;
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
      return getMemberships().slice();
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
