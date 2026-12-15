/* =====================================================
   U-MEAL PRO
   PAGES ET MODULES
   Version 2.0
   ===================================================== */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM || !UM.h) {
    throw new Error('Les fichiers core.js et ui.js doivent être chargés avant pages.js.');
  }

  const h = UM.h;
  const btn = window.btn;
  const run = window.run;

  UM.pages = {};

  const P = UM.pages;

  // OUTILS COMMUNS

  function heading(title, description) {
    return h('div', { className: 'page-heading' },
      h('h2', null, title),
      description ? h('p', null, description) : null
    );
  }

  function stat(label, value, description) {
    return h('div', { className: 'stat' },
      h('small', null, label),
      h('b', null, value),
      description ? h('small', null, description) : null
    );
  }

  function emptyMessage(message) {
    return h('div', { className: 'card' }, message);
  }

  function orgRequired() {
    return UM.orgId()
      ? null
      : emptyMessage('Sélectionnez une organisation pour accéder à ses données.');
  }

  async function orgProjects() {
    const id = UM.orgId();
    if (!id) return [];
    const rows = await UM.all('projects');
    return rows.filter(row => row.orgId === id);
  }

  async function orgBeneficiaries() {
    const id = UM.orgId();
    if (!id) return [];
    const rows = await UM.all('beneficiaries');
    return rows.filter(row => row.orgId === id);
  }

  async function orgActivities() {
    const id = UM.orgId();
    if (!id) return [];
    const rows = await UM.all('activities');
    return rows.filter(row => row.orgId === id);
  }

  async function orgIndicators() {
    const id = UM.orgId();
    if (!id) return [];
    const rows = await UM.all('indicators');
    return rows.filter(row => row.orgId === id);
  }

  // ==================================================
  // 1. ACCUEIL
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
      const org = UM.org();

      c.append(
        h('div', { className: 'card' },
          h('h3', null, 'Bienvenue sur U-MEAL PRO'),
          h('p', null, user ? user.name : ''),
          h('small', null, user ? user.role : '')
        )
      );

      if (UM.isSuper()) {
        const orgs = await UM.all('orgs');

        c.append(
          h('div', { className: 'cards' },
            stat('Organisations', orgs.length, 'Organisations enregistrées')
          ),
          h('div', { className: 'card' },
            h('h3', null, 'Administration générale'),
            h('p', null,
              'Vous êtes connecté en tant que Super Administrateur.'
            ),
            btn('Gérer les organisations', () => {
              UM.navigate('organisations');
            }, 'primary')
          )
        );
      }

      if (org) {
        const [projects, beneficiaries, activities, indicators] =
          await Promise.all([
            orgProjects(),
            orgBeneficiaries(),
            orgActivities(),
            orgIndicators()
          ]);

        c.append(
          h('div', { className: 'card' },
            h('h3', null, 'Organisation active'),
            h('b', null, org.name),
            h('p', null, org.acronym || '')
          ),

          h('div', { className: 'cards' },
            stat('Projets', projects.length),
            stat('Bénéficiaires', beneficiaries.length),
            stat('Activités', activities.length),
            stat('Indicateurs', indicators.length)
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
          h('small', null, 'Version ' + UM.APP.version)
        )
      );
    }
  };

  // ==================================================
  // 2. ORGANISATIONS
  // ==================================================

  P.organisations = {
    title: 'Organisations',

    async render(c) {
      c.append(
        heading(
          'Gestion des organisations',
          'Enregistrement et gestion des structures utilisatrices.'
        )
      );

      if (!UM.isSuper()) {
        c.append(emptyMessage(
          'Seul le Super Administrateur peut gérer les organisations.'
        ));
        return;
      }

      const rows = await UM.all('orgs');

      c.append(
        btn('+ Nouvelle organisation', () => {
          UM.formModal(
            'Créer une organisation',
            [
              { name: 'name', label: 'Nom officiel', required: true },
              { name: 'acronym', label: 'Sigle' },
              { name: 'country', label: 'Pays' },
              { name: 'address', label: 'Adresse' },
              { name: 'domain', label: 'Domaine d’intervention' },
              { name: 'phone', label: 'Téléphone' },
              { name: 'email', label: 'Adresse e-mail', type: 'email' }
            ],
            async data => {
              await UM.createOrg(data);
              UM.toast('Organisation créée avec succès.');
              UM.refresh();
            }
          );
        }, 'primary')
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
              label: 'Action',
              render: row => btn(
                'Ouvrir',
                run(async () => {
                  await UM.switchOrg(row.id);
                  UM.toast('Organisation sélectionnée.');
                  UM.refresh();
                }),
                'secondary'
              )
            }
          ],
          rows,
          { search: true }
        )
      );
    }
  };

  // ==================================================
  // 3. PROJETS
  // ==================================================

  P.projets = {
    title: 'Projets',

    async render(c) {
      c.append(
        heading('Gestion des projets', 'Création et suivi des projets.')
      );

      if (!UM.orgId()) {
        c.append(orgRequired());
        return;
      }

      const rows = await orgProjects();

      c.append(
        btn('+ Nouveau projet', () => {
          UM.formModal(
            'Créer un projet',
            [
              { name: 'name', label: 'Nom du projet', required: true },
              { name: 'code', label: 'Code du projet', required: true },
              { name: 'donor', label: 'Bailleur de fonds' },
              { name: 'sector', label: 'Secteur' },
              { name: 'startDate', label: 'Date de début', type: 'date' },
              { name: 'endDate', label: 'Date de fin', type: 'date' },
              { name: 'budget', label: 'Budget prévisionnel', type: 'number' },
              { name: 'objective', label: 'Objectif général', type: 'textarea' }
            ],
            async data => {
              await UM.save('projects', {
                ...data,
                id: UM.id(),
                orgId: UM.orgId(),
                status: 'draft',
                createdAt: UM.now()
              });

              await UM.log('CREATE_PROJECT', data.code);

              UM.toast('Projet enregistré.');
              UM.refresh();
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
            { label: 'Budget', key: 'budget' }
          ],
          rows,
          { search: true }
        )
      );
    }
  };

  // ==================================================
  // 4. BENEFICIAIRES
  // ==================================================

  P.beneficiaires = {
    title: 'Bénéficiaires',

    async render(c) {
      c.append(
        heading(
          'Gestion des bénéficiaires',
          'Enregistrement des personnes et ménages bénéficiaires.'
        )
      );

      if (!UM.orgId()) {
        c.append(orgRequired());
        return;
      }

      const rows = await orgBeneficiaries();

      c.append(
        btn('+ Nouveau bénéficiaire', () => {
          UM.formModal(
            'Enregistrer un bénéficiaire',
            [
              { name: 'code', label: 'Code bénéficiaire', required: true },
              { name: 'name', label: 'Nom complet', required: true },
              { name: 'sex', label: 'Sexe', type: 'select',
                options: ['Femme', 'Homme', 'Autre'] },
              { name: 'age', label: 'Âge', type: 'number' },
              { name: 'phone', label: 'Téléphone' },
              { name: 'locality', label: 'Localité' },
              { name: 'category', label: 'Catégorie' }
            ],
            async data => {
              await UM.save('beneficiaries', {
                ...data,
                id: UM.id(),
                orgId: UM.orgId(),
                createdAt: UM.now()
              });

              await UM.log('CREATE_BENEFICIARY', data.code);

              UM.toast('Bénéficiaire enregistré.');
              UM.refresh();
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
            { label: 'Localité', key: 'locality' }
          ],
          rows,
          { search: true }
        )
      );
    }
  };

  // ==================================================
  // 5. ACTIVITES
  // ==================================================

  P.activites = {
    title: 'Activités',

    async render(c) {
      c.append(
        heading('Gestion des activités', 'Planification et suivi des activités.')
      );

      if (!UM.orgId()) {
        c.append(orgRequired());
        return;
      }

      const projects = await orgProjects();
      const rows = await orgActivities();

      c.append(
        btn('+ Nouvelle activité', () => {
          UM.formModal(
            'Enregistrer une activité',
            [
              { name: 'name', label: 'Intitulé', required: true },
              {
                name: 'projectId',
                label: 'Projet',
                type: 'select',
                required: true,
                options: projects.map(p => ({
                  value: p.id,
                  label: p.name
                }))
              },
              { name: 'date', label: 'Date prévue', type: 'date' },
              { name: 'location', label: 'Lieu' },
              { name: 'responsible', label: 'Responsable' },
              { name: 'description', label: 'Description', type: 'textarea' }
            ],
            async data => {
              await UM.save('activities', {
                ...data,
                id: UM.id(),
                orgId: UM.orgId(),
                status: 'planned',
                createdAt: UM.now()
              });

              await UM.log('CREATE_ACTIVITY', data.name);

              UM.toast('Activité enregistrée.');
              UM.refresh();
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
                const project = projects.find(p => p.id === row.projectId);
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
  // 6. INDICATEURS
  // ==================================================

  P.indicateurs = {
    title: 'Indicateurs',

    async render(c) {
      c.append(
        heading('Indicateurs', 'Suivi des résultats et performances.')
      );

      if (!UM.orgId()) {
        c.append(orgRequired());
        return;
      }

      const projects = await orgProjects();
      const rows = await orgIndicators();

      c.append(
        btn('+ Nouvel indicateur', () => {
          UM.formModal(
            'Créer un indicateur',
            [
              { name: 'code', label: 'Code', required: true },
              { name: 'name', label: 'Libellé', required: true },
              {
                name: 'projectId',
                label: 'Projet',
                type: 'select',
                required: true,
                options: projects.map(p => ({
                  value: p.id,
                  label: p.name
                }))
              },
              {
                name: 'type',
                label: 'Niveau de résultat',
                type: 'select',
                options: UM.UM_SEED?.INDICATOR_TYPES?.map(x => ({
                  value: x.id,
                  label: x.name
                })) || [
                  'Intrant', 'Activité', 'Produit', 'Effet', 'Impact'
                ]
              },
              { name: 'unit', label: 'Unité de mesure' },
              { name: 'target', label: 'Cible', type: 'number' }
            ],
            async data => {
              await UM.save('indicators', {
                ...data,
                id: UM.id(),
                orgId: UM.orgId(),
                createdAt: UM.now()
              });

              await UM.log('CREATE_INDICATOR', data.code);

              UM.toast('Indicateur créé.');
              UM.refresh();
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
            { label: 'Cible', key: 'target' }
          ],
          rows,
          { search: true }
        )
      );
    }
  };

  // ==================================================
  // 7. PARAMETRES
  // ==================================================

  P.parametres = {
    title: 'Paramètres',

    async render(c) {
      c.append(
        heading('Paramètres', 'Informations et configuration de U-MEAL PRO.')
      );

      const org = UM.org();

      c.append(
        h('div', { className: 'card' },
          h('h3', null, 'Logiciel'),
          h('p', null, UM.APP.name),
          h('p', null, 'Version : ' + UM.APP.version),
          h('p', null, UM.APP.description)
        )
      );

      if (org) {
        c.append(
          h('div', { className: 'card' },
            h('h3', null, 'Organisation active'),
            h('p', null, org.name),
            h('p', null, org.acronym || '')
          )
        );
      }

      c.append(
        h('div', { className: 'card' },
          h('h3', null, 'Référentiels disponibles'),
          h('p', null, 'Secteurs : ' + UM.SECTORS.length),
          h('p', null, 'Modules : ' + UM.MODULES.length),
          h('p', null, 'Rôles : ' + UM.ROLES.length)
        )
      );
    }
  };

  // ==================================================
  // 8. SAUVEGARDES
  // ==================================================

  P.sauvegardes = {
    title: 'Sauvegardes',

    async render(c) {
      c.append(
        heading(
          'Sauvegardes',
          'Exportation et protection des données locales.'
        )
      );

      if (!UM.isSuper()) {
        c.append(emptyMessage(
          'Accès réservé au Super Administrateur.'
        ));
        return;
      }

      c.append(
        h('div', { className: 'card' },
          h('h3', null, 'Exporter une sauvegarde'),
          h('p', null,
            'Téléchargez une copie JSON des données enregistrées sur cet appareil.'
          ),
          btn('Télécharger la sauvegarde', run(async () => {
            const backup = await UM.exportData();

            const blob = new Blob(
              [JSON.stringify(backup, null, 2)],
              { type: 'application/json' }
            );

            const url = URL.createObjectURL(blob);
            const link = h('a', {
              href: url,
              download: 'UMEAL-PRO-SAUVEGARDE-' +
                new Date().toISOString().slice(0, 10) + '.json'
            });

            document.body.appendChild(link);
            link.click();
            link.remove();

            URL.revokeObjectURL(url);

            UM.toast('Sauvegarde téléchargée.');
          }), 'primary')
        )
      );
    }
  };

  // ==================================================
  // 9. PAGES COMPLEMENTAIRES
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
          heading(title, 'Module prévu dans le développement de U-MEAL PRO.'),
          emptyMessage(
            'Ce module sera développé et activé dans une prochaine phase.'
          )
        );
      }
    };
  });

  console.log('U-MEAL PRO : pages chargées.');

})();
