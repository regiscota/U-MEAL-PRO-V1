/* ============================================================
   U-MEAL PRO
   MODULE MÉDIATHÈQUE
   VERSION 2.0.1
   STOCKAGE LOCAL + SYNCHRONISATION SUPABASE
   CORRECTION DU RENDU ET DU RAFRAÎCHISSEMENT
   ============================================================ */

(function () {
  'use strict';

  if (!window.UM) {
    console.error('U-MEAL PRO : le noyau UM est introuvable.');
    return;
  }

  const VERSION = '2.0.1';
  const BUCKET = 'umeal-media';
  const MAX_SIZE = 100 * 1024 * 1024;

  const CATEGORIES = [
    { key: 'photos', label: 'Photos', icon: '▧' },
    { key: 'videos', label: 'Vidéos', icon: '▶' },
    { key: 'documents', label: 'Documents', icon: '▤' },
    { key: 'archives', label: 'Archives', icon: '▣' }
  ];

  const state = {
    files: [],
    category: 'all',
    search: '',
    loading: false,
    syncing: false,
    online: navigator.onLine,
    organizationId: null,
    error: null,
    notice: null
  };

  let rootElement = null;
  let refreshTimer = null;

  /* ============================================================
     OUTILS GÉNÉRAUX
     ============================================================ */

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
    if (typeof UM.requireOrganization === 'function') {
      try {
        const org = UM.requireOrganization();

        if (typeof org === 'string') {
          return org;
        }

        if (org && org.id) {
          return org.id;
        }
      } catch (error) {
        // Recherche dans les états disponibles.
      }
    }

    const candidates = [
      UM.state?.organizationId,
      UM.state?.activeOrganizationId,
      UM.state?.organization?.id,
      UM.state?.currentOrganization?.id,
      UM.state?.activeOrganization?.id
    ];

    return candidates.find(Boolean) || null;
  }

  function getSupabase() {
    if (typeof UM.getSupabase === 'function') {
      return UM.getSupabase();
    }

    return window.supabaseClient || null;
  }

  function isOnline() {
    return navigator.onLine !== false;
  }

  function notify(message, type = 'info') {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type);
      return;
    }

    state.notice = message;
    refresh();
  }

  function formatSize(bytes) {
    const size = Number(bytes || 0);

    if (size < 1024) return size + ' octets';

    if (size < 1024 * 1024) {
      return (size / 1024).toFixed(1) + ' Ko';
    }

    if (size < 1024 * 1024 * 1024) {
      return (size / (1024 * 1024)).toFixed(2) + ' Mo';
    }

    return (size / (1024 * 1024 * 1024)).toFixed(2) + ' Go';
  }

  function formatDate(value) {
    if (!value) return 'Date inconnue';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Date inconnue';
    }

    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  function safeFileName(name) {
    return String(name || 'fichier')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/_+/g, '_')
      .substring(0, 150);
  }

  function getFileCategory(file) {
    const category = file.category;

    return CATEGORIES.some(item => item.key === category)
      ? category
      : 'documents';
  }

  function getFileType(file) {
    const mime = String(
      file.mime_type || file.type || ''
    ).toLowerCase();

    const name = String(
      file.name || file.original_name || ''
    ).toLowerCase();

    if (
      mime.startsWith('image/') ||
      /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(name)
    ) {
      return 'image';
    }

    if (
      mime.startsWith('video/') ||
      /\.(mp4|mov|avi|webm|mkv)$/i.test(name)
    ) {
      return 'video';
    }

    if (mime === 'application/pdf' || /\.pdf$/i.test(name)) {
      return 'pdf';
    }

    if (/\.(doc|docx|odt)$/i.test(name)) return 'word';

    if (/\.(xls|xlsx|csv|ods)$/i.test(name)) return 'excel';

    if (/\.(ppt|pptx|odp)$/i.test(name)) return 'presentation';

    if (/\.(zip|rar|7z|tar|gz)$/i.test(name)) return 'archive';

    return 'file';
  }

  function getFileIcon(file) {
    const type = getFileType(file);

    return {
      image: '▧',
      video: '▶',
      pdf: 'PDF',
      word: 'W',
      excel: 'X',
      presentation: 'P',
      archive: '▣',
      file: '▤'
    }[type];
  }

  function getFileName(file) {
    return file.original_name || file.name || 'Fichier sans nom';
  }

  function getStoragePath(file) {
    return file.storage_path || file.path || null;
  }

  function getFileStatus(file) {
    if (file.sync_status === 'error') return 'error';
    if (file.sync_status === 'syncing') return 'syncing';
    if (file.sync_status === 'pending') return 'pending';

    if (file.local_only && !file.storage_path) {
      return 'pending';
    }

    if (file.sync_status === 'synced' || file.storage_path) {
      return 'synced';
    }

    return 'cloud';
  }

  function getStatusLabel(file) {
    const status = getFileStatus(file);

    return {
      pending: 'En attente',
      syncing: 'Synchronisation',
      error: 'Erreur',
      synced: 'Synchronisé',
      cloud: 'En ligne'
    }[status];
  }

  function getStatusClass(file) {
    return 'um-media-status-' + getFileStatus(file);
  }

  function hasPermission(action) {
    if (typeof UM.hasPermission === 'function') {
      try {
        return UM.hasPermission('media', action) !== false;
      } catch (error) {
        // Vérification complémentaire.
      }
    }

    const role =
      UM.state?.profile?.global_role ||
      UM.state?.profile?.platform_role ||
      UM.state?.membership?.role ||
      UM.state?.role ||
      '';

    const normalized = String(role).toLowerCase();

    if (
      normalized === 'super_admin' ||
      normalized === 'org_admin' ||
      normalized === 'admin'
    ) {
      return true;
    }

    if (action === 'read') return true;

    if (action === 'create') {
      return normalized !== 'observer';
    }

    if (action === 'delete') {
      return !['observer', 'collector'].includes(normalized);
    }

    return normalized !== 'observer';
  }

  function makeStoragePath(media) {
    const orgId = state.organizationId;
    const category = getFileCategory(media);
    const name = safeFileName(getFileName(media));

    return `${orgId}/${category}/${media.id}-${name}`;
  }

  function dispatchRefreshEvent(name) {
    window.dispatchEvent(new CustomEvent(name));
  }

  /* ============================================================
     LOCALISATION DU CONTENEUR DU MODULE
     ============================================================ */

  function getModuleContainer() {
    if (
      rootElement &&
      rootElement.isConnected
    ) {
      return rootElement;
    }

    const page = document.querySelector('.um-media-page');

    return page?.parentElement || null;
  }

  function getMediaPage() {
    if (rootElement && rootElement.isConnected) {
      return rootElement.querySelector('.um-media-page');
    }

    return document.querySelector('.um-media-page');
  }

  /* ============================================================
     INDEXEDDB : MÉDIAS LOCAUX
     ============================================================ */

  async function getLocalFiles() {
    if (typeof UM.listLocalMedia !== 'function') {
      throw new Error(
        'La fonction UM.listLocalMedia est absente du core.js.'
      );
    }

    const records = await UM.listLocalMedia();

    return (records || [])
      .filter(item => {
        return item.organization_id === state.organizationId;
      })
      .map(item => ({
        ...item,
        id: item.id,
        name: getFileName(item),
        original_name: getFileName(item),
        category: getFileCategory(item),
        storage_path: item.storage_path || null,
        path: item.storage_path || null,
        local_available: !!item.blob,
        source: 'local',
        metadata: {
          size: item.size || item.blob?.size || 0
        }
      }));
  }

  async function getRemoteFiles(category) {
    const client = getSupabase();

    if (!client) {
      throw new Error('Connexion Supabase indisponible.');
    }

    const { data: userData, error: userError } =
      await client.auth.getUser();

    if (userError || !userData?.user) {
      throw new Error(
        'Authentification nécessaire pour accéder aux fichiers.'
      );
    }

    const prefix = `${state.organizationId}/${category}`;

    const { data, error } = await client.storage
      .from(BUCKET)
      .list(prefix, {
        limit: 1000,
        sortBy: {
          column: 'created_at',
          order: 'desc'
        }
      });

    if (error) throw error;

    return (data || [])
      .filter(item => {
        return item.name &&
          item.name !== '.emptyFolderPlaceholder';
      })
      .map(item => {
        const path = `${prefix}/${item.name}`;

        return {
          id: null,
          name: item.name,
          original_name: item.name,
          category,
          path,
          storage_path: path,
          size: item.metadata?.size || 0,
          mime_type: item.metadata?.mimetype || '',
          created_at: item.created_at || item.updated_at,
          metadata: item.metadata || {},
          local_available: false,
          local_only: false,
          source: 'cloud',
          sync_status: 'synced'
        };
      });
  }

  function mergeFiles(localFiles, remoteFiles) {
    const merged = new Map();

    remoteFiles.forEach(file => {
      const path = getStoragePath(file);

      if (path) merged.set(path, file);
    });

    localFiles.forEach(local => {
      const path = getStoragePath(local);

      if (path && merged.has(path)) {
        const remote = merged.get(path);

        merged.set(path, {
          ...remote,
          ...local,
          name: getFileName(local),
          original_name: getFileName(local),
          storage_path: path,
          path,
          blob: local.blob,
          local_available: !!local.blob,
          source: 'local+cloud',
          sync_status: 'synced'
        });
      } else {
        merged.set(
          path || `local-${local.id}`,
          local
        );
      }
    });

    return Array.from(merged.values()).sort((a, b) => {
      return new Date(b.created_at || 0) -
        new Date(a.created_at || 0);
    });
  }

  /* ============================================================
     CHARGEMENT DES FICHIERS
     ============================================================ */

  async function loadFiles() {
    const orgId = getOrganizationId();

    if (!orgId) {
      state.files = [];
      state.organizationId = null;
      state.error =
        'Aucune organisation active. Sélectionne une organisation.';

      state.loading = false;
      refresh();
      return;
    }

    if (state.organizationId !== orgId) {
      state.organizationId = orgId;
      state.files = [];
    }

    state.loading = true;
    state.error = null;

    refresh();

    let localFiles = [];

    try {
      localFiles = await getLocalFiles();
    } catch (error) {
      state.error =
        error.message || 'Impossible de lire les fichiers locaux.';

      console.error('Médiathèque : lecture locale', error);
    }

    state.files = localFiles;

    refresh();

    if (!isOnline()) {
      state.loading = false;
      refresh();
      return;
    }

    try {
      const remoteFiles = [];

      for (const category of CATEGORIES) {
        const files = await getRemoteFiles(category.key);

        remoteFiles.push(...files);
      }

      state.files = mergeFiles(localFiles, remoteFiles);
      state.error = null;

    } catch (error) {
      state.error =
        'Les fichiers locaux sont accessibles, mais le chargement distant a échoué.';

      console.error(
        'Médiathèque : chargement distant',
        error
      );

    } finally {
      state.loading = false;
      refresh();
    }
  }

  /* ============================================================
     IMPORTATION LOCALE
     ============================================================ */

  async function uploadFiles(files, category) {
    if (!hasPermission('create')) {
      notify(
        'Tu ne disposes pas des droits nécessaires.',
        'error'
      );
      return;
    }

    const orgId = getOrganizationId();

    if (!orgId) {
      notify('Sélectionne d’abord une organisation.', 'error');
      return;
    }

    if (!CATEGORIES.some(item => item.key === category)) {
      notify('Catégorie de fichier invalide.', 'error');
      return;
    }

    const selectedFiles = Array.from(files || []);

    if (!selectedFiles.length) {
      notify('Aucun fichier sélectionné.', 'warning');
      return;
    }

    let saved = 0;
    let rejected = 0;

    for (const file of selectedFiles) {
      try {
        if (!(file instanceof Blob)) {
          throw new Error('Fichier invalide.');
        }

        if (file.size <= 0) {
          throw new Error('Le fichier est vide.');
        }

        if (file.size > MAX_SIZE) {
          throw new Error(
            'La taille maximale autorisée est de 100 Mo.'
          );
        }

        await UM.saveMediaLocal(file, {
          organization_id: orgId,
          original_name: file.name || 'fichier',
          name: file.name || 'fichier',
          category,
          mime_type: file.type || 'application/octet-stream',
          size: file.size
        });

        saved++;

      } catch (error) {
        rejected++;

        console.error(
          'Importation locale impossible :',
          error
        );
      }
    }

    await loadFiles();

    if (saved > 0) {
      notify(
        `${saved} fichier(s) enregistré(s) sur cet appareil.`,
        'success'
      );
    }

    if (rejected > 0) {
      notify(
        `${rejected} fichier(s) n'ont pas pu être enregistrés.`,
        'warning'
      );
    }

    if (isOnline() && saved > 0) {
      await syncPendingFiles();
    }
  }

  /* ============================================================
     SYNCHRONISATION SUPABASE
     ============================================================ */

  async function syncPendingFiles() {
    if (state.syncing) return;

    if (!isOnline()) {
      notify(
        'Pas de connexion Internet. Les fichiers restent en attente.',
        'warning'
      );
      return;
    }

    const orgId = getOrganizationId();

    if (!orgId) {
      notify('Aucune organisation active.', 'error');
      return;
    }

    if (
      typeof UM.getMediaQueue !== 'function' ||
      typeof UM.getLocalMedia !== 'function'
    ) {
      notify(
        'Les fonctions de synchronisation du core.js sont absentes.',
        'error'
      );
      return;
    }

    const client = getSupabase();

    if (!client) {
      notify('Connexion Supabase indisponible.', 'error');
      return;
    }

    state.syncing = true;
    refresh();

    let success = 0;
    let failures = 0;

    try {
      const { data: authData, error: authError } =
        await client.auth.getUser();

      if (authError || !authData?.user) {
        throw new Error(
          'Connecte-toi pour synchroniser les fichiers.'
        );
      }

      const queue = await UM.getMediaQueue();

      for (const task of queue || []) {
        if (!isOnline()) break;

        if (task.organization_id !== orgId) continue;

        if (
          task.status === 'completed' ||
          task.status === 'syncing'
        ) {
          continue;
        }

        if (
          task.status !== 'pending' &&
          task.status !== 'error'
        ) {
          continue;
        }

        const mediaId = task.media_id || task.id;

        if (!mediaId) {
          failures++;
          continue;
        }

        let media = null;

        try {
          media = await UM.getLocalMedia(mediaId);

          if (!media || !media.blob) {
            throw new Error(
              'Le fichier local est introuvable.'
            );
          }

          if (media.organization_id !== orgId) {
            throw new Error(
              'Organisation du fichier incorrecte.'
            );
          }

          await UM.markMediaSyncing(media.id);

          const path = makeStoragePath(media);

          const { error: uploadError } = await client.storage
            .from(BUCKET)
            .upload(path, media.blob, {
              cacheControl: '3600',
              contentType:
                media.mime_type ||
                media.blob.type ||
                'application/octet-stream',
              upsert: false
            });

          if (uploadError) {
            const folder =
              `${orgId}/${getFileCategory(media)}`;

            const filename = path.split('/').pop();

            const { data: existing, error: listError } =
              await client.storage
                .from(BUCKET)
                .list(folder, {
                  limit: 1000,
                  search: filename
                });

            const alreadyUploaded =
              !listError &&
              (existing || []).some(item => {
                return item.name === filename;
              });

            if (!alreadyUploaded) {
              throw uploadError;
            }
          }

          await UM.markMediaSynced(media.id, path);

          success++;

        } catch (error) {
          failures++;

          if (media?.id) {
            try {
              await UM.markMediaError(
                media.id,
                error.message || 'Erreur de synchronisation'
              );
            } catch (markError) {
              console.error(markError);
            }
          }

          console.error(
            'Erreur de synchronisation média :',
            error
          );
        }

        refresh();
      }

    } catch (error) {
      notify(
        error.message || 'Synchronisation impossible.',
        'error'
      );

    } finally {
      state.syncing = false;

      await loadFiles();

      if (success > 0 || failures > 0) {
        notify(
          `${success} fichier(s) synchronisé(s), ${failures} erreur(s).`,
          failures > 0 ? 'warning' : 'success'
        );
      }

      dispatchRefreshEvent('um:mediaSyncCompleted');
    }
  }

  /* ============================================================
     APERÇU DES FICHIERS
     ============================================================ */

  function closePreview() {
    const modal = document.getElementById(
      'um-media-preview'
    );

    if (modal) {
      const objectUrl = modal.dataset.objectUrl;

      modal.remove();

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    }
  }

  async function getFileURL(file) {
    if (file.blob instanceof Blob) {
      return {
        url: URL.createObjectURL(file.blob),
        local: true
      };
    }

    if (!isOnline()) {
      throw new Error(
        'Ce fichier n’est pas disponible hors connexion.'
      );
    }

    const path = getStoragePath(file);

    if (!path) {
      throw new Error('Chemin du fichier introuvable.');
    }

    const client = getSupabase();

    if (!client) {
      throw new Error('Connexion Supabase indisponible.');
    }

    const { data, error } = await client.storage
      .from(BUCKET)
      .createSignedUrl(path, 300);

    if (error || !data?.signedUrl) {
      throw error ||
        new Error('Impossible de générer le lien du fichier.');
    }

    return {
      url: data.signedUrl,
      local: false
    };
  }

  async function previewFile(id) {
    const file = state.files.find(item => {
      return String(item.id) === String(id);
    });

    if (!file) {
      notify('Fichier introuvable.', 'error');
      return;
    }

    try {
      const resource = await getFileURL(file);
      const type = getFileType(file);
      const name = escapeHTML(getFileName(file));

      let content = '';

      if (type === 'image') {
        content = `
          <img
            src="${resource.url}"
            alt="${name}"
            style="max-width:100%;max-height:70vh;object-fit:contain"
          >
        `;

      } else if (type === 'video') {
        content = `
          <video
            src="${resource.url}"
            controls
            playsinline
            style="width:100%;max-height:70vh"
          ></video>
        `;

      } else if (type === 'pdf') {
        content = `
          <iframe
            src="${resource.url}"
            title="${name}"
            style="width:100%;height:70vh;border:0"
          ></iframe>
        `;

      } else {
        if (resource.local) {
          URL.revokeObjectURL(resource.url);
        }

        await downloadFile(id);
        return;
      }

      closePreview();

      const modal = document.createElement('div');

      modal.id = 'um-media-preview';

      modal.dataset.objectUrl =
        resource.local ? resource.url : '';

      modal.innerHTML = `
        <div class="um-media-preview-backdrop">
          <div class="um-media-preview-window">
            <div class="um-media-preview-header">
              <strong>${name}</strong>
              <button type="button" data-action="close-preview">
                ✕
              </button>
            </div>

            <div class="um-media-preview-content">
              ${content}
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(modal);

      modal.addEventListener('click', event => {
        if (
          event.target === modal ||
          event.target.classList.contains(
            'um-media-preview-backdrop'
          ) ||
          event.target.closest(
            '[data-action="close-preview"]'
          )
        ) {
          closePreview();
        }
      });

    } catch (error) {
      notify(
        error.message || 'Aperçu impossible.',
        'error'
      );
    }
  }

  /* ============================================================
     TÉLÉCHARGEMENT
     ============================================================ */

  async function downloadFile(id) {
    const file = state.files.find(item => {
      return String(item.id) === String(id);
    });

    if (!file) {
      notify('Fichier introuvable.', 'error');
      return;
    }

    let objectUrl = null;

    try {
      let url;

      if (file.blob instanceof Blob) {
        objectUrl = URL.createObjectURL(file.blob);
        url = objectUrl;

      } else {
        const resource = await getFileURL(file);
        url = resource.url;
      }

      const link = document.createElement('a');

      link.href = url;
      link.download = getFileName(file);
      link.target = '_blank';
      link.rel = 'noopener';

      document.body.appendChild(link);
      link.click();
      link.remove();

      if (objectUrl) {
        setTimeout(() => {
          URL.revokeObjectURL(objectUrl);
        }, 3000);
      }

    } catch (error) {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }

      notify(
        error.message || 'Téléchargement impossible.',
        'error'
      );
    }
  }

  /* ============================================================
     ARCHIVAGE
     ============================================================ */

  async function archiveFile(id) {
    if (!hasPermission('update')) {
      notify(
        'Tu ne disposes pas des droits nécessaires.',
        'error'
      );
      return;
    }

    const file = state.files.find(item => {
      return String(item.id) === String(id);
    });

    if (!file) return;

    if (file.category === 'archives') {
      notify('Ce fichier est déjà archivé.', 'info');
      return;
    }

    if (getFileStatus(file) === 'syncing') {
      notify(
        'Attends la fin de la synchronisation.',
        'warning'
      );
      return;
    }

    if (typeof UM.confirm === 'function') {
      const confirmed = await UM.confirm(
        'Archiver ce fichier ? Il sera déplacé dans la catégorie Archives.'
      );

      if (!confirmed) return;
    }

    try {
      const oldPath = getStoragePath(file);
      const newCategory = 'archives';

      if (oldPath && !file.local_only) {
        if (!isOnline()) {
          throw new Error(
            'Une connexion Internet est nécessaire pour archiver ce fichier distant.'
          );
        }

        const client = getSupabase();

        const filename = oldPath.split('/').pop();

        const newPath =
          `${state.organizationId}/archives/${filename}`;

        const { error } = await client.storage
          .from(BUCKET)
          .move(oldPath, newPath);

        if (error) throw error;

        if (file.id && file.blob) {
          const local = await UM.getLocalMedia(file.id);

          if (local) {
            await UM.saveLocal('media', {
              ...local,
              category: newCategory,
              storage_path: newPath,
              local_only: false,
              sync_status: 'synced',
              updated_at: new Date().toISOString()
            });
          }
        }

      } else if (file.id) {
        const local = await UM.getLocalMedia(file.id);

        if (!local) {
          throw new Error('Fichier local introuvable.');
        }

        await UM.saveLocal('media', {
          ...local,
          category: newCategory,
          updated_at: new Date().toISOString()
        });
      }

      notify('Fichier archivé.', 'success');

      await loadFiles();

    } catch (error) {
      notify(
        error.message || 'Archivage impossible.',
        'error'
      );
    }
  }

  /* ============================================================
     SUPPRESSION
     ============================================================ */

  async function deleteFile(id) {
    if (!hasPermission('delete')) {
      notify(
        'Tu ne disposes pas des droits nécessaires.',
        'error'
      );
      return;
    }

    const file = state.files.find(item => {
      return String(item.id) === String(id);
    });

    if (!file) return;

    const status = getFileStatus(file);
    const path = getStoragePath(file);

    let message;

    if (path && status === 'synced') {
      message =
        'Ce fichier est synchronisé. Sa suppression retirera le fichier du stockage distant et de cet appareil s’il y est présent.';
    } else {
      message =
        'Ce fichier n’est pas encore synchronisé. Sa suppression retirera uniquement la copie locale et sa tâche de synchronisation.';
    }

    if (typeof UM.confirm === 'function') {
      const confirmed = await UM.confirm(message);

      if (!confirmed) return;
    }

    try {
      if (path && status === 'synced') {
        if (!isOnline()) {
          throw new Error(
            'Une connexion Internet est nécessaire pour supprimer un fichier distant.'
          );
        }

        const client = getSupabase();

        const { error } = await client.storage
          .from(BUCKET)
          .remove([path]);

        if (error) throw error;
      }

      if (file.id) {
        await UM.removeMediaLocal(file.id);
      }

      notify('Suppression effectuée.', 'success');

      await loadFiles();

    } catch (error) {
      notify(
        error.message || 'Suppression impossible.',
        'error'
      );
    }
  }

  /* ============================================================
     FILTRES ET RECHERCHE
     ============================================================ */

  function getFilteredFiles() {
    return state.files.filter(file => {
      const categoryMatch =
        state.category === 'all' ||
        file.category === state.category;

      const query = state.search.toLowerCase().trim();

      const searchMatch =
        !query ||
        getFileName(file).toLowerCase().includes(query) ||
        String(file.mime_type || '')
          .toLowerCase()
          .includes(query);

      return categoryMatch && searchMatch;
    });
  }

  function getStatistics() {
    const files = state.files;

    return {
      total: files.length,
      photos: files.filter(f => f.category === 'photos').length,
      videos: files.filter(f => f.category === 'videos').length,
      documents: files.filter(f => f.category === 'documents').length,
      archives: files.filter(f => f.category === 'archives').length,
      pending: files.filter(f => getFileStatus(f) === 'pending').length,
      errors: files.filter(f => getFileStatus(f) === 'error').length,
      synced: files.filter(f => getFileStatus(f) === 'synced').length
    };
  }

  /* ============================================================
     STYLES
     ============================================================ */

  function renderStyles() {
    return `
      <style>
        .um-media-page {
          color:var(--text-color,#333);
          width:100%;
        }

        .um-media-header {
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:12px;
          flex-wrap:wrap;
          margin-bottom:20px;
        }

        .um-media-header h2 {
          margin:0 0 5px;
          font-size:23px;
        }

        .um-media-subtitle {
          opacity:.7;
          font-size:13px;
        }

        .um-media-actions {
          display:flex;
          gap:8px;
          flex-wrap:wrap;
        }

        .um-media-btn {
          border:0;
          border-radius:8px;
          padding:10px 14px;
          cursor:pointer;
          font-size:13px;
          font-weight:600;
          background:#356B35;
          color:#fff;
        }

        .um-media-btn:hover {
          opacity:.88;
        }

        .um-media-btn:disabled {
          opacity:.55;
          cursor:not-allowed;
        }

        .um-media-btn-secondary {
          background:#79502F;
          color:#fff;
        }

        .um-media-btn-light {
          background:#eee;
          color:#333;
        }

        .um-media-btn-danger {
          background:#713C45;
          color:#fff;
        }

        .um-media-connectivity {
          display:flex;
          align-items:center;
          gap:8px;
          padding:11px 13px;
          margin-bottom:15px;
          border-radius:9px;
          background:#f1f5f1;
          font-size:13px;
        }

        .um-media-dot {
          width:9px;
          height:9px;
          border-radius:50%;
          display:inline-block;
          background:#999;
        }

        .um-media-dot.online {
          background:#29934b;
        }

        .um-media-dot.offline {
          background:#c34b4b;
        }

        .um-media-stats {
          display:grid;
          grid-template-columns:repeat(auto-fit,minmax(125px,1fr));
          gap:12px;
          margin-bottom:20px;
        }

        .um-media-stat {
          padding:15px;
          border-radius:10px;
          background:#fff;
          border:1px solid #e7e7e7;
          box-shadow:0 2px 7px rgba(0,0,0,.04);
        }

        .um-media-stat-label {
          font-size:12px;
          color:#777;
          margin-bottom:7px;
        }

        .um-media-stat-value {
          font-size:24px;
          font-weight:700;
          color:#356B35;
        }

        .um-media-tabs {
          display:flex;
          gap:7px;
          overflow-x:auto;
          padding-bottom:10px;
          margin-bottom:12px;
        }

        .um-media-tab {
          border:1px solid #ddd;
          border-radius:20px;
          padding:8px 14px;
          white-space:nowrap;
          background:#fff;
          cursor:pointer;
          font-size:13px;
        }

        .um-media-tab.active {
          background:#356B35;
          color:#fff;
          border-color:#356B35;
        }

        .um-media-search {
          width:100%;
          max-width:420px;
          padding:11px 13px;
          border:1px solid #ddd;
          border-radius:8px;
          margin-bottom:18px;
          box-sizing:border-box;
        }

        .um-media-grid {
          display:grid;
          grid-template-columns:repeat(auto-fill,minmax(210px,1fr));
          gap:15px;
        }

        .um-media-card {
          border:1px solid #e5e5e5;
          border-radius:11px;
          background:#fff;
          overflow:hidden;
          min-width:0;
        }

        .um-media-thumb {
          height:145px;
          display:flex;
          align-items:center;
          justify-content:center;
          background:#f3f4f3;
          font-size:36px;
          color:#356B35;
          overflow:hidden;
        }

        .um-media-thumb img {
          width:100%;
          height:100%;
          object-fit:cover;
        }

        .um-media-card-body {
          padding:12px;
        }

        .um-media-name {
          font-weight:600;
          font-size:13px;
          overflow-wrap:anywhere;
          margin-bottom:7px;
        }

        .um-media-meta {
          font-size:11px;
          color:#888;
          margin-bottom:9px;
        }

        .um-media-card-actions {
          display:flex;
          gap:5px;
          flex-wrap:wrap;
        }

        .um-media-card-actions button {
          flex:1;
          min-width:55px;
          padding:7px 5px;
          border:0;
          border-radius:6px;
          background:#f0f2f0;
          cursor:pointer;
          font-size:11px;
        }

        .um-media-status {
          display:inline-block;
          padding:4px 8px;
          border-radius:20px;
          font-size:10px;
          margin-bottom:9px;
        }

        .um-media-status-pending {
          background:#fff2cf;
          color:#805c00;
        }

        .um-media-status-syncing {
          background:#dcecff;
          color:#15528a;
        }

        .um-media-status-error {
          background:#ffe0e0;
          color:#a42a2a;
        }

        .um-media-status-synced,
        .um-media-status-cloud {
          background:#dff3e3;
          color:#26733a;
        }

        .um-media-empty {
          padding:40px 15px;
          text-align:center;
          color:#888;
          border:1px dashed #ccc;
          border-radius:10px;
          grid-column:1/-1;
        }

        .um-media-warning {
          padding:12px;
          background:#fff3dc;
          color:#79502F;
          border-radius:8px;
          margin-bottom:15px;
          font-size:13px;
        }

        .um-media-preview-backdrop {
          position:fixed;
          inset:0;
          z-index:99999;
          background:rgba(0,0,0,.78);
          display:flex;
          justify-content:center;
          align-items:center;
          padding:15px;
        }

        .um-media-preview-window {
          background:#fff;
          border-radius:10px;
          width:min(950px,100%);
          max-height:92vh;
          overflow:auto;
        }

        .um-media-preview-header {
          display:flex;
          justify-content:space-between;
          align-items:center;
          padding:12px 15px;
          border-bottom:1px solid #eee;
          gap:10px;
        }

        .um-media-preview-header button {
          border:0;
          border-radius:6px;
          padding:7px 11px;
          cursor:pointer;
        }

        .um-media-preview-content {
          padding:15px;
          text-align:center;
        }

        .um-media-upload-form {
          display:flex;
          flex-direction:column;
          gap:12px;
          padding:12px 0;
        }

        .um-media-upload-form label {
          font-weight:600;
          font-size:13px;
        }

        .um-media-upload-form select,
        .um-media-upload-form input {
          width:100%;
          padding:10px;
          border:1px solid #ddd;
          border-radius:7px;
          box-sizing:border-box;
        }

        .um-media-progress {
          font-size:12px;
          color:#356B35;
        }

        @media(max-width:600px) {
          .um-media-header {
            align-items:flex-start;
          }

          .um-media-actions {
            width:100%;
          }

          .um-media-actions button {
            flex:1;
          }

          .um-media-grid {
            grid-template-columns:repeat(2,minmax(0,1fr));
            gap:9px;
          }

          .um-media-thumb {
            height:110px;
          }

          .um-media-card-body {
            padding:9px;
          }

          .um-media-card-actions button {
            font-size:10px;
          }
        }
      </style>
    `;
  }

  /* ============================================================
     INTERFACE
     ============================================================ */

  function renderStatistics() {
    const stats = getStatistics();

    const items = [
      ['Total fichiers', stats.total],
      ['Photos', stats.photos],
      ['Vidéos', stats.videos],
      ['Documents', stats.documents],
      ['En attente', stats.pending],
      ['Erreurs', stats.errors]
    ];

    return `
      <div class="um-media-stats">
        ${items.map(item => `
          <div class="um-media-stat">
            <div class="um-media-stat-label">${item[0]}</div>
            <div class="um-media-stat-value">${item[1]}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderConnectivity() {
    const online = isOnline();
    const stats = getStatistics();

    return `
      <div class="um-media-connectivity">
        <span class="um-media-dot ${online ? 'online' : 'offline'}"></span>

        <span>
          ${online
            ? 'Connexion Internet disponible'
            : 'Mode hors connexion'}
        </span>

        <span style="margin-left:auto">
          ${stats.pending} en attente
          ${stats.errors ? ` · ${stats.errors} erreur(s)` : ''}
        </span>
      </div>
    `;
  }

  function renderTabs() {
    const counts = getStatistics();

    const categories = [
      { key: 'all', label: 'Tous', count: counts.total },
      { key: 'photos', label: 'Photos', count: counts.photos },
      { key: 'videos', label: 'Vidéos', count: counts.videos },
      { key: 'documents', label: 'Documents', count: counts.documents },
      { key: 'archives', label: 'Archives', count: counts.archives }
    ];

    return `
      <div class="um-media-tabs">
        ${categories.map(item => `
          <button
            type="button"
            class="um-media-tab ${state.category === item.key ? 'active' : ''}"
            data-action="category"
            data-category="${item.key}"
          >
            ${item.label} (${item.count})
          </button>
        `).join('')}
      </div>
    `;
  }

  function renderFileCard(file) {
    const id = escapeHTML(file.id || '');
    const name = escapeHTML(getFileName(file));
    const category = escapeHTML(file.category);
    const status = getStatusLabel(file);
    const statusClass = getStatusClass(file);

    const size =
      file.size ||
      file.metadata?.size ||
      file.blob?.size ||
      0;

    let thumbnail = `
      <div class="um-media-thumb">
        ${getFileIcon(file)}
      </div>
    `;

    if (
      getFileType(file) === 'image' &&
      file.blob instanceof Blob
    ) {
      const objectURL = URL.createObjectURL(file.blob);

      thumbnail = `
        <div class="um-media-thumb">
          <img
            src="${objectURL}"
            alt="${name}"
            loading="lazy"
            data-local-thumbnail="true"
          >
        </div>
      `;
    }

    const actions = [];

    if (file.id || getStoragePath(file)) {
      actions.push(`
        <button
          type="button"
          data-action="preview"
          data-id="${id}"
        >Voir</button>
      `);

      actions.push(`
        <button
          type="button"
          data-action="download"
          data-id="${id}"
        >Télécharger</button>
      `);
    }

    if (category !== 'archives') {
      actions.push(`
        <button
          type="button"
          data-action="archive"
          data-id="${id}"
        >Archiver</button>
      `);
    }

    actions.push(`
      <button
        type="button"
        data-action="delete"
        data-id="${id}"
        class="um-media-delete-action"
      >Supprimer</button>
    `);

    return `
      <article class="um-media-card">
        ${thumbnail}

        <div class="um-media-card-body">
          <div class="um-media-name">${name}</div>

          <div class="um-media-meta">
            ${formatSize(size)}
            · ${formatDate(file.created_at)}
          </div>

          <span class="um-media-status ${statusClass}">
            ${status}
          </span>

          <div class="um-media-card-actions">
            ${actions.join('')}
          </div>
        </div>
      </article>
    `;
  }

  function renderFiles() {
    const files = getFilteredFiles();

    if (!files.length) {
      return `
        <div class="um-media-empty">
          <div style="font-size:32px;margin-bottom:10px">▤</div>
          <strong>Aucun fichier à afficher</strong>
          <p>Importe un fichier ou modifie tes filtres.</p>
        </div>
      `;
    }

    return `
      <div class="um-media-grid">
        ${files.map(renderFileCard).join('')}
      </div>
    `;
  }

  function buildInterface() {
    const orgId = getOrganizationId();

    if (!orgId) {
      return `
        ${renderStyles()}

        <section class="um-media-page">
          <div class="um-media-empty">
            <h3>Aucune organisation active</h3>
            <p>
              Sélectionne une organisation pour accéder à sa médiathèque.
            </p>
          </div>
        </section>
      `;
    }

    return `
      ${renderStyles()}

      <section class="um-media-page">

        <header class="um-media-header">
          <div>
            <h2>▧ Médiathèque</h2>

            <div class="um-media-subtitle">
              Gestion des photos, vidéos, documents et archives
              · Version ${VERSION}
            </div>
          </div>

          <div class="um-media-actions">

            ${hasPermission('create') ? `
              <button
                type="button"
                class="um-media-btn"
                data-action="open-upload"
              >
                + Importer
              </button>
            ` : ''}

            <button
              type="button"
              class="um-media-btn um-media-btn-secondary"
              data-action="sync"
              ${state.syncing || !isOnline() ? 'disabled' : ''}
            >
              ${state.syncing
                ? 'Synchronisation…'
                : '↻ Synchroniser'}
            </button>

            <button
              type="button"
              class="um-media-btn um-media-btn-light"
              data-action="refresh"
            >
              Actualiser
            </button>

          </div>
        </header>

        ${renderConnectivity()}

        ${state.error ? `
          <div class="um-media-warning">
            ${escapeHTML(state.error)}
          </div>
        ` : ''}

        ${state.notice ? `
          <div class="um-media-warning">
            ${escapeHTML(state.notice)}
          </div>
        ` : ''}

        ${renderStatistics()}

        ${renderTabs()}

        <input
          type="search"
          class="um-media-search"
          id="um-media-search"
          placeholder="Rechercher un fichier..."
          value="${escapeHTML(state.search)}"
        >

        ${state.loading ? `
          <div class="um-media-empty">
            Chargement des fichiers…
          </div>
        ` : renderFiles()}

      </section>
    `;
  }

  /* ============================================================
     FENÊTRE D'IMPORTATION
     ============================================================ */

  function openUploadDialog() {
    if (!hasPermission('create')) {
      notify(
        'Tu ne disposes pas des droits nécessaires.',
        'error'
      );
      return;
    }

    const existing = document.getElementById(
      'um-media-upload-modal'
    );

    if (existing) existing.remove();

    const modal = document.createElement('div');

    modal.id = 'um-media-upload-modal';

    modal.innerHTML = `
      <div class="um-media-preview-backdrop">
        <div class="um-media-preview-window" style="max-width:520px">

          <div class="um-media-preview-header">
            <strong>Importer des fichiers</strong>

            <button
              type="button"
              data-action="close-upload"
            >✕</button>
          </div>

          <div class="um-media-card-body">

            <div class="um-media-upload-form">

              <label for="um-media-category">
                Catégorie
              </label>

              <select id="um-media-category">
                ${CATEGORIES.map(item => `
                  <option value="${item.key}">
                    ${item.label}
                  </option>
                `).join('')}
              </select>

              <label for="um-media-files">
                Sélectionner les fichiers
              </label>

              <input
                type="file"
                id="um-media-files"
                multiple
              >

              <div style="font-size:12px;color:#777">
                Taille maximale : 100 Mo par fichier.
                Les fichiers sont d'abord enregistrés sur cet appareil.
              </div>

              <div
                class="um-media-upload-progress"
                id="um-media-upload-progress"
              ></div>

              <button
                type="button"
                class="um-media-btn"
                data-action="submit-upload"
              >
                Enregistrer les fichiers
              </button>

              <button
                type="button"
                class="um-media-btn um-media-btn-light"
                data-action="close-upload"
              >
                Annuler
              </button>

            </div>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener('click', event => {
      if (
        event.target.classList.contains(
          'um-media-preview-backdrop'
        ) ||
        event.target.closest(
          '[data-action="close-upload"]'
        )
      ) {
        modal.remove();
      }
    });
  }

  async function submitUpload() {
    const input = document.getElementById('um-media-files');

    const category = document.getElementById(
      'um-media-category'
    )?.value;

    const progress = document.getElementById(
      'um-media-upload-progress'
    );

    if (!input || !input.files?.length) {
      notify(
        'Sélectionne au moins un fichier.',
        'warning'
      );
      return;
    }

    if (progress) {
      progress.textContent =
        'Enregistrement des fichiers…';
    }

    const files = Array.from(input.files);

    const buttons = document.querySelectorAll(
      '#um-media-upload-modal [data-action="submit-upload"]'
    );

    buttons.forEach(button => {
      button.disabled = true;
    });

    try {
      await uploadFiles(files, category);

      const modal = document.getElementById(
        'um-media-upload-modal'
      );

      if (modal) modal.remove();

    } finally {
      buttons.forEach(button => {
        button.disabled = false;
      });
    }
  }

  /* ============================================================
     GESTION DES ÉVÉNEMENTS
     ============================================================ */

  function handleClick(event) {
    const button = event.target.closest('[data-action]');

    if (!button) return;

    const action = button.dataset.action;
    const id = button.dataset.id;

    if (action === 'category') {
      state.category = button.dataset.category;
      refresh();
      return;
    }

    if (action === 'refresh') {
      loadFiles();
      return;
    }

    if (action === 'sync') {
      syncPendingFiles();
      return;
    }

    if (action === 'open-upload') {
      openUploadDialog();
      return;
    }

    if (action === 'close-upload') {
      document.getElementById(
        'um-media-upload-modal'
      )?.remove();
      return;
    }

    if (action === 'submit-upload') {
      submitUpload();
      return;
    }

    if (action === 'close-preview') {
      closePreview();
      return;
    }

    if (action === 'preview') {
      previewFile(id);
      return;
    }

    if (action === 'download') {
      downloadFile(id);
      return;
    }

    if (action === 'archive') {
      archiveFile(id);
      return;
    }

    if (action === 'delete') {
      deleteFile(id);
    }
  }

  function handleInput(event) {
    if (event.target.id !== 'um-media-search') return;

    const position = event.target.selectionStart;

    state.search = event.target.value;

    const page = getMediaPage();

    if (!page) return;

    const temporary = document.createElement('div');

    temporary.innerHTML = buildInterface();

    const newPage = temporary.querySelector(
      '.um-media-page'
    );

    if (!newPage) return;

    page.replaceWith(newPage);

    const newInput = getMediaPage()?.querySelector(
      '#um-media-search'
    );

    if (newInput) {
      newInput.focus();

      try {
        newInput.setSelectionRange(position, position);
      } catch (error) {
        // Compatibilité navigateurs.
      }
    }
  }

  /* ============================================================
     RAFRAÎCHISSEMENT DE L'INTERFACE
     ============================================================ */

  function refresh() {
    const page = getMediaPage();

    if (!page) {
      return;
    }

    const temporary = document.createElement('div');

    temporary.innerHTML = buildInterface();

    const newPage = temporary.querySelector(
      '.um-media-page'
    );

    if (!newPage) {
      return;
    }

    page.replaceWith(newPage);
  }

  /* ============================================================
     ÉVÉNEMENTS INTERNET
     ============================================================ */

  window.addEventListener('online', function () {
    state.online = true;

    notify(
      'Connexion Internet rétablie.',
      'success'
    );

    clearTimeout(refreshTimer);

    refreshTimer = setTimeout(async function () {
      await syncPendingFiles();
      await loadFiles();
    }, 1000);
  });

  window.addEventListener('offline', function () {
    state.online = false;

    notify(
      'Mode hors connexion activé. Les fichiers locaux restent accessibles.',
      'warning'
    );

    loadFiles();
  });

  window.addEventListener('um:online', function () {
    syncPendingFiles();
  });

  window.addEventListener('um:mediaQueued', function () {
    if (isOnline()) {
      syncPendingFiles();
    } else {
      loadFiles();
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (
      document.visibilityState === 'visible' &&
      isOnline() &&
      !state.syncing
    ) {
      syncPendingFiles();
    }
  });

  /* ============================================================
     ENREGISTREMENT DES ÉVÉNEMENTS
     ============================================================ */

  if (!window.__UM_MEDIA_EVENTS_REGISTERED__) {
    document.addEventListener('click', handleClick);
    document.addEventListener('input', handleInput);

    window.__UM_MEDIA_EVENTS_REGISTERED__ = true;
  }

  /* ============================================================
     RENDU DU MODULE
     COMPATIBILITÉ AVEC LE ROUTEUR APP.JS
     ============================================================ */

  function renderMediatheque(container) {
    state.organizationId = getOrganizationId();

    const html = buildInterface();

    /*
      CAS 1 :
      app.js transmet directement un élément HTML.
      Le module injecte son interface dans cet élément.
    */

    if (
      container &&
      container.nodeType === 1
    ) {
      rootElement = container;

      container.innerHTML = html;

      setTimeout(function () {
        loadFiles();
      }, 0);

      return container;
    }

    /*
      CAS 2 :
      app.js attend une chaîne HTML.
      On conserve ce fonctionnement pour assurer
      la compatibilité avec les anciens appels.
    */

    rootElement = null;

    setTimeout(function () {
      loadFiles();
    }, 0);

    return html;
  }

  /* ============================================================
     ENREGISTREMENT DU MODULE
     ============================================================ */

  UM.pages = UM.pages || {};

  UM.pages.mediatheque = renderMediatheque;

  UM.mediaLibrary = {
    version: VERSION,

    refresh,

    loadFiles,

    previewFile,

    downloadFile,

    uploadFiles,

    syncPendingFiles,

    archiveFile,

    deleteFile,

    getFiles: function () {
      return [...state.files];
    },

    getSyncStatus: function () {
      if (typeof UM.getMediaSyncStatus === 'function') {
        return UM.getMediaSyncStatus();
      }

      return getStatistics();
    }
  };

  console.info(
    'U-MEAL PRO Médiathèque v' + VERSION + ' initialisée.'
  );

})();
