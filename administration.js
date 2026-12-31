
/* =========================================================
   U-MEAL PRO V1
   MODULE D'ADMINISTRATION GENERALE
   VERSION 1.4.5

   Compatible :
   - core.js 7.3.5+
   - app.js
   - Supabase Auth / PostgreSQL
   - Supabase Edge Function super-api

   Corrections 1.4.4 :
   - Protection contre les rendus asynchrones obsolètes
   - Normalisation des organisations
   - Sécurisation des appels super-api
   - Messages de succès conservés après actualisation
   - Fermeture des modales limitée au module
   - Gestion sécurisée de l'affichage des identifiants
   - Conservation des fonctionnalités existantes

   Corrections 1.4.5 :
   - Fusion du profil UM.state.profile et de UM.user()
   - Récupération fiable du rôle global super_admin
   - Récupération des appartenances depuis les organisations accessibles
   - Normalisation de l'affichage du statut des organisations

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

  const VERSION = '1.4.5';
  const EDGE_FUNCTION = 'super-api';

  UM.pages = UM.pages || {};

  let currentData = {
    profiles: [],
    memberships: []
  };

  let currentContainer = null;
  let actionInProgress = false;
  let renderSequence = 0;
  let pendingSuccessMessage = null;

  const boundActionContainers = new WeakSet();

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
      const state = UM.state || {};

      const sessionUser = typeof UM.user === 'function'
        ? UM.user()
        : {};

      const profile = state.profile || {};

      return {
        ...(sessionUser || {}),
        ...profile,

        id:
          profile.id ||
          (sessionUser && sessionUser.id) ||
          null,

        full_name:
          profile.full_name ||
          profile.name ||
          (sessionUser && sessionUser.full_name) ||
          (sessionUser && sessionUser.name) ||
          '',

        global_role:
          profile.global_role ||
          (sessionUser && sessionUser.global_role) ||
          'user'
      };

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
      const result = typeof UM.organizations === 'function'
        ? UM.organizations()
        : [];

      return Array.isArray(result) ? result : [];

    } catch (_) {
      return [];
    }
  }

  function getMemberships() {
    const state = UM.state || {};

    if (
      Array.isArray(state.memberships) &&
      state.memberships.length > 0
    ) {
      return state.memberships;
    }

    // Repli sur les appartenances déjà exposées par les organisations
    // accessibles, sans requête supplémentaire.
    return getOrganizations()
      .filter(org =>
        org && (
          org.membership_role ||
          org.organization_role ||
          org.role
        )
      )
      .map(org => ({
        organization_id:
          org.id ||
          org.organization_id ||
          null,

        role:
          org.membership_role ||
          org.organization_role ||
          org.role,

        active: org.active !== false
      }));
  }

  function isSuperAdmin() {
    const user = getUser();

    if (
      user &&
      String(user.global_role || '').toLowerCase() === 'super_admin'
    ) {
      return true;
    }

    try {
      return typeof UM.isSuper === 'function' &&
        UM.isSuper() === true;

    } catch (_) {
      return false;
    }
  }

  function getOrganizationStatus(org) {
    if (!org) return 'Non renseigné';

    if (org.status) return String(org.status);

    if (org.active === true) return 'Actif';

    if (org.active === false) return 'Inactif';

    return 'Non renseigné';
  }

  function getSupabaseClient() {
    if (typeof UM.getSupabase === 'function') {
      const client = UM.getSupabase();

      if (client) return client;
    }

    if (UM.state && UM.state.supabase) {
      return UM.state.supabase;
    }

    throw new Error('Client Supabase indisponible.');
  }

  function getRole(profile) {
    return profile && profile.global_role
      ? profile.global_role
      : 'user';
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

    return Number.isNaN(date.getTime())
      ? 'Non renseignée'
      : date.toLocaleDateString('fr-FR');
  }

  function statusBadge(value) {
    return value === true
      ? '<span class="adm-badge adm-active">Actif</span>'
      : '<span class="adm-badge adm-inactive">Inactif</span>';
  }

  function notify(message, type) {
    const root = currentContainer;

    if (!root) {
      window.alert(message);
      return;
    }

    const previous = root.querySelector(
      '.adm-notice, .adm-alert'
    );

    if (previous) previous.remove();

    const box = document.createElement('div');

    box.className = type === 'error'
      ? 'adm-alert'
      : 'adm-notice';

    box.textContent = message;

    const application = root.querySelector(
      '.umeal-administration'
    );

    if (application) {
      application.prepend(box);
    } else {
      root.prepend(box);
    }
  }

  function requireSuperAdmin() {
    if (!isSuperAdmin()) {
      throw new Error(
        'Cette opération est réservée au super administrateur.'
      );
    }

    const user = getUser();

    if (!user || !user.id) {
      throw new Error('Session utilisateur invalide.');
    }
  }

  function setSuccessMessage(message) {
    pendingSuccessMessage = message || null;
  }

  function displayPendingMessage() {
    if (!pendingSuccessMessage) return;

    const message = pendingSuccessMessage;
    pendingSuccessMessage = null;

    notify(message, 'success');
  }

  /* =====================================================
     DIAGNOSTIC EDGE FUNCTION
     ===================================================== */

  async function extractFunctionError(error) {
    let message = error && error.message
      ? error.message
      : 'Erreur inconnue lors de l’appel à super-api.';

    const context = error && error.context;

    if (context) {
      try {
        if (typeof context.clone === 'function') {
          const response = context.clone();

          let body = null;

          try {
            body = await response.json();
          } catch (_) {
            try {
              body = await response.text();
            } catch (_) {}
          }

          if (body && typeof body === 'object') {
            message =
              body.error ||
              body.message ||
              body.msg ||
              message;

          } else if (
            typeof body === 'string' &&
            body.trim()
          ) {
            message = body;
          }

          if (response.status) {
            message =
              'HTTP ' + response.status + ' : ' + message;
          }

        } else if (context.status) {
          message =
            'HTTP ' + context.status + ' : ' + message;
        }

      } catch (parseError) {
        console.warn(
          '[U-MEAL PRO] Impossible de lire la réponse Edge Function.',
          parseError
        );
      }
    }

    if (
      /failed to send a request/i.test(message) ||
      /failed to fetch/i.test(message) ||
      /networkerror/i.test(message)
    ) {
      message =
        'Impossible de joindre super-api. Vérifie le déploiement ' +
        'de la fonction, son URL, les paramètres CORS et la connexion ' +
        'réseau. Détail : ' + message;
    }

    return message;
  }

  /* =====================================================
     APPELS EDGE FUNCTION
     ===================================================== */

  async function executeAdminAction(action, payload) {
    requireSuperAdmin();

    if (actionInProgress) {
      throw new Error('Une opération est déjà en cours.');
    }

    if (!action || typeof action !== 'string') {
      throw new Error('Action administrative invalide.');
    }

    actionInProgress = true;

    try {
      const client = getSupabaseClient();

      if (
        !client.functions ||
        typeof client.functions.invoke !== 'function'
      ) {
        throw new Error(
          'Le service Supabase Edge Functions est indisponible.'
        );
      }

      console.info(
        '[U-MEAL PRO] Appel super-api :',
        action
      );

      const safePayload = payload &&
        typeof payload === 'object' &&
        !Array.isArray(payload)
        ? payload
        : {};

      const result = await client.functions.invoke(
        EDGE_FUNCTION,
        {
          body: {
            ...safePayload,
            action: action
          }
        }
      );

      if (result.error) {
        const details = await extractFunctionError(
          result.error
        );

        console.error(
          '[U-MEAL PRO] Erreur super-api :',
          result.error
        );

        throw new Error(details);
      }

      if (!result.data) {
        throw new Error(
          'super-api n’a retourné aucune réponse.'
        );
      }

      if (result.data.success === false) {
        throw new Error(
          result.data.error ||
          result.data.message ||
          'L’opération a échoué.'
        );
      }

      return result.data;

    } catch (error) {
      console.error(
        '[U-MEAL PRO] Diagnostic action administrative :',
        error
      );

      throw error;

    } finally {
      actionInProgress = false;
    }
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
        }

        .adm-input,
        .adm-select,
        .adm-textarea {
          width:100%;
          padding:11px 12px;
          border:1px solid var(--border-color,#ddd);
          border-radius:8px;
          background:var(--card-bg,#fff);
          color:var(--text-color,#263238);
          font:inherit;
          margin-top:5px;
        }

        .adm-field {
          margin-bottom:14px;
        }

        .adm-field label {
          font-size:13px;
          font-weight:700;
          display:block;
        }

        .adm-button {
          border:0;
          border-radius:8px;
          padding:10px 14px;
          background:#356B35;
          color:white;
          cursor:pointer;
          font-weight:700;
          font-size:12px;
        }

        .adm-button:hover {
          background:#244B2A;
        }

        .adm-button:disabled {
          opacity:.5;
          cursor:not-allowed;
        }

        .adm-button-secondary {
          background:#79502F;
        }

        .adm-button-secondary:hover {
          background:#5c3b23;
        }

        .adm-button-danger {
          background:#713C45;
        }

        .adm-button-danger:hover {
          background:#542c33;
        }

        .adm-button-light {
          background:#edf2ed;
          color:#356B35;
          border:1px solid #cbd9cb;
        }

        .adm-actions {
          display:flex;
          flex-wrap:wrap;
          gap:6px;
          min-width:160px;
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

        .adm-notice {
          padding:13px;
          border-radius:8px;
          background:#edf5ed;
          color:#285b2c;
          line-height:1.5;
          margin-bottom:12px;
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
          overflow-wrap:anywhere;
        }

        .adm-modal {
          position:fixed;
          inset:0;
          z-index:99999;
          display:flex;
          align-items:center;
          justify-content:center;
          padding:16px;
          background:rgba(0,0,0,.58);
        }

        .adm-modal-content {
          width:min(100%,520px);
          max-height:90vh;
          overflow-y:auto;
          background:var(--card-bg,#fff);
          color:var(--text-color,#263238);
          border-radius:14px;
          padding:22px;
          box-shadow:0 15px 45px rgba(0,0,0,.25);
        }

        .adm-modal-content h3 {
          margin-top:0;
        }

        .adm-modal-actions {
          display:flex;
          flex-wrap:wrap;
          justify-content:flex-end;
          gap:8px;
          margin-top:18px;
        }

        .adm-help {
          font-size:11px;
          color:var(--muted-color,#718078);
          line-height:1.5;
          margin-top:5px;
        }

        .adm-password {
          font-family:monospace;
          font-size:14px;
          font-weight:700;
          letter-spacing:.3px;
        }

        .adm-credential-box {
          background:#edf5ed;
          border:1px solid #cbd9cb;
          border-radius:9px;
          padding:14px;
          margin:12px 0;
        }

        .adm-credential-box label {
          display:block;
          font-size:12px;
          font-weight:700;
          margin-bottom:6px;
        }

        .adm-credential-row {
          display:flex;
          gap:8px;
          align-items:center;
        }

        .adm-credential-row input {
          flex:1;
          min-width:0;
        }

        @media(max-width:600px) {
          .adm-header { padding:18px; }
          .adm-header h2 { font-size:20px; }
          .adm-card { padding:13px; }
          .adm-modal-content { padding:17px; }
          .adm-credential-row {
            flex-direction:column;
            align-items:stretch;
          }
        }
      </style>
    `;
  }

  /* =====================================================
     REQUETES SUPABASE
     ===================================================== */

  async function loadUsers() {
    requireSuperAdmin();

    const client = getSupabaseClient();

    const profilesResult = await client
      .from('profiles')
      .select('id, full_name, global_role, active')
      .order('full_name', { ascending:true });

    if (profilesResult.error) {
      throw new Error(
        'Lecture des profils impossible : ' +
        profilesResult.error.message
      );
    }

    const membershipsResult = await client
      .from('organization_members')
      .select(
        'id, organization_id, user_id, role, active, created_at'
      )
      .order('created_at', { ascending:false });

    if (membershipsResult.error) {
      throw new Error(
        'Lecture des appartenances impossible : ' +
        membershipsResult.error.message
      );
    }

    return {
      profiles:Array.isArray(profilesResult.data)
        ? profilesResult.data
        : [],

      memberships:Array.isArray(membershipsResult.data)
        ? membershipsResult.data
        : []
    };
  }

  function buildUserRows(data) {
    return data.profiles.map(profile => ({
      ...profile,

      memberships:data.memberships.filter(item =>
        String(item.user_id) === String(profile.id)
      )
    }));
  }

  /* =====================================================
     FERMETURE DES MODALES
     ===================================================== */

  function closeModal(modal) {
    if (modal && modal.classList.contains('adm-modal')) {
      modal.remove();
      return;
    }

    document.querySelectorAll('.adm-modal').forEach(item => {
      item.remove();
    });
  }

  /* =====================================================
     MODALE GENERALE
     ===================================================== */

  function openModal(title, body, onSubmit, submitLabel) {
    closeModal();

    const modal = document.createElement('div');
    modal.className = 'adm-modal';

    modal.innerHTML = `
      <div class="adm-modal-content" role="dialog" aria-modal="true">
        <h3>${escapeHTML(title)}</h3>

        <form id="adm-modal-form">
          ${body}

          <div class="adm-modal-actions">
            <button type="button"
              class="adm-button adm-button-light"
              id="adm-modal-cancel">
              Annuler
            </button>

            <button type="submit"
              class="adm-button"
              id="adm-modal-submit">
              ${escapeHTML(submitLabel || 'Enregistrer')}
            </button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector('#adm-modal-cancel')
      .addEventListener('click', () => closeModal(modal));

    modal.addEventListener('click', event => {
      if (event.target === modal) {
        closeModal(modal);
      }
    });

    modal.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        closeModal(modal);
      }
    });

    modal.querySelector('#adm-modal-form')
      .addEventListener('submit', async event => {
        event.preventDefault();

        if (modal.dataset.submitting === 'true') return;

        modal.dataset.submitting = 'true';

        const button = modal.querySelector('#adm-modal-submit');

        button.disabled = true;
        button.textContent = 'Traitement...';

        try {
          await onSubmit(new FormData(event.target));

          if (!modal.isConnected) return;

          closeModal(modal);

          await refreshCurrentPage();

          displayPendingMessage();

        } catch (error) {
          console.error(
            '[U-MEAL PRO] Action administrative :',
            error
          );

          let message = modal.querySelector('.adm-modal-error');

          if (!message) {
            message = document.createElement('div');
            message.className = 'adm-alert adm-modal-error';
            modal.querySelector('form').prepend(message);
          }

          message.textContent =
            error.message || 'Opération impossible.';

          modal.dataset.submitting = 'false';
          button.disabled = false;
          button.textContent = submitLabel || 'Enregistrer';
        }
      });

    const firstInput = modal.querySelector('input,select');

    if (firstInput) firstInput.focus();

    return modal;
  }

  /* =====================================================
     OPTIONS ORGANISATIONS
     ===================================================== */

  function organizationOptions(selected) {
    return getOrganizations().map(org => `
      <option
        value="${escapeHTML(org.id)}"
        ${String(org.id) === String(selected || '') ? 'selected' : ''}
      >
        ${escapeHTML(
          org.name || org.organization_name || org.id
        )}
      </option>
    `).join('');
  }

  /* =====================================================
     AFFICHAGE IDENTIFIANTS TEMPORAIRES
     ===================================================== */

  function showCreatedCredentials(result) {
    if (!result || !result.temporary_password) {
      notify(
        result && result.message
          ? result.message
          : 'Compte créé. Aucun mot de passe temporaire retourné.',
        'success'
      );

      return;
    }

    const email = result.email || '';
    const password = String(result.temporary_password);

    const modal = document.createElement('div');
    modal.className = 'adm-modal';

    modal.innerHTML = `
      <div class="adm-modal-content" role="dialog" aria-modal="true">
        <h3>Compte créé avec succès</h3>

        <div class="adm-info">
          Le compte a été créé. Communique ces identifiants
          à l'utilisateur de manière sécurisée.
        </div>

        <div class="adm-credential-box">
          <label>Adresse e-mail</label>

          <input class="adm-input"
            id="adm-created-email"
            readonly>

          <label style="margin-top:12px">
            Mot de passe temporaire
          </label>

          <div class="adm-credential-row">
            <input class="adm-input adm-password"
              id="adm-created-password"
              readonly>

            <button type="button"
              class="adm-button"
              id="adm-copy-password">
              Copier
            </button>
          </div>
        </div>

        <p class="adm-help">
          Ce mot de passe est affiché maintenant.
          Conserve-le dans un endroit sécurisé.
          Ne le partage pas dans un groupe public.
        </p>

        <div class="adm-modal-actions">
          <button type="button"
            class="adm-button"
            id="adm-credentials-close">
            Fermer
          </button>
        </div>
      </div>
    `;

    modal.querySelector('#adm-created-email').value = email;

    modal.querySelector('#adm-created-password').value = password;

    document.body.appendChild(modal);

    modal.querySelector('#adm-credentials-close')
      .addEventListener('click', () => closeModal(modal));

    modal.addEventListener('click', event => {
      if (event.target === modal) closeModal(modal);
    });

    modal.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeModal(modal);
    });

    modal.querySelector('#adm-copy-password')
      .addEventListener('click', async () => {
        const button = modal.querySelector('#adm-copy-password');

        try {
          if (
            navigator.clipboard &&
            typeof navigator.clipboard.writeText === 'function'
          ) {
            await navigator.clipboard.writeText(password);

            button.textContent = 'Copié !';

          } else {
            throw new Error('Presse-papiers indisponible.');
          }

        } catch (_) {
          const input = modal.querySelector(
            '#adm-created-password'
          );

          input.focus();
          input.select();
          input.setSelectionRange(0, input.value.length);

          let copied = false;

          try {
            copied = document.execCommand('copy');
          } catch (_) {}

          button.textContent = copied
            ? 'Copié !'
            : 'Sélectionner le mot de passe';
        }
      });
  }

  /* =====================================================
     CREATION UTILISATEUR
     ===================================================== */

  function openCreateUserModal() {
    const body = `
      <div class="adm-field">
        <label>Nom complet *</label>
        <input class="adm-input"
          name="full_name"
          required
          maxlength="150"
          autocomplete="name">
      </div>

      <div class="adm-field">
        <label>Adresse e-mail *</label>
        <input class="adm-input"
          type="email"
          name="email"
          required
          autocomplete="email">
      </div>

      <div class="adm-field">
        <label>Mot de passe initial *</label>
        <input class="adm-input"
          type="password"
          name="password"
          required
          minlength="8"
          autocomplete="new-password"
          placeholder="Minimum 8 caractères">

        <p class="adm-help">
          Ce mot de passe sera utilisé pour la première connexion.
          Il doit contenir au moins 8 caractères.
        </p>
      </div>

      <div class="adm-field">
        <label>Rôle global *</label>
        <select class="adm-select"
          name="global_role"
          required>
          <option value="user">user</option>
          <option value="super_admin">super_admin</option>
        </select>
      </div>

      <div class="adm-field">
        <label>Organisation</label>
        <select class="adm-select"
          name="organization_id">
          <option value="">Aucune organisation</option>
          ${organizationOptions('')}
        </select>
      </div>

      <div class="adm-field">
        <label>Rôle dans l'organisation</label>
        <select class="adm-select"
          name="membership_role">
          <option value="member">member</option>
          <option value="org_admin">org_admin</option>
        </select>
      </div>

      <div class="adm-info">
        Le serveur sécurisé créera le compte et son profil.
        Le mot de passe initial sera transmis à Supabase Auth.
      </div>
    `;

    openModal(
      'Créer un utilisateur',
      body,
      async form => {
        const fullName = String(
          form.get('full_name') || ''
        ).trim();

        const email = String(
          form.get('email') || ''
        ).trim().toLowerCase();

        const password = String(
          form.get('password') || ''
        );

        const organizationId =
          form.get('organization_id') || null;

        const globalRole = String(
          form.get('global_role') || 'user'
        );

        const membershipRole = String(
          form.get('membership_role') || 'member'
        );

        if (!fullName || !email) {
          throw new Error(
            'Le nom complet et l’adresse e-mail sont obligatoires.'
          );
        }

        if (password.length < 8) {
          throw new Error(
            'Le mot de passe doit contenir au moins 8 caractères.'
          );
        }

        if (
          !['user', 'super_admin'].includes(globalRole)
        ) {
          throw new Error('Rôle global invalide.');
        }

        if (
          !['member', 'org_admin'].includes(membershipRole)
        ) {
          throw new Error('Rôle organisationnel invalide.');
        }

        if (!organizationId && membershipRole !== 'member') {
          throw new Error(
            'Un rôle organisationnel nécessite une organisation.'
          );
        }

        if (
          organizationId &&
          !getOrganizations().some(org =>
            String(org.id) === String(organizationId)
          )
        ) {
          throw new Error(
            'L’organisation sélectionnée n’est pas accessible.'
          );
        }

        const result = await executeAdminAction(
          'create_user',
          {
            full_name:fullName,
            email:email,
            password:password,
            global_role:globalRole,
            organization_id:organizationId,
            membership_role:membershipRole
          }
        );

        if (result.success === false) {
          throw new Error(
            result.error || 'Création du compte impossible.'
          );
        }

        setSuccessMessage('Compte utilisateur créé.');

        setTimeout(() => {
          showCreatedCredentials({
            ...result,
            email:result.email || email,
            temporary_password:
              result.temporary_password || password
          });
        }, 350);

        return result;
      },
      'Créer le compte'
    );
  }

  /* =====================================================
     MODIFICATION UTILISATEUR
     ===================================================== */

  function openEditUserModal(userId) {
    const user = currentData.profiles.find(item =>
      String(item.id) === String(userId)
    );

    if (!user) {
      notify('Utilisateur introuvable.', 'error');
      return;
    }

    const body = `
      <div class="adm-field">
        <label>Nom complet</label>
        <input class="adm-input"
          name="full_name"
          value="${escapeHTML(user.full_name || '')}"
          required
          maxlength="150">
      </div>

      <div class="adm-field">
        <label>Rôle global</label>
        <select class="adm-select" name="global_role">
          <option value="user"
            ${user.global_role === 'user' ? 'selected' : ''}>
            user
          </option>

          <option value="super_admin"
            ${user.global_role === 'super_admin' ? 'selected' : ''}>
            super_admin
          </option>
        </select>
      </div>

      <p class="adm-help">
        L'identifiant du compte ne peut pas être modifié.
        Le serveur vérifiera les autorisations.
      </p>
    `;

    openModal(
      'Modifier un utilisateur',
      body,
      async form => {
        const fullName = String(
          form.get('full_name') || ''
        ).trim();

        const globalRole = String(
          form.get('global_role') || ''
        );

        if (!fullName) {
          throw new Error('Le nom complet est obligatoire.');
        }

        if (!['user', 'super_admin'].includes(globalRole)) {
          throw new Error('Rôle global invalide.');
        }

        await executeAdminAction('update_user', {
          user_id:user.id,
          full_name:fullName,
          global_role:globalRole
        });

        setSuccessMessage('Utilisateur modifié.');
      },
      'Enregistrer'
    );
  }

  /* =====================================================
     ACTIVER / DESACTIVER UTILISATEUR
     ===================================================== */

  async function toggleUser(userId) {
    const user = currentData.profiles.find(item =>
      String(item.id) === String(userId)
    );

    if (!user) {
      throw new Error('Utilisateur introuvable.');
    }

    const active = user.active !== true;

    const confirmation = window.confirm(
      active
        ? 'Confirmer la réactivation de cet utilisateur ?'
        : 'Confirmer la désactivation de cet utilisateur ?'
    );

    if (!confirmation) return;

    await executeAdminAction('set_user_active', {
      user_id:user.id,
      active:active
    });

    setSuccessMessage('Statut du compte mis à jour.');

    await refreshCurrentPage();

    displayPendingMessage();
  }

  /* =====================================================
     SUPPRIMER UTILISATEUR
     ===================================================== */

  async function deleteUser(userId) {
    const user = currentData.profiles.find(item =>
      String(item.id) === String(userId)
    );

    if (!user) {
      throw new Error('Utilisateur introuvable.');
    }

    const currentUser = getUser();

    if (
      currentUser &&
      currentUser.id &&
      String(user.id) === String(currentUser.id)
    ) {
      throw new Error(
        'Tu ne peux pas supprimer ton propre compte.'
      );
    }

    const confirmation = window.confirm(
      'ATTENTION : supprimer définitivement le compte de ' +
      (user.full_name || user.id) +
      ' ? Cette opération doit être confirmée côté serveur.'
    );

    if (!confirmation) return;

    await executeAdminAction('delete_user', {
      user_id:user.id
    });

    setSuccessMessage('Compte supprimé.');

    await refreshCurrentPage();

    displayPendingMessage();
  }

  /* =====================================================
     MODIFICATION APPARTENANCE
     ===================================================== */

  function openEditMembershipModal(membershipId) {
    const membership = currentData.memberships.find(item =>
      String(item.id) === String(membershipId)
    );

    if (!membership) {
      notify('Appartenance introuvable.', 'error');
      return;
    }

    const body = `
      <div class="adm-field">
        <label>Organisation</label>
        <select class="adm-select"
          name="organization_id"
          required>
          ${organizationOptions(membership.organization_id)}
        </select>
      </div>

      <div class="adm-field">
        <label>Rôle organisationnel</label>
        <select class="adm-select" name="role">
          <option value="member"
            ${membership.role === 'member' ? 'selected' : ''}>
            member
          </option>

          <option value="org_admin"
            ${membership.role === 'org_admin' ? 'selected' : ''}>
            org_admin
          </option>
        </select>
      </div>

      <div class="adm-field">
        <label>Statut</label>
        <select class="adm-select" name="active">
          <option value="true"
            ${membership.active === true ? 'selected' : ''}>
            Actif
          </option>

          <option value="false"
            ${membership.active !== true ? 'selected' : ''}>
            Inactif
          </option>
        </select>
      </div>
    `;

    openModal(
      'Modifier une appartenance',
      body,
      async form => {
        const organizationId = String(
          form.get('organization_id') || ''
        );

        const role = String(
          form.get('role') || ''
        );

        if (
          !getOrganizations().some(org =>
            String(org.id) === organizationId
          )
        ) {
          throw new Error(
            'L’organisation sélectionnée n’est pas accessible.'
          );
        }

        if (!['member', 'org_admin'].includes(role)) {
          throw new Error('Rôle organisationnel invalide.');
        }

        await executeAdminAction('update_membership', {
          membership_id:membership.id,
          organization_id:organizationId,
          role:role,
          active:form.get('active') === 'true'
        });

        setSuccessMessage('Appartenance modifiée.');
      },
      'Enregistrer'
    );
  }

  /* =====================================================
     SUPPRESSION APPARTENANCE
     ===================================================== */

  async function deleteMembership(membershipId) {
    const membership = currentData.memberships.find(item =>
      String(item.id) === String(membershipId)
    );

    if (!membership) {
      throw new Error('Appartenance introuvable.');
    }

    if (!window.confirm(
      'Confirmer la suppression de cette appartenance organisationnelle ?'
    )) {
      return;
    }

    await executeAdminAction('delete_membership', {
      membership_id:membership.id
    });

    setSuccessMessage('Appartenance supprimée.');

    await refreshCurrentPage();

    displayPendingMessage();
  }

  /* =====================================================
     TABLE UTILISATEURS
     ===================================================== */

  function renderUserTable(rows) {
    if (!rows.length) {
      return `
        <div class="adm-empty">
          Aucun utilisateur ne correspond aux critères.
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
              <th>Appartenances</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            ${rows.map(user => {
              const names = [...new Set(
                user.memberships.map(item =>
                  getOrganizationName(item.organization_id)
                )
              )];

              return `
                <tr>
                  <td>
                    <strong>
                      ${escapeHTML(
                        user.full_name || 'Nom non renseigné'
                      )}
                    </strong>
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
                    ${names.length
                      ? names.map(name =>
                          `<div>${escapeHTML(name)}</div>`
                        ).join('')
                      : '<span class="adm-small">Aucune</span>'}
                  </td>

                  <td>${user.memberships.length}</td>

                  <td>
                    <div class="adm-actions">
                      <button class="adm-button adm-button-secondary"
                        data-action="edit-user"
                        data-id="${escapeHTML(user.id)}">
                        Modifier
                      </button>

                      <button class="adm-button adm-button-light"
                        data-action="toggle-user"
                        data-id="${escapeHTML(user.id)}">
                        ${user.active === true
                          ? 'Désactiver'
                          : 'Activer'}
                      </button>

                      <button class="adm-button adm-button-danger"
                        data-action="delete-user"
                        data-id="${escapeHTML(user.id)}">
                        Supprimer
                      </button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  /* =====================================================
     TABLE APPARTENANCES
     ===================================================== */

  function renderMembershipTable(data) {
    if (!data.memberships.length) {
      return `
        <div class="adm-empty">
          Aucune appartenance organisationnelle.
        </div>
      `;
    }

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
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            ${data.memberships.map(item => {
              const profile = data.profiles.find(user =>
                String(user.id) === String(item.user_id)
              );

              return `
                <tr>
                  <td>
                    ${escapeHTML(
                      profile
                        ? profile.full_name || 'Nom non renseigné'
                        : item.user_id
                    )}
                  </td>

                  <td>
                    ${escapeHTML(
                      getOrganizationName(item.organization_id)
                    )}
                  </td>

                  <td>
                    <span class="adm-badge adm-role">
                      ${escapeHTML(item.role || 'Non renseigné')}
                    </span>
                  </td>

                  <td>${statusBadge(item.active)}</td>

                  <td>
                    ${escapeHTML(formatDate(item.created_at))}
                  </td>

                  <td>
                    <div class="adm-actions">
                      <button class="adm-button adm-button-secondary"
                        data-action="edit-membership"
                        data-id="${escapeHTML(item.id)}">
                        Modifier
                      </button>

                      <button class="adm-button adm-button-danger"
                        data-action="delete-membership"
                        data-id="${escapeHTML(item.id)}">
                        Supprimer
                      </button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  /* =====================================================
     FILTRES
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

      return matchesSearch &&
        matchesRole &&
        matchesStatus;
    });
  }

  /* =====================================================
     GESTION DES CLICS
     ===================================================== */

  function bindActionButtons(container) {
    if (boundActionContainers.has(container)) return;

    boundActionContainers.add(container);

    container.addEventListener('click', async event => {
      const target = event.target;

      if (!target || typeof target.closest !== 'function') {
        return;
      }

      const button = target.closest('[data-action]');

      if (!button || !container.contains(button)) return;
      if (button.disabled) return;

      const action = button.dataset.action;
      const id = button.dataset.id;

      button.disabled = true;

      try {
        if (action === 'edit-user') {
          openEditUserModal(id);

        } else if (action === 'toggle-user') {
          await toggleUser(id);

        } else if (action === 'delete-user') {
          await deleteUser(id);

        } else if (action === 'edit-membership') {
          openEditMembershipModal(id);

        } else if (action === 'delete-membership') {
          await deleteMembership(id);
        }

      } catch (error) {
        console.error('[U-MEAL PRO] Action :', error);

        notify(
          error.message || 'Opération impossible.',
          'error'
        );

      } finally {
        if (button.isConnected) {
          button.disabled = false;
        }
      }
    });
  }

  /* =====================================================
     ACTUALISATION
     ===================================================== */

  async function refreshCurrentPage() {
    if (!currentContainer || !currentContainer.isConnected) {
      return;
    }

    await renderUsersPage(currentContainer);
  }

  /* =====================================================
     PAGE UTILISATEURS
     ===================================================== */

  async function renderUsersPage(container) {
    if (!container) return;

    currentContainer = container;

    const requestId = ++renderSequence;

    if (!isSuperAdmin()) {
      container.innerHTML = `
        ${styles()}

        <div class="umeal-administration">
          <div class="adm-alert">
            Accès réservé au super administrateur.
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
          <p>
            Comptes, rôles globaux et appartenances organisationnelles.
          </p>
          <span class="adm-version">
            Administration ${VERSION}
          </span>
        </header>

        <div class="adm-loading">
          Chargement des utilisateurs depuis Supabase...
        </div>
      </div>
    `;

    try {
      const data = await loadUsers();

      if (
        requestId !== renderSequence ||
        currentContainer !== container ||
        !container.isConnected
      ) {
        return;
      }

      currentData = data;

      const rows = buildUserRows(data);

      container.innerHTML = `
        ${styles()}

        <div class="umeal-administration">

          <header class="adm-header">
            <h2>Gestion des utilisateurs</h2>
            <p>
              Comptes, rôles globaux et appartenances organisationnelles.
            </p>
            <span class="adm-version">
              Administration ${VERSION}
            </span>
          </header>

          <div class="adm-grid">

            <div class="adm-card">
              <div class="adm-stat-label">Profils retournés</div>
              <div class="adm-stat-value">
                ${data.profiles.length}
              </div>
            </div>

            <div class="adm-card">
              <div class="adm-stat-label">
                Appartenances retournées
              </div>
              <div class="adm-stat-value">
                ${data.memberships.length}
              </div>
            </div>

            <div class="adm-card">
              <div class="adm-stat-label">Profils actifs</div>
              <div class="adm-stat-value">
                ${data.profiles.filter(user =>
                  user.active === true
                ).length}
              </div>
            </div>

            <div class="adm-card">
              <div class="adm-stat-label">
                Super administrateurs
              </div>
              <div class="adm-stat-value">
                ${data.profiles.filter(user =>
                  user.global_role === 'super_admin'
                ).length}
              </div>
            </div>

          </div>

          <h3 class="adm-section-title">
            Liste des utilisateurs
          </h3>

          <div class="adm-card">

            <div class="adm-toolbar">

              <button class="adm-button"
                id="adm-create-user">
                + Ajouter un utilisateur
              </button>

              <input id="adm-user-search"
                class="adm-input"
                type="search"
                placeholder="Rechercher par nom ou identifiant...">

              <select id="adm-role-filter"
                class="adm-select">
                <option value="">Tous les rôles</option>
                <option value="super_admin">super_admin</option>
                <option value="user">user</option>
              </select>

              <select id="adm-status-filter"
                class="adm-select">
                <option value="">Tous les statuts</option>
                <option value="active">Actifs</option>
                <option value="inactive">Inactifs</option>
              </select>

              <button class="adm-button adm-button-secondary"
                id="adm-refresh-users">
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

          <h3 class="adm-section-title">
            Appartenances organisationnelles
          </h3>

          <div class="adm-card">
            ${renderMembershipTable(data)}
          </div>

          <div class="adm-info">
            <strong>Sécurité Supabase :</strong>
            les lectures utilisent les tables profiles et
            organization_members. Les opérations privilégiées
            passent par l'Edge Function super-api.
          </div>

        </div>
      `;

      const searchInput =
        container.querySelector('#adm-user-search');

      const roleSelect =
        container.querySelector('#adm-role-filter');

      const statusSelect =
        container.querySelector('#adm-status-filter');

      const results =
        container.querySelector('#adm-user-results');

      const count =
        container.querySelector('#adm-user-count');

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

      container.querySelector('#adm-create-user')
        .addEventListener('click', openCreateUserModal);

      container.querySelector('#adm-refresh-users')
        .addEventListener('click', async () => {
          try {
            await refreshCurrentPage();

          } catch (error) {
            notify(
              error.message || 'Actualisation impossible.',
              'error'
            );
          }
        });

      bindActionButtons(container);

      displayPendingMessage();

    } catch (error) {
      if (
        requestId !== renderSequence ||
        currentContainer !== container ||
        !container.isConnected
      ) {
        return;
      }

      console.error(
        '[U-MEAL PRO] Gestion utilisateurs :',
        error
      );

      container.innerHTML = `
        ${styles()}

        <div class="umeal-administration">

          <header class="adm-header">
            <h2>Gestion des utilisateurs</h2>
            <p>Consultation des comptes Supabase.</p>
            <span class="adm-version">
              Administration ${VERSION}
            </span>
          </header>

          <div class="adm-alert">
            <strong>
              Impossible de charger les utilisateurs.
            </strong>
            <p>
              ${escapeHTML(
                error.message || 'Erreur inconnue'
              )}
            </p>
          </div>

          <button class="adm-button"
            id="adm-retry-users">
            Réessayer
          </button>

        </div>
      `;

      container.querySelector('#adm-retry-users')
        .addEventListener('click', () =>
          renderUsersPage(container)
        );
    }
  }

  /* =====================================================
     PAGE ADMINISTRATION GENERALE
     ===================================================== */

  async function renderAdministrationPage(container) {
    if (!container) return;

    currentContainer = container;

    ++renderSequence;

    const user = getUser();
    const organization = getOrganization();
    const organizations = getOrganizations();
    const memberships = getMemberships();

    if (!user || !user.id) {
      container.innerHTML = `
        ${styles()}

        <div class="umeal-administration">
          <div class="adm-alert">
            Aucun utilisateur connecté.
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
          <span class="adm-version">
            Module Administration ${VERSION}
          </span>
        </header>

        <div class="adm-grid">

          <div class="adm-card">
            <div class="adm-stat-label">
              Organisations accessibles
            </div>
            <div class="adm-stat-value">
              ${organizations.length}
            </div>
          </div>

          <div class="adm-card">
            <div class="adm-stat-label">
              Appartenances chargées
            </div>
            <div class="adm-stat-value">
              ${memberships.length}
            </div>
          </div>

          <div class="adm-card">
            <div class="adm-stat-label">
              Niveau d'accès
            </div>
            <div class="adm-stat-value"
              style="font-size:19px">
              ${isSuperAdmin() ? 'SUPER ADMIN' : 'UTILISATEUR'}
            </div>
          </div>

        </div>

        <h3 class="adm-section-title">
          Compte connecté
        </h3>

        <div class="adm-card">

          <p>
            <strong>Nom :</strong>
            ${escapeHTML(user.full_name || 'Non renseigné')}
          </p>

          <p>
            <strong>Identifiant :</strong>
            ${escapeHTML(user.id || 'Non disponible')}
          </p>

          <p>
            <strong>Rôle global :</strong>
            ${escapeHTML(user.global_role || 'user')}
          </p>

        </div>

        <h3 class="adm-section-title">
          Organisation active
        </h3>

        <div class="adm-card">

          ${organization
            ? `
              <p>
                <strong>Nom :</strong>
                ${escapeHTML(
                  organization.name ||
                  organization.organization_name ||
                  'Non renseigné'
                )}
              </p>

              <p>
                <strong>Code :</strong>
                ${escapeHTML(organization.code || 'Non renseigné')}
              </p>

              <p>
                <strong>Statut :</strong>
                ${escapeHTML(getOrganizationStatus(organization))}
              </p>
            `
            : `
              <div class="adm-empty">
                Aucune organisation active.
              </div>
            `}

        </div>

        <h3 class="adm-section-title">
          Organisations accessibles
        </h3>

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
                        <td>
                          ${escapeHTML(
                            org.name ||
                            org.organization_name ||
                            'Organisation'
                          )}
                        </td>

                        <td>
                          ${escapeHTML(org.code || '—')}
                        </td>

                        <td>
                          ${escapeHTML(
                            getOrganizationStatus(org)
                          )}
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>

                </table>
              </div>
            `
            : `
              <div class="adm-empty">
                Aucune organisation chargée.
              </div>
            `}

        </div>

        ${isSuperAdmin()
          ? `
            <h3 class="adm-section-title">
              Gestion des utilisateurs
            </h3>

            <div class="adm-card">

              <p>
                Créer, modifier, activer, désactiver et supprimer
                les comptes et leurs appartenances organisationnelles.
              </p>

              <button class="adm-button"
                id="adm-open-users">
                Ouvrir la gestion des utilisateurs
              </button>

            </div>
          `
          : ''
        }

        <div class="adm-info">
          Les opérations privilégiées sont confiées à Supabase
          Edge Functions. Les droits doivent être vérifiés
          côté serveur pour chaque action.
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
    version:VERSION,
    render:renderAdministrationPage,
    renderUsers:renderUsersPage,
    loadUsers:loadUsers,
    executeAdminAction:executeAdminAction,
    getSupabaseClient:getSupabaseClient,
    getCurrentUser:getUser,
    getCurrentOrganization:getOrganization,
    getOrganizations:getOrganizations,
    getMemberships:getMemberships,
    isSuperAdmin:isSuperAdmin
  };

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
