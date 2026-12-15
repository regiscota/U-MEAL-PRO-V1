/* =====================================================
   U-MEAL PRO
   REFERENTIEL CENTRAL DU LOGICIEL
   Version 2.0
   ===================================================== */

(function () {
  'use strict';

  window.UM_SEED = {

    // IDENTITE DU LOGICIEL
    APP: {
      name: 'U-MEAL PRO',
      fullName: 'Universal Monitoring, Evaluation, Accountability and Learning',
      version: '2.0.0',
      language: 'fr',
      developer: 'U-MEAL PRO Development Team',
      description: 'Plateforme universelle de gestion des organisations et des projets.'
    },

    // ROLES DES UTILISATEURS
    ROLES: [
      {
        id: 'super_admin',
        name: 'Super Administrateur',
        description: 'Administration générale de la plateforme.',
        level: 100
      },
      {
        id: 'org_admin',
        name: 'Administrateur organisation',
        description: 'Gestion complète de son organisation.',
        level: 90
      },
      {
        id: 'project_manager',
        name: 'Chef de projet',
        description: 'Gestion et supervision des projets.',
        level: 80
      },
      {
        id: 'meal_manager',
        name: 'Responsable MEAL',
        description: 'Suivi, évaluation, redevabilité et apprentissage.',
        level: 75
      },
      {
        id: 'finance_manager',
        name: 'Responsable financier',
        description: 'Gestion et suivi financier.',
        level: 70
      },
      {
        id: 'field_officer',
        name: 'Agent de terrain',
        description: 'Collecte et suivi des activités.',
        level: 60
      },
      {
        id: 'data_officer',
        name: 'Gestionnaire de données',
        description: 'Gestion, contrôle et analyse des données.',
        level: 55
      },
      {
        id: 'viewer',
        name: 'Observateur',
        description: 'Consultation des informations autorisées.',
        level: 10
      }
    ],

    // SECTEURS D'INTERVENTION
    SECTORS: [
      { id: 'humanitarian', name: 'Action humanitaire' },
      { id: 'agriculture', name: 'Agriculture' },
      { id: 'fisheries', name: 'Pêche et aquaculture' },
      { id: 'livelihoods', name: 'Moyens d’existence' },
      { id: 'food_security', name: 'Sécurité alimentaire' },
      { id: 'nutrition', name: 'Nutrition' },
      { id: 'health', name: 'Santé' },
      { id: 'wash', name: 'Eau, hygiène et assainissement' },
      { id: 'education', name: 'Éducation' },
      { id: 'protection', name: 'Protection' },
      { id: 'gender', name: 'Genre et inclusion' },
      { id: 'environment', name: 'Environnement' },
      { id: 'governance', name: 'Gouvernance' },
      { id: 'peacebuilding', name: 'Cohésion sociale et paix' },
      { id: 'economic', name: 'Développement économique' },
      { id: 'infrastructure', name: 'Infrastructures' },
      { id: 'other', name: 'Autre secteur' }
    ],

    // MODULES DU LOGICIEL
    MODULES: [
      { id: 'm1', name: 'Organisations', category: 'Administration' },
      { id: 'm2', name: 'Utilisateurs et permissions', category: 'Administration' },
      { id: 'm3', name: 'Projets et programmes', category: 'Gestion' },
      { id: 'm4', name: 'Bénéficiaires et ménages', category: 'Gestion' },
      { id: 'm5', name: 'Groupements et partenaires', category: 'Gestion' },
      { id: 'm6', name: 'Cadre logique', category: 'Planification' },
      { id: 'm7', name: 'Théorie du changement', category: 'Planification' },
      { id: 'm8', name: 'Planification opérationnelle', category: 'Planification' },
      { id: 'm9', name: 'Activités et réalisations', category: 'Opérations' },
      { id: 'm10', name: 'Indicateurs', category: 'MEAL' },
      { id: 'm11', name: 'Collecte des données', category: 'MEAL' },
      { id: 'm12', name: 'Import Kobo et ODK', category: 'MEAL' },
      { id: 'm13', name: 'Analyse des données', category: 'MEAL' },
      { id: 'm14', name: 'Suivi-évaluation', category: 'MEAL' },
      { id: 'm15', name: 'Évaluations', category: 'MEAL' },
      { id: 'm16', name: 'Redevabilité et plaintes', category: 'MEAL' },
      { id: 'm17', name: 'Apprentissage', category: 'MEAL' },
      { id: 'm18', name: 'Distributions', category: 'Opérations' },
      { id: 'm19', name: 'Formations', category: 'Opérations' },
      { id: 'm20', name: 'Missions de terrain', category: 'Opérations' },
      { id: 'm21', name: 'Budget et finances', category: 'Finances' },
      { id: 'm22', name: 'Achats et logistique', category: 'Finances' },
      { id: 'm23', name: 'Risques et mesures', category: 'Gestion' },
      { id: 'm24', name: 'Rapports', category: 'Rapports' },
      { id: 'm25', name: 'Tableaux de bord', category: 'Rapports' },
      { id: 'm26', name: 'Sauvegardes', category: 'Administration' },
      { id: 'm27', name: 'Paramètres', category: 'Administration' }
    ],

    // TYPES DE CHAMPS PERSONNALISABLES
    FIELD_TYPES: [
      { id: 'text', name: 'Texte court' },
      { id: 'textarea', name: 'Texte long' },
      { id: 'number', name: 'Nombre' },
      { id: 'decimal', name: 'Nombre décimal' },
      { id: 'date', name: 'Date' },
      { id: 'email', name: 'Adresse e-mail' },
      { id: 'phone', name: 'Téléphone' },
      { id: 'select', name: 'Liste déroulante' },
      { id: 'multiselect', name: 'Choix multiples' },
      { id: 'radio', name: 'Choix unique' },
      { id: 'checkbox', name: 'Case à cocher' },
      { id: 'yesno', name: 'Oui / Non' },
      { id: 'file', name: 'Fichier' }
    ],

    // ETATS GENERAUX
    STATUSES: [
      { id: 'draft', name: 'Brouillon' },
      { id: 'planned', name: 'Planifié' },
      { id: 'ongoing', name: 'En cours' },
      { id: 'completed', name: 'Terminé' },
      { id: 'suspended', name: 'Suspendu' },
      { id: 'cancelled', name: 'Annulé' },
      { id: 'archived', name: 'Archivé' }
    ],

    // TYPES D'INDICATEURS
    INDICATOR_TYPES: [
      { id: 'input', name: 'Intrant' },
      { id: 'activity', name: 'Activité' },
      { id: 'output', name: 'Produit' },
      { id: 'outcome', name: 'Effet' },
      { id: 'impact', name: 'Impact' }
    ],

    // CRITERES D'EVALUATION
    EVALUATION_CRITERIA: [
      'Pertinence',
      'Cohérence',
      'Efficacité',
      'Efficience',
      'Impact',
      'Durabilité',
      'Couverture',
      'Redevabilité'
    ],

    // NIVEAUX DE RISQUE
    RISK_LEVELS: [
      { id: 'low', name: 'Faible' },
      { id: 'medium', name: 'Modéré' },
      { id: 'high', name: 'Élevé' },
      { id: 'critical', name: 'Critique' }
    ],

    // PHASES DE DEVELOPPEMENT
    PHASES: [
      [1, 'Fondation', 'Architecture et structure générale', 'en cours'],
      [2, 'Administration', 'Organisations, utilisateurs et permissions', 'prévue'],
      [3, 'Projets', 'Création et gestion des projets', 'prévue'],
      [4, 'Bénéficiaires', 'Gestion des personnes, ménages et groupes', 'prévue'],
      [5, 'Collecte', 'Formulaires, importations et données', 'prévue'],
      [6, 'Opérations', 'Activités, missions, distributions et formations', 'prévue'],
      [7, 'MEAL', 'Indicateurs, suivi, évaluations et redevabilité', 'prévue'],
      [8, 'Finances', 'Budgets et suivi financier', 'prévue'],
      [9, 'Rapports', 'Tableaux de bord et rapports', 'prévue'],
      [10, 'Sécurité', 'Tests, contrôle et validation', 'prévue'],
      [11, 'Déploiement', 'Installation et optimisation mobile', 'prévue']
    ],

    // DROITS GENERAUX
    PERMISSIONS: [
      { id: 'view', name: 'Consulter' },
      { id: 'create', name: 'Créer' },
      { id: 'edit', name: 'Modifier' },
      { id: 'delete', name: 'Supprimer' },
      { id: 'export', name: 'Exporter' },
      { id: 'approve', name: 'Approuver' },
      { id: 'manage', name: 'Administrer' }
    ]

  };

})();
