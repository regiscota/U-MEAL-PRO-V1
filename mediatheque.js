/* =========================================================
   U-MEAL PRO
   MODULE MÉDIATHÈQUE
   Version 1.0
   Photos - Vidéos - Documents - Archives
   Supabase Storage privé
   ========================================================= */

(function () {
  'use strict';

  window.UM = window.UM || {};
  UM.pages = UM.pages || {};

  const VERSION = '1.0';
  const BUCKET = 'umeal-media';

  const CATEGORIES = {
    photos: {
      label: 'Photos',
      icon: '▧',
      description: 'Photos des activités et missions'
    },
    videos: {
      label: 'Vidéos',
      icon: '▷',
      description: 'Vidéos de terrain et témoignages'
    },
    documents: {
      label: 'Documents',
      icon: '▤',
      description: 'Rapports, fichiers et documents'
    },
    archives: {
      label: 'Archives',
      icon: '▣',
      description: 'Fichiers archivés'
    }
  };

  let state = {
    files: [],
    category: 'all',
    search: '',
    loading: false,
    organizationId: null
  };

  /* =====================================================
     OUTILS GÉNÉRAUX
     ===================================================== */

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, function (char) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
      }[char];
    });
  }

  function getOrganizationId() {
    if (typeof UM.organization !== 'function') {
      return null;
    }

    const organization = UM.organization();

    if (!organization) return null;

    if (typeof organization === 'string') {
      return organization;
    }

    return organization.id || organization.organization_id || null;
  }

  function getSupabase() {
    if (typeof UM.getSupabase !== 'function') {
      throw new Error('Connexion Supabase indisponible.');
    }

    const client = UM.getSupabase();

    if (!client) {
      throw new Error('Client Supabase non initialisé.');
    }

    return client;
  }

  function isOnline() {
    return typeof UM.isOnline === 'function'
      ? UM.isOnline()
      : navigator.onLine;
  }

  function hasPermission(permission) {
    if (typeof UM.can !== 'function') {
      return false;
    }

    try {
      return UM.can(permission, state.organizationId) === true;
    } catch (error) {
      return false;
    }
  }

  function notify(message, type) {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type || 'info');
    } else {
      alert(message);
    }
  }

  function formatSize(bytes) {
    if (!bytes || bytes <= 0) return '0 Ko';

    if (bytes < 1024 * 1024) {
      return (bytes / 1024).toFixed(1) + ' Ko';
    }

    return (bytes / (1024 * 1024)).toFixed(2) + ' Mo';
  }

  function formatDate(date) {
    if (!date) return 'Date inconnue';

    const value = new Date(date);

    if (Number.isNaN(value.getTime())) {
      return 'Date inconnue';
    }

    return value.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  function getFileCategory(file) {
    const path = file.name || '';

    for (const category of Object.keys(CATEGORIES)) {
      if (path.startsWith(category + '/')) {
        return category;
      }
    }

    return 'documents';
  }

  function getFileType(file) {
    const name = (file.name || '').toLowerCase();

    if (/\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(name)) {
      return 'image';
    }

    if (/\.(mp4|mov|avi|webm|mkv)$/i.test(name)) {
      return 'video';
    }

    if (/\.pdf$/i.test(name)) {
      return 'pdf';
    }

    if (/\.(doc|docx|odt)$/i.test(name)) {
      return 'word';
    }

    if (/\.(xls|xlsx|csv|ods)$/i.test(name)) {
      return 'excel';
    }

    if (/\.(ppt|pptx|odp)$/i.test(name)) {
      return 'presentation';
    }

    return 'file';
  }

  function getFileIcon(type) {
    const icons = {
      image: '▧',
      video: '▷',
      pdf: 'PDF',
      word: 'W',
      excel: 'X',
      presentation: 'P',
      file: '▤'
    };

    return icons[type] || '▤';
  }

  function safeFileName(name) {
    return String(name || 'fichier')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/_+/g, '_')
      .slice(0, 150);
  }

  function uniqueId() {
    if (window.crypto && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }

    return Date.now().toString(36) +
      Math.random().toString(36).slice(2);
  }

  function storagePath(category, filename) {
    return (
      state.organizationId +
      '/' +
      category +
      '/' +
      filename
    );
  }

  function confirmAction(message) {
    if (typeof UM.confirm === 'function') {
      return UM.confirm(message);
    }

    return Promise.resolve(window.confirm(message));
  }

  /* =====================================================
     STYLES DU MODULE
     ===================================================== */

  function installStyles() {
    if (document.getElementById('um-media-styles')) return;

    const style = document.createElement('style');
    style.id = 'um-media-styles';

    style.textContent = `
      .um-media-container {
        width: 100%;
        color: #263238;
      }

      .um-media-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 15px;
        margin-bottom: 22px;
      }

      .um-media-header h2 {
        margin: 0 0 6px;
        color: #356B35;
      }

      .um-media-subtitle {
        color: #718096;
        font-size: 13px;
      }

      .um-media-actions {
        display: flex;
        gap: 9px;
        flex-wrap: wrap;
      }

      .um-media-button {
        border: none;
        border-radius: 7px;
        padding: 10px 15px;
        cursor: pointer;
        font-weight: 600;
        font-size: 13px;
      }

      .um-media-primary {
        background: #356B35;
        color: #fff;
      }

      .um-media-secondary {
        background: #79502F;
        color: #fff;
      }

      .um-media-light {
        background: #edf2ed;
        color: #356B35;
      }

      .um-media-danger {
        background: #713C45;
        color: #fff;
      }

      .um-media-button:disabled {
        opacity: .5;
        cursor: not-allowed;
      }

      .um-media-stats {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 13px;
        margin-bottom: 22px;
      }

      .um-media-stat {
        padding: 17px;
        background: #fff;
        border-radius: 10px;
        border: 1px solid #e5e9e5;
        box-shadow: 0 2px 7px rgba(0,0,0,.04);
      }

      .um-media-stat-label {
        color: #718096;
        font-size: 12px;
        margin-bottom: 8px;
      }

      .um-media-stat-value {
        color: #356B35;
        font-size: 25px;
        font-weight: 700;
      }

      .um-media-toolbar {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        margin-bottom: 17px;
      }

      .um-media-search {
        flex: 1;
        min-width: 180px;
        padding: 11px;
        border: 1px solid #dce3dc;
        border-radius: 7px;
        outline-color: #356B35;
      }

      .um-media-select {
        min-width: 150px;
        padding: 10px;
        border: 1px solid #dce3dc;
        border-radius: 7px;
        background: #fff;
      }

      .um-media-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 18px;
      }

      .um-media-tab {
        padding: 9px 13px;
        border: 1px solid #dce3dc;
        border-radius: 20px;
        background: #fff;
        color: #526052;
        cursor: pointer;
        font-size: 12px;
      }

      .um-media-tab.active {
        background: #356B35;
        color: #fff;
        border-color: #356B35;
      }

      .um-media-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
        gap: 15px;
      }

      .um-media-card {
        min-width: 0;
        overflow: hidden;
        background: #fff;
        border: 1px solid #e5e9e5;
        border-radius: 10px;
        box-shadow: 0 2px 7px rgba(0,0,0,.04);
      }

      .um-media-preview {
        height: 145px;
        background: #f1f4f1;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
      }

      .um-media-preview img,
      .um-media-preview video {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }

      .um-media-file-icon {
        color: #356B35;
        font-size: 34px;
        font-weight: 700;
      }

      .um-media-card-body {
        padding: 12px;
      }

      .um-media-card-title {
        font-size: 13px;
        font-weight: 700;
        overflow-wrap: anywhere;
        margin-bottom: 8px;
      }

      .um-media-card-meta {
        font-size: 11px;
        color: #718096;
        line-height: 1.7;
      }

      .um-media-card-actions {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        margin-top: 11px;
      }

      .um-media-card-actions button {
        flex: 1;
        min-width: 65px;
        font-size: 11px;
        padding: 7px;
      }

      .um-media-empty {
        padding: 35px 15px;
        text-align: center;
        background: #fff;
        border: 1px dashed #ccd6cc;
        border-radius: 10px;
        color: #718096;
        grid-column: 1 / -1;
      }

      .um-media-progress {
        margin: 12px 0;
        padding: 12px;
        background: #edf2ed;
        border-radius: 8px;
        font-size: 13px;
      }

      .um-media-progress progress {
        width: 100%;
        margin-top: 8px;
        accent-color: #356B35;
      }

      .um-media-notice {
        padding: 12px;
        margin-bottom: 18px;
        border-radius: 8px;
        background: #fff7e8;
        color: #79502F;
        font-size: 12px;
        line-height: 1.6;
      }

      .um-media-footer {
        margin-top: 20px;
        color: #718096;
        font-size: 11px;
        text-align: right;
      }

      @media (max-width: 700px) {
        .um-media-stats {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .um-media-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 9px;
        }

        .um-media-preview {
          height: 115px;
        }

        .um-media-card-body {
          padding: 9px;
        }
      }

      @media (max-width: 380px) {
        .um-media-grid {
          grid-template-columns: 1fr;
        }
      }
    `;

    document.head.appendChild(style);
  }

  /* =====================================================
     CHARGEMENT DES FICHIERS
     ===================================================== */

  async function loadCategory(category) {
    const client = getSupabase();

    const { data, error } = await client.storage
      .from(BUCKET)
      .list(state.organizationId + '/' + category, {
        limit: 100,
        sortBy: {
          column: 'created_at',
          order: 'desc'
        }
      });

    if (error) {
      throw error;
    }

    return (data || [])
      .filter(item => item.name && item.id)
      .map(item => ({
        ...item,
        category,
        path: state.organizationId + '/' + category + '/' + item.name
      }));
  }

  async function loadFiles() {
    if (!state.organizationId) {
      throw new Error('Aucune organisation active.');
    }

    if (!isOnline()) {
      throw new Error(
        'La consultation de la médiathèque nécessite une connexion Internet.'
      );
    }

    state.loading = true;

    try {
      const categories = Object.keys(CATEGORIES);

      const results = await Promise.all(
        categories.map(category => loadCategory(category))
      );

      state.files = results.flat();

      state.files.sort((a, b) => {
        const dateA = new Date(a.created_at || 0).getTime();
        const dateB = new Date(b.created_at || 0).getTime();

        return dateB - dateA;
      });

      return state.files;

    } finally {
      state.loading = false;
    }
  }

  /* =====================================================
     APERÇU DES FICHIERS
     ===================================================== */

  async function getSignedUrl(path) {
    const client = getSupabase();

    const { data, error } = await client.storage
      .from(BUCKET)
      .createSignedUrl(path, 300);

    if (error) throw error;

    return data.signedUrl;
  }

  async function previewFile(file) {
    try {
      if (!isOnline()) {
        notify('Une connexion Internet est nécessaire.', 'warning');
        return;
      }

      const url = await getSignedUrl(file.path);
      const type = getFileType(file);

      if (type === 'image') {
        const image = document.createElement('img');

        image.src = url;
        image.alt = file.name;
        image.style.maxWidth = '100%';
        image.style.maxHeight = '75vh';
        image.style.display = 'block';
        image.style.margin = 'auto';

        showPreviewModal(file.name, image);
        return;
      }

      if (type === 'video') {
        const video = document.createElement('video');

        video.src = url;
        video.controls = true;
        video.autoplay = false;
        video.style.width = '100%';
        video.style.maxHeight = '70vh';

        showPreviewModal(file.name, video);
        return;
      }

      if (type === 'pdf') {
        window.open(url, '_blank', 'noopener,noreferrer');
        return;
      }

      await downloadFile(file);

    } catch (error) {
      console.error('Erreur aperçu médiathèque:', error);
      notify('Impossible d’ouvrir ce fichier.', 'error');
    }
  }

  function showPreviewModal(title, element) {
    const overlay = document.createElement('div');

    overlay.style.cssText = `
      position:fixed;
      inset:0;
      z-index:99999;
      background:rgba(0,0,0,.82);
      display:flex;
      align-items:center;
      justify-content:center;
      padding:15px;
    `;

    const panel = document.createElement('div');

    panel.style.cssText = `
      background:#fff;
      padding:15px;
      border-radius:10px;
      width:min(900px,100%);
      max-height:90vh;
      overflow:auto;
    `;

    const header = document.createElement('div');

    header.style.cssText = `
      display:flex;
      justify-content:space-between;
      align-items:center;
      gap:10px;
      margin-bottom:12px;
      font-weight:700;
      overflow-wrap:anywhere;
    `;

    const label = document.createElement('span');
    label.textContent = title;

    const close = document.createElement('button');
    close.textContent = 'Fermer';
    close.className = 'um-media-button um-media-danger';

    close.addEventListener('click', () => {
      overlay.remove();
    });

    header.append(label, close);
    panel.append(header, element);
    overlay.appendChild(panel);

    overlay.addEventListener('click', event => {
      if (event.target === overlay) {
        overlay.remove();
      }
    });

    document.body.appendChild(overlay);
  }

  /* =====================================================
     TÉLÉCHARGEMENT
     ===================================================== */

  async function downloadFile(file) {
    try {
      if (!isOnline()) {
        notify('Une connexion Internet est nécessaire.', 'warning');
        return;
      }

      const url = await getSignedUrl(file.path);

      const link = document.createElement('a');
      link.href = url;
      link.download = file.name.split('/').pop();
      link.target = '_blank';
      link.rel = 'noopener noreferrer';

      document.body.appendChild(link);
      link.click();
      link.remove();

    } catch (error) {
      console.error('Erreur téléchargement:', error);
      notify('Téléchargement impossible.', 'error');
    }
  }

  /* =====================================================
     IMPORTATION DES FICHIERS
     ===================================================== */

  async function uploadFiles(files, category, progressElement) {
    if (!hasPermission('create')) {
      throw new Error(
        'Vous ne disposez pas des autorisations nécessaires pour importer.'
      );
    }

    if (!isOnline()) {
      throw new Error(
        'Importation impossible hors connexion. Une version avec file d’attente hors ligne sera ajoutée ultérieurement.'
      );
    }

    const client = getSupabase();
    const uploaded = [];

    for (let index = 0; index < files.length; index++) {
      const file = files[index];

      if (!(file instanceof File)) continue;

      if (file.size > 100 * 1024 * 1024) {
        throw new Error(
          'Le fichier "' + file.name + '" dépasse la limite de 100 Mo.'
        );
      }

      const filename = uniqueId() + '-' + safeFileName(file.name);
      const path = storagePath(category, filename);

      if (progressElement) {
        progressElement.textContent =
          'Importation : ' + (index + 1) + '/' + files.length +
          ' — ' + file.name;
      }

      const { error } = await client.storage
        .from(BUCKET)
        .upload(path, file, {
          cacheControl: '3600',
          contentType: file.type || 'application/octet-stream',
          upsert: false
        });

      if (error) {
        throw error;
      }

      uploaded.push(path);
    }

    return uploaded;
  }

  async function openUploadDialog() {
    if (!hasPermission('create')) {
      notify('Vous ne pouvez pas importer de fichiers.', 'error');
      return;
    }

    const wrapper = document.createElement('div');

    const description = document.createElement('p');
    description.textContent =
      'Sélectionnez une catégorie et les fichiers à importer.';

    const categoryLabel = document.createElement('label');
    categoryLabel.textContent = 'Catégorie';

    const select = document.createElement('select');
    select.className = 'um-media-select';
    select.style.width = '100%';

    Object.entries(CATEGORIES)
      .filter(([key]) => key !== 'archives')
      .forEach(([key, value]) => {
        const option = document.createElement('option');
        option.value = key;
        option.textContent = value.label;
        select.appendChild(option);
      });

    const fileLabel = document.createElement('label');
    fileLabel.textContent = 'Fichiers à importer';
    fileLabel.style.display = 'block';
    fileLabel.style.marginTop = '15px';

    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.style.display = 'block';
    input.style.width = '100%';
    input.style.marginTop = '8px';

    const progress = document.createElement('div');
    progress.className = 'um-media-progress';
    progress.style.display = 'none';

    wrapper.append(
      description,
      categoryLabel,
      select,
      fileLabel,
      input,
      progress
    );

    if (typeof UM.modal === 'function') {
      UM.modal('Importer des fichiers', wrapper, {
        size: 'medium'
      });
    } else {
      notify('Composant de fenêtre indisponible.', 'error');
      return;
    }

    const modal = wrapper.closest('.modal') ||
      wrapper.closest('[role="dialog"]') ||
      wrapper.parentElement;

    const buttons = modal
      ? modal.querySelectorAll('button')
      : [];

    let submitButton = null;

    buttons.forEach(button => {
      const text = (button.textContent || '').toLowerCase();

      if (
        text.includes('enregistrer') ||
        text.includes('valider') ||
        text.includes('confirmer') ||
        text.includes('importer')
      ) {
        submitButton = button;
      }
    });

    if (!submitButton) {
      const button = document.createElement('button');
      button.className = 'um-media-button um-media-primary';
      button.textContent = 'Lancer l’importation';
      button.style.marginTop = '15px';
      wrapper.appendChild(button);
      submitButton = button;
    }

    submitButton.addEventListener('click', async event => {
      event.preventDefault();

      if (!input.files || input.files.length === 0) {
        notify('Veuillez sélectionner au moins un fichier.', 'warning');
        return;
      }

      submitButton.disabled = true;
      progress.style.display = 'block';

      try {
        await uploadFiles(
          Array.from(input.files),
          select.value,
          progress
        );

        notify('Importation terminée avec succès.', 'success');

        await refresh();

        const closeButton = modal
          ? modal.querySelector(
              '[data-dismiss="modal"], .modal-close, .close'
            )
          : null;

        if (closeButton) closeButton.click();

      } catch (error) {
        console.error('Erreur importation:', error);
        notify(error.message || 'Échec de l’importation.', 'error');

      } finally {
        submitButton.disabled = false;
      }
    });
  }

  /* =====================================================
     ARCHIVAGE
     ===================================================== */

  async function archiveFile(file) {
    if (!hasPermission('edit')) {
      notify('Vous ne pouvez pas archiver ce fichier.', 'error');
      return;
    }

    if (file.category === 'archives') {
      notify('Ce fichier est déjà archivé.', 'info');
      return;
    }

    const accepted = await confirmAction(
      'Voulez-vous déplacer ce fichier vers les archives ?'
    );

    if (!accepted) return;

    try {
      const client = getSupabase();

      const filename = file.name.split('/').pop();
      const destination = storagePath('archives', filename);

      const { error } = await client.storage
        .from(BUCKET)
        .move(file.path, destination);

      if (error) throw error;

      notify('Fichier archivé avec succès.', 'success');

      await refresh();

    } catch (error) {
      console.error('Erreur archivage:', error);
      notify(
        'Archivage impossible. Vérifiez les autorisations Storage.',
        'error'
      );
    }
  }

  /* =====================================================
     SUPPRESSION
     ===================================================== */

  async function deleteFile(file) {
    if (!hasPermission('delete')) {
      notify('Vous ne pouvez pas supprimer ce fichier.', 'error');
      return;
    }

    const accepted = await confirmAction(
      'Attention : cette suppression est définitive. Continuer ?'
    );

    if (!accepted) return;

    try {
      const client = getSupabase();

      const { error } = await client.storage
        .from(BUCKET)
        .remove([file.path]);

      if (error) throw error;

      notify('Fichier supprimé.', 'success');

      await refresh();

    } catch (error) {
      console.error('Erreur suppression:', error);
      notify(
        'Suppression impossible. Vérifiez les autorisations Storage.',
        'error'
      );
    }
  }

  /* =====================================================
     FILTRAGE
     ===================================================== */

  function getFilteredFiles() {
    let files = [...state.files];

    if (state.category !== 'all') {
      files = files.filter(file => file.category === state.category);
    }

    if (state.search.trim()) {
      const search = state.search.toLowerCase();

      files = files.filter(file =>
        file.name.toLowerCase().includes(search)
      );
    }

    return files;
  }

  /* =====================================================
     CARTES DES FICHIERS
     ===================================================== */

  function createFileCard(file) {
    const type = getFileType(file);
    const category = CATEGORIES[file.category];

    const card = document.createElement('article');
    card.className = 'um-media-card';

    const preview = document.createElement('div');
    preview.className = 'um-media-preview';

    const icon = document.createElement('div');
    icon.className = 'um-media-file-icon';
    icon.textContent = getFileIcon(type);

    preview.appendChild(icon);

    const body = document.createElement('div');
    body.className = 'um-media-card-body';

    const title = document.createElement('div');
    title.className = 'um-media-card-title';
    title.textContent = file.name.split('/').pop();

    const meta = document.createElement('div');
    meta.className = 'um-media-card-meta';

    meta.textContent =
      (category ? category.label : 'Fichier') +
      ' · ' +
      formatSize(file.metadata?.size || 0) +
      ' · ' +
      formatDate(file.created_at);

    const actions = document.createElement('div');
    actions.className = 'um-media-card-actions';

    const previewButton = createButton('Voir', 'um-media-light', () => {
      previewFile(file);
    });

    const downloadButton = createButton(
      'Télécharger',
      'um-media-primary',
      () => downloadFile(file)
    );

    actions.append(previewButton, downloadButton);

    if (file.category !== 'archives' && hasPermission('edit')) {
      actions.appendChild(
        createButton('Archiver', 'um-media-secondary', () => {
          archiveFile(file);
        })
      );
    }

    if (hasPermission('delete')) {
      actions.appendChild(
        createButton('Supprimer', 'um-media-danger', () => {
          deleteFile(file);
        })
      );
    }

    body.append(title, meta, actions);
    card.append(preview, body);

    if (type === 'image') {
      getSignedUrl(file.path)
        .then(url => {
          const image = document.createElement('img');
          image.src = url;
          image.alt = file.name;
          image.loading = 'lazy';

          image.onerror = () => {
            image.remove();
          };

          preview.replaceChildren(image);
        })
        .catch(() => {});
    }

    return card;
  }

  function createButton(label, className, action) {
    const button = document.createElement('button');

    button.type = 'button';
    button.className = 'um-media-button ' + className;
    button.textContent = label;

    button.addEventListener('click', action);

    return button;
  }

  /* =====================================================
     AFFICHAGE PRINCIPAL
     ===================================================== */

  function renderFiles(container) {
    container.replaceChildren();

    const files = getFilteredFiles();

    if (!files.length) {
      const empty = document.createElement('div');
      empty.className = 'um-media-empty';
      empty.textContent =
        'Aucun fichier trouvé dans cette catégorie.';

      container.appendChild(empty);
      return;
    }

    files.forEach(file => {
      container.appendChild(createFileCard(file));
    });
  }

  function renderStats(container) {
    container.replaceChildren();

    const stats = [
      {
        label: 'Total fichiers',
        value: state.files.length
      },
      {
        label: 'Photos',
        value: state.files.filter(f => f.category === 'photos').length
      },
      {
        label: 'Vidéos',
        value: state.files.filter(f => f.category === 'videos').length
      },
      {
        label: 'Documents et archives',
        value: state.files.filter(f =>
          ['documents', 'archives'].includes(f.category)
        ).length
      }
    ];

    stats.forEach(stat => {
      const box = document.createElement('div');
      box.className = 'um-media-stat';

      const label = document.createElement('div');
      label.className = 'um-media-stat-label';
      label.textContent = stat.label;

      const value = document.createElement('div');
      value.className = 'um-media-stat-value';
      value.textContent = stat.value;

      box.append(label, value);
      container.appendChild(box);
    });
  }

  function renderTabs(container, filesContainer) {
    container.replaceChildren();

    const tabs = [
      ['all', 'Tous les fichiers'],
      ...Object.entries(CATEGORIES).map(([key, value]) => [
        key,
        value.label
      ])
    ];

    tabs.forEach(([key, label]) => {
      const button = document.createElement('button');

      button.type = 'button';
      button.className =
        'um-media-tab' +
        (state.category === key ? ' active' : '');

      button.textContent = label;

      button.addEventListener('click', () => {
        state.category = key;
        renderTabs(container, filesContainer);
        renderFiles(filesContainer);
      });

      container.appendChild(button);
    });
  }

  function buildInterface() {
    installStyles();

    const root = document.createElement('section');
    root.className = 'um-media-container';

    const header = document.createElement('div');
    header.className = 'um-media-header';

    const heading = document.createElement('div');

    const title = document.createElement('h2');
    title.textContent = 'Médiathèque';

    const subtitle = document.createElement('div');
    subtitle.className = 'um-media-subtitle';
    subtitle.textContent =
      'Gestion centralisée des photos, vidéos, documents et archives.';

    heading.append(title, subtitle);

    const actions = document.createElement('div');
    actions.className = 'um-media-actions';

    const refreshButton = createButton(
      '↻ Actualiser',
      'um-media-light',
      refresh
    );

    actions.appendChild(refreshButton);

    if (hasPermission('create')) {
      actions.appendChild(
        createButton(
          '+ Importer',
          'um-media-primary',
          openUploadDialog
        )
      );
    }

    header.append(heading, actions);

    const notice = document.createElement('div');
    notice.className = 'um-media-notice';
    notice.textContent =
      'Les fichiers sont stockés dans l’espace privé de votre organisation. ' +
      'Une connexion Internet est nécessaire pour consulter, importer ou télécharger les fichiers.';

    const stats = document.createElement('div');
    stats.className = 'um-media-stats';

    const toolbar = document.createElement('div');
    toolbar.className = 'um-media-toolbar';

    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'um-media-search';
    search.placeholder = 'Rechercher un fichier...';
    search.value = state.search;

    search.addEventListener('input', () => {
      state.search = search.value;
      renderFiles(filesContainer);
    });

    toolbar.appendChild(search);

    const tabs = document.createElement('div');
    tabs.className = 'um-media-tabs';

    const filesContainer = document.createElement('div');
    filesContainer.className = 'um-media-grid';

    const footer = document.createElement('div');
    footer.className = 'um-media-footer';
    footer.textContent = 'U-MEAL PRO · Médiathèque v' + VERSION;

    root.append(
      header,
      notice,
      stats,
      toolbar,
      tabs,
      filesContainer,
      footer
    );

    renderStats(stats);
    renderTabs(tabs, filesContainer);
    renderFiles(filesContainer);

    return root;
  }

  /* =====================================================
     ACTUALISATION
     ===================================================== */

  async function refresh() {
    try {
      await loadFiles();

      if (typeof UM.refresh === 'function') {
        /*
         * On ne rappelle pas UM.refresh ici :
         * cela pourrait provoquer une boucle de rendu.
         */
      }

      const root = document.querySelector('.um-media-container');

      if (root) {
        const newRoot = buildInterface();
        root.replaceWith(newRoot);
      }

    } catch (error) {
      console.error('Erreur actualisation médiathèque:', error);

      notify(
        error.message || 'Impossible de charger la médiathèque.',
        'error'
      );
    }
  }

  /* =====================================================
     INITIALISATION DE LA PAGE
     ===================================================== */

  async function renderMediatheque(container) {
    const root = document.createElement('div');
    root.className = 'um-media-container';

    state.organizationId = getOrganizationId();
    state.files = [];

    if (!state.organizationId) {
      root.textContent =
        'Veuillez sélectionner une organisation pour accéder à la médiathèque.';

      if (container && container.appendChild) {
        container.replaceChildren(root);
        return container;
      }

      return root;
    }

    if (!isOnline()) {
      root.textContent =
        'La médiathèque nécessite une connexion Internet. ' +
        'Les fichiers hors ligne ne sont pas encore disponibles.';

      if (container && container.appendChild) {
        container.replaceChildren(root);
        return container;
      }

      return root;
    }

    root.textContent = 'Chargement de la médiathèque...';

    if (container && container.appendChild) {
      container.replaceChildren(root);
    }

    try {
      await loadFiles();

      const interfaceRoot = buildInterface();

      if (container && container.appendChild) {
        container.replaceChildren(interfaceRoot);
        return container;
      }

      return interfaceRoot;

    } catch (error) {
      console.error('Initialisation médiathèque:', error);

      root.textContent =
        'Impossible de charger la médiathèque. ' +
        (error.message || 'Vérifiez votre connexion et les autorisations.');

      if (container && container.appendChild) {
        container.replaceChildren(root);
        return container;
      }

      return root;
    }
  }

  /* =====================================================
     ENREGISTREMENT DU MODULE
     ===================================================== */

  UM.pages.mediatheque = renderMediatheque;

  UM.mediaLibrary = {
    version: VERSION,
    refresh,
    loadFiles,
    previewFile,
    downloadFile,
    uploadFiles
  };

})();
