/* =========================================================
   U-MEAL PRO
   MODULE D'ADMINISTRATION GENERALE
   Version 1.1.0

   Compatible :
   - core.js 7.1.0+
   - pages.js 5.1+
   - app.js 5.8+
   - Supabase Auth
   - Supabase PostgreSQL avec RLS

   FONCTIONS :
   - Tableau de bord administratif
   - Consultation du compte connecté
   - Consultation des organisations
   - Consultation des appartenances
   - Consultation des rôles et permissions
   - Vérification des accès
   - Protection des données multi-organisations

   SECURITE :
   - Aucune modification directe des données Supabase
   - Aucune désactivation des politiques RLS
   - Respect des permissions définies dans core.js
   - Aucune modification du module importation.js
   - Aucun remplacement de UM.importEngine
   ========================================================= */

(function (window) {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error(
      '[U-MEAL PRO Administration] core.js doit être chargé avant administration.js.'
    );
    return;
  }

  const VERSION = '1.1.0';

  /* =====================================================
     INITIALISATION
     ===================================================== */

  UM.pages = UM.pages || {};

  const MODULE_NAME = 'Administration';

  const ROLE_LABELS = {
    super_admin: 'Super administrateur',
    org_admin: 'Administrateur organisation',
    project_manager: 'Responsable de projet',
    meal_manager: 'Responsable MEAL',
    field_officer: 'Agent terrain',
    collector: 'Collecteur de données',
    data_officer: 'Gestionnaire de données',
    viewer: 'Observateur',
    member: 'Membre',
    user: 'Utilisateur'
  };

  const STATUS_LABELS = {
    active: 'Actif',
    inactive: 'Inactif',
    pending: 'En attente',
    suspended: 'Suspendu',
    ongoing: 'En cours',
    completed: 'Terminé',
    archived: 'Archivé'
  };

  const escapeHTML = function (value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  };

  const safeValue = function (value, fallback) {
    if (
      value === undefined ||
      value === null ||
      String(value).trim() === ''
    ) {
      return fallback || 'Non renseigné';
    }

    return String(value);
  };

  const formatDate = function (value) {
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
  };

  const roleLabel = function (role) {
    if (!role) return 'Non défini';

    return ROLE_LABELS[role] || String(role);
  };

  const statusLabel = function (status) {
    if (!status) return 'Non renseigné';

    return STATUS_LABELS[status] || String(status);
  };

  const getState = function () {
    return UM.state && typeof UM.state === 'object'
      ? UM.state
      : {};
  };

  const getCurrentUser = function () {
    let user = null;

    try {
      if (typeof UM.user === 'function') {
        user = UM.user();
      }
    } catch (error) {
      console.warn(
        '[Administration] Impossible de récupérer UM.user().',
        error
      );
    }

    if (!user) {
      const state = getState();
      user = state.user || state.profile || null;
    }

    return user || {};
  };

  const getCurrentOrganization = function () {
    let organization = null;

    try {
      if (typeof UM.organization === 'function') {
        organization = UM.organization();
      }
    } catch (error) {
      console.warn(
        '[Administration] Impossible de récupérer UM.organization().',
        error
      );
    }

    if (!organization) {
      const state = getState();

      organization =
        state.organization ||
        state.currentOrganization ||
        null;
    }

    return organization || null;
  };

  const isSuperAdmin = function () {
    try {
      if (typeof UM.isSuper === 'function') {
        return UM.isSuper() === true;
      }
    } catch (error) {
      console.warn('[Administration] Vérification super_admin impossible.', error);
    }

    const user = getCurrentUser();

    return (
      user.global_role === 'super_admin' ||
      user.platform_role === 'super_admin' ||
      user.role === 'super_admin'
    );
  };

  const isOrganizationAdmin = function (organizationId) {
    try {
      if (typeof UM.isOrgAdmin === 'function') {
        return UM.isOrgAdmin(organizationId) === true;
      }
    } catch (error) {
      console.warn(
        '[Administration] Vérification org_admin impossible.',
        error
      );
    }

    const state = getState();
    const memberships = Array.isArray(state.memberships)
      ? state.memberships
      : [];

    return memberships.some(function (membership) {
      return (
        membership &&
        membership.organization_id === organizationId &&
        membership.role === 'org_admin' &&
        membership.status !== 'inactive'
      );
    });
  };

  const can = function (permission, organizationId) {
    try {
      if (typeof UM.can === 'function') {
        return UM.can(permission, organizationId) === true;
      }
    } catch (error) {
      console.warn(
        '[Administration] Vérification permission impossible.',
        error
      );
    }

    return false;
  };

  const getOrganizations = function () {
    let organizations = [];

    try {
      if (typeof UM.organizations === 'function') {
        const result = UM.organizations();

        if (Array.isArray(result)) {
          organizations = result;
        }
      }
    } catch (error) {
      console.warn(
        '[Administration] Lecture des organisations impossible.',
        error
      );
    }

    const state = getState();

    if (
      organizations.length === 0 &&
      Array.isArray(state.organizations)
    ) {
      organizations = state.organizations;
    }

    const currentOrganization = getCurrentOrganization();

    if (
      organizations.length === 0 &&
      currentOrganization
    ) {
      organizations = [currentOrganization];
    }

    return organizations.filter(Boolean);
  };

  const getMemberships = function () {
    const state = getState();

    if (Array.isArray(state.memberships)) {
      return state.memberships.filter(Boolean);
    }

    return [];
  };

  const getOrganizationName = function (organizationId) {
    const organizations = getOrganizations();

    const organization = organizations.find(function (item) {
      return (
        item &&
        (
          item.id === organizationId ||
          item.organization_id === organizationId
        )
      );
    });

    return organization
      ? safeValue(
          organization.name ||
          organization.organization_name,
          'Organisation sans nom'
        )
      : 'Organisation non disponible';
  };

  const getOrganizationId = function (organization) {
    if (!organization) return null;

    return organization.id ||
      organization.organization_id ||
      null;
  };

  const getUserName = function (user) {
    return (
      user.full_name ||
      user.name ||
      user.display_name ||
      user.email ||
      'Utilisateur'
    );
  };

  const getUserEmail = function (user) {
    return (
      user.email ||
      user.user_email ||
      'Adresse non renseignée'
    );
  };

  const getGlobalRole = function (user) {
    return (
      user.global_role ||
      user.platform_role ||
      user.role ||
      'user'
    );
  };

  const getCurrentMembership = function () {
    const organization = getCurrentOrganization();

    if (!organization) return null;

    const organizationId = getOrganizationId(organization);

    const memberships = getMemberships();

    return memberships.find(function (membership) {
      return (
        membership &&
        membership.organization_id === organizationId
      );
    }) || null;
  };

  /* =====================================================
     STYLES DU MODULE
     ===================================================== */

  const styles = `
    .um-admin {
      width: 100%;
      color: var(--text-primary, #263238);
      font-family: inherit;
    }

    .um-admin * {
      box-sizing: border-box;
    }

    .um-admin-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 16px;
      margin-bottom: 24px;
    }

    .um-admin-heading h2 {
      margin: 0 0 6px;
      font-size: 23px;
      font-weight: 750;
      color: var(--text-primary, #263238);
    }

    .um-admin-heading p {
      margin: 0;
      color: var(--text-secondary, #6b7280);
      font-size: 13px;
    }

    .um-admin-version {
      display: inline-flex;
      align-items: center;
      padding: 7px 12px;
      border-radius: 20px;
      background: #edf4ed;
      color: #356b35;
      font-size: 11px;
      font-weight: 700;
    }

    .um-admin-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
      margin-bottom: 22px;
    }

    .um-admin-stat {
      padding: 18px;
      background: var(--card-bg, #ffffff);
      border: 1px solid var(--border-color, #e5e7eb);
      border-radius: 13px;
      min-width: 0;
    }

    .um-admin-stat-label {
      font-size: 12px;
      color: var(--text-secondary, #6b7280);
      margin-bottom: 9px;
    }

    .um-admin-stat-value {
      font-size: 25px;
      font-weight: 800;
      color: var(--text-primary, #263238);
      overflow-wrap: anywhere;
    }

    .um-admin-stat-note {
      font-size: 11px;
      color: var(--text-secondary, #6b7280);
      margin-top: 6px;
    }

    .um-admin-section {
      background: var(--card-bg, #ffffff);
      border: 1px solid var(--border-color, #e5e7eb);
      border-radius: 13px;
      margin-bottom: 20px;
      overflow: hidden;
    }

    .um-admin-section-header {
      padding: 16px 19px;
      border-bottom: 1px solid var(--border-color, #e5e7eb);
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }

    .um-admin-section-header h3 {
      margin: 0;
      font-size: 15px;
      font-weight: 750;
    }

    .um-admin-section-body {
      padding: 18px;
    }

    .um-admin-info-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }

    .um-admin-info {
      padding: 13px;
      border-radius: 9px;
      background: var(--surface-bg, #f8faf9);
      min-width: 0;
    }

    .um-admin-info-label {
      display: block;
      font-size: 11px;
      color: var(--text-secondary, #6b7280);
      margin-bottom: 6px;
    }

    .um-admin-info-value {
      display: block;
      font-size: 13px;
      font-weight: 650;
      overflow-wrap: anywhere;
    }

    .um-admin-table-wrap {
      width: 100%;
      overflow-x: auto;
    }

    .um-admin-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 580px;
    }

    .um-admin-table th,
    .um-admin-table td {
      padding: 13px 15px;
      text-align: left;
      border-bottom: 1px solid var(--border-color, #e5e7eb);
      font-size: 12px;
    }

    .um-admin-table th {
      background: var(--surface-bg, #f8faf9);
      color: var(--text-secondary, #6b7280);
      font-weight: 750;
    }

    .um-admin-table tr:last-child td {
      border-bottom: none;
    }

    .um-admin-badge {
      display: inline-flex;
      align-items: center;
      padding: 5px 9px;
      border-radius: 20px;
      background: #edf4ed;
      color: #356b35;
      font-size: 10px;
      font-weight: 750;
      white-space: nowrap;
    }

    .um-admin-badge.brown {
      background: #f5eee8;
      color: #79502f;
    }

    .um-admin-badge.burgundy {
      background: #f5ecee;
      color: #713c45;
    }

    .um-admin-empty {
      padding: 24px 16px;
      text-align: center;
      color: var(--text-secondary, #6b7280);
      font-size: 13px;
    }

    .um-admin-notice {
      padding: 14px 16px;
      border-radius: 10px;
      background: #edf4ed;
      border-left: 4px solid #356b35;
      color: #355b35;
      font-size: 12px;
      line-height: 1.6;
      margin-bottom: 20px;
    }

    .um-admin-warning {
      padding: 14px 16px;
      border-radius: 10px;
      background: #f5eee8;
      border-left: 4px solid #79502f;
      color: #68462c;
      font-size: 12px;
      line-height: 1.6;
      margin-bottom: 20px;
    }

    .um-admin-permission {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 12px 0;
      border-bottom: 1px solid var(--border-color, #e5e7eb);
      font-size: 12px;
    }

    .um-admin-permission:last-child {
      border-bottom: none;
    }

    .um-admin-footer {
      padding: 14px;
      text-align: center;
      font-size: 10px;
      color: var(--text-secondary, #6b7280);
    }

    @media (max-width: 900px) {
      .um-admin-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 560px) {
      .um-admin-heading h2 {
        font-size: 20px;
      }

      .um-admin-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 9px;
      }

      .um-admin-stat {
        padding: 13px;
      }

      .um-admin-stat-value {
        font-size: 21px;
      }

      .um-admin-info-grid {
        grid-template-columns: 1fr;
      }

      .um-admin-section-body {
        padding: 13px;
      }
    }
  `;

  /* =====================================================
     COMPOSANTS HTML
     ===================================================== */

  const statCard = function (label, value, note) {
    return `
      <div class="um-admin-stat">
        <div class="um-admin-stat-label">
          ${escapeHTML(label)}
        </div>
        <div class="um-admin-stat-value">
          ${escapeHTML(value)}
        </div>
        <div class="um-admin-stat-note">
          ${escapeHTML(note || '')}
        </div>
      </div>
    `;
  };

  const infoItem = function (label, value) {
    return `
      <div class="um-admin-info">
        <span class="um-admin-info-label">
          ${escapeHTML(label)}
        </span>
        <span class="um-admin-info-value">
          ${escapeHTML(value)}
        </span>
      </div>
    `;
  };

  const section = function (title, content) {
    return `
      <section class="um-admin-section">
        <div class="um-admin-section-header">
          <h3>${escapeHTML(title)}</h3>
        </div>
        <div class="um-admin-section-body">
          ${content}
        </div>
      </section>
    `;
  };

  const emptyMessage = function (message) {
    return `
      <div class="um-admin-empty">
        ${escapeHTML(message)}
      </div>
    `;
  };

  /* =====================================================
     AFFICHAGE DU COMPTE
     ===================================================== */

  const renderAccount = function () {
    const user = getCurrentUser();
    const organization = getCurrentOrganization();
    const membership = getCurrentMembership();

    const globalRole = getGlobalRole(user);

    const organizationName = organization
      ? safeValue(
          organization.name ||
          organization.organization_name,
          'Organisation sans nom'
        )
      : 'Aucune organisation sélectionnée';

    const organizationRole = membership
      ? roleLabel(membership.role)
      : (
          isSuperAdmin()
            ? 'Accès super administrateur'
            : 'Aucune appartenance disponible'
        );

    const content = `
      <div class="um-admin-info-grid">
        ${infoItem('Nom complet', getUserName(user))}
        ${infoItem('Adresse e-mail', getUserEmail(user))}
        ${infoItem('Rôle global', roleLabel(globalRole))}
        ${infoItem('Rôle dans l’organisation', organizationRole)}
        ${infoItem('Organisation active', organizationName)}
        ${infoItem(
          'Identifiant utilisateur',
          safeValue(user.id || user.user_id, 'Non disponible')
        )}
        ${infoItem(
          'Statut du compte',
          statusLabel(user.status || 'active')
        )}
        ${infoItem(
          'Date de création',
          formatDate(user.created_at)
        )}
      </div>
    `;

    return section('Compte connecté', content);
  };

  /* =====================================================
     AFFICHAGE DES ORGANISATIONS
     ===================================================== */

  const renderOrganizations = function () {
    const organizations = getOrganizations();
    const superAdmin = isSuperAdmin();

    if (!organizations.length) {
      return section(
        'Organisations accessibles',
        emptyMessage(
          'Aucune organisation disponible dans les données actuellement chargées.'
        )
      );
    }

    const rows = organizations.map(function (organization) {
      const id = getOrganizationId(organization);

      const name = safeValue(
        organization.name ||
        organization.organization_name,
        'Organisation sans nom'
      );

      const code = safeValue(
        organization.code ||
        organization.organization_code,
        'Non renseigné'
      );

      const status = statusLabel(organization.status);

      const admin = superAdmin ||
        isOrganizationAdmin(id);

      return `
        <tr>
          <td>
            <strong>${escapeHTML(name)}</strong>
          </td>
          <td>${escapeHTML(code)}</td>
          <td>
            <span class="um-admin-badge">
              ${escapeHTML(status)}
            </span>
          </td>
          <td>
            <span class="um-admin-badge ${
              admin ? '' : 'brown'
            }">
              ${admin ? 'Administration' : 'Consultation'}
            </span>
          </td>
        </tr>
      `;
    }).join('');

    return section(
      'Organisations accessibles',
      `
        <div class="um-admin-table-wrap">
          <table class="um-admin-table">
            <thead>
              <tr>
                <th>Organisation</th>
                <th>Code</th>
                <th>Statut</th>
                <th>Accès</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `
    );
  };

  /* =====================================================
     AFFICHAGE DES APPARTENANCES
     ===================================================== */

  const renderMemberships = function () {
    const memberships = getMemberships();

    if (!memberships.length) {
      const message = isSuperAdmin()
        ? 'Aucune appartenance organisationnelle chargée pour ce compte super administrateur. Son rôle global est consulté séparément.'
        : 'Aucune appartenance organisationnelle disponible dans les données chargées.';

      return section(
        'Appartenances et rôles',
        emptyMessage(message)
      );
    }

    const rows = memberships.map(function (membership) {
      const organizationName = getOrganizationName(
        membership.organization_id
      );

      return `
        <tr>
          <td>${escapeHTML(organizationName)}</td>
          <td>
            <span class="um-admin-badge">
              ${escapeHTML(roleLabel(membership.role))}
            </span>
          </td>
          <td>
            ${escapeHTML(statusLabel(membership.status || 'active'))}
          </td>
          <td>
            ${escapeHTML(formatDate(membership.created_at))}
          </td>
        </tr>
      `;
    }).join('');

    return section(
      'Appartenances et rôles',
      `
        <div class="um-admin-table-wrap">
          <table class="um-admin-table">
            <thead>
              <tr>
                <th>Organisation</th>
                <th>Rôle</th>
                <th>Statut</th>
                <th>Date d’appartenance</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `
    );
  };

  /* =====================================================
     AFFICHAGE DES PERMISSIONS
     ===================================================== */

  const renderPermissions = function () {
    const organization = getCurrentOrganization();
    const organizationId = getOrganizationId(organization);

    const permissions = [
      {
        key: 'view',
        label: 'Consultation des données'
      },
      {
        key: 'create',
        label: 'Création de données'
      },
      {
        key: 'update',
        label: 'Modification de données'
      },
      {
        key: 'delete',
        label: 'Suppression de données'
      },
      {
        key: 'manage_users',
        label: 'Gestion des utilisateurs'
      },
      {
        key: 'manage_organization',
        label: 'Administration de l’organisation'
      }
    ];

    const rows = permissions.map(function (permission) {
      const allowed = isSuperAdmin() ||
        (
          organizationId &&
          can(permission.key, organizationId)
        );

      return `
        <div class="um-admin-permission">
          <span>${escapeHTML(permission.label)}</span>
          <span class="um-admin-badge ${
            allowed ? '' : 'burgundy'
          }">
            ${allowed ? 'Autorisé' : 'Non accordé'}
          </span>
        </div>
      `;
    }).join('');

    return section(
      'Droits et permissions',
      `
        <div>
          ${rows}
        </div>
        <p style="
          margin:14px 0 0;
          font-size:11px;
          color:var(--text-secondary,#6b7280);
          line-height:1.6;
        ">
          Les droits affichés sont issus des vérifications disponibles
          dans le moteur central. Les politiques RLS de Supabase
          restent la protection effective des données côté serveur.
        </p>
      `
    );
  };

  /* =====================================================
     ETAT DE SECURITE
     ===================================================== */

  const renderSecurity = function () {
    const user = getCurrentUser();
    const organization = getCurrentOrganization();

    const authAvailable = !!(
      user &&
      (user.id || user.user_id)
    );

    const organizationAvailable = !!organization;

    const superAdmin = isSuperAdmin();

    const content = `
      <div class="um-admin-info-grid">
        ${infoItem(
          'Session utilisateur',
          authAvailable ? 'Utilisateur identifié' : 'Identification non confirmée'
        )}
        ${infoItem(
          'Organisation active',
          organizationAvailable ? 'Organisation sélectionnée' : 'Aucune organisation sélectionnée'
        )}
        ${infoItem(
          'Niveau global',
          superAdmin ? 'Super administrateur' : 'Utilisateur standard'
        )}
        ${infoItem(
          'Protection des données',
          'Politiques RLS Supabase'
        )}
        ${infoItem(
          'Gestion des accès',
          'Moteur central U-MEAL PRO'
        )}
        ${infoItem(
          'Version administration',
          VERSION
        )}
      </div>
    `;

    return section('Sécurité et accès', content);
  };

  /* =====================================================
     TABLEAU DE BORD ADMINISTRATIF
     ===================================================== */

  const renderAdministrationPage = function () {
    const organizations = getOrganizations();
    const memberships = getMemberships();
    const user = getCurrentUser();

    const organizationCount = organizations.length;
    const membershipCount = memberships.length;

    const role = getGlobalRole(user);

    const accessLabel = isSuperAdmin()
      ? 'Accès global'
      : (
          getCurrentOrganization()
            ? 'Accès organisation'
            : 'Accès limité'
        );

    const html = `
      <div class="um-admin">

        <style>${styles}</style>

        <div class="um-admin-header">
          <div class="um-admin-heading">
            <h2>Administration générale</h2>
            <p>
              Gestion et contrôle des accès de la plateforme U-MEAL PRO.
            </p>
          </div>

          <span class="um-admin-version">
            Version ${VERSION}
          </span>
        </div>

        <div class="um-admin-notice">
          <strong>Administration sécurisée.</strong>
          Ce module présente les informations accessibles au compte
          connecté. Les opérations sensibles restent soumises aux
          autorisations du moteur central et aux politiques RLS
          de Supabase.
        </div>

        <div class="um-admin-grid">
          ${statCard(
            'Organisations accessibles',
            organizationCount,
            'Organisations actuellement chargées'
          )}

          ${statCard(
            'Appartenances chargées',
            membershipCount,
            'Relations organisationnelles disponibles'
          )}

          ${statCard(
            'Rôle global',
            roleLabel(role),
            'Rôle du compte connecté'
          )}

          ${statCard(
            'Niveau d’accès',
            accessLabel,
            'Droits déterminés par le moteur central'
          )}
        </div>

        ${renderAccount()}

        ${renderOrganizations()}

        ${renderMemberships()}

        ${renderPermissions()}

        ${renderSecurity()}

        <div class="um-admin-warning">
          <strong>Important :</strong>
          les données présentées dépendent des informations chargées
          par core.js et des autorisations du compte connecté.
          Une information absente de l’affichage ne signifie pas
          nécessairement qu’elle n’existe pas dans Supabase.
        </div>

        <div class="um-admin-footer">
          U-MEAL PRO · Administration générale · Version ${VERSION}
        </div>

      </div>
    `;

    return html;
  };

  /* =====================================================
     ENREGISTREMENT DES PAGES
     ===================================================== */

  UM.pages.utilisateurs = renderAdministrationPage;
  UM.pages.administration = renderAdministrationPage;

  /* =====================================================
     API PUBLIQUE DU MODULE
     ===================================================== */

  UM.administration = {
    version: VERSION,

    render: renderAdministrationPage,

    getCurrentUser: getCurrentUser,

    getCurrentOrganization: getCurrentOrganization,

    getOrganizations: getOrganizations,

    getMemberships: getMemberships,

    isSuperAdmin: isSuperAdmin,

    isOrganizationAdmin: isOrganizationAdmin,

    can: can,

    getOrganizationName: getOrganizationName,

    getGlobalRole: function () {
      return getGlobalRole(getCurrentUser());
    },

    getCurrentMembership: getCurrentMembership
  };

  /* =====================================================
     CONTROLES DE NON-INTERFERENCE
     ===================================================== */

  if (UM.pages.importation) {
    console.info(
      '[U-MEAL PRO Administration] Module importation.js préservé.'
    );
  } else {
    console.warn(
      '[U-MEAL PRO Administration] UM.pages.importation n’est pas encore enregistré. Vérifier le chargement de importation.js.'
    );
  }

  if (UM.importEngine) {
    console.info(
      '[U-MEAL PRO Administration] Moteur d’importation préservé :',
      UM.importEngine.version || 'version non renseignée'
    );
  }

  console.info(
    '[U-MEAL PRO] Administration générale version ' +
    VERSION +
    ' chargée.'
  );

})(window);
