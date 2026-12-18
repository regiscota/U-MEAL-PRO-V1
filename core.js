

/* =====================================================
   U-MEAL PRO
   MOTEUR CENTRAL
   Version 4.0 - SUPABASE AUTH + ORGANISATIONS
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

  /* =========================================
     ETAT GENERAL
     ========================================= */

  UM.state = {
    db: null,
    user: null,
    organization: null,
    organizations: [],
    memberships: [],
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
     OUTILS GENERAUX
     ========================================= */

  UM.id = function () {
    return 'UM-' + Date.now() + '-' +
      Math.random().toString(36).slice(2, 9);
  };

  UM.now = function () {
    return new Date().toISOString();
  };

  UM.clone = function (value) {
    if (typeof structuredClone === 'function') {
      return structuredClone(value);
    }

    return JSON.parse(JSON.stringify(value));
  };

  UM.hash = async function (value) {
    if (!crypto || !crypto.subtle) {
      throw new Error('Le calcul sécurisé SHA-256 est indisponible.');
    }

    const data = new TextEncoder().encode(String(value));
    const hash = await crypto.subtle.digest('SHA-256', data);

    return Array.from(new Uint8Array(hash))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  };

  /* =========================================
     BASE DE DONNEES LOCALE INDEXEDDB
     ========================================= */

  UM.openDB = function () {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB n’est pas disponible sur cet appareil.'));
        return;
      }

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

        UM.state.db.onversionchange = () => {
          UM.state.db.close();
          UM.state.db = null;
        };

        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error || new Error(
          'Impossible d’ouvrir la base de données locale.'
        ));
      };

      request.onblocked = () => {
        console.warn(
          'Ouverture IndexedDB bloquée par un autre onglet.'
        );
      };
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

      request.onsuccess = () => {
        resolve(request.result || null);
      };

      request.onerror = () => reject(request.error);
    });
  };

  UM.all = function (name) {
    return new Promise((resolve, reject) => {
      const request = UM.store(name).getAll();

      request.onsuccess = () => {
        resolve(request.result || []);
      };

      request.onerror = () => reject(request.error);
    });
  };

  UM.save = function (name, data) {
    return new Promise((resolve, reject) => {
      if (!data || typeof data !== 'object' || !data.id) {
        reject(new Error(
          'Enregistrement impossible : identifiant manquant.'
        ));
        return;
      }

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
     PROFIL ET ORGANISATIONS SUPABASE
     ========================================= */

  UM.loadProfile = async function (authUser) {
    const client = UM.supabase();

    // 1. Charger le profil
    const { data: profile, error: profileError } = await client
      .from('profiles')
      .select('id, full_name, global_role, active')
      .eq('id', authUser.id)
      .single();

    if (profileError) {
      throw new Error(
        'Impossible de charger le profil Supabase : ' +
        profileError.message
      );
    }

    if (!profile || profile.active !== true) {
      throw new Error(
        'Ce compte est désactivé ou son profil est introuvable.'
      );
    }

    // 2. Charger les appartenances actives
    const { data: memberships, error: membershipError } = await client
      .from('organization_members')
      .select('organization_id, role, active')
      .eq('user_id', authUser.id)
      .eq('active', true);

    if (membershipError) {
      throw new Error(
        'Impossible de charger les appartenances : ' +
        membershipError.message
      );
    }

    const activeMemberships = memberships || [];

    const organizationIds = [
      ...new Set(
        activeMemberships.map(m => m.organization_id)
      )
    ];

    // 3. Charger les organisations accessibles
    let organizations = [];

    if (organizationIds.length > 0) {
      const { data, error } = await client
        .from('organizations')
        .select('*')
        .in('id', organizationIds);

      if (error) {
        throw new Error(
          'Impossible de charger les organisations : ' +
          error.message
        );
      }

      organizations = data || [];
    }

    // 4. Construire le profil
    const user = {
      id: authUser.id,
      name: profile.full_name || authUser.email || 'Utilisateur',
      email: authUser.email,
      role: profile.global_role || 'user',
      active: profile.active,
      orgId: null,
      organizationRole: null,
      permissions: {}
    };

    UM.state.user = user;
    UM.state.memberships = activeMemberships;
    UM.state.organizations = organizations;
    UM.state.organization = null;

    // 5. Restaurer l'organisation précédemment sélectionnée
    const savedOrgId = sessionStorage.getItem('umeal_org');

    if (savedOrgId) {
      const membership = activeMemberships.find(
        m => m.organization_id === savedOrgId
      );

      const savedOrg = organizations.find(
        o => o.id === savedOrgId
      );

      if (membership && savedOrg) {
        UM.state.organization = savedOrg;
        user.orgId = savedOrg.id;
        user.organizationRole = membership.role;
      } else {
        sessionStorage.removeItem('umeal_org');
      }
    }

    return user;
  };

  /* =========================================
     AUTHENTIFICATION SUPABASE
     ========================================= */

  UM.hasAdmin = async function () {
    return true;
  };

  UM.createAdmin = async function () {
    throw new Error(
      'La création du Super Administrateur se fait dans Supabase.'
    );
  };

  UM.login = async function (email, password) {
    if (!email || !password) {
      throw new Error(
        'Adresse e-mail et mot de passe obligatoires.'
      );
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
      UM.state.organization = null;
      UM.state.organizations = [];
      UM.state.memberships = [];

      throw error;
    }
  };

  UM.logout = async function () {
    const client = UM.supabase();

    UM.state.user = null;
    UM.state.organization = null;
    UM.state.organizations = [];
    UM.state.memberships = [];

    sessionStorage.removeItem('umeal_org');

    const { error } = await client.auth.signOut();

    if (error) {
      console.error(
        'Erreur de déconnexion Supabase :',
        error.message
      );

      throw new Error(
        'La déconnexion Supabase a échoué : ' + error.message
      );
    }

    return true;
  };

  UM.restoreSession = async function () {
    const client = UM.supabase();

    const { data, error } = await client.auth.getSession();

    if (error) {
      throw new Error(
        'Impossible de restaurer la session : ' + error.message
      );
    }

    const session = data.session;

    if (!session || !session.user) {
      UM.state.user = null;
      UM.state.organization = null;
      UM.state.organizations = [];
      UM.state.memberships = [];

      return null;
    }

    try {
      return await UM.loadProfile(session.user);
    } catch (error) {
      await client.auth.signOut();

      UM.state.user = null;
      UM.state.organization = null;
      UM.state.organizations = [];
      UM.state.memberships = [];

      throw error;
    }
  };

  UM.user = function () {
    return UM.state.user;
  };

  UM.isSuper = function () {
    return UM.user()?.role === 'super_admin';
  };

  /* =========================================
     GESTION DES AUTORISATIONS
     ========================================= */

  UM.can = function (moduleId, permission) {
    const user = UM.user();

    if (!user) return false;

    if (user.role === 'super_admin') return true;

    const organizationId = UM.orgId();

    if (!organizationId) return false;

    const membership = UM.state.memberships.find(
      m => m.organization_id === organizationId
    );

    if (!membership) return false;

    if (membership.role === 'org_admin') return true;

    const rights = user.permissions || {};

    return Array.isArray(rights[moduleId])
      ? rights[moduleId].includes(permission)
      : false;
  };

  /* =========================================
     ORGANISATIONS
     ========================================= */

  UM.organizations = function () {
    return UM.state.organizations || [];
  };

  UM.org = function () {
    return UM.state.organization;
  };

  UM.orgId = function () {
    return UM.state.organization?.id || null;
  };

  UM.switchOrg = async function (id) {
    const user = UM.user();

    if (!user) {
      throw new Error('Vous devez être connecté.');
    }

    const org = UM.state.organizations.find(
      o => o.id === id
    );

    if (!org) {
      throw new Error(
        'Organisation introuvable ou accès non autorisé.'
      );
    }

    const membership = UM.state.memberships.find(
      m => m.organization_id === id
    );

    if (!UM.isSuper() && !membership) {
      throw new Error(
        'Vous ne disposez pas d’un accès à cette organisation.'
      );
    }

    UM.state.organization = org;
    user.orgId = org.id;
    user.organizationRole = membership?.role || null;

    sessionStorage.setItem('umeal_org', id);

    await UM.log('SWITCH_ORGANIZATION', id);

    return org;
  };
console.log('DIAGNOSTIC U-MEAL PRO', {
  utilisateur: authUser.id,
  profil: profile,
  appartenances: activeMemberships,
  organisations: organizations
});
  /* =========================================
     CREATION LOCALE D'ORGANISATION
     CONSERVEE POUR COMPATIBILITE
     ========================================= */

  UM.createOrg = async function (data) {
    if (!UM.isSuper()) {
      throw new Error('Autorisation insuffisante.');
    }

    if (!data || !data.name || !data.name.trim()) {
      throw new Error(
        'Le nom de l’organisation est obligatoire.'
      );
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

  /* =========================================
     JOURNAL D'ACTIVITES LOCAL
     ========================================= */

  UM.log = async function (action, target) {
    if (!UM.state.db) return null;

    return UM.save('logs', {
      id: UM.id(),
      action: action,
      target: target || null,
      userId: UM.user()?.id || null,
      organizationId: UM.orgId(),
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
     IMPORT PAR FUSION
     ========================================= */

  UM.importData = async function (backup) {
    if (!UM.isSuper()) {
      throw new Error('Autorisation insuffisante.');
    }

    if (
      !backup ||
      typeof backup !== 'object' ||
      !backup.data ||
      typeof backup.data !== 'object'
    ) {
      throw new Error('Fichier de sauvegarde invalide.');
    }

    for (const name of STORES) {
      const rows = backup.data[name];

      if (rows === undefined) continue;

      if (!Array.isArray(rows)) {
        throw new Error(
          'Données invalides dans le magasin : ' + name
        );
      }

      for (const row of rows) {
        if (!row || !row.id) continue;

        await UM.save(name, row);
      }
    }

    await UM.log('RESTORE_LOCAL_BACKUP', backup.exportedAt || null);

    return true;
  };

  /* =========================================
     INITIALISATION GENERALE
     ========================================= */

  UM.init = async function () {
    if (UM.state.ready) return true;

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
