
/* ============================================================
   U-MEAL PRO
   MODULE D'IMPORTATION UNIVERSELLE DES DONNEES
   VERSION 1.4.3
   ============================================================ */

(function () {
  'use strict';

  if (!window.UM) {
    console.error('U-MEAL PRO : moteur central UM introuvable.');
    return;
  }

  const UM = window.UM;
  const VERSION = '1.4.3';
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

  const FIELDS = {
    identifiant: ['id', 'identifiant', 'code', 'reference', 'numero'],
    nom: ['nom', 'name', 'nom_complet', 'beneficiaire', 'participant'],
    sexe: ['sexe', 'sex', 'genre', 'gender'],
    age: ['age'],
    telephone: ['telephone', 'phone', 'contact', 'mobile'],
    localite: ['localite', 'locality', 'village', 'quartier', 'site', 'lieu'],
    region: ['region'],
    prefecture: ['prefecture'],
    organisation: ['organisation', 'organization', 'ong'],
    projet: ['projet', 'project', 'code_projet'],
    groupe: ['groupement', 'groupe', 'group', 'association'],
    date: ['date', 'date_enquete', 'date_collecte'],
    latitude: ['latitude', 'lat'],
    longitude: ['longitude', 'long', 'lon'],
    indicateur: ['indicateur', 'indicator'],
    valeur: ['valeur', 'value', 'resultat', 'result'],
    observation: ['observation', 'commentaire', 'remarque', 'note'],
    statut: ['statut', 'status', 'etat']
  };

  const LABELS = {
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

  function uid() {
    return crypto.randomUUID
      ? crypto.randomUUID()
      : 'umeal-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function normalize(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function empty(value) {
    return value === null || value === undefined ||
      String(value).trim() === '';
  }

  function org() {
    try {
      return typeof UM.organization === 'function'
        ? UM.organization()
        : null;
    } catch (_) {
      return null;
    }
  }

  function orgId() {
    const current = org();
    return current && current.id ? String(current.id) : '';
  }

  function user() {
    try {
      return typeof UM.user === 'function' ? UM.user() : null;
    } catch (_) {
      return null;
    }
  }

  function notify(message, type) {
    const method = type === 'error' ? 'error' :
      type === 'success' ? 'success' : 'info';

    if (UM.ui && typeof UM.ui[method] === 'function') {
      UM.ui[method](message);
    }
  }

  function message(container, text, type) {
    const el = container.querySelector('#umeal-import-message');
    if (!el) return;
    el.textContent = text;
    el.className = 'ui-import-message ui-import-' +
      (type === 'error' ? 'alert' :
       type === 'success' ? 'success' : 'info');
  }

  function resetConfirmations() {
    state.confirmedRead = false;
    state.confirmedData = false;
  }

  function suggestMappings(headers) {
    const result = {};
    const used = new Set();

    headers.forEach(header => {
      const source = normalize(header);
      let match = '';

      for (const field of Object.keys(FIELDS)) {
        if (used.has(field)) continue;

        if (FIELDS[field].some(alias => normalize(alias) === source)) {
          match = field;
          break;
        }
      }

      if (!match) {
        for (const field of Object.keys(FIELDS)) {
          if (used.has(field)) continue;

          if (FIELDS[field].some(alias =>
            source.length >= 3 &&
            normalize(alias).length >= 3 &&
            source.includes(normalize(alias))
          )) {
            match = field;
            break;
          }
        }
      }

      if (match) used.add(match);
      result[header] = match;
    });

    return result;
  }

  function detectDelimiter(content) {
    const line = String(content).split(/\r?\n/)
      .find(item => item.trim()) || '';

    return [';', ',', '\t', '|'].sort((a, b) =>
      line.split(b).length - line.split(a).length
    )[0];
  }

  function parseCSV(content, delimiter) {
    const text = String(content).replace(/^\uFEFF/, '');
    delimiter = delimiter || detectDelimiter(text);

    const result = [];
    let row = [];
    let cell = '';
    let quoted = false;

    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      const next = text[i + 1];

      if (c === '"') {
        if (quoted && next === '"') {
          cell += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (c === delimiter && !quoted) {
        row.push(cell);
        cell = '';
      } else if ((c === '\n' || c === '\r') && !quoted) {
        if (c === '\r' && next === '\n') i++;
        row.push(cell);
        if (row.some(v => String(v).trim())) result.push(row);
        row = [];
        cell = '';
      } else {
        cell += c;
      }
    }

    if (quoted) throw new Error('Guillemet non fermé dans le fichier.');

    row.push(cell);
    if (row.some(v => String(v).trim())) result.push(row);

    return result;
  }

  function tableToObjects(table) {
    if (!Array.isArray(table) || table.length < 2) {
      throw new Error('Le fichier doit contenir des en-têtes et des données.');
    }

    const counts = {};
    const headers = table[0].map((value, index) => {
      const name = String(value || '').trim() || 'colonne_' + (index + 1);
      counts[name] = (counts[name] || 0) + 1;
      return counts[name] === 1 ? name : name + '_' + counts[name];
    });

    const rows = table.slice(1).map(line => {
      const item = {};
      headers.forEach((header, index) => {
        item[header] = line[index] == null ? '' : line[index];
      });
      return item;
    }).filter(item => Object.values(item).some(v => !empty(v)));

    if (!rows.length) throw new Error('Aucune ligne exploitable.');
    return { headers, rows };
  }

  function parseJSON(content) {
    const parsed = JSON.parse(content);
    const data = Array.isArray(parsed) ? parsed :
      parsed && (parsed.results || parsed.data || parsed.records);

    if (!Array.isArray(data) || !data.length) {
      throw new Error('Le JSON doit contenir une liste d’objets.');
    }

    if (data.some(item =>
      !item || typeof item !== 'object' || Array.isArray(item)
    )) {
      throw new Error('Structure JSON invalide.');
    }

    const headers = [...new Set(data.flatMap(item => Object.keys(item)))];

    const rows = data.map(item => {
      const row = {};
      headers.forEach(header => {
        const value = item[header];
        row[header] = value == null ? '' :
          typeof value === 'object' ? JSON.stringify(value) : value;
      });
      return row;
    });

    return { headers, rows };
  }

  function loadXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (state.xlsxPromise) return state.xlsxPromise;

    state.xlsxPromise = new Promise((resolve, reject) => {
      let script = document.querySelector('script[data-umeal-xlsx]');

      if (!script) {
        script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
        script.dataset.umealXlsx = 'true';
        script.async = true;
        document.head.appendChild(script);
      }

      script.addEventListener('load', () => {
        if (window.XLSX) resolve(window.XLSX);
        else reject(new Error('Bibliothèque Excel indisponible.'));
      }, { once: true });

      script.addEventListener('error', () => {
        state.xlsxPromise = null;
        reject(new Error('Chargement Excel impossible. Vérifiez Internet.'));
      }, { once: true });
    });

    return state.xlsxPromise;
  }

  async function readFile(file) {
    if (!file) throw new Error('Aucun fichier sélectionné.');
    if (!file.size) throw new Error('Le fichier est vide.');
    if (file.size > MAX_FILE_SIZE) throw new Error('Fichier supérieur à 50 Mo.');

    const ext = file.name.split('.').pop().toLowerCase();
    let result;

    if (['csv', 'txt'].includes(ext)) {
      result = tableToObjects(parseCSV(await file.text()));
    } else if (ext === 'json') {
      result = parseJSON(await file.text());
    } else if (['xls', 'xlsx'].includes(ext)) {
      const XLSX = await loadXLSX();
      const workbook = XLSX.read(await file.arrayBuffer(), {
        type: 'array',
        cellDates: true
      });

      if (!workbook.SheetNames.length) {
        throw new Error('Aucune feuille Excel trouvée.');
      }

      result = tableToObjects(
        XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], {
          header: 1,
          defval: '',
          raw: false
        })
      );
    } else {
      throw new Error('Format accepté : CSV, TXT, JSON, XLS ou XLSX.');
    }

    state.file = file;
    state.fileName = file.name;
    state.fileType = ext.toUpperCase();
    state.headers = result.headers;
    state.rows = result.rows;
    state.mappings = suggestMappings(result.headers);
    state.analysis = analyzeData(result.headers, result.rows);
    resetConfirmations();

    return result;
  }

  function analyzeData(headers, rows) {
    const columns = {};
    const signatures = new Map();
    const duplicates = [];

    headers.forEach(header => {
      columns[header] = { empty: 0, filled: 0, unique: new Set() };
    });

    rows.forEach((row, index) => {
      headers.forEach(header => {
        const value = row[header];
        if (empty(value)) columns[header].empty++;
        else {
          columns[header].filled++;
          columns[header].unique.add(String(value).trim());
        }
      });

      const signature = headers.map(header =>
        String(row[header] == null ? '' : row[header]).trim().toLowerCase()
      ).join('|');

      if (signatures.has(signature)) {
        duplicates.push({
          first: signatures.get(signature),
          duplicate: index + 1
        });
      } else {
        signatures.set(signature, index + 1);
      }
    });

    const result = {};
    headers.forEach(header => {
      result[header] = {
        empty: columns[header].empty,
        filled: columns[header].filled,
        unique: columns[header].unique.size
      };
    });

    return {
      totalRows: rows.length,
      totalColumns: headers.length,
      emptyRows: [],
      potentialDuplicates: duplicates,
      columns: result,
      analyzedAt: new Date().toISOString()
    };
  }

  async function loadOrganizations() {
    if (typeof UM.organizations !== 'function') {
      throw new Error('UM.organizations() indisponible.');
    }

    const result = await UM.organizations();
    state.organizations = Array.isArray(result) ? result : [];

    const active = org();
    if (active && active.id) state.organizationId = String(active.id);

    if (!state.organizations.length) {
      throw new Error('Aucune organisation accessible.');
    }
  }

  async function loadProjects() {
    const activeId = orgId();
    if (!activeId) throw new Error('Aucune organisation active.');
    if (typeof UM.all !== 'function') throw new Error('UM.all() indisponible.');

    const result = await UM.all('projects');

    state.projects = (Array.isArray(result) ? result : []).filter(project => {
      const projectOrg = project.organization_id ||
        project.organizationId || project.orgId;

      // Isolation stricte : aucun projet sans organisation n'est accepté.
      return projectOrg && String(projectOrg) === activeId;
    });
  }

  function projectName(project) {
    return project.name || project.project_name ||
      project.title || project.code || 'Projet sans nom';
  }

  async function changeOrganization(container, id) {
    if (!id) throw new Error('Sélectionnez une organisation.');
    if (typeof UM.switchOrg !== 'function') {
      throw new Error('Changement d’organisation indisponible.');
    }

    const previous = orgId();
    if (String(previous) === String(id)) return;

    const select = container.querySelector('#umeal-import-organization');
    if (select) select.disabled = true;

    try {
      await UM.switchOrg(id);

      const active = org();
      if (!active || String(active.id) !== String(id)) {
        throw new Error('Impossible de confirmer l’organisation active.');
      }

      state.organizationId = String(active.id);
      state.projectId = '';
      state.projects = [];
      resetConfirmations();

      await refreshProjects(container);
      refreshAnalysis(container);

      const label = container.querySelector('#umeal-import-active-org');
      if (label) label.textContent = active.name || active.organization_name || 'Organisation active';

      message(container, 'Organisation active mise à jour.', 'success');
    } catch (error) {
      if (select) select.value = previous;
      throw error;
    } finally {
      if (select) select.disabled = false;
    }
  }

  async function refreshProjects(container) {
    const select = container.querySelector('#umeal-import-project');
    if (!select) return;

    select.innerHTML = '<option value="">Chargement...</option>';

    try {
      await loadProjects();

      select.innerHTML = '<option value="">Sans projet associé</option>';

      state.projects.forEach(project => {
        if (!project.id) return;
        const option = document.createElement('option');
        option.value = project.id;
        option.textContent = projectName(project);
        select.appendChild(option);
      });

      if (state.projectId &&
          !state.projects.some(p => String(p.id) === String(state.projectId))) {
        state.projectId = '';
      }

      select.value = state.projectId;
    } catch (error) {
      select.innerHTML = '<option value="">Projets indisponibles</option>';
      message(container, error.message, 'error');
    }
  }

  function buildPreview() {
    let html = '<div class="ui-import-table-wrap"><table><thead><tr><th>N°</th>';
    state.headers.forEach(h => html += '<th>' + esc(h) + '</th>');
    html += '</tr></thead><tbody>';

    state.rows.slice(0, PREVIEW_LIMIT).forEach((row, i) => {
      html += '<tr><td>' + (i + 1) + '</td>';
      state.headers.forEach(h => html += '<td>' + esc(row[h]) + '</td>');
      html += '</tr>';
    });

    return html + '</tbody></table></div>';
  }

  function refreshAnalysis(container) {
    const analysis = container.querySelector('#umeal-import-analysis');
    const mapping = container.querySelector('#umeal-import-mapping');
    const preview = container.querySelector('#umeal-import-preview');

    if (!state.analysis) {
      [analysis, mapping, preview].forEach(el => {
        if (el) {
          el.innerHTML = '';
          el.classList.add('ui-import-hidden');
        }
      });
      return;
    }

    analysis.classList.remove('ui-import-hidden');
    analysis.innerHTML =
      '<h3>3. Résultats de l’analyse</h3>' +
      '<p>Lignes : <strong>' + state.analysis.totalRows +
      '</strong> — Colonnes : <strong>' + state.analysis.totalColumns +
      '</strong> — Doublons potentiels : <strong>' +
      state.analysis.potentialDuplicates.length + '</strong></p>';

    mapping.classList.remove('ui-import-hidden');
    let mappingHTML = '<h3>4. Correspondance des champs</h3>' +
      '<div class="ui-import-table-wrap"><table><thead><tr>' +
      '<th>Colonne source</th><th>Champ U-MEAL</th></tr></thead><tbody>';

    state.headers.forEach(header => {
      mappingHTML += '<tr><td>' + esc(header) + '</td><td><select data-mapping="' +
        esc(header) + '"><option value="">Ne pas importer</option>';

      Object.keys(LABELS).forEach(field => {
        mappingHTML += '<option value="' + field + '"' +
          (state.mappings[header] === field ? ' selected' : '') +
          '>' + LABELS[field] + '</option>';
      });

      mappingHTML += '</select></td></tr>';
    });

    mapping.innerHTML = mappingHTML + '</tbody></table></div>';

    preview.classList.remove('ui-import-hidden');
    preview.innerHTML = '<h3>5. Prévisualisation</h3>' + buildPreview() +
      '<label class="ui-import-confirm"><input type="checkbox" data-confirm="read" ' +
      (state.confirmedRead ? 'checked' : '') +
      '> Je confirme avoir vérifié l’aperçu et les correspondances.</label>' +
      '<label class="ui-import-confirm"><input type="checkbox" data-confirm="data" ' +
      (state.confirmedData ? 'checked' : '') +
      '> Je confirme que ces données peuvent être importées dans cette organisation.</label>' +
      '<div class="ui-import-actions"><button class="ui-import-btn ui-import-primary" ' +
      'data-action="import">Confirmer et importer</button></div>' +
      '<div id="umeal-import-progress"></div>';
  }

  function buildMappedRecord(row) {
    const mapped = {};
    Object.keys(state.mappings).forEach(source => {
      const target = state.mappings[source];
      if (target) mapped[target] = row[source];
    });
    return mapped;
  }

  async function saveRecord(record) {
    if (typeof UM.save !== 'function') {
      throw new Error('Fonction UM.save() indisponible.');
    }

    const result = await UM.save(STORE, record);
    if (result === false) throw new Error('Enregistrement refusé par le moteur.');
    return result;
  }

  function buildBatchRecord(batchId, organizationId, projectId) {
    const currentUser = user();

    return {
      id: batchId,
      module: MODULE,
      type: 'import_batch',
      organization_id: organizationId,
      project_id: projectId || null,
      file_name: state.fileName,
      file_type: state.fileType,
      total_rows: state.rows.length,
      imported_rows: 0,
      failed_rows: 0,
      status: 'processing',
      validation_status: 'pending_review',
      created_by: currentUser && currentUser.id || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
  }

  async function importData(container) {
    if (state.importing) return;
    if (!state.file || !state.rows.length) {
      throw new Error('Analysez d’abord un fichier.');
    }

    const organizationId = orgId();
    if (!organizationId) throw new Error('Aucune organisation active.');

    if (String(state.organizationId) !== String(organizationId)) {
      throw new Error('L’organisation active a changé. Rechargez la page.');
    }

    if (!state.confirmedRead || !state.confirmedData) {
      throw new Error('Les deux confirmations sont obligatoires.');
    }

    if (Object.values(state.mappings).filter(Boolean).length === 0) {
      throw new Error('Associez au moins une colonne à un champ U-MEAL.');
    }

    const duplicateTargets = Object.values(state.mappings).filter(Boolean);
    if (new Set(duplicateTargets).size !== duplicateTargets.length) {
      throw new Error('Un champ U-MEAL ne peut être associé qu’une seule fois.');
    }

    if (state.projectId &&
        !state.projects.some(p => String(p.id) === String(state.projectId))) {
      throw new Error('Le projet sélectionné n’appartient pas à cette organisation.');
    }

    state.importing = true;

    const batchId = uid();
    const batch = buildBatchRecord(batchId, organizationId, state.projectId);
    let imported = 0;
    let failed = 0;
    const errors = [];

    const button = container.querySelector('[data-action="import"]');
    if (button) button.disabled = true;

    try {
      await saveRecord(batch);

      for (let index = 0; index < state.rows.length; index++) {
        const source = state.rows[index];
        const recordId = uid();

        const record = {
          id: recordId,
          module: MODULE,
          type: 'imported_record',
          batch_id: batchId,
          organization_id: organizationId,
          project_id: state.projectId || null,
          source_file: state.fileName,
          source_row: index + 1,
          raw_data: source,
          rawData: source,
          mapped_data: buildMappedRecord(source),
          data: buildMappedRecord(source),
          validation_status: 'pending_review',
          status: 'pending_review',
          created_by: user() && user().id || null,
          created_at: new Date().toISOString()
        };

        try {
          await saveRecord(record);
          imported++;
        } catch (error) {
          failed++;
          errors.push({
            row: index + 1,
            message: error.message
          });
        }

        const progress = container.querySelector('#umeal-import-progress');
        if (progress) {
          progress.textContent =
            'Progression : ' + (index + 1) + '/' + state.rows.length +
            ' — Enregistrées : ' + imported + ' — Échecs : ' + failed;
        }
      }

      batch.imported_rows = imported;
      batch.failed_rows = failed;
      batch.status = failed ? (imported ? 'partial' : 'failed') : 'completed';
      batch.errors = errors;
      batch.updated_at = new Date().toISOString();

      await saveRecord(batch);

      state.lastBatch = batch;

      message(
        container,
        'Import terminé : ' + imported + ' ligne(s) enregistrée(s), ' +
        failed + ' échec(s). Les données restent en attente de validation humaine.',
        failed ? 'warning' : 'success'
      );

      notify('Importation terminée : ' + imported + ' ligne(s).',
        failed ? 'info' : 'success');

    } catch (error) {
      batch.imported_rows = imported;
      batch.failed_rows = failed;
      batch.status = imported ? 'partial' : 'failed';
      batch.updated_at = new Date().toISOString();

      try {
        await saveRecord(batch);
      } catch (saveError) {
        console.error('Mise à jour du lot impossible :', saveError);
      }

      message(container, error.message, 'error');
      notify(error.message, 'error');
    } finally {
      state.importing = false;
      if (button) button.disabled = false;
    }
  }

  function resetModule(container) {
    if (state.importing) {
      message(container, 'Réinitialisation impossible pendant un import.', 'warning');
      return;
    }

    state.file = null;
    state.fileName = '';
    state.fileType = '';
    state.headers = [];
    state.rows = [];
    state.mappings = {};
    state.analysis = null;
    state.projectId = '';
    state.lastBatch = null;
    resetConfirmations();

    const input = container.querySelector('#umeal-import-file');
    if (input) input.value = '';

    const info = container.querySelector('#umeal-import-file-info');
    if (info) info.textContent = 'Aucun fichier sélectionné.';

    refreshAnalysis(container);
    message(container, 'Module réinitialisé. Aucune donnée déjà importée n’a été supprimée.', 'success');
  }

  function styles() {
    return `
      <style id="umeal-import-styles">
        .ui-import{width:100%;color:var(--text-primary,#243124)}
        .ui-import *{box-sizing:border-box}
        .ui-import-card{background:var(--card-bg,#fff);border:1px solid #e4e8e4;border-radius:12px;padding:18px;margin-bottom:15px}
        .ui-import-card h3{font-size:16px;margin:0 0 13px}
        .ui-import-muted{color:var(--text-secondary,#777);font-size:13px;line-height:1.5}
        .ui-import-upload{border:2px dashed #9aaf98;border-radius:12px;padding:25px 15px;text-align:center}
        .ui-import-upload input{display:block;max-width:100%;margin:14px auto}
        .ui-import-actions{display:flex;flex-wrap:wrap;gap:7px;justify-content:flex-end;margin-top:15px}
        .ui-import-btn{border:0;padding:10px 15px;border-radius:8px;cursor:pointer;font-weight:600}
        .ui-import-btn:disabled{opacity:.5;cursor:not-allowed}
        .ui-import-primary{background:#356B35;color:#fff}
        .ui-import-secondary{background:#79502F;color:#fff}
        .ui-import-danger{background:#713C45;color:#fff}
        .ui-import-light{background:#edf2ed;color:#356B35}
        .ui-import-message{padding:12px;border-radius:8px;margin:12px 0;font-size:13px}
        .ui-import-info{background:#eef4f8;color:#31566e}
        .ui-import-success{background:#edf7ed;color:#356B35}
        .ui-import-alert{background:#fff1e8;color:#8b3030}
        .ui-import-hidden{display:none!important}
        .ui-import-field{margin-top:10px}
        .ui-import-field label{display:block;font-weight:600;margin-bottom:6px}
        .ui-import select{width:100%;padding:9px;border:1px solid #ccd5cc;border-radius:7px;background:var(--card-bg,#fff);color:var(--text-primary,#243124)}
        .ui-import-table-wrap{overflow-x:auto;width:100%}
        .ui-import table{width:100%;border-collapse:collapse;font-size:12px;min-width:500px}
        .ui-import th,.ui-import td{padding:9px;border-bottom:1px solid #e5e5e5;text-align:left;white-space:nowrap}
        .ui-import th{background:#edf3ed}
        .ui-import-confirm{display:flex;gap:10px;padding:13px;margin-top:12px;border:1px solid #d6dfd6;border-radius:9px;background:#f6f9f6;font-size:13px}
        .ui-import-confirm input{width:18px;height:18px;flex:0 0 auto;accent-color:#356B35}
        @media(max-width:760px){.ui-import-card{padding:13px}.ui-import-actions{justify-content:stretch}.ui-import-actions button{flex:1 1 100%}}
      </style>`;
  }

  function buildPageHTML() {
    return styles() + `
      <div class="ui-import">
        <div class="ui-import-card">
          <h2>Importation universelle des données</h2>
          <p class="ui-import-muted">U-MEAL PRO — Version ${VERSION}</p>
        </div>

        <div id="umeal-import-message" class="ui-import-message ui-import-hidden" role="status"></div>

        <div class="ui-import-card">
          <h3>1. Sélectionner un fichier</h3>
          <div class="ui-import-upload">
            <strong>Importer vos données</strong>
            <p class="ui-import-muted">CSV, TXT, JSON, XLS, XLSX — Maximum 50 Mo</p>
            <input type="file" id="umeal-import-file" accept=".csv,.txt,.json,.xls,.xlsx">
          </div>
          <p id="umeal-import-file-info" class="ui-import-muted">Aucun fichier sélectionné.</p>
          <div class="ui-import-actions">
            <button class="ui-import-btn ui-import-primary" data-action="analyze">Analyser le fichier</button>
            <button class="ui-import-btn ui-import-danger" data-action="reset">Réinitialiser</button>
          </div>
        </div>

        <div class="ui-import-card">
          <h3>2. Organisation et projet</h3>
          <div class="ui-import-field">
            <label>Organisation associée</label>
            <select id="umeal-import-organization">
              <option value="">Chargement...</option>
            </select>
          </div>
          <div class="ui-import-field">
            <label>Projet associé</label>
            <select id="umeal-import-project">
              <option value="">Chargement...</option>
            </select>
          </div>
          <div class="ui-import-actions">
            <button class="ui-import-btn ui-import-secondary" data-action="add-project">Ajouter un projet</button>
            <button class="ui-import-btn ui-import-light" data-action="reload-projects">Actualiser les projets</button>
          </div>
          <p class="ui-import-muted">Organisation active : <strong id="umeal-import-active-org"></strong></p>
        </div>

        <div id="umeal-import-analysis" class="ui-import-card ui-import-hidden"></div>
        <div id="umeal-import-mapping" class="ui-import-card ui-import-hidden"></div>
        <div id="umeal-import-preview" class="ui-import-card ui-import-hidden"></div>
      </div>`;
  }

  async function renderImportationPage(container) {
    if (!container) return;

    container.innerHTML = buildPageHTML();

    const orgSelect = container.querySelector('#umeal-import-organization');

    try {
      await loadOrganizations();

      orgSelect.innerHTML = '<option value="">Sélectionner une organisation</option>';

      state.organizations.forEach(item => {
        if (!item || !item.id) return;
        const option = document.createElement('option');
        option.value = item.id;
        option.textContent = item.name || item.organization_name || 'Organisation';
        orgSelect.appendChild(option);
      });

      if (state.organizationId) orgSelect.value = state.organizationId;

      const active = org();
      const activeLabel = container.querySelector('#umeal-import-active-org');
      if (activeLabel) {
        activeLabel.textContent = active && (active.name || active.organization_name) || '';
      }

      await refreshProjects(container);
    } catch (error) {
      message(container, error.message, 'error');
    }

    container.addEventListener('change', async event => {
      const target = event.target;

      try {
        if (target.id === 'umeal-import-organization') {
          await changeOrganization(container, target.value);
        }

        if (target.id === 'umeal-import-project') {
          state.projectId = target.value;
          resetConfirmations();
        }

        if (target.dataset.mapping !== undefined) {
          const source = target.dataset.mapping;
          const selected = target.value;

          if (selected && Object.keys(state.mappings).some(key =>
            key !== source && state.mappings[key] === selected
          )) {
            target.value = state.mappings[source] || '';
            throw new Error('Ce champ est déjà associé à une autre colonne.');
          }

          state.mappings[source] = selected;
          resetConfirmations();
          refreshAnalysis(container);
        }

        if (target.dataset.confirm === 'read') {
          state.confirmedRead = target.checked;
        }

        if (target.dataset.confirm === 'data') {
          state.confirmedData = target.checked;
        }
      } catch (error) {
        message(container, error.message, 'error');
      }
    });

    container.addEventListener('click', async event => {
      const button = event.target.closest('[data-action]');
      if (!button) return;

      try {
        switch (button.dataset.action) {
          case 'analyze': {
            button.disabled = true;
            button.textContent = 'Analyse en cours...';

            const input = container.querySelector('#umeal-import-file');
            const file = input && input.files && input.files[0];

            await readFile(file);

            container.querySelector('#umeal-import-file-info').textContent =
              state.fileName + ' — ' + state.fileType + ' — ' +
              (file.size / 1024 / 1024).toFixed(2) + ' Mo';

            refreshAnalysis(container);
            message(container, 'Analyse terminée. Vérifiez les données.', 'success');
            break;
          }

          case 'reset':
            resetModule(container);
            break;

          case 'reload-projects':
            await refreshProjects(container);
            message(container, 'Liste des projets actualisée.', 'success');
            break;

          case 'add-project':
            if (typeof UM.navigate === 'function') UM.navigate('projets');
            else throw new Error('Module Projets indisponible.');
            break;

          case 'import':
            await importData(container);
            break;
        }
      } catch (error) {
        message(container, error.message, 'error');
        notify(error.message, 'error');
      } finally {
        if (button.dataset.action === 'analyze') {
          button.disabled = false;
          button.textContent = 'Analyser le fichier';
        }
      }
    });
  }

  UM.pages = UM.pages || {};
  UM.pages.importation = renderImportationPage;

  UM.importEngine = {
    version: VERSION,
    analyze: readFile,
    analyzeData,
    importData,
    reset: resetModule,
    getState: function () {
      return {
        fileName: state.fileName,
        headers: state.headers.slice(),
        totalRows: state.rows.length,
        organizationId: state.organizationId,
        projectId: state.projectId,
        analysis: state.analysis,
        lastBatch: state.lastBatch
      };
    }
  };

  console.info('U-MEAL PRO — Importation universelle ' + VERSION + ' chargée.');

})();

  
