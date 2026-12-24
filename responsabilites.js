/* ============================================================
   U-MEAL PRO
   MODULE : RESPONSABILITÉS ET ESPACE PERSONNEL
   VERSION : 1.5.0

   NOUVEAUTÉS :
   1. Espace personnel centralisé
   2. Photo de profil en haut à droite
   3. Tableau de bord dynamique
   4. Boîte de réception avec filtres et recherche
   5. Alertes de tâches urgentes et en retard
   6. Consultation détaillée des tâches
   7. Actions de workflow et commentaires
   8. Historique personnel des tâches disponibles
   9. Centre de notifications personnelles
   10. Schéma visuel du circuit de validation
   11. Catalogue des responsabilités
   12. Gestion des affectations
   13. Interface responsive et boutons harmonisés
   14. Isolation par organisation active

   SUPABASE :
   - data_workflow_tasks
   - data_workflow_assignments
   - data_workflow_assignment_history
   - data_workflow_responsibility_roles
   - organization_members
   - profiles
   - projects
   - get_my_workflow_tasks(uuid)
   - super-api v1.5.0

   ============================================================ */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error('U-MEAL PRO : UM indisponible.');
    return;
  }

  const VERSION = '1.5.0';

  const COLORS = {
    green: '#356B35',
    greenDark: '#244B2B',
    greenLight: '#EAF3E9',
    brown: '#79502F',
    burgundy: '#713C45',
    blue: '#3478A5',
    blueLight: '#EDF4F8',
    orange: '#D97706',
    orangeLight: '#FFF4E5',
    red: '#B42318',
    redLight: '#FDECEC',
    purple: '#7655A5',
    purpleLight: '#F2EDFA',
    text: '#263238',
    muted: '#667085',
    border: '#E2E8F0',
    background: '#F5F7F5',
    white: '#FFFFFF'
  };

  let activeTab = 'personal';
  let searchQuery = '';
  let taskFilter = 'all';
  let personalTasks = [];
  let personalAssignments = [];
  let currentRoot = null;

  const RESPONSIBILITIES = [
    {
      code: 'collector',
      name: 'Enquêteur / Collecteur',
      category: 'Terrain',
      description: 'Collecte et transmission des données.',
      actions: [
        'Collecter les données',
        'Vérifier les formulaires',
        'Soumettre les données'
      ]
    },
    {
      code: 'field_officer',
      name: 'Agent de terrain',
      category: 'Terrain',
      description: 'Mise en œuvre et suivi des activités.',
      actions: [
        'Suivre les activités',
        'Documenter les réalisations',
        'Transmettre les rapports'
      ]
    },
    {
      code: 'field_supervisor',
      name: 'Superviseur terrain',
      category: 'Supervision',
      description: 'Supervision et vérification des activités terrain.',
      actions: [
        'Superviser les collecteurs',
        'Vérifier les données',
        'Transmettre les observations'
      ]
    },
    {
      code: 'data_controller',
      name: 'Contrôleur des données',
      category: 'Qualité',
      description: 'Contrôle de la qualité des données.',
      actions: [
        'Vérifier la complétude',
        'Contrôler la cohérence',
        'Signaler les anomalies'
      ]
    },
    {
      code: 'data_manager',
      name: 'Gestionnaire des données',
      category: 'Données',
      description: 'Gestion, organisation et sécurisation des données.',
      actions: [
        'Organiser les bases',
        'Contrôler les imports',
        'Préparer les données'
      ]
    },
    {
      code: 'meal_manager',
      name: 'Responsable MEAL',
      category: 'MEAL',
      description: 'Suivi-évaluation, redevabilité et apprentissage.',
      actions: [
        'Contrôler les données',
        'Demander des corrections',
        'Analyser les résultats',
        'Valider les données selon les autorisations'
      ]
    },
    {
      code: 'project_coordinator',
      name: 'Coordonnateur de projet',
      category: 'Coordination',
      description: 'Coordination et validation des activités du projet.',
      actions: [
        'Superviser le projet',
        'Examiner les résultats',
        'Valider les décisions autorisées'
      ]
    },
    {
      code: 'project_manager',
      name: 'Chef de projet',
      category: 'Gestion',
      description: 'Gestion opérationnelle du projet.',
      actions: [
        'Planifier les activités',
        'Suivre les réalisations',
        'Examiner les rapports'
      ]
    },
    {
      code: 'workflow_manager',
      name: 'Gestionnaire du workflow',
      category: 'Administration',
      description: 'Gestion du circuit de traitement.',
      actions: [
        'Suivre les tâches',
        'Contrôler les affectations',
        'Suivre les étapes'
      ]
    },
    {
      code: 'viewer',
      name: 'Lecteur',
      category: 'Consultation',
      description: 'Consultation des informations autorisées.',
      actions: [
        'Consulter les informations autorisées'
      ]
    }
  ];

  // =========================================================
  // 1. OUTILS GÉNÉRAUX
  // =========================================================

  function element(tag, className, content) {
    const node = document.createElement(tag);

    if (className) node.className = className;

    if (content !== undefined && content !== null) {
      node.textContent = String(content);
    }

    return node;
  }

  function getSupabaseClient() {
    if (typeof UM.getSupabase === 'function') {
      return UM.getSupabase();
    }

    return UM.supabase || null;
  }

  function getCurrentUser() {
    return typeof UM.user === 'function' ? UM.user() : null;
  }

  function getActiveOrganization() {
    return typeof UM.organization === 'function'
      ? UM.organization()
      : null;
  }

  function getActiveOrganizationId() {
    const organization = getActiveOrganization();

    return organization?.id ||
      UM.activeOrganizationId ||
      null;
  }

  function isPlatformSuperAdmin() {
    return getCurrentUser()?.global_role === 'super_admin';
  }

  function showMessage(container, message, type) {
    if (!container) return;

    container.replaceChildren();
    container.className = 'rp-message ' + (type || 'info');
    container.textContent = message;
  }

  function createButton(label, className, callback) {
    const button = element(
      'button',
      'rp-button ' + (className || ''),
      label
    );

    button.type = 'button';

    button.addEventListener('click', async () => {
      if (button.disabled) return;

      button.disabled = true;

      try {
        await callback();
      } catch (error) {
        console.error('U-MEAL PRO : action impossible', error);
      } finally {
        button.disabled = false;
      }
    });

    return button;
  }

  function sectionHeading(title, description, eyebrow) {
    const wrapper = element('div', 'rp-section-heading');

    if (eyebrow) {
      wrapper.appendChild(element('span', 'rp-eyebrow', eyebrow));
    }

    wrapper.appendChild(element('h3', '', title));

    if (description) {
      wrapper.appendChild(element('p', '', description));
    }

    return wrapper;
  }

  function emptyState(title, description, symbol) {
    const wrapper = element('div', 'rp-empty');

    wrapper.append(
      element('div', 'rp-empty-icon', symbol || '📭'),
      element('strong', '', title),
      element('p', '', description)
    );

    return wrapper;
  }

  function createFormField(labelText, input, required) {
    const wrapper = element('label', 'rp-form-field');

    wrapper.appendChild(
      element('span', '', labelText + (required ? ' *' : ''))
    );

    wrapper.appendChild(input);

    return wrapper;
  }

  function createSelect(id, placeholder) {
    const select = element('select');

    select.id = id;
    select.required = false;

    const option = element('option', '', placeholder);
    option.value = '';

    select.appendChild(option);

    return select;
  }

  function addOption(select, value, label) {
    const option = element('option', '', label);
    option.value = value;
    select.appendChild(option);
  }

  function formatDate(value) {
    if (!value) return 'Non définie';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return 'Non définie';

    return date.toLocaleString('fr-FR');
  }

  function isOverdue(task) {
    if (!task.due_at) return false;

    const due = new Date(task.due_at);

    if (Number.isNaN(due.getTime())) return false;

    return due < new Date() &&
      ![
        'completed',
        'approved',
        'rejected',
        'cancelled'
      ].includes(task.status);
  }

  function safeValue(value, fallback) {
    return value === null || value === undefined || value === ''
      ? fallback || '—'
      : String(value);
  }

  function getUserPhoto(user) {
    return user?.avatar_url ||
      user?.photo_url ||
      user?.profile_photo ||
      user?.photo ||
      user?.avatar ||
      null;
  }

  function getInitials(user) {
    const name = user?.full_name ||
      user?.name ||
      user?.email ||
      'Utilisateur';

    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part.charAt(0).toUpperCase())
      .join('');
  }

  function taskStatusLabel(status) {
    const labels = {
      assigned: 'Attribuée',
      in_progress: 'En cours',
      submitted: 'Transmise',
      under_review: 'En attente de validation',
      completed: 'Terminée',
      approved: 'Validée',
      rejected: 'Rejetée',
      returned: 'Retournée pour correction',
      cancelled: 'Annulée'
    };

    return labels[status] || status || 'Non défini';
  }

  function taskPriorityLabel(priority) {
    const labels = {
      low: 'Basse',
      normal: 'Normale',
      medium: 'Moyenne',
      high: 'Haute',
      urgent: 'Urgente'
    };

    return labels[priority] || priority || 'Normale';
  }

  function getTaskStatusClass(status) {
    const classes = {
      assigned: 'status-assigned',
      in_progress: 'status-progress',
      submitted: 'status-submitted',
      under_review: 'status-review',
      completed: 'status-completed',
      approved: 'status-completed',
      rejected: 'status-rejected',
      returned: 'status-returned',
      cancelled: 'status-cancelled'
    };

    return classes[status] || '';
  }

  function injectStyles() {
    if (document.getElementById('rp-module-styles-v150')) {
      return;
    }

    const style = element('style');
    style.id = 'rp-module-styles-v150';

    style.textContent = `
      .rp-container {
        width:100%;
        color:${COLORS.text};
        font-family:inherit;
        box-sizing:border-box;
      }

      .rp-container * {
        box-sizing:border-box;
      }

      .rp-hero {
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:18px;
        padding:23px;
        margin-bottom:18px;
        border-radius:17px;
        color:white;
        background:linear-gradient(120deg,${COLORS.green},${COLORS.greenDark});
        box-shadow:0 5px 16px rgba(35,75,43,.15);
      }

      .rp-hero-content {
        flex:1;
        min-width:0;
      }

      .rp-hero h2 {
        margin:8px 0;
        font-size:23px;
      }

      .rp-hero p {
        margin:0;
        opacity:.92;
        line-height:1.6;
        font-size:13px;
      }

      .rp-hero-label {
        font-size:10px;
        font-weight:800;
        letter-spacing:1.2px;
      }

      .rp-hero-right {
        display:flex;
        align-items:center;
        gap:12px;
      }

      .rp-hero-symbol {
        font-size:35px;
      }

      .rp-profile-photo {
        width:54px;
        height:54px;
        border-radius:50%;
        border:3px solid rgba(255,255,255,.8);
        object-fit:cover;
        background:white;
        display:block;
      }

      .rp-profile-initials {
        display:grid;
        place-items:center;
        color:${COLORS.green};
        background:white;
        font-weight:900;
        font-size:18px;
      }

      .rp-profile {
        display:flex;
        flex-wrap:wrap;
        gap:13px;
        align-items:center;
        padding:14px 16px;
        margin-bottom:17px;
        border:1px solid ${COLORS.border};
        border-radius:13px;
        background:white;
      }

      .rp-profile-info {
        flex:1;
        min-width:180px;
      }

      .rp-profile-info strong,
      .rp-profile-info small {
        display:block;
      }

      .rp-profile-info strong {
        font-size:15px;
      }

      .rp-profile-info small {
        margin-top:4px;
        color:${COLORS.muted};
        font-size:12px;
      }

      .rp-profile-badge {
        padding:7px 11px;
        border-radius:20px;
        background:${COLORS.greenLight};
        color:${COLORS.green};
        font-size:11px;
        font-weight:800;
      }

      .rp-navigation {
        display:flex;
        flex-wrap:wrap;
        gap:7px;
        margin-bottom:17px;
        padding:5px 0;
      }

      .rp-tab {
        display:inline-flex;
        align-items:center;
        justify-content:center;
        gap:6px;
        padding:10px 13px;
        border:1px solid ${COLORS.border};
        border-radius:9px;
        background:white;
        color:${COLORS.text};
        cursor:pointer;
        font-size:12px;
        font-weight:750;
        transition:.2s;
      }

      .rp-tab:hover {
        border-color:${COLORS.green};
        color:${COLORS.green};
        background:${COLORS.greenLight};
      }

      .rp-tab.active {
        background:${COLORS.green};
        border-color:${COLORS.green};
        color:white;
        box-shadow:0 3px 8px rgba(53,107,53,.18);
      }

      .rp-tab-count {
        min-width:19px;
        padding:2px 5px;
        border-radius:20px;
        background:${COLORS.red};
        color:white;
        font-size:10px;
      }

      .rp-panel {
        padding:19px;
        border:1px solid ${COLORS.border};
        border-radius:14px;
        background:white;
        margin-bottom:17px;
      }

      .rp-section-heading {
        margin-bottom:17px;
      }

      .rp-section-heading h3 {
        margin:5px 0;
        font-size:19px;
      }

      .rp-section-heading p {
        color:${COLORS.muted};
        margin:5px 0;
        line-height:1.55;
        font-size:13px;
      }

      .rp-eyebrow {
        color:${COLORS.green};
        font-size:10px;
        font-weight:850;
        letter-spacing:1px;
      }

      .rp-stats {
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(135px,1fr));
        gap:11px;
        margin-bottom:20px;
      }

      .rp-stat {
        padding:15px;
        border:1px solid ${COLORS.border};
        border-radius:12px;
        background:white;
        min-width:0;
      }

      .rp-stat strong {
        display:block;
        font-size:25px;
        color:${COLORS.green};
      }

      .rp-stat span {
        display:block;
        margin-top:5px;
        color:${COLORS.muted};
        font-size:12px;
      }

      .rp-stat.warning strong {
        color:${COLORS.orange};
      }

      .rp-stat.danger strong {
        color:${COLORS.red};
      }

      .rp-button {
        display:inline-flex;
        align-items:center;
        justify-content:center;
        gap:6px;
        min-height:38px;
        padding:9px 13px;
        border:1px solid ${COLORS.green};
        border-radius:8px;
        background:${COLORS.green};
        color:white;
        font-size:12px;
        font-weight:750;
        cursor:pointer;
        transition:.2s;
      }

      .rp-button:hover {
        background:${COLORS.greenDark};
        border-color:${COLORS.greenDark};
      }

      .rp-button.secondary {
        background:white;
        color:${COLORS.green};
        border-color:${COLORS.green};
      }

      .rp-button.secondary:hover {
        background:${COLORS.greenLight};
      }

      .rp-button.brown {
        background:${COLORS.brown};
        border-color:${COLORS.brown};
        color:white;
      }

      .rp-button.blue {
        background:${COLORS.blue};
        border-color:${COLORS.blue};
        color:white;
      }

      .rp-button.warning {
        background:${COLORS.orange};
        border-color:${COLORS.orange};
        color:white;
      }

      .rp-button.danger {
        background:${COLORS.red};
        border-color:${COLORS.red};
        color:white;
      }

      .rp-button:disabled {
        opacity:.5;
        cursor:not-allowed;
      }

      .rp-shortcuts,
      .rp-task-actions {
        display:flex;
        flex-wrap:wrap;
        gap:8px;
      }

      .rp-shortcut-card {
        flex:1;
        min-width:145px;
        padding:15px;
        border:1px solid ${COLORS.border};
        border-radius:11px;
        background:white;
        cursor:pointer;
        text-align:left;
        transition:.2s;
      }

      .rp-shortcut-card:hover {
        border-color:${COLORS.green};
        background:${COLORS.greenLight};
        transform:translateY(-2px);
      }

      .rp-shortcut-card strong {
        display:block;
        margin:7px 0;
        color:${COLORS.green};
        font-size:13px;
      }

      .rp-shortcut-card small {
        color:${COLORS.muted};
        line-height:1.4;
      }

      .rp-task-list {
        display:grid;
        gap:12px;
        margin-top:15px;
      }

      .rp-task-card {
        padding:16px;
        border:1px solid ${COLORS.border};
        border-left:4px solid ${COLORS.green};
        border-radius:11px;
        background:white;
      }

      .rp-task-card.overdue {
        border-left-color:${COLORS.red};
      }

      .rp-task-card h4 {
        margin:0 0 8px;
        font-size:15px;
      }

      .rp-task-card p {
        color:${COLORS.muted};
        line-height:1.5;
        font-size:13px;
      }

      .rp-task-meta {
        display:flex;
        flex-wrap:wrap;
        gap:7px;
        margin:11px 0;
      }

      .rp-task-tag {
        display:inline-flex;
        align-items:center;
        padding:5px 9px;
        border-radius:20px;
        background:#EEF2EF;
        color:${COLORS.text};
        font-size:11px;
        font-weight:650;
      }

      .rp-task-tag.status-assigned {
        background:${COLORS.blueLight};
        color:${COLORS.blue};
      }

      .rp-task-tag.status-progress {
        background:${COLORS.orangeLight};
        color:${COLORS.orange};
      }

      .rp-task-tag.status-review {
        background:${COLORS.purpleLight};
        color:${COLORS.purple};
      }

      .rp-task-tag.status-completed {
        background:${COLORS.greenLight};
        color:${COLORS.green};
      }

      .rp-task-tag.status-rejected {
        background:${COLORS.redLight};
        color:${COLORS.red};
      }

      .rp-task-tag.status-returned {
        background:${COLORS.orangeLight};
        color:${COLORS.orange};
      }

      .rp-task-tag.status-submitted {
        background:${COLORS.blueLight};
        color:${COLORS.blue};
      }

      .rp-task-tag.status-cancelled {
        background:#F0F0F0;
        color:#666;
      }

      .rp-task-actions {
        margin-top:13px;
      }

      .rp-task-details {
        margin-top:12px;
        padding:12px;
        border-radius:9px;
        background:${COLORS.background};
      }

      .rp-task-details[hidden] {
        display:none;
      }

      .rp-detail-grid {
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(170px,1fr));
        gap:10px;
      }

      .rp-detail-item {
        padding:9px;
        border:1px solid ${COLORS.border};
        border-radius:8px;
        background:white;
      }

      .rp-detail-item small {
        display:block;
        color:${COLORS.muted};
        margin-bottom:5px;
      }

      .rp-detail-item strong {
        font-size:12px;
        overflow-wrap:anywhere;
      }

      .rp-message {
        padding:10px 13px;
        margin:11px 0;
        border-radius:8px;
        font-size:12px;
        line-height:1.5;
      }

      .rp-message.info {
        background:${COLORS.blueLight};
        color:#24516B;
      }

      .rp-message.success {
        background:${COLORS.greenLight};
        color:#276238;
      }

      .rp-message.error {
        background:${COLORS.redLight};
        color:#9B2424;
      }

      .rp-message.warning {
        background:${COLORS.orangeLight};
        color:#92520A;
      }

      .rp-empty {
        padding:28px 15px;
        text-align:center;
        border:1px dashed ${COLORS.border};
        border-radius:12px;
        background:${COLORS.background};
      }

      .rp-empty-icon {
        font-size:30px;
        margin-bottom:10px;
      }

      .rp-empty p {
        color:${COLORS.muted};
        font-size:13px;
      }

      .rp-role-grid {
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(210px,1fr));
        gap:12px;
      }

      .rp-role-card {
        padding:15px;
        border:1px solid ${COLORS.border};
        border-radius:10px;
        background:white;
      }

      .rp-role-card h4 {
        margin:0 0 7px;
        font-size:14px;
      }

      .rp-role-card p {
        color:${COLORS.muted};
        font-size:12px;
        line-height:1.5;
      }

      .rp-role-card ul {
        padding-left:18px;
        font-size:12px;
        line-height:1.7;
      }

      .rp-assignment-panel {
        margin-top:25px;
      }

      .rp-assignment-form {
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(190px,1fr));
        gap:12px;
        padding:15px;
        border:1px solid ${COLORS.border};
        border-radius:12px;
        margin:15px 0;
      }

      .rp-form-field {
        display:flex;
        flex-direction:column;
        gap:6px;
        font-size:12px;
        font-weight:700;
      }

      .rp-form-field input,
      .rp-form-field select,
      .rp-form-field textarea,
      .rp-search,
      .rp-filter {
        width:100%;
        min-height:39px;
        padding:9px;
        border:1px solid #CBD5D0;
        border-radius:8px;
        background:white;
        color:${COLORS.text};
        font:inherit;
      }

      .rp-form-field textarea {
        min-height:75px;
      }

      .rp-form-actions {
        display:flex;
        align-items:end;
      }

      .rp-assignment-toolbar,
      .rp-task-toolbar {
        display:flex;
        justify-content:space-between;
        align-items:center;
        flex-wrap:wrap;
        gap:10px;
        margin:12px 0;
      }

      .rp-task-filters {
        display:grid;
        grid-template-columns:2fr 1fr;
        gap:9px;
        margin:12px 0;
      }

      .rp-assignment-table-wrap {
        width:100%;
        overflow-x:auto;
        margin-top:15px;
      }

      .rp-assignment-table {
        width:100%;
        border-collapse:collapse;
        font-size:12px;
      }

      .rp-assignment-table th,
      .rp-assignment-table td {
        padding:10px;
        text-align:left;
        border-bottom:1px solid ${COLORS.border};
        vertical-align:top;
      }

      .rp-assignment-table th {
        background:${COLORS.background};
      }

      .rp-assignment-table small {
        display:block;
        color:${COLORS.muted};
        margin-top:4px;
      }

      .rp-assignment-status {
        color:${COLORS.green};
        font-weight:800;
      }

      .rp-assignment-status.inactive {
        color:${COLORS.red};
      }

      .rp-assignment-actions {
        display:flex;
        flex-wrap:wrap;
        gap:5px;
      }

      .rp-assignment-actions button {
        font-size:10px;
        padding:7px;
      }

      .rp-note {
        padding:13px;
        margin:14px 0;
        border-left:4px solid ${COLORS.green};
        border-radius:5px;
        background:${COLORS.greenLight};
        line-height:1.6;
        font-size:12px;
      }

      .rp-note strong {
        display:block;
        margin-bottom:5px;
      }

      .rp-workflow-map {
        display:grid;
        gap:0;
        max-width:780px;
        margin:20px auto;
      }

      .rp-workflow-node {
        display:flex;
        align-items:center;
        gap:13px;
        padding:13px;
        border:1px solid ${COLORS.border};
        border-radius:11px;
        background:white;
      }

      .rp-workflow-number {
        display:grid;
        place-items:center;
        flex:0 0 38px;
        height:38px;
        border-radius:50%;
        color:white;
        background:${COLORS.green};
        font-weight:900;
        font-size:13px;
      }

      .rp-workflow-node strong {
        display:block;
        margin-bottom:4px;
        font-size:13px;
      }

      .rp-workflow-node small {
        color:${COLORS.muted};
        line-height:1.4;
        font-size:11px;
      }

      .rp-workflow-arrow {
        text-align:center;
        color:${COLORS.green};
        font-size:21px;
        font-weight:900;
        height:27px;
      }

      .rp-workflow-branches {
        display:grid;
        grid-template-columns:1fr 1fr;
        gap:10px;
        margin:5px 0;
      }

      .rp-workflow-branch {
        padding:12px;
        border:1px dashed ${COLORS.orange};
        border-radius:9px;
        background:${COLORS.orangeLight};
        font-size:12px;
        text-align:center;
      }

      .rp-workflow-branch.success {
        border-color:${COLORS.green};
        background:${COLORS.greenLight};
      }

      .rp-timeline {
        display:grid;
        gap:10px;
      }

      .rp-timeline-item {
        padding:13px;
        border-left:3px solid ${COLORS.green};
        border-radius:7px;
        background:${COLORS.background};
      }

      .rp-timeline-item strong {
        display:block;
        font-size:13px;
      }

      .rp-timeline-item small {
        display:block;
        color:${COLORS.muted};
        margin-top:5px;
        font-size:11px;
      }

      .rp-notification {
        padding:13px;
        margin-bottom:9px;
        border:1px solid ${COLORS.border};
        border-left:4px solid ${COLORS.blue};
        border-radius:9px;
        background:white;
      }

      .rp-notification.urgent {
        border-left-color:${COLORS.red};
      }

      .rp-notification.warning {
        border-left-color:${COLORS.orange};
      }

      .rp-notification strong {
        display:block;
        font-size:13px;
      }

      .rp-notification p {
        margin:6px 0;
        color:${COLORS.muted};
        font-size:12px;
      }

      .rp-version {
        padding:12px;
        text-align:center;
        color:${COLORS.muted};
        font-size:10px;
      }

      @media(max-width:600px) {
        .rp-hero {
          padding:16px;
        }

        .rp-hero h2 {
          font-size:18px;
        }

        .rp-hero-symbol {
          display:none;
        }

        .rp-profile-photo {
          width:45px;
          height:45px;
        }

        .rp-panel {
          padding:13px;
        }

        .rp-navigation {
          display:grid;
          grid-template-columns:repeat(2,minmax(0,1fr));
        }

        .rp-tab {
          width:100%;
          padding:10px 6px;
          font-size:11px;
        }

        .rp-task-filters {
          grid-template-columns:1fr;
        }

        .rp-workflow-branches {
          grid-template-columns:1fr;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // =========================================================
  // 2. PROFIL ET EN-TÊTE PERSONNEL
  // =========================================================

  function renderProfile(container) {
    const user = getCurrentUser() || {};
    const organization = getActiveOrganization() || {};

    const profile = element('section', 'rp-profile');

    const info = element('div', 'rp-profile-info');

    info.append(
      element(
        'strong',
        '',
        user.full_name || user.name || user.email || 'Utilisateur'
      ),
      element(
        'small',
        '',
        user.email || 'Adresse électronique non disponible'
      ),
      element(
        'small',
        '',
        'Organisation : ' +
        (organization.name || organization.nom || 'Non sélectionnée')
      )
    );

    profile.append(
      info,
      element(
        'span',
        'rp-profile-badge',
        user.global_role || 'Membre'
      )
    );

    container.appendChild(profile);
  }

  function renderHero(container) {
    const user = getCurrentUser() || {};

    const hero = element('section', 'rp-hero');
    const content = element('div', 'rp-hero-content');

    content.append(
      element(
        'span',
        'rp-hero-label',
        'U-MEAL PRO • ESPACE DE TRAVAIL'
      ),
      element('h2', '', 'Mon espace personnel'),
      element(
        'p',
        '',
        'Retrouvez vos tâches, vos responsabilités, vos notifications et votre circuit de validation.'
      )
    );

    const right = element('div', 'rp-hero-right');
    const photoUrl = getUserPhoto(user);

    let avatar;

    if (photoUrl) {
      avatar = element('img', 'rp-profile-photo');
      avatar.src = photoUrl;
      avatar.alt = 'Photo de profil';

      avatar.onerror = () => {
        const fallback = element(
          'div',
          'rp-profile-photo rp-profile-initials',
          getInitials(user)
        );

        avatar.replaceWith(fallback);
      };
    } else {
      avatar = element(
        'div',
        'rp-profile-photo rp-profile-initials',
        getInitials(user)
      );
    }

    right.append(
      element('div', 'rp-hero-symbol', '👤'),
      avatar
    );

    hero.append(content, right);
    container.appendChild(hero);
  }

  // =========================================================
  // 3. NAVIGATION
  // =========================================================

  function setActiveTab(tab, root) {
    activeTab = tab;

    root.querySelectorAll('.rp-tab').forEach(button => {
      button.classList.toggle(
        'active',
        button.dataset.tab === tab
      );
    });

    root.querySelectorAll('[data-panel]').forEach(panel => {
      panel.hidden = panel.dataset.panel !== tab;
    });

    if (tab === 'workspace' || tab === 'personal') {
      refreshPersonalData();
    }
  }

  function renderNavigation(root) {
    const nav = element('nav', 'rp-navigation');

    const tabs = [
      ['personal', '🏠 Mon espace'],
      ['workspace', '📥 Réception'],
      ['notifications', '🔔 Notifications'],
      ['history', '📋 Historique'],
      ['responsibilities', '👥 Responsabilités'],
      ['workflow', '🔄 Circuit']
    ];

    tabs.forEach(([code, label]) => {
      const button = element('button', 'rp-tab', label);

      button.type = 'button';
      button.dataset.tab = code;

      button.addEventListener('click', () => {
        setActiveTab(code, root);
      });

      nav.appendChild(button);
    });

    root.appendChild(nav);
  }

  // =========================================================
  // 4. TABLEAU DE BORD PERSONNEL
  // =========================================================

  function createStat(value, label, extraClass) {
    const card = element('div', 'rp-stat ' + (extraClass || ''));

    card.append(
      element('strong', '', value),
      element('span', '', label)
    );

    return card;
  }

  function renderPersonalDashboard(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'personal';
    panel.hidden = false;

    panel.appendChild(
      sectionHeading(
        'Bienvenue dans votre espace personnel',
        'Cet espace centralise les tâches, les responsabilités, les alertes et les activités qui vous concernent.',
        'MON ESPACE'
      )
    );

    const stats = element('div', 'rp-stats');

    panel.appendChild(stats);

    const alertArea = element('div');

    panel.appendChild(alertArea);

    panel.appendChild(
      sectionHeading(
        'Mes espaces de travail',
        'Accédez directement à vos activités.'
      )
    );

    const shortcuts = element('div', 'rp-shortcuts');

    const shortcutData = [
      {
        tab: 'workspace',
        icon: '📥',
        title: 'Boîte de réception',
        description: 'Consulter et traiter les tâches qui vous sont attribuées.'
      },
      {
        tab: 'notifications',
        icon: '🔔',
        title: 'Notifications',
        description: 'Consulter les alertes et les échéances.'
      },
      {
        tab: 'history',
        icon: '📋',
        title: 'Mon historique',
        description: 'Retrouver les tâches terminées et les décisions.'
      },
      {
        tab: 'responsibilities',
        icon: '👥',
        title: 'Mes responsabilités',
        description: 'Consulter les fonctions et les affectations.'
      },
      {
        tab: 'workflow',
        icon: '🔄',
        title: 'Circuit de validation',
        description: 'Comprendre le cheminement des données.'
      }
    ];

    shortcutData.forEach(item => {
      const card = element('button', 'rp-shortcut-card');
      card.type = 'button';

      card.append(
        element('div', '', item.icon),
        element('strong', '', item.title),
        element('small', '', item.description)
      );

      card.addEventListener('click', () => {
        setActiveTab(item.tab, container.closest('.rp-container'));
      });

      shortcuts.appendChild(card);
    });

    panel.appendChild(shortcuts);

    const recentHeading = sectionHeading(
      'Mes tâches récentes',
      'Les dernières tâches récupérées depuis le moteur de workflow.'
    );

    panel.appendChild(recentHeading);

    const recentContainer = element('div', 'rp-task-list');

    panel.appendChild(recentContainer);

    container.appendChild(panel);

    function updateDashboard() {
      const tasks = personalTasks;

      const pending = tasks.filter(task =>
        [
          'assigned',
          'in_progress',
          'submitted',
          'under_review',
          'returned'
        ].includes(task.status)
      );

      const overdue = tasks.filter(isOverdue);

      const completed = tasks.filter(task =>
        ['completed', 'approved'].includes(task.status)
      );

      stats.replaceChildren();

      stats.append(
        createStat(tasks.length, 'Tâches personnelles'),
        createStat(pending.length, 'Tâches en attente'),
        createStat(
          overdue.length,
          'Tâches en retard',
          overdue.length ? 'danger' : ''
        ),
        createStat(completed.length, 'Tâches terminées')
      );

      alertArea.replaceChildren();

      if (overdue.length) {
        const alert = element('div', 'rp-message error');

        alert.textContent =
          '⚠️ Vous avez ' + overdue.length +
          ' tâche(s) dont l’échéance est dépassée.';

        alertArea.appendChild(alert);
      } else if (pending.length) {
        const alert = element('div', 'rp-message info');

        alert.textContent =
          'Vous avez ' + pending.length +
          ' tâche(s) en attente de traitement.';

        alertArea.appendChild(alert);
      } else {
        const alert = element('div', 'rp-message success');

        alert.textContent =
          'Aucune tâche en retard détectée.';

        alertArea.appendChild(alert);
      }

      recentContainer.replaceChildren();

      const recent = tasks.slice(0, 3);

      if (!recent.length) {
        recentContainer.appendChild(
          emptyState(
            'Aucune tâche récente',
            'Les tâches qui vous seront attribuées apparaîtront ici.',
            '📭'
          )
        );
      } else {
        recent.forEach(task => {
          recentContainer.appendChild(
            renderTaskCard(task, recentContainer, null, true)
          );
        });
      }
    }

    panel._updateDashboard = updateDashboard;

    updateDashboard();
  }

  // =========================================================
  // 5. TRAITEMENT DES TÂCHES
  // =========================================================

  async function extractFunctionError(error) {
    if (error?.context && typeof error.context.json === 'function') {
      try {
        const body = await error.context.json();

        return body?.message ||
          body?.error ||
          body?.details ||
          error.message;
      } catch (_) {
        // Réponse non JSON.
      }
    }

    return error?.message ||
      'Erreur inconnue lors de l’appel à super-api.';
  }

  async function processMyTask(
    taskId,
    workflowAction,
    taskContainer,
    messageBox,
    comment
  ) {
    const client = getSupabaseClient();

    if (!client) {
      showMessage(
        messageBox,
        'Connexion Supabase indisponible.',
        'error'
      );
      return;
    }

    const allowedActions = [
      'start',
      'submit',
      'approve',
      'return',
      'reject'
    ];

    if (!allowedActions.includes(workflowAction)) {
      showMessage(
        messageBox,
        'Action de workflow non reconnue.',
        'error'
      );
      return;
    }

    if (
      ['return', 'reject'].includes(workflowAction) &&
      (!comment || !comment.trim())
    ) {
      showMessage(
        messageBox,
        'Un commentaire est obligatoire pour cette action.',
        'error'
      );
      return;
    }

    const labels = {
      start: 'Démarrage',
      submit: 'Transmission',
      approve: 'Validation',
      return: 'Retour pour correction',
      reject: 'Rejet'
    };

    try {
      showMessage(
        messageBox,
        labels[workflowAction] + ' de la tâche...',
        'info'
      );

      const { data, error } = await client.functions.invoke(
        'super-api',
        {
          body: {
            action: 'process_workflow_task',
            workflow_action: workflowAction,
            task_id: taskId,
            comment: comment || null
          }
        }
      );

      if (error) {
        throw new Error(await extractFunctionError(error));
      }

      if (data?.success === false) {
        throw new Error(
          data.message || 'Action refusée par le serveur.'
        );
      }

      showMessage(
        messageBox,
        data?.message || 'Opération effectuée avec succès.',
        'success'
      );

      await refreshPersonalData();

    } catch (error) {
      console.error(
        'U-MEAL PRO : traitement de tâche impossible',
        error
      );

      showMessage(
        messageBox,
        error.message || 'Impossible de traiter cette tâche.',
        'error'
      );
    }
  }

  function askForComment(title, messageBox) {
    const comment = window.prompt(title);

    if (comment === null) return null;

    if (!comment.trim()) {
      showMessage(
        messageBox,
        'Un commentaire est obligatoire.',
        'error'
      );

      return null;
    }

    return comment.trim();
  }

  // =========================================================
  // 6. DÉTAILS ET CARTES DE TÂCHES
  // =========================================================

  function renderTaskDetails(task) {
    const details = element('div', 'rp-task-details');
    details.hidden = true;

    const grid = element('div', 'rp-detail-grid');

    const values = [
      ['Identifiant', task.id],
      ['Projet', task.project_name || task.project_code || task.project_id],
      ['Type de dossier', task.work_item_type],
      ['Étape', task.step_name || task.step_code],
      ['Date de création', formatDate(task.created_at)],
      ['Dernière modification', formatDate(task.updated_at)],
      ['Échéance', formatDate(task.due_at)],
      ['Priorité', taskPriorityLabel(task.priority)]
    ];

    values.forEach(([label, value]) => {
      const item = element('div', 'rp-detail-item');

      item.append(
        element('small', '', label),
        element('strong', '', safeValue(value))
      );

      grid.appendChild(item);
    });

    details.appendChild(grid);

    if (task.task_data) {
      const dataBox = element('div', 'rp-note');

      dataBox.append(
        element('strong', '', 'Informations complémentaires'),
        element(
          'pre',
          '',
          JSON.stringify(task.task_data, null, 2)
        )
      );

      dataBox.querySelector('pre').style.cssText =
        'white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;';

      details.appendChild(dataBox);
    }

    if (task.review_comment) {
      const commentBox = element('div', 'rp-note');

      commentBox.append(
        element('strong', '', 'Dernier commentaire'),
        document.createTextNode(task.review_comment)
      );

      details.appendChild(commentBox);
    }

    return details;
  }

  function renderTaskCard(task, taskContainer, messageBox, compact) {
    const card = element('article', 'rp-task-card');

    if (isOverdue(task)) {
      card.classList.add('overdue');
    }

    card.appendChild(
      element('h4', '', task.task_title || 'Tâche sans titre')
    );

    card.appendChild(
      element(
        'p',
        '',
        task.task_description || 'Aucune description disponible.'
      )
    );

    const meta = element('div', 'rp-task-meta');

    meta.append(
      element(
        'span',
        'rp-task-tag ' + getTaskStatusClass(task.status),
        taskStatusLabel(task.status)
      ),
      element(
        'span',
        'rp-task-tag',
        'Priorité : ' + taskPriorityLabel(task.priority)
      ),
      element(
        'span',
        'rp-task-tag',
        'Échéance : ' + formatDate(task.due_at)
      )
    );

    if (isOverdue(task)) {
      meta.appendChild(
        element('span', 'rp-task-tag status-rejected', 'En retard')
      );
    }

    card.appendChild(meta);

    const details = renderTaskDetails(task);

    const actions = element('div', 'rp-task-actions');

    actions.appendChild(
      createButton(
        'Consulter les détails',
        'secondary',
        async () => {
          details.hidden = !details.hidden;
        }
      )
    );

    if (!compact) {
      if (task.status === 'assigned' || task.status === 'returned') {
        actions.appendChild(
          createButton(
            'Commencer la tâche',
            '',
            () => processMyTask(
              task.id,
              'start',
              taskContainer,
              messageBox,
              null
            )
          )
        );
      }

      if (task.status === 'in_progress') {
        actions.appendChild(
          createButton(
            'Soumettre la tâche',
            '',
            () => processMyTask(
              task.id,
              'submit',
              taskContainer,
              messageBox,
              null
            )
          )
        );
      }

      if (task.status === 'under_review') {
        actions.appendChild(
          createButton(
            'Valider',
            '',
            () => processMyTask(
              task.id,
              'approve',
              taskContainer,
              messageBox,
              null
            )
          )
        );

        if (task.can_return !== false) {
          actions.appendChild(
            createButton(
              'Retourner pour correction',
              'warning',
              async () => {
                const comment = askForComment(
                  'Indiquez le motif du retour pour correction :',
                  messageBox
                );

                if (!comment) return;

                await processMyTask(
                  task.id,
                  'return',
                  taskContainer,
                  messageBox,
                  comment
                );
              }
            )
          );
        }

        if (task.can_reject === true) {
          actions.appendChild(
            createButton(
              'Rejeter',
              'danger',
              async () => {
                const comment = askForComment(
                  'Indiquez le motif du rejet :',
                  messageBox
                );

                if (!comment) return;

                await processMyTask(
                  task.id,
                  'reject',
                  taskContainer,
                  messageBox,
                  comment
                );
              }
            )
          );
        }
      }

      if (task.status === 'submitted') {
        actions.appendChild(
          element(
            'span',
            'rp-task-tag status-submitted',
            'En attente du destinataire suivant'
          )
        );
      }

      if (['completed', 'approved'].includes(task.status)) {
        actions.appendChild(
          element(
            'span',
            'rp-task-tag status-completed',
            'Traitement terminé'
          )
        );
      }

      if (task.status === 'rejected') {
        actions.appendChild(
          element(
            'span',
            'rp-task-tag status-rejected',
            'Tâche rejetée'
          )
        );
      }

      if (task.status === 'cancelled') {
        actions.appendChild(
          element(
            'span',
            'rp-task-tag status-cancelled',
            'Tâche annulée'
          )
        );
      }
    }

    card.append(actions, details);

    return card;
  }

  // =========================================================
  // 7. CHARGEMENT DES TÂCHES PERSONNELLES
  // =========================================================

  async function loadMyWorkflowTasks() {
    const client = getSupabaseClient();
    const organizationId = getActiveOrganizationId();
    const user = getCurrentUser();

    if (!client || !organizationId || !user?.id) {
      personalTasks = [];
      return [];
    }

    const { data, error } = await client.rpc(
      'get_my_workflow_tasks',
      {
        p_organization_id: organizationId
      }
    );

    if (error) throw error;

    personalTasks = Array.isArray(data) ? data : [];

    return personalTasks;
  }

  async function refreshPersonalData() {
    const messageBox = currentRoot?.querySelector(
      '#rp-global-message'
    );

    try {
      if (messageBox) {
        showMessage(
          messageBox,
          'Actualisation de votre espace personnel...',
          'info'
        );
      }

      await loadMyWorkflowTasks();

      updateAllPersonalPanels();

      if (messageBox) {
        showMessage(
          messageBox,
          'Espace personnel actualisé.',
          'success'
        );
      }

    } catch (error) {
      console.error('U-MEAL PRO : actualisation impossible', error);

      if (messageBox) {
        showMessage(
          messageBox,
          error.message || 'Actualisation impossible.',
          'error'
        );
      }
    }
  }

  function updateAllPersonalPanels() {
    if (!currentRoot) return;

    const dashboard = currentRoot.querySelector(
      '[data-panel="personal"]'
    );

    if (dashboard?._updateDashboard) {
      dashboard._updateDashboard();
    }

    renderTaskListInExistingPanel();
    renderHistoryPanel();
    renderNotificationsPanel();
  }

  // =========================================================
  // 8. BOÎTE DE RÉCEPTION
  // =========================================================

  function renderTaskListInExistingPanel() {
    const panel = currentRoot?.querySelector(
      '[data-panel="workspace"]'
    );

    if (!panel) return;

    const taskContainer = panel.querySelector('.rp-task-list');
    const messageBox = panel.querySelector('.rp-message');

    if (!taskContainer) return;

    const search = panel.querySelector('#rp-task-search');
    const filter = panel.querySelector('#rp-task-filter');

    const query = search?.value?.trim().toLowerCase() || '';
    const selectedFilter = filter?.value || 'all';

    let tasks = [...personalTasks];

    if (selectedFilter !== 'all') {
      tasks = tasks.filter(task => {
        if (selectedFilter === 'overdue') return isOverdue(task);

        if (selectedFilter === 'pending') {
          return [
            'assigned',
            'in_progress',
            'submitted',
            'under_review',
            'returned'
          ].includes(task.status);
        }

        if (selectedFilter === 'completed') {
          return ['completed', 'approved'].includes(task.status);
        }

        return task.status === selectedFilter;
      });
    }

    if (query) {
      tasks = tasks.filter(task => {
        const content = [
          task.task_title,
          task.task_description,
          task.project_name,
          task.project_code,
          task.step_name,
          task.step_code,
          task.status
        ].join(' ').toLowerCase();

        return content.includes(query);
      });
    }

    taskContainer.replaceChildren();

    if (!tasks.length) {
      taskContainer.appendChild(
        emptyState(
          'Aucune tâche correspondante',
          'Modifiez les filtres ou actualisez votre boîte de réception.',
          '📭'
        )
      );

      if (messageBox) {
        showMessage(
          messageBox,
          'Aucune tâche ne correspond à votre recherche.',
          'info'
        );
      }

      return;
    }

    tasks.forEach(task => {
      taskContainer.appendChild(
        renderTaskCard(task, taskContainer, messageBox, false)
      );
    });

    if (messageBox) {
      showMessage(
        messageBox,
        tasks.length + ' tâche(s) affichée(s).',
        'success'
      );
    }
  }

  function renderWorkspace(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'workspace';
    panel.hidden = true;

    panel.appendChild(
      sectionHeading(
        'Ma boîte de réception',
        'Toutes les tâches qui vous sont attribuées dans l’organisation active.',
        'GESTION DES TÂCHES'
      )
    );

    const messageBox = element('div', 'rp-message info');
    messageBox.id = 'rp-workspace-message';
    messageBox.setAttribute('role', 'status');

    const toolbar = element('div', 'rp-task-toolbar');

    toolbar.appendChild(
      element('strong', '', 'Mes tâches')
    );

    toolbar.appendChild(
      createButton(
        'Actualiser',
        'secondary',
        refreshPersonalData
      )
    );

    const filters = element('div', 'rp-task-filters');

    const search = element('input', 'rp-search');
    search.id = 'rp-task-search';
    search.type = 'search';
    search.placeholder = 'Rechercher une tâche, un projet ou une étape...';

    const filter = element('select', 'rp-filter');
    filter.id = 'rp-task-filter';

    [
      ['all', 'Toutes les tâches'],
      ['pending', 'En attente'],
      ['assigned', 'Attribuées'],
      ['in_progress', 'En cours'],
      ['under_review', 'À valider'],
      ['returned', 'Retournées'],
      ['completed', 'Terminées'],
      ['overdue', 'En retard']
    ].forEach(([value, label]) => {
      addOption(filter, value, label);
    });

    search.addEventListener('input', renderTaskListInExistingPanel);
    filter.addEventListener('change', renderTaskListInExistingPanel);

    filters.append(search, filter);

    const taskContainer = element('div', 'rp-task-list');

    panel.append(
      messageBox,
      toolbar,
      filters,
      taskContainer
    );

    container.appendChild(panel);
  }

  // =========================================================
  // 9. HISTORIQUE PERSONNEL
  // =========================================================

  function renderHistoryPanel() {
    const panel = currentRoot?.querySelector(
      '[data-panel="history"]'
    );

    if (!panel) return;

    const list = panel.querySelector('.rp-history-list');

    if (!list) return;

    list.replaceChildren();

    const history = personalTasks.filter(task =>
      [
        'completed',
        'approved',
        'rejected',
        'cancelled',
        'returned'
      ].includes(task.status)
    );

    if (!history.length) {
      list.appendChild(
        emptyState(
          'Aucun historique disponible',
          'Les tâches retournées, terminées ou rejetées apparaîtront ici lorsqu’elles seront retournées par le moteur.',
          '📋'
        )
      );

      return;
    }

    history.forEach(task => {
      const item = element('article', 'rp-timeline-item');

      item.append(
        element(
          'strong',
          '',
          task.task_title || 'Tâche sans titre'
        ),
        element(
          'small',
          '',
          'Statut : ' + taskStatusLabel(task.status)
        ),
        element(
          'small',
          '',
          'Échéance : ' + formatDate(task.due_at)
        ),
        element(
          'small',
          '',
          'Dernière modification : ' + formatDate(task.updated_at)
        )
      );

      if (task.review_comment) {
        item.appendChild(
          element(
            'small',
            '',
            'Commentaire : ' + task.review_comment
          )
        );
      }

      list.appendChild(item);
    });
  }

  function renderHistory(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'history';
    panel.hidden = true;

    panel.appendChild(
      sectionHeading(
        'Mon historique de traitement',
        'Retrouvez les tâches dont le statut indique un traitement antérieur.',
        'TRAÇABILITÉ PERSONNELLE'
      )
    );

    const list = element('div', 'rp-timeline rp-history-list');

    panel.appendChild(list);

    container.appendChild(panel);
  }

  // =========================================================
  // 10. NOTIFICATIONS PERSONNELLES
  // =========================================================

  function renderNotificationsPanel() {
    const panel = currentRoot?.querySelector(
      '[data-panel="notifications"]'
    );

    if (!panel) return;

    const list = panel.querySelector('.rp-notification-list');

    if (!list) return;

    list.replaceChildren();

    const notifications = [];

    personalTasks.forEach(task => {
      if (isOverdue(task)) {
        notifications.push({
          type: 'urgent',
          title: 'Tâche en retard',
          description:
            (task.task_title || 'Tâche sans titre') +
            ' — échéance : ' + formatDate(task.due_at)
        });
      }

      if (task.status === 'assigned') {
        notifications.push({
          type: 'warning',
          title: 'Nouvelle tâche attribuée',
          description:
            task.task_title || 'Une tâche vous a été attribuée.'
        });
      }

      if (task.status === 'returned') {
        notifications.push({
          type: 'warning',
          title: 'Tâche retournée pour correction',
          description:
            task.task_title || 'Une tâche nécessite une correction.'
        });
      }

      if (task.status === 'under_review') {
        notifications.push({
          type: 'normal',
          title: 'Tâche en attente de validation',
          description:
            task.task_title || 'Une tâche attend votre décision.'
        });
      }
    });

    if (!notifications.length) {
      list.appendChild(
        emptyState(
          'Aucune notification',
          'Aucune alerte personnelle n’a été détectée à partir de vos tâches actuelles.',
          '🔔'
        )
      );

      return;
    }

    notifications.forEach(notification => {
      const item = element(
        'article',
        'rp-notification ' + notification.type
      );

      item.append(
        element('strong', '', notification.title),
        element('p', '', notification.description)
      );

      list.appendChild(item);
    });
  }

  function renderNotifications(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'notifications';
    panel.hidden = true;

    panel.appendChild(
      sectionHeading(
        'Mes notifications',
        'Alertes liées aux tâches attribuées, aux échéances et aux corrections.',
        'CENTRE DE NOTIFICATIONS'
      )
    );

    const note = element('div', 'rp-note');

    note.textContent =
      'Les alertes affichées ici sont calculées à partir des tâches récupérées depuis le moteur de workflow. Elles ne constituent pas encore des notifications push ou des messages persistés dans une table dédiée.';

    panel.appendChild(note);

    const list = element('div', 'rp-notification-list');

    panel.appendChild(list);

    container.appendChild(panel);
  }

  // =========================================================
  // 11. CATALOGUE DES RESPONSABILITÉS
  // =========================================================

  function renderResponsibilities(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'responsibilities';
    panel.hidden = true;

    panel.appendChild(
      sectionHeading(
        'Catalogue des responsabilités',
        'Consultez les fonctions et les responsabilités disponibles dans U-MEAL PRO.',
        'RÉFÉRENTIEL DES FONCTIONS'
      )
    );

    const search = element('input', 'rp-search');

    search.type = 'search';
    search.placeholder = 'Rechercher une responsabilité...';
    search.value = searchQuery;

    const grid = element('div', 'rp-role-grid');

    function drawRoles() {
      grid.replaceChildren();

      const query = search.value.trim().toLowerCase();

      const filtered = RESPONSIBILITIES.filter(role => {
        return (
          role.name.toLowerCase().includes(query) ||
          role.category.toLowerCase().includes(query) ||
          role.description.toLowerCase().includes(query)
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

      filtered.forEach(role => {
        const card = element('article', 'rp-role-card');

        card.append(
          element('h4', '', role.name),
          element('span', 'rp-task-tag', role.category),
          element('p', '', role.description)
        );

        const list = element('ul');

        role.actions.forEach(action => {
          list.appendChild(element('li', '', action));
        });

        card.appendChild(list);
        grid.appendChild(card);
      });
    }

    search.addEventListener('input', () => {
      searchQuery = search.value;
      drawRoles();
    });

    panel.append(search, grid);

    renderAssignmentManager(panel);

    container.appendChild(panel);

    drawRoles();
  }

  // =========================================================
  // 12. GESTION DES AFFECTATIONS
  // =========================================================

  async function invokeAssignmentAction(client, payload) {
    const { data, error } = await client.functions.invoke(
      'super-api',
      {
        body: {
          action: 'manage_workflow_responsibility',
          ...payload
        }
      }
    );

    if (error) {
      throw new Error(await extractFunctionError(error));
    }

    if (data?.success === false) {
      throw new Error(
        data.message || 'Opération refusée par le serveur.'
      );
    }

    return data;
  }

  async function loadAssignmentReferenceData(
    client,
    organizationId,
    roleSelect,
    memberSelect,
    projectSelect,
    messageBox
  ) {
    const [rolesResult, membersResult, projectsResult] =
      await Promise.all([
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

    if (rolesResult.error) throw rolesResult.error;
    if (membersResult.error) throw membersResult.error;
    if (projectsResult.error) throw projectsResult.error;

    (rolesResult.data || []).forEach(role => {
      addOption(roleSelect, role.code, role.name || role.code);
    });

    const members = membersResult.data || [];
    const userIds = members.map(item => item.user_id).filter(Boolean);

    let profiles = [];

    if (userIds.length) {
      const result = await client
        .from('profiles')
        .select('id,full_name')
        .in('id', userIds);

      if (result.error) throw result.error;

      profiles = result.data || [];
    }

    const profileMap = new Map(
      profiles.map(profile => [
        profile.id,
        profile.full_name || 'Utilisateur'
      ])
    );

    members.forEach(member => {
      addOption(
        memberSelect,
        member.user_id,
        (profileMap.get(member.user_id) || 'Utilisateur') +
        ' — ' + member.role
      );
    });

    (projectsResult.data || []).forEach(project => {
      addOption(
        projectSelect,
        project.id,
        project.name + (project.code ? ' (' + project.code + ')' : '')
      );
    });

    showMessage(
      messageBox,
      'Référentiels des affectations chargés.',
      'success'
    );
  }

  async function loadAssignments(
    client,
    organizationId,
    tableBody,
    messageBox
  ) {
    const result = await client
      .from('data_workflow_assignments')
      .select(
        'id,user_id,responsibility_code,responsibility_name,project_id,description,active,start_date,end_date,created_at'
      )
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (result.error) throw result.error;

    const assignments = result.data || [];

    personalAssignments = assignments;

    tableBody.replaceChildren();

    if (!assignments.length) {
      const row = element('tr');
      const cell = element(
        'td',
        '',
        'Aucune responsabilité attribuée dans cette organisation.'
      );

      cell.colSpan = 7;
      row.appendChild(cell);
      tableBody.appendChild(row);

      return;
    }

    const userIds = [
      ...new Set(assignments.map(item => item.user_id).filter(Boolean))
    ];

    const projectIds = [
      ...new Set(assignments.map(item => item.project_id).filter(Boolean))
    ];

    let profiles = [];
    let projects = [];

    if (userIds.length) {
      const response = await client
        .from('profiles')
        .select('id,full_name')
        .in('id', userIds);

      if (response.error) throw response.error;

      profiles = response.data || [];
    }

    if (projectIds.length) {
      const response = await client
        .from('projects')
        .select('id,name,code')
        .eq('organization_id', organizationId)
        .in('id', projectIds);

      if (response.error) throw response.error;

      projects = response.data || [];
    }

    const profileMap = new Map(
      profiles.map(item => [item.id, item.full_name || 'Utilisateur'])
    );

    const projectMap = new Map(
      projects.map(item => [
        item.id,
        item.name + (item.code ? ' (' + item.code + ')' : '')
      ])
    );

    assignments.forEach(assignment => {
      const row = element('tr');

      const userCell = element('td');

      userCell.append(
        element(
          'strong',
          '',
          profileMap.get(assignment.user_id) || 'Utilisateur inconnu'
        ),
        element('small', '', assignment.user_id)
      );

      const roleCell = element(
        'td',
        '',
        assignment.responsibility_name || assignment.responsibility_code
      );

      const projectCell = element(
        'td',
        '',
        assignment.project_id
          ? projectMap.get(assignment.project_id) || 'Projet non retrouvé'
          : 'Tous les projets'
      );

      const periodCell = element(
        'td',
        '',
        (assignment.start_date || 'Sans date') +
        ' → ' +
        (assignment.end_date || 'Indéterminée')
      );

      const statusCell = element('td');

      statusCell.appendChild(
        element(
          'span',
          'rp-assignment-status' + (assignment.active ? '' : ' inactive'),
          assignment.active ? 'Active' : 'Inactive'
        )
      );

      const descriptionCell = element(
        'td',
        '',
        assignment.description || '—'
      );

      const actionsCell = element('td', 'rp-assignment-actions');

      if (isPlatformSuperAdmin()) {
        actionsCell.append(
          createButton('Modifier', 'secondary', async () => {
            const description = window.prompt(
              'Nouvelle description :',
              assignment.description || ''
            );

            if (description === null) return;

            await updateAssignment(
              client,
              organizationId,
              assignment.id,
              description,
              messageBox,
              tableBody
            );
          }),

          createButton(
            assignment.active ? 'Désactiver' : 'Réactiver',
            'danger',
            async () => {
              const confirmed = window.confirm(
                assignment.active
                  ? 'Désactiver cette affectation ?'
                  : 'Réactiver cette affectation ?'
              );

              if (!confirmed) return;

              await setAssignmentActive(
                client,
                organizationId,
                assignment.id,
                !assignment.active,
                messageBox,
                tableBody
              );
            }
          )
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

  async function createAssignment(
    client,
    organizationId,
    form,
    messageBox,
    tableBody
  ) {
    const userId = form.querySelector('#rp-assignment-user').value;

    const responsibilityCode =
      form.querySelector('#rp-assignment-role').value;

    const projectId =
      form.querySelector('#rp-assignment-project').value || null;

    const startDate =
      form.querySelector('#rp-assignment-start').value || null;

    const endDate =
      form.querySelector('#rp-assignment-end').value || null;

    const description =
      form.querySelector('#rp-assignment-description').value.trim();

    if (!userId || !responsibilityCode) {
      showMessage(
        messageBox,
        'Sélectionnez un membre et une responsabilité.',
        'error'
      );
      return;
    }

    if (startDate && endDate && endDate < startDate) {
      showMessage(
        messageBox,
        'La date de fin ne peut pas précéder la date de début.',
        'error'
      );
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');

    submitButton.disabled = true;
    submitButton.textContent = 'Enregistrement...';

    try {
      const result = await invokeAssignmentAction(client, {
        operation: 'assign',
        organization_id: organizationId,
        user_id: userId,
        responsibility_code: responsibilityCode,
        project_id: projectId,
        start_date: startDate,
        end_date: endDate,
        description
      });

      showMessage(
        messageBox,
        result?.message || 'Responsabilité attribuée.',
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
      console.error('Erreur création affectation :', error);

      showMessage(
        messageBox,
        error.message || 'Impossible de créer cette affectation.',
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
      const result = await invokeAssignmentAction(client, {
        operation: 'update',
        organization_id: organizationId,
        assignment_id: assignmentId,
        description
      });

      showMessage(
        messageBox,
        result?.message || 'Affectation mise à jour.',
        'success'
      );

      await loadAssignments(
        client,
        organizationId,
        tableBody,
        messageBox
      );

    } catch (error) {
      showMessage(
        messageBox,
        error.message || 'Mise à jour impossible.',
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
      const result = await invokeAssignmentAction(client, {
        operation: 'set_active',
        organization_id: organizationId,
        assignment_id: assignmentId,
        active
      });

      showMessage(
        messageBox,
        result?.message || 'Statut de l’affectation modifié.',
        'success'
      );

      await loadAssignments(
        client,
        organizationId,
        tableBody,
        messageBox
      );

    } catch (error) {
      showMessage(
        messageBox,
        error.message || 'Modification du statut impossible.',
        'error'
      );
    }
  }

  function renderAssignmentManager(panel) {
    const section = element('section', 'rp-assignment-panel');

    section.appendChild(
      sectionHeading(
        'Gestion des affectations',
        'Attribuez une responsabilité à un membre de l’organisation active.',
        'ADMINISTRATION DES RESPONSABILITÉS'
      )
    );

    const messageBox = element('div', 'rp-message info');
    messageBox.setAttribute('role', 'status');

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
          'Le client Supabase du système est inaccessible.',
          '⚠️'
        )
      );

      panel.appendChild(section);
      return;
    }

    const toolbar = element('div', 'rp-assignment-toolbar');

    toolbar.appendChild(
      element('strong', '', 'Organisation active : ' + organizationId)
    );

    const tableBody = element('tbody');

    toolbar.appendChild(
      createButton(
        'Actualiser',
        'secondary',
        async () => {
          try {
            await loadAssignments(
              client,
              organizationId,
              tableBody,
              messageBox
            );

            showMessage(
              messageBox,
              'Liste des affectations actualisée.',
              'success'
            );

          } catch (error) {
            showMessage(
              messageBox,
              error.message || 'Actualisation impossible.',
              'error'
            );
          }
        }
      )
    );

    section.appendChild(toolbar);

    if (isPlatformSuperAdmin()) {
      const form = element('form', 'rp-assignment-form');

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
        'Précisions sur la mission ou les responsabilités...';

      const submitButton = element(
        'button',
        'rp-button',
        'Attribuer la responsabilité'
      );

      submitButton.type = 'submit';

      form.append(
        createFormField('Membre de l’organisation', memberSelect, true),
        createFormField('Responsabilité', roleSelect, true),
        createFormField('Projet concerné', projectSelect),
        createFormField('Date de début', startInput),
        createFormField('Date de fin', endInput),
        createFormField('Description / mission', descriptionInput)
      );

      const actions = element('div', 'rp-form-actions');

      actions.appendChild(submitButton);
      form.appendChild(actions);

      section.appendChild(form);

      loadAssignmentReferenceData(
        client,
        organizationId,
        roleSelect,
        memberSelect,
        projectSelect,
        messageBox
      ).catch(error => {
        console.error(
          'Chargement des références impossible :',
          error
        );

        showMessage(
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
          'Vous pouvez consulter les affectations de cette organisation. La création et la modification sont réservées aux administrateurs autorisés.'
        )
      );
    }

    const tableWrap = element('div', 'rp-assignment-table-wrap');
    const table = element('table', 'rp-assignment-table');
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
      headerRow.appendChild(element('th', '', label));
    });

    thead.appendChild(headerRow);
    table.append(thead, tableBody);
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
        'Chargement des affectations impossible :',
        error
      );

      tableBody.replaceChildren();

      const row = element('tr');
      const cell = element(
        'td',
        '',
        error.message || 'Impossible de charger les affectations.'
      );

      cell.colSpan = 7;
      row.appendChild(cell);
      tableBody.appendChild(row);

      showMessage(
        messageBox,
        error.message || 'Erreur de chargement.',
        'error'
      );
    });
  }

  // =========================================================
  // 13. SCHÉMA VISUEL DU CIRCUIT DE VALIDATION
  // =========================================================

  function renderWorkflow(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'workflow';
    panel.hidden = true;

    panel.appendChild(
      sectionHeading(
        'Circuit de travail et de validation',
        'Représentation du cheminement des données depuis leur collecte jusqu’à leur validation finale.',
        'PROCESSUS DE TRAVAIL MEAL'
      )
    );

    panel.appendChild(
      element(
        'div',
        'rp-note',
        'Chaque étape possède un responsable, une tâche et une décision. La transmission d’un dossier ne signifie pas automatiquement sa validation.'
      )
    );

    const steps = [
      [
        '01',
        'Collecte des données',
        'L’enquêteur ou collecteur réalise la collecte et vérifie les formulaires.'
      ],
      [
        '02',
        'Soumission des données',
        'Le collecteur transmet les informations au circuit de traitement.'
      ],
      [
        '03',
        'Réception et affectation',
        'Le destinataire reçoit une tâche dans sa boîte de réception personnelle.'
      ],
      [
        '04',
        'Supervision terrain',
        'Le superviseur examine les informations et signale les anomalies.'
      ],
      [
        '05',
        'Contrôle qualité',
        'Le contrôleur des données ou le Responsable MEAL vérifie la qualité.'
      ],
      [
        '06',
        'Examen et correction',
        'Les informations non conformes peuvent être retournées pour correction.'
      ],
      [
        '07',
        'Validation',
        'La personne habilitée prend la décision finale conformément aux autorisations.'
      ],
      [
        '08',
        'Archivage et exploitation',
        'Les informations validées sont conservées pour analyse et reporting.'
      ]
    ];

    const map = element('div', 'rp-workflow-map');

    steps.forEach((step, index) => {
      const node = element('article', 'rp-workflow-node');

      node.append(
        element('span', 'rp-workflow-number', step[0]),
        (() => {
          const content = element('div');

          content.append(
            element('strong', '', step[1]),
            element('small', '', step[2])
          );

          return content;
        })()
      );

      map.appendChild(node);

      if (index === 5) {
        const branches = element('div', 'rp-workflow-branches');

        branches.append(
          element(
            'div',
            'rp-workflow-branch',
            '↩ Retour pour correction'
          ),
          element(
            'div',
            'rp-workflow-branch success',
            '✓ Validation autorisée'
          )
        );

        map.appendChild(branches);
      }

      if (index < steps.length - 1) {
        map.appendChild(
          element('div', 'rp-workflow-arrow', '↓')
        );
      }
    });

    panel.appendChild(map);

    panel.appendChild(
      sectionHeading(
        'Règles de traitement',
        'Les décisions dépendent de la configuration du workflow et des autorisations du responsable.'
      )
    );

    const rules = element('div', 'rp-role-grid');

    [
      [
        'Commencer',
        'Une tâche attribuée ou retournée peut être démarrée.'
      ],
      [
        'Soumettre',
        'Une tâche en cours peut être transmise au destinataire suivant.'
      ],
      [
        'Valider',
        'Une tâche en attente de revue peut être approuvée par le responsable autorisé.'
      ],
      [
        'Retourner',
        'Une tâche peut être renvoyée pour correction si cette possibilité est autorisée.'
      ]
    ].forEach(([title, description]) => {
      const card = element('article', 'rp-role-card');

      card.append(
        element('h4', '', title),
        element('p', '', description)
      );

      rules.appendChild(card);
    });

    panel.appendChild(rules);

    const note = element('div', 'rp-note');

    note.append(
      element('strong', '', 'Traçabilité et responsabilité'),
      document.createTextNode(
        'Chaque transmission, validation, correction ou rejet doit être traité par le moteur de workflow. Les droits de décision sont déterminés par les règles du circuit et les autorisations du serveur.'
      )
    );

    panel.appendChild(note);

    const technicalNote = element('div', 'rp-message info');

    technicalNote.textContent =
      'Le schéma présente le processus de référence. Les étapes réellement exécutées dépendent du modèle de workflow configuré pour le projet.';

    panel.appendChild(technicalNote);

    container.appendChild(panel);
  }

  // =========================================================
  // 14. RENDU PRINCIPAL
  // =========================================================

  function render(container) {
    if (!container) {
      console.error(
        'U-MEAL PRO : conteneur du module absent.'
      );
      return;
    }

    injectStyles();

    const root = element('div', 'rp-container');

    currentRoot = root;

    renderHero(root);
    renderProfile(root);

    const globalMessage = element('div', 'rp-message info');

    globalMessage.id = 'rp-global-message';
    globalMessage.setAttribute('role', 'status');

    root.appendChild(globalMessage);

    renderNavigation(root);

    renderPersonalDashboard(root);
    renderWorkspace(root);
    renderNotifications(root);
    renderHistory(root);
    renderResponsibilities(root);
    renderWorkflow(root);

    root.appendChild(
      element(
        'div',
        'rp-version',
        'U-MEAL PRO — Espace personnel — Version ' + VERSION
      )
    );

    container.replaceChildren(root);

    setActiveTab(activeTab, root);

    refreshPersonalData();
  }

  // =========================================================
  // 15. ENREGISTREMENT DU MODULE
  // =========================================================

  UM.pages = UM.pages || {};

  UM.pages.responsabilites = {
    title: 'Responsabilités et espace personnel',
    render: render
  };

  UM.responsibilityCatalog = RESPONSIBILITIES.map(item => ({
    ...item,
    actions: [...item.actions]
  }));

  console.info(
    'U-MEAL PRO : module Responsabilités v' +
    VERSION +
    ' chargé.'
  );

})();
