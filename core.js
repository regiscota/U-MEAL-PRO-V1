/* =========================================================
   U-MEAL PRO
   MOTEUR CENTRAL
   Version 7.3.0
   SUPABASE AUTH + MULTI-ORGANISATIONS
   SUPABASE CRUD + INDEXEDDB CACHE
   ISOLATION DES DONNEES PAR ORGANISATION
   PROTECTION DES DONNEES HISTORIQUES NON IDENTIFIEES
   GESTION COMPLETE DES ORGANISATIONS
   CORRECTION CHARGEMENT AUTOMATIQUE DU PROFIL
   MEDIATHEQUE OFFLINE + FILE D'ATTENTE DES MEDIAS
   MIGRATION INDEXEDDB NON DESTRUCTIVE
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

  UM.VERSION = '7.3.0';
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
    'meta',
    'media',
    'media_queue'
  ];

  UM.DB_NAME = 'UMEAL_PRO_DATABASE';

  /*
   * Migration additive :
   * version 1 existante -> version 2.
   * Aucun magasin existant n'est supprimé.
   */

  UM.DB_VERSION = 2;

  UM.CLOUD_STORES = [
    'projects',
    'beneficiaries',
    'activities',
    'indicators'
  ];

  UM.ORG_SCOPED_STORES = [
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
    'media'
  ];

  UM.MEDIA_CATEGORIES = [
    'photos',
    'videos',
    'documents',
    'archives'
  ];

  UM.MEDIA_MAX_SIZE = 100 * 1024 * 1024;

  UM.state = {
    db: null,
    user: null,
    organization: null,
    organizations: [],
    memberships: [],
    supabase: null,
    ready: false,
    loadingProfile: false,
    lastError: null,
    lastSyncError: null,
    online: navigator.onLine
  };

  window.addEventListener('online', function () {
    UM.state.online = true;

    window.dispatchEvent(new CustomEvent('um:online'));
  });

  window.addEventListener('offline', function () {
    UM.state.online = false;

    window.dispatchEvent(new CustomEvent('um:offline'));
  });

  /* =====================================================
     3. OUTILS GENERAUX
     ===================================================== */

  UM.id = function () {
    if (window.crypto && window.crypto.randomUUID) {
      return window.crypto.randomUUID();
    }

    throw new Error(
      'Votre navigateur ne permet pas de générer un identifiant sécurisé.'
    );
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

    if (error.name === 'QuotaExceededError') {
      return 'Espace de stockage local insuffisant. Libérez de l’espace sur votre appareil.';
    }

    return error.message ||
      error.error_description ||
      String(error);
  };

  UM.requireOrganization = function () {
    if (!UM.state.user) {
      throw new Error('Vous devez être connecté.');
    }

    if (!UM.state.organization || !UM.state.organization.id) {
      throw new Error(
        'Aucune organisation active. Sélectionnez une organisation.'
      );
    }

    return UM.state.organization.id;
  };

  UM.isOrgScoped = function (name) {
    return UM.ORG_SCOPED_STORES.includes(name);
  };

  UM.getRecordOrganization = function (record) {
    if (!record || typeof record !== 'object') return null;

    return record.organization_id ||
      record.orgId ||
      record.organizationId ||
      null;
  };

  UM.assertRecordOrganization = function (record, organizationId) {
    if (!record || typeof record !== 'object') {
      throw new Error('Enregistrement invalide.');
    }

    const recordOrganization = UM.getRecordOrganization(record);

    if (!recordOrganization) {
      throw new Error(
        'Cette donnée ne possède pas d’organisation identifiable. ' +
        'Elle est conservée séparément et doit être vérifiée avant utilisation.'
      );
    }

    if (recordOrganization !== organizationId) {
      throw new Error(
        'Accès refusé : cette donnée appartient à une autre organisation.'
      );
    }

    return true;
  };

  UM.prepareLocalRecord = function (name, record) {
    const data = UM.clone(record || {});

    if (!UM.isOrgScoped(name)) {
      return data;
    }

    const organizationId = UM.requireOrganization();
    const existingOrganization = UM.getRecordOrganization(data);

    if (existingOrganization &&
        existingOrganization !== organizationId) {
      throw new Error(
        'Enregistrement refusé : organisation différente de l’organisation active.'
      );
    }

    data.orgId = organizationId;
    data.organization_id = organizationId;

    return data;
  };

  UM.filterOrganizationRecords = function (records, organizationId) {
    if (!Array.isArray(records)) return [];

    if (!organizationId) return [];

    return records.filter(function (record) {
      return UM.getRecordOrganization(record) === organizationId;
    });
  };

  /* =====================================================
     4. CLIENT SUPABASE
     ===================================================== */
   

  UM.getSupabase = function () {
    if (UM.state.supabase) {
      return UM.state.supabase;
    }

    if (!window.supabase ||
        typeof window.supabase.createClient !== 'function') {
      throw new Error('Bibliothèque Supabase indisponible.');
    }

    UM.state.supabase = window.supabase.createClient(
      CONFIG.SUPABASE_URL,
      CONFIG.SUPABASE_ANON_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'umeal-pro-auth'
        }
      }
    );

    return UM.state.supabase;
  };

  /* =====================================================
     5. BASE DE DONNEES LOCALE INDEXEDDB
     ===================================================== */

  UM.openDB = function () {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error(
          'IndexedDB est indisponible dans ce navigateur.'
        ));
        return;
      }

      if (UM.state.db) {
        resolve(UM.state.db);
        return;
      }

      let request;

      try {
        request = window.indexedDB.open(
          UM.DB_NAME,
          UM.DB_VERSION
        );
      } catch (error) {
        reject(error);
        return;
      }

      request.onupgradeneeded = function (event) {
        const db = event.target.result;

        UM.STORES.forEach(function (storeName) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, {
              keyPath: 'id'
            });
          }
        });
      };

      request.onsuccess = function (event) {
        const db = event.target.result;

        UM.STORES.forEach(function (storeName) {
          if (!db.objectStoreNames.contains(storeName)) {
            console.error(
              'U-MEAL PRO : magasin IndexedDB absent :',
              storeName
            );
          }
        });

        db.onversionchange = function () {
          db.close();
          UM.state.db = null;
        };

        UM.state.db = db;

        resolve(db);
      };

      request.onerror = function () {
        reject(
          request.error ||
          new Error('Impossible d’ouvrir la base IndexedDB.')
        );
      };

      request.onblocked = function () {
        console.warn(
          'U-MEAL PRO : ouverture IndexedDB bloquée par un autre onglet.'
        );
      };
    });
  };

  /*
   * Vérification de disponibilité d'un magasin.
   */

  UM.requireLocalStore = function (storeName) {
    if (!UM.state.db) {
      throw new Error(
        'Base locale non initialisée. Exécutez UM.init() avant utilisation.'
      );
    }

    if (!UM.STORES.includes(storeName)) {
      throw new Error('Magasin local inconnu : ' + storeName);
    }

    if (!UM.state.db.objectStoreNames.contains(storeName)) {
      throw new Error(
        'Magasin IndexedDB indisponible : ' + storeName
      );
    }

    return UM.state.db;
  };

  /*
   * Lecture d'un enregistrement local.
   */

  UM.getLocal = function (storeName, id) {
    return new Promise(function (resolve, reject) {
      let request;

      try {
        const db = UM.requireLocalStore(storeName);
        const transaction = db.transaction(
          [storeName],
          'readonly'
        );

        request = transaction
          .objectStore(storeName)
          .get(id);

        request.onsuccess = function () {
          resolve(request.result || null);
        };

        request.onerror = function () {
          reject(
            request.error ||
            new Error('Erreur de lecture dans ' + storeName)
          );
        };

      } catch (error) {
        reject(error);
      }
    });
  };

  /*
   * Lecture de tous les enregistrements locaux.
   */

  UM.allLocal = function (storeName) {
    return new Promise(function (resolve, reject) {
      let request;

      try {
        const db = UM.requireLocalStore(storeName);
        const transaction = db.transaction(
          [storeName],
          'readonly'
        );

        request = transaction
          .objectStore(storeName)
          .getAll();

        request.onsuccess = function () {
          resolve(Array.isArray(request.result)
            ? request.result
            : []);
        };

        request.onerror = function () {
          reject(
            request.error ||
            new Error('Erreur de lecture du magasin ' + storeName)
          );
        };

      } catch (error) {
        reject(error);
      }
    });
  };

  /*
   * Enregistrement local.
   * Les objets Blob des médias sont enregistrés par
   * saveMediaLocal(), sans passage par UM.clone().
   */

  UM.saveLocal = function (storeName, record) {
    return new Promise(function (resolve, reject) {
      try {
        const db = UM.requireLocalStore(storeName);

        if (!record || typeof record !== 'object') {
          throw new Error('Enregistrement local invalide.');
        }

        const data = Object.assign({}, record);

        if (!data.id) {
          data.id = UM.id();
        }

        const transaction = db.transaction(
          [storeName],
          'readwrite'
        );

        transaction.objectStore(storeName).put(data);

        transaction.oncomplete = function () {
          resolve(data);
        };

        transaction.onerror = function () {
          reject(
            transaction.error ||
            new Error('Impossible d’enregistrer dans ' + storeName)
          );
        };

        transaction.onabort = function () {
          reject(
            transaction.error ||
            new Error('Enregistrement local interrompu.')
          );
        };

      } catch (error) {
        reject(error);
      }
    });
  };

  /*
   * Suppression locale d'un enregistrement.
   */

  UM.removeLocal = function (storeName, id) {
    return new Promise(function (resolve, reject) {
      try {
        const db = UM.requireLocalStore(storeName);

        if (!id) {
          throw new Error('Identifiant local manquant.');
        }

        const transaction = db.transaction(
          [storeName],
          'readwrite'
        );

        transaction.objectStore(storeName).delete(id);

        transaction.oncomplete = function () {
          resolve(true);
        };

        transaction.onerror = function () {
          reject(
            transaction.error ||
            new Error('Impossible de supprimer dans ' + storeName)
          );
        };

        transaction.onabort = function () {
          reject(
            transaction.error ||
            new Error('Suppression locale interrompue.')
          );
        };

      } catch (error) {
        reject(error);
      }
    });
  };

  /* =====================================================
     FIN DES SECTIONS 4 ET 5
     ===================================================== */
  /* =====================================================
     6. MEDIATHEQUE - STOCKAGE LOCAL OFFLINE
     ===================================================== */

  /*
   * Vérification stricte d'un enregistrement média.
   */

  UM.assertMediaOrganization = function (media, organizationId) {
    if (!media || typeof media !== 'object') {
      throw new Error('Fichier média introuvable.');
    }

    const targetOrganization = organizationId ||
      UM.requireOrganization();

    UM.assertRecordOrganization(media, targetOrganization);

    return true;
  };

  UM.assertMediaQueueOrganization = function (task, organizationId) {
    if (!task || typeof task !== 'object') {
      throw new Error('Tâche de synchronisation introuvable.');
    }

    const targetOrganization = organizationId ||
      UM.requireOrganization();

    UM.assertRecordOrganization(task, targetOrganization);

    return true;
  };

  /*
   * Enregistrement d'un fichier local.
   *
   * Le Blob est stocké directement dans IndexedDB.
   * Il ne passe jamais par UM.clone().
   *
   * Une tâche d'upload est créée dans la file d'attente.
   */

  UM.saveMediaLocal = async function (file, metadata) {
    const organizationId = UM.requireOrganization();

    if (!file || !(file instanceof Blob)) {
      throw new Error('Le fichier fourni est invalide.');
    }

    if (!Number.isFinite(file.size) || file.size <= 0) {
      throw new Error('Le fichier est vide ou invalide.');
    }

    if (file.size > UM.MEDIA_MAX_SIZE) {
      throw new Error(
        'Le fichier dépasse la limite autorisée de 100 Mo.'
      );
    }

    const options = metadata || {};

    const category = options.category || 'documents';

    if (!UM.MEDIA_CATEGORIES.includes(category)) {
      throw new Error('Catégorie de fichier non autorisée.');
    }

    const now = UM.now();
    const mediaId = UM.id();
    const queueId = UM.id();

    const originalName = String(
      options.original_name ||
      options.name ||
      file.name ||
      'fichier'
    );

    const mediaRecord = {
      id: mediaId,

      organization_id: organizationId,
      orgId: organizationId,

      name: originalName,
      original_name: originalName,

      mime_type: file.type || 'application/octet-stream',
      size: file.size,

      category: category,

      blob: file,

      local_only: true,
      storage_path: null,

      sync_status: 'pending',

      created_at: now,
      updated_at: now,

      synced_at: null,
      last_error: null,

      uploaded_by: UM.state.user
        ? UM.state.user.id
        : null,

      description: options.description || '',
      tags: Array.isArray(options.tags)
        ? options.tags.slice()
        : []
    };

    const queueRecord = {
      id: queueId,

      media_id: mediaId,

      organization_id: organizationId,
      orgId: organizationId,

      action: 'upload',

      status: 'pending',

      attempts: 0,

      last_error: null,

      storage_path: null,

      created_at: now,
      updated_at: now
    };

    return new Promise(function (resolve, reject) {
      let transaction;

      try {
        transaction = UM.state.db.transaction(
          ['media', 'media_queue'],
          'readwrite'
        );

        transaction.objectStore('media').put(mediaRecord);
        transaction.objectStore('media_queue').put(queueRecord);

        transaction.oncomplete = function () {
          window.dispatchEvent(new CustomEvent('um:mediaQueued', {
            detail: {
              mediaId: mediaId,
              organizationId: organizationId,
              category: category
            }
          }));

          resolve(mediaRecord);
        };

        transaction.onerror = function () {
          const error = transaction.error;

          if (error && error.name === 'QuotaExceededError') {
            reject(new Error(
              'Espace de stockage local insuffisant. Libérez de l’espace sur votre appareil avant de réessayer.'
            ));
            return;
          }

          reject(
            error ||
            new Error('Impossible d’enregistrer le fichier localement.')
          );
        };

        transaction.onabort = function () {
          const error = transaction.error;

          if (error && error.name === 'QuotaExceededError') {
            reject(new Error(
              'Espace de stockage local insuffisant. Le fichier n’a pas été enregistré.'
            ));
            return;
          }

          reject(
            error ||
            new Error('Enregistrement local interrompu.')
          );
        };

      } catch (error) {
        if (error && error.name === 'QuotaExceededError') {
          reject(new Error(
            'Espace de stockage local insuffisant.'
          ));
          return;
        }

        reject(error);
      }
    });
  };

  /*
   * Récupération d'un média par son identifiant.
   * Le Blob reste disponible pour la consultation offline.
   */

  UM.getLocalMedia = async function (mediaId) {
    if (!mediaId) {
      throw new Error('Identifiant du fichier manquant.');
    }

    const organizationId = UM.requireOrganization();

    const media = await UM.getLocal('media', mediaId);

    if (!media) return null;

    UM.assertMediaOrganization(media, organizationId);

    return media;
  };

  /*
   * Liste des médias de l'organisation active.
   * Une catégorie peut être précisée.
   */

  UM.listLocalMedia = async function (category) {
    const organizationId = UM.requireOrganization();

    if (category &&
        !UM.MEDIA_CATEGORIES.includes(category)) {
      throw new Error('Catégorie de média invalide.');
    }

    const records = await UM.allLocal('media');

    return records
      .filter(function (media) {
        return UM.getRecordOrganization(media) === organizationId;
      })
      .filter(function (media) {
        return !category || media.category === category;
      })
      .sort(function (a, b) {
        return String(b.created_at || '')
          .localeCompare(String(a.created_at || ''));
      });
  };

  /*
   * Liste des tâches de synchronisation.
   * Les tâches d'autres organisations sont exclues.
   */

  UM.getMediaQueue = async function () {
    const organizationId = UM.requireOrganization();

    const tasks = await UM.allLocal('media_queue');

    return tasks
      .filter(function (task) {
        return UM.getRecordOrganization(task) === organizationId;
      })
      .sort(function (a, b) {
        return String(a.created_at || '')
          .localeCompare(String(b.created_at || ''));
      });
  };

  /*
   * Mise en cours de synchronisation.
   */

  UM.markMediaSyncing = async function (mediaId) {
    const organizationId = UM.requireOrganization();

    const media = await UM.getLocalMedia(mediaId);

    if (!media) {
      throw new Error('Fichier média introuvable.');
    }

    const queue = await UM.getMediaQueue();

    const task = queue.find(function (item) {
      return item.media_id === mediaId &&
        item.action === 'upload' &&
        item.status !== 'completed';
    });

    if (!task) {
      throw new Error('Tâche de synchronisation introuvable.');
    }

    UM.assertMediaQueueOrganization(task, organizationId);

    const now = UM.now();

    media.sync_status = 'syncing';
    media.updated_at = now;
    media.last_error = null;

    task.status = 'syncing';
    task.attempts = Number(task.attempts || 0) + 1;
    task.updated_at = now;
    task.last_error = null;

    return new Promise(function (resolve, reject) {
      let transaction;

      try {
        transaction = UM.state.db.transaction(
          ['media', 'media_queue'],
          'readwrite'
        );

        transaction.objectStore('media').put(media);
        transaction.objectStore('media_queue').put(task);

        transaction.oncomplete = function () {
          resolve(media);
        };

        transaction.onerror = function () {
          reject(
            transaction.error ||
            new Error('Impossible de mettre à jour le statut du média.')
          );
        };

        transaction.onabort = function () {
          reject(
            transaction.error ||
            new Error('Mise à jour du média interrompue.')
          );
        };

      } catch (error) {
        reject(error);
      }
    });
  };

  /*
   * Confirmation d'un upload réussi.
   *
   * Le Blob est conservé localement pour permettre
   * la consultation même sans Internet.
   */

  UM.markMediaSynced = async function (mediaId, storagePath) {
    const organizationId = UM.requireOrganization();

    if (!storagePath || typeof storagePath !== 'string') {
      throw new Error('Chemin de stockage Supabase manquant.');
    }

    const media = await UM.getLocalMedia(mediaId);

    if (!media) {
      throw new Error('Fichier média introuvable.');
    }

    const queue = await UM.getMediaQueue();

    const task = queue.find(function (item) {
      return item.media_id === mediaId &&
        item.action === 'upload';
    });

    if (!task) {
      throw new Error('Tâche de synchronisation introuvable.');
    }

    UM.assertMediaQueueOrganization(task, organizationId);

    const now = UM.now();

    media.sync_status = 'synced';
    media.local_only = false;
    media.storage_path = storagePath;
    media.synced_at = now;
    media.updated_at = now;
    media.last_error = null;

    task.status = 'completed';
    task.storage_path = storagePath;
    task.updated_at = now;
    task.last_error = null;

    return new Promise(function (resolve, reject) {
      let transaction;

      try {
        transaction = UM.state.db.transaction(
          ['media', 'media_queue'],
          'readwrite'
        );

        transaction.objectStore('media').put(media);
        transaction.objectStore('media_queue').put(task);

        transaction.oncomplete = function () {
          window.dispatchEvent(new CustomEvent('um:mediaSynced', {
            detail: {
              mediaId: mediaId,
              organizationId: organizationId,
              storagePath: storagePath
            }
          }));

          resolve(media);
        };

        transaction.onerror = function () {
          reject(
            transaction.error ||
            new Error('Impossible de confirmer la synchronisation.')
          );
        };

        transaction.onabort = function () {
          reject(
            transaction.error ||
            new Error('Confirmation de synchronisation interrompue.')
          );
        };

      } catch (error) {
        reject(error);
      }
    });
  };

  /*
   * Enregistrement d'une erreur de synchronisation.
   * Le fichier local n'est jamais supprimé.
   */

  UM.markMediaError = async function (mediaId, error) {
    const organizationId = UM.requireOrganization();

    const media = await UM.getLocalMedia(mediaId);

    if (!media) {
      throw new Error('Fichier média introuvable.');
    }

    const queue = await UM.getMediaQueue();

    const task = queue.find(function (item) {
      return item.media_id === mediaId &&
        item.action === 'upload' &&
        item.status !== 'completed';
    });

    if (!task) {
      throw new Error('Tâche de synchronisation introuvable.');
    }

    UM.assertMediaQueueOrganization(task, organizationId);

    const message = UM.errorMessage(error);
    const now = UM.now();

    media.sync_status = 'error';
    media.last_error = message;
    media.updated_at = now;

    task.status = 'error';
    task.last_error = message;
    task.updated_at = now;

    return new Promise(function (resolve, reject) {
      let transaction;

      try {
        transaction = UM.state.db.transaction(
          ['media', 'media_queue'],
          'readwrite'
        );

        transaction.objectStore('media').put(media);
        transaction.objectStore('media_queue').put(task);

        transaction.oncomplete = function () {
          resolve(media);
        };

        transaction.onerror = function () {
          reject(
            transaction.error ||
            new Error('Impossible d’enregistrer l’erreur média.')
          );
        };

        transaction.onabort = function () {
          reject(
            transaction.error ||
            new Error('Enregistrement de l’erreur interrompu.')
          );
        };

      } catch (transactionError) {
        reject(transactionError);
      }
    });
  };

  /*
   * Suppression locale d'un média.
   *
   * Les tâches de ce média sont également supprimées.
   * La fonction ne supprime rien dans Supabase Storage.
   */

  UM.removeMediaLocal = async function (mediaId) {
    const organizationId = UM.requireOrganization();

    const media = await UM.getLocalMedia(mediaId);

    if (!media) {
      throw new Error('Fichier média introuvable.');
    }

    UM.assertMediaOrganization(media, organizationId);

    const queue = await UM.getMediaQueue();

    const associatedTasks = queue.filter(function (task) {
      return task.media_id === mediaId;
    });

    return new Promise(function (resolve, reject) {
      let transaction;

      try {
        transaction = UM.state.db.transaction(
          ['media', 'media_queue'],
          'readwrite'
        );

        transaction.objectStore('media').delete(mediaId);

        const queueStore = transaction.objectStore('media_queue');

        associatedTasks.forEach(function (task) {
          UM.assertMediaQueueOrganization(task, organizationId);
          queueStore.delete(task.id);
        });

        transaction.oncomplete = function () {
          resolve(true);
        };

        transaction.onerror = function () {
          reject(
            transaction.error ||
            new Error('Impossible de supprimer le média local.')
          );
        };

        transaction.onabort = function () {
          reject(
            transaction.error ||
            new Error('Suppression locale interrompue.')
          );
        };

      } catch (error) {
        reject(error);
      }
    });
  };

  /*
   * Tableau de bord de synchronisation des médias.
   */

  UM.getMediaSyncStatus = async function () {
    const organizationId = UM.requireOrganization();

    const media = await UM.listLocalMedia();
    const queue = await UM.getMediaQueue();

    return {
      online: UM.isOnline(),

      organization: organizationId,

      total: media.length,

      pending: media.filter(function (item) {
        return item.sync_status === 'pending';
      }).length,

      syncing: media.filter(function (item) {
        return item.sync_status === 'syncing';
      }).length,

      errors: media.filter(function (item) {
        return item.sync_status === 'error';
      }).length,

      synced: media.filter(function (item) {
        return item.sync_status === 'synced';
      }).length,

      queued: queue.filter(function (item) {
        return item.status === 'pending' ||
          item.status === 'error' ||
          item.status === 'syncing';
      }).length,

      completed: queue.filter(function (item) {
        return item.status === 'completed';
      }).length
    };
  };

  /* =====================================================
     7. CORRESPONDANCE APPLICATION / SUPABASE
     ===================================================== */

  const CLOUD_FIELDS = {

    projects: {
      name: 'name',
      code: 'code',
      description: 'description',
      sector: 'sector',
      startDate: 'start_date',
      endDate: 'end_date',
      status: 'status',
      objective: 'objective',
      budget: 'budget_amount',
      currency: 'currency',
      country: 'country',
      region: 'region',
      prefecture: 'prefecture',
      subPrefecture: 'sub_prefecture',
      locality: 'locality',
      locationDescription: 'location_description',
      latitude: 'latitude',
      longitude: 'longitude'
    },

    beneficiaries: {
      code: 'beneficiary_code',
      name: 'full_name',
      sex: 'sex',
      age: 'age_years',
      category: 'category',
      vulnerabilityCategory: 'vulnerability_category',
      country: 'country',
      region: 'region',
      prefecture: 'prefecture',
      subPrefecture: 'sub_prefecture',
      locality: 'locality',
      phone: 'phone',
      status: 'status',
      consentRecorded: 'consent_recorded',
      dataConfidential: 'data_confidential',
      projectId: 'project_id',
      groupId: 'group_id',
      beneficiaryType: 'beneficiary_type'
    },

    activities: {
      name: 'title',
      title: 'title',
      description: 'description',
      projectId: 'project_id',
      activityCode: 'activity_code',
      activityType: 'activity_type',
      date: 'start_date',
      startDate: 'start_date',
      endDate: 'end_date',
      status: 'status',
      country: 'country',
      region: 'region',
      prefecture: 'prefecture',
      subPrefecture: 'sub_prefecture',
      locality: 'locality',
      location: 'locality',
      responsible: 'responsible',
      expectedOutput: 'expected_output',
      actualOutput: 'actual_output',
      budget: 'budget_amount',
      currency: 'currency'
    },

    indicators: {
      code: 'indicator_code',
      name: 'name',
      description: 'description',
      projectId: 'project_id',
      type: 'indicator_type',
      unit: 'unit',
      calculationMethod: 'calculation_method',
      formula: 'formula',
      direction: 'direction',
      baseline: 'baseline_value',
      baselineDate: 'baseline_date',
      target: 'target_value',
      targetDate: 'target_date',
      frequency: 'collection_frequency',
      source: 'data_source',
      verificationSource: 'verification_source',
      disaggregationDimensions: 'disaggregation_dimensions',
      responsible: 'responsible_name',
      status: 'status'
    }
  };

  const CLOUD_ALIASES = {

    projects: {
      start_date: 'startDate',
      end_date: 'endDate',
      budget_amount: 'budget',
      location_description: 'locationDescription',
      sub_prefecture: 'subPrefecture'
    },

    beneficiaries: {
      beneficiary_code: 'code',
      full_name: 'name',
      age_years: 'age',
      vulnerability_category: 'vulnerabilityCategory',
      sub_prefecture: 'subPrefecture',
      consent_recorded: 'consentRecorded',
      data_confidential: 'dataConfidential',
      project_id: 'projectId',
      group_id: 'groupId',
      beneficiary_type: 'beneficiaryType'
    },

    activities: {
      title: 'name',
      project_id: 'projectId',
      activity_code: 'activityCode',
      activity_type: 'activityType',
      start_date: 'date',
      end_date: 'endDate',
      sub_prefecture: 'subPrefecture',
      expected_output: 'expectedOutput',
      actual_output: 'actualOutput',
      budget_amount: 'budget'
    },

    indicators: {
      indicator_code: 'code',
      project_id: 'projectId',
      indicator_type: 'type',
      calculation_method: 'calculationMethod',
      baseline_value: 'baseline',
      baseline_date: 'baselineDate',
      target_value: 'target',
      target_date: 'targetDate',
      collection_frequency: 'frequency',
      data_source: 'source',
      verification_source: 'verificationSource',
      disaggregation_dimensions: 'disaggregationDimensions',
      responsible_name: 'responsible'
    }
  };

  UM.fromCloud = function (storeName, row) {
    if (!row) return null;

    const record = UM.clone(row);
    const aliases = CLOUD_ALIASES[storeName] || {};

    Object.keys(aliases).forEach(function (column) {
      const alias = aliases[column];

      if (row[column] !== undefined) {
        record[alias] = row[column];
      }
    });

    record.orgId = row.organization_id;
    record.createdAt = row.created_at;
    record.updatedAt = row.updated_at;

    return record;
  };

  UM.toCloud = function (storeName, record) {
    const fields = CLOUD_FIELDS[storeName];

    if (!fields) {
      throw new Error('Module non connecté à Supabase : ' + storeName);
    }

    const organizationId = UM.requireOrganization();

    const output = {
      organization_id: organizationId
    };

    if (record.id) {
      output.id = record.id;
    }

    Object.keys(fields).forEach(function (appField) {
      const column = fields[appField];

      if (record[appField] !== undefined) {
        output[column] = record[appField];
      }
    });

    if (record.organization_id &&
        record.organization_id !== organizationId) {
      throw new Error(
        'L’enregistrement appartient à une autre organisation.'
      );
    }

    if (record.orgId && record.orgId !== organizationId) {
      throw new Error(
        'L’enregistrement appartient à une autre organisation.'
      );
    }

    const userId = UM.state.user ? UM.state.user.id : null;

    if (record.created_by) {
      output.created_by = record.created_by;
    } else if (userId) {
      output.created_by = userId;
    }

    if (record.created_at) {
      output.created_at = record.created_at;
    }

    output.updated_at = UM.now();

    if (storeName === 'projects') {
      if (!output.name || !String(output.name).trim()) {
        throw new Error('Le nom du projet est obligatoire.');
      }

      output.status = output.status || 'draft';
      output.currency = output.currency || 'XAF';
    }

    if (storeName === 'beneficiaries') {
      if (!output.beneficiary_code ||
          !String(output.beneficiary_code).trim()) {
        throw new Error('Le code du bénéficiaire est obligatoire.');
      }

      output.beneficiary_type =
        output.beneficiary_type || 'individual';

      output.status = output.status || 'active';

      if (output.consent_recorded === undefined) {
        output.consent_recorded = false;
      }

      if (output.data_confidential === undefined) {
        output.data_confidential = true;
      }

      if (output.age_years !== undefined &&
          output.age_years !== null) {
        const age = Number(output.age_years);

        if (!Number.isInteger(age) || age < 0 || age > 120) {
          throw new Error('L’âge doit être compris entre 0 et 120 ans.');
        }

        output.age_years = age;
      }

      const allowedSex = [
        'female',
        'male',
        'other',
        'not_specified'
      ];

      if (output.sex && !allowedSex.includes(output.sex)) {
        throw new Error(
          'Valeur du sexe invalide. Utilisez female, male, other ou not_specified.'
        );
      }

      const allowedTypes = [
        'individual',
        'household',
        'community'
      ];

      if (!allowedTypes.includes(output.beneficiary_type)) {
        throw new Error('Type de bénéficiaire invalide.');
      }
    }

    if (storeName === 'activities') {
      if (!output.title || !String(output.title).trim()) {
        throw new Error('Le titre de l’activité est obligatoire.');
      }

      output.status = output.status || 'planned';

      const allowedStatuses = [
        'draft',
        'planned',
        'ongoing',
        'completed',
        'suspended',
        'cancelled',
        'archived'
      ];

      if (!allowedStatuses.includes(output.status)) {
        throw new Error('Statut d’activité invalide.');
      }

      if (output.start_date && output.end_date &&
          output.end_date < output.start_date) {
        throw new Error(
          'La date de fin ne peut pas précéder la date de début.'
        );
      }
    }

    if (storeName === 'indicators') {
      if (!output.name || !String(output.name).trim()) {
        throw new Error('Le nom de l’indicateur est obligatoire.');
      }

      if (!output.unit || !String(output.unit).trim()) {
        throw new Error('L’unité de mesure est obligatoire.');
      }

      output.indicator_type = output.indicator_type || 'output';
      output.direction = output.direction || 'increase';
      output.status = output.status || 'draft';

      output.disaggregation_dimensions =
        output.disaggregation_dimensions || {};

      const allowedTypes = [
        'input',
        'activity',
        'output',
        'outcome',
        'impact'
      ];

      const allowedDirections = [
        'increase',
        'decrease',
        'maintain'
      ];

      const allowedStatuses = [
        'draft',
        'active',
        'completed',
        'archived'
      ];

      if (!allowedTypes.includes(output.indicator_type)) {
        throw new Error('Type d’indicateur invalide.');
      }

      if (!allowedDirections.includes(output.direction)) {
        throw new Error('Direction de l’indicateur invalide.');
      }

      if (!allowedStatuses.includes(output.status)) {
        throw new Error('Statut d’indicateur invalide.');
      }
    }

    return output;
  };

  /* =====================================================
     8. LECTURE DES DONNEES
     ===================================================== */

  UM.get = async function (name, id) {
    if (!UM.STORES.includes(name)) {
      throw new Error('Magasin inconnu : ' + name);
    }

    if (UM.isOrgScoped(name)) {
      const organizationId = UM.requireOrganization();

      if (UM.CLOUD_STORES.includes(name) &&
          UM.state.online) {

        const client = UM.getSupabase();

        const result = await client
          .from(name)
          .select('*')
          .eq('id', id)
          .eq('organization_id', organizationId)
          .maybeSingle();

        if (result.error) {
          throw result.error;
        }

        if (!result.data) return null;

        const record = UM.fromCloud(name, result.data);

        await UM.saveLocal(name, record);

        return record;
      }

      const localRecord = await UM.getLocal(name, id);

      if (!localRecord) return null;

      if (UM.getRecordOrganization(localRecord) !== organizationId) {
        return null;
      }

      return localRecord;
    }

    if (UM.CLOUD_STORES.includes(name) &&
        UM.state.user &&
        UM.state.organization &&
        UM.state.online) {

      const client = UM.getSupabase();

      const result = await client
        .from(name)
        .select('*')
        .eq('id', id)
        .eq('organization_id', UM.state.organization.id)
        .maybeSingle();

      if (result.error) {
        throw result.error;
      }

      if (!result.data) return null;

      const record = UM.fromCloud(name, result.data);
      await UM.saveLocal(name, record);

      return record;
    }

    return UM.getLocal(name, id);
  };

  UM.all = async function (name) {
    if (!UM.STORES.includes(name)) {
      throw new Error('Magasin inconnu : ' + name);
    }

    if (UM.isOrgScoped(name)) {
      const organizationId = UM.requireOrganization();

      if (!UM.state.online) {
        const cached = await UM.allLocal(name);

        return UM.filterOrganizationRecords(
          cached,
          organizationId
        );
      }

      if (UM.CLOUD_STORES.includes(name)) {
        try {
          const client = UM.getSupabase();

          const result = await client
            .from(name)
            .select('*')
            .eq('organization_id', organizationId)
            .order('created_at', { ascending: false });

          if (result.error) {
            throw result.error;
          }

          const records = (result.data || []).map(function (row) {
            return UM.fromCloud(name, row);
          });

          for (const record of records) {
            await UM.saveLocal(name, record);
          }

          UM.state.lastSyncError = null;

          return records;

        } catch (error) {
          UM.state.lastSyncError = UM.errorMessage(error);

          const cached = await UM.allLocal(name);

          const localRecords = UM.filterOrganizationRecords(
            cached,
            organizationId
          );

          if (localRecords.length > 0) {
            return localRecords;
          }

          throw error;
        }
      }

      const localRecords = await UM.allLocal(name);

      return UM.filterOrganizationRecords(
        localRecords,
        organizationId
      );
    }

    if (UM.CLOUD_STORES.includes(name)) {
      if (!UM.state.user || !UM.state.organization) {
        return [];
      }

      if (!UM.state.online) {
        const cached = await UM.allLocal(name);

        return UM.filterOrganizationRecords(
          cached,
          UM.state.organization.id
        );
      }

      try {
        const client = UM.getSupabase();

        const result = await client
          .from(name)
          .select('*')
          .eq('organization_id', UM.state.organization.id)
          .order('created_at', { ascending: false });

        if (result.error) {
          throw result.error;
        }

        const records = (result.data || []).map(function (row) {
          return UM.fromCloud(name, row);
        });

        for (const record of records) {
          await UM.saveLocal(name, record);
        }

        return records;

      } catch (error) {
        UM.state.lastSyncError = UM.errorMessage(error);
        throw error;
      }
    }

    return UM.allLocal(name);
  };

  UM.refreshStore = async function (name) {
    if (!UM.CLOUD_STORES.includes(name)) {
      return UM.all(name);
    }

    return UM.all(name);
  };

  /* =====================================================
     9. ENREGISTREMENT DES DONNEES
     ===================================================== */

  UM.save = async function (name, record) {
    if (!record || typeof record !== 'object') {
      throw new Error('Enregistrement invalide.');
    }

    if (!UM.STORES.includes(name)) {
      throw new Error('Magasin inconnu : ' + name);
    }

    if (!UM.CLOUD_STORES.includes(name)) {
      if (UM.isOrgScoped(name)) {
        const data = UM.prepareLocalRecord(name, record);

        if (data.id) {
          const existing = await UM.getLocal(name, data.id);

          if (existing) {
            const existingOrganization =
              UM.getRecordOrganization(existing);

            if (!existingOrganization) {
              throw new Error(
                'Modification refusée : cette ancienne donnée ' +
                'n’a pas d’organisation identifiable.'
              );
            }

            if (existingOrganization !== UM.requireOrganization()) {
              throw new Error(
                'Modification refusée : cette donnée appartient à une autre organisation.'
              );
            }
          }
        }

        return UM.saveLocal(name, data);
      }

      return UM.saveLocal(name, record);
    }

    if (!UM.state.user) {
      throw new Error(
        'Connexion requise pour enregistrer dans Supabase.'
      );
    }

    if (!UM.state.online) {
      throw new Error(
        'Connexion Internet requise pour enregistrer cette donnée. ' +
        'Aucune donnée n’a été envoyée.'
      );
    }

    const payload = UM.toCloud(name, record);
    const client = UM.getSupabase();

    const result = await client
      .from(name)
      .upsert(payload, { onConflict: 'id' })
      .select('*')
      .single();

    if (result.error) {
      UM.state.lastError = UM.errorMessage(result.error);
      throw result.error;
    }

    const saved = UM.fromCloud(name, result.data);

    await UM.saveLocal(name, saved);

    UM.state.lastError = null;
    UM.state.lastSyncError = null;

    return saved;
  };

  UM.createRecord = async function (name, record) {
    const data = UM.clone(record || {});

    data.id = data.id || UM.id();

    return UM.save(name, data);
  };

  UM.updateRecord = async function (name, id, changes) {
    if (!id) {
      throw new Error('Identifiant de l’enregistrement manquant.');
    }

    const existing = await UM.get(name, id);

    if (!existing) {
      throw new Error('Enregistrement introuvable ou inaccessible.');
    }

    const updated = Object.assign(
      {},
      existing,
      UM.clone(changes || {}),
      { id: id }
    );

    return UM.save(name, updated);
  };

  /* =====================================================
     10. SUPPRESSION DES DONNEES
     ===================================================== */

  UM.remove = async function (name, id) {
    if (!id) {
      throw new Error('Identifiant de suppression manquant.');
    }

    if (!UM.STORES.includes(name)) {
      throw new Error('Magasin inconnu : ' + name);
    }

    if (!UM.CLOUD_STORES.includes(name)) {
      if (UM.isOrgScoped(name)) {
        const organizationId = UM.requireOrganization();
        const record = await UM.getLocal(name, id);

        if (!record) {
          throw new Error('Enregistrement introuvable.');
        }

        if (UM.getRecordOrganization(record) !== organizationId) {
          throw new Error(
            'Suppression refusée : donnée non identifiée ou appartenant à une autre organisation.'
          );
        }
      }

      return UM.removeLocal(name, id);
    }

    if (!UM.state.user) {
      throw new Error('Connexion requise.');
    }

    if (!UM.state.online) {
      throw new Error(
        'Connexion Internet requise pour supprimer cette donnée.'
      );
    }

    const organizationId = UM.requireOrganization();
    const client = UM.getSupabase();

    const result = await client
      .from(name)
      .delete()
      .eq('id', id)
      .eq('organization_id', organizationId)
      .select('id');

    if (result.error) {
      UM.state.lastError = UM.errorMessage(result.error);
      throw result.error;
    }

    if (!result.data || result.data.length === 0) {
      throw new Error(
        'Suppression non effectuée : donnée introuvable ou droits insuffisants.'
      );
    }

    await UM.removeLocal(name, id);

    UM.state.lastError = null;

    return true;
  };

  /* =====================================================
     11. NETTOYAGE DE LA SESSION UTILISATEUR
     ===================================================== */

  UM.clearUserState = function () {
    UM.state.user = null;
    UM.state.organization = null;
    UM.state.organizations = [];
    UM.state.memberships = [];
    UM.state.lastSyncError = null;
  };

  /* =====================================================
     12. CHARGEMENT DU PROFIL ET DES ORGANISATIONS
     VERSION CORRIGEE 7.2.1
     ===================================================== */

  UM.loadProfile = async function (authUser) {

    UM.state.loadingProfile = true;
    UM.state.lastError = null;

    try {

      const client = UM.getSupabase();

      let authenticatedUser = authUser;

      if (!authenticatedUser || !authenticatedUser.id) {

        const authResult = await client.auth.getUser();

        if (authResult.error) {
          throw authResult.error;
        }

        authenticatedUser =
          authResult.data && authResult.data.user
            ? authResult.data.user
            : null;

      }

      if (!authenticatedUser || !authenticatedUser.id) {

        throw new Error(
          'Utilisateur authentifié introuvable. Veuillez vous reconnecter.'
        );

      }

      const profileResult = await client
        .from('profiles')
        .select('id, full_name, global_role, active')
        .eq('id', authenticatedUser.id)
        .single();

      if (profileResult.error) {
        throw profileResult.error;
      }

      const profile = profileResult.data;

      if (!profile) {
        throw new Error(
          'Profil utilisateur introuvable dans la base de données.'
        );
      }

      if (profile.active !== true) {
        throw new Error('Ce compte est désactivé.');
      }

      let memberships = [];

      if (profile.global_role !== 'super_admin') {

        const membershipResult = await client
          .from('organization_members')
          .select('*')
          .eq('user_id', authenticatedUser.id)
          .eq('active', true);

        if (membershipResult.error) {
          throw membershipResult.error;
        }

        memberships = membershipResult.data || [];

      }

      const user = {

        id: profile.id,

        email:
          authenticatedUser.email || '',

        full_name:
          profile.full_name ||
          authenticatedUser.email ||
          '',

        global_role:
          profile.global_role || 'user',

        active:
          profile.active === true,

        created_at:
          authenticatedUser.created_at || null

      };

      UM.state.user = user;
      UM.state.memberships = memberships;
      UM.state.organizations = [];

      await UM.refreshOrganizations();

      await UM.log('profile_loaded', {
        user_id: user.id,
        organizations_count: UM.state.organizations.length
      });

      UM.state.lastError = null;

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
     13. AUTHENTIFICATION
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
        throw new Error(
          'La connexion n’a pas retourné de compte utilisateur.'
        );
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
     14. UTILISATEUR ET AUTORISATIONS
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
     15. GESTION DES ORGANISATIONS
     ===================================================== */

  UM.organizations = function () {
    return UM.state.organizations.slice();
  };

  UM.organization = function () {
    return UM.state.organization;
  };

  UM.refreshOrganizations = async function () {
    if (!UM.state.user) {
      throw new Error(
        'Connexion requise pour actualiser les organisations.'
      );
    }

    if (!UM.state.online) {
      throw new Error(
        'Connexion Internet requise pour actualiser les organisations.'
      );
    }

    const client = UM.getSupabase();
    let organizations = [];

    if (UM.isSuper()) {
      const result = await client
        .from('organizations')
        .select('*')
        .order('created_at', { ascending: false });

      if (result.error) {
        UM.state.lastError = UM.errorMessage(result.error);
        throw result.error;
      }

      organizations = result.data || [];

    } else {
      const membershipResult = await client
        .from('organization_members')
        .select('*')
        .eq('user_id', UM.state.user.id)
        .eq('active', true);

      if (membershipResult.error) {
        UM.state.lastError = UM.errorMessage(membershipResult.error);
        throw membershipResult.error;
      }

      const memberships = membershipResult.data || [];

      UM.state.memberships = memberships;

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
          .eq('active', true)
          .order('created_at', { ascending: false });

        if (organizationResult.error) {
          UM.state.lastError = UM.errorMessage(
            organizationResult.error
          );

          throw organizationResult.error;
        }

        organizations = organizationResult.data || [];
      }
    }

    UM.state.organizations = organizations;

    const previousId = UM.state.organization
      ? UM.state.organization.id
      : UM.safeSessionGet('UM_ACTIVE_ORGANIZATION');

    let selected = organizations.find(function (org) {
      return org.id === previousId && org.active === true;
    }) || null;

    if (!selected && organizations.length === 1 &&
        organizations[0].active === true) {
      selected = organizations[0];
    }

    UM.state.organization = selected;

    if (selected) {
      UM.safeSessionSet(
        'UM_ACTIVE_ORGANIZATION',
        selected.id
      );
    } else {
      UM.safeSessionRemove('UM_ACTIVE_ORGANIZATION');
    }

    UM.state.lastError = null;

    return UM.organizations();
  };

  UM.requireSuperOnline = function () {
    if (!UM.state.user) {
      throw new Error('Vous devez être connecté.');
    }

    if (!UM.isSuper()) {
      throw new Error(
        'Seul le Super Administrateur peut gérer les organisations.'
      );
    }

    if (!UM.state.online) {
      throw new Error(
        'Connexion Internet requise pour gérer les organisations.'
      );
    }

    return UM.getSupabase();
  };

  UM.prepareOrganizationPayload = function (data, includeActive) {
    if (!data || typeof data !== 'object') {
      throw new Error('Informations de l’organisation invalides.');
    }

    const payload = {};

    const allowedFields = [
      'name',
      'code',
      'description',
      'logo_path',
      'website',
      'email',
      'phone',
      'address',
      'country'
    ];

    allowedFields.forEach(function (field) {
      if (data[field] !== undefined) {
        const value = data[field];

        payload[field] = value === null
          ? null
          : String(value).trim();
      }
    });

    if (payload.name !== undefined) {
      if (!payload.name) {
        throw new Error('Le nom de l’organisation est obligatoire.');
      }
    }

    if (payload.code !== undefined && payload.code === '') {
      payload.code = null;
    }

    if (payload.email !== undefined && payload.email) {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!emailPattern.test(payload.email)) {
        throw new Error('Adresse e-mail de l’organisation invalide.');
      }
    }

    if (includeActive && data.active !== undefined) {
      if (typeof data.active !== 'boolean') {
        throw new Error('La valeur du statut doit être vraie ou fausse.');
      }

      payload.active = data.active;
    }

    return payload;
  };

  UM.createOrg = async function (data) {
    const client = UM.requireSuperOnline();

    const payload = UM.prepareOrganizationPayload(data, false);

    if (!payload.name) {
      throw new Error('Le nom de l’organisation est obligatoire.');
    }

    payload.created_by = UM.state.user.id;
    payload.active = true;

    const result = await client
      .from('organizations')
      .insert(payload)
      .select('*')
      .single();

    if (result.error) {
      UM.state.lastError = UM.errorMessage(result.error);
      throw result.error;
    }

    await UM.refreshOrganizations();

    await UM.log('organization_created', {
      organization_id: result.data.id,
      organization_name: result.data.name
    });

    UM.state.lastError = null;

    return result.data;
  };

  UM.updateOrg = async function (organizationId, changes) {
    if (!organizationId) {
      throw new Error('Identifiant de l’organisation manquant.');
    }

    const client = UM.requireSuperOnline();

    const payload = UM.prepareOrganizationPayload(changes, false);

    if (Object.keys(payload).length === 0) {
      throw new Error('Aucune modification à enregistrer.');
    }

    payload.updated_at = UM.now();

    const result = await client
      .from('organizations')
      .update(payload)
      .eq('id', organizationId)
      .select('*')
      .maybeSingle();

    if (result.error) {
      UM.state.lastError = UM.errorMessage(result.error);
      throw result.error;
    }

    if (!result.data) {
      throw new Error(
        'Modification impossible : organisation introuvable ou droits insuffisants.'
      );
    }

    await UM.refreshOrganizations();

    await UM.log('organization_updated', {
      organization_id: organizationId,
      changed_fields: Object.keys(payload)
    });

    UM.state.lastError = null;

    return result.data;
  };

  UM.setOrgActive = async function (organizationId, active) {
    if (!organizationId) {
      throw new Error('Identifiant de l’organisation manquant.');
    }

    if (typeof active !== 'boolean') {
      throw new Error('Le statut doit être true ou false.');
    }

    const client = UM.requireSuperOnline();

    const result = await client
      .from('organizations')
      .update({
        active: active,
        updated_at: UM.now()
      })
      .eq('id', organizationId)
      .select('*')
      .maybeSingle();

    if (result.error) {
      UM.state.lastError = UM.errorMessage(result.error);
      throw result.error;
    }

    if (!result.data) {
      throw new Error(
        'Changement de statut impossible : organisation introuvable ou droits insuffisants.'
      );
    }

    await UM.refreshOrganizations();

    await UM.log(
      active ? 'organization_activated' : 'organization_deactivated',
      {
        organization_id: organizationId
      }
    );

    UM.state.lastError = null;

    return result.data;
  };

  UM.switchOrg = async function (organizationId) {
    const organization = UM.state.organizations.find(function (item) {
      return item.id === organizationId;
    });

    if (!organization) {
      throw new Error('Organisation inaccessible ou introuvable.');
    }

    if (organization.active !== true) {
      throw new Error(
        'Cette organisation est inactive et ne peut pas être sélectionnée.'
      );
    }

    const previousOrganization = UM.state.organization
      ? UM.state.organization.id
      : null;

    UM.state.organization = organization;

    UM.safeSessionSet(
      'UM_ACTIVE_ORGANIZATION',
      organization.id
    );

    await UM.log('organization_switched', {
      previous_organization_id: previousOrganization,
      organization_id: organization.id
    });

    window.dispatchEvent(new CustomEvent('um:organizationChanged', {
      detail: {
        previousOrganizationId: previousOrganization,
        organizationId: organization.id,
        organization: UM.clone(organization)
      }
    }));

    return organization;
  };

  /* =====================================================
     16. DONNEES HISTORIQUES NON IDENTIFIEES
     ===================================================== */

  UM.getUnassignedRecords = async function (storeName) {
    if (!UM.STORES.includes(storeName)) {
      throw new Error('Magasin inconnu : ' + storeName);
    }

    if (!UM.isOrgScoped(storeName)) {
      return [];
    }

    const records = await UM.allLocal(storeName);

    return records.filter(function (record) {
      return !UM.getRecordOrganization(record);
    });
  };

  UM.getUnassignedSummary = async function () {
    const summary = {};

    for (const name of UM.ORG_SCOPED_STORES) {
      const records = await UM.getUnassignedRecords(name);

      if (records.length > 0) {
        summary[name] = records.length;
      }
    }

    return summary;
  };

  UM.assignHistoricalRecord = async function (
    storeName,
    recordId,
    organizationId
  ) {
    if (!UM.isSuper()) {
      throw new Error(
        'Seul un super administrateur peut rattacher une donnée historique.'
      );
    }

    if (!UM.isOrgScoped(storeName)) {
      throw new Error('Ce magasin ne nécessite pas de rattachement.');
    }

    if (!recordId || !organizationId) {
      throw new Error('Identifiant ou organisation manquant.');
    }

    const organizationExists = UM.state.organizations.some(function (org) {
      return org.id === organizationId;
    });

    if (!organizationExists) {
      throw new Error('Organisation introuvable ou inaccessible.');
    }

    const record = await UM.getLocal(storeName, recordId);

    if (!record) {
      throw new Error('Donnée historique introuvable.');
    }

    if (UM.getRecordOrganization(record)) {
      throw new Error(
        'Cette donnée possède déjà une organisation. ' +
        'Aucun changement automatique ne sera effectué.'
      );
    }

    const updated = UM.clone(record);

    updated.orgId = organizationId;
    updated.organization_id = organizationId;
    updated.historical_assignment = true;
    updated.historical_assignment_date = UM.now();
    updated.historical_assignment_by = UM.state.user.id;

    return UM.saveLocal(storeName, updated);
  };

  /* =====================================================
     17. JOURNALISATION LOCALE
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
      orgId: UM.state.organization
        ? UM.state.organization.id
        : null,
      created_at: UM.now()
    };

    try {
      return await UM.saveLocal('logs', entry);
    } catch (error) {
      return null;
    }
  };

  /* =====================================================
     18. EXPORTATION DES DONNEES
     ===================================================== */

  UM.exportData = async function () {
    const organizationId = UM.requireOrganization();

    const output = {
      application: 'U-MEAL PRO',
      version: UM.VERSION,
      exported_at: UM.now(),
      organization_id: organizationId,
      organization_name: UM.state.organization.name || '',
      stores: {},
      excluded_unassigned: {}
    };

    for (const name of UM.STORES) {
      if (name === 'media' || name === 'media_queue') {
        output.stores[name] = [];
        continue;
      }

      if (UM.isOrgScoped(name)) {
        const records = await UM.all(name);

        output.stores[name] = UM.filterOrganizationRecords(
          records,
          organizationId
        );

        const unassigned = await UM.getUnassignedRecords(name);

        output.excluded_unassigned[name] = unassigned.length;

      } else {
        output.stores[name] = [];
      }
    }

    return output;
  };

  /* =====================================================
     19. IMPORTATION DES DONNEES
     ===================================================== */

  UM.importData = async function (data) {
    if (!data || typeof data !== 'object' || !data.stores) {
      throw new Error('Fichier d’importation invalide.');
    }

    const organizationId = UM.requireOrganization();

    if (data.organization_id &&
        data.organization_id !== organizationId) {
      throw new Error(
        'Importation refusée : le fichier appartient à une autre organisation.'
      );
    }

    const summary = {
      imported: 0,
      skipped: 0,
      errors: []
    };

    for (const name of UM.STORES) {
      if (name === 'media' || name === 'media_queue') {
        continue;
      }

      const records = data.stores[name];

      if (!Array.isArray(records)) continue;

      for (const record of records) {
        if (!record || !record.id) {
          summary.skipped++;
          continue;
        }

        try {
          if (UM.isOrgScoped(name)) {
            const recordOrganization =
              UM.getRecordOrganization(record);

            if (!recordOrganization) {
              summary.skipped++;

              summary.errors.push({
                store: name,
                id: record.id,
                message:
                  'Donnée non importée : organisation non identifiable.'
              });

              continue;
            }

            if (recordOrganization !== organizationId) {
              summary.skipped++;

              summary.errors.push({
                store: name,
                id: record.id,
                message:
                  'Donnée non importée : organisation différente.'
              });

              continue;
            }
          }

          if (UM.CLOUD_STORES.includes(name)) {
            await UM.save(name, record);
          } else {
            await UM.saveLocal(name, record);
          }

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
     20. ETAT DE SYNCHRONISATION
     ===================================================== */

  UM.isOnline = function () {
    return navigator.onLine === true;
  };

  UM.getSyncStatus = function () {
    return {
      online: UM.isOnline(),
      authenticated: UM.isAuthenticated(),
      organization: UM.state.organization
        ? UM.state.organization.id
        : null,
      lastError: UM.state.lastSyncError
    };
  };

  /* =====================================================
     21. INITIALISATION DU MOTEUR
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
     22. OUTILS DE CONTROLE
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
     23. COMPATIBILITE ET OUTILS DE DIAGNOSTIC
     ===================================================== */

  UM.getOrganizationContext = function () {
    return {
      user: UM.state.user ? UM.clone(UM.state.user) : null,
      organization: UM.state.organization
        ? UM.clone(UM.state.organization)
        : null,
      organizations: UM.organizations(),
      authenticated: UM.isAuthenticated(),
      online: UM.isOnline()
    };
  };

  UM.checkOrganizationAccess = function (record) {
    if (!UM.state.organization) return false;

    return UM.getRecordOrganization(record) ===
      UM.state.organization.id;
  };

  /* =====================================================
     FIN DU MOTEUR CENTRAL
     VERSION 7.3.0
     ===================================================== */

})();
