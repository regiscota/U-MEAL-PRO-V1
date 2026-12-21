
/* ============================================================
   U-MEAL PRO
   MODULE PUBLICATIONS
   VERSION 2.0.3

   GESTION LOCALE + SUPABASE + VALIDATION + PUBLICATION PUBLIQUE

   Corrections V2.0.3 :
   - Sauvegarde locale vérifiée avant confirmation
   - Synchronisation robuste des publications
   - Gestion des suppressions hors connexion
   - Conservation des suppressions en attente
   - Synchronisation des associations médias
   - Suppression des associations des médias décochés
   - Gestion des sélections vides
   - Reprise des associations en attente, même sans média sélectionné
   - Prévention des doublons d'associations
   - Conservation des médias non encore synchronisés
   - Conservation du fonctionnement hors connexion
   - Conservation de la migration V1
   - Conservation de l'interface et du workflow
   ============================================================ */

(function () {
  'use strict';

  if (!window.UM) {
    console.error('U-MEAL PRO : le noyau UM est introuvable.');
    return;
  }

  const VERSION = '2.0.3';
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
    editorOpen: false,
    initialized: false
  };

  let rootElement = null;

  /* ============================================================
     OUTILS GÉNÉRAUX
     ============================================================ */

  function asArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function safeObject(value) {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value
      : {};
  }

  function safeString(value, fallback = '') {
    return value === null || value === undefined
      ? fallback
      : String(value);
  }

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
      try {
        return UM.getSupabase() || null;
      } catch (error) {
        console.warn('Publications : client Supabase indisponible.', error);
      }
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
      UM.state?.active_organization_id ||
      null;
  }

  function getUser() {
    return safeObject(UM.state?.user);
  }

  function getUserId() {
    return getUser()?.id || UM.state?.profile?.id || null;
  }

  function getProfile() {
    return safeObject(UM.state?.profile);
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
    const user = getUser();
    const memberships = asArray(UM.state?.memberships);
    const organizationId = getOrganizationId();

    const activeMembership = memberships.find(item =>
      item &&
      item.status !== 'inactive' &&
      (!organizationId || item.organization_id === organizationId)
    );

    return String(
      profile.global_role ||
      profile.platform_role ||
      user.global_role ||
      user.platform_role ||
      activeMembership?.role ||
      UM.state?.membership?.role ||
      UM.state?.role ||
      ''
    ).toLowerCase();
  }

  function isSuperAdmin() {
    const profile = getProfile();
    const user = getUser();

    return getRole() === 'super_admin' ||
      profile.global_role === 'super_admin' ||
      profile.platform_role === 'super_admin' ||
      user.global_role === 'super_admin' ||
      user.platform_role === 'super_admin';
  }

  function isAdmin() {
    return isSuperAdmin() ||
      ['org_admin', 'admin'].includes(getRole());
  }

  function canManageValidation() {
    return isAdmin();
  }

  function canCreate() {
    return getRole() !== 'observer';
  }

  function canDelete(record) {
    return isAdmin() ||
      (!!record && record.created_by === getUserId());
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

  function deletedKey() {
    return 'umeal_publications_deleted_v2_' +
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
    return TYPES.find(item => item.value === value)?.label ||
      value ||
      'Publication';
  }

  function statusLabel(value) {
    return STATUSES.find(item => item.value === value)?.label || value || '';
  }

  function visibilityLabel(value) {
    return VISIBILITIES.find(item => item.value === value)?.label ||
      value ||
      '';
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
      const parsed = JSON.parse(value);

      return parsed === null || parsed === undefined
        ? fallback
        : parsed;
    } catch (_) {
      return fallback;
    }
  }

  function getProjectName(projectId) {
    const project = asArray(state.projects).find(item =>
      item && item.id === projectId
    );

    return project?.name || project?.title || '';
  }

  function statusClass(status) {
    return 'um-pub-status-' + String(status || 'draft');
  }

  function normalizeMediaIds(ids) {
    return [...new Set(asArray(ids)
      .filter(id =>
        id !== null &&
        id !== undefined &&
        String(id).trim() !== ''
      )
      .map(id => String(id)))];
  }

  /* ============================================================
     GESTION DES SUPPRESSIONS EN ATTENTE
     Les identifiants restent enregistrés localement jusqu'à ce
     que Supabase confirme la suppression.
     ============================================================ */

  function readDeletedIds() {
    try {
      const parsed = safeJSON(
        localStorage.getItem(deletedKey()),
        []
      );

      return normalizeMediaIds(parsed);
    } catch (error) {
      console.warn(
        'Publications : lecture des suppressions en attente impossible.',
        error
      );

      return [];
    }
  }

  function writeDeletedIds(ids) {
    try {
      localStorage.setItem(
        deletedKey(),
        JSON.stringify(normalizeMediaIds(ids))
      );

      return true;
    } catch (error) {
      console.error(
        'Publications : sauvegarde des suppressions en attente impossible.',
        error
      );

      state.error = 'Impossible de conserver une suppression en attente.';
      return false;
    }
  }

  function addDeletedId(id) {
    if (!id) return false;

    const ids = readDeletedIds();

    if (!ids.includes(String(id))) {
      ids.push(String(id));
    }

    return writeDeletedIds(ids);
  }

  function removeDeletedId(id) {
    if (!id) return false;

    const ids = readDeletedIds()
      .filter(item => item !== String(id));

    return writeDeletedIds(ids);
  }

  /* ============================================================
     STOCKAGE LOCAL ET MIGRATION V1
     ============================================================ */

  function readLocal() {
    try {
      const raw = localStorage.getItem(localKey());
      const parsed = safeJSON(raw, []);

      return asArray(parsed).filter(item =>
        item &&
        typeof item === 'object' &&
        item.id
      );
    } catch (error) {
      console.warn('Publications : lecture locale impossible.', error);
      return [];
    }
  }

  function writeLocal(records) {
    const safeRecords = asArray(records).filter(item =>
      item &&
      typeof item === 'object' &&
      item.id
    );

    try {
      localStorage.setItem(
        localKey(),
        JSON.stringify(safeRecords)
      );

      return true;
    } catch (error) {
      console.error(
        'Publications : écriture locale impossible.',
        error
      );

      state.error = 'Stockage local indisponible ou espace insuffisant.';
      return false;
    }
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
    let legacy = [];

    try {
      legacy = asArray(
        safeJSON(localStorage.getItem(legacyKey()), [])
      );
    } catch (error) {
      console.warn(
        'Publications : migration V1 indisponible.',
        error
      );

      return [];
    }

    if (!legacy.length) return [];

    const current = readLocal();

    const existingLegacyIds = new Set(
      current
        .map(item => safeObject(item.metadata).legacy_id)
        .filter(Boolean)
        .map(String)
    );

    const migrated = [];

    legacy.forEach(old => {
      if (!old || typeof old !== 'object') return;

      const legacyId = String(
        old.id ||
        old.publication_code ||
        ''
      );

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
        publication_type: mapLegacyType(
          old.publication_type || old.category
        ),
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
        tags: asArray(old.tags),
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
      const saved = writeLocal([...current, ...migrated]);

      if (saved) {
        notify(
          `${migrated.length} ancienne(s) publication(s) récupérée(s).`,
          'success'
        );
      }
    }

    return migrated;
  }

  /* ============================================================
     PROJETS ET MÉDIATHÈQUE
     ============================================================ */

  async function loadProjects() {
    const client = getSupabase();
    const organizationId = getOrganizationId();

    if (!client || !isOnline() || !organizationId) {
      state.projects = asArray(state.projects);
      return state.projects;
    }

    try {
      const { data, error } = await client
        .from('projects')
        .select('id, name, title, organization_id')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      state.projects = asArray(data);
    } catch (error) {
      console.warn('Publications : chargement des projets', error);
      state.projects = asArray(state.projects);
    }

    return state.projects;
  }

  async function loadMedia() {
    try {
      if (
        UM.mediaLibrary &&
        typeof UM.mediaLibrary.getFiles === 'function'
      ) {
        const result = await Promise.resolve(
          UM.mediaLibrary.getFiles()
        );

        state.media = asArray(result);
        return state.media;
      }

      state.media = [];
    } catch (error) {
      console.warn(
        'Publications : médiathèque indisponible',
        error
      );

      state.media = [];
    }

    return state.media;
  }

  function mediaName(file) {
    return file.original_name ||
      file.file_name ||
      file.name ||
      'Fichier';
  }

  function mediaPath(file) {
    return file.storage_path || file.path || null;
  }

  function mediaIdentifier(file, index = 0) {
    return String(
      file.id ||
      file.local_id ||
      file.localId ||
      file.original_id ||
      file.originalId ||
      mediaPath(file) ||
      `media-index-${index}`
    );
  }

  function mediaType(file) {
    const mime = String(
      file.mime_type ||
      file.type ||
      ''
    ).toLowerCase();

    if (mime.startsWith('image/')) return 'image';
    if (mime.startsWith('video/')) return 'video';
    if (mime.startsWith('audio/')) return 'audio';

    const name = mediaName(file).toLowerCase();

    if (/\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(name)) {
      return 'image';
    }

    if (/\.(mp4|mov|avi|webm|mkv)$/i.test(name)) {
      return 'video';
    }

    if (/\.(mp3|wav|ogg|m4a)$/i.test(name)) {
      return 'audio';
    }

    return 'document';
  }

  function mediaMatchesIdentifier(file, identifier, index) {
    const wanted = String(identifier);

    const candidates = [
      file.id,
      file.local_id,
      file.localId,
      file.original_id,
      file.originalId,
      file.storage_path,
      file.path,
      file.metadata?.local_id,
      file.metadata?.localId,
      file.metadata?.original_id,
      mediaIdentifier(file, index)
    ];

    return candidates.some(value =>
      value !== null &&
      value !== undefined &&
      String(value) === wanted
    );
  }

  function findMediaByIdentifier(identifier) {
    const media = asArray(state.media);

    return media.find((file, index) =>
      mediaMatchesIdentifier(file, identifier, index)
    ) || null;
  }

  function renderMediaOptions(selectedIds = []) {
    const media = asArray(state.media);
    const selected = normalizeMediaIds(selectedIds);

    if (!media.length) {
      return `
        <div class="um-pub-media-empty">
          Aucun fichier disponible dans la médiathèque.
          <br>
          Ajoute d'abord des photos ou documents dans le module Médiathèque.
        </div>
      `;
    }

    return media.map((file, index) => {
      const id = mediaIdentifier(file, index);

      const checked = selected.some(selectedId =>
        mediaMatchesIdentifier(file, selectedId, index)
      );

      const kind = mediaType(file);

      const icon = kind === 'image' ? '🖼️' :
        kind === 'video' ? '🎬' :
        kind === 'audio' ? '🎵' : '📄';

      const path = mediaPath(file);

      const availability = path
        ? 'Synchronisé'
        : 'En attente de synchronisation';

      return `
        <label class="um-pub-media-item">
          <input
            type="checkbox"
            name="media_ids"
            value="${escapeHTML(id)}"
            ${checked ? 'checked' : ''}>

          <span class="um-pub-media-icon">${icon}</span>

          <span class="um-pub-media-info">
            <strong>${escapeHTML(mediaName(file))}</strong>
            <small>${escapeHTML(availability)}</small>
          </span>

          <span class="um-pub-media-check" aria-hidden="true">✓</span>
        </label>
      `;
    }).join('');
  }

  /* ============================================================
     CHARGEMENT SUPABASE
     ============================================================ */

  async function loadCloudPublications() {
    const client = getSupabase();
    const organizationId = getOrganizationId();

    if (!client || !isOnline() || !organizationId) {
      return [];
    }

    const { data, error } = await client
      .from(TABLE)
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Les publications supprimées localement ne doivent pas réapparaître
    // avant que leur suppression cloud ait été confirmée.
    const deletedIds = new Set(readDeletedIds());

    const records = asArray(data)
      .filter(record => !deletedIds.has(String(record.id)))
      .map(record => ({
        ...record,
        metadata: safeObject(record.metadata),
        tags: asArray(record.tags)
      }));

    if (records.length) {
      const ids = records
        .map(item => item.id)
        .filter(Boolean);

      if (ids.length) {
        const { data: mediaRows, error: mediaError } = await client
          .from(MEDIA_TABLE)
          .select('*')
          .in('publication_id', ids);

        if (mediaError) {
          console.warn(
            'Publications : médias associés',
            mediaError
          );
        } else {
          const mediaMap = new Map();

          asArray(mediaRows).forEach(item => {
            if (!item || !item.publication_id) return;

            const list = mediaMap.get(item.publication_id) || [];

            list.push(item);
            mediaMap.set(item.publication_id, list);
          });

          records.forEach(item => {
            item.media = mediaMap.get(item.id) || [];
          });
        }
      }
    }

    return records;
  }

  async function loadPublicPublications() {
    const client = getSupabase();

    if (!client || !isOnline()) {
      state.publicPublications = [];
      return [];
    }

    try {
      const { data, error } = await client
        .from(PUBLIC_VIEW)
        .select('*')
        .order('published_at', { ascending: false });

      if (error) throw error;

      state.publicPublications = asArray(data);
    } catch (error) {
      console.warn(
        'Consultation publique indisponible',
        error
      );

      state.publicPublications = [];
    }

    return state.publicPublications;
  }

  function mergeRecords(localRecords, cloudRecords) {
    const local = asArray(localRecords);
    const cloud = asArray(cloudRecords);
    const deletedIds = new Set(readDeletedIds());
    const map = new Map();

    cloud.forEach(record => {
      if (
        record &&
        record.id &&
        !deletedIds.has(String(record.id))
      ) {
        map.set(record.id, record);
      }
    });

    local.forEach(record => {
      if (!record || !record.id) return;
      if (deletedIds.has(String(record.id))) return;

      const cloudRecord = map.get(record.id);

      if (!cloudRecord || record._sync_pending) {
        map.set(record.id, {
          ...cloudRecord,
          ...record,
          metadata: {
            ...safeObject(cloudRecord?.metadata),
            ...safeObject(record.metadata)
          },
          tags: Array.isArray(record.tags)
            ? record.tags
            : asArray(cloudRecord?.tags),
          media: asArray(record.media).length
            ? asArray(record.media)
            : asArray(cloudRecord?.media)
        });
      } else {
        map.set(record.id, {
          ...cloudRecord,
          metadata: {
            ...safeObject(record.metadata),
            ...safeObject(cloudRecord.metadata)
          },
          media: asArray(cloudRecord.media).length
            ? asArray(cloudRecord.media)
            : asArray(record.media)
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

      state.publications = localRecords.filter(record =>
        !readDeletedIds().includes(String(record.id))
      );

      await loadProjects();
      await loadMedia();

      if (!isOnline()) {
        state.publicPublications = asArray(
          state.publicPublications
        );

        return;
      }

      const cloudRecords = await loadCloudPublications();

      state.publications = mergeRecords(
        localRecords,
        cloudRecords
      );

      await loadPublicPublications();

      // Ne pas écraser les données locales si l'écriture échoue.
      writeLocal(state.publications);
    } catch (error) {
      state.error = error.message ||
        'Impossible de charger les publications.';

      state.publications = readLocal().filter(record =>
        !readDeletedIds().includes(String(record.id))
      );

      console.error(
        'Publications : chargement',
        error
      );
    } finally {
      state.publications = asArray(state.publications);
      state.projects = asArray(state.projects);
      state.media = asArray(state.media);
      state.publicPublications = asArray(state.publicPublications);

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

    if (!TYPES.some(item =>
      item.value === data.publication_type
    )) {
      errors.push('Le type de publication est invalide.');
    }

    if (!VISIBILITIES.some(item =>
      item.value === data.visibility
    )) {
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
      ...safeObject(existing?.metadata),
      location: String(formData.location || '').trim(),
      media_ids: normalizeMediaIds(formData.media_ids),

      // Ce marqueur permet de reprendre les associations même
      // lorsque l'utilisateur a décoché tous les médias.
      media_associations_pending: true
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
      scheduled_at: formData.scheduled_at ||
        existing?.scheduled_at ||
        null,
      archived_at: existing?.archived_at || null,
      rejection_reason: existing?.rejection_reason || null,
      featured_image_path: formData.featured_image_path ||
        existing?.featured_image_path ||
        null,
      tags,
      metadata,
      created_at: existing?.created_at || now,
      updated_at: now,
      _sync_pending: true,
      media: asArray(existing?.media)
    };
  }

  /* ============================================================
     SAUVEGARDE LOCALE ET CLOUD
     ============================================================ */

  function saveLocalRecord(record) {
    if (!record || !record.id) {
      throw new Error(
        'Publication invalide : identifiant manquant.'
      );
    }

    const records = readLocal();
    const index = records.findIndex(item =>
      item.id === record.id
    );

    if (index >= 0) {
      records[index] = record;
    } else {
      records.unshift(record);
    }

    if (!writeLocal(records)) {
      throw new Error(
        'La publication n’a pas pu être enregistrée sur cet appareil.'
      );
    }

    state.publications = mergeRecords(records, []);

    return record;
  }

  function removeLocalRecord(id) {
    const records = readLocal().filter(item =>
      item.id !== id
    );

    if (!writeLocal(records)) {
      throw new Error(
        'Impossible de supprimer la publication du stockage local.'
      );
    }

    state.publications = records;
    return true;
  }

  function cleanForCloud(record) {
    const copy = { ...record };

    delete copy._sync_pending;
    delete copy.media;

    copy.metadata = safeObject(copy.metadata);

    return copy;
  }

  async function saveCloudRecord(record) {
    const client = getSupabase();

    if (!client || !isOnline()) {
      throw new Error(
        'Connexion Internet ou Supabase indisponible.'
      );
    }

    const payload = cleanForCloud(record);

    const { data, error } = await client
      .from(TABLE)
      .upsert(payload, { onConflict: 'id' })
      .select()
      .single();

    if (error) throw error;

    if (!data) {
      throw new Error(
        'Supabase n’a retourné aucune publication sauvegardée.'
      );
    }

    return data;
  }

  /* ============================================================
     SYNCHRONISATION DE L'ÉTAT DES ASSOCIATIONS
     ============================================================ */

  async function finalizeMediaAssociations(record) {
    if (!record || !record.id) return false;

    const metadata = safeObject(record.metadata);

    const mediaIds = normalizeMediaIds(metadata.media_ids);

    const associated = await savePublicationMedia(
      record.id,
      mediaIds
    );

    if (!associated) {
      return false;
    }

    const updated = {
      ...record,
      metadata: {
        ...metadata,
        media_ids: mediaIds,
        media_associations_pending: false
      },
      _sync_pending: false,
      updated_at: new Date().toISOString()
    };

    // Enregistrer d'abord le résultat localement.
    saveLocalRecord(updated);

    // Puis mettre à jour le marqueur dans Supabase.
    // Si cette seconde opération échoue, le marqueur local
    // reste à true pour permettre une nouvelle tentative.
    try {
      const cloud = await saveCloudRecord(updated);

      const finalRecord = {
        ...cloud,
        metadata: {
          ...safeObject(cloud.metadata),
          ...safeObject(updated.metadata)
        },
        _sync_pending: false,
        media: asArray(updated.media)
      };

      saveLocalRecord(finalRecord);

      return true;
    } catch (error) {
      console.warn(
        'Publications : état des associations non confirmé dans Supabase.',
        error
      );

      // Conserver le marqueur d'attente local.
      const pendingRecord = {
        ...updated,
        metadata: {
          ...safeObject(updated.metadata),
          media_associations_pending: true
        },
        _sync_pending: false
      };

      saveLocalRecord(pendingRecord);

      return false;
    }
  }

  async function savePublication(formData) {
    if (!canCreate()) {
      notify(
        'Tu ne disposes pas des droits nécessaires.',
        'error'
      );

      return null;
    }

    if (!getOrganizationId()) {
      notify(
        'Sélectionne une organisation avant de continuer.',
        'error'
      );

      return null;
    }

    const publications = asArray(state.publications);

    const existing = publications.find(item =>
      item.id === state.editingId
    ) || null;

    if (
      existing &&
      !isAdmin() &&
      existing.created_by !== getUserId()
    ) {
      notify(
        'Tu ne peux pas modifier cette publication.',
        'error'
      );

      return null;
    }

    const record = makePublicationPayload(
      formData,
      existing
    );

    const errors = validatePublication(record);

    if (errors.length) {
      notify(errors.join(' '), 'error');
      return null;
    }

    state.saving = true;
    state.error = null;

    refresh();

    let savedRecord = null;
    let cloudSaved = false;
    let mediaSaved = false;

    try {
      // 1. Sauvegarde locale prioritaire.
      savedRecord = {
        ...record,
        _sync_pending: true
      };

      saveLocalRecord(savedRecord);

      // 2. Tentative de sauvegarde cloud.
      if (isOnline() && getSupabase()) {
        try {
          const cloudRecord = await saveCloudRecord(savedRecord);

          savedRecord = {
            ...cloudRecord,
            metadata: {
              ...safeObject(cloudRecord.metadata),
              ...safeObject(record.metadata)
            },
            _sync_pending: false,
            media: asArray(record.media)
          };

          saveLocalRecord(savedRecord);
          cloudSaved = true;
        } catch (cloudError) {
          console.warn(
            'Sauvegarde locale conservée :',
            cloudError
          );
        }
      }

      // 3. Synchronisation des médias.
      // Appel également lorsque la liste est vide afin de supprimer
      // les anciennes associations si l'utilisateur les a décochées.
      if (cloudSaved && isOnline() && getSupabase()) {
        await loadMedia();

        mediaSaved = await finalizeMediaAssociations(
          savedRecord
        );

        savedRecord = readLocal().find(item =>
          item.id === savedRecord.id
        ) || savedRecord;
      }

      // 4. Fermeture du formulaire après sauvegarde locale réussie.
      state.editorOpen = false;
      state.editingId = null;

      await loadPublications();

      if (!cloudSaved) {
        notify(
          'Publication enregistrée localement. Synchronisation en attente.',
          'warning'
        );
      } else if (!mediaSaved) {
        notify(
          'Publication synchronisée. Les associations médias restent en attente de synchronisation.',
          'warning'
        );
      } else {
        notify(
          'Publication enregistrée et synchronisée.',
          'success'
        );
      }

      return savedRecord;
    } catch (error) {
      console.error(
        'Publications : sauvegarde',
        error
      );

      notify(
        error.message || 'Enregistrement impossible.',
        'error'
      );

      return null;
    } finally {
      state.saving = false;
      refresh();
    }
  }

  /* ============================================================
     SYNCHRONISATION DES SUPPRESSIONS
     ============================================================ */

  async function syncPendingDeletions() {
    if (!isOnline()) return {
      success: 0,
      failed: 0
    };

    const client = getSupabase();

    if (!client) return {
      success: 0,
      failed: readDeletedIds().length
    };

    const ids = readDeletedIds();

    let success = 0;
    let failed = 0;

    for (const id of ids) {
      try {
        const { error } = await client
          .from(TABLE)
          .delete()
          .eq('id', id)
          .eq('organization_id', getOrganizationId());

        if (error) throw error;

        // Supabase a confirmé la suppression.
        if (!removeDeletedId(id)) {
          failed++;
          continue;
        }

        success++;
      } catch (error) {
        failed++;

        console.warn(
          'Suppression cloud en attente :',
          id,
          error
        );
      }
    }

    return {
      success,
      failed
    };
  }

  /* ============================================================
     SYNCHRONISATION DES PUBLICATIONS EN ATTENTE
     ============================================================ */

  async function syncPending() {
    if (state.syncing || !isOnline()) return;

    const client = getSupabase();

    if (!client) {
      notify(
        'Connexion Supabase indisponible.',
        'error'
      );

      return;
    }

    state.syncing = true;
    refresh();

    let success = 0;
    let failed = 0;
    let mediaSuccess = 0;
    let mediaFailed = 0;
    let deletionSuccess = 0;
    let deletionFailed = 0;

    try {
      await loadMedia();

      // 1. Traiter les suppressions en attente en premier.
      const deletionResult = await syncPendingDeletions();

      deletionSuccess = deletionResult.success;
      deletionFailed = deletionResult.failed;

      // 2. Synchroniser les publications en attente.
      const pending = readLocal().filter(record =>
        record &&
        record.id &&
        record._sync_pending
      );

      for (const record of pending) {
        try {
          const cloudRecord = await saveCloudRecord(record);

          const syncedRecord = {
            ...cloudRecord,
            metadata: {
              ...safeObject(cloudRecord.metadata),
              ...safeObject(record.metadata)
            },
            _sync_pending: false,
            media: asArray(record.media)
          };

          // Sauvegarder le statut cloud localement.
          saveLocalRecord(syncedRecord);

          success++;

          // 3. Traiter les associations si elles sont en attente.
          const metadata = safeObject(syncedRecord.metadata);

          const needsMediaSync =
            metadata.media_associations_pending === true ||
            normalizeMediaIds(metadata.media_ids).length > 0;

          if (needsMediaSync) {
            const mediaDone = await finalizeMediaAssociations(
              syncedRecord
            );

            if (mediaDone) {
              mediaSuccess++;
            } else {
              mediaFailed++;
            }
          }
        } catch (error) {
          failed++;

          console.error(
            'Synchronisation publication :',
            record.id,
            error
          );
        }
      }

      // 4. Reprendre aussi les associations en attente
      // des publications déjà synchronisées.
      const retryResult = await retryPendingMediaAssociations();

      mediaSuccess += retryResult.success;
      mediaFailed += retryResult.failed;
    } catch (error) {
      failed++;

      console.error(
        'Publications : synchronisation générale',
        error
      );
    } finally {
      state.syncing = false;

      await loadPublications();

      const messages = [
        `${success} publication(s) synchronisée(s)`,
        `${failed} échec(s)`,
        `${deletionSuccess} suppression(s) confirmée(s)`,
        `${deletionFailed} suppression(s) en attente`,
        `${mediaSuccess} association(s) média traitée(s)`,
        `${mediaFailed} association(s) média en attente`
      ];

      notify(
        messages.join(' · '),
        failed || deletionFailed || mediaFailed
          ? 'warning'
          : 'success'
      );

      refresh();
    }
  }

  /* ============================================================
     GESTION DES MÉDIAS ASSOCIÉS
     ============================================================ */

  async function savePublicationMedia(publicationId, selectedIds) {
    const client = getSupabase();

    if (!client || !isOnline() || !publicationId) {
      return false;
    }

    const ids = normalizeMediaIds(selectedIds);
    const media = asArray(state.media);

    // Résoudre tous les médias sélectionnés.
    const selected = [];
    const unresolved = [];

    ids.forEach(identifier => {
      const file = findMediaByIdentifier(identifier);

      if (!file) {
        unresolved.push(identifier);
        return;
      }

      if (!selected.includes(file)) {
        selected.push(file);
      }
    });

    // Ne jamais supprimer les anciennes associations si certains
    // médias sélectionnés ne sont pas encore retrouvés.
    if (unresolved.length) {
      console.warn(
        'Publications : médias non retrouvés dans la médiathèque.',
        unresolved
      );

      return false;
    }

    const prepared = [];

    for (let index = 0; index < selected.length; index++) {
      const file = selected[index];
      const path = mediaPath(file);

      // Un média local non encore synchronisé reste en attente.
      if (!path) {
        console.info(
          'Publications : média en attente de synchronisation.',
          mediaName(file)
        );

        return false;
      }

      prepared.push({
        publication_id: publicationId,
        storage_bucket: file.storage_bucket || BUCKET,
        storage_path: path,
        file_name: mediaName(file),
        file_type: mediaType(file),
        mime_type: file.mime_type || file.type || null,
        file_size: Number(
          file.size ||
          file.metadata?.size ||
          0
        ),
        sort_order: index,
        is_cover: index === 0,
        created_by: getUserId()
      });
    }

    // Lecture des associations existantes.
    const { data: existingRows, error: readError } = await client
      .from(MEDIA_TABLE)
      .select('publication_id, storage_path')
      .eq('publication_id', publicationId);

    if (readError) {
      console.warn(
        'Lecture des médias associés impossible :',
        readError
      );

      return false;
    }

    const existing = asArray(existingRows);

    const desiredPaths = new Set(
      prepared.map(row => row.storage_path)
    );

    const existingPaths = new Set(
      existing
        .map(row => row.storage_path)
        .filter(Boolean)
    );

    // 1. Retirer les associations qui ne sont plus sélectionnées.
    // Si la liste est vide, toutes les associations de cette publication
    // seront retirées.
    const obsoletePaths = [...existingPaths].filter(path =>
      !desiredPaths.has(path)
    );

    for (const path of obsoletePaths) {
      const { error } = await client
        .from(MEDIA_TABLE)
        .delete()
        .eq('publication_id', publicationId)
        .eq('storage_path', path);

      if (error) {
        console.warn(
          'Suppression d’une ancienne association impossible :',
          path,
          error
        );

        return false;
      }
    }

    // 2. Insérer uniquement les associations manquantes.
    const rowsToInsert = prepared.filter(row =>
      !existingPaths.has(row.storage_path)
    );

    if (rowsToInsert.length) {
      const { error } = await client
        .from(MEDIA_TABLE)
        .insert(rowsToInsert);

      if (error) {
        console.warn(
          'Association média non enregistrée :',
          error
        );

        return false;
      }
    }

    return true;
  }

  async function retryPendingMediaAssociations() {
    const result = {
      success: 0,
      failed: 0
    };

    if (!isOnline() || !getSupabase()) {
      return result;
    }

    await loadMedia();

    const records = readLocal().filter(record =>
      record &&
      record.id &&
      !record._sync_pending
    );

    for (const record of records) {
      const metadata = safeObject(record.metadata);

      const mediaIds = normalizeMediaIds(metadata.media_ids);

      // Ne pas ignorer une liste vide si le marqueur indique
      // que les associations doivent être synchronisées.
      const needsSync =
        metadata.media_associations_pending === true ||
        mediaIds.length > 0;

      if (!needsSync) continue;

      try {
        const done = await finalizeMediaAssociations(record);

        if (done) {
          result.success++;
        } else {
          result.failed++;
        }
      } catch (error) {
        result.failed++;

        console.warn(
          'Nouvel essai d’association média impossible :',
          record.id,
          error
        );
      }
    }

    return result;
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
    const record = asArray(state.publications).find(item =>
      item.id === id
    );

    if (!record) {
      notify('Publication introuvable.', 'error');
      return;
    }

    const now = new Date().toISOString();
    const updated = { ...record };

    if (nextStatus === 'submitted') {
      if (
        record.status !== 'draft' &&
        record.status !== 'rejected'
      ) {
        notify(
          'Cette publication ne peut pas être soumise dans son état actuel.',
          'warning'
        );

        return;
      }

      updated.submitted_by = getUserId();
      updated.submitted_at = now;
      updated.rejection_reason = null;
    }

    if (nextStatus === 'approved') {
      if (!canManageValidation()) {
        notify(
          'Seul un administrateur peut valider une publication.',
          'error'
        );

        return;
      }

      if (record.status !== 'submitted') {
        notify(
          'Seule une publication soumise peut être validée.',
          'warning'
        );

        return;
      }

      updated.approved_by = getUserId();
      updated.approved_at = now;
      updated.rejection_reason = null;
    }

    if (nextStatus === 'published') {
      if (!canManageValidation()) {
        notify(
          'Seul un administrateur peut publier.',
          'error'
        );

        return;
      }

      if (record.status !== 'approved') {
        notify(
          'La publication doit d’abord être validée.',
          'warning'
        );

        return;
      }

      updated.published_by = getUserId();
      updated.published_at = now;
    }

    if (nextStatus === 'rejected') {
      if (!canManageValidation()) {
        notify(
          'Seul un administrateur peut rejeter une publication.',
          'error'
        );

        return;
      }

      if (!String(reason || '').trim()) {
        notify(
          'Le motif du rejet est obligatoire.',
          'warning'
        );

        return;
      }

      updated.rejection_reason = String(reason).trim();
      updated.approved_by = null;
      updated.approved_at = null;
    }

    if (nextStatus === 'archived') {
      if (!canManageValidation()) {
        notify(
          'Seul un administrateur peut archiver une publication.',
          'error'
        );

        return;
      }

      updated.archived_at = now;
    }

    updated.status = nextStatus;
    updated.updated_at = now;
    updated._sync_pending = true;

    try {
      // Enregistrement local prioritaire.
      saveLocalRecord(updated);

      if (isOnline() && getSupabase()) {
        try {
          const cloud = await saveCloudRecord(updated);

          saveLocalRecord({
            ...cloud,
            metadata: {
              ...safeObject(cloud.metadata),
              ...safeObject(updated.metadata)
            },
            _sync_pending: false,
            media: asArray(updated.media)
          });
        } catch (error) {
          console.warn(
            'Modification cloud différée :',
            error
          );

          notify(
            'Modification enregistrée localement. Synchronisation en attente.',
            'warning'
          );

          return;
        }
      }

      await loadPublications();

      notify(
        `Statut modifié : ${statusLabel(nextStatus)}.`,
        'success'
      );
    } catch (error) {
      console.error(
        'Modification du statut impossible :',
        error
      );

      notify(
        error.message || 'Modification impossible.',
        'error'
      );
    }
  }

  /* ============================================================
     SUPPRESSION DES PUBLICATIONS
     ============================================================ */

  async function deletePublication(id) {
    const record = asArray(state.publications).find(item =>
      item.id === id
    );

    if (!record) return;

    if (!canDelete(record)) {
      notify(
        'Tu ne peux pas supprimer cette publication.',
        'error'
      );

      return;
    }

    if (!window.confirm(
      'Confirmer la suppression de cette publication ?'
    )) {
      return;
    }

    // 1. Enregistrer d'abord la suppression en attente.
    // Cela empêche la publication de réapparaître au chargement cloud.
    if (!addDeletedId(id)) {
      notify(
        'Impossible de conserver la demande de suppression. La publication est conservée.',
        'error'
      );

      return;
    }

    // 2. Supprimer localement.
    try {
      removeLocalRecord(id);
    } catch (error) {
      // Annuler le marqueur si la suppression locale échoue.
      removeDeletedId(id);

      notify(
        error.message || 'Suppression locale impossible.',
        'error'
      );

      return;
    }

    // 3. En ligne, tenter immédiatement la suppression cloud.
    if (isOnline() && getSupabase()) {
      const deletionResult = await syncPendingDeletions();

      if (deletionResult.failed > 0) {
        await loadPublications();

        notify(
          'Publication supprimée de cet appareil. Suppression cloud en attente de synchronisation.',
          'warning'
        );

        return;
      }
    }

    await loadPublications();

    notify(
      isOnline()
        ? 'Publication supprimée.'
        : 'Publication supprimée localement. La suppression sera synchronisée au retour de la connexion.',
      isOnline() ? 'success' : 'warning'
    );
  }

  /* ============================================================
     FILTRES ET STATISTIQUES
     ============================================================ */

  function getFilteredPublications() {
    let records = [...asArray(state.publications)];

    if (state.activeTab !== 'all') {
      records = records.filter(item =>
        item.status === state.activeTab
      );
    }

    if (state.statusFilter !== 'all') {
      records = records.filter(item =>
        item.status === state.statusFilter
      );
    }

    if (state.typeFilter !== 'all') {
      records = records.filter(item =>
        item.publication_type === state.typeFilter
      );
    }

    const query = String(state.search || '')
      .trim()
      .toLowerCase();

    if (query) {
      records = records.filter(item => {
        const text = [
          item.title,
          item.summary,
          item.content,
          item.author_name,
          ...asArray(item.tags)
        ].join(' ').toLowerCase();

        return text.includes(query);
      });
    }

    return records;
  }

  function getStatistics() {
    const records = asArray(state.publications);

    return {
      total: records.length,
      draft: records.filter(item =>
        item.status === 'draft'
      ).length,
      submitted: records.filter(item =>
        item.status === 'submitted'
      ).length,
      approved: records.filter(item =>
        item.status === 'approved'
      ).length,
      published: records.filter(item =>
        item.status === 'published'
      ).length,
      rejected: records.filter(item =>
        item.status === 'rejected'
      ).length,
      archived: records.filter(item =>
        item.status === 'archived'
      ).length,
      pendingSync: records.filter(item =>
        item._sync_pending
      ).length,
      pendingMedia: records.filter(item =>
        safeObject(item.metadata).media_associations_pending === true
      ).length,
      pendingDeletion: readDeletedIds().length
    };
  }

  /* ============================================================
     INTERFACE : STYLES
     ============================================================ */

  function injectStyles() {
    if (document.getElementById('um-publications-styles')) {
      return;
    }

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

      .um-pub-btn:disabled {
        opacity:.55;
        cursor:not-allowed;
      }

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

      .um-pub-media-list {
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:9px;
        margin-top:10px;
      }

      .um-pub-media-item {
        display:flex !important;
        align-items:center;
        gap:10px;
        min-width:0;
        padding:11px;
        margin:0 !important;
        border:1px solid #e0e8e1;
        border-radius:9px;
        background:#fff;
        cursor:pointer;
        transition:border-color .15s,background .15s;
      }

      .um-pub-media-item:has(input:checked) {
        border-color:var(--pub-green);
        background:#f0f6ef;
      }

      .um-pub-media-item input {
        width:18px;
        height:18px;
        flex:0 0 18px;
        accent-color:var(--pub-green);
        cursor:pointer;
      }

      .um-pub-media-icon {
        font-size:20px;
        flex:0 0 auto;
      }

      .um-pub-media-info {
        display:flex;
        flex-direction:column;
        gap:4px;
        min-width:0;
        flex:1;
      }

      .um-pub-media-info strong {
        font-size:12px;
        color:#34443a;
        overflow-wrap:anywhere;
      }

      .um-pub-media-info small {
        font-size:10px;
        color:#7a887e;
        font-weight:400;
      }

      .um-pub-media-check {
        display:none;
        color:var(--pub-green);
        font-weight:800;
      }

      .um-pub-media-item:has(input:checked) .um-pub-media-check {
        display:block;
      }

      .um-pub-media-empty {
        padding:15px;
        background:#f7f9f7;
        border:1px dashed #cbd8cd;
        border-radius:9px;
        color:#758178;
        font-size:12px;
        line-height:1.6;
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
        .um-pub-media-list { grid-template-columns:1fr; }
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
    const canEdit = isAdmin() ||
      record.created_by === getUserId();

    const editButton = canEdit &&
      ['draft', 'rejected'].includes(record.status)
      ? `
        <button
          type="button"
          data-pub-action="edit"
          data-id="${escapeHTML(record.id)}">
          Modifier
        </button>
      `
      : '';

    let workflow = '';

    if (
      record.status === 'draft' ||
      record.status === 'rejected'
    ) {
      workflow += `
        <button
          type="button"
          data-pub-action="submit"
          data-id="${escapeHTML(record.id)}">
          Soumettre
        </button>
      `;
    }

    if (
      record.status === 'submitted' &&
      canManageValidation()
    ) {
      workflow += `
        <button
          type="button"
          data-pub-action="approve"
          data-id="${escapeHTML(record.id)}">
          Valider
        </button>

        <button
          type="button"
          data-pub-action="reject"
          data-id="${escapeHTML(record.id)}">
          Rejeter
        </button>
      `;
    }

    if (
      record.status === 'approved' &&
      canManageValidation()
    ) {
      workflow += `
        <button
          type="button"
          data-pub-action="publish"
          data-id="${escapeHTML(record.id)}">
          Publier
        </button>
      `;
    }

    if (
      record.status === 'published' &&
      canManageValidation()
    ) {
      workflow += `
        <button
          type="button"
          data-pub-action="archive"
          data-id="${escapeHTML(record.id)}">
          Archiver
        </button>
      `;
    }

    const deleteButton = canDelete(record)
      ? `
        <button
          type="button"
          data-pub-action="delete"
          data-id="${escapeHTML(record.id)}">
          Supprimer
        </button>
      `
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
          ${escapeHTML(
            record.summary ||
            String(record.content || '').substring(0, 190)
          )}
        </div>

        <div class="um-pub-meta">
          <span>✍ ${escapeHTML(record.author_name || 'Auteur non renseigné')}</span>
          <span>📅 ${formatDate(record.created_at)}</span>
          ${project ? `<span>📁 ${escapeHTML(project)}</span>` : ''}
          <span>🔒 ${escapeHTML(visibilityLabel(record.visibility))}</span>
          ${record._sync_pending
            ? '<span>⏳ Synchronisation en attente</span>'
            : ''}
          ${safeObject(record.metadata).media_associations_pending === true
            ? '<span>📎 Médias en attente</span>'
            : ''}
        </div>

        ${record.rejection_reason ? `
          <div class="um-pub-alert">
            Motif du rejet : ${escapeHTML(record.rejection_reason)}
          </div>
        ` : ''}

        <div class="um-pub-card-actions">
          <button
            type="button"
            data-pub-action="view"
            data-id="${escapeHTML(record.id)}">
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

    const selectedMedia = normalizeMediaIds(
      safeObject(item.metadata).media_ids
    );

    return `
      <section class="um-pub-editor" id="um-pub-editor">

        <h3>
          ${record
            ? 'Modifier la publication'
            : 'Créer une publication'}
        </h3>

        <form id="um-pub-form">

          <div class="um-pub-form-grid">

            <div class="um-pub-field full">
              <label for="pub-title">
                Titre de la publication *
              </label>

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
              <label for="pub-type">
                Type de publication *
              </label>

              <select
                class="um-pub-select"
                id="pub-type"
                name="publication_type">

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
              <label for="pub-project">
                Projet associé
              </label>

              <select
                class="um-pub-select"
                id="pub-project"
                name="project_id">

                <option value="">Aucun projet</option>

                ${asArray(state.projects).map(project => `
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

              <select
                class="um-pub-select"
                id="pub-language"
                name="language">

                <option
                  value="fr"
                  ${item.language === 'fr' || !item.language ? 'selected' : ''}>
                  Français
                </option>

                <option
                  value="en"
                  ${item.language === 'en' ? 'selected' : ''}>
                  Anglais
                </option>

                <option
                  value="sg"
                  ${item.language === 'sg' ? 'selected' : ''}>
                  Sango
                </option>

              </select>
            </div>

            <div class="um-pub-field">
              <label for="pub-visibility">Visibilité</label>

              <select
                class="um-pub-select"
                id="pub-visibility"
                name="visibility">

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
              <label for="pub-content">
                Contenu de la publication *
              </label>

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
                value="${escapeHTML(safeObject(item.metadata).location || '')}"
                placeholder="Ville, localité...">
            </div>

            <div class="um-pub-field">
              <label for="pub-tags">Mots-clés</label>

              <input
                class="um-pub-input"
                id="pub-tags"
                name="tags"
                value="${escapeHTML(asArray(item.tags).join(', '))}"
                placeholder="Projet, activité, résultats...">

              <small>
                Séparer les mots-clés par des virgules.
              </small>
            </div>

            <div class="um-pub-field full">
              <label>
                Associer des médias de la médiathèque
              </label>

              <div
                class="um-pub-media-list"
                id="pub-media-list">

                ${renderMediaOptions(selectedMedia)}

              </div>

              <small>
                Coche les photos, vidéos ou documents à associer
                à cette publication. Les fichiers en attente de
                synchronisation seront associés ultérieurement.
              </small>
            </div>

          </div>

          <div class="um-pub-form-actions">

            <button
              type="button"
              class="um-pub-btn um-pub-btn-secondary"
              data-pub-action="cancel">
              Annuler
            </button>

            <button
              type="submit"
              class="um-pub-btn um-pub-btn-primary"
              ${state.saving ? 'disabled' : ''}>
              ${state.saving
                ? 'Enregistrement...'
                : 'Enregistrer'}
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
    if (!record) return;

    closeDetail();

    const modal = document.createElement('div');

    modal.id = 'um-pub-detail';
    modal.className = 'um-pub-detail';

    modal.innerHTML = `
      <div class="um-pub-detail-window">

        <button
          class="um-pub-detail-close"
          type="button"
          data-pub-detail-close>
          ✕
        </button>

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
          <div class="um-pub-alert">
            ${escapeHTML(record.summary)}
          </div>
        ` : ''}

        <div class="um-pub-detail-content">
          ${escapeHTML(record.content || '')}
        </div>

        <div
          id="um-pub-detail-media"
          style="margin-top:20px">
        </div>

      </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener('click', event => {
      if (
        event.target === modal ||
        event.target.closest('[data-pub-detail-close]')
      ) {
        closeDetail();
      }
    });

    loadDetailMedia(record);
  }

  async function loadDetailMedia(record) {
    const container = document.getElementById(
      'um-pub-detail-media'
    );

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

      if (!asArray(data).length) return;

      const cards = [];

      for (const media of asArray(data)) {
        const url = await getMediaURL(media);

        if (!url) continue;

        let element = '';

        if (media.file_type === 'image') {
          element = `
            <img
              src="${escapeHTML(url)}"
              alt="${escapeHTML(media.alt_text || media.file_name || '')}"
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
              <a
                href="${escapeHTML(url)}"
                target="_blank"
                rel="noopener">
                ${escapeHTML(media.file_name || 'Ouvrir le fichier')}
              </a>
            </p>
          `;
        }

        cards.push(element);
      }

      if (container.isConnected) {
        container.innerHTML = cards.join('');
      }
    } catch (error) {
      console.warn(
        'Médias de la publication indisponibles',
        error
      );
    }
  }

  /* ============================================================
     ÉDITEUR
     ============================================================ */

  function closeEditor() {
    state.editorOpen = false;
    state.editingId = null;

    render();
  }

  async function openNewPublication() {
    if (!canCreate()) {
      notify(
        'Tu ne disposes pas des droits nécessaires.',
        'error'
      );

      return;
    }

    state.editingId = null;
    state.editorOpen = true;
    state.error = null;

    await loadProjects();
    await loadMedia();

    render();

    document.getElementById('um-pub-editor')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }

  function editPublication(id) {
    const record = asArray(state.publications).find(item =>
      item.id === id
    );

    if (!record) {
      notify('Publication introuvable.', 'error');
      return;
    }

    if (!isAdmin() && record.created_by !== getUserId()) {
      notify(
        'Tu ne peux pas modifier cette publication.',
        'error'
      );

      return;
    }

    if (
      !['draft', 'rejected'].includes(record.status) &&
      !isAdmin()
    ) {
      notify(
        'Cette publication n’est plus modifiable.',
        'warning'
      );

      return;
    }

    state.editingId = id;
    state.editorOpen = true;

    render();

    document.getElementById('um-pub-editor')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }

  function collectFormData(form) {
    const formData = new FormData(form);

    const selectedMedia = Array.from(
      form.querySelectorAll(
        'input[name="media_ids"]:checked'
      )
    ).map(input => input.value);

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
      media_ids: normalizeMediaIds(selectedMedia)
    };
  }

  /* ============================================================
     CONSULTATION PUBLIQUE
     ============================================================ */

  function renderPublicPage() {
    const records = asArray(state.publicPublications);

    if (!records.length) {
      return `
        <div class="um-pub-empty">
          <div style="font-size:35px;margin-bottom:10px">
            🌍
          </div>

          <strong>
            Aucune publication publique disponible.
          </strong>

          <p>
            Les publications validées et publiées apparaîtront ici.
          </p>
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

        <p class="um-pub-summary">
          ${escapeHTML(record.summary || '')}
        </p>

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
    const record = asArray(state.publicPublications).find(item =>
      item.id === id
    );

    if (record) {
      openDetail(record);
      return;
    }

    const client = getSupabase();

    if (!client || !isOnline()) return;

    try {
      const { data, error } = await client
        .from(PUBLIC_VIEW)
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;

      if (data) openDetail(data);
    } catch (error) {
      notify(
        'Impossible de consulter cette publication.',
        'error'
      );
    }
  }

  /* ============================================================
     RENDU PRINCIPAL
     ============================================================ */

  function render() {
    if (!rootElement || !rootElement.isConnected) return;

    state.publications = asArray(state.publications);
    state.publicPublications = asArray(state.publicPublications);
    state.projects = asArray(state.projects);
    state.media = asArray(state.media);

    const editorRecord = state.editingId
      ? state.publications.find(item =>
          item.id === state.editingId
        )
      : null;

    const isPublicTab = state.activeTab === 'public';
    const records = getFilteredPublications();

    const content = isPublicTab
      ? renderPublicPage()
      : `
        ${state.editorOpen
          ? renderEditor(editorRecord)
          : ''}

        ${renderTabs()}

        <div class="um-pub-toolbar">

          <input
            class="um-pub-input um-pub-search"
            id="um-pub-search"
            placeholder="Rechercher une publication..."
            value="${escapeHTML(state.search)}">

          <select
            class="um-pub-select um-pub-filter"
            id="um-pub-type-filter">

            <option value="all">Tous les types</option>

            ${TYPES.map(type => `
              <option
                value="${type.value}"
                ${state.typeFilter === type.value ? 'selected' : ''}>
                ${type.label}
              </option>
            `).join('')}

          </select>

          <select
            class="um-pub-select um-pub-filter"
            id="um-pub-status-filter">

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
          ? `
            <div class="um-pub-grid">
              ${records.map(renderCard).join('')}
            </div>
          `
          : `
            <div class="um-pub-empty">
              <div style="font-size:35px;margin-bottom:10px">
                📰
              </div>

              <strong>
                Aucune publication trouvée.
              </strong>

              <p>
                Crée une publication ou modifie tes critères de recherche.
              </p>
            </div>
          `
        }
      `;

    rootElement.innerHTML = `
      <div class="um-pub-page">

        <header class="um-pub-header">

          <div class="um-pub-title">
            <h2>📰 Publications</h2>

            <p>
              Gestion, validation et diffusion des informations de l'organisation.
            </p>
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
              ${state.syncing
                ? 'Synchronisation...'
                : '↻ Synchroniser'}
            </button>

          </div>

        </header>

        ${state.error ? `
          <div class="um-pub-alert">
            ${escapeHTML(state.error)}
          </div>
        ` : ''}

        ${state.notice ? `
          <div class="um-pub-alert">
            ${escapeHTML(state.notice.message)}
          </div>
        ` : ''}

        ${!isPublicTab ? renderStats() : ''}

        ${state.loading
          ? `
            <div class="um-pub-empty">
              Chargement des publications...
            </div>
          `
          : content
        }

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

        if (state.saving) return;

        const data = collectFormData(form);

        await savePublication(data);
      });
    }

    rootElement.querySelectorAll('[data-pub-tab]').forEach(button => {
      button.addEventListener('click', () => {
        state.activeTab = button.dataset.pubTab;
        state.search = '';

        render();
      });
    });

    rootElement.querySelector('#um-pub-search')?.addEventListener(
      'input',
      event => {
        state.search = event.target.value;

        const position = event.target.selectionStart;

        render();

        const input = rootElement.querySelector('#um-pub-search');

        if (input) {
          input.focus();
          input.setSelectionRange(position, position);
        }
      }
    );

    rootElement.querySelector('#um-pub-type-filter')?.addEventListener(
      'change',
      event => {
        state.typeFilter = event.target.value;
        render();
      }
    );

    rootElement.querySelector('#um-pub-status-filter')?.addEventListener(
      'change',
      event => {
        state.statusFilter = event.target.value;
        render();
      }
    );

    rootElement.querySelectorAll('[data-pub-action]').forEach(button => {
      button.addEventListener('click', async () => {
        const action = button.dataset.pubAction;
        const id = button.dataset.id;

        switch (action) {
          case 'new':
            await openNewPublication();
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
            const record = asArray(state.publications).find(item =>
              item.id === id
            );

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
            state.editorOpen = false;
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
      console.error(
        'Publications : conteneur absent.'
      );

      return;
    }

    rootElement = container;

    injectStyles();

    state.online = isOnline();
    state.editingId = null;
    state.editorOpen = false;
    state.notice = null;

    await loadPublications();

    if (!state.initialized) {
      state.initialized = true;
    }

    render();
  }

  window.addEventListener('online', async () => {
    state.online = true;

    await loadMedia();
    await syncPending();
    await retryPendingMediaAssociations();
    await loadPublications();
  });

  window.addEventListener('offline', () => {
    state.online = false;

    notify(
      'Connexion Internet interrompue. Les données locales restent accessibles.',
      'warning'
    );
  });

  window.addEventListener('um:mediaSyncCompleted', async () => {
    await loadMedia();

    if (isOnline()) {
      await retryPendingMediaAssociations();
    }

    refresh();
  });

  /* ============================================================
     API PUBLIQUE DU MODULE
     ============================================================ */

  UM.pages = UM.pages || {};
  UM.pages.publications = renderPublications;

  UM.publications = {
    version: VERSION,

    getAll: () => [...asArray(state.publications)],

    getPublications: () => [...asArray(state.publications)],

    getPublic: () => [...asArray(state.publicPublications)],

    getStatistics,

    getTypes: () => [...TYPES],

    getStatuses: () => [...STATUSES],

    getVisibilities: () => [...VISIBILITIES],

    refresh: loadPublications,

    sync: syncPending,

    create: async data => {
      state.editingId = null;
      state.editorOpen = false;

      return savePublication(data);
    },

    update: async (id, data) => {
      state.editingId = id;
      state.editorOpen = false;

      return savePublication(data);
    },

    changeStatus,

    delete: deletePublication,

    isLocalVersion: false,

    isOnline,

    getPendingCount: () => {
      return readLocal().filter(item =>
        item._sync_pending
      ).length;
    },

    getPendingMediaCount: () => {
      return readLocal().filter(item =>
        safeObject(item.metadata).media_associations_pending === true
      ).length;
    },

    getPendingDeletionCount: () => {
      return readDeletedIds().length;
    }
  };

  console.info(
    `U-MEAL PRO Publications ${VERSION} chargé.`
  );

})();
