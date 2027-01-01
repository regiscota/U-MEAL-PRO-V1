
/* ============================================================================
 * U-MEAL PRO V1
 * ESPACE DE TRAVAIL PERSONNEL, RESPONSABILITES ET MISSIONS DE TERRAIN
 * Fichier : modules/responsabilites.js
 * VERSION : 1.9.8
 * Compatible : core.js v7.3.8 / super-api v1.9.5
 * Storage : umeal-media (bucket privé)
 * Charte : Vert #356B35 | Marron #79502F | Bordeaux #713C45
 * ============================================================================ */

(function () {
  'use strict';

  const MODULE_VERSION = '1.9.8';
  const STORAGE_BUCKET = 'umeal-media';
  const MAX_FILE_BYTES = 100 * 1024 * 1024;

  const UNIVERSAL_WORKFLOW_STEPS = [
    ['collect', 'COLLECTE'],
    ['field_supervision', 'SUPERVISION TERRAIN'],
    ['data_control', 'CONTRÔLE DES DONNÉES'],
    ['meal_analysis', 'ANALYSE MEAL'],
    ['final_validation', 'VALIDATION FINALE'],
    ['archive', 'ARCHIVAGE']
  ];

  const MISSION_STATUSES = [
    ['draft', 'Brouillon'],
    ['planned', 'Planifiée'],
    ['ongoing', 'En cours'],
    ['completed', 'Terminée'],
    ['cancelled', 'Annulée'],
    ['suspended', 'Suspendue']
  ];

  const MISSION_CREATE_STATUSES = [
    ['draft', 'Brouillon'],
    ['planned', 'Planifiée']
  ];

  const MISSION_ROLES = [
    ['mission_leader', 'Chef de mission'],
    ['supervisor', 'Superviseur'],
    ['member', 'Membre de mission'],
    ['observer', 'Observateur'],
    ['data_collector', 'Agent de collecte'],
    ['reporting_officer', 'Chargé de rapportage']
  ];

  const ACTIVITY_STATUSES = [
    ['pending', 'En attente'],
    ['assigned', 'Affectée'],
    ['in_progress', 'En cours'],
    ['completed', 'Terminée'],
    ['cancelled', 'Annulée'],
    ['on_hold', 'En pause']
  ];

  const ACTIVITY_PRIORITIES = [
    ['low', 'Faible'],
    ['normal', 'Normale'],
    ['high', 'Élevée'],
    ['urgent', 'Urgente']
  ];

  const ACTION_ITEM_STATUSES = [
    ['pending', 'En attente'],
    ['in_progress', 'En cours'],
    ['completed', 'Terminée'],
    ['cancelled', 'Annulée']
  ];

  const DOCUMENT_TYPES = [
    ['report', 'Rapport'],
    ['photo', 'Photo'],
    ['attendance_sheet', 'Liste de présence'],
    ['terms_of_reference', 'Termes de référence'],
    ['mission_order', 'Ordre de mission'],
    ['other', 'Autre']
  ];

  const WORKFLOW_ACTIONS = [
    ['start', 'Démarrer'],
    ['submit', 'Transmettre'],
    ['approve', 'Approuver'],
    ['return', 'Retourner'],
    ['reject', 'Rejeter'],
    ['cancel', 'Annuler']
  ];

  const RESPONSIBILITIES_CATALOG = [
    { code: 'collector', label: 'Collecteur', category: 'Terrain', desc: 'Collecte des données primaires et respect des protocoles.' },
    { code: 'field_agent', label: 'Agent de terrain', category: 'Terrain', desc: 'Exécution terrain, accompagnement local et remontées.' },
    { code: 'field_supervisor', label: 'Superviseur terrain', category: 'Opérationnel', desc: 'Encadrement des équipes, contrôle qualité et suivi quotidien.' },
    { code: 'data_controller', label: 'Contrôleur de données', category: 'MEAL', desc: 'Vérification de complétude, cohérence et conformité DQA.' },
    { code: 'data_manager', label: 'Gestionnaire de données', category: 'MEAL', desc: 'Consolidation, nettoyage et sécurisation des bases.' },
    { code: 'meal_manager', label: 'Responsable MEAL', category: 'Gouvernance', desc: 'Pilotage du cadre de redevabilité, indicateurs et validations.' },
    { code: 'project_coordinator', label: 'Coordonnateur de projet', category: 'Projet', desc: 'Alignement opérationnel, arbitrages et validation finale.' },
    { code: 'project_manager', label: 'Gestionnaire de projet', category: 'Projet', desc: 'Pilotage budgétaire, planification et livrables.' },
    { code: 'workflow_manager', label: 'Responsable de workflow', category: 'Système', desc: 'Administration des circuits et responsabilités de validation.' },
    { code: 'viewer', label: 'Observateur', category: 'Audit', desc: 'Consultation en lecture seule selon les droits accordés.' }
  ];

  const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  const DATA_ARRAY_KEYS = [
    'projects', 'missions', 'archivedMissions', 'assignments',
    'activities', 'reports', 'actionItems', 'documents', 'history',
    'inbox', 'workflowTasks', 'workflowTemplates', 'workflowSteps',
    'workflowAssignments', 'workflowAssignmentHistory',
    'workflowResponsibilityRoles', 'workflowHistory', 'notifications',
    'orgMembers', 'koboSubmissions', 'publications', 'indicators'
  ];

  const state = {
    tab: 'dashboard',
    scopeAllMissions: false,
    loading: false,
    busyKey: null,
    error: null,
    notice: null,
    search: '',
    statusFilter: 'all',
    typeFilter: 'all',
    priorityFilter: 'all',
    projectFilter: 'all',
    senderFilter: '',
    dateFilter: '',
    importantIds: [],
    dismissedInboxIds: [],
    readNotificationIds: [],
    selectedMissionId: null,
    selectedItemDetail: null,
    drafts: [],
    syncQueue: [],
    syncingQueue: false,
    catalogFilter: '',
    cacheMeta: { fromCache: false, syncedAt: null },
    data: {
      user: null,
      orgId: null,
      organization: null,
      projects: [],
      missions: [],
      archivedMissions: [],
      assignments: [],
      activities: [],
      reports: [],
      actionItems: [],
      documents: [],
      history: [],
      inbox: [],
      workflowTasks: [],
      workflowTemplates: [],
      workflowSteps: [],
      workflowAssignments: [],
      workflowAssignmentHistory: [],
      workflowResponsibilityRoles: [],
      workflowHistory: [],
      notifications: [],
      orgMembers: [],
      koboSubmissions: [],
      publications: [],
      indicators: []
    }
  };

  let rootContainer = null;
  let organizationListenerBound = false;
  let onlineListenerBound = false;
  let currentRenderToken = 0;
  let orgEpoch = 0;

  /* =========================================================================
     UTILITAIRES
     ========================================================================= */

  function clean(value) {
    return String(value ?? '').trim();
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isValidUuid(value) {
    return typeof value === 'string' && UUID_RE.test(value.trim());
  }

  function isAllowed(value, list) {
    return list.some(([code]) => code === value);
  }

  function isValidDate(value) {
    if (!value) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value;
  }

  function isSafeStoragePath(filePath) {
    const path = clean(filePath);
    if (!path || path.length > 512) return false;
    if (
      path.startsWith('/') ||
      path.includes('..') ||
      path.includes('\\') ||
      path.includes('//') ||
      /[\u0000-\u001f]/.test(path)
    ) return false;
    return true;
  }

  function sanitizeFileName(name) {
    return String(name || 'fichier')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^[_\.]+|[_\.]+$/g, '')
      .slice(0, 140) || 'fichier';
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (!Number.isFinite(n) || n <= 0) return '0 o';
    const units = ['o', 'Ko', 'Mo', 'Go'];
    const index = Math.min(
      units.length - 1,
      Math.floor(Math.log(n) / Math.log(1024))
    );
    return `${(n / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString('fr-FR');
  }

  function optionList(items, selected) {
    return items.map(([value, label]) => `
      <option value="${escapeHtml(value)}" ${String(selected) === String(value) ? 'selected' : ''}>
        ${escapeHtml(label)}
      </option>
    `).join('');
  }

  function getUM() {
    return window.UM || null;
  }

  function getSupabaseClient() {
    const um = getUM();
    if (!um) return null;

    if (typeof um.getClient === 'function') {
      try {
        const client = um.getClient();
        if (client) return client;
      } catch (_) {}
    }

    if (typeof um.getSupabase === 'function') {
      try {
        const client = um.getSupabase();
        if (client) return client;
      } catch (_) {}
    }

    return um.state?.supabase || null;
  }

  function resolveOrganization() {
    const um = getUM();
    if (!um) return null;

    let org = null;

    if (typeof um.organization === 'function') {
      try { org = um.organization(); } catch (_) {}
    }

    if (!org && um.state?.organization) org = um.state.organization;
    if (!org) return null;

    if (typeof org === 'string') return { id: org, name: org };

    const id = org.id || org.organization_id || org.org_id || null;
    return id ? Object.assign({}, org, { id }) : null;
  }
    function resolveOrgId() {
    const org = resolveOrganization();
    if (org?.id) return org.id;

    const um = getUM();
    if (um && typeof um.requireOrganization === 'function') {
      try {
        const id = um.requireOrganization();
        if (typeof id === 'string' && id) return id;
      } catch (_) {}
    }

    return null;
  }

  function resolveUser() {
    const um = getUM();
    if (!um) return null;

    let user = um.state?.user || null;

    if (!user && typeof um.user === 'function') {
      try { user = um.user(); } catch (_) {}
    }

    if (!user) return null;

    const id = user.id || user.user_id || null;
    if (!id) return null;

    return {
      id,
      email: user.email || '',
      name: user.full_name || user.name || user.email || 'Utilisateur',
      global_role: user.global_role || user.profile?.global_role || ''
    };
  }

  function isOnline() {
    return typeof navigator === 'undefined' || navigator.onLine !== false;
  }

  function getLocalStorageSafe() {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage;
    } catch (_) {
      return null;
    }
  }

  function getSessionStorageSafe() {
    try {
      return typeof sessionStorage === 'undefined' ? null : sessionStorage;
    } catch (_) {
      return null;
    }
  }

  function orgStoragePrefix(orgId) {
    const uid = state.data.user?.id || 'anon';
    return `umeal_v1_ws_${orgId}_${uid}`;
  }

  function cacheKey(orgId) {
    const uid = state.data.user?.id || 'anon';
    return `umeal_v1_resp_cache_${orgId}_${uid}`;
  }

  function loadWorkspacePrefs(orgId) {
    const storage = getLocalStorageSafe();

    state.importantIds = [];
    state.dismissedInboxIds = [];
    state.readNotificationIds = [];
    state.drafts = [];
    state.syncQueue = [];

    if (!orgId || !storage) return;

    try {
      const prefix = orgStoragePrefix(orgId);
      const rawPrefs = storage.getItem(`${prefix}_prefs`);

      if (rawPrefs) {
        const prefs = JSON.parse(rawPrefs);
        state.importantIds = Array.isArray(prefs.importantIds) ? prefs.importantIds : [];
        state.dismissedInboxIds = Array.isArray(prefs.dismissedInboxIds) ? prefs.dismissedInboxIds : [];
        state.readNotificationIds = Array.isArray(prefs.readNotificationIds) ? prefs.readNotificationIds : [];
      }

      const rawDrafts = storage.getItem(`${prefix}_drafts`);
      if (rawDrafts) {
        const parsed = JSON.parse(rawDrafts);
        state.drafts = Array.isArray(parsed) ? parsed : [];
      }

      const rawQueue = storage.getItem(`${prefix}_queue`);
      if (rawQueue) {
        const parsed = JSON.parse(rawQueue);
        state.syncQueue = Array.isArray(parsed) ? parsed : [];
      }
    } catch (_) {
      state.importantIds = [];
      state.dismissedInboxIds = [];
      state.readNotificationIds = [];
      state.drafts = [];
      state.syncQueue = [];
    }
  }

  function saveWorkspacePrefs(orgId) {
    const storage = getLocalStorageSafe();
    if (!isValidUuid(orgId) || !storage) return;

    try {
      const prefix = orgStoragePrefix(orgId);

      storage.setItem(`${prefix}_prefs`, JSON.stringify({
        importantIds: state.importantIds,
        dismissedInboxIds: state.dismissedInboxIds,
        readNotificationIds: state.readNotificationIds
      }));

      storage.setItem(`${prefix}_drafts`, JSON.stringify(state.drafts));
      storage.setItem(`${prefix}_queue`, JSON.stringify(state.syncQueue));
    } catch (error) {
      console.warn('[U-MEAL] Préférences locales non sauvegardées :', error);
    }
  }

  function saveLocalCache(orgId) {
    const storage = getSessionStorageSafe();
    const userId = state.data.user?.id;

    if (!isValidUuid(orgId) || !userId || !storage) return;

    try {
      const payload = {
        savedAt: new Date().toISOString(),
        organizationId: orgId,
        userId,
        data: {}
      };

      DATA_ARRAY_KEYS.forEach((key) => {
        payload.data[key] = state.data[key];
      });

      storage.setItem(cacheKey(orgId), JSON.stringify(payload));
    } catch (_) {}
  }

  function loadLocalCache(orgId) {
    const storage = getSessionStorageSafe();
    const userId = state.data.user?.id;

    if (!isValidUuid(orgId) || !userId || !storage) return false;

    try {
      const raw = storage.getItem(cacheKey(orgId));
      if (!raw) return false;

      const parsed = JSON.parse(raw);

      if (
        !parsed ||
        !parsed.data ||
        parsed.organizationId !== orgId ||
        parsed.userId !== userId
      ) return false;

      DATA_ARRAY_KEYS.forEach((key) => {
        state.data[key] = Array.isArray(parsed.data[key])
          ? parsed.data[key]
          : [];
      });

      state.data.orgId = orgId;
      state.cacheMeta.fromCache = true;
      state.cacheMeta.syncedAt = parsed.savedAt || null;

      if (
        !state.selectedMissionId ||
        !state.data.missions.some((mission) => mission.id === state.selectedMissionId)
      ) {
        state.selectedMissionId = state.data.missions[0]?.id || null;
      }

      return true;
    } catch (_) {
      return false;
    }
  }

  function clearOrganizationData() {
    DATA_ARRAY_KEYS.forEach((key) => {
      state.data[key] = [];
    });

    state.data.orgId = null;
    state.data.organization = null;
    state.selectedMissionId = null;
    state.selectedItemDetail = null;
    state.cacheMeta.fromCache = false;
    state.cacheMeta.syncedAt = null;
    state.scopeAllMissions = false;
  }

  function notify(message, type) {
    state.notice = {
      message,
      type: type || 'info'
    };

    const um = getUM();

    if (um && typeof um.toast === 'function') {
      try { um.toast(message, type || 'info'); } catch (_) {}
    }

    rerender();
  }

  async function confirmDialog(message) {
    const um = getUM();

    if (um && typeof um.confirm === 'function') {
      try {
        return Boolean(await um.confirm(message));
      } catch (_) {}
    }

    return window.confirm(message);
  }

  function getMission(id) {
    return state.data.missions.find((mission) => mission.id === id) || null;
  }

  function getSelectedMission() {
    return getMission(state.selectedMissionId);
  }

  function isOrganizationAdmin() {
    const user = resolveUser();
    if (!user) return false;

    if (user.global_role === 'super_admin') return true;

    const member = state.data.orgMembers.find(
      (item) => (item.user_id || item.id) === user.id
    );

    return Boolean(
      member &&
      (member.role === 'org_admin' || member.membership_role === 'org_admin') &&
      member.active !== false
    );
  }

  function getMemberLabel(userId) {
    const member = state.data.orgMembers.find(
      (item) => (item.user_id || item.id) === userId
    );

    return member?.full_name ||
      member?.name ||
      member?.email ||
      userId ||
      '—';
  }

  function getProjectLabel(projectId) {
    const project = state.data.projects.find((item) => item.id === projectId);
    return project?.name || project?.title || projectId || '—';
  }

  /* =========================================================================
     APPELS SUPABASE ET SUPER-API
     ========================================================================= */

  async function invokeSuperApi(payload, expectedOrgId) {
    const client = getSupabaseClient();
    const activeOrgId = resolveOrgId();
    const orgId = expectedOrgId || activeOrgId;

    if (!client?.functions || typeof client.functions.invoke !== 'function') {
      throw new Error('Client Supabase ou Edge Functions indisponible.');
    }

    if (!isValidUuid(orgId)) {
      throw new Error('Aucune organisation active valide.');
    }

    if (!isValidUuid(activeOrgId) || activeOrgId !== orgId) {
      throw new Error('Organisation modifiée : opération annulée pour protéger les données.');
    }

    if (!resolveUser()?.id) {
            throw new Error('Session utilisateur absente. Veuillez vous reconnecter.');
    }

    if (!isOnline()) {
      throw new Error('Hors connexion : aucune écriture Supabase n’a été effectuée.');
    }

    const body = Object.assign({}, payload, {
      organization_id: orgId
    });

    const result = await client.functions.invoke('super-api', { body });

    if (!result) {
      throw new Error('Aucune réponse reçue de super-api.');
    }

    if (result.error) {
      const detail =
        result.data?.message ||
        result.data?.error ||
        result.error.message ||
        'Erreur super-api.';

      throw new Error(detail);
    }

    const data = result.data;

    if (!data || data.success === false) {
      throw new Error(
        data?.message ||
        data?.error ||
        'Opération refusée par super-api.'
      );
    }

    return data;
  }

  function enqueueOfflineOperation(label, payload, allowOffline) {
    const orgId = resolveOrgId();

    if (!isValidUuid(orgId)) {
      notify('Aucune organisation active.', 'error');
      return false;
    }

    if (!resolveUser()?.id) {
      notify('Session utilisateur absente.', 'error');
      return false;
    }

    if (!allowOffline) {
      notify(
        'Opération sensible bloquée hors connexion : validation côté serveur requise.',
        'error'
      );
      return false;
    }

    const entry = {
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      organization_id: orgId,
      user_id: resolveUser().id,
      label,
      payload,
      status: 'pending',
      attempts: 0,
      lastError: null,
      createdAt: new Date().toISOString()
    };

    state.syncQueue.unshift(entry);
    saveWorkspacePrefs(orgId);

    notify(`En attente de synchronisation : ${label}`, 'info');
    return true;
  }

  async function flushSyncQueue() {
    if (
      state.syncingQueue ||
      !isOnline() ||
      !state.syncQueue.length
    ) return;

    const orgId = resolveOrgId();
    const userId = resolveUser()?.id;

    if (!isValidUuid(orgId) || !userId) return;

    state.syncingQueue = true;
    const startEpoch = orgEpoch;
    rerender();

    let processed = 0;
    let failed = 0;

    try {
      const pendingItems = [...state.syncQueue];

      for (const item of pendingItems) {
        if (startEpoch !== orgEpoch) break;
        if (resolveOrgId() !== orgId) break;
        if (resolveUser()?.id !== userId) break;

        if (
          item.organization_id &&
          item.organization_id !== orgId
        ) continue;

        if (item.user_id && item.user_id !== userId) continue;
        if (item.status === 'synced') continue;

        try {
          await invokeSuperApi(item.payload, orgId);

          if (startEpoch !== orgEpoch || resolveOrgId() !== orgId) break;

          state.syncQueue = state.syncQueue.filter(
            (queued) => queued.id !== item.id
          );

          processed++;
        } catch (error) {
          if (startEpoch !== orgEpoch) break;

          const current = state.syncQueue.find(
            (queued) => queued.id === item.id
          );

          if (current) {
            current.status = 'failed';
            current.attempts = Number(current.attempts || 0) + 1;
            current.lastError = error?.message || 'Erreur de synchronisation';
          }

          failed++;
        }
      }

      if (startEpoch === orgEpoch && resolveOrgId() === orgId) {
        saveWorkspacePrefs(orgId);
      }
    } finally {
      if (startEpoch === orgEpoch) {
        state.syncingQueue = false;
      }
    }

    if (startEpoch !== orgEpoch || resolveOrgId() !== orgId) return;

    if (processed > 0) {
      notify(
        `${processed} opération(s) synchronisée(s).${failed ? ` ${failed} échec(s).` : ''}`,
        failed ? 'warning' : 'success'
      );
      await loadAllData(true);
    } else {
      rerender();
    }
  }

  async function runBusy(key, fn, successMessage, offlineOpts) {
    if (state.busyKey) {
      notify('Une opération est déjà en cours.', 'info');
      return null;
    }

    if (!isOnline() && offlineOpts) {
      enqueueOfflineOperation(
        offlineOpts.label,
        offlineOpts.payload,
        offlineOpts.allowOffline
      );
      return null;
    }

    const startEpoch = orgEpoch;
    const startOrgId = resolveOrgId();

    if (!isValidUuid(startOrgId)) {
      notify('Aucune organisation active valide.', 'error');
      return null;
    }

    state.busyKey = key;
    state.error = null;
    rerender();

    try {
      const result = await fn();

      if (
        startEpoch !== orgEpoch ||
        resolveOrgId() !== startOrgId
      ) return null;

      if (successMessage) {
        notify(successMessage, 'success');
      }

      await loadAllData(true);
      return result;
    } catch (error) {
      if (
        startEpoch !== orgEpoch ||
        resolveOrgId() !== startOrgId
      ) return null;

      const message = error?.message || 'Erreur inattendue.';
      state.error = message;
      notify(message, 'error');
      return null;
    } finally {
      if (
        startEpoch === orgEpoch &&
        resolveOrgId() === startOrgId
      ) {
        state.busyKey = null;
        rerender();
      }
    }
  }

  async function safeSelect(client, table, orgId, orderColumn) {
    try {
      let query = client.from(table).select('*');

      if (
        orgId &&
        table !== 'profiles' &&
        table !== 'v_data_workflow_my_inbox' &&
        table !== 'data_workflow_responsibility_roles'
      ) {
        query = query.eq('organization_id', orgId);
      }

      if (orderColumn) {
        query = query.order(orderColumn, { ascending: false });
      }

      const { data, error } = await query.limit(200);

      if (error) {
        console.error(`[U-MEAL PRO] Échec lecture ${table}`, {
          message: error.message,
          code: error.code || null,
          details: error.details || null,
          hint: error.hint || null,
          organization_id: orgId || null
        });
        return [];
      }

      const rows = Array.isArray(data) ? data : [];

      if (table === 'mission_assignments' || table === 'organization_members') {
        console.info(`[U-MEAL PRO] Lecture ${table}`, {
          organization_id: orgId || null,
          nombre: rows.length
        });
      }

      return rows;
    } catch (error) {
      console.error(`[U-MEAL PRO] Exception lecture ${table}`, {
        message: error?.message || String(error),
        organization_id: orgId || null
      });
      return [];
    }
  }

  async function loadAllData(silent) {
    const client = getSupabaseClient();
    const organization = resolveOrganization();
    const orgId = organization ? organization.id : resolveOrgId();
    const user = resolveUser();

    state.data.user = user;

    if (!isValidUuid(orgId) || !user?.id) {
      clearOrganizationData();
      state.loading = false;
      rerender();
      return;
    }

    if (state.data.orgId && state.data.orgId !== orgId) {
      clearOrganizationData();
    }

    state.data.orgId = orgId;
    state.data.organization = organization || null;

    loadWorkspacePrefs(orgId);

    if (!silent) state.loading = true;
        state.error = null;
    rerender();

    const renderToken = ++currentRenderToken;
    const startEpoch = orgEpoch;
    const startUserId = user.id;

    try {
      if (!isOnline() || !client) {
        if (!loadLocalCache(orgId)) {
          throw new Error('Hors connexion et aucun cache local disponible.');
        }
        return;
      }

      const [
        projects,
        missions,
        assignments,
        activities,
        reports,
        actionItems,
        documents,
        history,
        inbox,
        workflowTasks,
        workflowTemplates,
        workflowSteps,
        workflowAssignments,
        workflowAssignmentHistory,
        workflowResponsibilityRoles,
        workflowHistory,
        notifications,
        orgMembers,
        koboSubmissions,
        publications,
        indicators
      ] = await Promise.all([
        safeSelect(client, 'projects', orgId, 'created_at'),
        safeSelect(client, 'missions', orgId, 'created_at'),
        safeSelect(client, 'mission_assignments', orgId, null),
        safeSelect(client, 'mission_activities', orgId, null),
        safeSelect(client, 'mission_reports', orgId, null),
        safeSelect(client, 'mission_action_items', orgId, null),
        safeSelect(client, 'mission_documents', orgId, null),
        safeSelect(client, 'mission_history', orgId, null),
        safeSelect(client, 'v_data_workflow_my_inbox', orgId, null),
        safeSelect(client, 'data_workflow_tasks', orgId, 'created_at'),
        safeSelect(client, 'data_workflow_templates', orgId, null),
        safeSelect(client, 'data_workflow_steps', orgId, null),
        safeSelect(client, 'data_workflow_assignments', orgId, null),
        safeSelect(client, 'data_workflow_assignment_history', orgId, null),
        safeSelect(client, 'data_workflow_responsibility_roles', orgId, null),
        safeSelect(client, 'data_workflow_history', orgId, 'created_at'),
        safeSelect(client, 'mission_notifications', orgId, 'created_at'),
        safeSelect(client, 'organization_members', orgId, null),
        safeSelect(client, 'kobo_submissions', orgId, null),
        safeSelect(client, 'publications', orgId, null),
        safeSelect(client, 'indicators', orgId, null)
      ]);

      if (
        renderToken !== currentRenderToken ||
        startEpoch !== orgEpoch ||
        resolveOrgId() !== orgId ||
        resolveUser()?.id !== startUserId
      ) return;

      state.data.projects = projects;
      state.data.missions = missions.filter((mission) => !mission.deleted_at);
      state.data.archivedMissions = missions.filter((mission) => Boolean(mission.deleted_at));
      state.data.assignments = assignments;
      state.data.activities = activities;
      state.data.reports = reports;
      state.data.actionItems = actionItems;
      state.data.documents = documents;
      state.data.history = history;
      state.data.inbox = inbox;
      state.data.workflowTasks = workflowTasks;
      state.data.workflowTemplates = workflowTemplates;
      state.data.workflowSteps = workflowSteps;
      state.data.workflowAssignments = workflowAssignments;
      state.data.workflowAssignmentHistory = workflowAssignmentHistory;
      state.data.workflowResponsibilityRoles = workflowResponsibilityRoles;
      state.data.workflowHistory = workflowHistory;
      state.data.notifications = notifications;
      state.data.orgMembers = orgMembers;
      state.data.koboSubmissions = koboSubmissions;
      state.data.publications = publications;
      state.data.indicators = indicators;

      if (
        state.selectedMissionId &&
        !state.data.missions.some((mission) => mission.id === state.selectedMissionId)
      ) {
        state.selectedMissionId = null;
      }

      if (!state.selectedMissionId && state.data.missions.length) {
        state.selectedMissionId = state.data.missions[0].id;
      }

      state.cacheMeta.fromCache = false;
      state.cacheMeta.syncedAt = new Date().toISOString();

      saveLocalCache(orgId);

      if (
        state.syncQueue.length > 0 &&
        !state.syncingQueue &&
        isOnline()
      ) {
        flushSyncQueue();
      }
    } catch (error) {
      if (
        renderToken !== currentRenderToken ||
        startEpoch !== orgEpoch
      ) return;

      const hadCache = loadLocalCache(orgId);

      state.error =
        (error?.message || 'Erreur de chargement.') +
        (hadCache ? ' Affichage du cache local.' : '');
    } finally {
      if (
        renderToken === currentRenderToken &&
        startEpoch === orgEpoch
      ) {
        state.loading = false;
        rerender();
      }
    }
  }

  /* =========================================================================
     BOÎTE DE RÉCEPTION ET INDICATEURS
     ========================================================================= */

  function buildUnifiedInbox() {
    const uid = state.data.user?.id;
    if (!uid) return [];

    const items = [];

    state.data.inbox.forEach((row, index) => {
      const id = String(row.task_id || row.id || `inbox_${index}`);

      items.push({
        id,
        rawId: row.task_id || row.id || null,
        kind: 'workflow_task',
        title: row.task_title || row.title || 'Tâche workflow',
        typeLabel: 'Workflow',
        moduleOrigin: 'Workflow',
        projectId: row.project_id || null,
        sender: row.created_by_name || row.sender_name || '—',
        assignee: getMemberLabel(row.assigned_to || uid),
        receivedAt: row.created_at || null,
        dueDate: row.due_date || null,
        priority: row.priority || 'normal',
        status: row.status || 'pending',
        comment: row.comment || row.task_description || '',
        attachmentsCount: 0,
        canProcess: Boolean(row.task_id || row.id)
      });
    });

    state.data.reports
      .filter((report) =>
        report.status === 'submitted' &&
        report.author_id !== uid
      )
      .forEach((report) => {
        items.push({
          id: `report_${report.id}`,
          rawId: report.id,
          kind: 'mission_report',
          title: report.title || 'Rapport de mission',
          typeLabel: 'Rapport à examiner',
          moduleOrigin: 'Missions',
          projectId: null,
          sender: getMemberLabel(report.author_id),
          assignee: state.data.user?.name || '—',
          receivedAt: report.submitted_at || report.updated_at || report.created_at,
          dueDate: null,
          priority: 'normal',
          status: report.status,
          comment: report.executive_summary || '',
          attachmentsCount: 0,
          canProcess: false
        });
      });

    state.data.koboSubmissions
      .filter((submission) =>
        submission.status === 'pending_review' ||
        submission.needs_correction
      )
      .slice(0, 30)
      .forEach((submission) => {
        items.push({
          id: `kobo_${submission.id}`,
          rawId: submission.id,
          kind: 'kobo_submission',
          title: submission.submission_code || submission.id || 'Soumission Kobo',
          typeLabel: 'Données à contrôler',
          moduleOrigin: 'Collecte Kobo/ODK',
          projectId: submission.project_id || null,
          sender: submission.submitted_by || 'KoboToolbox',
          assignee: state.data.user?.name || '—',
          receivedAt: submission.created_at || null,
          dueDate: null,
          priority: 'normal',
          status: submission.status || 'pending_review',
          comment: submission.review_note || '',
          attachmentsCount: 0,
          canProcess: false
        });
      });

    state.data.publications
      .filter((publication) =>
        publication.status === 'pending_review' ||
        publication.status === 'draft'
      )
      .slice(0, 30)
      .forEach((publication) => {
        items.push({
          id: `pub_${publication.id}`,
          rawId: publication.id,
          kind: 'publication',
          title: publication.title || 'Publication',
          typeLabel: 'Publication à approuver',
          moduleOrigin: 'Publications',
          projectId: publication.project_id || null,
          sender: getMemberLabel(publication.created_by),
          assignee: state.data.user?.name || '—',
          receivedAt: publication.created_at || null,
          dueDate: null,
          priority: 'normal',
          status: publication.status,
          comment: '',
          attachmentsCount: 0,
          canProcess: false
        });
      });

    return items.filter(
      (item) => !state.dismissedInboxIds.includes(item.id)
    );
  }

  function computeMetrics() {
    const missions = state.data.missions;
    const activities = state.data.activities;
    const reports = state.data.reports;
    const actions = state.data.actionItems;
    const inbox = buildUnifiedInbox();
    const uid = state.data.user?.id;
    const now = Date.now();

    const myTasks = uid
      ? state.data.workflowTasks.filter((task) =>
          task.assigned_to === uid ||
          task.created_by === uid
        )
      : [];

    const unreadNotifs = uid
      ? state.data.notifications.filter((notification) =>
          (!notification.recipient_user_id || notification.recipient_user_id === uid) &&
          !notification.read_at &&
          !state.readNotificationIds.includes(notification.id)
        ).length
      : 0;

    return {
      inboxCount: inbox.length,
      toTreat: myTasks.filter((task) =>
        task.status === 'pending' || task.status === 'assigned'
      ).length,
      inProgress: myTasks.filter((task) =>
        task.status === 'in_progress'
      ).length,
      late: myTasks.filter((task) =>
        task.due_date &&
        !['completed', 'approved', 'cancelled'].includes(task.status) &&
        Date.parse(task.due_date) < now
      ).length,
      returned: myTasks.filter((task) =>
        task.status === 'returned'
      ).length,
      pendingApproval: myTasks.filter((task) =>
        task.status === 'submitted' || task.status === 'pending_approval'
      ).length,
      completed: myTasks.filter((task) =>
        task.status === 'completed' || task.status === 'approved'
               ).length,
      missionsOngoing: missions.filter((mission) =>
        mission.status === 'ongoing'
      ).length,
      docsToReview: reports.filter((report) =>
        report.status === 'submitted'
      ).length,
      unreadNotifs,
      totalMissions: missions.length,
      planned: missions.filter((mission) =>
        mission.status === 'planned'
      ).length,
      finishedMissions: missions.filter((mission) =>
        mission.status === 'completed'
      ).length,
      closedOrHold: missions.filter((mission) =>
        mission.status === 'cancelled' || mission.status === 'suspended'
      ).length,
      activitiesCount: activities.length,
      activitiesCompleted: activities.filter((activity) =>
        activity.status === 'completed'
      ).length,
      actionsOpen: actions.filter((action) =>
        action.status === 'pending' || action.status === 'in_progress'
      ).length,
      actionsLate: actions.filter((action) =>
        action.due_date &&
        !['completed', 'cancelled'].includes(action.status) &&
        Date.parse(action.due_date) < now
      ).length,
      indicatorsCount: state.data.indicators.length
    };
  }

  /* =========================================================================
     ACTIONS MÉTIER : MISSIONS
     ========================================================================= */

  async function handleMissionCreate(form) {
    const fd = new FormData(form);
    const title = clean(fd.get('title'));
    const projectId = clean(fd.get('project_id'));
    const startDate = clean(fd.get('start_date'));
    const endDate = clean(fd.get('end_date'));
    const targetOrgId = resolveOrgId();

    if (!isOrganizationAdmin()) {
      return notify('Action réservée aux administrateurs.', 'error');
    }

    if (!title) return notify('Le titre de la mission est obligatoire.', 'error');

    if (projectId && !isValidUuid(projectId)) {
      return notify('Identifiant de projet invalide.', 'error');
    }

    if (!isValidDate(startDate) || !isValidDate(endDate)) {
      return notify('Format de date invalide.', 'error');
    }

    if (startDate && endDate && startDate > endDate) {
      return notify('Date de début supérieure à la date de fin.', 'error');
    }

    const budgetValue = clean(fd.get('budget_amount'));

    if (
      budgetValue &&
      (!Number.isFinite(Number(budgetValue)) || Number(budgetValue) < 0)
    ) {
      return notify('Budget invalide.', 'error');
    }

    const status = clean(fd.get('status')) || 'planned';

    if (!isAllowed(status, MISSION_CREATE_STATUSES)) {
      return notify('Statut initial de mission invalide.', 'error');
    }

    const payload = {
      action: 'mission_create',
      mission_code: clean(fd.get('mission_code')) || null,
      title,
      mission_type: clean(fd.get('mission_type')) || 'field',
      project_id: projectId || null,
      objective: clean(fd.get('objective')) || null,
      destination: clean(fd.get('destination')) || null,
      country: clean(fd.get('country')) || null,
      region: clean(fd.get('region')) || null,
      prefecture: clean(fd.get('prefecture')) || null,
      sub_prefecture: clean(fd.get('sub_prefecture')) || null,
      locality: clean(fd.get('locality')) || null,
      start_date: startDate || null,
      end_date: endDate || null,
      budget_amount: budgetValue ? Number(budgetValue) : null,
      currency: clean(fd.get('currency')) || 'XAF',
      transport: clean(fd.get('transport')) || null,
      status
    };

    const result = await runBusy(
      'mission_create',
      () => invokeSuperApi(payload, targetOrgId),
      'Mission créée avec succès.',
      {
        label: `Création mission « ${title} »`,
        payload,
        allowOffline: true
      }
    );

    if (result && resolveOrgId() === targetOrgId) {
      const returnedId =
        result.id ||
        result.mission?.id ||
        result.data?.id ||
        result.data?.mission?.id;

      if (returnedId) state.selectedMissionId = returnedId;

      state.tab = 'missions';
      rerender();
    }
  }

  async function handleMissionArchive(missionId) {
    if (!isOrganizationAdmin()) {
      return notify('Seuls les administrateurs peuvent archiver une mission.', 'error');
    }

    const mission = getMission(missionId);

    if (!mission || !isValidUuid(missionId)) {
      return notify('Mission introuvable.', 'error');
    }

    if (!await confirmDialog(`Archiver la mission « ${mission.title || missionId} » ?`)) {
      return;
    }

    const payload = {
      action: 'mission_delete',
      mission_id: missionId
    };

    const result = await runBusy(
      `mission_delete_${missionId}`,
      () => invokeSuperApi(payload, resolveOrgId()),
      'Mission archivée.',
      {
        label: `Archivage mission ${missionId}`,
        payload,
        allowOffline: false
      }
    );

    if (result && state.selectedMissionId === missionId) {
      state.selectedMissionId = null;
      rerender();
    }
  }

  async function handleMissionRestore(missionId) {
    if (!isOrganizationAdmin()) {
      return notify('Seuls les administrateurs peuvent restaurer une mission.', 'error');
    }

    if (!isValidUuid(missionId)) {
      return notify('Mission invalide.', 'error');
    }

    if (!await confirmDialog('Restaurer cette mission archivée ?')) return;

    const payload = {
      action: 'mission_restore',
      mission_id: missionId
    };

    const result = await runBusy(
      `mission_restore_${missionId}`,
      () => invokeSuperApi(payload, resolveOrgId()),
      'Mission restaurée.',
      {
        label: `Restauration mission ${missionId}`,
        payload,
        allowOffline: false
      }
    );

    if (result) {
      state.selectedMissionId = missionId;
      state.tab = 'missions';
      rerender();
    }
  }

  async function handleMissionStatus(missionId, status) {
    if (!isOrganizationAdmin()) {
      return notify('Action réservée aux administrateurs.', 'error');
    }

    if (!isValidUuid(missionId) || !isAllowed(status, MISSION_STATUSES)) {
      return notify('Mission ou statut invalide.', 'error');
    }

    const payload = {
      action: 'mission_update_status',
      mission_id: missionId,
      status
    };

    await runBusy(
      'mission_status',
      () => invokeSuperApi(payload, resolveOrgId()),
      'Statut mis à jour.',
      {
        label: `Statut mission ${status}`,
        payload,
        allowOffline: true
      }
    );
  }

  async function handleAssignMember(form) {
    if (!isOrganizationAdmin()) {
      return notify('Action réservée aux administrateurs.', 'error');
    }

    const fd = new FormData(form);
    const missionId = state.selectedMissionId;
    const userId = clean(fd.get('user_id'));
    const assignmentRole = clean(fd.get('assignment_role')) || 'member';

    if (!isValidUuid(missionId) || !isValidUuid(userId)) {
      return notify('Mission ou membre invalide.', 'error');
    }

    if (!isAllowed(assignmentRole, MISSION_ROLES)) {
      return notify('Rôle de mission invalide.', 'error');
    }

    const payload = {
      action: 'mission_assign',
      mission_id: missionId,
      user_id: userId,
      assignment_role: assignmentRole
    };

    await runBusy(
      'mission_assign',
      () => invokeSuperApi(payload, resolveOrgId()),
      'Membre affecté.',
      {
        label: 'Affectation membre',
        payload,
        allowOffline: false
      }
    );
  }

  async function handleUnassignMember(userId) {
    if (!isOrganizationAdmin()) {
      return notify('Action réservée aux administrateurs.', 'error');
    }

    const missionId = state.selectedMissionId;

    if (!isValidUuid(missionId) || !isValidUuid(userId)) {
      return notify('Mission ou membre invalide.', 'error');
    }

    if (!await confirmDialog('Retirer ce membre de la mission ?')) return;

    const payload = {
      action: 'mission_unassign',
      mission_id: missionId,
      user_id: userId
    };

    await runBusy(
      'mission_unassign',
      () => invokeSuperApi(payload, resolveOrgId()),
      'Affectation désactivée.',
      {
        label: 'Retrait membre',
        payload,
        allowOffline: false
      }
    );
  }

  async function handleDeleteAssignment(userId) {
    if (!isOrganizationAdmin()) {
      return notify('Action réservée aux administrateurs.', 'error');
    }

    const missionId = state.selectedMissionId;

    if (!isValidUuid(missionId) || !isValidUuid(userId)) {
      return notify('Mission ou membre invalide.', 'error');
          }

    if (!await confirmDialog('Supprimer définitivement cette affectation ?')) {
      return;
    }

    const payload = {
      action: 'mission_assignment_delete',
      mission_id: missionId,
      user_id: userId
    };

    await runBusy(
      'mission_assignment_delete',
      () => invokeSuperApi(payload, resolveOrgId()),
      'Affectation supprimée.',
      {
        label: 'Suppression affectation',
        payload,
        allowOffline: false
      }
    );
  }

  /* =========================================================================
     ACTIONS MÉTIER : ACTIVITÉS ET RAPPORTS
     ========================================================================= */

  async function handleActivityCreate(form) {
    if (!isOrganizationAdmin()) {
      return notify('Action réservée aux administrateurs.', 'error');
    }

    const fd = new FormData(form);
    const missionId = state.selectedMissionId;
    const title = clean(fd.get('title'));
    const assignedTo = clean(fd.get('assigned_to'));
    const dueDate = clean(fd.get('due_date'));
    const priority = clean(fd.get('priority')) || 'normal';

    if (!isValidUuid(missionId) || !title) {
      return notify('Mission et titre requis.', 'error');
    }

    if (assignedTo && !isValidUuid(assignedTo)) {
      return notify('Utilisateur invalide.', 'error');
    }

    if (!isValidDate(dueDate)) {
      return notify('Date d’échéance invalide.', 'error');
    }

    if (!isAllowed(priority, ACTIVITY_PRIORITIES)) {
      return notify('Priorité invalide.', 'error');
    }

    const payload = {
      action: 'mission_activity_create',
      mission_id: missionId,
      title,
      description: clean(fd.get('description')) || null,
      zone: clean(fd.get('zone')) || null,
      assigned_to: assignedTo || null,
      start_date: clean(fd.get('start_date')) || null,
      due_date: dueDate || null,
      priority
    };

    await runBusy(
      'mission_activity_create',
      () => invokeSuperApi(payload, resolveOrgId()),
      'Activité créée.',
      {
        label: `Activité « ${title} »`,
        payload,
        allowOffline: true
      }
    );
  }

  async function handleActivityUpdate(form) {
    const fd = new FormData(form);
    const activityId = clean(fd.get('activity_id'));
    const status = clean(fd.get('status')) || 'in_progress';
    const rate = Number(fd.get('completion_rate') || 0);

    if (!isValidUuid(activityId)) {
      return notify('Activité invalide.', 'error');
    }

    if (!isAllowed(status, ACTIVITY_STATUSES)) {
      return notify('Statut d’activité invalide.', 'error');
    }

    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      return notify('Taux entre 0 et 100 requis.', 'error');
    }

    const payload = {
      action: 'mission_activity_update',
      activity_id: activityId,
      status,
      completion_rate: rate,
      difficulties: clean(fd.get('difficulties')) || null,
      recommendations: clean(fd.get('recommendations')) || null
    };

    await runBusy(
      'mission_activity_update',
      () => invokeSuperApi(payload, resolveOrgId()),
      'Activité mise à jour.',
      {
        label: 'Mise à jour activité',
        payload,
        allowOffline: true
      }
    );
  }

  async function handleReportSave(form) {
    const fd = new FormData(form);
    const missionId = state.selectedMissionId;
    const title = clean(fd.get('title'));
    const status = clean(fd.get('status')) || 'draft';

    if (!isValidUuid(missionId) || !title) {
      return notify('Mission et titre requis.', 'error');
    }

    if (!['draft', 'submitted'].includes(status)) {
      return notify('Statut de rapport invalide.', 'error');
    }

    const orgId = resolveOrgId();

    if (!isValidUuid(orgId)) {
      return notify('Organisation active invalide.', 'error');
    }

    const payload = {
      action: 'mission_report_save',
      mission_id: missionId,
      title,
      executive_summary: clean(fd.get('executive_summary')) || null,
      activities_completed: clean(fd.get('activities_completed')) || null,
      results_obtained: clean(fd.get('results_obtained')) || null,
      difficulties: clean(fd.get('difficulties')) || null,
      recommendations: clean(fd.get('recommendations')) || null,
      conclusion: clean(fd.get('conclusion')) || null,
      status
    };

    if (!isOnline() && status === 'draft') {
      state.drafts.unshift({
        id: `draft_${Date.now()}`,
        organization_id: orgId,
        mission_id: missionId,
        title,
        status: 'Modification locale',
        savedAt: new Date().toISOString(),
        payload
      });

      saveWorkspacePrefs(orgId);
      notify('Brouillon enregistré localement.', 'info');
      return;
    }

    await runBusy(
      'mission_report_save',
      () => invokeSuperApi(payload, orgId),
      status === 'submitted' ? 'Rapport soumis.' : 'Brouillon enregistré.',
      {
        label: `Rapport « ${title} »`,
        payload,
        allowOffline: status === 'draft'
      }
    );
  }

  async function handleReportReview(reportId, decision) {
    if (
      !isOrganizationAdmin() ||
      !isValidUuid(reportId) ||
      !['approve', 'return', 'reject'].includes(decision)
    ) {
      return notify('Décision invalide ou non autorisée.', 'error');
    }

    let comment = '';

    if (decision === 'return' || decision === 'reject') {
      comment = clean(window.prompt(
        decision === 'return'
          ? 'Commentaire obligatoire pour retour :'
          : 'Justification obligatoire pour rejet :'
      ));

      if (!comment) {
        return notify('Commentaire obligatoire.', 'error');
      }
    } else {
      comment = clean(window.prompt('Observation de validation (facultatif) :'));
    }

    const payload = {
      action: 'mission_report_review',
      report_id: reportId,
      decision,
      comment: comment || null
    };

    await runBusy(
      'mission_report_review',
      () => invokeSuperApi(payload, resolveOrgId()),
      'Décision enregistrée.',
      {
        label: `Examen rapport ${decision}`,
        payload,
        allowOffline: false
      }
    );
  }

  /* =========================================================================
     ACTIONS MÉTIER : ACTIONS CORRECTIVES ET DOCUMENTS
     ========================================================================= */

  async function handleActionItemCreate(form) {
    const fd = new FormData(form);
    const missionId = state.selectedMissionId;
    const title = clean(fd.get('action_title'));
    const dueDate = clean(fd.get('due_date'));

    if (!isValidUuid(missionId) || !title) {
      return notify('Mission et titre requis.', 'error');
    }

    if (!isValidDate(dueDate)) {
      return notify('Date d’échéance invalide.', 'error');
    }

    const payload = {
      action: 'mission_add_action_item',
      mission_id: missionId,
      action_title: title,
      action_description: clean(fd.get('action_description')) || null,
      responsible_name: clean(fd.get('responsible_name')) || null,
      due_date: dueDate || null
    };

    await runBusy(
      'mission_add_action_item',
      () => invokeSuperApi(payload, resolveOrgId()),
      'Action corrective ajoutée.',
      {
        label: `Action « ${title} »`,
        payload,
        allowOffline: true
      }
    );
  }

  async function handleActionItemUpdate(actionItemId, status) {
    if (
      !isValidUuid(actionItemId) ||
      !isAllowed(status, ACTION_ITEM_STATUSES)
    ) {
      return notify('Action ou statut invalide.', 'error');
    }

    const payload = {
      action: 'mission_update_action_item',
      action_item_id: actionItemId,
      status
    };

    await runBusy(
      'mission_update_action_item',
      () => invokeSuperApi(payload, resolveOrgId()),
      'Action mise à jour.',
      {
        label: 'Mise à jour action',
        payload,
        allowOffline: true
      }
    );
  }

  async function handleDocumentUpload(form) {
    const client = getSupabaseClient();
    const orgId = resolveOrgId();
    const missionId = state.selectedMissionId;
    const fd = new FormData(form);
    const file = fd.get('file');
    const documentType = clean(fd.get('document_type')) || 'other';

    if (!isOrganizationAdmin() && !state.data.user?.id) {
      return notify('Session utilisateur invalide.', 'error');
    }
        if (!client?.storage) {
      return notify('Stockage indisponible.', 'error');
    }

    if (!isValidUuid(orgId) || !isValidUuid(missionId)) {
      return notify('Organisation ou mission invalide.', 'error');
    }

    if (!file || typeof file.size !== 'number' || file.size <= 0) {
      return notify('Sélectionnez un fichier.', 'error');
    }

    if (file.size > MAX_FILE_BYTES) {
      return notify('Limite de 100 Mo dépassée.', 'error');
    }

    if (!isAllowed(documentType, DOCUMENT_TYPES)) {
      return notify('Type de document invalide.', 'error');
    }

    const safeName = `${Date.now()}_${sanitizeFileName(file.name)}`;
    const filePath = `${orgId}/${missionId}/${safeName}`;

    if (!isSafeStoragePath(filePath)) {
      return notify('Chemin invalide.', 'error');
    }

    await runBusy(
      'document_upload',
      async () => {
        const { error: uploadError } = await client.storage
          .from(STORAGE_BUCKET)
          .upload(filePath, file, {
            upsert: false,
            contentType: file.type || 'application/octet-stream'
          });

        if (uploadError) {
          throw new Error(uploadError.message || 'Échec upload Storage.');
        }

        try {
          return await invokeSuperApi({
            action: 'mission_add_document',
            mission_id: missionId,
            document_type: documentType,
            file_name: safeName,
            file_path: filePath,
            file_size: file.size,
            mime_type: file.type || null,
            description: clean(fd.get('description')) || null
          }, orgId);
        } catch (error) {
          /* Nettoyage du fichier Storage si l'enregistrement métier échoue. */
          try {
            await client.storage
              .from(STORAGE_BUCKET)
              .remove([filePath]);
          } catch (cleanupError) {
            console.warn(
              '[U-MEAL] Nettoyage Storage impossible :',
              cleanupError
            );
          }

          throw error;
        }
      },
      'Document téléversé et enregistré.'
    );
  }

  async function handleSignedDownload(filePath) {
    const client = getSupabaseClient();
    const orgId = resolveOrgId();

    if (
      !client?.storage ||
      !isValidUuid(orgId) ||
      !isSafeStoragePath(filePath)
    ) {
      return notify('Document indisponible.', 'error');
    }

    if (!isOnline()) {
      return notify('Connexion requise pour générer une URL signée.', 'error');
    }

    const normalizedPath = clean(filePath);
    const knownDocument = state.data.documents.find(
      (document) => document.file_path === normalizedPath
    );

    if (
      !knownDocument ||
      !normalizedPath.startsWith(`${orgId}/`) ||
      !normalizedPath.startsWith(`${knownDocument.organization_id || orgId}/`)
    ) {
      return notify('Accès au document refusé.', 'error');
    }

    try {
      const { data, error } = await client.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(normalizedPath, 120);

      if (error || !data?.signedUrl) {
        throw new Error(error?.message || 'URL signée impossible.');
      }

      const link = document.createElement('a');
      link.href = data.signedUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.download = knownDocument.file_name || '';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      notify(error.message || 'Erreur téléchargement.', 'error');
    }
  }

  /* =========================================================================
     ACTIONS MÉTIER : WORKFLOW ET RESPONSABILITÉS
     ========================================================================= */

  async function handleWorkflowCreate(form) {
    const fd = new FormData(form);
    const templateId = clean(fd.get('template_id'));
    const taskTitle = clean(fd.get('task_title'));
    const projectId = clean(fd.get('project_id'));

    if (!isValidUuid(templateId) || !taskTitle) {
      return notify('Modèle de circuit et titre requis.', 'error');
    }

    if (projectId && !isValidUuid(projectId)) {
      return notify('Projet invalide.', 'error');
    }

    const payload = {
      action: 'create_workflow_task',
      template_id: templateId,
      task_title: taskTitle,
      project_id: projectId || null,
      work_item_type: clean(fd.get('work_item_type')) || 'submission',
      task_description: clean(fd.get('task_description')) || null,
      task_data: {}
    };

    await runBusy(
      'create_workflow_task',
      () => invokeSuperApi(payload, resolveOrgId()),
      'Tâche workflow créée.',
      {
        label: `Tâche workflow « ${taskTitle} »`,
        payload,
        allowOffline: false
      }
    );
  }

  async function handleWorkflowProcess(taskId, workflowAction, comment) {
    if (
      !isValidUuid(taskId) ||
      !isAllowed(workflowAction, WORKFLOW_ACTIONS)
    ) {
      return notify('Tâche ou action workflow invalide.', 'error');
    }

    const trimmed = clean(comment);

    if (
      (workflowAction === 'return' || workflowAction === 'reject') &&
      !trimmed
    ) {
      return notify(
        'Un commentaire est obligatoire pour retourner ou rejeter.',
        'error'
      );
    }

    const payload = {
      action: 'process_workflow_task',
      workflow_action: workflowAction,
      task_id: taskId,
      comment: trimmed || null
    };

    const allowOffline = workflowAction === 'start';

    await runBusy(
      `workflow_${taskId}`,
      () => invokeSuperApi(payload, resolveOrgId()),
      'Tâche workflow traitée.',
      {
        label: `Workflow ${workflowAction}`,
        payload,
        allowOffline
      }
    );
  }

  async function handleResponsibilityAssign(form) {
    if (!isOrganizationAdmin()) {
      return notify('Action réservée aux administrateurs.', 'error');
    }

    const fd = new FormData(form);
    const userId = clean(fd.get('user_id'));
    const code = clean(fd.get('responsibility_code'));
    const projectId = clean(fd.get('project_id'));
    const startDate = clean(fd.get('start_date')) ||
      new Date().toISOString().slice(0, 10);
    const endDate = clean(fd.get('end_date'));

    if (!isValidUuid(userId) || !code) {
      return notify('Utilisateur et responsabilité requis.', 'error');
    }

    if (!RESPONSIBILITIES_CATALOG.some((item) => item.code === code)) {
      return notify('Code de responsabilité invalide.', 'error');
    }

    if (projectId && !isValidUuid(projectId)) {
      return notify('Projet invalide.', 'error');
    }

    if (!isValidDate(startDate) || !isValidDate(endDate)) {
      return notify('Période de responsabilité invalide.', 'error');
    }

    if (endDate && startDate > endDate) {
      return notify('La date de fin précède la date de début.', 'error');
    }

    const payload = {
      action: 'manage_workflow_responsibility',
      operation: 'assign',
      user_id: userId,
      responsibility_code: code,
      project_id: projectId || null,
      start_date: startDate,
      end_date: endDate || null,
      description: clean(fd.get('description')) || null
    };

    await runBusy(
      'resp_assign',
      () => invokeSuperApi(payload, resolveOrgId()),
      'Responsabilité affectée.',
      {
        label: 'Affectation responsabilité',
        payload,
        allowOffline: false
      }
    );
  }

  async function handleResponsibilitySetActive(assignmentId, active) {
    if (!isOrganizationAdmin() || !isValidUuid(assignmentId)) {
      return notify('Action non autorisée.', 'error');
    }

    const payload = {
      action: 'manage_workflow_responsibility',
      operation: 'set_active',
      assignment_id: assignmentId,
      active: Boolean(active)
    };

    await runBusy(
      `resp_toggle_${assignmentId}`,
      () => invokeSuperApi(payload, resolveOrgId()),
      active ? 'Responsabilité réactivée.' : 'Responsabilité désactivée.'
    );
  }

  /* =========================================================================
     EXPORT CSV
     ========================================================================= */

  function exportInboxCsv() {
    const items = buildUnifiedInbox();

    const header = [
      'id', 'titre', 'type', 'module', 'expediteur',
      'responsable', 'echeance', 'priorite', 'statut'
    ];

    const lines = [header.join(';')];

    items.forEach((item) => {
      lines.push([
        item.id,
        item.title,
        item.typeLabel,
        item.moduleOrigin,
                item.sender,
        item.assignee,
        item.dueDate || '',
        item.priority,
        item.status
      ].map((value) =>
        `"${String(value ?? '').replace(/"/g, '""')}"`
      ).join(';'));
    });

    const blob = new Blob(
      ['\uFEFF', lines.join('\r\n')],
      { type: 'text/csv;charset=utf-8' }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `umeal_inbox_${new Date().toISOString().slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  /* =========================================================================
     STYLES
     ========================================================================= */

  function renderStyles() {
    return `
      <style>
        .um-ws{--g:#356B35;--b:#79502F;--r:#713C45;font-family:inherit;color:#1f2937}
        .um-ws-hdr{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;align-items:center;margin-bottom:14px}
        .um-ws-badges{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
        .um-ws-pill{font-size:12px;padding:4px 9px;border-radius:999px;background:#f3f4f6;border:1px solid #d1d5db}
        .um-ws-pill.ok{background:#f0fdf4;color:#166534;border-color:#bbf7d0}
        .um-ws-pill.warn{background:#fffbeb;color:#92400e;border-color:#fde68a}
        .um-ws-pill.err{background:#fef2f2;color:#991b1b;border-color:#fecaca}
        .um-ws-tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px;border-bottom:1px solid #e5e7eb;padding-bottom:8px}
        .um-ws-tab{border:1px solid #d1d5db;background:#fff;padding:7px 11px;border-radius:6px;cursor:pointer;font-size:12.5px}
        .um-ws-tab.is-active{background:var(--g);color:#fff;border-color:var(--g);font-weight:600}
        .um-ws-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin-bottom:14px}
        .um-ws-kpi{border:1px solid #e5e7eb;border-left:4px solid var(--g);border-radius:8px;padding:11px;background:#fff}
        .um-ws-kpi strong{display:block;font-size:21px;margin-top:4px}
        .um-ws-kpi.b{border-left-color:var(--b)}
        .um-ws-kpi.r{border-left-color:var(--r)}
        .um-ws-card{border:1px solid #e5e7eb;border-radius:8px;padding:14px;background:#fff;margin-bottom:14px;overflow-x:auto}
        .um-ws-card h3{margin-top:0;font-size:15.5px;color:var(--g)}
        .um-ws-table{width:100%;border-collapse:collapse;font-size:12.5px;min-width:600px}
        .um-ws-table th,.um-ws-table td{border-bottom:1px solid #e5e7eb;padding:8px;text-align:left;vertical-align:middle}
        .um-ws-table th{background:#f9fafb;font-weight:600}
        .um-ws-btn{background:var(--g);color:#fff;border:none;padding:6px 11px;border-radius:6px;cursor:pointer;font-size:12px;margin:2px}
        .um-ws-btn.sec{background:var(--b)}
        .um-ws-btn.warn{background:var(--r)}
        .um-ws-btn.ghost{background:#f3f4f6;color:#1f2937;border:1px solid #d1d5db}
        .um-ws-btn:disabled{opacity:.5;cursor:not-allowed}
        .um-ws-alert{padding:10px 12px;border-radius:6px;margin-bottom:12px;font-size:13px}
        .um-ws-alert.error{background:#fef2f2;color:#991b1b;border:1px solid #fecaca}
        .um-ws-alert.success{background:#f0fdf4;color:#166534;border:1px solid #bbf7d0}
        .um-ws-alert.info{background:#eff6ff;color:#1e40af;border:1px solid #bfdbfe}
        .um-ws-alert.warning{background:#fffbeb;color:#92400e;border:1px solid #fde68a}
        .um-ws-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:9px}
        .um-ws-card input,.um-ws-card select,.um-ws-card textarea{width:100%;padding:7px 9px;border:1px solid #d1d5db;border-radius:6px;box-sizing:border-box;font:inherit;font-size:12.5px;background:#fff}
        .um-ws-card textarea{margin-bottom:8px;resize:vertical}
        .um-ws-muted{color:#6b7280;font-size:12px}
        .um-ws-circuit{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
        .um-ws-step{padding:5px 10px;border-radius:6px;background:#f4f7f4;border:1px solid #d1d5db;font-size:11.5px;font-weight:600}
        .um-ws-chart{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}
        .um-ws-chart svg{display:block;width:100%;height:auto;max-height:230px}
        .um-ws-chart-legend{display:flex;flex-wrap:wrap;gap:12px;font-size:11px;color:#6b7280;margin-top:8px}
        .um-ws-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px}
        .um-ws-progress{height:9px;background:#e5e7eb;border-radius:20px;overflow:hidden;margin:6px 0 10px}
        .um-ws-progress span{display:block;height:100%;background:var(--g);border-radius:20px}
        @media(max-width:600px){.um-ws-card{padding:10px}.um-ws-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.um-ws-kpi strong{font-size:18px}}
      </style>
    `;
  }

  /* =========================================================================
     TABLEAU DE BORD PERSONNEL AVEC GRAPHIQUES
     ========================================================================= */

  function renderDashboard() {
    const metrics = computeMetrics();

    const taskValues = [
      { label: 'À traiter', value: metrics.toTreat, color: '#79502F' },
      { label: 'En cours', value: metrics.inProgress, color: '#356B35' },
      { label: 'En retard', value: metrics.late, color: '#713C45' },
      { label: 'Retournées', value: metrics.returned, color: '#9A6A38' },
      { label: 'À valider', value: metrics.pendingApproval, color: '#64748b' },
      { label: 'Terminées', value: metrics.completed, color: '#4B8B68' }
    ];

    const missionValues = [
      { label: 'Planifiées', value: metrics.planned, color: '#79502F' },
      { label: 'En cours', value: metrics.missionsOngoing, color: '#356B35' },
      { label: 'Terminées', value: metrics.finishedMissions, color: '#4B8B68' },
      { label: 'Suspendues / annulées', value: metrics.closedOrHold, color: '#713C45' }
    ];

    const taskMax = Math.max(1, ...taskValues.map((item) => item.value));
    const missionMax = Math.max(1, ...missionValues.map((item) => item.value));

    const taskChart = taskValues.map((item, index) => {
      const y = 12 + index * 31;
      const width = Math.max(0, (item.value / taskMax) * 190);

      return `
        <text x="0" y="${y + 11}" font-size="10" fill="#4b5563">${escapeHtml(item.label)}</text>
        <rect x="112" y="${y}" width="190" height="15" rx="4" fill="#edf0ed"/>
        <rect x="112" y="${y}" width="${width}" height="15" rx="4" fill="${item.color}"/>
        <text x="310" y="${y + 11}" font-size="10" fill="#1f2937">${item.value}</text>
      `;
    }).join('');

    const missionChart = missionValues.map((item, index) => {
      const y = 12 + index * 37;
      const width = Math.max(0, (item.value / missionMax) * 190);

      return `
        <text x="0" y="${y + 11}" font-size="10" fill="#4b5563">${escapeHtml(item.label)}</text>
        <rect x="112" y="${y}" width="190" height="15" rx="4" fill="#edf0ed"/>
        <rect x="112" y="${y}" width="${width}" height="15" rx="4" fill="${item.color}"/>
        <text x="310" y="${y + 11}" font-size="10" fill="#1f2937">${item.value}</text>
      `;
    }).join('');

    const activityRate = metrics.activitiesCount
      ? Math.round((metrics.activitiesCompleted / metrics.activitiesCount) * 100)
      : 0;

    return `
      <div class="um-ws-kpis">
        <div class="um-ws-kpi"><div>Tâches reçues</div><strong>${metrics.inboxCount}</strong></div>
        <div class="um-ws-kpi b"><div>À traiter</div><strong>${metrics.toTreat}</strong></div>
        <div class="um-ws-kpi"><div>En cours</div><strong>${metrics.inProgress}</strong></div>
        <div class="um-ws-kpi r"><div>En retard</div><strong>${metrics.late}</strong></div>
        <div class="um-ws-kpi b"><div>Retournées</div><strong>${metrics.returned}</strong></div>
        <div class="um-ws-kpi"><div>En attente validation</div><strong>${metrics.pendingApproval}</strong></div>
        <div class="um-ws-kpi"><div>Terminées</div><strong>${metrics.completed}</strong></div>
        <div class="um-ws-kpi b"><div>Missions en cours</div><strong>${metrics.missionsOngoing}</strong></div>
        <div class="um-ws-kpi"><div>Rapports à examiner</div><strong>${metrics.docsToReview}</strong></div>
        <div class="um-ws-kpi r"><div>Notifs non lues</div><strong>${metrics.unreadNotifs}</strong></div>
      </div>

      <div class="um-ws-card">
        <h3>Suivi graphique des activités et du workflow</h3>
        <div class="um-ws-chart">
          <div>
            <strong>État de mes tâches</strong>
            <svg viewBox="0 0 330 205" role="img" aria-label="Graphique des statuts de mes tâches">
              ${taskChart}
            </svg>
          </div>
          <div>
            <strong>État des missions</strong>
            <svg viewBox="0 0 330 165" role="img" aria-label="Graphique des statuts des missions">
              ${missionChart}
            </svg>
          </div>
        </div>
      </div>

      <div class="um-ws-card">
        <h3>Synthèse de l'activité</h3>
        <div class="um-ws-row">
          <div>
            <div class="um-ws-muted">Activités terminées</div>
            <strong>${metrics.activitiesCompleted} / ${metrics.activitiesCount}</strong>
            <div class="um-ws-progress">
              <span style="width:${activityRate}%"></span>
            </div>
            <div class="um-ws-muted">${activityRate}% d'activités terminées</div>
          </div>
          <div>
            <div class="um-ws-muted">Actions correctives ouvertes</div>
            <strong>${metrics.actionsOpen}</strong>
            <div class="um-ws-muted">En retard : ${metrics.actionsLate}</div>
          </div>
          <div>
            <div class="um-ws-muted">Indicateurs disponibles</div>
            <strong>${metrics.indicatorsCount}</strong>
            <div class="um-ws-muted">Données de suivi chargées</div>
          </div>
        </div>
      </div>

      <div class="um-ws-card">
        <h3>Raccourcis prioritaires</h3>
        <button type="button" class="um-ws-btn" data-tab="inbox">Boîte de réception</button>
        <button type="button" class="um-ws-btn sec" data-tab="tasks">Mes tâches</button>
        <button type="button" class="um-ws-btn" data-tab="missions">Mes missions</button>
        <button type="button" class="um-ws-btn sec" data-tab="documents">Mes documents</button>
        <button type="button" class="um-ws-btn ghost" data-tab="notifications">Notifications</button>
        <button type="button" class="um-ws-btn ghost" data-tab="history">Historique</button>
      </div>

      <div class="um-ws-card">
        <h3>File de synchronisation hors connexion (${state.syncQueue.length})</h3>
        ${state.syncQueue.length ? `
          <button type="button" class="um-ws-btn" data-flush-queue ${!isOnline() || state.syncingQueue ? 'disabled' : ''}>
            Réessayer la synchronisation
          </button>
          <table class="um-ws-table">
            <thead>
              <tr><th>Opération</th><th>Statut</th><th>Tentatives</th><th>Erreur</th></tr>
            </thead>
            <tbody>
              ${state.syncQueue.map((item) => `
                <tr>
                  <td>${escapeHtml(item.label)}</td>
                  <td>${escapeHtml(item.status === 'failed' ? 'Échec de synchronisation' : 'En attente')}</td>
                  <td>${escapeHtml(String(item.attempts || 0))}</td>
                  <td>${escapeHtml(item.lastError || '—')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : '<p class="um-ws-muted">Aucune opération en attente.</p>'}
      </div>
    `;
  }

  /* =========================================================================
     BOÎTE DE RÉCEPTION
     ========================================================================= */

  function renderInbox() {
    const query = state.search.toLowerCase().trim();

    const items = buildUnifiedInbox().filter((item) => {
      if (state.typeFilter !== 'all' && item.kind !== state.typeFilter) return false;
      if (state.priorityFilter !== 'all' && item.priority !== state.priorityFilter) return false;
      if (state.statusFilter !== 'all' && item.status !== state.statusFilter) return false;
      if (state.projectFilter !== 'all' && String(item.projectId || '') !== state.projectFilter) return false;

      if (
        state.senderFilter &&
        !String(item.sender || '').toLowerCase().includes(state.senderFilter.toLowerCase())
      ) return false;

      if (
        state.dateFilter &&
        String(item.receivedAt || '').slice(0, 10) !== state.dateFilter
      ) return false;

      if (
        query &&
        !`${item.title} ${item.typeLabel} ${item.moduleOrigin} ${item.id}`.toLowerCase().includes(query)
      ) return false;

      return true;
    });

    return `
      <div class="um-ws-card">
        <h3>Filtres et recherche</h3>
        <div class="um-ws-row">
          <input data-filter="search" value="${escapeHtml(state.search)}" placeholder="Titre, référence, mot-clé..." />
          <select data-filter="type">
            <option value="all">Tous types</option>
            <option value="workflow_task" ${state.typeFilter === 'workflow_task' ? 'selected' : ''}>Workflow</option>
            <option value="mission_report" ${state.typeFilter === 'mission_report' ? 'selected' : ''}>Rapport mission</option>
            <option value="kobo_submission" ${state.typeFilter === 'kobo_submission' ? 'selected' : ''}>Données Kobo/ODK</option>
            <option value="publication" ${state.typeFilter === 'publication' ? 'selected' : ''}>Publication</option>
          </select>
          <select data-filter="project">
            <option value="all">Tous projets</option>
            ${state.data.projects.map((project) => `
              <option value="${escapeHtml(project.id)}" ${state.projectFilter === project.id ? 'selected' : ''}>
                ${escapeHtml(project.name || project.title || project.id)}
              </option>
            `).join('')}
          </select>
          <input data-filter="sender" value="${escapeHtml(state.senderFilter)}" placeholder="Expéditeur..." />
          <input type="date" data-filter="date" value="${escapeHtml(state.dateFilter)}" />
        </div>
        <button type="button" class="um-ws-btn ghost" data-export-csv>Exporter CSV</button>
      </div>

      <div class="um-ws-card">
        <h3>Ma boîte de réception (${items.length})</h3>
        <table class="um-ws-table">
          <thead>
            <tr>
              <th>Titre</th><th>Type / Module</th><th>Projet</th>
              <th>Expéditeur</th><th>Réception</th><th>Statut</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${items.map((item) => {
              const star = state.importantIds.includes(item.id);

              return `
                <tr>
                                  <td>
                    ${star ? '★ ' : ''}
                    <strong>${escapeHtml(item.title)}</strong>
                    <div class="um-ws-muted">${escapeHtml(item.comment || '')}</div>
                  </td>
                  <td>
                    ${escapeHtml(item.typeLabel)}
                    <span class="um-ws-muted">(${escapeHtml(item.moduleOrigin)})</span>
                  </td>
                  <td>${escapeHtml(getProjectLabel(item.projectId))}</td>
                  <td>${escapeHtml(item.sender)}</td>
                  <td>${escapeHtml(formatDate(item.receivedAt))}</td>
                  <td>${escapeHtml(item.status)}</td>
                  <td>
                    <button type="button" class="um-ws-btn ghost" data-inspect-item="${escapeHtml(item.id)}">Consulter</button>
                    <button type="button" class="um-ws-btn ghost" data-toggle-star="${escapeHtml(item.id)}">
                      ${star ? 'Retirer ★' : 'Important'}
                    </button>
                    ${item.canProcess && item.rawId ? `
                      <button type="button" class="um-ws-btn" data-wf="${escapeHtml(item.rawId)}" data-wf-act="start">Démarrer</button>
                      <button type="button" class="um-ws-btn sec" data-wf="${escapeHtml(item.rawId)}" data-wf-act="submit">Transmettre</button>
                    ` : ''}
                    <button type="button" class="um-ws-btn warn" data-dismiss-inbox="${escapeHtml(item.id)}">Retirer</button>
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="7">Aucun élément dans la boîte de réception.</td></tr>'}
          </tbody>
        </table>
      </div>

      ${state.selectedItemDetail ? `
        <div class="um-ws-card">
          <h3>Détail de l’élément sélectionné</h3>
          <pre style="font-size:12px;white-space:pre-wrap;">${escapeHtml(JSON.stringify(state.selectedItemDetail, null, 2))}</pre>
        </div>
      ` : ''}
    `;
  }

  /* =========================================================================
     TÂCHES WORKFLOW
     ========================================================================= */

  function renderTasks() {
    const uid = state.data.user?.id;
    const canSeeAll = isOrganizationAdmin() && state.scopeAllMissions;

    const tasks = uid
      ? state.data.workflowTasks.filter((task) =>
          canSeeAll ||
          task.assigned_to === uid ||
          task.created_by === uid
        )
      : [];

    return `
      <div class="um-ws-card">
        <h3>Créer une tâche workflow</h3>
        <form data-form="workflow_create">
          <div class="um-ws-row">
            <select name="template_id" required>
              <option value="">Modèle de workflow...</option>
              ${state.data.workflowTemplates.map((template) => `
                <option value="${escapeHtml(template.id)}">
                  ${escapeHtml(template.name || template.code || template.id)}
                </option>
              `).join('')}
            </select>
            <input name="task_title" placeholder="Titre de la tâche *" required />
            <select name="project_id">
              <option value="">Projet (facultatif)</option>
              ${state.data.projects.map((project) => `
                <option value="${escapeHtml(project.id)}">
                  ${escapeHtml(project.name || project.title || project.id)}
                </option>
              `).join('')}
            </select>
          </div>
          <textarea name="task_description" rows="2" placeholder="Description / observations"></textarea>
          <button class="um-ws-btn" type="submit" ${state.busyKey ? 'disabled' : ''}>Créer la tâche</button>
        </form>
      </div>

      <div class="um-ws-card">
        <h3>Mes tâches (${tasks.length})</h3>
        <input data-wf-comment placeholder="Commentaire obligatoire pour retour ou rejet" style="margin-bottom:9px;" />
        ${isOrganizationAdmin() ? `
          <label class="um-ws-muted">
            <input type="checkbox" data-scope-all ${state.scopeAllMissions ? 'checked' : ''} />
            Inclure toutes les tâches de l'organisation
          </label>
        ` : ''}
        <table class="um-ws-table">
          <thead>
            <tr><th>Titre</th><th>Statut</th><th>Échéance</th><th>Actions</th></tr>
          </thead>
          <tbody>
            ${tasks.map((task) => `
              <tr>
                <td>${escapeHtml(task.task_title || task.title || task.id)}</td>
                <td>${escapeHtml(task.status || '')}</td>
                <td>${escapeHtml(formatDate(task.due_date))}</td>
                <td>
                  ${WORKFLOW_ACTIONS.map(([action, label]) => `
                    <button
                      type="button"
                      class="um-ws-btn ${action === 'reject' ? 'warn' : action === 'return' || action === 'submit' ? 'sec' : ''}"
                      data-wf="${escapeHtml(task.id)}"
                      data-wf-act="${action}"
                    >${label}</button>
                  `).join('')}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="4">Aucune tâche.</td></tr>'}
          </tbody>
        </table>
      </div>

      ${state.drafts.length ? `
        <div class="um-ws-card">
          <h3>Brouillons locaux (${state.drafts.length})</h3>
          <table class="um-ws-table">
            <thead><tr><th>Titre</th><th>État</th><th>Date</th></tr></thead>
            <tbody>
              ${state.drafts.map((draft) => `
                <tr>
                  <td>${escapeHtml(draft.title)}</td>
                  <td>${escapeHtml(draft.status)}</td>
                  <td>${escapeHtml(formatDate(draft.savedAt))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}
    `;
  }

  /* =========================================================================
     MISSIONS
     ========================================================================= */

  function renderMissions() {
    const canManage = isOrganizationAdmin();
    const mission = getSelectedMission();

    const assignments = state.data.assignments.filter(
      (assignment) => !mission || assignment.mission_id === mission.id
    );

    const activities = state.data.activities.filter(
      (activity) => (
        (state.scopeAllMissions && canManage) ||
        (!mission && !state.scopeAllMissions) ||
        activity.mission_id === mission?.id
      )
    );

    return `
      ${canManage ? `
        <div class="um-ws-card">
          <h3>Nouvelle mission</h3>
          <form data-form="mission_create">
            <div class="um-ws-row">
              <input name="mission_code" placeholder="Code mission" />
              <input name="title" placeholder="Titre *" required />
              <select name="project_id">
                <option value="">Projet (facultatif)</option>
                ${state.data.projects.map((project) => `
                  <option value="${escapeHtml(project.id)}">
                    ${escapeHtml(project.name || project.title || project.id)}
                  </option>
                `).join('')}
              </select>
              <select name="status">${optionList(MISSION_CREATE_STATUSES, 'planned')}</select>
            </div>
            <div class="um-ws-row">
              <input name="destination" placeholder="Destination" />
              <label><span class="um-ws-muted">Début</span><input type="date" name="start_date" /></label>
              <label><span class="um-ws-muted">Fin</span><input type="date" name="end_date" /></label>
              <input type="number" name="budget_amount" min="0" step="0.01" placeholder="Budget" />
              <select name="currency">
                <option value="XAF">XAF</option>
                <option value="EUR">EUR</option>
                <option value="USD">USD</option>
              </select>
            </div>
            <textarea name="objective" rows="2" placeholder="Objectif"></textarea>
            <button class="um-ws-btn" type="submit" ${state.busyKey ? 'disabled' : ''}>Créer la mission</button>
          </form>
        </div>
      ` : ''}

      <div class="um-ws-card">
        <h3>Missions actives (${state.data.missions.length})</h3>
        <table class="um-ws-table">
          <thead>
            <tr><th>Code</th><th>Titre</th><th>Statut</th><th>Période</th><th>Actions</th></tr>
          </thead>
          <tbody>
            ${state.data.missions.map((missionItem) => `
              <tr>
                <td>${escapeHtml(missionItem.mission_code || '—')}</td>
                <td>${escapeHtml(missionItem.title || '')}</td>
                <td>
                  ${canManage
                    ? `<select data-mission-status="${escapeHtml(missionItem.id)}">${optionList(MISSION_STATUSES, missionItem.status)}</select>`
                    : escapeHtml(missionItem.status || '')}
                </td>
                <td>
                  ${escapeHtml(formatDate(missionItem.start_date))}
                  →
                  ${escapeHtml(formatDate(missionItem.end_date))}
                </td>
                <td>
                  <button type="button" class="um-ws-btn sec" data-select-mission="${escapeHtml(missionItem.id)}">
                    ${state.selectedMissionId === missionItem.id ? 'Active' : 'Sélectionner'}
                  </button>
                  ${canManage ? `
                    <button type="button" class="um-ws-btn warn" data-archive-mission="${escapeHtml(missionItem.id)}">
                      Archiver
                    </button>
                  ` : ''}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="5">Aucune mission.</td></tr>'}
          </tbody>
        </table>
      </div>

      ${canManage ? `
        <div class="um-ws-card">
          <label class="um-ws-muted">
            <input type="checkbox" data-scope-all ${state.scopeAllMissions ? 'checked' : ''} />
            Afficher les activités de toutes les missions
          </label>
        </div>
      ` : ''}

      ${mission ? `
        <div class="um-ws-card">
          <h3>Équipe — ${escapeHtml(mission.title || '')}</h3>
          ${canManage ? `
            <form data-form="mission_assign" class="um-ws-row">
              <select name="user_id" required>
                <option value="">Membre...</option>
                ${state.data.orgMembers.map((member) => `
                  <option value="${escapeHtml(member.user_id || member.id)}">
                    ${escapeHtml(getMemberLabel(member.user_id || member.id))}
                  </option>
                `).join('')}
              </select>
              <select name="assignment_role">${optionList(MISSION_ROLES, 'member')}</select>
              <button class="um-ws-btn" type="submit">Affecter un membre</button>
            </form>
          ` : ''}
          <table class="um-ws-table">
            <thead><tr><th>Membre</th><th>Rôle</th><th>État</th><th>Actions</th></tr></thead>
            <tbody>
              ${assignments.map((assignment) => `
                <tr>
                  <td>${escapeHtml(getMemberLabel(assignment.user_id))}</td>
                  <td>${escapeHtml(assignment.assignment_role || '')}</td>
                  <td>${assignment.active !== false ? 'Actif' : 'Retiré'}</td>
                  <td>
                    ${canManage && assignment.active !== false ? `
                      <button type="button" class="um-ws-btn sec" data-unassign="${escapeHtml(assignment.user_id)}">
                        Retirer
                      </button>
                    ` : ''}
                    ${canManage ? `
                      <button type="button" class="um-ws-btn warn" data-delete-assignment="${escapeHtml(assignment.user_id)}">
                        Supprimer
                      </button>
                    ` : ''}
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="4">Aucune affectation.</td></tr>'}
            </tbody>
          </table>
        </div>

        <div class="um-ws-card">
          <h3>Activités & actions correctives</h3>
          ${canManage ? `
            <form data-form="activity_create">
              <div class="um-ws-row">
                <input name="title" placeholder="Titre activité *" required />
                <select name="assigned_to">
                  <option value="">Responsable...</option>
                  ${state.data.orgMembers.map((member) => `
                    <option value="${escapeHtml(member.user_id || member.id)}">
                      ${escapeHtml(getMemberLabel(member.user_id || member.id))}
                    </option>
                  `).join('')}
                </select>
                <select name="priority">${optionList(ACTIVITY_PRIORITIES, 'normal')}</select>
                <input type="date" name="due_date" />
              </div>
                            <button class="um-ws-btn" type="submit">Ajouter une activité</button>
            </form>
          ` : ''}
          <table class="um-ws-table">
            <thead><tr><th>Activité</th><th>Statut</th><th>Avancement</th><th>MAJ</th></tr></thead>
            <tbody>
              ${activities.map((activity) => `
                <tr>
                  <td>${escapeHtml(activity.title || '')}</td>
                  <td>${escapeHtml(activity.status || '')}</td>
                  <td>${escapeHtml(String(activity.completion_rate ?? 0))}%</td>
                  <td>
                    <button type="button" class="um-ws-btn sec" data-edit-activity="${escapeHtml(activity.id)}">
                      Modifier
                    </button>
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="4">Aucune activité.</td></tr>'}
            </tbody>
          </table>
        </div>

        <div class="um-ws-card">
          <h3>Actions correctives (${state.data.actionItems.filter((item) => item.mission_id === mission.id).length})</h3>
          ${canManage ? `
            <form data-form="action_item_create">
              <div class="um-ws-row">
                <input name="action_title" placeholder="Action corrective *" required />
                <input name="responsible_name" placeholder="Responsable" />
                <input type="date" name="due_date" />
              </div>
              <textarea name="action_description" rows="2" placeholder="Description"></textarea>
              <button class="um-ws-btn" type="submit">Ajouter l'action</button>
            </form>
          ` : ''}
          <table class="um-ws-table">
            <thead><tr><th>Action</th><th>Responsable</th><th>Échéance</th><th>Statut</th></tr></thead>
            <tbody>
              ${state.data.actionItems.filter((item) => item.mission_id === mission.id).map((item) => `
                <tr>
                  <td>${escapeHtml(item.action_title || item.title || '')}</td>
                  <td>${escapeHtml(item.responsible_name || '—')}</td>
                  <td>${escapeHtml(formatDate(item.due_date))}</td>
                  <td>
                    ${canManage ? `
                      <select data-action-status="${escapeHtml(item.id)}">
                        ${optionList(ACTION_ITEM_STATUSES, item.status || 'pending')}
                      </select>
                    ` : escapeHtml(item.status || '')}
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="4">Aucune action corrective.</td></tr>'}
            </tbody>
          </table>
        </div>
      ` : ''}
    `;
  }

  /* =========================================================================
     DOCUMENTS ET RAPPORTS
     ========================================================================= */

  function renderDocuments() {
    const missionId = state.selectedMissionId;

    const docs = state.data.documents.filter((documentItem) =>
      state.scopeAllMissions && isOrganizationAdmin()
        ? true
        : !missionId || documentItem.mission_id === missionId
    );

    const reports = state.data.reports.filter((report) =>
      state.scopeAllMissions && isOrganizationAdmin()
        ? true
        : !missionId || report.mission_id === missionId
    );

    const canReview = isOrganizationAdmin();
    const uid = state.data.user?.id;

    return `
      <div class="um-ws-card">
        <h3>Ajouter un document (bucket ${STORAGE_BUCKET})</h3>
        <form data-form="document_upload">
          <div class="um-ws-row">
            <select name="document_type">${optionList(DOCUMENT_TYPES, 'other')}</select>
            <input type="file" name="file" required />
          </div>
          <textarea name="description" rows="2" placeholder="Description"></textarea>
          <button class="um-ws-btn" type="submit" ${!missionId || state.busyKey ? 'disabled' : ''}>
            Téléverser
          </button>
        </form>
        <p class="um-ws-muted">Taille maximale : 100 Mo. Une mission doit être sélectionnée.</p>
      </div>

      <div class="um-ws-card">
        <h3>Documents (${docs.length})</h3>
        <table class="um-ws-table">
          <thead><tr><th>Fichier</th><th>Type</th><th>Taille</th><th>Action</th></tr></thead>
          <tbody>
            ${docs.map((documentItem) => `
              <tr>
                <td>${escapeHtml(documentItem.file_name || '')}</td>
                <td>${escapeHtml(documentItem.document_type || '')}</td>
                <td>${escapeHtml(formatBytes(documentItem.file_size))}</td>
                <td>
                  <button type="button" class="um-ws-btn sec" data-download="${escapeHtml(documentItem.file_path || '')}">
                    Télécharger
                  </button>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="4">Aucun document.</td></tr>'}
          </tbody>
        </table>
      </div>

      <div class="um-ws-card">
        <h3>Rapports de mission (${reports.length})</h3>
        <form data-form="report_save">
          <div class="um-ws-row">
            <input name="title" placeholder="Titre du rapport *" required />
            <select name="status">
              <option value="draft">Brouillon</option>
              <option value="submitted">Soumettre</option>
            </select>
          </div>
          <textarea name="executive_summary" rows="2" placeholder="Résumé exécutif"></textarea>
          <textarea name="activities_completed" rows="2" placeholder="Activités réalisées"></textarea>
          <textarea name="results_obtained" rows="2" placeholder="Résultats obtenus"></textarea>
          <textarea name="difficulties" rows="2" placeholder="Difficultés rencontrées"></textarea>
          <textarea name="recommendations" rows="2" placeholder="Recommandations"></textarea>
          <textarea name="conclusion" rows="2" placeholder="Conclusion"></textarea>
          <button class="um-ws-btn" type="submit" ${!missionId || state.busyKey ? 'disabled' : ''}>
            Enregistrer rapport
          </button>
        </form>

        <table class="um-ws-table">
          <thead><tr><th>Titre</th><th>Statut</th><th>Revue</th></tr></thead>
          <tbody>
            ${reports.map((report) => {
              const isSelf = uid && report.author_id === uid;

              return `
                <tr>
                  <td>${escapeHtml(report.title || '')}</td>
                  <td>${escapeHtml(report.status || '')}</td>
                  <td>
                    ${canReview && !isSelf && report.status === 'submitted' ? `
                      <button type="button" class="um-ws-btn" data-review-report="${escapeHtml(report.id)}" data-decision="approve">Valider</button>
                      <button type="button" class="um-ws-btn sec" data-review-report="${escapeHtml(report.id)}" data-decision="return">Retourner</button>
                      <button type="button" class="um-ws-btn warn" data-review-report="${escapeHtml(report.id)}" data-decision="reject">Rejeter</button>
                    ` : '<span class="um-ws-muted">—</span>'}
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="3">Aucun rapport.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  /* =========================================================================
     RESPONSABILITÉS
     ========================================================================= */

  function renderResponsibilities() {
    const canManage = isOrganizationAdmin();
    const query = state.catalogFilter.toLowerCase().trim();

    const catalog = RESPONSIBILITIES_CATALOG.filter((item) =>
      !query ||
      `${item.code} ${item.label} ${item.category}`.toLowerCase().includes(query)
    );

    return `
      ${canManage ? `
        <div class="um-ws-card">
          <h3>Attribuer une responsabilité workflow</h3>
          <form data-form="resp_assign">
            <div class="um-ws-row">
              <select name="user_id" required>
                <option value="">Utilisateur...</option>
                ${state.data.orgMembers.map((member) => `
                  <option value="${escapeHtml(member.user_id || member.id)}">
                    ${escapeHtml(getMemberLabel(member.user_id || member.id))}
                  </option>
                `).join('')}
              </select>
              <select name="responsibility_code" required>
                ${RESPONSIBILITIES_CATALOG.map((item) => `
                  <option value="${escapeHtml(item.code)}">${escapeHtml(item.label)}</option>
                `).join('')}
              </select>
              <select name="project_id">
                <option value="">Projet (facultatif)</option>
                ${state.data.projects.map((project) => `
                  <option value="${escapeHtml(project.id)}">
                    ${escapeHtml(project.name || project.title || project.id)}
                  </option>
                `).join('')}
              </select>
              <input type="date" name="start_date" />
              <input type="date" name="end_date" />
            </div>
            <textarea name="description" rows="2" placeholder="Description / observations"></textarea>
            <button class="um-ws-btn" type="submit">Attribuer</button>
          </form>
        </div>
      ` : ''}

      <div class="um-ws-card">
        <h3>Affectations de responsabilités (${state.data.workflowAssignments.length})</h3>
        <table class="um-ws-table">
          <thead>
            <tr><th>Utilisateur</th><th>Code</th><th>Période</th><th>État</th><th>Action</th></tr>
          </thead>
          <tbody>
            ${state.data.workflowAssignments.map((assignment) => `
              <tr>
                <td>${escapeHtml(getMemberLabel(assignment.user_id))}</td>
                <td>${escapeHtml(assignment.responsibility_code || '')}</td>
                <td>
                  ${escapeHtml(formatDate(assignment.start_date))}
                  →
                  ${escapeHtml(formatDate(assignment.end_date))}
                </td>
                <td>${assignment.active !== false ? 'Actif' : 'Inactif'}</td>
                <td>
                  ${canManage ? `
                    <button
                      type="button"
                      class="um-ws-btn ${assignment.active !== false ? 'warn' : ''}"
                      data-resp-toggle="${escapeHtml(assignment.id)}"
                      data-resp-active="${assignment.active !== false ? '0' : '1'}"
                    >${assignment.active !== false ? 'Désactiver' : 'Réactiver'}</button>
                  ` : '—'}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="5">Aucune affectation enregistrée.</td></tr>'}
          </tbody>
        </table>
      </div>

      <div class="um-ws-card">
        <h3>Catalogue des responsabilités</h3>
        <input
          data-catalog-search
          value="${escapeHtml(state.catalogFilter)}"
          placeholder="Filtrer..."
          style="margin-bottom:9px;"
        />
        <table class="um-ws-table">
          <thead><tr><th>Code</th><th>Rôle</th><th>Catégorie</th><th>Description</th></tr></thead>
          <tbody>
            ${catalog.map((item) => `
              <tr>
                <td>${escapeHtml(item.code)}</td>
                <td>${escapeHtml(item.label)}</td>
                <td>${escapeHtml(item.category)}</td>
                <td>${escapeHtml(item.desc)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  /* =========================================================================
     NOTIFICATIONS
     ========================================================================= */

  function renderNotifications() {
    const uid = state.data.user?.id;

    const rows = uid
      ? state.data.notifications.filter((notification) =>
          !notification.recipient_user_id ||
          notification.recipient_user_id === uid
        )
      : [];

    return `
      <div class="um-ws-card">
        <h3>Mes notifications (${rows.length})</h3>
        <button type="button" class="um-ws-btn ghost" data-mark-all-read>
          Tout marquer comme lu
        </button>
        <table class="um-ws-table">
          <thead>
            <tr><th>Titre</th><th>Message</th><th>Date</th><th>État</th><th>Action</th></tr>
          </thead>
          <tbody>
            ${rows.map((notification) => {
              const isRead =
                Boolean(notification.read_at) ||
                                state.readNotificationIds.includes(notification.id);

              return `
                <tr>
                  <td>${escapeHtml(notification.title || 'Notification')}</td>
                  <td>${escapeHtml(notification.message || '')}</td>
                  <td>${escapeHtml(formatDate(notification.created_at))}</td>
                  <td>${isRead ? 'Lu' : 'Non lu'}</td>
                  <td>
                    ${!isRead ? `
                      <button type="button" class="um-ws-btn ghost" data-mark-read="${escapeHtml(notification.id)}">
                        Marquer lu
                      </button>
                    ` : ''}
                    ${notification.mission_id ? `
                      <button type="button" class="um-ws-btn sec" data-open-mission="${escapeHtml(notification.mission_id)}">
                        Mission
                      </button>
                    ` : ''}
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="5">Aucune notification.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  /* =========================================================================
     HISTORIQUE
     ========================================================================= */

  function renderHistory() {
    const rows = [
      ...state.data.workflowHistory.map((item) => ({
        src: 'Workflow',
        act: item.action || item.event_type || '',
        comment: item.comment || '',
        date: item.created_at
      })),
      ...state.data.history.map((item) => ({
        src: 'Mission',
        act: item.action || '',
        comment: item.comment || '',
        date: item.created_at
      }))
    ].sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    );

    return `
      <div class="um-ws-card">
        <h3>Mon historique & traçabilité (lecture seule)</h3>
        <table class="um-ws-table">
          <thead>
            <tr><th>Source</th><th>Action</th><th>Commentaire</th><th>Date</th></tr>
          </thead>
          <tbody>
            ${rows.slice(0, 100).map((row) => `
              <tr>
                <td>${escapeHtml(row.src)}</td>
                <td>${escapeHtml(row.act)}</td>
                <td>${escapeHtml(row.comment)}</td>
                <td>${escapeHtml(formatDate(row.date))}</td>
              </tr>
            `).join('') || '<tr><td colspan="4">Aucun historique.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  /* =========================================================================
     CIRCUIT WORKFLOW
     ========================================================================= */

  function renderWorkflowCircuit() {
    return `
      <div class="um-ws-card">
        <h3>Circuit de référence UMEAL_UNIVERSAL_V1</h3>
        <div class="um-ws-circuit">
          ${UNIVERSAL_WORKFLOW_STEPS.map(([, label], index) => `
            <span class="um-ws-step">${index + 1}. ${escapeHtml(label)}</span>
          `).join('')}
        </div>
        <p class="um-ws-muted">
          Modèles chargés : ${state.data.workflowTemplates.length}
          — Étapes : ${state.data.workflowSteps.length}
          — Rôles : ${state.data.workflowResponsibilityRoles.length}
        </p>
      </div>

      <div class="um-ws-card">
        <h3>Historique des affectations workflow (${state.data.workflowAssignmentHistory.length})</h3>
        <table class="um-ws-table">
          <thead><tr><th>Action</th><th>Utilisateur</th><th>Rôle</th><th>Date</th></tr></thead>
          <tbody>
            ${state.data.workflowAssignmentHistory.slice(0, 50).map((item) => `
              <tr>
                <td>${escapeHtml(item.action || '')}</td>
                <td>${escapeHtml(getMemberLabel(item.user_id))}</td>
                <td>${escapeHtml(item.responsibility_code || '')}</td>
                <td>${escapeHtml(formatDate(item.created_at))}</td>
              </tr>
            `).join('') || '<tr><td colspan="4">Aucune entrée.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  /* =========================================================================
     CORBEILLE
     ========================================================================= */

  function renderTrash() {
    const canRestore = isOrganizationAdmin();

    return `
      <div class="um-ws-card">
        <h3>Éléments archivés — Missions (${state.data.archivedMissions.length})</h3>
        <table class="um-ws-table">
          <thead><tr><th>Code</th><th>Titre</th><th>Archivée le</th><th>Action</th></tr></thead>
          <tbody>
            ${state.data.archivedMissions.map((mission) => `
              <tr>
                <td>${escapeHtml(mission.mission_code || '—')}</td>
                <td>${escapeHtml(mission.title || '')}</td>
                <td>${escapeHtml(formatDate(mission.deleted_at))}</td>
                <td>
                  ${canRestore
                    ? `<button type="button" class="um-ws-btn" data-restore-mission="${escapeHtml(mission.id)}">Restaurer</button>`
                    : '<span class="um-ws-muted">Admin requis</span>'}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="4">Aucune mission archivée.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  /* =========================================================================
     RENDU PRINCIPAL
     ========================================================================= */

  function renderHtml() {
    const metrics = computeMetrics();

    const tabs = [
      ['dashboard', '1. Mon tableau de bord'],
      ['inbox', `2. Ma boîte de réception (${metrics.inboxCount})`],
      ['tasks', '3. Mes tâches'],
      ['missions', `4. Mes missions (${metrics.totalMissions})`],
      ['documents', '5. Mes documents'],
      ['responsibilities', '6. Mes responsabilités'],
      ['notifications', `7. Mes notifications (${metrics.unreadNotifs})`],
      ['history', '8. Mon historique'],
      ['workflow', '9. Circuit de validation'],
      ['trash', `10. Éléments archivés (${state.data.archivedMissions.length})`]
    ];

    let body = '';

    if (!state.data.orgId) {
      body = `
        <div class="um-ws-card">
          <h3>Aucune organisation active</h3>
          <p class="um-ws-muted">
            Sélectionnez une organisation puis cliquez sur Actualiser.
          </p>
        </div>
      `;
    } else {
      switch (state.tab) {
        case 'dashboard': body = renderDashboard(); break;
        case 'inbox': body = renderInbox(); break;
        case 'tasks': body = renderTasks(); break;
        case 'missions': body = renderMissions(); break;
        case 'documents': body = renderDocuments(); break;
        case 'responsibilities': body = renderResponsibilities(); break;
        case 'notifications': body = renderNotifications(); break;
        case 'history': body = renderHistory(); break;
        case 'workflow': body = renderWorkflowCircuit(); break;
        case 'trash': body = renderTrash(); break;
        default: body = renderDashboard();
      }
    }

    const syncPill = !isOnline()
      ? '<span class="um-ws-pill err">Hors connexion</span>'
      : state.syncQueue.length
        ? `<span class="um-ws-pill warn">En attente (${state.syncQueue.length})</span>`
        : '<span class="um-ws-pill ok">Synchronisé</span>';

    return `
      ${renderStyles()}
      <div class="um-ws">
        <div class="um-ws-hdr">
          <div>
            <h2 style="margin:0;">
              Espace personnel U-MEAL PRO
              <small>v${MODULE_VERSION}</small>
            </h2>
            <div class="um-ws-muted">
              ${escapeHtml(state.data.organization?.name || '—')}
              —
              ${escapeHtml(state.data.user?.name || '')}
            </div>
          </div>
          <div class="um-ws-badges">
            ${syncPill}
            <button
              type="button"
              class="um-ws-btn sec"
              data-refresh
              ${state.loading || state.busyKey ? 'disabled' : ''}
            >Actualiser</button>
          </div>
        </div>

        ${state.notice ? `
          <div class="um-ws-alert ${escapeHtml(state.notice.type)}">
            ${escapeHtml(state.notice.message)}
          </div>
        ` : ''}

        ${state.error ? `
          <div class="um-ws-alert error">${escapeHtml(state.error)}</div>
        ` : ''}

        <div class="um-ws-tabs">
          ${tabs.map(([id, label]) => `
            <button
              type="button"
              class="um-ws-tab ${state.tab === id ? 'is-active' : ''}"
              data-tab="${escapeHtml(id)}"
            >${escapeHtml(label)}</button>
          `).join('')}
        </div>

        ${state.loading
          ? '<div class="um-ws-card"><p>Chargement...</p></div>'
          : body}
      </div>
    `;
  }

  /* =========================================================================
     ÉVÉNEMENTS
     ========================================================================= */

  function bindEvents(container) {
    if (!container || container.dataset.umWsBound === '1') return;

    container.dataset.umWsBound = '1';

    container.addEventListener('click', (event) => {
      const target = event.target;
      if (!target?.closest) return;

      const tabButton = target.closest('[data-tab]');

      if (tabButton) {
        state.tab = tabButton.dataset.tab;
        rerender();
        return;
      }

      if (target.closest('[data-refresh]')) {
        loadAllData(false);
        return;
      }

      if (target.closest('[data-flush-queue]')) {
        flushSyncQueue();
        return;
      }

      if (target.closest('[data-export-csv]')) {
        exportInboxCsv();
        return;
      }

      const inspectButton = target.closest('[data-inspect-item]');

      if (inspectButton) {
        state.selectedItemDetail =
          buildUnifiedInbox().find(
            (item) => item.id === inspectButton.dataset.inspectItem
          ) || null;

        rerender();
        return;
      }

      const starButton = target.closest('[data-toggle-star]');

      if (starButton) {
                const id = starButton.dataset.toggleStar;

        state.importantIds = state.importantIds.includes(id)
          ? state.importantIds.filter((itemId) => itemId !== id)
          : [...state.importantIds, id];

        saveWorkspacePrefs(resolveOrgId());
        rerender();
        return;
      }

      const dismissButton = target.closest('[data-dismiss-inbox]');

      if (dismissButton) {
        const id = dismissButton.dataset.dismissInbox;

        if (!state.dismissedInboxIds.includes(id)) {
          state.dismissedInboxIds.push(id);
        }

        saveWorkspacePrefs(resolveOrgId());
        rerender();
        return;
      }

      const readButton = target.closest('[data-mark-read]');

      if (readButton) {
        const id = readButton.dataset.markRead;

        if (!state.readNotificationIds.includes(id)) {
          state.readNotificationIds.push(id);
        }

        saveWorkspacePrefs(resolveOrgId());
        rerender();
        return;
      }

      if (target.closest('[data-mark-all-read]')) {
        state.readNotificationIds = state.data.notifications
          .filter((item) =>
            !item.recipient_user_id ||
            item.recipient_user_id === state.data.user?.id
          )
          .map((item) => item.id);

        saveWorkspacePrefs(resolveOrgId());
        rerender();
        return;
      }

      const openMissionButton = target.closest('[data-open-mission]');

      if (openMissionButton) {
        const missionId = openMissionButton.dataset.openMission;

        if (!getMission(missionId)) {
          notify('Mission indisponible dans cette organisation.', 'error');
          return;
        }

        state.selectedMissionId = missionId;
        state.tab = 'missions';
        rerender();
        return;
      }

      const selectMissionButton = target.closest('[data-select-mission]');

      if (selectMissionButton) {
        const missionId = selectMissionButton.dataset.selectMission;

        if (!getMission(missionId)) {
          notify('Mission introuvable.', 'error');
          return;
        }

        state.selectedMissionId = missionId;
        state.scopeAllMissions = false;
        notify('Mission sélectionnée.', 'info');
        rerender();
        return;
      }

      const archiveButton = target.closest('[data-archive-mission]');

      if (archiveButton) {
        handleMissionArchive(archiveButton.dataset.archiveMission);
        return;
      }

      const restoreButton = target.closest('[data-restore-mission]');

      if (restoreButton) {
        handleMissionRestore(restoreButton.dataset.restoreMission);
        return;
      }

      const unassignButton = target.closest('[data-unassign]');

      if (unassignButton) {
        handleUnassignMember(unassignButton.dataset.unassign);
        return;
      }

      const deleteAssignmentButton = target.closest('[data-delete-assignment]');

      if (deleteAssignmentButton) {
        handleDeleteAssignment(deleteAssignmentButton.dataset.deleteAssignment);
        return;
      }

      const downloadButton = target.closest('[data-download]');

      if (downloadButton) {
        handleSignedDownload(downloadButton.dataset.download);
        return;
      }

      const reviewButton = target.closest('[data-review-report]');

      if (reviewButton) {
        handleReportReview(
          reviewButton.dataset.reviewReport,
          reviewButton.dataset.decision
        );
        return;
      }

      const responsibilityToggle = target.closest('[data-resp-toggle]');

      if (responsibilityToggle) {
        handleResponsibilitySetActive(
          responsibilityToggle.dataset.respToggle,
          responsibilityToggle.dataset.respActive === '1'
        );
        return;
      }

      const workflowButton = target.closest('[data-wf]');

      if (workflowButton) {
        const commentInput = container.querySelector('[data-wf-comment]');

        handleWorkflowProcess(
          workflowButton.dataset.wf,
          workflowButton.dataset.wfAct,
          commentInput ? commentInput.value : ''
        );
        return;
      }

      const editActivityButton = target.closest('[data-edit-activity]');

      if (editActivityButton) {
        const activity = state.data.activities.find(
          (item) => item.id === editActivityButton.dataset.editActivity
        );

        if (!activity) return;

        const rate = window.prompt(
          'Avancement (0-100) :',
          String(activity.completion_rate ?? 0)
        );

        if (rate === null) return;

        const status = window.prompt(
          'Statut (pending, assigned, in_progress, completed, cancelled, on_hold) :',
          activity.status || 'in_progress'
        );

        if (status === null) return;

        const form = document.createElement('form');

        form.innerHTML = `
          <input name="activity_id" value="${escapeHtml(activity.id)}">
          <input name="completion_rate" value="${escapeHtml(rate)}">
          <input name="status" value="${escapeHtml(status)}">
        `;

        handleActivityUpdate(form);
      }
    });

    container.addEventListener('input', (event) => {
      const target = event.target;
      if (!target?.matches) return;

      const position = target.selectionStart;

      if (target.matches('[data-filter="search"]')) {
        state.search = target.value;
      } else if (target.matches('[data-filter="sender"]')) {
        state.senderFilter = target.value;
      } else if (target.matches('[data-catalog-search]')) {
        state.catalogFilter = target.value;
      } else {
        return;
      }

      rerender();

      let selector = '[data-catalog-search]';

      if (target.matches('[data-filter="search"]')) {
        selector = '[data-filter="search"]';
      } else if (target.matches('[data-filter="sender"]')) {
        selector = '[data-filter="sender"]';
      }

      const replacement = container.querySelector(selector);

      if (replacement && typeof position === 'number') {
        replacement.focus();

        try {
          replacement.setSelectionRange(position, position);
        } catch (_) {}
      }
    });

    container.addEventListener('change', (event) => {
      const target = event.target;
      if (!target?.matches) return;

      if (target.matches('[data-scope-all]')) {
        state.scopeAllMissions = target.checked;
        rerender();
        return;
      }

      if (target.matches('[data-filter="type"]')) {
        state.typeFilter = target.value;
        rerender();
        return;
      }

      if (target.matches('[data-filter="project"]')) {
        state.projectFilter = target.value;
        rerender();
        return;
      }

      if (target.matches('[data-filter="date"]')) {
        state.dateFilter = target.value;
        rerender();
        return;
      }

      if (target.matches('[data-mission-status]')) {
        handleMissionStatus(
          target.dataset.missionStatus,
          target.value
        );
        return;
      }

      if (target.matches('[data-action-status]')) {
        handleActionItemUpdate(
          target.dataset.actionStatus,
          target.value
        );
      }
    });

    container.addEventListener('submit', (event) => {
      const form = event.target.closest('form[data-form]');
      if (!form) return;

      event.preventDefault();

      if (state.busyKey) {
        notify('Une opération est déjà en cours.', 'info');
        return;
      }

      switch (form.dataset.form) {
        case 'mission_create':
          handleMissionCreate(form);
          break;

        case 'mission_assign':
          handleAssignMember(form);
          break;

        case 'activity_create':
          handleActivityCreate(form);
          break;

        case 'report_save':
          handleReportSave(form);
          break;

        case 'document_upload':
          handleDocumentUpload(form);
          break;
                  case 'workflow_create':
          handleWorkflowCreate(form);
          break;

        case 'resp_assign':
          handleResponsibilityAssign(form);
          break;

        case 'action_item_create':
          handleActionItemCreate(form);
          break;

        default:
          notify('Formulaire non reconnu.', 'error');
      }
    });
  }

  /* =========================================================================
     ÉCOUTEURS GLOBAUX
     ========================================================================= */

  function bindGlobalListeners() {
    if (!organizationListenerBound) {
      organizationListenerBound = true;

      window.addEventListener('um:organizationChanged', () => {
        orgEpoch++;
        currentRenderToken++;

        clearOrganizationData();

        state.busyKey = null;
        state.error = null;
        state.notice = null;
        state.loading = true;

        const organization = resolveOrganization();
        const orgId = organization?.id || resolveOrgId();

        state.data.organization = organization || null;
        state.data.orgId = isValidUuid(orgId) ? orgId : null;
        state.data.user = resolveUser();

        if (state.data.orgId) {
          loadWorkspacePrefs(state.data.orgId);
        } else {
          loadWorkspacePrefs(null);
        }

        rerender();
        loadAllData(false);
      });
    }

    if (!onlineListenerBound) {
      onlineListenerBound = true;

      window.addEventListener('online', () => {
        flushSyncQueue();
        loadAllData(true);
      });
    }
  }

  /* =========================================================================
     RENDU ET INITIALISATION
     ========================================================================= */

  function rerender() {
    if (!rootContainer) return;
    rootContainer.innerHTML = renderHtml();
  }

  async function render(container) {
    if (!container) return;

    const organization = resolveOrganization();
    const orgId = resolveOrgId();
    const user = resolveUser();

    const nextOrgId = isValidUuid(orgId) ? orgId : null;
    const previousOrgId = state.data.orgId;

    if (
      previousOrgId &&
      nextOrgId &&
      previousOrgId !== nextOrgId
    ) {
      orgEpoch++;
      currentRenderToken++;
      clearOrganizationData();
    }

    if (
      state.data.user?.id &&
      user?.id &&
      state.data.user.id !== user.id
    ) {
      orgEpoch++;
      currentRenderToken++;
      clearOrganizationData();
    }

    rootContainer = container;

    bindEvents(rootContainer);
    bindGlobalListeners();

    state.data.user = user;
    state.data.organization = organization || null;
    state.data.orgId = nextOrgId;

    if (nextOrgId && user?.id) {
      loadWorkspacePrefs(nextOrgId);
    } else {
      loadWorkspacePrefs(null);
    }

    rootContainer.innerHTML = renderHtml();

    await loadAllData(false);
  }

  /* =========================================================================
     ENREGISTREMENT DU MODULE
     ========================================================================= */

  window.UM = window.UM || {};
  window.UM.pages = window.UM.pages || {};

  window.UM.pages.responsabilites = {
    title: 'Responsabilités et missions',
    version: MODULE_VERSION,
    render
  };

  window.UM.responsibilityCatalog = RESPONSIBILITIES_CATALOG.map(
    (item) => ({ ...item })
  );

})();
