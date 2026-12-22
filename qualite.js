/* =========================================================
   U-MEAL PRO
   MODULE : CONTRÔLE QUALITÉ ET VALIDATION DES DONNÉES
   Version 2.1.0
   Compatible CORE 7.3.0
   SUPABASE : LECTURE DES IMPORTATIONS KOBO
   MULTI-ORGANISATIONS
   MODE LECTURE SEULE
   AUCUNE MODIFICATION DES DONNÉES BRUTES
   ========================================================= */

(function (window) {
  'use strict';

  const UM = window.UM = window.UM || {};
  UM.pages = UM.pages || {};

  const VERSION = '2.1.0';
  const PAGE_SIZE = 500;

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

  const formatNumber = (value) =>
    Number(value || 0).toLocaleString('fr-FR');

  const statusLabel = (status) => {
    const labels = {
      pending: 'En attente',
      validated: 'Validée',
      approved: 'Approuvée',
      processed: 'Traitée',
      rejected: 'Rejetée',
      failed: 'Erreur',
      duplicate: 'Doublon',
      reviewing: 'En cours de contrôle',
      completed: 'Terminé',
      processing: 'En cours',
      cancelled: 'Annulé'
    };

    return labels[String(status || '').toLowerCase()] ||
      status ||
      'Non défini';
  };

  const statusClass = (status) => {
    const value = String(status || '').toLowerCase();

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

    if (value === 'reviewing' || value === 'processing') {
      return 'umq-status-info';
    }

    return 'umq-status-pending';
  };

  const getRecordSummary = (rawData) => {
    if (!rawData || typeof rawData !== 'object') {
      return 'Aucun détail disponible';
    }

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

    const entries = Object.entries(rawData)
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
        displayValue = JSON.stringify(value);
      }

      displayValue = String(displayValue);

      if (displayValue.length > 90) {
        displayValue = displayValue.slice(0, 87) + '...';
      }

      return `${key.replace(/[_/]/g, ' ')} : ${displayValue}`;
    }).join(' | ');
  };

  /* =======================================================
     CONNEXION ET CONTEXTE
     ======================================================= */

  const getOrganization = () => {
    return UM.state?.organization || null;
  };

  const getSupabase = () => {
    if (typeof UM.getSupabase === 'function') {
      return UM.getSupabase();
    }

    return UM.state?.supabase || null;
  };

  /* =======================================================
     STYLES DU MODULE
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
        margin-bottom: 22px;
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
        font-size: 13px;
        background: #356B35;
        color: #fff;
      }

      .umq-button:hover {
        filter: brightness(.94);
      }

      .umq-button:disabled {
        opacity: .55;
        cursor: wait;
      }

      .umq-notice {
        padding: 12px 15px;
        margin-bottom: 18px;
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
        gap: 13px;
        margin-bottom: 20px;
      }

      .umq-kpi {
        padding: 17px;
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
        margin-bottom: 18px;
        min-width: 0;
      }

      .umq-panel-title {
        font-size: 15px;
        font-weight: 800;
        margin: 0 0 14px;
      }

      .umq-filters {
        display: grid;
        grid-template-columns: minmax(180px, 2fr) minmax(150px, 1fr);
        gap: 10px;
        margin-bottom: 14px;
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
        min-width: 720px;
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
        word-break: break-all;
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
        margin-bottom: 6px;
        overflow-wrap: anywhere;
      }

      .umq-batch-meta {
        font-size: 10px;
        color: var(--muted, #718096);
        line-height: 1.7;
      }

      .umq-footer {
        margin-top: 12px;
        font-size: 10px;
        color: var(--muted, #718096);
        line-height: 1.6;
      }

      @media (max-width: 850px) {
        .umq-kpis {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      @media (max-width: 560px) {
        .umq-kpis {
          grid-template-columns: repeat(2, minmax(0, 1fr));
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
      }
    `;

    document.head.appendChild(style);
  };

  /* =======================================================
     CHARGEMENT DES DONNÉES SUPABASE
     LECTURE SEULE
     ======================================================= */

  async function loadQualityData() {
    const organization = getOrganization();

    if (!organization?.id) {
      throw new Error(
        'Aucune organisation active. Sélectionnez une organisation avant de consulter les données.'
      );
    }

    if (
      typeof UM.isOnline === 'function' &&
      !UM.isOnline()
    ) {
      throw new Error(
        'La connexion Internet est indisponible. Le contrôle qualité nécessite actuellement une connexion.'
      );
    }

    const supabase = getSupabase();

    if (!supabase) {
      throw new Error(
        'La connexion à Supabase n’est pas disponible.'
      );
    }

    const organizationId = organization.id;

    const [
      recordsResult,
      batchesResult,
      sourcesResult
    ] = await Promise.all([

      supabase
        .from('data_import_records')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE),

      supabase
        .from('data_import_batches')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(100),

      supabase
        .from('data_import_sources')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(100)

    ]);

    if (recordsResult.error) {
      throw recordsResult.error;
    }

    if (batchesResult.error) {
      throw batchesResult.error;
    }

    if (sourcesResult.error) {
      throw sourcesResult.error;
    }

    return {
      records: recordsResult.data || [],
      batches: batchesResult.data || [],
      sources: sourcesResult.data || [],
      organization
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
      organization: null
    };

    let searchTerm = '';
    let statusFilter = 'all';

    /* ---------------------------------------------------
       STRUCTURE PRINCIPALE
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
              ↻ Actualiser les données
            </button>

          </div>

          <div id="umq-message"></div>

          <div class="umq-notice">
            <strong>Mode sécurisé — consultation seule.</strong>
            Ce module lit les données d'importation de
            l'organisation active. Les réponses Kobo brutes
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
        ?.addEventListener('click', refresh);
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

    /* ---------------------------------------------------
       IDENTIFICATION DES SOURCES ET DES LOTS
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
       FILTRAGE
       --------------------------------------------------- */

    const getFilteredRecords = () => {
      return currentData.records.filter(record => {

        const status = String(
          record.processing_status || 'pending'
        ).toLowerCase();

        const matchesStatus =
          statusFilter === 'all' ||
          status === statusFilter;

        if (!matchesStatus) {
          return false;
        }

        if (!searchTerm) {
          return true;
        }

        const searchable = [
          record.id,
          record.source_record_id,
          record.batch_id,
          record.target_table,
          getSourceName(record),
          JSON.stringify(record.raw_data || {})
        ].join(' ').toLowerCase();

        return searchable.includes(searchTerm);
      });
    };

    /* ---------------------------------------------------
       INDICATEURS
       --------------------------------------------------- */

    const renderKPIs = () => {
      const records = currentData.records;

      const pending = records.filter(
        item =>
          String(item.processing_status || 'pending')
            .toLowerCase() === 'pending'
      ).length;

      const processed = records.filter(
        item =>
          [
            'processed',
            'validated',
            'approved'
          ].includes(
            String(item.processing_status || '').toLowerCase()
          )
      ).length;

      const rejected = records.filter(
        item =>
          [
            'rejected',
            'failed'
          ].includes(
            String(item.processing_status || '').toLowerCase()
          )
      ).length;

      return `
        <div class="umq-kpis">

          <div class="umq-kpi">
            <div class="umq-kpi-label">
              Soumissions importées
            </div>
            <div class="umq-kpi-value">
              ${formatNumber(records.length)}
            </div>
            <div class="umq-kpi-note">
              Enregistrements chargés
            </div>
          </div>

          <div class="umq-kpi">
            <div class="umq-kpi-label">
              En attente de contrôle
            </div>
            <div class="umq-kpi-value">
              ${formatNumber(pending)}
            </div>
            <div class="umq-kpi-note">
              Statut pending
            </div>
          </div>

          <div class="umq-kpi">
            <div class="umq-kpi-label">
              Déjà traitées
            </div>
            <div class="umq-kpi-value">
              ${formatNumber(processed)}
            </div>
            <div class="umq-kpi-note">
              Statuts traités ou validés
            </div>
          </div>

          <div class="umq-kpi">
            <div class="umq-kpi-label">
              Rejetées ou en erreur
            </div>
            <div class="umq-kpi-value">
              ${formatNumber(rejected)}
            </div>
            <div class="umq-kpi-note">
              À examiner
            </div>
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
            Aucun lot d'importation trouvé pour cette organisation.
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
       TABLEAU DES SOUMISSIONS
       --------------------------------------------------- */

    const renderRecords = () => {
      const records = getFilteredRecords();

      const statuses = [...new Set(
        currentData.records.map(item =>
          String(item.processing_status || 'pending')
            .toLowerCase()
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
              placeholder="Rechercher une soumission, une source..."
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
            ${formatNumber(records.length)} résultat(s) affiché(s)
            sur ${formatNumber(currentData.records.length)}
            soumission(s) chargée(s).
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

                ${records.length ? records.map(record => `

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
                          JSON.stringify(
                            record.raw_data || {},
                            null,
                            2
                          )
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
                        ${escapeHTML(
                          getRecordSummary(record.raw_data)
                        )}
                      </div>
                    </td>

                    <td>
                      <span class="umq-badge ${statusClass(record.processing_status)}">
                        ${escapeHTML(
                          statusLabel(
                            record.processing_status || 'pending'
                          )
                        )}
                      </span>
                    </td>

                    <td>
                      ${escapeHTML(formatDate(record.created_at))}
                    </td>

                  </tr>

                `).join('') : `

                  <tr>
                    <td colspan="6">
                      <div class="umq-empty">
                        Aucune soumission ne correspond à votre recherche.
                      </div>
                    </td>
                  </tr>

                `}

              </tbody>

            </table>

          </div>

          ${currentData.records.length >= PAGE_SIZE ? `

            <div class="umq-notice umq-warning"
              style="margin-top:14px;margin-bottom:0">

              Limite d'affichage atteinte :
              ${PAGE_SIZE} soumissions chargées.
              Une pagination sera nécessaire pour examiner
              les enregistrements suivants.

            </div>

          ` : ''}

        </div>
      `;
    };

    /* ---------------------------------------------------
       RENDU DES DONNÉES
       --------------------------------------------------- */

    const renderContent = () => {
      const content = container.querySelector('#umq-content');

      if (!content) return;

      content.innerHTML = `

        ${renderKPIs()}

        <div class="umq-panel">

          <h3 class="umq-panel-title">
            Historique des lots d'importation
          </h3>

          ${renderBatches()}

        </div>

        ${renderRecords()}

        <div class="umq-footer">

          Organisation active :
          <strong>
            ${escapeHTML(
              currentData.organization?.name || 'Non définie'
            )}
          </strong>.

          Module ${VERSION} — Consultation des données
          d'importation uniquement.

        </div>

      `;

      /* Recherche */
      content
        .querySelector('#umq-search')
        ?.addEventListener('input', (event) => {

          searchTerm = event.target.value.trim().toLowerCase();

          renderContent();

          const input = content.querySelector('#umq-search');

          if (input) {
            input.focus();

            input.setSelectionRange(
              input.value.length,
              input.value.length
            );
          }

        });

      /* Filtre statut */
      content
        .querySelector('#umq-status')
        ?.addEventListener('change', (event) => {

          statusFilter = event.target.value;

          renderContent();

        });
    };

    /* ---------------------------------------------------
       ACTUALISATION DES DONNÉES
       --------------------------------------------------- */

    async function refresh() {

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

      const message = container.querySelector('#umq-message');

      if (message) {
        message.innerHTML = '';
      }

      try {

        currentData = await loadQualityData();

        renderContent();

      } catch (error) {

        console.error(
          '[U-MEAL PRO - QUALITÉ]',
          error
        );

        const messageText =
          typeof UM.errorMessage === 'function'
            ? UM.errorMessage(error)
            : (
                error?.message ||
                'Une erreur est survenue pendant le chargement.'
              );

        showMessage(messageText, 'error');

        if (content) {
          content.innerHTML = `
            <div class="umq-empty">
              Les données n'ont pas pu être chargées.
              Vérifiez la connexion et les autorisations Supabase.
            </div>
          `;
        }

      } finally {

        const refreshButton =
          container.querySelector('#umq-refresh');

        if (refreshButton) {
          refreshButton.disabled = false;
          refreshButton.textContent = '↻ Actualiser les données';
        }

      }
    }

    /* Démarrage du module */
    renderShell();
    refresh();
  }

  /* =======================================================
     ENREGISTREMENT DANS U-MEAL PRO
     ======================================================= */

  UM.pages = UM.pages || {};

  UM.pages.qualite = renderQualityPage;

  UM.quality = {
    version: VERSION,
    render: renderQualityPage,
    refresh: loadQualityData,
    mode: 'read-only',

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
