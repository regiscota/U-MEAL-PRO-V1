
/* ============================================================================
 * U-MEAL PRO V1
 * NOYAU APPLICATIF, AUTHENTIFICATION, MULTI-ORGANISATION & CONTRATS
 * Fichier : core.js
 * VERSION : 7.3.5
 * Compatible : responsabilites.js v1.9.6 / super-api v1.9.4
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const CORE_VERSION = '7.3.5';
  const STORAGE_BUCKET = 'umeal-media';
  const ORG_STORAGE_KEY = 'umeal_v1_active_org';

  const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  const UM = (window.UM = window.UM || {});
  UM.pages = UM.pages || {};
  UM.modules = UM.modules || {};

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
      organizationLoadError: null,
      sessionError: null,
      online: typeof navigator === 'undefined'
        ? true
        : navigator.onLine !== false,
      initialized: false,
      _networkBound: false,
      _authSubscription: null,
      _initPromise: null,
      _organizationLoadPromise: null
    },
    UM.state || {}
  );

  // ============================================================
  // OUTILS
  // ============================================================

  function isValidUuid(value) {
    return typeof value === 'string' && UUID_RE.test(value.trim());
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
        new CustomEvent(name, { detail: detail || {} })
      );
    } catch (error) {
      console.warn('[U-MEAL PRO] Événement non distribué :', name, error);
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

  // ============================================================
  // CLIENT SUPABASE
  // ============================================================

  function getClient() {
    if (UM.state.supabase) return UM.state.supabase;

    if (window.supabaseClient) {
      UM.state.supabase = window.supabaseClient;
      return UM.state.supabase;
    }

    return null;
  }

  function setClient(client) {
    if (
      client &&
      (!client.auth || typeof client.auth.getSession !== 'function')
    ) {
      throw new Error('Le client Supabase fourni est invalide.');
    }

    UM.state.supabase = client || null;
    return UM.state.supabase;
  }

  // ============================================================
  // ORGANISATIONS
  // ============================================================

  function normalizeOrganization(org) {
    if (!org) return null;

    if (typeof org === 'string') {
      const id = clean(org);
      return isValidUuid(id) ? { id, name: id } : null;
    }

    const id = clean(
      org.id || org.organization_id || org.org_id || ''
    );

    if (!isValidUuid(id)) return null;

    return Object.assign({}, org, {
      id,
      name: clean(org.name || org.organization_name || id)
    });
  }

  function user() {
    return UM.state.user || null;
  }

  function organization() {
    return UM.state.organization || null;
  }

  function requireOrganization() {
    const org = organization();

    if (!org || !isValidUuid(org.id)) {
      throw new Error('Aucune organisation active sélectionnée.');
    }

    if (
      user() &&
      !UM.state.organizations.some(item => item.id === org.id)
    ) {
      throw new Error(
        'L’organisation active ne figure pas dans vos organisations accessibles.'
      );
    }

    return org.id;
  }

  function setOrganization(org, options) {
    const opts = options || {};
    const previousId = UM.state.organization?.id || null;
    const next = normalizeOrganization(org);

    if (next && user()) {
      const accessible = UM.state.organizations.some(
        item => item.id === next.id
      );

      if (!accessible) {
        throw new Error(
          'Accès refusé : cette organisation ne figure pas dans vos organisations accessibles.'
        );
      }

      const accessibleOrg = UM.state.organizations.find(
        item => item.id === next.id
      );

      if (accessibleOrg) {
        Object.assign(next, accessibleOrg);
      }
    }

    UM.state.organization = next;

    const storage = safeStorage('local');

    if (storage) {
      try {
        if (next) {
          storage.setItem(ORG_STORAGE_KEY, JSON.stringify(next));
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

    if (!opts.silent && previousId !== nextId) {
      dispatchEvent('um:organizationChanged', {
        previousId,
        organizationId: nextId,
        organization: next
      });
    }

    return next;
  }

  function restorePersistedOrganization() {
    const storage = safeStorage('local');

    if (!storage) return null;

    try {
      const raw = storage.getItem(ORG_STORAGE_KEY);

      if (!raw) return null;

      const parsed = JSON.parse(raw);
      const next = normalizeOrganization(parsed);

      if (next) {
        // Organisation provisoire : elle sera validée après chargement
        // des appartenances de l'utilisateur.
        UM.state.organization = next;
        return next;
      }

      storage.removeItem(ORG_STORAGE_KEY);
      return null;

    } catch (error) {
      try {
        storage.removeItem(ORG_STORAGE_KEY);
      } catch (_) {}

      return null;
    }
  }

  // ============================================================
  // NOTIFICATIONS
  // ============================================================

  function ensureToastContainer() {
    let element = document.getElementById('um-toast-container');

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

    if (!text) return;

    if (typeof document === 'undefined' || !document.body) return;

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
    UM.state.session = session || null;

    const authUser = session?.user || null;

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
      global_role: UM.state.profile?.global_role || ''
    };

    return UM.state.user;
  }

  async function refreshSession() {
    const client = getClient();

    if (
      !client ||
      !client.auth ||
      typeof client.auth.getSession !== 'function'
    ) {
      UM.state.sessionError = 'Client Supabase Auth indisponible.';
      return null;
    }

    try {
      const { data, error } = await client.auth.getSession();

      if (error) throw error;

      applySession(data?.session || null);
      UM.state.sessionError = null;

      return UM.state.session;

    } catch (error) {
      UM.state.session = null;
      UM.state.user = null;
      UM.state.sessionError = getErrorMessage(
        error,
        'Impossible de récupérer la session Supabase.'
      );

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
      typeof client.auth.onAuthStateChange !== 'function' ||
      UM.state._authSubscription
    ) {
      return;
    }

    try {
      const result = client.auth.onAuthStateChange(
        (event, session) => {
          applySession(session);

          if (event === 'SIGNED_OUT' || !session?.user) {
            UM.state.profile = null;
            UM.state.organizations = [];
            UM.state.organizationLoadError = null;
            setOrganization(null, { silent: true });
          }

          dispatchEvent('um:authChanged', {
            event,
            user: UM.state.user,
            session: UM.state.session
          });

          if (
            session?.user &&
            (event === 'SIGNED_IN' || event === 'USER_UPDATED')
          ) {
            Promise.resolve().then(() => loadUserOrganizations())
              .catch(error => {
                console.error(
                  '[U-MEAL PRO] Synchronisation du compte :',
                  error
                );
              });
          }
        }
      );

      UM.state._authSubscription =
        result?.data?.subscription || null;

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
      throw new Error('Client Supabase Auth indisponible.');
    }

    const cleanEmail = clean(email);

    if (!cleanEmail || !password) {
      throw new Error(
        'Veuillez saisir votre adresse e-mail et votre mot de passe.'
      );
    }

    if (typeof client.auth.signInWithPassword !== 'function') {
      throw new Error('La fonction de connexion Supabase est indisponible.');
    }

    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: cleanEmail,
        password
      });

      if (error) throw error;

      if (!data?.session || !data?.user) {
        throw new Error('Supabase n’a retourné aucune session utilisateur.');
      }

      applySession(data.session);

      UM.state.profile = null;
      UM.state.organizations = [];
      UM.state.organizationLoadError = null;

      setOrganization(null, { silent: true });

      await loadUserOrganizations();

      dispatchEvent('um:authChanged', {
        event: 'SIGNED_IN',
        user: UM.state.user,
        session: UM.state.session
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
      UM.state.organizations = [];
      UM.state.organizationLoadError = null;

      setOrganization(null, { silent: true });

      const message = getErrorMessage(error, 'Échec de la connexion.');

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
      throw new Error('Client Supabase Auth indisponible.');
    }

    if (typeof client.auth.signOut !== 'function') {
      throw new Error('La fonction de déconnexion est indisponible.');
    }

    const { error } = await client.auth.signOut();

    if (error) {
      throw new Error(getErrorMessage(error, 'Échec de la déconnexion.'));
    }

    UM.state.session = null;
    UM.state.user = null;
    UM.state.profile = null;
    UM.state.organizations = [];
    UM.state.organizationLoadError = null;
    UM.state.sessionError = null;
    UM.state._organizationLoadPromise = null;

    setOrganization(null, { silent: true });

    dispatchEvent('um:authChanged', {
      event: 'SIGNED_OUT',
      user: null,
      session: null
    });

    toast('Déconnexion réussie.', 'success');

    return true;
  }

  // ============================================================
  // CHARGEMENT DU PROFIL ET DES ORGANISATIONS
  // ============================================================

  async function loadUserOrganizations() {
    if (UM.state._organizationLoadPromise) {
      return UM.state._organizationLoadPromise;
    }

    const task = loadUserOrganizationsInternal();
    UM.state._organizationLoadPromise = task;

    try {
      return await task;
    } finally {
      if (UM.state._organizationLoadPromise === task) {
        UM.state._organizationLoadPromise = null;
      }
    }
  }

  async function loadUserOrganizationsInternal() {
    const client = getClient();
    const currentUser = user();

    UM.state.organizationLoading = true;
    UM.state.organizationLoadError = null;

    if (!client || !currentUser?.id) {
      UM.state.organizations = [];
      UM.state.profile = null;
      setOrganization(null);
      UM.state.organizationLoading = false;
      return [];
    }

    try {
      // 1. Récupération du profil
      const { data: profile, error: profileError } = await client
        .from('profiles')
        .select('id, full_name, global_role, active')
        .eq('id', currentUser.id)
        .maybeSingle();

      if (profileError) {
        throw new Error(
          'Erreur de lecture du profil : ' + profileError.message
        );
      }

      if (!profile) {
        throw new Error(
          'Profil utilisateur introuvable dans la table profiles.'
        );
      }

      if (profile.active === false) {
        throw new Error('Ce compte utilisateur est désactivé.');
      }

      UM.state.profile = profile;

      currentUser.global_role = profile.global_role || '';

      if (profile.full_name) {
        currentUser.name = profile.full_name;
      }

      // 2. Récupération des organisations accessibles
      let organizations = [];

      if (profile.global_role === 'super_admin') {
        const { data, error } = await client
          .from('organizations')
          .select('*')
          .order('name', { ascending: true });

        if (error) {
          throw new Error(
            'Erreur de lecture des organisations : ' + error.message
          );
        }

        organizations = (Array.isArray(data) ? data : [])
          .map(org => {
            const normalized = normalizeOrganization(org);

            return normalized
              ? Object.assign({}, normalized, {
                  membership_role: 'super_admin',
                  role: 'super_admin'
                })
              : null;
          })
          .filter(Boolean);

      } else {
        const { data, error } = await client
          .from('organization_members')
          .select('organization_id, role, active, organizations(*)')
          .eq('user_id', currentUser.id)
          .eq('active', true);

        if (error) {
          throw new Error(
            'Erreur de lecture des appartenances : ' + error.message
          );
        }

        organizations = (Array.isArray(data) ? data : [])
          .map(item => {
            const normalized = normalizeOrganization(
              item.organizations || {
                id: item.organization_id
              }
            );

            if (!normalized) return null;

            return Object.assign({}, normalized, {
              membership_role: item.role || '',
              role: item.role || ''
            });
          })
          .filter(Boolean);
      }

      // 3. Normalisation et déduplication
      const uniqueOrganizations = new Map();

      organizations.forEach(org => {
        const normalized = normalizeOrganization(org);

        if (normalized) {
          uniqueOrganizations.set(
            normalized.id,
            Object.assign({}, org, normalized)
          );
        }
      });

      UM.state.organizations = Array.from(
        uniqueOrganizations.values()
      );

      // 4. Vérification de l'organisation active
      const current = organization();

      const currentAccessible = current
        ? UM.state.organizations.find(org => org.id === current.id)
        : null;

      if (currentAccessible) {
        setOrganization(currentAccessible, { silent: true });
      } else {
        const next = UM.state.organizations[0] || null;
        setOrganization(next);
      }

      UM.state.organizationLoadError = null;

      dispatchEvent('um:organizationsLoaded', {
        organizations: UM.state.organizations,
        organization: UM.state.organization
      });

      return UM.state.organizations;

    } catch (error) {
      const message = getErrorMessage(
        error,
        'Erreur inconnue lors du chargement des organisations.'
      );

      UM.state.organizationLoadError = message;

      // Ne jamais conserver une organisation non vérifiée
      UM.state.organizations = [];
      setOrganization(null, { silent: true });

      toast(message, 'error');

      console.error(
        '[U-MEAL PRO] Chargement des organisations :',
        error
      );

      return [];

    } finally {
      UM.state.organizationLoading = false;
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
      throw new Error('Edge Functions Supabase indisponibles.');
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

    if (
      opts.requireOrg !== false &&
      body.organization_id === undefined
    ) {
      body.organization_id = requireOrganization();
    }

    const result = await client.functions.invoke(
      'super-api',
      { body }
    );

    if (!result) {
      throw new Error('Aucune réponse de super-api.');
    }

    if (result.error) {
      const message =
        result.data?.message ||
        result.data?.error ||
        result.error.message ||
        'Erreur super-api.';

      throw new Error(message);
    }

    if (!result.data || result.data.success === false) {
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
    if (UM.state._networkBound || typeof window === 'undefined') {
      return;
    }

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
    if (UM.state.initialized && !client) {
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
      await loadUserOrganizations();
    } else {
      UM.state.organizations = [];
      UM.state.profile = null;
      UM.state.organizationLoadError = null;
      setOrganization(null, { silent: true });
    }

    bindAuthListener();

    UM.state.initialized = true;

    dispatchEvent('um:coreInitialized', {
      version: CORE_VERSION,
      user: UM.state.user,
      organization: UM.state.organization,
      organizations: UM.state.organizations
    });

    return UM.state;
  }

  // ============================================================
  // ENREGISTREMENT DES FONCTIONS PUBLIQUES
  // ============================================================

  Object.assign(UM, {
    version: CORE_VERSION,

    isValidUuid,
    escapeHtml,

    getClient,
    setClient,

    user,
    organization,
    requireOrganization,
    setOrganization,

    refreshSession,
    loadUserOrganizations,

    login,
    logout,

    callSuperApi,

    toast,
    confirm: confirmDialog,

    init
  });

  console.info(
    `[U-MEAL PRO] Core v${CORE_VERSION} chargé.`
  );

})();
