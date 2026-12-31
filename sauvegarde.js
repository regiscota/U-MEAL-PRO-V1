

/* ============================================================================
 * U-MEAL PRO V1
 * SAUVEGARDE LOCALE, BROUILLONS, SNAPSHOTS & FILE DE SYNCHRONISATION
 * Fichier : sauvegarde.js
 * VERSION : 2.2.1
 * Compatible : core.js v7.3.7+ / app.js v3.4.1+
 *
 * CORRECTIONS V2.2.1 :
 * - Résolution des organisations via l'API publique du Core.
 * - Isolation stricte par utilisateur et organisation.
 * - Conservation des champs supplémentaires des brouillons.
 * - Validation renforcée des opérations de synchronisation.
 * - Retrait immédiat des opérations confirmées par le serveur.
 * - Conservation des opérations en cas de changement d'organisation.
 * - Gestion des erreurs et des tentatives de synchronisation.
 * - Conservation des snapshots lors d'un changement d'organisation.
 * - Aucun effacement automatique des données locales.
 * ============================================================================ */

(function () {
  'use strict';

  const SAVE_VERSION = '2.2.1';
  const MAX_DRAFTS_PER_ORG = 100;
  const MAX_QUEUE_PER_ORG = 250;

  const state = {
    flushing: false,
    flushingOrgId: null,
    lastFlushAt: null,
    lastError: null
  };

  function getUM() {
    return window.UM || null;
  }

  function clean(value) {
    return String(value ?? '').trim();
  }

  function isValidUuid(value) {
    const um = getUM();

    if (um && typeof um.isValidUuid === 'function') {
      return um.isValidUuid(value);
    }

    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      clean(value)
    );
  }

  function isOnline() {
    const um = getUM();

    if (um?.state && typeof um.state.online === 'boolean') {
      return um.state.online;
    }

    return typeof navigator === 'undefined' ||
      navigator.onLine !== false;
  }

  function getStorage(kind) {
    try {
      const store = kind === 'session'
        ? window.sessionStorage
        : window.localStorage;

      if (!store) return null;

      const probe = '__um_save_probe__';

      store.setItem(probe, '1');
      store.removeItem(probe);

      return store;
    } catch (_) {
      return null;
    }
  }

  // ============================================================
  // CONTEXTE UTILISATEUR ET ORGANISATION
  // ============================================================

  function getAccessibleOrganizations() {
    const um = getUM();

    if (typeof um?.organizations === 'function') {
      const result = um.organizations();

      if (Array.isArray(result)) return result;
    }

    return Array.isArray(um?.state?.organizations)
      ? um.state.organizations
      : [];
  }

  function getActiveOrganization() {
    const um = getUM();

    if (typeof um?.organization === 'function') {
      return um.organization();
    }

    return um?.state?.organization || null;
  }

  function resolveOrgId(overrideOrgId) {
    const um = getUM();
    const requestedId = clean(overrideOrgId);

    if (requestedId) {
      if (!isValidUuid(requestedId)) return null;

      const activeId = clean(
        getActiveOrganization()?.id
      );

      if (activeId === requestedId) return requestedId;

      const accessible = getAccessibleOrganizations().some(
        org => clean(org?.id) === requestedId
      );

      return accessible ? requestedId : null;
    }

    if (typeof um?.requireOrganization === 'function') {
      try {
        const id = um.requireOrganization();

        if (isValidUuid(id)) return id;
      } catch (_) {
        return null;
      }
    }

    const activeId = clean(
      getActiveOrganization()?.id
    );

    return isValidUuid(activeId) ? activeId : null;
  }

  function isActiveOrganization(orgId) {
    return clean(getActiveOrganization()?.id) === clean(orgId);
  }

  function resolveUserId() {
    const um = getUM();

    const uid =
      um?.state?.user?.id ||
      (typeof um?.user === 'function'
        ? um.user()?.id
        : null);

    return clean(uid);
  }

  function scopedKey(orgId, suffix) {
    const userId = resolveUserId();

    if (!userId) {
      throw new Error(
        'Utilisateur non authentifié : stockage personnel indisponible.'
      );
    }

    return `umeal_v1_save_${orgId}_${userId}_${suffix}`;
  }

  // ============================================================
  // STOCKAGE JSON
  // ============================================================

  function readJson(store, key, fallback) {
    if (!store) return fallback;

    try {
      const raw = store.getItem(key);

      if (!raw) return fallback;

      const parsed = JSON.parse(raw);

      return parsed ?? fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(store, key, value) {
    if (!store) {
      throw new Error('Stockage local indisponible.');
    }

    try {
      store.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      const quotaError =
        err?.name === 'QuotaExceededError' ||
        err?.name === 'NS_ERROR_DOM_QUOTA_REACHED';

      throw new Error(
        quotaError
          ? 'Espace de stockage insuffisant. Libérez de l’espace avant de continuer.'
          : 'Impossible d’écrire dans le stockage local.'
      );
    }
  }

  function createId(prefix) {
    return `${prefix}_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 9)}`;
  }

  // ============================================================
  // 1. BROUILLONS
  // ============================================================

  function listDrafts(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId || !resolveUserId()) return [];

    let key;

    try {
      key = scopedKey(orgId, 'drafts');
    } catch (_) {
      return [];
    }

    const items = readJson(
      getStorage('local'),
      key,
      []
    );

    if (!Array.isArray(items)) return [];

    return items.filter(item =>
      item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      clean(item.organization_id) === orgId
    );
  }

  function saveDraft(draft, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) {
      throw new Error(
        'Organisation inaccessible : impossible d’enregistrer le brouillon.'
      );
    }

    if (!resolveUserId()) {
      throw new Error(
        'Utilisateur non authentifié : impossible d’enregistrer le brouillon.'
      );
    }

    if (
      !draft ||
      typeof draft !== 'object' ||
      Array.isArray(draft)
    ) {
      throw new Error('Contenu du brouillon invalide.');
    }

    const now = new Date().toISOString();
    const existing = listDrafts(orgId);

    const id = clean(draft.id) || createId('draft');

    // Conserver les champs spécifiques des modules.
    const record = Object.assign({}, draft, {
      id,
      organization_id: orgId,
      module: clean(draft.module) || 'responsabilites',
      entity_type: clean(draft.entity_type) || 'draft',
      title: clean(draft.title) || 'Brouillon sans titre',
      payload: draft.payload ?? {},
      sync_status: 'local_only',
      updated_at: now,
      created_at: clean(draft.created_at) || now
    });

    const filtered = existing.filter(
      item => clean(item.id) !== id
    );

    filtered.unshift(record);

    writeJson(
      getStorage('local'),
      scopedKey(orgId, 'drafts'),
      filtered.slice(0, MAX_DRAFTS_PER_ORG)
    );

    return record;
  }

  function removeDraft(draftId, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId || !clean(draftId)) return false;

    const next = listDrafts(orgId).filter(
      item => clean(item.id) !== clean(draftId)
    );

    return writeJson(
      getStorage('local'),
      scopedKey(orgId, 'drafts'),
      next
    );
  }

  // ============================================================
  // 2. FILE DE SYNCHRONISATION
  // ============================================================

  function getQueue(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId || !resolveUserId()) return [];

    let key;

    try {
      key = scopedKey(orgId, 'queue');
    } catch (_) {
      return [];
    }

    const items = readJson(
      getStorage('local'),
      key,
      []
    );

    if (!Array.isArray(items)) return [];

    return items.filter(item =>
      item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      clean(item.organization_id) === orgId
    );
  }

  function setQueue(items, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) {
      throw new Error(
        'Organisation inaccessible pour cette file.'
      );
    }

    if (!resolveUserId()) {
      throw new Error(
        'Utilisateur non authentifié.'
      );
    }

    if (!Array.isArray(items)) {
      throw new Error(
        'Format de file de synchronisation invalide.'
      );
    }

    if (items.length > MAX_QUEUE_PER_ORG) {
      throw new Error(
        `La file contient plus de ${MAX_QUEUE_PER_ORG} opérations. Aucune opération n’a été supprimée.`
      );
    }

    const ids = new Set();

    for (const item of items) {
      if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item) ||
        clean(item.organization_id) !== orgId ||
        !clean(item.id) ||
        !item.payload ||
        typeof item.payload !== 'object' ||
        Array.isArray(item.payload) ||
        !clean(item.payload.action)
      ) {
        throw new Error(
          'La file contient une opération invalide ou associée à une autre organisation.'
        );
      }

      if (ids.has(clean(item.id))) {
        throw new Error(
          'La file contient des identifiants d’opération en double.'
        );
      }

      ids.add(clean(item.id));
    }

    return writeJson(
      getStorage('local'),
      scopedKey(orgId, 'queue'),
      items
    );
  }

  function enqueueSync(entry, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) {
      throw new Error(
        'Organisation inaccessible pour la file de synchronisation.'
      );
    }

    if (!resolveUserId()) {
      throw new Error(
        'Utilisateur non authentifié.'
      );
    }

    const payload =
      entry?.payload &&
      typeof entry.payload === 'object' &&
      !Array.isArray(entry.payload)
        ? Object.assign({}, entry.payload)
        : null;

    if (!payload || !clean(payload.action)) {
      throw new Error(
        'Opération invalide : action manquante.'
      );
    }

    const action = clean(payload.action);

    const isSensitiveApproval =
      action === 'process_workflow_task' &&
      ['approve', 'reject', 'cancel'].includes(
        clean(payload.workflow_action)
      );

    if (isSensitiveApproval) {
      throw new Error(
        'Validation ou décision définitive bloquée hors connexion : contrôle serveur requis.'
      );
    }

    if (
      payload.organization_id &&
      clean(payload.organization_id) !== orgId
    ) {
      throw new Error(
        'L’opération appartient à une autre organisation.'
      );
    }

    payload.organization_id = orgId;

    const queue = getQueue(orgId);

    if (queue.length >= MAX_QUEUE_PER_ORG) {
      throw new Error(
        `File de synchronisation pleine (${MAX_QUEUE_PER_ORG} opérations). Aucune opération supplémentaire n’a été ajoutée.`
      );
    }

    const now = new Date().toISOString();

    const record = {
      id: clean(entry?.id) || createId('q'),
      organization_id: orgId,
      label: clean(entry?.label) || action,
      payload,
      status: 'pending',
      attempts: 0,
      last_error: null,
      created_at: now,
      updated_at: now
    };

    if (queue.some(item => item.id === record.id)) {
      throw new Error(
        'Cette opération existe déjà dans la file de synchronisation.'
      );
    }

    queue.unshift(record);

    setQueue(queue, orgId);

    return record;
  }

  // ============================================================
  // 3. SYNCHRONISATION
  // ============================================================

  async function flushQueue(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) {
      return {
        flushed: 0,
        remaining: 0,
        error: 'Aucune organisation accessible.'
      };
    }

    const initialQueue = getQueue(orgId);

    if (state.flushing || !isOnline()) {
      return {
        flushed: 0,
        remaining: initialQueue.length,
        skipped: true
      };
    }

    if (!isActiveOrganization(orgId)) {
      return {
        flushed: 0,
        remaining: initialQueue.length,
        error: 'Cette organisation n’est plus active.'
      };
    }

    const um = getUM();

    if (!um || typeof um.callSuperApi !== 'function') {
      return {
        flushed: 0,
        remaining: initialQueue.length,
        error: 'Service API indisponible.'
      };
    }

    if (initialQueue.length === 0) {
      return {
        flushed: 0,
        remaining: 0
      };
    }

    state.flushing = true;
    state.flushingOrgId = orgId;
    state.lastError = null;

    let flushed = 0;
    let remaining = initialQueue.slice();
    let stopped = false;

    try {
      for (let index = 0; index < initialQueue.length; index++) {
        const item = initialQueue[index];

        if (
          !item ||
          clean(item.organization_id) !== orgId
        ) {
          remaining = initialQueue.slice(index + 1);
          continue;
        }

        if (!isOnline() || !isActiveOrganization(orgId)) {
          stopped = true;
          remaining = initialQueue.slice(index);
          break;
        }

        try {
          const result = await um.callSuperApi(
            item.payload,
            { requireOrg: true }
          );

          // Certaines fonctions peuvent retourner une erreur
          // dans leur résultat sans rejeter la promesse.
          if (
            result?.error ||
            result?.success === false ||
            result?.ok === false
          ) {
            throw new Error(
              result?.error?.message ||
              result?.message ||
              'Le serveur a refusé cette opération.'
            );
          }

          flushed++;

          // Retirer immédiatement l'opération confirmée.
          // Cela réduit le risque de répétition après interruption.
          remaining = initialQueue.slice(index + 1);

          try {
            setQueue(remaining, orgId);
          } catch (storageError) {
            state.lastError =
              storageError?.message ||
              'Impossible de mettre à jour la file locale.';

            remaining = getQueue(orgId);
            stopped = true;
            break;
          }

          // Si l'organisation a changé pendant l'appel serveur,
          // on conserve les opérations restantes dans son espace.
          if (!isActiveOrganization(orgId)) {
            stopped = true;
            break;
          }

        } catch (err) {
          const msg =
            clean(err?.message) ||
            'Erreur de synchronisation.';

          state.lastError = msg;

          const failedItem = Object.assign({}, item, {
            status: 'failed',
            attempts: Number(item.attempts || 0) + 1,
            last_error: msg,
            updated_at: new Date().toISOString()
          });

          remaining = [
            failedItem,
            ...initialQueue.slice(index + 1)
          ];

          try {
            setQueue(remaining, orgId);
          } catch (storageError) {
            state.lastError =
              `${msg} Mise à jour locale impossible : ${storageError?.message || 'erreur de stockage'}`;
          }

          stopped = true;
          break;
        }
      }

      // Actualiser le nombre réel d'opérations restantes.
      remaining = getQueue(orgId);

      state.lastFlushAt = new Date().toISOString();

      if (flushed > 0) {
        window.dispatchEvent(
          new CustomEvent('um:syncFlushed', {
            detail: {
              organizationId: orgId,
              flushed,
              remaining: remaining.length
            }
          })
        );
      }

      return {
        flushed,
        remaining: remaining.length,
        stopped,
        lastError: state.lastError
      };

    } catch (err) {
      state.lastError =
        clean(err?.message) ||
        'Erreur inattendue pendant la synchronisation.';

      return {
        flushed,
        remaining: getQueue(orgId).length,
        error: state.lastError
      };

    } finally {
      state.flushing = false;
      state.flushingOrgId = null;
    }
  }

  // ============================================================
  // 4. SNAPSHOTS DE SESSION
  // ============================================================

  function saveSnapshot(key, data, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) return false;

    const snapshotKey =
      `snap_${clean(key) || 'default'}`;

    return writeJson(
      getStorage('session'),
      scopedKey(orgId, snapshotKey),
      {
        organization_id: orgId,
        saved_at: new Date().toISOString(),
        data
      }
    );
  }

  function loadSnapshot(key, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) return null;

    const snap = readJson(
      getStorage('session'),
      scopedKey(
        orgId,
        `snap_${clean(key) || 'default'}`
      ),
      null
    );

    if (
      !snap ||
      clean(snap.organization_id) !== orgId
    ) {
      return null;
    }

    return snap;
  }

  function clearOrgCache(orgIdOverride) {
    const orgId = clean(orgIdOverride);

    if (!isValidUuid(orgId)) return false;

    const userId = resolveUserId();

    if (!userId) return false;

    const ss = getStorage('session');

    if (!ss) return false;

    try {
      const prefix =
        `umeal_v1_save_${orgId}_${userId}_snap_`;

      const keys = [];

      for (let i = 0; i < ss.length; i++) {
        const key = ss.key(i);

        if (key && key.startsWith(prefix)) {
          keys.push(key);
        }
      }

      keys.forEach(key => ss.removeItem(key));

      return true;

    } catch (_) {
      return false;
    }
  }

  // ============================================================
  // 5. ÉTAT DE SYNCHRONISATION
  // ============================================================

  function getSyncStatus(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    const queue = orgId ? getQueue(orgId) : [];

    const failed = queue.filter(
      item => item.status === 'failed'
    ).length;

    const online = isOnline();

    const flushing =
      state.flushing &&
      (!orgId || state.flushingOrgId === orgId);

    return {
      version: SAVE_VERSION,
      organizationId: orgId,
      online,
      flushing,
      pending: queue.length - failed,
      failed,
      total: queue.length,
      state: !orgId
        ? 'no_organization'
        : !online
          ? 'offline'
          : flushing
            ? 'syncing'
            : failed > 0
              ? 'sync_failed'
              : queue.length > 0
                ? 'pending'
                : 'synced',
      lastFlushAt: state.lastFlushAt,
      lastError: state.lastError
    };
  }

  // ============================================================
  // 6. ÉVÉNEMENTS AUTOMATIQUES
  // ============================================================

  if (
    typeof window !== 'undefined' &&
    !window.__umSauvegardeBound221
  ) {
    window.__umSauvegardeBound221 = true;

    window.addEventListener('online', () => {
      if (isOnline()) {
        flushQueue().catch(err => {
          state.lastError = clean(err?.message);
        });
      }
    });

    window.addEventListener(
      'um:connectivityChanged',
      event => {
        if (event?.detail?.online) {
          flushQueue().catch(err => {
            state.lastError = clean(err?.message);
          });
        }
      }
    );

    // Les snapshots de l'ancienne organisation sont conservés.
    // Aucun nettoyage automatique lors d'un changement d'organisation.
  }

  // ============================================================
  // 7. EXPOSITION DU MODULE
  // ============================================================

  const um = getUM();

  if (um) {
    um.modules = um.modules || {};

    um.modules.sauvegarde = {
      version: SAVE_VERSION,
      state,
      saveDraft,
      listDrafts,
      removeDraft,
      getQueue,
      setQueue,
      enqueueSync,
      flushQueue,
      saveSnapshot,
      loadSnapshot,
      clearOrgCache,
      getSyncStatus
    };
  }

  if (typeof window !== 'undefined') {
    window.UMSauvegarde =
      um?.modules?.sauvegarde || null;
  }

  console.info(
    `[U-MEAL PRO] Sauvegarde v${SAVE_VERSION} chargée.`
  );

})();
