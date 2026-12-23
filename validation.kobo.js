/* ============================================================
   U-MEAL PRO V1
   MODULE : VALIDATION UNIVERSELLE DES SOUMISSIONS KOBO
   Version : 1.0.0

   FONCTIONS :
   - Lecture des sources Kobo
   - Lecture des soumissions brutes
   - Gestion des règles de validation
   - Moteur universel de contrôle
   - Détection des anomalies
   - Calcul des statuts automatiques
   - Enregistrement via RPC Supabase
   - Isolation par organisation

   SECURITE :
   - raw_data reste strictement intact
   - Aucun INSERT direct dans les décisions
   - Aucun INSERT direct dans l'historique
   - Utilisation de save_data_validation_result

   COMPATIBILITE :
   - U-MEAL PRO core.js 7.3.0
   - Supabase
   ============================================================ */

(function () {
  'use strict';

  window.UM = window.UM || {};
  UM.pages = UM.pages || {};

  const VERSION = '1.0.0';

  const TABLES = {
    SOURCES: 'data_import_sources',
    RECORDS: 'data_import_records',
    RULES: 'data_validation_rules',
    DECISIONS: 'data_validation_decisions'
  };

  const RPC = {
    SAVE_RESULT: 'save_data_validation_result'
  };

  const STATUS = {
    PASSED: 'passed',
    WARNINGS: 'warnings',
    BLOCKED: 'blocked',
    NOT_CHECKED: 'not_checked'
  };

  const SEVERITY = {
    INFO: 'info',
    WARNING: 'warning',
    ERROR: 'error'
  };

  const PAGE_SIZE = 100;

  let state = {
    organization: null,
    sources: [],
    rules: [],
    records: [],
    decisions: [],
    loading: false,
    running: false,
    lastRun: null,
    message: null
  };

  /* ============================================================
     1. INITIALISATION
     ============================================================ */

  function getClient() {
    if (typeof UM.getSupabase === 'function') {
      return UM.getSupabase();
    }

    throw new Error(
      'Connexion Supabase indisponible dans U-MEAL PRO.'
    );
  }

  function getOrganization() {
    const organization =
      UM.state?.organization ||
      UM.organization ||
      null;

    if (!organization || !organization.id) {
      throw new Error(
        'Aucune organisation active.'
      );
    }

    return organization;
  }

  function getOrganizationId() {
    return getOrganization().id;
  }

  function notify(message, type = 'info') {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type);
    }

    state.message = {
      text: message,
      type
    };
  }

  function escapeHTML(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /* ============================================================
     2. CHARGEMENT DES DONNEES
     ============================================================ */

  async function loadSources() {
    const supabase = getClient();
    const organizationId = getOrganizationId();

    const { data, error } = await supabase
      .from(TABLES.SOURCES)
      .select('*')
      .eq('organization_id', organizationId)
      .eq('active', true)
      .order('created_at', { ascending: false });

    if (error) throw error;

    state.sources = data || [];

    return state.sources;
  }

  async function loadRules() {
    const supabase = getClient();
    const organizationId = getOrganizationId();

    const { data, error } = await supabase
      .from(TABLES.RULES)
      .select('*')
      .eq('organization_id', organizationId)
      .eq('enabled', true)
      .order('rule_code');

    if (error) throw error;

    state.rules = data || [];

    return state.rules;
  }

  async function loadRecords() {
    const supabase = getClient();
    const organizationId = getOrganizationId();

    let allRecords = [];
    let from = 0;

    while (true) {
      const to = from + PAGE_SIZE - 1;

      const { data, error } = await supabase
        .from(TABLES.RECORDS)
        .select(`
          id,
          organization_id,
          batch_id,
          source_record_id,
          record_hash,
          raw_data,
          source_id,
          processing_status,
          created_at
        `)
        .eq('organization_id', organizationId)
        .not('source_id', 'is', null)
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) throw error;

      const rows = data || [];

      allRecords = allRecords.concat(rows);

      if (rows.length < PAGE_SIZE) break;

      from += PAGE_SIZE;
    }

    state.records = allRecords;

    return state.records;
  }

  async function loadDecisions() {
    const supabase = getClient();
    const organizationId = getOrganizationId();

    const { data, error } = await supabase
      .from(TABLES.DECISIONS)
      .select('*')
      .eq('organization_id', organizationId);

    if (error) throw error;

    state.decisions = data || [];

    return state.decisions;
  }

  async function loadAll() {
    state.loading = true;

    try {
      state.organization = getOrganization();

      await Promise.all([
        loadSources(),
        loadRules(),
        loadRecords(),
        loadDecisions()
      ]);

      return state;
    } finally {
      state.loading = false;
    }
  }

  /* ============================================================
     3. IDENTIFICATION DES SOURCES
     ============================================================ */

  function getSource(record) {
    return state.sources.find(
      source => source.id === record.source_id
    ) || null;
  }

  function getSourceName(record) {
    const source = getSource(record);

    return source
      ? source.source_name
      : 'Source inconnue';
  }

  /* ============================================================
     4. LECTURE DES CHAMPS KOBO
     ============================================================ */

  function normalizePath(path) {
    return String(path || '')
      .replace(/^\$\.?/, '')
      .replace(/\[(\d+)\]/g, '.$1')
      .split('.')
      .filter(Boolean);
  }

  function getFieldValue(data, path) {
    if (!path) return undefined;

    const parts = normalizePath(path);

    let current = data;

    for (const part of parts) {
      if (
        current === null ||
        current === undefined
      ) {
        return undefined;
      }

      current = current[part];
    }

    return current;
  }

  function isEmpty(value) {
    return (
      value === undefined ||
      value === null ||
      (
        typeof value === 'string' &&
        value.trim() === ''
      ) ||
      (
        Array.isArray(value) &&
        value.length === 0
      )
    );
  }

  function toNumber(value) {
    if (
      typeof value === 'number' &&
      Number.isFinite(value)
    ) {
      return value;
    }

    if (
      typeof value === 'string' &&
      value.trim() !== ''
    ) {
      const number = Number(value);

      if (Number.isFinite(number)) {
        return number;
      }
    }

    return null;
  }

  /* ============================================================
     5. PERIMETRE D'APPLICATION DES REGLES
     ============================================================ */

  function ruleApplies(rule, record, source) {
    const scope = rule.applies_to || {};

    if (
      rule.project_id &&
      rule.project_id !== source?.project_id
    ) {
      return false;
    }

    if (
      rule.source_id &&
      rule.source_id !== source?.id
    ) {
      return false;
    }

    if (
      scope.source_id &&
      scope.source_id !== source?.id
    ) {
      return false;
    }

    if (
      scope.project_id &&
      scope.project_id !== source?.project_id
    ) {
      return false;
    }

    if (
      scope.source_type &&
      scope.source_type !== source?.source_type
    ) {
      return false;
    }

    if (
      scope.form_name &&
      scope.form_name !== source?.form_name
    ) {
      return false;
    }

    if (
      Array.isArray(scope.source_ids) &&
      !scope.source_ids.includes(source?.id)
    ) {
      return false;
    }

    return true;
  }

  /* ============================================================
     6. CONDITIONS D'APPLICATION
     ============================================================ */

  function evaluateConditions(conditions, data) {
    if (
      !conditions ||
      Object.keys(conditions).length === 0
    ) {
      return true;
    }

    const field = conditions.field;
    const operator = conditions.operator;
    const expected = conditions.value;

    if (!field || !operator) {
      return true;
    }

    const actual = getFieldValue(data, field);

    switch (operator) {
      case 'equals':
        return actual === expected;

      case 'not_equals':
        return actual !== expected;

      case 'exists':
        return !isEmpty(actual);

      case 'not_exists':
        return isEmpty(actual);

      case 'in':
        return Array.isArray(expected) &&
          expected.includes(actual);

      case 'not_in':
        return Array.isArray(expected) &&
          !expected.includes(actual);

      case 'greater_than':
        return Number(actual) > Number(expected);

      case 'less_than':
        return Number(actual) < Number(expected);

      default:
        return false;
    }
  }

  /* ============================================================
     7. FORMAT DES ANOMALIES
     ============================================================ */

  function createFinding(rule, record, message, value) {
    const allowedSeverity = [
      SEVERITY.INFO,
      SEVERITY.WARNING,
      SEVERITY.ERROR
    ];

    const severity = allowedSeverity.includes(
      rule.severity
    )
      ? rule.severity
      : SEVERITY.WARNING;

    return {
      rule_code: rule.rule_code,
      rule_name: rule.rule_name,
      rule_type: rule.rule_type,
      field_path: rule.field_path,
      severity,
      message,
      record_id: record.id,
      value: value === undefined ? null : value
    };
  }

  /* ============================================================
     8. MOTEUR D'INTERPRETATION DES REGLES
     ============================================================ */

  function evaluateRule(rule, record) {
    const findings = [];

    const data = record.raw_data || {};
    const parameters = rule.parameters || {};

    if (
      !evaluateConditions(rule.conditions, data)
    ) {
      return findings;
    }

    const value = getFieldValue(
      data,
      rule.field_path
    );

    const type = rule.rule_type;

    function add(message) {
      findings.push(
        createFinding(rule, record, message, value)
      );
    }

    switch (type) {

      case 'required':
        if (isEmpty(value)) {
          add('Champ obligatoire non renseigné.');
        }
        break;

      case 'data_type': {
        const expected = parameters.type;

        if (!isEmpty(value)) {
          const valid =
            expected === 'number'
              ? toNumber(value) !== null
              : expected === 'string'
                ? typeof value === 'string'
                : expected === 'boolean'
                  ? typeof value === 'boolean'
                  : expected === 'array'
                    ? Array.isArray(value)
                    : expected === 'object'
                      ? typeof value === 'object' &&
                        !Array.isArray(value)
                      : true;

          if (!valid) {
            add('Type de donnée incorrect.');
          }
        }
        break;
      }

      case 'numeric': {
        if (
          !isEmpty(value) &&
          toNumber(value) === null
        ) {
          add('La valeur doit être numérique.');
        }
        break;
      }

      case 'range': {
        const number = toNumber(value);

        if (!isEmpty(value) && number === null) {
          add('Valeur numérique invalide.');
          break;
        }

        if (number !== null) {
          if (
            parameters.min !== undefined &&
            number < Number(parameters.min)
          ) {
            add('Valeur inférieure au minimum autorisé.');
          }

          if (
            parameters.max !== undefined &&
            number > Number(parameters.max)
          ) {
            add('Valeur supérieure au maximum autorisé.');
          }
        }
        break;
      }

      case 'date': {
        if (!isEmpty(value)) {
          const date = new Date(value);

          if (Number.isNaN(date.getTime())) {
            add('Date invalide.');
          }
        }
        break;
      }

      case 'regex': {
        if (!isEmpty(value)) {
          try {
            const regex = new RegExp(
              parameters.pattern,
              parameters.flags || ''
            );

            if (!regex.test(String(value))) {
              add('Format de donnée non conforme.');
            }
          } catch (error) {
            add('Configuration de règle regex invalide.');
          }
        }
        break;
      }

      case 'allowed_values': {
        const allowed = parameters.values || [];

        if (
          !isEmpty(value) &&
          Array.isArray(allowed) &&
          !allowed.includes(value)
        ) {
          add('Valeur non autorisée.');
        }
        break;
      }

      case 'duplicate':
        /*
         * La détection globale des doublons sera
         * renforcée dans une prochaine évolution.
         * Cette règle ne doit pas produire de faux résultat.
         */
        break;

      case 'conditional':
      case 'consistency':
      case 'cross_field': {
        const otherField = parameters.other_field;
        const operator = parameters.operator;
        const otherValue = getFieldValue(
          data,
          otherField
        );

        let valid = true;

        switch (operator) {
          case 'equals':
            valid = value === otherValue;
            break;

          case 'not_equals':
            valid = value !== otherValue;
            break;

          case 'greater_than':
            valid = Number(value) > Number(otherValue);
            break;

          case 'less_than':
            valid = Number(value) < Number(otherValue);
            break;

          case 'both_required':
            valid = !(
              isEmpty(value) ||
              isEmpty(otherValue)
            );
            break;

          default:
            valid = true;
        }

        if (!valid) {
          add('Incohérence détectée entre plusieurs champs.');
        }
        break;
      }

      default:
        /*
         * Type inconnu :
         * aucune anomalie artificielle n'est créée.
         */
        break;
    }

    return findings;
  }

  /* ============================================================
     9. CONTROLE D'UNE SOUMISSION
     ============================================================ */

  function validateRecord(record) {
    const source = getSource(record);

    if (!source) {
      return {
        record_id: record.id,
        auto_status: STATUS.BLOCKED,
        findings: [{
          rule_code: 'SOURCE_NOT_FOUND',
          rule_name: 'Source introuvable',
          rule_type: 'system',
          severity: SEVERITY.ERROR,
          message: 'La source Kobo associée est introuvable.'
        }],
        summary: 'Impossible d' +
          'identifier la source de cette soumission.'
      };
    }

    if (
      !record.raw_data ||
      typeof record.raw_data !== 'object' ||
      Array.isArray(record.raw_data)
    ) {
      return {
        record_id: record.id,
        auto_status: STATUS.BLOCKED,
        findings: [{
          rule_code: 'INVALID_RAW_DATA',
          rule_name: 'Données brutes invalides',
          rule_type: 'system',
          severity: SEVERITY.ERROR,
          message: 'Les données brutes ne sont pas un objet JSON valide.'
        }],
        summary: 'Structure des données brutes invalide.'
      };
    }

    const applicableRules = state.rules.filter(
      rule =>
        ruleApplies(rule, record, source)
    );

    const findings = [];

    for (const rule of applicableRules) {
      findings.push(
        ...evaluateRule(rule, record)
      );
    }

    const hasError = findings.some(
      finding => finding.severity === SEVERITY.ERROR
    );

    const hasWarning = findings.some(
      finding => finding.severity === SEVERITY.WARNING
    );

    let autoStatus = STATUS.PASSED;

    if (hasError) {
      autoStatus = STATUS.BLOCKED;
    } else if (hasWarning) {
      autoStatus = STATUS.WARNINGS;
    }

    const summary =
      findings.length === 0
        ? 'Aucune anomalie détectée.'
        : findings.length +
          ' anomalie(s) détectée(s) sur ' +
          applicableRules.length +
          ' règle(s) applicable(s).';

    return {
      record_id: record.id,
      auto_status: autoStatus,
      findings,
      summary,
      rules_version: Math.max(
        1,
        ...applicableRules.map(
          rule => Number(rule.rule_version) || 1
        )
      )
    };
  }

  /* ============================================================
     10. ENREGISTREMENT DU RESULTAT
     ============================================================ */

  async function saveResult(result) {
    const supabase = getClient();

    const { data, error } = await supabase.rpc(
      RPC.SAVE_RESULT,
      {
        p_record_id: result.record_id,
        p_auto_status: result.auto_status,
        p_findings: result.findings,
        p_rules_version: result.rules_version || 1,
        p_summary: result.summary
      }
    );

    if (error) throw error;

    return data;
  }

  /* ============================================================
     11. EXECUTION DU MOTEUR
     ============================================================ */

  async function runValidation(options = {}) {
    if (state.running) {
      throw new Error(
        'Un contrôle est déjà en cours.'
      );
    }

    await loadAll();

    if (state.rules.length === 0) {
      throw new Error(
        'Aucune règle de validation active. ' +
        'Configurez d’abord vos règles.'
      );
    }

    const sourceId = options.sourceId || null;

    const records = state.records.filter(record => {
      if (!sourceId) return true;

      return record.source_id === sourceId;
    });

    if (records.length === 0) {
      throw new Error(
        'Aucune soumission disponible pour ce contrôle.'
      );
    }

    state.running = true;

    const results = {
      total: records.length,
      saved: 0,
      failed: 0,
      passed: 0,
      warnings: 0,
      blocked: 0,
      errors: []
    };

    try {
      for (const record of records) {
        try {
          const result = validateRecord(record);

          await saveResult(result);

          results.saved++;

          if (result.auto_status === STATUS.PASSED) {
            results.passed++;
          } else if (
            result.auto_status === STATUS.WARNINGS
          ) {
            results.warnings++;
          } else if (
            result.auto_status === STATUS.BLOCKED
          ) {
            results.blocked++;
          }

        } catch (error) {
          results.failed++;

          results.errors.push({
            record_id: record.id,
            message: error.message
          });
        }
      }

      state.lastRun = {
        ...results,
        date: new Date().toISOString()
      };

      return state.lastRun;

    } finally {
      state.running = false;
    }
  }

  /* ============================================================
     12. STATISTIQUES
     ============================================================ */

  function getStatistics() {
    const decisionsByRecord = new Map(
      state.decisions.map(decision => [
        decision.record_id,
        decision
      ])
    );

    const stats = {
      total: state.records.length,
      not_checked: 0,
      passed: 0,
      warnings: 0,
      blocked: 0,
      pending_review: 0,
      validated: 0,
      rejected: 0,
      correction_requested: 0
    };

    for (const record of state.records) {
      const decision = decisionsByRecord.get(record.id);

      if (!decision) {
        stats.not_checked++;
        continue;
      }

      if (stats[decision.auto_status] !== undefined) {
        stats[decision.auto_status]++;
      }

      if (
        stats[decision.review_status] !== undefined
      ) {
        stats[decision.review_status]++;
      }
    }

    return stats;
  }

  /* ============================================================
     13. INTERFACE UTILISATEUR
     ============================================================ */

  function renderValidationKoboPage(container) {
    if (!container) return;

    container.innerHTML = `
      <section class="umeal-validation-kobo">

        <header style="margin-bottom:20px">
          <h2>Validation universelle Kobo</h2>

          <p>
            Contrôle automatique et validation humaine
            des soumissions Kobo.
          </p>

          <small>Version ${VERSION}</small>
        </header>

        <div id="validation-kobo-message"></div>

        <div id="validation-kobo-stats">
          Chargement des données...
        </div>

        <div style="margin:20px 0">

          <button
            type="button"
            id="validation-kobo-refresh">
            Actualiser
          </button>

          <button
            type="button"
            id="validation-kobo-run">
            Lancer le contrôle automatique
          </button>

        </div>

        <div id="validation-kobo-sources"></div>

        <div id="validation-kobo-results"></div>

      </section>
    `;

    const refreshButton = container.querySelector(
      '#validation-kobo-refresh'
    );

    const runButton = container.querySelector(
      '#validation-kobo-run'
    );

    refreshButton.addEventListener('click', async () => {
      await refreshInterface(container);
    });

    runButton.addEventListener('click', async () => {
      await executeFromInterface(container);
    });

    refreshInterface(container);
  }

  /* ============================================================
     14. ACTUALISATION DE L'INTERFACE
     ============================================================ */

  async function refreshInterface(container) {
    try {
      await loadAll();

      renderStatistics(container);
      renderSources(container);
      renderResults(container);

      showMessage(
        container,
        'Données actualisées.',
        'success'
      );

    } catch (error) {
      showMessage(
        container,
        error.message,
        'error'
      );
    }
  }

  function renderStatistics(container) {
    const target = container.querySelector(
      '#validation-kobo-stats'
    );

    if (!target) return;

    const stats = getStatistics();

    target.innerHTML = `
      <div style="
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(130px,1fr));
        gap:12px;
      ">

        ${statCard('Total', stats.total)}
        ${statCard('Non contrôlées', stats.not_checked)}
        ${statCard('Conformes', stats.passed)}
        ${statCard('Avertissements', stats.warnings)}
        ${statCard('Bloquées', stats.blocked)}
        ${statCard('En attente', stats.pending_review)}
        ${statCard('Validées', stats.validated)}
        ${statCard('Rejetées', stats.rejected)}

      </div>
    `;
  }

  function statCard(label, value) {
    return `
      <article style="
        border:1px solid #ddd;
        padding:12px;
        border-radius:8px;
      ">
        <div style="font-size:13px">
          ${escapeHTML(label)}
        </div>

        <strong style="font-size:23px">
          ${Number(value) || 0}
        </strong>
      </article>
    `;
  }

  function renderSources(container) {
    const target = container.querySelector(
      '#validation-kobo-sources'
    );

    if (!target) return;

    target.innerHTML = `
      <h3>Sources Kobo actives</h3>

      ${
        state.sources.length
          ? state.sources.map(source => `
              <article style="
                border:1px solid #ddd;
                padding:12px;
                margin-bottom:8px;
                border-radius:8px;
              ">
                <strong>
                  ${escapeHTML(source.source_name)}
                </strong>

                <div>
                  ${escapeHTML(source.form_name || '')}
                </div>

                <small>
                  ${escapeHTML(source.source_type)}
                </small>
              </article>
            `).join('')
          : '<p>Aucune source active.</p>'
      }
    `;
  }

  function renderResults(container) {
    const target = container.querySelector(
      '#validation-kobo-results'
    );

    if (!target) return;

    const decisions = new Map(
      state.decisions.map(decision => [
        decision.record_id,
        decision
      ])
    );

    const records = state.records.slice(0, 100);

    target.innerHTML = `
      <h3>Soumissions récentes</h3>

      <div style="overflow-x:auto">

        <table style="
          width:100%;
          border-collapse:collapse;
        ">

          <thead>
            <tr>
              <th>Soumission</th>
              <th>Source Kobo</th>
              <th>Contrôle automatique</th>
              <th>Validation humaine</th>
              <th>Date</th>
            </tr>
          </thead>

          <tbody>

            ${
              records.map(record => {
                const decision = decisions.get(record.id);

                return `
                  <tr>
                    <td>${escapeHTML(
                      record.source_record_id || record.id
                    )}</td>

                    <td>${escapeHTML(
                      getSourceName(record)
                    )}</td>

                    <td>${escapeHTML(
                      decision?.auto_status || 'not_checked'
                    )}</td>

                    <td>${escapeHTML(
                      decision?.review_status || 'pending_review'
                    )}</td>

                    <td>${escapeHTML(
                      record.created_at || ''
                    )}</td>
                  </tr>
                `;
              }).join('')
            }

          </tbody>

        </table>

      </div>
    `;
  }

  /* ============================================================
     15. EXECUTION DEPUIS L'INTERFACE
     ============================================================ */

  async function executeFromInterface(container) {
    const button = container.querySelector(
      '#validation-kobo-run'
    );

    if (button) {
      button.disabled = true;
      button.textContent = 'Contrôle en cours...';
    }

    try {
      const result = await runValidation();

      await loadAll();

      renderStatistics(container);
      renderResults(container);

      showMessage(
        container,
        `Contrôle terminé : ${result.saved} enregistrée(s), ` +
        `${result.failed} échec(s), ` +
        `${result.blocked} bloquée(s).`,
        'success'
      );

    } catch (error) {
      showMessage(
        container,
        error.message,
        'error'
      );

    } finally {
      if (button) {
        button.disabled = false;
        button.textContent =
          'Lancer le contrôle automatique';
      }
    }
  }

  function showMessage(container, message, type) {
    const target = container.querySelector(
      '#validation-kobo-message'
    );

    if (!target) return;

    const colors = {
      success: '#e7f5e8',
      error: '#fbe9e9',
      warning: '#fff4dc',
      info: '#e9f2fb'
    };

    target.innerHTML = `
      <div style="
        padding:12px;
        margin:12px 0;
        border-radius:6px;
        background:${colors[type] || colors.info};
      ">
        ${escapeHTML(message)}
      </div>
    `;
  }

  /* ============================================================
     16. API PUBLIQUE
     ============================================================ */

  UM.koboValidationEngine = {

    version: VERSION,

    load: loadAll,

    loadSources,

    loadRules,

    loadRecords,

    validateRecord,

    run: runValidation,

    statistics: getStatistics,

    getState: function () {
      return state;
    }

  };

  /* ============================================================
     17. ENREGISTREMENT DU MODULE
     ============================================================ */

  UM.pages.validation_kobo = renderValidationKoboPage;

  console.info(
    'U-MEAL PRO : moteur de validation Kobo ' +
    VERSION +
    ' initialisé.'
  );

})();
