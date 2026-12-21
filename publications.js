/* ============================================================
   U-MEAL PRO
   MODULE PUBLICATIONS
   VERSION 2.0.0
   GESTION LOCALE + SUPABASE + VALIDATION + PUBLICATION PUBLIQUE

   Fonctionnalités :
   - Conservation et migration des données V1
   - Création et modification des publications
   - Synchronisation Supabase
   - Fonctionnement local hors connexion
   - Workflow de validation
   - Gestion des organisations et projets
   - Association des médias de la médiathèque
   - Consultation publique contrôlée
   - Recherche, filtres et statistiques
   ============================================================ */

(function () {
  'use strict';

  if (!window.UM) {
    console.error('U-MEAL PRO : le noyau UM est introuvable.');
    return;
  }

  const VERSION = '2.0.0';
  const TABLE = 'publications';
  const MEDIA_TABLE = 'publication_media';
  const PUBLIC_VIEW = 'public_publications';
  const BUCKET = 'umeal-media';

  const TYPES = [
    { value: 'news', label: 'Actualité', icon: '📰' },
    { value: 'activity', label: 'Activité', icon: '📋' },
    { value: 'event', label: 'Événement', icon: '📅' },
    { value: 'result', label: 'Résultat', icon: '📊' },
    { value: 'testimonial', label: 'Témoignage', icon: '💬' },
    { value: 'success_story', label: 'Histoire de changement', icon: '🌟' },
    { value: 'photo_report', label: 'Reportage photo', icon: '📷' },
    { value: 'video_report', label: 'Reportage vidéo', icon: '🎬' }
  ];

  const STATUSES = [
    { value: 'draft', label: 'Brouillon' },
    { value: 'submitted', label: 'Soumis pour validation' },
    { value: 'approved', label: 'Validé' },
    { value: 'published', label: 'Publié' },
    { value: 'rejected', label: 'Rejeté' },
    { value: 'archived', label: 'Archivé' }
  ];

  const VISIBILITIES = [
    { value: 'public', label: 'Public' },
    { value: 'internal', label: 'Interne' },
    { value: 'restricted', label: 'Restreint' }
  ];

  const state = {
    publications: [],
    publicPublications: [],
    projects: [],
    media: [],
    activeTab: 'all',
    search: '',
    statusFilter: 'all',
    typeFilter: 'all',
    loading: false,
    saving: false,
    syncing: false,
    online: navigator.onLine,
    error: null,
    notice: null,
    editingId: null,
    initialized: false
  };

  let rootElement = null;

  /* ============================================================
     OUTILS GÉNÉRAUX
     ============================================================ */

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    }[char]));
  }

  function uuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }

    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }

  function getSupabase() {
    if (typeof UM.getSupabase === 'function') {
      return UM.getSupabase();
    }

    return window.supabaseClient || null;
  }

  function getOrganization() {
    const candidates = [
      UM.state?.organization,
      UM.state?.activeOrganization,
      UM.state?.currentOrganization
    ];

    for (const item of candidates) {
      if (item && item.id) return item;
    }

    if (typeof UM.organization === 'function') {
      try {
        const org = UM.organization();
        if (org && org.id) return org;
      } catch (_) {}
    }

    return null;
  }

  function getOrganizationId() {
    const org = getOrganization();

    return org?.id ||
      UM.state?.organizationId ||
      UM.state?.activeOrganizationId ||
      null;
  }

  function getUser() {
    return UM.state?.user || null;
  }

  function getUserId() {
    return getUser()?.id || null;
  }

  function getProfile() {
    return UM.state?.profile || {};
  }

  function getUserName() {
    const profile = getProfile();
    const user = getUser();

    return profile.full_name ||
      profile.name ||
      user?.user_metadata?.full_name ||
      user?.email ||
      'Utilisateur U-MEAL PRO';
  }

  function getRole() {
    const profile = getProfile();

    return String(
      profile.global_role ||
      profile.platform_role ||
      UM.state?.membership?.role ||
      UM.state?.role ||
      ''
    ).toLowerCase();
  }

  function isSuperAdmin() {
    return getRole() === 'super_admin';
  }

  function isAdmin() {
    return isSuperAdmin() ||
      ['org_admin', 'admin'].includes(getRole());
  }

  function canManageValidation() {
    return isAdmin();
  }

  function canCreate() {
    return !['observer'].includes(getRole());
  }

  function canDelete() {
    return isAdmin();
  }

  function isOnline() {
    return navigator.onLine !== false;
  }

  function localKey() {
    return 'umeal_publications_v2_' +
      (getOrganizationId() || 'sans-organisation');
  }

  function legacyKey() {
    return 'umeal_publications_v1_' +
      (getOrganizationId() || 'sans-organisation');
  }

  function notify(message, type = 'info') {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type);
      return;
    }

    state.notice = { message, type };
    refresh();
  }

  function formatDate(value) {
    if (!value) return 'Non renseignée';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return 'Date invalide';

    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  }

  function formatDateTime(value) {
    if (!value) return '';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '';

    return date.toLocaleString('fr-FR');
  }

  function typeLabel(value) {
    return TYPES.find(item => item.value === value)?.label || value || 'Publication';
  }

  function statusLabel(value) {
    return STATUSES.find(item => item.value === value)?.label || value;
  }

  function visibilityLabel(value) {
    return VISIBILITIES.find(item => item.value === value)?.label || value;
  }

  function typeIcon(value) {
    return TYPES.find(item => item.value === value)?.icon || '📄';
  }

  function slugify(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 100);
  }

  function safeJSON(value, fallback) {
    try {
      return JSON.parse(value);
    } catch (_) {
      return fallback;
    }
  }

  function getProjectName(projectId) {
    const project = state.projects.find(item => item.id === projectId);
    return project?.name || project?.title || '';
  }

  function statusClass(status) {
    return 'um-pub-status-' + String(status || 'draft');
  }

  /* ============================================================
     STOCKAGE LOCAL ET MIGRATION V1
     ============================================================ */

  function readLocal() {
    return safeJSON(localStorage.getItem(localKey()), []);
  }

  function writeLocal(records) {
    localStorage.setItem(localKey(), JSON.stringify(records));
  }

  function mapLegacyType(value) {
    const mapping = {
      actualite: 'news',
      actualités: 'news',
      actualite_generale: 'news',
      activite: 'activity',
      événement: 'event',
      evenement: 'event',
      resultat: 'result',
      temoignage: 'testimonial',
      histoire: 'success_story',
      reportage_photo: 'photo_report',
      reportage_video: 'video_report'
    };

    const normalized = String(value || 'news').toLowerCase();

    return TYPES.some(item => item.value === normalized)
      ? normalized
      : mapping[normalized] || 'news';
  }

  function mapLegacyStatus(value) {
    const mapping = {
      draft: 'draft',
      brouillon: 'draft',
      submitted: 'submitted',
      soumis: 'submitted',
      approved: 'approved',
      valide: 'approved',
      validé: 'approved',
      published: 'published',
      publie: 'published',
      publié: 'published',
      archived: 'archived',
      archive: 'archived',
      archivé: 'archived',
      rejected: 'rejected',
      rejete: 'rejected',
      rejeté: 'rejected'
    };

    return mapping[String(value || 'draft').toLowerCase()] || 'draft';
  }

  function migrateLegacyRecords() {
    const legacy = safeJSON(localStorage.getItem(legacyKey()), []);

    if (!Array.isArray(legacy) || !legacy.length) return [];

    const current = readLocal();
    const existingLegacyIds = new Set(
      current.map(item => item.metadata?.legacy_id).filter(Boolean)
    );

    const migrated = [];

    legacy.forEach(old => {
      const legacyId = String(old.id || old.publication_code || '');

      if (legacyId && existingLegacyIds.has(legacyId)) return;

      const record = {
        id: uuid(),
        organization_id: getOrganizationId(),
        project_id: null,
        publication_code: null,
        title: old.title || 'Publication sans titre',
        slug: slugify(old.title || 'publication'),
        summary: old.summary || '',
        content: old.content || '',
        publication_type: mapLegacyType(old.publication_type || old.category),
        status: mapLegacyStatus(old.status),
        language: old.language || 'fr',
        visibility: old.visibility || 'public',
        author_name: old.author_name || getUserName(),
        created_by: getUserId(),
        submitted_by: null,
        approved_by: null,
        published_by: null,
        submitted_at: null,
        approved_at: null,
        published_at: old.published_at || null,
        scheduled_at: null,
        archived_at: null,
        rejection_reason: null,
        featured_image_path: null,
        tags: Array.isArray(old.tags) ? old.tags : [],
        metadata: {
          legacy_id: legacyId || null,
          legacy_project_name: old.project || '',
          legacy_location: old.location || '',
          legacy_publication_date: old.publication_date || '',
          legacy_media_reference: old.media_reference || '',
          migrated_from: 'publications_v1'
        },
        created_at: old.created_at || new Date().toISOString(),
        updated_at: new Date().toISOString(),
        _sync_pending: true
      };

      migrated.push(record);
    });

    if (migrated.length) {
      const combined = [...current, ...migrated];
      writeLocal(combined);
      notify(
        `${migrated.length} ancienne(s) publication(s) récupérée(s).`,
        'success'
      );
    }

    return migrated;
  }

  /* ============================================================
     PROJETS ET MÉDIATHÈQUE
     ============================================================ */

  async function loadProjects() {
    const client = getSupabase();

    if (!client || !isOnline()) {
      state.projects = [];
      return;
    }

    try {
      const { data, error } = await client
        .from('projects')
        .select('id, name, title, organization_id')
        .eq('organization_id', getOrganizationId())
        .order('created_at', { ascending: false });

      if (error) throw error;

      state.projects = data || [];
    } catch (error) {
      console.warn('Publications : chargement des projets', error);
      state.projects = [];
    }
  }

  async function loadMedia() {
    try {
      if (UM.mediaLibrary &&
          typeof UM.mediaLibrary.getFiles === 'function') {
        state.media = UM.mediaLibrary.getFiles() || [];
        return;
      }

      state.media = [];
    } catch (error) {
      console.warn('Publications : médiathèque indisponible', error);
      state.media = [];
    }
  }

  function mediaName(file) {
    return file.original_name || file.name || 'Fichier';
  }

  function mediaPath(file) {
    return file.storage_path || file.path || null;
  }

  function mediaType(file) {
    const mime = String(file.mime_type || file.type || '').toLowerCase();

    if (mime.startsWith('image/')) return 'image';
    if (mime.startsWith('video/')) return 'video';
    if (mime.startsWith('audio/')) return 'audio';

    const name = mediaName(file).toLowerCase();

    if (/\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(name)) return 'image';
    if (/\.(mp4|mov|avi|webm|mkv)$/i.test(name)) return 'video';
    if (/\.(mp3|wav|ogg|m4a)$/i.test(name)) return 'audio';

    return 'document';
  }

  function renderMediaOptions(selectedIds = []) {
    if (!state.media.length) {
      return '<option value="">Aucun fichier disponible dans la médiathèque</option>';
    }

    return state.media.map((file, index) => {
      const id = file.id || mediaPath(file) || String(index);
      const selected = selectedIds.includes(String(id)) ? 'selected' : '';

      return `
        <option value="${escapeHTML(id)}" ${selected}>
          ${escapeHTML(mediaName(file))}
        </option>
      `;
    }).join('');
  }

  /* ============================================================
     CHARGEMENT SUPABASE
     ============================================================ */

  async function loadCloudPublications() {
    const client = getSupabase();

    if (!client || !isOnline() || !getOrganizationId()) {
      return [];
    }

    const { data, error } = await client
      .from(TABLE)
      .select('*')
      .eq('organization_id', getOrganizationId())
      .order('created_at', { ascending: false });

    if (error) throw error;

    const records = data || [];

    if (records.length) {
      const ids = records.map(item => item.id);

      const { data: mediaRows, error: mediaError } = await client
        .from(MEDIA_TABLE)
        .select('*')
        .in('publication_id', ids);

      if (mediaError) {
        console.warn('Publications : médias associés', mediaError);
      } else {
        const mediaMap = new Map();

        (mediaRows || []).forEach(item => {
          const list = mediaMap.get(item.publication_id) || [];
          list.push(item);
          mediaMap.set(item.publication_id, list);
        });

        records.forEach(item => {
          item.media = mediaMap.get(item.id) || [];
        });
      }
    }

    return records;
  }

  async function loadPublicPublications() {
    const client = getSupabase();

    if (!client || !isOnline()) {
      state.publicPublications = [];
      return;
    }

    try {
      const { data, error } = await client
        .from(PUBLIC_VIEW)
        .select('*')
        .order('published_at', { ascending: false });

      if (error) throw error;

      state.publicPublications = data || [];
    } catch (error) {
      console.warn('Consultation publique indisponible', error);
      state.publicPublications = [];
    }
  }

  function mergeRecords(localRecords, cloudRecords) {
    const map = new Map();

    cloudRecords.forEach(record => {
      map.set(record.id, record);
    });

    localRecords.forEach(record => {
      const cloud = map.get(record.id);

      if (!cloud || record._sync_pending) {
        map.set(record.id, {
          ...cloud,
          ...record,
          media: record.media || cloud?.media || []
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => {
      return new Date(b.updated_at || b.created_at || 0) -
        new Date(a.updated_at || a.created_at || 0);
    });
  }

  async function loadPublications() {
    if (state.loading) return;

    state.loading = true;
    state.error = null;
    refresh();

    try {
      migrateLegacyRecords();

      const localRecords = readLocal();

      if (!isOnline()) {
        state.publications = localRecords;
        return;
      }

      const cloudRecords = await loadCloudPublications();

      state.publications = mergeRecords(localRecords, cloudRecords);

      await loadPublicPublications();
      await loadProjects();
      await loadMedia();

      writeLocal(state.publications);
    } catch (error) {
      state.error = error.message || 'Impossible de charger les publications.';
      state.publications = readLocal();
      console.error('Publications : chargement', error);
    } finally {
      state.loading = false;
      state.initialized = true;
      refresh();
    }
  }

  /* ============================================================
     VALIDATION DES DONNÉES
     ============================================================ */

  function validatePublication(data) {
    const errors = [];

    if (!String(data.title || '').trim()) {
      errors.push('Le titre est obligatoire.');
    }

    if (!String(data.content || '').trim()) {
      errors.push('Le contenu est obligatoire.');
    }

    if (!TYPES.some(item => item.value === data.publication_type)) {
      errors.push('Le type de publication est invalide.');
    }

    if (!VISIBILITIES.some(item => item.value === data.visibility)) {
      errors.push('La visibilité est invalide.');
    }

    return errors;
  }

  function makePublicationPayload(formData, existing) {
    const now = new Date().toISOString();

    const tags = String(formData.tags || '')
      .split(',')
      .map(item => item.trim())
      .filter(Boolean);

    const metadata = {
      ...(existing?.metadata || {}),
      location: String(formData.location || '').trim(),
      media_ids: Array.from(formData.media_ids || [])
    };

    return {
      id: existing?.id || uuid(),
      organization_id: getOrganizationId(),
      project_id: formData.project_id || null,
      title: String(formData.title || '').trim(),
      slug: slugify(formData.title),
      summary: String(formData.summary || '').trim(),
      content: String(formData.content || '').trim(),
      publication_type: formData.publication_type || 'news',
      status: existing?.status || 'draft',
      language: formData.language || 'fr',
      visibility: formData.visibility || 'public',
      author_name: existing?.author_name || getUserName(),
      created_by: existing?.created_by || getUserId(),
      submitted_by: existing?.submitted_by || null,
      approved_by: existing?.approved_by || null,
      published_by: existing?.published_by || null,
      submitted_at: existing?.submitted_at || null,
      approved_at: existing?.approved_at || null,
      published_at: existing?.published_at || null,
      scheduled_at: formData.scheduled_at || null,
      archived_at: existing?.archived_at || null,
      rejection_reason: existing?.rejection_reason || null,
      featured_image_path: formData.featured_image_path || null,
      tags,
      metadata,
      created_at: existing?.created_at || now,
      updated_at: now,
      _sync_pending: true
    };
  }

  /* ============================================================
     SAUVEGARDE LOCALE ET CLOUD
     ============================================================ */

  function saveLocalRecord(record) {
    const records = readLocal();
    const index = records.findIndex(item => item.id === record.id);

    if (index >= 0) {
      records[index] = record;
    } else {
      records.unshift(record);
    }

    writeLocal(records);
  }

  function removeLocalRecord(id) {
    const records = readLocal().filter(item => item.id !== id);
    writeLocal(records);
  }

  function cleanForCloud(record) {
    const copy = { ...record };
    delete copy._sync_pending;
    delete copy.media;
    return copy;
  }

  async function saveCloudRecord(record) {
    const client = getSupabase();

    if (!client || !isOnline()) {
      throw new Error('Connexion Internet ou Supabase indisponible.');
    }

    const payload = cleanForCloud(record);

    const { data, error } = await client
      .from(TABLE)
      .upsert(payload, { onConflict: 'id' })
      .select()
      .single();

    if (error) throw error;

    return data;
  }

  async function savePublication(formData) {
    if (!canCreate()) {
      notify('Tu ne disposes pas des droits nécessaires.', 'error');
      return;
    }

    if (!getOrganizationId()) {
      notify('Sélectionne une organisation avant de continuer.', 'error');
      return;
    }

    const existing = state.publications.find(item =>
      item.id === state.editingId
    );

    if (existing && !isAdmin() &&
        existing.created_by !== getUserId()) {
      notify('Tu ne peux pas modifier cette publication.', 'error');
      return;
    }

    const record = makePublicationPayload(formData, existing);
    const errors = validatePublication(record);

    if (errors.length) {
      notify(errors.join(' '), 'error');
      return;
    }

    state.saving = true;
    refresh();

    try {
      saveLocalRecord(record);

      if (isOnline()) {
        try {
          const cloudRecord = await saveCloudRecord(record);

          const synced = {
            ...cloudRecord,
            _sync_pending: false,
            media: record.media || []
          };

          saveLocalRecord(synced);
        } catch (cloudError) {
          console.warn('Sauvegarde locale conservée :', cloudError);
          notify(
            'Publication enregistrée localement. Synchronisation en attente.',
            'warning'
          );
        }
      } else {
        notify(
          'Publication enregistrée sur cet appareil. Elle sera synchronisée au retour de la connexion.',
          'success'
        );
      }

      state.editingId = null;
      closeEditor();
      await loadPublications();

      notify('Publication enregistrée.', 'success');
    } catch (error) {
      notify(error.message || 'Enregistrement impossible.', 'error');
    } finally {
      state.saving = false;
      refresh();
    }
  }

  async function syncPending() {
    if (state.syncing || !isOnline()) return;

    const pending = readLocal().filter(item => item._sync_pending);

    if (!pending.length) {
      notify('Aucune publication en attente de synchronisation.', 'info');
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
    let failed = 0;

    try {
      for (const record of pending) {
        try {
          const cloudRecord = await saveCloudRecord(record);

          saveLocalRecord({
            ...cloudRecord,
            _sync_pending: false
          });

          success++;
        } catch (error) {
          failed++;
          console.error('Synchronisation publication :', error);
        }
      }
    } finally {
      state.syncing = false;
      await loadPublications();

      notify(
        `${success} publication(s) synchronisée(s), ${failed} échec(s).`,
        failed ? 'warning' : 'success'
      );
    }
  }

  /* ============================================================
     GESTION DES MÉDIAS ASSOCIÉS
     ============================================================ */

  async function savePublicationMedia(publicationId, selectedIds) {
    const client = getSupabase();

    if (!client || !isOnline()) return;

    const selected = state.media.filter(file => {
      const key = String(file.id || mediaPath(file));
      return selectedIds.includes(key);
    });

    for (let index = 0; index < selected.length; index++) {
      const file = selected[index];
      const path = mediaPath(file);

      if (!path) continue;

      const row = {
        publication_id: publicationId,
        storage_bucket: BUCKET,
        storage_path: path,
        file_name: mediaName(file),
        file_type: mediaType(file),
        mime_type: file.mime_type || file.type || null,
        file_size: Number(file.size || file.metadata?.size || 0),
        sort_order: index,
        is_cover: index === 0,
        created_by: getUserId()
      };

      const { error } = await client
        .from(MEDIA_TABLE)
        .upsert(row, {
          onConflict: 'publication_id,storage_path'
        });

      if (error) {
        console.warn('Association média non enregistrée :', error);
      }
    }
  }

  async function getMediaURL(media) {
    const client = getSupabase();

    if (!client || !media?.storage_path) return null;

    const { data, error } = await client.storage
      .from(media.storage_bucket || BUCKET)
      .createSignedUrl(media.storage_path, 300);

    if (error) {
      console.warn('Lien média indisponible', error);
      return null;
    }

    return data?.signedUrl || null;
  }

  /* ============================================================
     WORKFLOW DE VALIDATION
     ============================================================ */

  async function changeStatus(id, nextStatus, reason = '') {
    const record = state.publications.find(item => item.id === id);

    if (!record) {
      notify('Publication introuvable.', 'error');
      return;
    }

    const now = new Date().toISOString();
    const updated = { ...record };

    if (nextStatus === 'submitted') {
      if (record.status !== 'draft' && record.status !== 'rejected') {
        notify('Cette publication ne peut pas être soumise dans son état actuel.', 'warning');
        return;
      }

      updated.submitted_by = getUserId();
      updated.submitted_at = now;
      updated.rejection_reason = null;
    }

    if (nextStatus === 'approved') {
      if (!canManageValidation()) {
        notify('Seul un administrateur peut valider une publication.', 'error');
        return;
      }

      if (record.status !== 'submitted') {
        notify('Seule une publication soumise peut être validée.', 'warning');
        return;
      }

      updated.approved_by = getUserId();
      updated.approved_at = now;
      updated.rejection_reason = null;
    }

    if (nextStatus === 'published') {
      if (!canManageValidation()) {
        notify('Seul un administrateur peut publier.', 'error');
        return;
      }

      if (record.status !== 'approved') {
        notify('La publication doit d’abord être validée.', 'warning');
        return;
      }

      updated.published_by = getUserId();
      updated.published_at = now;
    }

    if (nextStatus === 'rejected') {
      if (!canManageValidation()) {
        notify('Seul un administrateur peut rejeter une publication.', 'error');
        return;
      }

      if (!reason.trim()) {
        notify('Le motif du rejet est obligatoire.', 'warning');
        return;
      }

      updated.rejection_reason = reason.trim();
      updated.approved_by = null;
      updated.approved_at = null;
    }

    if (nextStatus === 'archived') {
      if (!canManageValidation()) {
        notify('Seul un administrateur peut archiver une publication.', 'error');
        return;
      }

      updated.archived_at = now;
    }

    updated.status = nextStatus;
    updated.updated_at = now;
    updated._sync_pending = true;

    saveLocalRecord(updated);

    try {
      if (isOnline()) {
        const cloud = await saveCloudRecord(updated);
        saveLocalRecord({ ...cloud, _sync_pending: false });
      }

      await loadPublications();
      notify(`Statut modifié : ${statusLabel(nextStatus)}.`, 'success');
    } catch (error) {
      notify(
        'Modification enregistrée localement. Synchronisation en attente.',
        'warning'
      );
    }
  }

  async function deletePublication(id) {
    const record = state.publications.find(item => item.id === id);

    if (!record) return;

    if (!canDelete() && record.created_by !== getUserId()) {
      notify('Tu ne peux pas supprimer cette publication.', 'error');
      return;
    }

    if (!window.confirm('Confirmer la suppression de cette publication ?')) {
      return;
    }

    removeLocalRecord(id);

    if (isOnline()) {
      const client = getSupabase();

      if (client) {
        const { error } = await client
          .from(TABLE)
          .delete()
          .eq('id', id)
          .eq('organization_id', getOrganizationId());

        if (error) {
          saveLocalRecord({ ...record, _sync_pending: true });
          notify('Suppression cloud refusée. Donnée locale restaurée.', 'error');
          return;
        }
      }
    }

    await loadPublications();
    notify('Publication supprimée.', 'success');
  }

  /* ============================================================
     FILTRES ET STATISTIQUES
     ============================================================ */

  function getFilteredPublications() {
    let records = [...state.publications];

    if (state.activeTab !== 'all') {
      records = records.filter(item => item.status === state.activeTab);
    }

    if (state.statusFilter !== 'all') {
      records = records.filter(item => item.status === state.statusFilter);
    }

    if (state.typeFilter !== 'all') {
      records = records.filter(item =>
        item.publication_type === state.typeFilter
      );
    }

    const query = state.search.trim().toLowerCase();

    if (query) {
      records = records.filter(item => {
        const text = [
          item.title,
          item.summary,
          item.content,
          item.author_name,
          ...(item.tags || [])
        ].join(' ').toLowerCase();

        return text.includes(query);
      });
    }

    return records;
  }

  function getStatistics() {
    const records = state.publications;

    return {
      total: records.length,
      draft: records.filter(item => item.status === 'draft').length,
      submitted: records.filter(item => item.status === 'submitted').length,
      approved: records.filter(item => item.status === 'approved').length,
      published: records.filter(item => item.status === 'published').length,
      rejected: records.filter(item => item.status === 'rejected').length,
      archived: records.filter(item => item.status === 'archived').length,
      pendingSync: records.filter(item => item._sync_pending).length
    };
  }

  /* ============================================================
     INTERFACE : STYLES
     ============================================================ */

  function injectStyles() {
    if (document.getElementById('um-publications-styles')) return;

    const style = document.createElement('style');
    style.id = 'um-publications-styles';

    style.textContent = `
      .um-pub-page {
        --pub-green:#356B35;
        --pub-brown:#79502F;
        --pub-red:#713C45;
        color:#263329;
        width:100%;
      }

      .um-pub-page * { box-sizing:border-box; }

      .um-pub-header {
        display:flex;
        align-items:center;
        justify-content:space-between;
        gap:16px;
        flex-wrap:wrap;
        margin-bottom:22px;
      }

      .um-pub-title h2 {
        margin:0 0 6px;
        font-size:25px;
        color:var(--pub-green);
      }

      .um-pub-title p {
        margin:0;
        color:#718078;
        font-size:13px;
      }

      .um-pub-actions {
        display:flex;
        gap:9px;
        flex-wrap:wrap;
      }

      .um-pub-btn {
        border:0;
        border-radius:9px;
        padding:11px 15px;
        cursor:pointer;
        font-weight:600;
        font-size:13px;
        transition:.2s;
      }

      .um-pub-btn-primary {
        color:#fff;
        background:var(--pub-green);
      }

      .um-pub-btn-secondary {
        color:var(--pub-green);
        background:#eaf2e9;
      }

      .um-pub-btn-danger {
        color:#fff;
        background:var(--pub-red);
      }

      .um-pub-btn:hover { opacity:.86; }

      .um-pub-stats {
        display:grid;
        grid-template-columns:repeat(4,minmax(0,1fr));
        gap:13px;
        margin-bottom:22px;
      }

      .um-pub-stat {
        padding:17px;
        background:#fff;
        border:1px solid #e6ece7;
        border-radius:13px;
        box-shadow:0 3px 12px rgba(0,0,0,.035);
      }

      .um-pub-stat span {
        display:block;
        font-size:12px;
        color:#738078;
        margin-bottom:8px;
      }

      .um-pub-stat strong {
        display:block;
        font-size:25px;
        color:var(--pub-green);
      }

      .um-pub-toolbar {
        display:flex;
        flex-wrap:wrap;
        gap:10px;
        margin-bottom:15px;
      }

      .um-pub-input,
      .um-pub-select,
      .um-pub-textarea {
        width:100%;
        border:1px solid #dce5de;
        border-radius:8px;
        padding:11px 12px;
        font:inherit;
        background:#fff;
        color:#263329;
      }

      .um-pub-search { flex:1; min-width:180px; }
      .um-pub-filter { width:auto; min-width:150px; }

      .um-pub-tabs {
        display:flex;
        gap:7px;
        flex-wrap:wrap;
        margin-bottom:17px;
      }

      .um-pub-tab {
        border:1px solid #dce5de;
        background:#fff;
        color:#526258;
        border-radius:20px;
        padding:8px 13px;
        cursor:pointer;
        font-size:12px;
      }

      .um-pub-tab.active {
        background:var(--pub-green);
        color:#fff;
        border-color:var(--pub-green);
      }

      .um-pub-grid {
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:15px;
      }

      .um-pub-card {
        background:#fff;
        border:1px solid #e5ebe6;
        border-radius:13px;
        padding:17px;
        min-width:0;
        box-shadow:0 3px 12px rgba(0,0,0,.035);
      }

      .um-pub-card-top {
        display:flex;
        justify-content:space-between;
        gap:10px;
        align-items:flex-start;
        margin-bottom:12px;
      }

      .um-pub-type {
        color:var(--pub-brown);
        font-size:12px;
        font-weight:700;
      }

      .um-pub-status {
        display:inline-block;
        padding:5px 9px;
        border-radius:20px;
        font-size:10px;
        font-weight:700;
        background:#edf1ed;
        color:#526258;
      }

      .um-pub-status-published { background:#e2f3e3;color:#267334; }
      .um-pub-status-approved { background:#e5eefb;color:#315d9b; }
      .um-pub-status-submitted { background:#fff2d9;color:#966313; }
      .um-pub-status-rejected { background:#f8e5e7;color:#a33e4b; }
      .um-pub-status-archived { background:#eee;color:#666; }

      .um-pub-card h3 {
        margin:0 0 8px;
        font-size:17px;
        line-height:1.4;
        color:#263b2b;
      }

      .um-pub-summary {
        color:#66746b;
        font-size:13px;
        line-height:1.6;
        margin-bottom:12px;
        white-space:pre-wrap;
      }

      .um-pub-meta {
        display:flex;
        flex-wrap:wrap;
        gap:9px;
        color:#89948d;
        font-size:11px;
        margin-bottom:13px;
      }

      .um-pub-card-actions {
        display:flex;
        gap:7px;
        flex-wrap:wrap;
        border-top:1px solid #edf0ed;
        padding-top:12px;
      }

      .um-pub-card-actions button {
        border:1px solid #dce5de;
        background:#fff;
        border-radius:7px;
        padding:7px 10px;
        cursor:pointer;
        font-size:11px;
      }

      .um-pub-empty {
        text-align:center;
        padding:45px 15px;
        background:#fff;
        border:1px dashed #ccd9ce;
        border-radius:13px;
        color:#77837a;
      }

      .um-pub-alert {
        padding:12px 14px;
        border-radius:9px;
        margin-bottom:15px;
        font-size:13px;
        background:#fff4dc;
        color:#825e1c;
      }

      .um-pub-editor {
        background:#fff;
        border:1px solid #e2e9e3;
        border-radius:13px;
        padding:20px;
        margin-bottom:20px;
      }

      .um-pub-editor h3 {
        margin:0 0 18px;
        color:var(--pub-green);
      }

      .um-pub-form-grid {
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:14px;
      }

      .um-pub-field { min-width:0; }

      .um-pub-field.full { grid-column:1/-1; }

      .um-pub-field label {
        display:block;
        font-size:12px;
        font-weight:700;
        margin-bottom:7px;
        color:#526258;
      }

      .um-pub-textarea {
        min-height:130px;
        resize:vertical;
      }

      .um-pub-field small {
        color:#87928a;
        font-size:11px;
      }

      .um-pub-form-actions {
        display:flex;
        justify-content:flex-end;
        gap:9px;
        margin-top:17px;
      }

      .um-pub-public-card {
        background:#fff;
        border-radius:13px;
        padding:20px;
        border:1px solid #e5ebe6;
        margin-bottom:13px;
      }

      .um-pub-public-card h3 {
        color:var(--pub-green);
        margin:0 0 10px;
      }

      .um-pub-detail {
        position:fixed;
        inset:0;
        z-index:99999;
        background:rgba(0,0,0,.55);
        display:flex;
        justify-content:center;
        align-items:center;
        padding:15px;
      }

      .um-pub-detail-window {
        background:#fff;
        width:min(850px,100%);
        max-height:90vh;
        overflow:auto;
        border-radius:14px;
        padding:22px;
      }

      .um-pub-detail-window h2 {
        color:var(--pub-green);
        margin-top:0;
      }

      .um-pub-detail-content {
        white-space:pre-wrap;
        line-height:1.8;
        color:#46534a;
      }

      .um-pub-detail-close {
        float:right;
        border:0;
        background:#f0f2f0;
        border-radius:50%;
        width:34px;
        height:34px;
        cursor:pointer;
      }

      @media(max-width:760px) {
        .um-pub-stats { grid-template-columns:repeat(2,minmax(0,1fr)); }
        .um-pub-grid { grid-template-columns:1fr; }
        .um-pub-form-grid { grid-template-columns:1fr; }
        .um-pub-field.full { grid-column:auto; }
        .um-pub-title h2 { font-size:21px; }
      }

      @media(max-width:420px) {
        .um-pub-stats { gap:8px; }
        .um-pub-stat { padding:12px; }
        .um-pub-stat strong { font-size:21px; }
        .um-pub-btn { padding:10px 11px; }
      }
    `;

    document.head.appendChild(style);
  }

  /* ============================================================
     INTERFACE : STATISTIQUES
     ============================================================ */

  function renderStats() {
    const stats = getStatistics();

    return `
      <div class="um-pub-stats">
        <div class="um-pub-stat">
          <span>Total des publications</span>
          <strong>${stats.total}</strong>
        </div>
        <div class="um-pub-stat">
          <span>En attente de validation</span>
          <strong>${stats.submitted}</strong>
        </div>
        <div class="um-pub-stat">
          <span>Publications validées</span>
          <strong>${stats.approved}</strong>
        </div>
        <div class="um-pub-stat">
          <span>Publications publiées</span>
          <strong>${stats.published}</strong>
        </div>
      </div>
    `;
  }

  function renderTabs() {
    const tabs = [
      { value: 'all', label: 'Toutes' },
      { value: 'draft', label: 'Brouillons' },
      { value: 'submitted', label: 'À valider' },
      { value: 'approved', label: 'Validées' },
      { value: 'published', label: 'Publiées' },
      { value: 'rejected', label: 'Rejetées' },
      { value: 'archived', label: 'Archivées' }
    ];

    return `
      <div class="um-pub-tabs">
        ${tabs.map(tab => `
          <button
            type="button"
            class="um-pub-tab ${state.activeTab === tab.value ? 'active' : ''}"
            data-pub-tab="${tab.value}">
            ${tab.label}
          </button>
        `).join('')}
      </div>
    `;
  }

  /* ============================================================
     INTERFACE : CARTES
     ============================================================ */

  function renderCard(record) {
    const canEdit = isAdmin() || record.created_by === getUserId();

    const editButton = canEdit && ['draft', 'rejected'].includes(record.status)
      ? `<button type="button" data-pub-action="edit" data-id="${escapeHTML(record.id)}">Modifier</button>`
      : '';

    let workflow = '';

    if (record.status === 'draft' || record.status === 'rejected') {
      workflow += `
        <button type="button" data-pub-action="submit" data-id="${escapeHTML(record.id)}">
          Soumettre
        </button>
      `;
    }

    if (record.status === 'submitted' && canManageValidation()) {
      workflow += `
        <button type="button" data-pub-action="approve" data-id="${escapeHTML(record.id)}">
          Valider
        </button>
        <button type="button" data-pub-action="reject" data-id="${escapeHTML(record.id)}">
          Rejeter
        </button>
      `;
    }

    if (record.status === 'approved' && canManageValidation()) {
      workflow += `
        <button type="button" data-pub-action="publish" data-id="${escapeHTML(record.id)}">
          Publier
        </button>
      `;
    }

    if (record.status === 'published' && canManageValidation()) {
      workflow += `
        <button type="button" data-pub-action="archive" data-id="${escapeHTML(record.id)}">
          Archiver
        </button>
      `;
    }

    const deleteButton = canDelete()
      ? `<button type="button" data-pub-action="delete" data-id="${escapeHTML(record.id)}">Supprimer</button>`
      : '';

    const project = getProjectName(record.project_id);

    return `
      <article class="um-pub-card">
        <div class="um-pub-card-top">
          <span class="um-pub-type">
            ${typeIcon(record.publication_type)}
            ${escapeHTML(typeLabel(record.publication_type))}
          </span>
          <span class="um-pub-status ${statusClass(record.status)}">
            ${escapeHTML(statusLabel(record.status))}
          </span>
        </div>

        <h3>${escapeHTML(record.title)}</h3>

        <div class="um-pub-summary">
          ${escapeHTML(record.summary || String(record.content || '').substring(0, 190))}
        </div>

        <div class="um-pub-meta">
          <span>✍ ${escapeHTML(record.author_name || 'Auteur non renseigné')}</span>
          <span>📅 ${formatDate(record.created_at)}</span>
          ${project ? `<span>📁 ${escapeHTML(project)}</span>` : ''}
          <span>🔒 ${escapeHTML(visibilityLabel(record.visibility))}</span>
          ${record._sync_pending ? '<span>⏳ Synchronisation en attente</span>' : ''}
        </div>

        ${record.rejection_reason ? `
          <div class="um-pub-alert">
            Motif du rejet : ${escapeHTML(record.rejection_reason)}
          </div>
        ` : ''}

        <div class="um-pub-card-actions">
          <button type="button" data-pub-action="view" data-id="${escapeHTML(record.id)}">
            Consulter
          </button>
          ${editButton}
          ${workflow}
          ${deleteButton}
        </div>
      </article>
    `;
  }

  /* ============================================================
     INTERFACE : FORMULAIRE
     ============================================================ */

  function renderEditor(record = null) {
    const item = record || {};
    const selectedMedia = item.metadata?.media_ids || [];

    return `
      <section class="um-pub-editor" id="um-pub-editor">
        <h3>${record ? 'Modifier la publication' : 'Créer une publication'}</h3>

        <form id="um-pub-form">
          <div class="um-pub-form-grid">

            <div class="um-pub-field full">
              <label for="pub-title">Titre de la publication *</label>
              <input
                class="um-pub-input"
                id="pub-title"
                name="title"
                required
                maxlength="250"
                value="${escapeHTML(item.title || '')}"
                placeholder="Saisir le titre">
            </div>

            <div class="um-pub-field">
              <label for="pub-type">Type de publication *</label>
              <select class="um-pub-select" id="pub-type" name="publication_type">
                ${TYPES.map(type => `
                  <option
                    value="${type.value}"
                    ${item.publication_type === type.value ? 'selected' : ''}>
                    ${type.icon} ${type.label}
                  </option>
                `).join('')}
              </select>
            </div>

            <div class="um-pub-field">
              <label for="pub-project">Projet associé</label>
              <select class="um-pub-select" id="pub-project" name="project_id">
                <option value="">Aucun projet</option>
                ${state.projects.map(project => `
                  <option
                    value="${escapeHTML(project.id)}"
                    ${item.project_id === project.id ? 'selected' : ''}>
                    ${escapeHTML(project.name || project.title || 'Projet')}
                  </option>
                `).join('')}
              </select>
            </div>

            <div class="um-pub-field">
              <label for="pub-language">Langue</label>
              <select class="um-pub-select" id="pub-language" name="language">
                <option value="fr" ${item.language === 'fr' || !item.language ? 'selected' : ''}>Français</option>
                <option value="en" ${item.language === 'en' ? 'selected' : ''}>Anglais</option>
                <option value="sg" ${item.language === 'sg' ? 'selected' : ''}>Sango</option>
              </select>
            </div>

            <div class="um-pub-field">
              <label for="pub-visibility">Visibilité</label>
              <select class="um-pub-select" id="pub-visibility" name="visibility">
                ${VISIBILITIES.map(itemVisibility => `
                  <option
                    value="${itemVisibility.value}"
                    ${(item.visibility || 'public') === itemVisibility.value ? 'selected' : ''}>
                    ${itemVisibility.label}
                  </option>
                `).join('')}
              </select>
            </div>

            <div class="um-pub-field full">
              <label for="pub-summary">Résumé</label>
              <textarea
                class="um-pub-textarea"
                id="pub-summary"
                name="summary"
                style="min-height:75px"
                maxlength="1000"
                placeholder="Résumé de la publication">${escapeHTML(item.summary || '')}</textarea>
            </div>

            <div class="um-pub-field full">
              <label for="pub-content">Contenu de la publication *</label>
              <textarea
                class="um-pub-textarea"
                id="pub-content"
                name="content"
                required
                placeholder="Rédiger le contenu complet">${escapeHTML(item.content || '')}</textarea>
            </div>

            <div class="um-pub-field">
              <label for="pub-location">Lieu</label>
              <input
                class="um-pub-input"
                id="pub-location"
                name="location"
                value="${escapeHTML(item.metadata?.location || '')}"
                placeholder="Ville, localité...">
            </div>

            <div class="um-pub-field">
              <label for="pub-tags">Mots-clés</label>
              <input
                class="um-pub-input"
                id="pub-tags"
                name="tags"
                value="${escapeHTML((item.tags || []).join(', '))}"
                placeholder="Projet, activité, résultats...">
              <small>Séparer les mots-clés par des virgules.</small>
            </div>

            <div class="um-pub-field full">
              <label for="pub-media">Associer des médias de la médiathèque</label>
              <select
                class="um-pub-select"
                id="pub-media"
                name="media_ids"
                multiple
                size="5">
                ${renderMediaOptions(selectedMedia)}
              </select>
              <small>Maintenir la sélection multiple selon les possibilités de l'appareil.</small>
            </div>

          </div>

          <div class="um-pub-form-actions">
            <button type="button" class="um-pub-btn um-pub-btn-secondary" data-pub-action="cancel">
              Annuler
            </button>
            <button
              type="submit"
              class="um-pub-btn um-pub-btn-primary"
              ${state.saving ? 'disabled' : ''}>
              ${state.saving ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </section>
    `;
  }

  /* ============================================================
     CONSULTATION D'UNE PUBLICATION
     ============================================================ */

  function closeDetail() {
    document.getElementById('um-pub-detail')?.remove();
  }

  function openDetail(record) {
    closeDetail();

    const modal = document.createElement('div');
    modal.id = 'um-pub-detail';
    modal.className = 'um-pub-detail';

    modal.innerHTML = `
      <div class="um-pub-detail-window">
        <button class="um-pub-detail-close" type="button" data-pub-detail-close>✕</button>

        <div class="um-pub-type">
          ${typeIcon(record.publication_type)}
          ${escapeHTML(typeLabel(record.publication_type))}
        </div>

        <h2>${escapeHTML(record.title)}</h2>

        <div class="um-pub-meta">
          <span>✍ ${escapeHTML(record.author_name || 'Auteur')}</span>
          <span>📅 ${formatDate(record.published_at || record.created_at)}</span>
        </div>

        ${record.summary ? `
          <div class="um-pub-alert">${escapeHTML(record.summary)}</div>
        ` : ''}

        <div class="um-pub-detail-content">${escapeHTML(record.content || '')}</div>

        <div id="um-pub-detail-media" style="margin-top:20px"></div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener('click', event => {
      if (event.target === modal ||
          event.target.closest('[data-pub-detail-close]')) {
        closeDetail();
      }
    });

    loadDetailMedia(record);
  }

  async function loadDetailMedia(record) {
    const container = document.getElementById('um-pub-detail-media');

    if (!container || !record.id) return;

    try {
      const client = getSupabase();

      if (!client || !isOnline()) return;

      const { data, error } = await client
        .from(MEDIA_TABLE)
        .select('*')
        .eq('publication_id', record.id)
        .order('sort_order');

      if (error) throw error;

      if (!data?.length) return;

      const cards = [];

      for (const media of data) {
        const url = await getMediaURL(media);

        if (!url) continue;

        let element = '';

        if (media.file_type === 'image') {
          element = `
            <img
              src="${escapeHTML(url)}"
              alt="${escapeHTML(media.alt_text || media.file_name)}"
              style="max-width:100%;max-height:350px;border-radius:9px;margin:8px 0">
          `;
        } else if (media.file_type === 'video') {
          element = `
            <video
              controls
              playsinline
              src="${escapeHTML(url)}"
              style="width:100%;max-height:350px;margin:8px 0">
            </video>
          `;
        } else {
          element = `
            <p>
              <a href="${escapeHTML(url)}" target="_blank" rel="noopener">
                ${escapeHTML(media.file_name)}
              </a>
            </p>
          `;
        }

        cards.push(element);
      }

      container.innerHTML = cards.join('');
    } catch (error) {
      console.warn('Médias de la publication indisponibles', error);
    }
  }

  /* ============================================================
     ÉDITEUR
     ============================================================ */

  function closeEditor() {
    state.editingId = null;
    render();
  }

  function editPublication(id) {
    const record = state.publications.find(item => item.id === id);

    if (!record) return;

    if (!isAdmin() && record.created_by !== getUserId()) {
      notify('Tu ne peux pas modifier cette publication.', 'error');
      return;
    }

    if (!['draft', 'rejected'].includes(record.status) && !isAdmin()) {
      notify('Cette publication n’est plus modifiable.', 'warning');
      return;
    }

    state.editingId = id;
    render();

    document.getElementById('um-pub-editor')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }

  function collectFormData(form) {
    const formData = new FormData(form);
    const mediaSelect = form.querySelector('[name="media_ids"]');

    return {
      title: formData.get('title'),
      publication_type: formData.get('publication_type'),
      project_id: formData.get('project_id') || null,
      language: formData.get('language'),
      visibility: formData.get('visibility'),
      summary: formData.get('summary'),
      content: formData.get('content'),
      location: formData.get('location'),
      tags: formData.get('tags'),
      media_ids: mediaSelect
        ? Array.from(mediaSelect.selectedOptions).map(option => option.value)
        : []
    };
  }

  /* ============================================================
     CONSULTATION PUBLIQUE
     ============================================================ */

  function renderPublicPage() {
    const records = state.publicPublications;

    if (!records.length) {
      return `
        <div class="um-pub-empty">
          <div style="font-size:35px;margin-bottom:10px">🌍</div>
          <strong>Aucune publication publique disponible.</strong>
          <p>Les publications validées et publiées apparaîtront ici.</p>
        </div>
      `;
    }

    return records.map(record => `
      <article class="um-pub-public-card">
        <div class="um-pub-type">
          ${typeIcon(record.publication_type)}
          ${escapeHTML(typeLabel(record.publication_type))}
        </div>
        <h3>${escapeHTML(record.title)}</h3>
        <p class="um-pub-summary">${escapeHTML(record.summary || '')}</p>
        <div class="um-pub-meta">
          <span>📅 ${formatDate(record.published_at)}</span>
          <span>🌐 ${escapeHTML(record.language || 'fr')}</span>
        </div>
        <button
          type="button"
          class="um-pub-btn um-pub-btn-secondary"
          data-pub-public-view="${escapeHTML(record.id)}">
          Lire la publication
        </button>
      </article>
    `).join('');
  }

  async function openPublicDetail(id) {
    const record = state.publicPublications.find(item => item.id === id);

    if (record) {
      openDetail(record);
      return;
    }

    const client = getSupabase();

    if (!client) return;

    try {
      const { data, error } = await client
        .from(PUBLIC_VIEW)
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;

      if (data) openDetail(data);
    } catch (error) {
      notify('Impossible de consulter cette publication.', 'error');
    }
  }

  /* ============================================================
     RENDU PRINCIPAL
     ============================================================ */

  function render() {
    if (!rootElement || !rootElement.isConnected) return;

    const editorRecord = state.publications.find(item =>
      item.id === state.editingId
    );

    const isPublicTab = state.activeTab === 'public';

    const records = getFilteredPublications();

    const content = isPublicTab
      ? renderPublicPage()
      : `
        ${state.editingId !== null
          ? renderEditor(editorRecord)
          : ''}

        ${renderTabs()}

        <div class="um-pub-toolbar">
          <input
            class="um-pub-input um-pub-search"
            id="um-pub-search"
            placeholder="Rechercher une publication..."
            value="${escapeHTML(state.search)}">

          <select class="um-pub-select um-pub-filter" id="um-pub-type-filter">
            <option value="all">Tous les types</option>
            ${TYPES.map(type => `
              <option
                value="${type.value}"
                ${state.typeFilter === type.value ? 'selected' : ''}>
                ${type.label}
              </option>
            `).join('')}
          </select>

          <select class="um-pub-select um-pub-filter" id="um-pub-status-filter">
            <option value="all">Tous les statuts</option>
            ${STATUSES.map(status => `
              <option
                value="${status.value}"
                ${state.statusFilter === status.value ? 'selected' : ''}>
                ${status.label}
              </option>
            `).join('')}
          </select>
        </div>

        ${records.length
          ? `<div class="um-pub-grid">${records.map(renderCard).join('')}</div>`
          : `
            <div class="um-pub-empty">
              <div style="font-size:35px;margin-bottom:10px">📰</div>
              <strong>Aucune publication trouvée.</strong>
              <p>Crée une publication ou modifie tes critères de recherche.</p>
            </div>
          `}
      `;

    rootElement.innerHTML = `
      <div class="um-pub-page">

        <header class="um-pub-header">
          <div class="um-pub-title">
            <h2>📰 Publications</h2>
            <p>Gestion, validation et diffusion des informations de l'organisation.</p>
          </div>

          <div class="um-pub-actions">
            ${!isPublicTab && canCreate() ? `
              <button
                type="button"
                class="um-pub-btn um-pub-btn-primary"
                data-pub-action="new">
                + Nouvelle publication
              </button>
            ` : ''}

            <button
              type="button"
              class="um-pub-btn um-pub-btn-secondary"
              data-pub-action="public">
              🌍 Espace public
            </button>

            <button
              type="button"
              class="um-pub-btn um-pub-btn-secondary"
              data-pub-action="sync"
              ${state.syncing ? 'disabled' : ''}>
              ${state.syncing ? 'Synchronisation...' : '↻ Synchroniser'}
            </button>
          </div>
        </header>

        ${state.error ? `
          <div class="um-pub-alert">${escapeHTML(state.error)}</div>
        ` : ''}

        ${state.notice ? `
          <div class="um-pub-alert">${escapeHTML(state.notice.message)}</div>
        ` : ''}

        ${!isPublicTab ? renderStats() : ''}

        ${state.loading ? `
          <div class="um-pub-empty">Chargement des publications...</div>
        ` : content}

        <div style="margin-top:20px;color:#849087;font-size:11px;text-align:right">
          U-MEAL PRO · Publications ${VERSION}
          ${state.online ? '· En ligne' : '· Hors connexion'}
        </div>

      </div>
    `;

    bindEvents();
  }

  function refresh() {
    render();
  }

  /* ============================================================
     ÉVÉNEMENTS
     ============================================================ */

  function bindEvents() {
    if (!rootElement) return;

    const form = rootElement.querySelector('#um-pub-form');

    if (form) {
      form.addEventListener('submit', async event => {
        event.preventDefault();

        const data = collectFormData(form);

        await savePublication(data);

        const current = state.publications.find(item =>
          item.id === state.editingId
        );

        if (current && data.media_ids.length) {
          await savePublicationMedia(current.id, data.media_ids);
        }
      });
    }

    rootElement.querySelectorAll('[data-pub-tab]').forEach(button => {
      button.addEventListener('click', () => {
        state.activeTab = button.dataset.pubTab;
        state.search = '';
        render();
      });
    });

    rootElement.querySelector('#um-pub-search')?.addEventListener('input', event => {
      state.search = event.target.value;
      const position = event.target.selectionStart;
      render();

      const input = rootElement.querySelector('#um-pub-search');

      if (input) {
        input.focus();
        input.setSelectionRange(position, position);
      }
    });

    rootElement.querySelector('#um-pub-type-filter')?.addEventListener('change', event => {
      state.typeFilter = event.target.value;
      render();
    });

    rootElement.querySelector('#um-pub-status-filter')?.addEventListener('change', event => {
      state.statusFilter = event.target.value;
      render();
    });

    rootElement.querySelectorAll('[data-pub-action]').forEach(button => {
      button.addEventListener('click', async () => {
        const action = button.dataset.pubAction;
        const id = button.dataset.id;

        switch (action) {
          case 'new':
            if (!canCreate()) return;
            state.editingId = null;
            await loadProjects();
            await loadMedia();
            render();
            break;

          case 'cancel':
            closeEditor();
            break;

          case 'edit':
            await loadProjects();
            await loadMedia();
            editPublication(id);
            break;

          case 'view': {
            const record = state.publications.find(item => item.id === id);
            if (record) openDetail(record);
            break;
          }

          case 'submit':
            await changeStatus(id, 'submitted');
            break;

          case 'approve':
            await changeStatus(id, 'approved');
            break;

          case 'publish':
            await changeStatus(id, 'published');
            break;

          case 'archive':
            await changeStatus(id, 'archived');
            break;

          case 'reject': {
            const reason = window.prompt('Motif du rejet :');

            if (reason !== null) {
              await changeStatus(id, 'rejected', reason);
            }
            break;
          }

          case 'delete':
            await deletePublication(id);
            break;

          case 'sync':
            await syncPending();
            break;

          case 'public':
            state.activeTab = 'public';
            state.editingId = null;
            await loadPublicPublications();
            render();
            break;
        }
      });
    });

    rootElement.querySelectorAll('[data-pub-public-view]').forEach(button => {
      button.addEventListener('click', () => {
        openPublicDetail(button.dataset.pubPublicView);
      });
    });
  }

  /* ============================================================
     INITIALISATION ET ÉVÉNEMENTS RÉSEAU
     ============================================================ */

  async function renderPublications(container) {
    if (!container) {
      console.error('Publications : conteneur absent.');
      return;
    }

    rootElement = container;

    injectStyles();

    state.online = isOnline();
    state.editingId = null;
    state.notice = null;

    await loadPublications();

    if (!state.initialized) {
      state.initialized = true;
    }

    render();
  }

  window.addEventListener('online', async () => {
    state.online = true;
    await syncPending();
    await loadPublications();
  });

  window.addEventListener('offline', () => {
    state.online = false;
    notify('Connexion Internet interrompue. Les données locales restent accessibles.', 'warning');
  });

  window.addEventListener('um:mediaSyncCompleted', async () => {
    await loadMedia();
  });

  /* ============================================================
     API PUBLIQUE DU MODULE
     ============================================================ */

  UM.pages = UM.pages || {};
  UM.pages.publications = renderPublications;

  UM.publications = {
    version: VERSION,

    getAll: () => [...state.publications],

    getPublications: () => [...state.publications],

    getPublic: () => [...state.publicPublications],

    getStatistics,

    getTypes: () => [...TYPES],

    getStatuses: () => [...STATUSES],

    getVisibilities: () => [...VISIBILITIES],

    refresh: loadPublications,

    sync: syncPending,

    create: async data => {
      state.editingId = null;
      return savePublication(data);
    },

    update: async (id, data) => {
      state.editingId = id;
      return savePublication(data);
    },

    changeStatus: changeStatus,

    delete: deletePublication,

    isLocalVersion: false,

    isOnline,

    getPendingCount: () => {
      return readLocal().filter(item => item._sync_pending).length;
    }
  };

  console.info(`U-MEAL PRO Publications ${VERSION} chargé.`);
})();
