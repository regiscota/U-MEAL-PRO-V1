

/* ============================================================================
 * U-MEAL PRO V1
 * ORCHESTRATEUR DE SYNCHRONISATION HORS LIGNE / SUPABASE
 * Fichier : synchro.js
 * VERSION : 2.2.1
 * Compatible : core.js v7.3.5+ / sauvegarde.js v2.2.1 / ui.js v2.2.0+
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 *
 * CORRECTIONS V2.2.1
 * - Vérification stricte du résultat de flushQueue()
 * - Détection des retours de synchronisation incomplets
 * - Prise en compte des opérations encore présentes dans la file
 * - Conservation des compteurs par organisation
 * - Conservation des conflits lors des changements d'organisation
 * - Protection contre les synchronisations concurrentes
 * - Protection contre les changements d'organisation pendant un flush
 * - Gestion renforcée des nouvelles tentatives
 * - Aucun lancement concurrent au retour du réseau
 * ============================================================================ */

(function () {
  'use strict';

  const SYNCHRO_VERSION = '2.2.1';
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
    lastErrorByOrg: Object.create(null),
    conflictsByOrg: Object.create(null)
  };

  /* ----------------------------------------------------------
     1. OUTILS
     ---------------------------------------------------------- */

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

  function isActiveOrganization(orgId) {
    const um = getUM();

    return clean(um?.state?.organization?.id) === clean(orgId);
  }

  function resolveOrgId(overrideOrgId) {
    const um = getUM();
    const requestedId = clean(overrideOrgId);

    if (requestedId) {
      if (!isValidUuid(requestedId)) return null;

      if (isActiveOrganization(requestedId)) {
        return requestedId;
      }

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

  function emit(name, detail) {
    if (typeof window === 'undefined') return;

    window.dispatchEvent(
      new CustomEvent(name, { detail })
    );
  }

  function getRetryCount(orgId) {
    return Number(state.retryCounts[orgId] || 0);
  }

  function setRetryCount(orgId, count) {
    if (!orgId) return;

    state.retryCounts[orgId] = Math.max(
      0,
      Number(count) || 0
    );
  }

  function getSaveModule() {
    const um = getUM();

    return um?.modules?.sauvegarde || null;
  }

  function getQueueStatus(orgId) {
    const saveMod = getSaveModule();

    if (
      !orgId ||
      !saveMod ||
      typeof saveMod.getSyncStatus !== 'function'
    ) {
      return null;
    }

    try {
      const result = saveMod.getSyncStatus(orgId);

      if (!result || typeof result !== 'object') {
        return null;
      }

      return result;
    } catch (_) {
      return null;
    }
  }

  function getQueue(orgId) {
    const saveMod = getSaveModule();

    if (
      !orgId ||
      !saveMod ||
      typeof saveMod.getQueue !== 'function'
    ) {
      return [];
    }

    try {
      const queue = saveMod.getQueue(orgId);

      return Array.isArray(queue) ? queue : [];
    } catch (_) {
      return [];
    }
  }

  function clearRetryTimer(orgId) {
    if (
      orgId &&
      state.retryOrgId &&
      state.retryOrgId !== orgId
    ) {
      return;
    }

    if (state.retryTimer) {
      clearTimeout(state.retryTimer);
    }

    state.retryTimer = null;
    state.retryOrgId = null;
  }

  /* ----------------------------------------------------------
     2. CONFLITS ET ÉCHECS
     ---------------------------------------------------------- */

  function recordConflictsFromQueue(orgId) {
    if (!orgId) return [];

    const failed = getQueue(orgId)
      .filter((item) =>
        item &&
        clean(item.organization_id) === clean(orgId) &&
        item.status === 'failed'
      )
      .map((item) => ({
        id: item.id,
        organization_id: orgId,
        label:
          item.label ||
          item.payload?.action ||
          'Opération',
        action: item.payload?.action || null,
        attempts: Number(item.attempts || 0),
        error:
          item.last_error ||
          'Échec de synchronisation.',
        updated_at:
          item.updated_at ||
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
     3. ÉTAT DE SYNCHRONISATION
     ---------------------------------------------------------- */

  function getStatus(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    const queueStatus = orgId
      ? getQueueStatus(orgId)
      : null;

    const conflicts = orgId
      ? recordConflictsFromQueue(orgId)
      : [];

    const online = isOnline();

    const running =
      state.running &&
      (!orgId || state.runningOrgId === orgId);

    const pending = Number(
      queueStatus?.pending || 0
    );

    const failed = Number(
      queueStatus?.failed || 0
    );

    const total = Number(
      queueStatus?.total ?? pending + failed
    );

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
      total,
      conflicts_count: conflicts.length,
      retry_count: orgId
        ? getRetryCount(orgId)
        : 0,
      last_run_at: state.lastRunAt,
      last_success_at: state.lastSuccessAt,
      last_error: orgId
        ? state.lastErrorByOrg[orgId] || null
        : state.lastError,
      status
    };
  }

  /* ----------------------------------------------------------
     4. PLANIFICATION DES NOUVELLES TENTATIVES
     ---------------------------------------------------------- */

  function scheduleRetry(orgId) {
    if (
      !orgId ||
      !isActiveOrganization(orgId) ||
      !isOnline()
    ) {
      return false;
    }

    const retryCount = getRetryCount(orgId);

    if (retryCount >= MAX_AUTO_RETRIES) {
      return false;
    }

    clearRetryTimer();

    const delayMs = Math.min(
      MAX_RETRY_DELAY,
      BASE_RETRY_DELAY * Math.pow(2, retryCount - 1)
    );

    state.retryOrgId = orgId;

    state.retryTimer = setTimeout(() => {
      state.retryTimer = null;
      state.retryOrgId = null;

      if (
        !isActiveOrganization(orgId) ||
        !isOnline()
      ) {
        return;
      }

      syncNow({
        organizationId: orgId,
        automatic: true
      }).catch((error) => {
        const message =
          clean(error?.message) ||
          'Erreur pendant la nouvelle tentative.';

        state.lastErrorByOrg[orgId] = message;

        if (isActiveOrganization(orgId)) {
          state.lastError = message;
        }
      });
    }, delayMs);

    return true;
  }

  /* ----------------------------------------------------------
     5. VALIDATION DU RÉSULTAT DE FLUSHQUEUE
     ---------------------------------------------------------- */

  function normalizeFlushResult(result, orgId) {
    if (
      !result ||
      typeof result !== 'object' ||
      Array.isArray(result)
    ) {
      return {
        valid: false,
        error: 'Réponse invalide du module de sauvegarde.'
      };
    }

    if (
      result.ok === false ||
      result.success === false
    ) {
      return {
        valid: false,
        error:
          clean(result.error || result.message) ||
          'Le module de sauvegarde a signalé un échec.'
      };
    }

    if (result.error) {
      return {
        valid: false,
        error:
          clean(
            typeof result.error === 'string'
              ? result.error
              : result.error.message
          ) ||
          'Erreur de synchronisation.'
      };
    }

    const queueStatus = getQueueStatus(orgId);

    const hasResultRemaining =
      Number.isFinite(Number(result.remaining));

    const hasQueueCounts =
      queueStatus &&
      Number.isFinite(Number(queueStatus.pending)) &&
      Number.isFinite(Number(queueStatus.failed));

    if (!hasResultRemaining && !hasQueueCounts) {
      return {
        valid: false,
        error:
          'Impossible de vérifier les opérations restantes dans la file.'
      };
    }

    const remaining = hasResultRemaining
      ? Number(result.remaining)
      : Number(queueStatus.pending || 0) +
        Number(queueStatus.failed || 0);

    const flushed = Number.isFinite(Number(result.flushed))
      ? Number(result.flushed)
      : 0;

    if (remaining < 0 || flushed < 0) {
      return {
        valid: false,
        error: 'Les compteurs de synchronisation sont invalides.'
      };
    }

    return {
      valid: true,
      flushed,
      remaining,
      error: null
    };
  }

  /* ----------------------------------------------------------
     6. SYNCHRONISATION MANUELLE OU AUTOMATIQUE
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

    const saveMod = getSaveModule();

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

    let shouldRetry = false;

    try {
      const rawResult = await saveMod.flushQueue(orgId);

      /*
       * Ne jamais annoncer le succès si l'organisation
       * a changé pendant l'opération.
       */
      if (!isActiveOrganization(orgId)) {
        return {
          ok: false,
          reason: 'organization_changed',
          flushed: Number(rawResult?.flushed || 0),
          status: getStatus()
        };
      }

      const normalized = normalizeFlushResult(
        rawResult,
        orgId
      );

      if (!normalized.valid) {
        throw new Error(normalized.error);
      }

      const flushed = normalized.flushed;
      const remaining = normalized.remaining;

      const conflicts = recordConflictsFromQueue(orgId);

      if (remaining > 0 || conflicts.length > 0) {
        const message =
          conflicts[0]?.error ||
          'Certaines opérations restent en attente.';

        state.lastError = message;
        state.lastErrorByOrg[orgId] = message;

        const nextRetryCount =
          getRetryCount(orgId) + 1;

        setRetryCount(orgId, nextRetryCount);

        shouldRetry =
          nextRetryCount <= MAX_AUTO_RETRIES &&
          !opts.noRetry;

        emit('um:syncError', {
          organizationId: orgId,
          flushed,
          remaining,
          conflicts,
          error: message,
          retryCount: nextRetryCount
        });

        return {
          ok: false,
          flushed,
          remaining,
          conflicts,
          error: message,
          retryScheduled: shouldRetry,
          status: getStatus(orgId)
        };
      }

      setRetryCount(orgId, 0);

      state.lastSuccessAt = new Date().toISOString();
      state.lastError = null;
      state.lastErrorByOrg[orgId] = null;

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
      /*
       * Une erreur provenant d'une ancienne organisation
       * ne doit pas polluer l'état de la nouvelle.
       */
      if (!isActiveOrganization(orgId)) {
        return {
          ok: false,
          reason: 'organization_changed',
          status: getStatus()
        };
      }

      const message =
        clean(error?.message) ||
        'Erreur de synchronisation.';

      state.lastError = message;
      state.lastErrorByOrg[orgId] = message;

      const nextRetryCount =
        getRetryCount(orgId) + 1;

      setRetryCount(orgId, nextRetryCount);

      shouldRetry =
        nextRetryCount <= MAX_AUTO_RETRIES &&
        !opts.noRetry;

      emit('um:syncError', {
        organizationId: orgId,
        error: message,
        retryCount: nextRetryCount
      });

      return {
        ok: false,
        error: message,
        retryScheduled: shouldRetry,
        status: getStatus(orgId)
      };

    } finally {
      state.running = false;
      state.runningOrgId = null;

      /*
       * Le prochain essai est programmé uniquement après
       * la fin effective de la synchronisation.
       */
      if (
        shouldRetry &&
        isActiveOrganization(orgId) &&
        isOnline()
      ) {
        scheduleRetry(orgId);
      }
    }
  }

  /* ----------------------------------------------------------
     7. NETTOYAGE DES CONFLITS
     ---------------------------------------------------------- */

  function clearConflicts(orgIdOverride) {
    const orgId = resolveOrgId(orgIdOverride);

    if (!orgId) return false;

    /*
     * Cette action vide uniquement l'affichage en mémoire.
     * Elle ne supprime aucune opération de la file locale.
     * Les échecs réapparaîtront au prochain rafraîchissement.
     */
    state.conflictsByOrg[orgId] = [];

    return true;
  }

  /* ----------------------------------------------------------
     8. ÉVÉNEMENTS
     ---------------------------------------------------------- */

  if (
    typeof window !== 'undefined' &&
    !window.__umSynchroBound
  ) {
    window.__umSynchroBound = true;

    /*
     * Le module sauvegarde.js gère le déclenchement
     * de la file au retour du réseau.
     * Ici, on évite un deuxième flush concurrent.
     */
    window.addEventListener('online', () => {
      const orgId = resolveOrgId();

      if (orgId) {
        setRetryCount(orgId, 0);
      }

      clearRetryTimer();
    });

    window.addEventListener(
      'um:connectivityChanged',
      (event) => {
        if (event?.detail?.online) {
          const orgId = resolveOrgId();

          if (orgId) {
            setRetryCount(orgId, 0);
          }

          clearRetryTimer();
        } else {
          clearRetryTimer();
        }
      }
    );

    window.addEventListener(
      'um:organizationChanged',
      (event) => {
        clearRetryTimer();

        const nextOrgId = clean(
          event?.detail?.organizationId ||
          event?.detail?.currentId
        );

        /*
         * Les états des anciennes organisations sont conservés.
         * Aucun compteur ni conflit n'est supprimé ici.
         */
        state.lastError = null;

        if (isValidUuid(nextOrgId)) {
          recordConflictsFromQueue(nextOrgId);
        }
      }
    );

    window.addEventListener(
      'um:syncFlushed',
      (event) => {
        const orgId = clean(
          event?.detail?.organizationId
        );

        if (!orgId || !isValidUuid(orgId)) return;

        recordConflictsFromQueue(orgId);

        const remaining = Number(
          event?.detail?.remaining
        );

        if (
          Number.isFinite(remaining) &&
          remaining === 0
        ) {
          setRetryCount(orgId, 0);

          if (
            Number(event?.detail?.flushed || 0) > 0
          ) {
            state.lastSuccessAt =
              new Date().toISOString();

            state.lastErrorByOrg[orgId] = null;

            if (isActiveOrganization(orgId)) {
              state.lastError = null;
            }
          }
        }
      }
    );
  }

  /* ----------------------------------------------------------
     9. EXPOSITION DU MODULE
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
