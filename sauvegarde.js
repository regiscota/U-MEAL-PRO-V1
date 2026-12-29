
/* ============================================================================
 * U-MEAL PRO V1
 * SAUVEGARDE LOCALE, BROUILLONS, SNAPSHOTS & FILE DE SYNCHRONISATION
 * Fichier : sauvegarde.js
 * VERSION : 2.2.0
 * Compatible : core.js v7.3.5 / responsabilites.js v1.9.6 / super-api v1.9.4
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const SAVE_VERSION = '2.2.0';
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

    return typeof navigator === 'undefined' || navigator.onLine !== false;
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

  function getAccessibleOrganizations() {
    const um = getUM();
    const organizations = um?.state?.organizations;

    return Array.isArray(organizations) ? organizations : [];
  }

  function resolveOrgId(overrideOrgId) {
    const um = getUM();
    const requestedId = clean(overrideOrgId);

    if (requestedId) {
      if (!isValidUuid(requestedId)) return null;

      const activeId = clean(um?.state?.organization?.id);

      if (activeId === requestedId) return requestedId;

      const accessible = getAccessibleOrganizations().some(
        (org) => clean(org?.id) === requestedId
      );

      return accessible ? requestedId : null;
    }

    if (um && typeof um.requireOrganization === 'function') {
      try {
        const id = um.requireOrganization();

        if (isValidUuid(id)) return id;
      } catch (_) {
        return null;
      }
    }

    const activeId = clean(um?.state?.organization?.id);

    return isValidUuid(activeId) ? activeId : null;
  }

  function isActiveOrganization(orgId) {
    const um = getUM();

    return clean(um?.state?.organization?.id) === clean(orgId);
  }

  function resolveUserId() {
    const um = getUM();

    const uid = um?.state?.user?.id ||
      (typeof um?.user === 'function' ? um.user()?.id : null) ||
      'anon';

    return clean(uid) || 'anon';
  }

  function scopedKey(orgId, suffix) {
    return `umeal_v1_save_${orgId}_${resolveUserId()}_${suffix}`;
  }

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

  /* ----------------------------------------------------------
     1. BROUILLONS
     ---------------------------------------------------------- */

  function listDrafts(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) return [];

    const ls = getStorage('local');

    const items = readJson(
      ls,
      scopedKey(orgId, 'drafts'),
      []
    );

    if (!Array.isArray(items)) return [];

    return items.filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        item.organization_id === orgId
    );
  }

  function saveDraft(draft, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) {
      throw new Error(
        'Organisation inaccessible : impossible d’enregistrer le brouillon.'
      );
    }

    if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
      throw new Error('Contenu du brouillon invalide.');
    }

    const ls = getStorage('local');
    const now = new Date().toISOString();
    const existing = listDrafts(orgId);

    const id = clean(draft.id) ||
      `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const record = {
      id,
      organization_id: orgId,
      module: clean(draft.module) || 'responsabilites',
      entity_type: clean(draft.entity_type) || 'draft',
      title: clean(draft.title) || 'Brouillon sans titre',
      payload: draft.payload ?? {},
      sync_status: 'local_only',
      updated_at: now,
      created_at: clean(draft.created_at) || now
    };

    const filtered = existing.filter(
      (item) => item.id !== id
    );

    filtered.unshift(record);

    writeJson(
      ls,
      scopedKey(orgId, 'drafts'),
      filtered.slice(0, MAX_DRAFTS_PER_ORG)
    );

    return record;
  }

  function removeDraft(draftId, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId || !clean(draftId)) return false;

    const ls = getStorage('local');

    const next = listDrafts(orgId).filter(
      (item) => item.id !== draftId
    );

    return writeJson(
      ls,
      scopedKey(orgId, 'drafts'),
      next
    );
  }

  /* ----------------------------------------------------------
     2. FILE DE SYNCHRONISATION
     ---------------------------------------------------------- */

  function getQueue(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) return [];

    const ls = getStorage('local');

    const items = readJson(
      ls,
      scopedKey(orgId, 'queue'),
      []
    );

    if (!Array.isArray(items)) return [];

    return items.filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        item.organization_id === orgId
    );
  }

  function setQueue(items, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) {
      throw new Error('Organisation inaccessible pour cette file.');
    }

    if (!Array.isArray(items)) {
      throw new Error('Format de file de synchronisation invalide.');
    }

    if (items.length > MAX_QUEUE_PER_ORG) {
      throw new Error(
        `La file contient plus de ${MAX_QUEUE_PER_ORG} opérations. Aucune opération n’a été supprimée.`
      );
    }

    const validItems = items.filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        item.organization_id === orgId
    );

    if (validItems.length !== items.length) {
      throw new Error(
        'La file contient des opérations associées à une autre organisation.'
      );
    }

    const ls = getStorage('local');

    return writeJson(
      ls,
      scopedKey(orgId, 'queue'),
      validItems
    );
  }

  function enqueueSync(entry, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) {
      throw new Error(
        'Organisation inaccessible pour la file de synchronisation.'
      );
    }

    const payload =
      entry?.payload &&
      typeof entry.payload === 'object' &&
      !Array.isArray(entry.payload)
        ? Object.assign({}, entry.payload)
        : null;

    if (!payload || !clean(payload.action)) {
      throw new Error('Opération invalide : action manquante.');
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
      id: clean(entry?.id) ||
        `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      organization_id: orgId,
      label: clean(entry?.label) || action,
      payload,
      status: 'pending',
      attempts: 0,
      last_error: null,
      created_at: now,
      updated_at: now
    };

    queue.unshift(record);

    setQueue(queue, orgId);

    return record;
  }

  /* ----------------------------------------------------------
     3. SYNCHRONISATION
     ---------------------------------------------------------- */

  async function flushQueue(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) {
      return {
        flushed: 0,
        remaining: 0,
        error: 'Aucune organisation accessible.'
      };
    }

    if (state.flushing || !isOnline()) {
      return {
        flushed: 0,
        remaining: getQueue(orgId).length,
        skipped: true
      };
    }

    if (!isActiveOrganization(orgId)) {
      return {
        flushed: 0,
        remaining: getQueue(orgId).length,
        error: 'Cette organisation n’est plus active.'
      };
    }

    const um = getUM();

    if (!um || typeof um.callSuperApi !== 'function') {
      return {
        flushed: 0,
        remaining: getQueue(orgId).length,
        error: 'Service API indisponible.'
      };
    }

    const queue = getQueue(orgId);

    if (queue.length === 0) {
      return {
        flushed: 0,
        remaining: 0
      };
    }

    state.flushing = true;
    state.flushingOrgId = orgId;
    state.lastError = null;

    let flushed = 0;
    let remaining = queue.slice();

    try {
      const failedItems = [];

      for (let index = 0; index < queue.length; index++) {
        const item = queue[index];

        if (!item || item.organization_id !== orgId) {
          continue;
        }

        if (!isOnline() || !isActiveOrganization(orgId)) {
          remaining = failedItems.concat(queue.slice(index));
          break;
        }

        try {
          await um.callSuperApi(
            item.payload,
            { requireOrg: true }
          );

          flushed++;
        } catch (err) {
          const msg = clean(err?.message) ||
            'Erreur de synchronisation.';

          state.lastError = msg;

          failedItems.push(
            Object.assign({}, item, {
              status: 'failed',
              attempts: Number(item.attempts || 0) + 1,
              last_error: msg,
              updated_at: new Date().toISOString()
            })
          );

          remaining = failedItems.concat(queue.slice(index + 1));
          break;
        }

        remaining = queue.slice(index + 1);
      }

      /*
       * Si toutes les opérations ont été traitées,
       * seules les opérations en échec restent dans la file.
       */
      if (
        remaining.length === 0 &&
        failedItems.length > 0
      ) {
        remaining = failedItems;
      }

      /*
       * Ne jamais écrire dans une file devenue inaccessible
       * après un changement d’organisation.
       */
      if (isActiveOrganization(orgId)) {
        setQueue(remaining, orgId);
      } else {
        remaining = queue;
      }

      state.lastFlushAt = new Date().toISOString();

      if (flushed > 0 && typeof window !== 'undefined') {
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
        lastError: state.lastError
      };
    } catch (err) {
      state.lastError = clean(err?.message) ||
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

  /* ----------------------------------------------------------
     4. SNAPSHOTS DE SESSION
     ---------------------------------------------------------- */

  function saveSnapshot(key, data, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) return false;

    const ss = getStorage('session');

    return writeJson(
      ss,
      scopedKey(orgId, `snap_${clean(key) || 'default'}`),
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

    const ss = getStorage('session');

    const snap = readJson(
      ss,
      scopedKey(orgId, `snap_${clean(key) || 'default'}`),
      null
    );

    if (!snap || snap.organization_id !== orgId) {
      return null;
    }

    return snap;
  }

  function clearOrgCache(orgIdOverride) {
    /*
     * Le nettoyage d’un ancien cache de session ne nécessite
     * pas que l’organisation soit encore active.
     * L’identifiant doit toutefois être un UUID valide.
     */
    const orgId = clean(orgIdOverride);

    if (!isValidUuid(orgId)) return false;

    const ss = getStorage('session');

    if (!ss) return false;

    try {
      const prefix =
        `umeal_v1_save_${orgId}_${resolveUserId()}_snap_`;

      const keys = [];

      for (let i = 0; i < ss.length; i++) {
        const key = ss.key(i);

        if (key && key.startsWith(prefix)) {
          keys.push(key);
        }
      }

      keys.forEach((key) => ss.removeItem(key));

      return true;
    } catch (_) {
      return false;
    }
  }

  /* ----------------------------------------------------------
     5. ÉTAT DE SYNCHRONISATION
     ---------------------------------------------------------- */

  function getSyncStatus(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    const queue = orgId ? getQueue(orgId) : [];

    const failed = queue.filter(
      (item) => item.status === 'failed'
    ).length;

    const online = isOnline();
    const flushing = state.flushing &&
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

  /* ----------------------------------------------------------
     6. ÉVÉNEMENTS AUTOMATIQUES
     ---------------------------------------------------------- */

  if (
    typeof window !== 'undefined' &&
    !window.__umSauvegardeBound
  ) {
    window.__umSauvegardeBound = true;

    window.addEventListener('online', () => {
      flushQueue().catch((err) => {
        state.lastError = clean(err?.message);
      });
    });

    window.addEventListener('um:connectivityChanged', (ev) => {
      if (ev?.detail?.online) {
        flushQueue().catch((err) => {
          state.lastError = clean(err?.message);
        });
      }
    });

    window.addEventListener('um:organizationChanged', (ev) => {
      const previousId = ev?.detail?.previousId;

      if (previousId && isValidUuid(previousId)) {
        clearOrgCache(previousId);
      }
    });
  }

  /* ----------------------------------------------------------
     7. EXPOSITION DU MODULE
     ---------------------------------------------------------- */

  const um = getUM();

  if (um) {
    um.modules = um.modules || {};

    um.modules.sauvegarde = {
      version: SAVE_VERSION,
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
    window.UMSauvegarde = um?.modules?.sauvegarde || null;
  }
})();
