/* =========================================================
   U-MEAL PRO
   MODULE D'IMPORTATION UNIVERSELLE DES DONNEES
   Version 1.2.1

   FONCTIONNALITES :
   - Import CSV, TXT, JSON, XLS et XLSX
   - Analyse automatique des fichiers
   - Détection des colonnes et des anomalies
   - Proposition de correspondance des champs
   - Correspondance manuelle modifiable
   - Prévisualisation avant importation
   - Conservation des données brutes
   - Traçabilité des importations
   - Enregistrement local dans IndexedDB
   - Organisation et projet associés si disponibles
   - Validation humaine ultérieure dans le module Qualité

   COMPATIBILITE :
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

  const VERSION = '1.2.1';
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
    importing: false,
    lastBatch: null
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

    return 'umeal-' +
      Date.now().toString(36) +
      '-' +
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

  function getOrganization() {
    try {
      if (typeof UM.organization === 'function') {
        return UM.organization();
      }
    } catch (error) {
      console.warn('Organisation non récupérée :', error);
    }

    return null;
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
      if (typeof UM.user === 'function') {
        return UM.user();
      }
    } catch (error) {
      console.warn('Utilisateur non récupéré :', error);
    }

    return null;
  }

  function notify(message, type) {
    const method = type === 'error'
      ? 'error'
      : type === 'success'
        ? 'success'
        : 'info';

    if (
      UM.ui &&
      typeof UM.ui[method] === 'function'
    ) {
      UM.ui[method](message);
      return;
    }

    console.log('[U-MEAL PRO]', message);
  }

  function getFileExtension(name) {
    const parts = String(name || '').split('.');
    return parts.length > 1
      ? parts.pop().toLowerCase()
      : '';
  }

  function isEmpty(value) {
    return value === null ||
      value === undefined ||
      String(value).trim() === '';
  }

  /* =====================================================
     2. DICTIONNAIRE DES CHAMPS MEAL
     ===================================================== */

  const FIELD_DICTIONARY = {
    identifiant: [
      'id',
      'identifiant',
      'code',
      'reference',
      'numero',
      'num'
    ],

    nom: [
      'nom',
      'name',
      'nom_complet',
      'full_name',
      'beneficiaire',
      'participant'
    ],

    sexe: [
      'sexe',
      'sex',
      'genre',
      'gender'
    ],

    age: [
      'age',
      'annee_naissance',
      'birth_year'
    ],

    telephone: [
      'telephone',
      'phone',
      'contact',
      'numero_telephone',
      'mobile'
    ],

    localite: [
      'localite',
      'locality',
      'village',
      'quartier',
      'site',
      'lieu'
    ],

    region: [
      'region',
      'province'
    ],

    prefecture: [
      'prefecture',
      'district'
    ],

    organisation: [
      'organisation',
      'organization',
      'ong',
      'structure'
    ],

    projet: [
      'projet',
      'project',
      'code_projet',
      'project_name'
    ],

    groupe: [
      'groupement',
      'groupe',
      'group',
      'association'
    ],

    date: [
      'date',
      'date_enquete',
      'submission_date',
      'date_collecte'
    ],

    latitude: [
      'latitude',
      'lat'
    ],

    longitude: [
      'longitude',
      'long',
      'lon'
    ],

    indicateur: [
      'indicateur',
      'indicator',
      'code_indicateur'
    ],

    valeur: [
      'valeur',
      'value',
      'resultat',
      'result',
      'score'
    ],

    observation: [
      'observation',
      'commentaire',
      'comment',
      'remarque',
      'note'
    ],

    statut: [
      'statut',
      'status',
      'etat'
    ]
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

    headers.forEach(function (header) {
      const normalizedHeader = normalize(header);
      let bestMatch = '';

      Object.keys(FIELD_DICTIONARY).some(function (field) {
        const aliases = FIELD_DICTIONARY[field];

        const found = aliases.some(function (alias) {
          const normalizedAlias = normalize(alias);

          return normalizedHeader === normalizedAlias ||
            normalizedHeader.includes(normalizedAlias) ||
            normalizedAlias.includes(normalizedHeader);
        });

        if (found) {
          bestMatch = field;
          return true;
        }

        return false;
      });

      result[header] = bestMatch;
    });

    return result;
  }

  /* =====================================================
     3. LECTURE DES FICHIERS CSV ET TXT
     ===================================================== */

  function detectDelimiter(text) {
    const firstLine = String(text || '')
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

  function parseCSV(text, delimiter) {
    const content = String(text || '')
      .replace(/^\uFEFF/, '');

    delimiter = delimiter || detectDelimiter(content);

    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;

    for (let i = 0; i < content.length; i++) {
      const char = content[i];
      const next = content[i + 1];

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

      if (
        (char === '\n' || char === '\r') &&
        !quoted
      ) {
        if (char === '\r' && next === '\n') {
          i++;
        }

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
        'Le fichier ne contient pas suffisamment de lignes.'
      );
    }

    const headers = table[0].map(function (header, index) {
      const value = String(header || '').trim();
      return value || 'colonne_' + (index + 1);
    });

    const rows = table.slice(1).map(function (line) {
      const item = {};

      headers.forEach(function (header, index) {
        item[header] =
          line[index] === undefined ? '' : line[index];
      });

      return item;
    });

    return {
      headers: headers,
      rows: rows
    };
  }

  /* =====================================================
     4. LECTURE JSON
     ===================================================== */

  function parseJSON(text) {
    const parsed = JSON.parse(text);

    let data = parsed;

    if (!Array.isArray(data)) {
      if (data && Array.isArray(data.results)) {
        data = data.results;
      } else if (data && Array.isArray(data.data)) {
        data = data.data;
      } else if (data && Array.isArray(data.records)) {
        data = data.records;
      } else {
        throw new Error(
          'Le JSON doit contenir une liste de données.'
        );
      }
    }

    if (!data.length) {
      throw new Error('Le fichier JSON ne contient aucune donnée.');
    }

    const headers = Array.from(
      new Set(
        data.reduce(function (all, item) {
          if (
            item &&
            typeof item === 'object' &&
            !Array.isArray(item)
          ) {
            return all.concat(Object.keys(item));
          }

          return all;
        }, [])
      )
    );

    if (!headers.length) {
      throw new Error(
        'Les objets du fichier JSON ne contiennent pas de champs.'
      );
    }

    return {
      headers: headers,
      rows: data.map(function (item) {
        const result = {};

        headers.forEach(function (header) {
          const value = item ? item[header] : '';

          result[header] =
            value === null || value === undefined
              ? ''
              : typeof value === 'object'
                ? JSON.stringify(value)
                : value;
        });

        return result;
      })
    };
  }

  /* =====================================================
     5. LECTURE EXCEL
     ===================================================== */

  function loadSheetJS() {
    if (window.XLSX) {
      return Promise.resolve(window.XLSX);
    }

    return new Promise(function (resolve, reject) {
      const existing = document.querySelector(
        'script[data-umeal-xlsx="true"]'
      );

      if (existing) {
        existing.addEventListener('load', function () {
          if (window.XLSX) {
            resolve(window.XLSX);
          } else {
            reject(new Error('Bibliothèque Excel indisponible.'));
          }
        });

        existing.addEventListener('error', function () {
          reject(new Error('Impossible de charger la bibliothèque Excel.'));
        });

        return;
      }

      const script = document.createElement('script');

      script.src =
        'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';

      script.async = true;
      script.dataset.umealXlsx = 'true';

      script.onload = function () {
        if (window.XLSX) {
          resolve(window.XLSX);
        } else {
          reject(new Error('Bibliothèque Excel non initialisée.'));
        }
      };

      script.onerror = function () {
        reject(
          new Error(
            'Chargement Excel impossible. Vérifiez la connexion Internet.'
          )
        );
      };

      document.head.appendChild(script);
    });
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
     6. ANALYSE DU FICHIER
     ===================================================== */

  function analyzeData(headers, rows) {
    const totalRows = rows.length;
    const totalColumns = headers.length;

    const emptyRows = [];
    const emptyCells = {};
    const columnStats = {};

    headers.forEach(function (header) {
      emptyCells[header] = 0;
      columnStats[header] = {
        unique: new Set(),
        empty: 0,
        filled: 0
      };
    });

    rows.forEach(function (row, index) {
      let emptyCount = 0;

      headers.forEach(function (header) {
        const value = row[header];

        if (isEmpty(value)) {
          emptyCount++;
          emptyCells[header]++;
          columnStats[header].empty++;
        } else {
          columnStats[header].filled++;
          columnStats[header].unique.add(String(value).trim());
        }
      });

      if (emptyCount === totalColumns) {
        emptyRows.push(index + 1);
      }
    });

    const potentialDuplicates = [];
    const signatures = new Map();

    rows.forEach(function (row, index) {
      const signature = headers.map(function (header) {
        return String(row[header] || '').trim().toLowerCase();
      }).join('|');

      if (!signature.replace(/\|/g, '')) {
        return;
      }

      if (signatures.has(signature)) {
        potentialDuplicates.push({
          first: signatures.get(signature) + 1,
          duplicate: index + 1
        });
      } else {
        signatures.set(signature, index);
      }
    });

    const columns = {};

    headers.forEach(function (header) {
      columns[header] = {
        empty: columnStats[header].empty,
        filled: columnStats[header].filled,
        unique: columnStats[header].unique.size
      };
    });

    return {
      totalRows: totalRows,
      totalColumns: totalColumns,
      emptyRows: emptyRows,
      emptyCells: emptyCells,
      potentialDuplicates: potentialDuplicates,
      columns: columns,
      analyzedAt: new Date().toISOString()
    };
  }

  /* =====================================================
     7. CHARGEMENT ET PREPARATION
     ===================================================== */

  async function readFile(file) {
    if (!file) {
      throw new Error('Aucun fichier sélectionné.');
    }

    if (file.size > MAX_FILE_SIZE) {
      throw new Error(
        'Le fichier dépasse la limite autorisée de 50 Mo.'
      );
    }

    const extension = getFileExtension(file.name);

    let result;

    if (['csv', 'txt'].includes(extension)) {
      const text = await file.text();

      if (extension === 'txt' && !text.includes(';') &&
          !text.includes(',') && !text.includes('\t')) {
        throw new Error(
          'Le fichier TXT doit être structuré en colonnes.'
        );
      }

      result = convertTableToObjects(parseCSV(text));
    } else if (extension === 'json') {
      result = parseJSON(await file.text());
    } else if (['xls', 'xlsx'].includes(extension)) {
      result = await parseExcel(file);
    } else {
      throw new Error(
        'Format non pris en charge. Utilisez CSV, TXT, JSON, XLS ou XLSX.'
      );
    }

    if (!result.rows.length) {
      throw new Error('Aucune ligne de données trouvée.');
    }

    state.file = file;
    state.fileName = file.name;
    state.fileType = extension.toUpperCase();
    state.headers = result.headers;
    state.rows = result.rows;
    state.mappings = suggestFieldMapping(result.headers);
    state.analysis = analyzeData(result.headers, result.rows);

    return {
      headers: state.headers,
      rows: state.rows,
      mappings: state.mappings,
      analysis: state.analysis,
      sheetName: result.sheetName || null
    };
  }

  /* =====================================================
     8. MAPPINGS
     ===================================================== */

  function buildMappings() {
    const result = {};

    Object.keys(state.mappings).forEach(function (source) {
      const target = state.mappings[source];

      if (target) {
        result[source] = target;
      }
    });

    return result;
  }

  function buildMappedRecord(row) {
    const mapped = {};

    Object.keys(state.mappings).forEach(function (source) {
      const target = state.mappings[source];

      if (target) {
        mapped[target] = row[source];
      }
    });

    return mapped;
  }

  /* =====================================================
     9. AFFICHAGE DU MODULE
     ===================================================== */

  function getStyles() {
    return `
      <style id="umeal-import-styles">
        .ui-import {
          color: var(--text-primary, #243124);
          width: 100%;
        }

        .ui-import * {
          box-sizing: border-box;
        }

        .ui-import-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
          margin-bottom: 20px;
        }

        .ui-import-header h2 {
          margin: 0 0 6px;
          font-size: 22px;
        }

        .ui-import-muted {
          color: var(--text-secondary, #777);
          font-size: 13px;
        }

        .ui-import-card {
          background: var(--card-bg, #fff);
          border: 1px solid var(--border-color, #e4e8e4);
          border-radius: 12px;
          padding: 18px;
          margin-bottom: 16px;
        }

        .ui-import-card h3 {
          font-size: 16px;
          margin: 0 0 14px;
        }

        .ui-import-upload {
          border: 2px dashed #9aaf98;
          border-radius: 12px;
          padding: 28px 16px;
          text-align: center;
          background: rgba(53,107,53,.035);
        }

        .ui-import-upload input {
          display: block;
          max-width: 100%;
          margin: 14px auto 0;
        }

        .ui-import-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
        }

        .ui-import-stat {
          padding: 14px;
          border-radius: 10px;
          background: rgba(53,107,53,.07);
        }

        .ui-import-stat strong {
          display: block;
          font-size: 23px;
          color: #356B35;
        }

        .ui-import-stat span {
          font-size: 12px;
          color: #657065;
        }

        .ui-import-table-wrap {
          overflow-x: auto;
          width: 100%;
        }

        .ui-import table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12px;
          min-width: 550px;
        }

        .ui-import th,
        .ui-import td {
          text-align: left;
          padding: 9px;
          border-bottom: 1px solid var(--border-color, #e5e5e5);
          white-space: nowrap;
        }

        .ui-import th {
          background: rgba(53,107,53,.07);
          font-weight: 700;
        }

        .ui-import select {
          width: 100%;
          min-width: 125px;
          padding: 8px;
          border: 1px solid #ccd5cc;
          border-radius: 7px;
          background: var(--card-bg, #fff);
          color: var(--text-primary, #243124);
        }

        .ui-import-btn {
          border: 0;
          padding: 10px 16px;
          border-radius: 8px;
          cursor: pointer;
          font-weight: 600;
          font-size: 13px;
          margin: 3px;
        }

        .ui-import-primary {
          background: #356B35;
          color: #fff;
        }

        .ui-import-secondary {
          background: #79502F;
          color: #fff;
        }

        .ui-import-light {
          background: #edf2ed;
          color: #356B35;
        }

        .ui-import-danger {
          background: #713C45;
          color: #fff;
        }

        .ui-import-alert {
          padding: 12px;
          border-radius: 8px;
          background: #fff6e6;
          color: #78531e;
          font-size: 13px;
          margin: 12px 0;
        }

        .ui-import-success {
          padding: 12px;
          border-radius: 8px;
          background: #edf7ed;
          color: #356B35;
          font-size: 13px;
          margin: 12px 0;
        }

        .ui-import-actions {
          display: flex;
          flex-wrap: wrap;
          justify-content: flex-end;
          gap: 6px;
          margin-top: 16px;
        }

        .ui-import-hidden {
          display: none !important;
        }

        @media(max-width: 760px) {
          .ui-import-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .ui-import-card {
            padding: 13px;
          }

          .ui-import-header h2 {
            font-size: 19px;
          }
        }
      </style>
    `;
  }

  function buildMappingOptions(selected) {
    let html = '<option value="">Ne pas importer</option>';

    Object.keys(FIELD_LABELS).forEach(function (field) {
      html += `
        <option value="${escapeHTML(field)}"
          ${selected === field ? 'selected' : ''}>
          ${escapeHTML(FIELD_LABELS[field])}
        </option>
      `;
    });

    return html;
  }

  function buildPreviewTable() {
    const rows = state.rows.slice(0, PREVIEW_LIMIT);

    let html = `
      <div class="ui-import-table-wrap">
        <table>
          <thead>
            <tr>
              <th>N°</th>
              ${state.headers.map(function (header) {
                return '<th>' + escapeHTML(header) + '</th>';
              }).join('')}
            </tr>
          </thead>
          <tbody>
    `;

    rows.forEach(function (row, index) {
      html += '<tr>';
      html += '<td>' + (index + 1) + '</td>';

      state.headers.forEach(function (header) {
        html += '<td>' +
          escapeHTML(row[header]) +
          '</td>';
      });

      html += '</tr>';
    });

    html += '</tbody></table></div>';

    if (state.rows.length > PREVIEW_LIMIT) {
      html += `
        <p class="ui-import-muted">
          Aperçu limité aux ${PREVIEW_LIMIT} premières lignes.
          Le fichier contient ${state.rows.length} lignes.
        </p>
      `;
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
        analysis.emptyRows.length ||
        analysis.potentialDuplicates.length
          ? `
            <div class="ui-import-alert">
              Des anomalies potentielles ont été détectées.
              Elles ne seront pas supprimées automatiquement.
            </div>
          `
          : `
            <div class="ui-import-success">
              Aucune ligne entièrement vide ni doublon potentiel détecté.
            </div>
          `
      }
    `;
  }

  function buildAdministrationHTML() {
    const orgName = getOrganizationName();

    return `
      ${getStyles()}

      <div class="ui-import">

        <div class="ui-import-header">
          <div>
            <h2>Importation universelle des données</h2>
            <div class="ui-import-muted">
              Intégration et préparation des données MEAL
            </div>
          </div>

          <span class="ui-import-muted">
            Version ${VERSION}
          </span>
        </div>

        <div class="ui-import-card">
          <h3>1. Sélectionner un fichier</h3>

          <div class="ui-import-upload">
            <strong>Importer vos données</strong>

            <p class="ui-import-muted">
              Formats acceptés : CSV, TXT, JSON, XLS et XLSX.
              Taille maximale : 50 Mo.
            </p>

            <input
              type="file"
              id="umeal-import-file"
              accept=".csv,.txt,.json,.xls,.xlsx"
            />
          </div>

          <div id="umeal-import-file-info"
            class="ui-import-muted"
            style="margin-top:12px">
            Aucun fichier sélectionné.
          </div>
        </div>

        <div id="umeal-import-analysis"
          class="ui-import-card ui-import-hidden">
        </div>

        <div id="umeal-import-mapping"
          class="ui-import-card ui-import-hidden">
        </div>

        <div id="umeal-import-preview"
          class="ui-import-card ui-import-hidden">
        </div>

        <div id="umeal-import-result"></div>

        <div class="ui-import-card">
          <h3>Organisation active</h3>
          <p>${escapeHTML(orgName)}</p>
          <p class="ui-import-muted">
            Les données importées seront associées à l'organisation
            active. Elles resteront en attente de vérification humaine.
          </p>
        </div>

      </div>
    `;
  }

  /* =====================================================
     10. AFFICHAGE APRES ANALYSE
     ===================================================== */

  function refreshAnalysis(container) {
    const analysisElement = container.querySelector(
      '#umeal-import-analysis'
    );

    const mappingElement = container.querySelector(
      '#umeal-import-mapping'
    );

    const previewElement = container.querySelector(
      '#umeal-import-preview'
    );

    if (!state.analysis) {
      analysisElement.classList.add('ui-import-hidden');
      mappingElement.classList.add('ui-import-hidden');
      previewElement.classList.add('ui-import-hidden');
      return;
    }

    analysisElement.classList.remove('ui-import-hidden');
    analysisElement.innerHTML = `
      <h3>2. Résultat de l'analyse automatique</h3>
      ${buildAnalysisHTML()}
    `;

    mappingElement.classList.remove('ui-import-hidden');
    mappingElement.innerHTML = `
      <h3>3. Correspondance des champs</h3>

      <p class="ui-import-muted">
        Vérifiez les correspondances proposées.
        Vous pouvez les modifier avant l'importation.
      </p>

      ${buildMappingTable()}

      <div class="ui-import-actions">
        <button class="ui-import-btn ui-import-light"
          data-action="reset">
          Réinitialiser
        </button>

        <button class="ui-import-btn ui-import-primary"
          data-action="import">
          Confirmer et importer les données
        </button>
      </div>
    `;

    previewElement.classList.remove('ui-import-hidden');
    previewElement.innerHTML = `
      <h3>4. Prévisualisation des données brutes</h3>
      ${buildPreviewTable()}
    `;
  }

  /* =====================================================
     11. ENREGISTREMENT DES DONNEES
     ===================================================== */

  async function saveRecord(record) {
    if (typeof UM.save !== 'function') {
      throw new Error(
        'La fonction UM.save est absente du moteur central.'
      );
    }

    return await UM.save(STORE, record);
  }

  function buildBatchRecord() {
    const user = getCurrentUser();
    const organizationId = getOrganizationId();

    return {
      id: uid(),
      recordType: 'import_batch',
      module: MODULE,
      organization_id: organizationId,
      orgId: organizationId,
      organizationName: getOrganizationName(),
      projectId: null,
      fileName: state.fileName,
      fileType: state.fileType,
      totalRows: state.rows.length,
      totalColumns: state.headers.length,
      headers: state.headers,
      mappings: buildMappings(),
      analysis: state.analysis,
      status: 'saving',
      validationStatus: 'pending_review',
      importedBy: user && user.id ? user.id : null,
      importedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      version: VERSION
    };
  }

  function buildImportedRecord(row, index, batch) {
    const organizationId = getOrganizationId();

    return {
      id: uid(),
      recordType: 'imported_record',
      module: MODULE,
      organization_id: organizationId,
      orgId: organizationId,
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
      createdAt: new Date().toISOString()
    };
  }

  async function importData(container) {
    if (state.importing) {
      return;
    }

    if (!state.rows.length || !state.analysis) {
      throw new Error('Aucune donnée prête à être importée.');
    }

    if (!getOrganizationId()) {
      throw new Error(
        'Aucune organisation active. Sélectionnez une organisation avant l’importation.'
      );
    }

    const mappings = buildMappings();

    if (!Object.keys(mappings).length) {
      throw new Error(
        'Aucune correspondance de champ sélectionnée.'
      );
    }

    state.importing = true;

    const resultElement = container.querySelector(
      '#umeal-import-result'
    );

    resultElement.innerHTML = `
      <div class="ui-import-card">
        <h3>Importation en cours...</h3>
        <p class="ui-import-muted">
          Enregistrement des données dans le stockage local.
        </p>
      </div>
    `;

    let batch = null;
    let savedRows = 0;

    try {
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

        if (index % 25 === 0 || index === state.rows.length - 1) {
          resultElement.innerHTML = `
            <div class="ui-import-card">
              <h3>Importation en cours...</h3>
              <p>
                ${savedRows} / ${state.rows.length} lignes enregistrées.
              </p>
            </div>
          `;
        }
      }

      batch.status = 'complete';
      batch.importedRows = savedRows;
      batch.completedAt = new Date().toISOString();

      await saveRecord(batch);

      state.lastBatch = batch;

      resultElement.innerHTML = `
        <div class="ui-import-card">
          <h3>Importation terminée</h3>

          <div class="ui-import-success">
            ${savedRows} lignes ont été enregistrées avec succès.
          </div>

          <p>
            <strong>Fichier :</strong>
            ${escapeHTML(state.fileName)}
          </p>

          <p>
            <strong>Identifiant du lot :</strong>
            ${escapeHTML(batch.id)}
          </p>

          <p>
            <strong>Statut :</strong>
            En attente de vérification humaine.
          </p>

          <p class="ui-import-muted">
            Les données brutes sont conservées.
            Aucune donnée n'a été automatiquement supprimée
            ou validée.
          </p>
        </div>
      `;

      notify(
        'Importation terminée : ' + savedRows + ' lignes enregistrées.',
        'success'
      );

    } catch (error) {
      console.error('Erreur importation U-MEAL PRO :', error);

      if (batch) {
        try {
          batch.status = savedRows > 0
            ? 'partial_error'
            : 'error';

          batch.importedRows = savedRows;
          batch.errorMessage = error.message;
          batch.completedAt = new Date().toISOString();

          await saveRecord(batch);
        } catch (updateError) {
          console.error(
            'Impossible de mettre à jour le lot :',
            updateError
          );
        }
      }

      resultElement.innerHTML = `
        <div class="ui-import-card">
          <h3>Importation interrompue</h3>

          <div class="ui-import-alert">
            ${savedRows} lignes enregistrées avant l'interruption.
            Les données déjà enregistrées ne sont pas supprimées.
          </div>

          <p>
            <strong>Erreur :</strong>
            ${escapeHTML(error.message)}
          </p>

          <p class="ui-import-muted">
            Vérifiez le problème avant de relancer l'importation.
          </p>
        </div>
      `;

      notify('Erreur pendant l’importation : ' + error.message, 'error');

    } finally {
      state.importing = false;
    }
  }

  /* =====================================================
     12. REINITIALISATION
     ===================================================== */

  function resetModule(container) {
    state.file = null;
    state.fileName = '';
    state.fileType = '';
    state.headers = [];
    state.rows = [];
    state.mappings = {};
    state.analysis = null;
    state.importing = false;

    const fileInput = container.querySelector(
      '#umeal-import-file'
    );

    if (fileInput) {
      fileInput.value = '';
    }

    const info = container.querySelector(
      '#umeal-import-file-info'
    );

    if (info) {
      info.textContent = 'Aucun fichier sélectionné.';
    }

    const result = container.querySelector(
      '#umeal-import-result'
    );

    if (result) {
      result.innerHTML = '';
    }

    refreshAnalysis(container);
  }

  /* =====================================================
     13. EVENEMENTS DU MODULE
     ===================================================== */

  function attachEvents(container) {
    if (container.dataset.umealImportEvents === 'true') {
      return;
    }

    container.dataset.umealImportEvents = 'true';

    container.addEventListener('change', async function (event) {
      const target = event.target;

      if (target.id === 'umeal-import-file') {
        const file = target.files && target.files[0];

        if (!file) {
          return;
        }

        const info = container.querySelector(
          '#umeal-import-file-info'
        );

        const result = container.querySelector(
          '#umeal-import-result'
        );

        result.innerHTML = '';

        try {
          info.textContent = 'Analyse du fichier en cours...';

          await readFile(file);

          info.textContent =
            state.fileName +
            ' — ' +
            state.fileType +
            ' — ' +
            (file.size / 1024 / 1024).toFixed(2) +
            ' Mo';

          refreshAnalysis(container);

          notify('Fichier analysé avec succès.', 'success');

        } catch (error) {
          console.error(error);

          info.textContent = 'Échec de l’analyse du fichier.';

          notify(error.message, 'error');
        }
      }

      if (target.matches('[data-mapping]')) {
        const source = target.dataset.mapping;

        state.mappings[source] = target.value;
      }
    });

    container.addEventListener('click', async function (event) {
      const button = event.target.closest('[data-action]');

      if (!button) {
        return;
      }

      const action = button.dataset.action;

      if (action === 'reset') {
        resetModule(container);
        return;
      }

      if (action === 'import') {
        button.disabled = true;
        button.textContent = 'Importation...';

        try {
          await importData(container);
        } finally {
          button.disabled = false;
          button.textContent =
            'Confirmer et importer les données';
        }
      }
    });
  }

  /* =====================================================
     14. POINT D'ENTREE DE LA PAGE
     ===================================================== */

  function renderImportationPage(container) {
    if (!container) {
      console.error(
        'U-MEAL PRO : conteneur de la page importation absent.'
      );
      return;
    }

    container.innerHTML = buildAdministrationHTML();

    attachEvents(container);
  }

  /* =====================================================
     15. ENREGISTREMENT DANS UM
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
      state.file = null;
      state.fileName = '';
      state.fileType = '';
      state.headers = [];
      state.rows = [];
      state.mappings = {};
      state.analysis = null;
      state.importing = false;
    },
    getState: function () {
      return {
        fileName: state.fileName,
        fileType: state.fileType,
        headers: state.headers.slice(),
        totalRows: state.rows.length,
        mappings: Object.assign({}, state.mappings),
        analysis: state.analysis,
        importing: state.importing,
        lastBatch: state.lastBatch
      };
    },
    dictionary: FIELD_DICTIONARY
  };

  console.log(
    'U-MEAL PRO : module Importation universelle v' +
    VERSION +
    ' chargé.'
  );

})();
