
/* =====================================================
   U-MEAL PRO
   MOTEUR CENTRAL
   Version 3.0 - SUPABASE AUTH
   Données locales conservées dans IndexedDB
   ===================================================== */

(function () {
  'use strict';

  const SEED = window.UM_SEED;
  const CONFIG = window.UM_CONFIG;

  if (!SEED) {
    throw new Error('Le fichier seed.js est absent ou non chargé.');
  }

  if (!CONFIG || !CONFIG.SUPABASE_URL || !CONFIG.SUPABASE_ANON_KEY) {
    throw new Error('La configuration Supabase est absente ou incomplète.');
  }

  if (!window.supabase || !window.supabase.createClient) {
    throw new Error('La bibliothèque Supabase n’est pas chargée.');
  }

  const UM = window.UM = {};

  UM.APP = SEED.APP;
  UM.ROLES = SEED.ROLES;
  UM.SECTORS = SEED.SECTORS;
  UM.MODULES = SEED.MODULES;
  UM.PHASES = SEED.PHASES;
  UM.PERMISSIONS = SEED.PERMISSIONS;

  UM.state = {
    db: null,
    user: null,
    organization: null,
    supabase: null,
    ready: false
  };

  const DB_NAME = 'UMEAL_PRO_DATABASE';
  const DB_VERSION = 1;

  const STORES = [
    'users',
    'orgs',
    'projects',
    'beneficiaries',
    'groups',
    'activities',
    'indicators',
    'records',
    'fields',
    'modules',
    'missions',
    'distributions',
    'trainings',
    'budgets',
    'expenses',
    'complaints',
    'evaluations',
    'risks',
    'reports',
    'settings',
    'logs',
    'meta'
  ];

  /* =========================================
     CLIENT SUPABASE
     ========================================= */

  UM.supabase = function () {
    if (!UM.state.supabase) {
      throw new Error('Supabase n’est pas initialisé.');
    }

    return UM.state.supabase;
  };

  /* =========================================
     OUTILS
     ========================================= */

  UM.id = function () {
    return 'UM-' + Date.now() + '-' +
      Math.random().toString(36).slice(2, 9);
  };

  UM.now = function () {
    return new Date().toISOString();
  };

  UM.clone = function (value) {
    return structuredClone(value);
  };

  UM.hash = async function (value) {
    const data = new TextEncoder().encode(value);
    const hash = await crypto.subtle.digest('SHA-256', data);

    return Array.from(new Uint8Array(hash))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  };

  /* =========================================
     BASE DE DONNEES LOCALE
     ========================================= */

  UM.openDB = function () {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = event => {
        const db = event.target.result;

        STORES.forEach(name => {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: 'id' });
          }
        });
      };

      request.onsuccess = () => {
        UM.state.db = request.result;
        resolve(request.result);
      };

      request.onerror = () => reject(request.error);
    });
  };

  UM.store = function (name, mode = 'readonly') {
    if (!UM.state.db) {
      throw new Error('La base de données n’est pas ouverte.');
    }

    if (!STORES.includes(name)) {
      throw new Error('Magasin de données inconnu : ' + name);
    }

    return UM.state.db
      .transaction(name, mode)
      .objectStore(name);
  };

  UM.get = function (name, id) {
    return new Promise((resolve, reject) => {
      const request = UM.store(name).get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  };

  UM.all = function (name) {
    return new Promise((resolve, reject) => {
      const request = UM.store(name).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  };

  UM.save = function (name, data) {
    return new Promise((resolve, reject) => {
      const request = UM.store(name, 'readwrite').put(data);
      request.onsuccess = () => resolve(data);
      request.onerror = () => reject(request.error);
    });
  };

  UM.remove = function (name, id) {
    return new Promise((resolve, reject) => {
      const request = UM.store(name, 'readwrite').delete(id);
      request.onsuccess = () => resolve(true);
      request.onerror = () => reject(request.error);
    });
  };

  /* =========================================
     PROFIL SUPABASE
     ========================================= */

  UM.loadProfile = async function (authUser) {
    const client = UM.supabase();

    const { data: profile, error } = await client
      .from('profiles')
      .select('id, full_name, global_role, active')
      .eq('id', authUser.id)
      .single();

    if (error) {
      throw new Error(
        'Impossible de charger le profil Supabase : ' + error.message
      );
    }

    if (!profile || profile.active !== true) {
      throw new Error('Ce compte est désactivé ou son profil est introuvable.');
    }

    const user = {
      id: authUser.id,
      name: profile.full_name || authUser.email || 'Utilisateur',
      email: authUser.email,
      role: profile.global_role || 'user',
      orgId: null,
      active: profile.active,
      permissions: {}
    };

    UM.state.user = user;

    return user;
  };

  /* =========================================
     AUTHENTIFICATION SUPABASE
     ========================================= */

  UM.hasAdmin = async function () {
    // Les comptes sont désormais gérés dans Supabase.
    // On affiche toujours l'écran de connexion.
    return true;
  };

  UM.createAdmin = async function () {
    throw new Error(
      'La création du Super Administrateur se fait désormais dans Supabase.'
    );
  };

  UM.login = async function (email, password) {
    if (!email || !password) {
      throw new Error('Adresse e-mail et mot de passe obligatoires.');
    }

    const client = UM.supabase();

    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password: password
    });

    if (error) {
      throw new Error('Connexion impossible : ' + error.message);
    }

    if (!data.user) {
      throw new Error('Supabase n’a retourné aucun utilisateur.');
    }

    try {
      const user = await UM.loadProfile(data.user);

      await UM.log('LOGIN', user.id);

      return user;
    } catch (error) {
      await client.auth.signOut();
      UM.state.user = null;
      throw error;
    }
  };

  UM.logout = async function () {
    const client = UM.supabase();

    UM.state.user = null;
    UM.state.organization = null;

    sessionStorage.removeItem('umeal_org');

    const { error } = await client.auth.signOut();

    if (error) {
      console.error('Erreur de déconnexion Supabase :', error.message);
    }
  };

  UM.restoreSession = async function () {
    const client = UM.supabase();

    const { data, error } = await client.auth.getSession();

    if (error) {
      throw new Error('Impossible de restaurer la session : ' + error.message);
    }

    const session = data.session;

    if (!session || !session.user) {
      UM.state.user = null;
      return null;
    }

    try {
      return await UM.loadProfile(session.user);
    } catch (error) {
      await client.auth.signOut();
      UM.state.user = null;
      throw error;
    }
  };

  UM.user = function () {
    return UM.state.user;
  };

  UM.isSuper = function () {
    return UM.user()?.role === 'super_admin';
  };

  UM.can = function (moduleId, permission) {
    if (UM.isSuper()) return true;

    const user = UM.user();

    if (!user) return false;

    if (user.role === 'org_admin') return true;

    const rights = user.permissions || {};

    return rights[moduleId]?.includes(permission) || false;
  };

  /* =========================================
     ORGANISATIONS - STOCKAGE LOCAL CONSERVE
     ========================================= */

  UM.createOrg = async function (data) {
    if (!UM.isSuper()) {
      throw new Error('Autorisation insuffisante.');
    }

    if (!data.name || !data.name.trim()) {
      throw new Error('Le nom de l’organisation est obligatoire.');
    }

    const org = {
      id: UM.id(),
      name: data.name.trim(),
      acronym: data.acronym || '',
      country: data.country || '',
      address: data.address || '',
      domain: data.domain || '',
      phone: data.phone || '',
      email: data.email || '',
      logoData: data.logoData || null,
      active: true,
      createdAt: UM.now()
    };

    await UM.save('orgs', org);
    await UM.log('CREATE_ORGANIZATION', org.id);

    return org;
  };

  UM.org = function () {
    return UM.state.organization;
  };

  UM.switchOrg = async function (id) {
    if (!UM.isSuper()) {
      throw new Error(
        'Seul le Super Administrateur peut changer d’organisation.'
      );
    }

    const org = await UM.get('orgs', id);

    if (!org) {
      throw new Error('Organisation introuvable.');
    }

    UM.state.organization = org;
    sessionStorage.setItem('umeal_org', id);

    return org;
  };

  UM.orgId = function () {
    return UM.state.organization?.id || null;
  };

  /* =========================================
     JOURNAL D'ACTIVITES LOCAL
     ========================================= */

  UM.log = async function (action, target) {
    if (!UM.state.db) return null;

    return UM.save('logs', {
      id: UM.id(),
      action,
      target: target || null,
      userId: UM.user()?.id || null,
      date: UM.now()
    });
  };

  /* =========================================
     EXPORTATION DES DONNEES LOCALES
     ========================================= */

  UM.exportData = async function () {
    const result = {};

    for (const name of STORES) {
      result[name] = await UM.all(name);
    }

    return {
      application: UM.APP.name,
      version: UM.APP.version,
      exportedAt: UM.now(),
      data: result
    };
  };

  /* =========================================
     RESTAURATION DES DONNEES LOCALES
     ========================================= */

  UM.importData = async function (backup) {
    if (!UM.isSuper()) {
      throw new Error('Autorisation insuffisante.');
    }

    if (!backup || !backup.data) {
      throw new Error('Fichier de sauvegarde invalide.');
    }

    for (const name of STORES) {
      const rows = backup.data[name] || [];

      for (const row of rows) {
        if (!row.id) continue;
        await UM.save(name, row);
      }
    }

    return true;
  };

  /* =========================================
     INITIALISATION GENERALE
     ========================================= */

  UM.init = async function () {
    UM.state.supabase = window.supabase.createClient(
      CONFIG.SUPABASE_URL,
      CONFIG.SUPABASE_ANON_KEY
    );

    await UM.openDB();
    await UM.restoreSession();

    UM.state.ready = true;

    return true;
  };

})();
