
/* =========================================================
   U-MEAL PRO
   MODULE PARAMÈTRES
   Version 1.0.3

   Compatible avec :
   - core.js 7.3.8+
   - ui.js 2.2.2+
   - app.js 3.4.1+

   Stockage :
   - IndexedDB : UMEAL_PRO_DATABASE
   - Object store : settings
   - Isolation stricte par organisation
   - Accès IndexedDB direct, sans UM.all() ni UM.save()

   CORRECTIONS V1.0.3 :
   - Suppression de l'abandon volontaire de la transaction
     onupgradeneeded qui provoquait AbortError
   - Vérification de l'existence du magasin settings
   - Nettoyage uniquement de la base nouvellement créée
     si elle ne possède aucun magasin
   - Aucune suppression ou modification d'une base existante
   - Conservation des préférences et de l'isolation organisationnelle
   - Conservation des fonctions du module v1.0.2
   ========================================================= */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error('[U-MEAL PRO] UM indisponible pour settings.js');
    return;
  }

  UM.pages = UM.pages || {};

  const VERSION = '1.0.3';
  const DATABASE_NAME = 'UMEAL_PRO_DATABASE';
  const STORE = 'settings';
  const SETTING_KEY = 'application_preferences';

  const DEFAULT_SETTINGS = Object.freeze({
    language: 'fr',
    currency: 'XAF',
    date_format: 'DD/MM/YYYY',
    rows_per_page: 10,
    notifications_enabled: true,
    confirm_before_delete: true
  });

  let renderSequence = 0;
  let databasePromise = null;

  /* =====================================================
     1. OUTILS GÉNÉRAUX
     ===================================================== */

  function normalizeId(value) {
    if (
      value === null ||
      value === undefined ||
      String(value).trim() === ''
    ) {
      return null;
    }

    return String(value).trim();
  }

  function element(tag, attributes, content) {
    const node = document.createElement(tag);

    Object.entries(attributes || {}).forEach(([key, value]) => {
      if (value === null || value === undefined) return;

      if (key === 'className') {
        node.className = value;
      } else if (key === 'text' || key === 'html') {
        node.textContent = value;
      } else if (
        key.startsWith('on') &&
        typeof value === 'function'
      ) {
        node.addEventListener(
          key.substring(2).toLowerCase(),
          value
        );
      } else {
        node.setAttribute(key, value);
      }
    });

    if (content !== undefined && content !== null) {
      node.textContent = content;
    }

    return node;
  }

  function getOrganization() {
    if (typeof UM.organization !== 'function') {
      throw new Error(
        'La fonction UM.organization() est indisponible.'
      );
    }

    const organization = UM.organization();

    if (!organization) {
      throw new Error('Aucune organisation active.');
    }

    const id = normalizeId(
      organization.id ||
      organization.organization_id
    );

    if (!id) {
      throw new Error(
        'Identifiant de l’organisation active introuvable.'
      );
    }

    return {
      id: id,
      name:
        organization.name ||
        organization.organization_name ||
        'Organisation active'
    };
  }

  function isSameOrganization(organizationId) {
    try {
      return getOrganization().id === normalizeId(organizationId);
    } catch (error) {
      return false;
    }
  }

  function getRecordOrganizationId(record) {
    if (!record || typeof record !== 'object') return null;

    return normalizeId(
      record.organization_id ||
      record.organizationId ||
      record.orgId ||
      record.org_id
    );
  }

  function belongsToOrganization(record, organizationId) {
    return Boolean(
      getRecordOrganizationId(record) &&
      normalizeId(organizationId) &&
      getRecordOrganizationId(record) === normalizeId(organizationId)
    );
  }

  function showMessage(container, message, type) {
    const status = container.querySelector('#settings-status');

    if (!status) return;

    status.textContent = message;
    status.style.display = 'block';
    status.style.padding = '12px';
    status.style.marginTop = '15px';
    status.style.borderRadius = '8px';
    status.style.fontSize = '14px';

    if (type === 'success') {
      status.style.background = '#e8f5e9';
      status.style.color = '#256029';
    } else if (type === 'error') {
      status.style.background = '#fdecea';
      status.style.color = '#9b2424';
    } else {
      status.style.background = '#f1f3f5';
      status.style.color = '#444';
    }
  }

  function isCurrentRender(token, container) {
    return (
      token === renderSequence &&
      Boolean(container && container.isConnected)
    );
  }

  /* =====================================================
     2. ACCÈS INDEXEDDB
     ===================================================== */

  function deleteNewEmptyDatabase() {
    return new Promise((resolve, reject) => {
      let request;

      try {
        request = indexedDB.deleteDatabase(DATABASE_NAME);
      } catch (error) {
        reject(error);
        return;
      }

      request.onsuccess = function () {
        resolve();
      };

      request.onerror = function () {
        reject(
          request.error ||
          new Error(
            'Impossible de nettoyer la nouvelle base IndexedDB vide.'
          )
        );
      };

      request.onblocked = function () {
        reject(
          new Error(
            'Nettoyage de la nouvelle base bloqué par un autre onglet.'
          )
        );
      };
    });
  }

  function openDatabase() {
    if (!window.indexedDB) {
      return Promise.reject(
        new Error('IndexedDB n’est pas disponible dans ce navigateur.')
      );
    }

    if (databasePromise) {
      return databasePromise;
    }

    databasePromise = new Promise((resolve, reject) => {
      let request;
      let newlyCreatedDatabase = false;
      let settled = false;

      function fail(error) {
        if (settled) return;

        settled = true;
        databasePromise = null;
        reject(error);
      }

      try {
        /*
         * Ouverture sans numéro de version :
         * la version d'une base existante n'est jamais imposée.
         */
        request = indexedDB.open(DATABASE_NAME);
      } catch (error) {
        fail(error);
        return;
      }

      request.onupgradeneeded = function (event) {
        /*
         * Cette situation signifie que la base n'existait pas.
         *
         * IMPORTANT :
         * Ne pas interrompre la transaction ici.
         * L'abandon volontaire provoquait AbortError.
         *
         * On laisse IndexedDB terminer normalement,
         * puis on vérifie le magasin dans onsuccess.
         */
        if (event.oldVersion === 0) {
          newlyCreatedDatabase = true;
        }
      };

      request.onsuccess = async function () {
        const db = request.result;

        if (settled) {
          db.close();
          return;
        }

        /*
         * Une base nouvellement créée sans magasin settings
         * n'est pas utilisable par ce module.
         *
         * On ferme et nettoie uniquement cette nouvelle base.
         * Une base préexistante n'est jamais supprimée.
         */
        if (!db.objectStoreNames.contains(STORE)) {
          db.close();

          if (newlyCreatedDatabase) {
            try {
              await deleteNewEmptyDatabase();
            } catch (error) {
              console.warn(
                '[U-MEAL PRO] Nettoyage de la base vide :',
                error
              );
            }
          }

          fail(
            new Error(
              'Le magasin IndexedDB "settings" est absent de la base ' +
              DATABASE_NAME +
              '. Le schéma existant doit être vérifié avant toute modification.'
            )
          );

          return;
        }

        db.onversionchange = function () {
          db.close();
          databasePromise = null;
        };

        settled = true;
        resolve(db);
      };

      request.onerror = function () {
        fail(
          request.error ||
          new Error('Impossible d’ouvrir la base IndexedDB.')
        );
      };

      request.onblocked = function () {
        fail(
          new Error(
            'Ouverture IndexedDB bloquée par un autre onglet. Fermez les autres sessions de U-MEAL PRO.'
          )
        );
      };
    });

    return databasePromise;
  }

  function getAllSettings() {
    return openDatabase().then(db => {
      return new Promise((resolve, reject) => {
        let transaction;

        try {
          transaction = db.transaction(STORE, 'readonly');
        } catch (error) {
          reject(error);
          return;
        }

        const objectStore = transaction.objectStore(STORE);
        const request = objectStore.getAll();

        request.onsuccess = function () {
          resolve(
            Array.isArray(request.result)
              ? request.result
              : []
          );
        };

        request.onerror = function () {
          reject(
            request.error ||
            new Error('Lecture des paramètres impossible.')
          );
        };

        transaction.onabort = function () {
          reject(
            transaction.error ||
            new Error('Lecture IndexedDB interrompue.')
          );
        };
      });
    });
  }

  function saveSettingRecord(record) {
    return openDatabase().then(db => {
      return new Promise((resolve, reject) => {
        let transaction;

        try {
          transaction = db.transaction(STORE, 'readwrite');
        } catch (error) {
          reject(error);
          return;
        }

        const objectStore = transaction.objectStore(STORE);

        let request;

        try {
          /*
           * Respecte la clé primaire existante du magasin.
           */
          if (objectStore.keyPath === null) {
            request = objectStore.put(record, record.id);
          } else {
            request = objectStore.put(record);
          }
        } catch (error) {
          reject(error);
          return;
        }

        request.onerror = function () {
          reject(
            request.error ||
            new Error('Enregistrement des paramètres impossible.')
          );
        };

        transaction.oncomplete = function () {
          resolve(record);
        };

        transaction.onerror = function () {
          reject(
            transaction.error ||
            new Error('Transaction IndexedDB échouée.')
          );
        };

        transaction.onabort = function () {
          reject(
            transaction.error ||
            new Error('Enregistrement IndexedDB interrompu.')
          );
        };
      });
    });
  }

  /* =====================================================
     3. NORMALISATION DES PARAMÈTRES
     ===================================================== */

  function normalizeSettings(value) {
    const settings = {
      ...DEFAULT_SETTINGS,
      ...(value && typeof value === 'object' ? value : {})
    };

    const allowedLanguages = ['fr', 'en'];

    const allowedCurrencies = [
      'XAF',
      'XOF',
      'USD',
      'EUR',
      'GBP'
    ];

    const allowedDateFormats = [
      'DD/MM/YYYY',
      'YYYY-MM-DD',
      'MM/DD/YYYY'
    ];

    if (!allowedLanguages.includes(settings.language)) {
      settings.language = DEFAULT_SETTINGS.language;
    }

    if (!allowedCurrencies.includes(settings.currency)) {
      settings.currency = DEFAULT_SETTINGS.currency;
    }

    if (!allowedDateFormats.includes(settings.date_format)) {
      settings.date_format = DEFAULT_SETTINGS.date_format;
    }

    const rows = Number(settings.rows_per_page);

    settings.rows_per_page =
      Number.isInteger(rows) && rows >= 5 && rows <= 100
        ? rows
        : DEFAULT_SETTINGS.rows_per_page;

    settings.notifications_enabled =
      settings.notifications_enabled !== false;

    settings.confirm_before_delete =
      settings.confirm_before_delete !== false;

    return settings;
  }

  /* =====================================================
     4. CONSTRUCTION DES CHAMPS
     ===================================================== */

  function createField(labelText, name, type, value, options) {
    const wrapper = element('div', {
      className: 'um-setting-field'
    });

    wrapper.style.marginBottom = '18px';

    const label = element('label', {
      for: 'setting-' + name,
      text: labelText
    });

    label.style.display = 'block';
    label.style.fontWeight = '600';
    label.style.marginBottom = '7px';

    let input;

    if (type === 'select') {
      input = element('select', {
        id: 'setting-' + name,
        name: name
      });

      (options || []).forEach(option => {
        const opt = element('option', {
          value: option.value,
          text: option.label
        });

        opt.selected = String(option.value) === String(value);
        input.appendChild(opt);
      });

    } else if (type === 'checkbox') {
      input = element('input', {
        id: 'setting-' + name,
        name: name,
        type: 'checkbox'
      });

      input.checked = value === true;

    } else {
      input = element('input', {
        id: 'setting-' + name,
        name: name,
        type: type
      });

      input.value = value;
    }

    input.style.maxWidth = '100%';
    input.style.width = '100%';
    input.style.padding = '11px';
    input.style.border = '1px solid #d5d5d5';
    input.style.borderRadius = '7px';
    input.style.boxSizing = 'border-box';

    if (type === 'checkbox') {
      input.style.width = '20px';
      input.style.height = '20px';
    }

    label.htmlFor = input.id;
    wrapper.append(label, input);

    return wrapper;
  }

  function createSection(title, description) {
    const section = element('section');

    section.style.background = '#ffffff';
    section.style.border = '1px solid #e5e5e5';
    section.style.borderRadius = '10px';
    section.style.padding = '20px';
    section.style.marginBottom = '20px';

    const heading = element('h3', { text: title });
    heading.style.color = '#356B35';
    heading.style.marginTop = '0';

    section.appendChild(heading);

    if (description) {
      const paragraph = element('p', { text: description });

      paragraph.style.color = '#666';
      paragraph.style.fontSize = '13px';

      section.appendChild(paragraph);
    }

    return section;
  }

  /* =====================================================
     5. CHARGEMENT DES PARAMÈTRES
     ===================================================== */

  async function loadSettings(organizationId) {
    const expectedOrgId = normalizeId(organizationId);

    if (!expectedOrgId) {
      throw new Error('Identifiant de l’organisation invalide.');
    }

    if (!isSameOrganization(expectedOrgId)) {
      throw new Error(
        'L’organisation active a changé. Rechargez le module.'
      );
    }

    const records = await getAllSettings();

    if (!isSameOrganization(expectedOrgId)) {
      throw new Error(
        'L’organisation active a changé pendant le chargement.'
      );
    }

    const currentRecord = records.find(record => {
      return (
        record &&
        record.key === SETTING_KEY &&
        belongsToOrganization(record, expectedOrgId)
      );
    }) || null;

    return {
      organizationId: expectedOrgId,
      record: currentRecord,
      settings: normalizeSettings(
        currentRecord ? currentRecord.value : null
      )
    };
  }

  /* =====================================================
     6. COLLECTE ET VALIDATION DU FORMULAIRE
     ===================================================== */

  function collectSettings(container) {
    const form = container.querySelector('#umeal-settings-form');

    if (!form) {
      throw new Error('Formulaire des paramètres introuvable.');
    }

    const data = new FormData(form);

    const settings = {
      language: data.get('language') || 'fr',
      currency: data.get('currency') || 'XAF',
      date_format: data.get('date_format') || 'DD/MM/YYYY',
      rows_per_page: Number(data.get('rows_per_page') || 10),
      notifications_enabled:
        data.get('notifications_enabled') === 'on',
      confirm_before_delete:
        data.get('confirm_before_delete') === 'on'
    };

    if (
      !Number.isInteger(settings.rows_per_page) ||
      settings.rows_per_page < 5 ||
      settings.rows_per_page > 100
    ) {
      throw new Error(
        'Le nombre de lignes doit être compris entre 5 et 100.'
      );
    }

    const normalized = normalizeSettings(settings);

    if (
      normalized.language !== settings.language ||
      normalized.currency !== settings.currency ||
      normalized.date_format !== settings.date_format
    ) {
      throw new Error('Une préférence sélectionnée est invalide.');
    }

    return normalized;
  }

  /* =====================================================
     7. ENREGISTREMENT
     ===================================================== */

  async function saveSettings(container, button, context) {
    if (context.saving) return;

    context.saving = true;

    const originalText = 'Enregistrer les paramètres';

    try {
      button.disabled = true;
      button.textContent = 'Enregistrement...';

      if (!isSameOrganization(context.organizationId)) {
        throw new Error(
          'L’organisation active a changé. Rechargez les paramètres avant de continuer.'
        );
      }

      const settings = collectSettings(container);

      if (!isSameOrganization(context.organizationId)) {
        throw new Error(
          'L’organisation active a changé. Sauvegarde annulée.'
        );
      }

      const currentRecord = context.record;

      if (
        currentRecord &&
        !belongsToOrganization(
          currentRecord,
          context.organizationId
        )
      ) {
        throw new Error(
          'Le paramètre existant ne correspond pas à l’organisation active.'
        );
      }

      const record = {
        ...(currentRecord || {}),

        id: currentRecord && currentRecord.id
          ? currentRecord.id
          : 'umeal-settings-' + context.organizationId,

        key: SETTING_KEY,
        category: 'application',
        name: 'Préférences générales',
        value: settings,

        organization_id: context.organizationId,
        orgId: context.organizationId,

        updated_at: new Date().toISOString()
      };

      await saveSettingRecord(record);

      if (!isSameOrganization(context.organizationId)) {
        throw new Error(
          'L’organisation active a changé après la sauvegarde. Vérifiez les paramètres dans leur organisation d’origine.'
        );
      }

      context.record = record;
      context.settings = { ...settings };

      showMessage(
        container,
        'Les paramètres ont été enregistrés avec succès.',
        'success'
      );

    } catch (error) {
      console.error('[U-MEAL PRO] Erreur paramètres :', error);

      showMessage(
        container,
        error && error.message
          ? error.message
          : 'Impossible d’enregistrer les paramètres.',
        'error'
      );

    } finally {
      context.saving = false;

      if (button.isConnected) {
        button.disabled = false;
        button.textContent = originalText;
      }
    }
  }

  /* =====================================================
     8. AFFICHAGE DU MODULE
     ===================================================== */

  async function render(container) {
    if (!container) {
      throw new Error(
        'Conteneur du module Paramètres introuvable.'
      );
    }

    const renderToken = ++renderSequence;

    container.innerHTML = '';

    const page = element('div', {
      className: 'umeal-settings-page'
    });

    const header = element('div');

    const title = element('h2', { text: 'Paramètres' });
    title.style.color = '#356B35';

    const subtitle = element('p', {
      text: 'Configuration et préférences de votre espace U-MEAL PRO.'
    });

    subtitle.style.color = '#666';

    header.append(title, subtitle);
    page.appendChild(header);

    const status = element('div', {
      id: 'settings-status'
    });

    status.style.display = 'none';

    page.appendChild(status);
    container.appendChild(page);

    try {
      const organization = getOrganization();
      const loaded = await loadSettings(organization.id);

      if (!isCurrentRender(renderToken, container)) return;

      if (!isSameOrganization(organization.id)) {
        throw new Error(
          'L’organisation active a changé pendant le chargement.'
        );
      }

      const context = {
        organizationId: organization.id,
        record: loaded.record,
        settings: loaded.settings,
        saving: false
      };

      /* ORGANISATION ACTIVE */

      const organizationInfo = createSection(
        'Organisation active',
        'Les préférences enregistrées sont propres à cette organisation.'
      );

      const organizationName = element('p', {
        text: organization.name
      });

      organizationName.style.fontWeight = '600';
      organizationName.style.color = '#79502F';

      organizationInfo.appendChild(organizationName);
      page.appendChild(organizationInfo);

      /* FORMULAIRE */

      const form = element('form', {
        id: 'umeal-settings-form'
      });

      form.addEventListener('submit', event => {
        event.preventDefault();

        if (!isCurrentRender(renderToken, container)) return;

        const button = form.querySelector('[type="submit"]');

        if (button) {
          saveSettings(container, button, context);
        }
      });

      /* 1. PRÉFÉRENCES GÉNÉRALES */

      const general = createSection(
        '1. Préférences générales',
        'Définissez la langue, la devise et le format des dates.'
      );

      general.appendChild(createField(
        'Langue de l’application',
        'language',
        'select',
        context.settings.language,
        [
          { value: 'fr', label: 'Français' },
          { value: 'en', label: 'English' }
        ]
      ));

      general.appendChild(createField(
        'Devise principale',
        'currency',
        'select',
        context.settings.currency,
        [
          { value: 'XAF', label: 'Franc CFA - BEAC (XAF)' },
          { value: 'XOF', label: 'Franc CFA - BCEAO (XOF)' },
          { value: 'USD', label: 'Dollar américain (USD)' },
          { value: 'EUR', label: 'Euro (EUR)' },
          { value: 'GBP', label: 'Livre sterling (GBP)' }
        ]
      ));

      general.appendChild(createField(
        'Format des dates',
        'date_format',
        'select',
        context.settings.date_format,
        [
          { value: 'DD/MM/YYYY', label: 'JJ/MM/AAAA' },
          { value: 'YYYY-MM-DD', label: 'AAAA-MM-JJ' },
          { value: 'MM/DD/YYYY', label: 'MM/JJ/AAAA' }
        ]
      ));

      form.appendChild(general);

      /* 2. AFFICHAGE */

      const display = createSection(
        '2. Préférences d’affichage',
        'Définissez le nombre de lignes affichées dans les tableaux.'
      );

      display.appendChild(createField(
        'Nombre de lignes par page',
        'rows_per_page',
        'select',
        context.settings.rows_per_page,
        [
          { value: 5, label: '5 lignes' },
          { value: 10, label: '10 lignes' },
          { value: 20, label: '20 lignes' },
          { value: 25, label: '25 lignes' },
          { value: 50, label: '50 lignes' },
          { value: 100, label: '100 lignes' }
        ]
      ));

      form.appendChild(display);

      /* 3. NOTIFICATIONS ET CONFIRMATIONS */

      const preferences = createSection(
        '3. Notifications et confirmations',
        'Configurez les préférences générales de votre espace.'
      );

      preferences.appendChild(createField(
        'Activer les notifications',
        'notifications_enabled',
        'checkbox',
        context.settings.notifications_enabled
      ));

      preferences.appendChild(createField(
        'Demander confirmation avant une suppression',
        'confirm_before_delete',
        'checkbox',
        context.settings.confirm_before_delete
      ));

      form.appendChild(preferences);

      /* BOUTON DE SAUVEGARDE */

      const actions = element('div');

      actions.style.display = 'flex';
      actions.style.justifyContent = 'flex-end';
      actions.style.marginTop = '20px';

      const saveButton = element('button', {
        type: 'submit',
        text: 'Enregistrer les paramètres'
      });

      saveButton.style.background = '#356B35';
      saveButton.style.color = '#FFFFFF';
      saveButton.style.border = 'none';
      saveButton.style.padding = '13px 22px';
      saveButton.style.borderRadius = '8px';
      saveButton.style.fontWeight = '600';
      saveButton.style.cursor = 'pointer';

      actions.appendChild(saveButton);
      form.appendChild(actions);

      page.appendChild(form);

      /* PIED DE PAGE */

      const footer = element('p', {
        text: 'U-MEAL PRO — Module Paramètres v' + VERSION
      });

      footer.style.color = '#888';
      footer.style.fontSize = '12px';
      footer.style.marginTop = '25px';

      page.appendChild(footer);

    } catch (error) {
      console.error(
        '[U-MEAL PRO] Chargement paramètres :',
        error
      );

      if (!isCurrentRender(renderToken, container)) return;

      showMessage(
        container,
        error && error.message
          ? error.message
          : 'Impossible de charger les paramètres.',
        'error'
      );
    }
  }

  /* =====================================================
     9. ENREGISTREMENT DANS LE REGISTRE DES MODULES
     ===================================================== */

  UM.pages.parametres = {
    title: 'Paramètres',
    version: VERSION,
    render: render
  };

  console.info(
    '[U-MEAL PRO] Module Paramètres v' + VERSION + ' chargé.'
  );

})();


