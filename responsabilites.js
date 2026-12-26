/* =========================================================
   U-MEAL PRO V1
   MODULE RESPONSABILITES ET MISSIONS DE TERRAIN
   VERSION 1.7.0
   Compatible avec super-api v1.9.0
   CORRECTION : BUCKET DOCUMENTAIRE umeal-media
   CORRECTION : TYPES ET CHEMINS STORAGE
   CORRECTION : WORKFLOW ET VALIDATION DES REPONSES API
   ========================================================= */

(function () {
  'use strict';

  const UM = window.UM;
  if (!UM) {
    console.error('U-MEAL PRO : moteur indisponible.');
    return;
  }

  const VERSION = '1.7.0';
  const BUCKET = 'umeal-media';
  const MAX_FILE_SIZE = 100 * 1024 * 1024;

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
  let currentMission = null;
  let currentMissionContainer = null;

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

  function input(type, placeholder, value) {
    const node = document.createElement('input');
    node.type = type || 'text';
    node.placeholder = placeholder || '';
    if (value !== undefined && value !== null) {
      node.value = value;
    }
    return node;
  }

  function textarea(placeholder, value) {
    const node = document.createElement('textarea');
    node.placeholder = placeholder || '';
    if (value !== undefined && value !== null) {
      node.value = value;
    }
    return node;
  }

  function select(options, selected) {
    const node = document.createElement('select');
    options.forEach(([value, label]) => {
      const option = new Option(label, value);
      if (value === selected) option.selected = true;
      node.appendChild(option);
    });
    return node;
  }

  function getUser() {
    return typeof UM.user === 'function' ? UM.user() || {} : {};
  }

  function getOrganization() {
    return typeof UM.organization === 'function'
      ? UM.organization() || {}
      : {};
  }

  function getOrganizationId() {
    const org = getOrganization();
    return org.id || org.organization_id || org.org_id || null;
  }

  function getUserId() {
    const user = getUser();
    return user.id || user.user_id || user.sub || null;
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
      if (client && typeof client.from === 'function') return client;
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

  function getMembershipRole() {
    const user = getUser();
    return String(
      user.organization_role ||
      user.membership_role ||
      user.role ||
      ''
    ).toLowerCase();
  }

  function isSuperAdmin() {
    return getGlobalRole() === 'super_admin';
  }

  function isOrganizationAdmin() {
    return isSuperAdmin() || getMembershipRole() === 'org_admin';
  }

  function isMissionManager() {
    return isOrganizationAdmin();
  }

  function showMessage(target, message, error) {
    if (!target) return;
    target.replaceChildren();
    target.appendChild(
      element('div', 'rp-message' + (error ? ' error' : ''), message)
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
    if (eyebrow) box.appendChild(element('span', 'rp-eyebrow', eyebrow));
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

  function formatDate(value) {
    if (!value) return '—';
    return String(value).slice(0, 10);
  }

  function clean(value) {
    return String(value || '').trim();
  }

  function safeFileName(name) {
    return String(name || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/_{2,}/g, '_')
      .replace(/^\.+/, '')
      .slice(0, 150);
  }

  function isValidUUID(value) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      String(value || '')
    );
  }

  // =======================================================
  // 2. APPEL SECURISE DE SUPER-API v1.9.0
  // =======================================================

  async function invokeSuperApi(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new Error('Paramètres de requête invalides.');
    }

    const client = getClient();
    const organizationId = body.organization_id || getOrganizationId();

    const payload = {
      ...body,
      organization_id: organizationId
    };

    const result = await client.functions.invoke('super-api', {
      body: payload
    });

    if (result.error) {
      let message = result.error.message ||
        'Erreur pendant la communication avec super-api.';

      const context = result.error.context;

      if (context && typeof context.json === 'function') {
        try {
          const response = await context.json();
          message = response.message ||
            response.error ||
            response.details ||
            message;
        } catch (_) {
          // Le corps de réponse peut déjà avoir été consommé.
        }
      }

      throw new Error(message);
    }

    const data = result.data || {};

    if (data.success === false) {
      throw new Error(
        data.message ||
        data.error ||
        'Opération refusée par super-api.'
      );
    }

    return data;
  }

  // =======================================================
  // 3. STYLES
  // =======================================================

  function injectStyles() {
    if (document.getElementById('rp-module-styles')) return;

    const style = document.createElement('style');
    style.id = 'rp-module-styles';

    style.textContent = `
      .rp-container{width:100%;max-width:1500px;margin:auto;color:${COLORS.text};font-family:inherit;box-sizing:border-box}
      .rp-container *,.rp-container *:before,.rp-container *:after{box-sizing:border-box}
      .rp-hero{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:28px;border-radius:16px;color:white;background:linear-gradient(120deg,${COLORS.greenDark},${COLORS.green});margin-bottom:20px}
      .rp-hero h2{color:white;font-size:25px;margin:8px 0}
      .rp-hero p{color:#EAF3EA;font-size:13px;line-height:1.7;margin:0}
      .rp-hero-symbol{font-size:45px}
      .rp-profile{display:flex;align-items:center;gap:14px;padding:16px;background:white;border:1px solid ${COLORS.border};border-radius:12px;margin-bottom:18px}
      .rp-avatar{width:58px;height:58px;min-width:58px;display:grid;place-items:center;overflow:hidden;border-radius:15px;background:${COLORS.greenLight};color:${COLORS.green};font-weight:800}
      .rp-avatar img{width:100%;height:100%;object-fit:cover}
      .rp-profile-tools{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
      .rp-profile-tools input{max-width:190px;font-size:10px}
      .rp-stat small{display:block;color:${COLORS.muted};font-size:10px;margin-top:5px}
      .rp-task-meta{display:flex;gap:7px;flex-wrap:wrap;margin:8px 0}
      .rp-task-meta span{padding:5px 8px;border-radius:7px;background:${COLORS.light};font-size:10px;color:${COLORS.muted}}
      .rp-overdue{color:${COLORS.red}!important;background:#FCEEEE!important}
      .rp-task-history{margin-top:10px;padding:10px;background:${COLORS.light};border-radius:8px;font-size:11px}
      .rp-task-history p{margin:5px 0}
      .rp-profile-main{flex:1;min-width:0}
      .rp-profile-main strong{display:block;margin-bottom:5px}
      .rp-profile-main small{color:${COLORS.muted};overflow-wrap:anywhere}
      .rp-navigation{display:flex;flex-wrap:wrap;gap:7px;padding:7px;background:white;border:1px solid ${COLORS.border};border-radius:12px;margin-bottom:20px}
      .rp-tab{padding:11px 14px;border:0;border-radius:8px;background:transparent;color:${COLORS.muted};font-size:12px;font-weight:700;cursor:pointer}
      .rp-tab.active{color:white;background:${COLORS.green}}
      .rp-panel[hidden]{display:none!important}
      .rp-heading{margin-bottom:16px}
      .rp-heading h3{font-size:19px;margin:5px 0}
      .rp-heading p{color:${COLORS.muted};font-size:12px;line-height:1.6;margin:0}
      .rp-eyebrow{color:${COLORS.green};font-size:10px;font-weight:800;letter-spacing:1px}
      .rp-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:22px}
      .rp-stat{padding:16px;background:white;border:1px solid ${COLORS.border};border-radius:12px}
      .rp-stat strong{display:block;color:${COLORS.green};font-size:24px;margin-bottom:7px}
      .rp-stat span{font-size:12px;font-weight:700}
      .rp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:13px}
      .rp-card{padding:16px;background:white;border:1px solid ${COLORS.border};border-radius:12px;min-width:0;margin:12px 0}
      .rp-card h4{margin:8px 0;font-size:14px}
      .rp-card p{color:${COLORS.muted};font-size:12px;line-height:1.7}
      .rp-card small{color:${COLORS.muted};font-size:11px}
      .rp-badge{display:inline-block;padding:5px 9px;border-radius:20px;background:${COLORS.greenLight};color:${COLORS.green};font-size:10px;font-weight:800}
      .rp-button{padding:9px 12px;border:1px solid ${COLORS.border};border-radius:8px;background:white;color:${COLORS.green};font-size:11px;font-weight:700;cursor:pointer;margin:3px}
      .rp-button.primary{color:white;background:${COLORS.green};border-color:${COLORS.green}}
      .rp-button.danger{color:${COLORS.red}}
      .rp-button:disabled{opacity:.5;cursor:not-allowed}
      .rp-toolbar{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:15px 0}
      .rp-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;padding:16px;background:${COLORS.light};border:1px solid ${COLORS.border};border-radius:12px;margin:15px 0}
      .rp-field{display:flex;flex-direction:column;gap:6px;min-width:0}
      .rp-field label{font-size:11px;font-weight:700;color:${COLORS.muted}}
      .rp-field input,.rp-field select,.rp-field textarea{width:100%;padding:10px;border:1px solid ${COLORS.border};border-radius:8px;background:white;color:${COLORS.text};font:inherit;font-size:12px}
      .rp-field textarea{min-height:75px;resize:vertical}
      .rp-table-wrap{width:100%;overflow-x:auto}
      .rp-table{width:100%;min-width:700px;border-collapse:collapse;font-size:11px}
      .rp-table th,.rp-table td{padding:11px;border-bottom:1px solid ${COLORS.border};text-align:left;vertical-align:top}
      .rp-table th{background:${COLORS.light};color:${COLORS.muted}}
      .rp-message{padding:11px 13px;margin:10px 0;border-radius:8px;background:${COLORS.greenLight};color:${COLORS.greenDark};font-size:12px;line-height:1.6}
      .rp-message.error{background:#FCEEEE;color:${COLORS.red}}
      .rp-empty{padding:25px;text-align:center;border:1px dashed ${COLORS.border};border-radius:12px;background:${COLORS.light}}
      .rp-empty-icon{font-size:30px;margin-bottom:8px}
      .rp-empty h4{margin:5px}
      .rp-empty p{color:${COLORS.muted};font-size:12px;line-height:1.6}
      .rp-search{width:100%;max-width:420px;padding:11px;border:1px solid ${COLORS.border};border-radius:8px;margin-bottom:15px}
      .rp-actions{display:flex;gap:5px;flex-wrap:wrap;margin-top:12px}
      .rp-section{padding:15px;margin:15px 0;border:1px solid ${COLORS.border};border-radius:12px;background:white}
      .rp-version{margin-top:25px;padding:14px 0;border-top:1px solid ${COLORS.border};text-align:right;color:${COLORS.muted};font-size:10px}
      @media(max-width:800px){.rp-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @media(max-width:550px){.rp-navigation{display:grid;grid-template-columns:1fr 1fr}.rp-tab{font-size:10px;padding:10px 5px}.rp-hero{padding:18px}.rp-hero-symbol{display:none}.rp-stats{gap:8px}}
    `;

    document.head.appendChild(style);
  }

  // =======================================================
  // 4. TABLEAUX ET PROFIL
  // =======================================================

  function createTable(headers) {
    const wrapper = element('div', 'rp-table-wrap');
    const table = element('table', 'rp-table');
    const thead = element('thead');
    const row = element('tr');

    headers.forEach(header => row.appendChild(element('th', '', header)));

    thead.appendChild(row);
    const body = element('tbody');
    table.append(thead, body);
    wrapper.appendChild(table);

    return { wrapper, table, body };
  }

  function addTableRow(body, values) {
    const row = element('tr');
    values.forEach(value => {
      row.appendChild(element(
        'td',
        '',
        value === null || value === undefined || value === '' ? '—' : value
      ));
    });
    body.appendChild(row);
  }

  function renderProfile(root) {
    const user = getUser();
    const org = getOrganization();
    const name = getUserName();
    const profile = element('section', 'rp-profile');
    const initials = name.trim().split(/\s+/).slice(0, 2)
      .map(part => part.charAt(0).toUpperCase()).join('') || 'U';
    const avatar = element('div', 'rp-avatar', initials);
    const main = element('div', 'rp-profile-main');
    const role = getResponsibilityLabel();
    const tools = element('div', 'rp-profile-tools');
    const photoInput = input('file', '');
    photoInput.accept = 'image/jpeg,image/png,image/webp';
    photoInput.setAttribute('aria-label', 'Choisir une photo de profil');

    const photoButton = button('Mettre à jour la photo', async () => {
      const file = photoInput.files && photoInput.files[0];

      if (!file) {
        window.alert('Choisissez d’abord une image.');
        return;
      }

      if (
        !/^image\/(jpeg|png|webp)$/.test(file.type) ||
        file.size > 5 * 1024 * 1024
      ) {
        window.alert('Format accepté : JPG, PNG ou WEBP. Taille maximale : 5 Mo.');
        return;
      }

      const organizationId = getOrganizationId();
      const userId = getUserId();

      if (!organizationId || !userId) {
        window.alert('Organisation ou utilisateur introuvable.');
        return;
      }

      photoButton.disabled = true;
      photoButton.textContent = 'Téléversement…';

      try {
        const client = getClient();
        const extension = file.type === 'image/png'
          ? 'png'
          : file.type === 'image/webp'
            ? 'webp'
            : 'jpg';

        const path = organizationId + '/profiles/' + userId + '/avatar.' + extension;

        const { error: uploadError } = await client.storage
          .from('umeal-media')
          .upload(path, file, {
            upsert: true,
            contentType: file.type,
            cacheControl: '3600'
          });

        if (uploadError) throw uploadError;

        if (!client.auth || typeof client.auth.updateUser !== 'function') {
          throw new Error('Mise à jour du profil Auth indisponible.');
        }

        const { error: profileError } = await client.auth.updateUser({
          data: { umeal_avatar_path: path }
        });

        if (profileError) throw profileError;

        const { data: signed, error: signedError } = await client.storage
          .from('umeal-media')
          .createSignedUrl(path, 3600);

        if (signedError) throw signedError;

        avatar.replaceChildren();

        const image = document.createElement('img');
        image.src = signed.signedUrl;
        image.alt = 'Photo de profil';
        avatar.appendChild(image);

        window.alert('Photo de profil mise à jour.');
      } catch (error) {
        window.alert('Photo non enregistrée : ' + (error.message || String(error)));
      } finally {
        photoButton.disabled = false;
        photoButton.textContent = 'Mettre à jour la photo';
      }
    });

    tools.append(photoInput, photoButton);

    main.append(
      element('strong', '', name),
      element('small', '', user.email || 'Adresse e-mail non renseignée'),
      document.createElement('br'),
      element('small', '', org.name || 'Organisation non déterminée'),
      document.createElement('br'),
      element('small', '', 'Espace : ' + role),
      tools
    );

    profile.append(avatar, main);
    root.appendChild(profile);

    const avatarPath = user.user_metadata?.umeal_avatar_path ||
      user.user_metadata?.avatar_path;

    if (avatarPath) {
      getClient().storage
        .from('umeal-media')
        .createSignedUrl(avatarPath, 3600)
        .then(({ data, error }) => {
          if (error || !data?.signedUrl || !avatar.isConnected) return;

          const image = document.createElement('img');
          image.src = data.signedUrl;
          image.alt = 'Photo de profil';
          avatar.replaceChildren(image);
        })
        .catch(error => console.warn(
          'Photo de profil indisponible :',
          error
        ));
    }
  }

  function getResponsibilityLabel() {
    const user = getUser();
    const code = String(
      user.responsibility_code ||
      user.user_metadata?.responsibility_code ||
      user.app_metadata?.responsibility_code ||
      getMembershipRole() ||
      getGlobalRole() ||
      ''
    ).toLowerCase();

    const found = RESPONSIBILITIES.find(item => item.code === code);
    if (found) return found.title;

    const labels = {
      collector: 'Agent de collecte',
      field_supervisor: 'Superviseur de terrain',
      data_controller: 'Contrôleur des données',
      meal_manager: 'Responsable MEAL',
      project_coordinator: 'Coordonnateur / Chef de projet',
      project_manager: 'Responsable de projet',
      super_admin: 'Super administrateur',
      org_admin: 'Administrateur d’organisation'
    };

    return labels[code] || 'Collaborateur';
  }

  const TABS = [
    { id: 'overview', label: 'Vue générale', icon: '▦' },
    { id: 'missions', label: 'Missions', icon: '🧭' },
    { id: 'responsibilities', label: 'Responsabilités', icon: '👥' },
    { id: 'workflow', label: 'Circuit de travail', icon: '🔄' }
  ];

  function renderNavigation(root) {
    const nav = element('nav', 'rp-navigation');
    nav.setAttribute('aria-label', 'Navigation du module');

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
      const active = tab.dataset.tab === tabId;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-pressed', String(active));
    });

    if (tabId === 'missions') loadMissions(root);
    if (tabId === 'workflow') loadMyTasks(root);
  }

  // =======================================================
  // 5. VUE GENERALE
  // =======================================================

  function renderOverview(root) {
    const panel = element('section', 'rp-panel');
    panel.dataset.panel = 'overview';

    panel.appendChild(heading(
      'Mon tableau de bord',
      'Suivez vos missions, vos activités et les transmissions qui vous sont confiées.',
      'ESPACE PERSONNEL • ' + getResponsibilityLabel().toUpperCase()
    ));

    const stats = element('div', 'rp-stats');

    [
      ['missions', 'Missions attribuées'],
      ['activities', 'Activités enregistrées'],
      ['reports', 'Rapports enregistrés'],
      ['tasks', 'Tâches à traiter']
    ].forEach(([key, label]) => {
      const card = element('div', 'rp-stat');
      card.dataset.metric = key;
      card.append(
        element('strong', '', '…'),
        element('span', '', label)
      );

      if (key === 'tasks') {
        card.appendChild(element(
          'small',
          '',
          'Chargement des transmissions…'
        ));
      }

      stats.appendChild(card);
    });

    panel.appendChild(stats);

    const grid = element('div', 'rp-grid');

    [
      ['🧭', 'Mes missions', 'Consulter les missions et les affectations qui vous concernent.', 'missions'],
      ['📥', 'Ma boîte de réception', 'Recevoir, traiter ou transmettre les tâches qui vous sont attribuées.', 'workflow'],
      ['👥', 'Mes responsabilités', 'Consulter le référentiel des fonctions et responsabilités.', 'responsibilities']
    ].forEach(([icon, title, description, tab]) => {
      const card = element('article', 'rp-card');

      card.append(
        element('h4', '', icon + ' ' + title),
        element('p', '', description),
        button('Ouvrir →', () => setActiveTab(tab, root), 'primary')
      );

      grid.appendChild(card);
    });

    panel.appendChild(grid);
    root.appendChild(panel);

    loadOverviewMetrics(root);
  }

  async function loadOverviewMetrics(root) {
    const panel = root.querySelector('[data-panel="overview"]');
    if (!panel) return;

    const setMetric = (key, value, detail) => {
      const card = panel.querySelector('[data-metric="' + key + '"]');
      if (!card) return;

      const strong = card.querySelector('strong');
      if (strong) strong.textContent = String(value);

      if (detail) {
        let small = card.querySelector('small');
        if (!small) {
          small = element('small');
          card.appendChild(small);
        }
        small.textContent = detail;
      }
    };

    try {
      const client = getClient();
      const organizationId = getOrganizationId();

      if (!organizationId) {
        throw new Error('Aucune organisation active.');
      }

      const missions = await fetchMissions();
      setMetric('missions', missions.length);

      const ids = missions.map(item => item.id).filter(Boolean);

      if (!ids.length) {
        setMetric('activities', 0);
        setMetric('reports', 0);
      } else {
        const [activities, reports] = await Promise.all([
          client
            .from('mission_activities')
            .select('id', { count: 'exact', head: true })
            .eq('organization_id', organizationId)
            .in('mission_id', ids),

          client
            .from('mission_reports')
            .select('id', { count: 'exact', head: true })
            .eq('organization_id', organizationId)
            .in('mission_id', ids)
        ]);

        if (activities.error) throw activities.error;
        if (reports.error) throw reports.error;

        setMetric('activities', activities.count || 0);
        setMetric('reports', reports.count || 0);
      }

      const inbox = await client
        .from('v_data_workflow_my_inbox')
        .select('task_id,status,is_overdue')
        .eq('organization_id', organizationId);

      if (inbox.error) throw inbox.error;

      const tasks = inbox.data || [];
      const actionable = tasks.filter(task =>
        [
          'assigned',
          'pending',
          'returned',
          'in_progress',
          'under_review'
        ].includes(task.status)
      );

      const overdue = actionable.filter(task => task.is_overdue).length;

      setMetric(
        'tasks',
        actionable.length,
        overdue + ' en retard • ' + tasks.length + ' tâche(s) dans votre boîte'
      );
    } catch (error) {
      console.warn(
        'U-MEAL PRO — Indicateurs du tableau de bord :',
        error
      );

      ['missions', 'activities', 'reports', 'tasks'].forEach(key => {
        const card = panel.querySelector('[data-metric="' + key + '"]');
        const value = card?.querySelector('strong');

        if (value && value.textContent === '…') {
          value.textContent = '—';
        }
      });
    }
  }

  // =======================================================
  // 6. MISSIONS : LECTURE ET AUTORISATIONS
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

    const { data, error } = await client
      .from('missions')
      .select(`
        id, organization_id, project_id, mission_code, title,
        mission_type, objective, start_date, end_date, destination,
        country, region, prefecture, sub_prefecture, locality,
        status, created_by, created_at
      `)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    let rows = data || [];

    if (!isOrganizationAdmin()) {
      const { data: assignments, error: assignmentError } = await client
        .from('mission_assignments')
        .select('mission_id')
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .eq('active', true);

      if (assignmentError) throw assignmentError;

      const assigned = new Set(
        (assignments || []).map(item => item.mission_id)
      );

      rows = rows.filter(mission => assigned.has(mission.id));
    }

    missionCache = rows;
    return rows;
  }

  function statusLabel(status) {
    const labels = {
      draft: 'Brouillon',
      planned: 'Planifiée',
      ongoing: 'En cours',
      completed: 'Terminée',
      suspended: 'Suspendue',
      cancelled: 'Annulée',
      archived: 'Archivée',
      pending: 'En attente',
      in_progress: 'En cours',
      assigned: 'Affectée',
      submitted: 'Transmis',
      under_review: 'En examen',
      returned: 'Retourné',
      approved: 'Validé',
      rejected: 'Rejeté'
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
      element('span', 'rp-badge', statusLabel(mission.status)),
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
        'Période : ' + formatDate(mission.start_date) +
        ' au ' + formatDate(mission.end_date)
      ),
      document.createElement('div')
    );

    card.appendChild(button(
      'Consulter les détails',
      () => showMissionDetails(mission, container)
    ));

    return card;
  }

  // =======================================================
  // 7. CREATION ET MODIFICATION D'UNE MISSION
  // =======================================================

  function createMissionForm(container, reload, existing) {
    const mission = existing || {};
    const form = element('form', 'rp-form');
    form.noValidate = true;

    const title = input('text', 'Titre de la mission', mission.title);
    const code = input('text', 'Code de la mission', mission.mission_code);

    const type = select([
      ['supervision', 'Supervision'],
      ['suivi', 'Suivi'],
      ['evaluation', 'Évaluation'],
      ['collecte', 'Collecte'],
      ['formation', 'Formation'],
      ['distribution', 'Distribution'],
      ['autre', 'Autre']
    ], mission.mission_type || 'suivi');

    const objective = textarea('Objectif de la mission', mission.objective);
    const destination = input('text', 'Destination', mission.destination);
    const country = input('text', 'Pays', mission.country);
    const region = input('text', 'Région', mission.region);
    const prefecture = input('text', 'Préfecture', mission.prefecture);
    const subPrefecture = input('text', 'Sous-préfecture', mission.sub_prefecture);
    const locality = input('text', 'Localité', mission.locality);

    const startDate = input(
      'date',
      '',
      formatDate(mission.start_date) === '—' ? '' : formatDate(mission.start_date)
    );

    const endDate = input(
      'date',
      '',
      formatDate(mission.end_date) === '—' ? '' : formatDate(mission.end_date)
    );

    const statusOptions = existing
      ? [
          ['draft', 'Brouillon'],
          ['planned', 'Planifiée'],
          ['ongoing', 'En cours'],
          ['completed', 'Terminée'],
          ['cancelled', 'Annulée'],
          ['suspended', 'Suspendue']
        ]
      : [
          ['draft', 'Brouillon'],
          ['planned', 'Planifiée']
        ];

    const existingStatusSupported = statusOptions.some(
      ([value]) => value === mission.status
    );

    const status = select(
      statusOptions,
      existingStatusSupported ? mission.status : 'draft'
    );

    if (existing && !existingStatusSupported) {
      status.disabled = true;
      status.title = 'Ce statut ne peut pas être modifié depuis ce formulaire.';
    }

    const message = element('div');
    const submit = element(
      'button',
      'rp-button primary',
      existing ? 'Enregistrer les modifications' : 'Enregistrer la mission'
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
      field('Sous-préfecture', subPrefecture),
      field('Localité', locality),
      field('Date de début', startDate),
      field('Date de fin', endDate),
      field('Statut initial', status),
      submit
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      if (!clean(title.value)) {
        showMessage(
          message,
          'Le titre de la mission est obligatoire.',
          true
        );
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

      try {
        const body = {
          action: existing ? 'mission_update' : 'mission_create',
          organization_id: getOrganizationId(),
          title: clean(title.value),
          mission_code: clean(code.value) || null,
          mission_type: type.value,
          objective: clean(objective.value) || null,
          destination: clean(destination.value) || null,
          country: clean(country.value) || null,
          region: clean(region.value) || null,
          prefecture: clean(prefecture.value) || null,
          sub_prefecture: clean(subPrefecture.value) || null,
          locality: clean(locality.value) || null,
          start_date: startDate.value || null,
          end_date: endDate.value || null
        };

        if (existing) {
          body.mission_id = existing.id;
        } else {
          body.status = status.value;
        }

        const result = await invokeSuperApi(body);

        if (
          existing &&
          !status.disabled &&
          status.value !== existing.status
        ) {
          await invokeSuperApi({
            action: 'mission_update_status',
            organization_id: mission.organization_id || getOrganizationId(),
            mission_id: existing.id,
            status: status.value
          });
        }

        showMessage(
          message,
          result.message || 'Mission enregistrée.',
          false
        );

        await reload();
      } catch (error) {
        showMessage(
          message,
          error.message || String(error),
          true
        );
      } finally {
        submit.disabled = false;
      }
    });

    container.append(form, message);
  }

  // =======================================================
  // 8. ACTIVITES DE MISSION
  // =======================================================

  function renderActivityForm(container, mission, reload) {
    const form = element('form', 'rp-form');
    form.noValidate = true;

    const title = input('text', 'Titre de l’activité');
    const description = textarea('Description');
    const zone = input('text', 'Zone d’intervention');
    const expected = textarea('Résultat attendu');
    const deliverable = input('text', 'Livrable attendu');
    const start = input('date', '');
    const due = input('date', '');

    const priority = select([
      ['low', 'Faible'],
      ['normal', 'Normale'],
      ['high', 'Élevée'],
      ['urgent', 'Urgente']
    ], 'normal');

    const message = element('div');
    const submit = element(
      'button',
      'rp-button primary',
      'Ajouter l’activité'
    );

    submit.type = 'submit';

    form.append(
      field('Intitulé *', title),
      field('Description', description),
      field('Zone', zone),
      field('Résultat attendu', expected),
      field('Livrable', deliverable),
      field('Date de début', start),
      field('Date limite', due),
      field('Priorité', priority),
      submit
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      if (!clean(title.value)) {
        showMessage(
          message,
          'Le titre de l’activité est obligatoire.',
          true
        );
        return;
      }

      if (start.value && due.value && due.value < start.value) {
        showMessage(
          message,
          'La date limite ne peut pas précéder la date de début.',
          true
        );
        return;
      }

      submit.disabled = true;

      try {
        const result = await invokeSuperApi({
          action: 'mission_activity_create',
          organization_id: mission.organization_id,
          mission_id: mission.id,
          title: clean(title.value),
          description: clean(description.value) || null,
          zone: clean(zone.value) || null,
          expected_result: clean(expected.value) || null,
          deliverable: clean(deliverable.value) || null,
          start_date: start.value || null,
          due_date: due.value || null,
          priority: priority.value
        });

        showMessage(
          message,
          result.message || 'Activité enregistrée.',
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
      }
    });

    container.append(form, message);
  }

  async function loadActivities(mission, target) {
    const client = getClient();

    const { data, error } = await client
      .from('mission_activities')
      .select(`
        id,title,description,zone,expected_result,deliverable,
        start_date,due_date,priority,status,completion_rate,assigned_to
      `)
      .eq('organization_id', mission.organization_id)
      .eq('mission_id', mission.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    target.replaceChildren();

    if (!data || !data.length) {
      target.appendChild(emptyState(
        'Aucune activité',
        'Aucune activité enregistrée pour cette mission.'
      ));
      return;
    }

    const table = createTable([
      'Activité',
      'Zone',
      'Échéance',
      'Priorité',
      'Statut',
      'Progression',
      'Action'
    ]);

    data.forEach(activity => {
      const row = element('tr');

      [
        activity.title,
        activity.zone || '—',
        formatDate(activity.due_date),
        activity.priority || 'normal',
        statusLabel(activity.status),
        String(activity.completion_rate || 0) + '%'
      ].forEach(value => {
        row.appendChild(element('td', '', value));
      });

      const actionCell = element('td');

      actionCell.appendChild(button(
        'Modifier',
        () => editActivity(activity, mission, target)
      ));

      row.appendChild(actionCell);
      table.body.appendChild(row);
    });

    target.appendChild(table.wrapper);
  }

  function editActivity(activity, mission, target) {
    const form = element('form', 'rp-form');

    const title = input('text', 'Titre', activity.title);
    const description = textarea('Description', activity.description);
    const zone = input('text', 'Zone', activity.zone);
    const expected = textarea('Résultat attendu', activity.expected_result);
    const deliverable = input('text', 'Livrable', activity.deliverable);

    const start = input(
      'date',
      '',
      formatDate(activity.start_date) === '—'
        ? ''
        : formatDate(activity.start_date)
    );

    const due = input(
      'date',
      '',
      formatDate(activity.due_date) === '—'
        ? ''
        : formatDate(activity.due_date)
    );

    const status = select([
      ['pending', 'En attente'],
      ['assigned', 'Affectée'],
      ['in_progress', 'En cours'],
      ['completed', 'Terminée'],
      ['cancelled', 'Annulée'],
      ['on_hold', 'Suspendue']
    ], activity.status || 'pending');

    const rate = input(
      'number',
      'Progression (%)',
      activity.completion_rate || 0
    );

    rate.min = '0';
    rate.max = '100';
    rate.step = '1';

    const priority = select([
      ['low', 'Faible'],
      ['normal', 'Normale'],
      ['high', 'Élevée'],
      ['urgent', 'Urgente']
    ], activity.priority || 'normal');

    const message = element('div');
    const submit = element('button', 'rp-button primary', 'Enregistrer');
    submit.type = 'submit';

    form.append(
      field('Titre', title),
      field('Description', description),
      field('Zone', zone),
      field('Résultat attendu', expected),
      field('Livrable', deliverable),
      field('Date de début', start),
      field('Date limite', due),
      field('Statut', status),
      field('Priorité', priority),
      field('Progression (%)', rate),
      submit,
      button('Annuler', () => loadActivities(mission, target))
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      const percentage = Number(rate.value);

      if (
        !clean(title.value) ||
        !Number.isInteger(percentage) ||
        percentage < 0 ||
        percentage > 100
      ) {
        showMessage(
          message,
          'Vérifie le titre et la progression (0 à 100).',
          true
        );
        return;
      }

      if (start.value && due.value && due.value < start.value) {
        showMessage(
          message,
          'La date limite ne peut pas précéder la date de début.',
          true
        );
        return;
      }

      submit.disabled = true;

      try {
        const result = await invokeSuperApi({
          action: 'mission_activity_update',
          organization_id: mission.organization_id,
          mission_id: mission.id,
          activity_id: activity.id,
          title: clean(title.value),
          description: clean(description.value) || null,
          zone: clean(zone.value) || null,
          expected_result: clean(expected.value) || null,
          deliverable: clean(deliverable.value) || null,
          start_date: start.value || null,
          due_date: due.value || null,
          status: status.value,
          priority: priority.value,
          completion_rate: percentage
        });

        showMessage(
          message,
          result.message || 'Activité mise à jour.',
          false
        );

        await loadActivities(mission, target);
      } catch (error) {
        showMessage(
          message,
          error.message || String(error),
          true
        );
      } finally {
        submit.disabled = false;
      }
    });

    target.replaceChildren(form, message);
  }

  // =======================================================
  // 9. RAPPORTS DE MISSION
  // =======================================================

  function renderReportForm(container, mission, reload) {
    const form = element('form', 'rp-form');
    form.noValidate = true;

    const title = input('text', 'Titre du rapport');
    const summary = textarea('Résumé exécutif');
    const completed = textarea('Activités réalisées');
    const results = textarea('Résultats obtenus');
    const difficulties = textarea('Difficultés rencontrées');
    const recommendations = textarea('Recommandations');
    const conclusion = textarea('Conclusion');

    const message = element('div');

    const submit = element(
      'button',
      'rp-button primary',
      'Enregistrer et transmettre le rapport'
    );

    submit.type = 'submit';

    form.append(
      field('Titre du rapport *', title),
      field('Résumé exécutif', summary),
      field('Activités réalisées', completed),
      field('Résultats obtenus', results),
      field('Difficultés', difficulties),
      field('Recommandations', recommendations),
      field('Conclusion', conclusion),
      submit
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      if (!clean(title.value)) {
        showMessage(
          message,
          'Le titre du rapport est obligatoire.',
          true
        );
        return;
      }

      submit.disabled = true;

      try {
        const result = await invokeSuperApi({
          action: 'mission_report_save',
          organization_id: mission.organization_id,
          mission_id: mission.id,
          title: clean(title.value),
          executive_summary: clean(summary.value) || null,
          activities_completed: clean(completed.value) || null,
          results_obtained: clean(results.value) || null,
          difficulties: clean(difficulties.value) || null,
          recommendations: clean(recommendations.value) || null,
          conclusion: clean(conclusion.value) || null,
          status: 'submitted'
        });

        showMessage(
          message,
          result.message || 'Rapport enregistré.',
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
      }
    });

    container.append(form, message);
  }

  async function canReviewMissionReports(mission) {
    if (isOrganizationAdmin()) return true;

    const userId = getUserId();
    if (!userId) return false;

    const client = getClient();

    const { data, error } = await client
      .from('mission_assignments')
      .select('assignment_role')
      .eq('organization_id', mission.organization_id)
      .eq('mission_id', mission.id)
      .eq('user_id', userId)
      .eq('active', true)
      .maybeSingle();

    if (error) throw error;

    return !!data &&
      ['mission_leader', 'supervisor'].includes(data.assignment_role);
  }

  async function loadReports(mission, target) {
    const client = getClient();

    const { data, error } = await client
      .from('mission_reports')
      .select(`
        id,
        title,
        executive_summary,
        status,
        submitted_at,
        author_id,
        reviewer_id,
        review_comment,
        reviewed_at
      `)
      .eq('organization_id', mission.organization_id)
      .eq('mission_id', mission.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    target.replaceChildren();

    if (!data || !data.length) {
      target.appendChild(emptyState(
        'Aucun rapport',
        'Aucun rapport enregistré pour cette mission.'
      ));
      return;
    }

    const canReview = await canReviewMissionReports(mission);

    const table = createTable([
      'Rapport',
      'Statut',
      'Transmission',
      'Observation',
      'Action'
    ]);

    data.forEach(report => {
      const row = element('tr');

      [
        report.title,
        statusLabel(report.status),
        formatDate(report.submitted_at),
        report.review_comment || '—'
      ].forEach(value => {
        row.appendChild(element('td', '', value));
      });

      const actionCell = element('td');

      if (
        canReview &&
        report.author_id !== getUserId() &&
        report.status === 'submitted'
      ) {
        actionCell.append(
          button(
            'Valider',
            () => reviewReport(mission, report, 'approve', target),
            'primary'
          ),
          button(
            'Retourner',
            () => reviewReport(mission, report, 'return', target)
          ),
          button(
            'Rejeter',
            () => reviewReport(mission, report, 'reject', target),
            'danger'
          )
        );
      } else {
        actionCell.textContent = '—';
      }

      row.appendChild(actionCell);
      table.body.appendChild(row);
    });

    target.appendChild(table.wrapper);
  }

  async function reviewReport(mission, report, decision, target) {
    const comment = window.prompt(
      decision === 'approve'
        ? 'Commentaire de validation (facultatif) :'
        : decision === 'reject'
          ? 'Motif du rejet :'
          : 'Motif du retour pour correction :'
    );

    if (comment === null) return;

    if (decision !== 'approve' && !clean(comment)) {
      window.alert(
        decision === 'reject'
          ? 'Le motif du rejet est obligatoire.'
          : 'Le motif du retour est obligatoire.'
      );
      return;
    }

    try {
      const result = await invokeSuperApi({
        action: 'mission_report_review',
        organization_id: mission.organization_id,
        report_id: report.id,
        decision,
        comment: clean(comment) || null
      });

      window.alert(
        result.message || 'Traitement du rapport effectué.'
      );

      await loadReports(mission, target);
    } catch (error) {
      window.alert(error.message || String(error));
    }
  }

  // =======================================================
  // 10. ACTIONS CORRECTIVES DE MISSION
  // =======================================================

  async function canManageMissionCorrectiveActions(mission) {
    if (isOrganizationAdmin()) return true;

    const userId = getUserId();
    if (!userId) return false;

    const client = getClient();

    const { data, error } = await client
      .from('mission_assignments')
      .select('assignment_role')
      .eq('organization_id', mission.organization_id)
      .eq('mission_id', mission.id)
      .eq('user_id', userId)
      .eq('active', true)
      .maybeSingle();

    if (error) throw error;

    return !!data &&
      ['mission_leader', 'supervisor'].includes(data.assignment_role);
  }

  function renderCorrectiveActionForm(container, mission, reload) {
    const form = element('form', 'rp-form');
    form.noValidate = true;

    const title = input('text', 'Intitulé de l’action corrective');
    const description = textarea('Description et mesures à prendre');
    const responsible = input('text', 'Nom du responsable');
    const dueDate = input('date', '');

    const message = element('div');

    const submit = element(
      'button',
      'rp-button primary',
      'Ajouter l’action corrective'
    );

    submit.type = 'submit';

    form.append(
      field('Action corrective *', title),
      field('Description', description),
      field('Responsable', responsible),
      field('Date limite', dueDate),
      submit
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      if (!clean(title.value)) {
        showMessage(
          message,
          'Le titre de l’action corrective est obligatoire.',
          true
        );
        return;
      }

      submit.disabled = true;

      try {
        const result = await invokeSuperApi({
          action: 'mission_add_action_item',
          organization_id: mission.organization_id,
          mission_id: mission.id,
          action_title: clean(title.value),
          action_description: clean(description.value) || null,
          responsible_name: clean(responsible.value) || null,
          due_date: dueDate.value || null
        });

        showMessage(
          message,
          result.message || 'Action corrective créée.',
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
      }
    });

    container.append(form, message);
  }

  function editCorrectiveAction(item, mission, target) {
    const form = element('form', 'rp-form');
    form.noValidate = true;

    const title = input('text', 'Intitulé', item.action_title);
    const description = textarea('Description', item.action_description);
    const responsible = input('text', 'Responsable', item.responsible_name);

    const dueDate = input(
      'date',
      '',
      formatDate(item.due_date) === '—' ? '' : formatDate(item.due_date)
    );

    const status = select([
      ['pending', 'En attente'],
      ['in_progress', 'En cours'],
      ['completed', 'Terminée'],
      ['cancelled', 'Annulée']
    ], item.status || 'pending');

    const message = element('div');

    const submit = element(
      'button',
      'rp-button primary',
      'Enregistrer les modifications'
    );

    submit.type = 'submit';

    form.append(
      field('Action corrective *', title),
      field('Description', description),
      field('Responsable', responsible),
      field('Date limite', dueDate),
      field('Statut', status),
      submit,
      button('Annuler', () => loadCorrectiveActions(mission, target))
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      if (!clean(title.value)) {
        showMessage(
          message,
          'Le titre de l’action corrective est obligatoire.',
          true
        );
        return;
      }

      submit.disabled = true;

      try {
        const result = await invokeSuperApi({
          action: 'mission_update_action_item',
          organization_id: mission.organization_id,
          action_item_id: item.id,
          action_title: clean(title.value),
          action_description: clean(description.value) || null,
          responsible_name: clean(responsible.value) || null,
          due_date: dueDate.value || null,
          status: status.value
        });

        showMessage(
          message,
          result.message || 'Action corrective mise à jour.',
          false
        );

        await loadCorrectiveActions(mission, target);
      } catch (error) {
        showMessage(
          message,
          error.message || String(error),
          true
        );
      } finally {
        submit.disabled = false;
      }
    });

    target.replaceChildren(form, message);
  }

  async function loadCorrectiveActions(mission, target) {
    const client = getClient();

    const { data, error } = await client
      .from('mission_action_items')
      .select(`
        id,action_title,action_description,responsible_name,
        due_date,status,created_at
      `)
      .eq('organization_id', mission.organization_id)
      .eq('mission_id', mission.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    target.replaceChildren();

    if (!data || !data.length) {
      target.appendChild(emptyState(
        'Aucune action corrective',
        'Aucune mesure corrective n’a encore été enregistrée pour cette mission.'
      ));
      return;
    }

    const canManage = await canManageMissionCorrectiveActions(mission);

    const table = createTable([
      'Action corrective',
      'Responsable',
      'Échéance',
      'Statut',
      'Description',
      'Action'
    ]);

    data.forEach(item => {
      const row = element('tr');

      [
        item.action_title,
        item.responsible_name || '—',
        formatDate(item.due_date),
        statusLabel(item.status),
        item.action_description || '—'
      ].forEach(value => {
        row.appendChild(element('td', '', value));
      });

      const actionCell = element('td');

      if (canManage) {
        actionCell.appendChild(button(
          'Modifier',
          () => editCorrectiveAction(item, mission, target)
        ));
      } else {
        actionCell.textContent = '—';
      }

      row.appendChild(actionCell);
      table.body.appendChild(row);
    });

    target.appendChild(table.wrapper);
  }

  // =======================================================
  // 11. DOCUMENTS ET TELEVERSEMENT STORAGE
  // =======================================================

  const DOCUMENT_TYPES = [
    ['report', 'Rapport'],
    ['photo', 'Photo'],
    ['attendance_sheet', 'Liste de présence'],
    ['terms_of_reference', 'Termes de référence'],
    ['mission_order', 'Ordre de mission'],
    ['other', 'Autre']
  ];

  const ALLOWED_DOCUMENT_TYPES = new Set(
    DOCUMENT_TYPES.map(item => item[0])
  );

  async function uploadMissionDocument(mission, file, metadata) {
    if (!file) {
      throw new Error('Aucun fichier sélectionné.');
    }

    if (file.size > MAX_FILE_SIZE) {
      throw new Error('Le fichier dépasse la limite de 100 Mo.');
    }

    if (!Number.isInteger(file.size) || file.size < 0) {
      throw new Error('Taille de fichier invalide.');
    }

    const organizationId = mission.organization_id;
    const missionId = mission.id;

    if (!organizationId || !missionId) {
      throw new Error('Organisation ou mission introuvable.');
    }

    if (!isValidUUID(organizationId) || !isValidUUID(missionId)) {
      throw new Error('Identifiant d’organisation ou de mission invalide.');
    }

    const documentType = clean(metadata?.document_type) || 'other';

    if (!ALLOWED_DOCUMENT_TYPES.has(documentType)) {
      throw new Error('Type de document non accepté par super-api v1.9.0.');
    }

    const client = getClient();
    const safeName = safeFileName(file.name);

    if (
      !safeName ||
      safeName.includes('/') ||
      safeName.includes('\\') ||
      safeName === '.' ||
      safeName === '..' ||
      safeName.includes('..')
    ) {
      throw new Error('Nom de fichier non autorisé.');
    }

    const fileName = Date.now() + '_' + safeName;

    // Chemin exigé par super-api v1.9.0 :
    // organization_id/mission_id/file_name
    const filePath = organizationId + '/' + missionId + '/' + fileName;

    // Le bucket réel de U-MEAL PRO est umeal-media.
    const { error: uploadError } = await client
      .storage
      .from(BUCKET)
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type || 'application/octet-stream'
      });

    if (uploadError) {
      throw new Error(
        'Échec du téléversement Storage : ' + uploadError.message
      );
    }

    try {
      const result = await invokeSuperApi({
        action: 'mission_add_document',
        organization_id: organizationId,
        mission_id: missionId,
        activity_id: metadata?.activity_id || null,
        document_type: documentType,
        file_name: fileName,
        file_path: filePath,
        mime_type: file.type || 'application/octet-stream',
        file_size: file.size,
        description: clean(metadata?.description) || null
      });

      return result;
    } catch (error) {
      // Suppression du fichier Storage si son enregistrement en base échoue.
      const { error: removeError } = await client
        .storage
        .from(BUCKET)
        .remove([filePath]);

      if (removeError) {
        console.error(
          'U-MEAL PRO : nettoyage Storage impossible après échec API :',
          removeError
        );
      }

      throw error;
    }
  }

  function renderDocumentForm(container, mission, reload) {
    const form = element('form', 'rp-form');
    form.noValidate = true;

    const type = select(DOCUMENT_TYPES, 'other');
    const file = input('file', '');
    file.required = true;

    const description = textarea('Description du document');
    const message = element('div');

    const submit = element(
      'button',
      'rp-button primary',
      'Téléverser le document'
    );

    submit.type = 'submit';

    form.append(
      field('Type de document', type),
      field('Fichier à téléverser *', file),
      field('Description', description),
      submit
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      const selectedFile = file.files && file.files[0];

      if (!selectedFile) {
        showMessage(message, 'Sélectionne un fichier.', true);
        return;
      }

      submit.disabled = true;
      submit.textContent = 'Téléversement en cours…';

      try {
        const result = await uploadMissionDocument(
          mission,
          selectedFile,
          {
            document_type: type.value,
            description: clean(description.value)
          }
        );

        showMessage(
          message,
          result.message || 'Document téléversé et enregistré.',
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
        submit.textContent = 'Téléverser le document';
      }
    });

    container.append(form, message);
  }

  async function loadDocuments(mission, target) {
    const client = getClient();

    const { data, error } = await client
      .from('mission_documents')
      .select(`
        id,
        document_type,
        file_name,
        file_path,
        mime_type,
        file_size,
        description,
        created_at
      `)
      .eq('organization_id', mission.organization_id)
      .eq('mission_id', mission.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    target.replaceChildren();

    if (!data || !data.length) {
      target.appendChild(emptyState(
        'Aucun document',
        'Aucun document associé à cette mission.'
      ));
      return;
    }

    const table = createTable([
      'Nom du fichier',
      'Type',
      'Taille',
      'Description',
      'Action'
    ]);

    data.forEach(doc => {
      const row = element('tr');

      row.append(
        element('td', '', doc.file_name),
        element('td', '', doc.document_type),
        element(
          'td',
          '',
          (Number(doc.file_size || 0) / 1024).toFixed(1) + ' Ko'
        ),
        element('td', '', doc.description || '—')
      );

      const actionCell = element('td');

      actionCell.appendChild(button(
        'Télécharger',
        async () => {
          try {
            const { data: signed, error: signedError } = await client
              .storage
              .from(BUCKET)
              .createSignedUrl(doc.file_path, 60);

            if (signedError) throw signedError;

            if (!signed || !signed.signedUrl) {
              throw new Error('Lien de téléchargement indisponible.');
            }

            const link = document.createElement('a');
            link.href = signed.signedUrl;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            document.body.appendChild(link);
            link.click();
            link.remove();
          } catch (downloadError) {
            window.alert(
              downloadError.message || String(downloadError)
            );
          }
        }
      ));

      row.appendChild(actionCell);
      table.body.appendChild(row);
    });

    target.appendChild(table.wrapper);
  }

  // =======================================================
  // 12. AFFECTATIONS DES MEMBRES
  // =======================================================

  function renderAssignmentForm(container, mission, reload) {
    const form = element('form', 'rp-form');
    form.noValidate = true;

    const userId = input('text', 'UUID de l’utilisateur à affecter');

    const role = select([
      ['mission_leader', 'Chef de mission'],
      ['supervisor', 'Superviseur'],
      ['member', 'Membre de mission'],
      ['observer', 'Observateur'],
      ['data_collector', 'Agent de collecte'],
      ['reporting_officer', 'Chargé de rapportage']
    ], 'member');

    const description = textarea('Description de l’affectation');
    const message = element('div');

    const submit = element(
      'button',
      'rp-button primary',
      'Affecter le membre'
    );

    submit.type = 'submit';

    form.append(
      field('Identifiant utilisateur *', userId),
      field('Rôle dans la mission', role),
      field('Description', description),
      submit
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();

      if (!isValidUUID(clean(userId.value))) {
        showMessage(
          message,
          'Saisis un UUID utilisateur valide.',
          true
        );
        return;
      }

      submit.disabled = true;

      try {
        const result = await invokeSuperApi({
          action: 'mission_assign',
          organization_id: mission.organization_id,
          mission_id: mission.id,
          user_id: clean(userId.value),
          assignment_role: role.value,
          description: clean(description.value) || null
        });

        showMessage(
          message,
          result.message || 'Affectation enregistrée.',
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
      }
    });

    container.append(form, message);
  }

  async function loadAssignments(mission, target) {
    const client = getClient();

    const { data, error } = await client
      .from('mission_assignments')
      .select(`
        id,
        user_id,
        assignment_role,
        description,
        active,
        created_at
      `)
      .eq('organization_id', mission.organization_id)
      .eq('mission_id', mission.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    target.replaceChildren();

    if (!data || !data.length) {
      target.appendChild(emptyState(
        'Aucune affectation',
        'Aucun membre affecté à cette mission.'
      ));
      return;
    }

    const table = createTable([
      'Utilisateur',
      'Rôle',
      'Description',
      'État',
      'Action'
    ]);

    data.forEach(assignment => {
      const row = element('tr');

      [
        assignment.user_id,
        assignment.assignment_role,
        assignment.description || '—',
        assignment.active ? 'Active' : 'Inactive'
      ].forEach(value => {
        row.appendChild(element('td', '', value));
      });

      const actionCell = element('td');

      if (isMissionManager()) {
        actionCell.appendChild(button(
          assignment.active ? 'Désaffecter' : 'Réactiver',
          async () => {
            try {
              if (!assignment.active) {
                const result = await invokeSuperApi({
                  action: 'mission_assign',
                  organization_id: mission.organization_id,
                  mission_id: mission.id,
                  user_id: assignment.user_id,
                  assignment_role: assignment.assignment_role,
                  description: assignment.description || null
                });

                window.alert(
                  result.message || 'Affectation réactivée.'
                );
              } else {
                const result = await invokeSuperApi({
                  action: 'mission_unassign',
                  organization_id: mission.organization_id,
                  mission_id: mission.id,
                  user_id: assignment.user_id
                });

                window.alert(
                  result.message || 'Membre désaffecté.'
                );
              }

              await loadAssignments(mission, target);
            } catch (actionError) {
              window.alert(
                actionError.message || String(actionError)
              );
            }
          },
          assignment.active ? 'danger' : 'primary'
        ));
      } else {
        actionCell.textContent = '—';
      }

      row.appendChild(actionCell);
      table.body.appendChild(row);
    });

    target.appendChild(table.wrapper);
  }

  // =======================================================
  // 13. HISTORIQUE ET NOTIFICATIONS
  // =======================================================

  async function loadMissionHistory(mission, target) {
    const client = getClient();

    const { data, error } = await client
      .from('mission_history')
      .select('id,actor_id,action,comment,created_at')
      .eq('organization_id', mission.organization_id)
      .eq('mission_id', mission.id)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw error;

    target.replaceChildren();

    if (!data || !data.length) {
      target.appendChild(emptyState(
        'Aucun historique',
        'Aucune opération enregistrée.'
      ));
      return;
    }

    const table = createTable([
      'Date',
      'Utilisateur',
      'Action',
      'Commentaire'
    ]);

    data.forEach(item => {
      addTableRow(table.body, [
        new Date(item.created_at).toLocaleString(),
        item.actor_id,
        item.action,
        item.comment || '—'
      ]);
    });

    target.appendChild(table.wrapper);
  }

  // =======================================================
  // 14. DETAILS COMPLETS D'UNE MISSION
  // =======================================================

  async function showMissionDetails(mission, container) {
    currentMission = mission;
    currentMissionContainer = container;

    container.replaceChildren();

    container.appendChild(button(
      '← Retour aux missions',
      () => {
        const root = container.closest('.rp-container');
        if (root) loadMissions(root);
      }
    ));

    container.appendChild(heading(
      mission.title,
      mission.objective || 'Aucun objectif renseigné.',
      mission.mission_code || 'DÉTAILS DE LA MISSION'
    ));

    if (isMissionManager()) {
      const editBox = element('div', 'rp-section');

      editBox.appendChild(heading(
        'Modifier la mission',
        'Mettez à jour les informations générales de la mission.',
        'ADMINISTRATION'
      ));

      const editToggle = button('Afficher le formulaire de modification');
      const editFormBox = element('div');
      editFormBox.hidden = true;

      editToggle.addEventListener('click', () => {
        editFormBox.hidden = !editFormBox.hidden;
        editToggle.textContent = editFormBox.hidden
          ? 'Afficher le formulaire de modification'
          : 'Masquer le formulaire';
      });

      createMissionForm(editFormBox, async () => {
        const root = container.closest('.rp-container');
        if (root) await loadMissions(root);
      }, mission);

      editBox.append(editToggle, editFormBox);
      container.appendChild(editBox);
    }

    const info = element('div', 'rp-grid');

    [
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
    ].forEach(([label, value]) => {
      const card = element('article', 'rp-card');

      card.append(
        element('small', '', label),
        element('h4', '', value || 'Non renseigné')
      );

      info.appendChild(card);
    });

    container.appendChild(info);

    const activitiesBox = element('div', 'rp-section');

    activitiesBox.appendChild(heading(
      'Activités de la mission',
      'Planification et suivi opérationnel.',
      'ACTIVITÉS'
    ));

    const activitiesList = element('div');
    activitiesBox.appendChild(activitiesList);

    if (isMissionManager()) {
      renderActivityForm(
        activitiesBox,
        mission,
        () => loadActivities(mission, activitiesList)
      );
    }

    const assignmentsBox = element('div', 'rp-section');

    assignmentsBox.appendChild(heading(
      'Équipe de mission',
      'Membres affectés à la mission.',
      'AFFECTATIONS'
    ));

    const assignmentsList = element('div');
    assignmentsBox.appendChild(assignmentsList);

    if (isMissionManager()) {
      renderAssignmentForm(
        assignmentsBox,
        mission,
        () => loadAssignments(mission, assignmentsList)
      );
    }

    const reportsBox = element('div', 'rp-section');

    reportsBox.appendChild(heading(
      'Rapports de mission',
      'Production, transmission et validation des rapports.',
      'RAPPORTAGE'
    ));

    const reportsList = element('div');
    reportsBox.appendChild(reportsList);

    renderReportForm(
      reportsBox,
      mission,
      () => loadReports(mission, reportsList)
    );

    const correctiveActionsBox = element('div', 'rp-section');

    correctiveActionsBox.appendChild(heading(
      'Actions correctives',
      'Suivi des mesures correctives, des responsables et des échéances.',
      'PLAN DE SUIVI'
    ));

    const correctiveActionsList = element('div');
    correctiveActionsBox.appendChild(correctiveActionsList);

    try {
      if (await canManageMissionCorrectiveActions(mission)) {
        renderCorrectiveActionForm(
          correctiveActionsBox,
          mission,
          () => loadCorrectiveActions(mission, correctiveActionsList)
        );
      }
    } catch (permissionError) {
      correctiveActionsBox.appendChild(element(
        'div',
        'rp-message error',
        permissionError.message || String(permissionError)
      ));
    }

    const documentsBox = element('div', 'rp-section');

    documentsBox.appendChild(heading(
      'Documents et pièces jointes',
      'Téléversement et consultation des documents.',
      'MÉDIATHÈQUE DE MISSION'
    ));

    const documentsList = element('div');
    documentsBox.appendChild(documentsList);

    renderDocumentForm(
      documentsBox,
      mission,
      () => loadDocuments(mission, documentsList)
    );

    const historyBox = element('div', 'rp-section');

    historyBox.appendChild(heading(
      'Historique de la mission',
      'Traçabilité des opérations effectuées.',
      'AUDIT'
    ));

    const historyList = element('div');
    historyBox.appendChild(historyList);

    container.append(
      activitiesBox,
      assignmentsBox,
      reportsBox,
      correctiveActionsBox,
      documentsBox,
      historyBox
    );

    const loaders = [
      () => loadActivities(mission, activitiesList),
      () => loadAssignments(mission, assignmentsList),
      () => loadReports(mission, reportsList),
      () => loadCorrectiveActions(mission, correctiveActionsList),
      () => loadDocuments(mission, documentsList),
      () => loadMissionHistory(mission, historyList)
    ];

    for (const load of loaders) {
      try {
        await load();
      } catch (error) {
        container.appendChild(element(
          'div',
          'rp-message error',
          error.message || String(error)
        ));
      }
    }
  }

  // =======================================================
  // 15. PAGE PRINCIPALE DES MISSIONS
  // =======================================================

  async function loadMissions(root) {
    const panel = root.querySelector('[data-panel="missions"]');
    if (!panel) return;

    const container = element('div');

    container.appendChild(heading(
      'Missions de terrain',
      'Consultez les missions de votre organisation et celles auxquelles vous êtes affecté.',
      'GESTION OPÉRATIONNELLE'
    ));

    const message = element('div');
    container.appendChild(message);

    const toolbar = element('div', 'rp-toolbar');

    toolbar.append(
      element('strong', '', 'Missions disponibles'),
      button('Actualiser', () => loadMissions(root))
    );

    container.appendChild(toolbar);

    if (isMissionManager()) {
      const createBox = element('div', 'rp-section');

      createBox.appendChild(heading(
        'Créer une mission',
        'Enregistrez une nouvelle mission dans l’organisation active.',
        'ADMINISTRATION'
      ));

      createMissionForm(
        createBox,
        () => loadMissions(root)
      );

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
        list.appendChild(emptyState(
          'Aucune mission disponible',
          'Aucune mission ne correspond à votre organisation ou à vos affectations.'
        ));
        return;
      }

      missions.forEach(mission => {
        list.appendChild(renderMissionCard(mission, container));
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
  // 16. CATALOGUE DES RESPONSABILITES
  // =======================================================

  function renderResponsibilities(root) {
    const panel = element('section', 'rp-panel');
    panel.dataset.panel = 'responsibilities';
    panel.hidden = true;

    panel.appendChild(heading(
      'Catalogue des responsabilités',
      'Découvrez les fonctions professionnelles disponibles dans U-MEAL PRO.',
      'RÉFÉRENTIEL DES FONCTIONS'
    ));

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
        grid.appendChild(emptyState(
          'Aucun résultat',
          'Aucune responsabilité ne correspond à votre recherche.'
        ));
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
  // 17. CIRCUIT DE TRAVAIL ET TÂCHES
  // =======================================================

  function renderWorkflow(root) {
    const panel = element('section', 'rp-panel');
    panel.dataset.panel = 'workflow';
    panel.hidden = true;

    panel.appendChild(heading(
      'Circuit de transmission et de validation',
      'Consultez et traitez les tâches qui vous sont attribuées.',
      'PROCESSUS MEAL'
    ));

    const message = element('div', 'rp-message');
    const toolbar = element('div', 'rp-toolbar');

    const refreshButton = button(
      'Actualiser',
      async () => loadMyTasks(root)
    );

    toolbar.append(
      element('strong', '', 'Mes tâches'),
      refreshButton
    );

    const tasks = element('div', 'rp-workflow-tasks');
    tasks.dataset.workflowTasks = 'true';

    panel.append(toolbar, message, tasks);

    const steps = element('div', 'rp-grid');

    [
      ['01', 'Collecte', 'L’agent recueille les informations sur le terrain.'],
      ['02', 'Transmission', 'Les données sont transmises au responsable désigné.'],
      ['03', 'Réception', 'Le destinataire accuse réception des éléments transmis.'],
      ['04', 'Contrôle qualité', 'Le Responsable MEAL examine les données.'],
      ['05', 'Correction', 'Les éléments non conformes sont retournés.'],
      ['06', 'Validation', 'Une personne autorisée valide les données.'],
      ['07', 'Archivage', 'Les données validées sont conservées avec leur historique.']
    ].forEach(([number, title, description]) => {
      const card = element('article', 'rp-card');

      card.append(
        element('span', 'rp-badge', number),
        element('h4', '', title),
        element('p', '', description)
      );

      steps.appendChild(card);
    });

    panel.appendChild(steps);
    root.appendChild(panel);
  }

  async function loadMyTasks(root) {
    const panel = root.querySelector('[data-panel="workflow"]');
    if (!panel) return;

    const target = panel.querySelector('[data-workflow-tasks]');
    const message = panel.querySelector('.rp-message');
    const refreshButton = panel.querySelector('.rp-toolbar .rp-button');

    if (!target || !message) return;

    const organizationId = getOrganizationId();

    if (!getUserId()) {
      showMessage(
        message,
        'Utilisateur connecté introuvable.',
        true
      );
      return;
    }

    if (!organizationId) {
      showMessage(
        message,
        'Aucune organisation active.',
        true
      );
      return;
    }

    if (refreshButton) {
      refreshButton.disabled = true;
      refreshButton.textContent = 'Actualisation…';
    }

    target.replaceChildren();

    showMessage(
      message,
      'Chargement de votre boîte de réception…',
      false
    );

    try {
      const client = getClient();

      const { data, error } = await client
        .from('v_data_workflow_my_inbox')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const tasks = Array.isArray(data) ? data : [];
      target.replaceChildren();

      if (!tasks.length) {
        target.appendChild(emptyState(
          'Boîte de réception vide',
          'Aucune tâche ne vous est actuellement attribuée. Les nouvelles transmissions apparaîtront ici.'
        ));

        showMessage(
          message,
          'Boîte de réception actualisée.',
          false
        );

        await loadOverviewMetrics(root);
        return;
      }

      const summary = element('div', 'rp-stats');

      const counts = [
        [
          'À traiter',
          tasks.filter(task =>
            ['assigned', 'pending', 'returned'].includes(task.status)
          ).length
        ],
        [
          'En cours',
          tasks.filter(task => task.status === 'in_progress').length
        ],
        [
          'À examiner',
          tasks.filter(task => task.status === 'under_review').length
        ],
        [
          'En retard',
          tasks.filter(task => task.is_overdue).length
        ]
      ];

      counts.forEach(([label, count]) => {
        const card = element('div', 'rp-stat');
        card.append(
          element('strong', '', count),
          element('span', '', label)
        );
        summary.appendChild(card);
      });

      target.appendChild(summary);

      tasks.forEach(task => {
        const taskId = task.task_id || task.id;
        const card = element('article', 'rp-card');
        const title = task.task_title || task.title || 'Tâche sans titre';
        const step = task.step_name || task.step_code || 'Étape non précisée';
        const category = task.inbox_category || statusLabel(task.status);

        card.append(
          element('span', 'rp-badge', category),
          element('h4', '', title),
          element('p', '', task.task_description || 'Aucune description.')
        );

        const meta = element('div', 'rp-task-meta');

        [
          'Étape : ' + step,
          'Responsable : ' + (task.responsible_role || '—'),
          'Type : ' + (task.action_type || '—'),
          'Circuit : ' + (task.template_name || task.template_code || '—'),
          'Priorité : ' + (task.priority || 'Normale'),
          'Échéance : ' + formatDate(task.due_at)
        ].forEach(label => {
          meta.appendChild(element('span', '', label));
        });

        if (task.is_overdue) {
          meta.appendChild(element(
            'span',
            'rp-overdue',
            'En retard : ' + (task.days_overdue || 0) + ' jour(s)'
          ));
        }

        card.appendChild(meta);

        if (task.review_comment) {
          const review = element(
            'div',
            'rp-message' + (task.status === 'returned' ? ' error' : '')
          );

          review.textContent = 'Observation / motif : ' + task.review_comment;
          card.appendChild(review);
        }

        const actions = element('div', 'rp-actions');

        if (['assigned', 'pending', 'returned'].includes(task.status)) {
          actions.appendChild(button(
            'Démarrer le traitement',
            () => processTask(task, 'start', root),
            'primary'
          ));
        }

        if (
          task.status === 'in_progress' &&
          task.action_type === 'collect'
        ) {
          actions.appendChild(button(
            'Transmettre à l’étape suivante',
            () => processTask(task, 'submit', root),
            'primary'
          ));
        }

        if (
          task.status === 'under_review' &&
          task.action_type !== 'collect'
        ) {
          actions.append(
            button(
              'Valider et transmettre',
              () => processTask(task, 'approve', root),
              'primary'
            ),
            button(
              'Retourner pour correction',
              () => processTask(task, 'return', root)
            ),
            button(
              'Rejeter',
              () => processTask(task, 'reject', root),
              'danger'
            )
          );
        }

        if (actions.children.length) {
          card.appendChild(actions);
        }

        card.appendChild(button(
          'Voir l’historique',
          () => loadTaskHistory(taskId, card)
        ));

        target.appendChild(card);
      });

      showMessage(
        message,
        tasks.length + ' tâche(s) chargée(s) dans votre boîte de réception.',
        false
      );

      await loadOverviewMetrics(root);
    } catch (error) {
      target.replaceChildren();

      showMessage(
        message,
        'Impossible de charger la boîte de réception : ' +
          (error.message || String(error)),
        true
      );

      console.error(
        'U-MEAL PRO — Boîte de réception :',
        error
      );
    } finally {
      if (refreshButton) {
        refreshButton.disabled = false;
        refreshButton.textContent = 'Actualiser';
      }
    }
  }

  async function loadTaskHistory(taskId, card) {
    if (!taskId) return;

    const existing = card.querySelector('.rp-task-history');

    if (existing) {
      existing.remove();
      return;
    }

    const historyBox = element(
      'div',
      'rp-task-history',
      'Chargement de l’historique…'
    );

    card.appendChild(historyBox);

    try {
      const client = getClient();

      const { data, error } = await client
        .from('data_workflow_history')
        .select(`
          action,previous_status,new_status,comment,
          created_at,actor_id
        `)
        .eq('task_id', taskId)
        .order('created_at', { ascending: false })
        .limit(30);

      if (error) throw error;

      historyBox.replaceChildren();

      if (!data?.length) {
        historyBox.textContent =
          'Aucun événement historisé pour cette tâche.';
        return;
      }

      data.forEach(item => {
        const line = element('p');

        line.textContent =
          new Date(item.created_at).toLocaleString() +
          ' • ' + item.action +
          ' • ' + (item.previous_status || '—') +
          ' → ' + (item.new_status || '—') +
          (item.comment ? ' • ' + item.comment : '');

        historyBox.appendChild(line);
      });
    } catch (error) {
      historyBox.textContent =
        'Historique indisponible : ' + (error.message || String(error));
    }
  }

  // =======================================================
  // 18. TRAITEMENT DU WORKFLOW - SUPER-API v1.9.0
  // =======================================================

  async function processTask(task, workflowAction, root) {
    const labels = {
      start: 'Démarrage',
      submit: 'Transmission',
      approve: 'Validation',
      return: 'Retour pour correction',
      reject: 'Rejet',
      cancel: 'Annulation'
    };

    const allowedActions = [
      'start',
      'submit',
      'approve',
      'return',
      'reject',
      'cancel'
    ];

    if (!allowedActions.includes(workflowAction)) {
      window.alert('Action de workflow non autorisée.');
      return;
    }

    const taskId = task.task_id || task.id;

    if (!taskId) {
      window.alert(
        'Identifiant de tâche introuvable. Actualisez la boîte de réception.'
      );
      return;
    }

    let comment = null;

    if (['return', 'reject'].includes(workflowAction)) {
      comment = window.prompt(
        'Indiquez le motif obligatoire de cette opération :'
      );

      if (comment === null) return;

      if (!clean(comment)) {
        window.alert('Un motif détaillé est obligatoire.');
        return;
      }
    } else if (['submit', 'approve', 'cancel'].includes(workflowAction)) {
      comment = window.prompt('Commentaire (facultatif) :');
      if (comment === null) return;
    }

    try {
      const result = await invokeSuperApi({
        action: 'process_workflow_task',
        workflow_action: workflowAction,
        task_id: taskId,
        comment: clean(comment) || null
      });

      window.alert(
        result.message ||
        (labels[workflowAction] || 'Opération') + ' effectué.'
      );

      await loadMyTasks(root);
      await loadOverviewMetrics(root);
    } catch (error) {
      window.alert(
        'Échec de l’opération : ' + (error.message || String(error))
      );

      console.error(
        'U-MEAL PRO — Traitement workflow :',
        error
      );
    }
  }

  // =======================================================
  // 19. RENDU PRINCIPAL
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

    missionsPanel.appendChild(heading(
      'Missions de terrain',
      'Chargement des missions…',
      'GESTION OPÉRATIONNELLE'
    ));

    root.appendChild(missionsPanel);

    renderResponsibilities(root);
    renderWorkflow(root);

    root.appendChild(element(
      'div',
      'rp-version',
      'U-MEAL PRO — Responsabilités et missions — v' + VERSION
    ));

    container.replaceChildren(root);
    setActiveTab(activeTab, root);
  }

  // =======================================================
  // 20. ENREGISTREMENT DU MODULE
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
    ' chargé — compatible super-api v1.9.0.'
  );

})();
