
/* ============================================================================
 * U-MEAL PRO V1
 * MODULE RESPONSABILITES ET MISSIONS DE TERRAIN
 * Fichier : modules/responsabilites.js
 * VERSION : 1.9.4
 * Compatible : core.js v7.3.1 / super-api v1.9.3
 * Storage : umeal-media (bucket privé)
 *
 * CORRECTIONS v1.9.4 :
 * - Archivage logique des missions avec super-api mission_delete.
 * - Corbeille séparée des missions actives et restauration mission_restore.
 * - Historique des opérations sur les missions.
 * - Contrôle d'accès administrateur et isolation par organisation.
 *
 * CORRECTIONS v1.9.3 :
 * - Compatibilité directe avec UM.getSupabase() de core.js v7.3.1.
 * - Conservation de la compatibilité avec UM.getClient().
 * - Les erreurs de lecture Supabase sont désormais signalées clairement.
 * - Protection contre l'affichage de données d'une autre organisation.
 * - Retrait simple et suppression définitive des affectations distincts.
 * - Suppression définitive limitée à l'affectation de mission concernée.
 * - Conservation du cache local et des protections de concurrence.
 * ============================================================================ */

(function () {
  'use strict';

  const MODULE_VERSION = '1.9.4';
  const STORAGE_BUCKET = 'umeal-media';
  const MAX_FILE_BYTES = 100 * 1024 * 1024;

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

  const REPORT_STATUSES = [
    ['draft', 'Brouillon'],
    ['submitted', 'Soumis'],
    ['returned', 'Retourné'],
    ['rejected', 'Rejeté'],
    ['approved', 'Approuvé']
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
    'start', 'submit', 'approve', 'return', 'reject', 'cancel'
  ];

  const RESPONSIBILITIES_CATALOG = [
    {
      code: 'collector',
      label: 'Agent de collecte',
      category: 'Terrain',
      desc: 'Collecte des données primaires et respect des protocoles.'
    },
    {
      code: 'field_supervisor',
      label: 'Superviseur terrain',
      category: 'Opérationnel',
      desc: 'Encadrement des équipes, contrôle qualité et suivi quotidien.'
    },
    {
      code: 'data_controller',
      label: 'Contrôleur qualité',
      category: 'MEAL',
      desc: 'Vérification de complétude, cohérence et conformité DQA.'
    },
    {
      code: 'data_manager',
      label: 'Gestionnaire de données',
      category: 'MEAL',
      desc: 'Consolidation, nettoyage et sécurisation des bases.'
    },
    {
      code: 'meal_manager',
      label: 'Responsable MEAL',
      category: 'Gouvernance',
      desc: 'Pilotage du cadre de redevabilité, indicateurs et validations.'
    },
    {
      code: 'project_coordinator',
      label: 'Coordinateur projet',
      category: 'Projet',
      desc: 'Alignement opérationnel avec le plan projet et le calendrier.'
    },
    {
      code: 'project_manager',
      label: 'Chef de projet',
      category: 'Projet',
      desc: 'Pilotage budgétaire, arbitrages et livrables majeurs.'
    },
    {
      code: 'viewer',
      label: 'Observateur / Lecteur',
      category: 'Audit',
      desc: 'Consultation en lecture seule selon les droits accordés.'
    },
    {
      code: 'workflow_manager',
      label: 'Gestionnaire workflow',
      category: 'Système',
      desc: 'Administration des circuits et responsabilités de validation.'
    }
  ];

  const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  const DATA_ARRAY_KEYS = [
    'projects',
    'missions',
    'archivedMissions',
    'assignments',
    'activities',
    'reports',
    'actionItems',
    'documents',
    'history',
    'inbox',
    'workflowHistory',
    'orgMembers'
  ];

  const state = {
    tab: 'dashboard',
    loading: false,
    busyKey: null,
    error: null,
    notice: null,
    search: '',
    statusFilter: 'all',
    selectedMissionId: null,
    catalogFilter: '',
    cacheMeta: {
      fromCache: false,
      syncedAt: null
    },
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
      workflowHistory: [],
      orgMembers: []
    }
  };

  let rootContainer = null;
  let organizationListenerBound = false;
  let currentRenderToken = 0;
  let orgEpoch = 0;

  /* =========================================================================
     1. UTILITAIRES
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
    return typeof value === 'string' &&
      UUID_RE.test(value.trim());
  }

  function isSafeStoragePath(filePath) {
    const path = clean(filePath);

    if (!path || path.length > 512) return false;

    if (
      path.startsWith('/') ||
      path.includes('..') ||
      path.includes('\\') ||
      path.includes('//')
    ) {
      return false;
    }

    return true;
  }

  function sanitizeFileName(name) {
    return String(name || 'fichier')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/_+/g, '_')
      .slice(0, 140);
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);

    if (!Number.isFinite(n) || n <= 0) return '0 o';

    const units = ['o', 'Ko', 'Mo', 'Go'];

    const index = Math.min(
      units.length - 1,
      Math.floor(Math.log(n) / Math.log(1024))
    );

    return `${(n / Math.pow(1024, index)).toFixed(
      index === 0 ? 0 : 1
    )} ${units[index]}`;
  }

  function formatDate(value) {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return String(value);
    }

    return date.toLocaleDateString('fr-FR');
  }

  function optionList(items, selected) {
    return items.map(([value, label]) => `
      <option value="${escapeHtml(value)}"
        ${String(selected) === String(value) ? 'selected' : ''}>
        ${escapeHtml(label)}
      </option>
    `).join('');
  }

  function getUM() {
    return window.UM || null;
  }

  /*
   * Récupération du client Supabase.
   *
   * Priorité :
   * 1. UM.getClient() : compatibilité avec les anciens modules.
   * 2. UM.getSupabase() : API officielle de core.js v7.3.1.
   * 3. Autres anciennes propriétés, pour compatibilité descendante.
   *
   * Aucun nouveau client n'est créé ici.
   */

  function getSupabaseClient() {
    const um = getUM();

    if (!um) return null;

    if (typeof um.getClient === 'function') {
      try {
        const client = um.getClient();

        if (client) return client;
      } catch (error) {
        console.warn(
          '[responsabilites] UM.getClient() :',
          error
        );
      }
    }

    if (typeof um.getSupabase === 'function') {
      try {
        const client = um.getSupabase();

        if (client) return client;
      } catch (error) {
        console.warn(
          '[responsabilites] UM.getSupabase() :',
          error
        );
      }
    }

    if (typeof um.client === 'function') {
      try {
        const client = um.client();

        if (client) return client;
      } catch (error) {
        console.warn(
          '[responsabilites] UM.client() :',
          error
        );
      }
    }

    if (um.state && um.state.supabase) {
      return um.state.supabase;
    }

    if (
      um.supabase &&
      typeof um.supabase.from === 'function'
    ) {
      return um.supabase;
    }

    if (
      um.client &&
      typeof um.client.from === 'function'
    ) {
      return um.client;
    }

    return null;
  }

  function resolveOrganization() {
    const um = getUM();

    if (!um) return null;

    let organization = null;

    if (typeof um.organization === 'function') {
      try {
        organization = um.organization();
      } catch (error) {
        console.warn(
          '[responsabilites] UM.organization() :',
          error
        );
      }
    }

    if (
      !organization &&
      um.state &&
      um.state.organization
    ) {
      organization = um.state.organization;
    }

    if (
      !organization &&
      typeof um.getOrganizationContext === 'function'
    ) {
      try {
        const context = um.getOrganizationContext();

        if (context && context.organization) {
          organization = context.organization;
        }
      } catch (error) {
        console.warn(
          '[responsabilites] Contexte organisation :',
          error
        );
      }
    }

    if (!organization) return null;

    if (typeof organization === 'string') {
      return {
        id: organization,
        name: organization
      };
    }

    const id =
      organization.id ||
      organization.organization_id ||
      organization.org_id ||
      null;

    if (!id) return null;

    return Object.assign({}, organization, { id });
  }

  function resolveOrgId() {
    const organization = resolveOrganization();

    if (organization && organization.id) {
      return organization.id;
    }

    const um = getUM();

    if (um && typeof um.requireOrganization === 'function') {
      try {
        const id = um.requireOrganization();

        if (typeof id === 'string' && id) {
          return id;
        }
      } catch (_) {
        // L'absence d'organisation est gérée par le module.
      }
    }
        return null;
  }

  function resolveUser() {
    const um = getUM();

    if (!um) return null;

    let user = null;

    if (um.state && um.state.user) {
      user = um.state.user;
    }

    if (!user && typeof um.user === 'function') {
      try {
        user = um.user();
      } catch (error) {
        console.warn(
          '[responsabilites] Lecture utilisateur :',
          error
        );
      }
    }

    if (!user) return null;

    const id = user.id || user.user_id || null;

    if (!id) return null;

    return {
      id,
      email: user.email || '',
      name:
        user.full_name ||
        user.name ||
        user.email ||
        'Utilisateur',
      global_role:
        user.global_role ||
        user.profile?.global_role ||
        ''
    };
  }

  function getOrganizationContext() {
    const um = getUM();

    if (
      um &&
      typeof um.getOrganizationContext === 'function'
    ) {
      try {
        return um.getOrganizationContext() || {};
      } catch (_) {}
    }

    return {
      user: um && um.state ? um.state.user : null,
      organization: resolveOrganization(),
      organizations:
        um && typeof um.organizations === 'function'
          ? um.organizations()
          : [],
      authenticated: !!resolveUser(),
      online: isOnline()
    };
  }

  function isOnline() {
    return typeof navigator === 'undefined' ||
      navigator.onLine !== false;
  }

  function clearOrganizationData() {
    DATA_ARRAY_KEYS.forEach((key) => {
      state.data[key] = [];
    });

    state.data.orgId = null;
    state.data.organization = null;
    state.selectedMissionId = null;
    state.cacheMeta.fromCache = false;
    state.cacheMeta.syncedAt = null;
  }

  function notify(message, type) {
    state.notice = {
      message,
      type: type || 'info'
    };

    const um = getUM();

    if (um && typeof um.notify === 'function') {
      try {
        um.notify(message, type || 'info');
      } catch (_) {}
    } else if (
      um &&
      um.ui &&
      typeof um.ui.toast === 'function'
    ) {
      try {
        um.ui.toast(message, type || 'info');
      } catch (_) {}
    }

    rerender();
  }

  function getMission(id) {
    return state.data.missions.find(
      (mission) => mission.id === id
    ) || null;
  }

  function getSelectedMission() {
    return getMission(state.selectedMissionId);
  }

  function isOrganizationAdmin() {
    const um = getUM();
    const user = resolveUser();

    if (!um || !user) return false;

    if (user.global_role === 'super_admin') {
      return true;
    }

    const member = state.data.orgMembers.find((item) =>
      (item.user_id || item.id) === user.id
    );

    return !!(
      member &&
      member.role === 'org_admin' &&
      member.active !== false
    );
  }

  /* =========================================================================
     2. CACHE LOCAL
     ========================================================================= */

  function getSessionStorageSafe() {
    try {
      if (typeof sessionStorage === 'undefined') return null;

      return sessionStorage;
    } catch (_) {
      return null;
    }
  }

  function cacheKey(orgId) {
    return `umeal_v1_resp_cache_${orgId}`;
  }

  function saveLocalCache(orgId) {
    const storage = getSessionStorageSafe();

    if (!orgId || !storage) return;

    try {
      const payload = {
        savedAt: new Date().toISOString(),
        organizationId: orgId,
        data: {}
      };

      DATA_ARRAY_KEYS.forEach((key) => {
        payload.data[key] = state.data[key];
      });

      storage.setItem(
        cacheKey(orgId),
        JSON.stringify(payload)
      );
    } catch (error) {
      console.warn(
        '[responsabilites] Cache local indisponible.',
        error
      );
    }
  }

  function loadLocalCache(orgId) {
    const storage = getSessionStorageSafe();

    if (!orgId || !storage) {
      return false;
    }

    try {
      const raw = storage.getItem(cacheKey(orgId));

      if (!raw) return false;

      const parsed = JSON.parse(raw);

      if (
        !parsed ||
        !parsed.data ||
        parsed.organizationId !== orgId
      ) {
        return false;
      }

      DATA_ARRAY_KEYS.forEach((key) => {
        state.data[key] = Array.isArray(parsed.data[key])
          ? parsed.data[key]
          : [];
      });

      state.data.orgId = orgId;

      state.cacheMeta.fromCache = true;
      state.cacheMeta.syncedAt = parsed.savedAt || null;

      if (
        !state.selectedMissionId &&
        state.data.missions.length
      ) {
        state.selectedMissionId = state.data.missions[0].id;
      }

      return true;
    } catch (error) {
      console.warn(
        '[responsabilites] Cache illisible :',
        error
      );

      return false;
    }
  }

  /* =========================================================================
     3. CONTRAT SUPABASE EDGE FUNCTION super-api v1.9.2
     ========================================================================= */

  async function invokeSuperApi(payload, expectedOrgId) {
    const client = getSupabaseClient();

    if (
      !client ||
      !client.functions ||
      typeof client.functions.invoke !== 'function'
    ) {
      throw new Error(
        'Client Supabase ou Edge Functions indisponible. Vérifiez core.js et la session.'
      );
    }

    const orgId = expectedOrgId || resolveOrgId();

    if (!isValidUuid(orgId)) {
      throw new Error(
        'Aucune organisation active valide. Sélectionnez votre organisation dans U-MEAL PRO.'
      );
    }

    if (!isOnline()) {
      throw new Error(
        'Hors connexion : aucune écriture Supabase n’a été effectuée.'
      );
    }

    const body = Object.assign({}, payload, {
      organization_id: orgId
    });

    let result;

    try {
      result = await client.functions.invoke(
        'super-api',
        { body }
      );
    } catch (error) {
      console.error(
        '[responsabilites] Erreur invocation super-api :',
        error
      );

      throw new Error(
        error?.message ||
        'Impossible de contacter la fonction super-api.'
      );
    }

    if (!result) {
      throw new Error(
        'Aucune réponse reçue de super-api.'
      );
    }

    if (result.error) {
      console.error(
        '[responsabilites] Réponse en erreur super-api :',
        result.error
      );

      let detail = result.error.message ||
        'Erreur lors de l’appel à super-api.';

      if (
        result.data &&
        typeof result.data === 'object' &&
        (result.data.message || result.data.error)
      ) {
        detail =
          result.data.message ||
          result.data.error;
      }

      throw new Error(detail);
    }

    const data = result.data;

    if (!data) {
      throw new Error(
        'Réponse vide retournée par super-api.'
      );
    }

    if (data.success === false) {
      throw new Error(
        data.message ||
        data.error ||
        'Opération refusée par super-api.'
      );
    }

    return data;
  }

  async function runBusy(key, fn, successMessage) {
    if (state.busyKey) return null;

    const startEpoch = orgEpoch;

    state.busyKey = key;
    state.error = null;

    rerender();

    try {
      const result = await fn();

      if (startEpoch !== orgEpoch) {
        return null;
      }

      if (successMessage) {
        notify(successMessage, 'success');
      }

      await loadAllData(true);

      return result;
    } catch (error) {
      if (startEpoch !== orgEpoch) {
        return null;
      }

      const message = error && error.message
        ? error.message
        : 'Erreur inattendue.';

      state.error = message;
      notify(message, 'error');

      return null;
    } finally {
      if (startEpoch === orgEpoch) {
        state.busyKey = null;
        rerender();
      }
    }
  }

  /* =========================================================================
     4. LECTURE DES DONNÉES
     ========================================================================= */

  async function safeSelect(client, table, orgId, orderColumn) {
    if (!client || typeof client.from !== 'function') {
      throw new Error(
        'Client Supabase invalide pendant la lecture des données.'
      );
    }

    let query = client.from(table).select('*');

    if (
      orgId &&
      table !== 'profiles' &&
      table !== 'v_data_workflow_my_inbox'
    ) {
      query = query.eq('organization_id', orgId);
    }

    if (orderColumn) {
      query = query.order(orderColumn, {
        ascending: false
      });
    }

    const { data, error } = await query.limit(250);

    if (error) {
      console.error(
        `[responsabilites] Erreur de lecture ${table} :`,
        error
      );

      throw new Error(
        `Lecture de ${table} impossible : ${error.message || 'erreur Supabase inconnue'}. Vérifiez la table, ses colonnes et les politiques RLS.`
      );
    }

    return Array.isArray(data) ? data : [];
  }

  async function loadAllData(silent) {
    const client = getSupabaseClient();
    const organization = resolveOrganization();
    const orgId = organization
      ? organization.id
      : resolveOrgId();

    state.data.user = resolveUser();

    if (!isValidUuid(orgId)) {
      clearOrganizationData();

      state.loading = false;

      if (orgId) {
        state.error =
          'L’organisation active détectée possède un identifiant invalide.';
      }

      rerender();
      return;
    }

    if (
      state.data.orgId &&
      state.data.orgId !== orgId
    ) {
      clearOrganizationData();
    }

    state.data.orgId = orgId;
    state.data.organization = organization || null;
        if (!silent) {
      state.loading = true;
    }

    state.error = null;

    rerender();

    const renderToken = ++currentRenderToken;
    const startEpoch = orgEpoch;

    try {
      if (!isOnline()) {
        if (!loadLocalCache(orgId)) {
          throw new Error(
            'Hors connexion et aucun cache local disponible pour cette organisation.'
          );
        }

        return;
      }

      if (!client) {
        if (!loadLocalCache(orgId)) {
          throw new Error(
            'Client Supabase indisponible et aucun cache local disponible.'
          );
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
        workflowHistory,
        orgMembers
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
        safeSelect(client, 'data_workflow_history', orgId, null),
        safeSelect(client, 'organization_members', orgId, null)
      ]);

      if (
        renderToken !== currentRenderToken ||
        startEpoch !== orgEpoch
      ) {
        return;
      }

      if (resolveOrgId() !== orgId) {
        return;
      }

      state.data.projects = projects;
      // Les missions archivées restent en base et sont isolées
      // des missions opérationnelles jusqu'à leur restauration.
      state.data.missions = missions.filter(
        (mission) => !mission.deleted_at
      );
      state.data.archivedMissions = missions.filter(
        (mission) => !!mission.deleted_at
      );
      state.data.assignments = assignments;
      state.data.activities = activities;
      state.data.reports = reports;
      state.data.actionItems = actionItems;
      state.data.documents = documents;
      state.data.history = history;
      state.data.inbox = inbox;
      state.data.workflowHistory = workflowHistory;
      state.data.orgMembers = orgMembers;

      if (
        state.selectedMissionId &&
        !state.data.missions.some(
          (mission) => mission.id === state.selectedMissionId
        )
      ) {
        state.selectedMissionId = null;
      }

      if (
        !state.selectedMissionId &&
        state.data.missions.length > 0
      ) {
        state.selectedMissionId = state.data.missions[0].id;
      }

      state.cacheMeta.fromCache = false;
      state.cacheMeta.syncedAt = new Date().toISOString();

      saveLocalCache(orgId);
    } catch (error) {
      if (
        renderToken !== currentRenderToken ||
        startEpoch !== orgEpoch
      ) {
        return;
      }

      const hadCache = loadLocalCache(orgId);

      state.error =
        (error && error.message
          ? error.message
          : 'Erreur de chargement.') +
        (hadCache
          ? ' Affichage du cache local en lecture seule.'
          : '');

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
     5. CRÉATION ET GESTION DES MISSIONS
     ========================================================================= */

  async function handleMissionCreate(form) {
    const fd = new FormData(form);

    const title = clean(fd.get('title'));
    const projectId = clean(fd.get('project_id'));
    const startDate = clean(fd.get('start_date'));
    const endDate = clean(fd.get('end_date'));
    const targetOrgId = resolveOrgId();

    if (!title) {
      notify('Le titre de la mission est obligatoire.', 'error');
      return;
    }

    if (projectId && !isValidUuid(projectId)) {
      notify('Identifiant de projet invalide.', 'error');
      return;
    }

    if (startDate && endDate && startDate > endDate) {
      notify(
        'La date de début doit être antérieure ou égale à la date de fin.',
        'error'
      );
      return;
    }

    const budgetValue = clean(fd.get('budget_amount'));

    if (
      budgetValue &&
      (
        !Number.isFinite(Number(budgetValue)) ||
        Number(budgetValue) < 0
      )
    ) {
      notify('Le montant du budget est invalide.', 'error');
      return;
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
      status: clean(fd.get('status')) || 'planned'
    };

    const result = await runBusy(
      'mission_create',
      () => invokeSuperApi(payload, targetOrgId),
      'Mission créée avec succès.'
    );

    if (result && resolveOrgId() === targetOrgId) {
      const returnedId =
        result.id ||
        result.mission?.id ||
        result.data?.id ||
        result.data?.mission?.id;

      if (returnedId) {
        state.selectedMissionId = returnedId;
      } else if (state.data.missions.length) {
        state.selectedMissionId = state.data.missions[0].id;
      }

      state.tab = 'missions';

      rerender();
    }
  }

  async function handleMissionArchive(missionId) {
    if (!isOrganizationAdmin()) {
      notify('Seuls les administrateurs peuvent archiver une mission.', 'error');
      return;
    }

    const mission = getMission(missionId);
    if (!mission || !isValidUuid(missionId)) {
      notify('Mission active introuvable ou identifiant invalide.', 'error');
      return;
    }

    const targetOrgId = resolveOrgId();
    const confirmed = window.confirm(
      `Mettre la mission « ${mission.title || mission.mission_code || mission.id} » dans la corbeille ?\n\nLa mission ne sera pas détruite. Elle pourra être restaurée depuis la corbeille.`
    );
    if (!confirmed) return;

    const result = await runBusy(
      `mission_delete_${missionId}`,
      () => invokeSuperApi({
        action: 'mission_delete',
        mission_id: missionId
      }, targetOrgId),
      'Mission déplacée dans la corbeille. Elle reste restaurable.'
    );

    if (result && resolveOrgId() === targetOrgId) {
      if (state.selectedMissionId === missionId) {
        state.selectedMissionId = null;
      }
      state.tab = 'missions';
      rerender();
    }
  }

  async function handleMissionRestore(missionId) {
    if (!isOrganizationAdmin()) {
      notify('Seuls les administrateurs peuvent restaurer une mission.', 'error');
      return;
    }

    const mission = state.data.archivedMissions.find(
      (item) => item.id === missionId
    );
    if (!mission || !isValidUuid(missionId)) {
      notify('Mission archivée introuvable ou identifiant invalide.', 'error');
      return;
    }

    const targetOrgId = resolveOrgId();
    const confirmed = window.confirm(
      `Restaurer la mission « ${mission.title || mission.mission_code || mission.id} » ?\n\nElle réapparaîtra dans les missions actives.`
    );
    if (!confirmed) return;

    const result = await runBusy(
      `mission_restore_${missionId}`,
      () => invokeSuperApi({
        action: 'mission_restore',
        mission_id: missionId
      }, targetOrgId),
      'Mission restaurée avec succès.'
    );

    if (result && resolveOrgId() === targetOrgId) {
      state.selectedMissionId = missionId;
      state.tab = 'missions';
      rerender();
    }
  }

  async function handleMissionStatus(missionId, status) {
    if (!isValidUuid(missionId)) {
      notify('Mission invalide.', 'error');
      return;
    }

    const allowed = [
      'draft',
      'planned',
      'ongoing',
      'completed',
      'cancelled',
      'suspended'
    ];

    if (!allowed.includes(status)) {
      notify('Statut de mission non autorisé.', 'error');
      return;
    }

    const targetOrgId = resolveOrgId();

    await runBusy(
      'mission_status',
      () => invokeSuperApi({
        action: 'mission_update_status',
        mission_id: missionId,
        status
      }, targetOrgId),
      'Statut de mission mis à jour.'
    );
  }

  /* =========================================================================
     6. AFFECTATIONS ET ÉQUIPES
     ========================================================================= */

  async function handleAssignMember(form) {
    const fd = new FormData(form);

    const missionId = state.selectedMissionId;
    const userId = clean(fd.get('user_id'));
    const assignmentRole =
      clean(fd.get('assignment_role')) || 'member';

    const targetOrgId = resolveOrgId();

    if (!isValidUuid(missionId)) {
      notify('Sélectionnez une mission valide.', 'error');
      return;
    }

    if (!isValidUuid(userId)) {
      notify('Sélectionnez un membre valide.', 'error');
      return;
    }

    if (!MISSION_ROLES.some(([value]) => value === assignmentRole)) {
      notify('Rôle d’affectation invalide.', 'error');
      return;
    }

    await runBusy(
      'mission_assign',
      () => invokeSuperApi({
        action: 'mission_assign',
        mission_id: missionId,
        user_id: userId,
        assignment_role: assignmentRole
      }, targetOrgId),
      'Membre affecté à la mission.'
    );
  }

  async function handleUnassignMember(userId) {
    const missionId = state.selectedMissionId;
    const targetOrgId = resolveOrgId();

    if (!isValidUuid(missionId) || !isValidUuid(userId)) {
      notify('Mission ou membre invalide.', 'error');
      return;
    }

    if (!window.confirm(
      'Confirmer le retrait de ce membre ? Son affectation sera désactivée, mais conservée dans l’historique.'
    )) {
      return;
    }

    await runBusy(
      'mission_unassign',
      () => invokeSuperApi({
        action: 'mission_unassign',
        mission_id: missionId,
        user_id: userId
      }, targetOrgId),
      'Membre retiré de la mission. L’affectation est conservée dans l’historique.'
    );
  }

  async function handleDeleteAssignment(userId) {
    const missionId = state.selectedMissionId;
    const targetOrgId = resolveOrgId();

    if (!isValidUuid(missionId) || !isValidUuid(userId)) {
      notify('Mission ou membre invalide.', 'error');
      return;
    }

    const confirmed = window.confirm(
      'ATTENTION : cette opération supprimera définitivement cette affectation de mission. Elle ne supprimera ni le compte utilisateur, ni son profil, ni son appartenance à l’organisation, ni la mission. Confirmer ?'
    );

    if (!confirmed) return;

    await runBusy(
      'mission_assignment_delete',
      () => invokeSuperApi({
        action: 'mission_assignment_delete',
        mission_id: missionId,
        user_id: userId
      }, targetOrgId),
      'Affectation supprimée définitivement.'
    );
  }

  /* =========================================================================
     7. ACTIVITÉS
     ========================================================================= */

  async function handleActivityCreate(form) {
    const fd = new FormData(form);

    const missionId = state.selectedMissionId;
    const title = clean(fd.get('title'));
    const assignedTo = clean(fd.get('assigned_to'));
    const targetOrgId = resolveOrgId();

    if (!isValidUuid(missionId)) {
      notify('Sélectionnez une mission valide.', 'error');
      return;
    }

    if (!title) {
      notify('Le titre de l’activité est obligatoire.', 'error');
      return;
    }

    if (assignedTo && !isValidUuid(assignedTo)) {
      notify('Utilisateur affecté invalide.', 'error');
      return;
    }

    const payload = {
      action: 'mission_activity_create',
      mission_id: missionId,
      title,
      description: clean(fd.get('description')) || null,
      zone: clean(fd.get('zone')) || null,
      expected_result: clean(fd.get('expected_result')) || null,
      deliverable: clean(fd.get('deliverable')) || null,
      assigned_to: assignedTo || null,
      start_date: clean(fd.get('start_date')) || null,
            due_date: clean(fd.get('due_date')) || null,
      priority: clean(fd.get('priority')) || 'normal'
    };

    await runBusy(
      'mission_activity_create',
      () => invokeSuperApi(payload, targetOrgId),
      'Activité créée.'
    );
  }

  async function handleActivityUpdate(form) {
    const fd = new FormData(form);

    const activityId = clean(fd.get('activity_id'));
    const targetOrgId = resolveOrgId();

    if (!isValidUuid(activityId)) {
      notify('Activité invalide.', 'error');
      return;
    }

    const completionRate = Number(
      fd.get('completion_rate') || 0
    );

    if (
      !Number.isFinite(completionRate) ||
      completionRate < 0 ||
      completionRate > 100
    ) {
      notify(
        'Le taux d’avancement doit être compris entre 0 et 100.',
        'error'
      );
      return;
    }

    const status = clean(fd.get('status'));

    if (!ACTIVITY_STATUSES.some(([value]) => value === status)) {
      notify('Statut d’activité invalide.', 'error');
      return;
    }

    await runBusy(
      'mission_activity_update',
      () => invokeSuperApi({
        action: 'mission_activity_update',
        activity_id: activityId,
        status,
        completion_rate: completionRate,
        difficulties: clean(fd.get('difficulties')) || null,
        recommendations: clean(fd.get('recommendations')) || null
      }, targetOrgId),
      'Activité mise à jour.'
    );
  }

  /* =========================================================================
     8. RAPPORTS DE MISSION
     ========================================================================= */

  async function handleReportSave(form) {
    const fd = new FormData(form);

    const missionId = state.selectedMissionId;
    const reportId = clean(fd.get('report_id'));
    const title = clean(fd.get('title'));
    const targetOrgId = resolveOrgId();

    if (!isValidUuid(missionId)) {
      notify('Sélectionnez une mission valide.', 'error');
      return;
    }

    if (!title) {
      notify('Le titre du rapport est obligatoire.', 'error');
      return;
    }

    if (reportId && !isValidUuid(reportId)) {
      notify('Identifiant de rapport invalide.', 'error');
      return;
    }

    const status = clean(fd.get('status')) || 'draft';

    if (!['draft', 'submitted'].includes(status)) {
      notify('Statut de rapport invalide.', 'error');
      return;
    }

    const payload = {
      action: 'mission_report_save',
      mission_id: missionId,
      report_id: reportId || null,
      title,
      executive_summary:
        clean(fd.get('executive_summary')) || null,
      activities_completed:
        clean(fd.get('activities_completed')) || null,
      results_obtained:
        clean(fd.get('results_obtained')) || null,
      difficulties: clean(fd.get('difficulties')) || null,
      recommendations:
        clean(fd.get('recommendations')) || null,
      conclusion: clean(fd.get('conclusion')) || null,
      status
    };

    await runBusy(
      'mission_report_save',
      () => invokeSuperApi(payload, targetOrgId),
      status === 'submitted'
        ? 'Rapport transmis pour validation.'
        : 'Rapport enregistré en brouillon.'
    );
  }

  async function handleReportReview(reportId, decision) {
    const targetOrgId = resolveOrgId();

    if (!isValidUuid(reportId)) {
      notify('Rapport invalide.', 'error');
      return;
    }

    if (!['approve', 'return', 'reject'].includes(decision)) {
      notify('Décision de validation invalide.', 'error');
      return;
    }

    let comment = '';

    if (decision === 'return' || decision === 'reject') {
      comment = clean(
        window.prompt(
          decision === 'return'
            ? 'Motif du retour du rapport :'
            : 'Motif du rejet du rapport :'
        )
      );

      if (!comment) {
        notify('Un commentaire est obligatoire.', 'error');
        return;
      }
    } else {
      comment = clean(
        window.prompt(
          'Commentaire de validation (facultatif) :'
        )
      );
    }

    await runBusy(
      'mission_report_review',
      () => invokeSuperApi({
        action: 'mission_report_review',
        report_id: reportId,
        decision,
        comment: comment || null
      }, targetOrgId),
      'Décision de validation enregistrée.'
    );
  }

  /* =========================================================================
     9. ACTIONS CORRECTIVES
     ========================================================================= */

  async function handleActionItemCreate(form) {
    const fd = new FormData(form);

    const missionId = state.selectedMissionId;
    const title = clean(fd.get('action_title'));
    const targetOrgId = resolveOrgId();

    if (!isValidUuid(missionId)) {
      notify('Sélectionnez une mission valide.', 'error');
      return;
    }

    if (!title) {
      notify(
        'Le titre de l’action corrective est obligatoire.',
        'error'
      );
      return;
    }

    await runBusy(
      'mission_add_action_item',
      () => invokeSuperApi({
        action: 'mission_add_action_item',
        mission_id: missionId,
        action_title: title,
        action_description:
          clean(fd.get('action_description')) || null,
        responsible_name:
          clean(fd.get('responsible_name')) || null,
        due_date: clean(fd.get('due_date')) || null
      }, targetOrgId),
      'Action corrective ajoutée.'
    );
  }

  async function handleActionItemUpdate(form) {
    const fd = new FormData(form);

    const actionItemId = clean(fd.get('action_item_id'));
    const status = clean(fd.get('status'));
    const targetOrgId = resolveOrgId();

    if (!isValidUuid(actionItemId)) {
      notify('Action corrective invalide.', 'error');
      return;
    }

    if (!ACTION_ITEM_STATUSES.some(([value]) => value === status)) {
      notify('Statut d’action corrective invalide.', 'error');
      return;
    }

    await runBusy(
      'mission_update_action_item',
      () => invokeSuperApi({
        action: 'mission_update_action_item',
        action_item_id: actionItemId,
        status
      }, targetOrgId),
      'Action corrective mise à jour.'
    );
  }

  /* =========================================================================
     10. DOCUMENTS ET STORAGE
     ========================================================================= */

  async function handleDocumentUpload(form) {
    const client = getSupabaseClient();
    const orgId = resolveOrgId();
    const missionId = state.selectedMissionId;
    const fd = new FormData(form);

    const file = fd.get('file');

    const documentType =
      clean(fd.get('document_type')) || 'other';

    if (!client || !client.storage) {
      notify('Stockage Supabase indisponible.', 'error');
      return;
    }

    if (!isValidUuid(orgId) || !isValidUuid(missionId)) {
      notify('Organisation ou mission invalide.', 'error');
      return;
    }

    if (
      !file ||
      typeof file.size !== 'number' ||
      file.size <= 0
    ) {
      notify('Veuillez sélectionner un fichier.', 'error');
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      notify(
        'Le fichier dépasse la limite de 100 Mo.',
        'error'
      );
      return;
    }

    if (!DOCUMENT_TYPES.some(([value]) => value === documentType)) {
      notify('Type de document invalide.', 'error');
      return;
    }

    const safeName =
      `${Date.now()}_${sanitizeFileName(file.name)}`;

    const filePath = `${orgId}/${missionId}/${safeName}`;

    if (!isSafeStoragePath(filePath)) {
      notify('Chemin de stockage invalide.', 'error');
      return;
    }

    await runBusy(
      'document_upload',
      async () => {
        const bucket = client.storage.from(STORAGE_BUCKET);

        const { error: uploadError } = await bucket.upload(
          filePath,
          file,
          {
            upsert: false,
            contentType: file.type || 'application/octet-stream'
          }
        );

        if (uploadError) {
          throw new Error(
            uploadError.message ||
            'Échec du téléversement Storage.'
          );
        }

        try {
          return await invokeSuperApi({
            action: 'mission_add_document',
            mission_id: missionId,
            document_type: documentType,
            file_name: file.name,
            file_path: filePath,
            file_size: file.size,
            mime_type: file.type || null,
            description:
              clean(fd.get('description')) || null
          }, orgId);

        } catch (metadataError) {
          try {
            const { error: removeError } =
              await bucket.remove([filePath]);

            if (removeError) {
              console.error(
                '[responsabilites] Suppression du fichier orphelin impossible :',
                removeError
              );
            }
          } catch (removeError) {
            console.error(
              '[responsabilites] Suppression du fichier orphelin impossible :',
              removeError
            );
          }

          throw metadataError;
        }
      },
      'Document téléversé et enregistré.'
    );
  }

  async function handleSignedDownload(filePath) {
    const client = getSupabaseClient();

    if (
      !client ||
      !client.storage ||
      !isSafeStoragePath(filePath)
    ) {
      notify(
        'Document ou stockage indisponible.',
        'error'
      );

      return;
    }

    if (!isOnline()) {
      notify(
        'Le téléchargement nécessite une connexion Internet.',
        'error'
      );

      return;
    }

    try {
      const { data, error } = await client.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(filePath, 120);

      if (error || !data || !data.signedUrl) {
        throw new Error(
          (error && error.message) ||
          'Impossible de générer l’URL signée.'
        );
      }

      const link = document.createElement('a');

      link.href = data.signedUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';

      document.body.appendChild(link);
      link.click();
      link.remove();

    } catch (error) {
      notify(
        error.message || 'Erreur lors du téléchargement.',
        'error'
      );
    }
  }

  /* =========================================================================
     11. WORKFLOW
     ========================================================================= */

  async function handleWorkflowProcess(
    taskId,
    workflowAction,
    comment
  ) {
    const targetOrgId = resolveOrgId();

    if (!isValidUuid(taskId)) {
      notify('Identifiant de tâche invalide.', 'error');
      return;
    }

    if (!WORKFLOW_ACTIONS.includes(workflowAction)) {
      notify('Action workflow invalide.', 'error');
      return;
    }

    const trimmedComment = clean(comment);

    if (
      (
        workflowAction === 'return' ||
        workflowAction === 'reject'
      ) &&
      !trimmedComment
    ) {
      notify(
        'Un commentaire est obligatoire pour retourner ou rejeter une tâche.',
        'error'
      );

      return;
    }

    await runBusy(
      `workflow_${taskId}`,
      () => invokeSuperApi({
        action: 'process_workflow_task',
        workflow_action: workflowAction,
        task_id: taskId,
        comment: trimmedComment || null
      }, targetOrgId),
      'Tâche workflow traitée.'
    );
  }

  /* =========================================================================
     12. INDICATEURS
     ========================================================================= */

  function computeMetrics() {
        const missions = state.data.missions;
    const activities = state.data.activities;
    const reports = state.data.reports;
    const actions = state.data.actionItems;
    const now = Date.now();

    const avgProgress = activities.length
      ? Math.round(
          activities.reduce(
            (sum, activity) =>
              sum + Number(
                activity.completion_rate ??
                activity.progress ??
                0
              ),
            0
          ) / activities.length
        )
      : 0;

    return {
      totalMissions: missions.length,

      planned: missions.filter(
        (x) => x.status === 'planned'
      ).length,

      inProgress: missions.filter(
        (x) => x.status === 'ongoing'
      ).length,

      completed: missions.filter(
        (x) => x.status === 'completed'
      ).length,

      closedOrHold: missions.filter(
        (x) =>
          x.status === 'cancelled' ||
          x.status === 'suspended'
      ).length,

      assignments: state.data.assignments.length,

      activities: activities.length,

      completedActivities: activities.filter(
        (x) => x.status === 'completed'
      ).length,

      avgProgress,

      reportsSubmitted: reports.filter(
        (x) => x.status === 'submitted'
      ).length,

      reportsApproved: reports.filter(
        (x) => x.status === 'approved'
      ).length,

      reportsPending: reports.filter(
        (x) =>
          x.status === 'draft' ||
          x.status === 'returned'
      ).length,

      actionsOpen: actions.filter(
        (x) =>
          x.status === 'pending' ||
          x.status === 'in_progress'
      ).length,

      actionsLate: actions.filter((x) => {
        if (
          x.status === 'completed' ||
          x.status === 'cancelled' ||
          !x.due_date
        ) {
          return false;
        }

        return Date.parse(x.due_date) < now;
      }),

      docs: state.data.documents.length,
      inboxCount: state.data.inbox.length
    };
  }

  /* =========================================================================
     13. STYLES
     ========================================================================= */

  function renderStyles() {
    return `
      <style>
        .um-resp {
          --g:#356B35;
          --b:#79502F;
          --r:#713C45;
          font-family:inherit;
          color:#1f2937;
        }

        .um-resp-hdr {
          display:flex;
          flex-wrap:wrap;
          justify-content:space-between;
          gap:12px;
          align-items:center;
          margin-bottom:16px;
        }

        .um-resp-tabs {
          display:flex;
          flex-wrap:wrap;
          gap:6px;
          margin-bottom:16px;
          border-bottom:1px solid #e5e7eb;
          padding-bottom:8px;
        }

        .um-resp-tab {
          border:1px solid #d1d5db;
          background:#fff;
          padding:7px 12px;
          border-radius:6px;
          cursor:pointer;
          font-size:13px;
        }

        .um-resp-tab.is-active {
          background:var(--g);
          color:#fff;
          border-color:var(--g);
          font-weight:600;
        }

        .um-resp-grid {
          display:grid;
          grid-template-columns:repeat(auto-fit,minmax(170px,1fr));
          gap:12px;
          margin-bottom:16px;
        }

        .um-resp-kpi {
          border:1px solid #e5e7eb;
          border-left:4px solid var(--g);
          border-radius:8px;
          padding:12px;
          background:#fff;
        }

        .um-resp-kpi strong {
          display:block;
          font-size:23px;
          margin-top:5px;
        }

        .um-resp-kpi.brown {
          border-left-color:var(--b);
        }

        .um-resp-kpi.burgundy {
          border-left-color:var(--r);
        }

        .um-resp-card {
          border:1px solid #e5e7eb;
          border-radius:8px;
          padding:14px;
          background:#fff;
          margin-bottom:14px;
          overflow-x:auto;
        }

        .um-resp-card h3 {
          margin-top:0;
          font-size:16px;
        }

        .um-resp-table {
          width:100%;
          border-collapse:collapse;
          font-size:13px;
          min-width:500px;
        }

        .um-resp-table th,
        .um-resp-table td {
          border-bottom:1px solid #e5e7eb;
          padding:9px;
          text-align:left;
          vertical-align:middle;
        }

        .um-resp-table th {
          background:#f9fafb;
          font-weight:600;
        }

        .um-resp-btn {
          background:var(--g);
          color:#fff;
          border:none;
          padding:7px 12px;
          border-radius:6px;
          cursor:pointer;
          font-size:13px;
          margin:2px;
        }

        .um-resp-btn.sec {
          background:var(--b);
        }

        .um-resp-btn.warn {
          background:var(--r);
        }

        .um-resp-btn:disabled {
          opacity:.55;
          cursor:not-allowed;
        }

        .um-resp-alert {
          padding:10px 12px;
          border-radius:6px;
          margin-bottom:12px;
          font-size:13px;
        }

        .um-resp-alert.error {
          background:#fef2f2;
          color:#991b1b;
          border:1px solid #fecaca;
        }

        .um-resp-alert.success {
          background:#f0fdf4;
          color:#166534;
          border:1px solid #bbf7d0;
        }

        .um-resp-alert.info {
          background:#eff6ff;
          color:#1e40af;
          border:1px solid #bfdbfe;
        }

        .um-resp-row {
          display:grid;
          grid-template-columns:repeat(auto-fit,minmax(190px,1fr));
          gap:10px;
          margin-bottom:10px;
        }

        .um-resp-card input,
        .um-resp-card select,
        .um-resp-card textarea {
          width:100%;
          padding:8px 9px;
          border:1px solid #d1d5db;
          border-radius:6px;
          box-sizing:border-box;
          font:inherit;
          font-size:13px;
          background:#fff;
        }

        .um-resp-card textarea {
          margin-bottom:9px;
          resize:vertical;
        }

        .um-resp-muted {
          color:#6b7280;
          font-size:12px;
        }

        .um-resp-status {
          display:inline-block;
          padding:3px 7px;
          border-radius:4px;
          background:#f3f4f6;
          font-size:11px;
        }

        @media(max-width:600px) {
          .um-resp-table {
            font-size:12px;
          }

          .um-resp-card {
            padding:10px;
          }

          .um-resp-tabs {
            gap:4px;
          }

          .um-resp-tab {
            padding:6px 8px;
          }
        }
      </style>
    `;
  }

  /* =========================================================================
     14. RENDU HTML
     ========================================================================= */

  function renderDashboard() {
    const metrics = computeMetrics();

    return `
      <div class="um-resp-grid">
        <div class="um-resp-kpi">
          <div>Missions totales</div>
          <strong>${metrics.totalMissions}</strong>
        </div>

        <div class="um-resp-kpi">
          <div>Missions en cours</div>
          <strong>${metrics.inProgress}</strong>
        </div>

        <div class="um-resp-kpi brown">
          <div>Missions planifiées</div>
          <strong>${metrics.planned}</strong>
        </div>

        <div class="um-resp-kpi">
          <div>Missions terminées</div>
          <strong>${metrics.completed}</strong>
        </div>

        <div class="um-resp-kpi brown">
          <div>Avancement moyen des activités</div>
          <strong>${metrics.avgProgress}%</strong>
        </div>

        <div class="um-resp-kpi burgundy">
          <div>Actions correctives en retard</div>
          <strong>${metrics.actionsLate}</strong>
        </div>

        <div class="um-resp-kpi">
          <div>Rapports approuvés</div>
          <strong>${metrics.reportsApproved}</strong>
        </div>

        <div class="um-resp-kpi brown">
          <div>Documents</div>
          <strong>${metrics.docs}</strong>
        </div>
      </div>

      <div class="um-resp-card">
        <h3>Historique récent des missions</h3>

        <table class="um-resp-table">
          <thead>
            <tr>
              <th>Événement</th>
              <th>Détail</th>
              <th>Date</th>
            </tr>
          </thead>

          <tbody>
            ${
              state.data.history.slice(0, 15).map((item) => `
                <tr>
                  <td>${escapeHtml(item.event_type || item.action || '—')}</td>
                  <td>${escapeHtml(item.description || item.details || '')}</td>
                  <td>${escapeHtml(formatDate(item.created_at))}</td>
                </tr>
              `).join('') ||
              '<tr><td colspan="3">Aucun historique disponible.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;
  }

  function renderMissions() {
    const filtered = state.data.missions.filter((mission) => {
      const statusMatch =
        state.statusFilter === 'all' ||
        mission.status === state.statusFilter;

      const query = state.search.toLowerCase().trim();

      const textMatch =
        !query ||
        String(mission.title || '').toLowerCase().includes(query) ||
        String(mission.mission_code || mission.code || '')
          .toLowerCase()
          .includes(query);

      return statusMatch && textMatch;
    });

    return `
      <div class="um-resp-card">
        <h3>Créer une mission</h3>

        <form data-form="mission_create">
          <div class="um-resp-row">
            <input name="mission_code" placeholder="Code de mission" />

            <input
              name="title"
              placeholder="Titre de la mission *"
              required
            />

            <select name="project_id">
              <option value="">Projet associé (facultatif)</option>
              ${state.data.projects.map((project) => `
                <option value="${escapeHtml(project.id)}">
                  ${escapeHtml(project.name || project.title || project.id)}
                </option>
              `).join('')}
            </select>

            <select name="mission_type">
              <option value="field">Mission de terrain</option>
              <option value="monitoring">Suivi</option>
              <option value="evaluation">Évaluation</option>
              <option value="supervision">Supervision</option>
              <option value="training">Formation</option>
              <option value="other">Autre</option>
            </select>
          </div>

          <div class="um-resp-row">
            <input name="destination" placeholder="Destination" />
            <input name="country" placeholder="Pays" />
            <input name="region" placeholder="Région" />
            <input name="prefecture" placeholder="Préfecture" />
            <input name="sub_prefecture" placeholder="Sous-préfecture" />
            <input name="locality" placeholder="Localité" />
          </div>

          <div class="um-resp-row">
            <label>
              <span class="um-resp-muted">Date de début</span>
              <input type="date" name="start_date" />
            </label>

            <label>
              <span class="um-resp-muted">Date de fin</span>
              <input type="date" name="end_date" />
            </label>

            <input
              type="number"
              name="budget_amount"
              min="0"
                                        <button
                            class="um-resp-btn sec"
                            data-review-report="${escapeHtml(item.id)}"
                            data-decision="return"
                          >Retourner</button>

                          <button
                            class="um-resp-btn warn"
                            data-review-report="${escapeHtml(item.id)}"
                            data-decision="reject"
                          >Rejeter</button>
                        `
                        : '—'
                    }
                  </td>
                </tr>
              `).join('') ||
              '<tr><td colspan="4">Aucun rapport.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;
  }

  function renderActions() {
    const missionId = state.selectedMissionId;

    const rows = state.data.actionItems.filter(
      (item) =>
        !missionId ||
        item.mission_id === missionId
    );

    return `
      <div class="um-resp-card">
        <h3>Ajouter une action corrective</h3>

        <form data-form="action_create">
          <div class="um-resp-row">
            <input name="action_title" placeholder="Action corrective *" required />
            <input name="responsible_name" placeholder="Responsable" />
            <input type="date" name="due_date" />
          </div>

          <textarea
            name="action_description"
            rows="2"
            placeholder="Description de l'action corrective"
          ></textarea>

          <button class="um-resp-btn" type="submit">
            Ajouter l'action
          </button>
        </form>
      </div>

      <div class="um-resp-card">
        <h3>Plan d'actions correctives</h3>

        <table class="um-resp-table">
          <thead>
            <tr>
              <th>Action</th>
              <th>Responsable</th>
              <th>Échéance</th>
              <th>Statut</th>
              <th>Modifier</th>
            </tr>
          </thead>

          <tbody>
            ${
              rows.map((item) => `
                <tr>
                  <td>${escapeHtml(item.action_title || '')}</td>
                  <td>${escapeHtml(item.responsible_name || '—')}</td>
                  <td>${escapeHtml(formatDate(item.due_date))}</td>
                  <td>${escapeHtml(item.status || '')}</td>

                  <td>
                    <select data-action-status="${escapeHtml(item.id)}">
                      ${optionList(
                        ACTION_ITEM_STATUSES,
                        item.status || 'pending'
                      )}
                    </select>
                  </td>
                </tr>
              `).join('') ||
              '<tr><td colspan="5">Aucune action corrective.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;
  }

  function renderDocuments() {
    const missionId = state.selectedMissionId;

    const rows = state.data.documents.filter(
      (item) =>
        !missionId ||
        item.mission_id === missionId
    );

    return `
      <div class="um-resp-card">
        <h3>Documents de mission</h3>

        <p class="um-resp-muted">
          Stockage privé : ${STORAGE_BUCKET} — Limite : 100 Mo par fichier.
        </p>

        <form data-form="document_upload">
          <div class="um-resp-row">
            <select name="document_type">
              ${optionList(DOCUMENT_TYPES, 'other')}
            </select>

            <input type="file" name="file" required />
          </div>

          <textarea
            name="description"
            rows="2"
            placeholder="Description du document"
          ></textarea>

          <button class="um-resp-btn" type="submit">
            Téléverser le document
          </button>
        </form>
      </div>

      <div class="um-resp-card">
        <h3>Documents enregistrés</h3>

        <table class="um-resp-table">
          <thead>
            <tr>
              <th>Nom du fichier</th>
              <th>Type</th>
              <th>Taille</th>
              <th>Téléchargement</th>
            </tr>
          </thead>

          <tbody>
            ${
              rows.map((item) => `
                <tr>
                  <td>${escapeHtml(item.file_name || '')}</td>
                  <td>${escapeHtml(item.document_type || '')}</td>
                  <td>${escapeHtml(formatBytes(item.file_size))}</td>

                  <td>
                    <button
                      class="um-resp-btn sec"
                      data-download="${escapeHtml(item.file_path || '')}"
                    >
                      Télécharger
                    </button>
                  </td>
                </tr>
              `).join('') ||
              '<tr><td colspan="4">Aucun document enregistré.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;
  }

  function renderWorkflow() {
    return `
      <div class="um-resp-card">
        <h3>Boîte de réception workflow</h3>

        <p class="um-resp-muted">
          Source : v_data_workflow_my_inbox
        </p>

        <input
          data-wf-comment
          placeholder="Commentaire obligatoire pour un retour ou un rejet"
          style="margin-bottom:10px;"
        />

        <table class="um-resp-table">
          <thead>
            <tr>
              <th>Tâche</th>
              <th>Statut</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            ${
              state.data.inbox.map((task) => {
                const taskId = task.task_id || task.id || '';

                return `
                  <tr>
                    <td>
                      ${escapeHtml(
                        task.title ||
                        task.task_title ||
                        task.entity_type ||
                        taskId
                      )}
                    </td>

                    <td>${escapeHtml(task.status || '')}</td>

                    <td>
                      <button
                        class="um-resp-btn"
                        data-wf="${escapeHtml(taskId)}"
                        data-wf-act="approve"
                      >Valider</button>

                      <button
                        class="um-resp-btn sec"
                        data-wf="${escapeHtml(taskId)}"
                        data-wf-act="return"
                      >Retourner</button>

                      <button
                        class="um-resp-btn warn"
                        data-wf="${escapeHtml(taskId)}"
                        data-wf-act="reject"
                      >Rejeter</button>
                    </td>
                  </tr>
                `;
              }).join('') ||
              '<tr><td colspan="3">Aucune tâche disponible.</td></tr>'
            }
          </tbody>
        </table>
      </div>

      <div class="um-resp-card">
        <h3>Historique du workflow</h3>

        <table class="um-resp-table">
          <thead>
            <tr>
              <th>Événement</th>
              <th>Statut</th>
              <th>Date</th>
            </tr>
          </thead>

          <tbody>
            ${
              state.data.workflowHistory.slice(0, 30).map((item) => `
                <tr>
                  <td>${escapeHtml(item.action || item.event_type || item.task_id || '')}</td>
                  <td>${escapeHtml(item.status || '')}</td>
                  <td>${escapeHtml(formatDate(item.created_at))}</td>
                </tr>
              `).join('') ||
              '<tr><td colspan="3">Aucun historique disponible.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;
  }

  function renderCatalog() {
    const query = state.catalogFilter.toLowerCase().trim();

    const catalog = RESPONSIBILITIES_CATALOG.filter((item) =>
      !query ||
      item.label.toLowerCase().includes(query) ||
      item.code.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query)
    );

    const organization = state.data.organization;

    return `
      <div class="um-resp-card">
        <h3>Profil professionnel</h3>

        <p>
          <strong>Utilisateur :</strong>
          ${escapeHtml(state.data.user?.name || 'Non résolu')}
        </p>

        <p>
          <strong>Adresse :</strong>
          ${escapeHtml(state.data.user?.email || '—')}
        </p>

        <p>
          <strong>Organisation :</strong>
          ${escapeHtml(
            organization?.name ||
            organization?.display_name ||
            state.data.orgId ||
            '—'
          )}
        </p>

        <p>
          <strong>Identifiant organisation :</strong>
          ${escapeHtml(state.data.orgId || '—')}
        </p>

        <p>
          <strong>Connexion :</strong>
          ${isOnline() ? 'En ligne' : 'Hors connexion'}
        </p>

        <p>
          <strong>Source des données :</strong>
          ${state.cacheMeta.fromCache ? 'Cache local' : 'Supabase'}
        </p>

        <p>
          <strong>Dernière synchronisation :</strong>
          ${escapeHtml(
            state.cacheMeta.syncedAt
              ? formatDate(state.cacheMeta.syncedAt)
              : '—'
          )}
        </p>
      </div>

      <div class="um-resp-card">
        <h3>Catalogue des responsabilités</h3>

        <input
          data-catalog-search
          value="${escapeHtml(state.catalogFilter)}"
          placeholder="Rechercher une responsabilité..."
        />

        <table class="um-resp-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Intitulé</th>
              <th>Catégorie</th>
              <th>Description</th>
            </tr>
          </thead>

          <tbody>
            ${
              catalog.map((item) => `
                <tr>
                  <td>${escapeHtml(item.code)}</td>
                  <td>${escapeHtml(item.label)}</td>
                  <td>${escapeHtml(item.category)}</td>
                  <td>${escapeHtml(item.desc)}</td>
                </tr>
              `).join('') ||
              '<tr><td colspan="4">Aucun résultat.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;
  }

  function renderHtml() {
    const metrics = computeMetrics();
    const activeMission = getSelectedMission();

    const tabs = [
      ['dashboard', 'Tableau de bord'],
      ['missions', `Missions actives (${state.data.missions.length})`],
      ['trash', `Corbeille (${state.data.archivedMissions.length})`],
      ['mission_history', 'Historique'],
      ['team', 'Équipes'],
      ['activities', 'Activités'],
      ['reports', 'Rapports'],
      ['actions', 'Actions correctives'],
      ['documents', 'Documents'],
      ['workflow', `Workflow (${metrics.inboxCount})`],
      ['catalog', 'Catalogue & profil']
    ];

    let bodyHtml = '';

    if (!state.data.orgId) {
      bodyHtml = `
        <div class="um-resp-card">
          <h3>Aucune organisation active</h3>

          <p>
            Le module attend une organisation sélectionnée dans U-MEAL PRO.
          </p>

          <p class="um-resp-muted">
            Vérifiez le sélecteur d'organisation dans l'application,
            puis cliquez sur Actualiser.
          </p>
        </div>
      `;
    } else {
      switch (state.tab) {
        case 'dashboard':
          bodyHtml = renderDashboard();
          break;

        case 'missions':
          bodyHtml = renderMissions();
          break;

        case 'trash':
          bodyHtml = renderTrash();
          break;

        case 'mission_history':
          bodyHtml = renderMissionHistory();
          break;

        case 'team':
          bodyHtml = renderTeam();
          break;

        case 'activities':
          bodyHtml = renderActivities();
          break;

        case 'reports':
          bodyHtml = renderReports();
          break;

        case 'actions':
          bodyHtml = renderActions();
          break;

        case 'documents':
          bodyHtml = renderDocuments();
          break;

        case 'workflow':
          bodyHtml = renderWorkflow();
          break;

        case 'catalog':
          bodyHtml = renderCatalog();
          break;

        default:
          bodyHtml = renderDashboard();
      }
    }

    const noticeHtml = state.notice
      ? `
        <div class="um-resp-alert ${
                        step="0.01"
              placeholder="Budget prévisionnel"
            />

            <select name="currency">
              <option value="XAF">XAF</option>
              <option value="EUR">EUR</option>
              <option value="USD">USD</option>
            </select>

            <select name="status">
              ${optionList(MISSION_CREATE_STATUSES, 'planned')}
            </select>
          </div>

          <input name="transport" placeholder="Moyen de transport" />

          <textarea
            name="objective"
            rows="3"
            placeholder="Objectif de la mission"
          ></textarea>

          <button
            class="um-resp-btn"
            type="submit"
            ${state.busyKey ? 'disabled' : ''}
          >
            Créer la mission
          </button>
        </form>
      </div>

      <div class="um-resp-card">
        <h3>Liste des missions</h3>

        <div class="um-resp-row">
          <input
            data-filter="search"
            value="${escapeHtml(state.search)}"
            placeholder="Rechercher par titre ou code..."
          />

          <select data-filter="status">
            <option value="all">Tous les statuts</option>
            ${optionList(MISSION_STATUSES, state.statusFilter)}
          </select>
        </div>

        <table class="um-resp-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Titre</th>
              <th>Statut</th>
              <th>Période</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            ${
              filtered.map((mission) => `
                <tr>
                  <td>${escapeHtml(mission.mission_code || mission.code || '—')}</td>
                  <td>${escapeHtml(mission.title || '')}</td>
                  <td>
                    <span class="um-resp-status">
                      ${escapeHtml(mission.status || '')}
                    </span>
                  </td>
                  <td>
                    ${escapeHtml(formatDate(mission.start_date))}
                    →
                    ${escapeHtml(formatDate(mission.end_date))}
                  </td>
                  <td>
                    <button
                      class="um-resp-btn sec"
                      data-select-mission="${escapeHtml(mission.id)}"
                    >
                      Sélectionner
                    </button>
                    ${isOrganizationAdmin() ? `
                      <button
                        class="um-resp-btn warn"
                        data-archive-mission="${escapeHtml(mission.id)}"
                        ${state.busyKey ? 'disabled' : ''}
                      >
                        Mettre à la corbeille
                      </button>
                    ` : ''}
                  </td>
                </tr>
              `).join('') ||
              '<tr><td colspan="5">Aucune mission trouvée.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;
  }

  function renderTrash() {
    const rows = state.data.archivedMissions.slice().sort((a, b) =>
      String(b.deleted_at || '').localeCompare(String(a.deleted_at || ''))
    );

    return `
      <div class="um-resp-card">
        <h3>Corbeille — missions archivées (${rows.length})</h3>
        <p class="um-resp-muted">
          Les missions placées ici ne sont pas supprimées définitivement. Un administrateur peut les restaurer.
        </p>
        <table class="um-resp-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Mission</th>
              <th>Statut</th>
              <th>Date d'archivage</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((mission) => `
              <tr>
                <td>${escapeHtml(mission.mission_code || mission.code || '—')}</td>
                <td>${escapeHtml(mission.title || 'Sans titre')}</td>
                <td>${escapeHtml(mission.status || '—')}</td>
                <td>${escapeHtml(formatDate(mission.deleted_at))}</td>
                <td>
                  ${isOrganizationAdmin() ? `
                    <button class="um-resp-btn" data-restore-mission="${escapeHtml(mission.id)}" ${state.busyKey ? 'disabled' : ''}>
                      Restaurer
                    </button>
                  ` : '<span class="um-resp-muted">Lecture seule</span>'}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="5">La corbeille est vide.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderMissionHistory() {
    const rows = state.data.history.slice().sort((a, b) =>
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
    );

    return `
      <div class="um-resp-card">
        <h3>Historique des missions</h3>
        <p class="um-resp-muted">
          Journal des événements disponibles pour l'organisation active.
        </p>
        <table class="um-resp-table">
          <thead>
            <tr>
              <th>Événement</th>
              <th>Détail</th>
              <th>Mission</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((item) => `
              <tr>
                <td>${escapeHtml(item.event_type || item.action || '—')}</td>
                <td>${escapeHtml(item.description || item.details || item.comment || '—')}</td>
                <td>${escapeHtml(item.mission_id || '—')}</td>
                <td>${escapeHtml(formatDate(item.created_at))}</td>
              </tr>
            `).join('') || '<tr><td colspan="4">Aucun événement enregistré.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderTeam() {
    const missionId = state.selectedMissionId;

    const rows = state.data.assignments.filter(
      (item) =>
        !missionId ||
        item.mission_id === missionId
    );

    return `
      <div class="um-resp-card">
        <h3>Affecter un membre à la mission</h3>

        <form data-form="mission_assign">
          <div class="um-resp-row">
            <select name="user_id" required>
              <option value="">Sélectionner un membre</option>

              ${state.data.orgMembers
                .filter((member) => member.active !== false)
                .map((member) => `
                  <option value="${escapeHtml(member.user_id || member.id)}">
                    ${escapeHtml(
                      member.full_name ||
                      member.email ||
                      member.user_id ||
                      member.id
                    )}
                  </option>
                `).join('')}
            </select>

            <select name="assignment_role">
              ${optionList(MISSION_ROLES, 'member')}
            </select>
          </div>

          <button
            class="um-resp-btn"
            type="submit"
            ${state.busyKey ? 'disabled' : ''}
          >
            Affecter le membre
          </button>
        </form>
      </div>

      <div class="um-resp-card">
        <h3>Membres affectés</h3>

        <p class="um-resp-muted">
          « Retirer » désactive l’affectation et conserve son historique.
          « Supprimer définitivement » efface uniquement cette affectation.
        </p>

        <table class="um-resp-table">
          <thead>
            <tr>
              <th>Utilisateur</th>
              <th>Rôle</th>
              <th>Statut</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            ${
              rows.map((item) => `
                <tr>
                  <td>${escapeHtml(item.user_id || '—')}</td>

                  <td>
                    ${escapeHtml(item.assignment_role || item.role || '—')}
                  </td>

                  <td>
                    ${escapeHtml(
                      item.active === false ? 'Inactif' : 'Actif'
                    )}
                  </td>

                  <td>
                    ${
                      item.active === false
                        ? ''
                        : `
                          <button
                            class="um-resp-btn warn"
                            data-unassign="${escapeHtml(item.user_id || '')}"
                            ${state.busyKey ? 'disabled' : ''}
                          >
                            Retirer
                          </button>
                        `
                    }

                    <button
                      class="um-resp-btn sec"
                      data-delete-assignment="${escapeHtml(item.user_id || '')}"
                      ${state.busyKey ? 'disabled' : ''}
                    >
                      Supprimer définitivement
                    </button>
                  </td>
                </tr>
              `).join('') ||
              '<tr><td colspan="4">Aucune affectation.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;
  }

  function renderActivities() {
    const missionId = state.selectedMissionId;

    const rows = state.data.activities.filter(
      (item) =>
        !missionId ||
        item.mission_id === missionId
    );

    return `
      <div class="um-resp-card">
        <h3>Nouvelle activité</h3>

        <form data-form="activity_create">
          <div class="um-resp-row">
            <input name="title" placeholder="Titre de l'activité *" required />
            <input name="zone" placeholder="Zone d'intervention" />
            <input name="deliverable" placeholder="Livrable attendu" />
            <input name="expected_result" placeholder="Résultat attendu" />
            <input type="date" name="start_date" />
            <input type="date" name="due_date" />
          </div>

          <div class="um-resp-row">
            <select name="assigned_to">
              <option value="">Non affectée</option>

              ${state.data.orgMembers
                .filter((member) => member.active !== false)
                .map((member) => `
                  <option value="${escapeHtml(member.user_id || member.id)}">
                    ${escapeHtml(
                      member.full_name ||
                      member.email ||
                      member.user_id ||
                      member.id
                    )}
                  </option>
                `).join('')}
            </select>

            <select name="priority">
              ${optionList(ACTIVITY_PRIORITIES, 'normal')}
            </select>
          </div>

          <textarea
            name="description"
            rows="2"
            placeholder="Description de l'activité"
          ></textarea>

          <button class="um-resp-btn" type="submit">
            Ajouter l'activité
          </button>
        </form>
      </div>

      <div class="um-resp-card">
        <h3>Activités de la mission</h3>

        <table class="um-resp-table">
          <thead>
            <tr>
              <th>Activité</th>
              <th>Responsable</th>
              <th>Échéance</th>
              <th>Statut</th>
              <th>Avancement</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            ${
              rows.map((item) => `
                <tr>
                  <td>${escapeHtml(item.title || '')}</td>
                  <td>${escapeHtml(item.assigned_to || '—')}</td>
                  <td>${escapeHtml(formatDate(item.due_date))}</td>
                  <td>${escapeHtml(item.status || '')}</td>
                  <td>${escapeHtml(item.completion_rate ?? 0)}%</td>
                  <td>
                    <button
                      class="um-resp-btn sec"
                      data-edit-activity="${escapeHtml(item.id)}"
                    >
                      Avancement
                    </button>
                  </td>
                </tr>
              `).join('') ||
              '<tr><td colspan="6">Aucune activité.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;
  }

  function renderReports() {
    const missionId = state.selectedMissionId;

    const rows = state.data.reports.filter(
      (item) =>
        !missionId ||
        item.mission_id === missionId
    );

    return `
      <div class="um-resp-card">
        <h3>Rédiger ou enregistrer un rapport</h3>

        <form data-form="report_save">
          <div class="um-resp-row">
            <input name="title" placeholder="Titre du rapport *" required />

            <select name="status">
              <option value="draft">Enregistrer en brouillon</option>
              <option value="submitted">Soumettre pour validation</option>
            </select>
          </div>

          <textarea name="executive_summary" rows="3" placeholder="Résumé exécutif"></textarea>
          <textarea name="activities_completed" rows="3" placeholder="Activités réalisées"></textarea>
          <textarea name="results_obtained" rows="3" placeholder="Résultats obtenus"></textarea>
          <textarea name="difficulties" rows="3" placeholder="Difficultés rencontrées"></textarea>
          <textarea name="recommendations" rows="3" placeholder="Recommandations"></textarea>
          <textarea name="conclusion" rows="3" placeholder="Conclusion"></textarea>

          <button class="um-resp-btn" type="submit">
            Enregistrer le rapport
          </button>
        </form>
      </div>

      <div class="um-resp-card">
        <h3>Rapports enregistrés</h3>

        <table class="um-resp-table">
          <thead>
            <tr>
              <th>Titre</th>
              <th>Statut</th>
              <th>Date</th>
              <th>Validation</th>
            </tr>
          </thead>

          <tbody>
            ${
              rows.map((item) => `
                <tr>
                  <td>${escapeHtml(item.title || '')}</td>
                  <td>${escapeHtml(item.status || '')}</td>
                  <td>${escapeHtml(formatDate(item.created_at))}</td>

                  <td>
                    ${
                      item.status === 'submitted' &&
                      isOrganizationAdmin()
                        ? `
                          <button
                            class="um-resp-btn"
                            data-review-report="${escapeHtml(item.id)}"
                            data-decision="approve"
                          >Approuver</button>
                                    escapeHtml(state.notice.type)
        }">
          ${escapeHtml(state.notice.message)}
        </div>
      `
      : '';

    const errorHtml = state.error
      ? `
        <div class="um-resp-alert error">
          ${escapeHtml(state.error)}
        </div>
      `
      : '';

    return `
      ${renderStyles()}

      <div class="um-resp">
        <div class="um-resp-hdr">
          <div>
            <h2 style="margin:0;">
              Responsabilités et missions
              <small>v${MODULE_VERSION}</small>
            </h2>

            <small>
              Mission active :
              ${escapeHtml(activeMission?.title || 'Aucune')}
            </small>

            <br />

            <small class="um-resp-muted">
              ${
                state.cacheMeta.fromCache
                  ? 'Consultation du cache local'
                  : 'Données Supabase'
              }
            </small>
          </div>

          <button
            class="um-resp-btn sec"
            data-refresh
            ${state.loading ? 'disabled' : ''}
          >
            ${state.loading ? 'Chargement...' : 'Actualiser'}
          </button>
        </div>

        ${noticeHtml}
        ${errorHtml}

        <div class="um-resp-tabs">
          ${
            tabs.map(([id, label]) => `
              <button
                class="um-resp-tab ${
                  state.tab === id ? 'is-active' : ''
                }"
                data-tab="${escapeHtml(id)}"
              >
                ${escapeHtml(label)}
              </button>
            `).join('')
          }
        </div>

        ${bodyHtml}
      </div>
    `;
  }

  /* =========================================================================
     15. ÉVÉNEMENTS
     ========================================================================= */

  function bindEvents(container) {
    if (!container) return;

    if (container.dataset.umRespBound === '1') {
      return;
    }

    container.dataset.umRespBound = '1';

    container.addEventListener('click', (event) => {
      const target = event.target;

      if (!target || !target.closest) return;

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

      const selectButton = target.closest('[data-select-mission]');

      if (selectButton) {
        state.selectedMissionId =
          selectButton.dataset.selectMission;

        notify('Mission sélectionnée.', 'info');
        return;
      }

      const downloadButton = target.closest('[data-download]');

      if (downloadButton) {
        handleSignedDownload(downloadButton.dataset.download);
        return;
      }

      const deleteAssignmentButton =
        target.closest('[data-delete-assignment]');

      if (deleteAssignmentButton) {
        handleDeleteAssignment(
          deleteAssignmentButton.dataset.deleteAssignment
        );

        return;
      }

      const unassignButton = target.closest('[data-unassign]');

      if (unassignButton) {
        handleUnassignMember(
          unassignButton.dataset.unassign
        );

        return;
      }

      const workflowButton = target.closest('[data-wf]');

      if (workflowButton) {
        const commentInput =
          container.querySelector('[data-wf-comment]');

        handleWorkflowProcess(
          workflowButton.dataset.wf,
          workflowButton.dataset.wfAct,
          commentInput ? commentInput.value : ''
        );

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

      const editActivityButton =
        target.closest('[data-edit-activity]');

      if (editActivityButton) {
        const activity = state.data.activities.find(
          (item) =>
            item.id === editActivityButton.dataset.editActivity
        );

        if (!activity) return;

        const completion = window.prompt(
          'Nouveau taux d’avancement (0 à 100) :',
          String(activity.completion_rate ?? 0)
        );

        if (completion === null) return;

        const value = Number(completion);

        if (
          !Number.isFinite(value) ||
          value < 0 ||
          value > 100
        ) {
          notify(
            'Le taux doit être compris entre 0 et 100.',
            'error'
          );

          return;
        }

        const status = window.prompt(
          'Statut : pending, assigned, in_progress, completed, cancelled ou on_hold',
          activity.status || 'in_progress'
        );

        if (status === null) return;

        const form = document.createElement('form');

        form.innerHTML = `
          <input name="activity_id" value="${escapeHtml(activity.id)}">
          <input name="completion_rate" value="${value}">
          <input name="status" value="${escapeHtml(status)}">
          <input name="difficulties" value="">
          <input name="recommendations" value="">
        `;

        handleActivityUpdate(form);
        return;
      }
    });

    container.addEventListener('input', (event) => {
      const target = event.target;

      if (!target || !target.matches) return;

      if (target.matches('[data-filter="search"]')) {
        const position = target.selectionStart;

        state.search = target.value;

        rerender();

        const newInput = container.querySelector(
          '[data-filter="search"]'
        );

        if (newInput) {
          newInput.focus();

          try {
            newInput.setSelectionRange(position, position);
          } catch (_) {}
        }

        return;
      }

      if (target.matches('[data-catalog-search]')) {
        const position = target.selectionStart;

        state.catalogFilter = target.value;

        rerender();

        const newInput = container.querySelector(
          '[data-catalog-search]'
        );

        if (newInput) {
          newInput.focus();

          try {
            newInput.setSelectionRange(position, position);
          } catch (_) {}
        }
      }
    });

    container.addEventListener('change', (event) => {
      const target = event.target;

      if (!target || !target.matches) return;

      if (target.matches('[data-filter="status"]')) {
        state.statusFilter = target.value;
        rerender();
        return;
      }

      if (target.matches('[data-action-status]')) {
        const form = document.createElement('form');

        form.innerHTML = `
          <input
            name="action_item_id"
            value="${escapeHtml(target.dataset.actionStatus)}"
          >
          <input
            name="status"
            value="${escapeHtml(target.value)}"
          >
        `;

        handleActionItemUpdate(form);
      }
    });

    container.addEventListener('submit', (event) => {
      const form = event.target.closest('form[data-form]');

      if (!form) return;

      event.preventDefault();

      if (state.busyKey) {
        notify(
          'Une opération est déjà en cours.',
          'info'
        );

        return;
      }

      const type = form.dataset.form;

      switch (type) {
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

        case 'action_create':
          handleActionItemCreate(form);
          break;

        case 'document_upload':
          handleDocumentUpload(form);
          break;

        default:
          console.warn(
            '[responsabilites] Formulaire non reconnu :',
            type
          );
      }
    });
  }

  /* =========================================================================
     16. CHANGEMENT D'ORGANISATION
     ========================================================================= */

  function bindOrganizationListener() {
    if (organizationListenerBound) return;

    organizationListenerBound = true;

    window.addEventListener(
      'um:organizationChanged',
      () => {
        orgEpoch++;
        currentRenderToken++;

        clearOrganizationData();

        state.busyKey = null;
        state.error = null;

        state.notice = {
          message:
            'Organisation modifiée. Chargement des données...',
          type: 'info'
        };

        state.loading = true;

        rerender();

        loadAllData(false);
      }
    );
  }

  /* =========================================================================
     17. INITIALISATION ET ENREGISTREMENT DU MODULE
     ========================================================================= */

  function rerender() {
    if (!rootContainer) return;

    rootContainer.innerHTML = renderHtml();
  }

  async function render(container) {
    rootContainer = container;

    if (!rootContainer) return;

    bindEvents(rootContainer);
    bindOrganizationListener();

    const context = getOrganizationContext();
    const organization = resolveOrganization();
    const resolvedOrgId = resolveOrgId();

    state.data.user = resolveUser();

    state.data.organization =
      organization ||
      context.organization ||
      null;

    state.data.orgId =
      isValidUuid(resolvedOrgId)
        ? resolvedOrgId
        : null;

    rootContainer.innerHTML = renderHtml();

    await loadAllData(false);
  }

  window.UM = window.UM || {};
  window.UM.pages = window.UM.pages || {};

  window.UM.pages.responsabilites = {
    title: 'Responsabilités et missions',
    version: MODULE_VERSION,
    render
  };

  window.UM.responsibilityCatalog =
    RESPONSIBILITIES_CATALOG.map((item) => ({
      ...item
    }));

  console.info(
    `U-MEAL PRO : module Responsabilités v${MODULE_VERSION} chargé.`
  );

})();
