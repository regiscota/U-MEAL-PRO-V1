/* =====================================================
   U-MEAL PRO
   PAGES ET MODULES
   Version 5.0
   Compatible avec core.js 7.0 et ui.js 3.0
   SUPABASE + INDEXEDDB
   ===================================================== */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM || !UM.h) {
    throw new Error(
      'Les fichiers core.js et ui.js doivent être chargés avant pages.js.'
    );
  }

  const h = UM.h;
  const btn = window.btn;
  const run = window.run;

  UM.pages = {};
  const P = UM.pages;

  // ==================================================
  // 1. OUTILS COMMUNS
  // ==================================================

  function heading(title, description) {
    return h(
      'div',
      { className: 'page-heading' },
      h('h2', null, title),
      description ? h('p', null, description) : null
    );
  }

  function stat(label, value, description) {
    return h(
      'div',
      { className: 'stat' },
      h('small', null, label),
      h('b', null, String(value)),
      description ? h('small', null, description) : null
    );
  }

  function card(title, content) {
    return h(
      'div',
      { className: 'card' },
      title ? h('h3', null, title) : null,
      content
    );
  }

  function emptyMessage(message) {
    return h('div', { className: 'card' }, message);
  }

  function currentOrg() {
    return typeof UM.organization === 'function'
      ? UM.organization()
      : null;
  }

  function currentOrgId() {
    const org = currentOrg();
    return org ? org.id : null;
  }

  function orgRequired() {
    return currentOrgId()
      ? null
      : emptyMessage(
          'Sélectionnez une organisation pour accéder à ses données.'
        );
  }

  function refreshPage() {
    if (typeof UM.refresh === 'function') {
      UM.refresh();
    }
  }

  function navigateTo(page) {
    if (typeof UM.navigate === 'function') {
      UM.navigate(page);
    }
  }

  function safeText(value) {
    if (
      value === null ||
      value === undefined ||
      value === ''
    ) {
      return '—';
    }

    return String(value);
  }

  function numberOrNull(value) {
    if (
      value === '' ||
      value === null ||
      value === undefined
    ) {
      return null;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
      throw new Error(
        'Veuillez saisir une valeur numérique valide.'
      );
    }

    return number;
  }

  function dateOrNull(value) {
    return value ? String(value) : null;
  }

  function belongsToOrg(row, orgId) {
    return row && (
      row.orgId === orgId ||
      row.organization_id === orgId
    );
  }

  async function getOrgRecords(store) {
    const orgId = currentOrgId();

    if (!orgId) {
      return [];
    }

    const rows = await UM.all(store);

    return (rows || []).filter(row =>
      belongsToOrg(row, orgId)
    );
  }

  async function orgProjects() {
    return getOrgRecords('projects');
  }

  async function orgBeneficiaries() {
    return getOrgRecords('beneficiaries');
  }

  async function orgActivities() {
    return getOrgRecords('activities');
  }

  async function orgIndicators() {
    return getOrgRecords('indicators');
  }

  function userId() {
    const user = UM.user();
    return user ? user.id : null;
  }

  function isOrgAdmin() {
    return (
      typeof UM.isOrgAdmin === 'function' &&
      UM.isOrgAdmin()
    );
  }

  function isSuperAdmin() {
    return (
      typeof UM.isSuper === 'function' &&
      UM.isSuper()
    );
  }

  function canCreateMemberRecord() {
    return (
      typeof UM.can === 'function' &&
      UM.can('create')
    );
  }

  function canEditBeneficiary(row) {
    if (!row) return false;

    const creator = row.created_by || row.createdBy;

    return isOrgAdmin() ||
      (creator && creator === userId());
  }

  function requireAdmin(message) {
    if (!isOrgAdmin()) {
      throw new Error(
        message ||
        'Cette opération est réservée à l’administrateur de l’organisation.'
      );
    }
  }

  function requireMemberCreation() {
    if (!canCreateMemberRecord()) {
      throw new Error(
        'Vous ne disposez pas des droits nécessaires pour créer cet enregistrement.'
      );
    }
  }

  async function saveCloudRecord(
    store,
    data,
    existingId
  ) {
    const orgId = currentOrgId();

    if (!orgId) {
      throw new Error('Aucune organisation active.');
    }

    const record = {
      ...data,
      id: existingId || data.id || UM.id(),
      orgId: orgId
    };

    await UM.save(store, record);

    if (typeof UM.log === 'function') {
      await UM.log(
        existingId
          ? 'UPDATE_' + store.toUpperCase()
          : 'CREATE_' + store.toUpperCase(),
        record.id
      );
    }

    return record;
  }

  async function deleteCloudRecord(store, row) {
    if (!row || !row.id) {
      throw new Error('Enregistrement introuvable.');
    }

    await UM.remove(store, row.id);

    if (typeof UM.log === 'function') {
      await UM.log(
        'DELETE_' + store.toUpperCase(),
        row.id
      );
    }
  }

  function showForm(title, fields, callback) {
    UM.formModal(title, fields, callback);
  }

  function actionButton(label, callback, variant) {
    return btn(
      label,
      run(async function () {
        try {
          await callback();
        } catch (error) {
          UM.toast(
            error.message || 'Une erreur est survenue.'
          );
        }
      }),
      variant || 'secondary'
    );
  }

  function confirmDelete(message) {
    return window.confirm(
      message ||
      'Confirmez-vous la suppression de cet enregistrement ?'
    );
  }

  function selectOptions(values) {
    return values.map(item => ({
      value: item.value,
      label: item.label
    }));
  }

  function normalized(value) {
    return String(value || '')
      .trim()
      .toLowerCase();
  }

  function formatNumber(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
      return '0';
    }

    return number.toLocaleString('fr-FR');
  }

  function percent(value, total) {
    if (!total) return 0;

    return Math.round(
      (value / total) * 100
    );
  }

  function countBy(rows, key) {
    const result = {};

    (rows || []).forEach(row => {
      const value = row[key] || 'Non renseigné';
      result[value] = (result[value] || 0) + 1;
    });

    return result;
  }

  function chartEmpty(message) {
    return h(
      'div',
      { className: 'chart-empty' },
      message
    );
  }

  /*
   * Graphique SVG natif.
   * Aucun chiffre fictif n'est créé.
   * Les valeurs affichées proviennent des données reçues.
   */

  function createBarChart(title, items) {
    const container = h(
      'div',
      { className: 'card chart-card' },
      h('h3', null, title)
    );

    if (!items || !items.length) {
      container.appendChild(
        chartEmpty('Aucune donnée disponible pour ce graphique.')
      );

      return container;
    }

    const validItems = items
      .map(item => ({
        label: String(item.label || 'Non renseigné'),
        value: Number(item.value) || 0
      }))
      .filter(item => item.value >= 0);

    if (!validItems.length) {
      container.appendChild(
        chartEmpty('Aucune donnée exploitable.')
      );

      return container;
    }

    const max = Math.max(
      1,
      ...validItems.map(item => item.value)
    );

    const width = 640;
    const rowHeight = 42;
    const top = 15;
    const left = 170;
    const chartWidth = 390;
    const height = Math.max(
      100,
      top + validItems.length * rowHeight + 15
    );

    const svg = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'svg'
    );

    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute(
      'aria-label',
      title
    );

    validItems.forEach((item, index) => {
      const y = top + index * rowHeight;
      const barWidth = Math.max(
        item.value > 0 ? 2 : 0,
        (item.value / max) * chartWidth
      );

      const label = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'text'
      );

      label.setAttribute('x', '5');
      label.setAttribute('y', String(y + 17));
      label.setAttribute('font-size', '12');
      label.textContent =
        item.label.length > 22
          ? item.label.slice(0, 19) + '…'
          : item.label;

      const bar = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'rect'
      );

      bar.setAttribute('x', String(left));
      bar.setAttribute('y', String(y));
      bar.setAttribute('width', String(barWidth));
      bar.setAttribute('height', '22');
      bar.setAttribute('rx', '5');
      bar.setAttribute('class', 'bar');

      const value = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'text'
      );

      value.setAttribute(
        'x',
        String(left + barWidth + 8)
      );

      value.setAttribute(
        'y',
        String(y + 16)
      );

      value.setAttribute('font-size', '12');
      value.textContent = formatNumber(item.value);

      svg.appendChild(label);
      svg.appendChild(bar);
      svg.appendChild(value);
    });

    container.appendChild(svg);

    return container;
  }

  function chartItemsFromCounts(counts) {
    return Object.keys(counts).map(key => ({
      label: key,
      value: counts[key]
    }));
  }

  // ==================================================
  // 2. TABLEAU DE BORD
  // ==================================================

  P.accueil = {
    title: 'Accueil',

    async render(c) {
      c.append(
        heading(
          'Tableau de bord',
          'Vue générale de votre organisation, de vos projets et de vos résultats.'
        )
      );

      const user = UM.user();
      const org = currentOrg();

      c.append(
        card(
          'Bienvenue sur U-MEAL PRO',
          h(
            'div',
            null,
            h(
              'p',
              null,
              user
                ? safeText(
                    user.full_name ||
                    user.name ||
                    user.email
                  )
                : ''
            ),
            h(
              'small',
              null,
              user
                ? safeText(
                    user.global_role ||
                    user.platform_role ||
                    user.role
                  )
                : ''
            )
          )
        )
      );

      if (isSuperAdmin()) {
        const organizations =
          UM.organizations() || [];

        c.append(
          h(
            'div',
            { className: 'cards' },
            stat(
              'Organisations',
              organizations.length,
              'Organisations accessibles'
            )
          ),
          card(
            'Administration générale',
            h(
              'div',
              null,
              h(
                'p',
                null,
                'Vous êtes connecté en tant que Super Administrateur.'
              ),
              btn(
                'Consulter les organisations',
                () => navigateTo('organisations'),
                'primary'
              )
            )
          )
        );
      }

      if (!org) {
        c.append(
          emptyMessage(
            'Aucune organisation active. Sélectionnez une organisation pour consulter son tableau de bord.'
          )
        );

        c.append(
          card(
            'U-MEAL PRO',
            h(
              'div',
              null,
              h(
                'p',
                null,
                'Plateforme universelle de gestion des organisations, programmes, projets, suivi-évaluation, redevabilité et apprentissage.'
              ),
              h(
                'small',
                null,
                'Version ' + UM.VERSION
              )
            )
          )
        );

        return;
      }

      const [
        projects,
        beneficiaries,
        activities,
        indicators
      ] = await Promise.all([
        orgProjects(),
        orgBeneficiaries(),
        orgActivities(),
        orgIndicators()
      ]);

      c.append(
        card(
          'Organisation active',
          h(
            'div',
            null,
            h('b', null, safeText(org.name)),
            h(
              'p',
              null,
              'Code : ' + safeText(org.code)
            ),
            h(
              'small',
              null,
              'Les données ci-dessous correspondent à cette organisation.'
            )
          )
        )
      );

      c.append(
        h(
          'div',
          { className: 'cards' },
          stat('Projets', projects.length),
          stat('Bénéficiaires', beneficiaries.length),
          stat('Activités', activities.length),
          stat('Indicateurs', indicators.length)
        )
      );

      // Graphique des projets par statut.

      c.append(
        createBarChart(
          'Projets par statut',
          chartItemsFromCounts(
            countBy(projects, 'status')
          )
        )
      );

      // Graphique des bénéficiaires par sexe.

      c.append(
        createBarChart(
          'Bénéficiaires par sexe',
          chartItemsFromCounts(
            countBy(beneficiaries, 'sex')
          )
        )
      );

      // Graphique des activités par statut.

      c.append(
        createBarChart(
          'Activités par statut',
          chartItemsFromCounts(
            countBy(activities, 'status')
          )
        )
      );

      // Graphique des indicateurs par type.

      const indicatorTypeCounts = {};

      indicators.forEach(row => {
        const type =
          row.type ||
          row.indicator_type ||
          'Non renseigné';

        indicatorTypeCounts[type] =
          (indicatorTypeCounts[type] || 0) + 1;
      });

      c.append(
        createBarChart(
          'Indicateurs par niveau de résultat',
          chartItemsFromCounts(indicatorTypeCounts)
        )
      );

      c.append(
        card(
          'État des données',
          h(
            'div',
            null,
            h(
              'p',
              null,
              'Les graphiques sont calculés à partir des enregistrements accessibles pour l’organisation active.'
            ),
            h(
              'small',
              null,
              'Les indicateurs de performance et les résultats validés seront intégrés après la mise en place du module de validation des données.'
            )
          )
        )
      );

      c.append(
        card(
          'U-MEAL PRO',
          h(
            'div',
            null,
            h(
              'p',
              null,
              'Plateforme universelle de gestion des organisations, programmes, projets, suivi-évaluation, redevabilité et apprentissage.'
            ),
            h(
              'small',
              null,
              'Version ' + UM.VERSION
            )
          )
        )
      );
    }
  };

  // ==================================================
  // 3. ORGANISATIONS
  // ==================================================

  P.organisations = {
    title: 'Organisations',

    async render(c) {
      c.append(
        heading(
          'Organisations',
          'Consultation et sélection des organisations accessibles.'
        )
      );

      if (!isSuperAdmin()) {
        c.append(
          emptyMessage(
            'Seul le Super Administrateur peut consulter la liste générale des organisations.'
          )
        );

        return;
      }

      const rows = UM.organizations() || [];
      const activeOrg = currentOrg();

      c.append(
        card(
          'Gestion des organisations',
          h(
            'p',
            null,
            'La création et la modification des organisations nécessitent un module d’administration dédié et une validation des règles de sécurité Supabase.'
          )
        )
      );

      c.append(
        UM.table(
          [
            {
              label: 'Nom',
              key: 'name'
            },
            {
              label: 'Code',
              key: 'code'
            },
            {
              label: 'État',
              render: row => UM.badge(
                row.active ? 'Active' : 'Inactive',
                row.active ? 'ok' : 'mid'
              )
            },
            {
              label: 'Sélection',
              render: row => {
                const selected =
                  activeOrg &&
                  activeOrg.id === row.id;

                return selected
                  ? UM.badge(
                      'Organisation active',
                      'ok'
                    )
                  : actionButton(
                      'Sélectionner',
                      async () => {
                        await UM.switchOrg(row.id);

                        UM.toast(
                          'Organisation sélectionnée.'
                        );

                        refreshPage();
                      }
                    );
              }
            }
          ],
          rows,
          { search: true }
        )
      );
    }
  };

  // ==================================================
  // 4. PROJETS
  // ==================================================

  function projectFields(row) {
    row = row || {};

    return [
      {
        name: 'name',
        label: 'Nom du projet',
        required: true,
        value: row.name || ''
      },
      {
        name: 'code',
        label: 'Code du projet',
        required: true,
        value: row.code || ''
      },
      {
        name: 'sector',
        label: 'Secteur',
        value: row.sector || ''
      },
      {
        name: 'description',
        label: 'Description',
        type: 'textarea',
        value: row.description || ''
      },
      {
        name: 'objective',
        label: 'Objectif général',
        type: 'textarea',
        value: row.objective || ''
      },
      {
        name: 'startDate',
        label: 'Date de début',
        type: 'date',
        value: row.startDate || row.start_date || ''
      },
      {
        name: 'endDate',
        label: 'Date de fin',
        type: 'date',
        value: row.endDate || row.end_date || ''
      },
      {
        name: 'budget',
        label: 'Budget prévisionnel',
        type: 'number',
        value:
          row.budget ??
          row.budget_amount ??
          row.budgetAmount ??
          ''
      },
      {
        name: 'currency',
        label: 'Devise',
        value: row.currency || 'XAF'
      }
    ];
  }

  P.projets = {
    title: 'Projets',

    async render(c) {
      c.append(
        heading(
          'Gestion des projets',
          'Création, consultation et administration des projets de votre organisation.'
        )
      );

      if (!currentOrgId()) {
        c.append(orgRequired());
        return;
      }

      const rows = await orgProjects();

      if (isOrgAdmin()) {
        c.append(
          btn(
            '+ Nouveau projet',
            () => {
              showForm(
                'Créer un projet',
                projectFields(),
                async data => {
                  requireAdmin();

                  if (
                    data.endDate &&
                    data.startDate &&
                    data.endDate < data.startDate
                  ) {
                    throw new Error(
                      'La date de fin doit être postérieure à la date de début.'
                    );
                  }

                  const existing = await orgProjects();

                  if (
                    existing.some(row =>
                      normalized(row.code) ===
                      normalized(data.code)
                    )
                  ) {
                    throw new Error(
                      'Ce code projet existe déjà dans cette organisation.'
                    );
                  }

                  await saveCloudRecord(
                    'projects',
                    {
                      name: String(data.name).trim(),
                      code: String(data.code).trim(),
                      sector: data.sector || null,
                      description: data.description || null,
                      objective: data.objective || null,
                      startDate: dateOrNull(data.startDate),
                      endDate: dateOrNull(data.endDate),

                      // Le moteur core.js 7.0 attend "budget".
                      // Il convertit ce champ vers budget_amount.
                      budget: numberOrNull(data.budget),

                      currency: data.currency || 'XAF',
                      status: 'draft'
                    }
                  );

                  UM.toast(
                    'Projet enregistré dans Supabase.'
                  );

                  refreshPage();
                }
              );
            },
            'primary'
          )
        );
      } else {
        c.append(
          emptyMessage(
            'La création et la modification des projets sont réservées à l’administrateur de l’organisation.'
          )
        );
      }

      c.append(
        UM.table(
          [
            {
              label: 'Code',
              key: 'code'
            },
            {
              label: 'Projet',
              key: 'name'
            },
            {
              label: 'Secteur',
              key: 'sector'
            },
            {
              label: 'Début',
              render: row => safeText(
                row.startDate || row.start_date
              )
            },
            {
              label: 'Fin',
              render: row => safeText(
                row.endDate || row.end_date
              )
            },
            {
              label: 'Budget',
              render: row => {
                const value =
                  row.budget ??
                  row.budget_amount ??
                  row.budgetAmount;

                return value === null ||
                  value === undefined
                  ? '—'
                  : formatNumber(value) +
                    ' ' +
                    safeText(row.currency || 'XAF');
              }
            },
            {
              label: 'Statut',
              key: 'status'
            },
            {
              label: 'Actions',

              render: row => isOrgAdmin()
                ? h(
                    'div',
                    { className: 'actions' },

                    actionButton(
                      'Modifier',
                      async () => {
                        showForm(
                          'Modifier le projet',
                          projectFields(row),
                          async data => {
                            requireAdmin();

                            if (
                              data.endDate &&
                              data.startDate &&
                              data.endDate < data.startDate
                            ) {
                              throw new Error(
                                'La date de fin doit être postérieure à la date de début.'
                              );
                            }

                            const existing =
                              await orgProjects();

                            if (
                              existing.some(item =>
                                item.id !== row.id &&
                                normalized(item.code) ===
                                normalized(data.code)
                              )
                            ) {
                              throw new Error(
                                'Ce code projet est déjà utilisé.'
                              );
                            }

                            await saveCloudRecord(
                              'projects',
                              {
                                name: String(data.name).trim(),
                                code: String(data.code).trim(),
                                sector: data.sector || null,
                                description: data.description || null,
                                objective: data.objective || null,
                                startDate: dateOrNull(data.startDate),
                                endDate: dateOrNull(data.endDate),
                                budget: numberOrNull(data.budget),
                                currency: data.currency || 'XAF',
                                status: row.status || 'draft'
                              },
                              row.id
                            );

                            UM.toast('Projet modifié.');
                            refreshPage();
                          }
                        );
                      }
                    ),

                    actionButton(
                      'Supprimer',
                      async () => {
                        requireAdmin();

                        if (
                          !confirmDelete(
                            'Supprimer définitivement ce projet ?'
                          )
                        ) {
                          return;
                        }

                        await deleteCloudRecord(
                          'projects',
                          row
                        );

                        UM.toast('Projet supprimé.');
                        refreshPage();
                      },
                      'danger'
                    )
                  )
                : '—'
            }
          ],
          rows,
          { search: true }
        )
      );
    }
  };

  // ==================================================
  // 5. BENEFICIAIRES
  // ==================================================

  function beneficiaryFields(row) {
    row = row || {};

    return [
      {
        name: 'code',
        label: 'Code bénéficiaire',
        required: true,
        value:
          row.code ||
          row.beneficiary_code ||
          ''
      },
      {
        name: 'name',
        label: 'Nom complet',
        required: true,
        value:
          row.name ||
          row.full_name ||
          ''
      },
      {
        name: 'sex',
        label: 'Sexe',
        type: 'select',
        options: selectOptions([
          { value: 'female', label: 'Femme' },
          { value: 'male', label: 'Homme' },
          { value: 'other', label: 'Autre' },
          {
            value: 'not_specified',
            label: 'Non précisé'
          }
        ]),
        value: row.sex || 'not_specified'
      },
      {
        name: 'age',
        label: 'Âge',
        type: 'number',
        value:
          row.age ??
          row.age_years ??
          ''
      },
      {
        name: 'phone',
        label: 'Téléphone',
        value: row.phone || ''
      },
      {
        name: 'country',
        label: 'Pays',
        value: row.country || ''
      },
      {
        name: 'region',
        label: 'Région',
        value: row.region || ''
      },
      {
        name: 'prefecture',
        label: 'Préfecture',
        value: row.prefecture || ''
      },
      {
        name: 'subPrefecture',
        label: 'Sous-préfecture',
        value:
          row.subPrefecture ||
          row.sub_prefecture ||
          ''
      },
      {
        name: 'locality',
        label: 'Localité',
        value: row.locality || ''
      },
      {
        name: 'category',
        label: 'Catégorie',
        value: row.category || ''
      },
      {
        name: 'vulnerabilityCategory',
        label: 'Catégorie de vulnérabilité',
        value:
          row.vulnerabilityCategory ||
          row.vulnerability_category ||
          ''
      },
      {
        name: 'consentRecorded',
        label: 'Consentement enregistré',
        type: 'select',
        options: selectOptions([
          { value: 'false', label: 'Non' },
          { value: 'true', label: 'Oui' }
        ]),
        value: String(
          row.consentRecorded ??
          row.consent_recorded ??
          false
        )
      }
    ];
  }

  P.beneficiaires = {
    title: 'Bénéficiaires',

    async render(c) {
      c.append(
        heading(
          'Gestion des bénéficiaires',
          'Enregistrement et consultation des personnes, ménages et communautés bénéficiaires.'
        )
      );

      if (!currentOrgId()) {
        c.append(orgRequired());
        return;
      }

      const rows = await orgBeneficiaries();

      if (canCreateMemberRecord()) {
        c.append(
          btn(
            '+ Nouveau bénéficiaire',
            () => {
              showForm(
                'Enregistrer un bénéficiaire',
                beneficiaryFields(),
                async data => {
                  requireMemberCreation();

                  const age = numberOrNull(data.age);

                  if (
                    age !== null &&
                    (
                      !Number.isInteger(age) ||
                      age < 0 ||
                      age > 120
                    )
                  ) {
                    throw new Error(
                      'Veuillez saisir un âge entier entre 0 et 120.'
                    );
                  }

                  const existing =
                    await orgBeneficiaries();

                  if (
                    existing.some(row =>
                      String(
                        row.code ||
                        row.beneficiary_code ||
                        ''
                      ).trim() ===
                      String(data.code || '').trim()
                    )
                  ) {
                    throw new Error(
                      'Ce code bénéficiaire existe déjà dans cette organisation.'
                    );
                  }

                  await saveCloudRecord(
                    'beneficiaries',
                    {
                      code: String(data.code).trim(),
                      name: String(data.name).trim(),
                      sex: data.sex || 'not_specified',
                      age: age,
                      phone: data.phone || null,
                      country: data.country || null,
                      region: data.region || null,
                      prefecture: data.prefecture || null,
                      subPrefecture:
                        data.subPrefecture || null,
                      locality: data.locality || null,
                      category: data.category || null,
                      vulnerabilityCategory:
                        data.vulnerabilityCategory || null,
                      beneficiaryType: 'individual',
                      consentRecorded:
                        data.consentRecorded === 'true',
                      dataConfidential: true,
                      status: 'active'
                    }
                  );

                  UM.toast(
                    'Bénéficiaire enregistré dans Supabase.'
                  );

                  refreshPage();
                }
              );
            },
            'primary'
          )
        );
      } else {
        c.append(
          emptyMessage(
            'Votre rôle ne permet pas de créer des bénéficiaires.'
          )
        );
      }

      c.append(
        UM.table(
          [
            {
              label: 'Code',
              render: row => safeText(
                row.code || row.beneficiary_code
              )
            },
            {
              label: 'Nom',
              render: row => safeText(
                row.name || row.full_name
              )
            },
            {
              label: 'Sexe',
              key: 'sex'
            },
            {
              label: 'Âge',
              render: row => safeText(
                row.age ?? row.age_years
              )
            },
            {
              label: 'Téléphone',
              key: 'phone'
            },
            {
              label: 'Localité',
              key: 'locality'
            },
            {
              label: 'Catégorie',
              key: 'category'
            },
            {
              label: 'Consentement',
              render: row => (
                row.consentRecorded ??
                row.consent_recorded
              )
                ? 'Oui'
                : 'Non'
            },
            {
              label: 'Actions',

              render: row => canEditBeneficiary(row)
                ? h(
                    'div',
                    { className: 'actions' },

                    actionButton(
                      'Modifier',
                      async () => {
                        showForm(
                          'Modifier un bénéficiaire',
                          beneficiaryFields(row),
                          async data => {
                            if (!canEditBeneficiary(row)) {
                              throw new Error(
                                'Vous ne pouvez pas modifier cet enregistrement.'
                              );
                            }

                            const age =
                              numberOrNull(data.age);

                            if (
                              age !== null &&
                              (
                                !Number.isInteger(age) ||
                                age < 0 ||
                                age > 120
                              )
                            ) {
                              throw new Error(
                                'Veuillez saisir un âge entier entre 0 et 120.'
                              );
                            }

                            const existing =
                              await orgBeneficiaries();

                            if (
                              existing.some(item =>
                                item.id !== row.id &&
                                String(
                                  item.code ||
                                  item.beneficiary_code ||
                                  ''
                                ).trim() ===
                                String(data.code || '').trim()
                              )
                            ) {
                              throw new Error(
                                'Ce code bénéficiaire est déjà utilisé.'
                              );
                            }

                            await saveCloudRecord(
                              'beneficiaries',
                              {
                                code: String(data.code).trim(),
                                name: String(data.name).trim(),
                                sex: data.sex || 'not_specified',
                                age: age,
                                phone: data.phone || null,
                                country: data.country || null,
                                region: data.region || null,
                                prefecture: data.prefecture || null,
                                subPrefecture:
                                  data.subPrefecture || null,
                                locality: data.locality || null,
                                category: data.category || null,
                                vulnerabilityCategory:
                                  data.vulnerabilityCategory || null,
                                beneficiaryType:
                                  row.beneficiaryType ||
                                  row.beneficiary_type ||
                                  'individual',
                                consentRecorded:
                                  data.consentRecorded === 'true',
                                dataConfidential: true,
                                status: row.status || 'active'
                              },
                              row.id
                            );

                            UM.toast(
                              'Bénéficiaire modifié.'
                            );

                            refreshPage();
                          }
                        );
                      }
                    ),

                    isOrgAdmin()
                      ? actionButton(
                          'Supprimer',
                          async () => {
                            requireAdmin();

                            if (
                              !confirmDelete(
                                'Supprimer définitivement ce bénéficiaire ?'
                              )
                            ) {
                              return;
                            }

                            await deleteCloudRecord(
                              'beneficiaries',
                              row
                            );

                            UM.toast(
                              'Bénéficiaire supprimé.'
                            );

                            refreshPage();
                          },
                          'danger'
                        )
                      : null
                  )
                : '—'
            }
          ],
          rows,
          { search: true }
        )
      );

      c.append(
        card(
          'Protection des données',
          h(
            'p',
            null,
            'Les informations nominatives des bénéficiaires doivent rester confidentielles. Les positions GPS précises et les données personnelles ne doivent pas être publiées sans autorisation appropriée.'
          )
        )
      );
    }
  };

  // ==================================================
  // 6. ACTIVITES
  // ==================================================

  function activityFields(row, projects) {
    row = row || {};

    return [
      {
        name: 'name',
        label: 'Intitulé de l’activité',
        required: true,
        value: row.name || row.title || ''
      },
      {
        name: 'projectId',
        label: 'Projet',
        type: 'select',
        required: true,
        options: projects.map(project => ({
          value: project.id,
          label: project.name
        })),
        value:
          row.projectId ||
          row.project_id ||
          ''
      },
      {
        name: 'activityType',
        label: 'Type d’activité',
        value:
          row.activityType ||
          row.activity_type ||
          ''
      },
      {
        name: 'startDate',
        label: 'Date de début',
        type: 'date',
        value:
          row.startDate ||
          row.start_date ||
          ''
      },
      {
        name: 'endDate',
        label: 'Date de fin',
        type: 'date',
        value:
          row.endDate ||
          row.end_date ||
          ''
      },
      {
        name: 'country',
        label: 'Pays',
        value: row.country || ''
      },
      {
        name: 'region',
        label: 'Région',
        value: row.region || ''
      },
      {
        name: 'prefecture',
        label: 'Préfecture',
        value: row.prefecture || ''
      },
      {
        name: 'subPrefecture',
        label: 'Sous-préfecture',
        value:
          row.subPrefecture ||
          row.sub_prefecture ||
          ''
      },
      {
        name: 'locality',
        label: 'Localité',
        value: row.locality || ''
      },
      {
        name: 'responsible',
        label: 'Responsable',
        value: row.responsible || ''
      },
      {
        name: 'description',
        label: 'Description',
        type: 'textarea',
        value: row.description || ''
      },
      {
        name: 'expectedOutput',
        label: 'Résultat attendu',
        type: 'textarea',
        value:
          row.expectedOutput ||
          row.expected_output ||
          ''
      },
      {
        name: 'actualOutput',
        label: 'Résultat obtenu',
        type: 'textarea',
        value:
          row.actualOutput ||
          row.actual_output ||
          ''
      }
    ];
  }

  P.activites = {
    title: 'Activités',

    async render(c) {
      c.append(
        heading(
          'Gestion des activités',
          'Planification et suivi des activités des projets.'
        )
      );

      if (!currentOrgId()) {
        c.append(orgRequired());
        return;
      }

      const projects = await orgProjects();
      const rows = await orgActivities();

      if (!projects.length) {
        c.append(
          emptyMessage(
            'Créez d’abord un projet avant d’enregistrer une activité.'
          )
        );

        return;
      }

      if (canCreateMemberRecord()) {
        c.append(
          btn(
            '+ Nouvelle activité',
            () => {
              showForm(
                'Enregistrer une activité',
                activityFields(null, projects),
                async data => {
                  requireMemberCreation();

                  if (
                    !projects.some(project =>
                      project.id === data.projectId
                    )
                  ) {
                    throw new Error(
                      'Veuillez sélectionner un projet valide.'
                    );
                  }

                  if (
                    data.startDate &&
                    data.endDate &&
                    data.endDate < data.startDate
                  ) {
                    throw new Error(
                      'La date de fin doit être postérieure à la date de début.'
                    );
                  }

                  await saveCloudRecord(
                    'activities',
                    {
                      name: String(data.name).trim(),
                      projectId: data.projectId,
                      activityType:
                        data.activityType || null,
                      startDate:
                        dateOrNull(data.startDate),
                      endDate:
                        dateOrNull(data.endDate),
                      country: data.country || null,
                      region: data.region || null,
                      prefecture: data.prefecture || null,
                      subPrefecture:
                        data.subPrefecture || null,
                      locality: data.locality || null,
                      responsible:
                        data.responsible || null,
                      description:
                        data.description || null,
                      expectedOutput:
                        data.expectedOutput || null,
                      actualOutput:
                        data.actualOutput || null,
                      status: 'planned'
                    }
                  );

                  UM.toast(
                    'Activité enregistrée dans Supabase.'
                  );

                  refreshPage();
                }
              );
            },
            'primary'
          )
        );
      }

      c.append(
        UM.table(
          [
            {
              label: 'Activité',
              render: row => safeText(
                row.name || row.title
              )
            },
            {
              label: 'Projet',
              render: row => {
                const project = projects.find(item =>
                  item.id === (
                    row.projectId ||
                    row.project_id
                  )
                );

                return project
                  ? project.name
                  : 'Non défini';
              }
            },
            {
              label: 'Début',
              render: row => safeText(
                row.startDate ||
                row.start_date
              )
            },
            {
              label: 'Fin',
              render: row => safeText(
                row.endDate ||
                row.end_date
              )
            },
            {
              label: 'Localité',
              key: 'locality'
            },
            {
              label: 'Responsable',
              key: 'responsible'
            },
            {
              label: 'Statut',
              key: 'status'
            },
            {
              label: 'Actions',

              render: row => isOrgAdmin()
                ? h(
                    'div',
                    { className: 'actions' },

                    actionButton(
                      'Modifier',
                      async () => {
                        showForm(
                          'Modifier une activité',
                          activityFields(row, projects),
                          async data => {
                            requireAdmin();

                            if (
                              !projects.some(project =>
                                project.id === data.projectId
                              )
                            ) {
                              throw new Error(
                                'Projet invalide.'
                              );
                            }

                            if (
                              data.startDate &&
                              data.endDate &&
                              data.endDate < data.startDate
                            ) {
                              throw new Error(
                                'La date de fin doit être postérieure à la date de début.'
                              );
                            }

                            await saveCloudRecord(
                              'activities',
                              {
                                name: String(data.name).trim(),
                                projectId: data.projectId,
                                activityType:
                                  data.activityType || null,
                                startDate:
                                  dateOrNull(data.startDate),
                                endDate:
                                  dateOrNull(data.endDate),
                                country: data.country || null,
                                region: data.region || null,
                                prefecture: data.prefecture || null,
                                subPrefecture:
                                  data.subPrefecture || null,
                                locality: data.locality || null,
                                responsible:
                                  data.responsible || null,
                                description:
                                  data.description || null,
                                expectedOutput:
                                  data.expectedOutput || null,
                                actualOutput:
                                  data.actualOutput || null,
                                status: row.status || 'planned'
                              },
                              row.id
                            );

                            UM.toast('Activité modifiée.');
                            refreshPage();
                          }
                        );
                      }
                    ),

                    actionButton(
                      'Supprimer',
                      async () => {
                        requireAdmin();

                        if (
                          !confirmDelete(
                            'Supprimer définitivement cette activité ?'
                          )
                        ) {
                          return;
                        }

                        await deleteCloudRecord(
                          'activities',
                          row
                        );

                        UM.toast('Activité supprimée.');
                        refreshPage();
                      },
                      'danger'
                    )
                  )
                : '—'
            }
          ],
          rows,
          { search: true }
        )
      );
    }
  };

  // ==================================================
  // 7. INDICATEURS
  // ==================================================

  const indicatorTypes = [
    { value: 'input', label: 'Intrant' },
    { value: 'activity', label: 'Activité' },
    { value: 'output', label: 'Produit' },
    { value: 'outcome', label: 'Effet' },
    { value: 'impact', label: 'Impact' }
  ];

  const indicatorDirections = [
    {
      value: 'increase',
      label: 'Augmentation souhaitée'
    },
    {
      value: 'decrease',
      label: 'Diminution souhaitée'
    },
    {
      value: 'maintain',
      label: 'Maintien souhaité'
    }
  ];

  function indicatorFields(row, projects) {
    row = row || {};

    return [
      {
        name: 'code',
        label: 'Code indicateur',
        required: true,
        value:
          row.code ||
          row.indicator_code ||
          ''
      },
      {
        name: 'name',
        label: 'Libellé de l’indicateur',
        required: true,
        value: row.name || ''
      },
      {
        name: 'projectId',
        label: 'Projet',
        type: 'select',
        required: true,
        options: projects.map(project => ({
          value: project.id,
          label: project.name
        })),
        value:
          row.projectId ||
          row.project_id ||
          ''
      },
      {
        name: 'type',
        label: 'Niveau de résultat',
        type: 'select',
        options: indicatorTypes,
        value:
          row.type ||
          row.indicator_type ||
          'output'
      },
      {
        name: 'unit',
        label: 'Unité de mesure',
        required: true,
        value: row.unit || ''
      },
      {
        name: 'direction',
        label: 'Sens de progression',
        type: 'select',
        options: indicatorDirections,
        value: row.direction || 'increase'
      },
      {
        name: 'baseline',
        label: 'Valeur de référence',
        type: 'number',
        value:
          row.baseline ??
          row.baseline_value ??
          ''
      },
      {
        name: 'baselineDate',
        label: 'Date de référence',
        type: 'date',
        value:
          row.baselineDate ||
          row.baseline_date ||
          ''
      },
      {
        name: 'target',
        label: 'Cible',
        type: 'number',
        value:
          row.target ??
          row.target_value ??
          ''
      },
      {
        name: 'targetDate',
        label: 'Date cible',
        type: 'date',
        value:
          row.targetDate ||
          row.target_date ||
          ''
      },
      {
        name: 'frequency',
        label: 'Fréquence de mesure',
        value:
          row.frequency ||
          row.collection_frequency ||
          ''
      },
      {
        name: 'source',
        label: 'Source des données',
        type: 'textarea',
        value:
          row.source ||
          row.data_source ||
          ''
      },
      {
        name: 'verificationSource',
        label: 'Source de vérification',
        type: 'textarea',
        value:
          row.verificationSource ||
          row.verification_source ||
          ''
      }
    ];
  }

  P.indicateurs = {
    title: 'Indicateurs',

    async render(c) {
      c.append(
        heading(
          'Indicateurs',
          'Suivi des résultats, des valeurs de référence et des cibles.'
        )
      );

      if (!currentOrgId()) {
        c.append(orgRequired());
        return;
      }

      const projects = await orgProjects();
      const rows = await orgIndicators();

      if (!projects.length) {
        c.append(
          emptyMessage(
            'Créez d’abord un projet avant d’enregistrer un indicateur.'
          )
        );

        return;
      }

      if (canCreateMemberRecord()) {
        c.append(
          btn(
            '+ Nouvel indicateur',
            () => {
              showForm(
                'Créer un indicateur',
                indicatorFields(null, projects),
                async data => {
                  requireMemberCreation();

                  if (
                    !projects.some(project =>
                      project.id === data.projectId
                    )
                  ) {
                    throw new Error(
                      'Veuillez sélectionner un projet valide.'
                    );
                  }

                  const existing =
                    await orgIndicators();

                  if (
                    existing.some(row =>
                      normalized(
                        row.code || row.indicator_code
                      ) === normalized(data.code)
                    )
                  ) {
                    throw new Error(
                      'Ce code indicateur existe déjà dans cette organisation.'
                    );
                  }

                  await saveCloudRecord(
                    'indicators',
                    {
                      code: String(data.code).trim(),
                      name: String(data.name).trim(),
                      projectId: data.projectId,
                      type: data.type || 'output',
                      unit: String(data.unit).trim(),
                      direction:
                        data.direction || 'increase',
                      baseline:
                        numberOrNull(data.baseline),
                      baselineDate:
                        dateOrNull(data.baselineDate),
                      target:
                        numberOrNull(data.target),
                      targetDate:
                        dateOrNull(data.targetDate),
                      frequency:
                        data.frequency || null,
                      source:
                        data.source || null,
                      verificationSource:
                        data.verificationSource || null,
                      disaggregationDimensions: {},
                      status: 'draft'
                    }
                  );

                  UM.toast(
                    'Indicateur enregistré dans Supabase.'
                  );

                  refreshPage();
                }
              );
            },
            'primary'
          )
        );
      }

      c.append(
        UM.table(
          [
            {
              label: 'Code',
              render: row => safeText(
                row.code || row.indicator_code
              )
            },
            {
              label: 'Indicateur',
              key: 'name'
            },
            {
              label: 'Type',
              render: row => {
                const type =
                  row.type ||
                  row.indicator_type;

                const found = indicatorTypes.find(
                  item => item.value === type
                );

                return found
                  ? found.label
                  : safeText(type);
              }
            },
            {
              label: 'Unité',
              key: 'unit'
            },
            {
              label: 'Référence',
              render: row => safeText(
                row.baseline ??
                row.baseline_value
              )
            },
            {
              label: 'Cible',
              render: row => safeText(
                row.target ??
                row.target_value
              )
            },
            {
              label: 'Fréquence',
              render: row => safeText(
                row.frequency ||
                row.collection_frequency
              )
            },
            {
              label: 'Statut',
              key: 'status'
            },
            {
              label: 'Actions',

              render: row => isOrgAdmin()
                ? h(
                    'div',
                    { className: 'actions' },

                    actionButton(
                      'Modifier',
                      async () => {
                        showForm(
                          'Modifier un indicateur',
                          indicatorFields(row, projects),
                          async data => {
                            requireAdmin();

                            if (
                              !projects.some(project =>
                                project.id === data.projectId
                              )
                            ) {
                              throw new Error(
                                'Projet invalide.'
                              );
                            }

                            const existing =
                              await orgIndicators();

                            if (
                              existing.some(item =>
                                item.id !== row.id &&
                                normalized(
                                  item.code ||
                                  item.indicator_code
                                ) === normalized(data.code)
                              )
                            ) {
                              throw new Error(
                                'Ce code indicateur est déjà utilisé.'
                              );
                            }

                            await saveCloudRecord(
                              'indicators',
                              {
                                code: String(data.code).trim(),
                                name: String(data.name).trim(),
                                projectId: data.projectId,
                                type: data.type || 'output',
                                unit: String(data.unit).trim(),
                                direction:
                                  data.direction || 'increase',
                                baseline:
                                  numberOrNull(data.baseline),
                                baselineDate:
                                  dateOrNull(data.baselineDate),
                                target:
                                  numberOrNull(data.target),
                                targetDate:
                                  dateOrNull(data.targetDate),
                                frequency:
                                  data.frequency || null,
                                source:
                                  data.source || null,
                                verificationSource:
                                  data.verificationSource || null,
                                disaggregationDimensions:
                                  row.disaggregationDimensions ||
                                  row.disaggregation_dimensions ||
                                  {},
                                status: row.status || 'draft'
                              },
                              row.id
                            );

                            UM.toast('Indicateur modifié.');
                            refreshPage();
                          }
                        );
                      }
                    ),

                    actionButton(
                      'Supprimer',
                      async () => {
                        requireAdmin();

                        if (
                          !confirmDelete(
                            'Supprimer définitivement cet indicateur ?'
                          )
                        ) {
                          return;
                        }

                        await deleteCloudRecord(
                          'indicators',
                          row
                        );

                        UM.toast('Indicateur supprimé.');
                        refreshPage();
                      },
                      'danger'
                    )
                  )
                : '—'
            }
          ],
          rows,
          { search: true }
        )
      );
    }
  };

  // ==================================================
  // 8. PARAMETRES
  // ==================================================

  P.parametres = {
    title: 'Paramètres',

    async render(c) {
      c.append(
        heading(
          'Paramètres',
          'Informations générales de la plateforme et de l’organisation active.'
        )
      );

      const org = currentOrg();

      c.append(
        card(
          'Logiciel',
          h(
            'div',
            null,
            h('p', null, 'U-MEAL PRO'),
            h(
              'p',
              null,
              'Version : ' + UM.VERSION
            ),
            h(
              'p',
              null,
              'Plateforme universelle de gestion et de suivi-évaluation.'
            )
          )
        )
      );

      if (org) {
        c.append(
          card(
            'Organisation active',
            h(
              'div',
              null,
              h('p', null, safeText(org.name)),
              h(
                'p',
                null,
                'Code : ' + safeText(org.code)
              )
            )
          )
        );
      }

      const online =
        typeof UM.isOnline === 'function'
          ? UM.isOnline()
          : navigator.onLine;

      let syncStatus = null;

      if (typeof UM.getSyncStatus === 'function') {
        try {
          syncStatus = await UM.getSyncStatus();
        } catch (error) {
          syncStatus = null;
        }
      }

      c.append(
        card(
          'État du système',
          h(
            'div',
            null,
            h(
              'p',
              null,
              'Authentification : ' +
              (
                UM.isAuthenticated()
                  ? 'Connectée'
                  : 'Non connectée'
              )
            ),
            h(
              'p',
              null,
              'Connexion Internet : ' +
              (
                online
                  ? 'Disponible'
                  : 'Indisponible'
              )
            ),
            h(
              'p',
              null,
              'Base locale : IndexedDB'
            ),
            h(
              'p',
              null,
              'Base distante : Supabase'
            ),
            h(
              'p',
              null,
              online
                ? 'Les opérations cloud nécessitent une connexion Internet.'
                : 'Mode hors connexion : les données cloud ne peuvent pas être modifiées.'
            ),
            syncStatus
              ? h(
                  'p',
                  null,
                  'État de synchronisation : ' +
                  safeText(
                    typeof syncStatus === 'string'
                      ? syncStatus
                      : JSON.stringify(syncStatus)
                  )
                )
              : null
          )
        )
      );
    }
  };

  // ==================================================
  // 9. SAUVEGARDES
  // ==================================================

  P.sauvegardes = {
    title: 'Sauvegardes',

    async render(c) {
      c.append(
        heading(
          'Sauvegardes',
          'Exportation et protection des données.'
        )
      );

      if (!isSuperAdmin()) {
        c.append(
          emptyMessage(
            'Accès réservé au Super Administrateur.'
          )
        );

        return;
      }

      c.append(
        card(
          'Exporter une sauvegarde',
          h(
            'div',
            null,
            h(
              'p',
              null,
              'Téléchargez une copie JSON des données accessibles par le moteur de sauvegarde.'
            ),
            h(
              'p',
              null,
              'Cette sauvegarde ne remplace pas une sauvegarde complète de la base Supabase.'
            ),
            btn(
              'Télécharger la sauvegarde',
              run(async () => {
                try {
                  const backup =
                    await UM.exportData();

                  const blob = new Blob(
                    [
                      JSON.stringify(
                        backup,
                        null,
                        2
                      )
                    ],
                    {
                      type: 'application/json'
                    }
                  );

                  const url =
                    URL.createObjectURL(blob);

                  const link =
                    document.createElement('a');

                  link.href = url;

                  link.download =
                    'UMEAL-PRO-SAUVEGARDE-' +
                    new Date()
                      .toISOString()
                      .slice(0, 10) +
                    '.json';

                  document.body.appendChild(link);
                  link.click();
                  link.remove();

                  setTimeout(
                    () => URL.revokeObjectURL(url),
                    1000
                  );

                  UM.toast(
                    'Sauvegarde téléchargée.'
                  );
                } catch (error) {
                  UM.toast(
                    error.message ||
                    'Échec de la sauvegarde.'
                  );
                }
              }),
              'primary'
            )
          )
        )
      );
    }
  };

  // ==================================================
  // 10. CARTOGRAPHIE
  // ==================================================

  P.cartographie = {
    title: 'Cartographie',

    async render(c) {
      c.append(
        heading(
          'Cartographie des interventions',
          'Visualisation géographique des projets, activités et bénéficiaires.'
        )
      );

      if (!currentOrgId()) {
        c.append(orgRequired());
        return;
      }

      const [
        projects,
        activities,
        beneficiaries
      ] = await Promise.all([
        orgProjects(),
        orgActivities(),
        orgBeneficiaries()
      ]);

      const locations = {};

      activities.forEach(row => {
        const location =
          row.locality ||
          row.prefecture ||
          row.region;

        if (location) {
          locations[location] =
            (locations[location] || 0) + 1;
        }
      });

      c.append(
        h(
          'div',
          { className: 'cards' },
          stat('Projets', projects.length),
          stat('Activités', activities.length),
          stat('Bénéficiaires', beneficiaries.length),
          stat(
            'Localités renseignées',
            Object.keys(locations).length
          )
        )
      );

      c.append(
        card(
          'Carte géographique',
          h(
            'div',
            null,
            h(
              'p',
              null,
              'Le module cartographique est préparé, mais la carte interactive n’est pas encore connectée.'
            ),
            h(
              'p',
              null,
              'La version finale affichera les zones d’intervention, les régions, les préfectures, les sous-préfectures, les localités et les coordonnées GPS.'
            ),
            h(
              'small',
              null,
              'Aucune position géographique fictive n’est affichée.'
            )
          )
        )
      );

      c.append(
        createBarChart(
          'Activités par localité renseignée',
          chartItemsFromCounts(locations)
        )
      );
    }
  };

  // ==================================================
  // 11. MEDIATHEQUE
  // ==================================================

  P.mediatheque = {
    title: 'Médiathèque',

    async render(c) {
      c.append(
        heading(
          'Médiathèque',
          'Gestion des documents, photos, vidéos, fichiers audio et supports de projet.'
        )
      );

      c.append(
        card(
          'Espace documentaire',
          h(
            'div',
            null,
            h(
              'p',
              null,
              'Le stockage privé Supabase Storage prévu pour U-MEAL PRO utilise le bucket umeal-media.'
            ),
            h(
              'p',
              null,
              'La limite de taille actuellement configurée est de 100 MB par fichier.'
            ),
            h(
              'p',
              null,
              'La connexion du module nécessite encore la vérification des métadonnées en base, des politiques Storage et des permissions de consultation.'
            ),
            h(
              'small',
              null,
              'Aucun fichier n’est inventé ou affiché comme déjà stocké.'
            )
          )
        )
      );

      c.append(
        card(
          'Formats prévus',
          h(
            'div',
            null,
            h(
              'p',
              null,
              'Documents : PDF, Word, Excel et PowerPoint.'
            ),
            h(
              'p',
              null,
              'Médias : images, photographies, vidéos et fichiers audio.'
            ),
            h(
              'p',
              null,
              'Classement prévu : organisation, projet, activité, date, lieu et catégorie.'
            )
          )
        )
      );
    }
  };

  // ==================================================
  // 12. PUBLICATIONS
  // ==================================================

  P.publications = {
    title: 'Publications',

    async render(c) {
      c.append(
        heading(
          'Publications',
          'Actualités, résultats, événements et histoires de changement.'
        )
      );

      c.append(
        card(
          'Espace publications',
          h(
            'div',
            null,
            h(
              'p',
              null,
              'Ce module permettra de préparer et publier les actualités des projets, les résultats obtenus, les photos, les vidéos et les témoignages autorisés.'
            ),
            h(
              'p',
              null,
              'Les publications seront rattachées à une organisation et, lorsque cela est pertinent, à un projet ou une activité.'
            ),
            h(
              'p',
              null,
              'Les témoignages et images de bénéficiaires nécessiteront un consentement approprié.'
            ),
            h(
              'small',
              null,
              'La création et la publication seront activées après vérification du schéma Supabase et des droits.'
            )
          )
        )
      );
    }
  };

  // ==================================================
  // 13. ARCHIVAGE
  // ==================================================

  P.archivage = {
    title: 'Archivage',

    async render(c) {
      c.append(
        heading(
          'Archivage',
          'Conservation et classement des documents et preuves des activités.'
        )
      );

      c.append(
        card(
          'Système d’archivage',
          h(
            'div',
            null,
            h(
              'p',
              null,
              'L’archivage permettra de classer les documents, rapports, listes de présence, photos, vidéos et pièces justificatives.'
            ),
            h(
              'p',
              null,
              'Chaque élément pourra être associé à une organisation, un projet, une activité, une période et une zone d’intervention.'
            ),
            h(
              'small',
              null,
              'Le module sera relié à la médiathèque et au stockage privé après validation des tables et politiques d’accès.'
            )
          )
        )
      );
    }
  };

  // ==================================================
  // 14. MODULES EN PREPARATION
  // ==================================================

  const futurePages = [
    ['groupements', 'Groupements et partenaires'],
    ['cadre_logique', 'Cadre logique'],
    ['theorie_changement', 'Théorie du changement'],
    ['planification', 'Planification opérationnelle'],
    ['collecte', 'Collecte des données'],
    ['importation', 'Import Kobo et ODK'],
    ['analyse', 'Analyse des données'],
    ['evaluations', 'Évaluations'],
    ['redevabilite', 'Redevabilité et plaintes'],
    ['apprentissage', 'Apprentissage'],
    ['distributions', 'Distributions'],
    ['formations', 'Formations'],
    ['missions', 'Missions de terrain'],
    ['finances', 'Budget et finances'],
    ['logistique', 'Achats et logistique'],
    ['risques', 'Risques et mesures'],
    ['rapports', 'Rapports'],
    ['tableaux_bord', 'Tableaux de bord'],
    ['utilisateurs', 'Utilisateurs et permissions']
  ];

  futurePages.forEach(([id, title]) => {
    P[id] = {
      title,

      async render(c) {
        c.append(
          heading(
            title,
            'Module en préparation dans le développement de U-MEAL PRO.'
          ),
          emptyMessage(
            'Ce module n’est pas encore activé. Ses fonctionnalités seront ajoutées et testées dans une prochaine phase.'
          )
        );
      }
    };
  });

  // ==================================================
  // 15. ENREGISTREMENT DES MODULES
  // ==================================================

  console.log(
    'U-MEAL PRO : pages version 5.0 chargées.'
  );

})();
