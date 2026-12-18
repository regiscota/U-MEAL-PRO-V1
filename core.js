

/* =========================================================
   U-MEAL PRO
   MOTEUR CENTRAL
   Version 6.0
   SUPABASE AUTH + MULTI-ORGANISATIONS + INDEXEDDB
   ========================================================= */

(function () {
  'use strict';

  /* =====================================================
     1. VERIFICATION DES CONFIGURATIONS
     ===================================================== */

  const SEED = window.UM_SEED;
  const CONFIG = window.UM_CONFIG;

  if (!SEED) {
    throw new Error('Le fichier seed.js est absent ou non chargé.');
  }

  if (!CONFIG) {
    throw new Error('Le fichier config.js est absent ou non chargé.');
  }

  if (!CONFIG.SUPABASE_URL || !CONFIG.SUPABASE_ANON_KEY) {
    throw new Error('Configuration Supabase incomplète.');
  }

  if (!window.supabase || !window.supabase.createClient) {
    throw new Error('La bibliothèque Supabase est absente.');
  }

  /* =====================================================
     2. ESPACE CENTRAL
     ===================================================== */

  const UM = window.UM = window.UM || {};

  UM.VERSION = '6.0.0';
  UM.SEED = SEED;

  UM.STORES = [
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

  UM.DB_NAME = 'UMEAL_PRO_DATABASE';
  UM.DB_VERSION = 1;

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

  /* =====================================================
     3. OUTILS GENERAUX
     ===================================================== */

  UM.id = function () {
    if (window.crypto && window.crypto.randomUUID) {
      return window.crypto.randomUUID();
    }

    return 'um-' + Date.now().toString(36) +
      '-' + Math.random().toString(36).slice(2, 10);
  };

  UM.now = function () {
    return new Date().toISOString();
  };

  UM.clone = function (value) {
    if (value === undefined || value === null) return value;

    if (typeof structuredClone === 'function') {
      return structuredClone(value);
    }

    return JSON.parse(JSON.stringify(value));
  };

  UM.hash = async function (value) {
    const input = String(value);

    if (window.crypto && window.crypto.subtle) {
      const data = new TextEncoder().encode(input);
      const result = await window.crypto.subtle.digest('SHA-256', data);

      return Array.from(new Uint8Array(result))
        .map(function (byte) {
          return byte.toString(16).padStart(2, '0');
        })
        .join('');
    }

    let hash = 0;

    for (let i = 0; i < input.length; i++) {
      hash = ((hash << 5) - hash) + input.charCodeAt(i);
      hash |= 0;
    }

    return String(hash);
  };

  UM.safeSessionGet = function (key) {
    try {
      return sessionStorage.getItem(key);
    } catch (error) {
      return null;
    }
  };

  UM.safeSessionSet = function (key, value) {
    try {
      sessionStorage.setItem(key, value);
      return true;
    } catch (error) {
      return false;
    }
  };

  UM.safeSessionRemove = function (key) {
    try {
      sessionStorage.removeItem(key);
    } catch (error) {
      // Stockage de session indisponible.
    }
  };

  UM.errorMessage = function (error) {
    if (!error) return 'Une erreur inconnue est survenue.';

    return error.message ||
      error.error_description ||
      String(error);
  };

  /* =====================================================
     4. CLIENT SUPABASE
     ===================================================== */

  UM.getSupabase = function () {
    if (!UM.state.supabase) {
      UM.state.supabase = window.supabase.createClient(
        CONFIG.SUPABASE_URL,
        CONFIG.SUPABASE_ANON_KEY,
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
            storage: window.localStorage
          }
        }
      );
    }

    return UM.state.supabase;
  };

  /* =====================================================
     5. BASE LOCALE INDEXEDDB
     ===================================================== */

  UM.openDB = function () {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB n’est pas disponible sur cet appareil.'));
        return;
      }

      const request = indexedDB.open(
        UM.DB_NAME,
        UM.DB_VERSION
      );

      request.onupgradeneeded = function (event) {
        const db = event.target.result;

        UM.STORES.forEach(function (name) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, {
              keyPath: 'id'
            });
          }
        });
      };

      request.onsuccess = function () {
        UM.state.db = request.result;

        UM.state.db.onversionchange = function () {
          UM.state.db.close();
          UM.state.db = null;
        };

        resolve(UM.state.db);
      };

      request.onerror = function () {
        reject(
          request.error ||
          new Error('Impossible d’ouvrir la base locale.')
        );
      };

      request.onblocked = function () {
        reject(
          new Error('La base locale est bloquée par un autre onglet.')
        );
      };
    });
  };

  UM.store = function (name, mode) {
    if (!UM.state.db) {
      throw new Error('La base locale n’est pas initialisée.');
    }

    if (!UM.STORES.includes(name)) {
      throw new Error('Magasin IndexedDB inconnu : ' + name);
    }

    return UM.state.db.transaction(
      name,
      mode || 'readonly'
    ).objectStore(name);
  };

  UM.get = function (name, id) {
    return new Promise(function (resolve, reject) {
      let request;

      try {
        request = UM.store(name).get(id);
      } catch (error) {
        reject(error);
        return;
      }

      request.onsuccess = function () {
        resolve(request.result || null);
      };

      request.onerror = function () {
        reject(request.error);
      };
    });
  };

  UM.all = function (name) {
    return new Promise(function (resolve, reject) {
      let request;

      try {
        request = UM.store(name).getAll();
      } catch (error) {
        reject(error);
        return;
      }

      request.onsuccess = function () {
        resolve(request.result || []);
      };

      request.onerror = function () {
        reject(request.error);
      };
    });
  };

  UM.save = function (name, record) {
    return new Promise(function (resolve, reject) {
      if (!record || typeof record !== 'object') {
        reject(new Error('Enregistrement invalide.'));
        return;
      }

      const data = UM.clone(record);

      if (!data.id) {
        data.id = UM.id();
      }

      data.updated_at = UM.now();

      let request;

      try {
        request = UM.store(name, 'readwrite').put(data);
      } catch (error) {
        reject(error);
        return;
      }

      request.onsuccess = function () {
        resolve(data);
      };

      request.onerror = function () {
        reject(request.error);
      };
    });
  };

  UM.remove = function (name, id) {
    return new Promise(function (resolve, reject) {
      let request;

      try {
        request = UM.store(name, 'readwrite').delete(id);
      } catch (error) {
        reject(error);
        return;
      }

      request.onsuccess = function () {
        resolve(true);
      };

      request.onerror = function () {
        reject(request.error);
      };
    });
  };

  /* =====================================================
     6. NETTOYAGE DE LA SESSION UTILISATEUR
     ===================================================== */

  UM.clearUserState = function () {
    UM.state.user = null;
    UM.state.organization = null;
    UM.state.organizations = [];
    UM.state.memberships = [];
  };

  /* =====================================================
     7. CHARGEMENT DU PROFIL ET DES ORGANISATIONS
     ===================================================== */

  UM.loadProfile = async function (authUser) {
    if (!authUser || !authUser.id) {
      throw new Error('Utilisateur authentifié introuvable.');
    }

    UM.state.loadingProfile = true;
    UM.state.lastError = null;

    try {
      const client = UM.getSupabase();

      const profileResult = await client
        .from('profiles')
        .select('id, full_name, global_role, active')
        .eq('id', authUser.id)
        .single();

      if (profileResult.error) {
        throw profileResult.error;
      }

      const profile = profileResult.data;

      if (!profile || profile.active !== true) {
        throw new Error('Ce compte est désactivé.');
      }

      let organizations = [];
      let memberships = [];

      if (profile.global_role === 'super_admin') {
        const result = await client
          .from('organizations')
          .select('*')
          .eq('active', true);

        if (result.error) {
          throw result.error;
        }

        organizations = result.data || [];

      } else {
        const membershipResult = await client
          .from('organization_members')
          .select('*')
          .eq('user_id', authUser.id)
          .eq('active', true);

        if (membershipResult.error) {
          throw membershipResult.error;
        }

        memberships = membershipResult.data || [];

        const organizationIds = memberships
          .map(function (item) {
            return item.organization_id;
          })
          .filter(Boolean);

        if (organizationIds.length > 0) {
          const organizationResult = await client
            .from('organizations')
            .select('*')
            .in('id', organizationIds)
            .eq('active', true);

          if (organizationResult.error) {
            throw organizationResult.error;
          }

          organizations = organizationResult.data || [];
        }
      }

      const user = {
        id: profile.id,
        email: authUser.email || '',
        full_name: profile.full_name || authUser.email || '',
        global_role: profile.global_role || 'user',
        active: profile.active === true,
        created_at: authUser.created_at || null
      };

      UM.state.user = user;
      UM.state.organizations = organizations;
      UM.state.memberships = memberships;

      const savedOrganizationId =
        UM.safeSessionGet('UM_ACTIVE_ORGANIZATION');

      let selectedOrganization = null;

      if (savedOrganizationId) {
        selectedOrganization = organizations.find(function (org) {
          return org.id === savedOrganizationId;
        }) || null;
      }

      if (!selectedOrganization && organizations.length === 1) {
        selectedOrganization = organizations[0];
      }

      UM.state.organization = selectedOrganization;

      if (selectedOrganization) {
        UM.safeSessionSet(
          'UM_ACTIVE_ORGANIZATION',
          selectedOrganization.id
        );
      }

      await UM.log('profile_loaded', {
        user_id: user.id,
        organizations_count: organizations.length
      });

      return user;

    } catch (error) {
      UM.state.lastError = UM.errorMessage(error);
      UM.clearUserState();
      UM.safeSessionRemove('UM_ACTIVE_ORGANIZATION');

      throw error;

    } finally {
      UM.state.loadingProfile = false;
    }
  };

  /* =====================================================
     8. AUTHENTIFICATION
     ===================================================== */

  UM.login = async function (email, password) {
    UM.state.lastError = null;

    try {
      const client = UM.getSupabase();

      const result = await client.auth.signInWithPassword({
        email: String(email || '').trim(),
        password: String(password || '')
      });

      if (result.error) {
        throw result.error;
      }

      if (!result.data || !result.data.user) {
        throw new Error('La connexion n’a pas retourné de compte utilisateur.');
      }

      const user = await UM.loadProfile(result.data.user);

      await UM.log('login', {
        user_id: user.id
      });

      return user;

    } catch (error) {
      UM.state.lastError = UM.errorMessage(error);
      UM.clearUserState();

      try {
        await UM.getSupabase().auth.signOut();
      } catch (signOutError) {
        // Ne pas masquer l’erreur initiale.
      }

      throw error;
    }
  };

  UM.logout = async function () {
    const client = UM.getSupabase();

    try {
      await UM.log('logout', {
        user_id: UM.state.user ? UM.state.user.id : null
      });

      const result = await client.auth.signOut();

      if (result.error) {
        throw result.error;
      }

    } finally {
      UM.clearUserState();
      UM.safeSessionRemove('UM_ACTIVE_ORGANIZATION');
    }

    return true;
  };

  UM.restoreSession = async function () {
    const client = UM.getSupabase();

    const result = await client.auth.getSession();

    if (result.error) {
      throw result.error;
    }

    const session = result.data && result.data.session;

    if (!session || !session.user) {
      UM.clearUserState();
      return null;
    }

    try {
      return await UM.loadProfile(session.user);

    } catch (error) {
      try {
        await client.auth.signOut();
      } catch (signOutError) {
        // La session locale sera nettoyée.
      }

      UM.clearUserState();
      throw error;
    }
  };

  /* =====================================================
     9. UTILISATEUR ET AUTORISATIONS
     ===================================================== */

  UM.user = function () {
    return UM.state.user;
  };

  UM.isAuthenticated = function () {
    return !!UM.state.user;
  };

  UM.isSuper = function () {
    return !!(
      UM.state.user &&
      UM.state.user.global_role === 'super_admin'
    );
  };

  UM.isOrgAdmin = function (organizationId) {
    if (UM.isSuper()) return true;

    const targetId = organizationId ||
      (UM.state.organization && UM.state.organization.id);

    if (!targetId || !UM.state.user) return false;

    return UM.state.memberships.some(function (membership) {
      return membership.organization_id === targetId &&
        membership.active === true &&
        membership.role === 'org_admin';
    });
  };

  UM.can = function (permission, organizationId) {
    if (!UM.isAuthenticated()) return false;

    if (UM.isSuper()) return true;

    const targetId = organizationId ||
      (UM.state.organization && UM.state.organization.id);

    if (!targetId) return false;

    const membership = UM.state.memberships.find(function (item) {
      return item.organization_id === targetId &&
        item.active === true;
    });

    if (!membership) return false;

    const role = membership.role;

    const permissions = {
      org_admin: [
        'view', 'create', 'edit', 'delete',
        'export', 'approve', 'manage', 'import'
      ],
      project_manager: [
        'view', 'create', 'edit', 'export', 'approve', 'import'
      ],
      meal_manager: [
        'view', 'create', 'edit', 'export', 'approve', 'import'
      ],
      field_officer: [
        'view', 'create', 'edit', 'import'
      ],
      collector: [
        'view', 'create', 'import'
      ],
      data_officer: [
        'view', 'create', 'edit', 'export', 'import'
      ],
      viewer: [
        'view'
      ]
    };

    return (permissions[role] || []).includes(permission);
  };

  /* =====================================================
     10. GESTION DES ORGANISATIONS
     ===================================================== */

  UM.organizations = function () {
    return UM.state.organizations.slice();
  };

  UM.organization = function () {
    return UM.state.organization;
  };

  UM.switchOrg = async function (organizationId) {
    const organization = UM.state.organizations.find(function (item) {
      return item.id === organizationId;
    });

    if (!organization) {
      throw new Error('Organisation inaccessible ou introuvable.');
    }

    UM.state.organization = organization;

    UM.safeSessionSet(
      'UM_ACTIVE_ORGANIZATION',
      organization.id
    );

    await UM.log('organization_switched', {
      organization_id: organization.id
    });

    return organization;
  };

  UM.createOrg = async function (data) {
    if (!UM.isSuper()) {
      throw new Error(
        'Seul un super administrateur peut créer une organisation.'
      );
    }

    if (!data || !data.name) {
      throw new Error('Le nom de l’organisation est obligatoire.');
    }

    /*
      La création cloud nécessite de vérifier le schéma,
      les champs obligatoires et les politiques RLS.
      Cette fonction ne crée donc pas de fausse organisation
      locale présentée comme une organisation Supabase.
    */

    throw new Error(
      'La création d’organisation doit être activée après validation du schéma Supabase.'
    );
  };

  /* =====================================================
     11. JOURNALISATION LOCALE
     ===================================================== */

  UM.log = async function (action, details) {
    if (!UM.state.db) return null;

    const entry = {
      id: UM.id(),
      action: action || 'unknown',
      details: details || {},
      user_id: UM.state.user ? UM.state.user.id : null,
      organization_id: UM.state.organization
        ? UM.state.organization.id
        : null,
      created_at: UM.now()
    };

    try {
      return await UM.save('logs', entry);
    } catch (error) {
      return null;
    }
  };

  /* =====================================================
     12. EXPORTATION DES DONNEES LOCALES
     ===================================================== */

  UM.exportData = async function () {
    const output = {
      application: 'U-MEAL PRO',
      version: UM.VERSION,
      exported_at: UM.now(),
      stores: {}
    };

    for (const name of UM.STORES) {
      output.stores[name] = await UM.all(name);
    }

    return output;
  };

  /* =====================================================
     13. IMPORTATION DES DONNEES LOCALES
     ===================================================== */

  UM.importData = async function (data) {
    if (!data || typeof data !== 'object' || !data.stores) {
      throw new Error('Fichier d’importation invalide.');
    }

    const summary = {
      imported: 0,
      skipped: 0,
      errors: []
    };

    for (const name of UM.STORES) {
      const records = data.stores[name];

      if (!Array.isArray(records)) continue;

      for (const record of records) {
        if (!record || !record.id) {
          summary.skipped++;
          continue;
        }

        try {
          await UM.save(name, record);
          summary.imported++;
        } catch (error) {
          summary.errors.push({
            store: name,
            id: record.id,
            message: UM.errorMessage(error)
          });
        }
      }
    }

    await UM.log('data_imported', summary);

    return summary;
  };

  /* =====================================================
     14. INITIALISATION DU MOTEUR
     ===================================================== */

  UM.init = async function () {
    if (UM.state.ready) return true;

    UM.state.lastError = null;

    try {
      UM.getSupabase();

      await UM.openDB();

      try {
        await UM.restoreSession();
      } catch (error) {
        UM.state.lastError = UM.errorMessage(error);
        console.error(
          'U-MEAL PRO : restauration de session impossible.',
          error
        );
      }

      UM.state.ready = true;

      return true;

    } catch (error) {
      UM.state.lastError = UM.errorMessage(error);

      console.error(
        'U-MEAL PRO : erreur d’initialisation.',
        error
      );

      throw error;
    }
  };

  /* =====================================================
     15. OUTILS DE CONTROLE
     ===================================================== */

  UM.isReady = function () {
    return UM.state.ready === true;
  };

  UM.getLastError = function () {
    return UM.state.lastError;
  };

  UM.getVersion = function () {
    return UM.VERSION;
  };

  /* =====================================================
     FIN DU MOTEUR CENTRAL
     ===================================================== */

})();
