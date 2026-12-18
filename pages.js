
/* =====================================================
   U-MEAL PRO
   PAGES ET MODULES
   Version 3.0
   Compatible avec core.js 6.0 et ui.js 3.0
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

    return rows.filter(row => belongsToOrg(row, orgId));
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

  function recordMetadata(data) {
    return {
      ...data,
      id: UM.id(),
      orgId: currentOrgId(),
      createdAt: UM.now(),
      updatedAt: UM.now()
    };
  }

  async function saveOrgRecord(store, data, action, reference) {
    const orgId = currentOrgId();

    if (!orgId) {
      throw new Error('Aucune organisation active.');
    }

    await UM.save(store, recordMetadata(data));

    if (typeof UM.log === 'function') {
      await UM.log(action, reference || '');
    }
  }

  function showForm(title, fields, callback) {
    UM.formModal(title, fields, callback);
  }

  function safeText(value) {
    if (value === null || value === undefined || value === '') {
      return '—';
    }

    return String(value);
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
        const organizations = await UM.organizations();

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
            'Plateforme universelle de gestion des organisations, ' +
            'programmes, projets, suivi-évaluation, redevabilité et apprentissage.'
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

      const rows = await UM.organizations();
      const activeOrg = currentOrg();

      c.append(
        h('div', { className: 'card' },
          h('h3', null, 'Gestion des organisations'),
          h('p', null,
            'La création de nouvelles organisations sera activée après validation de la configuration Supabase.'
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
                const selected = activeOrg && activeOrg.id === row.id;

                return selected
                  ? UM.badge('Organisation active', 'ok')
                  : btn(
                      'Sélectionner',
                      run(async () => {
                        await UM.switchOrg(row.id);

                        UM.toast('Organisation sélectionnée.');
                        refreshPage();
                      }),
                      'secondary'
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

  P.projets = {
    title: 'Projets',

    async render(c) {
      c.append(
        heading(
          'Gestion des projets',
          'Création et consultation des projets de votre organisation.'
        )
      );

      if (!currentOrgId()) {
        c.append(orgRequired());
        return;
      }

      const rows = await orgProjects();

      c.append(
        btn('+ Nouveau projet', () => {
          showForm(
            'Créer un projet',
            [
              { name: 'name', label: 'Nom du projet', required: true },
              { name: 'code', label: 'Code du projet', required: true },
              { name: 'donor', label: 'Bailleur de fonds' },
              { name: 'sector', label: 'Secteur' },
              { name: 'startDate', label: 'Date de début', type: 'date' },
              { name: 'endDate', label: 'Date de fin', type: 'date' },
              { name: 'budget', label: 'Budget prévisionnel', type: 'number' },
              {
                name: 'objective',
                label: 'Objectif général',
                type: 'textarea'
              }
            ],
            async data => {
              if (data.endDate && data.startDate &&
                  data.endDate < data.startDate) {
                throw new Error(
                  'La date de fin doit être postérieure à la date de début.'
                );
              }

              const existing = await orgProjects();

              if (existing.some(row => row.code === data.code)) {
                throw new Error(
                  'Ce code projet existe déjà dans cette organisation.'
                );
              }

              await saveOrgRecord(
                'projects',
                {
                  ...data,
                  status: 'draft'
                },
                'CREATE_PROJECT',
                data.code
              );

              UM.toast('Projet enregistré.');
              refreshPage();
            }
          );
        }, 'primary')
      );

      c.append(
        UM.table(
          [
            { label: 'Code', key: 'code' },
            { label: 'Projet', key: 'name' },
            { label: 'Bailleur', key: 'donor' },
            { label: 'Secteur', key: 'sector' },
            { label: 'Début', key: 'startDate' },
            { label: 'Fin', key: 'endDate' },
            { label: 'Budget', key: 'budget' },
            { label: 'Statut', key: 'status' }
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

  P.beneficiaires = {
    title: 'Bénéficiaires',

    async render(c) {
      c.append(
        heading(
          'Gestion des bénéficiaires',
          'Enregistrement et consultation des personnes et ménages bénéficiaires.'
        )
      );

      if (!currentOrgId()) {
        c.append(orgRequired());
        return;
      }

      const rows = await orgBeneficiaries();

      c.append(
        btn('+ Nouveau bénéficiaire', () => {
          showForm(
            'Enregistrer un bénéficiaire',
            [
              {
                name: 'code',
                label: 'Code bénéficiaire',
                required: true
              },
              {
                name: 'name',
                label: 'Nom complet',
                required: true
              },
              {
                name: 'sex',
                label: 'Sexe',
                type: 'select',
                options: ['Femme', 'Homme', 'Autre']
              },
              {
                name: 'age',
                label: 'Âge',
                type: 'number'
              },
              { name: 'phone', label: 'Téléphone' },
              { name: 'locality', label: 'Localité' },
              { name: 'category', label: 'Catégorie' }
            ],
            async data => {
              const age = Number(data.age);

              if (data.age !== '' &&
                  data.age !== undefined &&
                  (!Number.isFinite(age) || age < 0 || age > 120)) {
                throw new Error('Veuillez saisir un âge valide.');
              }

              const existing = await orgBeneficiaries();

              if (existing.some(row => row.code === data.code)) {
                throw new Error(
                  'Ce code bénéficiaire existe déjà dans cette organisation.'
                );
              }

              await saveOrgRecord(
                'beneficiaries',
                {
                  ...data,
                  age: data.age === '' ? null : age
                },
                'CREATE_BENEFICIARY',
                data.code
              );

              UM.toast('Bénéficiaire enregistré.');
              refreshPage();
            }
          );
        }, 'primary')
      );

      c.append(
        UM.table(
          [
            { label: 'Code', key: 'code' },
            { label: 'Nom', key: 'name' },
            { label: 'Sexe', key: 'sex' },
            { label: 'Âge', key: 'age' },
            { label: 'Téléphone', key: 'phone' },
            { label: 'Localité', key: 'locality' },
            { label: 'Catégorie', key: 'category' }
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

      c.append(
        btn('+ Nouvelle activité', () => {
          showForm(
            'Enregistrer une activité',
            [
              {
                name: 'name',
                label: 'Intitulé',
                required: true
              },
              {
                name: 'projectId',
                label: 'Projet',
                type: 'select',
                required: true,
                options: projects.map(project => ({
                  value: project.id,
                  label: project.name
                }))
              },
              {
                name: 'date',
                label: 'Date prévue',
                type: 'date'
              },
              { name: 'location', label: 'Lieu' },
              { name: 'responsible', label: 'Responsable' },
              {
                name: 'description',
                label: 'Description',
                type: 'textarea'
              }
            ],
            async data => {
              const projectExists = projects.some(
                project => project.id === data.projectId
              );

              if (!projectExists) {
                throw new Error(
                  'Veuillez sélectionner un projet valide.'
                );
              }

              await saveOrgRecord(
                'activities',
                {
                  ...data,
                  status: 'planned'
                },
                'CREATE_ACTIVITY',
                data.name
              );

              UM.toast('Activité enregistrée.');
              refreshPage();
            }
          );
        }, 'primary')
      );

      c.append(
        UM.table(
          [
            { label: 'Activité', key: 'name' },
            {
              label: 'Projet',
              render: row => {
                const project = projects.find(
                  item => item.id === row.projectId
                );

                return project ? project.name : 'Non défini';
              }
            },
            { label: 'Date', key: 'date' },
            { label: 'Lieu', key: 'location' },
            { label: 'Responsable', key: 'responsible' },
            { label: 'Statut', key: 'status' }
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

  P.indicateurs = {
    title: 'Indicateurs',

    async render(c) {
      c.append(
        heading(
          'Indicateurs',
          'Suivi des résultats, des cibles et des performances.'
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

      c.append(
        btn('+ Nouvel indicateur', () => {
          showForm(
            'Créer un indicateur',
            [
              { name: 'code', label: 'Code', required: true },
              { name: 'name', label: 'Libellé', required: true },
              {
                name: 'projectId',
                label: 'Projet',
                type: 'select',
                required: true,
                options: projects.map(project => ({
                  value: project.id,
                  label: project.name
                }))
              },
              {
                name: 'type',
                label: 'Niveau de résultat',
                type: 'select',
                options: [
                  'Intrant',
                  'Activité',
                  'Produit',
                  'Effet',
                  'Impact'
                ]
              },
              { name: 'unit', label: 'Unité de mesure' },
              { name: 'baseline', label: 'Valeur de référence', type: 'number' },
              { name: 'target', label: 'Cible', type: 'number' },
              { name: 'frequency', label: 'Fréquence de mesure' },
              {
                name: 'source',
                label: 'Source de vérification',
                type: 'textarea'
              }
            ],
            async data => {
              const existing = await orgIndicators();

              if (existing.some(row => row.code === data.code)) {
                throw new Error(
                  'Ce code indicateur existe déjà dans cette organisation.'
                );
              }

              await saveOrgRecord(
                'indicators',
                {
                  ...data,
                  currentValue: 0
                },
                'CREATE_INDICATOR',
                data.code
              );

              UM.toast('Indicateur créé.');
              refreshPage();
            }
          );
        }, 'primary')
      );

      c.append(
        UM.table(
          [
            { label: 'Code', key: 'code' },
            { label: 'Indicateur', key: 'name' },
            { label: 'Type', key: 'type' },
            { label: 'Unité', key: 'unit' },
            { label: 'Référence', key: 'baseline' },
            { label: 'Cible', key: 'target' },
            { label: 'Valeur actuelle', key: 'currentValue' },
            { label: 'Fréquence', key: 'frequency' }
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

      c.append(
        h('div', { className: 'card' },
          h('h3', null, 'État du système'),
          h('p', null,
            'Authentification : ' +
            (UM.isAuthenticated() ? 'Connectée' : 'Non connectée')
          ),
          h('p', null,
            'Base locale : IndexedDB'
          ),
          h('p', null,
            'Stockage local : données enregistrées sur cet appareil.'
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
          'Exportation et protection des données présentes sur cet appareil.'
        )
      );

      if (!UM.isSuper()) {
        c.append(
          emptyMessage(
            'Accès réservé au Super Administrateur.'
          )
        );
        return;
      }

      c.append(
        h('div', { className: 'card' },
          h('h3', null, 'Exporter une sauvegarde'),
          h('p', null,
            'Téléchargez une copie JSON des données locales enregistrées sur cet appareil.'
          ),
          h('p', null,
            'Cette sauvegarde ne remplace pas une sauvegarde complète de la base Supabase.'
          ),
          btn(
            'Télécharger la sauvegarde',
            run(async () => {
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
    'U-MEAL PRO : pages version 3.0 chargées.'
  );

})();
