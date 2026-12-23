

/* ============================================================
   U-MEAL PRO
   MODULE : SYNCHRONISATION KOBO
   Version : 1.1.0

   Corrections :
   - Transmission obligatoire de organization_id
   - Synchronisation limitée à l'organisation active
   - Synchronisation d'une source ou de toutes les sources
   - Vérification de l'appartenance des sources à l'organisation
   - Protection contre les doubles lancements
   - Gestion des erreurs et des réponses Edge Function
   - Aucun changement de l'organisation active
   ============================================================ */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error('[U-MEAL] Core indisponible : synchro.js');
    return;
  }

  const VERSION = '1.1.0';
  const FUNCTION_NAME = 'sync-kobo-submissions';
  const TABLE_SOURCES = 'data_import_sources';

  let currentContainer = null;
  let isSynchronizing = false;
  let sources = [];
  let lastResult = null;

  /* ============================================================
     UTILITAIRES
     ============================================================ */

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function notify(message, type) {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type || 'info');
      return;
    }

    console.log('[U-MEAL]', message);
  }

  function showError(message) {
    notify(message, 'error');
  }

  function showSuccess(message) {
    notify(message, 'success');
  }

  function showInfo(message) {
    notify(message, 'info');
  }

  function getSupabase() {
    if (UM.supabase) return UM.supabase;

    if (UM.client) return UM.client;

    throw new Error(
      'Client Supabase indisponible dans le Core U-MEAL PRO.'
    );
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
        'Aucune organisation active. Sélectionnez une organisation.'
      );
    }

    const organizationId =
      organization.id ||
      organization.organization_id ||
      organization.organizationId;

    if (!organizationId) {
      throw new Error(
        'Impossible de déterminer l’identifiant de l’organisation active.'
      );
    }

    return {
      id: String(organizationId),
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

  function setStatus(message, type) {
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
    const buttons = document.querySelectorAll(
      '.synchro-action-button'
    );

    buttons.forEach(function (button) {
      button.disabled = Boolean(disabled);
      button.style.opacity = disabled ? '0.6' : '1';
      button.style.cursor = disabled ? 'not-allowed' : 'pointer';
    });
  }

  function formatDate(value) {
    if (!value) return 'Non disponible';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Non disponible';
    }

    return date.toLocaleString('fr-FR');
  }

  /* ============================================================
     CHARGEMENT DES SOURCES KOBO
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
        'Impossible de charger les sources Kobo : ' + error.message
      );
    }

    sources = Array.isArray(data) ? data : [];

    // Vérification supplémentaire du périmètre organisationnel.
    sources = sources.filter(function (source) {
      return (
        source &&
        String(source.organization_id) === organization.id &&
        source.active === true &&
        source.source_type === 'kobo'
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

    let html = '';

    sources.forEach(function (source) {
      const sourceId = escapeHtml(source.id);
      const sourceName = escapeHtml(source.source_name);
      const formName = escapeHtml(
        source.form_name || 'Formulaire non précisé'
      );

      html += `
        <div class="synchro-source-card">
          <div class="synchro-source-information">
            <strong>${sourceName}</strong>
            <div class="synchro-source-details">
              ${formName}
            </div>
            <div class="synchro-source-details">
              ${source.asset_uid
                ? 'Identifiant Kobo : ' + escapeHtml(source.asset_uid)
                : 'Identifiant Kobo non renseigné'}
            </div>
          </div>

          <button
            type="button"
            class="synchro-action-button synchro-source-button"
            data-source-id="${sourceId}"
            ${isSynchronizing ? 'disabled' : ''}
          >
            Synchroniser
          </button>
        </div>
      `;
    });

    container.innerHTML = html;

    container
      .querySelectorAll('.synchro-source-button')
      .forEach(function (button) {
        button.addEventListener('click', function () {
          const sourceId = button.getAttribute('data-source-id');

          if (sourceId) {
            synchronizeSource(sourceId);
          }
        });
      });
  }

  /* ============================================================
     AFFICHAGE DU RESULTAT
     ============================================================ */

  function renderResult(result) {
    const container = document.getElementById(
      'synchro-result'
    );

    if (!container) return;

    if (!result) {
      container.innerHTML = '';
      return;
    }

    const summary = result.summary || result.stats || {};

    const totalSources =
      result.total_sources ??
      result.sources_processed ??
      summary.total_sources ??
      0;

    const totalInserted =
      result.inserted_records ??
      result.total_inserted ??
      summary.inserted_records ??
      summary.inserted ??
      0;

    const totalDuplicates =
      result.duplicate_records ??
      result.total_duplicates ??
      summary.duplicate_records ??
      summary.duplicates ??
      0;

    const totalMissing =
      result.missing_records ??
      result.total_missing ??
      summary.missing_records ??
      summary.missing ??
      0;

    const totalErrors =
      result.errors_count ??
      result.total_errors ??
      summary.errors ??
      0;

    const status = result.success === false
      ? 'Synchronisation terminée avec des erreurs.'
      : 'Synchronisation terminée.';

    container.innerHTML = `
      <div class="synchro-result-card">
        <h3>Résultat de la synchronisation</h3>

        <p>${escapeHtml(status)}</p>

        <div class="synchro-result-grid">
          <div>
            <strong>${escapeHtml(totalSources)}</strong>
            <span>Sources traitées</span>
          </div>

          <div>
            <strong>${escapeHtml(totalInserted)}</strong>
            <span>Enregistrements ajoutés</span>
          </div>

          <div>
            <strong>${escapeHtml(totalDuplicates)}</strong>
            <span>Doublons ignorés</span>
          </div>

          <div>
            <strong>${escapeHtml(totalMissing)}</strong>
            <span>Identifiants manquants</span>
          </div>

          <div>
            <strong>${escapeHtml(totalErrors)}</strong>
            <span>Erreurs</span>
          </div>
        </div>

        <div class="synchro-result-date">
          Dernière réponse : ${formatDate(new Date().toISOString())}
        </div>

        ${
          Array.isArray(result.results)
            ? result.results.map(function (item) {
                return `
                  <div class="synchro-source-result">
                    <strong>
                      ${escapeHtml(item.source_name || item.source_id || 'Source')}
                    </strong>
                    <span>
                      ${escapeHtml(item.status || 'Résultat reçu')}
                    </span>
                    ${
                      item.error
                        ? `<p>${escapeHtml(item.error)}</p>`
                        : ''
                    }
                  </div>
                `;
              }).join('')
            : ''
        }
      </div>
    `;
  }

  /* ============================================================
     APPEL DE LA FONCTION EDGE
     ============================================================ */

  async function invokeSynchronization(sourceId) {
    const organization = getActiveOrganization();
    const supabase = getSupabase();

    if (!isOnline()) {
      throw new Error(
        'Connexion Internet nécessaire pour synchroniser les données Kobo.'
      );
    }

    if (sourceId) {
      const selectedSource = sources.find(function (source) {
        return String(source.id) === String(sourceId);
      });

      if (!selectedSource) {
        throw new Error(
          'Cette source Kobo ne fait pas partie de l’organisation active.'
        );
      }

      if (
        String(selectedSource.organization_id) !== organization.id
      ) {
        throw new Error(
          'Sécurité : la source sélectionnée appartient à une autre organisation.'
        );
      }
    }

    /*
      IMPORTANT :
      organization_id est désormais transmis explicitement.
      La fonction Edge doit toujours appliquer ce périmètre.
    */
    const payload = {
      organization_id: organization.id
    };

    if (sourceId) {
      payload.source_id = String(sourceId);
    }

    setStatus(
      'Synchronisation en cours pour : ' + organization.name,
      'info'
    );

    setProgress(10);

    const { data, error } = await supabase.functions.invoke(
      FUNCTION_NAME,
      {
        body: payload
      }
    );

    setProgress(90);

    if (error) {
      let details = error.message || 'Erreur inconnue';

      if (error.context) {
        try {
          if (typeof error.context.json === 'function') {
            const responseBody = await error.context.json();

            if (responseBody && responseBody.error) {
              details = responseBody.error;
            } else if (responseBody && responseBody.message) {
              details = responseBody.message;
            }
          }
        } catch (ignored) {
          // Le message Supabase initial reste disponible.
        }
      }

      throw new Error(details);
    }

    if (!data) {
      throw new Error(
        'La fonction de synchronisation n’a retourné aucune donnée.'
      );
    }

    if (data.success === false) {
      const message =
        data.message ||
        data.error ||
        'La synchronisation a rencontré une erreur.';

      lastResult = data;
      renderResult(data);

      throw new Error(message);
    }

    lastResult = data;
    setProgress(100);
    renderResult(data);

    return data;
  }

  /* ============================================================
     SYNCHRONISER UNE SOURCE
     ============================================================ */

  async function synchronizeSource(sourceId) {
    if (isSynchronizing) {
      showInfo('Une synchronisation est déjà en cours.');
      return;
    }

    const source = sources.find(function (item) {
      return String(item.id) === String(sourceId);
    });

    if (!source) {
      showError('Source Kobo introuvable.');
      return;
    }

    const confirmed = typeof UM.confirm === 'function'
      ? await UM.confirm(
          'Confirmer la synchronisation de la source "' +
          source.source_name +
          '" ?'
        )
      : window.confirm(
          'Confirmer la synchronisation de la source "' +
          source.source_name +
          '" ?'
        );

    if (!confirmed) return;

    isSynchronizing = true;
    setButtonsDisabled(true);
    setProgress(0);

    try {
      const result = await invokeSynchronization(sourceId);

      showSuccess(
        result.message || 'Synchronisation de la source terminée.'
      );

      setStatus(
        'Synchronisation terminée avec succès.',
        'success'
      );

    } catch (error) {
      console.error('[U-MEAL] Synchronisation Kobo :', error);

      setStatus(
        error.message || 'Erreur pendant la synchronisation.',
        'error'
      );

      showError(error.message || 'Erreur de synchronisation.');

    } finally {
      isSynchronizing = false;
      setButtonsDisabled(false);
      renderSources();
    }
  }

  /* ============================================================
     SYNCHRONISER TOUTES LES SOURCES DE L'ORGANISATION
     ============================================================ */

  async function synchronizeAll() {
    if (isSynchronizing) {
      showInfo('Une synchronisation est déjà en cours.');
      return;
    }

    if (!sources.length) {
      showInfo(
        'Aucune source Kobo active à synchroniser.'
      );
      return;
    }

    const organization = getActiveOrganization();

    const confirmed = typeof UM.confirm === 'function'
      ? await UM.confirm(
          'Synchroniser toutes les sources Kobo actives de "' +
          organization.name +
          '" ?'
        )
      : window.confirm(
          'Synchroniser toutes les sources Kobo actives de "' +
          organization.name +
          '" ?'
        );

    if (!confirmed) return;

    isSynchronizing = true;
    setButtonsDisabled(true);
    setProgress(0);

    try {
      /*
        source_id n'est volontairement pas envoyé :
        la fonction Edge synchronise toutes les sources
        appartenant uniquement à organization_id.
      */
      const result = await invokeSynchronization(null);

      showSuccess(
        result.message || 'Synchronisation générale terminée.'
      );

      setStatus(
        'Synchronisation de toutes les sources terminée.',
        'success'
      );

    } catch (error) {
      console.error('[U-MEAL] Synchronisation générale :', error);

      setStatus(
        error.message || 'Erreur pendant la synchronisation.',
        'error'
      );

      showError(error.message || 'Erreur de synchronisation.');

    } finally {
      isSynchronizing = false;
      setButtonsDisabled(false);
      renderSources();
    }
  }

  /* ============================================================
     RAFRAÎCHISSEMENT DES SOURCES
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
      console.error('[U-MEAL] Chargement des sources :', error);

      setStatus(
        error.message || 'Impossible de charger les sources.',
        'error'
      );

      showError(error.message || 'Erreur de chargement.');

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
    }
  }

  /* ============================================================
     INTERFACE DU MODULE
     ============================================================ */

  function render(container) {
    currentContainer = container;

    if (!container) {
      console.error(
        '[U-MEAL] Conteneur du module Synchronisation Kobo absent.'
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

        .synchro-header {
          padding: 18px;
          border-radius: 12px;
          background: var(--card-bg, #fff);
          border: 1px solid var(--border-color, #ddd);
        }

        .synchro-header h2 {
          margin: 0 0 8px;
          color: #356B35;
        }

        .synchro-header p {
          margin: 5px 0;
        }

        .synchro-panel {
          padding: 18px;
          border-radius: 12px;
          background: var(--card-bg, #fff);
          border: 1px solid var(--border-color, #ddd);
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
          color: #fff;
          font-weight: 600;
          cursor: pointer;
        }

        .synchro-action-button:hover:not(:disabled) {
          filter: brightness(.92);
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

        .synchro-source-details {
          margin-top: 5px;
          font-size: 13px;
          opacity: .75;
        }

        .synchro-status {
          padding: 10px 12px;
          border-radius: 8px;
          background: var(--background-secondary, #f5f5f5);
          font-size: 14px;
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

        .synchro-result-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(125px, 1fr));
          gap: 10px;
          margin: 14px 0;
        }

        .synchro-result-grid > div {
          display: flex;
          flex-direction: column;
          gap: 5px;
          padding: 12px;
          border-radius: 8px;
          background: var(--background-secondary, #f5f5f5);
        }

        .synchro-result-grid strong {
          font-size: 22px;
          color: #356B35;
        }

        .synchro-result-grid span,
        .synchro-result-date {
          font-size: 12px;
          opacity: .8;
        }

        .synchro-source-result {
          padding: 10px 0;
          border-top: 1px solid var(--border-color, #ddd);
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
            <strong>Version du module :</strong>
            ${VERSION}
          </p>
        </div>

        <div class="synchro-panel">
          <h3>Actions de synchronisation</h3>

          <p>
            La synchronisation générale concerne uniquement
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
              Chargement des sources Kobo...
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
          <h3>Résultat de la synchronisation</h3>
          <div id="synchro-result">
            <p>Aucune synchronisation effectuée dans cette session.</p>
          </div>
        </div>

      </div>
    `;

    const allButton = document.getElementById(
      'synchro-all-button'
    );

    const refreshButton = document.getElementById(
      'synchro-refresh-button'
    );

    if (allButton) {
      allButton.addEventListener('click', synchronizeAll);
    }

    if (refreshButton) {
      refreshButton.addEventListener('click', refreshSources);
    }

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
    '[U-MEAL PRO] Module Synchronisation Kobo v' +
    VERSION +
    ' chargé.'
  );

})();
