/* =========================================================
   U-MEAL PRO V1
   MODULE UNIVERSEL DES RESPONSABILITES
   Version 1.0.0

   ESPACE PERSONNEL ET GESTION DES AFFECTATIONS

   FONCTIONNALITES :
   - Espace personnel de l'utilisateur
   - Présentation des responsabilités
   - Présentation des missions
   - Tâches et affectations
   - Zones géographiques
   - Responsables et superviseurs
   - Échéances et calendrier
   - Transmissions et corrections
   - Notifications et historique

   IMPORTANT :
   - Aucun faux enregistrement
   - Aucune modification de données Supabase
   - Aucun droit d'accès accordé par l'interface
   - Les affectations seront connectées aux données
     réelles dans les prochaines versions.
   ========================================================= */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error(
      'U-MEAL PRO : moteur des responsabilités indisponible.'
    );
    return;
  }

  // =======================================================
  // 1. CONFIGURATION
  // =======================================================

  const VERSION = '1.0.0';

  const COLORS = {
    green: '#356B35',
    brown: '#79502F',
    burgundy: '#713C45',
    light: '#F4F7F4',
    border: '#E0E7E0',
    text: '#263326',
    muted: '#687568'
  };

  // =======================================================
  // 2. CATALOGUE UNIVERSEL DES RESPONSABILITES
  // =======================================================

  const RESPONSIBILITIES = [

    {
      code: 'collector',
      title: 'Agent de collecte',
      icon: '📝',
      category: 'Collecte',
      color: '#356B35',
      mission:
        'Collecter les informations auprès des bénéficiaires, partenaires et communautés.',
      actions: [
        'Consulter les tâches attribuées',
        'Réaliser les enquêtes',
        'Collecter les données',
        'Vérifier les formulaires',
        'Transmettre les données'
      ]
    },

    {
      code: 'data_controller',
      title: 'Contrôleur des données',
      icon: '🔍',
      category: 'Qualité',
      color: '#79502F',
      mission:
        'Effectuer les premiers contrôles de cohérence et de complétude des données.',
      actions: [
        'Examiner les données reçues',
        'Identifier les incohérences',
        'Signaler les erreurs',
        'Demander des corrections',
        'Transmettre les dossiers contrôlés'
      ]
    },

    {
      code: 'field_officer',
      title: 'Agent de terrain',
      icon: '🚶',
      category: 'Terrain',
      color: '#356B35',
      mission:
        'Mettre en œuvre les activités et interventions sur les sites attribués.',
      actions: [
        'Consulter les instructions',
        'Exécuter les activités',
        'Documenter les interventions',
        'Produire les comptes rendus',
        'Signaler les difficultés'
      ]
    },

    {
      code: 'field_supervisor',
      title: 'Superviseur de terrain',
      icon: '🧭',
      category: 'Supervision',
      color: '#713C45',
      mission:
        'Encadrer les équipes et vérifier la bonne réalisation des activités.',
      actions: [
        'Consulter les affectations de son équipe',
        'Suivre les tâches',
        'Contrôler les activités',
        'Formuler des observations',
        'Transmettre les rapports de supervision'
      ]
    },

    {
      code: 'data_manager',
      title: 'Gestionnaire des données',
      icon: '🗂️',
      category: 'Données',
      color: '#79502F',
      mission:
        'Organiser, structurer et assurer la traçabilité des données du projet.',
      actions: [
        'Organiser les données',
        'Contrôler les imports',
        'Suivre les versions',
        'Préparer les jeux de données',
        'Documenter les opérations'
      ]
    },

    {
      code: 'meal_manager',
      title: 'Responsable MEAL',
      icon: '📊',
      category: 'Suivi-évaluation',
      color: '#713C45',
      mission:
        'Piloter le suivi-évaluation, la redevabilité, l’apprentissage et la qualité des résultats.',
      actions: [
        'Suivre les indicateurs',
        'Contrôler la qualité',
        'Examiner les résultats',
        'Demander des corrections',
        'Valider selon les autorisations',
        'Produire les rapports MEAL'
      ]
    },

    {
      code: 'project_coordinator',
      title: 'Coordonnateur de projet',
      icon: '🎯',
      category: 'Coordination',
      color: '#356B35',
      mission:
        'Coordonner les équipes, les activités et les interventions du projet.',
      actions: [
        'Suivre le plan de travail',
        'Coordonner les équipes',
        'Examiner les rapports',
        'Suivre les échéances',
        'Signaler les difficultés'
      ]
    },

    {
      code: 'project_manager',
      title: 'Responsable de projet',
      icon: '📁',
      category: 'Gestion',
      color: '#79502F',
      mission:
        'Assurer la gestion opérationnelle et le suivi global du projet.',
      actions: [
        'Suivre les activités',
        'Superviser les équipes',
        'Examiner les résultats',
        'Suivre les livrables',
        'Produire les rapports de projet'
      ]
    },

    {
      code: 'viewer',
      title: 'Consultant',
      icon: '👁️',
      category: 'Consultation',
      color: '#687568',
      mission:
        'Consulter les informations auxquelles les droits d’accès ont été accordés.',
      actions: [
        'Consulter les informations autorisées',
        'Consulter les rapports autorisés',
        'Consulter les résultats accessibles'
      ]
    },

    {
      code: 'workflow_manager',
      title: 'Gestionnaire des circuits',
      icon: '🔄',
      category: 'Workflow',
      color: '#713C45',
      mission:
        'Organiser les étapes de traitement, les responsabilités et les circuits de validation.',
      actions: [
        'Configurer les circuits',
        'Organiser les étapes',
        'Suivre les transmissions',
        'Suivre les accusés de réception',
        'Suivre les corrections'
      ]
    }

  ];

  // =======================================================
  // 3. OUTILS D'AFFICHAGE
  // =======================================================

  function element(tag, className, content) {
    const node = document.createElement(tag);

    if (className) {
      node.className = className;
    }

    if (content !== undefined && content !== null) {
      node.textContent = String(content);
    }

    return node;
  }

  function createButton(label, className, callback) {
    const button = element(
      'button',
      className || 'btn secondary',
      label
    );

    button.type = 'button';
    button.addEventListener('click', callback);

    return button;
  }

  function createCard(title, description, icon) {
    const card = element('article', 'rp-card');

    const header = element('div', 'rp-card-header');

    header.append(
      element('span', 'rp-card-icon', icon),
      element('h3', 'rp-card-title', title)
    );

    card.append(
      header,
      element('p', 'rp-card-description', description)
    );

    return card;
  }

  function emptyState(title, description, icon) {
    const box = element('div', 'rp-empty-state');

    box.append(
      element('div', 'rp-empty-icon', icon || '📂'),
      element('h4', '', title),
      element('p', '', description)
    );

    return box;
  }

  // =======================================================
  // 4. STYLES DU MODULE
  // =======================================================

  function injectStyles() {
    if (document.getElementById('rp-module-styles')) {
      return;
    }

    const style = document.createElement('style');

    style.id = 'rp-module-styles';

    style.textContent = `
      .rp-container {
        width: 100%;
        color: ${COLORS.text};
      }

      .rp-hero {
        padding: 24px;
        border-radius: 14px;
        background: linear-gradient(
          125deg,
          ${COLORS.green},
          #244D27
        );
        color: white;
        margin-bottom: 22px;
      }

      .rp-hero h2 {
        color: white;
        margin: 0 0 8px;
        font-size: 25px;
      }

      .rp-hero p {
        color: #EDF5ED;
        margin: 0;
        line-height: 1.6;
      }

      .rp-section {
        margin: 25px 0;
      }

      .rp-section-heading {
        margin-bottom: 14px;
      }

      .rp-section-heading h3 {
        margin: 0 0 5px;
        font-size: 19px;
      }

      .rp-section-heading p {
        color: ${COLORS.muted};
        margin: 0;
        font-size: 13px;
      }

      .rp-grid {
        display: grid;
        grid-template-columns:
          repeat(auto-fit, minmax(220px, 1fr));
        gap: 14px;
      }

      .rp-card {
        background: white;
        border: 1px solid ${COLORS.border};
        border-radius: 12px;
        padding: 17px;
        box-shadow: 0 2px 8px rgba(0,0,0,.035);
        min-width: 0;
      }

      .rp-card-header {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 12px;
      }

      .rp-card-icon {
        font-size: 25px;
      }

      .rp-card-title {
        font-size: 15px;
        margin: 0;
      }

      .rp-card-description {
        font-size: 13px;
        color: ${COLORS.muted};
        line-height: 1.6;
        margin: 0;
      }

      .rp-badge {
        display: inline-block;
        font-size: 11px;
        padding: 5px 9px;
        border-radius: 20px;
        background: #EAF2EA;
        color: ${COLORS.green};
        margin-top: 10px;
      }

      .rp-empty-state {
        text-align: center;
        padding: 24px 15px;
        border: 1px dashed #C9D5C9;
        background: ${COLORS.light};
        border-radius: 12px;
      }

      .rp-empty-icon {
        font-size: 30px;
        margin-bottom: 8px;
      }

      .rp-empty-state h4 {
        margin: 0 0 7px;
      }

      .rp-empty-state p {
        font-size: 13px;
        color: ${COLORS.muted};
        margin: 0;
        line-height: 1.6;
      }

      .rp-responsibility {
        border-top: 4px solid ${COLORS.green};
      }

      .rp-responsibility ul {
        padding-left: 19px;
        font-size: 13px;
        line-height: 1.8;
      }

      .rp-toolbar {
        display: flex;
        flex-wrap: wrap;
        gap: 9px;
        margin: 15px 0;
      }

      .rp-toolbar button.active {
        background: ${COLORS.green};
        color: white;
        border-color: ${COLORS.green};
      }

      .rp-note {
        padding: 14px;
        background: #FFF8E9;
        border-left: 4px solid #C08A2E;
        border-radius: 7px;
        font-size: 13px;
        line-height: 1.6;
        margin-top: 15px;
      }

      .rp-profile-grid {
        display: grid;
        grid-template-columns:
          repeat(auto-fit, minmax(180px, 1fr));
        gap: 12px;
        margin-top: 15px;
      }

      .rp-profile-item {
        padding: 13px;
        background: white;
        border: 1px solid ${COLORS.border};
        border-radius: 9px;
      }

      .rp-profile-item small {
        display: block;
        color: ${COLORS.muted};
        margin-bottom: 5px;
      }

      .rp-profile-item strong {
        font-size: 14px;
        overflow-wrap: anywhere;
      }

      .rp-search {
        width: 100%;
        max-width: 400px;
        padding: 11px;
        border: 1px solid ${COLORS.border};
        border-radius: 8px;
        margin-bottom: 14px;
      }

      .rp-version {
        text-align: right;
        color: ${COLORS.muted};
        font-size: 11px;
        margin-top: 20px;
      }

      @media(max-width:600px) {
        .rp-hero {
          padding: 18px;
        }

        .rp-hero h2 {
          font-size: 21px;
        }

        .rp-grid {
          grid-template-columns: 1fr;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // =======================================================
  // 5. PROFIL DE L'UTILISATEUR
  // =======================================================

  function getUser() {
    if (typeof UM.user === 'function') {
      return UM.user() || {};
    }

    return {};
  }

  function getOrganization() {
    if (typeof UM.organization === 'function') {
      return UM.organization() || {};
    }

    return {};
  }

  function renderPersonalProfile(container) {
    const user = getUser();
    const organization = getOrganization();

    const section = element('section', 'rp-section');

    section.appendChild(
      element(
        'div',
        'rp-section-heading',
        null
      )
    );

    const heading = section.querySelector(
      '.rp-section-heading'
    );

    heading.append(
      element('h3', '', 'Mon profil professionnel'),
      element(
        'p',
        '',
        'Informations relatives à votre espace de travail.'
      )
    );

    const grid = element('div', 'rp-profile-grid');

    const profileItems = [
      [
        'Utilisateur',
        user.full_name ||
        user.name ||
        user.email ||
        'Profil utilisateur'
      ],
      [
        'Adresse e-mail',
        user.email || 'Non renseignée'
      ],
      [
        'Organisation active',
        organization.name || 'Non déterminée'
      ],
      [
        'Responsabilité affectée',
        'Aucune affectation confirmée'
      ]
    ];

    profileItems.forEach(item => {
      const box = element('div', 'rp-profile-item');

      box.append(
        element('small', '', item[0]),
        element('strong', '', item[1])
      );

      grid.appendChild(box);
    });

    section.appendChild(grid);
    container.appendChild(section);
  }

  // =======================================================
  // 6. ESPACE PERSONNEL
  // =======================================================

  function renderPersonalWorkspace(container) {
    const section = element('section', 'rp-section');

    const heading = element(
      'div',
      'rp-section-heading'
    );

    heading.append(
      element('h3', '', 'Mon espace de travail'),
      element(
        'p',
        '',
        'Retrouvez ici vos activités, vos affectations et vos obligations professionnelles.'
      )
    );

    section.appendChild(heading);

    const cards = element('div', 'rp-grid');

    const workspaceItems = [
      {
        title: 'Mes tâches',
        description:
          'Tâches attribuées, priorités, statuts et échéances.',
        icon: '📋'
      },
      {
        title: 'Mes missions',
        description:
          'Missions de terrain et interventions à réaliser.',
        icon: '🧭'
      },
      {
        title: 'Mes projets',
        description:
          'Projets et activités auxquels vous êtes affecté.',
        icon: '📁'
      },
      {
        title: 'Mes zones d’intervention',
        description:
          'Préfectures, communes, quartiers, villages et sites attribués.',
        icon: '📍'
      },
      {
        title: 'Mes responsables',
        description:
          'Responsables de projet, superviseurs et personnes de référence.',
        icon: '👥'
      },
      {
        title: 'Mon calendrier',
        description:
          'Dates de mission, réunions, échéances et rappels.',
        icon: '📅'
      },
      {
        title: 'Mes transmissions',
        description:
          'Rapports envoyés et état de leur réception.',
        icon: '📤'
      },
      {
        title: 'Mes corrections',
        description:
          'Demandes de correction, motifs et retransmissions.',
        icon: '🛠️'
      },
      {
        title: 'Mes notifications',
        description:
          'Instructions, nouvelles tâches et rappels.',
        icon: '🔔'
      },
      {
        title: 'Mon historique',
        description:
          'Missions exécutées, transmissions et décisions.',
        icon: '🗃️'
      }
    ];

    workspaceItems.forEach(item => {
      cards.appendChild(
        createCard(
          item.title,
          item.description,
          item.icon
        )
      );
    });

    section.appendChild(cards);

    section.appendChild(
      emptyState(
        'Aucune affectation confirmée',
        'Vos tâches, zones d’intervention, responsables et échéances apparaîtront ici dès que vos affectations seront enregistrées et accessibles.',
        '📌'
      )
    );

    container.appendChild(section);
  }

  // =======================================================
  // 7. CATALOGUE DES RESPONSABILITES
  // =======================================================

  function renderResponsibilityCatalog(container) {
    const section = element('section', 'rp-section');

    const heading = element(
      'div',
      'rp-section-heading'
    );

    heading.append(
      element('h3', '', 'Catalogue des responsabilités'),
      element(
        'p',
        '',
        'Découvrez les fonctions disponibles dans le système universel.'
      )
    );

    section.appendChild(heading);

    const search = element(
      'input',
      'rp-search'
    );

    search.type = 'search';
    search.placeholder =
      'Rechercher une responsabilité...';

    search.setAttribute(
      'aria-label',
      'Rechercher une responsabilité'
    );

    section.appendChild(search);

    const cards = element('div', 'rp-grid');

    function displayResponsibilities(query) {
      cards.replaceChildren();

      const filtered = RESPONSIBILITIES.filter(item => {
        const text = (
          item.title + ' ' +
          item.category + ' ' +
          item.mission
        ).toLowerCase();

        return text.includes(query.toLowerCase());
      });

      if (!filtered.length) {
        cards.appendChild(
          emptyState(
            'Aucun résultat',
            'Aucune responsabilité ne correspond à votre recherche.',
            '🔎'
          )
        );

        return;
      }

      filtered.forEach(item => {
        const card = element(
          'article',
          'rp-card rp-responsibility'
        );

        card.style.borderTopColor = item.color;

        const header = element(
          'div',
          'rp-card-header'
        );

        header.append(
          element('span', 'rp-card-icon', item.icon),
          element('h4', 'rp-card-title', item.title)
        );

        card.append(
          header,
          element(
            'span',
            'rp-badge',
            item.category
          ),
          element(
            'p',
            'rp-card-description',
            item.mission
          ),
          element('h5', '', 'Principales missions')
        );

        const list = element('ul', '');

        item.actions.forEach(action => {
          list.appendChild(
            element('li', '', action)
          );
        });

        card.appendChild(list);

        cards.appendChild(card);
      });
    }

    displayResponsibilities('');

    search.addEventListener('input', () => {
      displayResponsibilities(search.value);
    });

    section.appendChild(cards);
    container.appendChild(section);
  }

  // =======================================================
  // 8. CIRCUIT DE TRAVAIL
  // =======================================================

  function renderWorkflow(container) {
    const section = element('section', 'rp-section');

    const heading = element(
      'div',
      'rp-section-heading'
    );

    heading.append(
      element('h3', '', 'Circuit général de travail'),
      element(
        'p',
        '',
        'Organisation indicative du traitement des tâches et des données.'
      )
    );

    section.appendChild(heading);

    const steps = [
      {
        title: '1. Affectation',
        text: 'Une mission ou une tâche est attribuée à un utilisateur.'
      },
      {
        title: '2. Exécution',
        text: 'L’agent réalise le travail dans sa zone d’intervention.'
      },
      {
        title: '3. Transmission',
        text: 'L’agent transmet son dossier ou son compte rendu.'
      },
      {
        title: '4. Accusé de réception',
        text: 'Le destinataire confirme explicitement la réception.'
      },
      {
        title: '5. Contrôle',
        text: 'Le responsable examine le travail transmis.'
      },
      {
        title: '6. Correction éventuelle',
        text: 'Une demande motivée peut être adressée à l’agent.'
      },
      {
        title: '7. Validation',
        text: 'Le dossier est validé par une personne autorisée.'
      }
    ];

    const cards = element('div', 'rp-grid');

    steps.forEach(step => {
      cards.appendChild(
        createCard(
          step.title,
          step.text,
          '✓'
        )
      );
    });

    section.appendChild(cards);

    section.appendChild(
      element(
        'div',
        'rp-note',
        'Important : une notification envoyée ne signifie pas que le destinataire a accusé réception. Chaque étape devra être enregistrée et tracée séparément.'
      )
    );

    container.appendChild(section);
  }

  // =======================================================
  // 9. PAGE PRINCIPALE
  // =======================================================

  function render(container) {
    injectStyles();

    const root = element('div', 'rp-container');

    const hero = element('section', 'rp-hero');

    hero.append(
      element(
        'h2',
        '',
        'Responsabilités et espace personnel'
      ),
      element(
        'p',
        '',
        'Votre espace central pour consulter vos fonctions, vos missions, vos affectations, vos tâches et le suivi de votre travail.'
      )
    );

    root.appendChild(hero);

    renderPersonalProfile(root);

    renderPersonalWorkspace(root);

    renderResponsibilityCatalog(root);

    renderWorkflow(root);

    root.appendChild(
      element(
        'div',
        'rp-version',
        'U-MEAL PRO — Moteur des responsabilités v' +
        VERSION
      )
    );

    container.replaceChildren(root);
  }

  // =======================================================
  // 10. ENREGISTREMENT DU MODULE
  // =======================================================

  UM.pages = UM.pages || {};

  UM.pages.responsabilites = {
    title: 'Responsabilités et espace personnel',
    render: render
  };

  // Exposition du catalogue en lecture seule
  UM.responsibilityCatalog =
    RESPONSIBILITIES.map(item => ({
      ...item,
      actions: [...item.actions]
    }));

  console.log(
    'U-MEAL PRO : module Responsabilités v' +
    VERSION +
    ' chargé.'
  );

})();
