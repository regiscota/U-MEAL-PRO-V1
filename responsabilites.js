/* =========================================================
   U-MEAL PRO V1
   MODULE UNIVERSEL DES RESPONSABILITES
   VERSION 1.1.1

   ESPACE PERSONNEL ET GESTION DES AFFECTATIONS

   AMELIORATIONS :
   - Tableau de bord personnel modernisé
   - Navigation intérieure par onglets
   - Cartes statistiques
   - Profil professionnel
   - Catalogue des responsabilités avec recherche
   - Circuit de travail graphique SVG
   - Transmission enquêteur -> Responsable MEAL
   - Contrôle intermédiaire facultatif du superviseur
   - Retour des corrections vers l'enquêteur
   - Validation par une personne autorisée
   - Archivage et traçabilité
   - Interface responsive téléphone / ordinateur
   - Accessibilité
   - Aucun faux enregistrement
   - Aucune écriture Supabase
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

  const VERSION = '1.1.1';

  const COLORS = {
    green: '#356B35',
    greenDark: '#244D27',
    greenLight: '#EAF3EA',
    brown: '#79502F',
    burgundy: '#713C45',
    light: '#F4F7F4',
    white: '#FFFFFF',
    border: '#E1E8E1',
    text: '#263326',
    muted: '#718071',
    orange: '#B7791F',
    blue: '#326A91',
    red: '#A64242'
  };

  let activeTab = 'overview';
  let searchQuery = '';

  // =======================================================
  // 2. CATALOGUE UNIVERSEL DES RESPONSABILITES
  // =======================================================

  const RESPONSIBILITIES = [
    {
      code: 'collector',
      title: 'Agent de collecte',
      icon: '📝',
      category: 'Collecte',
      color: COLORS.green,
      mission:
        'Collecter les informations auprès des bénéficiaires, partenaires et communautés.',
      actions: [
        'Consulter les tâches attribuées',
        'Réaliser les enquêtes',
        'Collecter les données',
        'Vérifier les formulaires',
        'Transmettre les données au Responsable MEAL'
      ]
    },
    {
      code: 'data_controller',
      title: 'Contrôleur des données',
      icon: '🔍',
      category: 'Qualité',
      color: COLORS.brown,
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
      color: COLORS.green,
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
      color: COLORS.burgundy,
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
      color: COLORS.brown,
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
      color: COLORS.burgundy,
      mission:
        'Piloter le suivi-évaluation, la redevabilité, l’apprentissage et la qualité des résultats.',
      actions: [
        'Recevoir les données transmises',
        'Contrôler la qualité des données',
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
      color: COLORS.green,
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
      color: COLORS.brown,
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
      color: COLORS.muted,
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
      color: COLORS.burgundy,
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

  function createIcon(icon, className) {
    const node = element(
      'span',
      className || 'rp-icon',
      icon
    );

    node.setAttribute('aria-hidden', 'true');

    return node;
  }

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

  function getUserName() {
    const user = getUser();

    return (
      user.full_name ||
      user.name ||
      user.user_metadata?.full_name ||
      user.email ||
      'Utilisateur'
    );
  }

  function getInitials(name) {
    return String(name)
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part.charAt(0).toUpperCase())
      .join('');
  }

  function createButton(label, className, callback) {
    const button = element(
      'button',
      className || 'rp-button',
      label
    );

    button.type = 'button';
    button.addEventListener('click', callback);

    return button;
  }

  function sectionHeading(title, description, eyebrow) {
    const heading = element(
      'div',
      'rp-section-heading'
    );

    if (eyebrow) {
      heading.appendChild(
        element('span', 'rp-eyebrow', eyebrow)
      );
    }

    heading.append(
      element('h3', '', title),
      element('p', '', description)
    );

    return heading;
  }

  function emptyState(title, description, icon) {
    const box = element('div', 'rp-empty-state');

    box.append(
      createIcon(icon || '📂', 'rp-empty-icon'),
      element('h4', '', title),
      element('p', '', description)
    );

    return box;
  }

  // =======================================================
  // 4. STYLES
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
        max-width: 1500px;
        margin: 0 auto;
        color: ${COLORS.text};
        font-family: inherit;
        box-sizing: border-box;
      }

      .rp-container *,
      .rp-container *::before,
      .rp-container *::after {
        box-sizing: border-box;
      }

      .rp-hero {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 20px;
        padding: 30px;
        border-radius: 18px;
        color: white;
        background:
          radial-gradient(
            circle at 90% 15%,
            rgba(255,255,255,.15),
            transparent 32%
          ),
          linear-gradient(
            120deg,
            ${COLORS.greenDark},
            ${COLORS.green}
          );
        margin-bottom: 22px;
        box-shadow: 0 8px 24px rgba(37,78,39,.13);
      }

      .rp-hero-content {
        min-width: 0;
      }

      .rp-hero-label {
        display: inline-block;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 1.2px;
        text-transform: uppercase;
        color: #DDEEDD;
        margin-bottom: 12px;
      }

      .rp-hero h2 {
        color: white;
        font-size: clamp(22px, 3vw, 30px);
        line-height: 1.2;
        margin: 0 0 10px;
      }

      .rp-hero p {
        color: #EAF3EA;
        max-width: 700px;
        margin: 0;
        line-height: 1.7;
        font-size: 14px;
      }

      .rp-hero-symbol {
        flex: 0 0 105px;
        width: 105px;
        height: 105px;
        border: 1px solid rgba(255,255,255,.3);
        background: rgba(255,255,255,.12);
        border-radius: 25px;
        display: grid;
        place-items: center;
        font-size: 48px;
      }

      .rp-profile {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 18px;
        background: white;
        border: 1px solid ${COLORS.border};
        border-radius: 15px;
        margin-bottom: 22px;
      }

      .rp-avatar {
        width: 62px;
        height: 62px;
        min-width: 62px;
        border-radius: 18px;
        background: ${COLORS.greenLight};
        color: ${COLORS.green};
        display: grid;
        place-items: center;
        font-size: 21px;
        font-weight: 800;
      }

      .rp-profile-main {
        flex: 1;
        min-width: 0;
      }

      .rp-profile-main h3 {
        margin: 0 0 5px;
        font-size: 17px;
        overflow-wrap: anywhere;
      }

      .rp-profile-main p {
        margin: 0;
        font-size: 12px;
        color: ${COLORS.muted};
        line-height: 1.6;
        overflow-wrap: anywhere;
      }

      .rp-profile-status {
        padding: 7px 10px;
        background: ${COLORS.greenLight};
        color: ${COLORS.green};
        border-radius: 30px;
        font-size: 11px;
        font-weight: 700;
      }

      .rp-profile-details {
        display: grid;
        grid-template-columns:
          repeat(auto-fit, minmax(180px, 1fr));
        gap: 12px;
        margin-bottom: 22px;
      }

      .rp-detail {
        background: white;
        border: 1px solid ${COLORS.border};
        border-radius: 11px;
        padding: 14px;
        min-width: 0;
      }

      .rp-detail small {
        display: block;
        color: ${COLORS.muted};
        font-size: 11px;
        margin-bottom: 7px;
      }

      .rp-detail strong {
        font-size: 13px;
        overflow-wrap: anywhere;
      }

      .rp-navigation {
        display: flex;
        gap: 7px;
        flex-wrap: wrap;
        padding: 7px;
        background: white;
        border: 1px solid ${COLORS.border};
        border-radius: 13px;
        margin-bottom: 23px;
      }

      .rp-tab {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        border: 1px solid transparent;
        border-radius: 9px;
        background: transparent;
        color: ${COLORS.muted};
        padding: 11px 15px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }

      .rp-tab:hover {
        background: ${COLORS.light};
        color: ${COLORS.green};
      }

      .rp-tab.active {
        background: ${COLORS.green};
        color: white;
      }

      .rp-tab:focus-visible,
      .rp-button:focus-visible,
      .rp-search:focus-visible {
        outline: 3px solid rgba(53,107,53,.25);
        outline-offset: 2px;
      }

      .rp-panel {
        min-width: 0;
      }

      .rp-section-heading {
        margin-bottom: 16px;
      }

      .rp-eyebrow {
        display: block;
        color: ${COLORS.green};
        font-size: 10px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 1px;
        margin-bottom: 6px;
      }

      .rp-section-heading h3 {
        font-size: 19px;
        margin: 0 0 6px;
        color: ${COLORS.text};
      }

      .rp-section-heading p {
        color: ${COLORS.muted};
        margin: 0;
        font-size: 12px;
        line-height: 1.6;
      }

      .rp-stats {
        display: grid;
        grid-template-columns:
          repeat(4, minmax(0, 1fr));
        gap: 13px;
        margin-bottom: 25px;
      }

      .rp-stat {
        background: white;
        border: 1px solid ${COLORS.border};
        border-radius: 13px;
        padding: 17px;
        min-width: 0;
      }

      .rp-stat-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 13px;
      }

      .rp-stat-icon {
        width: 38px;
        height: 38px;
        display: grid;
        place-items: center;
        background: ${COLORS.light};
        border-radius: 11px;
        font-size: 19px;
      }

      .rp-stat-value {
        font-size: 25px;
        line-height: 1;
        font-weight: 800;
        color: ${COLORS.green};
      }

      .rp-stat-label {
        font-size: 12px;
        font-weight: 700;
        margin-bottom: 5px;
      }

      .rp-stat-help {
        color: ${COLORS.muted};
        font-size: 10px;
        line-height: 1.5;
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
        border-radius: 13px;
        padding: 17px;
        min-width: 0;
        box-shadow: 0 2px 8px rgba(0,0,0,.025);
        transition: transform .2s ease;
      }

      .rp-card:hover {
        transform: translateY(-2px);
      }

      .rp-card-header {
        display: flex;
        align-items: center;
        gap: 11px;
        margin-bottom: 12px;
      }

      .rp-card-icon {
        width: 40px;
        height: 40px;
        flex: 0 0 40px;
        border-radius: 11px;
        display: grid;
        place-items: center;
        background: ${COLORS.light};
        font-size: 20px;
      }

      .rp-card-title {
        font-size: 14px;
        line-height: 1.4;
        margin: 0;
      }

      .rp-card-description {
        font-size: 12px;
        color: ${COLORS.muted};
        line-height: 1.7;
        margin: 0;
      }

      .rp-badge {
        display: inline-flex;
        font-size: 10px;
        font-weight: 700;
        padding: 6px 9px;
        border-radius: 30px;
        background: ${COLORS.greenLight};
        color: ${COLORS.green};
        margin-bottom: 11px;
      }

      .rp-responsibility {
        border-top: 4px solid ${COLORS.green};
        padding-top: 16px;
      }

      .rp-responsibility h5 {
        margin: 15px 0 7px;
        font-size: 12px;
      }

      .rp-responsibility ul {
        padding-left: 18px;
        font-size: 11px;
        line-height: 1.9;
        color: ${COLORS.muted};
        margin-bottom: 0;
      }

      .rp-search-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        margin-bottom: 16px;
      }

      .rp-search {
        width: 100%;
        max-width: 430px;
        padding: 12px 14px;
        border: 1px solid ${COLORS.border};
        border-radius: 9px;
        background: white;
        color: ${COLORS.text};
        font: inherit;
        font-size: 12px;
      }

      .rp-search-count {
        color: ${COLORS.muted};
        font-size: 11px;
      }

      .rp-empty-state {
        text-align: center;
        padding: 30px 18px;
        border: 1px dashed #C8D7C8;
        background: ${COLORS.light};
        border-radius: 13px;
        grid-column: 1 / -1;
      }

      .rp-empty-icon {
        display: block;
        font-size: 33px;
        margin-bottom: 10px;
      }

      .rp-empty-state h4 {
        margin: 0 0 7px;
        font-size: 14px;
      }

      .rp-empty-state p {
        font-size: 12px;
        color: ${COLORS.muted};
        max-width: 550px;
        margin: 0 auto;
        line-height: 1.7;
      }

      /* CIRCUIT GRAPHIQUE SVG */

      .rp-workflow-intro {
        background: ${COLORS.greenLight};
        border: 1px solid #D5E6D5;
        border-left: 4px solid ${COLORS.green};
        border-radius: 10px;
        padding: 15px;
        margin-bottom: 18px;
        font-size: 12px;
        line-height: 1.7;
      }

      .rp-workflow-intro strong {
        color: ${COLORS.greenDark};
      }

      .rp-diagram-shell {
        width: 100%;
        overflow-x: auto;
        background: white;
        border: 1px solid ${COLORS.border};
        border-radius: 15px;
        padding: 12px;
        margin-bottom: 20px;
      }

      .rp-diagram {
        display: block;
        width: 100%;
        min-width: 650px;
        height: auto;
      }

      .rp-diagram-node {
        fill: #FFFFFF;
        stroke: #D5E2D5;
        stroke-width: 2;
      }

      .rp-diagram-node.primary {
        fill: #EAF3EA;
        stroke: #356B35;
        stroke-width: 3;
      }

      .rp-diagram-node.meal {
        fill: #F8ECEE;
        stroke: #713C45;
        stroke-width: 3;
      }

      .rp-diagram-node.correction {
        fill: #FFF8E9;
        stroke: #B7791F;
        stroke-width: 2;
      }

      .rp-diagram-node.archive {
        fill: #EDF4F8;
        stroke: #326A91;
        stroke-width: 2;
      }

      .rp-diagram-title {
        fill: #263326;
        font-size: 16px;
        font-weight: 800;
        text-anchor: middle;
      }

      .rp-diagram-subtitle {
        fill: #718071;
        font-size: 11px;
        text-anchor: middle;
      }

      .rp-diagram-number {
        fill: #356B35;
        font-size: 12px;
        font-weight: 800;
        text-anchor: middle;
      }

      .rp-diagram-line {
        fill: none;
        stroke: #356B35;
        stroke-width: 3;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      .rp-diagram-return {
        fill: none;
        stroke: #B7791F;
        stroke-width: 3;
        stroke-dasharray: 7 5;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      .rp-diagram-label {
        fill: #718071;
        font-size: 11px;
        font-weight: 700;
      }

      .rp-diagram-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 15px;
        padding: 10px 5px 2px;
        font-size: 11px;
        color: ${COLORS.muted};
      }

      .rp-legend-item {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }

      .rp-legend-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        display: inline-block;
      }

      .rp-timeline {
        display: grid;
        grid-template-columns:
          repeat(auto-fit, minmax(190px, 1fr));
        gap: 13px;
      }

      .rp-step {
        background: white;
        border: 1px solid ${COLORS.border};
        border-radius: 12px;
        padding: 16px;
        min-width: 0;
      }

      .rp-step-number {
        width: 32px;
        height: 32px;
        display: grid;
        place-items: center;
        border-radius: 50%;
        background: ${COLORS.greenLight};
        color: ${COLORS.green};
        font-size: 12px;
        font-weight: 800;
        margin-bottom: 12px;
      }

      .rp-step h4 {
        font-size: 13px;
        margin: 0 0 7px;
      }

      .rp-step p {
        color: ${COLORS.muted};
        font-size: 11px;
        line-height: 1.7;
        margin: 0;
      }

      .rp-note {
        padding: 15px 17px;
        background: #FFF8E9;
        border: 1px solid #F1E3C3;
        border-left: 4px solid ${COLORS.orange};
        border-radius: 9px;
        font-size: 12px;
        line-height: 1.7;
        margin-top: 18px;
      }

      .rp-note strong {
        display: block;
        margin-bottom: 4px;
        color: #805719;
      }

      .rp-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        border: 1px solid ${COLORS.border};
        background: white;
        color: ${COLORS.green};
        border-radius: 8px;
        padding: 10px 13px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }

      .rp-button:hover {
        background: ${COLORS.greenLight};
      }

      .rp-version {
        text-align: right;
        color: ${COLORS.muted};
        font-size: 10px;
        padding: 15px 0 5px;
        border-top: 1px solid ${COLORS.border};
        margin-top: 25px;
      }

      [hidden].rp-panel {
        display: none !important;
      }

      @media(max-width:900px) {
        .rp-stats {
          grid-template-columns:
            repeat(2, minmax(0, 1fr));
        }
      }

      @media(max-width:600px) {
        .rp-hero {
          padding: 20px;
          border-radius: 14px;
        }

        .rp-hero-symbol {
          width: 60px;
          height: 60px;
          flex-basis: 60px;
          font-size: 29px;
          border-radius: 15px;
        }

        .rp-hero p {
          font-size: 12px;
        }

        .rp-profile {
          align-items: flex-start;
          padding: 14px;
          gap: 11px;
        }

        .rp-avatar {
          width: 48px;
          height: 48px;
          min-width: 48px;
          border-radius: 13px;
          font-size: 16px;
        }

        .rp-profile-status {
          display: none;
        }

        .rp-profile-details {
          grid-template-columns: 1fr 1fr;
        }

        .rp-navigation {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 6px;
          padding: 6px;
        }

        .rp-tab {
          padding: 11px 7px;
          font-size: 10px;
        }

        .rp-stats {
          gap: 9px;
        }

        .rp-stat {
          padding: 13px;
        }

        .rp-stat-value {
          font-size: 22px;
        }

        .rp-grid {
          grid-template-columns: 1fr;
        }

        .rp-timeline {
          grid-template-columns: 1fr;
        }

        .rp-section-heading h3 {
          font-size: 17px;
        }

        .rp-diagram {
          min-width: 650px;
        }
      }

      @media(max-width:360px) {
        .rp-profile-details {
          grid-template-columns: 1fr;
        }

        .rp-hero-symbol {
          display: none;
        }
      }

      @media(prefers-reduced-motion:reduce) {
        .rp-container *,
        .rp-container *::before,
        .rp-container *::after {
          transition: none !important;
          animation: none !important;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // =======================================================
  // 5. PROFIL PROFESSIONNEL
  // =======================================================

  function renderProfile(container) {
    const user = getUser();
    const organization = getOrganization();
    const name = getUserName();

    const profile = element('section', 'rp-profile');

    const avatar = element(
      'div',
      'rp-avatar',
      getInitials(name)
    );

    avatar.setAttribute('aria-hidden', 'true');

    const main = element('div', 'rp-profile-main');

    main.append(
      element('h3', '', name),
      element(
        'p',
        '',
        user.email || 'Adresse e-mail non renseignée'
      ),
      element(
        'p',
        '',
        organization.name || 'Organisation non déterminée'
      )
    );

    profile.append(
      avatar,
      main,
      element(
        'span',
        'rp-profile-status',
        '● Espace personnel'
      )
    );

    container.appendChild(profile);

    const details = element(
      'div',
      'rp-profile-details'
    );

    const items = [
      {
        label: 'Organisation active',
        value: organization.name || 'Non déterminée'
      },
      {
        label: 'Adresse e-mail',
        value: user.email || 'Non renseignée'
      },
      {
        label: 'Fonction affectée',
        value: 'Aucune affectation confirmée'
      },
      {
        label: 'État des affectations',
        value: 'En attente de connexion'
      }
    ];

    items.forEach(item => {
      const box = element('div', 'rp-detail');

      box.append(
        element('small', '', item.label),
        element('strong', '', item.value)
      );

      details.appendChild(box);
    });

    container.appendChild(details);
  }

  // =======================================================
  // 6. NAVIGATION
  // =======================================================

  const TABS = [
    {
      id: 'overview',
      label: 'Vue générale',
      icon: '▦'
    },
    {
      id: 'workspace',
      label: 'Mon espace',
      icon: '📋'
    },
    {
      id: 'responsibilities',
      label: 'Responsabilités',
      icon: '👥'
    },
    {
      id: 'workflow',
      label: 'Circuit de travail',
      icon: '🔄'
    }
  ];

  function renderNavigation(container) {
    const navigation = element(
      'nav',
      'rp-navigation'
    );

    navigation.setAttribute(
      'aria-label',
      'Navigation dans mon espace personnel'
    );

    TABS.forEach(tab => {
      const button = createButton(
        tab.icon + ' ' + tab.label,
        'rp-tab' +
          (activeTab === tab.id ? ' active' : ''),
        () => setActiveTab(tab.id, container)
      );

      button.dataset.tab = tab.id;

      button.setAttribute(
        'aria-pressed',
        activeTab === tab.id ? 'true' : 'false'
      );

      navigation.appendChild(button);
    });

    container.appendChild(navigation);
  }

  function setActiveTab(tabId, root) {
    if (!TABS.some(tab => tab.id === tabId)) {
      return;
    }

    activeTab = tabId;

    const panels = root.querySelectorAll('.rp-panel');

    panels.forEach(panel => {
      panel.hidden = panel.dataset.panel !== tabId;
    });

    const buttons = root.querySelectorAll('.rp-tab');

    buttons.forEach(button => {
      const selected = button.dataset.tab === tabId;

      button.classList.toggle('active', selected);

      button.setAttribute(
        'aria-pressed',
        selected ? 'true' : 'false'
      );
    });
  }

  // =======================================================
  // 7. VUE GENERALE
  // =======================================================

  function renderOverview(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'overview';

    panel.appendChild(
      sectionHeading(
        'Vue générale',
        'Retrouvez rapidement les principales informations de votre espace professionnel.',
        'TABLEAU DE BORD PERSONNEL'
      )
    );

    const stats = element('div', 'rp-stats');

    const statItems = [
      {
        icon: '📋',
        value: '—',
        label: 'Tâches attribuées',
        help: 'En attente de connexion aux affectations'
      },
      {
        icon: '🧭',
        value: '—',
        label: 'Missions',
        help: 'En attente de données réelles'
      },
      {
        icon: '📁',
        value: '—',
        label: 'Projets affectés',
        help: 'En attente de données réelles'
      },
      {
        icon: '🔔',
        value: '—',
        label: 'Notifications',
        help: 'En attente du système de notifications'
      }
    ];

    statItems.forEach(item => {
      const card = element('article', 'rp-stat');
      const top = element('div', 'rp-stat-top');

      top.append(
        element('span', 'rp-stat-icon', item.icon),
        element('strong', 'rp-stat-value', item.value)
      );

      card.append(
        top,
        element('div', 'rp-stat-label', item.label),
        element('div', 'rp-stat-help', item.help)
      );

      stats.appendChild(card);
    });

    panel.appendChild(stats);

    panel.appendChild(
      sectionHeading(
        'Accès rapides',
        'Les principales rubriques de votre espace de travail.',
        'ORGANISATION DU TRAVAIL'
      )
    );

    const quickAccess = element('div', 'rp-grid');

    const shortcuts = [
      {
        icon: '📋',
        title: 'Mes tâches',
        description: 'Consulter les tâches et leurs échéances.',
        tab: 'workspace'
      },
      {
        icon: '🧭',
        title: 'Mes missions',
        description: 'Retrouver les missions et interventions.',
        tab: 'workspace'
      },
      {
        icon: '👥',
        title: 'Mes responsabilités',
        description: 'Découvrir les fonctions disponibles.',
        tab: 'responsibilities'
      },
      {
        icon: '🔄',
        title: 'Circuit de travail',
        description: 'Comprendre les étapes de traitement.',
        tab: 'workflow'
      }
    ];

    shortcuts.forEach(item => {
      const card = element('article', 'rp-card');
      const header = element('div', 'rp-card-header');

      header.append(
        element('span', 'rp-card-icon', item.icon),
        element('h4', 'rp-card-title', item.title)
      );

      card.append(
        header,
        element(
          'p',
          'rp-card-description',
          item.description
        ),
        createButton(
          'Ouvrir →',
          'rp-button',
          () => setActiveTab(
            item.tab,
            container.closest('.rp-container')
          )
        )
      );

      quickAccess.appendChild(card);
    });

    panel.appendChild(quickAccess);

    panel.appendChild(
      element(
        'div',
        'rp-note',
        'Les indicateurs sont volontairement non renseignés. Ils seront alimentés lorsque les affectations, les missions et les notifications seront connectées aux données réelles.'
      )
    );

    container.appendChild(panel);
  }

  // =======================================================
  // 8. ESPACE DE TRAVAIL
  // =======================================================

  function renderWorkspace(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'workspace';
    panel.hidden = true;

    panel.appendChild(
      sectionHeading(
        'Mon espace de travail',
        'Vos missions, vos tâches, vos projets et vos obligations professionnelles seront regroupés ici.',
        'ESPACE PERSONNEL'
      )
    );

    const items = [
      {
        title: 'Mes tâches',
        description: 'Tâches attribuées, priorités, statuts et échéances.',
        icon: '📋'
      },
      {
        title: 'Mes missions',
        description: 'Missions de terrain et interventions à réaliser.',
        icon: '🧭'
      },
      {
        title: 'Mes projets',
        description: 'Projets et activités auxquels vous êtes affecté.',
        icon: '📁'
      },
      {
        title: 'Mes zones d’intervention',
        description: 'Préfectures, communes, quartiers, villages et sites attribués.',
        icon: '📍'
      },
      {
        title: 'Mes responsables',
        description: 'Responsables de projet, superviseurs et personnes de référence.',
        icon: '👥'
      },
      {
        title: 'Mon calendrier',
        description: 'Dates de mission, réunions, échéances et rappels.',
        icon: '📅'
      },
      {
        title: 'Mes transmissions',
        description: 'Rapports envoyés et état de leur réception.',
        icon: '📤'
      },
      {
        title: 'Mes corrections',
        description: 'Demandes de correction, motifs et retransmissions.',
        icon: '🛠️'
      },
      {
        title: 'Mes notifications',
        description: 'Instructions, nouvelles tâches et rappels.',
        icon: '🔔'
      },
      {
        title: 'Mon historique',
        description: 'Missions exécutées, transmissions et décisions.',
        icon: '🗃️'
      }
    ];

    const cards = element('div', 'rp-grid');

    items.forEach(item => {
      const card = element('article', 'rp-card');
      const header = element('div', 'rp-card-header');

      header.append(
        element('span', 'rp-card-icon', item.icon),
        element('h4', 'rp-card-title', item.title)
      );

      card.append(
        header,
        element(
          'p',
          'rp-card-description',
          item.description
        )
      );

      cards.appendChild(card);
    });

    panel.appendChild(cards);

    panel.appendChild(
      emptyState(
        'Aucune affectation confirmée',
        'Vos tâches, projets, zones géographiques, responsables et échéances apparaîtront ici dès que les affectations auront été enregistrées et que vos droits d’accès auront été vérifiés.',
        '📌'
      )
    );

    container.appendChild(panel);
  }

  // =======================================================
  // 9. CATALOGUE DES RESPONSABILITES
  // =======================================================

  function renderResponsibilityCards() {
    const cards = element('div', 'rp-grid');

    const filtered = RESPONSIBILITIES.filter(item => {
      const searchable = [
        item.title,
        item.category,
        item.mission,
        item.code,
        ...item.actions
      ].join(' ').toLowerCase();

      return searchable.includes(
        searchQuery.toLowerCase()
      );
    });

    if (!filtered.length) {
      cards.appendChild(
        emptyState(
          'Aucun résultat',
          'Aucune responsabilité ne correspond à votre recherche.',
          '🔎'
        )
      );

      return cards;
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
        element('span', 'rp-badge', item.category),
        element(
          'p',
          'rp-card-description',
          item.mission
        ),
        element('h5', '', 'Principales missions')
      );

      const list = element('ul', '');

      item.actions.forEach(action => {
        list.appendChild(element('li', '', action));
      });

      card.appendChild(list);
      cards.appendChild(card);
    });

    return cards;
  }

  function renderResponsibilities(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'responsibilities';
    panel.hidden = true;

    panel.appendChild(
      sectionHeading(
        'Catalogue des responsabilités',
        'Découvrez les différentes fonctions professionnelles proposées par le système universel U-MEAL PRO.',
        'RÉFÉRENTIEL DES FONCTIONS'
      )
    );

    const searchRow = element('div', 'rp-search-row');
    const search = element('input', 'rp-search');

    search.type = 'search';

    search.placeholder =
      'Rechercher une fonction, une mission ou une responsabilité...';

    search.value = searchQuery;

    search.setAttribute(
      'aria-label',
      'Rechercher dans le catalogue des responsabilités'
    );

    const count = element(
      'span',
      'rp-search-count',
      RESPONSIBILITIES.length + ' fonctions disponibles'
    );

    const cardsContainer = element(
      'div',
      'rp-catalog-results'
    );

    cardsContainer.appendChild(
      renderResponsibilityCards()
    );

    searchRow.append(search, count);

    panel.append(
      searchRow,
      cardsContainer
    );

    search.addEventListener('input', function () {
      searchQuery = search.value;

      cardsContainer.replaceChildren(
        renderResponsibilityCards()
      );

      const visible = RESPONSIBILITIES.filter(item => {
        const searchable = [
          item.title,
          item.category,
          item.mission,
          item.code,
          ...item.actions
        ].join(' ').toLowerCase();

        return searchable.includes(
          searchQuery.toLowerCase()
        );
      }).length;

      count.textContent =
        visible + ' fonction(s) trouvée(s)';
    });

    container.appendChild(panel);
  }

  // =======================================================
  // 10. CREATION DU SCHEMA SVG
  // =======================================================

  function svgElement(tag, attributes, content) {
    const node = document.createElementNS(
      'http://www.w3.org/2000/svg',
      tag
    );

    Object.entries(attributes || {}).forEach(([key, value]) => {
      node.setAttribute(key, String(value));
    });

    if (content !== undefined) {
      node.textContent = content;
    }

    return node;
  }

  function createWorkflowDiagram() {
    const svg = svgElement(
      'svg',
      {
        viewBox: '0 0 1100 590',
        class: 'rp-diagram',
        role: 'img',
        'aria-labelledby': 'rp-svg-title rp-svg-desc'
      }
    );

    const title = svgElement(
      'title',
      { id: 'rp-svg-title' },
      'Circuit de transmission et de validation des données MEAL'
    );

    const description = svgElement(
      'desc',
      { id: 'rp-svg-desc' },
      'L’enquêteur transmet les données au Responsable MEAL. Un superviseur peut effectuer un contrôle intermédiaire si le circuit de l’organisation le prévoit. Le Responsable MEAL contrôle, demande éventuellement des corrections, puis valide les données conformes.'
    );

    svg.append(title, description);

    const defs = svgElement('defs');

    const marker = svgElement(
      'marker',
      {
        id: 'rp-arrow-green',
        markerWidth: 10,
        markerHeight: 10,
        refX: 8,
        refY: 3,
        orient: 'auto',
        markerUnits: 'strokeWidth'
      }
    );

    marker.appendChild(
      svgElement(
        'path',
        {
          d: 'M0,0 L0,6 L9,3 z',
          fill: COLORS.green
        }
      )
    );

    const returnMarker = svgElement(
      'marker',
      {
        id: 'rp-arrow-orange',
        markerWidth: 10,
        markerHeight: 10,
        refX: 8,
        refY: 3,
        orient: 'auto',
        markerUnits: 'strokeWidth'
      }
    );

    returnMarker.appendChild(
      svgElement(
        'path',
        {
          d: 'M0,0 L0,6 L9,3 z',
          fill: COLORS.orange
        }
      )
    );

    defs.append(marker, returnMarker);
    svg.appendChild(defs);

    function addNode(x, y, width, height, number, heading, subtitle, type) {
      const group = svgElement('g');

      group.appendChild(
        svgElement(
          'rect',
          {
            x,
            y,
            width,
            height,
            rx: 14,
            class: 'rp-diagram-node ' + (type || '')
          }
        )
      );

      group.appendChild(
        svgElement(
          'text',
          {
            x: x + width / 2,
            y: y + 25,
            class: 'rp-diagram-number'
          },
          number
        )
      );

      group.appendChild(
        svgElement(
          'text',
          {
            x: x + width / 2,
            y: y + 51,
            class: 'rp-diagram-title'
          },
          heading
        )
      );

      group.appendChild(
        svgElement(
          'text',
          {
            x: x + width / 2,
            y: y + 72,
            class: 'rp-diagram-subtitle'
          },
          subtitle
        )
      );

      svg.appendChild(group);
    }

    function addLine(path, returning) {
      svg.appendChild(
        svgElement(
          'path',
          {
            d: path,
            class: returning
              ? 'rp-diagram-return'
              : 'rp-diagram-line',
            'marker-end': returning
              ? 'url(#rp-arrow-orange)'
              : 'url(#rp-arrow-green)'
          }
        )
      );
    }

    // Première ligne : collecte et transmission.

    addNode(
      25, 65, 190, 95,
      '01',
      'Enquêteur',
      'Collecte et saisie',
      'primary'
    );

    addNode(
      300, 65, 210, 95,
      '02',
      'Transmission',
      'Envoi des données',
      ''
    );

    addNode(
      595, 65, 210, 95,
      '03',
      'Réception MEAL',
      'Responsable MEAL',
      'meal'
    );

    addLine('M215 112 H300');
    addLine('M510 112 H595');

    // Contrôle facultatif du superviseur.

    addNode(
      595, 235, 210, 95,
      '04',
      'Superviseur',
      'Contrôle intermédiaire',
      ''
    );

    addLine('M700 160 V235');

    svg.appendChild(
      svgElement(
        'text',
        {
          x: 718,
          y: 205,
          class: 'rp-diagram-label'
        },
        'Si prévu'
      )
    );

    // Contrôle MEAL.

    addNode(
      850, 235, 220, 95,
      '05',
      'Contrôle qualité',
      'Vérification MEAL',
      'meal'
    );

    addLine('M805 282 H850');

    // Branche de correction.

    addNode(
      850, 415, 220, 95,
      '06',
      'Correction demandée',
      'Retour à l’enquêteur',
      'correction'
    );

    addLine('M960 330 V415');

    // Validation et archivage.

    addNode(
      555, 415, 210, 95,
      '07',
      'Validation MEAL',
      'Décision autorisée',
      'meal'
    );

    addLine('M850 462 H765');

    addNode(
      260, 415, 210, 95,
      '08',
      'Archivage',
      'Traçabilité des données',
      'archive'
    );

    addLine('M555 462 H470');

    // Retour des corrections vers l'enquêteur.

    addLine(
      'M850 462 H820 V545 H120 V160',
      true
    );

    svg.appendChild(
      svgElement(
        'text',
        {
          x: 355,
          y: 535,
          class: 'rp-diagram-label'
        },
        'Après correction : nouvelle transmission'
      )
    );

    // Liaison directe possible entre MEAL et contrôle.

    addLine('M805 112 H960 V235', false);

    svg.appendChild(
      svgElement(
        'text',
        {
          x: 825,
          y: 100,
          class: 'rp-diagram-label'
        },
        'Circuit direct'
      )
    );

    return svg;
  }

  // =======================================================
  // 11. CIRCUIT DE TRAVAIL
  // =======================================================

  function renderWorkflow(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'workflow';
    panel.hidden = true;

    panel.appendChild(
      sectionHeading(
        'Circuit de transmission et de validation des données',
        'Découvrez le cheminement des données depuis leur collecte jusqu’à leur validation et leur archivage.',
        'PROCESSUS MEAL'
      )
    );

    const intro = element(
      'div',
      'rp-workflow-intro'
    );

    intro.append(
      element(
        'strong',
        '',
        'Qui reçoit les données de l’enquêteur ?'
      ),
      document.createTextNode(
        ' Le Responsable MEAL est le destinataire principal des données transmises pour contrôle et validation. Le superviseur peut intervenir avant lui si l’organisation a prévu cette étape. Le contrôle intermédiaire ne doit pas bloquer une transmission directe vers le Responsable MEAL lorsque ce contrôle n’est pas requis.'
      )
    );

    panel.appendChild(intro);

    // Schéma graphique SVG.

    const diagramShell = element(
      'div',
      'rp-diagram-shell'
    );

    diagramShell.setAttribute(
      'aria-label',
      'Schéma graphique du circuit MEAL. Faire défiler horizontalement sur petit écran.'
    );

    diagramShell.appendChild(
      createWorkflowDiagram()
    );

    const legend = element(
      'div',
      'rp-diagram-legend'
    );

    const legendItems = [
      {
        color: COLORS.green,
        label: 'Transmission normale'
      },
      {
        color: COLORS.orange,
        label: 'Retour pour correction'
      },
      {
        color: COLORS.burgundy,
        label: 'Responsabilité MEAL'
      },
      {
        color: COLORS.blue,
        label: 'Archivage'
      }
    ];

    legendItems.forEach(item => {
      const entry = element(
        'span',
        'rp-legend-item'
      );

      const dot = element(
        'span',
        'rp-legend-dot'
      );

      dot.style.backgroundColor = item.color;

      entry.append(
        dot,
        document.createTextNode(item.label)
      );

      legend.appendChild(entry);
    });

    diagramShell.appendChild(legend);
    panel.appendChild(diagramShell);

    // Détail des étapes.

    panel.appendChild(
      sectionHeading(
        'Description des étapes',
        'Les responsabilités associées à chaque étape du circuit.',
        'PROCÉDURE DE TRAITEMENT'
      )
    );

    const steps = [
      {
        number: '01',
        title: 'Collecte par l’enquêteur',
        text:
          'L’enquêteur réalise la collecte sur le terrain, vérifie les formulaires et s’assure que les informations obligatoires sont renseignées.'
      },
      {
        number: '02',
        title: 'Transmission des données',
        text:
          'L’enquêteur soumet les données collectées. La transmission doit identifier l’expéditeur, la date, le formulaire et le projet concerné.'
      },
      {
        number: '03',
        title: 'Réception par le Responsable MEAL',
        text:
          'Le Responsable MEAL est le destinataire principal. Il doit pouvoir retrouver les soumissions qui lui sont adressées et confirmer leur réception.'
      },
      {
        number: '04',
        title: 'Contrôle intermédiaire facultatif',
        text:
          'Un superviseur ou un contrôleur peut effectuer une première vérification lorsque cette étape est prévue dans l’organisation du travail.'
      },
      {
        number: '05',
        title: 'Contrôle qualité MEAL',
        text:
          'Le Responsable MEAL examine la complétude, la cohérence, la fiabilité et la conformité des données.'
      },
      {
        number: '06',
        title: 'Correction éventuelle',
        text:
          'Si des erreurs sont constatées, le Responsable MEAL formule une demande motivée. L’enquêteur corrige puis transmet à nouveau les données.'
      },
      {
        number: '07',
        title: 'Validation',
        text:
          'Le Responsable MEAL ou une personne officiellement autorisée valide les données conformes. La validation doit être distincte de la simple réception.'
      },
      {
        number: '08',
        title: 'Archivage et exploitation',
        text:
          'Les données validées sont conservées avec leur historique et peuvent alimenter les indicateurs, tableaux de bord, analyses et rapports.'
      }
    ];

    const timeline = element(
      'div',
      'rp-timeline'
    );

    steps.forEach(step => {
      const card = element(
        'article',
        'rp-step'
      );

      card.append(
        element(
          'div',
          'rp-step-number',
          step.number
        ),
        element('h4', '', step.title),
        element('p', '', step.text)
      );

      timeline.appendChild(card);
    });

    panel.appendChild(timeline);

    const note = element('div', 'rp-note');

    note.append(
      element(
        'strong',
        '',
        'Règle fondamentale de traçabilité'
      ),
      document.createTextNode(
        'Une transmission ne signifie pas que le destinataire a reçu les données. Un accusé de réception ne signifie pas que les données sont validées. La réception, le contrôle, la demande éventuelle de correction, la validation et l’archivage sont des opérations distinctes.'
      )
    );

    panel.appendChild(note);

    const warning = element('div', 'rp-note');

    warning.style.background = '#EDF4F8';
    warning.style.borderColor = '#C9DCE8';
    warning.style.borderLeftColor = COLORS.blue;

    warning.append(
      element(
        'strong',
        '',
        'Important : état actuel du module'
      ),
      document.createTextNode(
        'Ce schéma décrit le circuit organisationnel. Il ne crée pas encore les transmissions réelles, les notifications, les accusés de réception ou les validations dans la base de données. Ces fonctions nécessiteront une connexion aux tables, aux droits d’accès et au système de workflow.'
      )
    );

    panel.appendChild(warning);

    container.appendChild(panel);
  }

  // =======================================================
  // 12. PAGE PRINCIPALE
  // =======================================================

  function render(container) {
    injectStyles();

    const root = element(
      'div',
      'rp-container'
    );

    const hero = element(
      'section',
      'rp-hero'
    );

    const heroContent = element(
      'div',
      'rp-hero-content'
    );

    heroContent.append(
      element(
        'span',
        'rp-hero-label',
        'U-MEAL PRO • ESPACE PERSONNEL'
      ),
      element(
        'h2',
        '',
        'Responsabilités et espace personnel'
      ),
      element(
        'p',
        '',
        'Votre tableau de bord professionnel pour retrouver vos fonctions, vos missions, vos affectations, vos tâches et le suivi de votre travail.'
      )
    );

    hero.append(
      heroContent,
      element(
        'div',
        'rp-hero-symbol',
        '👤'
      )
    );

    root.appendChild(hero);

    renderProfile(root);
    renderNavigation(root);
    renderOverview(root);
    renderWorkspace(root);
    renderResponsibilities(root);
    renderWorkflow(root);

    root.appendChild(
      element(
        'div',
        'rp-version',
        'U-MEAL PRO — Espace personnel et gestion des affectations — v' +
        VERSION
      )
    );

    container.replaceChildren(root);

    setActiveTab(activeTab, root);
  }

  // =======================================================
  // 13. ENREGISTREMENT DU MODULE
  // =======================================================

  UM.pages = UM.pages || {};

  UM.pages.responsabilites = {
    title: 'Responsabilités et espace personnel',
    render: render
  };

  UM.responsibilityCatalog =
    RESPONSIBILITIES.map(item => ({
      ...item,
      actions: [...item.actions]
    }));

  console.info(
    'U-MEAL PRO : module Responsabilités v' +
    VERSION +
    ' chargé.'
  );

})();
