
/* =========================================================
   U-MEAL PRO
   MODULE : SYNCHRONISATION KOBO
   Version : 1.0.0
   Fonction Edge : sync-kobo-submissions
   Architecture : KoboToolbox -> Supabase -> données brutes
   ========================================================= */

(function () {
  'use strict';

  window.UM = window.UM || {};
  UM.pages = UM.pages || {};

  const VERSION = '1.0.0';
  const EDGE_FUNCTION = 'sync-kobo-submissions';
  const TABLE_SOURCES = 'data_import_sources';

  let currentContainer = null;
  let sources = [];
  let selectedSourceId = '';
  let isBusy = false;

  /* ---------------------------------------------------------
     OUTILS D'AFFICHAGE
  --------------------------------------------------------- */

  function element(tag, className, text) {
    const el = document.createElement(tag);

    if (className) el.className = className;
    if (text !== undefined && text !== null) {
      el.textContent = String(text);
    }

    return el;
  }

  function makeButton(label, className, callback) {
    const button = element('button', className, label);
    button.type = 'button';
    button.addEventListener('click', callback);
    return button;
  }

  function showMessage(message, type) {
    const colors = {
      success: '#356B35',
      error: '#b42318',
      warning: '#79502F',
      info: '#315b8a'
    };

    if (typeof UM.toast === 'function') {
      UM.toast(message, type || 'info');
    }
  }

  function formatDate(value) {
    if (!value) return 'Non disponible';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return String(value);

    return date.toLocaleString('fr-FR');
  }

  function displayResult(data) {
    if (data === null || data === undefined) {
      return 'La fonction n’a retourné aucun contenu.';
    }

    try {
      return JSON.stringify(data, null, 2);
    } catch (_) {
      return String(data);
    }
  }

  /* ---------------------------------------------------------
     ORGANISATION ACTIVE
  --------------------------------------------------------- */

  function getCurrentOrganization() {
    let organization = null;

    if (typeof UM.organization === 'function') {
      organization = UM.organization();
    }

    if (!organization && UM.state) {
      organization = UM.state.organization;
    }

    if (!organization || !organization.id) {
      throw new Error(
        'Aucune organisation active. Sélectionnez une organisation avant de continuer.'
      );
    }

    return organization;
  }

  /* ---------------------------------------------------------
     CHARGEMENT DES SOURCES KOBO
  --------------------------------------------------------- */

  async function loadSources() {
    const supabase = UM.getSupabase();
    const organization = getCurrentOrganization();

    const { data, error } = await supabase
      .from(TABLE_SOURCES)
      .select(
        'id, organization_id, project_id, source_name, source_type, server_url, asset_uid, form_name, active, configuration, created_at'
      )
      .eq('organization_id', organization.id)
      .eq('source_type', 'kobo')
      .eq('active', true);

    if (error) {
      throw new Error(
        'Impossible de charger les sources Kobo : ' + error.message
      );
    }

    sources = Array.isArray(data) ? data : [];

    if (
      selectedSourceId &&
      !sources.some(source => source.id === selectedSourceId)
    ) {
      selectedSourceId = '';
    }

    if (!selectedSourceId && sources.length > 0) {
      selectedSourceId = sources[0].id;
    }

    return sources;
  }

  /* ---------------------------------------------------------
     SYNCHRONISATION
  --------------------------------------------------------- */

  async function invokeSynchronization(sourceId) {
    const supabase = UM.getSupabase();

    if (!supabase || !supabase.functions) {
      throw new Error(
        'Le client Supabase ou le service Functions est indisponible.'
      );
    }

    const body = sourceId
      ? { source_id: sourceId }
      : {};

    const { data, error } = await supabase.functions.invoke(
      EDGE_FUNCTION,
      { body }
    );

    if (error) {
      let details = error.message || 'Erreur inconnue';

      if (error.context) {
        try {
          if (typeof error.context.json === 'function') {
            const responseBody = await error.context.json();
            details += '\n' + displayResult(responseBody);
          }
        } catch (_) {
          // Le corps de réponse n'est pas toujours lisible en JSON.
        }
      }

      throw new Error(details);
    }

    return data;
  }

  /* ---------------------------------------------------------
     INTERFACE
  --------------------------------------------------------- */

  function renderHeader(container) {
    const header = element('div', 'umeal-sync-header');

    const title = element('h2', '', 'Synchronisation KoboToolbox');
    const description = element(
      'p',
      '',
      'Récupérez les soumissions Kobo et conservez les données brutes dans la base de données U-MEAL PRO.'
    );

    const version = element(
      'small',
      '',
      'Module Synchronisation — Version ' + VERSION
    );

    header.append(title, description, version);
    container.appendChild(header);
  }

  function renderNotice(container) {
    const notice = element('div', 'umeal-sync-notice');

    notice.textContent =
      'Les soumissions sont importées dans la zone de données brutes. ' +
      'Cette opération ne valide pas automatiquement les données et ne les envoie pas directement dans les tableaux de bord.';

    notice.style.padding = '12px 15px';
    notice.style.margin = '15px 0';
    notice.style.borderLeft = '4px solid #79502F';
    notice.style.background = '#f7f3ed';
    notice.style.borderRadius = '6px';
    notice.style.lineHeight = '1.5';

    container.appendChild(notice);
  }

  function renderSourceSelector(container) {
    const section = element('section', 'umeal-sync-section');
    const title = element('h3', '', 'Sources Kobo disponibles');

    const description = element(
      'p',
      '',
      'Choisissez une source pour synchroniser uniquement son formulaire.'
    );

    const select = element('select', 'umeal-sync-select');
    select.style.width = '100%';
    select.style.maxWidth = '650px';
    select.style.padding = '10px';
    select.style.margin = '8px 0 14px';

    if (sources.length === 0) {
      const option = element(
        'option',
        '',
        'Aucune source Kobo active'
      );
      option.value = '';
      select.appendChild(option);
      select.disabled = true;
    } else {
      sources.forEach(source => {
        const label = source.source_name || source.form_name || source.asset_uid;

        const option = element('option', '', label);
        option.value = source.id;

        if (source.id === selectedSourceId) {
          option.selected = true;
        }

        select.appendChild(option);
      });
    }

    select.addEventListener('change', function () {
      selectedSourceId = select.value;
      renderSourceDetails();
    });

    const details = element('div', 'umeal-sync-source-details');
    details.id = 'umeal-sync-source-details';

    const actions = element('div', 'umeal-sync-actions');

    const syncOne = makeButton(
      'Synchroniser cette source',
      'umeal-btn umeal-btn-primary',
      function () {
        if (!selectedSourceId) {
          showMessage('Sélectionnez une source Kobo.', 'warning');
          return;
        }

        runSynchronization(selectedSourceId);
      }
    );

    const syncAll = makeButton(
      'Synchroniser toutes les sources',
      'umeal-btn umeal-btn-secondary',
      function () {
        runSynchronization(null);
      }
    );

    const refresh = makeButton(
      'Actualiser les sources',
      'umeal-btn umeal-btn-light',
      function () {
        refreshSources();
      }
    );

    actions.append(syncOne, syncAll, refresh);

    section.append(
      title,
      description,
      select,
      details,
      actions
    );

    container.appendChild(section);

    renderSourceDetails();
    updateButtons();
  }

  function renderSourceDetails() {
    if (!currentContainer) return;

    const details = currentContainer.querySelector(
      '#umeal-sync-source-details'
    );

    if (!details) return;

    details.replaceChildren();

    const source = sources.find(item => item.id === selectedSourceId);

    if (!source) {
      details.textContent = 'Aucune source sélectionnée.';
      return;
    }

    const list = element('div', 'umeal-sync-source-info');

    const rows = [
      ['Formulaire', source.form_name || 'Non renseigné'],
      ['Identifiant Kobo', source.asset_uid || 'Non renseigné'],
      ['Serveur Kobo', source.server_url || 'Non renseigné'],
      ['Type de source', source.source_type || 'Non renseigné'],
      ['Statut', source.active ? 'Active' : 'Inactive']
    ];

    rows.forEach(([label, value]) => {
      const row = element('p', '');
      const strong = element('strong', '', label + ' : ');
      const span = element('span', '', value);

      row.append(strong, span);
      list.appendChild(row);
    });

    details.appendChild(list);
  }

  function renderResultArea(container) {
    const section = element('section', 'umeal-sync-result-section');
    section.id = 'umeal-sync-result-section';

    const title = element('h3', '', 'Résultat de synchronisation');

    const status = element(
      'p',
      'umeal-sync-status',
      'En attente d’une opération.'
    );
    status.id = 'umeal-sync-status';

    const result = element('pre', 'umeal-sync-result');
    result.id = 'umeal-sync-result';
    result.textContent =
      'Aucune synchronisation exécutée pour le moment.';

    result.style.whiteSpace = 'pre-wrap';
    result.style.overflowX = 'auto';
    result.style.padding = '14px';
    result.style.borderRadius = '6px';
    result.style.background = '#f4f5f6';
    result.style.fontSize = '12px';
    result.style.maxHeight = '420px';
    result.style.overflowY = 'auto';

    section.append(title, status, result);
    container.appendChild(section);
  }

  /* ---------------------------------------------------------
     ETAT DES BOUTONS
  --------------------------------------------------------- */

  function updateButtons() {
    if (!currentContainer) return;

    const buttons = currentContainer.querySelectorAll(
      '.umeal-sync-actions button'
    );

    buttons.forEach(button => {
      button.disabled = isBusy;
      button.style.opacity = isBusy ? '0.55' : '1';
      button.style.cursor = isBusy ? 'not-allowed' : 'pointer';
    });

    const select = currentContainer.querySelector(
      '.umeal-sync-select'
    );

    if (select) {
      select.disabled = isBusy || sources.length === 0;
    }
  }

  function setStatus(message, type) {
    if (!currentContainer) return;

    const status = currentContainer.querySelector(
      '#umeal-sync-status'
    );

    if (!status) return;

    status.textContent = message;

    const colors = {
      success: '#356B35',
      error: '#b42318',
      warning: '#79502F',
      info: '#315b8a'
    };

    status.style.color = colors[type] || colors.info;
    status.style.fontWeight = '600';
  }

  function setResult(data) {
    if (!currentContainer) return;

    const result = currentContainer.querySelector(
      '#umeal-sync-result'
    );

    if (result) {
      result.textContent = displayResult(data);
    }
  }

  /* ---------------------------------------------------------
     EXECUTION D'UNE SYNCHRONISATION
  --------------------------------------------------------- */

  async function runSynchronization(sourceId) {
    if (isBusy) {
      showMessage(
        'Une synchronisation est déjà en cours dans cette page.',
        'warning'
      );
      return;
    }

    if (!navigator.onLine) {
      showMessage(
        'Une connexion Internet est nécessaire pour synchroniser Kobo.',
        'warning'
      );
      return;
    }

    try {
      getCurrentOrganization();
    } catch (error) {
      showMessage(error.message, 'error');
      return;
    }

    if (sourceId) {
      const exists = sources.some(source => source.id === sourceId);

      if (!exists) {
        showMessage('La source sélectionnée est introuvable.', 'error');
        return;
      }
    }

    const confirmationMessage = sourceId
      ? 'Lancer la synchronisation de cette source Kobo ?'
      : 'Lancer la synchronisation de toutes les sources Kobo actives de cette organisation ?';

    const confirmed = typeof UM.confirm === 'function'
      ? await UM.confirm(confirmationMessage)
      : window.confirm(confirmationMessage);

    if (!confirmed) return;

    isBusy = true;
    updateButtons();

    setStatus(
      'Synchronisation en cours. Veuillez patienter...',
      'info'
    );

    setResult({
      operation: 'synchronisation',
      status: 'processing',
      started_at: new Date().toISOString(),
      source_id: sourceId || null
    });

    try {
      const data = await invokeSynchronization(sourceId);

      setResult(data);

      setStatus(
        'La fonction Edge a répondu. Vérifiez les résultats ci-dessous.',
        'success'
      );

      showMessage(
        'La requête de synchronisation a été exécutée.',
        'success'
      );

    } catch (error) {
      setStatus(
        'Échec de la synchronisation : ' + error.message,
        'error'
      );

      setResult({
        status: 'error',
        message: error.message,
        occurred_at: new Date().toISOString()
      });

      showMessage(
        'Échec de la synchronisation Kobo.',
        'error'
      );

    } finally {
      isBusy = false;
      updateButtons();
    }
  }

  /* ---------------------------------------------------------
     ACTUALISATION DES SOURCES
  --------------------------------------------------------- */

  async function refreshSources() {
    if (isBusy) return;

    try {
      const buttonMessage = 'Chargement des sources Kobo...';

      setStatus(buttonMessage, 'info');

      await loadSources();

      renderPageContent();

      setStatus(
        sources.length + ' source(s) Kobo active(s) chargée(s).',
        'success'
      );

    } catch (error) {
      setStatus(error.message, 'error');
      showMessage(error.message, 'error');
    }
  }

  /* ---------------------------------------------------------
     RENDU PRINCIPAL
  --------------------------------------------------------- */

  function renderPageContent() {
    if (!currentContainer) return;

    currentContainer.replaceChildren();

    renderHeader(currentContainer);
    renderNotice(currentContainer);
    renderSourceSelector(currentContainer);
    renderResultArea(currentContainer);
  }

  async function render(container) {
    if (!container) {
      throw new Error(
        'Le conteneur du module Synchronisation Kobo est introuvable.'
      );
    }

    currentContainer = container;
    sources = [];
    selectedSourceId = '';
    isBusy = false;

    renderPageContent();

    setStatus('Chargement des sources Kobo...', 'info');

    try {
      await loadSources();

      renderPageContent();

      setStatus(
        sources.length + ' source(s) Kobo active(s) disponible(s).',
        'success'
      );

      if (sources.length === 0) {
        setResult({
          information:
            'Aucune source Kobo active trouvée pour cette organisation.'
        });
      }

    } catch (error) {
      setStatus(error.message, 'error');

      setResult({
        status: 'error',
        message: error.message
      });
    }
  }

  /* ---------------------------------------------------------
     ENREGISTREMENT DU MODULE
  --------------------------------------------------------- */

  UM.pages.synchro = {
    title: 'Synchronisation Kobo',
    version: VERSION,
    render: render
  };

})();
