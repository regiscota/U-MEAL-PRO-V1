
/* =========================================================
   U-MEAL PRO V1
   MODULE : CONTRÔLE QUALITÉ ET VALIDATION DES DONNÉES
   Version 2.2.0
   Compatible CORE 7.3.0

   FONCTIONNALITÉS :
   - Lecture Supabase des importations Kobo
   - Isolation stricte par organisation
   - Indicateurs globaux avec comptages exacts
   - Graphique de répartition des statuts
   - Pagination réelle des soumissions
   - Recherche et filtres locaux sur la page affichée
   - Consultation des données brutes
   - Historique des lots et des sources

   SÉCURITÉ :
   - Lecture seule
   - Aucune insertion, modification ou suppression
   - Aucune modification des données brutes
   - Protection contre les réponses asynchrones obsolètes
   ========================================================= */

(function (window) {
  'use strict';

  const UM = window.UM = window.UM || {};
  UM.pages = UM.pages || {};

  const VERSION = '2.2.0';
  const PAGE_SIZE = 100;
  const BATCH_LIMIT = 100;
  const SOURCE_LIMIT = 100;

  /* =======================================================
     OUTILS GÉNÉRAUX
     ======================================================= */

  const escapeHTML = (value) => String(value ?? '')
    .replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    })[char]);

  const formatNumber = (value) =>
    Number(value || 0).toLocaleString('fr-FR');

  const formatDate = (value) => {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const normalizeStatus = (status) =>
    String(status || 'pending').trim().toLowerCase();

  const STATUS_LABELS = {
    pending: 'En attente',
    pending_review: 'En attente de validation',
    validated: 'Validée',
    approved: 'Approuvée',
    processed: 'Traitée',
    rejected: 'Rejetée',
    failed: 'Erreur',
    duplicate: 'Doublon',
    reviewing: 'En cours de contrôle',
    under_review: 'En cours de contrôle',
    correction_requested: 'Correction demandée',
    completed: 'Terminé',
    processing: 'En cours',
    cancelled: 'Annulé'
  };

  const statusLabel = (status) => {
    const value = normalizeStatus(status);

    return STATUS_LABELS[value] ||
      (status ? String(status) : 'Non défini');
  };

  const statusClass = (status) => {
    const value = normalizeStatus(status);

    if ([
      'validated',
      'approved',
      'processed',
      'completed'
    ].includes(value)) {
      return 'umq-status-success';
    }

    if ([
      'rejected',
      'failed',
      'cancelled'
    ].includes(value)) {
      return 'umq-status-danger';
    }

    if ([
      'reviewing',
      'under_review',
      'processing'
    ].includes(value)) {
      return 'umq-status-info';
    }

    if (value === 'correction_requested') {
      return 'umq-status-warning';
    }

    return 'umq-status-pending';
  };

  const isProcessedStatus = (status) =>
    [
      'processed',
      'validated',
      'approved',
      'completed'
    ].includes(normalizeStatus(status));

  const isRejectedStatus = (status) =>
    [
      'rejected',
      'failed',
      'cancelled'
    ].includes(normalizeStatus(status));

  const parseRawData = (rawData) => {
    if (!rawData) return {};

    if (typeof rawData === 'object') {
      return rawData;
    }

    if (typeof rawData === 'string') {
      try {
        const parsed = JSON.parse(rawData);

        return parsed && typeof parsed === 'object'
          ? parsed
          : {};
      } catch (_) {
        return { contenu_brut: rawData };
      }
    }

    return {};
  };

  const getRecordSummary = (rawData) => {
    const data = parseRawData(rawData);

    const ignored = new Set([
      '_id',
      '_uuid',
      '_submission_time',
      '_submitted_by',
      '_xform_id_string',
      '_status',
      '__version__',
      'meta/instanceID'
    ]);

    const entries = Object.entries(data)
      .filter(([key, value]) =>
        !ignored.has(key) &&
        value !== null &&
        value !== undefined &&
        String(value).trim() !== ''
      )
      .slice(0, 4);

    if (!entries.length) {
      return 'Données brutes disponibles';
    }

    return entries.map(([key, value]) => {
      let displayValue = value;

      if (typeof value === 'object') {
        try {
          displayValue = JSON.stringify(value);
        } catch (_) {
          displayValue = '[Donnée complexe]';
        }
      }

      displayValue = String(displayValue);

      if (displayValue.length > 90) {
        displayValue = displayValue.slice(0, 87) + '...';
      }

      return `${key.replace(/[_/]/g, ' ')} : ${displayValue}`;
    }).join(' | ');
  };

  const safeErrorMessage = (error) => {
    if (typeof UM.errorMessage === 'function') {
      try {
        return UM.errorMessage(error);
      } catch (_) {
        // Utiliser le message standard.
      }
    }

    return error?.message ||
      'Une erreur est survenue pendant le chargement.';
  };

  /* =======================================================
     CONTEXTE ET CONNEXION
     ======================================================= */

  const getOrganization = () =>
    UM.state?.organization || null;

  const getSupabase = () => {
    if (typeof UM.getSupabase === 'function') {
      return UM.getSupabase();
    }

    return UM.state?.supabase || null;
  };

  const isOnline = () => {
    if (typeof UM.isOnline === 'function') {
      return UM.isOnline();
    }

    return navigator.onLine !== false;
  };

  /* =======================================================
     STYLES
     ======================================================= */

  const injectStyles = () => {
    if (document.getElementById('um-quality-styles')) {
      return;
    }

    const style = document.createElement('style');
    style.id = 'um-quality-styles';

    style.textContent = `
      .umq-page {
        color: var(--text, #243044);
        width: 100%;
      }

      .umq-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 20px;
      }

      .umq-title {
        margin: 0 0 6px;
        font-size: 23px;
        font-weight: 800;
      }

      .umq-subtitle {
        margin: 0;
        color: var(--muted, #718096);
        font-size: 13px;
        line-height: 1.5;
      }

      .umq-version {
        display: inline-block;
        margin-left: 7px;
        padding: 3px 7px;
        border-radius: 20px;
        background: #edf2f7;
        color: #526174;
        font-size: 10px;
        vertical-align: middle;
      }

      .umq-button {
        border: 0;
        border-radius: 9px;
        padding: 10px 15px;
        cursor: pointer;
        font-weight: 700;
        font-size: 12px;
        background: #356B35;
        color: #fff;
      }

      .umq-button:hover:not(:disabled) {
        filter: brightness(.94);
      }

      .umq-button:disabled {
        opacity: .5;
        cursor: not-allowed;
      }

      .umq-button-secondary {
        background: #edf2f7;
        color: #344054;
      }

      .umq-notice {
        padding: 12px 15px;
        margin-bottom: 16px;
        border-radius: 10px;
        background: #f0f5ee;
        border: 1px solid #d6e5d2;
        color: #356B35;
        font-size: 12px;
        line-height: 1.6;
      }

      .umq-warning {
        background: #fff8e8;
        border-color: #f0dfb3;
        color: #805d18;
      }

      .umq-error {
        background: #fff0f0;
        border-color: #f0caca;
        color: #9b3030;
      }

      .umq-kpis {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 12px;
        margin-bottom: 18px;
      }

      .umq-kpi {
        padding: 16px;
        border: 1px solid var(--border, #e4e8ee);
        border-radius: 13px;
        background: var(--card, #fff);
        min-width: 0;
      }

      .umq-kpi-label {
        font-size: 11px;
        color: var(--muted, #718096);
        margin-bottom: 8px;
      }

      .umq-kpi-value {
        font-size: 25px;
        font-weight: 800;
        line-height: 1.2;
      }

      .umq-kpi-note {
        font-size: 10px;
        color: var(--muted, #718096);
        margin-top: 6px;
      }

      .umq-panel {
        background: var(--card, #fff);
        border: 1px solid var(--border, #e4e8ee);
        border-radius: 13px;
        padding: 17px;
        margin-bottom: 17px;
        min-width: 0;
      }

      .umq-panel-title {
        font-size: 15px;
        font-weight: 800;
        margin: 0 0 14px;
      }

      .umq-chart-list {
        display: grid;
        gap: 13px;
      }

      .umq-chart-row {
        display: grid;
        grid-template-columns: minmax(125px, 1fr) minmax(100px, 3fr) 55px;
        align-items: center;
        gap: 12px;
        font-size: 11px;
      }

      .umq-chart-label {
        color: var(--text, #243044);
        font-weight: 600;
      }

      .umq-chart-track {
        height: 11px;
        background: var(--surface, #edf0f3);
        border-radius: 20px;
        overflow: hidden;
      }

      .umq-chart-bar {
        height: 100%;
        min-width: 0;
        border-radius: 20px;
        background: #356B35;
      }

      .umq-chart-bar.pending {
        background: #d39b32;
      }

      .umq-chart-bar.processed {
        background: #3b8a55;
      }

      .umq-chart-bar.rejected {
        background: #bd5050;
      }

      .umq-chart-bar.other {
        background: #6384a5;
      }

      .umq-chart-value {
        text-align: right;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }

      .umq-filters {
        display: grid;
        grid-template-columns: minmax(180px, 2fr) minmax(150px, 1fr);
        gap: 10px;
        margin-bottom: 12px;
      }

      .umq-input {
        width: 100%;
        min-width: 0;
        padding: 10px 12px;
        border: 1px solid var(--border, #dce2e9);
        border-radius: 8px;
        background: var(--surface, #fff);
        color: var(--text, #243044);
        font-size: 12px;
      }

      .umq-table-wrap {
        overflow-x: auto;
        width: 100%;
      }

      .umq-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12px;
        min-width: 760px;
      }

      .umq-table th {
        text-align: left;
        padding: 11px 9px;
        background: var(--surface, #f7f8fa);
        color: var(--muted, #718096);
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: .04em;
        border-bottom: 1px solid var(--border, #e4e8ee);
      }

      .umq-table td {
        padding: 12px 9px;
        border-bottom: 1px solid var(--border, #edf0f3);
        vertical-align: top;
      }

      .umq-table tr:last-child td {
        border-bottom: 0;
      }

      .umq-record-id {
        font-family: monospace;
        font-size: 10px;
        color: var(--muted, #718096);
        overflow-wrap: anywhere;
      }

      .umq-record-summary {
        max-width: 360px;
        line-height: 1.5;
        color: var(--muted, #596579);
        overflow-wrap: anywhere;
      }

      .umq-badge {
        display: inline-block;
        border-radius: 20px;
        padding: 4px 8px;
        font-size: 10px;
        font-weight: 700;
        white-space: nowrap;
      }

      .umq-status-pending {
        background: #fff3d8;
        color: #8a6417;
      }

      .umq-status-success {
        background: #e5f4e8;
        color: #286b39;
      }

      .umq-status-danger {
        background: #fde8e8;
        color: #a12d2d;
      }

      .umq-status-info {
        background: #e6f0fb;
        color: #285b8f;
      }

      .umq-status-warning {
        background: #fff0dc;
        color: #965a17;
      }

      .umq-details {
        margin-top: 8px;
        font-size: 11px;
      }

      .umq-details summary {
        color: #356B35;
        cursor: pointer;
        font-weight: 700;
      }

      .umq-json {
        margin-top: 8px;
        padding: 12px;
        max-height: 320px;
        overflow: auto;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        background: #17212b;
        color: #e7edf4;
        border-radius: 8px;
        font-size: 10px;
        line-height: 1.5;
      }

      .umq-empty {
        padding: 28px 12px;
        text-align: center;
        color: var(--muted, #718096);
        font-size: 12px;
      }

      .umq-batch-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }

      .umq-batch {
        padding: 13px;
        border: 1px solid var(--border, #e4e8ee);
        border-radius: 10px;
        min-width: 0;
      }

      .umq-batch-name {
        font-weight: 800;
        font-size: 12px;
        margin-bottom: 7px;
        overflow-wrap: anywhere;
      }

      .umq-batch-meta {
        font-size: 10px;
        color: var(--muted, #718096);
        line-height: 1.8;
      }

      .umq-footer {
        margin-top: 12px;
        font-size: 10px;
        color: var(--muted, #718096);
        line-height: 1.6;
      }

      .umq-pagination {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        margin-top: 15px;
      }

      .umq-pagination-info {
        font-size: 11px;
        color: var(--muted, #718096);
      }

      .umq-pagination-actions {
        display: flex;
        gap: 7px;
      }

      .umq-pagination-actions button {
        padding: 8px 12px;
      }

      @media (max-width: 850px) {
        .umq-kpis {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      @media (max-width: 560px) {
        .umq-kpis {
          gap: 8px;
        }

        .umq-kpi {
          padding: 12px;
        }

        .umq-kpi-value {
          font-size: 21px;
        }

        .umq-filters,
        .umq-batch-grid {
          grid-template-columns: 1fr;
        }

        .umq-panel {
          padding: 12px;
        }

        .umq-chart-row {
          grid-template-columns: 105px minmax(60px, 1fr) 40px;
          gap: 7px;
          font-size: 10px;
        }
      }
    `;

    document.head.appendChild(style);
  };

  /* =======================================================
     COMPTAGE SUPABASE
     ======================================================= */

  async function getExactCount(query) {
    const result = await query;

    if (result.error) {
      throw result.error;
    }

    return Number(result.count || 0);
  }

  /* =======================================================
     CHARGEMENT DES DONNÉES
     LECTURE SEULE
     ======================================================= */

  async function loadQualityData(options = {}) {
    const organization = getOrganization();

    if (!organization?.id) {
      throw new Error(
        'Aucune organisation active. Sélectionnez une organisation.'
      );
    }

    if (!isOnline()) {
      throw new Error(
        'Connexion Internet indisponible. Le contrôle qualité nécessite une connexion.'
      );
    }

    const supabase = getSupabase();

    if (!supabase) {
      throw new Error(
        'La connexion à Supabase n’est pas disponible.'
      );
    }

    const organizationId = organization.id;
    const page = Math.max(1, Number(options.page || 1));
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    const recordsQuery = supabase
      .from('data_import_records')
      .select('*', { count: 'exact' })
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .range(from, to);

    const totalQuery = supabase
      .from('data_import_records')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId);

    const pendingQuery = supabase
      .from('data_import_records')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .or('processing_status.is.null,processing_status.eq.pending');

    const processedQuery = supabase
      .from('data_import_records')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .in('processing_status', [
        'processed',
        'validated',
        'approved',
        'completed'
      ]);

    const rejectedQuery = supabase
      .from('data_import_records')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .in('processing_status', [
        'rejected',
        'failed',
        'cancelled'
      ]);

    const batchesQuery = supabase
      .from('data_import_batches')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(BATCH_LIMIT);

    const sourcesQuery = supabase
      .from('data_import_sources')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(SOURCE_LIMIT);

    const [
      recordsResult,
      total,
      pending,
      processed,
      rejected,
      batchesResult,
      sourcesResult
    ] = await Promise.all([
      recordsQuery,
      getExactCount(totalQuery),
      getExactCount(pendingQuery),
      getExactCount(processedQuery),
      getExactCount(rejectedQuery),
      batchesQuery,
      sourcesQuery
    ]);

    if (recordsResult.error) throw recordsResult.error;
    if (batchesResult.error) throw batchesResult.error;
    if (sourcesResult.error) throw sourcesResult.error;

    const activeOrganization = getOrganization();

    if (
      !activeOrganization?.id ||
      activeOrganization.id !== organizationId
    ) {
      throw new Error(
        'L’organisation active a changé pendant le chargement. Actualisez le module.'
      );
    }

    return {
      records: recordsResult.data || [],
      batches: batchesResult.data || [],
      sources: sourcesResult.data || [],
      organization,
      page,
      pageSize: PAGE_SIZE,
      total,
      pending,
      processed,
      rejected,
      totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      hasMoreBatches: (batchesResult.data || []).length === BATCH_LIMIT,
      hasMoreSources: (sourcesResult.data || []).length === SOURCE_LIMIT
    };
  }

  /* =======================================================
     AFFICHAGE PRINCIPAL
     ======================================================= */

  function renderQualityPage(container) {
    if (!container) {
      console.error(
        '[U-MEAL PRO] Conteneur du module Qualité introuvable.'
      );
      return;
    }

    injectStyles();

    let currentData = {
      records: [],
      batches: [],
      sources: [],
      organization: null,
      total: 0,
      pending: 0,
      processed: 0,
      rejected: 0,
      page: 1,
      totalPages: 1
    };

    let searchTerm = '';
    let statusFilter = 'all';
    let requestSequence = 0;
    let destroyed = false;

    /* ---------------------------------------------------
       STRUCTURE
       --------------------------------------------------- */

    const renderShell = () => {
      container.innerHTML = `
        <div class="umq-page">

          <div class="umq-header">
            <div>
              <h2 class="umq-title">
                Contrôle qualité des données
                <span class="umq-version">v${VERSION}</span>
              </h2>

              <p class="umq-subtitle">
                Suivi des importations, examen des soumissions
                et consultation des données Kobo.
              </p>
            </div>

            <button
              type="button"
              class="umq-button"
              id="umq-refresh"
            >
              ↻ Actualiser
            </button>
          </div>

          <div id="umq-message"></div>

          <div class="umq-notice">
            <strong>Mode sécurisé — consultation seule.</strong>
            Ce module consulte uniquement les données de
            l'organisation active. Les données brutes Kobo
            ne sont ni modifiées, ni supprimées, ni transférées
            automatiquement vers les tables métier.
          </div>

          <div id="umq-content">
            <div class="umq-empty">
              Chargement des données...
            </div>
          </div>

        </div>
      `;

      container
        .querySelector('#umq-refresh')
        ?.addEventListener('click', () => refresh(1));
    };

    /* ---------------------------------------------------
       MESSAGES
       --------------------------------------------------- */

    const showMessage = (message, type = 'error') => {
      const target = container.querySelector('#umq-message');

      if (!target) return;

      const className = type === 'warning'
        ? 'umq-notice umq-warning'
        : 'umq-notice umq-error';

      target.innerHTML = `
        <div class="${className}">
          ${escapeHTML(message)}
        </div>
      `;
    };

    const clearMessage = () => {
      const target = container.querySelector('#umq-message');

      if (target) target.innerHTML = '';
    };

    /* ---------------------------------------------------
       SOURCES ET LOTS
       --------------------------------------------------- */

    const getSourceName = (record) => {
      const source = currentData.sources.find(
        item => item.id === record.source_id
      );

      if (source?.source_name) {
        return source.source_name;
      }

      const batch = currentData.batches.find(
        item => item.id === record.batch_id
      );

      if (batch?.file_name) {
        return batch.file_name;
      }

      return 'Source non identifiée';
    };

    const getBatchName = (record) => {
      const batch = currentData.batches.find(
        item => item.id === record.batch_id
      );

      return batch?.batch_code ||
        batch?.file_name ||
        record.batch_id ||
        '—';
    };

    /* ---------------------------------------------------
       FILTRAGE LOCAL DE LA PAGE CHARGÉE
       --------------------------------------------------- */

    const getFilteredRecords = () => {
      return currentData.records.filter(record => {
        const status = normalizeStatus(record.processing_status);

        const matchesStatus =
          statusFilter === 'all' ||
          status === statusFilter;

        if (!matchesStatus) return false;

        if (!searchTerm) return true;

        const searchable = [
          record.id,
          record.source_record_id,
          record.batch_id,
          record.target_table,
          getSourceName(record),
          JSON.stringify(parseRawData(record.raw_data))
        ].join(' ').toLowerCase();

        return searchable.includes(searchTerm);
      });
    };

    /* ---------------------------------------------------
       INDICATEURS GLOBAUX
       --------------------------------------------------- */

    const renderKPIs = () => `
      <div class="umq-kpis">

        <div class="umq-kpi">
          <div class="umq-kpi-label">
            Soumissions importées
          </div>
          <div class="umq-kpi-value">
            ${formatNumber(currentData.total)}
          </div>
          <div class="umq-kpi-note">
            Total de l'organisation
          </div>
        </div>

        <div class="umq-kpi">
          <div class="umq-kpi-label">
            En attente
          </div>
          <div class="umq-kpi-value">
            ${formatNumber(currentData.pending)}
          </div>
          <div class="umq-kpi-note">
            À examiner
          </div>
        </div>

        <div class="umq-kpi">
          <div class="umq-kpi-label">
            Traitées ou validées
          </div>
          <div class="umq-kpi-value">
            ${formatNumber(currentData.processed)}
          </div>
          <div class="umq-kpi-note">
            Traitement terminé
          </div>
        </div>

        <div class="umq-kpi">
          <div class="umq-kpi-label">
            Rejetées ou en erreur
          </div>
          <div class="umq-kpi-value">
            ${formatNumber(currentData.rejected)}
          </div>
          <div class="umq-kpi-note">
            Nécessitent un examen
          </div>
        </div>

      </div>
    `;

    /* ---------------------------------------------------
       GRAPHIQUE DE RÉPARTITION
       --------------------------------------------------- */

    const renderChart = () => {
      const total = Number(currentData.total || 0);

      const categories = [
        {
          label: 'En attente',
          value: currentData.pending,
          className: 'pending'
        },
        {
          label: 'Traitées / validées',
          value: currentData.processed,
          className: 'processed'
        },
        {
          label: 'Rejetées / erreurs',
          value: currentData.rejected,
          className: 'rejected'
        }
      ];

      const classified = categories.reduce(
        (sum, item) => sum + Number(item.value || 0),
        0
      );

      categories.push({
        label: 'Autres statuts',
        value: Math.max(0, total - classified),
        className: 'other'
      });

      return `
        <div class="umq-panel">

          <h3 class="umq-panel-title">
            Répartition des soumissions
          </h3>

          <div class="umq-chart-list">

            ${categories.map(item => {
              const value = Number(item.value || 0);
              const percentage = total > 0
                ? Math.min(100, (value / total) * 100)
                : 0;

              return `
                <div class="umq-chart-row">

                  <div class="umq-chart-label">
                    ${escapeHTML(item.label)}
                  </div>

                  <div
                    class="umq-chart-track"
                    role="progressbar"
                    aria-valuenow="${percentage.toFixed(1)}"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-label="${escapeHTML(item.label)}"
                  >
                    <div
                      class="umq-chart-bar ${item.className}"
                      style="width:${percentage.toFixed(2)}%"
                    ></div>
                  </div>

                  <div class="umq-chart-value">
                    ${formatNumber(value)}
                  </div>

                </div>
              `;
            }).join('')}

          </div>

          <div class="umq-footer">
            Répartition calculée sur l'ensemble des soumissions
            de l'organisation active.
          </div>

        </div>
      `;
    };

    /* ---------------------------------------------------
       HISTORIQUE DES IMPORTATIONS
       --------------------------------------------------- */

    const renderBatches = () => {
      if (!currentData.batches.length) {
        return `
          <div class="umq-empty">
            Aucun lot d'importation trouvé.
          </div>
        `;
      }

      return `
        <div class="umq-batch-grid">

          ${currentData.batches.map(batch => `
            <div class="umq-batch">

              <div class="umq-batch-name">
                ${escapeHTML(
                  batch.file_name ||
                  batch.batch_code ||
                  'Lot d’importation'
                )}
              </div>

              <div class="umq-batch-meta">

                <div>
                  Statut :
                  <span class="umq-badge ${statusClass(batch.status)}">
                    ${escapeHTML(statusLabel(batch.status))}
                  </span>
                </div>

                <div>
                  Type :
                  ${escapeHTML(batch.import_type || '—')}
                </div>

                <div>
                  Total des lignes :
                  ${formatNumber(batch.total_rows)}
                </div>

                <div>
                  Lignes valides déclarées :
                  ${formatNumber(batch.valid_rows)}
                </div>

                <div>
                  Doublons :
                  ${formatNumber(batch.duplicate_rows)}
                </div>

                <div>
                  Rejets :
                  ${formatNumber(batch.rejected_rows)}
                </div>

                <div>
                  Créé le :
                  ${formatDate(batch.created_at)}
                </div>

              </div>

            </div>
          `).join('')}

        </div>
      `;
    };

    /* ---------------------------------------------------
       PAGINATION
       --------------------------------------------------- */

    const renderPagination = () => {
      const page = currentData.page || 1;
      const totalPages = currentData.totalPages || 1;

      const start = currentData.total === 0
        ? 0
        : ((page - 1) * PAGE_SIZE) + 1;

      const end = Math.min(
        page * PAGE_SIZE,
        currentData.total
      );

      return `
        <div class="umq-pagination">

          <div class="umq-pagination-info">
            Affichage de ${formatNumber(start)}
            à ${formatNumber(end)}
            sur ${formatNumber(currentData.total)} soumission(s).
            Page ${formatNumber(page)}
            / ${formatNumber(totalPages)}.
          </div>

          <div class="umq-pagination-actions">

            <button
              type="button"
              class="umq-button umq-button-secondary"
              id="umq-prev"
              ${page <= 1 ? 'disabled' : ''}
            >
              ← Précédent
            </button>

            <button
              type="button"
              class="umq-button"
              id="umq-next"
              ${page >= totalPages ? 'disabled' : ''}
            >
              Suivant →
            </button>

          </div>

        </div>
      `;
    };

    /* ---------------------------------------------------
       TABLEAU DES SOUMISSIONS
       --------------------------------------------------- */

    const renderRecords = () => {
      const records = getFilteredRecords();

      const statuses = [...new Set(
        currentData.records.map(item =>
          normalizeStatus(item.processing_status)
        )
      )].sort();

      return `
        <div class="umq-panel">

          <h3 class="umq-panel-title">
            Soumissions à examiner
          </h3>

          <div class="umq-filters">

            <input
              type="search"
              class="umq-input"
              id="umq-search"
              placeholder="Rechercher dans cette page..."
              value="${escapeHTML(searchTerm)}"
            >

            <select
              class="umq-input"
              id="umq-status"
            >

              <option value="all">
                Tous les statuts
              </option>

              ${statuses.map(status => `
                <option
                  value="${escapeHTML(status)}"
                  ${statusFilter === status ? 'selected' : ''}
                >
                  ${escapeHTML(statusLabel(status))}
                </option>
              `).join('')}

            </select>

          </div>

          <div class="umq-footer">
            ${formatNumber(records.length)} résultat(s)
            sur cette page.
            La recherche et le filtre s'appliquent aux
            ${formatNumber(currentData.records.length)}
            soumission(s) actuellement chargées.
          </div>

          <div class="umq-table-wrap">

            <table class="umq-table">

              <thead>
                <tr>
                  <th>Soumission</th>
                  <th>Source Kobo</th>
                  <th>Lot</th>
                  <th>Résumé des données</th>
                  <th>Statut</th>
                  <th>Date</th>
                </tr>
              </thead>

              <tbody>

                ${records.length ? records.map(record => {
                  const rawData = parseRawData(record.raw_data);

                  return `
                    <tr>

                      <td>

                        <div class="umq-record-id">
                          ${escapeHTML(
                            record.source_record_id ||
                            record.id ||
                            '—'
                          )}
                        </div>

                        <details class="umq-details">

                          <summary>
                            Consulter les données brutes
                          </summary>

                          <pre class="umq-json">${escapeHTML(
                            JSON.stringify(rawData, null, 2)
                          )}</pre>

                        </details>

                      </td>

                      <td>
                        ${escapeHTML(getSourceName(record))}
                      </td>

                      <td>
                        <span class="umq-record-id">
                          ${escapeHTML(getBatchName(record))}
                        </span>
                      </td>

                      <td>
                        <div class="umq-record-summary">
                          ${escapeHTML(getRecordSummary(rawData))}
                        </div>
                      </td>

                      <td>
                        <span class="umq-badge ${statusClass(record.processing_status)}">
                          ${escapeHTML(
                            statusLabel(record.processing_status)
                          )}
                        </span>
                      </td>

                      <td>
                        ${escapeHTML(formatDate(record.created_at))}
                      </td>

                    </tr>
                  `;
                }).join('') : `
                  <tr>
                    <td colspan="6">
                      <div class="umq-empty">
                        Aucune soumission ne correspond
                        à votre recherche.
                      </div>
                    </td>
                  </tr>
                `}

              </tbody>

            </table>

          </div>

          ${renderPagination()}

        </div>
      `;
    };

    /* ---------------------------------------------------
       RENDU COMPLET
       --------------------------------------------------- */

    const renderContent = () => {
      const content = container.querySelector('#umq-content');

      if (!content) return;

      content.innerHTML = `
        ${renderKPIs()}
        ${renderChart()}

        <div class="umq-panel">

          <h3 class="umq-panel-title">
            Historique des lots d'importation
          </h3>

          ${renderBatches()}

          ${currentData.hasMoreBatches ? `
            <div class="umq-footer">
              Seuls les ${BATCH_LIMIT} lots les plus récents
              sont affichés.
            </div>
          ` : ''}

        </div>

        ${renderRecords()}

        <div class="umq-footer">
          Organisation active :
          <strong>
            ${escapeHTML(
              currentData.organization?.name || 'Non définie'
            )}
          </strong>.

          Module ${VERSION} — Lecture seule.
          Les données brutes sont conservées sans modification.
        </div>
      `;

      /* Recherche */
      const searchInput = content.querySelector('#umq-search');

      searchInput?.addEventListener('input', (event) => {
        searchTerm = event.target.value.trim().toLowerCase();

        const selectionStart = event.target.selectionStart;

        renderContent();

        const newInput = container.querySelector('#umq-search');

        if (newInput) {
          newInput.focus();

          if (selectionStart !== null) {
            newInput.setSelectionRange(
              selectionStart,
              selectionStart
            );
          }
        }
      });

      /* Filtre statut */
      content
        .querySelector('#umq-status')
        ?.addEventListener('change', (event) => {
          statusFilter = event.target.value;
          renderContent();
        });

      /* Page précédente */
      content
        .querySelector('#umq-prev')
        ?.addEventListener('click', () => {
          if (currentData.page > 1) {
            refresh(currentData.page - 1);
          }
        });

      /* Page suivante */
      content
        .querySelector('#umq-next')
        ?.addEventListener('click', () => {
          if (currentData.page < currentData.totalPages) {
            refresh(currentData.page + 1);
          }
        });
    };

    /* ---------------------------------------------------
       ACTUALISATION
       --------------------------------------------------- */

    async function refresh(requestedPage = currentData.page || 1) {
      if (destroyed) return;

      const sequence = ++requestSequence;
      const organizationAtStart = getOrganization()?.id;

      if (!organizationAtStart) {
        showMessage(
          'Aucune organisation active. Sélectionnez une organisation.',
          'error'
        );
        return;
      }

      const button = container.querySelector('#umq-refresh');

      if (button) {
        button.disabled = true;
        button.textContent = 'Chargement...';
      }

      const content = container.querySelector('#umq-content');

      if (content) {
        content.innerHTML = `
          <div class="umq-empty">
            Récupération des données depuis Supabase...
          </div>
        `;
      }

      clearMessage();

      try {
        const result = await loadQualityData({
          page: requestedPage
        });

        /* Ignorer les anciennes requêtes */
        if (
          destroyed ||
          sequence !== requestSequence
        ) {
          return;
        }

        /* Vérifier l'organisation active */
        if (getOrganization()?.id !== organizationAtStart) {
          throw new Error(
            'L’organisation active a changé. Veuillez actualiser le module.'
          );
        }

        currentData = result;

        /* Réinitialiser le filtre si nécessaire */
        const availableStatuses = new Set(
          currentData.records.map(item =>
            normalizeStatus(item.processing_status)
          )
        );

        if (
          statusFilter !== 'all' &&
          !availableStatuses.has(statusFilter)
        ) {
          statusFilter = 'all';
        }

        renderContent();

      } catch (error) {
        if (
          destroyed ||
          sequence !== requestSequence
        ) {
          return;
        }

        console.error(
          '[U-MEAL PRO - QUALITÉ]',
          error
        );

        showMessage(
          safeErrorMessage(error),
          'error'
        );

        const target = container.querySelector('#umq-content');

        if (target) {
          target.innerHTML = `
            <div class="umq-empty">
              Les données n'ont pas pu être chargées.
              Vérifiez la connexion, les autorisations
              Supabase et l'organisation active.
            </div>
          `;
        }

      } finally {
        if (
          !destroyed &&
          sequence === requestSequence
        ) {
          const refreshButton =
            container.querySelector('#umq-refresh');

          if (refreshButton) {
            refreshButton.disabled = false;
            refreshButton.textContent = '↻ Actualiser';
          }
        }
      }
    }

    /* ---------------------------------------------------
       DÉMARRAGE
       --------------------------------------------------- */

    renderShell();
    refresh(1);

    /* ---------------------------------------------------
       DESTRUCTION / NETTOYAGE
       --------------------------------------------------- */

    container.addEventListener('um:quality-destroy', () => {
      destroyed = true;
      requestSequence++;
    }, { once: true });
  }

  /* =======================================================
     ENREGISTREMENT DU MODULE
     ======================================================= */

  UM.pages.qualite = renderQualityPage;

  UM.quality = {
    version: VERSION,
    render: renderQualityPage,
    refresh: loadQualityData,
    mode: 'read-only',
    pageSize: PAGE_SIZE,

    tables: [
      'data_import_records',
      'data_import_batches',
      'data_import_sources'
    ]
  };

  console.info(
    `[U-MEAL PRO] Module Contrôle qualité v${VERSION} chargé.`
  );

})(window);
