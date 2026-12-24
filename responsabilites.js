/* =========================================================
   U-MEAL PRO V1
   MODULE UNIVERSEL DES RESPONSABILITES
   VERSION 1.2.0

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
   - Gestion réelle des affectations via super-api
   - Référentiel des responsabilités chargé depuis Supabase
   - Membres et projets filtrés par organisation active
   - Historique et sécurité contrôlés par super-api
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

  const VERSION = '1.2.0';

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
        border-radius: 20px;
        background: ${COLORS.greenLight};
        color: ${COLORS.green};
      }

      .rp-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        border: 0;
        border-radius: 9px;
        padding: 10px 14px;
        background: ${COLORS.green};
        color: white;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }

      .rp-button:hover {
        background: ${COLORS.greenDark};
      }

      .rp-button.secondary {
        background: ${COLORS.light};
        color: ${COLORS.green};
        border: 1px solid ${COLORS.border};
      }

      .rp-button.danger {
        background: #FCEEEE;
        color: ${COLORS.red};
      }

      .rp-empty-state {
        padding: 30px 20px;
        text-align: center;
        border: 1px dashed ${COLORS.border};
        border-radius: 13px;
        background: white;
      }

      .rp-empty-icon {
        display: block;
        font-size: 30px;
        margin-bottom: 10px;
      }

      .rp-empty-state h4 {
        margin: 0 0 7px;
        font-size: 14px;
      }

      .rp-empty-state p {
        color: ${COLORS.muted};
        font-size: 12px;
        line-height: 1.6;
        margin: 0;
      }

      .rp-search {
        width: 100%;
        max-width: 420px;
        border: 1px solid ${COLORS.border};
        border-radius: 9px;
        padding: 11px 13px;
        font: inherit;
        font-size: 12px;
        background: white;
        color: ${COLORS.text};
      }

      .rp-responsibility-grid {
        display: grid;
        grid-template-columns:
          repeat(auto-fit, minmax(250px, 1fr));
        gap: 14px;
      }

      .rp-responsibility-card {
        background: white;
        border: 1px solid ${COLORS.border};
        border-radius: 13px;
        padding: 17px;
      }

      .rp-responsibility-card h4 {
        margin: 0;
        font-size: 14px;
      }

      .rp-responsibility-card p {
        color: ${COLORS.muted};
        font-size: 12px;
        line-height: 1.65;
      }

      .rp-responsibility-card ul {
        padding-left: 18px;
        margin: 10px 0 0;
      }

      .rp-responsibility-card li {
        color: ${COLORS.text};
        font-size: 11px;
        line-height: 1.7;
      }

      .rp-workflow-intro,
      .rp-note {
        padding: 15px 17px;
        border-radius: 11px;
        border: 1px solid #D8E8D8;
        border-left: 4px solid ${COLORS.green};
        background: ${COLORS.greenLight};
        color: ${COLORS.text};
        font-size: 12px;
        line-height: 1.7;
        margin-bottom: 18px;
      }

      .rp-workflow-intro strong,
      .rp-note strong {
        display: block;
        margin-bottom: 5px;
      }

      .rp-diagram-shell {
        overflow-x: auto;
        padding: 12px;
        background: white;
        border: 1px solid ${COLORS.border};
        border-radius: 13px;
        margin-bottom: 25px;
      }

      .rp-diagram {
        display: block;
        width: 100%;
        min-width: 850px;
        height: auto;
      }

      .rp-diagram-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 13px;
        padding: 12px 5px 3px;
      }

      .rp-legend-item {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        color: ${COLORS.muted};
        font-size: 10px;
      }

      .rp-legend-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
      }

      .rp-timeline {
        display: grid;
        grid-template-columns:
          repeat(auto-fit, minmax(210px, 1fr));
        gap: 12px;
        margin-bottom: 20px;
      }

      .rp-step {
        position: relative;
        padding: 15px;
        border: 1px solid ${COLORS.border};
        border-radius: 11px;
        background: white;
      }

      .rp-step-number {
        display: grid;
        place-items: center;
        width: 31px;
        height: 31px;
        margin-bottom: 10px;
        border-radius: 9px;
        background: ${COLORS.greenLight};
        color: ${COLORS.green};
        font-weight: 800;
        font-size: 11px;
      }

      .rp-step h4 {
        margin: 0 0 7px;
        font-size: 13px;
      }

      .rp-step p {
        margin: 0;
        color: ${COLORS.muted};
        font-size: 11px;
        line-height: 1.7;
      }

      .rp-version {
        text-align: center;
        padding: 20px 10px 5px;
        color: ${COLORS.muted};
        font-size: 10px;
      }

      .rp-assignment-panel {
        margin-top: 24px;
        padding: 20px;
        border: 1px solid ${COLORS.border};
        border-radius: 14px;
        background: #FFFFFF;
      }

      .rp-assignment-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 16px;
      }

      .rp-assignment-form {
        display: grid;
        grid-template-columns:
          repeat(auto-fit, minmax(190px, 1fr));
        gap: 12px;
        padding: 16px;
        margin-bottom: 18px;
        background: ${COLORS.light};
        border: 1px solid ${COLORS.border};
        border-radius: 11px;
      }

      .rp-form-field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
      }

      .rp-form-field label {
        color: ${COLORS.text};
        font-size: 11px;
        font-weight: 700;
      }

      .rp-form-field input,
      .rp-form-field select,
      .rp-form-field textarea {
        width: 100%;
        min-width: 0;
        padding: 10px 11px;
        border: 1px solid ${COLORS.border};
        border-radius: 8px;
        background: white;
        color: ${COLORS.text};
        font: inherit;
        font-size: 12px;
      }

      .rp-form-field textarea {
        min-height: 70px;
        resize: vertical;
      }

      .rp-form-actions {
        display: flex;
        align-items: end;
        gap: 8px;
        flex-wrap: wrap;
      }

      .rp-assignment-message {
        display: none;
        padding: 10px 12px;
        margin-bottom: 14px;
        border-radius: 8px;
        font-size: 12px;
        line-height: 1.5;
      }

      .rp-assignment-message.success {
        display: block;
        color: ${COLORS.greenDark};
        background: ${COLORS.greenLight};
        border: 1px solid #CDE2CD;
      }

      .rp-assignment-message.error {
        display: block;
        color: ${COLORS.red};
        background: #FCEEEE;
        border: 1px solid #F1CCCC;
      }

      .rp-assignment-table-wrap {
        overflow-x: auto;
        border: 1px solid ${COLORS.border};
        border-radius: 10px;
      }

      .rp-assignment-table {
        width: 100%;
        min-width: 850px;
        border-collapse: collapse;
        font-size: 11px;
      }

      .rp-assignment-table th {
        padding: 11px;
        text-align: left;
        color: ${COLORS.muted};
        background: ${COLORS.light};
        font-size: 10px;
        white-space: nowrap;
      }

      .rp-assignment-table td {
        padding: 11px;
        border-top: 1px solid ${COLORS.border};
        vertical-align: middle;
      }

      .rp-assignment-table td strong {
        display: block;
        margin-bottom: 3px;
      }

      .rp-assignment-table td small {
        color: ${COLORS.muted};
        font-size: 10px;
      }

      .rp-assignment-actions {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }

      .rp-assignment-actions button {
        padding: 6px 9px;
        border: 1px solid ${COLORS.border};
        border-radius: 7px;
        background: white;
        color: ${COLORS.text};
        font-size: 10px;
        font-weight: 700;
        cursor: pointer;
      }

      .rp-assignment-actions button:hover {
        border-color: ${COLORS.green};
        color: ${COLORS.green};
      }

      .rp-assignment-actions button.danger {
        color: ${COLORS.red};
      }

      .rp-assignment-status {
        display: inline-block;
        padding: 5px 8px;
        border-radius: 20px;
        background: ${COLORS.greenLight};
        color: ${COLORS.green};
        font-size: 10px;
        font-weight: 700;
      }

      .rp-assignment-status.inactive {
        background: #F1F1F1;
        color: #666666;
      }

      .rp-loading {
        color: ${COLORS.muted};
        font-size: 12px;
        padding: 15px 0;
      }

      @media (max-width: 800px) {
        .rp-stats {
          grid-template-columns:
            repeat(2, minmax(0, 1fr));
        }

        .rp-hero {
          padding: 22px;
        }

        .rp-hero-symbol {
          width: 75px;
          height: 75px;
          flex-basis: 75px;
          font-size: 35px;
        }
      }

      @media (max-width: 520px) {
        .rp-hero {
          align-items: flex-start;
          padding: 18px;
        }

        .rp-hero-symbol {
          width: 48px;
          height: 48px;
          flex-basis: 48px;
          border-radius: 13px;
          font-size: 25px;
        }

        .rp-profile {
          align-items: flex-start;
          flex-wrap: wrap;
        }

        .rp-profile-status {
          margin-left: 78px;
        }

        .rp-stats {
          gap: 8px;
        }

        .rp-stat {
          padding: 12px;
        }

        .rp-tab {
          flex: 1 1 calc(50% - 8px);
          padding: 10px 8px;
        }

        .rp-assignment-panel {
          padding: 13px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // =======================================================
  // 5. PROFIL UTILISATEUR
  // =======================================================

  function renderProfile(container) {
    const user = getUser();
    const organization = getOrganization();

    const name = getUserName();

    const profile = element(
      'section',
      'rp-profile'
    );

    profile.appendChild(
      element(
        'div',
        'rp-avatar',
        getInitials(name) || 'U'
      )
    );

    const main = element(
      'div',
      'rp-profile-main'
    );

    main.append(
      element('h3', '', name),
      element(
        'p',
        '',
        user.email || 'Adresse électronique non disponible'
      )
    );

    profile.append(
      main,
      element(
        'span',
        'rp-profile-status',
        user.active === false ? 'Compte inactif' : 'Compte actif'
      )
    );

    container.appendChild(profile);

    const details = element(
      'div',
      'rp-profile-details'
    );

    const fields = [
      {
        label: 'Organisation active',
        value:
          organization.name ||
          organization.organization_name ||
          organization.id ||
          'Organisation non sélectionnée'
      },
      {
        label: 'Rôle dans la plateforme',
        value:
          user.global_role ||
          user.platform_role ||
          'Utilisateur'
      },
      {
        label: 'Identifiant utilisateur',
        value: user.id || 'Non disponible'
      }
    ];

    fields.forEach(field => {
      const item = element('div', 'rp-detail');

      item.append(
        element('small', '', field.label),
        element('strong', '', field.value)
      );

      details.appendChild(item);
    });

    container.appendChild(details);
  }

  // =======================================================
  // 6. NAVIGATION INTERNE
  // =======================================================

  function renderNavigation(container) {
    const navigation = element(
      'nav',
      'rp-navigation'
    );

    navigation.setAttribute(
      'aria-label',
      'Navigation de l’espace personnel'
    );

    const tabs = [
      {
        id: 'overview',
        label: 'Vue générale',
        icon: '🏠'
      },
      {
        id: 'workspace',
        label: 'Mon espace',
        icon: '📋'
      },
      {
        id: 'responsibilities',
        label: 'Responsabilités',
        icon: '🎯'
      },
      {
        id: 'workflow',
        label: 'Circuit MEAL',
        icon: '🔄'
      }
    ];

    tabs.forEach(tab => {
      const button = createButton(
        tab.icon + ' ' + tab.label,
        'rp-tab',
        () => setActiveTab(tab.id)
      );

      button.dataset.tab = tab.id;
      button.setAttribute(
        'aria-controls',
        'rp-panel-' + tab.id
      );

      navigation.appendChild(button);
    });

    container.appendChild(navigation);
  }

  function setActiveTab(tabId, root) {
    activeTab = tabId;

    const scope = root || document.querySelector(
      '.rp-container'
    );

    if (!scope) {
      return;
    }

    scope.querySelectorAll('.rp-tab').forEach(button => {
      const selected = button.dataset.tab === tabId;

      button.classList.toggle('active', selected);
      button.setAttribute(
        'aria-current',
        selected ? 'page' : 'false'
      );
    });

    scope.querySelectorAll('.rp-panel').forEach(panel => {
      panel.hidden =
        panel.dataset.panel !== tabId;
    });
  }

  // =======================================================
  // 7. TABLEAU DE BORD
  // =======================================================

  function renderOverview(container) {
    const panel = element(
      'section',
      'rp-panel'
    );

    panel.dataset.panel = 'overview';
    panel.id = 'rp-panel-overview';

    panel.appendChild(
      sectionHeading(
        'Vue générale de votre espace personnel',
        'Retrouvez rapidement les informations essentielles liées à votre travail.',
        'TABLEAU DE BORD'
      )
    );

    const stats = element(
      'div',
      'rp-stats'
    );

    const statItems = [
      {
        icon: '🎯',
        value: '—',
        label: 'Responsabilités',
        help: 'Fonctions qui vous sont attribuées'
      },
      {
        icon: '📋',
        value: '—',
        label: 'Affectations',
        help: 'Missions et projets associés'
      },
      {
        icon: '⏳',
        value: '—',
        label: 'Tâches en cours',
        help: 'Travaux à réaliser'
      },
      {
        icon: '✅',
        value: '—',
        label: 'Travaux terminés',
        help: 'Activités clôturées'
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
        'Accès rapide',
        'Accédez aux principales rubriques de votre espace personnel.',
        'RACCOURCIS'
      )
    );

    const grid = element('div', 'rp-grid');

    const shortcuts = [
      {
        icon: '📋',
        title: 'Mon espace de travail',
        description:
          'Consultez les tâches, missions et activités qui vous concernent.',
        tab: 'workspace'
      },
      {
        icon: '🎯',
        title: 'Mes responsabilités',
        description:
          'Découvrez les fonctions et responsabilités disponibles.',
        tab: 'responsibilities'
      },
      {
        icon: '🔄',
        title: 'Circuit de transmission',
        description:
          'Comprenez les étapes de contrôle et de validation des données.',
        tab: 'workflow'
      }
    ];

    shortcuts.forEach(item => {
      const card = element('article', 'rp-card');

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
          'p',
          'rp-card-description',
          item.description
        ),
        createButton(
          'Ouvrir',
          'rp-button secondary',
          () => setActiveTab(item.tab)
        )
      );

      grid.appendChild(card);
    });

    panel.appendChild(grid);

    container.appendChild(panel);
  }

  // =======================================================
  // 8. ESPACE DE TRAVAIL
  // =======================================================

  function renderWorkspace(container) {
    const panel = element(
      'section',
      'rp-panel'
    );

    panel.dataset.panel = 'workspace';
    panel.id = 'rp-panel-workspace';
    panel.hidden = true;

    panel.appendChild(
      sectionHeading(
        'Mon espace de travail',
        'Cet espace regroupe les tâches et les missions associées à votre compte.',
        'ACTIVITÉS PERSONNELLES'
      )
    );

    panel.appendChild(
      emptyState(
        'Aucune tâche affichée',
        'Les tâches apparaîtront ici lorsqu’elles seront créées et attribuées dans le circuit de travail U-MEAL PRO.',
        '📋'
      )
    );

    const note = element('div', 'rp-note');

    note.append(
      element(
        'strong',
        '',
        'À retenir'
      ),
      document.createTextNode(
        'Une responsabilité définit votre rôle dans le circuit de travail. Une tâche correspond à une action concrète qui vous est attribuée. La création d’un compte ou l’attribution d’une responsabilité ne crée pas automatiquement une tâche.'
      )
    );

    panel.appendChild(note);

    container.appendChild(panel);
  }

  // =======================================================
  // 9. CATALOGUE DES RESPONSABILITES
  // =======================================================

  function renderResponsibilities(container) {
    const panel = element(
      'section',
      'rp-panel'
    );

    panel.dataset.panel = 'responsibilities';
    panel.id = 'rp-panel-responsibilities';
    panel.hidden = true;

    panel.appendChild(
      sectionHeading(
        'Catalogue des responsabilités',
        'Consultez les fonctions disponibles dans le système universel de gestion MEAL.',
        'RÉFÉRENTIEL DES FONCTIONS'
      )
    );

    const search = element(
      'input',
      'rp-search'
    );

    search.type = 'search';
    search.placeholder =
      'Rechercher une responsabilité...';
    search.value = searchQuery;
    search.setAttribute(
      'aria-label',
      'Rechercher une responsabilité'
    );

    const grid = element(
      'div',
      'rp-responsibility-grid'
    );

    function drawCards() {
      grid.replaceChildren();

      const filtered = RESPONSIBILITIES.filter(item => {
        const value = (
          item.title + ' ' +
          item.category + ' ' +
          item.mission + ' ' +
          item.code
        ).toLowerCase();

        return value.includes(
          searchQuery.toLowerCase()
        );
      });

      if (!filtered.length) {
        grid.appendChild(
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
          'rp-responsibility-card'
        );

        const header = element(
          'div',
          'rp-card-header'
        );

        const icon = element(
          'span',
          'rp-card-icon',
          item.icon
        );

        icon.style.background = item.color + '18';

        header.append(
          icon,
          element('h4', '', item.title)
        );

        card.append(
          header,
          element('span', 'rp-badge', item.category),
          element('p', '', item.mission)
        );

        const list = element('ul');

        item.actions.forEach(action => {
          list.appendChild(
            element('li', '', action)
          );
        });

        card.appendChild(list);
        grid.appendChild(card);
      });
    }

    search.addEventListener('input', event => {
      searchQuery = event.target.value || '';
      drawCards();
    });

    panel.append(
      search,
      grid
    );

    drawCards();

    // Gestion des affectations réelles.

    renderAssignmentManager(panel);

    container.appendChild(panel);
  }

  // =======================================================
  // 9.1. GESTION DES AFFECTATIONS VIA SUPABASE
  // =======================================================

  function getSupabaseClient() {
    if (typeof UM.getSupabase === 'function') {
      return UM.getSupabase();
    }

    return UM.supabase || null;
  }

  function getActiveOrganizationId() {
    const organization = getOrganization();

    return (
      organization.id ||
      organization.organization_id ||
      UM.activeOrganizationId ||
      null
    );
  }

  function isPlatformSuperAdmin() {
    const user = getUser();

    return (
      user.global_role === 'super_admin' ||
      user.platform_role === 'super_admin' ||
      user.app_metadata?.global_role === 'super_admin' ||
      user.user_metadata?.global_role === 'super_admin'
    );
  }

  function showAssignmentMessage(box, message, type) {
    box.className =
      'rp-assignment-message ' + (type || '');

    box.textContent = message;
  }

  function createFormField(labelText, control) {
    const wrapper = element(
      'div',
      'rp-form-field'
    );

    const label = element(
      'label',
      '',
      labelText
    );

    if (control.id) {
      label.htmlFor = control.id;
    }

    wrapper.append(label, control);

    return wrapper;
  }

  function createSelect(id, placeholder) {
    const select = element('select');

    select.id = id;

    const option = element(
      'option',
      '',
      placeholder
    );

    option.value = '';
    select.appendChild(option);

    return select;
  }

  async function loadAssignmentReferenceData(
    client,
    organizationId,
    roleSelect,
    memberSelect,
    projectSelect
  ) {
    const [
      rolesResult,
      membersResult,
      projectsResult
    ] = await Promise.all([
      client
        .from('data_workflow_responsibility_roles')
        .select('code,name,description,active')
        .eq('active', true)
        .order('name'),

      client
        .from('organization_members')
        .select('user_id,role,active')
        .eq('organization_id', organizationId)
        .eq('active', true),

      client
        .from('projects')
        .select('id,name,code')
        .eq('organization_id', organizationId)
        .order('name')
    ]);

    if (rolesResult.error) {
      throw rolesResult.error;
    }

    if (membersResult.error) {
      throw membersResult.error;
    }

    if (projectsResult.error) {
      throw projectsResult.error;
    }

    const members = membersResult.data || [];
    const userIds = [
      ...new Set(
        members
          .map(item => item.user_id)
          .filter(Boolean)
      )
    ];

    let profiles = [];

    if (userIds.length) {
      const profilesResult = await client
        .from('profiles')
        .select('id,full_name,active')
        .in('id', userIds);

      if (profilesResult.error) {
        throw profilesResult.error;
      }

      profiles = profilesResult.data || [];
    }

    const profileMap = new Map(
      profiles.map(profile => [
        profile.id,
        profile
      ])
    );

    (rolesResult.data || []).forEach(role => {
      const option = element(
        'option',
        '',
        role.name
      );

      option.value = role.code;
      option.title = role.description || '';

      roleSelect.appendChild(option);
    });

    members.forEach(member => {
      const profile = profileMap.get(member.user_id);

      if (profile && profile.active === false) {
        return;
      }

      const name =
        profile?.full_name ||
        'Utilisateur ' + member.user_id.slice(0, 8);

      const option = element(
        'option',
        '',
        name + ' — ' + member.role
      );

      option.value = member.user_id;

      memberSelect.appendChild(option);
    });

    (projectsResult.data || []).forEach(project => {
      const option = element(
        'option',
        '',
        project.name +
        (project.code ? ' (' + project.code + ')' : '')
      );

      option.value = project.id;

      projectSelect.appendChild(option);
    });
  }

  async function loadAssignments(
    client,
    organizationId,
    tableBody,
    messageBox
  ) {
    tableBody.replaceChildren();

    const loadingRow = element('tr');

    const loadingCell = element(
      'td',
      '',
      'Chargement des affectations...'
    );

    loadingCell.colSpan = 7;
    loadingRow.appendChild(loadingCell);
    tableBody.appendChild(loadingRow);

    const result = await client
      .from('data_workflow_assignments')
      .select(
        'id,user_id,responsibility_code,responsibility_name,project_id,description,active,start_date,end_date,created_at'
      )
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (result.error) {
      throw result.error;
    }

    const assignments = result.data || [];

    if (!assignments.length) {
      const row = element('tr');
      const cell = element(
        'td',
        '',
        'Aucune responsabilité attribuée dans cette organisation.'
      );

      cell.colSpan = 7;

      row.appendChild(cell);
      tableBody.replaceChildren(row);

      return;
    }

    const userIds = [
      ...new Set(
        assignments
          .map(item => item.user_id)
          .filter(Boolean)
      )
    ];

    const projectIds = [
      ...new Set(
        assignments
          .map(item => item.project_id)
          .filter(Boolean)
      )
    ];

    let profiles = [];
    let projects = [];

    if (userIds.length) {
      const profileResult = await client
        .from('profiles')
        .select('id,full_name')
        .in('id', userIds);

      if (profileResult.error) {
        throw profileResult.error;
      }

      profiles = profileResult.data || [];
    }

    if (projectIds.length) {
      const projectResult = await client
        .from('projects')
        .select('id,name,code')
        .eq('organization_id', organizationId)
        .in('id', projectIds);

      if (projectResult.error) {
        throw projectResult.error;
      }

      projects = projectResult.data || [];
    }

    const profileMap = new Map(
      profiles.map(profile => [
        profile.id,
        profile.full_name || 'Utilisateur'
      ])
    );

    const projectMap = new Map(
      projects.map(project => [
        project.id,
        project.name +
        (project.code ? ' (' + project.code + ')' : '')
      ])
    );

    tableBody.replaceChildren();

    assignments.forEach(assignment => {
      const row = element('tr');

      const userCell = element('td');

      userCell.appendChild(
        element(
          'strong',
          '',
          profileMap.get(assignment.user_id) ||
          'Utilisateur inconnu'
        )
      );

      userCell.appendChild(
        element(
          'small',
          '',
          assignment.user_id
        )
      );

      const roleCell = element(
        'td',
        '',
        assignment.responsibility_name ||
        assignment.responsibility_code
      );

      const projectCell = element(
        'td',
        '',
        assignment.project_id
          ? projectMap.get(assignment.project_id) ||
            'Projet non retrouvé'
          : 'Tous les projets'
      );

      const periodCell = element('td');

      periodCell.textContent =
        (assignment.start_date || 'Sans date') +
        ' → ' +
        (assignment.end_date || 'Indéterminée');

      const statusCell = element('td');

      const status = element(
        'span',
        'rp-assignment-status' +
          (assignment.active ? '' : ' inactive'),
        assignment.active ? 'Active' : 'Inactive'
      );

      statusCell.appendChild(status);

      const descriptionCell = element(
        'td',
        '',
        assignment.description || '—'
      );

      const actionsCell = element(
        'td',
        'rp-assignment-actions'
      );

      if (isPlatformSuperAdmin()) {
        const editButton = createButton(
          'Modifier',
          '',
          async () => {
            const nextDescription = window.prompt(
              'Nouvelle description de cette affectation :',
              assignment.description || ''
            );

            if (nextDescription === null) {
              return;
            }

            await updateAssignment(
              client,
              organizationId,
              assignment.id,
              nextDescription,
              messageBox,
              tableBody
            );
          }
        );

        const activeButton = createButton(
          assignment.active ? 'Désactiver' : 'Réactiver',
          assignment.active ? 'danger' : '',
          async () => {
            const confirmed = window.confirm(
              assignment.active
                ? 'Désactiver cette affectation ?'
                : 'Réactiver cette affectation ?'
            );

            if (!confirmed) {
              return;
            }

            await setAssignmentActive(
              client,
              organizationId,
              assignment.id,
              !assignment.active,
              messageBox,
              tableBody
            );
          }
        );

        actionsCell.append(
          editButton,
          activeButton
        );
      } else {
        actionsCell.textContent = 'Consultation';
      }

      row.append(
        userCell,
        roleCell,
        projectCell,
        periodCell,
        statusCell,
        descriptionCell,
        actionsCell
      );

      tableBody.appendChild(row);
    });
  }

  async function invokeAssignmentAction(
    client,
    payload
  ) {
    const result = await client.functions.invoke(
      'super-api',
      {
        body: {
          action: 'manage_workflow_responsibility',
          ...payload
        }
      }
    );

    if (result.error) {
      throw result.error;
    }

    if (
      result.data &&
      result.data.success === false
    ) {
      throw new Error(
        result.data.message ||
        'La demande a été refusée par le serveur.'
      );
    }

    return result.data;
  }

  async function createAssignment(
    client,
    organizationId,
    form,
    messageBox,
    tableBody
  ) {
    const userId = form.querySelector(
      '#rp-assignment-user'
    ).value;

    const responsibilityCode = form.querySelector(
      '#rp-assignment-role'
    ).value;

    const projectId = form.querySelector(
      '#rp-assignment-project'
    ).value || null;

    const startDate = form.querySelector(
      '#rp-assignment-start'
    ).value || null;

    const endDate = form.querySelector(
      '#rp-assignment-end'
    ).value || null;

    const description = form.querySelector(
      '#rp-assignment-description'
    ).value.trim();

    if (!userId || !responsibilityCode) {
      showAssignmentMessage(
        messageBox,
        'Sélectionnez un membre et une responsabilité avant de continuer.',
        'error'
      );

      return;
    }

    if (
      startDate &&
      endDate &&
      endDate < startDate
    ) {
      showAssignmentMessage(
        messageBox,
        'La date de fin ne peut pas être antérieure à la date de début.',
        'error'
      );

      return;
    }

    const submitButton = form.querySelector(
      'button[type="submit"]'
    );

    submitButton.disabled = true;
    submitButton.textContent = 'Enregistrement...';

    try {
      const result = await invokeAssignmentAction(
        client,
        {
          operation: 'assign',
          organization_id: organizationId,
          user_id: userId,
          responsibility_code: responsibilityCode,
          project_id: projectId,
          start_date: startDate,
          end_date: endDate,
          description
        }
      );

      showAssignmentMessage(
        messageBox,
        result?.message ||
          'Responsabilité attribuée avec succès.',
        'success'
      );

      form.reset();

      await loadAssignments(
        client,
        organizationId,
        tableBody,
        messageBox
      );
    } catch (error) {
      console.error(
        'U-MEAL PRO : erreur création affectation',
        error
      );

      showAssignmentMessage(
        messageBox,
        error.message ||
          'Impossible de créer cette affectation.',
        'error'
      );
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Attribuer la responsabilité';
    }
  }

  async function updateAssignment(
    client,
    organizationId,
    assignmentId,
    description,
    messageBox,
    tableBody
  ) {
    try {
      const result = await invokeAssignmentAction(
        client,
        {
          operation: 'update',
          organization_id: organizationId,
          assignment_id: assignmentId,
          description
        }
      );

      showAssignmentMessage(
        messageBox,
        result?.message ||
          'Affectation mise à jour avec succès.',
        'success'
      );

      await loadAssignments(
        client,
        organizationId,
        tableBody,
        messageBox
      );
    } catch (error) {
      console.error(
        'U-MEAL PRO : erreur mise à jour affectation',
        error
      );

      showAssignmentMessage(
        messageBox,
        error.message ||
          'Impossible de modifier cette affectation.',
        'error'
      );
    }
  }

  async function setAssignmentActive(
    client,
    organizationId,
    assignmentId,
    active,
    messageBox,
    tableBody
  ) {
    try {
      const result = await invokeAssignmentAction(
        client,
        {
          operation: 'set_active',
          organization_id: organizationId,
          assignment_id: assignmentId,
          active
        }
      );

      showAssignmentMessage(
        messageBox,
        result?.message ||
          (
            active
              ? 'Affectation réactivée.'
              : 'Affectation désactivée.'
          ),
        'success'
      );

      await loadAssignments(
        client,
        organizationId,
        tableBody,
        messageBox
      );
    } catch (error) {
      console.error(
        'U-MEAL PRO : erreur changement statut affectation',
        error
      );

      showAssignmentMessage(
        messageBox,
        error.message ||
          'Impossible de modifier le statut de cette affectation.',
        'error'
      );
    }
  }

  function renderAssignmentManager(panel) {
    const section = element(
      'section',
      'rp-assignment-panel'
    );

    section.appendChild(
      sectionHeading(
        'Gestion des affectations',
        'Attribuez une responsabilité à un membre de l’organisation active et, si nécessaire, associez-la à un projet.',
        'ADMINISTRATION DES RESPONSABILITÉS'
      )
    );

    const messageBox = element(
      'div',
      'rp-assignment-message'
    );

    messageBox.setAttribute(
      'role',
      'status'
    );

    section.appendChild(messageBox);

    const organizationId = getActiveOrganizationId();
    const client = getSupabaseClient();

    if (!organizationId) {
      section.appendChild(
        emptyState(
          'Aucune organisation active',
          'Sélectionnez une organisation avant de gérer les affectations.',
          '🏢'
        )
      );

      panel.appendChild(section);
      return;
    }

    if (!client) {
      section.appendChild(
        emptyState(
          'Connexion Supabase indisponible',
          'Le client Supabase du système U-MEAL PRO n’est pas accessible.',
          '⚠️'
        )
      );

      panel.appendChild(section);
      return;
    }

    const toolbar = element(
      'div',
      'rp-assignment-toolbar'
    );

    toolbar.appendChild(
      element(
        'strong',
        '',
        'Organisation : ' + organizationId
      )
    );

    const refreshButton = createButton(
      'Actualiser',
      'rp-button secondary',
      async () => {
        try {
          await loadAssignments(
            client,
            organizationId,
            tableBody,
            messageBox
          );

          showAssignmentMessage(
            messageBox,
            'Liste des affectations actualisée.',
            'success'
          );
        } catch (error) {
          showAssignmentMessage(
            messageBox,
            error.message ||
              'Erreur lors de l’actualisation.',
            'error'
          );
        }
      }
    );

    toolbar.appendChild(refreshButton);
    section.appendChild(toolbar);

    if (isPlatformSuperAdmin()) {
      const form = element(
        'form',
        'rp-assignment-form'
      );

      form.addEventListener('submit', event => {
        event.preventDefault();

        createAssignment(
          client,
          organizationId,
          form,
          messageBox,
          tableBody
        );
      });

      const memberSelect = createSelect(
        'rp-assignment-user',
        'Sélectionner un membre'
      );

      const roleSelect = createSelect(
        'rp-assignment-role',
        'Sélectionner une responsabilité'
      );

      const projectSelect = createSelect(
        'rp-assignment-project',
        'Tous les projets'
      );

      const startInput = element('input');
      startInput.type = 'date';
      startInput.id = 'rp-assignment-start';

      const endInput = element('input');
      endInput.type = 'date';
      endInput.id = 'rp-assignment-end';

      const descriptionInput = element('textarea');
      descriptionInput.id = 'rp-assignment-description';
      descriptionInput.placeholder =
        'Précisions sur la mission ou les responsabilités attribuées...';

      const submitButton = element(
        'button',
        'rp-button',
        'Attribuer la responsabilité'
      );

      submitButton.type = 'submit';

      form.append(
        createFormField(
          'Membre de l’organisation *',
          memberSelect
        ),
        createFormField(
          'Responsabilité *',
          roleSelect
        ),
        createFormField(
          'Projet concerné',
          projectSelect
        ),
        createFormField(
          'Date de début',
          startInput
        ),
        createFormField(
          'Date de fin',
          endInput
        ),
        createFormField(
          'Description / mission',
          descriptionInput
        )
      );

      const actions = element(
        'div',
        'rp-form-actions'
      );

      actions.appendChild(submitButton);
      form.appendChild(actions);

      section.appendChild(form);

      loadAssignmentReferenceData(
        client,
        organizationId,
        roleSelect,
        memberSelect,
        projectSelect
      ).catch(error => {
        console.error(
          'U-MEAL PRO : erreur chargement des références',
          error
        );

        showAssignmentMessage(
          messageBox,
          error.message ||
            'Impossible de charger les membres, projets ou responsabilités.',
          'error'
        );
      });
    } else {
      section.appendChild(
        element(
          'div',
          'rp-note',
          'Vous pouvez consulter les affectations de cette organisation. Seul un super administrateur de la plateforme peut créer ou modifier les affectations depuis cette interface.'
        )
      );
    }

    const tableWrap = element(
      'div',
      'rp-assignment-table-wrap'
    );

    const table = element(
      'table',
      'rp-assignment-table'
    );

    const thead = element('thead');
    const headerRow = element('tr');

    [
      'Membre',
      'Responsabilité',
      'Projet',
      'Période',
      'Statut',
      'Description',
      'Actions'
    ].forEach(label => {
      headerRow.appendChild(
        element('th', '', label)
      );
    });

    thead.appendChild(headerRow);

    const tableBody = element('tbody');

    table.append(
      thead,
      tableBody
    );

    tableWrap.appendChild(table);
    section.appendChild(tableWrap);

    panel.appendChild(section);

    loadAssignments(
      client,
      organizationId,
      tableBody,
      messageBox
    ).catch(error => {
      console.error(
        'U-MEAL PRO : erreur chargement affectations',
        error
      );

      tableBody.replaceChildren();

      const row = element('tr');
      const cell = element(
        'td',
        '',
        error.message ||
          'Impossible de charger les affectations.'
      );

      cell.colSpan = 7;
      row.appendChild(cell);
      tableBody.appendChild(row);

      showAssignmentMessage(
        messageBox,
        error.message ||
          'Erreur de chargement des affectations.',
        'error'
      );
    });
  }

  // =======================================================
  // 10. SCHEMA SVG DU CIRCUIT DE TRAVAIL
  // =======================================================

  function svgElement(tag, attributes, textContent) {
    const node = document.createElementNS(
      'http://www.w3.org/2000/svg',
      tag
    );

    Object.entries(attributes || {}).forEach(
      ([key, value]) => {
        node.setAttribute(key, value);
      }
    );

    if (textContent !== undefined) {
      node.textContent = textContent;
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
        'aria-label':
          'Circuit de transmission des données du collecteur au Responsable MEAL, au contrôle qualité, à la validation et à l’archivage.'
      }
    );

    const defs = svgElement('defs');

    const marker = svgElement(
      'marker',
      {
        id: 'rp-arrow',
        markerWidth: '10',
        markerHeight: '10',
        refX: '8',
        refY: '3',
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

    defs.appendChild(marker);

    const correctionMarker = svgElement(
      'marker',
      {
        id: 'rp-arrow-correction',
        markerWidth: '10',
        markerHeight: '10',
        refX: '8',
        refY: '3',
        orient: 'auto',
        markerUnits: 'strokeWidth'
      }
    );

    correctionMarker.appendChild(
      svgElement(
        'path',
        {
          d: 'M0,0 L0,6 L9,3 z',
          fill: COLORS.orange
        }
      )
    );

    defs.appendChild(correctionMarker);
    svg.appendChild(defs);

    function addNode(
      x,
      y,
      width,
      height,
      number,
      title,
      subtitle,
      type
    ) {
      const colors = {
        normal: COLORS.green,
        meal: COLORS.burgundy,
        correction: COLORS.orange,
        archive: COLORS.blue
      };

      const color = colors[type] || COLORS.green;

      const group = svgElement('g');

      group.appendChild(
        svgElement(
          'rect',
          {
            x,
            y,
            width,
            height,
            rx: '13',
            fill: '#FFFFFF',
            stroke: color,
            'stroke-width': '2'
          }
        )
      );

      group.appendChild(
        svgElement(
          'rect',
          {
            x: x + 12,
            y: y + 12,
            width: 30,
            height: 30,
            rx: '8',
            fill: color
          }
        )
      );

      group.appendChild(
        svgElement(
          'text',
          {
            x: x + 27,
            y: y + 32,
            'text-anchor': 'middle',
            fill: '#FFFFFF',
            'font-size': '11',
            'font-weight': '800'
          },
          number
        )
      );

      group.appendChild(
        svgElement(
          'text',
          {
            x: x + 53,
            y: y + 27,
            fill: COLORS.text,
            'font-size': '13',
            'font-weight': '800'
          },
          title
        )
      );

      group.appendChild(
        svgElement(
          'text',
          {
            x: x + 53,
            y: y + 49,
            fill: COLORS.muted,
            'font-size': '10'
          },
          subtitle
        )
      );

      svg.appendChild(group);
    }

    function addLine(path, correction) {
      svg.appendChild(
        svgElement(
          'path',
          {
            d: path,
            fill: 'none',
            stroke: correction
              ? COLORS.orange
              : COLORS.green,
            'stroke-width': correction ? '2.5' : '2',
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            'marker-end': correction
              ? 'url(#rp-arrow-correction)'
              : 'url(#rp-arrow)'
          }
        )
      );
    }

    // Collecte.

    addNode(
      20, 65, 195, 95,
      '01',
      'Enquêteur',
      'Collecte des données',
      'normal'
    );

    addNode(
      300, 65, 210, 95,
      '02',
      'Transmission',
      'Soumission des données',
      'normal'
    );

    addNode(
      595, 65, 210, 95,
      '03',
      'Responsable MEAL',
      'Réception et contrôle',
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
