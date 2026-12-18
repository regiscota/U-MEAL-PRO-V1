/* =====================================================
   U-MEAL PRO
   MOTEUR CENTRAL
   Version 5.0 - SUPABASE AUTH + ORGANISATIONS
   IndexedDB conservé - Chargement renforcé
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
    throw new Error('La bibliothèque Supabase est absente.');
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
    ready: false,
    loadingProfile: false,
    lastError: null
  };

  const DB_NAME = 'UMEAL_PRO_DATABASE';
  const DB_VERSION = 1;

  const STORES = [
    'users', 'orgs', 'projects', 'beneficiaries', 'groups',
    'activities', 'indicators', 'records', 'fields', 'modules',
    'missions', 'distributions', 'trainings', 'budgets',
    'expenses', 'complaints', 'evaluations', 'risks',
    'reports', 'settings', 'logs', 'meta'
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
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Le calcul sécurisé SHA-256 est indisponible.');
    }

    const data = new TextEncoder().encode(String(value));
    const hash = await window.crypto.subtle.digest('SHA-256', data);

    return Array.from(new Uint8Array(hash))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  };

  UM.safeSessionGet = function (key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (error) {
      console.warn('Lecture de session impossible :', error.message);
      return null;
    }
  };

  UM.safeSessionSet = function (key, value) {
    try {
      window.sessionStorage.setItem(key, value);
      return true;
    } catch (error) {
      console.warn('Enregistrement de session impossible :', error.message);
      return false;
    }
  };

  UM.safeSessionRemove = function (key) {
    try {
      window.sessionStorage.removeItem(key);
    } catch (error) {
      console.warn('Suppression de session impossible :', error.message);
    }
  };

  /* =========================================
     BASE LOCALE INDEXEDDB
     ========================================= */

  UM.openDB = function () {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB n’est pas disponible.'));
        return;
      }

      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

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
          'Impossible d’ouvrir la base locale.'
        ));
      };

      request.onblocked = () => {
        console.warn('Ouverture IndexedDB bloquée par un autre onglet.');
      };
    });
  };

  UM.store = function (name, mode = 'readonly') {
    if (!UM.state.db) {
      throw new Error('La base locale n’est pas ouverte.');
    }

    if (!STORES.includes(name)) {
      throw new Error('Magasin inconnu : ' + name);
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
      if (!data || typeof data !== 'object' || !data.id) {
        reject(new Error('Enregistrement impossible : identifiant manquant.'));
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
     NETTOYAGE DE L'ETAT UTILISATEUR
     ========================================= */

  UM.clearUserState = function () {
    UM.state.user = null;
    UM.state.organization = null;
    UM.state.organizations = [];
    UM.state.memberships = [];
    UM.state.lastError = null;
  };

  /* =========================================
     CHARGEMENT DU PROFIL ET DES ORGANISATIONS
     ========================================= */

UM.loadProfile = async function (authUser) {
  if (!authUser || !authUser.id) {
    throw new Error('Utilisateur Supabase invalide.');
  }

  const client = UM.supabase();

  UM.state.loadingProfile = true;
  UM.state.lastError = null;

  try {
    // 1. Charger le profil
    const { data: profile, error: profileError } = await client
      .from('profiles')
      .select('id, full_name, global_role, active')
      .eq('id', authUser.id)
      .single();

    if (profileError) {
      throw new Error('Chargement du profil impossible : ' + profileError.message);
    }

    if (!profile || profile.active !== true) {
      throw new Error('Profil introuvable ou compte désactivé.');
    }

    const isSuperAdmin = profile.global_role === 'super_admin';

    // 2. Charger les appartenances actives
    const { data: memberships, error: membershipError } = await client
      .from('organization_members')
      .select('organization_id, role, active')
      .eq('user_id', authUser.id)
      .eq('active', true);

    if (membershipError) {
      throw new Error('Chargement des appartenances impossible : ' + membershipError.message);
    }

    const activeMemberships = Array.isArray(memberships) ? memberships : [];

    const organizationIds = [
      ...new Set(
        activeMemberships
          .map(item => item.organization_id)
          .filter(Boolean)
      )
    ];

    // 3. Charger les organisations
    let organizations = [];

    if (isSuperAdmin) {
      // Le Super Administrateur voit toutes les organisations actives
      const { data, error } = await client
        .from('organizations')
        .select('*')
        .eq('active', true);

      if (error) {
        throw new Error('Chargement des organisations impossible : ' + error.message);
      }

      organizations = Array.isArray(data) ? data : [];

    } else if (organizationIds.length > 0) {
      // Les autres utilisateurs voient leurs organisations autorisées
      const { data, error } = await client
        .from('organizations')
        .select('*')
        .in('id', organizationIds)
        .eq('active', true);

      if (error) {
        throw new Error('Chargement des organisations impossible : ' + error.message);
      }

      organizations = Array.isArray(data) ? data : [];
    }

    // 4. Construire l'utilisateur
    const user = {
      id: authUser.id,
      name: profile.full_name || authUser.email || 'Utilisateur',
      email: authUser.email || null,
      role: profile.global_role || 'user',
      active: profile.active,
      orgId: null,
      organizationRole: null,
      permissions: {}
    };

    // 5. Actualiser l'état central
    UM.state.user = user;
    UM.state.memberships = activeMemberships;
    UM.state.organizations = organizations;
    UM.state.organization = null;

    // 6. Restaurer l'organisation précédemment sélectionnée
    const savedOrgId = UM.safeSessionGet('umeal_org');

    if (savedOrgId) {
      const savedOrg = organizations.find(org => org.id === savedOrgId);

      if (savedOrg) {
        const membership = activeMemberships.find(
          item => item.organization_id === savedOrgId
        );

        if (isSuperAdmin || membership) {
          UM.state.organization = savedOrg;
          user.orgId = savedOrg.id;
          user.organizationRole = membership?.role || null;
        }
      } else {
        UM.safeSessionRemove('umeal_org');
      }
    }

    // 7. Sélection automatique si une seule organisation existe
    if (!UM.state.organization && organizations.length === 1) {
      const org = organizations[0];

      const membership = activeMemberships.find(
        item => item.organization_id === org.id
      );

      UM.state.organization = org;
      user.orgId = org.id;
      user.organizationRole = membership?.role || null;

      UM.safeSessionSet('umeal_org', org.id);
    }

    console.info('U-MEAL PRO : profil et organisations chargés.', {
      role: user.role,
      superAdmin: isSuperAdmin,
      appartenances: activeMemberships.length,
      organisations: organizations.length
    });

    return user;

  } catch (error) {
    UM.state.lastError = error.message;
    UM.clearUserState();
    throw error;

  } finally {
    UM.state.loadingProfile = false;
  }
};

 
