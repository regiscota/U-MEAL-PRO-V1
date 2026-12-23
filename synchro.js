
/* ============================================================
   U-MEAL PRO V1
   MODULE DE SYNCHRONISATION KOBO
   VERSION 1.1.2

   Compatible avec :
   - core.js v7.3.0
   - sync-kobo-submissions/index.ts v3.1.0

   CORRECTIONS :
   - Utilisation de UM.getSupabase() du Core v7.3.0.
   - Compatibilité avec UM.state.supabase.
   - Vérification de la disponibilité du client Supabase.
   - Transmission explicite de organization_id.
   - Synchronisation limitée à l'organisation active.
   - Synchronisation individuelle ou générale.
   - Calcul réel des totaux à partir de results[].
   - Affichage détaillé de chaque source.
   - Distinction des sources terminées, échouées et non traitées.
   - Affichage des soumissions ajoutées et doublons.
   - Affichage des identifiants manquants.
   - Protection contre les doubles lancements.
   - Conservation des fonctionnalités du module.
   ============================================================ */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error('[U-MEAL PRO] Core indisponible.');
    return;
  }

  const VERSION = '1.1.2';
  const FUNCTION_NAME = 'sync-kobo-submissions';
  const TABLE_SOURCES = 'data_import_sources';

  let sources = [];
  let isSynchronizing = false;
  let lastResult = null;

  /* ============================================================
     OUTILS
     ============================================================ */

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function notify(message, type = 'info') {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type);
    } else {
      console.log('[U-MEAL PRO]', message);
    }
  }

  /*
   * CORRECTION PRINCIPALE :
   *
   * core.js v7.3.0 expose le client par :
   *   UM.getSupabase()
   *   UM.state.supabase
   *
   * Il ne définit pas UM.supabase ni UM.client.
   */

  function getSupabase() {
    let client = null;

    if (typeof UM.getSupabase === 'function') {
      try {
        client = UM.getSupabase();
      } catch (error) {
        console.error(
          '[U-MEAL PRO] UM.getSupabase() :',
          error
        );
      }
    }

    if (
      !client &&
      UM.state &&
      UM.state.supabase
    ) {
      client = UM.state.supabase;
    }

    if (
      !client ||
      typeof client.from !== 'function' ||
      !client.functions ||
      typeof client.functions.invoke !== 'function'
    ) {
      throw new Error(
        'Client Supabase indisponible ou incomplet. ' +
        'Vérifiez le chargement de core.js v7.3.0 ' +
        'et de la bibliothèque Supabase.'
      );
    }

    return client;
  }

  function getActiveOrganization() {
    if (typeof UM.organization !== 'function') {
      throw new Error(
        'La fonction UM.organization() est indisponible.'
      );
    }

    const organization = UM.organization();

    if (!organization) {
      throw new Error(
        'Aucune organisation active.'
      );
    }

    const id =
      organization.id ||
      organization.organization_id ||
      organization.organizationId;

    if (!id) {
      throw new Error(
        'Identifiant de l’organisation active introuvable.'
      );
    }

    return {
      id: String(id),
      name:
        organization.name ||
        organization.organization_name ||
        'Organisation active'
    };
  }

  function isOnline() {
    if (typeof UM.isOnline === 'function') {
      return UM.isOnline();
    }

    return navigator.onLine !== false;
  }

  function formatDate(value) {
    if (!value) return 'Non disponible';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Non disponible';
    }

    return date.toLocaleString('fr-FR');
  }

  function setStatus(message, type = 'info') {
    const element = document.getElementById(
      'synchro-status-message'
    );

    if (!element) return;

    const colors = {
      success: '#237a3b',
      error: '#b42318',
      warning: '#9a6700',
      info: '#356B35'
    };

    element.style.color = colors[type] || colors.info;
    element.textContent = message;
  }

  function setProgress(value) {
    const progress = document.getElementById(
      'synchro-progress'
    );

    const label = document.getElementById(
      'synchro-progress-label'
    );

    if (!progress) return;

    const percentage = Math.max(
      0,
      Math.min(100, Number(value) || 0)
    );

    progress.style.width = percentage + '%';

    if (label) {
      label.textContent = percentage + '%';
    }
  }

  function setButtonsDisabled(disabled) {
    document.querySelectorAll(
      '.synchro-action-button'
    ).forEach(function (button) {
      button.disabled = Boolean(disabled);
      button.style.opacity = disabled ? '0.6' : '1';
      button.style.cursor = disabled
        ? 'not-allowed'
        : 'pointer';
    });
  }

  async function confirmAction(message) {
    if (typeof UM.confirm === 'function') {
      return Boolean(await UM.confirm(message));
    }

    return window.confirm(message);
  }

  /* ============================================================
     CHARGEMENT DES SOURCES
     ============================================================ */

  async function loadSources() {
    const organization = getActiveOrganization();
    const supabase = getSupabase();

    const { data, error } = await supabase
      .from(TABLE_SOURCES)
      .select('*')
      .eq('organization_id', organization.id)
      .eq('source_type', 'kobo')
      .eq('active', true)
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(
        'Chargement des sources impossible : ' +
        error.message
      );
    }

    sources = (Array.isArray(data) ? data : [])
      .filter(function (source) {
        return (
          source &&
          String(source.organization_id) === organization.id &&
          source.source_type === 'kobo' &&
          source.active === true
        );
      });

    return sources;
  }

  /* ============================================================
     AFFICHAGE DES SOURCES
     ============================================================ */

  function renderSources() {
    const container = document.getElementById(
      'synchro-sources-list'
    );

    if (!container) return;

    if (!sources.length) {
      container.innerHTML = `
        <div class="synchro-empty">
          <strong>Aucune source Kobo active.</strong>
          <p>
            Aucune source Kobo active n'est enregistrée
            pour cette organisation.
          </p>
        </div>
      `;

      return;
    }

    container.innerHTML = sources.map(function (source) {
      return `
        <div class="synchro-source-card">
          <div class="synchro-source-information">
            <strong>
              ${escapeHtml(source.source_name)}
            </strong>

            <div class="synchro-source-details">
              ${escapeHtml(
                source.form_name || 'Formulaire non précisé'
              )}
            </div>

            <div class="synchro-source-details">
              Identifiant Kobo :
              ${escapeHtml(source.asset_uid || 'Non renseigné')}
            </div>
          </div>

          <button
            type="button"
            class="synchro-action-button synchro-source-button"
            data-source-id="${escapeHtml(source.id)}"
            ${isSynchronizing ? 'disabled' : ''}
          >
            Synchroniser
          </button>
        </div>
      `;
    }).join('');

    container.querySelectorAll(
      '.synchro-source-button'
    ).forEach(function (button) {
      button.addEventListener('click', function () {
        synchronizeSource(
          button.getAttribute('data-source-id')
        );
      });
    });
  }

  /* ============================================================
     NORMALISATION DES RÉSULTATS EDGE
     ============================================================ */

  function normalizeResults(response) {
    const rawResults = Array.isArray(response?.results)
      ? response.results
      : [];

    const results = rawResults.map(function (item) {
      return {
        source_id: item.source_id || null,
        source_name: item.source_name || 'Source sans nom',
        status: item.status || 'unknown',
        total_rows: Number(item.total_rows || 0),
        inserted_rows: Number(item.inserted_rows || 0),
        duplicate_rows: Number(item.duplicate_rows || 0),
        missing_identifier_rows: Number(
          item.missing_identifier_rows || 0
        ),
        errors: Number(item.errors || 0),
        error: item.error || null,
        batch_id: item.batch_id || null
      };
    });

    const totals = results.reduce(function (acc, item) {
      acc.total_rows += item.total_rows;
      acc.inserted_rows += item.inserted_rows;
      acc.duplicate_rows += item.duplicate_rows;
      acc.missing_identifier_rows +=
        item.missing_identifier_rows;
      acc.errors += item.errors;

      if (item.status === 'failed') {
        acc.failed_sources++;
      } else if (
        item.status === 'completed' ||
        item.status === 'completed_with_errors'
      ) {
        acc.completed_sources++;
      }

      return acc;
    }, {
      total_rows: 0,
      inserted_rows: 0,
      duplicate_rows: 0,
      missing_identifier_rows: 0,
      errors: 0,
      completed_sources: 0,
      failed_sources: 0
    });

    totals.sources_discovered = Number(
      response?.sources_discovered ?? results.length
    );

    totals.sources_processed = Number(
      response?.sources_processed ?? results.length
    );

    totals.not_processed_sources = Number(
      response?.not_processed_sources ??
      Math.max(
        0,
        totals.sources_discovered - totals.sources_processed
      )
    );

    return {
      success: response?.success === true,
      organization_id: response?.organization_id || null,
      version: response?.version || null,
      synchronized_at: response?.synchronized_at || null,
      duration_ms: Number(response?.duration_ms || 0),
      message: response?.message || '',
      results: results,
      totals: totals
    };
  }

  /* ============================================================
     AFFICHAGE DU RÉCAPITULATIF
     ============================================================ */

  function renderResult(response) {
    const container = document.getElementById(
      'synchro-result'
    );

    if (!container) return;

    if (!response) {
      container.innerHTML = `
        <p>Aucune synchronisation effectuée.</p>
      `;
      return;
    }

    const result = normalizeResults(response);
    const totals = result.totals;

    const statusLabel = result.success
      ? 'Synchronisation terminée avec succès.'
      : 'Synchronisation terminée avec des anomalies.';

    const sourceRows = result.results.map(function (item) {
      const statusClass = item.status === 'failed'
        ? 'synchro-badge-error'
        : item.status === 'completed_with_errors'
        ? 'synchro-badge-warning'
        : item.status === 'completed'
        ? 'synchro-badge-success'
        : 'synchro-badge-neutral';

      const itemStatusLabel = item.status === 'failed'
        ? 'Échec'
        : item.status === 'completed_with_errors'
        ? 'Terminée avec anomalies'
        : item.status === 'completed'
        ? 'Terminée'
        : escapeHtml(item.status);

      return `
        <div class="synchro-detail-card">

          <div class="synchro-detail-header">
            <strong>
              ${escapeHtml(item.source_name)}
            </strong>

            <span class="synchro-badge ${statusClass}">
              ${itemStatusLabel}
            </span>
          </div>

          <div class="synchro-detail-grid">
            <div>
              <strong>${item.total_rows}</strong>
              <span>Lues</span>
            </div>

            <div>
              <strong>${item.inserted_rows}</strong>
              <span>Insérées</span>
            </div>

            <div>
              <strong>${item.duplicate_rows}</strong>
              <span>Doublons</span>
            </div>

            <div>
              <strong>${item.missing_identifier_rows}</strong>
              <span>Sans identifiant</span>
            </div>

            <div>
              <strong>${item.errors}</strong>
              <span>Erreurs</span>
            </div>
          </div>

          ${
            item.batch_id
              ? `
                <div class="synchro-small-text">
                  Lot : ${escapeHtml(item.batch_id)}
                </div>
              `
              : ''
          }

          ${
            item.error
              ? `
                <div class="synchro-error-text">
                  ${escapeHtml(item.error)}
                </div>
              `
              : ''
          }

        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="synchro-result-card">

        <h3>${statusLabel}</h3>

        <p>
          ${escapeHtml(result.message)}
        </p>

        <div class="synchro-result-grid">

          <div>
            <strong>${totals.sources_discovered}</strong>
            <span>Sources identifiées</span>
          </div>

          <div>
            <strong>${totals.sources_processed}</strong>
            <span>Sources traitées</span>
          </div>

          <div>
            <strong>${totals.completed_sources}</strong>
            <span>Sources terminées</span>
          </div>

          <div>
            <strong>${totals.failed_sources}</strong>
            <span>Sources échouées</span>
          </div>

          <div>
            <strong>${totals.not_processed_sources}</strong>
            <span>Non traitées</span>
          </div>

          <div>
            <strong>${totals.total_rows}</strong>
            <span>Soumissions lues</span>
          </div>

          <div>
            <strong>${totals.inserted_rows}</strong>
            <span>Nouvelles soumissions</span>
          </div>

          <div>
            <strong>${totals.duplicate_rows}</strong>
            <span>Doublons ignorés</span>
          </div>

          <div>
            <strong>${totals.missing_identifier_rows}</strong>
            <span>Identifiants manquants</span>
          </div>

          <div>
            <strong>${totals.errors}</strong>
            <span>Erreurs de sources</span>
          </div>

        </div>

        <h4>Détail par source</h4>

        ${
          sourceRows ||
          '<p>Aucun résultat individuel retourné.</p>'
        }

        <div class="synchro-result-date">
          Date : ${formatDate(
            result.synchronized_at || new Date().toISOString()
          )}
        </div>

        <div class="synchro-result-date">
          Durée : ${(result.duration_ms / 1000).toFixed(1)} secondes
        </div>

      </div>
    `;
  }

  /* ============================================================
     APPEL EDGE FUNCTION
     ============================================================ */

  async function invokeSynchronization(sourceId = null) {
    const organization = getActiveOrganization();
    const supabase = getSupabase();

    if (!isOnline()) {
      throw new Error(
        'Connexion Internet nécessaire pour synchroniser Kobo.'
      );
    }

    if (sourceId) {
      const selectedSource = sources.find(function (source) {
        return String(source.id) === String(sourceId);
      });

      if (!selectedSource) {
        throw new Error(
          'La source sélectionnée est absente de l’organisation active.'
        );
      }

      if (
        String(selectedSource.organization_id) !== organization.id
      ) {
        throw new Error(
          'La source appartient à une autre organisation.'
        );
      }
    }

    const payload = {
      organization_id: organization.id
    };

    if (sourceId) {
      payload.source_id = String(sourceId);
    }

    setStatus(
      'Synchronisation en cours pour ' + organization.name + '...',
      'info'
    );

    setProgress(10);

    /*
     * Une réponse HTTP en erreur peut contenir des résultats
     * individuels. Nous essayons de récupérer le corps JSON
     * pour conserver les détails disponibles.
     */

    const { data, error } = await supabase.functions.invoke(
      FUNCTION_NAME,
      {
        body: payload
      }
    );

    setProgress(90);

    if (data) {
      lastResult = data;
      renderResult(data);
    }

    if (error) {
      let details = error.message || 'Erreur inconnue';

      if (error.context) {
        try {
          if (typeof error.context.json === 'function') {
            const body = await error.context.json();

            if (body?.error) {
              details = body.error;
            } else if (body?.message) {
              details = body.message;
            }

            if (body?.results) {
              lastResult = body;
              renderResult(body);
            }
          }
        } catch (ignored) {
          // Le message Supabase reste disponible.
        }
      }

      throw new Error(details);
    }

    if (!data) {
      throw new Error(
        'La fonction Edge n’a retourné aucune donnée.'
      );
    }

    if (data.success !== true) {
      throw new Error(
        data.message ||
        data.error ||
        'La synchronisation a rencontré des anomalies.'
      );
    }

    setProgress(100);

    return data;
  }

  /* ============================================================
     SYNCHRONISATION INDIVIDUELLE
     ============================================================ */

  async function synchronizeSource(sourceId) {
    if (isSynchronizing) {
      notify(
        'Une synchronisation est déjà en cours.',
        'warning'
      );
      return;
    }

    const source = sources.find(function (item) {
      return String(item.id) === String(sourceId);
    });

    if (!source) {
      notify('Source Kobo introuvable.', 'error');
      return;
    }

    let confirmed = false;

    try {
      confirmed = await confirmAction(
        'Confirmer la synchronisation de "' +
        source.source_name +
        '" ?'
      );
    } catch (error) {
      notify('Impossible de confirmer cette action.', 'error');
      return;
    }

    if (!confirmed) return;

    isSynchronizing = true;
    setButtonsDisabled(true);
    setProgress(0);

    try {
      const result = await invokeSynchronization(sourceId);

      renderResult(result);

      setStatus(
        result.message || 'Synchronisation terminée.',
        'success'
      );

      notify(
        result.message || 'Synchronisation terminée.',
        'success'
      );

    } catch (error) {
      console.error(
        '[U-MEAL PRO] Synchronisation individuelle :',
        error
      );

      setStatus(
        error.message || 'Erreur de synchronisation.',
        'error'
      );

      notify(
        error.message || 'Erreur de synchronisation.',
        'error'
      );

    } finally {
      isSynchronizing = false;
      setButtonsDisabled(false);
      renderSources();
    }
  }

  /* ============================================================
     SYNCHRONISATION GÉNÉRALE
     ============================================================ */

  async function synchronizeAll() {
    if (isSynchronizing) {
      notify(
        'Une synchronisation est déjà en cours.',
        'warning'
      );
      return;
    }

    if (!sources.length) {
      notify(
        'Aucune source Kobo active.',
        'warning'
      );
      return;
    }

    const organization = getActiveOrganization();

    let confirmed = false;

    try {
      confirmed = await confirmAction(
        'Synchroniser toutes les sources Kobo actives de "' +
        organization.name +
        '" ?'
      );
    } catch (error) {
      notify('Impossible de confirmer cette action.', 'error');
      return;
    }

    if (!confirmed) return;

    isSynchronizing = true;
    setButtonsDisabled(true);
    setProgress(0);

    try {
      const result = await invokeSynchronization(null);

      renderResult(result);

      setStatus(
        result.message || 'Synchronisation générale terminée.',
        result.success ? 'success' : 'warning'
      );

      notify(
        result.message || 'Synchronisation générale terminée.',
        result.success ? 'success' : 'warning'
      );

    } catch (error) {
      console.error(
        '[U-MEAL PRO] Synchronisation générale :',
        error
      );

      setStatus(
        error.message || 'Erreur de synchronisation.',
        'error'
      );

      notify(
        error.message || 'Erreur de synchronisation.',
        'error'
      );

    } finally {
      isSynchronizing = false;
      setButtonsDisabled(false);
      renderSources();
    }
  }

  /* ============================================================
     ACTUALISATION
     ============================================================ */

  async function refreshSources() {
    try {
      setStatus('Chargement des sources Kobo...', 'info');

      await loadSources();

      renderSources();

      const organization = getActiveOrganization();

      const organizationLabel = document.getElementById(
        'synchro-organization-name'
      );

      if (organizationLabel) {
        organizationLabel.textContent = organization.name;
      }

      setStatus(
        sources.length
          ? sources.length + ' source(s) Kobo active(s) disponibles.'
          : 'Aucune source Kobo active pour cette organisation.',
        sources.length ? 'success' : 'warning'
      );

    } catch (error) {
      console.error(
        '[U-MEAL PRO] Actualisation des sources :',
        error
      );

      setStatus(
        error.message || 'Erreur de chargement.',
        'error'
      );

      const container = document.getElementById(
        'synchro-sources-list'
      );

      if (container) {
        container.innerHTML = `
          <div class="synchro-error">
            ${escapeHtml(error.message)}
          </div>
        `;
      }

      notify(
        error.message || 'Erreur de chargement des sources.',
        'error'
      );
    }
  }

  /* ============================================================
     INTERFACE
     ============================================================ */

  function render(container) {
    if (!container) {
      console.error(
        '[U-MEAL PRO] Conteneur Synchronisation absent.'
      );
      return;
    }

    let organization;

    try {
      organization = getActiveOrganization();
    } catch (error) {
      container.innerHTML = `
        <div class="synchro-error">
          ${escapeHtml(error.message)}
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <style>
        .synchro-module {
          display: flex;
          flex-direction: column;
          gap: 18px;
          color: var(--text-color, #333);
        }

        .synchro-header,
        .synchro-panel {
          padding: 18px;
          border-radius: 12px;
          background: var(--card-bg, #fff);
          border: 1px solid var(--border-color, #ddd);
        }

        .synchro-header h2 {
          margin: 0 0 8px;
          color: #356B35;
        }

        .synchro-panel h3 {
          margin-top: 0;
        }

        .synchro-toolbar {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin: 14px 0;
        }

        .synchro-action-button {
          border: 0;
          border-radius: 8px;
          padding: 10px 15px;
          background: #356B35;
          color: white;
          font-weight: 600;
          cursor: pointer;
        }

        .synchro-source-card {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 14px;
          margin: 10px 0;
          border: 1px solid var(--border-color, #ddd);
          border-radius: 10px;
        }

        .synchro-source-information {
          min-width: 0;
          overflow-wrap: anywhere;
        }

        .synchro-source-details,
        .synchro-small-text {
          margin-top: 5px;
          font-size: 12px;
          opacity: .75;
        }

        .synchro-status {
          padding: 10px 12px;
          border-radius: 8px;
          background: var(--background-secondary, #f5f5f5);
        }

        .synchro-progress-container {
          height: 9px;
          margin-top: 12px;
          overflow: hidden;
          border-radius: 20px;
          background: #e5e5e5;
        }

        .synchro-progress {
          width: 0;
          height: 100%;
          border-radius: 20px;
          background: #356B35;
          transition: width .25s ease;
        }

        .synchro-progress-label {
          display: block;
          margin-top: 5px;
          font-size: 12px;
          text-align: right;
        }

        .synchro-empty,
        .synchro-error {
          padding: 14px;
          border-radius: 8px;
          background: var(--background-secondary, #f5f5f5);
        }

        .synchro-error {
          color: #b42318;
        }

        .synchro-result-card {
          padding: 15px;
          border: 1px solid var(--border-color, #ddd);
          border-radius: 10px;
        }

        .synchro-result-grid,
        .synchro-detail-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(115px, 1fr));
          gap: 10px;
          margin: 14px 0;
        }

        .synchro-result-grid > div,
        .synchro-detail-grid > div {
          display: flex;
          flex-direction: column;
          gap: 5px;
          padding: 12px;
          border-radius: 8px;
          background: var(--background-secondary, #f5f5f5);
        }

        .synchro-result-grid strong,
        .synchro-detail-grid strong {
          font-size: 21px;
          color: #356B35;
        }

        .synchro-result-grid span,
        .synchro-detail-grid span {
          font-size: 12px;
          opacity: .8;
        }

        .synchro-detail-card {
          padding: 14px;
          margin: 12px 0;
          border: 1px solid var(--border-color, #ddd);
          border-radius: 10px;
        }

        .synchro-detail-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 8px;
        }

        .synchro-badge {
          display: inline-block;
          padding: 5px 9px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 600;
        }

        .synchro-badge-success {
          background: #e6f4ea;
          color: #237a3b;
        }

        .synchro-badge-warning {
          background: #fff4d6;
          color: #805b00;
        }

        .synchro-badge-error {
          background: #fde8e7;
          color: #b42318;
        }

        .synchro-badge-neutral {
          background: #eee;
          color: #555;
        }

        .synchro-error-text {
          margin-top: 10px;
          color: #b42318;
          font-size: 13px;
        }

        .synchro-result-date {
          margin-top: 10px;
          font-size: 12px;
          opacity: .75;
        }

        @media (max-width: 600px) {
          .synchro-source-card {
            align-items: stretch;
            flex-direction: column;
          }

          .synchro-source-button {
            width: 100%;
          }
        }
      </style>

      <div class="synchro-module">

        <div class="synchro-header">
          <h2>Synchronisation Kobo</h2>

          <p>
            Synchronisation des soumissions KoboToolbox
            vers la base de données U-MEAL PRO.
          </p>

          <p>
            <strong>Organisation active :</strong>
            <span id="synchro-organization-name">
              ${escapeHtml(organization.name)}
            </span>
          </p>

          <p>
            <strong>Version :</strong> ${VERSION}
          </p>
        </div>

        <div class="synchro-panel">
          <h3>Actions de synchronisation</h3>

          <p>
            La synchronisation générale traite uniquement
            les sources Kobo actives de l'organisation affichée.
          </p>

          <div class="synchro-toolbar">
            <button
              type="button"
              id="synchro-all-button"
              class="synchro-action-button"
            >
              Synchroniser toutes les sources
            </button>

            <button
              type="button"
              id="synchro-refresh-button"
              class="synchro-action-button"
            >
              Actualiser les sources
            </button>
          </div>

          <div class="synchro-status">
            <span id="synchro-status-message">
              Chargement...
            </span>
          </div>

          <div class="synchro-progress-container">
            <div
              id="synchro-progress"
              class="synchro-progress"
            ></div>
          </div>

          <span
            id="synchro-progress-label"
            class="synchro-progress-label"
          >0%</span>
        </div>

        <div class="synchro-panel">
          <h3>Sources Kobo de l'organisation</h3>

          <div id="synchro-sources-list">
            Chargement...
          </div>
        </div>

        <div class="synchro-panel">
          <h3>Résultats de synchronisation</h3>

          <div id="synchro-result">
            <p>
              Aucune synchronisation effectuée dans cette session.
            </p>
          </div>
        </div>

      </div>
    `;

    document.getElementById(
      'synchro-all-button'
    )?.addEventListener('click', synchronizeAll);

    document.getElementById(
      'synchro-refresh-button'
    )?.addEventListener('click', refreshSources);

    refreshSources();
  }

  /* ============================================================
     ENREGISTREMENT DU MODULE
     ============================================================ */

  UM.pages = UM.pages || {};

  UM.pages.synchro = {
    title: 'Synchronisation Kobo',
    version: VERSION,
    render: render,
    refresh: refreshSources,
    synchronizeAll: synchronizeAll,
    synchronizeSource: synchronizeSource
  };

  console.log(
    '[U-MEAL PRO] Synchronisation Kobo v' +
    VERSION +
    ' chargée.'
  );

})();



  
