/* ============================================================================
 * U-MEAL PRO V1
 * SAUVEGARDE LOCALE, BROUILLONS, SNAPSHOTS & FILE DE SYNCHRONISATION
 * Fichier : sauvegarde.js
 * VERSION : 2.1.0
 * Compatible : core.js v7.3.2 / responsabilites.js v1.9.6 / super-api v1.9.4
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const SAVE_VERSION = '2.1.0';
  const MAX_DRAFTS_PER_ORG = 100;
  const MAX_QUEUE_PER_ORG = 250;

  const state = {
    flushing: false,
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
      String(value ?? '').trim()
    );
  }

  function isOnline() {
    const um = getUM();
    if (um && um.state && typeof um.state.online === 'boolean') {
      return um.state.online;
    }
    return typeof navigator === 'undefined' || navigator.onLine !== false;
  }

  function getStorage(kind) {
    try {
      const store = kind === 'session' ? window.sessionStorage : window.localStorage;
      if (!store) return null;
      const probe = '__um_save_probe__';
      store.setItem(probe, '1');
      store.removeItem(probe);
      return store;
    } catch (_) {
      return null;
    }
  }

  function resolveOrgId(overrideOrgId) {
    const candidate = clean(overrideOrgId);
    if (isValidUuid(candidate)) return candidate;
    const um = getUM();
    if (um && typeof um.requireOrganization === 'function') {
      try {
        const id = um.requireOrganization();
        if (isValidUuid(id)) return id;
      } catch (_) {}
    }
    const orgId = um?.state?.organization?.id || null;
    return isValidUuid(orgId) ? orgId : null;
  }

  function resolveUserId() {
    const um = getUM();
    const uid = um?.state?.user?.id || um?.user?.()?.id || 'anon';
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
    if (!store) return false;
    try {
      store.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function listDrafts(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    if (!orgId) return [];
    const ls = getStorage('local');
    const items = readJson(ls, scopedKey(orgId, 'drafts'), []);
    return Array.isArray(items) ? items : [];
  }

  function saveDraft(draft, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    if (!orgId) {
      throw new Error('Aucune organisation active pour enregistrer le brouillon.');
    }
    const ls = getStorage('local');
    const now = new Date().toISOString();
    const existing = listDrafts(orgId);

    const id = clean(draft?.id) || `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const record = {
      id,
      organization_id: orgId,
      module: clean(draft?.module) || 'responsabilites',
      entity_type: clean(draft?.entity_type) || 'draft',
      title: clean(draft?.title) || 'Brouillon sans titre',
      payload: draft?.payload ?? {},
      sync_status: 'local_only',
      updated_at: now,
      created_at: clean(draft?.created_at) || now
    };

    const filtered = existing.filter((d) => d && d.id !== id);
    filtered.unshift(record);
    const trimmed = filtered.slice(0, MAX_DRAFTS_PER_ORG);
    writeJson(ls, scopedKey(orgId, 'drafts'), trimmed);
    return record;
  }

  function removeDraft(draftId, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    if (!orgId || !draftId) return false;
    const ls = getStorage('local');
    const next = listDrafts(orgId).filter((d) => d && d.id !== draftId);
    return writeJson(ls, scopedKey(orgId, 'drafts'), next);
  }

  function getQueue(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    if (!orgId) return [];
    const ls = getStorage('local');
    const items = readJson(ls, scopedKey(orgId, 'queue'), []);
    return Array.isArray(items) ? items : [];
  }

  function setQueue(items, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    if (!orgId) return false;
    const ls = getStorage('local');
    const trimmed = (Array.isArray(items) ? items : []).slice(0, MAX_QUEUE_PER_ORG);
    return writeJson(ls, scopedKey(orgId, 'queue'), trimmed);
  }

  function enqueueSync(entry, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    if (!orgId) {
      throw new Error('Aucune organisation active pour la file de synchronisation.');
    }
    const payload = entry?.payload && typeof entry.payload === 'object'
      ? Object.assign({}, entry.payload)
      : null;

    if (!payload || !clean(payload.action)) {
      throw new Error('Opération invalide : action manquante.');
    }

    const action = clean(payload.action);
    const isSensitiveApproval =
      action === 'process_workflow_task' &&
      ['approve', 'reject', 'cancel'].includes(clean(payload.workflow_action));

    if (isSensitiveApproval) {
      throw new Error(
        'Validation/décision définitive bloquée hors connexion : contrôle serveur requis.'
      );
    }

    payload.organization_id = orgId;
    const now = new Date().toISOString();
    const record = {
      id: clean(entry?.id) || `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      organization_id: orgId,
      label: clean(entry?.label) || action,
      payload,
      status: 'pending',
      attempts: 0,
      last_error: null,
      created_at: now,
      updated_at: now
    };

    const queue = getQueue(orgId);
    queue.unshift(record);
    setQueue(queue, orgId);
    return record;
  }

  async function flushQueue(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    if (!orgId) return { flushed: 0, remaining: 0 };
    if (state.flushing || !isOnline()) {
      return { flushed: 0, remaining: getQueue(orgId).length };
    }

    const um = getUM();
    if (!um || typeof um.callSuperApi !== 'function') {
      return { flushed: 0, remaining: getQueue(orgId).length };
    }

    state.flushing = true;
    state.lastError = null;
    const queue = getQueue(orgId);
    const remaining = [];
    let flushed = 0;

    for (const item of queue) {
      if (!item || item.organization_id !== orgId) continue;
      try {
        await um.callSuperApi(item.payload, { requireOrg: true });
        flushed++;
      } catch (err) {
        const msg = err?.message || 'Erreur de synchronisation.';
        state.lastError = msg;
        remaining.push(
          Object.assign({}, item, {
            status: 'failed',
            attempts: Number(item.attempts || 0) + 1,
            last_error: msg,
            updated_at: new Date().toISOString()
          })
        );
      }
    }

    setQueue(remaining, orgId);
    state.flushing = false;
    state.lastFlushAt = new Date().toISOString();

    if (flushed > 0 && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('um:syncFlushed', {
          detail: { organizationId: orgId, flushed, remaining: remaining.length }
        })
      );
    }

    return { flushed, remaining: remaining.length };
  }

  function saveSnapshot(key, data, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    if (!orgId) return false;
    const ss = getStorage('session');
    return writeJson(ss, scopedKey(orgId, `snap_${clean(key) || 'default'}`), {
      organization_id: orgId,
      saved_at: new Date().toISOString(),
      data
    });
  }

  function loadSnapshot(key, orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    if (!orgId) return null;
    const ss = getStorage('session');
    const snap = readJson(ss, scopedKey(orgId, `snap_${clean(key) || 'default'}`), null);
    if (!snap || snap.organization_id !== orgId) return null;
    return snap;
  }

  function clearOrgCache(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    if (!orgId) return;
    const ss = getStorage('session');
    if (!ss) return;
    try {
      const prefix = `umeal_v1_save_${orgId}_${resolveUserId()}_snap_`;
      const keys = [];
      for (let i = 0; i < ss.length; i++) {
        const k = ss.key(i);
        if (k && k.startsWith(prefix)) keys.push(k);
      }
      keys.forEach((k) => ss.removeItem(k));
    } catch (_) {}
  }

  function getSyncStatus(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    const queue = orgId ? getQueue(orgId) : [];
    const failed = queue.filter((q) => q.status === 'failed').length;
    const online = isOnline();
    return {
      version: SAVE_VERSION,
      online,
      flushing: state.flushing,
      pending: queue.length,
      failed,
      state: !online
        ? 'offline'
        : state.flushing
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

  if (typeof window !== 'undefined' && !window.__umSauvegardeBound) {
    window.__umSauvegardeBound = true;
    window.addEventListener('online', () => {
      flushQueue().catch(() => {});
    });
    window.addEventListener('um:connectivityChanged', (ev) => {
      if (ev?.detail?.online) flushQueue().catch(() => {});
    });
    window.addEventListener('um:organizationChanged', (ev) => {
      const prevId = ev?.detail?.previousId;
      if (prevId && isValidUuid(prevId)) clearOrgCache(prevId);
    });
  }

  const um = getUM();
  if (um) {
    um.modules = um.modules || {};
    um.modules.sauvegarde = {
      version: SAVE_VERSION,
      saveDraft,
      listDrafts,
      removeDraft,
      getQueue,
      enqueueSync,
      flushQueue,
      saveSnapshot,
      loadSnapshot,
      clearOrgCache,
      getSyncStatus
    };
  }
})();
