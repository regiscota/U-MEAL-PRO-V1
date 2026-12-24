
  

/* ============================================================
   U-MEAL PRO
   MODULE : RESPONSABILITÉS ET ESPACE PERSONNEL
   VERSION : 1.4.0

   FONCTIONS :
   1. Profil personnel
   2. Tableau de bord
   3. Boîte de réception personnelle
   4. Consultation des tâches du workflow
   5. Démarrage, soumission et validation des tâches
   6. Retour pour correction et rejet autorisé
   7. Catalogue des responsabilités
   8. Gestion des affectations
   9. Circuit de transmission et validation
   10. Isolation par organisation active

   SUPABASE :
   - data_workflow_tasks
   - data_workflow_assignments
   - data_workflow_assignment_history
   - data_workflow_responsibility_roles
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

  const VERSION = '1.4.0';

  const COLORS = {
    green: '#356B35',
    brown: '#79502F',
    burgundy: '#713C45',
    blue: '#3478A5',
    orange: '#D97706',
    red: '#B42318',
    text: '#263238',
    muted: '#667085',
    border: '#E2E8F0',
    background: '#F7F9F7'
  };

  let activeTab = 'overview';
  let searchQuery = '';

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

  function injectStyles() {
    if (document.getElementById('rp-module-styles-v140')) {
      return;
    }

    const style = element('style');
    style.id = 'rp-module-styles-v140';

    style.textContent = `
      .rp-container {
        color:${COLORS.text};
        width:100%;
        box-sizing:border-box;
      }
      .rp-container * { box-sizing:border-box; }
      .rp-hero {
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:20px;
        padding:26px;
        margin-bottom:20px;
        border-radius:16px;
        color:white;
        background:linear-gradient(120deg,${COLORS.green},#244B2B);
      }
      .rp-hero h2 { margin:8px 0; font-size:24px; }
      .rp-hero p { margin:0; opacity:.9; line-height:1.6; }
      .rp-hero-label { font-size:11px; font-weight:800; letter-spacing:1px; }
      .rp-hero-symbol { font-size:48px; }
      .rp-profile {
        display:flex; flex-wrap:wrap; gap:16px;
        align-items:center; padding:16px; margin-bottom:18px;
        border:1px solid ${COLORS.border};
        border-radius:12px; background:white;
      }
      .rp-avatar {
        width:48px; height:48px; border-radius:50%;
        display:grid; place-items:center; color:white;
        background:${COLORS.green}; font-size:20px;
      }
      .rp-profile-info { flex:1; min-width:180px; }
      .rp-profile-info strong,.rp-profile-info small { display:block; }
      .rp-profile-info small { margin-top:4px; color:${COLORS.muted}; }
      .rp-navigation { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:18px; }
      .rp-tab {
        padding:10px 15px; border:1px solid ${COLORS.border};
        border-radius:9px; background:white; color:${COLORS.text};
        cursor:pointer; font-weight:700;
      }
      .rp-tab.active {
        background:${COLORS.green}; border-color:${COLORS.green}; color:white;
      }
      .rp-panel {
        padding:20px; border:1px solid ${COLORS.border};
        border-radius:14px; background:white; margin-bottom:18px;
      }
      .rp-section-heading { margin-bottom:18px; }
      .rp-section-heading h3 { margin:5px 0; font-size:19px; }
      .rp-section-heading p { color:${COLORS.muted}; margin:5px 0; line-height:1.5; }
      .rp-eyebrow { color:${COLORS.green}; font-size:10px; font-weight:800; letter-spacing:1px; }
      .rp-stats {
        display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr));
        gap:12px; margin-bottom:20px;
      }
      .rp-stat {
        padding:17px; border:1px solid ${COLORS.border};
        border-radius:12px; background:#fff;
      }
      .rp-stat strong { display:block; font-size:25px; color:${COLORS.green}; }
      .rp-stat span { display:block; margin-top:5px; color:${COLORS.muted}; font-size:13px; }
      .rp-button {
        padding:10px 14px; border:0; border-radius:8px;
        background:${COLORS.green}; color:white; font-weight:700; cursor:pointer;
      }
      .rp-button.secondary { background:#EEF2EF; color:${COLORS.text}; }
      .rp-button.danger { background:${COLORS.red}; }
      .rp-button:disabled { opacity:.55; cursor:not-allowed; }
      .rp-shortcuts,.rp-task-actions {
        display:flex; flex-wrap:wrap; gap:9px;
      }
      .rp-task-list { display:grid; gap:12px; margin-top:15px; }
      .rp-task-card {
        padding:17px; border:1px solid ${COLORS.border};
        border-left:4px solid ${COLORS.green};
        border-radius:11px; background:white;
      }
      .rp-task-card h4 { margin:0 0 8px; font-size:16px; }
      .rp-task-card p { color:${COLORS.muted}; line-height:1.5; }
      .rp-task-meta { display:flex; flex-wrap:wrap; gap:8px; margin:12px 0; }
      .rp-task-tag {
        padding:5px 9px; border-radius:20px;
        background:#EEF2EF; font-size:12px;
      }
      .rp-task-actions { margin-top:12px; }
      .rp-message {
        padding:10px 13px; margin:12px 0;
        border-radius:8px; font-size:13px;
      }
      .rp-message.info { background:#EDF4F8; color:#24516B; }
      .rp-message.success { background:#EAF5EC; color:#276238; }
      .rp-message.error { background:#FDECEC; color:#9B2424; }
      .rp-empty {
        padding:30px 15px; text-align:center;
        border:1px dashed ${COLORS.border};
        border-radius:12px; background:${COLORS.background};
      }
      .rp-empty-icon { font-size:30px; margin-bottom:10px; }
      .rp-empty p { color:${COLORS.muted}; }
      .rp-role-grid {
        display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr));
        gap:12px;
      }
      .rp-role-card { padding:15px; border:1px solid ${COLORS.border}; border-radius:10px; }
      .rp-role-card h4 { margin:0 0 7px; }
      .rp-role-card p { color:${COLORS.muted}; font-size:13px; line-height:1.5; }
      .rp-role-card ul { padding-left:18px; font-size:13px; }
      .rp-assignment-panel { margin-top:25px; }
      .rp-assignment-form {
        display:grid; grid-template-columns:repeat(auto-fit,minmax(210px,1fr));
        gap:12px; padding:16px; border:1px solid ${COLORS.border};
        border-radius:12px; margin:15px 0;
      }
      .rp-form-field { display:flex; flex-direction:column; gap:6px; font-size:13px; font-weight:700; }
      .rp-form-field input,.rp-form-field select,.rp-form-field textarea {
        width:100%; min-height:40px; padding:9px;
        border:1px solid #CBD5D0; border-radius:7px;
        background:white; font:inherit;
      }
      .rp-form-field textarea { min-height:75px; }
      .rp-form-actions { display:flex; align-items:end; }
      .rp-assignment-toolbar {
        display:flex; justify-content:space-between;
        align-items:center; flex-wrap:wrap; gap:10px; margin:12px 0;
      }
      .rp-assignment-table-wrap { width:100%; overflow-x:auto; margin-top:15px; }
      .rp-assignment-table { width:100%; border-collapse:collapse; font-size:13px; }
      .rp-assignment-table th,.rp-assignment-table td {
        padding:10px; text-align:left;
        border-bottom:1px solid ${COLORS.border}; vertical-align:top;
      }
      .rp-assignment-table th { background:${COLORS.background}; }
      .rp-assignment-table small { display:block; color:${COLORS.muted}; margin-top:4px; }
      .rp-assignment-status { color:${COLORS.green}; font-weight:800; }
      .rp-assignment-status.inactive { color:${COLORS.red}; }
      .rp-assignment-actions { display:flex; flex-wrap:wrap; gap:5px; }
      .rp-assignment-actions button { font-size:11px; padding:7px; }
      .rp-note {
        padding:14px; margin:15px 0;
        border-left:4px solid ${COLORS.green};
        background:#F1F6F1; line-height:1.6; font-size:13px;
      }
      .rp-note strong { display:block; margin-bottom:5px; }
      .rp-workflow-steps {
        display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr));
        gap:12px;
      }
      .rp-workflow-step {
        padding:15px; border:1px solid ${COLORS.border}; border-radius:10px;
      }
      .rp-workflow-step strong { color:${COLORS.green}; display:block; margin-bottom:8px; }
      .rp-version { padding:12px; text-align:center; color:${COLORS.muted}; font-size:11px; }
      @media(max-width:600px) {
        .rp-hero { padding:18px; }
        .rp-hero h2 { font-size:19px; }
        .rp-hero-symbol { font-size:34px; }
        .rp-panel { padding:13px; }
      }
    `;

    document.head.appendChild(style);
  }

  // =========================================================
  // 2. PROFIL
  // =========================================================

  function renderProfile(container) {
    const user = getCurrentUser() || {};
    const organization = getActiveOrganization() || {};

    const profile = element('section', 'rp-profile');

    const avatar = element(
      'div',
      'rp-avatar',
      (user.full_name || user.email || 'U').charAt(0).toUpperCase()
    );

    const info = element('div', 'rp-profile-info');

    info.append(
      element('strong', '', user.full_name || user.email || 'Utilisateur'),
      element('small', '', user.email || 'Adresse électronique non disponible'),
      element(
        'small',
        '',
        'Organisation active : ' +
        (organization.name || organization.nom || 'Non sélectionnée')
      ),
      element('small', '', 'Rôle plateforme : ' + (user.global_role || 'Utilisateur'))
    );

    profile.append(avatar, info);
    container.appendChild(profile);
  }

  // =========================================================
  // 3. NAVIGATION
  // =========================================================

  function setActiveTab(tab, root) {
    activeTab = tab;

    root.querySelectorAll('.rp-tab').forEach(button => {
      button.classList.toggle('active', button.dataset.tab === tab);
    });

    root.querySelectorAll('[data-panel]').forEach(panel => {
      panel.hidden = panel.dataset.panel !== tab;
    });
  }

  function renderNavigation(root) {
    const nav = element('nav', 'rp-navigation');

    const tabs = [
      ['overview', 'Tableau de bord'],
      ['workspace', 'Ma boîte de réception'],
      ['responsibilities', 'Responsabilités'],
      ['workflow', 'Circuit de validation']
    ];

    tabs.forEach(([code, label]) => {
      const button = element('button', 'rp-tab', label);

      button.type = 'button';
      button.dataset.tab = code;

      button.addEventListener('click', () => setActiveTab(code, root));

      nav.appendChild(button);
    });

    root.appendChild(nav);
  }

  // =========================================================
  // 4. TABLEAU DE BORD
  // =========================================================

  function renderOverview(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'overview';
    panel.hidden = false;

    panel.appendChild(
      sectionHeading(
        'Tableau de bord personnel',
        'Accédez à vos responsabilités, affectations et tâches.',
        'MON ACTIVITÉ'
      )
    );

    const stats = element('div', 'rp-stats');

    [
      ['—', 'Responsabilités attribuées'],
      ['—', 'Affectations actives'],
      ['—', 'Tâches personnelles'],
      ['—', 'Tâches terminées']
    ].forEach(([value, label]) => {
      const card = element('div', 'rp-stat');
      card.append(
        element('strong', '', value),
        element('span', '', label)
      );
      stats.appendChild(card);
    });

    panel.appendChild(stats);

    panel.appendChild(
      sectionHeading('Accès rapide', 'Choisissez l’espace de travail à consulter.')
    );

    const shortcuts = element('div', 'rp-shortcuts');

    shortcuts.append(
      createButton('Ma boîte de réception', '', () => {
        setActiveTab('workspace', container.closest('.rp-container'));
      }),
      createButton('Mes responsabilités', 'secondary', () => {
        setActiveTab('responsibilities', container.closest('.rp-container'));
      }),
      createButton('Circuit de validation', 'secondary', () => {
        setActiveTab('workflow', container.closest('.rp-container'));
      })
    );

    panel.appendChild(shortcuts);
    container.appendChild(panel);
  }

  // =========================================================
  // 5. BOÎTE DE RÉCEPTION PERSONNELLE
  // =========================================================

  function taskStatusLabel(status) {
    const labels = {
      assigned: 'Attribuée',
      in_progress: 'En cours',
      submitted: 'Transmise',
      under_review: 'En attente de validation',
      completed: 'Terminée',
      approved: 'Validée',
      rejected: 'Rejetée',
      returned: 'Retournée',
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

  function formatDate(value) {
    if (!value) return 'Non définie';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return 'Non définie';

    return date.toLocaleString('fr-FR');
  }

  async function extractFunctionError(error) {
    if (error?.context && typeof error.context.json === 'function') {
      try {
        const body = await error.context.json();

        return body?.message ||
          body?.error ||
          body?.details ||
          error.message;
      } catch (_) {
        // Le corps de réponse n'est pas nécessairement du JSON.
      }
    }

    return error?.message || 'Erreur inconnue lors de l’appel à super-api.';
  }

  async function processMyTask(
    taskId,
    workflowAction,
    taskContainer,
    messageBox,
    comment = null
  ) {
    const client = getSupabaseClient();

    if (!client) {
      showMessage(messageBox, 'Connexion Supabase indisponible.', 'error');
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
      showMessage(messageBox, 'Action de workflow non reconnue.', 'error');
      return;
    }

    if (
      (workflowAction === 'return' || workflowAction === 'reject') &&
      (!comment || !comment.trim())
    ) {
      showMessage(
        messageBox,
        'Un commentaire est obligatoire pour cette action.',
        'error'
      );
      return;
    }

    const actionLabels = {
      start: 'Démarrage',
      submit: 'Transmission',
      approve: 'Validation',
      return: 'Retour pour correction',
      reject: 'Rejet'
    };

    try {
      showMessage(
        messageBox,
        actionLabels[workflowAction] + ' de la tâche...',
        'info'
      );

      const { data, error } = await client.functions.invoke(
        'super-api',
        {
          body: {
            action: 'process_workflow_task',
            workflow_action: workflowAction,
            task_id: taskId,
            comment: comment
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

      await loadMyWorkflowTasks(taskContainer, messageBox);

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

  function renderTaskCard(task, taskContainer, messageBox) {
    const card = element('article', 'rp-task-card');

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
        'rp-task-tag',
        'Statut : ' + taskStatusLabel(task.status)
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

    card.appendChild(meta);

    if (task.review_comment) {
      const commentBox = element('div', 'rp-note');

      commentBox.append(
        element('strong', '', 'Commentaire de traitement'),
        document.createTextNode(task.review_comment)
      );

      card.appendChild(commentBox);
    }

    const actions = element('div', 'rp-task-actions');

    // Démarrage : uniquement pour une tâche attribuée ou retournée.
    if (task.status === 'assigned' || task.status === 'returned') {
      actions.appendChild(
        createButton('Commencer la tâche', '', () =>
          processMyTask(
            task.id,
            'start',
            taskContainer,
            messageBox
          )
        )
      );
    }

    // Soumission : uniquement pour une tâche en cours.
    if (task.status === 'in_progress') {
      actions.appendChild(
        createButton('Soumettre la tâche', '', () =>
          processMyTask(
            task.id,
            'submit',
            taskContainer,
            messageBox
          )
        )
      );
    }

    // Validation : tâche en cours de revue.
    if (task.status === 'under_review') {
      actions.appendChild(
        createButton('Approuver', '', () =>
          processMyTask(
            task.id,
            'approve',
            taskContainer,
            messageBox
          )
        )
      );

      // Si le champ est absent du RPC, le retour reste proposé.
      // Si le champ vaut false, le bouton est masqué.
      const canReturn = task.can_return !== false;

      if (canReturn) {
        actions.appendChild(
          createButton('Retourner pour correction', 'secondary', () => {
            const comment = window.prompt(
              'Indiquez le motif du retour pour correction :'
            );

            if (comment === null) return;

            if (!comment.trim()) {
              showMessage(
                messageBox,
                'Le commentaire est obligatoire pour retourner une tâche.',
                'error'
              );
              return;
            }

            processMyTask(
              task.id,
              'return',
              taskContainer,
              messageBox,
              comment.trim()
            );
          })
        );
      }

      // Le rejet n'est proposé que si le moteur l'autorise explicitement.
      if (task.can_reject === true) {
        actions.appendChild(
          createButton('Rejeter', 'danger', () => {
            const comment = window.prompt(
              'Indiquez le motif du rejet :'
            );

            if (comment === null) return;

            if (!comment.trim()) {
              showMessage(
                messageBox,
                'Le commentaire est obligatoire pour rejeter une tâche.',
                'error'
              );
              return;
            }

            processMyTask(
              task.id,
              'reject',
              taskContainer,
              messageBox,
              comment.trim()
            );
          })
        );
      }
    }

    if (task.status === 'submitted') {
      actions.appendChild(
        element(
          'span',
          'rp-task-tag',
          'En attente du traitement par le destinataire suivant'
        )
      );
    }

    if (task.status === 'completed') {
      actions.appendChild(
        element('span', 'rp-task-tag', 'Traitement terminé')
      );
    }

    if (task.status === 'rejected') {
      actions.appendChild(
        element('span', 'rp-task-tag', 'Tâche rejetée')
      );
    }

    if (task.status === 'cancelled') {
      actions.appendChild(
        element('span', 'rp-task-tag', 'Tâche annulée')
      );
    }

    if (!actions.children.length) {
      actions.appendChild(
        element(
          'span',
          'rp-task-tag',
          'Aucune action disponible pour ce statut'
        )
      );
    }

    card.appendChild(actions);

    return card;
  }

  async function loadMyWorkflowTasks(taskContainer, messageBox) {
    const client = getSupabaseClient();
    const organizationId = getActiveOrganizationId();
    const user = getCurrentUser();

    if (!client || !organizationId || !user?.id) {
      taskContainer.replaceChildren();

      taskContainer.appendChild(
        emptyState(
          'Espace indisponible',
          'Vérifiez votre connexion et sélectionnez une organisation active.',
          '⚠️'
        )
      );

      showMessage(
        messageBox,
        'Utilisateur, organisation ou connexion indisponible.',
        'error'
      );

      return;
    }

    showMessage(
      messageBox,
      'Chargement de votre boîte de réception...',
      'info'
    );

    try {
      const { data, error } = await client.rpc(
        'get_my_workflow_tasks',
        {
          p_organization_id: organizationId
        }
      );

      if (error) throw error;

      const tasks = Array.isArray(data) ? data : [];

      taskContainer.replaceChildren();

      if (!tasks.length) {
        taskContainer.appendChild(
          emptyState(
            'Boîte de réception vide',
            'Aucune tâche ne vous est actuellement attribuée dans cette organisation.',
            '📥'
          )
        );

        showMessage(
          messageBox,
          'Aucune tâche personnelle disponible.',
          'info'
        );

        return;
      }

      tasks.forEach(task => {
        taskContainer.appendChild(
          renderTaskCard(task, taskContainer, messageBox)
        );
      });

      showMessage(
        messageBox,
        tasks.length + ' tâche(s) personnelle(s) chargée(s).',
        'success'
      );

    } catch (error) {
      console.error(
        'U-MEAL PRO : erreur de chargement des tâches',
        error
      );

      taskContainer.replaceChildren();

      taskContainer.appendChild(
        emptyState(
          'Chargement impossible',
          error.message || 'Une erreur est survenue.',
          '⚠️'
        )
      );

      showMessage(
        messageBox,
        error.message || 'Erreur de chargement.',
        'error'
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
        'Consultez les tâches qui vous sont personnellement attribuées dans l’organisation active.',
        'ESPACE PERSONNEL'
      )
    );

    const messageBox = element('div', 'rp-message info');
    messageBox.setAttribute('role', 'status');

    const toolbar = element('div', 'rp-assignment-toolbar');

    toolbar.appendChild(
      element('strong', '', 'Tâches qui me sont attribuées')
    );

    const taskContainer = element('div', 'rp-task-list');

    toolbar.appendChild(
      createButton('Actualiser', 'secondary', () =>
        loadMyWorkflowTasks(taskContainer, messageBox)
      )
    );

    panel.append(messageBox, toolbar, taskContainer);

    container.appendChild(panel);

    loadMyWorkflowTasks(taskContainer, messageBox);
  }

  // =========================================================
  // 6. CATALOGUE DES RESPONSABILITÉS
  // =========================================================

  function renderResponsibilities(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'responsibilities';
    panel.hidden = true;

    panel.appendChild(
      sectionHeading(
        'Catalogue des responsabilités',
        'Consultez les rôles disponibles dans le système U-MEAL PRO.',
        'RÉFÉRENTIEL DES FONCTIONS'
      )
    );

    const search = element('input', 'rp-search');

    search.type = 'search';
    search.placeholder = 'Rechercher une responsabilité...';
    search.value = searchQuery;

    search.style.cssText =
      'width:100%;padding:11px;border:1px solid #CBD5D0;border-radius:8px;margin-bottom:15px;';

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
  // 7. GESTION DES AFFECTATIONS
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

    if (error) throw error;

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

    const refreshButton = createButton(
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
    );

    toolbar.appendChild(refreshButton);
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
        console.error('Chargement des références impossible :', error);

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
      console.error('Chargement des affectations impossible :', error);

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
  // 8. CIRCUIT DE VALIDATION
  // =========================================================

  function renderWorkflow(container) {
    const panel = element('section', 'rp-panel');

    panel.dataset.panel = 'workflow';
    panel.hidden = true;

    panel.appendChild(
      sectionHeading(
        'Circuit de transmission et de validation des données',
        'Cheminement des données depuis leur collecte jusqu’à leur validation et leur archivage.',
        'PROCESSUS MEAL'
      )
    );

    panel.appendChild(
      element(
        'div',
        'rp-note',
        'Le Responsable MEAL est le destinataire principal des données soumises. Un superviseur peut intervenir si le circuit du projet prévoit cette étape.'
      )
    );

    const steps = [
      {
        number: '01',
        title: 'Collecte',
        description: 'L’enquêteur collecte les données et vérifie les formulaires.'
      },
      {
        number: '02',
        title: 'Transmission',
        description: 'L’enquêteur soumet les données au circuit de traitement.'
      },
      {
        number: '03',
        title: 'Réception',
        description: 'Le destinataire reçoit la tâche dans sa boîte de réception.'
      },
      {
        number: '04',
        title: 'Supervision',
        description: 'Un superviseur vérifie les données si cette étape est requise.'
      },
      {
        number: '05',
        title: 'Contrôle qualité',
        description: 'Le contrôleur ou Responsable MEAL vérifie la complétude et la cohérence.'
      },
      {
        number: '06',
        title: 'Correction',
        description: 'Les données non conformes peuvent être retournées pour correction.'
      },
      {
        number: '07',
        title: 'Validation',
        description: 'La personne autorisée prend la décision de validation.'
      },
      {
        number: '08',
        title: 'Archivage',
        description: 'Les données validées sont conservées avec leur historique.'
      }
    ];

    const grid = element('div', 'rp-workflow-steps');

    steps.forEach(step => {
      const card = element('article', 'rp-workflow-step');

      card.append(
        element('strong', '', step.number + ' — ' + step.title),
        element('p', '', step.description)
      );

      grid.appendChild(card);
    });

    panel.appendChild(grid);

    const note = element('div', 'rp-note');

    note.append(
      element('strong', '', 'Règle fondamentale de traçabilité'),
      document.createTextNode(
        'La transmission, la réception, le contrôle, la correction et la validation sont des opérations distinctes. Une transmission ne signifie pas que les données sont validées.'
      )
    );

    panel.appendChild(note);

    const warning = element('div', 'rp-note');

    warning.style.borderLeftColor = COLORS.blue;
    warning.style.background = '#EDF4F8';

    warning.append(
      element('strong', '', 'État du circuit'),
      document.createTextNode(
        'Le traitement des tâches personnelles est connecté au moteur super-api. Les décisions de contrôle, de retour et de validation respectent les actions et autorisations configurées dans le moteur de workflow.'
      )
    );

    panel.appendChild(warning);

    container.appendChild(panel);
  }

  // =========================================================
  // 9. RENDU PRINCIPAL
  // =========================================================

  function render(container) {
    if (!container) {
      console.error('U-MEAL PRO : conteneur du module absent.');
      return;
    }

    injectStyles();

    const root = element('div', 'rp-container');

    const hero = element('section', 'rp-hero');
    const heroContent = element('div', '');

    heroContent.append(
      element('span', 'rp-hero-label', 'U-MEAL PRO • ESPACE PERSONNEL'),
      element('h2', '', 'Responsabilités et espace personnel'),
      element(
        'p',
        '',
        'Retrouvez vos fonctions, vos affectations et les tâches qui vous sont confiées.'
      )
    );

    hero.append(
      heroContent,
      element('div', 'rp-hero-symbol', '👤')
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
        'U-MEAL PRO — Espace personnel — Version ' + VERSION
      )
    );

    container.replaceChildren(root);

    setActiveTab(activeTab, root);
  }

  // =========================================================
  // 10. ENREGISTREMENT DU MODULE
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
