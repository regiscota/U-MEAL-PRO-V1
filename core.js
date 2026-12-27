/* ============================================================================
 * U-MEAL PRO V1
 * NOYAU APPLICATIF, AUTHENTIFICATION, MULTI-ORGANISATION & CONTRATS
 * Fichier : core.js
 * VERSION : 7.3.2
 * Compatible : responsabilites.js v1.9.6 / super-api v1.9.4
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const CORE_VERSION = '7.3.2';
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
      online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
      initialized: false
    },
    UM.state || {}
  );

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
      const store = type === 'session' ? window.sessionStorage : window.localStorage;
      if (!store) return null;
      const k = '__um_test__';
      store.setItem(k, '1');
      store.removeItem(k);
      return store;
    } catch (_) {
      return null;
    }
  }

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

  function normalizeOrganization(org) {
    if (!org) return null;
    if (typeof org === 'string') {
      const id = clean(org);
      return isValidUuid(id) ? { id, name: id } : null;
    }
    const id = clean(org.id || org.organization_id || org.org_id || '');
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
    const prevId = UM.state.organization?.id || null;
    const next = normalizeOrganization(org);
    UM.state.organization = next;

    const ls = safeStorage('local');
    if (ls) {
      try {
        if (next) ls.setItem(ORG_STORAGE_KEY, JSON.stringify(next));
        else ls.removeItem(ORG_STORAGE_KEY);
      } catch (_) {}
    }

    const nextId = next?.id || null;
    if (!opts.silent && prevId !== nextId) {
      window.dispatchEvent(
        new CustomEvent('um:organizationChanged', {
          detail: { previousId: prevId, organizationId: nextId, organization: next }
        })
      );
    }
    return next;
  }

  function restorePersistedOrganization() {
    const ls = safeStorage('local');
    if (!ls) return null;
    try {
      const raw = ls.getItem(ORG_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const next = normalizeOrganization(parsed);
      if (next) UM.state.organization = next;
      return next;
    } catch (_) {
      return null;
    }
  }

  async function refreshSession() {
    const client = getClient();
    if (!client || !client.auth || typeof client.auth.getSession !== 'function') {
      return null;
    }
    const { data, error } = await client.auth.getSession();
    if (error) {
      UM.state.session = null;
      UM.state.user = null;
      return null;
    }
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
    return UM.state.session;
  }

  async function loadUserOrganizations() {
    const client = getClient();
    const u = user();
    if (!client || !u?.id) {
      UM.state.organizations = [];
      return [];
    }

    try {
      const { data: profile } = await client
        .from('profiles')
        .select('id, full_name, global_role, active')
        .eq('id', u.id)
        .maybeSingle();

      if (profile) {
        UM.state.profile = profile;
        u.global_role = profile.global_role || '';
        if (profile.full_name) u.name = profile.full_name;
      }

      if (profile?.global_role === 'super_admin') {
        const { data: orgs, error } = await client
          .from('organizations')
          .select('*')
          .order('name', { ascending: true });
        if (!error && Array.isArray(orgs)) {
          UM.state.organizations = orgs.map(normalizeOrganization).filter(Boolean);
        }
      } else {
        const { data: memberships, error } = await client
          .from('organization_members')
          .select('organization_id, role, active, organizations(*)')
          .eq('user_id', u.id)
          .eq('active', true);

        if (!error && Array.isArray(memberships)) {
          UM.state.organizations = memberships
            .map((m) => normalizeOrganization(m.organizations || { id: m.organization_id }))
            .filter(Boolean);
        }
      }
    } catch (_) {
      // Conserve le cache existant en cas d'erreur réseau/RLS
    }

    const current = organization();
    if (!current && UM.state.organizations.length > 0) {
      setOrganization(UM.state.organizations[0], { silent: false });
    } else if (
      current &&
      UM.state.organizations.length > 0 &&
      UM.state.profile?.global_role !== 'super_admin' &&
      !UM.state.organizations.some((o) => o.id === current.id)
    ) {
      // Isolation stricte : si l'utilisateur n'appartient plus à l'org courante, bascule ou efface
      setOrganization(UM.state.organizations[0] || null, { silent: false });
    }

    return UM.state.organizations;
  }

  function ensureToastContainer() {
    let el = document.getElementById('um-toast-container');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'um-toast-container';
    el.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:9999;display:flex;flex-direction:column;gap:8px;max-width:360px;';
    document.body.appendChild(el);
    return el;
  }

  function toast(message, type) {
    const text = clean(message);
    if (!text) return;
    const kind = type || 'info';
    if (typeof document === 'undefined' || !document.body) return;

    const colors = {
      success: { bg: '#f0fdf4', border: '#86efac', fg: '#166534' },
      error: { bg: '#fef2f2', border: '#fca5a5', fg: '#991b1b' },
      warn: { bg: '#fffbeb', border: '#fcd34d', fg: '#92400e' },
      info: { bg: '#eff6ff', border: '#93c5fd', fg: '#1e40af' }
    };
    const c = colors[kind] || colors.info;

    const container = ensureToastContainer();
    const item = document.createElement('div');
    item.style.cssText = `background:${c.bg};border:1px solid ${c.border};color:${c.fg};padding:10px 14px;border-radius:8px;font-size:13px;box-shadow:0 4px 12px rgba(0,0,0,.08);`;
    item.innerHTML = escapeHtml(text);
    container.appendChild(item);

    setTimeout(() => {
      item.remove();
    }, 4200);
  }

  async function confirmDialog(message) {
    return window.confirm(String(message || 'Confirmer cette opération ?'));
  }

  async function callSuperApi(payload, options) {
    const opts = options || {};
    const client = getClient();
    if (!client || !client.functions || typeof client.functions.invoke !== 'function') {
      throw new Error('Edge Functions Supabase indisponibles.');
    }
    if (!UM.state.online) {
      throw new Error('Hors connexion : appel super-api impossible.');
    }

    const body = Object.assign({}, payload || {});
    if (opts.requireOrg !== false && body.organization_id === undefined) {
      body.organization_id = requireOrganization();
    }

    const result = await client.functions.invoke('super-api', { body });
    if (!result) throw new Error('Aucune réponse de super-api.');
    if (result.error) {
      const msg =
        result.data?.message ||
        result.data?.error ||
        result.error.message ||
        'Erreur super-api.';
      throw new Error(msg);
    }
    if (!result.data || result.data.success === false) {
      throw new Error(result.data?.message || result.data?.error || 'Opération refusée.');
    }
    return result.data;
  }

  function bindNetworkListeners() {
    if (UM.state._networkBound || typeof window === 'undefined') return;
    UM.state._networkBound = true;

    const updateOnline = () => {
      UM.state.online = navigator.onLine !== false;
      window.dispatchEvent(
        new CustomEvent('um:connectivityChanged', { detail: { online: UM.state.online } })
      );
    };

    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
  }

  async function init(client) {
    bindNetworkListeners();
    if (client) setClient(client);
    restorePersistedOrganization();
    await refreshSession();
    if (user()) {
      await loadUserOrganizations();
    }
    UM.state.initialized = true;
    return UM.state;
  }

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
    callSuperApi,
    toast,
    confirm: confirmDialog,
    init
  });
})();
