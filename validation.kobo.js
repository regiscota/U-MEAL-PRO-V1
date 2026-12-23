/* ============================================================
   U-MEAL PRO V1
   MODULE : VALIDATION UNIVERSELLE DES DONNEES KOBO
   Fichier : validation.kobo.js
   Version : 1.0.0

   COMPATIBILITE :
   - core.js 7.3.0
   - Supabase
   - Multi-organisations
   - Synchronisation Kobo indépendante

   PRINCIPES :
   - Données brutes immuables
   - Contrôles automatiques séparés des décisions humaines
   - Règles configurables
   - Traçabilité des décisions
   - Isolation stricte par organisation
   ============================================================ */

(function () {
  'use strict';

  window.UM = window.UM || {};
  UM.pages = UM.pages || {};

  const VERSION = '1.0.0';

  const TABLES = {
    records: 'data_import_records',
    rules: 'data_validation_rules',
    decisions: 'data_validation_decisions',
    history: 'data_validation_history'
  };

  const AUTO_STATUS = {
    NOT_CHECKED: 'not_checked',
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

  const PAGE_SIZE = 30;

  const state = {
    records: [],
    rules: [],
    selectedRecord: null,
    findings: [],
    loading: false,
    error: null,
    filter: 'all',
    page: 0
  };

  /* =========================================================
     1. SERVICES CENTRAUX
     ========================================================= */

  function getSupabase() {
    if (typeof UM.getSupabase !== 'function') {
      throw new Error('Service Supabase indisponible dans core.js.');
    }

    const client = UM.getSupabase();

    if (!client) {
      throw new Error('Connexion Supabase indisponible.');
    }

    return client;
  }

  function getOrganizationId() {
    if (typeof UM.requireOrganization !== 'function') {
      throw new Error('Service organisation indisponible.');
    }

    return UM.requireOrganization();
  }

  function getUserId() {
    if (!UM.state || !UM.state.user || !UM.state.user.id) {
      throw new Error('Utilisateur non authentifié.');
    }

    return UM.state.user.id;
  }

  function now() {
    return new Date().toISOString();
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function parseRawData(record) {
    if (!record || record.raw_data == null) {
      return {};
    }

    if (typeof record.raw_data === 'object') {
      return record.raw_data;
    }

    try {
      return JSON.parse(record.raw_data);
    } catch (_) {
      return {};
    }
  }

  function isEmpty(value) {
    return (
      value === null ||
      value === undefined ||
      String(value).trim() === ''
    );
  }

  function addFinding(list, code, severity, message, field) {
    list.push({
      code: code,
      severity: severity,
      message: message,
      field: field || null
    });
  }

  /* =========================================================
     2. CHARGEMENT DES REGLES
     ========================================================= */

  async function loadRules() {
    const supabase = getSupabase();
    const organizationId = getOrganizationId();

    const { data, error } = await supabase
      .from(TABLES.rules)
      .select('*')
      .eq('organization_id', organizationId);

    if (error) {
      throw new Error(
        'Impossible de charger les règles : ' + error.message
      );
    }

    state.rules = data || [];

    return state.rules;
  }

  function ruleIsActive(rule) {
    if (rule.active !== undefined) return rule.active === true;
    if (rule.is_active !== undefined) return rule.is_active === true;
    if (rule.enabled !== undefined) return rule.enabled === true;

    return true;
  }

  function getRuleType(rule) {
    return String(
      rule.rule_type ||
      rule.rule_code ||
      rule.code ||
      rule.type ||
      ''
    ).toLowerCase();
  }

  function getRuleField(rule) {
    return (
      rule.field_name ||
      rule.field ||
      rule.target_field ||
      null
    );
  }

  /* =========================================================
     3. CONTROLE AUTOMATIQUE : COMPLETUDE
     ========================================================= */

  function checkCompleteness(data, findings) {
    Object.keys(data).forEach(function (field) {
      if (isEmpty(data[field])) {
        addFinding(
          findings,
          'EMPTY_FIELD',
          'warning',
          'Le champ "' + field + '" ne contient aucune valeur.',
          field
        );
      }
    });
  }

  /* =========================================================
     4. CONTROLE AUTOMATIQUE : GPS
     ========================================================= */

  function checkGPS(data, findings) {
    const latitudeFields = [
      'latitude',
      '_latitude',
      'gps_latitude'
    ];

    const longitudeFields = [
      'longitude',
      '_longitude',
      'gps_longitude'
    ];

    let latitude = null;
    let longitude = null;

    latitudeFields.some(function (field) {
      if (!isEmpty(data[field])) {
        latitude = Number(data[field]);
        return true;
      }

      return false;
    });

    longitudeFields.some(function (field) {
      if (!isEmpty(data[field])) {
        longitude = Number(data[field]);
        return true;
      }

      return false;
    });

    if (latitude === null && longitude === null) {
      return;
    }

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      addFinding(
        findings,
        'GPS_INVALID',
        'error',
        'Les coordonnées GPS sont incomplètes ou invalides.'
      );

      return;
    }

    if (
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      addFinding(
        findings,
        'GPS_OUT_OF_RANGE',
        'error',
        'Les coordonnées GPS sont hors des limites autorisées.'
      );
    }
  }

  /* =========================================================
     5. CONTROLE AUTOMATIQUE : DATES
     ========================================================= */

  function checkDates(data, findings) {
    Object.keys(data).forEach(function (field) {
      if (!/(date|_time|datetime)/i.test(field)) {
        return;
      }

      const value = data[field];

      if (isEmpty(value)) {
        return;
      }

      const parsed = Date.parse(value);

      if (!Number.isFinite(parsed)) {
        addFinding(
          findings,
          'INVALID_DATE',
          'warning',
          'La date du champ "' + field + '" est invalide.',
          field
        );
      }
    });
  }

  /* =========================================================
     6. CONTROLE AUTOMATIQUE : VALEURS SUSPECTES
     ========================================================= */

  function checkSuspiciousValues(data, findings) {
    Object.keys(data).forEach(function (field) {
      const value = data[field];

      if (typeof value === 'number' && !Number.isFinite(value)) {
        addFinding(
          findings,
          'INVALID_NUMBER',
          'warning',
          'Valeur numérique non valide dans "' + field + '".',
          field
        );
      }

      if (
        typeof value === 'string' &&
        value.length > 10000
      ) {
        addFinding(
          findings,
          'UNUSUAL_LENGTH',
          'warning',
          'Valeur anormalement longue dans "' + field + '".',
          field
        );
      }
    });
  }

  /* =========================================================
     7. APPLICATION DES REGLES CONFIGUREES
     ========================================================= */

  function checkConfiguredRules(data, findings) {
    state.rules
      .filter(ruleIsActive)
      .forEach(function (rule) {
        const type = getRuleType(rule);
        const field = getRuleField(rule);

        if (!field) return;

        const value = data[field];

        if (
          type.includes('required') ||
          type.includes('complet')
        ) {
          if (isEmpty(value)) {
            addFinding(
              findings,
              'RULE_REQUIRED',
              'error',
              'Champ obligatoire manquant : ' + field,
              field
            );
          }
        }

        if (
          type.includes('numeric') ||
          type.includes('number')
        ) {
          if (!isEmpty(value) && !Number.isFinite(Number(value))) {
            addFinding(
              findings,
              'RULE_NUMERIC',
              'error',
              'La valeur de "' + field + '" doit être numérique.',
              field
            );
          }
        }

        if (type.includes('email')) {
          if (
            !isEmpty(value) &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value))
          ) {
            addFinding(
              findings,
              'RULE_EMAIL',
              'warning',
              'Adresse électronique invalide.',
              field
            );
          }
        }

        if (type.includes('min')) {
          const minimum = Number(
            rule.minimum_value !== undefined
              ? rule.minimum_value
              : rule.min_value
          );

          if (
            !isEmpty(value) &&
            Number.isFinite(minimum) &&
            Number(value) < minimum
          ) {
            addFinding(
              findings,
              'RULE_MINIMUM',
              'warning',
              'Valeur inférieure au minimum autorisé.',
              field
            );
          }
        }

        if (type.includes('max')) {
          const maximum = Number(
            rule.maximum_value !== undefined
              ? rule.maximum_value
              : rule.max_value
          );

          if (
            !isEmpty(value) &&
            Number.isFinite(maximum) &&
            Number(value) > maximum
          ) {
            addFinding(
              findings,
              'RULE_MAXIMUM',
              'warning',
              'Valeur supérieure au maximum autorisé.',
              field
            );
          }
        }
      });
  }

  /* =========================================================
     8. DETECTION DES DOUBLONS
     ========================================================= */

  function getRecordFingerprint(record) {
    const data = parseRawData(record);

    const identity = {
      source_id: record.source_id || null,
      enumerator: data.username || data._submitted_by || null,
      date: record.submitted_at || data._submission_time || null,
      values: data
    };

    return JSON.stringify(identity);
  }

  function checkDuplicate(record, records, findings) {
    const fingerprint = getRecordFingerprint(record);

    const duplicate = records.some(function (other) {
      if (other.id === record.id) return false;

      return getRecordFingerprint(other) === fingerprint;
    });

    if (duplicate) {
      addFinding(
        findings,
        'POSSIBLE_DUPLICATE',
        'warning',
        'Une autre soumission présente les mêmes données.'
      );
    }
  }

  /* =========================================================
     9. MOTEUR UNIVERSEL DE CONTROLE
     ========================================================= */

  function evaluateRecord(record, records) {
    const data = parseRawData(record);
    const findings = [];

    checkCompleteness(data, findings);
    checkGPS(data, findings);
    checkDates(data, findings);
    checkSuspiciousValues(data, findings);
    checkConfiguredRules(data, findings);
    checkDuplicate(record, records || [], findings);

    const hasError = findings.some(function (item) {
      return item.severity === 'error';
    });

    const hasWarning = findings.length > 0;

    let status = AUTO_STATUS.PASSED;

    if (hasError) {
      status = AUTO_STATUS.BLOCKED;
    } else if (hasWarning) {
      status = AUTO_STATUS.WARNINGS;
    }

    return {
      auto_status: status,
      findings: findings,
      rules_version: VERSION,
      checked_at: now()
    };
  }

  /* =========================================================
     10. CHARGEMENT DES SOUMISSIONS
     ========================================================= */

  async function loadRecords() {
    const supabase = getSupabase();
    const organizationId = getOrganizationId();

    state.loading = true;

    const { data, error } = await supabase
      .from(TABLES.records)
      .select('*')
      .eq('organization_id', organizationId)
      .order('submitted_at', { ascending: false })
      .range(
        state.page * PAGE_SIZE,
        (state.page + 1) * PAGE_SIZE - 1
      );

    state.loading = false;

    if (error) {
      throw new Error(
        'Erreur de chargement des soumissions : ' + error.message
      );
    }

    state.records = data || [];

    return state.records;
  }

  /* =========================================================
     11. EXECUTION DES CONTROLES
     ========================================================= */

  async function runChecks() {
    await loadRules();
    await loadRecords();

    const results = state.records.map(function (record) {
      return {
        record: record,
        result: evaluateRecord(record, state.records)
      };
    });

    state.lastResults = results;

    return results;
  }

  /* =========================================================
     12. ENREGISTREMENT DES DECISIONS HUMAINES
     ========================================================= */

  /*
     Les décisions humaines sont volontairement séparées
     des résultats automatiques.

     Les colonnes exactes des tables de décision et d'historique
     doivent être respectées. Aucun champ raw_data n'est modifié.
  */

  async function saveHumanDecision(record, decision, reason) {
    const supabase = getSupabase();
    const organizationId = getOrganizationId();
    const userId = getUserId();

    const allowed = [
      REVIEW_STATUS.VALIDATED,
      REVIEW_STATUS.REJECTED,
      REVIEW_STATUS.CORRECTION
    ];

    if (allowed.indexOf(decision) === -1) {
      throw new Error('Décision humaine non reconnue.');
    }

    if (!reason || !String(reason).trim()) {
      throw new Error(
        'Un motif doit accompagner la décision humaine.'
      );
    }

    /*
       La décision automatique n'autorise pas à elle seule
       une validation ou un rejet humain.
    */

    const payload = {
      record_id: record.id,
      organization_id: organizationId,
      review_status: decision,
      reviewer_id: userId,
      reviewed_at: now(),
      reason: String(reason).trim()
    };

    const { data: previous, error: readError } = await supabase
      .from(TABLES.decisions)
      .select('*')
      .eq('record_id', record.id)
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (readError) {
      throw new Error(
        'Impossible de consulter la décision précédente : ' +
        readError.message
      );
    }

    let writeResult;

    if (previous) {
      writeResult = await supabase
        .from(TABLES.decisions)
        .update(payload)
        .eq('record_id', record.id)
        .eq('organization_id', organizationId);
    } else {
      writeResult = await supabase
        .from(TABLES.decisions)
        .insert(payload);
    }

    if (writeResult.error) {
      throw new Error(
        'Enregistrement de la décision impossible : ' +
        writeResult.error.message
      );
    }

    /*
       L'historique doit être alimenté avec le schéma exact
       de data_validation_history.
       Aucune écriture approximative n'est effectuée.
    */

    if (typeof UM.log === 'function') {
      UM.log('kobo_validation_decision', {
        record_id: record.id,
        organization_id: organizationId,
        previous_status: previous
          ? previous.review_status
          : null,
        new_status: decision,
        reviewer_id: userId,
        reason: String(reason).trim()
      });
    }

    return true;
  }

  /* =========================================================
     13. AFFICHAGE DES STATUTS
     ========================================================= */

  function statusLabel(status) {
    const labels = {
      not_checked: 'Non contrôlé',
      passed: 'Contrôle réussi',
      warnings: 'Anomalies à examiner',
      blocked: 'Anomalies critiques',
      pending_review: 'En attente de revue',
      validated: 'Validé',
      rejected: 'Rejeté',
      correction_requested: 'Correction demandée'
    };

    return labels[status] || status || 'Non renseigné';
  }

  function statusClass(status) {
    const classes = {
      passed: 'success',
      validated: 'success',
      warnings: 'warning',
      pending_review: 'warning',
      blocked: 'danger',
      rejected: 'danger',
      correction_requested: 'info'
    };

    return classes[status] || 'secondary';
  }

  /* =========================================================
     14. AFFICHAGE DES ANOMALIES
     ========================================================= */

  function renderFindings(findings) {
    if (!findings || !findings.length) {
      return '<p class="um-validation-empty">' +
        'Aucune anomalie détectée automatiquement.' +
        '</p>';
    }

    return findings.map(function (item) {
      return `
        <div class="um-validation-finding ${escapeHTML(item.severity)}">
          <strong>${escapeHTML(item.code)}</strong>
          <p>${escapeHTML(item.message)}</p>
          ${
            item.field
              ? '<small>Champ : ' + escapeHTML(item.field) + '</small>'
              : ''
          }
        </div>
      `;
    }).join('');
  }

  /* =========================================================
     15. INTERFACE PRINCIPALE
     ========================================================= */

  function renderPage(container) {
    const results = state.lastResults || [];

    container.innerHTML = `
      <section class="um-validation-kobo">

        <header class="um-validation-header">
          <div>
            <h2>Validation universelle des données Kobo</h2>
            <p>
              Contrôle automatique, revue humaine et traçabilité.
            </p>
            <small>Version ${VERSION}</small>
          </div>

          <button
            type="button"
            id="um-kobo-run-checks"
            class="btn btn-primary">
            Exécuter les contrôles
          </button>
        </header>

        <div class="um-validation-summary">
          <div>
            <strong>${results.length}</strong>
            <span>Soumissions chargées</span>
          </div>
          <div>
            <strong>
              ${results.filter(x =>
                x.result.auto_status === 'passed'
              ).length}
            </strong>
            <span>Contrôles réussis</span>
          </div>
          <div>
            <strong>
              ${results.filter(x =>
                x.result.auto_status === 'warnings'
              ).length}
            </strong>
            <span>À examiner</span>
          </div>
          <div>
            <strong>
              ${results.filter(x =>
                x.result.auto_status === 'blocked'
              ).length}
            </strong>
            <span>Anomalies critiques</span>
          </div>
        </div>

        <div class="um-validation-list">
          ${
            results.length
              ? results.map(function (item, index) {
                  const record = item.record;
                  const result = item.result;

                  return `
                    <article class="um-validation-card">
                      <div>
                        <strong>
                          ${escapeHTML(
                            record.source_record_id ||
                            record.id ||
                            ('Soumission ' + (index + 1))
                          )}
                        </strong>

                        <p>
                          ${escapeHTML(record.source_id || 'Source Kobo')}
                        </p>

                        <span class="um-validation-badge ${statusClass(result.auto_status)}">
                          ${statusLabel(result.auto_status)}
                        </span>

                        <p>
                          ${result.findings.length}
                          anomalie(s) détectée(s)
                        </p>
                      </div>

                      <button
                        type="button"
                        class="btn btn-outline-primary"
                        data-validation-index="${index}">
                        Examiner
                      </button>
                    </article>
                  `;
                }).join('')
              : '<p>Aucune soumission chargée.</p>'
          }
        </div>

        <div id="um-validation-detail"></div>

      </section>
    `;

    bindEvents(container);
  }

  /* =========================================================
     16. DETAIL D'UNE SOUMISSION
     ========================================================= */

  function showRecordDetail(container, index) {
    const item = state.lastResults[index];

    if (!item) return;

    state.selectedRecord = item.record;
    state.findings = item.result.findings;

    const detail = container.querySelector(
      '#um-validation-detail'
    );

    if (!detail) return;

    detail.innerHTML = `
      <section class="um-validation-detail">
        <h3>Détail du contrôle</h3>

        <p>
          <strong>Résultat automatique :</strong>
          ${statusLabel(item.result.auto_status)}
        </p>

        <p>
          <strong>Version des règles :</strong>
          ${escapeHTML(item.result.rules_version)}
        </p>

        <h4>Anomalies détectées</h4>

        ${renderFindings(item.result.findings)}

        <h4>Décision du contrôleur</h4>

        <textarea
          id="um-validation-reason"
          rows="3"
          placeholder="Motif obligatoire de la décision">
        </textarea>

        <div class="um-validation-actions">
          <button
            type="button"
            data-human-decision="validated">
            Valider
          </button>

          <button
            type="button"
            data-human-decision="correction_requested">
            Demander une correction
          </button>

          <button
            type="button"
            data-human-decision="rejected">
            Rejeter
          </button>
        </div>
      </section>
    `;
  }

  /* =========================================================
     17. EVENEMENTS
     ========================================================= */

  function bindEvents(container) {
    const runButton = container.querySelector(
      '#um-kobo-run-checks'
    );

    if (runButton) {
      runButton.addEventListener('click', async function () {
        runButton.disabled = true;
        runButton.textContent = 'Contrôles en cours...';

        try {
          await runChecks();
          renderPage(container);
        } catch (error) {
          showError(container, error.message);
        }
      });
    }

    container.querySelectorAll('[data-validation-index]')
      .forEach(function (button) {
        button.addEventListener('click', function () {
          showRecordDetail(
            container,
            Number(button.dataset.validationIndex)
          );
        });
      });

    container.querySelectorAll('[data-human-decision]')
      .forEach(function (button) {
        button.addEventListener('click', async function () {
          if (!state.selectedRecord) return;

          const reason = container.querySelector(
            '#um-validation-reason'
          );

          try {
            button.disabled = true;

            await saveHumanDecision(
              state.selectedRecord,
              button.dataset.humanDecision,
              reason ? reason.value : ''
            );

            alert('Décision enregistrée.');

            await runChecks();
            renderPage(container);

          } catch (error) {
            button.disabled = false;
            alert(error.message);
          }
        });
      });
  }

  /* =========================================================
     18. ERREURS
     ========================================================= */

  function showError(container, message) {
    const old = container.querySelector(
      '.um-validation-error'
    );

    if (old) old.remove();

    const box = document.createElement('div');

    box.className = 'um-validation-error';
    box.textContent = message;

    container.prepend(box);
  }

  /* =========================================================
     19. PAGE U-MEAL
     ========================================================= */

  UM.pages.validationKobo = async function (container) {
    if (!container) {
      throw new Error('Conteneur de page introuvable.');
    }

    container.innerHTML = `
      <section class="um-validation-loading">
        Chargement du moteur de validation Kobo...
      </section>
    `;

    try {
      await runChecks();
      renderPage(container);
    } catch (error) {
      container.innerHTML = `
        <div class="um-validation-error">
          ${escapeHTML(error.message)}
        </div>
      `;
    }
  };

  /* =========================================================
     20. API PUBLIQUE
     ========================================================= */

  UM.KoboValidation = {
    version: VERSION,
    runChecks: runChecks,
    evaluateRecord: evaluateRecord,
    loadRules: loadRules,
    loadRecords: loadRecords,
    saveHumanDecision: saveHumanDecision,
    getState: function () {
      return state;
    },
    statuses: {
      automatic: AUTO_STATUS,
      human: REVIEW_STATUS
    }
  };

})();
