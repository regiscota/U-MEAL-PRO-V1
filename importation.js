
/* ============================================================
   U-MEAL PRO
   MOTEUR UNIVERSEL D'IMPORTATION
   Version 1.2.0

   FORMATS : CSV + TXT + JSON + XLS + XLSX
   PROFILAGE + ANOMALIES + DOUBLONS
   CORRESPONDANCE INTELLIGENTE DES CHAMPS
   NIVEAUX DE CONFIANCE
   CONFIRMATION HUMAINE OBLIGATOIRE
   CONSERVATION DES DONNEES ORIGINALES
   TRAÇABILITE DES IMPORTATIONS
   DETECTION DES IMPORTATIONS INCOMPLETES

   Compatible core.js 7.0
   Compatible ui.js 3.0
   Compatible pages.js 5.0
   ============================================================ */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM || !UM.pages) {
    throw new Error(
      'U-MEAL PRO : core.js et pages.js doivent être chargés avant importation.js.'
    );
  }

  const MODULE_VERSION = '1.2.0';
  const MAX_FILE_SIZE = 50 * 1024 * 1024;
  const PREVIEW_LIMIT = 15;

  const state = {
    file: null,
    rows: [],
    headers: [],
    source: '',
    projectId: '',
    fileName: '',
    format: '',
    analysis: null,
    mappings: [],
    importing: false,
    xlsxLoading: null
  };

  /*
   * DICTIONNAIRE UNIVERSEL DES CHAMPS
   */

  const FIELD_DICTIONARY = [
    {
      key: 'identifier',
      label: 'Identifiant unique',
      aliases: [
        'id', 'uuid', 'uid', 'submission id',
        'instance id', 'identifiant',
        'identifiant unique', 'code unique'
      ]
    },
    {
      key: 'date',
      label: 'Date',
      aliases: [
        'date', 'date visite', 'date collecte',
        'date enregistrement', 'date soumission',
        'submission date'
      ]
    },
    {
      key: 'name',
      label: 'Nom / Désignation',
      aliases: [
        'nom', 'name', 'full name', 'nom complet',
        'nom beneficiaire', 'nom participant',
        'designation', 'désignation'
      ]
    },
    {
      key: 'code',
      label: 'Code',
      aliases: [
        'code', 'code groupement',
        'code beneficiaire', 'code bénéficiaire'
      ]
    },
    {
      key: 'organization',
      label: 'Organisation',
      aliases: [
        'organisation', 'organization', 'ong',
        'organisation partenaire',
        'partner organization'
      ]
    },
    {
      key: 'project',
      label: 'Projet',
      aliases: [
        'projet', 'project', 'project name',
        'nom projet'
      ]
    },
    {
      key: 'group',
      label: 'Groupe / Groupement',
      aliases: [
        'group', 'groupement', 'nom groupement',
        'groupe', 'association',
        'cooperative', 'coopérative'
      ]
    },
    {
      key: 'location',
      label: 'Localité',
      aliases: [
        'localite', 'localité', 'locality',
        'village', 'localisation', 'location',
        'lieu', 'site'
      ]
    },
    {
      key: 'region',
      label: 'Région',
      aliases: [
        'region', 'région', 'prefecture',
        'préfecture', 'province'
      ]
    },
    {
      key: 'sub_region',
      label: 'Sous-région / Sous-préfecture',
      aliases: [
        'sous region', 'sous-région',
        'sous prefecture', 'sous-préfecture',
        'sub prefecture', 'district'
      ]
    },
    {
      key: 'country',
      label: 'Pays',
      aliases: [
        'pays', 'country', 'nation'
      ]
    },
    {
      key: 'latitude',
      label: 'Latitude',
      aliases: [
        'latitude', 'lat', 'gps latitude',
        'coordonnees latitude'
      ]
    },
    {
      key: 'longitude',
      label: 'Longitude',
      aliases: [
        'longitude', 'long', 'lng',
        'gps longitude', 'coordonnees longitude'
      ]
    },
    {
      key: 'geopoint',
      label: 'Coordonnées GPS / Geopoint',
      aliases: [
        'geopoint', 'gps', 'point gps',
        'coordonnees gps', 'geolocation',
        'geolocalisation'
      ]
    },
    {
      key: 'quantity',
      label: 'Quantité / Nombre',
      aliases: [
        'quantity', 'quantite', 'quantité',
        'nombre', 'total', 'effectif',
        'count', 'number'
      ]
    },
    {
      key: 'unit',
      label: 'Unité de mesure',
      aliases: [
        'unit', 'unite', 'unité',
        'unite mesure'
      ]
    },
    {
      key: 'status',
      label: 'Statut',
      aliases: [
        'status', 'statut', 'etat',
        'état', 'situation'
      ]
    },
    {
      key: 'gender',
      label: 'Sexe / Genre',
      aliases: [
        'gender', 'sexe', 'genre',
        'sex', 'civilite'
      ]
    },
    {
      key: 'age',
      label: 'Âge',
      aliases: [
        'age', 'âge', 'years old',
        'age beneficiaire'
      ]
    },
    {
      key: 'phone',
      label: 'Téléphone',
      aliases: [
        'phone', 'telephone', 'téléphone',
        'mobile', 'contact', 'numero telephone'
      ]
    },
    {
      key: 'email',
      label: 'Adresse électronique',
      aliases: [
        'email', 'e-mail', 'mail',
        'adresse email', 'adresse électronique'
      ]
    },
    {
      key: 'activity',
      label: 'Activité',
      aliases: [
        'activity', 'activite', 'activité',
        'type activite'
      ]
    },
    {
      key: 'indicator',
      label: 'Indicateur',
      aliases: [
        'indicator', 'indicateur',
        'indicateur meal'
      ]
    },
    {
      key: 'value',
      label: 'Valeur',
      aliases: [
        'value', 'valeur', 'resultat',
        'résultat', 'score'
      ]
    },
    {
      key: 'beneficiary',
      label: 'Bénéficiaire',
      aliases: [
        'beneficiary', 'beneficiaire',
        'bénéficiaire', 'participant'
      ]
    },
    {
      key: 'responsible',
      label: 'Responsable',
      aliases: [
        'responsable', 'manager',
        'supervisor', 'superviseur',
        'chef groupe'
      ]
    },
    {
      key: 'notes',
      label: 'Observations / Commentaires',
      aliases: [
        'notes', 'note', 'observation',
        'observations', 'commentaire',
        'commentaires', 'remarks'
      ]
    },
    {
      key: 'source',
      label: 'Source des données',
      aliases: [
        'source', 'data source',
        'origine', 'origine donnees'
      ]
    },
    {
      key: 'other',
      label: 'Autre champ générique',
      aliases: []
    }
  ];

  /*
   * OUTILS GENERAUX
   */

  function createId() {
    if (
      window.crypto &&
      typeof window.crypto.randomUUID === 'function'
    ) {
      return window.crypto.randomUUID();
    }

    return 'imp_' + Date.now() + '_' +
      Math.random().toString(36).slice(2, 11);
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function notify(message, type) {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type || 'info');
    } else {
      alert(message);
    }
  }

  function normalizeText(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[_-]+/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isEmpty(value) {
    return value === null ||
      value === undefined ||
      String(value).trim() === '';
  }

  function getOrganization() {
    return typeof UM.organization === 'function'
      ? UM.organization()
      : null;
  }

  function getOrganizationId() {
    const org = getOrganization();

    if (!org) return '';

    return org.id ||
      org.orgId ||
      org.organization_id ||
      '';
  }

  /*
   * LECTURE CSV ET TXT
   */

  function parseCSV(text, delimiter) {
    const rows = [];
    let row = [];
    let value = '';
    let quoted = false;

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const next = text[i + 1];

      if (char === '"' && quoted && next === '"') {
        value += '"';
        i++;
      } else if (char === '"') {
        quoted = !quoted;
      } else if (char === delimiter && !quoted) {
        row.push(value);
        value = '';
      } else if (
        (char === '\n' || char === '\r') &&
        !quoted
      ) {
        if (char === '\r' && next === '\n') i++;

        row.push(value);

        if (row.some(cell => !isEmpty(cell))) {
          rows.push(row);
        }

        row = [];
        value = '';
      } else {
        value += char;
      }
    }

    if (quoted) {
      throw new Error(
        'Le fichier CSV contient un guillemet non fermé.'
      );
    }

    row.push(value);

    if (row.some(cell => !isEmpty(cell))) {
      rows.push(row);
    }

    return rows;
  }

  function detectDelimiter(text) {
    const firstLine = text.split(/\r?\n/)[0] || '';
    const delimiters = [';', ',', '\t', '|'];

    let selected = ',';
    let maxCount = -1;

    delimiters.forEach(delimiter => {
      let count = 0;
      let quoted = false;

      for (let i = 0; i < firstLine.length; i++) {
        if (firstLine[i] === '"') {
          quoted = !quoted;
        } else if (
          firstLine[i] === delimiter &&
          !quoted
        ) {
          count++;
        }
      }

      if (count > maxCount) {
        maxCount = count;
        selected = delimiter;
      }
    });

    return selected;
  }

  function convertMatrixToObjects(matrix) {
    if (!Array.isArray(matrix) || matrix.length < 2) {
      throw new Error(
        'Le fichier ne contient pas suffisamment de lignes.'
      );
    }

    const originalHeaders = matrix[0].map(
      (value, index) => {
        const name = String(
          value == null ? '' : value
        ).trim();

        return name || 'colonne_' + (index + 1);
      }
    );

    const headers = [];
    const seen = new Map();

    originalHeaders.forEach(header => {
      const count = (seen.get(header) || 0) + 1;
      seen.set(header, count);

      headers.push(
        count === 1
          ? header
          : header + '__' + count
      );
    });

    const rows = [];

    for (let i = 1; i < matrix.length; i++) {
      const line = matrix[i];

      if (!Array.isArray(line)) continue;

      const object = {};

      headers.forEach((header, index) => {
        object[header] =
          line[index] === undefined ||
          line[index] === null
            ? ''
            : line[index];
      });

      if (
        Object.values(object).some(
          value => !isEmpty(value)
        )
      ) {
        rows.push(object);
      }
    }

    return { headers, rows };
  }

  /*
   * LECTURE JSON
   */

  function convertJSON(data) {
    let rows;

    if (Array.isArray(data)) {
      rows = data;
    } else if (data && Array.isArray(data.results)) {
      rows = data.results;
    } else if (data && Array.isArray(data.submissions)) {
      rows = data.submissions;
    } else if (data && Array.isArray(data.data)) {
      rows = data.data;
    } else {
      throw new Error(
        'Structure JSON non reconnue. Un tableau de soumissions est attendu.'
      );
    }

    if (
      !rows.length ||
      typeof rows[0] !== 'object' ||
      rows[0] === null ||
      Array.isArray(rows[0])
    ) {
      throw new Error(
        'Aucune ligne exploitable dans le fichier JSON.'
      );
    }

    const headers = Array.from(
      new Set(
        rows.flatMap(row => Object.keys(row))
      )
    );

    return {
      headers,
      rows: rows.map(row => {
        const result = {};

        headers.forEach(header => {
          const value = row[header];

          result[header] =
            value !== null &&
            typeof value === 'object'
              ? JSON.stringify(value)
              : value == null
                ? ''
                : value;
        });

        return result;
      })
    };
  }

  /*
   * CHARGEMENT DE LA BIBLIOTHEQUE EXCEL
   */

  async function loadXLSXLibrary() {
    if (window.XLSX) return window.XLSX;

    if (state.xlsxLoading) {
      return state.xlsxLoading;
    }

    state.xlsxLoading = new Promise(
      (resolve, reject) => {
        const script = document.createElement('script');

        script.src =
          'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';

        script.onload = () => {
          if (window.XLSX) {
            resolve(window.XLSX);
          } else {
            reject(
              new Error(
                'Bibliothèque Excel indisponible.'
              )
            );
          }
        };

        script.onerror = () => {
          reject(
            new Error(
              'Impossible de charger le lecteur Excel. Vérifiez votre connexion.'
            )
          );
        };

        document.head.appendChild(script);
      }
    );

    try {
      return await state.xlsxLoading;
    } finally {
      state.xlsxLoading = null;
    }
  }

  /*
   * LECTURE UNIVERSELLE DES FICHIERS
   */

  async function readFile(file) {
    if (!file) {
      throw new Error(
        'Veuillez sélectionner un fichier.'
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      throw new Error(
        'Le fichier dépasse la limite de 50 Mo.'
      );
    }

    const extension = file.name
      .split('.')
      .pop()
      .toLowerCase();

    if (
      extension === 'csv' ||
      extension === 'txt'
    ) {
      let text = await file.text();

      if (text.charCodeAt(0) === 0xFEFF) {
        text = text.slice(1);
      }

      const delimiter = detectDelimiter(text);
      const matrix = parseCSV(text, delimiter);

      return {
        ...convertMatrixToObjects(matrix),
        format: extension.toUpperCase(),
        delimiter
      };
    }

    if (extension === 'json') {
      const text = await file.text();
      const data = JSON.parse(text);

      return {
        ...convertJSON(data),
        format: 'JSON'
      };
    }

    if (
      extension === 'xlsx' ||
      extension === 'xls'
    ) {
      const XLSX = await loadXLSXLibrary();
      const buffer = await file.arrayBuffer();

      const workbook = XLSX.read(buffer, {
        type: 'array',
        cellDates: true
      });

      const sheetName = workbook.SheetNames[0];

      if (!sheetName) {
        throw new Error(
          'Aucune feuille Excel détectée.'
        );
      }

      const matrix = XLSX.utils.sheet_to_json(
        workbook.Sheets[sheetName],
        {
          header: 1,
          defval: '',
          raw: false
        }
      );

      return {
        ...convertMatrixToObjects(matrix),
        format: extension.toUpperCase(),
        sheetName
      };
    }

    throw new Error(
      'Format non pris en charge. Utilisez CSV, TXT, JSON, XLS ou XLSX.'
    );
  }

  /*
   * PROFILAGE DES DONNEES
   */

  function detectValueType(values) {
    const valid = values.filter(
      value => !isEmpty(value)
    );

    if (!valid.length) return 'vide';

    const isBoolean = valid.every(value =>
      /^(oui|non|yes|no|true|false)$/i.test(
        String(value).trim()
      )
    );

    if (isBoolean) return 'oui_non';

    const isNumber = valid.every(value => {
      const normalized = String(value)
        .trim()
        .replace(/\s/g, '')
        .replace(',', '.');

      return normalized !== '' &&
        Number.isFinite(Number(normalized));
    });

    if (isNumber) return 'numérique';

    const isDate = valid.every(value => {
      const text = String(value).trim();

      return /^\d{4}-\d{2}-\d{2}$/.test(text) ||
        /^\d{2}[/-]\d{2}[/-]\d{4}$/.test(text);
    });

    if (isDate) return 'date';

    return 'texte';
  }

  function analyzeData(rows, headers) {
    const totalRows = rows.length;
    const columns = [];
    const anomalies = [];
    const duplicateKeys = new Map();

    headers.forEach(header => {
      const values = rows.map(row => row[header]);

      const emptyCount = values.filter(
        isEmpty
      ).length;

      const distinct = new Set(
        values
          .filter(value => !isEmpty(value))
          .map(normalizeText)
      );

      columns.push({
        name: header,
        type: detectValueType(values),
        empty: emptyCount,
        filled: totalRows - emptyCount,
        distinct: distinct.size,
        completeness: totalRows
          ? Math.round(
              ((totalRows - emptyCount) / totalRows) * 100
            )
          : 0
      });

      if (emptyCount > 0) {
        anomalies.push({
          type: 'missing',
          field: header,
          count: emptyCount,
          message:
            emptyCount + ' valeur(s) manquante(s).'
        });
      }

      if (distinct.size <= 1 && totalRows > 1) {
        anomalies.push({
          type: 'constant',
          field: header,
          count: totalRows,
          message:
            'Colonne constante ou presque constante.'
        });
      }
    });

    const rowKeys = rows.map(row =>
      JSON.stringify(
        headers.map(header =>
          normalizeText(row[header])
        )
      )
    );

    rowKeys.forEach(key => {
      duplicateKeys.set(
        key,
        (duplicateKeys.get(key) || 0) + 1
      );
    });

    const duplicateRows = rowKeys.filter(
      key => duplicateKeys.get(key) > 1
    ).length;

    if (duplicateRows > 0) {
      anomalies.push({
        type: 'duplicate',
        field: '',
        count: duplicateRows,
        message:
          duplicateRows +
          ' ligne(s) impliquée(s) dans des doublons potentiels.'
      });
    }

    const emptyRows = rows.filter(row =>
      headers.every(
        header => isEmpty(row[header])
      )
    ).length;

    return {
      totalRows,
      totalColumns: headers.length,
      columns,
      anomalies,
      duplicateRows,
      emptyRows,
      completeness: totalRows && headers.length
        ? Math.round(
            columns.reduce(
              (sum, column) =>
                sum + column.completeness,
              0
            ) / columns.length
          )
        : 0
    };
  }

  /*
   * CORRESPONDANCE INTELLIGENTE DES CHAMPS
   */

  function calculateSimilarity(a, b) {
    const left = normalizeText(a);
    const right = normalizeText(b);

    if (!left || !right) return 0;

    if (left === right) return 1;

    if (
      left.includes(right) ||
      right.includes(left)
    ) {
      return 0.85;
    }

    const leftWords = left.split(' ');
    const rightWords = right.split(' ');

    const intersection = leftWords.filter(
      word => rightWords.includes(word)
    );

    const union = new Set([
      ...leftWords,
      ...rightWords
    ]);

    return union.size
      ? intersection.length / union.size
      : 0;
  }

  function suggestFieldMapping(header) {
    const normalized = normalizeText(header);

    let best = null;
    let bestScore = 0;

    FIELD_DICTIONARY.forEach(field => {
      const candidates = [
        field.label,
        field.key,
        ...field.aliases
      ];

      candidates.forEach(alias => {
        const score = calculateSimilarity(
          normalized,
          alias
        );

        if (score > bestScore) {
          bestScore = score;
          best = field;
        }
      });
    });

    if (!best || bestScore < 0.45) {
      return {
        targetField: '',
        targetLabel: '',
        confidence: 0,
        confidenceLabel: 'Aucune proposition',
        status: 'unmapped'
      };
    }

    let confidenceLabel = 'Faible';

    if (bestScore >= 0.99) {
      confidenceLabel = 'Très élevée';
    } else if (bestScore >= 0.80) {
      confidenceLabel = 'Élevée';
    } else if (bestScore >= 0.60) {
      confidenceLabel = 'Moyenne';
    }

    return {
      targetField: best.key,
      targetLabel: best.label,
      confidence: Math.round(bestScore * 100),
      confidenceLabel,
      status: 'proposed'
    };
  }

  function buildMappings(headers) {
    return headers.map(header => {
      const suggestion = suggestFieldMapping(header);

      return {
        sourceField: header,
        targetField: suggestion.targetField,
        targetLabel: suggestion.targetLabel,
        confidence: suggestion.confidence,
        confidenceLabel: suggestion.confidenceLabel,
        status: suggestion.status,
        customField: false
      };
    });
  }

  function getFieldOptions(selected) {
    return `
      <option value="">-- Ne pas associer --</option>
      ${FIELD_DICTIONARY.map(field => `
        <option
          value="${escapeHTML(field.key)}"
          ${selected === field.key ? 'selected' : ''}
        >
          ${escapeHTML(field.label)}
        </option>
      `).join('')}
      <option
        value="__custom__"
        ${selected === '__custom__' ? 'selected' : ''}
      >
        Champ personnalisé
      </option>
    `;
  }

  function updateMapping(index, value) {
    const mapping = state.mappings[index];

    if (!mapping) return;

    if (value === '__custom__') {
      const custom = prompt(
        'Saisissez le nom du champ personnalisé :'
      );

      if (!custom || !custom.trim()) {
        renderMappings();
        return;
      }

      mapping.targetField =
        'custom:' + normalizeText(custom);

      mapping.targetLabel = custom.trim();
      mapping.customField = true;
      mapping.status = 'edited_pending_confirmation';
    } else if (value) {
      const field = FIELD_DICTIONARY.find(
        item => item.key === value
      );

      mapping.targetField = value;
      mapping.targetLabel = field
        ? field.label
        : value;

      mapping.customField = false;
      mapping.status = 'edited_pending_confirmation';
    } else {
      mapping.targetField = '';
      mapping.targetLabel = '';
      mapping.customField = false;
      mapping.status = 'unmapped';
    }

    mapping.confidence = 0;
    mapping.confidenceLabel = 'Choix humain';

    renderMappings();
  }

  function renderMappings() {
    const container = document.getElementById(
      'imp-mappings'
    );

    const confirm = document.getElementById(
      'imp-mapping-confirm'
    );

    if (!container || !state.mappings.length) {
      if (container) container.innerHTML = '';
      return;
    }

    const rows = state.mappings.map(
      (mapping, index) => {
        const confidence = mapping.confidence;

        const statusLabel =
          mapping.status === 'proposed'
            ? 'Proposition automatique'
            : mapping.status === 'edited_pending_confirmation'
              ? 'Modifiée, à confirmer'
              : mapping.status === 'unmapped'
                ? 'Non associée'
                : 'Correspondance confirmée';

        return `
          <tr>
            <td>
              <strong>${escapeHTML(mapping.sourceField)}</strong>
            </td>
            <td>
              <select
                class="imp-mapping-select"
                data-index="${index}"
                aria-label="Correspondance pour ${escapeHTML(mapping.sourceField)}"
              >
                ${getFieldOptions(
                  mapping.customField
                    ? '__custom__'
                    : mapping.targetField
                )}
              </select>
              ${
                mapping.customField
                  ? `<div class="imp-muted">Champ : ${escapeHTML(mapping.targetLabel)}</div>`
                  : ''
              }
            </td>
            <td>
              ${confidence ? confidence + '%' : '—'}
              <div class="imp-muted">
                ${escapeHTML(mapping.confidenceLabel)}
              </div>
            </td>
            <td>
              <span>${escapeHTML(statusLabel)}</span>
            </td>
          </tr>
        `;
      }
    ).join('');

    container.innerHTML = `
      <div class="imp-card">
        <div class="imp-title">
          Correspondance intelligente des champs
        </div>

        <p class="imp-muted">
          U-MEAL PRO propose des correspondances entre les colonnes
          importées et un dictionnaire universel de champs.
          Vérifiez chaque proposition. Vous pouvez la modifier
          ou laisser une colonne sans association.
        </p>

        <div class="imp-warning">
          Une proposition automatique n'est pas une validation.
          Les valeurs originales restent inchangées.
        </div>

        <div class="imp-table-wrap" style="margin-top:12px">
          <table>
            <thead>
              <tr>
                <th>Colonne originale</th>
                <th>Champ proposé / choisi</th>
                <th>Confiance automatique</th>
                <th>État</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>

        <p class="imp-muted" style="margin-top:12px">
          Les colonnes non associées sont également conservées.
          Un champ peut être défini ultérieurement.
        </p>
      </div>
    `;

    container.querySelectorAll(
      '.imp-mapping-select'
    ).forEach(select => {
      select.addEventListener('change', () => {
        updateMapping(
          Number(select.dataset.index),
          select.value
        );
      });
    });

    if (confirm) {
      confirm.checked = false;
    }
  }

  /*
   * STYLES DU MODULE
   */

  function renderStyles() {
    if (
      document.getElementById(
        'umeal-import-styles'
      )
    ) {
      return;
    }

    const style = document.createElement('style');
    style.id = 'umeal-import-styles';

    style.textContent = `
      .umeal-import {
        display:flex;
        flex-direction:column;
        gap:18px;
      }

      .umeal-import .imp-card {
        background:var(--card-bg,#fff);
        border:1px solid var(--border-color,#e5e7eb);
        border-radius:12px;
        padding:18px;
      }

      .umeal-import .imp-title {
        color:#356B35;
        font-size:18px;
        font-weight:700;
        margin-bottom:12px;
      }

      .umeal-import .imp-muted {
        color:var(--muted-color,#64748b);
        font-size:13px;
        line-height:1.6;
      }

      .umeal-import .imp-grid {
        display:grid;
        grid-template-columns:repeat(
          auto-fit,
          minmax(180px,1fr)
        );
        gap:12px;
      }

      .umeal-import .imp-stat {
        border:1px solid var(--border-color,#e5e7eb);
        border-radius:10px;
        padding:14px;
      }

      .umeal-import .imp-stat strong {
        display:block;
        font-size:23px;
        color:#356B35;
        margin-top:5px;
      }

      .umeal-import label {
        display:block;
        font-size:13px;
        font-weight:600;
        margin-bottom:7px;
      }

      .umeal-import input,
      .umeal-import select {
        width:100%;
        min-height:42px;
        border:1px solid #cbd5e1;
        border-radius:8px;
        padding:9px;
        background:var(--input-bg,#fff);
        color:var(--text-color,inherit);
      }

      .umeal-import .imp-button {
        border:0;
        border-radius:8px;
        padding:11px 16px;
        cursor:pointer;
        font-weight:600;
        background:#356B35;
        color:#fff;
      }

      .umeal-import .imp-button.secondary {
        background:#79502F;
      }

      .umeal-import .imp-button:disabled {
        opacity:.5;
        cursor:not-allowed;
      }

      .umeal-import .imp-actions {
        display:flex;
        flex-wrap:wrap;
        gap:10px;
        margin-top:14px;
      }

      .umeal-import .imp-table-wrap {
        overflow-x:auto;
        max-width:100%;
      }

      .umeal-import table {
        border-collapse:collapse;
        width:100%;
        font-size:12px;
        min-width:600px;
      }

      .umeal-import th,
      .umeal-import td {
        border-bottom:1px solid #e5e7eb;
        padding:9px;
        text-align:left;
        max-width:240px;
        overflow-wrap:anywhere;
      }

      .umeal-import th {
        background:#f1f5f9;
        color:#334155;
        position:sticky;
        top:0;
      }

      .umeal-import .imp-warning {
        border-left:4px solid #79502F;
        background:#f8f3ed;
        color:#634126;
        padding:12px;
        border-radius:6px;
        font-size:13px;
      }

      .umeal-import .imp-success {
        border-left:4px solid #356B35;
        background:#edf5ed;
        color:#285328;
        padding:12px;
        border-radius:6px;
        font-size:13px;
      }

      .umeal-import .imp-error {
        border-left:4px solid #713C45;
        background:#f8eeee;
        color:#713C45;
        padding:12px;
        border-radius:6px;
        font-size:13px;
      }

      .umeal-import .imp-drop {
        border:2px dashed #9ca3af;
        border-radius:10px;
        padding:24px;
        text-align:center;
      }

      .umeal-import .imp-mapping-select {
        min-width:190px;
      }

      @media(max-width:600px) {
        .umeal-import .imp-card {
          padding:13px;
        }

        .umeal-import .imp-actions {
          flex-direction:column;
        }

        .umeal-import .imp-button {
          width:100%;
        }
      }
    `;

    document.head.appendChild(style);
  }

  /*
   * PROJETS ET ORGANISATION
   */

  function buildProjectOptions(projects) {
    return projects.map(project => {
      const id = project.id || '';
      const name =
        project.name ||
        project.code ||
        'Projet sans nom';

      return `
        <option value="${escapeHTML(id)}">
          ${escapeHTML(name)}
        </option>
      `;
    }).join('');
  }

  async function loadProjects() {
    if (typeof UM.all !== 'function') {
      return [];
    }

    const projects = await UM.all('projects');
    const orgId = getOrganizationId();

    return projects.filter(project => {
      const projectOrg =
        project.orgId ||
        project.organization_id ||
        project.organizationId;

      return !orgId || projectOrg === orgId;
    });
  }

  /*
   * PREVISUALISATION ET PROFILAGE
   */

  function renderPreview() {
    const container = document.getElementById(
      'imp-preview'
    );

    const analysis = state.analysis;

    if (!container || !analysis) return;

    const columns = state.headers;
    const rows = state.rows.slice(
      0,
      PREVIEW_LIMIT
    );

    const head = columns.map(column =>
      `<th>${escapeHTML(column)}</th>`
    ).join('');

    const body = rows.map(row => `
      <tr>
        ${columns.map(column =>
          `<td>${escapeHTML(row[column])}</td>`
        ).join('')}
      </tr>
    `).join('');

    container.innerHTML = `
      <div class="imp-card">
        <div class="imp-title">
          Prévisualisation des données originales
        </div>

        <p class="imp-muted">
          ${rows.length} ligne(s) affichée(s) sur
          ${analysis.totalRows}.
          Les données originales ne sont pas modifiées.
        </p>

        <div class="imp-table-wrap">
          <table>
            <thead><tr>${head}</tr></thead>
            <tbody>${body}</tbody>
          </table>
        </div>
      </div>

      <div class="imp-card">
        <div class="imp-title">
          Profilage des colonnes
        </div>

        <div class="imp-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Colonne</th>
                <th>Type détecté</th>
                <th>Valeurs renseignées</th>
                <th>Valeurs manquantes</th>
                <th>Complétude</th>
              </tr>
            </thead>
            <tbody>
              ${analysis.columns.map(column => `
                <tr>
                  <td>${escapeHTML(column.name)}</td>
                  <td>${escapeHTML(column.type)}</td>
                  <td>${column.filled}</td>
                  <td>${column.empty}</td>
                  <td>${column.completeness}%</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="imp-card">
        <div class="imp-title">
          Anomalies détectées
        </div>

        ${
          analysis.anomalies.length
            ? analysis.anomalies.map(item => `
                <div
                  class="imp-warning"
                  style="margin-bottom:8px"
                >
                  <strong>
                    ${escapeHTML(
                      item.field || 'Ensemble des données'
                    )}
                  </strong>
                  <br>
                  ${escapeHTML(item.message)}
                </div>
              `).join('')
            : `
              <div class="imp-success">
                Aucune anomalie simple détectée.
              </div>
            `
        }

        <p class="imp-muted">
          Les anomalies sont des alertes à examiner.
          Elles ne déclenchent aucune suppression
          ni correction automatique.
        </p>
      </div>
    `;
  }

  function renderAnalysis() {
    const container = document.getElementById(
      'imp-analysis'
    );

    if (!container || !state.analysis) return;

    const analysis = state.analysis;

    container.innerHTML = `
      <div class="imp-card">
        <div class="imp-title">
          Résultat de l'analyse automatique
        </div>

        <div class="imp-grid">
          <div class="imp-stat">
            <span class="imp-muted">
              Lignes détectées
            </span>
            <strong>${analysis.totalRows}</strong>
          </div>

          <div class="imp-stat">
            <span class="imp-muted">
              Colonnes détectées
            </span>
            <strong>${analysis.totalColumns}</strong>
          </div>

          <div class="imp-stat">
            <span class="imp-muted">
              Complétude moyenne
            </span>
            <strong>${analysis.completeness}%</strong>
          </div>

          <div class="imp-stat">
            <span class="imp-muted">
              Doublons potentiels
            </span>
            <strong>${analysis.duplicateRows}</strong>
          </div>
        </div>
      </div>
    `;

    renderPreview();
    renderMappings();
  }

  /*
   * REINITIALISATION
   *
   * preserveFileInput permet de conserver le fichier
   * lorsque l'utilisateur vient de le sélectionner.
   */

  function resetAnalysis(options) {
    const settings = options || {};

    if (state.importing) {
      notify(
        'Une importation est en cours. Veuillez patienter.',
        'warning'
      );
      return false;
    }

    state.rows = [];
    state.headers = [];
    state.analysis = null;
    state.file = null;
    state.fileName = '';
    state.format = '';
    state.source = '';
    state.projectId = '';
    state.mappings = [];

    const preview = document.getElementById(
      'imp-preview'
    );

    const analysis = document.getElementById(
      'imp-analysis'
    );

    const mappings = document.getElementById(
      'imp-mappings'
    );

    const fileInput = document.getElementById(
      'imp-file'
    );

    const confirmInput = document.getElementById(
      'imp-confirm'
    );

    const mappingConfirm = document.getElementById(
      'imp-mapping-confirm'
    );

    const saveButton = document.getElementById(
      'imp-save'
    );

    const result = document.getElementById(
      'imp-result'
    );

    if (preview) preview.innerHTML = '';
    if (analysis) analysis.innerHTML = '';
    if (mappings) mappings.innerHTML = '';

    if (
      fileInput &&
      !settings.preserveFileInput
    ) {
      fileInput.value = '';
    }

    if (confirmInput) confirmInput.checked = false;
    if (mappingConfirm) mappingConfirm.checked = false;
    if (saveButton) saveButton.disabled = true;
    if (result) result.innerHTML = '';

    return true;
  }

  /*
   * ANALYSE DU FICHIER SELECTIONNE
   */

  async function analyzeSelectedFile() {
    const fileInput = document.getElementById(
      'imp-file'
    );

    const sourceInput = document.getElementById(
      'imp-source'
    );

    const projectInput = document.getElementById(
      'imp-project'
    );

    const button = document.getElementById(
      'imp-analyze'
    );

    const file = fileInput &&
      fileInput.files[0];

    if (!file) {
      notify(
        'Sélectionnez d’abord un fichier.',
        'warning'
      );
      return;
    }

    if (!getOrganizationId()) {
      notify(
        'Veuillez sélectionner une organisation active.',
        'warning'
      );
      return;
    }

    button.disabled = true;
    button.textContent = 'Analyse en cours...';

    try {
      resetAnalysis({
        preserveFileInput: true
      });

      state.file = file;
      state.fileName = file.name;
      state.source = sourceInput.value;
      state.projectId = projectInput.value;

      const result = await readFile(file);

      if (!result.rows.length) {
        throw new Error(
          'Le fichier ne contient aucune donnée.'
        );
      }

      if (!result.headers.length) {
        throw new Error(
          'Aucune colonne exploitable détectée.'
        );
      }

      state.headers = result.headers;
      state.rows = result.rows;

      state.analysis = analyzeData(
        result.rows,
        result.headers
      );

      state.format = result.format;

      state.mappings = buildMappings(
        result.headers
      );

      renderAnalysis();

      notify(
        'Analyse terminée : ' +
        state.analysis.totalRows +
        ' ligne(s) détectée(s).',
        'success'
      );
    } catch (error) {
      console.error(
        'U-MEAL PRO Importation:',
        error
      );

      notify(
        error.message ||
        'Erreur pendant l’analyse.',
        'error'
      );

      resetAnalysis({
        preserveFileInput: true
      });
    } finally {
      button.disabled = false;
      button.textContent = 'Analyser le fichier';
    }
  }

  /*
   * PREPARATION DES CORRESPONDANCES
   */

  function prepareMappingsForSave(confirmed) {
    return state.mappings.map(mapping => {
      let status = mapping.status;

      if (confirmed) {
        status = mapping.targetField
          ? 'human_confirmed'
          : 'human_reviewed_unmapped';
      } else if (
        mapping.status === 'edited_pending_confirmation'
      ) {
        status = 'edited_pending_confirmation';
      }

      return {
        sourceField: mapping.sourceField,
        targetField: mapping.targetField,
        targetLabel: mapping.targetLabel,
        confidence: mapping.confidence,
        confidenceLabel: mapping.confidenceLabel,
        status,
        customField: Boolean(mapping.customField),
        humanConfirmed: Boolean(confirmed)
      };
    });
  }

  /*
   * MISE A JOUR SECURISEE DU LOT
   */

  async function updateImportBatch(importId, changes) {
    if (typeof UM.updateRecord === 'function') {
      return UM.updateRecord(
        'records',
        importId,
        changes
      );
    }

    if (typeof UM.get === 'function') {
      const existing = await UM.get(
        'records',
        importId
      );

      if (!existing) {
        throw new Error(
          'Le lot d’importation est introuvable.'
        );
      }

      return UM.save(
        'records',
        Object.assign({}, existing, changes)
      );
    }

    throw new Error(
      'Le moteur de mise à jour des enregistrements est indisponible.'
    );
  }

  /*
   * ENREGISTREMENT DU LOT ET DES DONNEES BRUTES
   *
   * Le lot commence avec importStatus = saving.
   * Il ne devient complete qu'après la sauvegarde
   * de toutes les lignes et la mise à jour finale.
   *
   * En cas d'erreur, il devient partial_error.
   * Les données déjà enregistrées ne sont pas supprimées.
   */

  async function saveImportForValidation() {
    if (state.importing) return;

    if (!state.rows.length || !state.analysis) {
      notify(
        'Veuillez analyser un fichier avant de continuer.',
        'warning'
      );
      return;
    }

    const orgId = getOrganizationId();

    if (!orgId) {
      notify(
        'Organisation active obligatoire.',
        'warning'
      );
      return;
    }

    const projectInput = document.getElementById(
      'imp-project'
    );

    const sourceInput = document.getElementById(
      'imp-source'
    );

    const confirmInput = document.getElementById(
      'imp-confirm'
    );

    const mappingConfirm = document.getElementById(
      'imp-mapping-confirm'
    );

    if (!confirmInput || !confirmInput.checked) {
      notify(
        'Veuillez confirmer l’examen des données avant leur enregistrement.',
        'warning'
      );
      return;
    }

    const button = document.getElementById(
      'imp-save'
    );

    state.importing = true;

    if (button) {
      button.disabled = true;
      button.textContent = 'Enregistrement...';
    }

    const importId = createId();
    const now = new Date().toISOString();

    let batchSaved = false;
    let savedRowCount = 0;

    try {
      if (typeof UM.save !== 'function') {
        throw new Error(
          'Le moteur de sauvegarde local est indisponible.'
        );
      }

      const user = typeof UM.user === 'function'
        ? UM.user()
        : null;

      const mappingsConfirmed = Boolean(
        mappingConfirm &&
        mappingConfirm.checked
      );

      const mappings = prepareMappingsForSave(
        mappingsConfirmed
      );

      const batch = {
        id: importId,

        recordType: 'import_batch',
        module: 'universal_import',
        moduleVersion: MODULE_VERSION,

        orgId,
        organization_id: orgId,

        projectId: projectInput
          ? projectInput.value
          : '',

        source: sourceInput
          ? sourceInput.value
          : state.source,

        fileName: state.fileName,
        fileFormat: state.format || '',

        importedAt: now,

        importedBy: user
          ? user.id || user.email || ''
          : '',

        rowCount: state.rows.length,
        columnCount: state.headers.length,

        savedRowCount: 0,
        expectedRowCount: state.rows.length,

        headers: state.headers.slice(),

        analysis: state.analysis,

        fieldMappings: mappings,

        mappingStatus: mappingsConfirmed
          ? 'human_confirmed'
          : 'pending_human_review',

        validationStatus: 'pending_review',
        validated: false,

        importStatus: 'saving',

        originalDataPreserved: true,
        createdAt: now
      };

      /*
       * Première étape : créer le lot.
       * Le statut "saving" empêche de considérer
       * l'importation comme entièrement terminée.
       */

      await UM.save('records', batch);
      batchSaved = true;

      /*
       * Deuxième étape : enregistrer les lignes.
       */

      for (
        let index = 0;
        index < state.rows.length;
        index++
      ) {
        const raw = state.rows[index];

        const record = {
          id: createId(),

          recordType: 'imported_record',
          module: 'universal_import',

          orgId,
          organization_id: orgId,

          projectId: projectInput
            ? projectInput.value
            : '',

          importId,

          source: batch.source,
          sourceFile: state.fileName,
          sourceRow: index + 2,

          rawData: JSON.parse(
            JSON.stringify(raw)
          ),

          originalHeaders: state.headers.slice(),

          validationStatus: 'pending_review',
          validated: false,

          importedAt: now,
          createdAt: now
        };

        await UM.save('records', record);

        savedRowCount++;

        /*
         * Mise à jour de progression du lot.
         * Cette mise à jour permet de connaître
         * le nombre de lignes effectivement conservées.
         */

        await updateImportBatch(importId, {
          savedRowCount,
          lastSavedAt: new Date().toISOString()
        });
      }

      /*
       * Troisième étape : clôturer le lot.
       * Seul ce statut permet de considérer
       * l'importation comme entièrement enregistrée.
       */

      await updateImportBatch(importId, {
        importStatus: 'complete',
        savedRowCount,
        completedAt: new Date().toISOString(),
        validationStatus: 'pending_review',
        validated: false
      });

      const success = document.getElementById(
        'imp-result'
      );

      if (success) {
        success.innerHTML = `
          <div class="imp-success">
            <strong>
              Importation entièrement enregistrée.
            </strong>

            <br>
            Identifiant : ${escapeHTML(importId)}

            <br>
            ${savedRowCount} ligne(s) conservée(s)
            sur ${state.rows.length}.

            <br>
            Colonnes : ${state.headers.length}

            <br>
            Correspondances :
            ${mappingsConfirmed
              ? 'confirmées par l’utilisateur'
              : 'en attente de vérification humaine'}

            <br>
            État de l’importation :
            Enregistrement terminé.

            <br>
            Statut des données :
            En attente de validation humaine.

            <br>
            Les données ne sont pas encore intégrées
            aux indicateurs.
          </div>
        `;
      }

      notify(
        'Importation entièrement enregistrée pour vérification.',
        'success'
      );

      confirmInput.checked = false;

      if (mappingConfirm) {
        mappingConfirm.checked = false;
      }
    } catch (error) {
      console.error(
        'U-MEAL PRO sauvegarde importation:',
        error
      );

      let partialStatusSaved = false;

      /*
       * Si le lot existe déjà, on tente de signaler
       * explicitement l'enregistrement incomplet.
       */

      if (batchSaved) {
        try {
          await updateImportBatch(importId, {
            importStatus: 'partial_error',
            savedRowCount,
            expectedRowCount: state.rows.length,
            lastError: String(
              error.message || 'Erreur inconnue'
            ),
            failedAt: new Date().toISOString(),
            validationStatus: 'pending_review',
            validated: false
          });

          partialStatusSaved = true;
        } catch (statusError) {
          console.error(
            'Impossible de mettre à jour le statut du lot:',
            statusError
          );
        }
      }

      const result = document.getElementById(
        'imp-result'
      );

      if (result) {
        result.innerHTML = `
          <div class="imp-error">
            <strong>
              L'enregistrement n'a pas pu être terminé.
            </strong>

            <br>
            Identifiant du lot : ${escapeHTML(importId)}

            <br>
            Lignes enregistrées avec succès :
            ${savedRowCount} sur ${state.rows.length}.

            <br>
            État du lot :
            ${
              !batchSaved
                ? 'Lot non confirmé comme enregistré'
                : partialStatusSaved
                  ? 'Enregistrement partiel signalé'
                  : 'État incomplet à vérifier'
            }

            <br>
            ${
              partialStatusSaved
                ? 'Le lot est marqué partial_error et ne doit pas être traité comme une importation terminée.'
                : 'Vérifiez le lot avant toute nouvelle utilisation.'
            }

            <br>
            Aucune suppression automatique des lignes
            déjà enregistrées n'a été effectuée.

            <br>
            Erreur : ${escapeHTML(
              error.message || 'Erreur inconnue'
            )}
          </div>
        `;
      }

      notify(
        'Enregistrement incomplet : ' +
        (error.message || 'erreur inconnue.'),
        'error'
      );
    } finally {
      state.importing = false;

      if (button) {
        button.disabled = !(
          confirmInput &&
          confirmInput.checked
        );

        button.textContent =
          'Enregistrer pour validation';
      }
    }
  }

  /*
   * INTERFACE PRINCIPALE
   */

  async function renderImportationPage() {
    renderStyles();

    const projects = await loadProjects();

    const container = document.createElement('div');
    container.className = 'umeal-import';

    container.innerHTML = `
      <div class="imp-card">
        <div class="imp-title">
          Moteur universel d'importation
        </div>

        <p class="imp-muted">
          Importez des données issues de KoboToolbox,
          ODK, Excel, CSV ou JSON.
          U-MEAL PRO analyse leur structure,
          détecte les anomalies et propose
          des correspondances de champs,
          sans modifier les données originales.
        </p>
      </div>

      <div class="imp-card">
        <div class="imp-title">
          1. Configuration de l'importation
        </div>

        <div class="imp-grid">
          <div>
            <label for="imp-source">
              Source des données
            </label>

            <select id="imp-source">
              <option value="KoboToolbox">
                KoboToolbox
              </option>
              <option value="ODK">ODK</option>
              <option value="Excel">Excel</option>
              <option value="CSV">CSV</option>
              <option value="JSON">JSON</option>
              <option value="Autre">
                Autre source
              </option>
            </select>
          </div>

          <div>
            <label for="imp-project">
              Projet associé
            </label>

            <select id="imp-project">
              <option value="">
                Aucun projet sélectionné
              </option>

              ${buildProjectOptions(projects)}
            </select>
          </div>
        </div>
      </div>

      <div class="imp-card">
        <div class="imp-title">
          2. Sélection du fichier
        </div>

        <div class="imp-drop">
          <p>
            <strong>
              Sélectionnez votre fichier de données
            </strong>
          </p>

          <p class="imp-muted">
            Formats acceptés : CSV, TXT, JSON, XLS, XLSX.
            Taille maximale : 50 Mo.
          </p>

          <input
            type="file"
            id="imp-file"
            accept=".csv,.txt,.json,.xls,.xlsx"
          />
        </div>

        <div class="imp-actions">
          <button
            type="button"
            class="imp-button"
            id="imp-analyze"
          >
            Analyser le fichier
          </button>

          <button
            type="button"
            class="imp-button secondary"
            id="imp-reset"
          >
            Réinitialiser
          </button>
        </div>
      </div>

      <div id="imp-analysis"></div>

      <div id="imp-preview"></div>

      <div id="imp-mappings"></div>

      <div class="imp-card">
        <div class="imp-title">
          3. Vérification humaine
        </div>

        <div class="imp-warning">
          L'analyse automatique et les correspondances
          proposées ne constituent pas une validation.
          Examinez les données avant leur conservation.
        </div>

        <p style="margin-top:14px">
          <label
            style="
              display:flex;
              gap:9px;
              align-items:flex-start
            "
          >
            <input
              type="checkbox"
              id="imp-mapping-confirm"
              style="width:18px;min-height:18px"
            />

            <span>
              J'ai vérifié les correspondances de champs
              et je confirme mes choix.
              Les colonnes non associées restent conservées.
            </span>
          </label>
        </p>

        <p style="margin-top:14px">
          <label
            style="
              display:flex;
              gap:9px;
              align-items:flex-start
            "
          >
            <input
              type="checkbox"
              id="imp-confirm"
              style="width:18px;min-height:18px"
            />

            <span>
              Je confirme avoir examiné l'analyse
              et souhaite enregistrer les données originales
              pour vérification.
            </span>
          </label>
        </p>

        <div class="imp-actions">
          <button
            type="button"
            class="imp-button"
            id="imp-save"
            disabled
          >
            Enregistrer pour validation
          </button>
        </div>

        <div
          id="imp-result"
          style="margin-top:14px"
        ></div>
      </div>

      <div class="imp-card">
        <div class="imp-title">
          4. Protection et traçabilité
        </div>

        <ul class="imp-muted">
          <li>
            Les données sources sont conservées
            sans correction automatique.
          </li>
          <li>
            Chaque ligne est associée à son importation.
          </li>
          <li>
            Les noms des colonnes originales sont conservés.
          </li>
          <li>
            Les correspondances sont enregistrées
            séparément des données brutes.
          </li>
          <li>
            Les données sont enregistrées localement
            dans IndexedDB.
          </li>
          <li>
            Chaque lot possède un état d'enregistrement :
            en cours, terminé ou incomplet.
          </li>
          <li>
            Le statut initial des données est
            « En attente de validation ».
          </li>
          <li>
            Aucun indicateur officiel n'est calculé à cette étape.
          </li>
          <li>
            Aucune donnée n'est envoyée vers une table Supabase.
          </li>
        </ul>
      </div>
    `;

    const fileInput = container.querySelector(
      '#imp-file'
    );

    const analyzeButton = container.querySelector(
      '#imp-analyze'
    );

    const resetButton = container.querySelector(
      '#imp-reset'
    );

    const saveButton = container.querySelector(
      '#imp-save'
    );

    const confirmInput = container.querySelector(
      '#imp-confirm'
    );

    analyzeButton.addEventListener(
      'click',
      analyzeSelectedFile
    );

    resetButton.addEventListener('click', () => {
      const resetDone = resetAnalysis();

      if (resetDone) {
        notify(
          'Analyse réinitialisée.',
          'info'
        );
      }
    });

    confirmInput.addEventListener(
      'change',
      () => {
        saveButton.disabled = !(
          confirmInput.checked &&
          state.rows.length &&
          !state.importing
        );
      }
    );

    saveButton.addEventListener(
      'click',
      saveImportForValidation
    );

    /*
     * CORRECTION IMPORTANTE :
     * la sélection du fichier ne doit plus vider
     * le champ fileInput.
     */

    fileInput.addEventListener(
      'change',
      () => {
        const selectedFile = fileInput.files[0];

        resetAnalysis({
          preserveFileInput: true
        });

        state.file = selectedFile || null;

        if (selectedFile) {
          state.fileName = selectedFile.name;
        }
      }
    );

    return container;
  }

  /*
   * ENREGISTREMENT DU MODULE DANS U-MEAL PRO
   */

  UM.pages.importation = renderImportationPage;

  UM.importEngine = {
    version: MODULE_VERSION,
    analyze: analyzeData,
    readFile,
    reset: resetAnalysis,
    suggestFieldMapping,
    buildMappings,
    dictionary: FIELD_DICTIONARY
  };

  console.info(
    'U-MEAL PRO : moteur universel d’importation ' +
    MODULE_VERSION + ' initialisé.'
  );

})();



