
/* ============================================================================
 * U-MEAL PRO V1
 * ORCHESTRATEUR DE SYNCHRONISATION HORS LIGNE / SUPABASE
 * Fichier : synchro.js
 * VERSION : 2.1.0
 * Compatible : core.js v7.3.2 / sauvegarde.js v2.1.0 / ui.js v2.1.0
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const SYNCHRO_VERSION = '2.1.0';
  const MAX_AUTO_RETRIES = 3;

  const state = {
    running: false,
    retryTimer: null,
    retryCount: 0,
    lastRunAt: null,
    lastSuccessAt: null,
    lastError: null,
    conflicts: []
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

  function clearRetryTimer() {
    if (state.retryTimer) {
      clearTimeout(state.retryTimer);
      state.retryTimer = null;
    }
  }

  function emit(name, detail) {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent(name, { detail }));
  }

  function recordConflictsFromQueue(orgId) {
    const um = getUM();
    const saveMod = um?.modules?.sauvegarde;
    if (!saveMod || typeof saveMod.getQueue !== 'function') return [];
    const queue = saveMod.getQueue(orgId) || [];
    const failed = queue
      .filter((item) => item && item.status === 'failed')
      .map((item) => ({
        id: item.id,
        organization_id: orgId,
        label: item.label || item.payload?.action || 'Opération',
        attempts: Number(item.attempts || 0),
        error: item.last_error || 'Échec de synchronisation',
        updated_at: item.updated_at || new Date().toISOString()
      }));
    state.conflicts = failed;
    return failed;
  }

  function getStatus(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    const um = getUM();
    const saveMod = um?.modules?.sauvegarde;
    const queueStatus = saveMod && typeof saveMod.getSyncStatus === 'function'
      ? saveMod.getSyncStatus(orgId)
      : { pending: 0, failed: 0, online: isOnline() };

    const conflicts = orgId ? recordConflictsFromQueue(orgId) : [];

    return {
      version: SYNCHRO_VERSION,
      organization_id: orgId,
      online: isOnline(),
      running: state.running,
      pending: Number(queueStatus.pending || 0),
      failed: Number(queueStatus.failed || 0),
      conflicts_count: conflicts.length,
      retry_count: state.retryCount,
      last_run_at: state.lastRunAt,
      last_success_at: state.lastSuccessAt,
      last_error: state.lastError,
      status: !isOnline()
        ? 'offline'
        : state.running
          ? 'syncing'
          : conflicts.length > 0
            ? 'conflict_or_failed'
            : Number(queueStatus.pending || 0) > 0
              ? 'pending'
              : 'synced'
    };
  }

  async function syncNow(options) {
    const opts = options || {};
    const orgId = resolveOrgId(opts.organizationId);
    if (!orgId) {
      return { ok: false, reason: 'no_org', status: getStatus(null) };
    }

    if (state.running) {
      return { ok: false, reason: 'already_running', status: getStatus(orgId) };
    }

    if (!isOnline()) {
      return { ok: false, reason: 'offline', status: getStatus(orgId) };
    }

    const um = getUM();
    const saveMod = um?.modules?.sauvegarde;
    if (!saveMod || typeof saveMod.flushQueue !== 'function') {
      return { ok: false, reason: 'missing_sauvegarde', status: getStatus(orgId) };
    }

    clearRetryTimer();
    state.running = true;
    state.lastRunAt = new Date().toISOString();
    state.lastError = null;
    emit('um:syncStarted', { organizationId: orgId, at: state.lastRunAt });

    try {
      const result = await saveMod.flushQueue(orgId);
      const conflicts = recordConflictsFromQueue(orgId);
      const flushed = Number(result?.flushed || 0);
      const remaining = Number(result?.remaining || 0);

      if (conflicts.length > 0 || remaining > 0) {
        state.lastError = conflicts[0]?.error || 'Certaines opérations restent en attente.';
        state.retryCount++;
        if (state.retryCount <= MAX_AUTO_RETRIES && !opts.noRetry) {
          const delayMs = Math.min(30000, 2000 * Math.pow(2, state.retryCount - 1));
          state.retryTimer = setTimeout(() => {
            syncNow({ organizationId: orgId, noRetry: false }).catch(() => {});
          }, delayMs);
        }
        emit('um:syncError', {
          organizationId: orgId,
          flushed,
          remaining,
          conflicts
        });
        return { ok: false, flushed, remaining, conflicts, status: getStatus(orgId) };
      }

      state.retryCount = 0;
      state.lastSuccessAt = new Date().toISOString();
      emit('um:syncCompleted', {
        organizationId: orgId,
        flushed,
        remaining: 0,
        at: state.lastSuccessAt
      });
      return { ok: true, flushed, remaining: 0, conflicts: [], status: getStatus(orgId) };
    } catch (error) {
      const msg = error?.message || 'Erreur de synchronisation.';
      state.lastError = msg;
      state.retryCount++;
      emit('um:syncError', { organizationId: orgId, error: msg });
      return { ok: false, error: msg, status: getStatus(orgId) };
    } finally {
      state.running = false;
    }
  }

  function clearConflicts() {
    state.conflicts = [];
  }

  if (typeof window !== 'undefined' && !window.__umSynchroBound) {
    window.__umSynchroBound = true;
    window.addEventListener('online', () => {
      state.retryCount = 0;
      syncNow().catch(() => {});
    });
    window.addEventListener('um:connectivityChanged', (ev) => {
      if (ev?.detail?.online) {
        state.retryCount = 0;
        syncNow().catch(() => {});
      } else {
        clearRetryTimer();
      }
    });
    window.addEventListener('um:organizationChanged', (ev) => {
      clearRetryTimer();
      state.retryCount = 0;
      state.lastError = null;
      state.conflicts = [];
      const nextOrgId = ev?.detail?.organizationId;
      if (isValidUuid(nextOrgId)) {
        recordConflictsFromQueue(nextOrgId);
      }
    });
  }

  const um = getUM();
  if (um) {
    um.modules = um.modules || {};
    um.modules.synchro = {
      version: SYNCHRO_VERSION,
      syncNow,
      getStatus,
      getConflicts: () => state.conflicts.slice(),
      clearConflicts
    };
  }

  window.UMSynchro = {
    version: SYNCHRO_VERSION,
    syncNow,
    getStatus,
    getConflicts: () => state.conflicts.slice(),
    clearConflicts
  };
})();
