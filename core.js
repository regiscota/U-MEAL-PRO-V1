
/* ============================================================================
 * U-MEAL PRO V1
 * NOYAU APPLICATIF, AUTHENTIFICATION, MULTI-ORGANISATION & CONTRATS
 * Fichier : core.js
 * VERSION : 7.3.4
 * Compatible : responsabilites.js v1.9.6 / super-api v1.9.4
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const CORE_VERSION = '7.3.4';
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
      initialized: false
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

    return org.id;
  }

  function setOrganization(org, options) {
    const opts = options || {};
    const previousId = UM.state.organization?.id || null;
    const next = normalizeOrganization(org);

    if (next && Array.isArray(UM.state.organizations)) {
      const accessible = UM.state.organizations.some(
        item => item.id === next.id
      );

      if (
        UM.state.organizations.length > 0 &&
        !accessible &&
        opts.allowExternal !== true
      ) {
        throw new Error(
          'Cette organisation ne figure pas dans vos organisations accessibles.'
        );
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
      } catch (_) {}
    }

    const nextId = next?.id || null;

    if (!opts.silent && previousId !== nextId) {
      window.dispatchEvent(
        new CustomEvent('um:organizationChanged', {
          detail: {
            previousId,
            organizationId: nextId,
            organization: next
          }
        })
      );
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
        UM.state.organization = next;
      }

      return next;
    } catch (_) {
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

    setTimeout(() => item.remove(), 4200);
  }

  async function confirmDialog(message) {
    return window.confirm(
      String(message || 'Confirmer cette opération ?')
    );
  }

  // ============================================================
  // AUTHENTIFICATION : SESSION
  // ============================================================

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

      UM.state.session = data?.session || null;

      const authUser = data?.session?.user || null;

      UM.state.user = authUser
        ? {
            id: authUser.id,
            email: authUser.email || '',
            name:
              authUser.user_metadata?.full_name ||
              authUser.user_metadata?.name ||
              authUser.email ||
              'Utilisateur',
            global_role: UM.state.profile?.global_role || ''
          }
        : null;

      UM.state.sessionError = null;

      return UM.state.session;

    } catch (error) {
      UM.state.session = null;
      UM.state.user = null;
      UM.state.sessionError =
        error?.message || 'Impossible de récupérer la session Supabase.';

      return null;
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

      UM.state.session = data.session;

      UM.state.user = {
        id: data.user.id,
        email: data.user.email || '',
        name:
          data.user.user_metadata?.full_name ||
          data.user.user_metadata?.name ||
          data.user.email ||
          'Utilisateur',
        global_role: ''
      };

      UM.state.profile = null;
      UM.state.organizations = [];
      UM.state.organizationLoadError = null;

      setOrganization(null, { silent: true });

      // Chargement du profil et des organisations
      await loadUserOrganizations();

      window.dispatchEvent(
        new CustomEvent('um:authChanged', {
          detail: {
            user: UM.state.user,
            session: UM.state.session
          }
        })
      );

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

      setOrganization(null, { silent: true });

      const message =
        error?.message || 'Échec de la connexion.';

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
      throw new Error(error.message);
    }

    UM.state.session = null;
    UM.state.user = null;
    UM.state.profile = null;
    UM.state.organizations = [];
    UM.state.organizationLoadError = null;
    UM.state.sessionError = null;

    setOrganization(null, { silent: true });

    window.dispatchEvent(
      new CustomEvent('um:authChanged', {
        detail: {
          user: null,
          session: null
        }
      })
    );

    toast('Déconnexion réussie.', 'success');

    return true;
  }

  // ============================================================
  // CHARGEMENT DU PROFIL ET DES ORGANISATIONS
  // ============================================================

  async function loadUserOrganizations() {
    const client = getClient();
    const currentUser = user();

    UM.state.organizationLoading = true;
    UM.state.organizationLoadError = null;

    if (!client || !currentUser?.id) {
      UM.state.organizations = [];

      if (organization()) {
        setOrganization(null);
      }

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

        organizations = Array.isArray(data) ? data : [];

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
          .map(item =>
            normalizeOrganization(
              item.organizations || {
                id: item.organization_id
              }
            )
          )
          .filter(Boolean);
      }

      // 3. Normalisation et déduplication
      const uniqueOrganizations = new Map();

      organizations
        .map(normalizeOrganization)
        .filter(Boolean)
        .forEach(org => {
          uniqueOrganizations.set(org.id, org);
        });

      UM.state.organizations = Array.from(
        uniqueOrganizations.values()
      );

      // 4. Vérification de l'organisation active
      const current = organization();

      const currentIsAccessible =
        current &&
        UM.state.organizations.some(
          org => org.id === current.id
        );

      if (!currentIsAccessible) {
        const next = UM.state.organizations[0] || null;
        setOrganization(next);
      }

      UM.state.organizationLoadError = null;

      return UM.state.organizations;

    } catch (error) {
      const message =
        error?.message ||
        'Erreur inconnue lors du chargement des organisations.';

      UM.state.organizationLoadError = message;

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
      UM.state.online = navigator.onLine !== false;

      window.dispatchEvent(
        new CustomEvent('um:connectivityChanged', {
          detail: { online: UM.state.online }
        })
      );
    };

    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
  }

  // ============================================================
  // INITIALISATION
  // ============================================================

  async function init(client) {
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

      if (organization()) {
        setOrganization(null);
      }
    }

    UM.state.initialized = true;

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

