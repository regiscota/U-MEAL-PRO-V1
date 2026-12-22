
/* =========================================================
   U-MEAL PRO
   MODULE PARAMÈTRES
   Version 1.0.0

   Compatible avec :
   - core.js 7.3.0
   - ui.js 3.0
   - app.js 5.9

   Stockage :
   - IndexedDB : settings
   - Isolation par organisation
   - Sauvegarde via UM.save()
   - Lecture via UM.all()

   IMPORTANT :
   - Ne modifie aucun autre module.
   - Ne supprime aucune donnée existante.
   - Enregistre les préférences de chaque organisation.
   ========================================================= */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error('[U-MEAL PRO] UM indisponible pour settings.js');
    return;
  }

  UM.pages = UM.pages || {};

  const VERSION = '1.0.0';
  const STORE = 'settings';
  const SETTING_KEY = 'application_preferences';

  const DEFAULT_SETTINGS = {
    language: 'fr',
    currency: 'XAF',
    date_format: 'DD/MM/YYYY',
    rows_per_page: 10,
    notifications_enabled: true,
    confirm_before_delete: true
  };

  let currentSettings = { ...DEFAULT_SETTINGS };
  let currentRecord = null;
  let currentOrganizationId = null;

  /* =====================================================
     OUTILS
     ===================================================== */

  function element(tag, attributes, content) {
    const node = document.createElement(tag);

    Object.entries(attributes || {}).forEach(([key, value]) => {
      if (key === 'className') {
        node.className = value;
      } else if (key === 'text') {
        node.textContent = value;
      } else if (key === 'html') {
        node.innerHTML = value;
      } else if (key.startsWith('on') && typeof value === 'function') {
        node.addEventListener(key.substring(2).toLowerCase(), value);
      } else if (value !== null && value !== undefined) {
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
      throw new Error('La fonction UM.organization() est indisponible.');
    }

    const organization = UM.organization();

    if (!organization) {
      throw new Error('Aucune organisation active.');
    }

    const id = organization.id || organization.organization_id;

    if (!id) {
      throw new Error('Identifiant de l’organisation active introuvable.');
    }

    return {
      id,
      name: organization.name || organization.organization_name || 'Organisation active'
    };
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
        name
      });

      (options || []).forEach(option => {
        const opt = element('option', {
          value: option.value,
          text: option.label
        });

        if (String(option.value) === String(value)) {
          opt.selected = true;
        }

        input.appendChild(opt);
      });

    } else if (type === 'checkbox') {
      input = element('input', {
        id: 'setting-' + name,
        name,
        type: 'checkbox'
      });

      input.checked = Boolean(value);

    } else {
      input = element('input', {
        id: 'setting-' + name,
        name,
        type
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

    wrapper.appendChild(label);
    wrapper.appendChild(input);

    return wrapper;
  }

  function createSection(title, description) {
    const section = element('section');

    section.style.background = '#ffffff';
    section.style.border = '1px solid #e5e5e5';
    section.style.borderRadius = '10px';
    section.style.padding = '20px';
    section.style.marginBottom = '20px';

    const heading = element('h3', {
      text: title
    });

    heading.style.color = '#356B35';
    heading.style.marginTop = '0';

    section.appendChild(heading);

    if (description) {
      const paragraph = element('p', {
        text: description
      });

      paragraph.style.color = '#666';
      paragraph.style.fontSize = '13px';

      section.appendChild(paragraph);
    }

    return section;
  }

  /* =====================================================
     CHARGEMENT DES PARAMÈTRES
     ===================================================== */

  async function loadSettings() {
    const organization = getOrganization();

    currentOrganizationId = organization.id;

    if (typeof UM.all !== 'function') {
      throw new Error('La fonction UM.all() est indisponible.');
    }

    const records = await UM.all(STORE);

    const list = Array.isArray(records) ? records : [];

    currentRecord = list.find(record => {
      const recordOrg =
        record.organization_id ||
        record.orgId;

      return (
        record.key === SETTING_KEY &&
        recordOrg === currentOrganizationId
      );
    }) || null;

    currentSettings = {
      ...DEFAULT_SETTINGS,
      ...(currentRecord && currentRecord.value
        ? currentRecord.value
        : {})
    };

    return organization;
  }

  /* =====================================================
     COLLECTE DU FORMULAIRE
     ===================================================== */

  function collectSettings(container) {
    const form = container.querySelector('#umeal-settings-form');

    if (!form) {
      throw new Error('Formulaire des paramètres introuvable.');
    }

    const data = new FormData(form);

    return {
      language: data.get('language') || 'fr',
      currency: data.get('currency') || 'XAF',
      date_format: data.get('date_format') || 'DD/MM/YYYY',
      rows_per_page: Number(data.get('rows_per_page') || 10),
      notifications_enabled: data.get('notifications_enabled') === 'on',
      confirm_before_delete: data.get('confirm_before_delete') === 'on'
    };
  }

  /* =====================================================
     ENREGISTREMENT
     ===================================================== */

  async function saveSettings(container, button) {
    try {
      button.disabled = true;
      button.textContent = 'Enregistrement...';

      const organization = getOrganization();

      if (organization.id !== currentOrganizationId) {
        throw new Error(
          'L’organisation active a changé. Rechargez les paramètres avant de continuer.'
        );
      }

      const settings = collectSettings(container);

      if (!Number.isInteger(settings.rows_per_page) ||
          settings.rows_per_page < 5 ||
          settings.rows_per_page > 100) {
        throw new Error(
          'Le nombre de lignes doit être compris entre 5 et 100.'
        );
      }

      if (typeof UM.save !== 'function') {
        throw new Error('La fonction UM.save() est indisponible.');
      }

      const record = {
        ...(currentRecord || {}),
        id: currentRecord
          ? currentRecord.id
          : 'umeal-settings-' + currentOrganizationId,
        key: SETTING_KEY,
        category: 'application',
        name: 'Préférences générales',
        value: settings,
        organization_id: currentOrganizationId,
        orgId: currentOrganizationId,
        updated_at: new Date().toISOString()
      };

      await UM.save(STORE, record);

      currentRecord = record;
      currentSettings = { ...settings };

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
      button.disabled = false;
      button.textContent = 'Enregistrer les paramètres';
    }
  }

  /* =====================================================
     AFFICHAGE DU MODULE
     ===================================================== */

  async function render(container) {
    if (!container) {
      throw new Error('Conteneur du module Paramètres introuvable.');
    }

    container.innerHTML = '';

    const page = element('div', {
      className: 'umeal-settings-page'
    });

    const header = element('div');

    const title = element('h2', {
      text: 'Paramètres'
    });

    title.style.color = '#356B35';

    const subtitle = element('p', {
      text: 'Configuration et préférences de votre espace U-MEAL PRO.'
    });

    subtitle.style.color = '#666';

    header.appendChild(title);
    header.appendChild(subtitle);

    page.appendChild(header);

    const status = element('div', {
      id: 'settings-status'
    });

    status.style.display = 'none';

    page.appendChild(status);
    container.appendChild(page);

    try {
      const organization = await loadSettings();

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

      const form = element('form', {
        id: 'umeal-settings-form'
      });

      form.addEventListener('submit', event => {
        event.preventDefault();

        const button = form.querySelector('[type="submit"]');

        saveSettings(container, button);
      });

      /* PRÉFÉRENCES GÉNÉRALES */

      const general = createSection(
        '1. Préférences générales',
        'Définissez la langue, la devise et le format des dates.'
      );

      general.appendChild(createField(
        'Langue de l’application',
        'language',
        'select',
        currentSettings.language,
        [
          { value: 'fr', label: 'Français' },
          { value: 'en', label: 'English' }
        ]
      ));

      general.appendChild(createField(
        'Devise principale',
        'currency',
        'select',
        currentSettings.currency,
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
        currentSettings.date_format,
        [
          { value: 'DD/MM/YYYY', label: 'JJ/MM/AAAA' },
          { value: 'YYYY-MM-DD', label: 'AAAA-MM-JJ' },
          { value: 'MM/DD/YYYY', label: 'MM/JJ/AAAA' }
        ]
      ));

      form.appendChild(general);

      /* AFFICHAGE */

      const display = createSection(
        '2. Préférences d’affichage',
        'Définissez le nombre de lignes affichées dans les tableaux.'
      );

      display.appendChild(createField(
        'Nombre de lignes par page',
        'rows_per_page',
        'select',
        currentSettings.rows_per_page,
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

      /* CONFIDENTIALITÉ ET NOTIFICATIONS */

      const preferences = createSection(
        '3. Notifications et confirmations',
        'Configurez les préférences générales de votre espace.'
      );

      preferences.appendChild(createField(
        'Activer les notifications',
        'notifications_enabled',
        'checkbox',
        currentSettings.notifications_enabled
      ));

      preferences.appendChild(createField(
        'Demander confirmation avant une suppression',
        'confirm_before_delete',
        'checkbox',
        currentSettings.confirm_before_delete
      ));

      form.appendChild(preferences);

      /* BOUTON */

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

      const footer = element('p', {
        text: 'U-MEAL PRO — Module Paramètres v' + VERSION
      });

      footer.style.color = '#888';
      footer.style.fontSize = '12px';
      footer.style.marginTop = '25px';

      page.appendChild(footer);

    } catch (error) {
      console.error('[U-MEAL PRO] Chargement paramètres :', error);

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
     ENREGISTREMENT DANS LE REGISTRE DES MODULES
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
