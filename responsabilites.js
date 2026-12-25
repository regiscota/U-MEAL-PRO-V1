/* =========================================================
   U-MEAL PRO V1
   MODULE RESPONSABILITES ET MISSIONS DE TERRAIN
   VERSION 1.3.0
   ========================================================= */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error('U-MEAL PRO : moteur indisponible.');
    return;
  }

  const VERSION = '1.3.0';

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
  let missionCache = [];

  const RESPONSIBILITIES = [
    {
      code: 'collector',
      title: 'Agent de collecte',
      icon: '📝',
      category: 'Collecte',
      mission: 'Collecter les informations auprès des bénéficiaires et communautés.',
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
      mission: 'Contrôler la cohérence et la complétude des données.',
      actions: [
        'Examiner les données reçues',
        'Identifier les incohérences',
        'Signaler les erreurs',
        'Demander des corrections'
      ]
    },
    {
      code: 'field_officer',
      title: 'Agent de terrain',
      icon: '🚶',
      category: 'Terrain',
      mission: 'Mettre en œuvre les activités sur les sites attribués.',
      actions: [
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
      mission: 'Encadrer les équipes et vérifier les activités.',
      actions: [
        'Suivre les équipes',
        'Contrôler les activités',
        'Formuler des observations',
        'Transmettre les rapports'
      ]
    },
    {
      code: 'data_manager',
      title: 'Gestionnaire des données',
      icon: '🗂️',
      category: 'Données',
      mission: 'Organiser et assurer la traçabilité des données.',
      actions: [
        'Organiser les données',
        'Contrôler les imports',
        'Suivre les versions',
        'Préparer les jeux de données'
      ]
    },
    {
      code: 'meal_manager',
      title: 'Responsable MEAL',
      icon: '📊',
      category: 'Suivi-évaluation',
      mission: 'Piloter le suivi-évaluation, la redevabilité et l’apprentissage.',
      actions: [
        'Recevoir les données transmises',
        'Contrôler la qualité',
        'Examiner les résultats',
        'Demander des corrections',
        'Valider les données',
        'Produire les rapports MEAL'
      ]
    },
    {
      code: 'project_coordinator',
      title: 'Coordonnateur de projet',
      icon: '🎯',
      category: 'Coordination',
      mission: 'Coordonner les équipes et les interventions du projet.',
      actions: [
        'Suivre le plan de travail',
        'Coordonner les équipes',
        'Examiner les rapports',
        'Suivre les échéances'
      ]
    },
    {
      code: 'project_manager',
      title: 'Responsable de projet',
      icon: '📁',
      category: 'Gestion',
      mission: 'Assurer la gestion opérationnelle du projet.',
      actions: [
        'Suivre les activités',
        'Superviser les équipes',
        'Examiner les résultats',
        'Suivre les livrables'
      ]
    },
    {
      code: 'viewer',
      title: 'Consultant',
      icon: '👁️',
      category: 'Consultation',
      mission: 'Consulter les informations autorisées.',
      actions: [
        'Consulter les informations',
        'Consulter les rapports',
        'Consulter les résultats'
      ]
    },
    {
      code: 'workflow_manager',
      title: 'Gestionnaire des circuits',
      icon: '🔄',
      category: 'Workflow',
      mission: 'Organiser les étapes de traitement et de validation.',
      actions: [
        'Configurer les circuits',
        'Organiser les étapes',
        'Suivre les transmissions',
        'Suivre les corrections'
      ]
    }
  ];

  // =======================================================
  // 1. OUTILS GENERAUX
  // =======================================================

  function element(tag, className, content) {
    const node = document.createElement(tag);

    if (className) node.className = className;

    if (content !== undefined && content !== null) {
      node.textContent = String(content);
    }

    return node;
  }

  function button(label, callback, type) {
    const node = element(
      'button',
      'rp-button' + (type ? ' ' + type : ''),
      label
    );

    node.type = 'button';
    node.addEventListener('click', callback);

    return node;
  }

  function getUser() {
    return typeof UM.user === 'function'
      ? UM.user() || {}
      : {};
  }

  function getOrganization() {
    return typeof UM.organization === 'function'
      ? UM.organization() || {}
      : {};
  }

  function getOrganizationId() {
    const org = getOrganization();

    return org.id ||
      org.organization_id ||
      org.org_id ||
      null;
  }

  function getUserId() {
    const user = getUser();

    return user.id ||
      user.user_id ||
      user.sub ||
      null;
  }

  function getUserName() {
    const user = getUser();

    return user.full_name ||
      user.name ||
      user.user_metadata?.full_name ||
      user.email ||
      'Utilisateur';
  }

  function getClient() {
    if (typeof UM.getSupabase === 'function') {
      const client = UM.getSupabase();

      if (client && typeof client.from === 'function') {
        return client;
      }
    }

    if (UM.supabase && typeof UM.supabase.from === 'function') {
      return UM.supabase;
    }

    throw new Error('Connexion Supabase indisponible.');
  }

  function getGlobalRole() {
    const user = getUser();

    return String(
      user.global_role ||
      user.platform_role ||
      user.user_metadata?.global_role ||
      user.app_metadata?.global_role ||
      ''
    ).toLowerCase();
  }

  function isSuperAdmin() {
    return getGlobalRole() === 'super_admin';
  }

  function isOrganizationAdmin() {
    const user = getUser();

    const role = String(
      user.organization_role ||
      user.membership_role ||
      user.role ||
      ''
    ).toLowerCase();

    return isSuperAdmin() ||
      role === 'org_admin';
  }

  function showMessage(target, message, error) {
    target.replaceChildren();

    target.appendChild(
      element(
        'div',
        'rp-message' + (error ? ' error' : ''),
        message
      )
    );
  }

  function field(labelText, control) {
    const wrapper = element('div', 'rp-field');

    wrapper.append(
      element('label', '', labelText),
      control
    );

    return wrapper;
  }

  function heading(title, description, eyebrow) {
    const box = element('div', 'rp-heading');

    if (eyebrow) {
      box.appendChild(element('span', 'rp-eyebrow', eyebrow));
    }

    box.append(
      element('h3', '', title),
      element('p', '', description)
    );

    return box;
  }

  function emptyState(title, description) {
    const box = element('div', 'rp-empty');

    box.append(
      element('div', 'rp-empty-icon', '📂'),
      element('h4', '', title),
      element('p', '', description)
    );

    return box;
  }

  // =======================================================
  // 2. APPEL SECURISE DE SUPER-API
  // =======================================================

  async function invokeSuperApi(body) {
    const client = getClient();

    const result = await client.functions.invoke(
      'super-api',
      { body }
    );

    if (result.error) {
      let message = result.error.message ||
        'Erreur pendant la communication avec super-api.';

      if (
        result.error.context &&
        typeof result.error.context.json === 'function'
      ) {
        try {
          const payload = await result.error.context.json();

          message =
            payload.message ||
            payload.error ||
            message;
        } catch (_) {}
      }

      throw new Error(message);
    }

    const payload = result.data || {};

    if (payload.success === false) {
      throw new Error(
        payload.message ||
        payload.error ||
        'Opération refusée.'
      );
    }

    return payload;
  }

  // =======================================================
  // 3. STYLES
  // =======================================================

  function injectStyles() {
    if (document.getElementById('rp-module-styles')) return;

    const style = document.createElement('style');

    style.id = 'rp-module-styles';

    style.textContent = `
      .rp-container {
        width:100%;
        max-width:1500px;
        margin:auto;
        color:${COLORS.text};
        font-family:inherit;
        box-sizing:border-box;
      }

      .rp-container *,
      .rp-container *::before,
      .rp-container *::after {
        box-sizing:border-box;
      }

      .rp-hero {
        display:flex;
        align-items:center;
        justify-content:space-between;
        gap:20px;
        padding:28px;
        border-radius:16px;
        color:white;
        background:linear-gradient(120deg,
          ${COLORS.greenDark},${COLORS.green});
        margin-bottom:20px;
      }

      .rp-hero h2 {
        color:white;
        font-size:25px;
        margin:8px 0;
      }

      .rp-hero p {
        color:#EAF3EA;
        font-size:13px;
        line-height:1.7;
        margin:0;
      }

      .rp-hero-symbol {
        font-size:45px;
      }

      .rp-profile {
        display:flex;
        align-items:center;
        gap:14px;
        padding:16px;
        background:white;
        border:1px solid ${COLORS.border};
        border-radius:12px;
        margin-bottom:18px;
      }

      .rp-avatar {
        width:52px;
        height:52px;
        min-width:52px;
        display:grid;
        place-items:center;
        border-radius:14px;
        background:${COLORS.greenLight};
        color:${COLORS.green};
        font-weight:800;
      }

      .rp-profile-main {
        flex:1;
        min-width:0;
      }

      .rp-profile-main strong {
        display:block;
        margin-bottom:5px;
      }

      .rp-profile-main small {
        color:${COLORS.muted};
        overflow-wrap:anywhere;
      }

      .rp-navigation {
        display:flex;
        flex-wrap:wrap;
        gap:7px;
        padding:7px;
        background:white;
        border:1px solid ${COLORS.border};
        border-radius:12px;
        margin-bottom:20px;
      }

      .rp-tab {
        padding:11px 14px;
        border:0;
        border-radius:8px;
        background:transparent;
        color:${COLORS.muted};
        font-size:12px;
        font-weight:700;
        cursor:pointer;
      }

      .rp-tab.active {
        color:white;
        background:${COLORS.green};
      }

      .rp-panel[hidden] {
        display:none !important;
      }

      .rp-heading {
        margin-bottom:16px;
      }

      .rp-heading h3 {
        font-size:19px;
        margin:5px 0;
      }

      .rp-heading p {
        color:${COLORS.muted};
        font-size:12px;
        line-height:1.6;
        margin:0;
      }

      .rp-eyebrow {
        color:${COLORS.green};
        font-size:10px;
        font-weight:800;
        letter-spacing:1px;
      }

      .rp-stats {
        display:grid;
        grid-template-columns:repeat(4,minmax(0,1fr));
        gap:12px;
        margin-bottom:22px;
      }

      .rp-stat {
        padding:16px;
        background:white;
        border:1px solid ${COLORS.border};
        border-radius:12px;
      }

      .rp-stat strong {
        display:block;
        color:${COLORS.green};
        font-size:24px;
        margin-bottom:7px;
      }

      .rp-stat span {
        font-size:12px;
        font-weight:700;
      }

      .rp-grid {
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(230px,1fr));
        gap:13px;
      }

      .rp-card {
        padding:16px;
        background:white;
        border:1px solid ${COLORS.border};
        border-radius:12px;
        min-width:0;
      }

      .rp-card h4 {
        margin:0 0 8px;
        font-size:14px;
      }

      .rp-card p {
        color:${COLORS.muted};
        font-size:12px;
        line-height:1.7;
      }

      .rp-card small {
        color:${COLORS.muted};
        font-size:11px;
      }

      .rp-badge {
        display:inline-block;
        padding:5px 9px;
        border-radius:20px;
        background:${COLORS.greenLight};
        color:${COLORS.green};
        font-size:10px;
        font-weight:800;
      }

      .rp-button {
        padding:9px 12px;
        border:1px solid ${COLORS.border};
        border-radius:8px;
        background:white;
        color:${COLORS.green};
        font-size:11px;
        font-weight:700;
        cursor:pointer;
      }

      .rp-button.primary {
        color:white;
        background:${COLORS.green};
        border-color:${COLORS.green};
      }

      .rp-button.danger {
        color:${COLORS.red};
      }

      .rp-button:disabled {
        opacity:.5;
        cursor:not-allowed;
      }

      .rp-toolbar {
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:10px;
        flex-wrap:wrap;
        margin:15px 0;
      }

      .rp-form {
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(190px,1fr));
        gap:12px;
        padding:16px;
        background:${COLORS.light};
        border:1px solid ${COLORS.border};
        border-radius:12px;
        margin:15px 0;
      }

      .rp-field {
        display:flex;
        flex-direction:column;
        gap:6px;
        min-width:0;
      }

      .rp-field label {
        font-size:11px;
        font-weight:700;
        color:${COLORS.muted};
      }

      .rp-field input,
      .rp-field select,
      .rp-field textarea {
        width:100%;
        padding:10px;
        border:1px solid ${COLORS.border};
        border-radius:8px;
        background:white;
        color:${COLORS.text};
        font:inherit;
        font-size:12px;
      }

      .rp-field textarea {
        min-height:75px;
        resize:vertical;
      }

      .rp-table-wrap {
        width:100%;
        overflow-x:auto;
      }

      .rp-table {
        width:100%;
        min-width:750px;
        border-collapse:collapse;
        font-size:11px;
      }

      .rp-table th,
      .rp-table td {
        padding:11px;
        border-bottom:1px solid ${COLORS.border};
        text-align:left;
        vertical-align:top;
      }

      .rp-table th {
        background:${COLORS.light};
        color:${COLORS.muted};
      }

      .rp-message {
        padding:11px 13px;
        margin:10px 0;
        border-radius:8px;
        background:${COLORS.greenLight};
        color:${COLORS.greenDark};
        font-size:12px;
        line-height:1.6;
      }

      .rp-message.error {
        background:#FCEEEE;
        color:${COLORS.red};
      }

      .rp-empty {
        padding:25px;
        text-align:center;
        border:1px dashed ${COLORS.border};
        border-radius:12px;
        background:${COLORS.light};
      }

      .rp-empty-icon {
        font-size:30px;
        margin-bottom:8px;
      }

      .rp-empty h4 {
        margin:5px;
      }

      .rp-empty p {
        color:${COLORS.muted};
        font-size:12px;
        line-height:1.6;
      }

      .rp-search {
        width:100%;
        max-width:420px;
        padding:11px;
        border:1px solid ${COLORS.border};
        border-radius:8px;
        margin-bottom:15px;
      }

      .rp-version {
        margin-top:25px;
        padding:14px 0;
        border-top:1px solid ${COLORS.border};
        text-align:right;
        color:${COLORS.muted};
        font-size:10px;
      }

      @media(max-width:800px) {
        .rp-stats {
          grid-template-columns:repeat(2,minmax(0,1fr));
        }
      }

      @media(max-width:550px) {
        .rp-navigation {
          display:grid;
          grid-template-columns:1fr 1fr;
        }

        .rp-tab {
          font-size:10px;
          padding:10px 5px;
        }

        .rp-hero {
          padding:18px;
        }

        .rp-hero-symbol {
          display:none;
        }

        .rp-stats {
          gap:8px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // =======================================================
  // 4. PROFIL ET NAVIGATION
  // =======================================================

  const TABS = [
    { id: 'overview', label: 'Vue générale', icon: '▦' },
    { id: 'missions', label: 'Missions de terrain', icon: '🧭' },
    { id: 'responsibilities', label: 'Responsabilités', icon: '👥' },
    { id: 'workflow', label: 'Circuit de travail', icon: '🔄' }
  ];

  function renderProfile(root) {
    const user = getUser();
    const org = getOrganization();
    const name = getUserName();

    const profile = element('section', 'rp-profile');

    const initials = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part.charAt(0).toUpperCase())
      .join('');

    const avatar = element('div', 'rp-avatar', initials);

    const main = element('div', 'rp-profile-main');

    main.append(
      element('strong', '', name),
      element('small', '', user.email || 'Adresse e-mail non renseignée'),
      document.createElement('br'),
      element('small', '', org.name || 'Organisation non déterminée')
    );

    profile.append(avatar, main);
    root.appendChild(profile);
  }

  function renderNavigation(root) {
    const nav = element('nav', 'rp-navigation');

    nav.setAttribute(
      'aria-label',
      'Navigation du module Responsabilités'
    );

    TABS.forEach(tab => {
      const control = button(
        tab.icon + ' ' + tab.label,
        () => setActiveTab(tab.id, root),
        'rp-tab' + (activeTab === tab.id ? ' active' : '')
      );

      control.dataset.tab = tab.id;

      nav.appendChild(control);
    });

    root.appendChild(nav);
  }

  function setActiveTab(tabId, root) {
    if (!TABS.some(tab => tab.id === tabId)) return;

    activeTab = tabId;

    root.querySelectorAll('.rp-panel').forEach(panel => {
      panel.hidden = panel.dataset.panel !== tabId;
    });

    root.querySelectorAll('.rp-tab').forEach(tab => {
      const selected = tab.dataset.tab === tabId;

      tab.classList.toggle('active', selected);
      tab.setAttribute('aria-pressed', String(selected));
    });

    if (tabId === 'missions') {
      loadMissions(root);
    }
  }

  // =======================================================
  // 5. VUE GENERALE
  // =======================================================

  function renderOverview(root) {
    const panel = element('section', 'rp-panel');
    panel.dataset.panel = 'overview';

    panel.appendChild(
      heading(
        'Vue générale',
        'Accédez à vos missions, responsabilités et activités.',
        'TABLEAU DE BORD PERSONNEL'
      )
    );

    const stats = element('div', 'rp-stats');

    [
      ['—', 'Missions attribuées'],
      ['—', 'Activités'],
      ['—', 'Rapports'],
      ['—', 'Notifications']
    ].forEach(item => {
      const card = element('div', 'rp-stat');

      card.append(
        element('strong', '', item[0]),
        element('span', '', item[1])
      );

      stats.appendChild(card);
    });

    panel.appendChild(stats);

    const grid = element('div', 'rp-grid');

    const shortcuts = [
      {
        icon: '🧭',
        title: 'Missions de terrain',
        description: 'Consulter les missions et les affectations.',
        tab: 'missions'
      },
      {
        icon: '👥',
        title: 'Responsabilités',
        description: 'Consulter le référentiel des fonctions.',
        tab: 'responsibilities'
      },
      {
        icon: '🔄',
        title: 'Circuit de travail',
        description: 'Consulter les étapes de transmission et validation.',
        tab: 'workflow'
      }
    ];

    shortcuts.forEach(item => {
      const card = element('article', 'rp-card');

      card.append(
        element('h4', '', item.icon + ' ' + item.title),
        element('p', '', item.description),
        button('Ouvrir →', () => setActiveTab(item.tab, root))
      );

      grid.appendChild(card);
    });

    panel.appendChild(grid);
    root.appendChild(panel);
  }

  // =======================================================
  // 6. MISSIONS : LECTURE DES DONNEES
  // =======================================================

  async function fetchMissions() {
    const organizationId = getOrganizationId();
    const userId = getUserId();

    if (!organizationId) {
      throw new Error('Aucune organisation active.');
    }

    if (!userId) {
      throw new Error('Utilisateur connecté introuvable.');
    }

    const client = getClient();

    const { data: missions, error } = await client
      .from('missions')
      .select(`
        id,
        organization_id,
        project_id,
        mission_code,
        title,
        mission_type,
        objective,
        start_date,
        end_date,
        destination,
        country,
        region,
        prefecture,
        sub_prefecture,
        locality,
        status,
        created_by,
        created_at
      `)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    let rows = missions || [];

    if (!isOrganizationAdmin()) {
      const { data: assignments, error: assignmentError } =
        await client
          .from('mission_assignments')
          .select('mission_id')
          .eq('organization_id', organizationId)
          .eq('user_id', userId)
          .eq('active', true);

      if (assignmentError) throw assignmentError;

      const assignedIds = new Set(
        (assignments || []).map(item => item.mission_id)
      );

      rows = rows.filter(item => assignedIds.has(item.id));
    }

    missionCache = rows;

    return rows;
  }

  // =======================================================
  // 7. MISSIONS : AFFICHAGE
  // =======================================================

  function statusLabel(status) {
    const labels = {
      draft: 'Brouillon',
      planned: 'Planifiée',
      ongoing: 'En cours',
      completed: 'Terminée',
      suspended: 'Suspendue',
      cancelled: 'Annulée',
      archived: 'Archivée'
    };

    return labels[status] || status || 'Non défini';
  }

  function renderMissionCard(mission, container) {
    const card = element('article', 'rp-card');

    const location = [
      mission.locality,
      mission.sub_prefecture,
      mission.prefecture,
      mission.region,
      mission.country
    ].filter(Boolean).join(' • ');

    card.append(
      element(
        'span',
        'rp-badge',
        statusLabel(mission.status)
      ),
      element(
        'h4',
        '',
        (mission.mission_code ? mission.mission_code + ' — ' : '') +
        mission.title
      ),
      element(
        'p',
        '',
        mission.objective || 'Aucun objectif renseigné.'
      ),
      element(
        'small',
        '',
        'Destination : ' + (location || mission.destination || 'Non renseignée')
      ),
      document.createElement('br'),
      element(
        'small',
        '',
        'Période : ' +
        (mission.start_date || '—') +
        ' au ' +
        (mission.end_date || '—')
      ),
      document.createElement('br'),
      button(
        'Consulter les détails',
        () => showMissionDetails(mission, container)
      )
    );

    return card;
  }

  async function showMissionDetails(mission, container) {
    const client = getClient();

    container.replaceChildren();

    const back = button(
      '← Retour aux missions',
      () => loadMissions(container.closest('.rp-container'))
    );

    container.appendChild(back);

    container.appendChild(
      heading(
        mission.title,
        mission.objective || 'Aucun objectif renseigné.',
        mission.mission_code || 'DÉTAILS DE LA MISSION'
      )
    );

    const info = element('div', 'rp-grid');

    const details = [
      ['Code', mission.mission_code],
      ['Type', mission.mission_type],
      ['Statut', statusLabel(mission.status)],
      ['Destination', mission.destination],
      ['Pays', mission.country],
      ['Région', mission.region],
      ['Préfecture', mission.prefecture],
      ['Sous-préfecture', mission.sub_prefecture],
      ['Localité', mission.locality],
      ['Date de début', mission.start_date],
      ['Date de fin', mission.end_date]
    ];

    details.forEach(([label, value]) => {
      const card = element('article', 'rp-card');

      card.append(
        element('small', '', label),
        element('h4', '', value || 'Non renseigné')
      );

      info.appendChild(card);
    });

    container.appendChild(info);

    const activitiesBox = element('div', 'rp-card');

    activitiesBox.appendChild(
      heading(
        'Activités de la mission',
        'Activités opérationnelles enregistrées.',
        'SUIVI DES ACTIVITÉS'
      )
    );

    const { data: activities, error } = await client
      .from('mission_activities')
      .select(`
        id,
        title,
        description,
        zone,
        start_date,
        due_date,
        priority,
        status,
        completion_rate
      `)
      .eq('organization_id', mission.organization_id)
      .eq('mission_id', mission.id)
      .order('created_at', { ascending: false });

    if (error) {
      activitiesBox.appendChild(
        element('p', '', error.message)
      );
    } else if (!activities || !activities.length) {
      activitiesBox.appendChild(
        emptyState(
          'Aucune activité',
          'Aucune activité enregistrée pour cette mission.'
        )
      );
    } else {
      const table = createTable(
        ['Activité', 'Zone', 'Échéance', 'Statut', 'Progression']
      );

      activities.forEach(activity => {
        addTableRow(table.body, [
          activity.title,
          activity.zone || '—',
          activity.due_date || '—',
          activity.status,
          String(activity.completion_rate || 0) + '%'
        ]);
      });

      activitiesBox.appendChild(table.wrapper);
    }

    container.appendChild(activitiesBox);

    const reportsBox = element('div', 'rp-card');

    reportsBox.appendChild(
      heading(
        'Rapports de mission',
        'Rapports enregistrés pour cette mission.',
        'RAPPORTAGE'
      )
    );

    const { data: reports, error: reportsError } = await client
      .from('mission_reports')
      .select(`
        id,
        title,
        status,
        submitted_at,
        author_id
      `)
      .eq('organization_id', mission.organization_id)
      .eq('mission_id', mission.id)
      .order('created_at', { ascending: false });

    if (reportsError) {
      reportsBox.appendChild(
        element('p', '', reportsError.message)
      );
    } else if (!reports || !reports.length) {
      reportsBox.appendChild(
        emptyState(
          'Aucun rapport',
          'Aucun rapport enregistré pour cette mission.'
        )
      );
    } else {
      const table = createTable(
        ['Rapport', 'Statut', 'Date de transmission']
      );

      reports.forEach(report => {
        addTableRow(table.body, [
          report.title,
          report.status,
          report.submitted_at || '—'
        ]);
      });

      reportsBox.appendChild(table.wrapper);
    }

    container.appendChild(reportsBox);
  }

  // =======================================================
  // 8. MISSIONS : CREATION
  // =======================================================

  function createMissionForm(container, reload) {
    const form = element('form', 'rp-form');
    form.noValidate = true;

    const title = document.createElement('input');
    title.required = true;
    title.placeholder = 'Titre de la mission';

    const code = document.createElement('input');
    code.placeholder = 'Code de la mission';

    const type = document.createElement('select');

    [
      ['supervision', 'Supervision'],
      ['suivi', 'Suivi'],
      ['evaluation', 'Évaluation'],
      ['collecte', 'Collecte'],
      ['formation', 'Formation'],
      ['distribution', 'Distribution'],
      ['autre', 'Autre']
    ].forEach(([value, label]) => {
      type.appendChild(new Option(label, value));
    });

    const objective = document.createElement('textarea');
    objective.placeholder = 'Objectif de la mission';

    const destination = document.createElement('input');
    destination.placeholder = 'Destination';

    const country = document.createElement('input');
    country.placeholder = 'Pays';

    const region = document.createElement('input');
    region.placeholder = 'Région';

    const prefecture = document.createElement('input');
    prefecture.placeholder = 'Préfecture';

    const locality = document.createElement('input');
    locality.placeholder = 'Localité';

    const startDate = document.createElement('input');
    startDate.type = 'date';

    const endDate = document.createElement('input');
    endDate.type = 'date';

    const status = document.createElement('select');

    [
      ['draft', 'Brouillon'],
      ['planned', 'Planifiée']
    ].forEach(([value, label]) => {
      status.appendChild(new Option(label, value));
    });

    const message = element('div');

    const submit = element(
      'button',
      'rp-button primary',
      'Enregistrer la mission'
    );

    submit.type = 'submit';

    form.append(
      field('Titre de la mission *', title),
      field('Code de la mission', code),
      field('Type de mission', type),
      field('Objectif', objective),
      field('Destination', destination),
      field('Pays', country),
      field('Région', region),
      field('Préfecture', prefecture),
      field('Localité', locality),
      field('Date de début', startDate),
      field('Date de fin', endDate),
      field('Statut initial', status),
      submit
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      if (!title.value.trim()) {
        showMessage(message, 'Le titre de la mission est obligatoire.', true);
        return;
      }

      if (
        startDate.value &&
        endDate.value &&
        endDate.value < startDate.value
      ) {
        showMessage(
          message,
          'La date de fin ne peut pas précéder la date de début.',
          true
        );
        return;
      }

      submit.disabled = true;
      submit.textContent = 'Enregistrement…';

      try {
        const result = await invokeSuperApi({
          action: 'mission_create',
          organization_id: getOrganizationId(),
          title: title.value.trim(),
          mission_code: code.value.trim() || null,
          mission_type: type.value,
          objective: objective.value.trim() || null,
          destination: destination.value.trim() || null,
          country: country.value.trim() || null,
          region: region.value.trim() || null,
          prefecture: prefecture.value.trim() || null,
          locality: locality.value.trim() || null,
          start_date: startDate.value || null,
          end_date: endDate.value || null,
          status: status.value
        });

        showMessage(
          message,
          result.message || 'Mission enregistrée.',
          false
        );

        form.reset();
        await reload();

      } catch (error) {
        showMessage(
          message,
          error.message || String(error),
          true
        );
      } finally {
        submit.disabled = false;
        submit.textContent = 'Enregistrer la mission';
      }
    });

    container.append(form, message);
  }

  // =======================================================
  // 9. MISSIONS : PAGE PRINCIPALE
  // =======================================================

  async function loadMissions(root) {
    const panel = root.querySelector('[data-panel="missions"]');

    if (!panel) return;

    const container = element('div');

    container.appendChild(
      heading(
        'Missions de terrain',
        'Consultez les missions de votre organisation et les missions auxquelles vous êtes affecté.',
        'GESTION OPÉRATIONNELLE'
      )
    );

    const message = element('div');
    container.appendChild(message);

    const toolbar = element('div', 'rp-toolbar');

    toolbar.appendChild(
      element('strong', '', 'Missions disponibles')
    );

    toolbar.appendChild(
      button('Actualiser', () => loadMissions(root))
    );

    container.appendChild(toolbar);

    if (isOrganizationAdmin()) {
      const createBox = element('div', 'rp-card');

      createBox.appendChild(
        heading(
          'Créer une mission',
          'Enregistrez une nouvelle mission dans l’organisation active.',
          'ADMINISTRATION'
        )
      );

      createMissionForm(createBox, () => loadMissions(root));
      container.appendChild(createBox);
    }

    const list = element('div', 'rp-grid');

    container.appendChild(list);

    panel.replaceChildren(container);

    try {
      showMessage(message, 'Chargement des missions…', false);

      const missions = await fetchMissions();

      message.replaceChildren();

      if (!missions.length) {
        list.appendChild(
          emptyState(
            'Aucune mission disponible',
            'Aucune mission ne correspond à votre organisation ou à vos affectations.'
          )
        );

        return;
      }

      missions.forEach(mission => {
        list.appendChild(
          renderMissionCard(mission, container)
        );
      });

    } catch (error) {
      showMessage(
        message,
        error.message || String(error),
        true
      );
    }
  }

  // =======================================================
  // 10. OUTILS TABLEAUX
  // =======================================================

  function createTable(headers) {
    const wrapper = element('div', 'rp-table-wrap');
    const table = element('table', 'rp-table');
    const thead = element('thead');
    const row = element('tr');

    headers.forEach(header => {
      row.appendChild(element('th', '', header));
    });

    thead.appendChild(row);

    const body = element('tbody');

    table.append(thead, body);
    wrapper.appendChild(table);

    return { wrapper, table, body };
  }

  function addTableRow(body, values) {
    const row = element('tr');

    values.forEach(value => {
      row.appendChild(
        element('td', '', value || '—')
      );
    });

    body.appendChild(row);
  }

  // =======================================================
  // 11. CATALOGUE DES RESPONSABILITES
  // =======================================================

  function renderResponsibilities(root) {
    const panel = element('section', 'rp-panel');
    panel.dataset.panel = 'responsibilities';
    panel.hidden = true;

    panel.appendChild(
      heading(
        'Catalogue des responsabilités',
        'Découvrez les fonctions professionnelles disponibles dans U-MEAL PRO.',
        'RÉFÉRENTIEL DES FONCTIONS'
      )
    );

    const search = element('input', 'rp-search');
    search.type = 'search';
    search.placeholder = 'Rechercher une fonction ou responsabilité…';

    const grid = element('div', 'rp-grid');

    function renderCards() {
      grid.replaceChildren();

      const filtered = RESPONSIBILITIES.filter(item => {
        const text = [
          item.title,
          item.category,
          item.mission,
          item.code,
          ...item.actions
        ].join(' ').toLowerCase();

        return text.includes(searchQuery.toLowerCase());
      });

      if (!filtered.length) {
        grid.appendChild(
          emptyState(
            'Aucun résultat',
            'Aucune responsabilité ne correspond à votre recherche.'
          )
        );

        return;
      }

      filtered.forEach(item => {
        const card = element('article', 'rp-card');

        card.append(
          element('h4', '', item.icon + ' ' + item.title),
          element('span', 'rp-badge', item.category),
          element('p', '', item.mission),
          element('strong', '', 'Principales responsabilités')
        );

        const list = document.createElement('ul');

        item.actions.forEach(action => {
          list.appendChild(element('li', '', action));
        });

        card.appendChild(list);
        grid.appendChild(card);
      });
    }

    search.addEventListener('input', () => {
      searchQuery = search.value;
      renderCards();
    });

    renderCards();

    panel.append(search, grid);

    root.appendChild(panel);
  }

  // =======================================================
  // 12. CIRCUIT DE TRAVAIL
  // =======================================================

  function renderWorkflow(root) {
    const panel = element('section', 'rp-panel');
    panel.dataset.panel = 'workflow';
    panel.hidden = true;

    panel.appendChild(
      heading(
        'Circuit de transmission et de validation',
        'Le cheminement des données depuis la collecte jusqu’à la validation.',
        'PROCESSUS MEAL'
      )
    );

    const steps = [
      [
        '01',
        'Collecte',
        'L’agent de collecte recueille les informations sur le terrain.'
      ],
      [
        '02',
        'Transmission',
        'Les données sont transmises au responsable désigné.'
      ],
      [
        '03',
        'Réception',
        'Le destinataire accuse réception des éléments transmis.'
      ],
      [
        '04',
        'Contrôle qualité',
        'Le Responsable MEAL examine la cohérence et la complétude.'
      ],
      [
        '05',
        'Correction',
        'Les éléments non conformes sont retournés avec des observations.'
      ],
      [
        '06',
        'Validation',
        'Une personne autorisée valide les données conformes.'
      ],
      [
        '07',
        'Archivage',
        'Les données validées sont conservées avec leur historique.'
      ]
    ];

    const grid = element('div', 'rp-grid');

    steps.forEach(([number, title, description]) => {
      const card = element('article', 'rp-card');

      card.append(
        element('span', 'rp-badge', number),
        element('h4', '', title),
        element('p', '', description)
      );

      grid.appendChild(card);
    });

    panel.appendChild(grid);

    panel.appendChild(
      element(
        'div',
        'rp-message',
        'La transmission, la réception, le contrôle, la correction et la validation sont des opérations distinctes. Chaque opération doit être tracée.'
      )
    );

    root.appendChild(panel);
  }

  // =======================================================
  // 13. RENDU PRINCIPAL
  // =======================================================

  function render(container) {
    injectStyles();

    const root = element('div', 'rp-container');

    const hero = element('section', 'rp-hero');

    const heroContent = element('div');

    heroContent.append(
      element('small', '', 'U-MEAL PRO • ESPACE PERSONNEL'),
      element('h2', '', 'Responsabilités et missions'),
      element(
        'p',
        '',
        'Retrouvez vos missions de terrain, vos responsabilités et les informations liées à votre travail.'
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

    const missionsPanel = element('section', 'rp-panel');
    missionsPanel.dataset.panel = 'missions';
    missionsPanel.hidden = true;
    missionsPanel.appendChild(
      heading(
        'Missions de terrain',
        'Chargement des missions…',
        'GESTION OPÉRATIONNELLE'
      )
    );
    root.appendChild(missionsPanel);

    renderResponsibilities(root);
    renderWorkflow(root);

    root.appendChild(
      element(
        'div',
        'rp-version',
        'U-MEAL PRO — Responsabilités et missions — v' + VERSION
      )
    );

    container.replaceChildren(root);

    setActiveTab(activeTab, root);
  }

  // =======================================================
  // 14. ENREGISTREMENT DU MODULE
  // =======================================================

  UM.pages = UM.pages || {};

  UM.pages.responsabilites = {
    title: 'Responsabilités et missions',
    render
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
