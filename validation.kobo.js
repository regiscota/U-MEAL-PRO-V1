/* ============================================================
   U-MEAL PRO V1
   MODULE : VALIDATION UNIVERSELLE DES SOUMISSIONS KOBO
   Fichier : validation.kobo.js
   Version : 1.1.0

   CORRECTIONS :
   - Historique des décisions humaines avec responsable et commentaire.
   - Chargement du nom du responsable depuis profiles.full_name.
   - Affichage de l'identifiant Kobo et de l'identifiant interne.
   - Conservation des décisions successives.
   - Actualisation de l'historique après une décision humaine.
   - Boutons de décision humaine modernisés.
   - Conservation des fonctionnalités Supabase.
   - Conservation des données brutes.
   - Aucun accès direct en écriture aux décisions.
   ============================================================ */

(function () {
  'use strict';

  window.UM = window.UM || {};

  const UM = window.UM;

  UM.pages = UM.pages || {};

  const VERSION = '1.1.0';

  const TABLES = {
    SOURCES: 'data_import_sources',
    RECORDS: 'data_import_records',
    RULES: 'data_validation_rules',
    DECISIONS: 'data_validation_decisions'
  };

  const RPC = {
    SAVE: 'save_data_validation_result',
    REVIEW: 'review_data_validation_record'
  };

  const PAGE_SIZE = 500;

  const AUTO_STATUS = {
    PASSED: 'passed',
    WARNINGS: 'warnings',
    BLOCKED: 'blocked'
  };

  const REVIEW_STATUS = {
    PENDING: 'pending_review',
    VALIDATED: 'validated',
    REJECTED: 'rejected',
    CORRECTION: 'correction_requested'
  };

  const state = {
    organizationId: null,
    sources: [],
    records: [],
    rules: [],
    decisions: [],
    history: [],
    historyProfiles: {},
    selectedSource: 'all',
    selectedStatus: 'all',
    loading: false,
    initialized: false,
    container: null,
    reviewing: false
  };

  /* =========================================================
     STYLES DU MODULE
     ========================================================= */

  function injectStyles() {
    if (document.getElementById('umeal-validation-kobo-styles')) {
      return;
    }

    const style = document.createElement('style');

    style.id = 'umeal-validation-kobo-styles';

    style.textContent = `

      .umeal-validation-module {
        width: 100%;
        color: #263238;
      }

      .umeal-validation-module *,
      .umeal-validation-module *::before,
      .umeal-validation-module *::after {
        box-sizing: border-box;
      }

      /* EN-TETE */

      .umeal-validation-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 22px;
      }

      .umeal-validation-header h2 {
        margin: 0 0 8px;
        font-size: 22px;
        font-weight: 700;
        color: #356B35;
      }

      .umeal-validation-header p {
        margin: 0 0 6px;
        color: #64748b;
        line-height: 1.5;
      }

      .umeal-validation-header small {
        color: #94a3b8;
      }

      /* STATISTIQUES */

      .umeal-validation-stats {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 14px;
        margin-bottom: 22px;
      }

      .umeal-validation-stat {
        padding: 18px;
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 12px;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
      }

      .umeal-validation-stat strong {
        display: block;
        margin-bottom: 5px;
        font-size: 25px;
        color: #356B35;
      }

      .umeal-validation-stat span {
        color: #64748b;
        font-size: 13px;
      }

      /* BARRE DE FILTRES */

      .umeal-validation-toolbar {
        display: flex;
        align-items: end;
        flex-wrap: wrap;
        gap: 12px;
        padding: 16px;
        margin-bottom: 18px;
        background: #f8fafc;
        border: 1px solid #e5e7eb;
        border-radius: 12px;
      }

      .umeal-validation-toolbar label {
        display: flex;
        flex-direction: column;
        gap: 7px;
        min-width: 170px;
        flex: 1;
        color: #475569;
        font-size: 13px;
        font-weight: 600;
      }

      .umeal-validation-toolbar select {
        width: 100%;
        min-height: 42px;
        padding: 9px 12px;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        background: #fff;
        color: #334155;
        font-size: 14px;
      }

      /* BOUTONS GENERAUX */

      .umeal-validation-module button {
        font-family: inherit;
        cursor: pointer;
        transition:
          background-color 0.2s ease,
          border-color 0.2s ease,
          box-shadow 0.2s ease,
          transform 0.2s ease;
      }

      .umeal-validation-header button,
      .umeal-validation-toolbar > button {
        min-height: 42px;
        padding: 10px 16px;
        border: 0;
        border-radius: 8px;
        background: #356B35;
        color: #fff;
        font-size: 13px;
        font-weight: 700;
      }

      .umeal-validation-header button:hover,
      .umeal-validation-toolbar > button:hover {
        background: #28552a;
        box-shadow: 0 3px 8px rgba(53, 107, 53, 0.2);
      }

      /* CARTES DES SOUMISSIONS */

      .umeal-validation-summary {
        margin: 12px 0;
        color: #64748b;
        font-size: 13px;
      }

      .umeal-validation-records {
        display: grid;
        gap: 16px;
      }

      .umeal-validation-card {
        padding: 18px;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
      }

      .umeal-validation-card-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 16px;
      }

      .umeal-validation-card-header strong {
        display: block;
        margin-bottom: 6px;
        color: #263238;
        font-size: 15px;
      }

      .umeal-validation-card-header small {
        color: #64748b;
        overflow-wrap: anywhere;
      }

      .umeal-validation-badge {
        display: inline-flex;
        align-items: center;
        padding: 6px 12px;
        border-radius: 20px;
        background: #dcfce7;
        color: #166534;
        font-size: 12px;
        font-weight: 700;
      }

      /* INFORMATIONS */

      .umeal-validation-details {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
        padding: 14px;
        background: #f8fafc;
        border-radius: 9px;
      }

      .umeal-validation-details > div {
        min-width: 0;
      }

      .umeal-validation-details span {
        display: block;
        margin-bottom: 5px;
        color: #64748b;
        font-size: 12px;
      }

      .umeal-validation-details strong {
        display: block;
        color: #334155;
        font-size: 13px;
        overflow-wrap: anywhere;
      }

      /* ANOMALIES */

      .umeal-validation-findings {
        margin-top: 14px;
        padding: 12px;
        background: #fff7ed;
        border: 1px solid #fed7aa;
        border-radius: 9px;
      }

      .umeal-validation-findings summary {
        cursor: pointer;
        color: #9a3412;
        font-size: 13px;
        font-weight: 700;
      }

      .umeal-validation-finding {
        margin-top: 12px;
        padding: 12px;
        background: #fff;
        border-radius: 7px;
        border: 1px solid #fed7aa;
      }

      .umeal-validation-finding strong {
        color: #9a3412;
        font-size: 13px;
      }

      .umeal-validation-finding p {
        margin: 7px 0;
        color: #475569;
        font-size: 13px;
      }

      .umeal-validation-finding small {
        color: #64748b;
      }

      /* ACTIONS : BOUTONS DE DECISION */

      .umeal-validation-actions {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 18px;
        padding-top: 15px;
        border-top: 1px solid #edf0f2;
      }

      .umeal-validation-actions button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        min-height: 42px;
        padding: 10px 17px;
        border: 1px solid transparent;
        border-radius: 8px;
        color: #fff;
        font-size: 13px;
        font-weight: 700;
        line-height: 1.2;
        white-space: nowrap;
      }

      /* VALIDER : VERT */

      .umeal-validation-actions .uv-btn-validate {
        background: #356B35;
        border-color: #356B35;
      }

      .umeal-validation-actions .uv-btn-validate:hover {
        background: #28552a;
        border-color: #28552a;
        box-shadow: 0 3px 9px rgba(53, 107, 53, 0.22);
        transform: translateY(-1px);
      }

      /* REJETER : BORDEAUX */

      .umeal-validation-actions .uv-btn-reject {
        background: #713C45;
        border-color: #713C45;
      }

      .umeal-validation-actions .uv-btn-reject:hover {
        background: #592e36;
        border-color: #592e36;
        box-shadow: 0 3px 9px rgba(113, 60, 69, 0.22);
        transform: translateY(-1px);
      }

      /* CORRECTION : BRUN */

      .umeal-validation-actions .uv-btn-correction {
        background: #79502F;
        border-color: #79502F;
      }

      .umeal-validation-actions .uv-btn-correction:hover {
        background: #604025;
        border-color: #604025;
        box-shadow: 0 3px 9px rgba(121, 80, 47, 0.22);
        transform: translateY(-1px);
      }

      /* CONTROLE AUTOMATIQUE */

      .umeal-validation-actions .uv-btn-check {
        background: #356B35;
        border-color: #356B35;
      }

      .umeal-validation-actions .uv-btn-check:hover {
        background: #28552a;
      }

      /* ETAT DESACTIVE */

      .umeal-validation-actions button:disabled,
      .umeal-validation-module button:disabled {
        opacity: 0.55;
        cursor: not-allowed;
        transform: none;
        box-shadow: none;
      }

      .umeal-validation-actions .uv-btn-processing {
        opacity: 0.65;
        cursor: wait;
      }

      .umeal-validation-actions > span {
        color: #64748b;
        font-size: 13px;
        font-weight: 600;
      }

      /* MESSAGE */

      .umeal-validation-message {
        margin-top: 16px;
        padding: 0;
        border-radius: 8px;
        font-size: 13px;
      }

      .umeal-validation-message:not(:empty) {
        padding: 12px 14px;
      }

      .umeal-validation-message[data-type="success"] {
        background: #dcfce7;
        color: #166534;
      }

      .umeal-validation-message[data-type="error"] {
        background: #fee2e2;
        color: #991b1b;
      }

      .umeal-validation-message[data-type="warning"] {
        background: #fef3c7;
        color: #92400e;
      }

      .umeal-validation-message[data-type="info"] {
        background: #eff6ff;
        color: #1d4ed8;
      }

      /* HISTORIQUE DES DECISIONS HUMAINES */

      .umeal-validation-history {
        margin-top: 28px;
        padding: 18px;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
      }

      .umeal-validation-history h3 {
        margin: 0 0 7px;
        color: #356B35;
        font-size: 18px;
      }

      .umeal-validation-history-intro {
        margin: 0 0 15px;
        color: #64748b;
        font-size: 13px;
        line-height: 1.5;
      }

      .umeal-validation-history-list {
        display: grid;
        gap: 12px;
      }

      .umeal-validation-history-item {
        padding: 14px;
        border: 1px solid #e5e7eb;
        border-left: 4px solid #356B35;
        border-radius: 9px;
        background: #f8fafc;
        min-width: 0;
      }

      .umeal-validation-history-item[data-status="rejected"] {
        border-left-color: #713C45;
      }

      .umeal-validation-history-item[data-status="correction_requested"] {
        border-left-color: #79502F;
      }

      .umeal-validation-history-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 10px;
      }

      .umeal-validation-history-head strong {
        color: #263238;
        font-size: 14px;
      }

      .umeal-validation-history-head small,
      .umeal-validation-history-item small {
        color: #64748b;
        overflow-wrap: anywhere;
      }

      .umeal-validation-history-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }

      .umeal-validation-history-grid span {
        display: block;
        margin-bottom: 4px;
        color: #64748b;
        font-size: 11px;
      }

      .umeal-validation-history-grid strong {
        display: block;
        color: #334155;
        font-size: 13px;
        overflow-wrap: anywhere;
      }

      .umeal-validation-history-comment {
        margin-top: 11px;
        padding: 10px;
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 7px;
        color: #475569;
        font-size: 13px;
        overflow-wrap: anywhere;
      }

      .umeal-validation-history-empty {
        padding: 14px;
        color: #64748b;
        background: #f8fafc;
        border-radius: 8px;
        font-size: 13px;
      }

      /* RESPONSIVE TELEPHONE */

      @media (max-width: 700px) {

        .umeal-validation-stats {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 9px;
        }

        .umeal-validation-stat {
          padding: 13px;
        }

        .umeal-validation-stat strong {
          font-size: 21px;
        }

        .umeal-validation-toolbar {
          align-items: stretch;
          flex-direction: column;
        }

        .umeal-validation-toolbar label {
          min-width: 100%;
        }

        .umeal-validation-toolbar > button {
          width: 100%;
        }

        .umeal-validation-details {
          grid-template-columns: 1fr;
        }

        .umeal-validation-actions {
          display: grid;
          grid-template-columns: 1fr;
          gap: 9px;
        }

        .umeal-validation-actions button {
          width: 100%;
          min-height: 45px;
          white-space: normal;
        }

        .umeal-validation-header {
          align-items: stretch;
          flex-direction: column;
        }

        .umeal-validation-header button {
          width: 100%;
        }

        .umeal-validation-card {
          padding: 13px;
        }

        .umeal-validation-history {
          padding: 13px;
        }

        .umeal-validation-history-grid {
          grid-template-columns: 1fr;
        }
      }

      @media (max-width: 360px) {

        .umeal-validation-stats {
          grid-template-columns: 1fr;
        }

      }

    `;

    document.head.appendChild(style);
  }

  /* =========================================================
     OUTILS GENERAUX
     ========================================================= */

  function getClient() {
    let client = null;

    if (typeof UM.getSupabase === 'function') {
      client = UM.getSupabase();
    }

    if (!client && typeof UM.supabase === 'function') {
      client = UM.supabase();
    }

    if (!client) {
      throw new Error(
        'Client Supabase indisponible. Vérifiez core.js.'
      );
    }

    return client;
  }

  function getOrganization() {
    let organization = null;

    if (typeof UM.requireOrganization === 'function') {
      organization = UM.requireOrganization();
    }

    if (!organization && typeof UM.organization === 'function') {
      organization = UM.organization();
    }

    if (!organization && typeof UM.org === 'function') {
      organization = UM.org();
    }

    if (!organization) {
      organization = UM.state?.organization || null;
    }

    const id =
      organization?.id ||
      organization?.orgId ||
      organization?.organization_id ||
      UM.state?.organization?.id ||
      UM.state?.organization?.orgId ||
      null;

    if (!id) {
      throw new Error(
        'Aucune organisation active. Sélectionnez une organisation avant de continuer.'
      );
    }

    return {
      ...organization,
      id: id
    };
  }

  function getOrganizationId() {
    return getOrganization().id;
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(
      /[&<>"']/g,
      function (character) {
        return {
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#039;'
        }[character];
      }
    );
  }

  function notify(message, type) {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type || 'info');
      return;
    }

    if (typeof UM.notify === 'function') {
      UM.notify(message, type || 'info');
      return;
    }

    console.log('[U-MEAL VALIDATION]', message);
  }

  function getError(error) {
    if (typeof UM.errorMessage === 'function') {
      return UM.errorMessage(error);
    }

    return error?.message || String(error);
  }

  function isEmpty(value) {
    return (
      value === null ||
      value === undefined ||
      (
        typeof value === 'string' &&
        value.trim() === ''
      )
    );
  }

  function getValue(object, path) {
    if (!path) return undefined;

    return String(path)
      .split('.')
      .reduce(function (current, key) {
        if (
          current === null ||
          current === undefined
        ) {
          return undefined;
        }

        return current[key];
      }, object);
  }

  function normalizeNumber(value) {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : null;
    }

    if (typeof value !== 'string') {
      return null;
    }

    const normalized = value
      .trim()
      .replace(/\s/g, '')
      .replace(',', '.');

    if (!normalized) return null;

    const number = Number(normalized);

    return Number.isFinite(number)
      ? number
      : null;
  }

  function ruleSeverity(rule) {
    const severity = String(
      rule.severity || 'warning'
    ).toLowerCase();

    return [
      'error',
      'critical',
      'blocker',
      'blocking'
    ].includes(severity)
      ? 'blocking'
      : 'warning';
  }

  /* =========================================================
     CHARGEMENT DES DONNEES
     ========================================================= */

  async function loadAllPages(queryBuilder) {
    const results = [];

    let start = 0;

    while (true) {
      const end = start + PAGE_SIZE - 1;

      const { data, error } = await queryBuilder
        .range(start, end);

      if (error) throw error;

      const rows = data || [];

      results.push(...rows);

      if (rows.length < PAGE_SIZE) {
        break;
      }

      start += PAGE_SIZE;
    }

    return results;
  }

  async function loadSources() {
    const db = getClient();

    const { data, error } = await db
      .from(TABLES.SOURCES)
      .select(
        'id, organization_id, project_id, source_name, source_type, description, server_url, asset_uid, form_name, active, configuration'
      )
      .eq('organization_id', state.organizationId)
      .eq('active', true)
      .order('source_name');

    if (error) throw error;

    state.sources = (data || []).filter(function (source) {
      return String(source.source_type || '')
        .toLowerCase()
        .includes('kobo');
    });
  }

  async function loadRules() {
    const db = getClient();

    const { data, error } = await db
      .from(TABLES.RULES)
      .select(
        'id, organization_id, project_id, source_id, rule_code, rule_name, description, field_path, rule_type, severity, conditions, parameters, applies_to, enabled, rule_version'
      )
      .eq('organization_id', state.organizationId)
      .eq('enabled', true)
      .order('rule_code');

    if (error) throw error;

    state.rules = data || [];
  }

  async function loadRecords() {
    const db = getClient();

    const sourceIds = state.sources.map(function (source) {
      return source.id;
    });

    if (!sourceIds.length) {
      state.records = [];
      return;
    }

    state.records = await loadAllPages(
      db
        .from(TABLES.RECORDS)
        .select(
          'id, organization_id, batch_id, source_record_id, record_hash, target_table, target_record_id, processing_status, raw_data, validation_errors, processing_notes, processed_at, created_at, source_id'
        )
        .eq('organization_id', state.organizationId)
        .in('source_id', sourceIds)
        .order('created_at', { ascending: false })
    );
  }

  async function loadDecisions() {
    const db = getClient();

    const recordIds = state.records.map(function (record) {
      return record.id;
    });

    if (!recordIds.length) {
      state.decisions = [];
      return;
    }

    const decisions = [];

    for (
      let index = 0;
      index < recordIds.length;
      index += 100
    ) {
      const group = recordIds.slice(index, index + 100);

      const { data, error } = await db
        .from(TABLES.DECISIONS)
        .select(
          'id, organization_id, record_id, auto_status, review_status, findings, summary, rules_version, checked_at, reviewer_id, reviewed_at, review_note, override_reason, override_by'
        )
        .eq('organization_id', state.organizationId)
        .in('record_id', group);

      if (error) throw error;

      decisions.push(...(data || []));
    }

    state.decisions = decisions;
  }

  /* =========================================================
     HISTORIQUE DES DECISIONS HUMAINES
     ========================================================= */

  async function loadHistory() {
    const db = getClient();

    state.history = [];
    state.historyProfiles = {};

    const history = await loadAllPages(
      db
        .from('data_validation_history')
        .select(
          'id, organization_id, decision_id, record_id, event_type, previous_auto_status, new_auto_status, previous_review_status, new_review_status, actor_id, comment, event_data, created_at'
        )
        .eq('organization_id', state.organizationId)
        .eq('event_type', 'review_decision')
        .order('created_at', { ascending: false })
    );

    state.history = history;

    const actorIds = Array.from(new Set(
      history
        .map(function (item) {
          return item.actor_id;
        })
        .filter(Boolean)
    ));

    if (!actorIds.length) return;

    const profiles = [];

    for (let index = 0; index < actorIds.length; index += 100) {
      const group = actorIds.slice(index, index + 100);

      try {
        const { data, error } = await db
          .from('profiles')
          .select('id, full_name')
          .in('id', group);

        if (error) throw error;

        profiles.push(...(data || []));

      } catch (error) {
        console.warn(
          '[U-MEAL VALIDATION] Profils des responsables indisponibles :',
          error
        );
      }
    }

    profiles.forEach(function (profile) {
      state.historyProfiles[profile.id] =
        profile.full_name || profile.id;
    });
  }

  async function refreshData() {
    if (state.loading) return false;

    state.loading = true;

    try {
      state.organizationId = getOrganizationId();

      await loadSources();
      await loadRules();
      await loadRecords();
      await loadDecisions();
      await loadHistory();

      state.initialized = true;

      return true;

    } finally {
      state.loading = false;
    }
  }

  /* =========================================================
     APPLICATION DES REGLES
     ========================================================= */

  function appliesToSource(rule, source) {
    if (!source) return false;

    if (
      rule.source_id &&
      rule.source_id !== source.id
    ) {
      return false;
    }

    if (
      rule.project_id &&
      rule.project_id !== source.project_id
    ) {
      return false;
    }

    const scope = rule.applies_to || {};

    if (
      scope.source_id &&
      scope.source_id !== source.id
    ) {
      return false;
    }

    if (
      scope.project_id &&
      scope.project_id !== source.project_id
    ) {
      return false;
    }

    if (
      scope.source_type &&
      scope.source_type !== source.source_type
    ) {
      return false;
    }

    if (
      scope.form_name &&
      scope.form_name !== source.form_name
    ) {
      return false;
    }

    return true;
  }

  function compareCondition(value, condition) {
    const operator = String(
      condition.operator || condition.op || 'equals'
    ).toLowerCase();

    const expected =
      condition.value !== undefined
        ? condition.value
        : condition.expected;

    switch (operator) {
      case 'equals':
      case 'eq':
        return value === expected;

      case 'not_equals':
      case 'neq':
        return value !== expected;

      case 'greater_than':
      case 'gt':
        return Number(value) > Number(expected);

      case 'greater_or_equal':
      case 'gte':
        return Number(value) >= Number(expected);

      case 'less_than':
      case 'lt':
        return Number(value) < Number(expected);

      case 'less_or_equal':
      case 'lte':
        return Number(value) <= Number(expected);

      case 'contains':
        return Array.isArray(value)
          ? value.includes(expected)
          : String(value ?? '').includes(String(expected));

      case 'in':
        return Array.isArray(expected) &&
          expected.includes(value);

      case 'not_in':
        return Array.isArray(expected) &&
          !expected.includes(value);

      default:
        throw new Error(
          'Opérateur de comparaison non pris en charge : ' +
          operator
        );
    }
  }

  function evaluateRule(rule, rawData) {
    const parameters = rule.parameters || {};
    const conditions = rule.conditions || {};

    const field = rule.field_path;

    const value = getValue(rawData, field);

    const type = String(
      rule.rule_type || ''
    ).toLowerCase();

    const finding = {
      rule_id: rule.id,
      rule_code: rule.rule_code,
      rule_name: rule.rule_name,
      field_path: field,
      rule_type: rule.rule_type,
      severity: rule.severity,
      message: rule.description || rule.rule_name,
      actual_value: value === undefined
        ? null
        : value,
      expected_value: null
    };

    let failed = false;

    switch (type) {

      case 'required':
      case 'not_empty':
      case 'mandatory':

        failed = isEmpty(value);

        finding.expected_value = 'Valeur obligatoire';

        break;

      case 'numeric':
      case 'number':

        failed =
          !isEmpty(value) &&
          normalizeNumber(value) === null;

        finding.expected_value = 'Valeur numérique';

        break;

      case 'min':
      case 'minimum':
      case 'min_value': {

        const minimum =
          parameters.minimum ??
          parameters.min ??
          parameters.value;

        if (minimum === undefined) {
          throw new Error(
            'Valeur minimale absente pour la règle ' +
            rule.rule_code
          );
        }

        finding.expected_value = minimum;

        const number = normalizeNumber(value);

        failed =
          !isEmpty(value) &&
          (
            number === null ||
            number < Number(minimum)
          );

        break;
      }

      case 'max':
      case 'maximum':
      case 'max_value': {

        const maximum =
          parameters.maximum ??
          parameters.max ??
          parameters.value;

        if (maximum === undefined) {
          throw new Error(
            'Valeur maximale absente pour la règle ' +
            rule.rule_code
          );
        }

        finding.expected_value = maximum;

        const number = normalizeNumber(value);

        failed =
          !isEmpty(value) &&
          (
            number === null ||
            number > Number(maximum)
          );

        break;
      }

      case 'min_length':
      case 'minimum_length': {

        const minimum =
          parameters.minimum ??
          parameters.min ??
          parameters.value;

        finding.expected_value = minimum;

        failed =
          !isEmpty(value) &&
          String(value).length < Number(minimum);

        break;
      }

      case 'max_length':
      case 'maximum_length': {

        const maximum =
          parameters.maximum ??
          parameters.max ??
          parameters.value;

        finding.expected_value = maximum;

        failed =
          !isEmpty(value) &&
          String(value).length > Number(maximum);

        break;
      }

      case 'email':

        failed =
          !isEmpty(value) &&
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value));

        finding.expected_value = 'Adresse e-mail valide';

        break;

      case 'regex':
      case 'pattern': {

        const pattern =
          parameters.pattern ||
          parameters.regex ||
          parameters.value;

        if (!pattern) {
          throw new Error(
            'Expression régulière absente pour la règle ' +
            rule.rule_code
          );
        }

        finding.expected_value = pattern;

        try {
          const expression = new RegExp(
            pattern,
            parameters.flags || ''
          );

          failed =
            !isEmpty(value) &&
            !expression.test(String(value));

        } catch (error) {
          throw new Error(
            'Expression régulière invalide pour la règle ' +
            rule.rule_code
          );
        }

        break;
      }

      case 'equals':
      case 'not_equals':
      case 'greater_than':
      case 'greater_or_equal':
      case 'less_than':
      case 'less_or_equal':
      case 'contains':
      case 'in':
      case 'not_in': {

        const condition = {
          operator: type,
          value:
            parameters.value !== undefined
              ? parameters.value
              : conditions.value
        };

        finding.expected_value = condition.value;

        failed =
          !isEmpty(value) &&
          !compareCondition(value, condition);

        break;
      }

      case 'date':

        failed =
          !isEmpty(value) &&
          Number.isNaN(Date.parse(value));

        finding.expected_value = 'Date valide';

        break;

      default:

        throw new Error(
          'Type de règle non pris en charge : ' +
          rule.rule_type +
          ' (' + rule.rule_code + ')'
        );
    }

    return failed ? finding : null;
  }

  /* =========================================================
     CONTROLE AUTOMATIQUE
     ========================================================= */

  function getSource(record) {
    return state.sources.find(function (source) {
      return source.id === record.source_id;
    });
  }

  function getApplicableRules(source) {
    return state.rules.filter(function (rule) {
      return appliesToSource(rule, source);
    });
  }

  function getRulesVersion(rules) {
    if (!rules.length) return 1;

    return Math.max.apply(
      null,
      rules.map(function (rule) {
        return Number(rule.rule_version || 1);
      })
    );
  }

  function validateRecord(record) {
    const source = getSource(record);

    if (!source) {
      throw new Error(
        'Source Kobo introuvable pour cette soumission.'
      );
    }

    const rawData = record.raw_data || {};

    const rules = getApplicableRules(source);

    const findings = [];

    for (const rule of rules) {
      const finding = evaluateRule(rule, rawData);

      if (finding) {
        findings.push(finding);
      }
    }

    const blocking = findings.some(function (finding) {
      return ruleSeverity(finding) === 'blocking';
    });

    const warnings = findings.length > 0;

    let status = AUTO_STATUS.PASSED;

    if (blocking) {
      status = AUTO_STATUS.BLOCKED;
    } else if (warnings) {
      status = AUTO_STATUS.WARNINGS;
    }

    const summary =
      findings.length === 0
        ? 'Aucune anomalie détectée. ' +
          rules.length +
          ' règle(s) applicable(s) contrôlée(s).'
        : findings.length +
          ' anomalie(s) détectée(s), dont ' +
          findings.filter(function (finding) {
            return ruleSeverity(finding) === 'blocking';
          }).length +
          ' bloquante(s).';

    return {
      record_id: record.id,
      auto_status: status,
      findings: findings,
      rules_version: getRulesVersion(rules),
      summary: summary
    };
  }

  async function saveAutomaticResult(result) {
    const db = getClient();

    const { data, error } = await db.rpc(
      RPC.SAVE,
      {
        p_record_id: result.record_id,
        p_auto_status: result.auto_status,
        p_findings: result.findings,
        p_rules_version: result.rules_version,
        p_summary: result.summary
      }
    );

    if (error) throw error;

    return data;
  }

  async function validateOneRecord(record) {
    const result = validateRecord(record);

    const decisionId = await saveAutomaticResult(result);

    return {
      ...result,
      decision_id: decisionId
    };
  }

  async function validateAllRecords() {
    let success = 0;
    let failed = 0;

    const results = [];

    for (const record of state.records) {
      try {
        const result = await validateOneRecord(record);

        success++;

        results.push(result);

      } catch (error) {
        failed++;

        results.push({
          record_id: record.id,
          error: getError(error)
        });
      }
    }

    await loadDecisions();

    return {
      total: state.records.length,
      success: success,
      failed: failed,
      results: results
    };
  }

  /* =========================================================
     DECISION HUMAINE
     ========================================================= */

  async function reviewRecord(
    recordId,
    status,
    note,
    overrideReason
  ) {
    const allowed = [
      REVIEW_STATUS.VALIDATED,
      REVIEW_STATUS.REJECTED,
      REVIEW_STATUS.CORRECTION
    ];

    if (!allowed.includes(status)) {
      throw new Error('Décision humaine invalide.');
    }

    const decision = state.decisions.find(function (item) {
      return item.record_id === recordId;
    });

    if (!decision) {
      throw new Error(
        'Cette soumission doit d’abord être contrôlée automatiquement.'
      );
    }

    if (
      status === REVIEW_STATUS.VALIDATED &&
      decision.auto_status === AUTO_STATUS.BLOCKED &&
      String(overrideReason || '').trim().length < 10
    ) {
      throw new Error(
        'Une justification détaillée d’au moins 10 caractères est obligatoire pour déroger à un blocage.'
      );
    }

    const db = getClient();

    const { data, error } = await db.rpc(
      RPC.REVIEW,
      {
        p_record_id: recordId,
        p_status: status,
        p_note: note || null,
        p_override_reason: overrideReason || null
      }
    );

    if (error) throw error;

    await loadDecisions();
    await loadHistory();

    return data;
  }

  /* =========================================================
     FILTRES ET AFFICHAGE
     ========================================================= */

  function getDecision(recordId) {
    return state.decisions.find(function (decision) {
      return decision.record_id === recordId;
    }) || null;
  }

  function getFilteredRecords() {
    return state.records.filter(function (record) {
      const decision = getDecision(record.id);

      if (
        state.selectedSource !== 'all' &&
        record.source_id !== state.selectedSource
      ) {
        return false;
      }

      if (state.selectedStatus === 'unchecked') {
        return !decision;
      }

      if (
        state.selectedStatus !== 'all' &&
        decision?.review_status !== state.selectedStatus
      ) {
        return false;
      }

      return true;
    });
  }

  function statusLabel(status) {
    const labels = {
      passed: 'Conforme',
      warnings: 'Anomalies',
      blocked: 'Bloquée',
      pending_review: 'En attente',
      validated: 'Validée',
      rejected: 'Rejetée',
      correction_requested: 'Correction demandée',
      pending: 'En attente de traitement',
      processed: 'Traité',
      failed: 'Échec du traitement'
    };

    return labels[status] || status || 'Non contrôlée';
  }

  function renderStatistics() {
    const total = state.records.length;

    const checked = state.decisions.length;

    const pending = state.decisions.filter(function (item) {
      return item.review_status === REVIEW_STATUS.PENDING;
    }).length;

    const blocked = state.decisions.filter(function (item) {
      return item.auto_status === AUTO_STATUS.BLOCKED;
    }).length;

    return `
      <div class="umeal-validation-stats">

        <div class="umeal-validation-stat">
          <strong>${total}</strong>
          <span>Soumissions Kobo</span>
        </div>

        <div class="umeal-validation-stat">
          <strong>${checked}</strong>
          <span>Contrôlées</span>
        </div>

        <div class="umeal-validation-stat">
          <strong>${pending}</strong>
          <span>En attente de décision</span>
        </div>

        <div class="umeal-validation-stat">
          <strong>${blocked}</strong>
          <span>Bloquées</span>
        </div>

      </div>
    `;
  }

  function renderRecord(record) {
    const decision = getDecision(record.id);

    const source = getSource(record);

    const autoStatus = decision
      ? statusLabel(decision.auto_status)
      : 'Non contrôlée';

    const reviewStatus = decision
      ? statusLabel(decision.review_status)
      : 'Non contrôlée';

    const findings = decision?.findings || [];

    return `
      <article
        class="umeal-validation-card"
        data-record-id="${escapeHtml(record.id)}">

        <div class="umeal-validation-card-header">

          <div>
            <strong>
              ${escapeHtml(
                source?.form_name ||
                source?.source_name ||
                'Formulaire Kobo'
              )}
            </strong>

            <small>
              Soumission :
              ${escapeHtml(record.source_record_id || record.id)}
            </small>
          </div>

          <span class="umeal-validation-badge">
            ${escapeHtml(autoStatus)}
          </span>

        </div>

        <div class="umeal-validation-details">

          <div>
            <span>Identifiant interne</span>
            <strong>${escapeHtml(record.id)}</strong>
          </div>

          <div>
            <span>Date de réception</span>
            <strong>
              ${escapeHtml(
                record.created_at
                  ? new Date(record.created_at).toLocaleString('fr-FR')
                  : 'Non renseignée'
              )}
            </strong>
          </div>

          <div>
            <span>Décision humaine</span>
            <strong>${escapeHtml(reviewStatus)}</strong>
          </div>

          <div>
            <span>Anomalies</span>
            <strong>${findings.length}</strong>
          </div>

        </div>

        ${
          findings.length
            ? `
              <details class="umeal-validation-findings">

                <summary>
                  Consulter les anomalies (${findings.length})
                </summary>

                ${findings.map(function (finding) {
                  return `
                    <div class="umeal-validation-finding">

                      <strong>
                        ${escapeHtml(finding.rule_name)}
                      </strong>

                      <p>
                        ${escapeHtml(finding.message)}
                      </p>

                      <small>
                        Champ :
                        ${escapeHtml(finding.field_path || 'Non précisé')}
                      </small>

                    </div>
                  `;
                }).join('')}

              </details>
            `
            : ''
        }

        <div class="umeal-validation-actions">

          ${
            !decision
              ? `
                <button
                  type="button"
                  class="uv-btn-check"
                  data-action="validate-one"
                  data-id="${escapeHtml(record.id)}">
                  <span aria-hidden="true">✓</span>
                  Contrôler
                </button>
              `
              : decision.review_status === REVIEW_STATUS.PENDING
                ? `
                  <button
                    type="button"
                    class="uv-btn-validate"
                    data-action="review"
                    data-status="validated"
                    data-id="${escapeHtml(record.id)}">
                    <span aria-hidden="true">✓</span>
                    Valider
                  </button>

                  <button
                    type="button"
                    class="uv-btn-reject"
                    data-action="review"
                    data-status="rejected"
                    data-id="${escapeHtml(record.id)}">
                    <span aria-hidden="true">✕</span>
                    Rejeter
                  </button>

                  <button
                    type="button"
                    class="uv-btn-correction"
                    data-action="review"
                    data-status="correction_requested"
                    data-id="${escapeHtml(record.id)}">
                    <span aria-hidden="true">↻</span>
                    Demander correction
                  </button>
                `
                : `
                  <span>✓ Décision enregistrée</span>
                `
          }

        </div>

      </article>
    `;
  }

  /* =========================================================
     AFFICHAGE DE L'HISTORIQUE HUMAIN
     ========================================================= */

  function renderHistory() {
    const recordsById = new Map(
      state.records.map(function (record) {
        return [record.id, record];
      })
    );

    const rows = state.history || [];

    if (!rows.length) {
      return `
        <section class="umeal-validation-history">

          <h3>Historique des décisions humaines</h3>

          <p class="umeal-validation-history-intro">
            Traçabilité des décisions prises par les responsables de validation.
          </p>

          <div class="umeal-validation-history-empty">
            Aucune décision humaine historisée pour cette organisation.
          </div>

        </section>
      `;
    }

    return `
      <section class="umeal-validation-history">

        <h3>Historique des décisions humaines</h3>

        <p class="umeal-validation-history-intro">
          ${rows.length} événement(s) de décision humaine enregistré(s).
          Les anciennes décisions sont conservées, même lorsqu'une nouvelle décision est prise.
        </p>

        <div class="umeal-validation-history-list">

          ${rows.map(function (item) {

            const record = recordsById.get(item.record_id);

            const koboId =
              record?.source_record_id ||
              item.record_id;

            const responsible = item.actor_id
              ? (
                  state.historyProfiles[item.actor_id] ||
                  item.actor_id
                )
              : 'Responsable non identifié';

            const status = item.new_review_status || '';

            const date = item.created_at
              ? new Date(item.created_at).toLocaleString('fr-FR')
              : 'Date non renseignée';

            const processingStatus =
              record?.processing_status ||
              'Non disponible';

            return `
              <article
                class="umeal-validation-history-item"
                data-status="${escapeHtml(status)}">

                <div class="umeal-validation-history-head">

                  <div>
                    <strong>
                      ${escapeHtml(statusLabel(status))}
                    </strong>

                    <br>

                    <small>
                      Soumission Kobo : ${escapeHtml(koboId)}
                    </small>
                  </div>

                  <small>${escapeHtml(date)}</small>

                </div>

                <div class="umeal-validation-history-grid">

                  <div>
                    <span>Responsable</span>
                    <strong>${escapeHtml(responsible)}</strong>
                  </div>

                  <div>
                    <span>Décision précédente</span>
                    <strong>
                      ${escapeHtml(statusLabel(item.previous_review_status))}
                    </strong>
                  </div>

                  <div>
                    <span>Identifiant interne</span>
                    <strong>${escapeHtml(item.record_id)}</strong>
                  </div>

                  <div>
                    <span>Statut de traitement</span>
                    <strong>
                      ${escapeHtml(statusLabel(processingStatus))}
                    </strong>
                  </div>

                </div>

                <div class="umeal-validation-history-comment">
                  <strong>Commentaire :</strong>
                  ${escapeHtml(
                    item.comment ||
                    'Aucun commentaire renseigné.'
                  )}
                </div>

              </article>
            `;
          }).join('')}

        </div>

      </section>
    `;
  }

  /* =========================================================
     AFFICHAGE GENERAL
     ========================================================= */

  function render() {
    if (!state.container) return;

    injectStyles();

    const sourcesOptions = state.sources.map(function (source) {
      return `
        <option
          value="${escapeHtml(source.id)}"
          ${state.selectedSource === source.id ? 'selected' : ''}>
          ${escapeHtml(source.source_name)}
        </option>
      `;
    }).join('');

    const records = getFilteredRecords();

    state.container.innerHTML = `
      <section class="umeal-validation-module">

        <header class="umeal-validation-header">

          <div>
            <h2>Validation des soumissions Kobo</h2>

            <p>
              Contrôle automatique et validation humaine
              des données collectées.
            </p>

            <small>Version ${VERSION}</small>
          </div>

          <button type="button" data-action="refresh">
            ↻ Actualiser
          </button>

        </header>

        ${renderStatistics()}

        <div class="umeal-validation-toolbar">

          <label>
            Source Kobo

            <select data-filter="source">

              <option value="all">Toutes les sources</option>

              ${sourcesOptions}

            </select>
          </label>

          <label>
            Décision

            <select data-filter="status">

              <option value="all">Toutes</option>

              <option value="unchecked">Non contrôlées</option>

              <option value="pending_review">En attente</option>

              <option value="validated">Validées</option>

              <option value="rejected">Rejetées</option>

              <option value="correction_requested">
                Corrections demandées
              </option>

            </select>
          </label>

          <button type="button" data-action="validate-all">
            ✓ Lancer le contrôle automatique
          </button>

        </div>

        <div class="umeal-validation-summary">
          ${records.length} soumission(s) affichée(s)
          sur ${state.records.length}.
        </div>

        <div class="umeal-validation-records">

          ${
            records.length
              ? records.map(renderRecord).join('')
              : '<p>Aucune soumission à afficher.</p>'
          }

        </div>

        ${renderHistory()}

        <div
          class="umeal-validation-message"
          role="status"
          aria-live="polite">
        </div>

      </section>
    `;

    bindEvents();
  }

  /* =========================================================
     EVENEMENTS INTERFACE
     ========================================================= */

  function showMessage(message, type) {
    const element = state.container?.querySelector(
      '.umeal-validation-message'
    );

    if (!element) return;

    element.textContent = message;

    element.dataset.type = type || 'info';
  }

  async function refreshInterface() {
    try {
      showMessage('Actualisation des données...', 'info');

      await refreshData();

      render();

      showMessage('Données actualisées.', 'success');

    } catch (error) {
      showMessage(getError(error), 'error');
    }
  }

  async function handleReview(recordId, status) {
    if (state.reviewing) return;

    const note = window.prompt(
      'Commentaire de validation (facultatif) :'
    );

    if (note === null) return;

    let overrideReason = null;

    const decision = getDecision(recordId);

    if (
      status === REVIEW_STATUS.VALIDATED &&
      decision?.auto_status === AUTO_STATUS.BLOCKED
    ) {
      overrideReason = window.prompt(
        'Cette soumission est bloquée. ' +
        'Veuillez justifier la dérogation ' +
        '(au moins 10 caractères) :'
      );

      if (overrideReason === null) return;

      if (overrideReason.trim().length < 10) {
        showMessage(
          'La justification doit contenir au moins 10 caractères.',
          'error'
        );

        return;
      }
    }

    try {
      state.reviewing = true;

      const buttons = state.container.querySelectorAll(
        '.umeal-validation-actions [data-action="review"]'
      );

      buttons.forEach(function (button) {
        button.disabled = true;
        button.classList.add('uv-btn-processing');
      });

      showMessage('Enregistrement de la décision...', 'info');

      await reviewRecord(
        recordId,
        status,
        note,
        overrideReason
      );

      render();

      notify('Décision humaine enregistrée.', 'success');

    } catch (error) {
      showMessage(getError(error), 'error');

    } finally {
      state.reviewing = false;

      if (state.container) {
        state.container
          .querySelectorAll('.uv-btn-processing')
          .forEach(function (button) {
            button.disabled = false;
            button.classList.remove('uv-btn-processing');
          });
      }
    }
  }

  function bindEvents() {
    const container = state.container;

    container.querySelectorAll('[data-filter]').forEach(
      function (element) {

        element.addEventListener('change', function () {

          if (element.dataset.filter === 'source') {
            state.selectedSource = element.value;
          }

          if (element.dataset.filter === 'status') {
            state.selectedStatus = element.value;
          }

          render();
        });
      }
    );

    container.querySelectorAll('[data-action]').forEach(
      function (button) {

        button.addEventListener('click', async function () {

          const action = button.dataset.action;

          const recordId = button.dataset.id;

          if (action === 'refresh') {
            await refreshInterface();
            return;
          }

          if (action === 'validate-one') {
            try {
              button.disabled = true;

              const record = state.records.find(function (item) {
                return item.id === recordId;
              });

              if (!record) {
                throw new Error('Soumission introuvable.');
              }

              const result = await validateOneRecord(record);

              await loadDecisions();

              render();

              notify(
                'Contrôle terminé : ' +
                statusLabel(result.auto_status),
                'success'
              );

            } catch (error) {
              button.disabled = false;

              showMessage(getError(error), 'error');
            }

            return;
          }

          if (action === 'validate-all') {
            const confirmed = window.confirm(
              'Lancer le contrôle automatique de toutes les ' +
              state.records.length +
              ' soumissions Kobo chargées ?'
            );

            if (!confirmed) return;

            try {
              button.disabled = true;

              const result = await validateAllRecords();

              render();

              showMessage(
                result.success +
                ' contrôle(s) réussi(s), ' +
                result.failed +
                ' échec(s).',
                result.failed ? 'warning' : 'success'
              );

            } catch (error) {
              showMessage(getError(error), 'error');

            } finally {
              button.disabled = false;
            }

            return;
          }

          if (action === 'review') {
            await handleReview(
              recordId,
              button.dataset.status
            );
          }

        });
      }
    );
  }

  /* =========================================================
     INITIALISATION DU MODULE
     ========================================================= */

  async function init(container) {
    if (!container) {
      throw new Error(
        'Conteneur du module de validation introuvable.'
      );
    }

    state.container = container;

    injectStyles();

    container.innerHTML = `
      <p>Chargement du moteur de validation Kobo...</p>
    `;

    try {
      await refreshData();

      render();

    } catch (error) {
      console.error(
        '[U-MEAL VALIDATION KOBO]',
        error
      );

      container.innerHTML = `
        <div class="card application-error">

          <h3>Erreur de chargement</h3>

          <p>${escapeHtml(getError(error))}</p>

          <button
            type="button"
            class="btn secondary"
            data-retry>
            Réessayer
          </button>

        </div>
      `;

      const retry = container.querySelector('[data-retry]');

      if (retry) {
        retry.addEventListener('click', function () {
          init(container);
        });
      }
    }
  }

  /* =========================================================
     API PUBLIQUE
     ========================================================= */

  UM.validationKobo = {
    version: VERSION,

    init: init,

    refresh: refreshData,

    validateRecord: validateRecord,

    validateOneRecord: validateOneRecord,

    validateAllRecords: validateAllRecords,

    reviewRecord: reviewRecord,

    getState: function () {
      return {
        organizationId: state.organizationId,
        sources: state.sources,
        records: state.records,
        rules: state.rules,
        decisions: state.decisions,
        history: state.history
      };
    }
  };

  /* =========================================================
     ENREGISTREMENT DANS LE MOTEUR DE PAGES
     ========================================================= */

  UM.pages = UM.pages || {};

  UM.pages.validation_kobo = {
    title: 'Validation des soumissions Kobo',

    render: async function (container) {
      await init(container);
    }
  };

  console.info(
    '[U-MEAL PRO] Validation Kobo v' +
    VERSION +
    ' enregistrée sous UM.pages.validation_kobo.'
  );

})();
