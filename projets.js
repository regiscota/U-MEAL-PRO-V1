
/* ============================================================
   U-MEAL PRO
   MODULE COMPLET DE GESTION DES PROJETS
   Version 2.2.2

   CORRECTIONS V2.2.2
   - Isolation organisationnelle renforcée
   - Protection contre les chargements asynchrones obsolètes
   - Vérification de l'organisation après chaque opération sensible
   - Vérification de l'appartenance des données au cache
   - Protection contre les suppressions accidentelles de financements
   - Confirmation avant suppression de bailleurs associés
   - Vérification des résultats des modifications et archivages
   - Protection contre les doubles soumissions
   - Conservation des anciens champs donor et funding_reference
   - Conservation du référentiel multi-bailleurs
   - Export CSV enrichi
   - Consultation hors connexion

   TABLES
   public.projects
   public.donors
   public.project_donors

   COMPATIBILITE
   - Supabase Auth
   - core.js 7.3+
   - app.js 5.9+
   ============================================================ */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error('[U-MEAL PRO] Core indisponible.');
    return;
  }

  UM.pages = UM.pages || {};

  const VERSION = '2.2.2';
  const TABLE = 'projects';
  const DONORS_TABLE = 'donors';
  const FUNDINGS_TABLE = 'project_donors';
  const CACHE_PREFIX = 'umeal_projects_cache_';

  const STATUSES = [
    { value: 'draft', label: 'Brouillon' },
    { value: 'planned', label: 'Planifié' },
    { value: 'ongoing', label: 'En cours' },
    { value: 'completed', label: 'Terminé' },
    { value: 'suspended', label: 'Suspendu' },
    { value: 'cancelled', label: 'Annulé' },
    { value: 'archived', label: 'Archivé' }
  ];

  const SECTORS = [
    'Humanitaire',
    'Agriculture',
    'Pêche et aquaculture',
    'Sécurité alimentaire',
    'Nutrition',
    'Santé',
    'Eau, hygiène et assainissement',
    'Éducation',
    'Protection',
    'Genre',
    'Environnement',
    'Gouvernance',
    'Cohésion sociale',
    'Développement économique',
    'Moyens d’existence',
    'Infrastructure',
    'Autre'
  ];

  const CURRENCIES = [
    'XAF', 'XOF', 'USD', 'EUR',
    'GBP', 'CDF', 'GNF', 'NGN'
  ];

  const FIELDS = [
    'id',
    'organization_id',
    'name',
    'code',
    'donor',
    'funding_reference',
    'description',
    'sector',
    'start_date',
    'end_date',
    'status',
    'created_by',
    'created_at',
    'objective',
    'budget_amount',
    'currency',
    'updated_at',
    'country',
    'region',
    'prefecture',
    'sub_prefecture',
    'locality',
    'location_description',
    'latitude',
    'longitude'
  ];

  let state = {
    projects: [],
    donors: [],
    fundings: [],
    organization: null,
    loadedOrganizationId: null,
    donorsLoaded: false,
    fundingsLoaded: false,
    canManage: false,
    online: navigator.onLine,
    search: '',
    statusFilter: 'all',
    sectorFilter: 'all',
    loading: false,
    error: null
  };

  let currentContainer = null;
  let renderSequence = 0;

  /* ============================================================
     1. OUTILS GENERAUX
     ============================================================ */

  function h(tag, attributes, ...children) {
    const node = document.createElement(tag);

    if (attributes) {
      Object.entries(attributes).forEach(([key, value]) => {
        if (value === null || value === undefined) return;

        if (key === 'className') {
          node.className = value;
        } else if (key === 'dataset') {
          Object.assign(node.dataset, value);
        } else if (key === 'style' && typeof value === 'object') {
          Object.assign(node.style, value);
        } else if (
          key.startsWith('on') &&
          typeof value === 'function'
        ) {
          node.addEventListener(key.slice(2), value);
        } else if (key in node && key !== 'list') {
          try {
            node[key] = value;
          } catch (_) {
            node.setAttribute(key, value);
          }
        } else {
          node.setAttribute(key, value);
        }
      });
    }

    children.flat(Infinity).forEach(child => {
      if (
        child === null ||
        child === undefined ||
        child === false
      ) {
        return;
      }

      if (child instanceof Node) {
        node.appendChild(child);
      } else {
        node.appendChild(
          document.createTextNode(String(child))
        );
      }
    });

    return node;
  }

  function notify(message, type = 'success') {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type);
    } else {
      alert(message);
    }
  }

  function getSupabase() {
    if (typeof UM.getSupabase !== 'function') {
      throw new Error('Connexion Supabase indisponible.');
    }

    const client = UM.getSupabase();

    if (!client) {
      throw new Error('Client Supabase introuvable.');
    }

    return client;
  }

  function getOrganization() {
    return typeof UM.organization === 'function'
      ? UM.organization()
      : null;
  }

  function getOrganizationId() {
    const organization = getOrganization();

    return organization && organization.id
      ? String(organization.id)
      : null;
  }

  function assertOrganization(expectedId) {
    const currentId = getOrganizationId();

    if (!expectedId || !currentId || currentId !== String(expectedId)) {
      throw new Error(
        'L’organisation active a changé. Opération interrompue pour protéger les données.'
      );
    }

    return currentId;
  }

  function escapeCSV(value) {
    const text = value === null || value === undefined
      ? ''
      : String(value);

    return '"' + text.replace(/"/g, '""') + '"';
  }

  function formatNumber(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) return '—';

    return new Intl.NumberFormat('fr-FR', {
      maximumFractionDigits: 2
    }).format(number);
  }

  function formatMoney(amount, currency = 'XAF') {
    if (
      amount === null ||
      amount === undefined ||
      amount === ''
    ) {
      return 'Non renseigné';
    }

    return formatNumber(amount) + ' ' + currency;
  }

  function formatDate(value) {
    if (!value) return '—';

    const date = new Date(value + 'T00:00:00');

    if (Number.isNaN(date.getTime())) return value;

    return new Intl.DateTimeFormat('fr-FR').format(date);
  }

  function statusLabel(status) {
    const item = STATUSES.find(item => item.value === status);

    return item ? item.label : status || 'Non défini';
  }

  function statusClass(status) {
    return {
      draft: 'draft',
      planned: 'planned',
      ongoing: 'ongoing',
      completed: 'completed',
      suspended: 'suspended',
      cancelled: 'cancelled',
      archived: 'archived'
    }[status] || 'draft';
  }

  function safeText(value) {
    return value === null ||
      value === undefined ||
      value === ''
      ? 'Non renseigné'
      : String(value);
  }

  function cacheKey(orgId = getOrganizationId()) {
    if (!orgId) {
      throw new Error('Organisation introuvable pour le cache.');
    }

    return CACHE_PREFIX + orgId;
  }

  function getProjectFundings(projectId) {
    return state.fundings.filter(
      item => item.project_id === projectId
    );
  }

  function getDonorName(donorId) {
    const donor = state.donors.find(
      item => item.id === donorId
    );

    return donor ? donor.name : 'Bailleur inconnu';
  }

  function getProjectDonorNames(project) {
    const fundings = getProjectFundings(project.id);

    if (fundings.length) {
      return fundings
        .map(item => getDonorName(item.donor_id))
        .join(', ');
    }

    return project.donor || '—';
  }

  function resetOrganizationData(orgId) {
    state.projects = [];
    state.donors = [];
    state.fundings = [];
    state.donorsLoaded = false;
    state.fundingsLoaded = false;
    state.loadedOrganizationId = orgId;
    state.organization = getOrganization();
    state.canManage = false;
  }

  function ensureOrganizationState(orgId) {
    assertOrganization(orgId);

    if (state.loadedOrganizationId !== orgId) {
      resetOrganizationData(orgId);
    }
  }

  function isValidDateRange(start, end) {
    return !start || !end || end >= start;
  }

  /* ============================================================
     2. STYLE DU MODULE
     ============================================================ */

  function installStyles() {
    if (document.getElementById('umeal-projects-style')) return;

    const style = h('style', {
      id: 'umeal-projects-style'
    });

    style.textContent = `
      .umeal-projects {
        width:100%;
        color:#303030;
        font-family:inherit;
      }
      .umeal-projects * { box-sizing:border-box; }
      .up-header {
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:15px;
        flex-wrap:wrap;
        margin-bottom:22px;
      }
      .up-title {
        color:#356B35;
        font-size:25px;
        font-weight:750;
        margin:0;
      }
      .up-description {
        color:#777;
        font-size:14px;
        margin-top:7px;
      }
      .up-actions {
        display:flex;
        flex-wrap:wrap;
        gap:9px;
      }
      .up-btn {
        border:none;
        border-radius:8px;
        padding:11px 15px;
        font-size:13px;
        font-weight:650;
        cursor:pointer;
        transition:.2s;
      }
      .up-btn:disabled {
        opacity:.55;
        cursor:not-allowed;
      }
      .up-primary { background:#356B35;color:#fff; }
      .up-primary:hover { background:#285528; }
      .up-secondary { background:#f0f3f0;color:#356B35; }
      .up-brown { background:#79502F;color:white; }
      .up-burgundy { background:#713C45;color:white; }
      .up-stats {
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(160px,1fr));
        gap:13px;
        margin-bottom:22px;
      }
      .up-stat {
        background:white;
        border:1px solid #e8e8e8;
        border-left:4px solid #356B35;
        border-radius:10px;
        padding:16px;
        box-shadow:0 2px 7px rgba(0,0,0,.035);
      }
      .up-stat-label { font-size:12px;color:#777; }
      .up-stat-value {
        color:#356B35;
        font-size:25px;
        font-weight:750;
        margin-top:8px;
      }
      .up-stat-small { color:#888;font-size:11px;margin-top:5px; }
      .up-card {
        background:white;
        border:1px solid #e8e8e8;
        border-radius:11px;
        padding:18px;
        margin-bottom:18px;
        box-shadow:0 2px 8px rgba(0,0,0,.035);
      }
      .up-card h3 { color:#356B35;font-size:16px;margin:0 0 15px; }
      .up-filters {
        display:grid;
        grid-template-columns:minmax(180px,2fr) repeat(2,minmax(140px,1fr));
        gap:10px;
        margin-bottom:17px;
      }
      .up-input,.up-select,.up-textarea {
        width:100%;
        border:1px solid #d9d9d9;
        border-radius:7px;
        padding:11px;
        font-size:13px;
        background:white;
        color:#333;
      }
      .up-textarea { min-height:90px;resize:vertical; }
      .up-input:focus,.up-select:focus,.up-textarea:focus {
        outline:2px solid rgba(53,107,53,.15);
        border-color:#356B35;
      }
      .up-table-wrap { width:100%;overflow-x:auto; }
      .up-table {
        width:100%;
        min-width:900px;
        border-collapse:collapse;
        font-size:12px;
      }
      .up-table th {
        padding:12px;
        background:#356B35;
        color:white;
        text-align:left;
        white-space:nowrap;
      }
      .up-table td {
        padding:12px;
        border-bottom:1px solid #eee;
        vertical-align:middle;
      }
      .up-table tr:hover td { background:#f7faf7; }
      .up-project-name { font-weight:700;color:#356B35; }
      .up-project-code { color:#888;font-size:11px;margin-top:4px; }
      .up-badge {
        display:inline-block;
        padding:5px 9px;
        border-radius:20px;
        font-size:10px;
        font-weight:700;
        white-space:nowrap;
      }
      .up-badge.ongoing { background:#e4f3e5;color:#28622c; }
      .up-badge.completed { background:#dcecf9;color:#24547a; }
      .up-badge.planned { background:#fff1d9;color:#875d15; }
      .up-badge.draft { background:#eee;color:#666; }
      .up-badge.suspended { background:#fce7e7;color:#9b3030; }
      .up-badge.cancelled,.up-badge.archived {
        background:#eee1e4;color:#713C45;
      }
      .up-row-actions { display:flex;gap:6px;flex-wrap:wrap; }
      .up-mini-btn {
        border:1px solid #ddd;
        border-radius:6px;
        background:white;
        color:#444;
        padding:7px 9px;
        font-size:11px;
        cursor:pointer;
      }
      .up-mini-btn:hover { border-color:#356B35;color:#356B35; }
      .up-empty { text-align:center;color:#777;padding:30px 15px; }
      .up-online {
        padding:10px 13px;
        border-radius:7px;
        font-size:12px;
        margin-bottom:15px;
      }
      .up-online.online { background:#e9f5e9;color:#356B35; }
      .up-online.offline { background:#fff0df;color:#895a1e; }
      .up-overlay {
        position:fixed;
        inset:0;
        z-index:99999;
        display:flex;
        justify-content:center;
        align-items:center;
        padding:15px;
        background:rgba(0,0,0,.55);
      }
      .up-modal {
        background:white;
        width:100%;
        max-width:900px;
        max-height:92vh;
        overflow-y:auto;
        border-radius:13px;
        padding:22px;
        box-shadow:0 12px 40px rgba(0,0,0,.2);
      }
      .up-modal h3 { color:#356B35;margin:0 0 18px;font-size:19px; }
      .up-form-grid {
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:14px;
      }
      .up-field { display:flex;flex-direction:column;gap:6px; }
      .up-field.full { grid-column:1/-1; }
      .up-field label { color:#555;font-size:12px;font-weight:650; }
      .up-required { color:#b42c36; }
      .up-modal-actions {
        display:flex;
        justify-content:flex-end;
        gap:9px;
        flex-wrap:wrap;
        margin-top:22px;
      }
      .up-detail-grid {
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:13px;
      }
      .up-detail-item {
        background:#f8faf8;
        padding:12px;
        border-radius:7px;
        overflow-wrap:anywhere;
      }
      .up-detail-label {
        display:block;color:#888;font-size:11px;margin-bottom:6px;
      }
      .up-detail-value { font-size:13px;font-weight:600; }
      .up-funding-box {
        border:1px solid #e2e9e2;
        border-radius:9px;
        padding:13px;
        margin-top:10px;
        background:#fbfdfb;
      }
      .up-funding-header {
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:8px;
        margin-bottom:10px;
      }
      .up-funding-title { color:#356B35;font-weight:700;font-size:13px; }
      .up-funding-grid {
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:10px;
      }
      .up-funding-grid .up-field label { font-size:11px; }
      .up-section-title {
        grid-column:1/-1;
        color:#356B35;
        font-size:14px;
        font-weight:750;
        border-bottom:1px solid #e8eee8;
        padding-bottom:8px;
        margin-top:8px;
      }
      .up-help { color:#777;font-size:11px;line-height:1.5; }
      @media(max-width:650px) {
        .up-filters,.up-form-grid,.up-detail-grid,.up-funding-grid {
          grid-template-columns:1fr;
        }
        .up-title { font-size:21px; }
        .up-modal { padding:16px; }
        .up-header { align-items:flex-start; }
        .up-field.full,.up-section-title { grid-column:auto; }
      }
    `;

    document.head.appendChild(style);
  }

  /* ============================================================
     3. PERMISSIONS
     ============================================================ */

  async function checkPermissions(expectedOrgId) {
    const orgId = expectedOrgId || getOrganizationId();

    assertOrganization(orgId);

    if (
      typeof UM.isSuper === 'function' &&
      UM.isSuper()
    ) {
      assertOrganization(orgId);
      return true;
    }

    const client = getSupabase();

    const { data: authData, error: authError } =
      await client.auth.getUser();

    assertOrganization(orgId);

    if (
      authError ||
      !authData ||
      !authData.user
    ) {
      return false;
    }

    const { data, error } = await client
      .from('organization_members')
      .select('role')
      .eq('organization_id', orgId)
      .eq('user_id', authData.user.id)
      .maybeSingle();

    assertOrganization(orgId);

    if (error) {
      console.warn(
        '[U-MEAL PRO] Vérification des droits :',
        error.message
      );

      return false;
    }

    return Boolean(data && data.role === 'org_admin');
  }

  /* ============================================================
     4. NORMALISATION
     ============================================================ */

  function normalizeProject(project) {
    const normalized = {};

    FIELDS.forEach(field => {
      normalized[field] = project[field] ?? null;
    });

    normalized.status = normalized.status || 'draft';
    normalized.currency = normalized.currency || 'XAF';
    normalized.name = normalized.name || '';

    return normalized;
  }

  function filterOrganizationRows(rows, orgId) {
    return (rows || []).filter(
      row => String(row.organization_id) === String(orgId)
    );
  }

  /* ============================================================
     5. CACHE LOCAL
     ============================================================ */

  function saveCache(projects, orgId = getOrganizationId()) {
    assertOrganization(orgId);

    const safeProjects = filterOrganizationRows(
      projects,
      orgId
    );

    try {
      localStorage.setItem(
        cacheKey(orgId),
        JSON.stringify({
          organization_id: orgId,
          saved_at: new Date().toISOString(),
          projects: safeProjects
        })
      );
    } catch (error) {
      console.warn(
        '[U-MEAL PRO] Cache local indisponible.',
        error
      );
    }
  }

  function readCache(orgId = getOrganizationId()) {
    if (!orgId) return null;

    try {
      const raw = localStorage.getItem(cacheKey(orgId));

      if (!raw) return null;

      const parsed = JSON.parse(raw);

      if (
        !parsed ||
        String(parsed.organization_id) !== String(orgId) ||
        !Array.isArray(parsed.projects)
      ) {
        return null;
      }

      const projects = filterOrganizationRows(
        parsed.projects,
        orgId
      );

      if (projects.length !== parsed.projects.length) {
        return null;
      }

      return projects.map(normalizeProject);

    } catch (_) {
      return null;
    }
  }

  /* ============================================================
     6. CHARGEMENT DES PROJETS ET BAILLEURS
     ============================================================ */

  async function loadProjects() {
    const orgId = getOrganizationId();

    if (!orgId) {
      throw new Error(
        'Sélectionnez une organisation avant de consulter les projets.'
      );
    }

    ensureOrganizationState(orgId);

    if (!navigator.onLine) {
      const cached = readCache(orgId);

      assertOrganization(orgId);

      if (cached) {
        state.projects = cached;
        state.donors = [];
        state.fundings = [];
        state.donorsLoaded = false;
        state.fundingsLoaded = false;
        state.online = false;

        return state.projects;
      }

      throw new Error(
        'Aucune connexion Internet et aucun cache de projets disponible pour cette organisation.'
      );
    }

    const client = getSupabase();

    const { data, error } = await client
      .from(TABLE)
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false });

    assertOrganization(orgId);

    if (error) {
      const cached = readCache(orgId);

      assertOrganization(orgId);

      if (cached) {
        state.projects = cached;
        state.donors = [];
        state.fundings = [];
        state.donorsLoaded = false;
        state.fundingsLoaded = false;
        state.online = false;

        return state.projects;
      }

      throw error;
    }

    const safeProjects = filterOrganizationRows(
      data,
      orgId
    );

    if (safeProjects.length !== (data || []).length) {
      throw new Error(
        'Certaines données reçues ne correspondent pas à l’organisation active.'
      );
    }

    state.projects = safeProjects.map(normalizeProject);
    state.online = true;

    saveCache(state.projects, orgId);

    assertOrganization(orgId);

    try {
      await loadDonors(orgId);
    } catch (error) {
      assertOrganization(orgId);

      console.warn(
        '[U-MEAL PRO] Bailleurs indisponibles :',
        error.message
      );
    }

    assertOrganization(orgId);

    try {
      await loadFundings(orgId);
    } catch (error) {
      assertOrganization(orgId);

      console.warn(
        '[U-MEAL PRO] Financements indisponibles :',
        error.message
      );
    }

    assertOrganization(orgId);

    return state.projects;
  }

  async function loadDonors(expectedOrgId) {
    const orgId = expectedOrgId || getOrganizationId();

    assertOrganization(orgId);

    const client = getSupabase();

    const { data, error } = await client
      .from(DONORS_TABLE)
      .select('*')
      .eq('organization_id', orgId)
      .order('name', { ascending: true });

    assertOrganization(orgId);

    if (error) {
      state.donorsLoaded = false;
      throw error;
    }

    const safeDonors = filterOrganizationRows(
      data,
      orgId
    );

    if (safeDonors.length !== (data || []).length) {
      throw new Error(
        'Données de bailleurs provenant d’une organisation incorrecte.'
      );
    }

    state.donors = safeDonors;
    state.donorsLoaded = true;

    return state.donors;
  }

  async function loadFundings(expectedOrgId) {
    const orgId = expectedOrgId || getOrganizationId();

    assertOrganization(orgId);

    const client = getSupabase();

    const { data, error } = await client
      .from(FUNDINGS_TABLE)
      .select('*')
      .eq('organization_id', orgId);

    assertOrganization(orgId);

    if (error) {
      state.fundingsLoaded = false;
      throw error;
    }

    const safeFundings = filterOrganizationRows(
      data,
      orgId
    );

    if (safeFundings.length !== (data || []).length) {
      throw new Error(
        'Données de financement provenant d’une organisation incorrecte.'
      );
    }

    state.fundings = safeFundings;
    state.fundingsLoaded = true;

    return state.fundings;
  }

  /* ============================================================
     7. CHAMPS DE FORMULAIRE
     ============================================================ */

  function field(label, name, options = {}) {
    const wrapper = h('div', {
      className: 'up-field ' + (options.full ? 'full' : '')
    });

    wrapper.appendChild(
      h(
        'label',
        { htmlFor: 'up-' + name },
        label,
        options.required
          ? h('span', { className: 'up-required' }, ' *')
          : null
      )
    );

    let input;

    if (options.type === 'textarea') {
      input = h('textarea', {
        id: 'up-' + name,
        name,
        className: 'up-textarea',
        required: Boolean(options.required),
        rows: options.rows || 3
      });

    } else if (options.type === 'select') {
      input = h('select', {
        id: 'up-' + name,
        name,
        className: 'up-select',
        required: Boolean(options.required)
      });

      input.appendChild(
        h('option', { value: '' }, 'Sélectionner...')
      );

      (options.options || []).forEach(option => {
        const value = typeof option === 'string'
          ? option
          : option.value;

        const text = typeof option === 'string'
          ? option
          : option.label;

        input.appendChild(
          h('option', { value }, text)
        );
      });

    } else {
      input = h('input', {
        id: 'up-' + name,
        name,
        type: options.type || 'text',
        className: 'up-input',
        required: Boolean(options.required),
        step: options.step || undefined,
        min: options.min !== undefined
          ? options.min
          : undefined,
        placeholder: options.placeholder || ''
      });
    }

    wrapper.appendChild(input);

    return wrapper;
  }

  /* ============================================================
     8. REFERENTIEL DES BAILLEURS
     ============================================================ */

  async function createDonor(name) {
    const cleanName = String(name || '').trim();

    if (!cleanName) {
      throw new Error('Le nom du bailleur est obligatoire.');
    }

    const orgId = getOrganizationId();

    assertOrganization(orgId);

    if (!navigator.onLine) {
      throw new Error(
        'Une connexion Internet est nécessaire pour créer un bailleur.'
      );
    }

    if (!state.donorsLoaded) {
      await loadDonors(orgId);
    }

    assertOrganization(orgId);

    const existing = state.donors.find(
      donor =>
        donor.name.trim().toLowerCase() ===
        cleanName.toLowerCase()
    );

    if (existing) return existing;

    const client = getSupabase();

    const { data: authData, error: authError } =
      await client.auth.getUser();

    assertOrganization(orgId);

    if (authError) throw authError;

    if (!authData || !authData.user) {
      throw new Error('Session utilisateur expirée.');
    }

    const payload = {
      organization_id: orgId,
      name: cleanName,
      created_by: authData.user.id,
      status: 'active'
    };

    const { data, error } = await client
      .from(DONORS_TABLE)
      .insert(payload)
      .select('*')
      .single();

    assertOrganization(orgId);

    if (error) throw error;

    if (
      !data ||
      String(data.organization_id) !== String(orgId)
    ) {
      throw new Error(
        'Le bailleur créé ne correspond pas à l’organisation active.'
      );
    }

    state.donors.push(data);

    state.donors.sort(
      (a, b) => a.name.localeCompare(b.name, 'fr')
    );

    return data;
  }

  /* ============================================================
     9. LIGNES DE FINANCEMENT
     ============================================================ */

  function createFundingRow(funding = null) {
    const box = h('div', {
      className: 'up-funding-box'
    });

    const header = h('div', {
      className: 'up-funding-header'
    });

    header.appendChild(
      h(
        'span',
        { className: 'up-funding-title' },
        'Bailleur et financement'
      )
    );

    const remove = h('button', {
      type: 'button',
      className: 'up-mini-btn'
    }, 'Retirer');

    header.appendChild(remove);
    box.appendChild(header);

    const grid = h('div', {
      className: 'up-funding-grid'
    });

    const donorField = h('div', {
      className: 'up-field'
    });

    donorField.appendChild(
      h('label', null, 'Bailleur de fonds')
    );

    const donorSelect = h('select', {
      className: 'up-select',
      dataset: { role: 'donor' },
      required: true
    });

    donorSelect.appendChild(
      h('option', { value: '' }, 'Sélectionner un bailleur...')
    );

    state.donors.forEach(donor => {
      donorSelect.appendChild(
        h('option', { value: donor.id }, donor.name)
      );
    });

    donorField.appendChild(donorSelect);
    grid.appendChild(donorField);

    const amountField = h('div', {
      className: 'up-field'
    });

    amountField.appendChild(
      h('label', null, 'Montant du financement')
    );

    const amount = h('input', {
      type: 'number',
      min: '0',
      step: '0.01',
      className: 'up-input',
      placeholder: 'Montant',
      dataset: { role: 'amount' }
    });

    amountField.appendChild(amount);
    grid.appendChild(amountField);

    const currencyField = h('div', {
      className: 'up-field'
    });

    currencyField.appendChild(
      h('label', null, 'Devise')
    );

    const currency = h('select', {
      className: 'up-select',
      dataset: { role: 'currency' }
    });

    CURRENCIES.forEach(code => {
      currency.appendChild(
        h('option', { value: code }, code)
      );
    });

    currencyField.appendChild(currency);
    grid.appendChild(currencyField);

    const referenceField = h('div', {
      className: 'up-field'
    });

    referenceField.appendChild(
      h('label', null, 'Référence de financement')
    );

    const reference = h('input', {
      type: 'text',
      className: 'up-input',
      placeholder: 'Référence / convention',
      dataset: { role: 'reference' }
    });

    referenceField.appendChild(reference);
    grid.appendChild(referenceField);

    const startField = h('div', {
      className: 'up-field'
    });

    startField.appendChild(
      h('label', null, 'Début du financement')
    );

    const start = h('input', {
      type: 'date',
      className: 'up-input',
      dataset: { role: 'start' }
    });

    startField.appendChild(start);
    grid.appendChild(startField);

    const endField = h('div', {
      className: 'up-field'
    });

    endField.appendChild(
      h('label', null, 'Fin du financement')
    );

    const end = h('input', {
      type: 'date',
      className: 'up-input',
      dataset: { role: 'end' }
    });

    endField.appendChild(end);
    grid.appendChild(endField);

    const notesField = h('div', {
      className: 'up-field'
    });

    notesField.appendChild(
      h('label', null, 'Notes sur le financement')
    );

    const notes = h('textarea', {
      className: 'up-textarea',
      rows: 2,
      dataset: { role: 'notes' }
    });

    notesField.appendChild(notes);
    grid.appendChild(notesField);

    box.appendChild(grid);

    if (funding) {
      donorSelect.value = funding.donor_id || '';
      amount.value = funding.funding_amount ?? '';
      currency.value = funding.currency || 'XAF';
      reference.value = funding.funding_reference || '';
      start.value = funding.start_date || '';
      end.value = funding.end_date || '';
      notes.value = funding.notes || '';

      if (funding.id) {
        box.dataset.fundingId = funding.id;
      }
    } else {
      currency.value = 'XAF';
    }

    remove.addEventListener('click', () => {
      const fundingId = box.dataset.fundingId;

      if (fundingId) {
        const confirmed = confirm(
          'Retirer ce financement de la liste ?\n\n' +
          'La suppression sera appliquée dans la base de données uniquement après confirmation de l’enregistrement du projet.'
        );

        if (!confirmed) return;
      }

      box.remove();
    });

    return box;
  }

  function readFundingRows(container) {
    return Array.from(
      container.querySelectorAll('.up-funding-box')
    ).map(box => {
      const value = role => {
        const input = box.querySelector(
          '[data-role="' + role + '"]'
        );

        return input ? input.value.trim() : '';
      };

      const row = {
        id: box.dataset.fundingId || null,
        donor_id: value('donor'),
        funding_amount: value('amount') === ''
          ? null
          : Number(value('amount')),
        currency: value('currency') || 'XAF',
        funding_reference: value('reference') || null,
        start_date: value('start') || null,
        end_date: value('end') || null,
        notes: value('notes') || null
      };

      const hasOtherData = Boolean(
        row.funding_amount !== null ||
        row.funding_reference ||
        row.start_date ||
        row.end_date ||
        row.notes
      );

      if (!row.donor_id && hasOtherData) {
        throw new Error(
          'Sélectionnez un bailleur pour chaque ligne de financement renseignée.'
        );
      }

      if (
        row.funding_amount !== null &&
        (
          !Number.isFinite(row.funding_amount) ||
          row.funding_amount < 0
        )
      ) {
        throw new Error(
          'Un montant de financement est invalide.'
        );
      }

      if (!isValidDateRange(row.start_date, row.end_date)) {
        throw new Error(
          'La fin d’un financement ne peut pas précéder son début.'
        );
      }

      return row;
    });
  }

  /* ============================================================
     10. SYNCHRONISATION DES FINANCEMENTS
     ============================================================ */

  async function saveProjectFundings(
    projectId,
    rows,
    expectedOrgId
  ) {
    const orgId = expectedOrgId || getOrganizationId();

    assertOrganization(orgId);

    if (!projectId || !orgId) {
      throw new Error(
        'Projet ou organisation introuvable.'
      );
    }

    const client = getSupabase();

    // Lecture obligatoire avant toute opération de suppression.
    await loadFundings(orgId);

    assertOrganization(orgId);

    const validRows = rows.filter(row => row.donor_id);

    const seenDonors = new Set();

    for (const row of validRows) {
      if (seenDonors.has(row.donor_id)) {
        throw new Error(
          'Un même bailleur ne peut pas être ajouté deux fois au même projet.'
        );
      }

      seenDonors.add(row.donor_id);

      const donorExists = state.donors.some(
        donor =>
          donor.id === row.donor_id &&
          String(donor.organization_id) === String(orgId)
      );

      if (!donorExists) {
        throw new Error(
          'Un bailleur sélectionné est introuvable dans cette organisation.'
        );
      }
    }

    const previous = getProjectFundings(projectId);

    // Contrôle de toutes les associations existantes.
    if (
      previous.some(item =>
        item.project_id !== projectId ||
        String(item.organization_id) !== String(orgId)
      )
    ) {
      throw new Error(
        'Une association de financement ne correspond pas au projet actif.'
      );
    }

    const retainedIds = [];

    const { data: authData, error: authError } =
      await client.auth.getUser();

    assertOrganization(orgId);

    if (authError) throw authError;

    const userId = authData && authData.user
      ? authData.user.id
      : null;

    for (const row of validRows) {
      assertOrganization(orgId);

      const payload = {
        organization_id: orgId,
        project_id: projectId,
        donor_id: row.donor_id,
        funding_amount: row.funding_amount,
        currency: row.currency || 'XAF',
        funding_reference: row.funding_reference,
        start_date: row.start_date,
        end_date: row.end_date,
        notes: row.notes
      };

      if (row.id) {
        const old = previous.find(
          item => item.id === row.id
        );

        if (
          !old ||
          old.project_id !== projectId ||
          String(old.organization_id) !== String(orgId)
        ) {
          throw new Error(
            'Un financement existant est introuvable. Rechargez le module.'
          );
        }

        const { data, error } = await client
          .from(FUNDINGS_TABLE)
          .update(payload)
          .eq('id', row.id)
          .eq('organization_id', orgId)
          .eq('project_id', projectId)
          .select('id')
          .maybeSingle();

        assertOrganization(orgId);

        if (error) throw error;

        if (!data || data.id !== row.id) {
          throw new Error(
            'La modification du financement n’a pas été confirmée.'
          );
        }

        retainedIds.push(row.id);

      } else {
        payload.created_by = userId;

        const { data, error } = await client
          .from(FUNDINGS_TABLE)
          .insert(payload)
          .select('id')
          .single();

        assertOrganization(orgId);

        if (error) throw error;

        if (!data || !data.id) {
          throw new Error(
            'La création du financement n’a pas été confirmée.'
          );
        }

        retainedIds.push(data.id);
      }
    }

    assertOrganization(orgId);

    const removed = previous.filter(
      item => !retainedIds.includes(item.id)
    );

    if (removed.length) {
      const confirmed = confirm(
        'Vous allez supprimer ' + removed.length +
        ' association(s) de financement de ce projet.\n\n' +
        'Cette opération est définitive dans la base de données.\n\n' +
        'Confirmez-vous la suppression ?'
      );

      if (!confirmed) {
        throw new Error(
          'Suppression des financements annulée. Aucun financement existant n’a été supprimé.'
        );
      }

      assertOrganization(orgId);

      const removedIds = removed.map(item => item.id);

      const { data, error } = await client
        .from(FUNDINGS_TABLE)
        .delete()
        .eq('organization_id', orgId)
        .eq('project_id', projectId)
        .in('id', removedIds)
        .select('id');

      assertOrganization(orgId);

      if (error) throw error;

      const deletedIds = (data || []).map(item => item.id);

      if (
        deletedIds.length !== removedIds.length ||
        removedIds.some(id => !deletedIds.includes(id))
      ) {
        throw new Error(
          'La suppression des financements n’a pas été entièrement confirmée.'
        );
      }
    }

    await loadFundings(orgId);

    assertOrganization(orgId);

    return true;
  }

  /* ============================================================
     11. FORMULAIRE PROJET
     ============================================================ */

  async function openProjectForm(project = null) {
    if (!state.canManage) {
      notify(
        'Vous ne disposez pas des droits nécessaires.',
        'warning'
      );
      return;
    }

    if (!navigator.onLine) {
      notify(
        'Une connexion Internet est nécessaire pour enregistrer un projet.',
        'warning'
      );
      return;
    }

    const orgId = getOrganizationId();

    assertOrganization(orgId);

    const editing = Boolean(project);

    try {
      await loadDonors(orgId);

      assertOrganization(orgId);

      if (editing) {
        await loadFundings(orgId);

        assertOrganization(orgId);

        const currentProject = state.projects.find(
          item =>
            item.id === project.id &&
            String(item.organization_id) === String(orgId)
        );

        if (!currentProject) {
          throw new Error(
            'Ce projet n’appartient plus à l’organisation active.'
          );
        }
      }

    } catch (error) {
      notify(
        error.message ||
          'Impossible de charger les bailleurs et financements.',
        'error'
      );

      return;
    }

    const overlay = h('div', {
      className: 'up-overlay'
    });

    const modal = h('div', {
      className: 'up-modal'
    });

    modal.appendChild(
      h(
        'h3',
        null,
        editing
          ? 'Modifier le projet'
          : 'Créer un nouveau projet'
      )
    );

    const form = h('form', {
      className: 'up-form-grid'
    });

    const section = title => h(
      'div',
      { className: 'up-section-title' },
      title
    );

    const controls = [
      section('Identification du projet'),

      field('Nom du projet', 'name', {
        required: true,
        full: true
      }),

      field('Code du projet', 'code'),

      field('Secteur d’intervention', 'sector', {
        type: 'select',
        options: SECTORS
      }),

      field('Date de début', 'start_date', {
        type: 'date'
      }),

      field('Date de fin', 'end_date', {
        type: 'date'
      }),

      field('Statut', 'status', {
        type: 'select',
        required: true,
        options: STATUSES.map(item => ({
          value: item.value,
          label: item.label
        }))
      }),

      field('Budget prévisionnel global', 'budget_amount', {
        type: 'number',
        min: 0,
        step: '0.01'
      }),

      field('Devise du budget global', 'currency', {
        type: 'select',
        options: CURRENCIES
      }),

      section('Objectifs et description'),

      field('Objectif général', 'objective', {
        type: 'textarea',
        full: true
      }),

      field('Description du projet', 'description', {
        type: 'textarea',
        full: true
      }),

      section('Localisation administrative'),

      field('Pays', 'country'),
      field('Région', 'region'),
      field('Préfecture', 'prefecture'),
      field('Sous-préfecture', 'sub_prefecture'),
      field('Localité', 'locality'),

      field('Description de la localisation', 'location_description', {
        type: 'textarea',
        full: true
      }),

      field('Latitude GPS', 'latitude', {
        type: 'number',
        step: 'any'
      }),

      field('Longitude GPS', 'longitude', {
        type: 'number',
        step: 'any'
      })
    ];

    controls.forEach(control => {
      form.appendChild(control);
    });

    form.appendChild(
      section('Bailleurs et financements')
    );

    const fundingContainer = h('div', {
      className: 'up-field full'
    });

    fundingContainer.appendChild(
      h('p', {
        className: 'up-help'
      },
        'Ajoutez un ou plusieurs bailleurs. Chaque ligne possède son propre montant, sa devise, sa référence et sa période de financement. Le budget global du projet reste indépendant.'
      )
    );

    const fundingRows = h('div');

    const existingFundings = editing
      ? getProjectFundings(project.id)
      : [];

    if (existingFundings.length) {
      existingFundings.forEach(item => {
        fundingRows.appendChild(
          createFundingRow(item)
        );
      });

    } else if (editing && project.donor) {
      const legacyDonor = state.donors.find(
        item =>
          item.name.trim().toLowerCase() ===
          project.donor.trim().toLowerCase()
      );

      if (legacyDonor) {
        fundingRows.appendChild(
          createFundingRow({
            donor_id: legacyDonor.id,
            funding_reference: project.funding_reference,
            currency: project.currency || 'XAF'
          })
        );
      }
    }

    fundingContainer.appendChild(fundingRows);

    const fundingActions = h('div', {
      style: {
        display: 'flex',
        flexWrap: 'wrap',
        gap: '8px',
        marginTop: '10px'
      }
    });

    const addFunding = h('button', {
      type: 'button',
      className: 'up-btn up-secondary'
    }, '+ Ajouter un bailleur');

    const addNewDonor = h('button', {
      type: 'button',
      className: 'up-btn up-brown'
    }, '+ Créer un bailleur');

    fundingActions.append(
      addFunding,
      addNewDonor
    );

    fundingContainer.appendChild(fundingActions);
    form.appendChild(fundingContainer);

    addFunding.addEventListener('click', () => {
      fundingRows.appendChild(
        createFundingRow()
      );
    });

    addNewDonor.addEventListener('click', async () => {
      const name = prompt(
        'Nom du nouveau bailleur de fonds :'
      );

      if (!name || !name.trim()) return;

      try {
        assertOrganization(orgId);

        const donor = await createDonor(name);

        assertOrganization(orgId);

        fundingRows.appendChild(
          createFundingRow({
            donor_id: donor.id,
            currency: 'XAF'
          })
        );

        notify('Bailleur ajouté au référentiel.');

      } catch (error) {
        notify(
          error.message ||
            'Impossible de créer le bailleur.',
          'error'
        );
      }
    });

    const actions = h('div', {
      className: 'up-modal-actions full'
    });

    const cancel = h('button', {
      type: 'button',
      className: 'up-btn up-secondary'
    }, 'Annuler');

    const save = h('button', {
      type: 'submit',
      className: 'up-btn up-primary'
    },
      editing
        ? 'Enregistrer les modifications'
        : 'Créer le projet'
    );

    actions.append(cancel, save);
    form.appendChild(actions);

    modal.appendChild(form);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    if (editing) {
      FIELDS.forEach(name => {
        const input = form.elements.namedItem(name);

        if (
          input &&
          project[name] !== null &&
          project[name] !== undefined
        ) {
          input.value = project[name];
        }
      });

    } else {
      form.elements.namedItem('status').value = 'draft';
      form.elements.namedItem('currency').value = 'XAF';
    }

    let submitting = false;

    function close() {
      overlay.remove();
    }

    cancel.addEventListener('click', close);

    overlay.addEventListener('click', event => {
      if (event.target === overlay) {
        close();
      }
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();

      if (submitting) return;

      submitting = true;
      save.disabled = true;
      save.textContent = 'Enregistrement...';

      try {
        assertOrganization(orgId);

        if (!navigator.onLine) {
          throw new Error(
            'Connexion Internet perdue. Enregistrement interrompu.'
          );
        }

        if (!state.canManage) {
          throw new Error(
            'Vos droits de gestion ne sont plus valides.'
          );
        }

        const formData = new FormData(form);
        const payload = {};

        FIELDS.forEach(name => {
          if (
            [
              'id',
              'organization_id',
              'created_by',
              'created_at',
              'updated_at'
            ].includes(name)
          ) {
            return;
          }

          const value = formData.get(name);

          if (
            [
              'budget_amount',
              'latitude',
              'longitude'
            ].includes(name)
          ) {
            payload[name] = value === ''
              ? null
              : Number(value);

          } else {
            payload[name] = value === ''
              ? null
              : String(value).trim();
          }
        });

        payload.name = String(
          payload.name || ''
        ).trim();

        if (!payload.name) {
          throw new Error(
            'Le nom du projet est obligatoire.'
          );
        }

        if (!isValidDateRange(
          payload.start_date,
          payload.end_date
        )) {
          throw new Error(
            'La date de fin ne peut pas précéder la date de début.'
          );
        }

        if (
          payload.budget_amount !== null &&
          (
            !Number.isFinite(payload.budget_amount) ||
            payload.budget_amount < 0
          )
        ) {
          throw new Error(
            'Le budget prévisionnel est invalide.'
          );
        }

        if (
          payload.latitude !== null &&
          (
            !Number.isFinite(payload.latitude) ||
            payload.latitude < -90 ||
            payload.latitude > 90
          )
        ) {
          throw new Error('Latitude GPS invalide.');
        }

        if (
          payload.longitude !== null &&
          (
            !Number.isFinite(payload.longitude) ||
            payload.longitude < -180 ||
            payload.longitude > 180
          )
        ) {
          throw new Error('Longitude GPS invalide.');
        }

        const fundingRowsData = readFundingRows(
          fundingRows
        );

        const donorIds = new Set(
          fundingRowsData
            .filter(row => row.donor_id)
            .map(row => row.donor_id)
        );

        if (donorIds.size !== fundingRowsData.filter(
          row => row.donor_id
        ).length) {
          throw new Error(
            'Un même bailleur ne peut pas être associé deux fois au même projet.'
          );
        }

        const client = getSupabase();

        let projectId = editing
          ? project.id
          : null;

        const firstFunding = fundingRowsData.find(
          row => row.donor_id
        );

        if (firstFunding) {
          payload.donor = getDonorName(
            firstFunding.donor_id
          );

          payload.funding_reference =
            firstFunding.funding_reference;

        } else if (
          editing &&
          !existingFundings.length &&
          project.donor
        ) {
          payload.donor = project.donor;

          payload.funding_reference =
            project.funding_reference;

        } else {
          payload.donor = null;
          payload.funding_reference = null;
        }

        assertOrganization(orgId);

        if (editing) {
          payload.updated_at = new Date().toISOString();

          const { data, error } = await client
            .from(TABLE)
            .update(payload)
            .eq('id', project.id)
            .eq('organization_id', orgId)
            .select('id, organization_id')
            .maybeSingle();

          assertOrganization(orgId);

          if (error) throw error;

          if (
            !data ||
            data.id !== project.id ||
            String(data.organization_id) !== String(orgId)
          ) {
            throw new Error(
              'La modification du projet n’a pas été confirmée. Vérifiez les droits et l’existence du projet.'
            );
          }

        } else {
          const { data: authData, error: authError } =
            await client.auth.getUser();

          assertOrganization(orgId);

          if (authError) throw authError;

          if (!authData || !authData.user) {
            throw new Error(
              'Votre session est expirée. Veuillez vous reconnecter.'
            );
          }

          payload.organization_id = orgId;
          payload.created_by = authData.user.id;

          const { data, error } = await client
            .from(TABLE)
            .insert(payload)
            .select('id, organization_id')
            .single();

          assertOrganization(orgId);

          if (error) throw error;

          if (
            !data ||
            !data.id ||
            String(data.organization_id) !== String(orgId)
          ) {
            throw new Error(
              'La création du projet n’a pas été confirmée.'
            );
          }

          projectId = data.id;
        }

        assertOrganization(orgId);

        await saveProjectFundings(
          projectId,
          fundingRowsData,
          orgId
        );

        assertOrganization(orgId);

        notify(
          editing
            ? 'Projet et financements mis à jour.'
            : 'Projet créé avec ses financements.'
        );

        close();

        await renderProjects(currentContainer);

      } catch (error) {
        console.error(
          '[U-MEAL PRO] Enregistrement du projet :',
          error
        );

        notify(
          error.message ||
            'Erreur pendant l’enregistrement du projet.',
          'error'
        );

        submitting = false;
        save.disabled = false;

        save.textContent = editing
          ? 'Enregistrer les modifications'
          : 'Créer le projet';
      }
    });
  }

  /* ============================================================
     12. CONSULTATION DETAILLEE
     ============================================================ */

  function detailItem(label, value) {
    return h(
      'div',
      { className: 'up-detail-item' },
      h(
        'span',
        { className: 'up-detail-label' },
        label
      ),
      h(
        'span',
        { className: 'up-detail-value' },
        safeText(value)
      )
    );
  }

  function showProjectDetails(project) {
    const orgId = getOrganizationId();

    if (
      !orgId ||
      String(project.organization_id) !== String(orgId)
    ) {
      notify(
        'Ce projet ne correspond pas à l’organisation active.',
        'warning'
      );

      return;
    }

    const overlay = h('div', {
      className: 'up-overlay'
    });

    const modal = h('div', {
      className: 'up-modal'
    });

    modal.appendChild(
      h('h3', null, project.name)
    );

    modal.appendChild(
      h(
        'span',
        {
          className: 'up-badge ' +
            statusClass(project.status)
        },
        statusLabel(project.status)
      )
    );

    const grid = h('div', {
      className: 'up-detail-grid',
      style: { marginTop: '18px' }
    });

    const details = [
      ['Code', project.code],
      ['Secteur', project.sector],
      ['Date de début', formatDate(project.start_date)],
      ['Date de fin', formatDate(project.end_date)],
      ['Statut', statusLabel(project.status)],
      [
        'Budget global',
        formatMoney(
          project.budget_amount,
          project.currency
        )
      ],
      ['Pays', project.country],
      ['Région', project.region],
      ['Préfecture', project.prefecture],
      ['Sous-préfecture', project.sub_prefecture],
      ['Localité', project.locality],
      ['Latitude', project.latitude],
      ['Longitude', project.longitude],
      [
        'Créé le',
        project.created_at
          ? new Date(
              project.created_at
            ).toLocaleDateString('fr-FR')
          : null
      ]
    ];

    details.forEach(([label, value]) => {
      grid.appendChild(
        detailItem(label, value)
      );
    });

    modal.appendChild(grid);

    const fundingSection = h('div', {
      style: { marginTop: '22px' }
    });

    fundingSection.appendChild(
      h(
        'h4',
        { style: { color: '#356B35' } },
        'Bailleurs et financements'
      )
    );

    const fundings = getProjectFundings(project.id);

    if (fundings.length) {
      fundings.forEach(item => {
        const fundingCard = h('div', {
          className: 'up-funding-box'
        });

        fundingCard.appendChild(
          h(
            'div',
            { className: 'up-funding-title' },
            getDonorName(item.donor_id)
          )
        );

        const fundingGrid = h('div', {
          className: 'up-detail-grid',
          style: { marginTop: '10px' }
        });

        [
          [
            'Montant',
            formatMoney(
              item.funding_amount,
              item.currency
            )
          ],
          ['Référence', item.funding_reference],
          ['Début', formatDate(item.start_date)],
          ['Fin', formatDate(item.end_date)],
          ['Notes', item.notes]
        ].forEach(([label, value]) => {
          fundingGrid.appendChild(
            detailItem(label, value)
          );
        });

        fundingCard.appendChild(fundingGrid);
        fundingSection.appendChild(fundingCard);
      });

    } else {
      fundingSection.appendChild(
        h(
          'p',
          null,
          project.donor
            ? 'Bailleur historique : ' + project.donor
            : 'Aucun bailleur enregistré pour ce projet.'
        )
      );

      if (project.funding_reference) {
        fundingSection.appendChild(
          h(
            'p',
            null,
            'Référence historique : ' +
              project.funding_reference
          )
        );
      }
    }

    modal.appendChild(fundingSection);

    modal.appendChild(
      h(
        'div',
        { style: { marginTop: '18px' } },
        h('h4', null, 'Objectif général'),
        h('p', null, safeText(project.objective)),
        h('h4', null, 'Description'),
        h('p', null, safeText(project.description)),
        h('h4', null, 'Localisation détaillée'),
        h('p', null, safeText(project.location_description))
      )
    );

    const actions = h('div', {
      className: 'up-modal-actions'
    });

    if (
      state.canManage &&
      project.status !== 'archived'
    ) {
      actions.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: 'up-btn up-primary',
            onclick: () => {
              overlay.remove();
              openProjectForm(project);
            }
          },
          'Modifier'
        )
      );
    }

    actions.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'up-btn up-secondary',
          onclick: () => overlay.remove()
        },
        'Fermer'
      )
    );

    modal.appendChild(actions);
    overlay.appendChild(modal);

    overlay.addEventListener('click', event => {
      if (event.target === overlay) {
        overlay.remove();
      }
    });

    document.body.appendChild(overlay);
  }

  /* ============================================================
     13. ARCHIVAGE
     ============================================================ */

  async function archiveProject(project) {
    if (!state.canManage) {
      notify(
        'Permission insuffisante.',
        'warning'
      );

      return;
    }

    if (!navigator.onLine) {
      notify(
        'Connexion Internet nécessaire.',
        'warning'
      );

      return;
    }

    const orgId = getOrganizationId();

    assertOrganization(orgId);

    if (
      String(project.organization_id) !== String(orgId)
    ) {
      notify(
        'Ce projet ne correspond pas à l’organisation active.',
        'warning'
      );

      return;
    }

    const confirmed = confirm(
      'Archiver le projet « ' + project.name + ' » ?\n\n' +
      'Le projet restera conservé dans la base de données.'
    );

    if (!confirmed) return;

    try {
      assertOrganization(orgId);

      const client = getSupabase();

      const { data, error } = await client
        .from(TABLE)
        .update({
          status: 'archived',
          updated_at: new Date().toISOString()
        })
        .eq('id', project.id)
        .eq('organization_id', orgId)
        .select('id, organization_id, status')
        .maybeSingle();

      assertOrganization(orgId);

      if (error) throw error;

      if (
        !data ||
        data.id !== project.id ||
        String(data.organization_id) !== String(orgId) ||
        data.status !== 'archived'
      ) {
        throw new Error(
          'L’archivage n’a pas été confirmé par la base de données.'
        );
      }

      notify('Projet archivé.');

      await renderProjects(currentContainer);

    } catch (error) {
      console.error(
        '[U-MEAL PRO] Archivage :',
        error
      );

      notify(
        error.message ||
          'Impossible d’archiver le projet.',
        'error'
      );
    }
  }

  /* ============================================================
     14. EXPORT CSV ENRICHI
     ============================================================ */

  function exportProjects() {
    const orgId = getOrganizationId();

    if (!orgId) {
      notify(
        'Organisation introuvable.',
        'warning'
      );

      return;
    }

    if (
      state.loadedOrganizationId !== orgId ||
      state.projects.some(
        project =>
          String(project.organization_id) !== String(orgId)
      )
    ) {
      notify(
        'Export interrompu : les données ne correspondent pas à l’organisation active.',
        'error'
      );

      return;
    }

    const columns = [
      ['name', 'Nom du projet'],
      ['code', 'Code'],
      ['donors', 'Bailleurs de fonds'],
      ['funding_details', 'Détails des financements'],
      ['sector', 'Secteur'],
      ['status', 'Statut'],
      ['start_date', 'Date de début'],
      ['end_date', 'Date de fin'],
      ['budget_amount', 'Budget global'],
      ['currency', 'Devise du budget'],
      ['country', 'Pays'],
      ['region', 'Région'],
      ['prefecture', 'Préfecture'],
      ['sub_prefecture', 'Sous-préfecture'],
      ['locality', 'Localité'],
      ['objective', 'Objectif'],
      ['description', 'Description']
    ];

    const lines = [
      columns
        .map(column => escapeCSV(column[1]))
        .join(';')
    ];

    filteredProjects().forEach(project => {
      const fundings = getProjectFundings(project.id);

      const values = {
        donors: fundings.length
          ? fundings
              .map(item => getDonorName(item.donor_id))
              .join(' | ')
          : project.donor || '',

        funding_details: fundings.length
          ? fundings.map(item => {
              return [
                getDonorName(item.donor_id),
                formatMoney(
                  item.funding_amount,
                  item.currency
                ),
                'Référence : ' +
                  (item.funding_reference || '—'),
                'Période : ' +
                  formatDate(item.start_date) +
                  ' au ' +
                  formatDate(item.end_date),
                'Notes : ' +
                  (item.notes || '—')
              ].join(' / ');
            }).join(' || ')
          : project.funding_reference || ''
      };

      lines.push(
        columns.map(([key]) => {
          let value;

          if (key === 'status') {
            value = statusLabel(project.status);

          } else if (
            key === 'donors' ||
            key === 'funding_details'
          ) {
            value = values[key];

          } else {
            value = project[key];
          }

          return escapeCSV(value);
        }).join(';')
      );
    });

    const blob = new Blob(
      ['\uFEFF' + lines.join('\r\n')],
      { type: 'text/csv;charset=utf-8;' }
    );

    const url = URL.createObjectURL(blob);

    const link = h('a', {
      href: url,
      download:
        'UMEAL-PRO-PROJETS-' +
        new Date().toISOString().slice(0, 10) +
        '.csv'
    });

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);

    notify('Exportation CSV terminée.');
  }

  /* ============================================================
     15. RECHERCHE ET FILTRES
     ============================================================ */

  function filteredProjects() {
    return state.projects.filter(project => {
      if (
        state.statusFilter !== 'all' &&
        project.status !== state.statusFilter
      ) {
        return false;
      }

      if (
        state.sectorFilter !== 'all' &&
        project.sector !== state.sectorFilter
      ) {
        return false;
      }

      if (state.search) {
        const donorNames = getProjectDonorNames(project);

        const references = getProjectFundings(project.id)
          .map(item => item.funding_reference || '')
          .join(' ');

        const searchable = [
          project.name,
          project.code,
          project.donor,
          project.funding_reference,
          donorNames,
          references,
          project.sector,
          project.description,
          project.objective,
          project.country,
          project.region,
          project.prefecture,
          project.locality
        ].join(' ').toLowerCase();

        if (
          !searchable.includes(
            state.search.toLowerCase()
          )
        ) {
          return false;
        }
      }

      return true;
    });
  }

  /* ============================================================
     16. STATISTIQUES
     ============================================================ */

  function createStat(label, value, description) {
    return h(
      'div',
      { className: 'up-stat' },
      h(
        'div',
        { className: 'up-stat-label' },
        label
      ),
      h(
        'div',
        { className: 'up-stat-value' },
        value
      ),
      h(
        'div',
        { className: 'up-stat-small' },
        description || ''
      )
    );
  }

  function renderStats() {
    const projects = state.projects;

    const active = projects.filter(
      p => p.status === 'ongoing'
    ).length;

    const completed = projects.filter(
      p => p.status === 'completed'
    ).length;

    const planned = projects.filter(
      p => p.status === 'planned'
    ).length;

    const donorIds = new Set(
      state.fundings.map(item => item.donor_id)
    );

    const legacyDonors = projects
      .filter(project =>
        project.donor &&
        !getProjectFundings(project.id).length
      )
      .map(project =>
        project.donor.trim().toLowerCase()
      );

    legacyDonors.forEach(name => {
      donorIds.add(name);
    });

    const totalBudget = projects
      .filter(p => p.budget_amount !== null)
      .reduce(
        (sum, p) =>
          sum + Number(p.budget_amount || 0),
        0
      );

    return h(
      'div',
      { className: 'up-stats' },
      createStat(
        'Total des projets',
        projects.length,
        'Projets enregistrés'
      ),
      createStat(
        'Projets en cours',
        active,
        'Interventions actives'
      ),
      createStat(
        'Projets terminés',
        completed,
        'Projets clôturés'
      ),
      createStat(
        'Projets planifiés',
        planned,
        'Interventions à venir'
      ),
      createStat(
        'Bailleurs de fonds',
        donorIds.size,
        'Bailleurs distincts associés'
      ),
      createStat(
        'Budget cumulé',
        formatNumber(totalBudget),
        'Attention : vérifier les devises avant agrégation'
      )
    );
  }

  /* ============================================================
     17. TABLEAU DES PROJETS
     ============================================================ */

  function renderTable() {
    const wrapper = h('div', {
      className: 'up-table-wrap'
    });

    const projects = filteredProjects();

    if (!projects.length) {
      wrapper.appendChild(
        h(
          'div',
          { className: 'up-empty' },
          state.projects.length
            ? 'Aucun projet ne correspond aux filtres sélectionnés.'
            : 'Aucun projet enregistré pour cette organisation.'
        )
      );

      return wrapper;
    }

    const table = h('table', {
      className: 'up-table'
    });

    const head = h('thead');
    const header = h('tr');

    [
      'Projet',
      'Bailleur(s)',
      'Secteur',
      'Début',
      'Fin',
      'Budget',
      'Statut',
      'Actions'
    ].forEach(label => {
      header.appendChild(
        h('th', null, label)
      );
    });

    head.appendChild(header);

    const body = h('tbody');

    projects.forEach(project => {
      const row = h('tr');

      const nameCell = h('td');

      nameCell.appendChild(
        h(
          'div',
          { className: 'up-project-name' },
          project.name
        )
      );

      nameCell.appendChild(
        h(
          'div',
          { className: 'up-project-code' },
          project.code || 'Sans code'
        )
      );

      row.appendChild(nameCell);

      row.appendChild(
        h(
          'td',
          null,
          getProjectDonorNames(project)
        )
      );

      row.appendChild(
        h('td', null, project.sector || '—')
      );

      row.appendChild(
        h('td', null, formatDate(project.start_date))
      );

      row.appendChild(
        h('td', null, formatDate(project.end_date))
      );

      row.appendChild(
        h(
          'td',
          null,
          formatMoney(
            project.budget_amount,
            project.currency
          )
        )
      );

      row.appendChild(
        h(
          'td',
          null,
          h(
            'span',
            {
              className:
                'up-badge ' +
                statusClass(project.status)
            },
            statusLabel(project.status)
          )
        )
      );

      const actions = h('div', {
        className: 'up-row-actions'
      });

      actions.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: 'up-mini-btn',
            onclick: () => showProjectDetails(project)
          },
          'Voir'
        )
      );

      if (
        state.canManage &&
        project.status !== 'archived'
      ) {
        actions.appendChild(
          h(
            'button',
            {
              type: 'button',
              className: 'up-mini-btn',
              onclick: () => openProjectForm(project)
            },
            'Modifier'
          )
        );

        actions.appendChild(
          h(
            'button',
            {
              type: 'button',
              className: 'up-mini-btn',
              onclick: () => archiveProject(project)
            },
            'Archiver'
          )
        );
      }

      row.appendChild(
        h('td', null, actions)
      );

      body.appendChild(row);
    });

    table.append(head, body);
    wrapper.appendChild(table);

    return wrapper;
  }

  /* ============================================================
     18. INTERFACE PRINCIPALE
     ============================================================ */

  async function renderProjects(container) {
    if (!container) return;

    const sequence = ++renderSequence;
    const orgId = getOrganizationId();

    currentContainer = container;

    container.replaceChildren();

    installStyles();

    const page = h('div', {
      className: 'umeal-projects'
    });

    const organization = getOrganization();

    if (!organization || !organization.id) {
      page.appendChild(
        h(
          'div',
          { className: 'up-card' },
          h(
            'h3',
            null,
            'Organisation requise'
          ),
          h(
            'p',
            null,
            'Sélectionnez une organisation pour accéder à ses projets.'
          )
        )
      );

      container.appendChild(page);

      return;
    }

    const isCurrentRender = () => {
      return (
        sequence === renderSequence &&
        currentContainer === container &&
        getOrganizationId() === orgId
      );
    };

    state.loading = true;

    page.appendChild(
      h(
        'div',
        { className: 'up-card' },
        'Chargement du module Projets...'
      )
    );

    container.appendChild(page);

    try {
      ensureOrganizationState(orgId);

      await loadProjects();

      if (!isCurrentRender()) return;

      state.canManage = await checkPermissions(orgId);

      if (!isCurrentRender()) return;

    } catch (error) {
      if (!isCurrentRender()) return;

      console.error(
        '[U-MEAL PRO] Chargement des projets :',
        error
      );

      state.error = error.message;

      page.replaceChildren();

      page.appendChild(
        h(
          'div',
          { className: 'up-card' },
          h(
            'h3',
            null,
            'Chargement impossible'
          ),
          h(
            'p',
            null,
            error.message
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'up-btn up-primary',
              onclick: () => renderProjects(container)
            },
            'Réessayer'
          )
        )
      );

      state.loading = false;

      return;
    }

    if (!isCurrentRender()) return;

    state.loading = false;
    page.replaceChildren();

    const header = h('div', {
      className: 'up-header'
    });

    const title = h(
      'div',
      null,
      h(
        'h2',
        { className: 'up-title' },
        'Gestion des projets'
      ),
      h(
        'p',
        { className: 'up-description' },
        organization.name || 'Organisation active'
      )
    );

    const actions = h('div', {
      className: 'up-actions'
    });

    actions.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'up-btn up-secondary',
          onclick: () => renderProjects(container)
        },
        '↻ Actualiser'
      )
    );

    actions.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'up-btn up-brown',
          onclick: exportProjects
        },
        '↓ Exporter CSV'
      )
    );

    if (state.canManage) {
      actions.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: 'up-btn up-primary',
            onclick: () => openProjectForm()
          },
          '+ Nouveau projet'
        )
      );
    }

    header.append(title, actions);
    page.appendChild(header);

    page.appendChild(
      h(
        'div',
        {
          className:
            'up-online ' +
            (state.online ? 'online' : 'offline')
        },
        state.online
          ? '● Connecté — données synchronisées depuis Supabase.'
          : '● Hors connexion — consultation du dernier cache local disponible.'
      )
    );

    page.appendChild(renderStats());

    const card = h('div', {
      className: 'up-card'
    });

    card.appendChild(
      h('h3', null, 'Répertoire des projets')
    );

    const filters = h('div', {
      className: 'up-filters'
    });

    const search = h('input', {
      type: 'search',
      className: 'up-input',
      placeholder:
        'Rechercher un projet, un code, un bailleur, une référence...'
    });

    search.value = state.search;

    const status = h('select', {
      className: 'up-select'
    });

    status.appendChild(
      h(
        'option',
        { value: 'all' },
        'Tous les statuts'
      )
    );

    STATUSES.forEach(item => {
      status.appendChild(
        h(
          'option',
          { value: item.value },
          item.label
        )
      );
    });

    status.value = state.statusFilter;

    const sector = h('select', {
      className: 'up-select'
    });

    sector.appendChild(
      h(
        'option',
        { value: 'all' },
        'Tous les secteurs'
      )
    );

    SECTORS.forEach(item => {
      sector.appendChild(
        h('option', { value: item }, item)
      );
    });

    sector.value = state.sectorFilter;

    filters.append(search, status, sector);
    card.appendChild(filters);

    const count = h('p', {
      style: {
        fontSize: '12px',
        color: '#777',
        marginBottom: '12px'
      }
    });

    const tableContainer = h('div');

    function refreshResults() {
      if (!isCurrentRender()) return;

      count.textContent =
        filteredProjects().length +
        ' projet(s) affiché(s) sur ' +
        state.projects.length;

      tableContainer.replaceChildren(
        renderTable()
      );
    }

    search.addEventListener('input', () => {
      if (!isCurrentRender()) return;

      state.search = search.value.trim();

      refreshResults();
    });

    status.addEventListener('change', () => {
      if (!isCurrentRender()) return;

      state.statusFilter = status.value;

      refreshResults();
    });

    sector.addEventListener('change', () => {
      if (!isCurrentRender()) return;

      state.sectorFilter = sector.value;

      refreshResults();
    });

    card.append(count, tableContainer);

    refreshResults();

    page.appendChild(card);

    if (!state.canManage) {
      page.appendChild(
        h(
          'div',
          { className: 'up-card' },
          h(
            'small',
            null,
            'Mode consultation : les opérations de création, modification et archivage sont réservées aux administrateurs de l’organisation.'
          )
        )
      );
    }

    if (!isCurrentRender()) return;

    container.replaceChildren(page);
  }

  /* ============================================================
     19. SURVEILLANCE DE LA CONNEXION
     ============================================================ */

  window.addEventListener('online', () => {
    state.online = true;
  });

  window.addEventListener('offline', () => {
    state.online = false;
  });

  /* ============================================================
     20. ENREGISTREMENT DU MODULE
     ============================================================ */

  UM.pages.projets = {
    title: 'Projets',
    version: VERSION,

    async render(container) {
      return renderProjects(container);
    }
  };

  console.info(
    '[U-MEAL PRO] Module Projets v' +
    VERSION +
    ' enregistré.'
  );

})();
