/* =====================================================
   U-MEAL PRO
   REFERENTIEL CENTRAL DU LOGICIEL
   Version 2.2
   ===================================================== */

(function () {
  'use strict';

  window.UM_SEED = {

    // IDENTITE DU LOGICIEL
    APP: {
      name: 'U-MEAL PRO',
      fullName: 'Universal Monitoring, Evaluation, Accountability and Learning',
      version: '2.2.0',
      language: 'fr',
      developer: 'U-MEAL PRO Development Team',
      description: 'Plateforme universelle de gestion des organisations, programmes, projets, suivi-évaluation, redevabilité et apprentissage.',
      colors: {
        vegetalGreen: '#356B35',
        earthBrown: '#79502F',
        burgundy: '#713C45',
        white: '#FFFFFF'
      }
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
        id: 'collector',
        name: 'Agent enquêteur / Collecteur',
        description: 'Collecte des données sur le terrain.',
        level: 60
      },
      {
        id: 'field_officer',
        name: 'Agent de terrain',
        description: 'Suivi et accompagnement des activités.',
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
    // Les identifiants m1 à m34 sont conservés.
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
      { id: 'm27', name: 'Paramètres', category: 'Administration' },
      { id: 'm28', name: 'Documents et médiathèque', category: 'Ressources' },
      { id: 'm29', name: 'Cartographie et géolocalisation', category: 'Analyse' },
      { id: 'm30', name: 'Archivage et preuves', category: 'Ressources' },
      { id: 'm31', name: 'Partenaires et bailleurs', category: 'Gestion' },
      { id: 'm32', name: 'Import Excel et CSV', category: 'MEAL' },
      { id: 'm33', name: 'Synchronisation et mode hors ligne', category: 'Administration' },
      { id: 'm34', name: 'Audit et traçabilité', category: 'Administration' },
      { id: 'm35', name: 'Publications et communication', category: 'Ressources' }
    ],

    // TYPES DE CHAMPS PERSONNALISABLES
    FIELD_TYPES: [
      { id: 'text', name: 'Texte court' },
      { id: 'textarea', name: 'Texte long' },
      { id: 'number', name: 'Nombre entier' },
      { id: 'decimal', name: 'Nombre décimal' },
      { id: 'date', name: 'Date' },
      { id: 'datetime', name: 'Date et heure' },
      { id: 'time', name: 'Heure' },
      { id: 'email', name: 'Adresse e-mail' },
      { id: 'phone', name: 'Téléphone' },
      { id: 'select', name: 'Liste déroulante' },
      { id: 'multiselect', name: 'Choix multiples' },
      { id: 'radio', name: 'Choix unique' },
      { id: 'checkbox', name: 'Case à cocher' },
      { id: 'yesno', name: 'Oui / Non' },
      { id: 'file', name: 'Fichier' },
      { id: 'image', name: 'Image / Photo' },
      { id: 'geopoint', name: 'Coordonnées GPS' },
      { id: 'geotrace', name: 'Tracé GPS' },
      { id: 'geoshape', name: 'Zone géographique' },
      { id: 'barcode', name: 'Code-barres / QR code' }
    ],

    // ETATS GENERAUX
    STATUSES: [
      { id: 'draft', name: 'Brouillon' },
      { id: 'planned', name: 'Planifié' },
      { id: 'ongoing', name: 'En cours' },
      { id: 'completed', name: 'Terminé' },
      { id: 'suspended', name: 'Suspendu' },
      { id: 'cancelled', name: 'Annulé' },
      { id: 'archived', name: 'Archivé' },
      { id: 'pending', name: 'En attente' },
      { id: 'approved', name: 'Validé' },
      { id: 'rejected', name: 'Rejeté' }
    ],

    // STATUTS DE VALIDATION DES DONNEES
    VALIDATION_STATUSES: [
      { id: 'draft', name: 'Brouillon' },
      { id: 'pending', name: 'En attente de validation' },
      { id: 'under_review', name: 'En cours de vérification' },
      { id: 'approved', name: 'Validé' },
      { id: 'rejected', name: 'Rejeté' },
      { id: 'corrected', name: 'Corrigé' }
    ],

    // TYPES DE BENEFICIAIRES
    BENEFICIARY_TYPES: [
      { id: 'individual', name: 'Individu' },
      { id: 'household', name: 'Ménage' },
      { id: 'group', name: 'Groupement' },
      { id: 'community', name: 'Communauté' },
      { id: 'organization', name: 'Organisation' }
    ],

    // SEXES
    SEXES: [
      { id: 'female', name: 'Féminin' },
      { id: 'male', name: 'Masculin' },
      { id: 'other', name: 'Autre' },
      { id: 'unknown', name: 'Non renseigné' }
    ],

    // TYPES D'ACTIVITES
    ACTIVITY_TYPES: [
      { id: 'training', name: 'Formation' },
      { id: 'sensitization', name: 'Sensibilisation' },
      { id: 'distribution', name: 'Distribution' },
      { id: 'monitoring', name: 'Suivi terrain' },
      { id: 'meeting', name: 'Réunion' },
      { id: 'evaluation', name: 'Évaluation' },
      { id: 'survey', name: 'Enquête' },
      { id: 'support', name: 'Accompagnement' },
      { id: 'other', name: 'Autre activité' }
    ],

    // TYPES D'INDICATEURS
    INDICATOR_TYPES: [
      { id: 'input', name: 'Intrant' },
      { id: 'activity', name: 'Activité' },
      { id: 'output', name: 'Produit' },
      { id: 'outcome', name: 'Effet' },
      { id: 'impact', name: 'Impact' }
    ],

    // UNITES DE MESURE
    UNITS: [
      { id: 'number', name: 'Nombre' },
      { id: 'person', name: 'Personne' },
      { id: 'household', name: 'Ménage' },
      { id: 'group', name: 'Groupement' },
      { id: 'percentage', name: 'Pourcentage (%)' },
      { id: 'rate', name: 'Taux' },
      { id: 'currency', name: 'Montant financier' },
      { id: 'kg', name: 'Kilogramme (kg)' },
      { id: 'ton', name: 'Tonne' },
      { id: 'liter', name: 'Litre' },
      { id: 'day', name: 'Jour' },
      { id: 'month', name: 'Mois' },
      { id: 'year', name: 'Année' },
      { id: 'other', name: 'Autre unité' }
    ],

    // FREQUENCES DE COLLECTE
    FREQUENCIES: [
      { id: 'daily', name: 'Quotidienne' },
      { id: 'weekly', name: 'Hebdomadaire' },
      { id: 'monthly', name: 'Mensuelle' },
      { id: 'quarterly', name: 'Trimestrielle' },
      { id: 'semiannual', name: 'Semestrielle' },
      { id: 'annual', name: 'Annuelle' },
      { id: 'one_time', name: 'Ponctuelle' }
    ],

    // DIRECTIONS DES INDICATEURS
    INDICATOR_DIRECTIONS: [
      { id: 'increase', name: 'Augmentation souhaitée' },
      { id: 'decrease', name: 'Diminution souhaitée' },
      { id: 'maintain', name: 'Maintien du niveau' }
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
      'Redevabilité',
      'Équité',
      'Genre et inclusion'
    ],

    // NIVEAUX DE RISQUE
    RISK_LEVELS: [
      { id: 'low', name: 'Faible' },
      { id: 'medium', name: 'Modéré' },
      { id: 'high', name: 'Élevé' },
      { id: 'critical', name: 'Critique' }
    ],

    // NIVEAUX DE QUALITE DES DONNEES
    DATA_QUALITY: [
      { id: 'excellent', name: 'Excellent' },
      { id: 'good', name: 'Bon' },
      { id: 'average', name: 'Moyen' },
      { id: 'poor', name: 'Faible' },
      { id: 'pending', name: 'À vérifier' }
    ],

    // DEVISES
    CURRENCIES: [
      { id: 'XAF', name: 'Franc CFA - BEAC (XAF)' },
      { id: 'XOF', name: 'Franc CFA - BCEAO (XOF)' },
      { id: 'USD', name: 'Dollar américain (USD)' },
      { id: 'EUR', name: 'Euro (EUR)' },
      { id: 'GBP', name: 'Livre sterling (GBP)' }
    ],

    // NIVEAUX GEOGRAPHIQUES
    GEOGRAPHY_LEVELS: [
      { id: 'country', name: 'Pays' },
      { id: 'region', name: 'Région' },
      { id: 'prefecture', name: 'Préfecture' },
      { id: 'sub_prefecture', name: 'Sous-préfecture' },
      { id: 'commune', name: 'Commune' },
      { id: 'locality', name: 'Localité' },
      { id: 'site', name: 'Site d’intervention' }
    ],

    // TYPES DE DOCUMENTS
    DOCUMENT_TYPES: [
      { id: 'pdf', name: 'Document PDF' },
      { id: 'word', name: 'Document Word' },
      { id: 'excel', name: 'Document Excel' },
      { id: 'powerpoint', name: 'Présentation PowerPoint' },
      { id: 'image', name: 'Image / Photo' },
      { id: 'video', name: 'Vidéo' },
      { id: 'audio', name: 'Audio' },
      { id: 'other', name: 'Autre document' }
    ],

    // CATEGORIES DE PUBLICATIONS
    PUBLICATION_TYPES: [
      { id: 'news', name: 'Actualité' },
      { id: 'activity', name: 'Activité' },
      { id: 'event', name: 'Événement' },
      { id: 'result', name: 'Résultat' },
      { id: 'testimonial', name: 'Témoignage' },
      { id: 'success_story', name: 'Histoire de changement' },
      { id: 'photo_report', name: 'Reportage photo' },
      { id: 'video_report', name: 'Reportage vidéo' }
    ],

    // ETATS DES FICHIERS ET MEDIAS
    MEDIA_STATUSES: [
      { id: 'draft', name: 'Brouillon' },
      { id: 'private', name: 'Privé' },
      { id: 'published', name: 'Publié' },
      { id: 'archived', name: 'Archivé' }
    ],

    // ETATS DE SYNCHRONISATION
    SYNC_STATUSES: [
      { id: 'local', name: 'Enregistré localement' },
      { id: 'pending', name: 'En attente de synchronisation' },
      { id: 'syncing', name: 'Synchronisation en cours' },
      { id: 'synced', name: 'Synchronisé' },
      { id: 'error', name: 'Erreur de synchronisation' }
    ],

    // PHASES DE DEVELOPPEMENT
    PHASES: [
      [1, 'Fondation', 'Architecture et structure générale', 'en cours'],
      [2, 'Administration', 'Organisations, utilisateurs et permissions', 'prévue'],
      [3, 'Projets', 'Gestion des programmes, projets et partenaires', 'prévue'],
      [4, 'Planification', 'Cadre logique et théorie du changement', 'prévue'],
      [5, 'Bénéficiaires', 'Gestion des personnes, ménages et groupes', 'prévue'],
      [6, 'Collecte', 'KoboToolbox, ODK et importations', 'prévue'],
      [7, 'Opérations', 'Activités, missions, distributions et formations', 'prévue'],
      [8, 'MEAL', 'Indicateurs, suivi, évaluations et redevabilité', 'prévue'],
      [9, 'Finances', 'Budgets et suivi financier', 'prévue'],
      [10, 'Ressources', 'Documents, médiathèque et archivage', 'prévue'],
      [11, 'Analyse', 'Tableaux de bord, cartes et rapports', 'prévue'],
      [12, 'Synchronisation', 'Mode hors ligne et synchronisation', 'prévue'],
      [13, 'Sécurité', 'Rôles, RLS, audit et protection des données', 'prévue'],
      [14, 'Déploiement', 'Tests, optimisation mobile et mise en production', 'prévue']
    ],

    // DROITS GENERAUX
    PERMISSIONS: [
      { id: 'view', name: 'Consulter' },
      { id: 'create', name: 'Créer' },
      { id: 'edit', name: 'Modifier' },
      { id: 'delete', name: 'Supprimer' },
      { id: 'export', name: 'Exporter' },
      { id: 'import', name: 'Importer' },
      { id: 'approve', name: 'Approuver' },
      { id: 'manage', name: 'Administrer' }
    ]

  };

})();
