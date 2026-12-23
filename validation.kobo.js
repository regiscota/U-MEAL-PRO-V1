/* ============================================================
   U-MEAL PRO V1
   MODULE : VALIDATION UNIVERSELLE DES SOUMISSIONS KOBO
   Fichier : validation.kobo.js
   Version : 1.0.1

   CORRECTIONS :
   - Compatibilité avec les fonctions Supabase de UM.
   - Compatibilité avec plusieurs méthodes d'accès
     à l'organisation active.
   - Enregistrement sous UM.pages.validation_kobo.
   - Intégration avec le moteur de navigation U-MEAL PRO.
   - Vérification des expressions régulières.
   - Conservation des données brutes.
   - Aucun accès direct en écriture aux décisions.
   ============================================================ */

(function () {
  'use strict';

  window.UM = window.UM || {};

  const UM = window.UM;

  UM.pages = UM.pages || {};

  const VERSION = '1.0.1';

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
    selectedSource: 'all',
    selectedStatus: 'all',
    loading: false,
    initialized: false,
    container: null
  };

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

  async function refreshData() {
    if (state.loading) return false;

    state.loading = true;

    try {
      state.organizationId = getOrganizationId();

      await loadSources();
      await loadRules();
      await loadRecords();
      await loadDecisions();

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
      correction_requested: 'Correction demandée'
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
                  data-action="validate-one"
                  data-id="${escapeHtml(record.id)}">
                  Contrôler
                </button>
              `
              : decision.review_status === REVIEW_STATUS.PENDING
                ? `
                  <button
                    type="button"
                    data-action="review"
                    data-status="validated"
                    data-id="${escapeHtml(record.id)}">
                    Valider
                  </button>

                  <button
                    type="button"
                    data-action="review"
                    data-status="rejected"
                    data-id="${escapeHtml(record.id)}">
                    Rejeter
                  </button>

                  <button
                    type="button"
                    data-action="review"
                    data-status="correction_requested"
                    data-id="${escapeHtml(record.id)}">
                    Demander correction
                  </button>
                `
                : `
                  <span>Décision enregistrée</span>
                `
          }

        </div>

      </article>
    `;
  }

  function render() {
    if (!state.container) return;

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
            Actualiser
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
            Lancer le contrôle automatique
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
        decisions: state.decisions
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
