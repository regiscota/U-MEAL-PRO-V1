

/* ============================================================================
 * U-MEAL PRO V1
 * ORCHESTRATEUR DE SYNCHRONISATION HORS LIGNE / SUPABASE
 * Fichier : synchro.js
 * VERSION : 2.2.0
 * Compatible : core.js v7.3.5 / sauvegarde.js v2.2.0 / ui.js v2.2.0
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const SYNCHRO_VERSION = '2.2.0';
  const MAX_AUTO_RETRIES = 3;
  const BASE_RETRY_DELAY = 2000;
  const MAX_RETRY_DELAY = 30000;

  const state = {
    running: false,
    runningOrgId: null,
    retryTimer: null,
    retryOrgId: null,
    retryCounts: Object.create(null),
    lastRunAt: null,
    lastSuccessAt: null,
    lastError: null,
    conflictsByOrg: Object.create(null)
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

  function getRetryCount(orgId) {
    return Number(state.retryCounts[orgId] || 0);
  }

  function setRetryCount(orgId, count) {
    if (!orgId) return;

    state.retryCounts[orgId] = Math.max(0, Number(count) || 0);
  }

  function clearRetryTimer(orgId) {
    if (orgId && state.retryOrgId && state.retryOrgId !== orgId) {
      return;
    }

    if (state.retryTimer) {
      clearTimeout(state.retryTimer);
    }

    state.retryTimer = null;
    state.retryOrgId = null;
  }

  function emit(name, detail) {
    if (typeof window === 'undefined') return;

    window.dispatchEvent(
      new CustomEvent(name, { detail })
    );
  }

  /* ----------------------------------------------------------
     1. CONFLITS ET ÉCHECS
     ---------------------------------------------------------- */

  function recordConflictsFromQueue(orgId) {
    const um = getUM();
    const saveMod = um?.modules?.sauvegarde;

    if (
      !orgId ||
      !saveMod ||
      typeof saveMod.getQueue !== 'function'
    ) {
      return [];
    }

    const queue = saveMod.getQueue(orgId) || [];

    const failed = queue
      .filter(
        (item) =>
          item &&
          item.organization_id === orgId &&
          item.status === 'failed'
      )
      .map((item) => ({
        id: item.id,
        organization_id: orgId,
        label: item.label ||
          item.payload?.action ||
          'Opération',
        action: item.payload?.action || null,
        attempts: Number(item.attempts || 0),
        error: item.last_error ||
          'Échec de synchronisation.',
        updated_at: item.updated_at ||
          new Date().toISOString()
      }));

    state.conflictsByOrg[orgId] = failed;

    return failed;
  }

  function getConflicts(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) return [];

    return recordConflictsFromQueue(orgId).slice();
  }

  /* ----------------------------------------------------------
     2. ÉTAT DE SYNCHRONISATION
     ---------------------------------------------------------- */

  function getStatus(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);
    const um = getUM();
    const saveMod = um?.modules?.sauvegarde;

    const queueStatus =
      orgId &&
      saveMod &&
      typeof saveMod.getSyncStatus === 'function'
        ? saveMod.getSyncStatus(orgId)
        : {
            pending: 0,
            failed: 0,
            total: 0,
            online: isOnline()
          };

    const conflicts = orgId
      ? recordConflictsFromQueue(orgId)
      : [];

    const online = isOnline();
    const running = state.running &&
      (!orgId || state.runningOrgId === orgId);

    const pending = Number(queueStatus.pending || 0);
    const failed = Number(queueStatus.failed || 0);

    let status = 'synced';

    if (!orgId) {
      status = 'no_organization';
    } else if (!online) {
      status = 'offline';
    } else if (running) {
      status = 'syncing';
    } else if (failed > 0) {
      status = 'sync_failed';
    } else if (pending > 0) {
      status = 'pending';
    }

    return {
      version: SYNCHRO_VERSION,
      organization_id: orgId,
      online,
      running,
      pending,
      failed,
      total: Number(queueStatus.total || pending + failed),
      conflicts_count: conflicts.length,
      retry_count: orgId ? getRetryCount(orgId) : 0,
      last_run_at: state.lastRunAt,
      last_success_at: state.lastSuccessAt,
      last_error: state.lastError,
      status
    };
  }

  /* ----------------------------------------------------------
     3. PLANIFICATION DES NOUVELLES TENTATIVES
     ---------------------------------------------------------- */

  function scheduleRetry(orgId) {
    if (!orgId || !isActiveOrganization(orgId) || !isOnline()) {
      return false;
    }

    const retryCount = getRetryCount(orgId);

    if (retryCount >= MAX_AUTO_RETRIES) {
      return false;
    }

    clearRetryTimer();

    const delayMs = Math.min(
      MAX_RETRY_DELAY,
      BASE_RETRY_DELAY * Math.pow(2, retryCount)
    );

    state.retryOrgId = orgId;

    state.retryTimer = setTimeout(() => {
      state.retryTimer = null;
      state.retryOrgId = null;

      if (!isActiveOrganization(orgId) || !isOnline()) {
        return;
      }

      syncNow({
        organizationId: orgId,
        automatic: true
      }).catch((err) => {
        state.lastError = clean(err?.message) ||
          'Erreur pendant la nouvelle tentative.';
      });
    }, delayMs);

    return true;
  }

  /* ----------------------------------------------------------
     4. SYNCHRONISATION MANUELLE OU AUTOMATIQUE
     ---------------------------------------------------------- */

  async function syncNow(options) {
    const opts = options || {};
    const orgId = resolveOrgId(opts.organizationId);

    if (!orgId) {
      return {
        ok: false,
        reason: 'no_org',
        status: getStatus(null)
      };
    }

    if (state.running) {
      return {
        ok: false,
        reason: 'already_running',
        status: getStatus(orgId)
      };
    }

    if (!isOnline()) {
      return {
        ok: false,
        reason: 'offline',
        status: getStatus(orgId)
      };
    }

    if (!isActiveOrganization(orgId)) {
      return {
        ok: false,
        reason: 'organization_not_active',
        status: getStatus(orgId)
      };
    }

    const um = getUM();
    const saveMod = um?.modules?.sauvegarde;

    if (
      !saveMod ||
      typeof saveMod.flushQueue !== 'function'
    ) {
      return {
        ok: false,
        reason: 'missing_sauvegarde',
        status: getStatus(orgId)
      };
    }

    clearRetryTimer();

    state.running = true;
    state.runningOrgId = orgId;
    state.lastRunAt = new Date().toISOString();
    state.lastError = null;

    emit('um:syncStarted', {
      organizationId: orgId,
      at: state.lastRunAt
    });

    let result = null;
    let shouldRetry = false;

    try {
      result = await saveMod.flushQueue(orgId);

      /*
       * Si l'organisation a changé pendant l'opération,
       * ne pas modifier l'état de la nouvelle organisation.
       */
      if (!isActiveOrganization(orgId)) {
        return {
          ok: false,
          reason: 'organization_changed',
          flushed: Number(result?.flushed || 0),
          status: getStatus()
        };
      }

      const conflicts = recordConflictsFromQueue(orgId);
      const flushed = Number(result?.flushed || 0);
      const remaining = Number(result?.remaining || 0);

      const hasError = Boolean(result?.error);

      if (
        hasError ||
        conflicts.length > 0 ||
        remaining > 0
      ) {
        state.lastError =
          result?.error ||
          conflicts[0]?.error ||
          result?.lastError ||
          'Certaines opérations restent en attente.';

        const nextRetryCount = getRetryCount(orgId) + 1;

        setRetryCount(orgId, nextRetryCount);

        shouldRetry = nextRetryCount <= MAX_AUTO_RETRIES &&
          !opts.noRetry;

        emit('um:syncError', {
          organizationId: orgId,
          flushed,
          remaining,
          conflicts,
          error: state.lastError,
          retryCount: nextRetryCount
        });

        return {
          ok: false,
          flushed,
          remaining,
          conflicts,
          error: state.lastError,
          retryScheduled: shouldRetry,
          status: getStatus(orgId)
        };
      }

      setRetryCount(orgId, 0);

      state.lastSuccessAt = new Date().toISOString();
      state.lastError = null;

      emit('um:syncCompleted', {
        organizationId: orgId,
        flushed,
        remaining: 0,
        at: state.lastSuccessAt
      });

      return {
        ok: true,
        flushed,
        remaining: 0,
        conflicts: [],
        status: getStatus(orgId)
      };
    } catch (error) {
      const msg = clean(error?.message) ||
        'Erreur de synchronisation.';

      state.lastError = msg;

      const nextRetryCount = getRetryCount(orgId) + 1;

      setRetryCount(orgId, nextRetryCount);

      shouldRetry = nextRetryCount <= MAX_AUTO_RETRIES &&
        !opts.noRetry;

      emit('um:syncError', {
        organizationId: orgId,
        error: msg,
        retryCount: nextRetryCount
      });

      return {
        ok: false,
        error: msg,
        retryScheduled: shouldRetry,
        status: getStatus(orgId)
      };
    } finally {
      state.running = false;
      state.runningOrgId = null;

      /*
       * Le timer est créé après la fin effective
       * de l'opération pour éviter une synchronisation concurrente.
       */
      if (shouldRetry && isActiveOrganization(orgId) && isOnline()) {
        scheduleRetry(orgId);
      }
    }
  }

  /* ----------------------------------------------------------
     5. NETTOYAGE DES CONFLITS
     ---------------------------------------------------------- */

  function clearConflicts(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) return false;

    /*
     * Ne supprime pas les opérations en échec dans la file.
     * Le prochain rafraîchissement les réaffichera.
     */
    state.conflictsByOrg[orgId] = [];

    return true;
  }

  /* ----------------------------------------------------------
     6. ÉVÉNEMENTS
     ---------------------------------------------------------- */

  if (
    typeof window !== 'undefined' &&
    !window.__umSynchroBound
  ) {
    window.__umSynchroBound = true;

    /*
     * sauvegarde.js gère déjà le déclenchement de la file
     * au retour du réseau. On évite ici un second flush concurrent.
     */
    window.addEventListener('online', () => {
      const orgId = resolveOrgId();

      if (orgId) {
        setRetryCount(orgId, 0);
        clearRetryTimer();
      }
    });

    window.addEventListener('um:connectivityChanged', (ev) => {
      if (ev?.detail?.online) {
        const orgId = resolveOrgId();

        if (orgId) {
          setRetryCount(orgId, 0);
        }

        clearRetryTimer();
      } else {
        clearRetryTimer();
      }
    });

    window.addEventListener('um:organizationChanged', (ev) => {
      clearRetryTimer();

      const previousId = clean(ev?.detail?.previousId);
      const nextOrgId = clean(
        ev?.detail?.organizationId ||
        ev?.detail?.currentId
      );

      if (previousId) {
        delete state.conflictsByOrg[previousId];
        delete state.retryCounts[previousId];
      }

      state.lastError = null;

      if (isValidUuid(nextOrgId)) {
        recordConflictsFromQueue(nextOrgId);
      }
    });

    window.addEventListener('um:syncFlushed', (ev) => {
      const orgId = clean(ev?.detail?.organizationId);

      if (!orgId || !isValidUuid(orgId)) return;

      recordConflictsFromQueue(orgId);

      if (Number(ev?.detail?.remaining || 0) === 0) {
        setRetryCount(orgId, 0);

        if (Number(ev?.detail?.flushed || 0) > 0) {
          state.lastSuccessAt = new Date().toISOString();
          state.lastError = null;
        }
      }
    });
  }

  /* ----------------------------------------------------------
     7. EXPOSITION DU MODULE
     ---------------------------------------------------------- */

  const um = getUM();

  const api = {
    version: SYNCHRO_VERSION,
    syncNow,
    getStatus,
    getConflicts,
    clearConflicts
  };

  if (um) {
    um.modules = um.modules || {};
    um.modules.synchro = api;
  }

  if (typeof window !== 'undefined') {
    window.UMSynchro = api;
  }
})();
