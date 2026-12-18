
/* =====================================================
   U-MEAL PRO
   PAGES ET MODULES
   Version 4.0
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
    return h('div', { className: 'page-heading' },
      h('h2', null, title),
      description ? h('p', null, description) : null
    );
  }

  function stat(label, value, description) {
    return h('div', { className: 'stat' },
      h('small', null, label),
      h('b', null, String(value)),
      description ? h('small', null, description) : null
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
    if (value === null || value === undefined || value === '') {
      return '—';
    }
    return String(value);
  }

  function numberOrNull(value) {
    if (value === '' || value === null || value === undefined) {
      return null;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
      throw new Error('Veuillez saisir une valeur numérique valide.');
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

    if (!orgId) return [];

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
    return typeof UM.isOrgAdmin === 'function' &&
      UM.isOrgAdmin();
  }

  function canCreateMemberRecord() {
    return typeof UM.can === 'function' &&
      UM.can('create');
  }

  function canEditBeneficiary(row) {
    return isOrgAdmin() ||
      (row.created_by && row.created_by === userId());
  }

  function requireAdmin(message) {
    if (!isOrgAdmin()) {
      throw new Error(
        message || 'Cette opération est réservée à l’administrateur de l’organisation.'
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

  /*
   * Sauvegarde des quatre modules cloud.
   * Pour une création : un nouvel identifiant est attribué.
   * Pour une modification : l'identifiant existant est conservé.
   * Le moteur core.js 7.0 assure la conversion vers Supabase.
   */

  async function saveCloudRecord(store, data, existingId) {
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
        existingId ? 'UPDATE_' + store.toUpperCase() :
          'CREATE_' + store.toUpperCase(),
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
      await UM.log('DELETE_' + store.toUpperCase(), row.id);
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
          UM.toast(error.message || 'Une erreur est survenue.');
        }
      }),
      variant || 'secondary'
    );
  }

  function confirmDelete(message) {
    return window.confirm(
      message || 'Confirmez-vous la suppression de cet enregistrement ?'
    );
  }

  function selectOptions(values) {
    return values.map(item => ({
      value: item.value,
      label: item.label
    }));
  }

  // ==================================================
  // 2. ACCUEIL ET TABLEAU DE BORD
  // ==================================================

  P.accueil = {
    title: 'Accueil',

    async render(c) {
      c.append(
        heading(
          'Tableau de bord',
          'Vue générale de votre organisation et de vos projets.'
        )
      );

      const user = UM.user();
      const org = currentOrg();

      c.append(
        h('div', { className: 'card' },
          h('h3', null, 'Bienvenue sur U-MEAL PRO'),
          h('p', null,
            user
              ? safeText(user.full_name || user.name || user.email)
              : ''
          ),
          h('small', null,
            user
              ? safeText(user.global_role || user.platform_role || user.role)
              : ''
          )
        )
      );

      if (UM.isSuper()) {
        const organizations = UM.organizations() || [];

        c.append(
          h('div', { className: 'cards' },
            stat(
              'Organisations',
              organizations.length,
              'Organisations accessibles'
            )
          ),
          h('div', { className: 'card' },
            h('h3', null, 'Administration générale'),
            h('p', null,
              'Vous êtes connecté en tant que Super Administrateur.'
            ),
            btn(
              'Consulter les organisations',
              () => navigateTo('organisations'),
              'primary'
            )
          )
        );
      }

      if (org) {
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
          h('div', { className: 'card' },
            h('h3', null, 'Organisation active'),
            h('b', null, safeText(org.name)),
            h('p', null, safeText(org.acronym))
          ),
          h('div', { className: 'cards' },
            stat('Projets', projects.length),
            stat('Bénéficiaires', beneficiaries.length),
            stat('Activités', activities.length),
            stat('Indicateurs', indicators.length)
          )
        );
      } else {
        c.append(
          emptyMessage(
            'Aucune organisation active. Sélectionnez une organisation pour consulter son tableau de bord.'
          )
        );
      }

      c.append(
        h('div', { className: 'card' },
          h('h3', null, 'U-MEAL PRO'),
          h('p', null,
            'Plateforme universelle de gestion des organisations, programmes, projets, suivi-évaluation, redevabilité et apprentissage.'
          ),
          h('small', null, 'Version ' + UM.VERSION)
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

      if (!UM.isSuper()) {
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
        h('div', { className: 'card' },
          h('h3', null, 'Gestion des organisations'),
          h('p', null,
            'La création des organisations sera activée dans le module d’administration.'
          )
        )
      );

      c.append(
        UM.table(
          [
            { label: 'Nom', key: 'name' },
            { label: 'Sigle', key: 'acronym' },
            { label: 'Pays', key: 'country' },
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
                const selected = activeOrg &&
                  activeOrg.id === row.id;

                return selected
                  ? UM.badge('Organisation active', 'ok')
                  : actionButton(
                      'Sélectionner',
                      async () => {
                        await UM.switchOrg(row.id);
                        UM.toast('Organisation sélectionnée.');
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
        name: 'budgetAmount',
        label: 'Budget prévisionnel',
        type: 'number',
        value: row.budgetAmount ?? row.budget_amount ?? ''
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
          btn('+ Nouveau projet', () => {
            showForm(
              'Créer un projet',
              projectFields(),
              async data => {
                requireAdmin();

                if (data.endDate && data.startDate &&
                    data.endDate < data.startDate) {
                  throw new Error(
                    'La date de fin doit être postérieure à la date de début.'
                  );
                }

                const existing = await orgProjects();

                if (existing.some(row =>
                  String(row.code || '').trim().toLowerCase() ===
                  String(data.code || '').trim().toLowerCase()
                )) {
                  throw new Error(
                    'Ce code projet existe déjà dans cette organisation.'
                  );
                }

                await saveCloudRecord('projects', {
                  name: String(data.name).trim(),
                  code: String(data.code).trim(),
                  sector: data.sector || null,
                  description: data.description || null,
                  objective: data.objective || null,
                  startDate: dateOrNull(data.startDate),
                  endDate: dateOrNull(data.endDate),
                  budgetAmount: numberOrNull(data.budgetAmount),
                  currency: data.currency || 'XAF',
                  status: 'draft'
                });

                UM.toast('Projet enregistré dans Supabase.');
                refreshPage();
              }
            );
          }, 'primary')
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
            { label: 'Code', key: 'code' },
            { label: 'Projet', key: 'name' },
            { label: 'Secteur', key: 'sector' },
            {
              label: 'Début',
              render: row => safeText(row.startDate || row.start_date)
            },
            {
              label: 'Fin',
              render: row => safeText(row.endDate || row.end_date)
            },
            {
              label: 'Budget',
              render: row => {
                const value = row.budgetAmount ?? row.budget_amount;
                return value === null || value === undefined
                  ? '—'
                  : Number(value).toLocaleString('fr-FR') +
                    ' ' + safeText(row.currency || 'XAF');
              }
            },
            { label: 'Statut', key: 'status' },
            {
              label: 'Actions',
              render: row => isOrgAdmin()
                ? h('div', { className: 'actions' },
                    actionButton('Modifier', async () => {
                      showForm(
                        'Modifier le projet',
                        projectFields(row),
                        async data => {
                          requireAdmin();

                          if (data.endDate && data.startDate &&
                              data.endDate < data.startDate) {
                            throw new Error(
                              'La date de fin doit être postérieure à la date de début.'
                            );
                          }

                          const existing = await orgProjects();

                          if (existing.some(item =>
                            item.id !== row.id &&
                            String(item.code || '').trim().toLowerCase() ===
                            String(data.code || '').trim().toLowerCase()
                          )) {
                            throw new Error(
                              'Ce code projet est déjà utilisé.'
                            );
                          }

                          await saveCloudRecord('projects', {
                            name: String(data.name).trim(),
                            code: String(data.code).trim(),
                            sector: data.sector || null,
                            description: data.description || null,
                            objective: data.objective || null,
                            startDate: dateOrNull(data.startDate),
                            endDate: dateOrNull(data.endDate),
                            budgetAmount: numberOrNull(data.budgetAmount),
                            currency: data.currency || 'XAF',
                            status: row.status || 'draft'
                          }, row.id);

                          UM.toast('Projet modifié.');
                          refreshPage();
                        }
                      );
                    }),
                    actionButton('Supprimer', async () => {
                      requireAdmin();

                      if (!confirmDelete(
                        'Supprimer définitivement ce projet ?'
                      )) return;

                      await deleteCloudRecord('projects', row);
                      UM.toast('Projet supprimé.');
                      refreshPage();
                    }, 'danger')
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
        value: row.code || row.beneficiary_code || ''
      },
      {
        name: 'name',
        label: 'Nom complet',
        required: true,
        value: row.name || row.full_name || ''
      },
      {
        name: 'sex',
        label: 'Sexe',
        type: 'select',
        options: selectOptions([
          { value: 'female', label: 'Femme' },
          { value: 'male', label: 'Homme' },
          { value: 'other', label: 'Autre' },
          { value: 'not_specified', label: 'Non précisé' }
        ]),
        value: row.sex || 'not_specified'
      },
      {
        name: 'age',
        label: 'Âge',
        type: 'number',
        value: row.age ?? row.age_years ?? ''
      },
      {
        name: 'phone',
        label: 'Téléphone',
        value: row.phone || ''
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
          btn('+ Nouveau bénéficiaire', () => {
            showForm(
              'Enregistrer un bénéficiaire',
              beneficiaryFields(),
              async data => {
                requireMemberCreation();

                const age = numberOrNull(data.age);

                if (age !== null &&
                    (!Number.isInteger(age) || age < 0 || age > 120)) {
                  throw new Error('Veuillez saisir un âge entier entre 0 et 120.');
                }

                const existing = await orgBeneficiaries();

                if (existing.some(row =>
                  String(row.code || row.beneficiary_code || '').trim() ===
                  String(data.code || '').trim()
                )) {
                  throw new Error(
                    'Ce code bénéficiaire existe déjà dans cette organisation.'
                  );
                }

                await saveCloudRecord('beneficiaries', {
                  code: String(data.code).trim(),
                  name: String(data.name).trim(),
                  sex: data.sex || 'not_specified',
                  age: age,
                  phone: data.phone || null,
                  locality: data.locality || null,
                  category: data.category || null,
                  beneficiaryType: 'individual',
                  consentRecorded: data.consentRecorded === 'true',
                  dataConfidential: true,
                  status: 'active'
                });

                UM.toast('Bénéficiaire enregistré dans Supabase.');
                refreshPage();
              }
            );
          }, 'primary')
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
              render: row => safeText(row.code || row.beneficiary_code)
            },
            {
              label: 'Nom',
              render: row => safeText(row.name || row.full_name)
            },
            { label: 'Sexe', key: 'sex' },
            {
              label: 'Âge',
              render: row => safeText(row.age ?? row.age_years)
            },
            { label: 'Téléphone', key: 'phone' },
            { label: 'Localité', key: 'locality' },
            { label: 'Catégorie', key: 'category' },
            {
              label: 'Consentement',
              render: row => (
                row.consentRecorded ?? row.consent_recorded
              ) ? 'Oui' : 'Non'
            },
            {
              label: 'Actions',
              render: row => canEditBeneficiary(row)
                ? h('div', { className: 'actions' },
                    actionButton('Modifier', async () => {
                      showForm(
                        'Modifier un bénéficiaire',
                        beneficiaryFields(row),
                        async data => {
                          if (!canEditBeneficiary(row)) {
                            throw new Error(
                              'Vous ne pouvez pas modifier cet enregistrement.'
                            );
                          }

                          const age = numberOrNull(data.age);

                          if (age !== null &&
                              (!Number.isInteger(age) || age < 0 || age > 120)) {
                            throw new Error(
                              'Veuillez saisir un âge entier entre 0 et 120.'
                            );
                          }

                          const existing = await orgBeneficiaries();

                          if (existing.some(item =>
                            item.id !== row.id &&
                            String(item.code || item.beneficiary_code || '').trim() ===
                            String(data.code || '').trim()
                          )) {
                            throw new Error(
                              'Ce code bénéficiaire est déjà utilisé.'
                            );
                          }

                          await saveCloudRecord('beneficiaries', {
                            code: String(data.code).trim(),
                            name: String(data.name).trim(),
                            sex: data.sex || 'not_specified',
                            age: age,
                            phone: data.phone || null,
                            locality: data.locality || null,
                            category: data.category || null,
                            beneficiaryType: row.beneficiaryType ||
                              row.beneficiary_type || 'individual',
                            consentRecorded: data.consentRecorded === 'true',
                            dataConfidential: true,
                            status: row.status || 'active'
                          }, row.id);

                          UM.toast('Bénéficiaire modifié.');
                          refreshPage();
                        }
                      );
                    }),
                    isOrgAdmin()
                      ? actionButton('Supprimer', async () => {
                          requireAdmin();

                          if (!confirmDelete(
                            'Supprimer définitivement ce bénéficiaire ?'
                          )) return;

                          await deleteCloudRecord('beneficiaries', row);
                          UM.toast('Bénéficiaire supprimé.');
                          refreshPage();
                        }, 'danger')
                      : null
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
        value: row.projectId || row.project_id || ''
      },
      {
        name: 'activityType',
        label: 'Type d’activité',
        value: row.activityType || row.activity_type || ''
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
        value: row.expectedOutput || row.expected_output || ''
      },
      {
        name: 'actualOutput',
        label: 'Résultat obtenu',
        type: 'textarea',
        value: row.actualOutput || row.actual_output || ''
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
          btn('+ Nouvelle activité', () => {
            showForm(
              'Enregistrer une activité',
              activityFields(null, projects),
              async data => {
                requireMemberCreation();

                if (!projects.some(project =>
                  project.id === data.projectId
                )) {
                  throw new Error('Veuillez sélectionner un projet valide.');
                }

                if (data.startDate && data.endDate &&
                    data.endDate < data.startDate) {
                  throw new Error(
                    'La date de fin doit être postérieure à la date de début.'
                  );
                }

                await saveCloudRecord('activities', {
                  name: String(data.name).trim(),
                  projectId: data.projectId,
                  activityType: data.activityType || null,
                  startDate: dateOrNull(data.startDate),
                  endDate: dateOrNull(data.endDate),
                  locality: data.locality || null,
                  responsible: data.responsible || null,
                  description: data.description || null,
                  expectedOutput: data.expectedOutput || null,
                  actualOutput: data.actualOutput || null,
                  status: 'planned'
                });

                UM.toast('Activité enregistrée dans Supabase.');
                refreshPage();
              }
            );
          }, 'primary')
        );
      }

      c.append(
        UM.table(
          [
            {
              label: 'Activité',
              render: row => safeText(row.name || row.title)
            },
            {
              label: 'Projet',
              render: row => {
                const project = projects.find(item =>
                  item.id === (row.projectId || row.project_id)
                );

                return project ? project.name : 'Non défini';
              }
            },
            {
              label: 'Début',
              render: row => safeText(row.startDate || row.start_date)
            },
            {
              label: 'Fin',
              render: row => safeText(row.endDate || row.end_date)
            },
            { label: 'Localité', key: 'locality' },
            { label: 'Responsable', key: 'responsible' },
            { label: 'Statut', key: 'status' },
            {
              label: 'Actions',
              render: row => isOrgAdmin()
                ? h('div', { className: 'actions' },
                    actionButton('Modifier', async () => {
                      showForm(
                        'Modifier une activité',
                        activityFields(row, projects),
                        async data => {
                          requireAdmin();

                          if (!projects.some(project =>
                            project.id === data.projectId
                          )) {
                            throw new Error('Projet invalide.');
                          }

                          if (data.startDate && data.endDate &&
                              data.endDate < data.startDate) {
                            throw new Error(
                              'La date de fin doit être postérieure à la date de début.'
                            );
                          }

                          await saveCloudRecord('activities', {
                            name: String(data.name).trim(),
                            projectId: data.projectId,
                            activityType: data.activityType || null,
                            startDate: dateOrNull(data.startDate),
                            endDate: dateOrNull(data.endDate),
                            locality: data.locality || null,
                            responsible: data.responsible || null,
                            description: data.description || null,
                            expectedOutput: data.expectedOutput || null,
                            actualOutput: data.actualOutput || null,
                            status: row.status || 'planned'
                          }, row.id);

                          UM.toast('Activité modifiée.');
                          refreshPage();
                        }
                      );
                    }),
                    actionButton('Supprimer', async () => {
                      requireAdmin();

                      if (!confirmDelete(
                        'Supprimer définitivement cette activité ?'
                      )) return;

                      await deleteCloudRecord('activities', row);
                      UM.toast('Activité supprimée.');
                      refreshPage();
                    }, 'danger')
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
    { value: 'increase', label: 'Augmentation souhaitée' },
    { value: 'decrease', label: 'Diminution souhaitée' },
    { value: 'maintain', label: 'Maintien souhaité' }
  ];

  function indicatorFields(row, projects) {
    row = row || {};

    return [
      {
        name: 'code',
        label: 'Code indicateur',
        required: true,
        value: row.code || row.indicator_code || ''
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
        value: row.projectId || row.project_id || ''
      },
      {
        name: 'type',
        label: 'Niveau de résultat',
        type: 'select',
        options: indicatorTypes,
        value: row.type || row.indicator_type || 'output'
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
        value: row.baseline ?? row.baseline_value ?? ''
      },
      {
        name: 'baselineDate',
        label: 'Date de référence',
        type: 'date',
        value: row.baselineDate || row.baseline_date || ''
      },
      {
        name: 'target',
        label: 'Cible',
        type: 'number',
        value: row.target ?? row.target_value ?? ''
      },
      {
        name: 'targetDate',
        label: 'Date cible',
        type: 'date',
        value: row.targetDate || row.target_date || ''
      },
      {
        name: 'frequency',
        label: 'Fréquence de mesure',
        value: row.frequency || row.collection_frequency || ''
      },
      {
        name: 'source',
        label: 'Source des données',
        type: 'textarea',
        value: row.source || row.data_source || ''
      },
      {
        name: 'verificationSource',
        label: 'Source de vérification',
        type: 'textarea',
        value: row.verificationSource || row.verification_source || ''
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
          btn('+ Nouvel indicateur', () => {
            showForm(
              'Créer un indicateur',
              indicatorFields(null, projects),
              async data => {
                requireMemberCreation();

                if (!projects.some(project =>
                  project.id === data.projectId
                )) {
                  throw new Error('Veuillez sélectionner un projet valide.');
                }

                const existing = await orgIndicators();

                if (existing.some(row =>
                  String(row.code || row.indicator_code || '').trim().toLowerCase() ===
                  String(data.code || '').trim().toLowerCase()
                )) {
                  throw new Error(
                    'Ce code indicateur existe déjà dans cette organisation.'
                  );
                }

                await saveCloudRecord('indicators', {
                  code: String(data.code).trim(),
                  name: String(data.name).trim(),
                  projectId: data.projectId,
                  type: data.type || 'output',
                  unit: String(data.unit).trim(),
                  direction: data.direction || 'increase',
                  baseline: numberOrNull(data.baseline),
                  baselineDate: dateOrNull(data.baselineDate),
                  target: numberOrNull(data.target),
                  targetDate: dateOrNull(data.targetDate),
                  frequency: data.frequency || null,
                  source: data.source || null,
                  verificationSource: data.verificationSource || null,
                  disaggregationDimensions: {},
                  status: 'active'
                });

                UM.toast('Indicateur enregistré dans Supabase.');
                refreshPage();
              }
            );
          }, 'primary')
        );
      }

      c.append(
        UM.table(
          [
            {
              label: 'Code',
              render: row => safeText(row.code || row.indicator_code)
            },
            { label: 'Indicateur', key: 'name' },
            {
              label: 'Type',
              render: row => {
                const type = row.type || row.indicator_type;
                const found = indicatorTypes.find(item =>
                  item.value === type
                );
                return found ? found.label : safeText(type);
              }
            },
            { label: 'Unité', key: 'unit' },
            {
              label: 'Référence',
              render: row => safeText(row.baseline ?? row.baseline_value)
            },
            {
              label: 'Cible',
              render: row => safeText(row.target ?? row.target_value)
            },
            {
              label: 'Fréquence',
              render: row => safeText(
                row.frequency || row.collection_frequency
              )
            },
            { label: 'Statut', key: 'status' },
            {
              label: 'Actions',
              render: row => isOrgAdmin()
                ? h('div', { className: 'actions' },
                    actionButton('Modifier', async () => {
                      showForm(
                        'Modifier un indicateur',
                        indicatorFields(row, projects),
                        async data => {
                          requireAdmin();

                          if (!projects.some(project =>
                            project.id === data.projectId
                          )) {
                            throw new Error('Projet invalide.');
                          }

                          const existing = await orgIndicators();

                          if (existing.some(item =>
                            item.id !== row.id &&
                            String(item.code || item.indicator_code || '').trim().toLowerCase() ===
                            String(data.code || '').trim().toLowerCase()
                          )) {
                            throw new Error(
                              'Ce code indicateur est déjà utilisé.'
                            );
                          }

                          await saveCloudRecord('indicators', {
                            code: String(data.code).trim(),
                            name: String(data.name).trim(),
                            projectId: data.projectId,
                            type: data.type || 'output',
                            unit: String(data.unit).trim(),
                            direction: data.direction || 'increase',
                            baseline: numberOrNull(data.baseline),
                            baselineDate: dateOrNull(data.baselineDate),
                            target: numberOrNull(data.target),
                            targetDate: dateOrNull(data.targetDate),
                            frequency: data.frequency || null,
                            source: data.source || null,
                            verificationSource: data.verificationSource || null,
                            disaggregationDimensions:
                              row.disaggregationDimensions ||
                              row.disaggregation_dimensions || {},
                            status: row.status || 'active'
                          }, row.id);

                          UM.toast('Indicateur modifié.');
                          refreshPage();
                        }
                      );
                    }),
                    actionButton('Supprimer', async () => {
                      requireAdmin();

                      if (!confirmDelete(
                        'Supprimer définitivement cet indicateur ?'
                      )) return;

                      await deleteCloudRecord('indicators', row);
                      UM.toast('Indicateur supprimé.');
                      refreshPage();
                    }, 'danger')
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
        h('div', { className: 'card' },
          h('h3', null, 'Logiciel'),
          h('p', null, 'U-MEAL PRO'),
          h('p', null, 'Version : ' + UM.VERSION),
          h('p', null,
            'Plateforme universelle de gestion et de suivi-évaluation.'
          )
        )
      );

      if (org) {
        c.append(
          h('div', { className: 'card' },
            h('h3', null, 'Organisation active'),
            h('p', null, safeText(org.name)),
            h('p', null, safeText(org.acronym)),
            h('p', null, safeText(org.country))
          )
        );
      }

      const online = typeof UM.isOnline === 'function'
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
        h('div', { className: 'card' },
          h('h3', null, 'État du système'),
          h('p', null,
            'Authentification : ' +
            (UM.isAuthenticated() ? 'Connectée' : 'Non connectée')
          ),
          h('p', null,
            'Connexion Internet : ' +
            (online ? 'Disponible' : 'Indisponible')
          ),
          h('p', null, 'Base locale : IndexedDB'),
          h('p', null,
            'Base distante : Supabase'
          ),
          h('p', null,
            online
              ? 'Les opérations cloud nécessitent une connexion Internet.'
              : 'Mode hors connexion : les données cloud ne peuvent pas être modifiées.'
          ),
          syncStatus
            ? h('p', null,
                'État de synchronisation : ' +
                safeText(
                  typeof syncStatus === 'string'
                    ? syncStatus
                    : JSON.stringify(syncStatus)
                )
              )
            : null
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

      if (!UM.isSuper()) {
        c.append(
          emptyMessage('Accès réservé au Super Administrateur.')
        );
        return;
      }

      c.append(
        h('div', { className: 'card' },
          h('h3', null, 'Exporter une sauvegarde'),
          h('p', null,
            'Téléchargez une copie JSON des données accessibles par le moteur de sauvegarde.'
          ),
          h('p', null,
            'Cette sauvegarde ne remplace pas une sauvegarde complète de la base Supabase.'
          ),
          btn(
            'Télécharger la sauvegarde',
            run(async () => {
              try {
                const backup = await UM.exportData();

                const blob = new Blob(
                  [JSON.stringify(backup, null, 2)],
                  { type: 'application/json' }
                );

                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');

                link.href = url;
                link.download =
                  'UMEAL-PRO-SAUVEGARDE-' +
                  new Date().toISOString().slice(0, 10) +
                  '.json';

                document.body.appendChild(link);
                link.click();
                link.remove();

                URL.revokeObjectURL(url);

                UM.toast('Sauvegarde téléchargée.');
              } catch (error) {
                UM.toast(
                  error.message || 'Échec de la sauvegarde.'
                );
              }
            }),
            'primary'
          )
        )
      );
    }
  };

  // ==================================================
  // 10. MODULES EN PREPARATION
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

  console.log(
    'U-MEAL PRO : pages version 4.0 chargées.'
  );

})();

