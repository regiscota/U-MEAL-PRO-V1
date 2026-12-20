
  
/* =========================================================
   U-MEAL PRO
   MODULE D'IMPORTATION UNIVERSELLE DES DONNEES
   Version 1.4.2

   - CSV, TXT, JSON, XLS, XLSX
   - Bouton explicite Analyser le fichier
   - Analyse automatique et détection d'anomalies
   - Correspondance intelligente sans doublons
   - Prévisualisation avant importation
   - Sélection d'une organisation accessible
   - Association à un projet
   - Accès au module Projets
   - Deux confirmations obligatoires distinctes
   - Réinitialisation accessible
   - Messages et progression
   - Conservation des données brutes
   - Traçabilité des lots et des lignes
   - Validation humaine obligatoire

   Compatible :
   - core.js 7.1.0+
   - ui.js 3.0+
   - pages.js 5.1+
   ========================================================= */

(function () {
  'use strict';

  if (!window.UM) {
    console.error('U-MEAL PRO : moteur central UM introuvable.');
    return;
  }

  const UM = window.UM;
  const VERSION = '1.4.2';
  const STORE = 'records';
  const MODULE = 'universal_import';
  const MAX_FILE_SIZE = 50 * 1024 * 1024;
  const PREVIEW_LIMIT = 8;

  const state = {
    file: null,
    fileName: '',
    fileType: '',
    headers: [],
    rows: [],
    mappings: {},
    analysis: null,
    organizations: [],
    organizationId: '',
    projects: [],
    projectId: '',
    confirmedRead: false,
    confirmedData: false,
    importing: false,
    lastBatch: null,
    xlsxPromise: null
  };

  /* =====================================================
     1. OUTILS GENERAUX
     ===================================================== */

  function uid() {
    if (
      window.crypto &&
      typeof window.crypto.randomUUID === 'function'
    ) {
      return window.crypto.randomUUID();
    }

    return 'umeal-' + Date.now().toString(36) + '-' +
      Math.random().toString(36).slice(2, 12);
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function normalize(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function isEmpty(value) {
    return value === null ||
      value === undefined ||
      String(value).trim() === '';
  }

  function getOrganization() {
    try {
      return typeof UM.organization === 'function'
        ? UM.organization()
        : null;
    } catch (error) {
      console.warn(error);
      return null;
    }
  }

  function getOrganizationId() {
    const org = getOrganization();
    return org && org.id ? org.id : null;
  }

  function getOrganizationName() {
    const org = getOrganization();
    return org && org.name ? org.name : 'Organisation active';
  }

  function getCurrentUser() {
    try {
      return typeof UM.user === 'function' ? UM.user() : null;
    } catch (error) {
      return null;
    }
  }

  function notify(message, type) {
    const method = type === 'error'
      ? 'error'
      : type === 'success'
        ? 'success'
        : 'info';

    if (UM.ui && typeof UM.ui[method] === 'function') {
      try {
        UM.ui[method](message);
      } catch (error) {
        console.warn(error);
      }
    }
  }

  function showMessage(container, message, type) {
    if (!container) return;

    const element = container.querySelector(
      '#umeal-import-message'
    );

    if (!element) return;

    const styles = {
      success: 'success',
      error: 'alert',
      warning: 'alert',
      info: 'info'
    };

    element.className =
      'ui-import-message ui-import-' +
      (styles[type] || 'info');

    element.textContent = message;
    element.classList.remove('ui-import-hidden');
    element.setAttribute(
      'role',
      type === 'error' ? 'alert' : 'status'
    );
  }

  function clearMessage(container) {
    if (!container) return;

    const element = container.querySelector(
      '#umeal-import-message'
    );

    if (!element) return;

    element.textContent = '';
    element.className =
      'ui-import-message ui-import-hidden';
  }

  function getFileExtension(name) {
    const parts = String(name || '').split('.');
    return parts.length > 1 ? parts.pop().toLowerCase() : '';
  }

  function resetConfirmations() {
    state.confirmedRead = false;
    state.confirmedData = false;
  }

  /* =====================================================
     2. DICTIONNAIRE DES CHAMPS MEAL
     ===================================================== */

  const FIELD_DICTIONARY = {
    identifiant: ['id', 'identifiant', 'code', 'reference', 'numero', 'num'],
    nom: ['nom', 'name', 'nom_complet', 'full_name', 'beneficiaire', 'participant'],
    sexe: ['sexe', 'sex', 'genre', 'gender'],
    age: ['age', 'annee_naissance', 'birth_year'],
    telephone: ['telephone', 'phone', 'contact', 'numero_telephone', 'mobile'],
    localite: ['localite', 'locality', 'village', 'quartier', 'site', 'lieu'],
    region: ['region', 'province'],
    prefecture: ['prefecture', 'district'],
    organisation: ['organisation', 'organization', 'ong', 'structure'],
    projet: ['projet', 'project', 'code_projet', 'project_name'],
    groupe: ['groupement', 'groupe', 'group', 'association'],
    date: ['date', 'date_enquete', 'submission_date', 'date_collecte'],
    latitude: ['latitude', 'lat'],
    longitude: ['longitude', 'long', 'lon'],
    indicateur: ['indicateur', 'indicator', 'code_indicateur'],
    valeur: ['valeur', 'value', 'resultat', 'result', 'score'],
    observation: ['observation', 'commentaire', 'comment', 'remarque', 'note'],
    statut: ['statut', 'status', 'etat']
  };

  const FIELD_LABELS = {
    identifiant: 'Identifiant',
    nom: 'Nom / Bénéficiaire',
    sexe: 'Sexe',
    age: 'Âge',
    telephone: 'Téléphone',
    localite: 'Localité',
    region: 'Région',
    prefecture: 'Préfecture',
    organisation: 'Organisation',
    projet: 'Projet',
    groupe: 'Groupement',
    date: 'Date',
    latitude: 'Latitude',
    longitude: 'Longitude',
    indicateur: 'Indicateur',
    valeur: 'Valeur / Résultat',
    observation: 'Observation',
    statut: 'Statut'
  };

  function suggestFieldMapping(headers) {
    const result = {};
    const usedTargets = new Set();

    headers.forEach(function (header) {
      const normalizedHeader = normalize(header);
      let bestMatch = '';

      Object.keys(FIELD_DICTIONARY).some(function (field) {
        if (usedTargets.has(field)) return false;

        const exact = FIELD_DICTIONARY[field].some(function (alias) {
          return normalizedHeader === normalize(alias);
        });

        if (exact) {
          bestMatch = field;
          return true;
        }

        return false;
      });

      if (!bestMatch) {
        Object.keys(FIELD_DICTIONARY).some(function (field) {
          if (usedTargets.has(field)) return false;

          const found = FIELD_DICTIONARY[field].some(function (alias) {
            const normalizedAlias = normalize(alias);

            return normalizedHeader.length >= 3 &&
              normalizedAlias.length >= 3 &&
              normalizedHeader.includes(normalizedAlias);
          });

          if (found) {
            bestMatch = field;
            return true;
          }

          return false;
        });
      }

      if (bestMatch) usedTargets.add(bestMatch);
      result[header] = bestMatch;
    });

    return result;
  }

  /* =====================================================
     3. LECTURE CSV ET TXT
     ===================================================== */

  function detectDelimiter(content) {
    const firstLine = String(content || '')
      .split(/\r?\n/)
      .find(function (line) {
        return line.trim() !== '';
      }) || '';

    const delimiters = [';', ',', '\t', '|'];
    let selected = ';';
    let maxCount = -1;

    delimiters.forEach(function (delimiter) {
      const count = firstLine.split(delimiter).length - 1;

      if (count > maxCount) {
        maxCount = count;
        selected = delimiter;
      }
    });

    return selected;
  }

  function parseCSV(content, delimiter) {
    const text = String(content || '').replace(/^\uFEFF/, '');
    delimiter = delimiter || detectDelimiter(text);

    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const next = text[i + 1];

      if (char === '"') {
        if (quoted && next === '"') {
          cell += '"';
          i++;
        } else {
          quoted = !quoted;
        }
        continue;
      }

      if (char === delimiter && !quoted) {
        row.push(cell);
        cell = '';
        continue;
      }

      if ((char === '\n' || char === '\r') && !quoted) {
        if (char === '\r' && next === '\n') i++;

        row.push(cell);

        if (row.some(function (value) {
          return String(value).trim() !== '';
        })) {
          rows.push(row);
        }

        row = [];
        cell = '';
        continue;
      }

      cell += char;
    }

    if (quoted) {
      throw new Error('Le fichier contient un guillemet non fermé.');
    }

    row.push(cell);

    if (row.some(function (value) {
      return String(value).trim() !== '';
    })) {
      rows.push(row);
    }

    return rows;
  }

  function convertTableToObjects(table) {
    if (!Array.isArray(table) || table.length < 2) {
      throw new Error(
        'Le fichier doit contenir des en-têtes et au moins une ligne de données.'
      );
    }

    const headers = table[0].map(function (header, index) {
      return String(header || '').trim() || 'colonne_' + (index + 1);
    });

    const uniqueHeaders = [];
    const counts = {};

    headers.forEach(function (header) {
      counts[header] = (counts[header] || 0) + 1;

      uniqueHeaders.push(
        counts[header] === 1
          ? header
          : header + '_' + counts[header]
      );
    });

    const rows = table.slice(1).map(function (line) {
      const item = {};

      uniqueHeaders.forEach(function (header, index) {
        item[header] = line[index] === undefined ? '' : line[index];
      });

      return item;
    }).filter(function (item) {
      return Object.values(item).some(function (value) {
        return !isEmpty(value);
      });
    });

    if (!rows.length) {
      throw new Error('Aucune ligne de données exploitable trouvée.');
    }

    return {
      headers: uniqueHeaders,
      rows: rows
    };
  }

  /* =====================================================
     4. LECTURE JSON
     ===================================================== */

  function parseJSON(content) {
    const parsed = JSON.parse(content);
    let data = parsed;

    if (!Array.isArray(data)) {
      if (data && Array.isArray(data.results)) data = data.results;
      else if (data && Array.isArray(data.data)) data = data.data;
      else if (data && Array.isArray(data.records)) data = data.records;
      else throw new Error('Le JSON doit contenir une liste de données.');
    }

    if (!data.length) {
      throw new Error('Le fichier JSON ne contient aucune donnée.');
    }

    if (data.some(function (item) {
      return !item || typeof item !== 'object' || Array.isArray(item);
    })) {
      throw new Error(
        'Le JSON doit contenir une liste d’objets structurés.'
      );
    }

    const headers = Array.from(new Set(
      data.reduce(function (all, item) {
        return all.concat(Object.keys(item));
      }, [])
    ));

    if (!headers.length) {
      throw new Error('Les objets JSON ne contiennent aucun champ exploitable.');
    }

    const rows = data.map(function (item) {
      const result = {};

      headers.forEach(function (header) {
        const value = item[header];

        result[header] = value === null || value === undefined
          ? ''
          : typeof value === 'object'
            ? JSON.stringify(value)
            : value;
      });

      return result;
    });

    return { headers: headers, rows: rows };
  }

  /* =====================================================
     5. LECTURE EXCEL
     ===================================================== */

  function loadSheetJS() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (state.xlsxPromise) return state.xlsxPromise;

    state.xlsxPromise = new Promise(function (resolve, reject) {
      let script = document.querySelector(
        'script[data-umeal-xlsx="true"]'
      );

      function success() {
        if (window.XLSX) {
          resolve(window.XLSX);
        } else {
          state.xlsxPromise = null;
          reject(new Error('La bibliothèque Excel est indisponible.'));
        }
      }

      function failure() {
        state.xlsxPromise = null;
        reject(new Error(
          'Impossible de charger la bibliothèque Excel. Vérifiez Internet.'
        ));
      }

      if (script && window.XLSX) {
        resolve(window.XLSX);
        return;
      }

      if (script && script.dataset.loaded === 'true') {
        success();
        return;
      }

      if (!script) {
        script = document.createElement('script');
        script.src =
          'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
        script.async = true;
        script.dataset.umealXlsx = 'true';
        document.head.appendChild(script);
      }

      script.addEventListener('load', function () {
        script.dataset.loaded = 'true';
        success();
      }, { once: true });

      script.addEventListener('error', failure, { once: true });
    });

    return state.xlsxPromise;
  }

  async function parseExcel(file) {
    const XLSX = await loadSheetJS();
    const buffer = await file.arrayBuffer();

    const workbook = XLSX.read(buffer, {
      type: 'array',
      cellDates: true
    });

    if (!workbook.SheetNames.length) {
      throw new Error('Aucune feuille Excel trouvée.');
    }

    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];

    const table = XLSX.utils.sheet_to_json(worksheet, {
      header: 1,
      defval: '',
      raw: false
    });

    const result = convertTableToObjects(table);
    result.sheetName = sheetName;

    return result;
  }

  /* =====================================================
     6. ANALYSE ET ANOMALIES
     ===================================================== */

  function analyzeData(headers, rows) {
    const emptyRows = [];
    const columns = {};
    const signatures = new Map();
    const potentialDuplicates = [];

    headers.forEach(function (header) {
      columns[header] = {
        empty: 0,
        filled: 0,
        unique: new Set()
      };
    });

    rows.forEach(function (row, index) {
      let emptyCount = 0;

      headers.forEach(function (header) {
        const value = row[header];

        if (isEmpty(value)) {
          emptyCount++;
          columns[header].empty++;
        } else {
          columns[header].filled++;
          columns[header].unique.add(String(value).trim());
        }
      });

      if (emptyCount === headers.length) {
        emptyRows.push(index + 1);
      }

      const signature = headers.map(function (header) {
        return String(row[header] == null ? '' : row[header])
          .trim()
          .toLowerCase();
      }).join('|');

      const hasContent = headers.some(function (header) {
        return !isEmpty(row[header]);
      });

      if (hasContent) {
        if (signatures.has(signature)) {
          potentialDuplicates.push({
            first: signatures.get(signature),
            duplicate: index + 1
          });
        } else {
          signatures.set(signature, index + 1);
        }
      }
    });

    const columnResults = {};

    headers.forEach(function (header) {
      columnResults[header] = {
        empty: columns[header].empty,
        filled: columns[header].filled,
        unique: columns[header].unique.size
      };
    });

    return {
      totalRows: rows.length,
      totalColumns: headers.length,
      emptyRows: emptyRows,
      potentialDuplicates: potentialDuplicates,
      columns: columnResults,
      analyzedAt: new Date().toISOString()
    };
  }

  /* =====================================================
     7. ANALYSE EXPLICITE DU FICHIER
     ===================================================== */

  async function readFile(file) {
    if (!file) throw new Error('Aucun fichier sélectionné.');

    if (file.size > MAX_FILE_SIZE) {
      throw new Error('Le fichier dépasse la limite de 50 Mo.');
    }

    if (file.size === 0) {
      throw new Error('Le fichier sélectionné est vide.');
    }

    const extension = getFileExtension(file.name);
    let result;

    if (['csv', 'txt'].includes(extension)) {
      const content = await file.text();

      if (
        extension === 'txt' &&
        !/[;,\t|]/.test(content.split(/\r?\n/)[0] || '')
      ) {
        throw new Error('Le fichier TXT doit être structuré en colonnes.');
      }

      result = convertTableToObjects(parseCSV(content));

    } else if (extension === 'json') {
      result = parseJSON(await file.text());

    } else if (['xls', 'xlsx'].includes(extension)) {
      result = await parseExcel(file);

    } else {
      throw new Error(
        'Format non pris en charge. Utilisez CSV, TXT, JSON, XLS ou XLSX.'
      );
    }

    if (!result.rows.length || !result.headers.length) {
      throw new Error('Aucune donnée exploitable trouvée.');
    }

    state.file = file;
    state.fileName = file.name;
    state.fileType = extension.toUpperCase();
    state.headers = result.headers;
    state.rows = result.rows;
    state.mappings = suggestFieldMapping(result.headers);
    state.analysis = analyzeData(result.headers, result.rows);

    resetConfirmations();

    return {
      headers: state.headers,
      rows: state.rows,
      mappings: state.mappings,
      analysis: state.analysis,
      sheetName: result.sheetName || null
    };
  }

  async function analyzeSelectedFile(container) {
    const input = container.querySelector('#umeal-import-file');
    const file = input && input.files ? input.files[0] : null;

    if (!file) {
      throw new Error('Veuillez d’abord sélectionner un fichier.');
    }

    const button = container.querySelector('[data-action="analyze"]');

    if (button) {
      button.disabled = true;
      button.textContent = 'Analyse en cours...';
    }

    try {
      showMessage(container, 'Analyse du fichier en cours...', 'info');

      await readFile(file);

      const info = container.querySelector('#umeal-import-file-info');

      if (info) {
        info.textContent =
          state.fileName + ' — ' + state.fileType + ' — ' +
          (file.size / 1024 / 1024).toFixed(2) + ' Mo';
      }

      refreshAnalysis(container);

      showMessage(
        container,
        'Analyse terminée. Vérifiez les anomalies, les correspondances et l’aperçu.',
        'success'
      );

    } catch (error) {
      state.file = null;
      state.fileName = '';
      state.fileType = '';
      state.headers = [];
      state.rows = [];
      state.mappings = {};
      state.analysis = null;
      resetConfirmations();

      refreshAnalysis(container);
      showMessage(container, error.message, 'error');
      notify(error.message, 'error');

    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Analyser le fichier';
      }
    }
  }

  /* =====================================================
     8. ORGANISATIONS ACCESSIBLES
     ===================================================== */

  function getOrganizationNameFromObject(org) {
    return org && (org.name || org.organization_name)
      ? (org.name || org.organization_name)
      : 'Organisation sans nom';
  }

  async function loadOrganizations() {
    if (typeof UM.organizations !== 'function') {
      throw new Error(
        'La fonction UM.organizations() est indisponible.'
      );
    }

    const result = UM.organizations();
    state.organizations = Array.isArray(result) ? result.slice() : [];

    const active = getOrganization();

    if (active && active.id) {
      state.organizationId = active.id;
    }

    if (!state.organizations.length) {
      throw new Error('Aucune organisation accessible à ce compte.');
    }

    return state.organizations;
  }

  function buildOrganizationOptions() {
    let html = '<option value="">Sélectionner une organisation</option>';

    state.organizations.forEach(function (org) {
      if (!org || !org.id) return;

      const selected =
        String(state.organizationId) === String(org.id)
          ? ' selected'
          : '';

      html += '<option value="' + escapeHTML(org.id) + '"' +
        selected + '>' +
        escapeHTML(getOrganizationNameFromObject(org)) +
        '</option>';
    });

    return html;
  }

  async function changeOrganization(container, organizationId) {
    if (!organizationId) {
      throw new Error('Veuillez sélectionner une organisation.');
    }

    if (typeof UM.switchOrg !== 'function') {
      throw new Error(
        'Le changement d’organisation est indisponible dans le moteur central.'
      );
    }

    const previousId = getOrganizationId();

    if (String(previousId) === String(organizationId)) {
      state.organizationId = organizationId;
      return;
    }

    const select = container.querySelector(
      '#umeal-import-organization'
    );

    if (select) select.disabled = true;

    try {
      const organization = await UM.switchOrg(organizationId);

      if (!organization || !organization.id) {
        throw new Error('Le changement d’organisation n’a pas abouti.');
      }

      state.organizationId = organization.id;
      state.projectId = '';
      state.projects = [];
      resetConfirmations();

      const projectSelect = container.querySelector(
        '#umeal-import-project'
      );

      if (projectSelect) {
        projectSelect.innerHTML =
          '<option value="">Chargement des projets...</option>';
      }

      await refreshProjects(container);
      refreshAnalysis(container);

      showMessage(
        container,
        'Organisation sélectionnée : ' +
          getOrganizationNameFromObject(organization) +
          '. Les prochaines données seront associées à cette organisation.',
        'success'
      );

    } catch (error) {
      if (select) select.value = previousId || '';
      throw error;

    } finally {
      if (select) select.disabled = false;
    }
  }

  /* =====================================================
     9. PROJETS DE L’ORGANISATION ACTIVE
     ===================================================== */

  function getProjectName(project) {
    return project.name ||
      project.project_name ||
      project.title ||
      project.code ||
      project.project_code ||
      'Projet sans nom';
  }

  function getProjectCode(project) {
    return project.code || project.project_code || '';
  }

  async function loadProjects() {
    state.projects = [];

    if (typeof UM.all !== 'function') {
      throw new Error('Le moteur central ne permet pas de charger les projets.');
    }

    const organizationId = getOrganizationId();

    if (!organizationId) {
      throw new Error('Aucune organisation active.');
    }

    const result = await UM.all('projects');
    const projects = Array.isArray(result) ? result : [];

    state.projects = projects.filter(function (project) {
      const projectOrg =
        project.organization_id ||
        project.organizationId ||
        project.orgId;

      return !projectOrg ||
        String(projectOrg) === String(organizationId);
    });

    return state.projects;
  }

  function buildProjectOptions() {
    let html = '<option value="">Sans projet associé</option>';

    state.projects.forEach(function (project) {
      if (!project.id) return;

      const name = getProjectName(project);
      const code = getProjectCode(project);
      const label = code ? code + ' — ' + name : name;

      html += '<option value="' + escapeHTML(project.id) + '"' +
        (String(state.projectId) === String(project.id)
          ? ' selected'
          : '') +
        '>' + escapeHTML(label) + '</option>';
    });

    return html;
  }

  async function refreshProjects(container) {
    const select = container.querySelector('#umeal-import-project');
    if (!select) return;

    select.innerHTML =
      '<option value="">Chargement des projets...</option>';

    try {
      await loadProjects();
      select.innerHTML = buildProjectOptions();

      if (
        state.projectId &&
        !state.projects.some(function (project) {
          return String(project.id) === String(state.projectId);
        })
      ) {
        state.projectId = '';
        select.value = '';
        resetConfirmations();
      }

      if (!state.projects.length) {
        showMessage(
          container,
          'Aucun projet actif pour cette organisation. Vous pouvez importer sans projet ou en ajouter un.',
          'warning'
        );
      }

    } catch (error) {
      select.innerHTML =
        '<option value="">Projets indisponibles</option>';

      showMessage(
        container,
        'Impossible de charger les projets : ' + error.message,
        'error'
      );
    }
  }

  function openProjectsModule() {
    if (typeof UM.navigate === 'function') {
      UM.navigate('projets');
      return;
    }

    notify('Le module Projets est indisponible.', 'error');
  }

  /* =====================================================
     10. CORRESPONDANCE DES CHAMPS
     ===================================================== */

  function buildMappings() {
    const result = {};

    Object.keys(state.mappings).forEach(function (source) {
      const target = state.mappings[source];

      if (target) result[source] = target;
    });

    return result;
  }

  function buildMappedRecord(row) {
    const mapped = {};

    Object.keys(state.mappings).forEach(function (source) {
      const target = state.mappings[source];

      if (target) mapped[target] = row[source];
    });

    return mapped;
  }

  function hasDuplicateMappings() {
    const targets = Object.values(buildMappings());
    return new Set(targets).size !== targets.length;
  }

  /* =====================================================
     11. STYLES
     ===================================================== */

  function getStyles() {
    return `
      <style id="umeal-import-styles">
        .ui-import {
          width:100%;
          color:var(--text-primary,#243124);
        }
        .ui-import * { box-sizing:border-box; }
        .ui-import-header {
          display:flex;
          justify-content:space-between;
          align-items:center;
          flex-wrap:wrap;
          gap:12px;
          margin-bottom:18px;
        }
        .ui-import-header h2 {
          margin:0 0 6px;
          font-size:22px;
        }
        .ui-import-muted {
          color:var(--text-secondary,#777);
          font-size:13px;
          line-height:1.5;
        }
        .ui-import-card {
          background:var(--card-bg,#fff);
          border:1px solid var(--border-color,#e4e8e4);
          border-radius:12px;
          padding:18px;
          margin-bottom:15px;
        }
        .ui-import-card h3 {
          font-size:16px;
          margin:0 0 13px;
        }
        .ui-import-upload {
          border:2px dashed #9aaf98;
          border-radius:12px;
          padding:25px 15px;
          text-align:center;
          background:rgba(53,107,53,.035);
        }
        .ui-import-upload input {
          display:block;
          max-width:100%;
          margin:14px auto 0;
        }
        .ui-import-grid {
          display:grid;
          grid-template-columns:repeat(4,minmax(0,1fr));
          gap:10px;
        }
        .ui-import-stat {
          padding:13px;
          border-radius:9px;
          background:rgba(53,107,53,.07);
        }
        .ui-import-stat strong {
          display:block;
          font-size:22px;
          color:#356B35;
        }
        .ui-import-stat span {
          font-size:12px;
          color:#657065;
        }
        .ui-import-table-wrap {
          overflow-x:auto;
          width:100%;
        }
        .ui-import table {
          width:100%;
          border-collapse:collapse;
          font-size:12px;
          min-width:550px;
        }
        .ui-import th,.ui-import td {
          text-align:left;
          padding:9px;
          border-bottom:1px solid var(--border-color,#e5e5e5);
          white-space:nowrap;
        }
        .ui-import th {
          background:rgba(53,107,53,.07);
          font-weight:700;
        }
        .ui-import select {
          width:100%;
          min-width:125px;
          padding:9px;
          border:1px solid #ccd5cc;
          border-radius:7px;
          background:var(--card-bg,#fff);
          color:var(--text-primary,#243124);
        }
        .ui-import-field { margin-top:9px; }
        .ui-import-field label {
          display:block;
          font-weight:600;
          font-size:13px;
          margin-bottom:6px;
        }
        .ui-import-btn {
          border:0;
          padding:10px 15px;
          border-radius:8px;
          cursor:pointer;
          font-weight:600;
          font-size:13px;
          margin:3px;
        }
        .ui-import-btn:disabled {
          opacity:.55;
          cursor:not-allowed;
        }
        .ui-import-primary { background:#356B35;color:#fff; }
        .ui-import-secondary { background:#79502F;color:#fff; }
        .ui-import-light { background:#edf2ed;color:#356B35; }
        .ui-import-danger { background:#713C45;color:#fff; }
        .ui-import-alert,.ui-import-success,.ui-import-info,
        .ui-import-message {
          padding:12px;
          border-radius:8px;
          font-size:13px;
          line-height:1.5;
          margin:12px 0;
        }
        .ui-import-alert {
          background:#fff6e6;
          color:#78531e;
          border:1px solid #ead6ad;
        }
        .ui-import-success {
          background:#edf7ed;
          color:#356B35;
          border:1px solid #cfe4cf;
        }
        .ui-import-info {
          background:#eef4f8;
          color:#31566e;
          border:1px solid #d5e3ed;
        }
        .ui-import-message { margin:0 0 15px; }
        .ui-import-hidden { display:none!important; }
        .ui-import-actions {
          display:flex;
          flex-wrap:wrap;
          justify-content:flex-end;
          gap:6px;
          margin-top:15px;
        }
        .ui-import-confirm {
          display:flex;
          align-items:flex-start;
          gap:10px;
          padding:14px;
          margin-top:14px;
          border:1px solid #d6dfd6;
          border-radius:9px;
          background:#f6f9f6;
          font-size:13px;
          line-height:1.5;
        }
        .ui-import-confirm input {
          width:18px;
          height:18px;
          flex:0 0 auto;
          margin-top:1px;
          accent-color:#356B35;
        }
        .ui-import-confirm label { cursor:pointer; }
        .ui-import-progress {
          height:9px;
          background:#e7ece7;
          border-radius:20px;
          overflow:hidden;
          margin:12px 0;
        }
        .ui-import-progress > div {
          height:100%;
          background:#356B35;
          width:0;
          transition:width .2s ease;
        }
        @media(max-width:760px) {
          .ui-import-grid {
            grid-template-columns:repeat(2,minmax(0,1fr));
          }
          .ui-import-card { padding:13px; }
          .ui-import-header h2 { font-size:19px; }
          .ui-import-actions { justify-content:stretch; }
          .ui-import-actions button { flex:1 1 100%; }
        }
      </style>
    `;
  }

  /* =====================================================
     12. CONSTRUCTION DE L'INTERFACE
     ===================================================== */

  function buildMappingOptions(selected) {
    let html = '<option value="">Ne pas importer</option>';

    Object.keys(FIELD_LABELS).forEach(function (field) {
      html += '<option value="' + escapeHTML(field) + '"' +
        (selected === field ? ' selected' : '') + '>' +
        escapeHTML(FIELD_LABELS[field]) +
        '</option>';
    });

    return html;
  }

  function buildPreviewTable() {
    const rows = state.rows.slice(0, PREVIEW_LIMIT);

    let html = `
      <div class="ui-import-table-wrap">
        <table>
          <thead>
            <tr><th>N°</th>
    `;

    state.headers.forEach(function (header) {
      html += '<th>' + escapeHTML(header) + '</th>';
    });

    html += '</tr></thead><tbody>';

    rows.forEach(function (row, index) {
      html += '<tr><td>' + (index + 1) + '</td>';

      state.headers.forEach(function (header) {
        html += '<td>' + escapeHTML(row[header]) + '</td>';
      });

      html += '</tr>';
    });

    html += '</tbody></table></div>';

    if (state.rows.length > PREVIEW_LIMIT) {
      html += '<p class="ui-import-muted">Aperçu limité aux ' +
        PREVIEW_LIMIT + ' premières lignes sur ' +
        state.rows.length + ' lignes.</p>';
    }

    return html;
  }

  function buildMappingTable() {
    let html = `
      <div class="ui-import-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Colonne source</th>
              <th>Champ U-MEAL PRO proposé</th>
              <th>Valeurs renseignées</th>
            </tr>
          </thead>
          <tbody>
    `;

    state.headers.forEach(function (header) {
      const filled = state.analysis.columns[header].filled;

      html += `
        <tr>
          <td><strong>${escapeHTML(header)}</strong></td>
          <td>
            <select data-mapping="${escapeHTML(header)}">
              ${buildMappingOptions(state.mappings[header])}
            </select>
          </td>
          <td>${filled} / ${state.rows.length}</td>
        </tr>
      `;
    });

    html += '</tbody></table></div>';
    return html;
  }

  function buildAnalysisHTML() {
    const analysis = state.analysis;

    return `
      <div class="ui-import-grid">
        <div class="ui-import-stat">
          <strong>${analysis.totalRows}</strong>
          <span>Lignes détectées</span>
        </div>
        <div class="ui-import-stat">
          <strong>${analysis.totalColumns}</strong>
          <span>Colonnes détectées</span>
        </div>
        <div class="ui-import-stat">
          <strong>${analysis.emptyRows.length}</strong>
          <span>Lignes entièrement vides</span>
        </div>
        <div class="ui-import-stat">
          <strong>${analysis.potentialDuplicates.length}</strong>
          <span>Doublons potentiels</span>
        </div>
      </div>
      ${
        analysis.emptyRows.length || analysis.potentialDuplicates.length
          ? '<div class="ui-import-alert">Des anomalies potentielles ont été détectées. Elles sont signalées pour vérification, sans suppression automatique.</div>'
          : '<div class="ui-import-success">Aucune ligne entièrement vide ni aucun doublon potentiel détecté.</div>'
      }
    `;
  }

  function buildPageHTML() {
    return `
      ${getStyles()}

      <div class="ui-import">
        <div class="ui-import-header">
          <div>
            <h2>Importation universelle des données</h2>
            <div class="ui-import-muted">
              Intégration, analyse et préparation des données MEAL
            </div>
          </div>
          <span class="ui-import-muted">Version ${VERSION}</span>
        </div>

        <div id="umeal-import-message"
             class="ui-import-message ui-import-hidden"
             role="status"></div>

        <div class="ui-import-card">
          <h3>1. Sélectionner un fichier</h3>

          <div class="ui-import-upload">
            <strong>Importer vos données</strong>
            <p class="ui-import-muted">
              Formats acceptés : CSV, TXT, JSON, XLS et XLSX.
              Taille maximale : 50 Mo.
            </p>

            <input type="file"
                   id="umeal-import-file"
                   accept=".csv,.txt,.json,.xls,.xlsx">
          </div>

          <div id="umeal-import-file-info"
               class="ui-import-muted"
               style="margin-top:12px">
            Aucun fichier sélectionné.
          </div>

          <div class="ui-import-actions">
            <button type="button"
                    class="ui-import-btn ui-import-primary"
                    data-action="analyze">
              Analyser le fichier
            </button>

            <button type="button"
                    class="ui-import-btn ui-import-danger"
                    data-action="reset">
              Réinitialiser
            </button>
          </div>
        </div>

        <div class="ui-import-card">
          <h3>2. Associer les données à une organisation</h3>

          <p class="ui-import-muted">
            Sélectionnez une organisation à laquelle votre compte
            a accès. Les données importées seront rattachées à
            l’organisation active sélectionnée.
          </p>

          <div class="ui-import-field">
            <label for="umeal-import-organization">
              Organisation associée
            </label>

            <select id="umeal-import-organization">
              <option value="">Chargement des organisations...</option>
            </select>
          </div>

          <div class="ui-import-field">
            <label for="umeal-import-project">
              Projet associé
            </label>

            <select id="umeal-import-project">
              <option value="">Chargement des projets...</option>
            </select>
          </div>

          <div class="ui-import-actions">
            <button type="button"
                    class="ui-import-btn ui-import-secondary"
                    data-action="add-project">
              + Ajouter un projet
            </button>

            <button type="button"
                    class="ui-import-btn ui-import-light"
                    data-action="reload-projects">
              Actualiser les projets
            </button>
          </div>

          <p class="ui-import-muted">
            Organisation active :
            <strong id="umeal-import-active-org">
              ${escapeHTML(getOrganizationName())}
            </strong>
          </p>
        </div>

        <div id="umeal-import-analysis"
             class="ui-import-card ui-import-hidden"></div>

        <div id="umeal-import-mapping"
             class="ui-import-card ui-import-hidden"></div>

        <div id="umeal-import-preview"
             class="ui-import-card ui-import-hidden"></div>

        <div id="umeal-import-result"></div>
      </div>
    `;
  }

  /* =====================================================
     13. ACTUALISATION DE L'ANALYSE
     ===================================================== */

  function refreshAnalysis(container) {
    if (!container) return;

    const analysisElement = container.querySelector(
      '#umeal-import-analysis'
    );

    const mappingElement = container.querySelector(
      '#umeal-import-mapping'
    );

    const previewElement = container.querySelector(
      '#umeal-import-preview'
    );

    if (!analysisElement || !mappingElement || !previewElement) return;

    if (!state.analysis) {
      analysisElement.classList.add('ui-import-hidden');
      mappingElement.classList.add('ui-import-hidden');
      previewElement.classList.add('ui-import-hidden');
      return;
    }

    analysisElement.classList.remove('ui-import-hidden');
    analysisElement.innerHTML =
      '<h3>3. Résultat de l’analyse automatique</h3>' +
      buildAnalysisHTML();

    mappingElement.classList.remove('ui-import-hidden');

    mappingElement.innerHTML = `
      <h3>4. Correspondance des champs</h3>
      <p class="ui-import-muted">
        Vérifiez les correspondances proposées et corrigez-les
        si nécessaire. Chaque destination ne peut être utilisée
        qu'une seule fois.
      </p>

      ${buildMappingTable()}

      <div class="ui-import-confirm">
        <input type="checkbox"
               id="umeal-import-confirm-read"
               ${state.confirmedRead ? 'checked' : ''}>
        <label for="umeal-import-confirm-read">
          <strong>Première confirmation :</strong>
          Je confirme avoir lu les informations relatives à
          l'importation et à l'association des données avec
          l'organisation sélectionnée.
        </label>
      </div>

      <div class="ui-import-confirm">
        <input type="checkbox"
               id="umeal-import-confirm-data"
               ${state.confirmedData ? 'checked' : ''}>
        <label for="umeal-import-confirm-data">
          <strong>Deuxième confirmation :</strong>
          Je confirme avoir vérifié les données, les anomalies
          détectées, l'aperçu et les correspondances proposées.
          J'autorise leur importation.
        </label>
      </div>

      <div class="ui-import-actions">
        <button type="button"
                class="ui-import-btn ui-import-danger"
                data-action="reset">
          Réinitialiser
        </button>

        <button type="button"
                class="ui-import-btn ui-import-primary"
                data-action="import">
          Confirmer et importer les données
        </button>
      </div>
    `;

    previewElement.classList.remove('ui-import-hidden');
    previewElement.innerHTML =
      '<h3>5. Prévisualisation des données brutes</h3>' +
      buildPreviewTable();
  }

  /* =====================================================
     14. ENREGISTREMENT ET TRAÇABILITE
     ===================================================== */

  async function saveRecord(record) {
    if (typeof UM.save !== 'function') {
      throw new Error('La fonction UM.save est absente du moteur central.');
    }

    return UM.save(STORE, record);
  }

  function buildBatchRecord() {
    const user = getCurrentUser();
    const organization = getOrganization();

    const selectedProject = state.projects.find(function (project) {
      return String(project.id) === String(state.projectId);
    });

    const now = new Date().toISOString();

    return {
      id: uid(),
      recordType: 'import_batch',
      module: MODULE,

      organization_id: organization ? organization.id : null,
      orgId: organization ? organization.id : null,
      organizationName: getOrganizationName(),

      projectId: selectedProject ? selectedProject.id : null,
      project_id: selectedProject ? selectedProject.id : null,
      projectName: selectedProject ? getProjectName(selectedProject) : null,
      projectCode: selectedProject ? getProjectCode(selectedProject) : null,

      fileName: state.fileName,
      fileType: state.fileType,

      totalRows: state.rows.length,
      totalColumns: state.headers.length,

      headers: state.headers.slice(),
      mappings: buildMappings(),
      analysis: state.analysis,

      status: 'saving',
      validationStatus: 'pending_review',

      importedBy: user && user.id ? user.id : null,
      importedAt: now,
      createdAt: now,
      version: VERSION
    };
  }

  function buildImportedRecord(row, index, batch) {
    return {
      id: uid(),
      recordType: 'imported_record',
      module: MODULE,

      organization_id: batch.organization_id,
      orgId: batch.orgId,

      projectId: batch.projectId,
      project_id: batch.project_id,
      projectName: batch.projectName,

      importId: batch.id,
      importBatchId: batch.id,

      sourceFile: state.fileName,
      sourceType: state.fileType,
      sourceRow: index + 1,

      rawData: row,
      mappedData: buildMappedRecord(row),
      mappings: buildMappings(),

      validationStatus: 'pending_review',
      validationDecision: null,
      validationReason: null,

      importedBy: batch.importedBy,
      createdAt: new Date().toISOString()
    };
  }

  /* =====================================================
     15. IMPORTATION
     ===================================================== */

  async function importData(container) {
    if (state.importing) return;

    if (!state.rows.length || !state.analysis) {
      throw new Error('Aucune donnée prête à être importée.');
    }

    if (!state.confirmedRead || !state.confirmedData) {
      throw new Error(
        'Les deux confirmations sont obligatoires. Veuillez confirmer la lecture des informations et la vérification des données.'
      );
    }

    const organizationId = getOrganizationId();

    if (
      !organizationId ||
      String(organizationId) !== String(state.organizationId)
    ) {
      throw new Error(
        'L’organisation active ne correspond pas à l’organisation sélectionnée. Sélectionnez à nouveau l’organisation.'
      );
    }

    if (hasDuplicateMappings()) {
      throw new Error(
        'Une même destination est attribuée à plusieurs colonnes. Corrigez les correspondances.'
      );
    }

    if (!Object.keys(buildMappings()).length) {
      throw new Error('Aucune correspondance de champ sélectionnée.');
    }

    const project = state.projects.find(function (item) {
      return String(item.id) === String(state.projectId);
    });

    if (state.projectId && !project) {
      throw new Error(
        'Le projet sélectionné n’est plus disponible. Actualisez la liste.'
      );
    }

    state.importing = true;

    const resultElement = container.querySelector(
      '#umeal-import-result'
    );

    const importButton = container.querySelector(
      '[data-action="import"]'
    );

    if (importButton) {
      importButton.disabled = true;
      importButton.textContent = 'Importation en cours...';
    }

    let batch = null;
    let savedRows = 0;

    function updateProgress() {
      const percent = Math.round(
        (savedRows / state.rows.length) * 100
      );

      if (!resultElement) return;

      resultElement.innerHTML = `
        <div class="ui-import-card">
          <h3>Importation en cours</h3>
          <p>
            ${savedRows} / ${state.rows.length}
            lignes enregistrées (${percent} %).
          </p>
          <div class="ui-import-progress">
            <div style="width:${percent}%"></div>
          </div>
          <p class="ui-import-muted">
            Ne fermez pas cette page pendant l'enregistrement.
          </p>
        </div>
      `;
    }

    try {
      showMessage(
        container,
        'Importation démarrée. Les données seront enregistrées en attente de validation humaine.',
        'info'
      );

      batch = buildBatchRecord();
      await saveRecord(batch);

      for (let index = 0; index < state.rows.length; index++) {
        const record = buildImportedRecord(
          state.rows[index],
          index,
          batch
        );

        await saveRecord(record);
        savedRows++;

        if (
          savedRows % 10 === 0 ||
          savedRows === state.rows.length
        ) {
          updateProgress();
        }
      }

      batch.status = 'complete';
      batch.importedRows = savedRows;
      batch.completedAt = new Date().toISOString();

      await saveRecord(batch);
      state.lastBatch = batch;

      if (resultElement) {
        resultElement.innerHTML = `
          <div class="ui-import-card">
            <h3>Importation terminée</h3>

            <div class="ui-import-success">
              ${savedRows} lignes ont été enregistrées avec succès.
            </div>

            <p><strong>Fichier :</strong>
              ${escapeHTML(state.fileName)}</p>

            <p><strong>Identifiant du lot :</strong>
              ${escapeHTML(batch.id)}</p>

            <p><strong>Organisation :</strong>
              ${escapeHTML(batch.organizationName)}</p>

            <p><strong>Projet associé :</strong>
              ${escapeHTML(batch.projectName || 'Aucun projet associé')}</p>

            <p><strong>Statut :</strong>
              En attente de validation humaine.</p>

            <p class="ui-import-muted">
              Les données brutes sont conservées.
              Aucune donnée n'a été automatiquement supprimée ou validée.
            </p>
          </div>
        `;
      }

      showMessage(
        container,
        'Succès : ' + savedRows +
        ' lignes enregistrées et en attente de validation humaine.',
        'success'
      );

      notify(
        'Importation terminée : ' + savedRows + ' lignes enregistrées.',
        'success'
      );

    } catch (error) {
      console.error('Erreur importation U-MEAL PRO :', error);

      if (batch) {
        try {
          batch.status = savedRows > 0 ? 'partial_error' : 'error';
          batch.importedRows = savedRows;
          batch.errorMessage = error.message;
          batch.completedAt = new Date().toISOString();

          await saveRecord(batch);
        } catch (updateError) {
          console.error('Mise à jour du lot impossible :', updateError);
        }
      }

      if (resultElement) {
        resultElement.innerHTML = `
          <div class="ui-import-card">
            <h3>Importation interrompue</h3>

            <div class="ui-import-alert">
              ${savedRows} lignes ont été enregistrées avant l'interruption.
              Les données déjà enregistrées ne sont pas supprimées.
            </div>

            <p><strong>Erreur :</strong>
              ${escapeHTML(error.message)}</p>

            <p class="ui-import-muted">
              Vérifiez le lot partiel avant de relancer le même fichier
              afin d'éviter des doublons.
            </p>
          </div>
        `;
      }

      showMessage(
        container,
        'Importation interrompue : ' + error.message +
        ' ' + savedRows + ' lignes déjà enregistrées.',
        'error'
      );

      notify('Erreur pendant l’importation : ' + error.message, 'error');

    } finally {
      state.importing = false;

      if (importButton) {
        importButton.disabled = false;
        importButton.textContent = 'Confirmer et importer les données';
      }
    }
  }

  /* =====================================================
     16. REINITIALISATION
     ===================================================== */

  function resetModule(container) {
    if (state.importing) return;

    const confirmed = window.confirm(
      'Réinitialiser le formulaire d’importation ?\n\n' +
      'Cette action efface uniquement le fichier et l’analyse en cours. ' +
      'Les données déjà enregistrées ne seront pas supprimées.'
    );

    if (!confirmed) return;

    state.file = null;
    state.fileName = '';
    state.fileType = '';
    state.headers = [];
    state.rows = [];
    state.mappings = {};
    state.analysis = null;
    resetConfirmations();
    state.lastBatch = null;

    const fileInput = container.querySelector('#umeal-import-file');
    if (fileInput) fileInput.value = '';

    const info = container.querySelector('#umeal-import-file-info');
    if (info) info.textContent = 'Aucun fichier sélectionné.';

    const result = container.querySelector('#umeal-import-result');
    if (result) result.innerHTML = '';

    refreshAnalysis(container);
    clearMessage(container);
  }

  /* =====================================================
     17. EVENEMENTS
     ===================================================== */

  function attachEvents(container) {
    if (container.dataset.umealImportEvents === 'true') return;

    container.dataset.umealImportEvents = 'true';

    container.addEventListener('change', async function (event) {
      const target = event.target;

      if (target.id === 'umeal-import-file') {
        const file = target.files && target.files[0];

        state.file = file || null;
        state.fileName = file ? file.name : '';
        state.fileType = file
          ? getFileExtension(file.name).toUpperCase()
          : '';

        state.headers = [];
        state.rows = [];
        state.mappings = {};
        state.analysis = null;
        resetConfirmations();

        const info = container.querySelector(
          '#umeal-import-file-info'
        );

        const result = container.querySelector(
          '#umeal-import-result'
        );

        if (result) result.innerHTML = '';

        if (info) {
          info.textContent = file
            ? file.name + ' — prêt pour analyse'
            : 'Aucun fichier sélectionné.';
        }

        refreshAnalysis(container);
        clearMessage(container);

        if (file) {
          showMessage(
            container,
            'Fichier sélectionné. Cliquez sur « Analyser le fichier » pour commencer.',
            'info'
          );
        }

        return;
      }

      if (target.id === 'umeal-import-organization') {
        try {
          await changeOrganization(container, target.value);

          const activeOrg = container.querySelector(
            '#umeal-import-active-org'
          );

          if (activeOrg) {
            activeOrg.textContent = getOrganizationName();
          }

        } catch (error) {
          showMessage(container, error.message, 'error');
          notify(error.message, 'error');
        }

        return;
      }

      if (target.id === 'umeal-import-project') {
        const newProjectId = target.value || '';

        if (String(newProjectId) !== String(state.projectId)) {
          state.projectId = newProjectId;
          resetConfirmations();

          const readConfirmation = container.querySelector(
            '#umeal-import-confirm-read'
          );

          const dataConfirmation = container.querySelector(
            '#umeal-import-confirm-data'
          );

          if (readConfirmation) readConfirmation.checked = false;
          if (dataConfirmation) dataConfirmation.checked = false;
        }

        showMessage(
          container,
          state.projectId
            ? 'Projet associé à la prochaine importation. Veuillez renouveler les confirmations.'
            : 'Aucun projet associé. Les données seront rattachées uniquement à l’organisation active.',
          'info'
        );

        return;
      }

      if (target.id === 'umeal-import-confirm-read') {
        state.confirmedRead = target.checked === true;

        showMessage(
          container,
          state.confirmedRead
            ? 'Première confirmation enregistrée : informations lues.'
            : 'La première confirmation de lecture est obligatoire.',
          state.confirmedRead ? 'success' : 'warning'
        );

        return;
      }

      if (target.id === 'umeal-import-confirm-data') {
        state.confirmedData = target.checked === true;

        showMessage(
          container,
          state.confirmedData
            ? 'Deuxième confirmation enregistrée : données et correspondances vérifiées.'
            : 'La deuxième confirmation de vérification est obligatoire.',
          state.confirmedData ? 'success' : 'warning'
        );

        return;
      }

      if (target.matches('[data-mapping]')) {
        const source = target.dataset.mapping;
        const newTarget = target.value;

        if (newTarget) {
          const alreadyUsed = Object.keys(state.mappings).find(
            function (key) {
              return key !== source &&
                state.mappings[key] === newTarget;
            }
          );

          if (alreadyUsed) {
            state.mappings[source] = '';
            target.value = '';
            state.confirmedData = false;

            const confirmation = container.querySelector(
              '#umeal-import-confirm-data'
            );

            if (confirmation) confirmation.checked = false;

            showMessage(
              container,
              'Ce champ est déjà attribué à la colonne « ' +
              alreadyUsed +
              ' ». Chaque destination ne peut être utilisée qu’une fois.',
              'warning'
            );

            return;
          }
        }

        state.mappings[source] = newTarget;
        state.confirmedData = false;

        const confirmation = container.querySelector(
          '#umeal-import-confirm-data'
        );

        if (confirmation) confirmation.checked = false;

        showMessage(
          container,
          'Correspondance mise à jour. Veuillez vérifier à nouveau les correspondances et les données.',
          'info'
        );
      }
    });

    container.addEventListener('click', async function (event) {
      const button = event.target.closest('[data-action]');

      if (!button || !container.contains(button)) return;

      const action = button.dataset.action;

      if (action === 'analyze') {
        await analyzeSelectedFile(container);
        return;
      }

      if (action === 'add-project') {
        openProjectsModule();
        return;
      }

      if (action === 'reload-projects') {
        button.disabled = true;

        try {
          await refreshProjects(container);
        } finally {
          button.disabled = false;
        }

        return;
      }

      if (action === 'reset') {
        resetModule(container);
        return;
      }

      if (action === 'import') {
        if (state.importing) return;

        try {
          await importData(container);
        } catch (error) {
          showMessage(container, error.message, 'error');
          notify(error.message, 'error');
        }
      }
    });
  }

  /* =====================================================
     18. POINT D'ENTREE DE LA PAGE
     ===================================================== */

  async function renderImportationPage(container) {
    if (!container) {
      console.error(
        'U-MEAL PRO : conteneur de la page importation absent.'
      );
      return;
    }

    if (state.importing) {
      showMessage(
        container,
        'Une importation est déjà en cours. Veuillez patienter.',
        'warning'
      );
      return;
    }

    container.innerHTML = buildPageHTML();
    attachEvents(container);

    try {
      await loadOrganizations();

      const organizationSelect = container.querySelector(
        '#umeal-import-organization'
      );

      if (organizationSelect) {
        organizationSelect.innerHTML = buildOrganizationOptions();
        organizationSelect.value = state.organizationId || '';
      }

      const activeOrg = container.querySelector(
        '#umeal-import-active-org'
      );

      if (activeOrg) {
        activeOrg.textContent = getOrganizationName();
      }

    } catch (error) {
      showMessage(container, error.message, 'error');
    }

    await refreshProjects(container);

    if (state.analysis) {
      const info = container.querySelector(
        '#umeal-import-file-info'
      );

      if (info) {
        info.textContent = state.fileName + ' — ' + state.fileType;
      }

      refreshAnalysis(container);
    }
  }

  /* =====================================================
     19. ENREGISTREMENT DANS UM
     ===================================================== */

  UM.pages = UM.pages || {};
  UM.pages.importation = renderImportationPage;

  UM.importEngine = {
    version: VERSION,

    analyze: analyzeData,
    readFile: readFile,
    parseCSV: parseCSV,
    parseJSON: parseJSON,

    suggestFieldMapping: suggestFieldMapping,
    buildMappings: buildMappings,
    buildMappedRecord: buildMappedRecord,

    reset: function () {
      if (state.importing) return;

      state.file = null;
      state.fileName = '';
      state.fileType = '';
      state.headers = [];
      state.rows = [];
      state.mappings = {};
      state.analysis = null;
      resetConfirmations();
      state.lastBatch = null;
    },

    getState: function () {
      return {
        fileName: state.fileName,
        fileType: state.fileType,
        headers: state.headers.slice(),
        totalRows: state.rows.length,
        mappings: Object.assign({}, state.mappings),
        analysis: state.analysis,
        organizationsCount: state.organizations.length,
        organizationId: state.organizationId,
        projectsCount: state.projects.length,
        projectId: state.projectId,
        confirmedRead: state.confirmedRead,
        confirmedData: state.confirmedData,
        importing: state.importing,
        lastBatch: state.lastBatch
      };
    },

    dictionary: FIELD_DICTIONARY
  };

  console.log(
    'U-MEAL PRO : module Importation universelle v' +
    VERSION + ' chargé.'
  );

})();
