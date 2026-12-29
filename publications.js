

/* ============================================================
   U-MEAL PRO
   MODULE PUBLICATIONS
   VERSION 2.0.5

   GESTION LOCALE + SUPABASE + VALIDATION + PUBLICATION PUBLIQUE

   Corrections V2.0.5 :
   - Vérification stricte de l'organisation avant les opérations
   - Protection contre les changements d'organisation asynchrones
   - Contrôle des droits de modification et de soumission
   - Transitions de statut strictement autorisées
   - Vérification de l'organisation des publications manipulées
   - Synchronisation des médias plus sûre
   - Insertion des nouvelles associations avant suppression des anciennes
   - Protection contre les réponses tardives dans les fenêtres de détail
   - Conservation du mode hors connexion et de la migration V1
   ============================================================ */

(function () {
  'use strict';

  if (!window.UM) {
    console.error('U-MEAL PRO : le noyau UM est introuvable.');
    return;
  }

  const VERSION = '2.0.5';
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
    online: navigator.onLine !== false,
    error: null,
    notice: null,
    editingId: null,
    editorOpen: false,
    initialized: false
  };

  let rootElement = null;
  let detailKeydownHandler = null;
  let detailRequestSequence = 0;
  let loadSequence = 0;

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
    return !!getUserId() && getRole() !== 'observer';
  }

  function canDelete(record) {
    return !!record && (
      isAdmin() ||
      (!!getUserId() && record.created_by === getUserId())
    );
  }

  function canEdit(record) {
    if (!record || !getUserId()) return false;
    return isAdmin() || record.created_by === getUserId();
  }

  function canSubmit(record) {
    if (!record || !getUserId()) return false;
    return isAdmin() || record.created_by === getUserId();
  }

  function isOnline() {
    return navigator.onLine !== false;
  }

  function isValidOrganizationId(organizationId) {
    return !!organizationId &&
      String(organizationId).trim() !== '';
  }

  function assertOrganization(organizationId) {
    if (!isValidOrganizationId(organizationId)) {
      throw new Error('Organisation non définie.');
    }

    if (getOrganizationId() !== organizationId) {
      throw new Error('L’organisation active a changé. Recharge le module avant de continuer.');
    }

    return true;
  }

  function belongsToOrganization(record, organizationId = getOrganizationId()) {
    return !!record &&
      !!organizationId &&
      record.organization_id === organizationId;
  }

  function orgSuffix(organizationId = getOrganizationId()) {
    return organizationId || 'sans-organisation';
  }

  function localKey(organizationId = getOrganizationId()) {
    return 'umeal_publications_v2_' + orgSuffix(organizationId);
  }

  function legacyKey(organizationId = getOrganizationId()) {
    return 'umeal_publications_v1_' + orgSuffix(organizationId);
  }

  function deletedKey(organizationId = getOrganizationId()) {
    return 'umeal_publications_deleted_v2_' + orgSuffix(organizationId);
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

  function typeLabel(value) {
    return TYPES.find(item => item.value === value)?.label || value || 'Publication';
  }

  function statusLabel(value) {
    return STATUSES.find(item => item.value === value)?.label || value || '';
  }

  function visibilityLabel(value) {
    return VISIBILITIES.find(item => item.value === value)?.label || value || '';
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
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (_) {
      return fallback;
    }
  }

  function getProjectName(projectId) {
    const project = asArray(state.projects).find(item => item && item.id === projectId);
    return project?.name || project?.title || '';
  }

  function statusClass(status) {
    return 'um-pub-status-' + String(status || 'draft');
  }

  function normalizeMediaIds(ids) {
    return [...new Set(asArray(ids)
      .filter(id => id !== null && id !== undefined && String(id).trim() !== '')
      .map(id => String(id)))];
  }

  /* ============================================================
     GESTION DES SUPPRESSIONS EN ATTENTE
     ============================================================ */

  function readDeletedIds(organizationId = getOrganizationId()) {
    try {
      const parsed = safeJSON(localStorage.getItem(deletedKey(organizationId)), []);
      return normalizeMediaIds(parsed);
    } catch (error) {
      console.warn('Publications : lecture des suppressions en attente impossible.', error);
      return [];
    }
  }

  function writeDeletedIds(ids, organizationId = getOrganizationId()) {
    try {
      localStorage.setItem(deletedKey(organizationId), JSON.stringify(normalizeMediaIds(ids)));
      return true;
    } catch (error) {
      console.error('Publications : sauvegarde des suppressions en attente impossible.', error);
      state.error = 'Impossible de conserver une suppression en attente.';
      return false;
    }
  }

  function addDeletedId(id, organizationId = getOrganizationId()) {
    if (!id || !isValidOrganizationId(organizationId)) return false;

    const ids = readDeletedIds(organizationId);
    if (!ids.includes(String(id))) ids.push(String(id));

    return writeDeletedIds(ids, organizationId);
  }

  function removeDeletedId(id, organizationId = getOrganizationId()) {
    if (!id || !isValidOrganizationId(organizationId)) return false;

    const ids = readDeletedIds(organizationId).filter(item => item !== String(id));
    return writeDeletedIds(ids, organizationId);
  }

  /* ============================================================
     STOCKAGE LOCAL ET MIGRATION V1
     ============================================================ */

  function readLocal(organizationId = getOrganizationId()) {
    try {
      if (!isValidOrganizationId(organizationId)) return [];

      const raw = localStorage.getItem(localKey(organizationId));
      const parsed = safeJSON(raw, []);

      return asArray(parsed).filter(item =>
        item &&
        typeof item === 'object' &&
        item.id &&
        item.organization_id === organizationId
      );
    } catch (error) {
      console.warn('Publications : lecture locale impossible.', error);
      return [];
    }
  }

  function writeLocal(records, organizationId = getOrganizationId()) {
    if (!isValidOrganizationId(organizationId)) {
      state.error = 'Organisation non définie : sauvegarde locale refusée.';
      return false;
    }

    const safeRecords = asArray(records).filter(item =>
      item &&
      typeof item === 'object' &&
      item.id &&
      item.organization_id === organizationId
    );

    try {
      localStorage.setItem(localKey(organizationId), JSON.stringify(safeRecords));
      return true;
    } catch (error) {
      console.error('Publications : écriture locale impossible.', error);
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
    const orgId = getOrganizationId();
    if (!isValidOrganizationId(orgId)) return [];

    let legacy = [];

    try {
      legacy = asArray(safeJSON(localStorage.getItem(legacyKey(orgId)), []));
    } catch (error) {
      console.warn('Publications : migration V1 indisponible.', error);
      return [];
    }

    if (!legacy.length) return [];

    const current = readLocal(orgId);
    const existingLegacyIds = new Set(
      current
        .map(item => safeObject(item.metadata).legacy_id)
        .filter(Boolean)
        .map(String)
    );

    const migrated = [];

    legacy.forEach(old => {
      if (!old || typeof old !== 'object') return;

      const legacyId = String(old.id || old.publication_code || '');
      if (legacyId && existingLegacyIds.has(legacyId)) return;

      migrated.push({
        id: uuid(),
        organization_id: orgId,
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
      });
    });

    if (migrated.length) {
      const saved = writeLocal([...current, ...migrated], orgId);

      if (saved) {
        notify(`${migrated.length} ancienne(s) publication(s) récupérée(s).`, 'success');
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

      if (getOrganizationId() !== organizationId) return [];

      state.projects = asArray(data).filter(item =>
        item && item.organization_id === organizationId
      );
    } catch (error) {
      console.warn('Publications : chargement des projets', error);
      if (getOrganizationId() === organizationId) {
        state.projects = asArray(state.projects);
      }
    }

    return state.projects;
  }

  async function loadMedia() {
    const organizationId = getOrganizationId();

    try {
      if (UM.mediaLibrary && typeof UM.mediaLibrary.getFiles === 'function') {
        const result = await Promise.resolve(UM.mediaLibrary.getFiles());

        if (getOrganizationId() !== organizationId) return [];

        state.media = asArray(result);
        return state.media;
      }

      state.media = [];
    } catch (error) {
      console.warn('Publications : médiathèque indisponible', error);
      state.media = [];
    }

    return state.media;
  }

  function mediaName(file) {
    return file.original_name || file.file_name || file.name || 'Fichier';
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
    return asArray(state.media).find((file, index) =>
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
      const icon = kind === 'image'
        ? '🖼️'
        : kind === 'video'
          ? '🎬'
          : kind === 'audio'
            ? '🎵'
            : '📄';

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

  async function loadCloudPublications(organizationId = getOrganizationId()) {
    const client = getSupabase();

    if (!client || !isOnline() || !organizationId) return [];

    assertOrganization(organizationId);

    const { data, error } = await client
      .from(TABLE)
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    assertOrganization(organizationId);

    const deletedIds = new Set(readDeletedIds(organizationId));

    const records = asArray(data)
      .filter(record =>
        record &&
        record.organization_id === organizationId &&
        !deletedIds.has(String(record.id))
      )
      .map(record => ({
        ...record,
        metadata: safeObject(record.metadata),
        tags: asArray(record.tags)
      }));

    if (records.length) {
      const ids = records.map(item => item.id).filter(Boolean);

      if (ids.length) {
        const { data: mediaRows, error: mediaError } = await client
          .from(MEDIA_TABLE)
          .select('*')
          .in('publication_id', ids);

        if (mediaError) {
          console.warn('Publications : médias associés', mediaError);
        } else {
          assertOrganization(organizationId);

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
      console.warn('Consultation publique indisponible', error);
      state.publicPublications = [];
    }

    return state.publicPublications;
  }

  function mergeRecords(localRecords, cloudRecords, organizationId = getOrganizationId()) {
    const local = asArray(localRecords).filter(record =>
      belongsToOrganization(record, organizationId)
    );

    const cloud = asArray(cloudRecords).filter(record =>
      belongsToOrganization(record, organizationId)
    );

    const deletedIds = new Set(readDeletedIds(organizationId));
    const map = new Map();

    cloud.forEach(record => {
      if (record && record.id && !deletedIds.has(String(record.id))) {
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
            ...safeObject(cloudRecord.metadata),
            ...safeObject(record.metadata)
          },
          media: asArray(cloudRecord.media).length
            ? asArray(cloudRecord.media)
            : asArray(record.media)
        });
      }
    });

    return Array.from(map.values()).sort((a, b) =>
      new Date(b.updated_at || b.created_at || 0) -
      new Date(a.updated_at || a.created_at || 0)
    );
  }

  async function loadPublications() {
    if (state.loading) return;

    const sequence = ++loadSequence;
    const orgId = getOrganizationId();

    if (!isValidOrganizationId(orgId)) {
      state.publications = [];
      state.projects = [];
      state.media = [];
      state.error = 'Sélectionne une organisation pour consulter les publications.';
      state.initialized = true;
      refresh();
      return;
    }

    state.loading = true;
    state.error = null;
    refresh();

    try {
      migrateLegacyRecords();

      const deletedSet = new Set(readDeletedIds(orgId));
      const localRecords = readLocal(orgId).filter(record =>
        !deletedSet.has(String(record.id))
      );

      if (getOrganizationId() !== orgId || sequence !== loadSequence) return;

      state.publications = localRecords;

      await loadProjects();
      await loadMedia();

      if (getOrganizationId() !== orgId || sequence !== loadSequence) return;

      if (!isOnline()) {
        state.publicPublications = asArray(state.publicPublications);
        return;
      }

      const cloudRecords = await loadCloudPublications(orgId);

      if (getOrganizationId() !== orgId || sequence !== loadSequence) return;

      state.publications = mergeRecords(localRecords, cloudRecords, orgId);

      await loadPublicPublications();

      if (getOrganizationId() !== orgId || sequence !== loadSequence) return;

      writeLocal(state.publications, orgId);
    } catch (error) {
      if (getOrganizationId() !== orgId || sequence !== loadSequence) return;

      state.error = error.message || 'Impossible de charger les publications.';
      const deletedSet = new Set(readDeletedIds(orgId));

      state.publications = readLocal(orgId).filter(record =>
        !deletedSet.has(String(record.id))
      );

      console.error('Publications : chargement', error);
    } finally {
      if (sequence === loadSequence) {
        state.publications = asArray(state.publications);
        state.projects = asArray(state.projects);
        state.media = asArray(state.media);
        state.publicPublications = asArray(state.publicPublications);

        state.loading = false;
        state.initialized = true;
        refresh();
      }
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

    if (!isValidOrganizationId(data.organization_id)) {
      errors.push('L’organisation de la publication est invalide.');
    }

    if (!getUserId()) {
      errors.push('Session utilisateur invalide.');
    }

    return errors;
  }

  function makePublicationPayload(formData, existing) {
    const now = new Date().toISOString();
    const orgId = existing?.organization_id || getOrganizationId();

    const tags = String(formData.tags || '')
      .split(',')
      .map(item => item.trim())
      .filter(Boolean);

    const metadata = {
      ...safeObject(existing?.metadata),
      location: String(formData.location || '').trim(),
      media_ids: normalizeMediaIds(formData.media_ids),
      media_associations_pending: true
    };

    return {
      id: existing?.id || uuid(),
      organization_id: orgId,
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
      scheduled_at: formData.scheduled_at || existing?.scheduled_at || null,
      archived_at: existing?.archived_at || null,
      rejection_reason: existing?.rejection_reason || null,
      featured_image_path: existing?.featured_image_path || null,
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
      throw new Error('Publication invalide : identifiant manquant.');
    }

    const orgId = record.organization_id || getOrganizationId();

    assertOrganization(orgId);

    if (!belongsToOrganization(record, orgId)) {
      throw new Error('Publication associée à une autre organisation.');
    }

    const records = readLocal(orgId);
    const index = records.findIndex(item => item.id === record.id);

    if (index >= 0) {
      records[index] = record;
    } else {
      records.unshift(record);
    }

    if (!writeLocal(records, orgId)) {
      throw new Error('La publication n’a pas pu être enregistrée sur cet appareil.');
    }

    if (getOrganizationId() === orgId) {
      state.publications = mergeRecords(records, [], orgId);
    }

    return record;
  }

  function removeLocalRecord(id, organizationId = getOrganizationId()) {
    assertOrganization(organizationId);

    const records = readLocal(organizationId).filter(item =>
      item.id !== id
    );

    if (!writeLocal(records, organizationId)) {
      throw new Error('Impossible de supprimer la publication du stockage local.');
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

  async function saveCloudRecord(record, organizationId = getOrganizationId()) {
    const client = getSupabase();

    assertOrganization(organizationId);

    if (!belongsToOrganization(record, organizationId)) {
      throw new Error('Publication hors de l’organisation active.');
    }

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

    assertOrganization(organizationId);

    if (!data) {
      throw new Error('Supabase n’a retourné aucune publication sauvegardée.');
    }

    if (data.organization_id !== organizationId) {
      throw new Error('Supabase a retourné une publication d’une autre organisation.');
    }

    return data;
  }

  /* ============================================================
     SYNCHRONISATION DE L'ÉTAT DES ASSOCIATIONS
     ============================================================ */

  async function finalizeMediaAssociations(record, organizationId = getOrganizationId()) {
    if (!record || !record.id) return false;

    assertOrganization(organizationId);

    if (!belongsToOrganization(record, organizationId)) {
      throw new Error('Publication hors de l’organisation active.');
    }

    const metadata = safeObject(record.metadata);
    const mediaIds = normalizeMediaIds(metadata.media_ids);

    const syncResult = await savePublicationMedia(record.id, mediaIds, organizationId);

    assertOrganization(organizationId);

    if (!syncResult.ok) return false;

    const firstImage = syncResult.rows.find(row =>
      row.file_type === 'image'
    );

    const nextFeaturedImage = firstImage
      ? firstImage.storage_path
      : null;

    const updated = {
      ...record,
      featured_image_path: nextFeaturedImage,
      media: syncResult.rows,
      metadata: {
        ...metadata,
        media_ids: mediaIds,
        media_associations_pending: false
      },
      _sync_pending: false,
      updated_at: new Date().toISOString()
    };

    saveLocalRecord(updated);

    try {
      const cloud = await saveCloudRecord(updated, organizationId);

      assertOrganization(organizationId);

      const finalRecord = {
        ...cloud,
        metadata: {
          ...safeObject(cloud.metadata),
          ...safeObject(updated.metadata)
        },
        _sync_pending: false,
        media: syncResult.rows
      };

      saveLocalRecord(finalRecord);
      return true;
    } catch (error) {
      console.warn('Publications : état des associations non confirmé dans Supabase.', error);

      if (getOrganizationId() === organizationId) {
        saveLocalRecord({
          ...updated,
          metadata: {
            ...safeObject(updated.metadata),
            media_associations_pending: true
          },
          _sync_pending: false
        });
      }

      return false;
    }
  }

  async function savePublication(formData) {
    if (!canCreate()) {
      notify('Tu ne disposes pas des droits nécessaires.', 'error');
      return null;
    }

    const orgId = getOrganizationId();

    if (!isValidOrganizationId(orgId)) {
      notify('Sélectionne une organisation avant de continuer.', 'error');
      return null;
    }

    const existing = asArray(state.publications).find(item =>
      item.id === state.editingId &&
      belongsToOrganization(item, orgId)
    ) || null;

    if (state.editingId && !existing) {
      notify('Publication introuvable dans l’organisation active.', 'error');
      return null;
    }

    if (existing && !canEdit(existing)) {
      notify('Tu ne peux pas modifier cette publication.', 'error');
      return null;
    }

    if (existing && !['draft', 'rejected'].includes(existing.status) && !isAdmin()) {
      notify('Cette publication n’est plus modifiable.', 'warning');
      return null;
    }

    const record = makePublicationPayload(formData, existing);
    const errors = validatePublication(record);

    if (errors.length) {
      notify(errors.join(' '), 'error');
      return null;
    }

    if (record.organization_id !== orgId) {
      notify('Organisation de publication invalide.', 'error');
      return null;
    }

    state.saving = true;
    state.error = null;
    refresh();

    let savedRecord = null;
    let cloudSaved = false;
    let mediaSaved = false;

    try {
      assertOrganization(orgId);

      savedRecord = {
        ...record,
        _sync_pending: true
      };

      saveLocalRecord(savedRecord);

      if (isOnline() && getSupabase()) {
        try {
          const cloudRecord = await saveCloudRecord(savedRecord, orgId);

          assertOrganization(orgId);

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
          console.warn('Sauvegarde locale conservée :', cloudError);
        }
      }

      if (cloudSaved && isOnline() && getSupabase()) {
        await loadMedia();

        assertOrganization(orgId);

        mediaSaved = await finalizeMediaAssociations(savedRecord, orgId);

        savedRecord = readLocal(orgId).find(item =>
          item.id === savedRecord.id
        ) || savedRecord;
      }

      assertOrganization(orgId);

      state.editorOpen = false;
      state.editingId = null;

      await loadPublications();

      if (getOrganizationId() !== orgId) {
        return savedRecord;
      }

      if (!cloudSaved) {
        notify('Publication enregistrée localement. Synchronisation en attente.', 'warning');
      } else if (!mediaSaved) {
        notify('Publication synchronisée. Les associations médias restent en attente de synchronisation.', 'warning');
      } else {
        notify('Publication enregistrée et synchronisée.', 'success');
      }

      return savedRecord;
    } catch (error) {
      console.error('Publications : sauvegarde', error);
      notify(error.message || 'Enregistrement impossible.', 'error');
      return null;
    } finally {
      state.saving = false;
      refresh();
    }
  }

  /* ============================================================
     SYNCHRONISATION DES SUPPRESSIONS
     ============================================================ */

  async function syncPendingDeletions(organizationId = getOrganizationId()) {
    const orgId = organizationId;
    const ids = readDeletedIds(orgId);

    if (!isOnline()) {
      return { success: 0, failed: ids.length };
    }

    const client = getSupabase();

    if (!client || !orgId) {
      return { success: 0, failed: ids.length };
    }

    assertOrganization(orgId);

    let success = 0;
    let failed = 0;

    for (const id of ids) {
      try {
        assertOrganization(orgId);

        const { error } = await client
          .from(TABLE)
          .delete()
          .eq('id', id)
          .eq('organization_id', orgId);

        if (error) throw error;

        assertOrganization(orgId);

        if (!removeDeletedId(id, orgId)) {
          failed++;
          continue;
        }

        success++;
      } catch (error) {
        failed++;
        console.warn('Suppression cloud en attente :', id, error);

        if (getOrganizationId() !== orgId) break;
      }
    }

    return { success, failed };
  }

  /* ============================================================
     SYNCHRONISATION DES PUBLICATIONS EN ATTENTE
     ============================================================ */

  async function syncPending() {
    if (state.syncing || !isOnline()) return;

    const client = getSupabase();

    if (!client) {
      notify('Connexion Supabase indisponible.', 'error');
      return;
    }

    const orgId = getOrganizationId();

    if (!isValidOrganizationId(orgId)) {
      notify('Sélectionne une organisation avant de synchroniser.', 'error');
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

    const processedMediaIds = new Set();

    try {
      assertOrganization(orgId);

      await loadMedia();

      assertOrganization(orgId);

      const deletionResult = await syncPendingDeletions(orgId);

      deletionSuccess = deletionResult.success;
      deletionFailed = deletionResult.failed;

      const pending = readLocal(orgId).filter(record =>
        record &&
        record.id &&
        record._sync_pending &&
        belongsToOrganization(record, orgId)
      );

      for (const record of pending) {
        try {
          assertOrganization(orgId);

          const cloudRecord = await saveCloudRecord(record, orgId);

          assertOrganization(orgId);

          const syncedRecord = {
            ...cloudRecord,
            metadata: {
              ...safeObject(cloudRecord.metadata),
              ...safeObject(record.metadata)
            },
            _sync_pending: false,
            media: asArray(record.media)
          };

          saveLocalRecord(syncedRecord);
          success++;

          const metadata = safeObject(syncedRecord.metadata);

          const needsMediaSync =
            metadata.media_associations_pending === true ||
            normalizeMediaIds(metadata.media_ids).length > 0;

          if (needsMediaSync) {
            processedMediaIds.add(syncedRecord.id);

            const mediaDone = await finalizeMediaAssociations(
              syncedRecord,
              orgId
            );

            if (mediaDone) mediaSuccess++;
            else mediaFailed++;
          }
        } catch (error) {
          failed++;
          console.error('Synchronisation publication :', record.id, error);

          if (getOrganizationId() !== orgId) break;
        }
      }

      assertOrganization(orgId);

      const retryResult = await retryPendingMediaAssociations(
        processedMediaIds,
        orgId
      );

      mediaSuccess += retryResult.success;
      mediaFailed += retryResult.failed;
    } catch (error) {
      failed++;
      console.error('Publications : synchronisation générale', error);
    } finally {
      state.syncing = false;

      if (getOrganizationId() === orgId) {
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
          failed || deletionFailed || mediaFailed ? 'warning' : 'success'
        );

        refresh();
      }
    }
  }

  /* ============================================================
     GESTION DES MÉDIAS ASSOCIÉS
     ============================================================ */

  async function savePublicationMedia(
    publicationId,
    selectedIds,
    organizationId = getOrganizationId()
  ) {
    const client = getSupabase();

    if (!client || !isOnline() || !publicationId) {
      return { ok: false, rows: [] };
    }

    assertOrganization(organizationId);

    const publication = readLocal(organizationId).find(item =>
      item.id === publicationId &&
      item.organization_id === organizationId
    );

    if (!publication) {
      console.warn('Publication absente du stockage local de l’organisation.');
      return { ok: false, rows: [] };
    }

    const ids = normalizeMediaIds(selectedIds);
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

    if (unresolved.length) {
      console.warn(
        'Publications : médias non retrouvés dans la médiathèque.',
        unresolved
      );

      return { ok: false, rows: [] };
    }

    const prepared = [];

    for (let index = 0; index < selected.length; index++) {
      const file = selected[index];
      const path = mediaPath(file);

      if (!path) {
        console.info(
          'Publications : média en attente de synchronisation.',
          mediaName(file)
        );

        return { ok: false, rows: [] };
      }

      prepared.push({
        publication_id: publicationId,
        storage_bucket: file.storage_bucket || BUCKET,
        storage_path: path,
        file_name: mediaName(file),
        file_type: mediaType(file),
        mime_type: file.mime_type || file.type || null,
        file_size: Number(file.size || file.metadata?.size || 0),
        sort_order: index,
        is_cover: mediaType(file) === 'image' &&
          !prepared.some(row => row.file_type === 'image'),
        created_by: getUserId()
      });
    }

    assertOrganization(organizationId);

    const { data: existingRows, error: readError } = await client
      .from(MEDIA_TABLE)
      .select('publication_id, storage_path')
      .eq('publication_id', publicationId);

    if (readError) {
      console.warn('Lecture des médias associés impossible :', readError);
      return { ok: false, rows: [] };
    }

    assertOrganization(organizationId);

    const existing = asArray(existingRows);

    const desiredPaths = new Set(
      prepared.map(row => row.storage_path)
    );

    const existingPaths = new Set(
      existing.map(row => row.storage_path).filter(Boolean)
    );

    const rowsToInsert = prepared.filter(row =>
      !existingPaths.has(row.storage_path)
    );

    /*
     * Insérer les nouvelles associations avant de supprimer les anciennes.
     * Cela évite de perdre les associations existantes si l'insertion échoue.
     */
    if (rowsToInsert.length) {
      const { error } = await client
        .from(MEDIA_TABLE)
        .insert(rowsToInsert);

      if (error) {
        console.warn('Association média non enregistrée :', error);
        return { ok: false, rows: [] };
      }
    }

    assertOrganization(organizationId);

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

        return { ok: false, rows: [] };
      }

      assertOrganization(organizationId);
    }

    return {
      ok: true,
      rows: prepared
    };
  }

  async function retryPendingMediaAssociations(
    skipIds = new Set(),
    organizationId = getOrganizationId()
  ) {
    const result = {
      success: 0,
      failed: 0
    };

    if (!isOnline() || !getSupabase() || !organizationId) {
      return result;
    }

    assertOrganization(organizationId);

    await loadMedia();

    assertOrganization(organizationId);

    const records = readLocal(organizationId).filter(record =>
      record &&
      record.id &&
      !record._sync_pending &&
      !skipIds.has(record.id) &&
      belongsToOrganization(record, organizationId)
    );

    for (const record of records) {
      const metadata = safeObject(record.metadata);
      const mediaIds = normalizeMediaIds(metadata.media_ids);

      const needsSync =
        metadata.media_associations_pending === true ||
        mediaIds.length > 0;

      if (!needsSync) continue;

      try {
        assertOrganization(organizationId);

        const done = await finalizeMediaAssociations(
          record,
          organizationId
        );

        if (done) result.success++;
        else result.failed++;
      } catch (error) {
        result.failed++;

        console.warn(
          'Nouvel essai d’association média impossible :',
          record.id,
          error
        );

        if (getOrganizationId() !== organizationId) break;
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
    const orgId = getOrganizationId();

    if (!isValidOrganizationId(orgId)) {
      notify('Organisation active introuvable.', 'error');
      return;
    }

    const record = asArray(state.publications).find(item =>
      item.id === id &&
      belongsToOrganization(item, orgId)
    );

    if (!record) {
      notify('Publication introuvable dans l’organisation active.', 'error');
      return;
    }

    const allowedStatuses = [
      'submitted',
      'approved',
      'published',
      'rejected',
      'archived'
    ];

    if (!allowedStatuses.includes(nextStatus)) {
      notify('Transition de statut non autorisée.', 'error');
      return;
    }

    const now = new Date().toISOString();
    const updated = { ...record };

    if (nextStatus === 'submitted') {
      if (!canSubmit(record)) {
        notify('Tu ne peux pas soumettre cette publication.', 'error');
        return;
      }

      if (!['draft', 'rejected'].includes(record.status)) {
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

      if (record.status !== 'submitted') {
        notify('Seule une publication soumise peut être rejetée.', 'warning');
        return;
      }

      if (!String(reason || '').trim()) {
        notify('Le motif du rejet est obligatoire.', 'warning');
        return;
      }

      updated.rejection_reason = String(reason).trim();
      updated.approved_by = null;
      updated.approved_at = null;
    }

    if (nextStatus === 'archived') {
      if (!canManageValidation()) {
        notify('Seul un administrateur peut archiver une publication.', 'error');
        return;
      }

      if (record.status !== 'published') {
        notify('Seule une publication publiée peut être archivée.', 'warning');
        return;
      }

      updated.archived_at = now;
    }

    updated.status = nextStatus;
    updated.updated_at = now;
    updated._sync_pending = true;

    try {
      assertOrganization(orgId);

      saveLocalRecord(updated);

      if (isOnline() && getSupabase()) {
        try {
          const cloud = await saveCloudRecord(updated, orgId);

          assertOrganization(orgId);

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
          console.warn('Modification cloud différée :', error);

          if (getOrganizationId() === orgId) {
            notify(
              'Modification enregistrée localement. Synchronisation en attente.',
              'warning'
            );

            refresh();
          }

          return;
        }
      }

      assertOrganization(orgId);

      await loadPublications();

      if (getOrganizationId() === orgId) {
        notify(`Statut modifié : ${statusLabel(nextStatus)}.`, 'success');
      }
    } catch (error) {
      console.error('Modification du statut impossible :', error);
      notify(error.message || 'Modification impossible.', 'error');
    }
  }

  /* ============================================================
     SUPPRESSION DES PUBLICATIONS
     ============================================================ */

  async function deletePublication(id) {
    const orgId = getOrganizationId();

    if (!isValidOrganizationId(orgId)) {
      notify('Organisation active introuvable.', 'error');
      return;
    }

    const record = asArray(state.publications).find(item =>
      item.id === id &&
      belongsToOrganization(item, orgId)
    );

    if (!record) {
      notify('Publication introuvable.', 'error');
      return;
    }

    if (!canDelete(record)) {
      notify('Tu ne peux pas supprimer cette publication.', 'error');
      return;
    }

    if (!window.confirm('Confirmer la suppression de cette publication ?')) {
      return;
    }

    try {
      assertOrganization(orgId);

      if (!addDeletedId(id, orgId)) {
        notify(
          'Impossible de conserver la demande de suppression. La publication est conservée.',
          'error'
        );

        return;
      }

      removeLocalRecord(id, orgId);

      if (isOnline() && getSupabase()) {
        const deletionResult = await syncPendingDeletions(orgId);

        if (getOrganizationId() !== orgId) return;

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

      if (getOrganizationId() !== orgId) return;

      notify(
        isOnline()
          ? 'Publication supprimée.'
          : 'Publication supprimée localement. La suppression sera synchronisée au retour de la connexion.',
        isOnline() ? 'success' : 'warning'
      );
    } catch (error) {
      console.error('Suppression publication :', error);
      notify(error.message || 'Suppression impossible.', 'error');
    }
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

    const query = String(state.search || '').trim().toLowerCase();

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
      draft: records.filter(item => item.status === 'draft').length,
      submitted: records.filter(item => item.status === 'submitted').length,
      approved: records.filter(item => item.status === 'approved').length,
      published: records.filter(item => item.status === 'published').length,
      rejected: records.filter(item => item.status === 'rejected').length,
      archived: records.filter(item => item.status === 'archived').length,
      pendingSync: records.filter(item => item._sync_pending).length,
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
    if (document.getElementById('um-publications-styles')) return;

    const style = document.createElement('style');
    style.id = 'um-publications-styles';

    style.textContent = `
      .um-pub-page { --pub-green:#356B35; --pub-brown:#79502F; --pub-red:#713C45; color:#263329; width:100%; }
      .um-pub-page * { box-sizing:border-box; }
      .um-pub-header { display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; margin-bottom:22px; }
      .um-pub-title h2 { margin:0 0 6px; font-size:25px; color:var(--pub-green); }
      .um-pub-title p { margin:0; color:#718078; font-size:13px; }
      .um-pub-actions { display:flex; gap:9px; flex-wrap:wrap; }
      .um-pub-btn { border:0; border-radius:9px; padding:11px 15px; cursor:pointer; font-weight:600; font-size:13px; transition:.2s; }
      .um-pub-btn-primary { color:#fff; background:var(--pub-green); }
      .um-pub-btn-secondary { color:var(--pub-green); background:#eaf2e9; }
      .um-pub-btn:hover { opacity:.86; }
      .um-pub-btn:disabled { opacity:.55; cursor:not-allowed; }
      .um-pub-stats { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:13px; margin-bottom:22px; }
      .um-pub-stat { padding:17px; background:#fff; border:1px solid #e6ece7; border-radius:13px; box-shadow:0 3px 12px rgba(0,0,0,.035); }
      .um-pub-stat span { display:block; font-size:12px; color:#738078; margin-bottom:8px; }
      .um-pub-stat strong { display:block; font-size:25px; color:var(--pub-green); }
      .um-pub-toolbar { display:flex; flex-wrap:wrap; gap:10px; margin-bottom:15px; }
      .um-pub-input, .um-pub-select, .um-pub-textarea { width:100%; border:1px solid #dce5de; border-radius:8px; padding:11px 12px; font:inherit; background:#fff; color:#263329; }
      .um-pub-search { flex:1; min-width:180px; }
      .um-pub-filter { width:auto; min-width:150px; }
      .um-pub-tabs { display:flex; gap:7px; flex-wrap:wrap; margin-bottom:17px; }
      .um-pub-tab { border:1px solid #dce5de; background:#fff; color:#526258; border-radius:20px; padding:8px 13px; cursor:pointer; font-size:12px; }
      .um-pub-tab.active { background:var(--pub-green); color:#fff; border-color:var(--pub-green); }
      .um-pub-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:15px; }
      .um-pub-card { background:#fff; border:1px solid #e5ebe6; border-radius:13px; padding:17px; min-width:0; box-shadow:0 3px 12px rgba(0,0,0,.035); }
      .um-pub-card-top { display:flex; justify-content:space-between; gap:10px; align-items:flex-start; margin-bottom:12px; }
      .um-pub-type { color:var(--pub-brown); font-size:12px; font-weight:700; }
      .um-pub-status { display:inline-block; padding:5px 9px; border-radius:20px; font-size:10px; font-weight:700; background:#edf1ed; color:#526258; }
      .um-pub-status-published { background:#e2f3e3;color:#267334; }
      .um-pub-status-approved { background:#e5eefb;color:#315d9b; }
      .um-pub-status-submitted { background:#fff2d9;color:#966313; }
      .um-pub-status-rejected { background:#f8e5e7;color:#a33e4b; }
      .um-pub-status-archived { background:#eee;color:#666; }
      .um-pub-card h3 { margin:0 0 8px; font-size:17px; line-height:1.4; color:#263b2b; }
      .um-pub-summary { color:#66746b; font-size:13px; line-height:1.6; margin-bottom:12px; white-space:pre-wrap; }
      .um-pub-meta { display:flex; flex-wrap:wrap; gap:9px; color:#89948d; font-size:11px; margin-bottom:13px; }
      .um-pub-card-actions { display:flex; gap:7px; flex-wrap:wrap; border-top:1px solid #edf0ed; padding-top:12px; }
      .um-pub-card-actions button { border:1px solid #dce5de; background:#fff; border-radius:7px; padding:7px 10px; cursor:pointer; font-size:11px; }
      .um-pub-empty { text-align:center; padding:45px 15px; background:#fff; border:1px dashed #ccd9ce; border-radius:13px; color:#77837a; }
      .um-pub-alert { padding:12px 14px; border-radius:9px; margin-bottom:15px; font-size:13px; background:#fff4dc; color:#825e1c; }
      .um-pub-editor { background:#fff; border:1px solid #e2e9e3; border-radius:13px; padding:20px; margin-bottom:20px; }
      .um-pub-editor h3 { margin:0 0 18px; color:var(--pub-green); }
      .um-pub-form-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; }
      .um-pub-field { min-width:0; }
      .um-pub-field.full { grid-column:1/-1; }
      .um-pub-field label { display:block; font-size:12px; font-weight:700; margin-bottom:7px; color:#526258; }
      .um-pub-textarea { min-height:130px; resize:vertical; }
      .um-pub-field small { color:#87928a; font-size:11px; }
      .um-pub-form-actions { display:flex; justify-content:flex-end; gap:9px; margin-top:17px; }
      .um-pub-media-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px; margin-top:10px; }
      .um-pub-media-item { display:flex !important; align-items:center; gap:10px; min-width:0; padding:11px; margin:0 !important; border:1px solid #e0e8e1; border-radius:9px; background:#fff; cursor:pointer; }
      .um-pub-media-item:has(input:checked) { border-color:var(--pub-green); background:#f0f6ef; }
      .um-pub-media-item input { width:18px; height:18px; flex:0 0 18px; accent-color:var(--pub-green); cursor:pointer; }
      .um-pub-media-icon { font-size:20px; flex:0 0 auto; }
      .um-pub-media-info { display:flex; flex-direction:column; gap:4px; min-width:0; flex:1; }
      .um-pub-media-info strong { font-size:12px; color:#34443a; overflow-wrap:anywhere; }
      .um-pub-media-info small { font-size:10px; color:#7a887e; font-weight:400; }
      .um-pub-media-check { display:none; color:var(--pub-green); font-weight:800; }
      .um-pub-media-item:has(input:checked) .um-pub-media-check { display:block; }
      .um-pub-media-empty { padding:15px; background:#f7f9f7; border:1px dashed #cbd8cd; border-radius:9px; color:#758178; font-size:12px; line-height:1.6; }
      .um-pub-public-card { background:#fff; border-radius:13px; padding:20px; border:1px solid #e5ebe6; margin-bottom:13px; }
      .um-pub-public-card h3 { color:var(--pub-green); margin:0 0 10px; }
      .um-pub-detail { position:fixed; inset:0; z-index:99999; background:rgba(0,0,0,.55); display:flex; justify-content:center; align-items:center; padding:15px; }
      .um-pub-detail-window { background:#fff; width:min(850px,100%); max-height:90vh; overflow:auto; border-radius:14px; padding:22px; }
      .um-pub-detail-window h2 { color:var(--pub-green); margin-top:0; }
      .um-pub-detail-content { white-space:pre-wrap; line-height:1.8; color:#46534a; }
      .um-pub-detail-close { float:right; border:0; background:#f0f2f0; border-radius:50%; width:34px; height:34px; cursor:pointer; }
      @media(max-width:760px) {
        .um-pub-stats { grid-template-columns:repeat(2,minmax(0,1fr)); }
        .um-pub-grid, .um-pub-form-grid, .um-pub-media-list { grid-template-columns:1fr; }
        .um-pub-field.full { grid-column:auto; }
        .um-pub-title h2 { font-size:21px; }
      }
    `;

    document.head.appendChild(style);
  }

  /* ============================================================
     INTERFACE : STATISTIQUES, ONGLETS, CARTES, ÉDITEUR
     ============================================================ */

  function renderStats() {
    const stats = getStatistics();

    return `
      <div class="um-pub-stats">
        <div class="um-pub-stat"><span>Total des publications</span><strong>${stats.total}</strong></div>
        <div class="um-pub-stat"><span>En attente de validation</span><strong>${stats.submitted}</strong></div>
        <div class="um-pub-stat"><span>Publications validées</span><strong>${stats.approved}</strong></div>
        <div class="um-pub-stat"><span>Publications publiées</span><strong>${stats.published}</strong></div>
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
          <button type="button" class="um-pub-tab ${state.activeTab === tab.value ? 'active' : ''}" data-pub-tab="${tab.value}">
            ${tab.label}
          </button>
        `).join('')}
      </div>
    `;
  }

  function renderCard(record) {
    const canEditRecord = canEdit(record);

    const editButton = canEditRecord &&
      ['draft', 'rejected'].includes(record.status)
      ? `<button type="button" data-pub-action="edit" data-id="${escapeHTML(record.id)}">Modifier</button>`
      : '';

    let workflow = '';

    if (
      ['draft', 'rejected'].includes(record.status) &&
      canSubmit(record)
    ) {
      workflow += `
        <button type="button" data-pub-action="submit" data-id="${escapeHTML(record.id)}">
          Soumettre
        </button>
      `;
    }

    if (record.status === 'submitted' && canManageValidation()) {
      workflow += `
        <button type="button" data-pub-action="approve" data-id="${escapeHTML(record.id)}">Valider</button>
        <button type="button" data-pub-action="reject" data-id="${escapeHTML(record.id)}">Rejeter</button>
      `;
    }

    if (record.status === 'approved' && canManageValidation()) {
      workflow += `
        <button type="button" data-pub-action="publish" data-id="${escapeHTML(record.id)}">Publier</button>
      `;
    }

    if (record.status === 'published' && canManageValidation()) {
      workflow += `
        <button type="button" data-pub-action="archive" data-id="${escapeHTML(record.id)}">Archiver</button>
      `;
    }

    const deleteButton = canDelete(record)
      ? `<button type="button" data-pub-action="delete" data-id="${escapeHTML(record.id)}">Supprimer</button>`
      : '';

    const project = getProjectName(record.project_id);

    return `
      <article class="um-pub-card">
        <div class="um-pub-card-top">
          <span class="um-pub-type">${typeIcon(record.publication_type)} ${escapeHTML(typeLabel(record.publication_type))}</span>
          <span class="um-pub-status ${statusClass(record.status)}">${escapeHTML(statusLabel(record.status))}</span>
        </div>
        <h3>${escapeHTML(record.title)}</h3>
        <div class="um-pub-summary">${escapeHTML(record.summary || String(record.content || '').substring(0, 190))}</div>
        <div class="um-pub-meta">
          <span>✍ ${escapeHTML(record.author_name || 'Auteur non renseigné')}</span>
          <span>📅 ${formatDate(record.created_at)}</span>
          ${project ? `<span>📁 ${escapeHTML(project)}</span>` : ''}
          <span>🔒 ${escapeHTML(visibilityLabel(record.visibility))}</span>
          ${record._sync_pending ? '<span>⏳ Synchronisation en attente</span>' : ''}
          ${safeObject(record.metadata).media_associations_pending === true ? '<span>📎 Médias en attente</span>' : ''}
        </div>
        ${record.rejection_reason ? `<div class="um-pub-alert">Motif du rejet : ${escapeHTML(record.rejection_reason)}</div>` : ''}
        <div class="um-pub-card-actions">
          <button type="button" data-pub-action="view" data-id="${escapeHTML(record.id)}">Consulter</button>
          ${editButton}
          ${workflow}
          ${deleteButton}
        </div>
      </article>
    `;
  }

  function renderEditor(record = null) {
    const item = record || {};
    const selectedMedia = normalizeMediaIds(
      safeObject(item.metadata).media_ids
    );

    return `
      <section class="um-pub-editor" id="um-pub-editor">
        <h3>${record ? 'Modifier la publication' : 'Créer une publication'}</h3>
        <form id="um-pub-form">
          <div class="um-pub-form-grid">
            <div class="um-pub-field full">
              <label for="pub-title">Titre de la publication *</label>
              <input class="um-pub-input" id="pub-title" name="title" required maxlength="250" value="${escapeHTML(item.title || '')}" placeholder="Saisir le titre">
            </div>
            <div class="um-pub-field">
              <label for="pub-type">Type de publication *</label>
              <select class="um-pub-select" id="pub-type" name="publication_type">
                ${TYPES.map(type => `<option value="${type.value}" ${item.publication_type === type.value ? 'selected' : ''}>${type.icon} ${type.label}</option>`).join('')}
              </select>
            </div>
            <div class="um-pub-field">
              <label for="pub-project">Projet associé</label>
              <select class="um-pub-select" id="pub-project" name="project_id">
                <option value="">Aucun projet</option>
                ${asArray(state.projects).map(project => `<option value="${escapeHTML(project.id)}" ${item.project_id === project.id ? 'selected' : ''}>${escapeHTML(project.name || project.title || 'Projet')}</option>`).join('')}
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
                ${VISIBILITIES.map(v => `<option value="${v.value}" ${(item.visibility || 'public') === v.value ? 'selected' : ''}>${v.label}</option>`).join('')}
              </select>
            </div>
            <div class="um-pub-field full">
              <label for="pub-summary">Résumé</label>
              <textarea class="um-pub-textarea" id="pub-summary" name="summary" style="min-height:75px" maxlength="1000" placeholder="Résumé de la publication">${escapeHTML(item.summary || '')}</textarea>
            </div>
            <div class="um-pub-field full">
              <label for="pub-content">Contenu de la publication *</label>
              <textarea class="um-pub-textarea" id="pub-content" name="content" required placeholder="Rédiger le contenu complet">${escapeHTML(item.content || '')}</textarea>
            </div>
            <div class="um-pub-field">
              <label for="pub-location">Lieu</label>
              <input class="um-pub-input" id="pub-location" name="location" value="${escapeHTML(safeObject(item.metadata).location || '')}" placeholder="Ville, localité...">
            </div>
            <div class="um-pub-field">
              <label for="pub-tags">Mots-clés</label>
              <input class="um-pub-input" id="pub-tags" name="tags" value="${escapeHTML(asArray(item.tags).join(', '))}" placeholder="Projet, activité, résultats...">
              <small>Séparer les mots-clés par des virgules.</small>
            </div>
            <div class="um-pub-field full">
              <label>Associer des médias de la médiathèque</label>
              <div class="um-pub-media-list" id="pub-media-list">${renderMediaOptions(selectedMedia)}</div>
              <small>Coche les photos, vidéos ou documents à associer à cette publication.</small>
            </div>
          </div>
          <div class="um-pub-form-actions">
            <button type="button" class="um-pub-btn um-pub-btn-secondary" data-pub-action="cancel">Annuler</button>
            <button type="submit" class="um-pub-btn um-pub-btn-primary" ${state.saving ? 'disabled' : ''}>${state.saving ? 'Enregistrement...' : 'Enregistrer'}</button>
          </div>
        </form>
      </section>
    `;
  }

  /* ============================================================
     CONSULTATION D'UNE PUBLICATION
     ============================================================ */

  function closeDetail() {
    detailRequestSequence++;

    document.getElementById('um-pub-detail')?.remove();

    if (detailKeydownHandler) {
      document.removeEventListener('keydown', detailKeydownHandler);
      detailKeydownHandler = null;
    }
  }

  function openDetail(record) {
    if (!record) return;

    closeDetail();

    const requestId = ++detailRequestSequence;

    const modal = document.createElement('div');
    modal.id = 'um-pub-detail';
    modal.className = 'um-pub-detail';

    modal.innerHTML = `
      <div class="um-pub-detail-window">
        <button class="um-pub-detail-close" type="button" data-pub-detail-close>✕</button>
        <div class="um-pub-type">${typeIcon(record.publication_type)} ${escapeHTML(typeLabel(record.publication_type))}</div>
        <h2>${escapeHTML(record.title)}</h2>
        <div class="um-pub-meta">
          <span>✍ ${escapeHTML(record.author_name || 'Auteur')}</span>
          <span>📅 ${formatDate(record.published_at || record.created_at)}</span>
        </div>
        ${record.summary ? `<div class="um-pub-alert">${escapeHTML(record.summary)}</div>` : ''}
        <div class="um-pub-detail-content">${escapeHTML(record.content || '')}</div>
        <div id="um-pub-detail-media" style="margin-top:20px"></div>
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

    detailKeydownHandler = event => {
      if (event.key === 'Escape') closeDetail();
    };

    document.addEventListener('keydown', detailKeydownHandler);

    loadDetailMedia(record, requestId);
  }

  async function loadDetailMedia(record, requestId) {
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

      if (
        requestId !== detailRequestSequence ||
        !document.getElementById('um-pub-detail')
      ) {
        return;
      }

      if (!asArray(data).length) return;

      const cards = [];

      for (const media of asArray(data)) {
        if (requestId !== detailRequestSequence) return;

        const url = await getMediaURL(media);

        if (
          requestId !== detailRequestSequence ||
          !document.getElementById('um-pub-detail')
        ) {
          return;
        }

        if (!url) continue;

        if (media.file_type === 'image') {
          cards.push(`
            <img
              src="${escapeHTML(url)}"
              alt="${escapeHTML(media.alt_text || media.file_name || '')}"
              style="max-width:100%;max-height:350px;border-radius:9px;margin:8px 0">
          `);
        } else if (media.file_type === 'video') {
          cards.push(`
            <video
              controls
              playsinline
              src="${escapeHTML(url)}"
              style="width:100%;max-height:350px;margin:8px 0">
            </video>
          `);
        } else {
          cards.push(`
            <p>
              <a href="${escapeHTML(url)}" target="_blank" rel="noopener">
                ${escapeHTML(media.file_name || 'Ouvrir le fichier')}
              </a>
            </p>
          `);
        }
      }

      if (
        requestId === detailRequestSequence &&
        container.isConnected
      ) {
        container.innerHTML = cards.join('');
      }
    } catch (error) {
      console.warn('Médias de la publication indisponibles', error);
    }
  }

  /* ============================================================
     ÉDITEUR & CONSULTATION PUBLIQUE
     ============================================================ */

  function closeEditor() {
    state.editorOpen = false;
    state.editingId = null;
    render();
  }

  async function openNewPublication() {
    if (!canCreate()) {
      notify('Tu ne disposes pas des droits nécessaires.', 'error');
      return;
    }

    const orgId = getOrganizationId();

    if (!isValidOrganizationId(orgId)) {
      notify('Sélectionne une organisation avant de continuer.', 'error');
      return;
    }

    state.editingId = null;
    state.editorOpen = true;
    state.error = null;

    await loadProjects();
    await loadMedia();

    if (getOrganizationId() !== orgId) return;

    render();

    document.getElementById('um-pub-editor')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }

  async function editPublication(id) {
    const orgId = getOrganizationId();

    const record = asArray(state.publications).find(item =>
      item.id === id &&
      belongsToOrganization(item, orgId)
    );

    if (!record) {
      notify('Publication introuvable.', 'error');
      return;
    }

    if (!canEdit(record)) {
      notify('Tu ne peux pas modifier cette publication.', 'error');
      return;
    }

    if (!['draft', 'rejected'].includes(record.status) && !isAdmin()) {
      notify('Cette publication n’est plus modifiable.', 'warning');
      return;
    }

    state.editingId = id;
    state.editorOpen = true;

    await loadProjects();
    await loadMedia();

    if (getOrganizationId() !== orgId) return;

    render();

    document.getElementById('um-pub-editor')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }

  function collectFormData(form) {
    const formData = new FormData(form);

    const selectedMedia = Array.from(
      form.querySelectorAll('input[name="media_ids"]:checked')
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

  function renderPublicPage() {
    const records = asArray(state.publicPublications);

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
        <div class="um-pub-type">${typeIcon(record.publication_type)} ${escapeHTML(typeLabel(record.publication_type))}</div>
        <h3>${escapeHTML(record.title)}</h3>
        <p class="um-pub-summary">${escapeHTML(record.summary || '')}</p>
        <div class="um-pub-meta">
          <span>📅 ${formatDate(record.published_at)}</span>
          <span>🌐 ${escapeHTML(record.language || 'fr')}</span>
        </div>
        <button type="button" class="um-pub-btn um-pub-btn-secondary" data-pub-public-view="${escapeHTML(record.id)}">Lire la publication</button>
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
    } catch (_) {
      notify('Impossible de consulter cette publication.', 'error');
    }
  }

  /* ============================================================
     RENDU PRINCIPAL & ÉVÉNEMENTS
     ============================================================ */

  function render() {
    if (!rootElement || !rootElement.isConnected) return;

    const editorRecord = state.editingId
      ? state.publications.find(item => item.id === state.editingId)
      : null;

    const isPublicTab = state.activeTab === 'public';
    const records = getFilteredPublications();

    const content = isPublicTab
      ? renderPublicPage()
      : `
        ${state.editorOpen ? renderEditor(editorRecord) : ''}
        ${renderTabs()}
        <div class="um-pub-toolbar">
          <input class="um-pub-input um-pub-search" id="um-pub-search" placeholder="Rechercher une publication..." value="${escapeHTML(state.search)}">
          <select class="um-pub-select um-pub-filter" id="um-pub-type-filter">
            <option value="all">Tous les types</option>
            ${TYPES.map(type => `<option value="${type.value}" ${state.typeFilter === type.value ? 'selected' : ''}>${type.label}</option>`).join('')}
          </select>
          <select class="um-pub-select um-pub-filter" id="um-pub-status-filter">
            <option value="all">Tous les statuts</option>
            ${STATUSES.map(status => `<option value="${status.value}" ${state.statusFilter === status.value ? 'selected' : ''}>${status.label}</option>`).join('')}
          </select>
        </div>
        ${records.length
          ? `<div class="um-pub-grid">${records.map(renderCard).join('')}</div>`
          : `<div class="um-pub-empty"><div style="font-size:35px;margin-bottom:10px">📰</div><strong>Aucune publication trouvée.</strong><p>Crée une publication ou modifie tes critères de recherche.</p></div>`
        }
      `;

    rootElement.innerHTML = `
      <div class="um-pub-page">
        <header class="um-pub-header">
          <div class="um-pub-title">
            <h2>📰 Publications</h2>
            <p>Gestion, validation et diffusion des informations de l'organisation.</p>
          </div>
          <div class="um-pub-actions">
            ${!isPublicTab && canCreate() ? `<button type="button" class="um-pub-btn um-pub-btn-primary" data-pub-action="new">+ Nouvelle publication</button>` : ''}
            <button type="button" class="um-pub-btn um-pub-btn-secondary" data-pub-action="public">🌍 Espace public</button>
            <button type="button" class="um-pub-btn um-pub-btn-secondary" data-pub-action="sync" ${state.syncing ? 'disabled' : ''}>${state.syncing ? 'Synchronisation...' : '↻ Synchroniser'}</button>
          </div>
        </header>
        ${state.error ? `<div class="um-pub-alert">${escapeHTML(state.error)}</div>` : ''}
        ${state.notice ? `<div class="um-pub-alert">${escapeHTML(state.notice.message)}</div>` : ''}
        ${!isPublicTab ? renderStats() : ''}
        ${state.loading ? `<div class="um-pub-empty">Chargement des publications...</div>` : content}
        <div style="margin-top:20px;color:#849087;font-size:11px;text-align:right">
          U-MEAL PRO · Publications ${VERSION} ${state.online ? '· En ligne' : '· Hors connexion'}
        </div>
      </div>
    `;

    bindEvents();
  }

  function refresh() {
    render();
  }

  function bindEvents() {
    if (!rootElement) return;

    const form = rootElement.querySelector('#um-pub-form');

    if (form) {
      form.addEventListener('submit', async event => {
        event.preventDefault();

        if (state.saving) return;

        await savePublication(collectFormData(form));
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
            await openNewPublication();
            break;

          case 'cancel':
            closeEditor();
            break;

          case 'edit':
            await editPublication(id);
            break;

          case 'view': {
            const orgId = getOrganizationId();

            const record = asArray(state.publications).find(item =>
              item.id === id &&
              belongsToOrganization(item, orgId)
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
      button.addEventListener('click', () =>
        openPublicDetail(button.dataset.pubPublicView)
      );
    });
  }

  /* ============================================================
     INITIALISATION, RÉSEAU ET API PUBLIQUE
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
    state.editorOpen = false;
    state.notice = null;

    await loadPublications();

    render();
  }

  window.addEventListener('online', async () => {
    state.online = true;

    await loadMedia();

    if (isOnline()) {
      await syncPending();
    }
  });

  window.addEventListener('offline', () => {
    state.online = false;

    notify(
      'Connexion Internet interrompue. Les données locales restent accessibles.',
      'warning'
    );
  });

  window.addEventListener('um:mediaSyncCompleted', async () => {
    const orgId = getOrganizationId();

    await loadMedia();

    if (getOrganizationId() !== orgId) return;

    if (isOnline()) {
      await retryPendingMediaAssociations(new Set(), orgId);
    }

    refresh();
  });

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
      const orgId = getOrganizationId();

      const exists = asArray(state.publications).some(item =>
        item.id === id &&
        belongsToOrganization(item, orgId)
      );

      if (!exists) {
        notify('Publication introuvable dans l’organisation active.', 'error');
        return null;
      }

      state.editingId = id;
      state.editorOpen = false;

      return savePublication(data);
    },

    changeStatus,

    delete: deletePublication,

    isLocalVersion: false,

    isOnline,

    getPendingCount: () =>
      readLocal().filter(item => item._sync_pending).length,

    getPendingMediaCount: () =>
      readLocal().filter(item =>
        safeObject(item.metadata).media_associations_pending === true
      ).length,

    getPendingDeletionCount: () =>
      readDeletedIds().length
  };

  console.info(`U-MEAL PRO Publications ${VERSION} chargé.`);
})();
