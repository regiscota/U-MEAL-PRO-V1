
/* ============================================================
   U-MEAL PRO
   MOTEUR UNIVERSEL DE CONTROLE QUALITE
   Version 1.0.0

   CONTROLES :
   - Complétude des lignes
   - Valeurs manquantes
   - Lignes entièrement vides
   - Doublons potentiels
   - Cohérence des données disponibles
   - Consultation des données originales

   VALIDATION HUMAINE :
   - Valider une ligne
   - Rejeter une ligne
   - Demander une correction
   - Motiver chaque décision
   - Conserver l'historique des décisions

   PROTECTION :
   - Aucune modification des données originales
   - Aucune suppression automatique
   - Décisions enregistrées séparément
   - Filtrage par organisation active
   - Traçabilité des contrôles

   Compatible :
   - core.js 7.0
   - ui.js 3.0
   - pages.js 5.0
   - importation.js 1.1.0
   ============================================================ */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM || !UM.pages) {
    throw new Error(
      'U-MEAL PRO : core.js et pages.js doivent être chargés avant qualite.js.'
    );
  }

  const MODULE_VERSION = '1.0.0';
  const PAGE_SIZE = 50;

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

    return 'quality_' + Date.now() + '_' +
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

  function normalizeText(value) {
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

  function notify(message, type) {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type || 'info');
    } else {
      alert(message);
    }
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

  function getOrganizationName() {
    const org = getOrganization();

    if (!org) return 'Organisation non définie';

    return org.name ||
      org.nom ||
      org.code ||
      'Organisation active';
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
      pending_review: 'q-status-pending',
      validated: 'q-status-valid',
      rejected: 'q-status-rejected',
      correction_requested: 'q-status-correction'
    };

    return classes[status] || 'q-status-pending';
  }

  function getDecisionLabel(decision) {
    const labels = {
      validate: 'Validation',
      reject: 'Rejet',
      request_correction: 'Demande de correction'
    };

    return labels[decision] || decision;
  }

  /*
   * CHARGEMENT DES DONNEES
   *
   * Les enregistrements sont filtrés par organisation.
   * Les décisions sont des événements séparés.
   */

  async function loadQualityData() {
    if (typeof UM.all !== 'function') {
      throw new Error(
        'La lecture des données locales est indisponible.'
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
        'Impossible de lire les données importées.'
      );
    }

    const organizationRecords = allRecords.filter(
      record =>
        getRecordOrganizationId(record) === organizationId
    );

    state.organizationId = organizationId;

    state.batches = organizationRecords
      .filter(record =>
        record.recordType === 'import_batch' &&
        record.module === 'universal_import'
      )
      .sort((a, b) =>
        new Date(b.importedAt || b.createdAt || 0) -
        new Date(a.importedAt || a.createdAt || 0)
      );

    state.records = organizationRecords.filter(
      record =>
        record.recordType === 'imported_record' &&
        record.module === 'universal_import'
    );

    state.decisions = organizationRecords.filter(
      record =>
        record.recordType === 'quality_decision' &&
        record.module === 'universal_quality'
    );

    /*
     * Si le lot associé n'existe plus, la ligne
     * n'est pas présentée comme un import exploitable.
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

  /*
   * DERNIERE DECISION HUMAINE
   *
   * Les décisions antérieures ne sont jamais supprimées.
   * La dernière décision connue détermine le statut affiché.
   */

  function getLatestDecisionMap() {
    const map = new Map();

    const sorted = state.decisions.slice().sort(
      (a, b) =>
        new Date(a.reviewedAt || a.createdAt || 0) -
        new Date(b.reviewedAt || b.createdAt || 0)
    );

    sorted.forEach(decision => {
      if (!decision.sourceRecordId) return;

      map.set(
        decision.sourceRecordId,
        decision
      );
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

  /*
   * ANALYSE DES LIGNES
   */

  function getBatchRecords(batchId) {
    return state.records.filter(
      record => record.importId === batchId
    );
  }

  function getBatch(batchId) {
    return state.batches.find(
      batch => batch.id === batchId
    ) || null;
  }

  function getRowCompleteness(record, batch) {
    const headers = Array.isArray(batch.headers)
      ? batch.headers
      : Object.keys(record.rawData || {});

    const raw = record.rawData || {};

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
    const headers = Array.isArray(batch.headers)
      ? batch.headers
      : Object.keys(record.rawData || {});

    const raw = record.rawData || {};

    return JSON.stringify(
      headers.map(header =>
        normalizeText(raw[header])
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

    const duplicateMap = new Map();

    signatures.forEach(ids => {
      if (ids.length > 1) {
        ids.forEach(id => {
          duplicateMap.set(id, ids.length);
        });
      }
    });

    return duplicateMap;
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
          ' autre(s) ligne(s) de cet import.'
      });
    }

    /*
     * Le moteur ne suppose pas qu'une valeur manquante
     * équivaut à zéro.
     *
     * Il ne déclare pas une valeur incorrecte uniquement
     * parce qu'elle est inhabituelle.
     */

    const suspiciousWhitespace = Object.keys(raw).filter(
      key => {
        const value = raw[key];

        return typeof value === 'string' &&
          value.length > 0 &&
          value !== value.trim();
      }
    );

    if (suspiciousWhitespace.length > 0) {
      issues.push({
        type: 'whitespace',
        severity: 'low',
        label: 'Espaces à vérifier',
        description:
          suspiciousWhitespace.length +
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

    if (!batch) {
      return null;
    }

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

    const validated = results.filter(
      item => item.status === 'validated'
    ).length;

    const rejected = results.filter(
      item => item.status === 'rejected'
    ).length;

    const correctionRequested = results.filter(
      item =>
        item.status === 'correction_requested'
    ).length;

    const pending = results.filter(
      item => item.status === 'pending_review'
    ).length;

    const withIssues = results.filter(
      item => item.analysis.issueCount > 0
    ).length;

    const totalMissing = results.reduce(
      (sum, item) =>
        sum + item.analysis.completeness.missing,
      0
    );

    return {
      batch,
      results,
      total: results.length,
      validated,
      rejected,
      correctionRequested,
      pending,
      withIssues,
      totalMissing,
      duplicateRows: duplicateMap.size
    };
  }

  /*
   * HISTORIQUE DES DECISIONS
   */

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

  /*
   * CONTROLE DES AUTORISATIONS
   */

  function canReview() {
    if (typeof UM.can !== 'function') {
      return true;
    }

    return UM.can('approve') === true;
  }

  /*
   * ENREGISTREMENT D'UNE DECISION HUMAINE
   *
   * Les données originales ne sont jamais modifiées.
   * Chaque décision constitue un nouvel enregistrement.
   */

  async function saveDecision(record, decision, reason) {
    if (!canReview()) {
      notify(
        'Votre rôle ne permet pas de valider les données.',
        'warning'
      );
      return false;
    }

    if (typeof UM.save !== 'function') {
      throw new Error(
        'Le moteur de sauvegarde est indisponible.'
      );
    }

    const allowedDecisions = [
      'validate',
      'reject',
      'request_correction'
    ];

    if (!allowedDecisions.includes(decision)) {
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

    const user = getUser();
    const now = new Date().toISOString();

    const decisionRecord = {
      id: createId(),

      recordType: 'quality_decision',
      module: 'universal_quality',
      moduleVersion: MODULE_VERSION,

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

      qualitySummary: (() => {
        const analysis = analyzeBatch(record.importId);

        if (!analysis) return null;

        const item = analysis.results.find(
          result => result.record.id === record.id
        );

        if (!item) return null;

        return {
          completeness:
            item.analysis.completeness.percentage,
          missingCount:
            item.analysis.completeness.missing,
          duplicateCount:
            item.analysis.duplicateCount,
          issueCount:
            item.analysis.issueCount
        };
      })(),

      createdAt: now
    };

    await UM.save(
      'records',
      decisionRecord
    );

    if (typeof UM.log === 'function') {
      await UM.log(
        'quality_decision',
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

    const currentStatus = getEffectiveStatus(record);

    if (
      currentStatus === 'validated' &&
      decision === 'validate'
    ) {
      notify(
        'Cette ligne est déjà validée.',
        'info'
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
          ? 'Motif du rejet de cette ligne :'
          : 'Précisez la correction demandée :'
      );

      if (!reason || !reason.trim()) {
        notify(
          'Un motif est nécessaire pour cette décision.',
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
        'Commentaire facultatif sur la validation :'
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
        getDecisionLabel(decision) + '.',
        'success'
      );

      await refreshDataAndRender();
    } catch (error) {
      console.error(
        'U-MEAL PRO Contrôle qualité:',
        error
      );

      notify(
        error.message ||
        'Impossible d’enregistrer la décision.',
        'error'
      );
    }
  }

  /*
   * STYLES
   */

  function renderStyles() {
    if (
      document.getElementById(
        'umeal-quality-styles'
      )
    ) {
      return;
    }

    const style = document.createElement('style');

    style.id = 'umeal-quality-styles';

    style.textContent = `
      .umeal-quality {
        display:flex;
        flex-direction:column;
        gap:16px;
        width:100%;
      }

      .umeal-quality .q-card {
        background:var(--card-bg,#fff);
        border:1px solid var(--border-color,#e5e7eb);
        border-radius:12px;
        padding:18px;
        min-width:0;
      }

      .umeal-quality .q-title {
        font-size:18px;
        font-weight:700;
        color:#356B35;
        margin-bottom:12px;
      }

      .umeal-quality .q-muted {
        font-size:13px;
        line-height:1.6;
        color:var(--muted-color,#64748b);
      }

      .umeal-quality .q-grid {
        display:grid;
        grid-template-columns:repeat(
          auto-fit,
          minmax(145px,1fr)
        );
        gap:12px;
      }

      .umeal-quality .q-stat {
        border:1px solid var(--border-color,#e5e7eb);
        border-radius:10px;
        padding:14px;
        min-width:0;
      }

      .umeal-quality .q-stat span {
        font-size:12px;
        color:var(--muted-color,#64748b);
      }

      .umeal-quality .q-stat strong {
        display:block;
        font-size:24px;
        color:#356B35;
        margin-top:5px;
        overflow-wrap:anywhere;
      }

      .umeal-quality .q-controls {
        display:grid;
        grid-template-columns:repeat(
          auto-fit,
          minmax(190px,1fr)
        );
        gap:12px;
        align-items:end;
      }

      .umeal-quality label {
        display:block;
        font-size:13px;
        font-weight:600;
        margin-bottom:7px;
      }

      .umeal-quality input,
      .umeal-quality select,
      .umeal-quality textarea {
        width:100%;
        min-height:40px;
        border:1px solid #cbd5e1;
        border-radius:8px;
        padding:9px;
        background:var(--input-bg,#fff);
        color:var(--text-color,inherit);
        box-sizing:border-box;
      }

      .umeal-quality .q-actions {
        display:flex;
        flex-wrap:wrap;
        gap:7px;
        margin-top:10px;
      }

      .umeal-quality .q-button {
        border:0;
        border-radius:7px;
        padding:9px 12px;
        cursor:pointer;
        font-size:12px;
        font-weight:600;
        background:#356B35;
        color:#fff;
      }

      .umeal-quality .q-button.secondary {
        background:#79502F;
      }

      .umeal-quality .q-button.reject {
        background:#713C45;
      }

      .umeal-quality .q-button.light {
        background:#e9eee9;
        color:#285328;
      }

      .umeal-quality .q-button:disabled {
        opacity:.5;
        cursor:not-allowed;
      }

      .umeal-quality .q-table-wrap {
        width:100%;
        overflow-x:auto;
      }

      .umeal-quality table {
        width:100%;
        min-width:850px;
        border-collapse:collapse;
        font-size:12px;
      }

      .umeal-quality th,
      .umeal-quality td {
        padding:10px;
        border-bottom:1px solid #e5e7eb;
        text-align:left;
        vertical-align:top;
        overflow-wrap:anywhere;
      }

      .umeal-quality th {
        background:#f1f5f9;
        color:#334155;
        position:sticky;
        top:0;
      }

      .umeal-quality .q-status {
        display:inline-block;
        border-radius:20px;
        padding:5px 9px;
        font-size:11px;
        font-weight:700;
        white-space:nowrap;
      }

      .umeal-quality .q-status-pending {
        background:#f3eee7;
        color:#79502F;
      }

      .umeal-quality .q-status-valid {
        background:#e8f2e8;
        color:#356B35;
      }

      .umeal-quality .q-status-rejected {
        background:#f5e9eb;
        color:#713C45;
      }

      .umeal-quality .q-status-correction {
        background:#f4efe4;
        color:#79502F;
      }

      .umeal-quality .q-warning {
        border-left:4px solid #79502F;
        background:#f8f3ed;
        color:#634126;
        border-radius:6px;
        padding:11px;
        font-size:13px;
        line-height:1.5;
      }

      .umeal-quality .q-success {
        border-left:4px solid #356B35;
        background:#edf5ed;
        color:#285328;
        border-radius:6px;
        padding:11px;
        font-size:13px;
        line-height:1.5;
      }

      .umeal-quality .q-danger {
        border-left:4px solid #713C45;
        background:#f8edef;
        color:#713C45;
        border-radius:6px;
        padding:11px;
        font-size:13px;
        line-height:1.5;
      }

      .umeal-quality .q-issue {
        margin:5px 0;
        padding:7px 9px;
        border-radius:6px;
        background:#f8f3ed;
        color:#634126;
        font-size:11px;
      }

      .umeal-quality .q-issue.high {
        background:#f8edef;
        color:#713C45;
      }

      .umeal-quality .q-issue.low {
        background:#f1f5f9;
        color:#475569;
      }

      .umeal-quality .q-detail {
        margin-top:8px;
        padding:10px;
        background:#f8fafc;
        border-radius:7px;
        overflow-wrap:anywhere;
      }

      .umeal-quality .q-detail pre {
        white-space:pre-wrap;
        overflow-wrap:anywhere;
        max-height:300px;
        overflow:auto;
        font-size:11px;
      }

      .umeal-quality .q-pagination {
        display:flex;
        justify-content:space-between;
        align-items:center;
        flex-wrap:wrap;
        gap:10px;
        margin-top:14px;
      }

      .umeal-quality .q-empty {
        padding:22px;
        text-align:center;
        border:1px dashed #cbd5e1;
        border-radius:10px;
        color:#64748b;
        font-size:13px;
      }

      @media(max-width:600px) {
        .umeal-quality .q-card {
          padding:13px;
        }

        .umeal-quality .q-actions {
          flex-direction:column;
        }

        .umeal-quality .q-button {
          width:100%;
        }
      }
    `;

    document.head.appendChild(style);
  }

  /*
   * AFFICHAGE DES LOTS
   */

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

  function renderBatchSummary(analysis) {
    if (!analysis) {
      return `
        <div class="q-empty">
          Sélectionnez un lot d'importation.
        </div>
      `;
    }

    return `
      <div class="q-card">
        <div class="q-title">
          Synthèse du contrôle qualité
        </div>

        <p class="q-muted">
          Fichier : <strong>${escapeHTML(analysis.batch.fileName || 'Non renseigné')}</strong>
          <br>
          Source : ${escapeHTML(analysis.batch.source || 'Non renseignée')}
          <br>
          Date d'importation : ${escapeHTML(formatDate(analysis.batch.importedAt))}
          <br>
          Projet associé : ${escapeHTML(analysis.batch.projectId || 'Aucun projet associé')}
        </p>

        <div class="q-grid">
          <div class="q-stat">
            <span>Lignes importées</span>
            <strong>${analysis.total}</strong>
          </div>

          <div class="q-stat">
            <span>En attente</span>
            <strong>${analysis.pending}</strong>
          </div>

          <div class="q-stat">
            <span>Validées</span>
            <strong>${analysis.validated}</strong>
          </div>

          <div class="q-stat">
            <span>Rejetées</span>
            <strong>${analysis.rejected}</strong>
          </div>

          <div class="q-stat">
            <span>Corrections demandées</span>
            <strong>${analysis.correctionRequested}</strong>
          </div>

          <div class="q-stat">
            <span>Lignes avec alertes</span>
            <strong>${analysis.withIssues}</strong>
          </div>

          <div class="q-stat">
            <span>Doublons potentiels</span>
            <strong>${analysis.duplicateRows}</strong>
          </div>

          <div class="q-stat">
            <span>Valeurs manquantes</span>
            <strong>${analysis.totalMissing}</strong>
          </div>
        </div>
      </div>
    `;
  }

  /*
   * FILTRAGE ET RECHERCHE
   */

  function getFilteredResults(analysis) {
    if (!analysis) return [];

    let results = analysis.results.slice();

    if (state.currentFilter !== 'all') {
      results = results.filter(
        item => item.status === state.currentFilter
      );
    }

    const search = normalizeText(state.search);

    if (search) {
      results = results.filter(item => {
        const raw = item.record.rawData || {};

        const values = Object.values(raw)
          .map(value => normalizeText(value))
          .join(' ');

        return (
          values.includes(search) ||
          normalizeText(item.record.sourceRow).includes(search) ||
          normalizeText(item.record.sourceFile).includes(search)
        );
      });
    }

    return results;
  }

  /*
   * AFFICHAGE DES ANOMALIES
   */

  function renderIssues(issues) {
    if (!issues.length) {
      return `
        <span class="q-status q-status-valid">
          Aucune alerte simple
        </span>
      `;
    }

    return issues.map(issue => `
      <div class="q-issue ${escapeHTML(issue.severity)}">
        <strong>${escapeHTML(issue.label)}</strong>
        <br>
        ${escapeHTML(issue.description)}
      </div>
    `).join('');
  }

  /*
   * DETAIL ET HISTORIQUE D'UNE LIGNE
   */

  function renderRecordDetails(record) {
    const raw = record.rawData || {};

    const history = getRecordHistory(record.id);

    const rawJSON = JSON.stringify(
      raw,
      null,
      2
    );

    return `
      <details class="q-detail">
        <summary>
          Consulter les données originales
        </summary>

        <p class="q-muted">
          Ligne source : ${escapeHTML(record.sourceRow || 'Non renseignée')}
          <br>
          Fichier : ${escapeHTML(record.sourceFile || 'Non renseigné')}
          <br>
          Importation : ${escapeHTML(record.importId)}
        </p>

        <pre>${escapeHTML(rawJSON)}</pre>
      </details>

      <details class="q-detail">
        <summary>
          Historique des décisions (${history.length})
        </summary>

        ${
          history.length
            ? history.map(item => `
                <div class="q-issue">
                  <strong>${escapeHTML(getDecisionLabel(item.decision))}</strong>
                  <br>
                  Date : ${escapeHTML(formatDate(item.reviewedAt))}
                  <br>
                  Auteur : ${escapeHTML(item.reviewedBy || 'Non renseigné')}
                  <br>
                  Motif : ${escapeHTML(item.reason || 'Aucun commentaire')}
                </div>
              `).join('')
            : `
              <p class="q-muted">
                Aucune décision humaine enregistrée.
              </p>
            `
        }
      </details>
    `;
  }

  /*
   * AFFICHAGE DU TABLEAU DES LIGNES
   */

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
        <div class="q-card">
          <div class="q-title">
            Lignes à examiner
          </div>

          <div class="q-empty">
            Aucune ligne ne correspond aux filtres sélectionnés.
          </div>
        </div>
      `;
    }

    const rows = pageResults.map(item => {
      const record = item.record;
      const rowAnalysis = item.analysis;
      const status = item.status;

      const actions = canReview()
        ? `
          <div class="q-actions">
            ${
              status !== 'validated'
                ? `
                  <button
                    class="q-button"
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
                    class="q-button reject"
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
                    class="q-button secondary"
                    data-action="correction"
                    data-id="${escapeHTML(record.id)}"
                  >
                    Demander correction
                  </button>
                `
                : ''
            }
          </div>
        `
        : `
          <p class="q-muted">
            Vous ne disposez pas de l'autorisation de validation.
          </p>
        `;

      return `
        <tr>
          <td>
            ${escapeHTML(record.sourceRow || '—')}
          </td>

          <td>
            <span class="q-status ${getStatusClass(status)}">
              ${escapeHTML(getStatusLabel(status))}
            </span>

            ${renderRecordDetails(record)}
          </td>

          <td>
            ${rowAnalysis.completeness.percentage}%
            <div class="q-muted">
              ${rowAnalysis.completeness.filled}
              / ${rowAnalysis.completeness.total}
              champs renseignés
            </div>
          </td>

          <td>
            ${rowAnalysis.completeness.missing}
          </td>

          <td>
            ${renderIssues(rowAnalysis.issues)}
          </td>

          <td>
            ${actions}
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="q-card">
        <div class="q-title">
          Lignes à examiner
        </div>

        <div class="q-controls">
          <div>
            <label for="q-filter">
              Filtrer par statut
            </label>

            <select id="q-filter">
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
            <label for="q-search">
              Rechercher dans les données
            </label>

            <input
              type="search"
              id="q-search"
              value="${escapeHTML(state.search)}"
              placeholder="Nom, localité, valeur..."
            />
          </div>
        </div>

        <p class="q-muted" style="margin-top:12px">
          ${results.length} ligne(s) correspondant aux filtres.
          Affichage de ${start + 1} à
          ${Math.min(start + PAGE_SIZE, results.length)}.
        </p>

        <div class="q-table-wrap">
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

        <div class="q-pagination">
          <span class="q-muted">
            Page ${state.page} sur ${totalPages}
          </span>

          <div class="q-actions">
            <button
              class="q-button light"
              data-action="previous"
              ${state.page <= 1 ? 'disabled' : ''}
            >
              Précédent
            </button>

            <button
              class="q-button light"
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

  /*
   * VUE PRINCIPALE
   */

  function drawPage() {
    if (!state.root) return;

    const batch = getBatch(state.currentBatchId);

    const analysis = batch
      ? analyzeBatch(batch.id)
      : null;

    state.root.innerHTML = `
      <div class="q-card">
        <div class="q-title">
          Moteur universel de contrôle qualité
        </div>

        <p class="q-muted">
          Ce module examine les données importées,
          identifie les problèmes potentiels et permet
          une décision humaine documentée.
          Les données originales ne sont jamais modifiées
          par les contrôles automatiques.
        </p>

        <div class="q-success" style="margin-top:12px">
          Organisation active :
          <strong>${escapeHTML(getOrganizationName())}</strong>
        </div>
      </div>

      <div class="q-card">
        <div class="q-title">
          1. Sélection du lot d'importation
        </div>

        <label for="q-batch">
          Lot à contrôler
        </label>

        <select id="q-batch">
          ${renderBatchOptions()}
        </select>

        ${
          state.batches.length
            ? `
              <p class="q-muted" style="margin-top:10px">
                Les lots sont affichés uniquement pour
                l'organisation active.
              </p>
            `
            : `
              <div class="q-warning" style="margin-top:10px">
                Aucun lot d'importation n'a été trouvé
                pour cette organisation.
                Importez d'abord un fichier depuis le module
                d'importation.
              </div>
            `
        }
      </div>

      ${renderBatchSummary(analysis)}

      ${
        analysis
          ? renderRecordsTable(analysis)
          : ''
      }

      <div class="q-card">
        <div class="q-title">
          Principes de contrôle qualité
        </div>

        <ul class="q-muted">
          <li>
            Les valeurs manquantes sont signalées,
            jamais remplacées automatiquement par zéro.
          </li>

          <li>
            Les doublons sont considérés comme potentiels :
            aucune ligne n'est supprimée automatiquement.
          </li>

          <li>
            Une alerte automatique ne signifie pas
            nécessairement que la donnée est fausse.
          </li>

          <li>
            La validation, le rejet et les demandes
            de correction sont des décisions humaines.
          </li>

          <li>
            Chaque décision est enregistrée séparément
            des données originales.
          </li>

          <li>
            Les décisions sont conservées dans IndexedDB
            sur cet appareil.
          </li>

          <li>
            Les données validées ne sont pas encore
            automatiquement intégrées aux indicateurs.
          </li>
        </ul>
      </div>
    `;

    attachEvents();
  }

  /*
   * EVENEMENTS DE L'INTERFACE
   */

  function attachEvents() {
    if (!state.root) return;

    const batchSelect = state.root.querySelector(
      '#q-batch'
    );

    if (batchSelect) {
      batchSelect.addEventListener(
        'change',
        () => {
          state.currentBatchId = batchSelect.value;
          state.currentFilter = 'all';
          state.search = '';
          state.page = 1;

          drawPage();
        }
      );
    }

    const filterSelect = state.root.querySelector(
      '#q-filter'
    );

    if (filterSelect) {
      filterSelect.addEventListener(
        'change',
        () => {
          state.currentFilter = filterSelect.value;
          state.page = 1;

          drawPage();
        }
      );
    }

    const searchInput = state.root.querySelector(
      '#q-search'
    );

    if (searchInput) {
      searchInput.addEventListener(
        'input',
        () => {
          state.search = searchInput.value;
          state.page = 1;

          const position = searchInput.selectionStart;

          drawPage();

          const refreshedInput =
            state.root.querySelector('#q-search');

          if (refreshedInput) {
            refreshedInput.focus();

            if (position !== null) {
              refreshedInput.setSelectionRange(
                position,
                position
              );
            }
          }
        }
      );
    }

    state.root.querySelectorAll(
      '[data-action]'
    ).forEach(button => {
      button.addEventListener(
        'click',
        async () => {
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
            await requestDecision(
              recordId,
              'validate'
            );
          }

          if (action === 'reject') {
            await requestDecision(
              recordId,
              'reject'
            );
          }

          if (action === 'correction') {
            await requestDecision(
              recordId,
              'request_correction'
            );
          }
        }
      );
    });
  }

  /*
   * ACTUALISATION DES DONNEES
   */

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

  /*
   * PAGE U-MEAL PRO
   */

  async function renderQualityPage() {
    renderStyles();

    const root = document.createElement('div');

    root.className = 'umeal-quality';

    state.root = root;
    state.loading = true;

    root.innerHTML = `
      <div class="q-card">
        <div class="q-title">
          Chargement du contrôle qualité...
        </div>

        <p class="q-muted">
          Lecture des lots d'importation et des décisions
          de contrôle de l'organisation active.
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
        'U-MEAL PRO chargement qualité:',
        error
      );

      root.innerHTML = `
        <div class="q-card">
          <div class="q-title">
            Contrôle qualité indisponible
          </div>

          <div class="q-danger">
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

  /*
   * API PUBLIQUE DU MODULE
   */

  UM.qualityEngine = {
    version: MODULE_VERSION,

    refresh: loadQualityData,

    analyzeBatch,

    analyzeRow,

    getLatestDecision,

    getEffectiveStatus,

    getRecordHistory,

    saveDecision,

    getOrganizationId
  };

  /*
   * ENREGISTREMENT DE LA PAGE
   */

  UM.pages.qualite = renderQualityPage;

  console.info(
    'U-MEAL PRO : moteur universel de contrôle qualité ' +
    MODULE_VERSION + ' initialisé.'
  );

})();
