

/* ============================================================================
 * U-MEAL PRO V1
 * NOYAU APPLICATIF, AUTHENTIFICATION, MULTI-ORGANISATION & GESTION DES RÔLES
 * Fichier : core.js
 * VERSION : 7.3.8
 *
 * Compatible : responsabilites.js v1.9.7 / super-api v1.9.4+
 *
 * CORRECTIONS V7.3.8 :
 * - Référentiel central des rôles et responsabilités.
 * - Distinction entre rôle global et rôle organisationnel.
 * - Récupération du rôle dans l'organisation active.
 * - Exposition des rôles aux modules de l'application.
 * - Fonctions UM.getRole(), UM.getRoles(), UM.hasRole().
 * - Conservation des rôles personnalisés sans privilège automatique.
 * - Actualisation du contexte de rôle au changement d'organisation.
 * - Conservation des fonctions publiques de la version 7.3.7.
 *
 * ============================================================================ */

(function () {
  'use strict';

  const CORE_VERSION = '7.3.8';
  const STORAGE_BUCKET = 'umeal-media';
  const ORG_STORAGE_KEY = 'umeal_v1_active_org';

  const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  const UM = (window.UM = window.UM || {});

  UM.pages = UM.pages || {};
  UM.modules = UM.modules || {};

  // ============================================================
  // RÉFÉRENTIEL CENTRAL DES RÔLES
  // ============================================================

  const ROLE_DEFINITIONS = Object.freeze({
    super_admin: {
      code: 'super_admin',
      label: 'Super administrateur',
      scope: 'global',
      administrative: true
    },
    org_admin: {
      code: 'org_admin',
      label: 'Administrateur d’organisation',
      scope: 'organization',
      administrative: true
    },
    project_manager: {
      code: 'project_manager',
      label: 'Gestionnaire de projet',
      scope: 'organization',
      administrative: false
    },
    meal_manager: {
      code: 'meal_manager',
      label: 'Responsable MEAL',
      scope: 'organization',
      administrative: false
    },
    field_officer: {
      code: 'field_officer',
      label: 'Agent de terrain',
      scope: 'organization',
      administrative: false
    },
    collector: {
      code: 'collector',
      label: 'Agent de collecte',
      scope: 'organization',
      administrative: false
    },
    viewer: {
      code: 'viewer',
      label: 'Observateur',
      scope: 'organization',
      administrative: false
    },
    data_controller: {
      code: 'data_controller',
      label: 'Contrôleur des données',
      scope: 'organization',
      administrative: false
    },
    field_supervisor: {
      code: 'field_supervisor',
      label: 'Superviseur terrain',
      scope: 'organization',
      administrative: false
    },
    data_manager: {
      code: 'data_manager',
      label: 'Gestionnaire des données',
      scope: 'organization',
      administrative: false
    },
    project_coordinator: {
      code: 'project_coordinator',
      label: 'Coordonnateur de projet',
      scope: 'organization',
      administrative: false
    },
    workflow_manager: {
      code: 'workflow_manager',
      label: 'Gestionnaire du circuit de validation',
      scope: 'organization',
      administrative: false
    }
  });

  const ROLE_ALIASES = Object.freeze({
    superadmin: 'super_admin',
    super_administrator: 'super_admin',
    administrateur_general: 'super_admin',

    organization_admin: 'org_admin',
    organization_administrator: 'org_admin',
    admin_organisation: 'org_admin',
    administrateur_organisation: 'org_admin',
    administrateur_organisationnel: 'org_admin',

    project_administrator: 'project_manager',
    gestionnaire_projet: 'project_manager',
    chef_projet: 'project_manager',

    responsable_meal: 'meal_manager',
    meal_officer: 'meal_manager',
    responsable_suivi_evaluation: 'meal_manager',

    agent_terrain: 'field_officer',
    field_agent: 'field_officer',
    field_worker: 'field_officer',

    agent_collecte: 'collector',
    data_collector: 'collector',
    collecteur: 'collector',

    observateur: 'viewer',
    read_only: 'viewer',

    controleur_donnees: 'data_controller',
    data_quality_controller: 'data_controller',

    superviseur_terrain: 'field_supervisor',
    superviseur: 'field_supervisor',

    gestionnaire_donnees: 'data_manager',

    coordonnateur_projet: 'project_coordinator',
    project_coordinator: 'project_coordinator',

    gestionnaire_workflow: 'workflow_manager'
  });

  function normalizeRole(value) {
    const role = clean(value)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\s-]+/g, '_');

    if (!role) return '';

    return ROLE_ALIASES[role] || role;
  }

  function getRoleDefinition(value) {
    const role = normalizeRole(value);
    return ROLE_DEFINITIONS[role] || null;
  }

  function getRoleLabel(value) {
    const role = normalizeRole(value);
    return ROLE_DEFINITIONS[role]?.label || role || 'Non défini';
  }

  function getAllRoleDefinitions() {
    return Object.values(ROLE_DEFINITIONS).map(role =>
      Object.assign({}, role)
    );
  }

  // ============================================================
  // CONFIGURATION ET ÉTAT
  // ============================================================

  UM.config = Object.assign(
    {
      version: CORE_VERSION,
      storageBucket: STORAGE_BUCKET,
      palette: {
        primary: '#356B35',
        secondary: '#79502F',
        accent: '#713C45'
      }
    },
    UM.config || {}
  );

  UM.state = Object.assign(
    {
      supabase: null,
      session: null,
      user: null,
      profile: null,

      organization: null,
      organizations: [],
      organizationLoading: false,
      organizationReady: false,
      organizationLoadError: null,

      sessionError: null,

      online: typeof navigator === 'undefined'
        ? true
        : navigator.onLine !== false,

      initialized: false,

      _networkBound: false,
      _authSubscription: null,
      _authClient: null,
      _initPromise: null,
      _organizationLoadPromise: null,
      _organizationLoadUserId: null,
      _organizationLoadSequence: 0
    },
    UM.state || {}
  );

  // ============================================================
  // OUTILS
  // ============================================================

  function isValidUuid(value) {
    return typeof value === 'string' &&
      UUID_RE.test(value.trim());
  }

  function clean(value) {
    return String(value ?? '').trim();
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeStorage(type) {
    try {
      if (typeof window === 'undefined') return null;

      const store = type === 'session'
        ? window.sessionStorage
        : window.localStorage;

      if (!store) return null;

      const key = '__um_test__';

      store.setItem(key, '1');
      store.removeItem(key);

      return store;
    } catch (_) {
      return null;
    }
  }

  function dispatchEvent(name, detail) {
    if (typeof window === 'undefined') return;

    try {
      window.dispatchEvent(
        new CustomEvent(name, {
          detail: detail || {}
        })
      );
    } catch (error) {
      console.warn(
        '[U-MEAL PRO] Événement non distribué :',
        name,
        error
      );
    }
  }

  function getErrorMessage(error, fallback) {
    return clean(
      error?.message ||
      error?.error_description ||
      error?.details ||
      fallback ||
      'Une erreur inattendue est survenue.'
    );
  }

  function isCurrentUser(userId) {
    return !!userId && UM.state.user?.id === userId;
  }

  function normalizeRelation(value) {
    if (Array.isArray(value)) {
      return value[0] || null;
    }

    return value || null;
  }

  // ============================================================
  // CONTEXTE DES RÔLES
  // ============================================================

  function getGlobalRole() {
    return normalizeRole(
      UM.state.profile?.global_role ||
      UM.state.user?.global_role ||
      ''
    );
  }

  function getOrganizationRole() {
    const org = UM.state.organization;

    if (!org) return '';

    return normalizeRole(
      org.membership_role ||
      org.role ||
      ''
    );
  }

  function getRole() {
    return getOrganizationRole() || getGlobalRole();
  }

  function getRoles() {
    const roles = [];

    const globalRole = getGlobalRole();
    const organizationRole = getOrganizationRole();

    if (globalRole) roles.push(globalRole);

    if (
      organizationRole &&
      !roles.includes(organizationRole)
    ) {
      roles.push(organizationRole);
    }

    return roles;
  }

  function hasRole(...expectedRoles) {
    const expected = expectedRoles
      .flat()
      .map(normalizeRole)
      .filter(Boolean);

    if (!expected.length) return false;

    return getRoles().some(role =>
      expected.includes(role)
    );
  }

  function isSuperAdmin() {
    return getGlobalRole() === 'super_admin';
  }

  function isOrganizationAdmin() {
    return hasRole('org_admin', 'super_admin');
  }

  function getRoleContext() {
    return {
      global_role: getGlobalRole(),
      organization_role: getOrganizationRole(),
      current_role: getRole(),
      roles: getRoles(),
      role_label: getRoleLabel(getRole()),
      global_role_label: getRoleLabel(getGlobalRole()),
      organization_role_label: getRoleLabel(
        getOrganizationRole()
      ),
      organization_id: UM.state.organization?.id || null
    };
  }

  function refreshUserRoleContext() {
    if (!UM.state.user) return null;

    const context = getRoleContext();

    UM.state.user.global_role = context.global_role;
    UM.state.user.organization_role =
      context.organization_role;
    UM.state.user.role = context.current_role;
    UM.state.user.roles = context.roles;

    return context;
  }

  // ============================================================
  // CLIENT SUPABASE
  // ============================================================

  function getClient() {
    if (UM.state.supabase) {
      return UM.state.supabase;
    }

    if (window.supabaseClient) {
      UM.state.supabase = window.supabaseClient;
      return UM.state.supabase;
    }

    return null;
  }

  function unsubscribeAuth() {
    const subscription = UM.state._authSubscription;

    UM.state._authSubscription = null;
    UM.state._authClient = null;

    if (!subscription) return;

    try {
      if (typeof subscription.unsubscribe === 'function') {
        subscription.unsubscribe();
      }
    } catch (error) {
      console.warn(
        '[U-MEAL PRO] Nettoyage de l’écouteur Auth impossible :',
        error
      );
    }
  }

  function setClient(client) {
    if (
      client &&
      (
        !client.auth ||
        typeof client.auth.getSession !== 'function'
      )
    ) {
      throw new Error(
        'Le client Supabase fourni est invalide.'
      );
    }

    const previousClient = UM.state.supabase ||
      window.supabaseClient ||
      null;

    if (previousClient !== client) {
      unsubscribeAuth();

      UM.state.initialized = false;
      UM.state.session = null;
      UM.state.user = null;
      UM.state.profile = null;
      UM.state.sessionError = null;

      clearOrganizationContext({
        silent: true
      });
    }

    UM.state.supabase = client || null;

    return UM.state.supabase;
  }

  // ============================================================
  // ORGANISATIONS : NORMALISATION
  // ============================================================

  function normalizeOrganization(org) {
    if (!org) return null;

    if (typeof org === 'string') {
      const id = clean(org);

      return isValidUuid(id)
        ? { id, name: id }
        : null;
    }

    const id = clean(
      org.id ||
      org.organization_id ||
      org.org_id ||
      ''
    );

    if (!isValidUuid(id)) return null;

    return Object.assign({}, org, {
      id,
      name: clean(
        org.name ||
        org.organization_name ||
        id
      )
    });
  }

  function user() {
    return UM.state.user || null;
  }

  function organization() {
    return UM.state.organization || null;
  }

  function organizations() {
    return Array.isArray(UM.state.organizations)
      ? UM.state.organizations
      : [];
  }

  function isOrganizationReady() {
    return UM.state.organizationReady === true;
  }

  function getOrganizationLoadError() {
    return UM.state.organizationLoadError || null;
  }

  // ============================================================
  // ORGANISATIONS : CONTRÔLE D'ACCÈS
  // ============================================================

  function getAccessibleOrganization(id) {
    if (!id) return null;

    return organizations().find(
      item => item.id === id
    ) || null;
  }

  function requireOrganization() {
    const org = organization();

    if (!org || !isValidUuid(org.id)) {
      throw new Error(
        'Aucune organisation active sélectionnée.'
      );
    }

    if (!user()?.id) {
      throw new Error(
        'Vous devez être connecté pour accéder à une organisation.'
      );
    }

    const accessible = getAccessibleOrganization(org.id);

    if (!accessible) {
      throw new Error(
        'L’organisation active ne figure pas dans vos organisations accessibles.'
      );
    }

    return org.id;
  }

  // ============================================================
  // ORGANISATIONS : SÉLECTION
  // ============================================================

  function setOrganization(org, options) {
    const opts = options || {};

    const previous = organization();
    const previousId = previous?.id || null;
    const previousRole = getOrganizationRole();

    let next = normalizeOrganization(org);

    if (next && user()) {
      const accessible = getAccessibleOrganization(next.id);

      if (!accessible) {
        throw new Error(
          'Accès refusé : cette organisation ne figure pas dans vos organisations accessibles.'
        );
      }

      next = Object.assign({}, next, accessible);
    }

    UM.state.organization = next;

    const storage = safeStorage('local');

    if (storage) {
      try {
        if (next) {
          storage.setItem(
            ORG_STORAGE_KEY,
            JSON.stringify(next)
          );
        } else {
          storage.removeItem(ORG_STORAGE_KEY);
        }
      } catch (error) {
        console.warn(
          '[U-MEAL PRO] Impossible de mémoriser l’organisation :',
          error
        );
      }
    }

    const nextId = next?.id || null;

    refreshUserRoleContext();

    if (!opts.silent && previousId !== nextId) {
      dispatchEvent('um:organizationChanged', {
        previousId,
        organizationId: nextId,
        organization: next,
        role: getRoleContext()
      });
    }

    if (
      !opts.silent &&
      previousRole !== getOrganizationRole()
    ) {
      dispatchEvent('um:roleChanged', {
        role: getRoleContext()
      });
    }

    return next;
  }

  function switchOrganization(id) {
    const target = getAccessibleOrganization(clean(id));

    if (!target) {
      throw new Error(
        'Organisation introuvable ou accès non autorisé.'
      );
    }

    const selected = setOrganization(target);

    dispatchEvent('um:organizationSwitched', {
      organizationId: selected.id,
      organization: selected,
      role: getRoleContext()
    });

    return selected;
  }

  // ============================================================
  // ORGANISATIONS : RESTAURATION LOCALE
  // ============================================================

  function restorePersistedOrganization() {
    const storage = safeStorage('local');

    if (!storage) return null;

    try {
      const raw = storage.getItem(ORG_STORAGE_KEY);

      if (!raw) {
        UM.state.organization = null;
        return null;
      }

      const parsed = JSON.parse(raw);
      const next = normalizeOrganization(parsed);

      if (!next) {
        storage.removeItem(ORG_STORAGE_KEY);
        UM.state.organization = null;
        return null;
      }

      UM.state.organization = next;

      return next;

    } catch (_) {
      try {
        storage.removeItem(ORG_STORAGE_KEY);
      } catch (_) {}

      UM.state.organization = null;

      return null;
    }
  }

  function invalidateOrganizationLoad() {
    UM.state._organizationLoadSequence += 1;
    UM.state._organizationLoadPromise = null;
    UM.state._organizationLoadUserId = null;
  }

  function clearOrganizationContext(options) {
    const opts = options || {};

    invalidateOrganizationLoad();

    UM.state.organizations = [];
    UM.state.organizationLoading = false;
    UM.state.organizationReady = false;
    UM.state.organizationLoadError = null;

    setOrganization(null, {
      silent: opts.silent !== false
    });

    dispatchEvent('um:organizationsLoaded', {
      organizations: [],
      organization: null,
      ready: false
    });
  }

  // ============================================================
  // NOTIFICATIONS
  // ============================================================

  function ensureToastContainer() {
    if (typeof document === 'undefined') return null;

    let element = document.getElementById(
      'um-toast-container'
    );

    if (element) return element;

    element = document.createElement('div');
    element.id = 'um-toast-container';

    element.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:9999;' +
      'display:flex;flex-direction:column;gap:8px;max-width:360px;';

    document.body.appendChild(element);

    return element;
  }

  function toast(message, type) {
    const text = clean(message);

    if (!text || typeof document === 'undefined' ||
        !document.body) return;

    const colors = {
      success: {
        bg: '#f0fdf4',
        border: '#86efac',
        fg: '#166534'
      },
      error: {
        bg: '#fef2f2',
        border: '#fca5a5',
        fg: '#991b1b'
      },
      warn: {
        bg: '#fffbeb',
        border: '#fcd34d',
        fg: '#92400e'
      },
      info: {
        bg: '#eff6ff',
        border: '#93c5fd',
        fg: '#1e40af'
      }
    };

    const color = colors[type || 'info'] || colors.info;
    const container = ensureToastContainer();

    if (!container) return;

    const item = document.createElement('div');

    item.style.cssText =
      `background:${color.bg};border:1px solid ${color.border};` +
      `color:${color.fg};padding:10px 14px;border-radius:8px;` +
      'font-size:13px;box-shadow:0 4px 12px rgba(0,0,0,.08);';

    item.textContent = text;
    container.appendChild(item);

    setTimeout(() => {
      if (item.parentNode) item.remove();
    }, 4200);
  }

  async function confirmDialog(message) {
    if (typeof window.confirm !== 'function') return false;

    return window.confirm(
      String(message || 'Confirmer cette opération ?')
    );
  }

  // ============================================================
  // AUTHENTIFICATION : SESSION
  // ============================================================

  function applySession(session) {
    const authUser = session?.user || null;

    const previousUserId =
      UM.state.user?.id ||
      UM.state.session?.user?.id ||
      null;

    const nextUserId = authUser?.id || null;

    if (previousUserId !== nextUserId) {
      UM.state.profile = null;
    }

    UM.state.session = session || null;

    if (!authUser) {
      UM.state.user = null;
      return null;
    }

    UM.state.user = {
      id: authUser.id,
      email: authUser.email || '',
      name:
        UM.state.profile?.full_name ||
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        authUser.email ||
        'Utilisateur',
      global_role:
        normalizeRole(UM.state.profile?.global_role || ''),
      organization_role: '',
      role: normalizeRole(
        UM.state.profile?.global_role || ''
      ),
      roles: []
    };

    refreshUserRoleContext();

    return UM.state.user;
  }

  async function refreshSession() {
    const client = getClient();

    if (
      !client ||
      !client.auth ||
      typeof client.auth.getSession !== 'function'
    ) {
      UM.state.sessionError =
        'Client Supabase Auth indisponible.';
      return null;
    }

    try {
      const { data, error } =
        await client.auth.getSession();

      if (error) throw error;

      const previousUserId = user()?.id || null;
      const session = data?.session || null;

      applySession(session);

      const nextUserId = user()?.id || null;

      if (previousUserId !== nextUserId) {
        clearOrganizationContext({
          silent: true
        });
      }

      UM.state.sessionError = null;

      return UM.state.session;

    } catch (error) {
      UM.state.session = null;
      UM.state.user = null;
      UM.state.profile = null;

      UM.state.sessionError = getErrorMessage(
        error,
        'Impossible de récupérer la session Supabase.'
      );

      clearOrganizationContext({
        silent: true
      });

      return null;
    }
  }

  // ============================================================
  // ÉCOUTE DES CHANGEMENTS AUTH SUPABASE
  // ============================================================

  function bindAuthListener() {
    const client = getClient();

    if (
      !client?.auth ||
      typeof client.auth.onAuthStateChange !== 'function'
    ) return;

    if (
      UM.state._authSubscription &&
      UM.state._authClient === client
    ) return;

    if (UM.state._authSubscription) {
      unsubscribeAuth();
    }

    try {
      const result = client.auth.onAuthStateChange(
        (event, session) => {
          const previousUserId = user()?.id || null;

          applySession(session);

          const nextUserId = user()?.id || null;

          if (
            event === 'SIGNED_OUT' ||
            !session?.user ||
            (
              previousUserId &&
              nextUserId &&
              previousUserId !== nextUserId
            )
          ) {
            UM.state.profile = null;

            clearOrganizationContext({
              silent: true
            });
          }

          dispatchEvent('um:authChanged', {
            event,
            user: UM.state.user,
            session: UM.state.session,
            role: getRoleContext()
          });

          const mustReload =
            !!session?.user &&
            (
              event === 'SIGNED_IN' ||
              event === 'USER_UPDATED' ||
              event === 'INITIAL_SESSION' ||
              previousUserId !== nextUserId
            );

          if (mustReload) {
            setTimeout(() => {
              loadUserOrganizations({
                force: true
              }).catch(error => {
                console.error(
                  '[U-MEAL PRO] Synchronisation du compte :',
                  error
                );
              });
            }, 0);
          }
        }
      );

      UM.state._authSubscription =
        result?.data?.subscription || null;

      UM.state._authClient = client;

    } catch (error) {
      console.error(
        '[U-MEAL PRO] Écoute Auth Supabase indisponible :',
        error
      );
    }
  }

  // ============================================================
  // AUTHENTIFICATION : CONNEXION
  // ============================================================

  async function login(email, password) {
    const client = getClient();

    if (!client || !client.auth) {
      throw new Error(
        'Client Supabase Auth indisponible.'
      );
    }

    const cleanEmail = clean(email);

    if (!cleanEmail || !password) {
      throw new Error(
        'Veuillez saisir votre adresse e-mail et votre mot de passe.'
      );
    }

    if (
      typeof client.auth.signInWithPassword !== 'function'
    ) {
      throw new Error(
        'La fonction de connexion Supabase est indisponible.'
      );
    }

    try {
      const { data, error } =
        await client.auth.signInWithPassword({
          email: cleanEmail,
          password
        });

      if (error) throw error;

      if (!data?.session || !data?.user) {
        throw new Error(
          'Supabase n’a retourné aucune session utilisateur.'
        );
      }

      UM.state.profile = null;
      applySession(data.session);

      clearOrganizationContext({
        silent: true
      });

      await loadUserOrganizations({
        force: true
      });

      dispatchEvent('um:authChanged', {
        event: 'SIGNED_IN',
        user: UM.state.user,
        session: UM.state.session,
        role: getRoleContext()
      });

      if (UM.state.organizationLoadError) {
        toast(
          'Connexion réussie, mais le chargement des organisations a échoué : ' +
          UM.state.organizationLoadError,
          'warn'
        );
      } else {
        toast('Connexion réussie.', 'success');
      }

      return UM.state.user;

    } catch (error) {
      UM.state.session = null;
      UM.state.user = null;
      UM.state.profile = null;

      clearOrganizationContext({
        silent: true
      });

      const message = getErrorMessage(
        error,
        'Échec de la connexion.'
      );

      toast(message, 'error');
      throw error;
    }
  }

  // ============================================================
  // AUTHENTIFICATION : DÉCONNEXION
  // ============================================================

  async function logout() {
    const client = getClient();

    if (!client || !client.auth) {
      throw new Error(
        'Client Supabase Auth indisponible.'
      );
    }

    if (typeof client.auth.signOut !== 'function') {
      throw new Error(
        'La fonction de déconnexion est indisponible.'
      );
    }

    const { error } = await client.auth.signOut();

    if (error) {
      throw new Error(
        getErrorMessage(error, 'Échec de la déconnexion.')
      );
    }

    UM.state.session = null;
    UM.state.user = null;
    UM.state.profile = null;
    UM.state.sessionError = null;

    clearOrganizationContext({
      silent: true
    });

    dispatchEvent('um:authChanged', {
      event: 'SIGNED_OUT',
      user: null,
      session: null,
      role: getRoleContext()
    });

    toast('Déconnexion réussie.', 'success');

    return true;
  }

  // ============================================================
  // CHARGEMENT DU PROFIL ET DES ORGANISATIONS
  // ============================================================

  async function loadUserOrganizations(options) {
    const opts = options || {};
    const currentUserId = user()?.id || null;

    if (!currentUserId) {
      clearOrganizationContext({
        silent: true
      });
      return [];
    }

    if (
      !opts.force &&
      UM.state._organizationLoadPromise &&
      UM.state._organizationLoadUserId === currentUserId
    ) {
      return UM.state._organizationLoadPromise;
    }

    if (
      UM.state._organizationLoadPromise &&
      UM.state._organizationLoadUserId !== currentUserId
    ) {
      invalidateOrganizationLoad();
    }

    const sequence =
      ++UM.state._organizationLoadSequence;

    UM.state._organizationLoadUserId = currentUserId;
    UM.state.organizationLoading = true;
    UM.state.organizationReady = false;
    UM.state.organizationLoadError = null;

    dispatchEvent('um:organizationsLoading', {
      userId: currentUserId
    });

    const task = loadUserOrganizationsInternal(
      currentUserId,
      sequence
    );

    UM.state._organizationLoadPromise = task;

    try {
      return await task;
    } finally {
      if (
        UM.state._organizationLoadSequence === sequence
      ) {
        UM.state.organizationLoading = false;
        UM.state._organizationLoadPromise = null;
        UM.state._organizationLoadUserId = null;
      }
    }
  }

  async function loadUserOrganizationsInternal(
    currentUserId,
    sequence
  ) {
    const client = getClient();

    function isRequestCurrent() {
      return (
        UM.state._organizationLoadSequence === sequence &&
        isCurrentUser(currentUserId)
      );
    }

    if (!client || !currentUserId) {
      if (isRequestCurrent()) {
        UM.state.organizations = [];
        UM.state.profile = null;
        UM.state.organizationReady = true;

        setOrganization(null);

        dispatchEvent('um:organizationsLoaded', {
          organizations: [],
          organization: null,
          ready: true
        });
      }

      return [];
    }

    try {
      // --------------------------------------------------------
      // 1. PROFIL UTILISATEUR
      // --------------------------------------------------------

      const {
        data: profile,
        error: profileError
      } = await client
        .from('profiles')
        .select('id, full_name, global_role, active')
        .eq('id', currentUserId)
        .maybeSingle();

      if (!isRequestCurrent()) return [];

      if (profileError) {
        throw new Error(
          'Erreur de lecture du profil : ' +
          profileError.message
        );
      }

      if (!profile) {
        throw new Error(
          'Profil utilisateur introuvable dans la table profiles.'
        );
      }

      if (profile.active === false) {
        throw new Error(
          'Ce compte utilisateur est désactivé.'
        );
      }

      UM.state.profile = Object.assign({}, profile, {
        global_role: normalizeRole(profile.global_role)
      });

      if (UM.state.user) {
        UM.state.user.global_role =
          normalizeRole(profile.global_role);

        if (profile.full_name) {
          UM.state.user.name = profile.full_name;
        }
      }

      // --------------------------------------------------------
      // 2. ORGANISATIONS ACCESSIBLES
      // --------------------------------------------------------

      let loadedOrganizations = [];

      if (
        normalizeRole(profile.global_role) === 'super_admin'
      ) {
        const {
          data,
          error
        } = await client
          .from('organizations')
          .select('*')
          .order('name', {
            ascending: true
          });

        if (!isRequestCurrent()) return [];

        if (error) {
          throw new Error(
            'Erreur de lecture des organisations : ' +
            error.message
          );
        }

        loadedOrganizations = (
          Array.isArray(data) ? data : []
        )
          .map(org => {
            const normalized =
              normalizeOrganization(org);

            if (!normalized) return null;

            return Object.assign({}, normalized, {
              membership_role: 'super_admin',
              role: 'super_admin'
            });
          })
          .filter(Boolean);

      } else {
        const {
          data,
          error
        } = await client
          .from('organization_members')
          .select(
            'organization_id, role, active, organizations(*)'
          )
          .eq('user_id', currentUserId)
          .eq('active', true);

        if (!isRequestCurrent()) return [];

        if (error) {
          throw new Error(
            'Erreur de lecture des appartenances : ' +
            error.message
          );
        }

        loadedOrganizations = (
          Array.isArray(data) ? data : []
        )
          .map(item => {
            const relation = normalizeRelation(
              item.organizations
            );

            const normalized =
              normalizeOrganization(
                relation || {
                  id: item.organization_id
                }
              );

            if (!normalized) return null;

            const membershipRole =
              normalizeRole(item.role || '');

            return Object.assign({}, normalized, {
              membership_role: membershipRole,
              role: membershipRole
            });
          })
          .filter(Boolean);
      }

      if (!isRequestCurrent()) return [];

      // --------------------------------------------------------
      // 3. DÉDUPLICATION
      // --------------------------------------------------------

      const uniqueOrganizations = new Map();

      loadedOrganizations.forEach(org => {
        const normalized =
          normalizeOrganization(org);

        if (!normalized) return;

        uniqueOrganizations.set(
          normalized.id,
          Object.assign({}, org, normalized)
        );
      });

      const finalOrganizations = Array.from(
        uniqueOrganizations.values()
      );

      UM.state.organizations = finalOrganizations;

      // --------------------------------------------------------
      // 4. VALIDATION DE L'ORGANISATION ACTIVE
      // --------------------------------------------------------

      const storedOrganization = organization();

      const currentAccessible = storedOrganization
        ? finalOrganizations.find(
            org => org.id === storedOrganization.id
          )
        : null;

      const selectedOrganization =
        currentAccessible ||
        finalOrganizations[0] ||
        null;

      setOrganization(selectedOrganization, {
        silent: true
      });

      UM.state.organizationLoadError = null;
      UM.state.organizationReady = true;

      const roleContext = refreshUserRoleContext();

      // --------------------------------------------------------
      // 5. ÉVÉNEMENTS
      // --------------------------------------------------------

      dispatchEvent('um:organizationsLoaded', {
        organizations: UM.state.organizations,
        organization: UM.state.organization,
        ready: true
      });

      dispatchEvent('um:organizationContextReady', {
        organization: UM.state.organization,
        organizations: UM.state.organizations,
        userId: currentUserId,
        role: roleContext
      });

      dispatchEvent('um:roleChanged', {
        role: roleContext
      });

      return UM.state.organizations;

    } catch (error) {
      if (!isRequestCurrent()) return [];

      const message = getErrorMessage(
        error,
        'Erreur inconnue lors du chargement des organisations.'
      );

      UM.state.organizationLoadError = message;
      UM.state.organizations = [];

      setOrganization(null, {
        silent: true
      });

      UM.state.organizationReady = true;

      dispatchEvent('um:organizationsLoaded', {
        organizations: [],
        organization: null,
        ready: true,
        error: message
      });

      console.error(
        '[U-MEAL PRO] Chargement des organisations :',
        error
      );

      toast(message, 'error');

      return [];

    } finally {
      if (isRequestCurrent()) {
        UM.state.organizationLoading = false;
      }
    }
  }

  // ============================================================
  // SUPER API
  // ============================================================

  async function callSuperApi(payload, options) {
    const opts = options || {};
    const client = getClient();

    if (
      !client ||
      !client.functions ||
      typeof client.functions.invoke !== 'function'
    ) {
      throw new Error(
        'Edge Functions Supabase indisponibles.'
      );
    }

    if (!UM.state.online) {
      throw new Error(
        'Hors connexion : appel super-api impossible.'
      );
    }

    if (!user()?.id) {
      throw new Error(
        'Vous devez être connecté pour effectuer cette opération.'
      );
    }

    const body = Object.assign({}, payload || {});

    if (opts.requireOrg !== false) {
      const activeOrganizationId =
        requireOrganization();

      if (
        body.organization_id === undefined ||
        body.organization_id === null ||
        body.organization_id === ''
      ) {
        body.organization_id = activeOrganizationId;
      } else {
        const requestedOrganizationId =
          clean(body.organization_id);

        if (!isValidUuid(requestedOrganizationId)) {
          throw new Error(
            'Identifiant d’organisation invalide.'
          );
        }

        if (
          !getAccessibleOrganization(
            requestedOrganizationId
          )
        ) {
          throw new Error(
            'Accès refusé à cette organisation.'
          );
        }

        body.organization_id =
          requestedOrganizationId;
      }
    }

    const result = await client.functions.invoke(
      'super-api',
      { body }
    );

    if (!result) {
      throw new Error(
        'Aucune réponse de super-api.'
      );
    }

    if (result.error) {
      const message =
        result.data?.message ||
        result.data?.error ||
        result.error.message ||
        'Erreur super-api.';

      throw new Error(message);
    }

    if (
      !result.data ||
      result.data.success === false
    ) {
      throw new Error(
        result.data?.message ||
        result.data?.error ||
        'Opération refusée.'
      );
    }

    return result.data;
  }

  // ============================================================
  // CONNEXION INTERNET
  // ============================================================

  function bindNetworkListeners() {
    if (
      UM.state._networkBound ||
      typeof window === 'undefined'
    ) return;

    UM.state._networkBound = true;

    const updateOnline = () => {
      UM.state.online =
        typeof navigator === 'undefined'
          ? true
          : navigator.onLine !== false;

      dispatchEvent('um:connectivityChanged', {
        online: UM.state.online
      });
    };

    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);

    updateOnline();
  }

  // ============================================================
  // INITIALISATION
  // ============================================================

  async function init(client) {
    if (
      UM.state.initialized &&
      !client &&
      getClient()
    ) {
      return UM.state;
    }

    if (UM.state._initPromise) {
      return UM.state._initPromise;
    }

    const task = initInternal(client);

    UM.state._initPromise = task;

    try {
      return await task;
    } finally {
      if (UM.state._initPromise === task) {
        UM.state._initPromise = null;
      }
    }
  }

  async function initInternal(client) {
    bindNetworkListeners();

    if (client) {
      setClient(client);
    }

    restorePersistedOrganization();

    await refreshSession();

    if (user()) {
      await loadUserOrganizations({
        force: true
      });
    } else {
      UM.state.organizations = [];
      UM.state.profile = null;
      UM.state.organizationLoadError = null;
      UM.state.organizationReady = true;

      setOrganization(null, {
        silent: true
      });
    }

    bindAuthListener();

    UM.state.initialized = true;

    dispatchEvent('um:coreInitialized', {
      version: CORE_VERSION,
      user: UM.state.user,
      organization: UM.state.organization,
      organizations: UM.state.organizations,
      organizationReady: UM.state.organizationReady,
      organizationLoadError:
        UM.state.organizationLoadError,
      role: getRoleContext()
    });

    return UM.state;
  }

  // ============================================================
  // ENREGISTREMENT DES FONCTIONS PUBLIQUES
  // ============================================================

  Object.assign(UM, {
    version: CORE_VERSION,

    // Outils
    isValidUuid,
    escapeHtml,

    // Client Supabase
    getClient,
    setClient,
    getSupabase: getClient,
    supabase: getClient,

    // Utilisateur
    user,

    // Organisations
    organization,
    organizations,
    requireOrganization,
    setOrganization,
    switchOrganization,
    switchOrg: switchOrganization,

    // Rôles
    ROLE_DEFINITIONS,
    ROLE_ALIASES,
    normalizeRole,
    getRoleDefinition,
    getRoleLabel,
    getAllRoleDefinitions,
    getGlobalRole,
    getOrganizationRole,
    getRole,
    getRoles,
    getRoleContext,
    hasRole,
    isSuperAdmin,
    isOrganizationAdmin,

    // État organisationnel
    isOrganizationReady,
    getOrganizationLoadError,

    // Session et organisations
    refreshSession,
    loadUserOrganizations,

    // Authentification
    login,
    logout,

    // API
    callSuperApi,

    // Interface
    toast,
    confirm: confirmDialog,

    // Initialisation
    init
  });

  console.info(
    `[U-MEAL PRO] Core v${CORE_VERSION} chargé.`
  );

})();

