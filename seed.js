/* U-MEAL PRO – données par défaut (modifiables ensuite par chaque organisation) */
(function () {
  'use strict';
  const UM = window.UM = window.UM || {};

  UM.ROLES = [
    ['super_admin', 'Super administrateur'], ['admin_org', "Administrateur d'organisation"],
    ['coordonnateur', 'Coordonnateur'], ['resp_projet', 'Responsable de projet'],
    ['resp_meal', 'Responsable MEAL/S&E'], ['gest_fin', 'Gestionnaire financier'],
    ['agent_terrain', 'Agent de terrain'], ['resp_bdd', 'Responsable de base de données'],
    ['auditeur', 'Auditeur'], ['lecteur', 'Lecteur']];
  UM.roleLabel = k => (UM.ROLES.find(r => r[0] === k) || [k, k])[1];

  UM.SECTORS = ['Agriculture', 'Élevage', 'Pêche', 'Pisciculture', 'Sécurité alimentaire', 'Nutrition', 'Santé',
    'Eau, hygiène et assainissement (WASH)', 'Éducation', 'Protection', "Protection de l'enfance",
    'Protection contre les violences basées sur le genre', 'Cohésion sociale', 'Gouvernance', 'Environnement', 'Climat',
    'Développement économique', 'Formation professionnelle', 'Inclusion sociale', 'Genre', 'Développement communautaire',
    'Urgence humanitaire', 'Relèvement et résilience'];

  // catégories de droits (les 24 modules s'y rattachent)
  UM.CATS = {
    ORG: 'Organisation, utilisateurs, secteurs', CONCEPT: 'Conception et projets', PEOPLE: 'Bénéficiaires et groupes',
    COLLECT: 'Collecte de données', OPS: 'Opérations de terrain', FIN: 'Finances', ACC: 'Redevabilité et risques',
    EVAL: 'Évaluation et apprentissage', DOC: 'Documentation', QUAL: 'Contrôle qualité', ANALYSE: 'Analyses, tableaux de bord, rapports'
  };
  // [clé, libellé, catégorie, phase de développement, disponible (true = développé)]
  UM.MODULES = [
    ['m1', 'Gestion des organisations', 'ORG', 1, true], ['m2', 'Gestion des utilisateurs', 'ORG', 1, true],
    ['m3', 'Gestion des secteurs et configuration', 'ORG', 1, true], ['m4', 'Projets et programmes', 'CONCEPT', 3, false],
    ['m5', 'Diagnostic et conception des projets', 'CONCEPT', 3, false], ['m6', 'Cadre logique et indicateurs', 'CONCEPT', 3, false],
    ['m7', 'Bénéficiaires et participants', 'PEOPLE', 4, false], ['m8', 'Groupes et structures communautaires', 'PEOPLE', 4, false],
    ['m9', 'Planification et suivi des activités', 'CONCEPT', 3, false], ['m10', 'Collecte des données (Kobo, ODK, Excel, CSV)', 'COLLECT', 5, false],
    ['m11', 'Missions et supervision de terrain', 'OPS', 6, false], ['m12', 'Formations et renforcement des capacités', 'OPS', 6, false],
    ['m13', 'Distributions et appuis', 'OPS', 6, false], ['m14', 'Suivi post-intervention', 'OPS', 6, false],
    ['m15', 'Gestion financière des projets', 'FIN', 8, false], ['m16', 'Redevabilité et gestion des plaintes', 'ACC', 7, false],
    ['m17', 'Risques et mesures d\'atténuation', 'ACC', 7, false], ['m18', 'Évaluation des projets', 'EVAL', 7, false],
    ['m19', 'Apprentissage et capitalisation', 'EVAL', 7, false], ['m20', 'Documentation et archivage', 'DOC', 6, false],
    ['m21', 'Contrôle qualité des données', 'QUAL', 7, false], ['m22', 'Analyses statistiques', 'ANALYSE', 9, false],
    ['m23', 'Tableaux de bord', 'ANALYSE', 9, false], ['m24', 'Rapports automatiques', 'ANALYSE', 9, false]];
  UM.moduleCat = key => (UM.MODULES.find(m => m[0] === key) || [])[2];

  // niveaux : 0 = aucun accès, 1 = lecture, 2 = écriture
  UM.DEFAULT_PERMS = {
    admin_org: { ORG: 2, CONCEPT: 2, PEOPLE: 2, COLLECT: 2, OPS: 2, FIN: 2, ACC: 2, EVAL: 2, DOC: 2, QUAL: 2, ANALYSE: 2 },
    coordonnateur: { ORG: 1, CONCEPT: 2, PEOPLE: 2, COLLECT: 2, OPS: 2, FIN: 1, ACC: 2, EVAL: 2, DOC: 2, QUAL: 2, ANALYSE: 2 },
    resp_projet: { ORG: 1, CONCEPT: 2, PEOPLE: 2, COLLECT: 1, OPS: 2, FIN: 1, ACC: 1, EVAL: 1, DOC: 2, QUAL: 1, ANALYSE: 1 },
    resp_meal: { ORG: 1, CONCEPT: 2, PEOPLE: 2, COLLECT: 2, OPS: 2, FIN: 0, ACC: 2, EVAL: 2, DOC: 2, QUAL: 2, ANALYSE: 2 },
    gest_fin: { ORG: 1, CONCEPT: 1, PEOPLE: 0, COLLECT: 0, OPS: 1, FIN: 2, ACC: 0, EVAL: 0, DOC: 2, QUAL: 0, ANALYSE: 1 },
    agent_terrain: { ORG: 0, CONCEPT: 1, PEOPLE: 2, COLLECT: 2, OPS: 2, FIN: 0, ACC: 2, EVAL: 0, DOC: 1, QUAL: 0, ANALYSE: 0 },
    resp_bdd: { ORG: 1, CONCEPT: 1, PEOPLE: 2, COLLECT: 2, OPS: 1, FIN: 0, ACC: 0, EVAL: 0, DOC: 1, QUAL: 2, ANALYSE: 2 },
    auditeur: { ORG: 1, CONCEPT: 1, PEOPLE: 1, COLLECT: 1, OPS: 1, FIN: 1, ACC: 1, EVAL: 1, DOC: 1, QUAL: 1, ANALYSE: 1 },
    lecteur: { ORG: 1, CONCEPT: 1, PEOPLE: 1, COLLECT: 1, OPS: 1, FIN: 0, ACC: 0, EVAL: 1, DOC: 1, QUAL: 1, ANALYSE: 1 }
  };

  UM.REF_KINDS = {
    typeProjet: 'Types de projets', categorieBenef: 'Catégories de bénéficiaires', unite: 'Unités de mesure',
    desagregation: 'Critères de désagrégation', typeActivite: "Types d'activités", typeDocument: 'Types de documents',
    typeRapport: 'Types de rapports'
  };
  UM.REF_DEFAULTS = {
    typeProjet: ['Projet de développement', 'Projet humanitaire', 'Programme', 'Étude / évaluation', 'Renforcement de capacités'],
    categorieBenef: ['Ménage', 'Personne', 'Groupe / groupement', 'Communauté', 'Institution'],
    unite: ['Personne', 'Ménage', 'Groupe', 'Kit', 'Pourcentage (%)', 'Kilogramme (kg)', 'Litre (L)', 'Hectare (ha)', 'Nombre', 'Franc CFA (XAF)', 'Dollar US (USD)', 'Euro (EUR)'],
    desagregation: ['Sexe', 'Âge', 'Situation de handicap', 'Zone géographique', 'Statut de déplacement', 'Type de bénéficiaire'],
    typeActivite: ['Formation', 'Distribution', 'Mission de suivi', 'Sensibilisation', 'Réunion', 'Étude / enquête', 'Construction / installation', 'Appui technique'],
    typeDocument: ['TDR', 'Rapport', 'Procès-verbal', 'Liste de présence', 'Fiche de suivi', 'Document financier', 'Justificatif', 'Formulaire', 'Étude / évaluation'],
    typeRapport: ["Rapport d'activité", 'Rapport mensuel', 'Rapport trimestriel', 'Rapport annuel', 'Rapport de mission', 'Rapport de formation', 'Rapport de distribution', 'Rapport post-intervention', 'Rapport de suivi-évaluation', 'Rapport de performance', 'Rapport de clôture', 'Rapport de capitalisation']
  };

  UM.ENTITIES = {
    projet: 'Projet', beneficiaire: 'Bénéficiaire / participant', groupe: 'Groupe / structure', activite: 'Activité',
    mission: 'Mission', formation: 'Formation', distribution: 'Distribution', plainte: 'Plainte / retour', risque: 'Risque',
    organisation: 'Organisation'
  };
  UM.FIELD_TYPES = { texte: 'Texte court', textelong: 'Texte long', nombre: 'Nombre', date: 'Date', liste: 'Liste (un choix)', multi: 'Liste (plusieurs choix)', ouinon: 'Oui / Non' };

  UM.PHASES = [
    [1, 'Conception du socle', 'Architecture, configuration universelle, organisations, utilisateurs, droits, sauvegardes, journal', 'livrée'],
    [2, 'Gestion des organisations', 'Espaces organisationnels, utilisateurs, permissions (socle livré en phase 1 ; compléments à venir)', 'partielle'],
    [3, 'Gestion des projets', 'Projets, activités, indicateurs, cadres logiques', 'à venir'],
    [4, 'Gestion des bénéficiaires', 'Bases individuelles, groupes, structures', 'à venir'],
    [5, 'Collecte et importation', 'Imports Kobo, ODK, Excel, CSV', 'à venir'],
    [6, 'Modules opérationnels', 'Missions, formations, distributions, suivis', 'à venir'],
    [7, 'Modules MEAL', 'Contrôle qualité, analyse, évaluation, apprentissage, redevabilité', 'à venir'],
    [8, 'Module financier', 'Suivi budgétaire et financier', 'à venir'],
    [9, 'Tableaux de bord et rapports', 'Synthèses, graphiques, rapports', 'à venir'],
    [10, 'Tests et validation', 'Fonctionnalités, calculs, imports, sécurité', 'à venir'],
    [11, 'Déploiement', 'Android et Windows', 'à venir']];

  // projets fictifs de démonstration (stratégie de test du plan, § XI)
  UM.DEMO_FIELDS = {
    'Pêche': [['Espèce principale', 'liste', ['Tilapia', 'Silure', 'Capitaine', 'Autre']], ['Nombre de pirogues', 'nombre'], ["Type d'engin de pêche", 'liste', ['Filet', 'Palangre', 'Nasse', 'Autre']]],
    'Pisciculture': [['Nombre d\'étangs', 'nombre'], ['Superficie des étangs (m²)', 'nombre'], ["Date d'empoissonnement", 'date']],
    'Eau, hygiène et assainissement (WASH)': [["Nombre de points d'eau", 'nombre'], ["Type d'ouvrage", 'liste', ['Forage', 'Puits aménagé', 'Source aménagée', 'Latrine']], ['Débit (L/min)', 'nombre'], ["Comité de gestion de l'eau fonctionnel", 'ouinon']],
    'Santé': [['Nombre de consultations', 'nombre'], ['Centre de santé de référence', 'texte'], ['Vaccination à jour', 'ouinon']],
    'Éducation': [["Nombre d'élèves", 'nombre'], ["Niveau d'enseignement", 'liste', ['Préscolaire', 'Primaire', 'Secondaire']], ["Nombre d'enseignants formés", 'nombre']],
    'Protection': [['Type de service fourni', 'liste', ['Écoute', 'Référencement', 'Appui psychosocial']], ['Cas référés', 'nombre'], ['Consentement obtenu', 'ouinon']],
    'Agriculture': [['Superficie cultivée (ha)', 'nombre'], ['Culture principale', 'texte'], ['Semences distribuées (kg)', 'nombre']],
    'Sécurité alimentaire': [['Score de consommation alimentaire', 'nombre'], ['Ménage bénéficiaire de vivres', 'ouinon']]
  };
})();
