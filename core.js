/* =====================================================
   U-MEAL PRO
   MOTEUR CENTRAL
   Version 2.0
   ===================================================== */

(function () {
  'use strict';

  const SEED = window.UM_SEED;

  if (!SEED) {
    throw new Error('Le fichier seed.js est absent ou non chargé.');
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
     BASE DE DONNEES
     ========================================= */

  UM.openDB = function () {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = event => {
        const db = event.target.result;

        STORES.forEach(name => {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, {
              keyPath: 'id'
            });
          }
        });
      };

      request.onsuccess = () => {
        UM.state.db = request.result;
        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error);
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
     AUTHENTIFICATION
     ========================================= */

  UM.hasAdmin = async function () {
    const users = await UM.all('users');

    return users.some(user => user.role === 'super_admin');
  };

  UM.createAdmin = async function (data) {
    if (await UM.hasAdmin()) {
      throw new Error('Le compte administrateur existe déjà.');
    }

    if (!data.name || !data.email || !data.password) {
      throw new Error('Tous les champs obligatoires doivent être remplis.');
    }

    if (data.password.length < 10) {
      throw new Error('Le mot de passe doit contenir au moins 10 caractères.');
    }

    const users = await UM.all('users');

    if (users.some(u => u.email.toLowerCase() === data.email.trim().toLowerCase())) {
      throw new Error('Cette adresse e-mail est déjà utilisée.');
    }

    const user = {
      id: UM.id(),
      name: data.name.trim(),
      email: data.email.trim().toLowerCase(),
      passwordHash: await UM.hash(data.password),
      role: 'super_admin',
      orgId: null,
      active: true,
      createdAt: UM.now()
    };

    await UM.save('users', user);

    await UM.log('CREATE_SUPER_ADMIN', user.id);

    return user;
  };

  UM.login = async function (email, password) {
    if (!email || !password) {
      throw new Error('Identifiant et mot de passe obligatoires.');
    }

    const users = await UM.all('users');

    const user = users.find(u =>
      u.email === email.trim().toLowerCase()
    );

    if (!user || !user.active) {
      throw new Error('Identifiant ou mot de passe incorrect.');
    }

    const passwordHash = await UM.hash(password);

    if (passwordHash !== user.passwordHash) {
      throw new Error('Identifiant ou mot de passe incorrect.');
    }

    UM.state.user = user;

    sessionStorage.setItem('umeal_user', user.id);

    await UM.log('LOGIN', user.id);

    return user;
  };

  UM.logout = function () {
    UM.state.user = null;
    UM.state.organization = null;

    sessionStorage.removeItem('umeal_user');
  };

  UM.restoreSession = async function () {
    const id = sessionStorage.getItem('umeal_user');

    if (!id) return null;

    const user = await UM.get('users', id);

    if (!user || !user.active) {
      sessionStorage.removeItem('umeal_user');
      return null;
    }

    UM.state.user = user;

    if (user.orgId) {
      UM.state.organization = await UM.get('orgs', user.orgId);
    }

    return user;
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
     ORGANISATIONS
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
      throw new Error('Seul le Super Administrateur peut changer d’organisation.');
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
     JOURNAL D'ACTIVITES
     ========================================= */

  UM.log = async function (action, target) {
    return UM.save('logs', {
      id: UM.id(),
      action,
      target: target || null,
      userId: UM.user()?.id || null,
      date: UM.now()
    });
  };

  /* =========================================
     EXPORTATION DES DONNEES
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
     RESTAURATION DES DONNEES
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
     INITIALISATION
     ========================================= */

  UM.init = async function () {
    await UM.openDB();

    await UM.restoreSession();

    UM.state.ready = true;

    return true;
  };

})();
