/* ============================================================
   U-MEAL PRO
   MODULE DE CONTROLE QUALITE DES FICHIERS IMPORTES
   Version 1.1.0

   BASE : Ancien moteur universel de contrôle qualité 1.0.0

   FONCTIONS :
   - Analyse de la complétude
   - Détection des valeurs manquantes
   - Détection des lignes vides
   - Détection des doublons potentiels
   - Détection des espaces superflus
   - Consultation des données originales
   - Validation humaine
   - Rejet motivé
   - Demande de correction
   - Historique des décisions

   PROTECTION :
   - Données originales conservées
   - Aucune suppression automatique
   - Aucune modification de rawData
   - Décisions enregistrées séparément
   - Filtrage par organisation active
   - Traçabilité des décisions

   COMPATIBILITE :
   - U-MEAL PRO Core 7.3.0
   - IndexedDB / Supabase via UM.save()
   - Importation universelle 1.4.x
   ============================================================ */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM || !UM.pages) {
    throw new Error(
      'U-MEAL PRO : core.js et pages.js doivent être chargés avant controle-qualite.js.'
    );
  }

  const VERSION = '1.1.0';
  const PAGE_SIZE = 30;

  const state = {
    root: null,
    organizationId: '',
    batches: [],
    records: [],
    decisions: [],
    currentBatchId: '',
    currentFilter: 'all',
    search: '',
    page: 1,
    loading: false
  };

  /* ============================================================
     1. OUTILS GENERAUX
     ============================================================ */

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
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isEmpty(value) {
    return value === null ||
      value === undefined ||
      String(value).trim() === '';
  }

  function createId() {
    if (
      window.crypto &&
      typeof window.crypto.randomUUID === 'function'
    ) {
      return window.crypto.randomUUID();
    }

    return 'quality_' +
      Date.now() + '_' +
      Math.random().toString(36).slice(2);
  }

  function notify(message, type) {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type || 'info');
    } else {
      alert(message);
    }
  }

  function getOrganizationId() {
    if (typeof UM.orgId === 'function') {
      return UM.orgId() || '';
    }

    return '';
  }

  function getOrganization() {
    return typeof UM.org === 'function'
      ? UM.org()
      : null;
  }

  function getOrganizationName() {
    const org = getOrganization();

    if (!org) {
      return 'Organisation non définie';
    }

    return org.name ||
      org.acronym ||
      org.code ||
      'Organisation active';
  }

  function getUser() {
    return typeof UM.user === 'function'
      ? UM.user()
      : null;
  }

  function getUserId() {
    const user = getUser();

    if (!user) return '';

    return user.id ||
      user.email ||
      '';
  }

  function formatDate(value) {
    if (!value) return 'Non renseignée';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return String(value);
    }

    return date.toLocaleString('fr-FR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getRecordOrganizationId(record) {
    return record.orgId ||
      record.organization_id ||
      record.organizationId ||
      '';
  }

  function getRecordStatus(record) {
    return record.validationStatus ||
      'pending_review';
  }

  function getStatusLabel(status) {
    const labels = {
      pending_review: 'En attente',
      validated: 'Validée',
      rejected: 'Rejetée',
      correction_requested: 'Correction demandée'
    };

    return labels[status] || 'En attente';
  }

  function getStatusClass(status) {
    const classes = {
      pending_review: 'q-pending',
      validated: 'q-validated',
      rejected: 'q-rejected',
      correction_requested: 'q-correction'
    };

    return classes[status] || 'q-pending';
  }

  function getDecisionLabel(decision) {
    const labels = {
      validate: 'Validation',
      reject: 'Rejet',
      request_correction: 'Demande de correction'
    };

    return labels[decision] || decision;
  }

  /* ============================================================
     2. AUTORISATIONS
     ============================================================ */

  function canReview() {
    /*
     * Par sécurité, aucune validation n'est autorisée
     * si le moteur central ne fournit pas UM.can().
     */

    if (typeof UM.can !== 'function') {
      return false;
    }

    return UM.can('approve') === true;
  }

  /* ============================================================
     3. CHARGEMENT DES DONNEES
     ============================================================ */

  async function loadQualityData() {
    if (typeof UM.all !== 'function') {
      throw new Error(
        'La lecture des données est indisponible.'
      );
    }

    const organizationId = getOrganizationId();

    if (!organizationId) {
      throw new Error(
        'Aucune organisation active. Sélectionnez une organisation.'
      );
    }

    const allRecords = await UM.all('records');

    if (!Array.isArray(allRecords)) {
      throw new Error(
        'Impossible de lire les enregistrements importés.'
      );
    }

    /*
     * Isolation stricte par organisation.
     */

    const organizationRecords = allRecords.filter(
      record =>
        String(getRecordOrganizationId(record)) ===
        String(organizationId)
    );

    state.organizationId = organizationId;

    /*
     * Lots d'importation universelle.
     */

    state.batches = organizationRecords
      .filter(record =>
        record.recordType === 'import_batch' &&
        record.module === 'universal_import'
      )
      .sort((a, b) =>
        new Date(b.importedAt || b.createdAt || 0) -
        new Date(a.importedAt || a.createdAt || 0)
      );

    /*
     * Lignes importées.
     */

    state.records = organizationRecords.filter(
      record =>
        record.recordType === 'imported_record' &&
        record.module === 'universal_import'
    );

    /*
     * Décisions humaines séparées.
     */

    state.decisions = organizationRecords.filter(
      record =>
        record.recordType === 'quality_decision' &&
        record.module === 'universal_quality'
    );

    /*
     * Les lignes doivent être rattachées à un lot existant.
     */

    const batchIds = new Set(
      state.batches.map(batch => batch.id)
    );

    state.records = state.records.filter(
      record => batchIds.has(record.importId)
    );

    return {
      batches: state.batches.length,
      records: state.records.length,
      decisions: state.decisions.length
    };
  }

  /* ============================================================
     4. HISTORIQUE DES DECISIONS
     ============================================================ */

  function getLatestDecisionMap() {
    const map = new Map();

    const sorted = state.decisions.slice().sort(
      (a, b) =>
        new Date(a.reviewedAt || a.createdAt || 0) -
        new Date(b.reviewedAt || b.createdAt || 0)
    );

    sorted.forEach(decision => {
      if (!decision.sourceRecordId) return;

      map.set(decision.sourceRecordId, decision);
    });

    return map;
  }

  function getLatestDecision(recordId) {
    return getLatestDecisionMap().get(recordId) || null;
  }

  function getEffectiveStatus(record) {
    const decision = getLatestDecision(record.id);

    if (!decision) {
      return getRecordStatus(record);
    }

    if (decision.decision === 'validate') {
      return 'validated';
    }

    if (decision.decision === 'reject') {
      return 'rejected';
    }

    if (decision.decision === 'request_correction') {
      return 'correction_requested';
    }

    return 'pending_review';
  }

  function getRecordHistory(recordId) {
    return state.decisions
      .filter(decision =>
        decision.sourceRecordId === recordId
      )
      .sort((a, b) =>
        new Date(b.reviewedAt || b.createdAt || 0) -
        new Date(a.reviewedAt || a.createdAt || 0)
      );
  }

  /* ============================================================
     5. ANALYSE DES LIGNES
     ============================================================ */

  function getBatch(batchId) {
    return state.batches.find(
      batch => batch.id === batchId
    ) || null;
  }

  function getBatchRecords(batchId) {
    return state.records.filter(
      record => record.importId === batchId
    );
  }

  function getRowCompleteness(record, batch) {
    const raw = record.rawData || {};

    const headers = Array.isArray(batch.headers)
      ? batch.headers
      : Object.keys(raw);

    if (!headers.length) {
      return {
        total: 0,
        filled: 0,
        missing: 0,
        percentage: 0,
        missingFields: []
      };
    }

    const missingFields = headers.filter(
      header => isEmpty(raw[header])
    );

    const total = headers.length;
    const missing = missingFields.length;
    const filled = total - missing;

    return {
      total,
      filled,
      missing,
      percentage: Math.round(
        (filled / total) * 100
      ),
      missingFields
    };
  }

  function buildRowSignature(record, batch) {
    const raw = record.rawData || {};

    const headers = Array.isArray(batch.headers)
      ? batch.headers
      : Object.keys(raw);

    return JSON.stringify(
      headers.map(header =>
        normalize(raw[header])
      )
    );
  }

  function getDuplicateMap(records, batch) {
    const signatures = new Map();

    records.forEach(record => {
      const signature = buildRowSignature(
        record,
        batch
      );

      if (!signatures.has(signature)) {
        signatures.set(signature, []);
      }

      signatures.get(signature).push(record.id);
    });

    const result = new Map();

    signatures.forEach(ids => {
      if (ids.length > 1) {
        ids.forEach(id => {
          result.set(id, ids.length);
        });
      }
    });

    return result;
  }

  function analyzeRow(record, batch, duplicateMap) {
    const completeness = getRowCompleteness(
      record,
      batch
    );

    const raw = record.rawData || {};

    const allEmpty = completeness.filled === 0;

    const duplicateCount =
      duplicateMap.get(record.id) || 0;

    const issues = [];

    if (allEmpty) {
      issues.push({
        type: 'empty',
        severity: 'high',
        label: 'Ligne entièrement vide',
        description:
          'Aucune valeur renseignée dans cette ligne.'
      });

    } else if (completeness.missing > 0) {
      issues.push({
        type: 'missing',
        severity: 'medium',
        label: 'Valeurs manquantes',
        description:
          completeness.missing +
          ' champ(s) non renseigné(s).'
      });
    }

    if (duplicateCount > 1) {
      issues.push({
        type: 'duplicate',
        severity: 'high',
        label: 'Doublon potentiel',
        description:
          'Cette ligne présente le même contenu normalisé que ' +
          (duplicateCount - 1) +
          ' autre(s) ligne(s) du lot.'
      });
    }

    const whitespaceFields = Object.keys(raw).filter(
      key => {
        const value = raw[key];

        return typeof value === 'string' &&
          value.length > 0 &&
          value !== value.trim();
      }
    );

    if (whitespaceFields.length > 0) {
      issues.push({
        type: 'whitespace',
        severity: 'low',
        label: 'Espaces superflus',
        description:
          whitespaceFields.length +
          ' champ(s) contiennent des espaces au début ou à la fin.'
      });
    }

    return {
      completeness,
      issues,
      allEmpty,
      duplicateCount,
      issueCount: issues.length
    };
  }

  function analyzeBatch(batchId) {
    const batch = getBatch(batchId);

    if (!batch) return null;

    const records = getBatchRecords(batchId);

    const duplicateMap = getDuplicateMap(
      records,
      batch
    );

    const results = records.map(record => ({
      record,
      analysis: analyzeRow(
        record,
        batch,
        duplicateMap
      ),
      status: getEffectiveStatus(record)
    }));

    const countStatus = status =>
      results.filter(item => item.status === status).length;

    return {
      batch,
      results,
      total: results.length,

      pending: countStatus('pending_review'),
      validated: countStatus('validated'),
      rejected: countStatus('rejected'),
      correctionRequested: countStatus('correction_requested'),

      withIssues: results.filter(
        item => item.analysis.issueCount > 0
      ).length,

      totalMissing: results.reduce(
        (sum, item) =>
          sum + item.analysis.completeness.missing,
        0
      ),

      duplicateRows: duplicateMap.size
    };
  }

  /* ============================================================
     6. ENREGISTREMENT DES DECISIONS
     ============================================================ */

  async function saveDecision(record, decision, reason) {
    if (!canReview()) {
      throw new Error(
        'Votre rôle ne permet pas de valider les données.'
      );
    }

    if (typeof UM.save !== 'function') {
      throw new Error(
        'Le moteur de sauvegarde est indisponible.'
      );
    }

    const allowed = [
      'validate',
      'reject',
      'request_correction'
    ];

    if (!allowed.includes(decision)) {
      throw new Error(
        'Type de décision non reconnu.'
      );
    }

    const batch = getBatch(record.importId);

    if (!batch) {
      throw new Error(
        'Le lot d’importation associé est introuvable.'
      );
    }

    const now = new Date().toISOString();

    const analysis = analyzeBatch(record.importId);

    const analyzedRecord = analysis
      ? analysis.results.find(
          item => item.record.id === record.id
        )
      : null;

    /*
     * IMPORTANT :
     * On crée un nouvel enregistrement.
     * On ne modifie jamais la ligne originale.
     */

    const decisionRecord = {
      id: createId(),

      recordType: 'quality_decision',
      module: 'universal_quality',
      moduleVersion: VERSION,

      orgId: state.organizationId,
      organization_id: state.organizationId,

      projectId: record.projectId || '',
      importId: record.importId,
      sourceRecordId: record.id,

      sourceFile: record.sourceFile || '',
      sourceRow: record.sourceRow || null,

      decision,
      decisionLabel: getDecisionLabel(decision),

      reason: reason || '',

      reviewedBy: getUserId(),
      reviewedAt: now,

      previousStatus: getEffectiveStatus(record),

      qualitySummary: analyzedRecord
        ? {
            completeness:
              analyzedRecord.analysis.completeness.percentage,

            missingCount:
              analyzedRecord.analysis.completeness.missing,

            duplicateCount:
              analyzedRecord.analysis.duplicateCount,

            issueCount:
              analyzedRecord.analysis.issueCount
          }
        : null,

      createdAt: now
    };

    await UM.save(
      'records',
      decisionRecord
    );

    if (typeof UM.log === 'function') {
      await UM.log(
        'QUALITY_DECISION',
        {
          organizationId: state.organizationId,
          importId: record.importId,
          sourceRecordId: record.id,
          decision,
          reviewedAt: now
        }
      );
    }

    state.decisions.push(decisionRecord);

    return true;
  }

  async function requestDecision(recordId, decision) {
    const record = state.records.find(
      item => item.id === recordId
    );

    if (!record) {
      notify(
        'La ligne sélectionnée est introuvable.',
        'error'
      );
      return;
    }

    if (!canReview()) {
      notify(
        'Votre rôle ne permet pas cette opération.',
        'warning'
      );
      return;
    }

    let reason = '';

    if (
      decision === 'reject' ||
      decision === 'request_correction'
    ) {
      reason = prompt(
        decision === 'reject'
          ? 'Indiquez le motif du rejet :'
          : 'Précisez la correction demandée :'
      );

      if (!reason || !reason.trim()) {
        notify(
          'Un motif est obligatoire.',
          'warning'
        );
        return;
      }

      reason = reason.trim();

    } else {
      const confirmed = window.confirm(
        'Confirmez-vous la validation de cette ligne ?'
      );

      if (!confirmed) return;

      reason = prompt(
        'Commentaire facultatif :'
      ) || '';
    }

    try {
      await saveDecision(
        record,
        decision,
        reason
      );

      notify(
        'Décision enregistrée : ' +
        getDecisionLabel(decision),
        'success'
      );

      await refreshDataAndRender();

    } catch (error) {
      console.error(
        'U-MEAL PRO Contrôle qualité :',
        error
      );

      notify(
        error.message ||
        'Impossible d’enregistrer la décision.',
        'error'
      );
    }
  }

  /* ============================================================
     7. STYLES
     ============================================================ */

  function renderStyles() {
    if (
      document.getElementById(
        'umeal-controle-qualite-styles'
      )
    ) {
      return;
    }

    const style = document.createElement('style');

    style.id = 'umeal-controle-qualite-styles';

    style.textContent = `
      .umeal-cq {
        display:flex;
        flex-direction:column;
        gap:16px;
        width:100%;
      }

      .umeal-cq .cq-card {
        background:var(--card-bg,#fff);
        border:1px solid var(--border-color,#e5e7eb);
        border-radius:12px;
        padding:18px;
        min-width:0;
      }

      .umeal-cq .cq-title {
        font-size:18px;
        font-weight:700;
        color:#356B35;
        margin-bottom:12px;
      }

      .umeal-cq .cq-muted {
        font-size:13px;
        line-height:1.6;
        color:var(--muted-color,#64748b);
      }

      .umeal-cq .cq-grid {
        display:grid;
        grid-template-columns:repeat(
          auto-fit,
          minmax(140px,1fr)
        );
        gap:12px;
      }

      .umeal-cq .cq-stat {
        border:1px solid #e5e7eb;
        border-radius:10px;
        padding:14px;
      }

      .umeal-cq .cq-stat span {
        display:block;
        font-size:12px;
        color:#64748b;
      }

      .umeal-cq .cq-stat strong {
        display:block;
        font-size:24px;
        color:#356B35;
        margin-top:5px;
      }

      .umeal-cq label {
        display:block;
        font-size:13px;
        font-weight:600;
        margin-bottom:7px;
      }

      .umeal-cq input,
      .umeal-cq select {
        width:100%;
        min-height:40px;
        border:1px solid #cbd5e1;
        border-radius:8px;
        padding:9px;
        background:var(--input-bg,#fff);
        color:var(--text-color,inherit);
        box-sizing:border-box;
      }

      .umeal-cq .cq-controls {
        display:grid;
        grid-template-columns:repeat(
          auto-fit,
          minmax(190px,1fr)
        );
        gap:12px;
        align-items:end;
      }

      .umeal-cq .cq-table-wrap {
        width:100%;
        overflow-x:auto;
      }

      .umeal-cq table {
        width:100%;
        min-width:850px;
        border-collapse:collapse;
        font-size:12px;
      }

      .umeal-cq th,
      .umeal-cq td {
        padding:10px;
        border-bottom:1px solid #e5e7eb;
        text-align:left;
        vertical-align:top;
        overflow-wrap:anywhere;
      }

      .umeal-cq th {
        background:#f1f5f9;
        color:#334155;
      }

      .umeal-cq .cq-status {
        display:inline-block;
        border-radius:20px;
        padding:5px 9px;
        font-size:11px;
        font-weight:700;
        white-space:nowrap;
      }

      .umeal-cq .cq-pending {
        background:#f3eee7;
        color:#79502F;
      }

      .umeal-cq .cq-validated {
        background:#e8f2e8;
        color:#356B35;
      }

      .umeal-cq .cq-rejected {
        background:#f5e9eb;
        color:#713C45;
      }

      .umeal-cq .cq-correction {
        background:#f4efe4;
        color:#79502F;
      }

      .umeal-cq .cq-button {
        border:0;
        border-radius:7px;
        padding:9px 12px;
        cursor:pointer;
        font-size:12px;
        font-weight:600;
        background:#356B35;
        color:#fff;
        margin:3px;
      }

      .umeal-cq .cq-button.reject {
        background:#713C45;
      }

      .umeal-cq .cq-button.secondary {
        background:#79502F;
      }

      .umeal-cq .cq-button:disabled {
        opacity:.5;
        cursor:not-allowed;
      }

      .umeal-cq .cq-issue {
        margin:5px 0;
        padding:7px 9px;
        border-radius:6px;
        background:#f8f3ed;
        color:#634126;
        font-size:11px;
      }

      .umeal-cq .cq-issue.high {
        background:#f8edef;
        color:#713C45;
      }

      .umeal-cq .cq-issue.low {
        background:#f1f5f9;
        color:#475569;
      }

      .umeal-cq .cq-detail {
        margin-top:8px;
        padding:10px;
        background:#f8fafc;
        border-radius:7px;
        overflow-wrap:anywhere;
      }

      .umeal-cq .cq-detail pre {
        white-space:pre-wrap;
        overflow-wrap:anywhere;
        max-height:300px;
        overflow:auto;
        font-size:11px;
      }

      .umeal-cq .cq-message {
        border-radius:7px;
        padding:12px;
        font-size:13px;
        line-height:1.5;
      }

      .umeal-cq .cq-warning {
        background:#f8f3ed;
        color:#79502F;
      }

      .umeal-cq .cq-success {
        background:#edf5ed;
        color:#356B35;
      }

      .umeal-cq .cq-danger {
        background:#f8edef;
        color:#713C45;
      }

      .umeal-cq .cq-empty {
        padding:22px;
        text-align:center;
        border:1px dashed #cbd5e1;
        border-radius:10px;
        color:#64748b;
        font-size:13px;
      }

      .umeal-cq .cq-pagination {
        display:flex;
        justify-content:space-between;
        align-items:center;
        flex-wrap:wrap;
        gap:10px;
        margin-top:14px;
      }

      @media(max-width:600px) {
        .umeal-cq .cq-card {
          padding:13px;
        }

        .umeal-cq .cq-button {
          width:100%;
        }
      }
    `;

    document.head.appendChild(style);
  }

  /* ============================================================
     8. AFFICHAGE DES LOTS
     ============================================================ */

  function renderBatchOptions() {
    if (!state.batches.length) {
      return `
        <option value="">
          Aucun lot d'importation disponible
        </option>
      `;
    }

    return state.batches.map(batch => `
      <option
        value="${escapeHTML(batch.id)}"
        ${state.currentBatchId === batch.id ? 'selected' : ''}
      >
        ${escapeHTML(batch.fileName || 'Importation sans nom')}
        — ${escapeHTML(batch.rowCount || 0)} ligne(s)
        — ${escapeHTML(formatDate(batch.importedAt))}
      </option>
    `).join('');
  }

  function renderSummary(analysis) {
    if (!analysis) {
      return `
        <div class="cq-card">
          <div class="cq-empty">
            Sélectionnez un lot d'importation.
          </div>
        </div>
      `;
    }

    return `
      <div class="cq-card">
        <div class="cq-title">
          Synthèse du contrôle qualité
        </div>

        <p class="cq-muted">
          Fichier :
          <strong>${escapeHTML(analysis.batch.fileName || 'Non renseigné')}</strong>
          <br>
          Date :
          ${escapeHTML(formatDate(analysis.batch.importedAt))}
          <br>
          Projet :
          ${escapeHTML(analysis.batch.projectId || 'Non associé')}
        </p>

        <div class="cq-grid">

          <div class="cq-stat">
            <span>Lignes importées</span>
            <strong>${analysis.total}</strong>
          </div>

          <div class="cq-stat">
            <span>En attente</span>
            <strong>${analysis.pending}</strong>
          </div>

          <div class="cq-stat">
            <span>Validées</span>
            <strong>${analysis.validated}</strong>
          </div>

          <div class="cq-stat">
            <span>Rejetées</span>
            <strong>${analysis.rejected}</strong>
          </div>

          <div class="cq-stat">
            <span>Corrections demandées</span>
            <strong>${analysis.correctionRequested}</strong>
          </div>

          <div class="cq-stat">
            <span>Lignes avec alertes</span>
            <strong>${analysis.withIssues}</strong>
          </div>

          <div class="cq-stat">
            <span>Doublons potentiels</span>
            <strong>${analysis.duplicateRows}</strong>
          </div>

          <div class="cq-stat">
            <span>Valeurs manquantes</span>
            <strong>${analysis.totalMissing}</strong>
          </div>

        </div>
      </div>
    `;
  }

  /* ============================================================
     9. FILTRAGE ET RECHERCHE
     ============================================================ */

  function getFilteredResults(analysis) {
    if (!analysis) return [];

    let results = analysis.results.slice();

    if (state.currentFilter !== 'all') {
      results = results.filter(
        item => item.status === state.currentFilter
      );
    }

    const search = normalize(state.search);

    if (search) {
      results = results.filter(item => {
        const raw = item.record.rawData || {};

        const values = Object.values(raw)
          .map(value => normalize(value))
          .join(' ');

        return (
          values.includes(search) ||
          normalize(item.record.sourceRow).includes(search) ||
          normalize(item.record.sourceFile).includes(search)
        );
      });
    }

    return results;
  }

  /* ============================================================
     10. ALERTES
     ============================================================ */

  function renderIssues(issues) {
    if (!issues.length) {
      return `
        <span class="cq-status cq-validated">
          Aucune alerte détectée
        </span>
      `;
    }

    return issues.map(issue => `
      <div class="cq-issue ${escapeHTML(issue.severity)}">
        <strong>${escapeHTML(issue.label)}</strong>
        <br>
        ${escapeHTML(issue.description)}
      </div>
    `).join('');
  }

  /* ============================================================
     11. DETAILS ET HISTORIQUE
     ============================================================ */

  function renderRecordDetails(record) {
    const raw = record.rawData || {};

    const history = getRecordHistory(record.id);

    return `
      <details class="cq-detail">

        <summary>
          Consulter les données originales
        </summary>

        <p class="cq-muted">
          Fichier : ${escapeHTML(record.sourceFile || 'Non renseigné')}
          <br>
          Ligne : ${escapeHTML(record.sourceRow || 'Non renseignée')}
          <br>
          Importation : ${escapeHTML(record.importId)}
        </p>

        <pre>${escapeHTML(JSON.stringify(raw, null, 2))}</pre>

      </details>

      <details class="cq-detail">

        <summary>
          Historique des décisions (${history.length})
        </summary>

        ${
          history.length
            ? history.map(item => `
                <div class="cq-issue">

                  <strong>
                    ${escapeHTML(getDecisionLabel(item.decision))}
                  </strong>

                  <br>
                  Date : ${escapeHTML(formatDate(item.reviewedAt))}

                  <br>
                  Auteur : ${escapeHTML(item.reviewedBy || 'Non renseigné')}

                  <br>
                  Motif : ${escapeHTML(item.reason || 'Aucun commentaire')}

                </div>
              `).join('')
            : `
              <p class="cq-muted">
                Aucune décision enregistrée.
              </p>
            `
        }

      </details>
    `;
  }

  /* ============================================================
     12. TABLEAU DES LIGNES
     ============================================================ */

  function renderRecordsTable(analysis) {
    if (!analysis) return '';

    const results = getFilteredResults(analysis);

    const totalPages = Math.max(
      1,
      Math.ceil(results.length / PAGE_SIZE)
    );

    if (state.page > totalPages) {
      state.page = totalPages;
    }

    const start = (state.page - 1) * PAGE_SIZE;

    const pageResults = results.slice(
      start,
      start + PAGE_SIZE
    );

    if (!results.length) {
      return `
        <div class="cq-card">

          <div class="cq-title">
            Lignes à examiner
          </div>

          <div class="cq-empty">
            Aucune ligne ne correspond aux filtres.
          </div>

        </div>
      `;
    }

    const rows = pageResults.map(item => {
      const record = item.record;
      const analysisRow = item.analysis;
      const status = item.status;

      let actions = '';

      if (canReview()) {
        actions = `
          <div>

            ${
              status !== 'validated'
                ? `
                  <button
                    class="cq-button"
                    data-action="validate"
                    data-id="${escapeHTML(record.id)}"
                  >
                    Valider
                  </button>
                `
                : ''
            }

            ${
              status !== 'rejected'
                ? `
                  <button
                    class="cq-button reject"
                    data-action="reject"
                    data-id="${escapeHTML(record.id)}"
                  >
                    Rejeter
                  </button>
                `
                : ''
            }

            ${
              status !== 'correction_requested'
                ? `
                  <button
                    class="cq-button secondary"
                    data-action="correction"
                    data-id="${escapeHTML(record.id)}"
                  >
                    Demander correction
                  </button>
                `
                : ''
            }

          </div>
        `;
      } else {
        actions = `
          <p class="cq-muted">
            Autorisation de validation non disponible.
          </p>
        `;
      }

      return `
        <tr>

          <td>
            ${escapeHTML(record.sourceRow || '—')}
          </td>

          <td>

            <span class="cq-status ${getStatusClass(status)}">
              ${escapeHTML(getStatusLabel(status))}
            </span>

            ${renderRecordDetails(record)}

          </td>

          <td>
            ${analysisRow.completeness.percentage}%

            <div class="cq-muted">
              ${analysisRow.completeness.filled}
              / ${analysisRow.completeness.total}
              champs renseignés
            </div>
          </td>

          <td>
            ${analysisRow.completeness.missing}
          </td>

          <td>
            ${renderIssues(analysisRow.issues)}
          </td>

          <td>
            ${actions}
          </td>

        </tr>
      `;
    }).join('');

    return `
      <div class="cq-card">

        <div class="cq-title">
          Lignes à examiner
        </div>

        <div class="cq-controls">

          <div>

            <label for="cq-filter">
              Filtrer par statut
            </label>

            <select id="cq-filter">

              <option value="all"
                ${state.currentFilter === 'all' ? 'selected' : ''}>
                Tous les statuts
              </option>

              <option value="pending_review"
                ${state.currentFilter === 'pending_review' ? 'selected' : ''}>
                En attente
              </option>

              <option value="validated"
                ${state.currentFilter === 'validated' ? 'selected' : ''}>
                Validées
              </option>

              <option value="rejected"
                ${state.currentFilter === 'rejected' ? 'selected' : ''}>
                Rejetées
              </option>

              <option value="correction_requested"
                ${state.currentFilter === 'correction_requested' ? 'selected' : ''}>
                Corrections demandées
              </option>

            </select>

          </div>

          <div>

            <label for="cq-search">
              Rechercher dans les données
            </label>

            <input
              type="search"
              id="cq-search"
              value="${escapeHTML(state.search)}"
              placeholder="Nom, localité, valeur..."
            />

          </div>

        </div>

        <p class="cq-muted" style="margin-top:12px">
          ${results.length} ligne(s) correspondant aux filtres.
          Affichage de ${start + 1} à
          ${Math.min(start + PAGE_SIZE, results.length)}.
        </p>

        <div class="cq-table-wrap">

          <table>

            <thead>
              <tr>
                <th>Ligne source</th>
                <th>Statut et données</th>
                <th>Complétude</th>
                <th>Manquants</th>
                <th>Alertes qualité</th>
                <th>Décision humaine</th>
              </tr>
            </thead>

            <tbody>
              ${rows}
            </tbody>

          </table>

        </div>

        <div class="cq-pagination">

          <span class="cq-muted">
            Page ${state.page} sur ${totalPages}
          </span>

          <div>

            <button
              class="cq-button"
              data-action="previous"
              ${state.page <= 1 ? 'disabled' : ''}
            >
              Précédent
            </button>

            <button
              class="cq-button"
              data-action="next"
              ${state.page >= totalPages ? 'disabled' : ''}
            >
              Suivant
            </button>

          </div>

        </div>

      </div>
    `;
  }

  /* ============================================================
     13. AFFICHAGE PRINCIPAL
     ============================================================ */

  function drawPage() {
    if (!state.root) return;

    const batch = getBatch(state.currentBatchId);

    const analysis = batch
      ? analyzeBatch(batch.id)
      : null;

    state.root.innerHTML = `

      <div class="cq-card">

        <div class="cq-title">
          Contrôle qualité des fichiers importés
        </div>

        <p class="cq-muted">
          Ce module analyse les fichiers importés depuis
          l'importation universelle de U-MEAL PRO.
          Il identifie les anomalies potentielles et permet
          une décision humaine documentée.
        </p>

        <div class="cq-message cq-success">
          Organisation active :
          <strong>${escapeHTML(getOrganizationName())}</strong>
        </div>

      </div>

      <div class="cq-card">

        <div class="cq-title">
          1. Sélection du lot d'importation
        </div>

        <label for="cq-batch">
          Lot à contrôler
        </label>

        <select id="cq-batch">
          ${renderBatchOptions()}
        </select>

        ${
          state.batches.length
            ? `
              <p class="cq-muted" style="margin-top:10px">
                Seuls les lots de l'organisation active sont affichés.
              </p>
            `
            : `
              <div class="cq-message cq-warning">
                Aucun lot d'importation n'a été trouvé.
                Importez d'abord un fichier depuis le module
                d'importation universelle.
              </div>
            `
        }

      </div>

      ${renderSummary(analysis)}

      ${analysis ? renderRecordsTable(analysis) : ''}

      <div class="cq-card">

        <div class="cq-title">
          Principes de contrôle qualité
        </div>

        <ul class="cq-muted">

          <li>
            Les données originales ne sont jamais modifiées.
          </li>

          <li>
            Les valeurs manquantes ne sont jamais remplacées automatiquement.
          </li>

          <li>
            Les doublons potentiels ne sont jamais supprimés automatiquement.
          </li>

          <li>
            Les alertes automatiques ne constituent pas une décision définitive.
          </li>

          <li>
            La validation, le rejet et la demande de correction
            sont des décisions humaines.
          </li>

          <li>
            Chaque décision est conservée séparément de la donnée originale.
          </li>

        </ul>

      </div>
    `;

    attachEvents();
  }

  /* ============================================================
     14. EVENEMENTS
     ============================================================ */

  function attachEvents() {
    if (!state.root) return;

    const batchSelect = state.root.querySelector('#cq-batch');

    if (batchSelect) {
      batchSelect.addEventListener('change', () => {
        state.currentBatchId = batchSelect.value;
        state.currentFilter = 'all';
        state.search = '';
        state.page = 1;

        drawPage();
      });
    }

    const filterSelect = state.root.querySelector('#cq-filter');

    if (filterSelect) {
      filterSelect.addEventListener('change', () => {
        state.currentFilter = filterSelect.value;
        state.page = 1;

        drawPage();
      });
    }

    const searchInput = state.root.querySelector('#cq-search');

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.search = searchInput.value;
        state.page = 1;

        const position = searchInput.selectionStart;

        drawPage();

        const refreshed = state.root.querySelector('#cq-search');

        if (refreshed) {
          refreshed.focus();

          if (position !== null) {
            refreshed.setSelectionRange(
              position,
              position
            );
          }
        }
      });
    }

    state.root.querySelectorAll('[data-action]').forEach(button => {
      button.addEventListener('click', async () => {
        const action = button.dataset.action;
        const recordId = button.dataset.id;

        if (action === 'previous') {
          state.page = Math.max(1, state.page - 1);
          drawPage();
          return;
        }

        if (action === 'next') {
          state.page += 1;
          drawPage();
          return;
        }

        if (!recordId) return;

        if (action === 'validate') {
          await requestDecision(recordId, 'validate');
        }

        if (action === 'reject') {
          await requestDecision(recordId, 'reject');
        }

        if (action === 'correction') {
          await requestDecision(recordId, 'request_correction');
        }
      });
    });
  }

  /* ============================================================
     15. ACTUALISATION
     ============================================================ */

  async function refreshDataAndRender() {
    await loadQualityData();

    if (
      !state.currentBatchId ||
      !getBatch(state.currentBatchId)
    ) {
      state.currentBatchId = state.batches.length
        ? state.batches[0].id
        : '';
    }

    drawPage();
  }

  /* ============================================================
     16. PAGE DU MODULE
     ============================================================ */

  async function renderControleQualitePage() {
    renderStyles();

    const root = document.createElement('div');

    root.className = 'umeal-cq';

    state.root = root;
    state.loading = true;

    root.innerHTML = `
      <div class="cq-card">
        <div class="cq-title">
          Chargement du contrôle qualité...
        </div>

        <p class="cq-muted">
          Lecture des lots d'importation et des décisions humaines.
        </p>
      </div>
    `;

    try {
      await loadQualityData();

      if (
        !state.currentBatchId ||
        !getBatch(state.currentBatchId)
      ) {
        state.currentBatchId = state.batches.length
          ? state.batches[0].id
          : '';
      }

      drawPage();

    } catch (error) {
      console.error(
        'U-MEAL PRO Contrôle qualité :',
        error
      );

      root.innerHTML = `
        <div class="cq-card">

          <div class="cq-title">
            Contrôle qualité indisponible
          </div>

          <div class="cq-message cq-danger">
            ${escapeHTML(
              error.message ||
              'Une erreur est survenue pendant le chargement.'
            )}
          </div>

        </div>
      `;

    } finally {
      state.loading = false;
    }

    return root;
  }

  /* ============================================================
     17. API PUBLIQUE
     ============================================================ */

  UM.qualityEngine = {

    version: VERSION,

    refresh: loadQualityData,

    analyzeBatch,

    analyzeRow,

    getLatestDecision,

    getEffectiveStatus,

    getRecordHistory,

    saveDecision,

    getOrganizationId

  };

  /* ============================================================
     18. ENREGISTREMENT DE LA PAGE
     ============================================================ */

  UM.pages.controle_qualite = renderControleQualitePage;

  console.info(
    'U-MEAL PRO : module de contrôle qualité ' +
    VERSION +
    ' initialisé.'
  );

})();
