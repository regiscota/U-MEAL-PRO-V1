
/* =====================================================
   U-MEAL PRO
   CARTOGRAPHIE INTERACTIVE MULTI-SOURCES
   Version 2.3.1
   Leaflet + OpenStreetMap

   SOURCES :
   - Projets
   - Bénéficiaires
   - Activités
   - Groupements
   - Missions
   - Distributions
   - Enregistrements / données Kobo (records)

   CORRECTIONS V2.3.1 :
   - Identifiants de marqueurs déterministes
   - Protection contre les initialisations concurrentes
   - Isolation organisationnelle renforcée
   - Vérification après chaque opération asynchrone
   - Recherche GPS imbriquée protégée contre les cycles
   - Gestion améliorée des erreurs et nouvelles tentatives
   - Nettoyage sécurisé des anciennes cartes

   PROTECTIONS :
   - Aucune position GPS fictive
   - Validation stricte des coordonnées
   - Conservation des données locales
   - Aucune suppression de données
   - Aucune modification de Supabase
   ===================================================== */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM || !UM.pages) {
    throw new Error(
      'U-MEAL PRO : pages.js doit être chargé avant cartography.js.'
    );
  }

  const VERSION = '2.3.1';

  const LEAFLET_JS =
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';

  const LEAFLET_CSS =
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';

  const RCA_CENTER = [6.6111, 20.9394];
  const MAP_ZOOM = 6;

  const COLORS = {
    green: '#356B35',
    brown: '#79502F',
    burgundy: '#713C45',
    blue: '#2878A8',
    grey: '#78818A',
    white: '#FFFFFF'
  };

  const SOURCE_DEFINITIONS = [
    {
      key: 'projects',
      label: 'Projets',
      singular: 'Projet',
      color: COLORS.green,
      titleFields: ['name', 'title', 'project_name', 'nom'],
      enabled: true
    },
    {
      key: 'beneficiaries',
      label: 'Bénéficiaires',
      singular: 'Bénéficiaire',
      color: COLORS.blue,
      titleFields: [
        'name',
        'full_name',
        'beneficiary_name',
        'nom',
        'nom_complet'
      ],
      enabled: true
    },
    {
      key: 'activities',
      label: 'Activités',
      singular: 'Activité',
      color: COLORS.brown,
      titleFields: ['name', 'title', 'activity_name', 'nom'],
      enabled: true
    },
    {
      key: 'groups',
      label: 'Groupements',
      singular: 'Groupement',
      color: COLORS.burgundy,
      titleFields: [
        'name',
        'group_name',
        'nom_groupement',
        'nom'
      ],
      enabled: true
    },
    {
      key: 'missions',
      label: 'Missions',
      singular: 'Mission',
      color: '#7255A3',
      titleFields: ['name', 'title', 'mission_name', 'nom'],
      enabled: true
    },
    {
      key: 'distributions',
      label: 'Distributions',
      singular: 'Distribution',
      color: '#B07827',
      titleFields: [
        'name',
        'title',
        'distribution_name',
        'nom'
      ],
      enabled: true
    },
    {
      key: 'records',
      label: 'Enregistrements / Kobo',
      singular: 'Enregistrement',
      color: '#287C75',
      titleFields: [
        'title',
        'name',
        'form_title',
        'form_name',
        'label'
      ],
      enabled: true
    }
  ];

  const STATUS_COLORS = {
    ongoing: COLORS.green,
    active: COLORS.green,
    en_cours: COLORS.green,
    en_execution: COLORS.green,
    execution: COLORS.green,
    in_progress: COLORS.green,

    completed: COLORS.blue,
    finished: COLORS.blue,
    termine: COLORS.blue,
    terminee: COLORS.blue,
    acheve: COLORS.blue,
    achevee: COLORS.blue,
    closed: COLORS.blue,
    cloture: COLORS.blue,

    planned: COLORS.brown,
    planifie: COLORS.brown,
    planifiee: COLORS.brown,
    pending: COLORS.brown,
    en_attente: COLORS.brown,

    suspended: COLORS.burgundy,
    suspendu: COLORS.burgundy,
    suspendue: COLORS.burgundy,
    paused: COLORS.burgundy,
    en_pause: COLORS.burgundy,

    cancelled: COLORS.grey,
    canceled: COLORS.grey,
    annule: COLORS.grey,
    annulee: COLORS.grey,
    abandoned: COLORS.grey,
    unknown: COLORS.grey
  };

  let leafletPromise = null;
  let activeMap = null;
  let activeMapToken = 0;
  let mapSequence = 0;

  /* =================================================
     1. OUTILS GÉNÉRAUX
     ================================================= */

  function normalizeId(value) {
    if (
      value === null ||
      value === undefined
    ) {
      return null;
    }

    const normalized = String(value).trim();

    return normalized || null;
  }

  function safeValue(value) {
    if (
      value === null ||
      value === undefined ||
      String(value).trim() === ''
    ) {
      return 'Non renseigné';
    }

    return String(value).trim();
  }

  function firstValue(record, fields) {
    if (!record || typeof record !== 'object') {
      return null;
    }

    for (const field of fields) {
      const value = record[field];

      if (
        value !== null &&
        value !== undefined &&
        String(value).trim() !== ''
      ) {
        return value;
      }
    }

    return null;
  }

  function normalizeText(value) {
    return String(value || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\s-]+/g, '_');
  }

  function getRecordStatus(record) {
    return normalizeText(
      firstValue(record, [
        'status',
        'statut',
        'project_status',
        'activity_status',
        'mission_status'
      ]) || 'unknown'
    );
  }

  function getStatusLabel(status) {
    const labels = {
      ongoing: 'En cours',
      active: 'Actif',
      en_cours: 'En cours',
      en_execution: 'En exécution',
      execution: 'En cours',
      in_progress: 'En cours',

      completed: 'Terminé',
      finished: 'Terminé',
      termine: 'Terminé',
      terminee: 'Terminée',
      acheve: 'Achevé',
      achevee: 'Achevée',
      closed: 'Clôturé',
      cloture: 'Clôturé',

      planned: 'Planifié',
      planifie: 'Planifié',
      planifiee: 'Planifiée',
      pending: 'En attente',
      en_attente: 'En attente',

      suspended: 'Suspendu',
      suspendu: 'Suspendu',
      suspendue: 'Suspendue',
      paused: 'En pause',
      en_pause: 'En pause',

      cancelled: 'Annulé',
      canceled: 'Annulé',
      annule: 'Annulé',
      annulee: 'Annulée',
      abandoned: 'Abandonné',

      unknown: 'Non renseigné'
    };

    return labels[status] || safeValue(status);
  }

  function getStatusColor(status) {
    return STATUS_COLORS[status] || COLORS.grey;
  }

  /* =================================================
     2. ISOLATION ORGANISATIONNELLE
     ================================================= */

  function getOrganizationId(record) {
    if (!record || typeof record !== 'object') {
      return null;
    }

    return normalizeId(
      firstValue(record, [
        'organization_id',
        'organizationId',
        'orgId',
        'org_id'
      ])
    );
  }

  function belongsToOrganization(record, organizationId) {
    const recordOrgId = getOrganizationId(record);
    const expectedOrgId = normalizeId(organizationId);

    /*
     * Refus systématique si une des deux organisations
     * n'est pas identifiable.
     */
    return Boolean(
      recordOrgId &&
      expectedOrgId &&
      recordOrgId === expectedOrgId
    );
  }

  function getActiveOrganization() {
    return typeof UM.organization === 'function'
      ? UM.organization()
      : null;
  }

  function getActiveOrganizationId() {
    const organization = getActiveOrganization();

    return organization
      ? normalizeId(organization.id)
      : null;
  }

  function isCurrentRender(token, organizationId) {
    const expectedOrgId = normalizeId(organizationId);
    const activeOrgId = getActiveOrganizationId();

    return Boolean(
      token === activeMapToken &&
      expectedOrgId &&
      activeOrgId &&
      activeOrgId === expectedOrgId
    );
  }

  function isValidRender(token, organizationId, element) {
    return Boolean(
      element &&
      element.isConnected &&
      isCurrentRender(token, organizationId)
    );
  }

  /* =================================================
     3. IDENTIFIANTS STABLES
     ================================================= */

  function stableHash(value) {
    const text = String(value || '');

    let hash = 2166136261;

    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);

      hash = Math.imul(hash, 16777619);
    }

    return (hash >>> 0).toString(36);
  }

  function getStableRecordId(record, sourceKey, index) {
    const explicitId = firstValue(record, [
      'id',
      'uuid',
      '_id',
      'submission_id',
      '_uuid',
      '_submission_id'
    ]);

    if (explicitId !== null) {
      return String(sourceKey) + '-' + String(explicitId);
    }

    let serialized = '';

    try {
      serialized = JSON.stringify(record);
    } catch (error) {
      serialized = String(index);
    }

    const organizationId =
      getOrganizationId(record) || 'org';

    return (
      String(sourceKey) +
      '-' +
      stableHash(
        organizationId +
        '|' +
        String(index) +
        '|' +
        serialized
      )
    );
  }

  /* =================================================
     4. CHARGEMENT DES STYLES LEAFLET
     ================================================= */

  function loadMapStyles() {
    const existing = document.querySelector(
      'link[data-umeal-leaflet="true"]'
    );

    if (existing) {
      return;
    }

    const link = document.createElement('link');

    link.rel = 'stylesheet';
    link.href = LEAFLET_CSS;
    link.dataset.umealLeaflet = 'true';

    document.head.appendChild(link);
  }

  /* =================================================
     5. CHARGEMENT DE LEAFLET
     ================================================= */

  function loadLeaflet() {
    if (window.L) {
      return Promise.resolve(window.L);
    }

    if (leafletPromise) {
      return leafletPromise;
    }

    leafletPromise = new Promise(function (resolve, reject) {
      let script = document.querySelector(
        'script[data-umeal-leaflet="true"]'
      );

      function cleanupFailedScript() {
        if (script && script.parentNode) {
          script.remove();
        }

        leafletPromise = null;
      }

      function handleSuccess() {
        if (window.L) {
          if (script) {
            script.dataset.umealLoaded = 'true';
            script.dataset.umealFailed = 'false';
          }

          resolve(window.L);
          return;
        }

        cleanupFailedScript();

        reject(
          new Error('La bibliothèque Leaflet est indisponible.')
        );
      }

      function handleError() {
        if (script) {
          script.dataset.umealFailed = 'true';
        }

        leafletPromise = null;

        reject(
          new Error(
            'Impossible de charger Leaflet. Vérifiez votre connexion Internet.'
          )
        );
      }

      if (script) {
        if (script.dataset.umealFailed === 'true') {
          script.remove();
          script = null;
        } else if (script.dataset.umealLoaded === 'true' && window.L) {
          resolve(window.L);
          return;
        } else {
          script.addEventListener(
            'load',
            handleSuccess,
            { once: true }
          );

          script.addEventListener(
            'error',
            handleError,
            { once: true }
          );

          return;
        }
      }

      script = document.createElement('script');

      script.src = LEAFLET_JS;
      script.async = true;
      script.dataset.umealLeaflet = 'true';

      script.onload = handleSuccess;
      script.onerror = handleError;

      document.head.appendChild(script);
    });

    return leafletPromise;
  }

  /* =================================================
     6. STYLES DU MODULE
     ================================================= */

  function installMapStyles() {
    if (
      document.getElementById(
        'umeal-cartography-styles'
      )
    ) {
      return;
    }

    const style = document.createElement('style');

    style.id = 'umeal-cartography-styles';

    style.textContent = `
      .umeal-map-wrapper {
        width: 100%;
        margin-top: 18px;
      }

      .umeal-map-summary {
        display: grid;
        grid-template-columns:
          repeat(auto-fit, minmax(145px, 1fr));
        gap: 12px;
        margin-bottom: 18px;
      }

      .umeal-map-stat {
        padding: 16px;
        border-radius: 12px;
        background: #FFFFFF;
        border: 1px solid #E6EAE5;
        box-shadow: 0 2px 8px rgba(0,0,0,.04);
      }

      .umeal-map-stat small {
        display: block;
        color: #79502F;
        font-size: 12px;
        margin-bottom: 7px;
      }

      .umeal-map-stat strong {
        display: block;
        color: #356B35;
        font-size: 25px;
      }

      .umeal-map-panel {
        background: #FFFFFF;
        border: 1px solid #E5EAE4;
        border-radius: 14px;
        padding: 15px;
        margin-bottom: 18px;
      }

      .umeal-map-panel h3 {
        margin: 0 0 12px;
        color: #356B35;
      }

      .umeal-map-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: end;
        gap: 12px;
        margin: 15px 0;
      }

      .umeal-map-filter {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 190px;
        flex: 1;
      }

      .umeal-map-filter label {
        color: #555555;
        font-size: 12px;
        font-weight: 600;
      }

      .umeal-map-filter select {
        width: 100%;
        min-height: 42px;
        padding: 8px 10px;
        border: 1px solid #D8E0D7;
        border-radius: 8px;
        background: #FFFFFF;
        color: #333333;
      }

      .umeal-map-button {
        min-height: 42px;
        padding: 9px 15px;
        border: none;
        border-radius: 8px;
        background: #356B35;
        color: #FFFFFF;
        font-weight: 600;
        cursor: pointer;
      }

      .umeal-map-button:hover {
        background: #285428;
      }

      .umeal-map-button:focus-visible,
      .umeal-map-filter select:focus-visible {
        outline: 3px solid rgba(53,107,53,.25);
        outline-offset: 2px;
      }

      .umeal-map-button:disabled {
        opacity: .5;
        cursor: not-allowed;
      }

      .umeal-map-container {
        width: 100%;
        height: 500px;
        min-height: 350px;
        border-radius: 10px;
        overflow: hidden;
        background: #EAF0EA;
        z-index: 1;
      }

      .umeal-map-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 15px;
        margin-top: 14px;
        font-size: 12px;
        color: #555555;
      }

      .umeal-map-legend-item {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }

      .umeal-map-legend-dot {
        width: 12px;
        height: 12px;
        display: inline-block;
        border-radius: 50%;
        border: 2px solid #FFFFFF;
        box-shadow: 0 0 0 1px rgba(0,0,0,.15);
      }

      .umeal-map-note {
        padding: 12px 14px;
        margin-top: 12px;
        border-radius: 9px;
        background: #F5F8F4;
        color: #555555;
        font-size: 13px;
        line-height: 1.6;
      }

      .umeal-map-error {
        padding: 15px;
        border-radius: 9px;
        background: #FFF3F1;
        color: #713C45;
        line-height: 1.6;
      }

      .umeal-map-error p {
        margin: 0 0 12px;
      }

      .umeal-map-popup {
        min-width: 210px;
        max-width: 290px;
        line-height: 1.6;
      }

      .umeal-map-popup strong {
        color: #356B35;
        font-size: 14px;
      }

      .umeal-map-popup-line {
        margin-top: 3px;
        font-size: 12px;
        overflow-wrap: anywhere;
      }

      .umeal-map-popup-status {
        display: inline-block;
        margin-top: 7px;
        padding: 3px 8px;
        border-radius: 20px;
        font-size: 11px;
        font-weight: 700;
        color: #FFFFFF;
      }

      .umeal-map-marker {
        width: 30px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 3px solid #FFFFFF;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        box-shadow: 0 2px 7px rgba(0,0,0,.35);
      }

      .umeal-map-marker span {
        display: block;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #FFFFFF;
        transform: rotate(45deg);
      }

      .umeal-map-result-count {
        color: #356B35;
        font-size: 13px;
        font-weight: 600;
        margin-left: auto;
        align-self: center;
      }

      .umeal-map-empty {
        padding: 16px;
        text-align: center;
        color: #666666;
        background: #F7F9F6;
        border-radius: 9px;
        font-size: 13px;
      }

      .umeal-map-source-status {
        margin-top: 12px;
        padding: 10px 12px;
        background: #F7F9F6;
        border-radius: 8px;
        color: #666666;
        font-size: 12px;
        line-height: 1.6;
      }

      @media (max-width: 600px) {
        .umeal-map-container {
          height: 390px;
          min-height: 300px;
        }

        .umeal-map-panel {
          padding: 10px;
        }

        .umeal-map-toolbar {
          align-items: stretch;
        }

        .umeal-map-button {
          width: 100%;
        }

        .umeal-map-result-count {
          width: 100%;
          margin-left: 0;
        }
      }
    `;

    document.head.appendChild(style);
  }

  /* =================================================
     7. EXTRACTION ET VALIDATION GPS
     ================================================= */

  function validateCoordinates(latitude, longitude) {
    if (
      latitude === null ||
      latitude === undefined ||
      longitude === null ||
      longitude === undefined ||
      String(latitude).trim() === '' ||
      String(longitude).trim() === ''
    ) {
      return null;
    }

    const lat = Number(latitude);
    const lng = Number(longitude);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng)
    ) {
      return null;
    }

    if (
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return null;
    }

    if (lat === 0 && lng === 0) {
      return null;
    }

    return [lat, lng];
  }

  function parseCoordinateValue(value, key) {
    if (value === null || value === undefined) {
      return null;
    }

    if (Array.isArray(value)) {
      if (value.length < 2) {
        return null;
      }

      if (
        String(key || '').toLowerCase().includes('geojson')
      ) {
        return validateCoordinates(value[1], value[0]);
      }

      return validateCoordinates(value[0], value[1]);
    }

    if (typeof value === 'object') {
      const latitude =
        value.latitude ??
        value.lat ??
        value.latitud ??
        value.y;

      const longitude =
        value.longitude ??
        value.lng ??
        value.lon ??
        value.long ??
        value.x;

      if (
        latitude !== undefined &&
        longitude !== undefined
      ) {
        return validateCoordinates(latitude, longitude);
      }

      if (
        value.coordinates &&
        Array.isArray(value.coordinates)
      ) {
        return validateCoordinates(
          value.coordinates[1],
          value.coordinates[0]
        );
      }

      return null;
    }

    if (typeof value === 'string') {
      const normalized = value.trim();

      if (!normalized) {
        return null;
      }

      const parts = normalized
        .replace(/;/g, ' ')
        .replace(/,/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

      if (parts.length < 2) {
        return null;
      }

      return validateCoordinates(parts[0], parts[1]);
    }

    return null;
  }

  function findCoordinates(record, visited) {
    if (!record || typeof record !== 'object') {
      return null;
    }

    const seen = visited || new WeakSet();

    if (seen.has(record)) {
      return null;
    }

    seen.add(record);

    /*
     * 1. Coordonnées directement sur l'enregistrement.
     */
    const direct = validateCoordinates(
      record.latitude ??
      record.lat,
      record.longitude ??
      record.lng ??
      record.lon ??
      record.long
    );

    if (direct) {
      return direct;
    }

    /*
     * 2. Champs GPS connus.
     */
    const directGeoFields = [
      'geopoint',
      'geo_point',
      'gps',
      'coordinates',
      'coordinate',
      'position',
      'location_gps',
      'gps_location',
      'point_gps',
      'localisation_gps',
      'coordonnees_gps',
      'geojson'
    ];

    for (const field of directGeoFields) {
      if (record[field] !== undefined) {
        const parsed = parseCoordinateValue(
          record[field],
          field
        );

        if (parsed) {
          return parsed;
        }
      }
    }

    /*
     * 3. Structures imbriquées courantes.
     */
    const nestedFields = [
      'data',
      'answers',
      'payload',
      'metadata',
      'fields',
      'values',
      'response',
      'submission',
      'form_data',
      'geolocation',
      'location',
      'gps_data',
      'attributes'
    ];

    for (const field of nestedFields) {
      const nested = record[field];

      if (
        nested &&
        typeof nested === 'object'
      ) {
        const found = findCoordinates(nested, seen);

        if (found) {
          return found;
        }
      }
    }

    /*
     * 4. Champs personnalisés Kobo.
     */
    for (const key of Object.keys(record)) {
      const normalizedKey = normalizeText(key);

      const isGeoField =
        normalizedKey.includes('geopoint') ||
        normalizedKey.includes('geo_point') ||
        normalizedKey.includes('gps') ||
        normalizedKey.includes('coordonnees') ||
        normalizedKey.includes('coordinates') ||
        normalizedKey.includes('localisation_gps') ||
        normalizedKey.includes('position_gps');

      if (!isGeoField) {
        continue;
      }

      const parsed = parseCoordinateValue(
        record[key],
        normalizedKey
      );

      if (parsed) {
        return parsed;
      }
    }

    /*
     * 5. Recherche limitée dans les tableaux d'objets.
     */
    for (const field of nestedFields) {
      const nested = record[field];

      if (!Array.isArray(nested)) {
        continue;
      }

      for (const item of nested) {
        if (!item || typeof item !== 'object') {
          continue;
        }

        const found = findCoordinates(item, seen);

        if (found) {
          return found;
        }
      }
    }

    return null;
  }

  /* =================================================
     8. NORMALISATION DES SOURCES
     ================================================= */

  function getSourceDefinition(sourceKey) {
    return SOURCE_DEFINITIONS.find(function (source) {
      return source.key === sourceKey;
    }) || null;
  }

  function getRecordTitle(record, source) {
    const value = firstValue(
      record,
      source.titleFields
    );

    if (value !== null) {
      return String(value);
    }

    if (record.id) {
      return source.singular + ' #' +
        String(record.id).slice(0, 8);
    }

    return source.singular + ' sans nom';
  }

  function getRecordLocation(record) {
    return [
      record.locality,
      record.localite,
      record.site,
      record.commune,
      record.sub_prefecture,
      record.prefecture,
      record.region
    ].filter(function (value) {
      return (
        value !== null &&
        value !== undefined &&
        String(value).trim() !== ''
      );
    }).map(String).join(' · ');
  }

  function normalizeFeature(
    record,
    source,
    organizationId,
    index
  ) {
    if (
      !record ||
      typeof record !== 'object' ||
      !belongsToOrganization(record, organizationId)
    ) {
      return null;
    }

    const coordinates = findCoordinates(record);

    if (!coordinates) {
      return null;
    }

    const status = getRecordStatus(record);

    return {
      id: getStableRecordId(
        record,
        source.key,
        index
      ),

      sourceKey: source.key,
      sourceLabel: source.label,
      sourceColor: source.color,

      title: getRecordTitle(record, source),

      code: firstValue(record, [
        'code',
        'project_code',
        'beneficiary_code',
        'group_code',
        'activity_code',
        'reference'
      ]),

      status: status,
      statusLabel: getStatusLabel(status),

      coordinates: coordinates,

      location: getRecordLocation(record),

      region: record.region || null,
      prefecture: record.prefecture || null,

      locality:
        record.locality ||
        record.localite ||
        record.site ||
        null,

      date:
        record.date ||
        record.activity_date ||
        record.mission_date ||
        record.created_at ||
        record.createdAt ||
        null,

      record: record
    };
  }

  /* =================================================
     9. CHARGEMENT INDÉPENDANT DES SOURCES
     ================================================= */

  async function loadSource(source, organizationId) {
    if (
      !source ||
      !source.key ||
      typeof UM.all !== 'function'
    ) {
      return {
        source: source ? source.key : 'inconnue',
        rows: [],
        error: 'Moteur de données indisponible.',
        cancelled: false
      };
    }

    const expectedOrgId = normalizeId(organizationId);

    if (
      !expectedOrgId ||
      getActiveOrganizationId() !== expectedOrgId
    ) {
      return {
        source: source.key,
        rows: [],
        error: null,
        cancelled: true
      };
    }

    try {
      const rows = await UM.all(source.key);

      /*
       * Vérification après le chargement asynchrone.
       * Une organisation différente invalide le résultat.
       */
      if (
        getActiveOrganizationId() !== expectedOrgId
      ) {
        return {
          source: source.key,
          rows: [],
          error: null,
          cancelled: true
        };
      }

      const safeRows = Array.isArray(rows)
        ? rows.filter(function (record) {
            return belongsToOrganization(
              record,
              expectedOrgId
            );
          })
        : [];

      return {
        source: source.key,
        rows: safeRows,
        error: null,
        cancelled: false
      };

    } catch (error) {
      if (
        getActiveOrganizationId() !== expectedOrgId
      ) {
        return {
          source: source.key,
          rows: [],
          error: null,
          cancelled: true
        };
      }

      return {
        source: source.key,
        rows: [],
        error: error && error.message
          ? error.message
          : 'Source indisponible.',
        cancelled: false
      };
    }
  }

  async function loadAllSources(organizationId) {
    const expectedOrgId = normalizeId(organizationId);

    if (
      !expectedOrgId ||
      getActiveOrganizationId() !== expectedOrgId
    ) {
      return {
        features: [],
        sourceStats: {},
        errors: [],
        cancelled: true
      };
    }

    const results = await Promise.all(
      SOURCE_DEFINITIONS
        .filter(function (source) {
          return source.enabled;
        })
        .map(function (source) {
          return loadSource(source, expectedOrgId);
        })
    );

    /*
     * Ne jamais assembler des résultats provenant
     * de deux organisations différentes.
     */
    if (
      getActiveOrganizationId() !== expectedOrgId ||
      results.some(function (result) {
        return result.cancelled;
      })
    ) {
      return {
        features: [],
        sourceStats: {},
        errors: [],
        cancelled: true
      };
    }

    const features = [];
    const sourceStats = {};
    const errors = [];

    results.forEach(function (result) {
      const source = getSourceDefinition(result.source);

      if (!source) {
        return;
      }

      let locatedCount = 0;

      result.rows.forEach(function (record, index) {
        if (
          getActiveOrganizationId() !== expectedOrgId
        ) {
          return;
        }

        const feature = normalizeFeature(
          record,
          source,
          expectedOrgId,
          index
        );

        if (feature) {
          features.push(feature);
          locatedCount++;
        }
      });

      sourceStats[source.key] = {
        label: source.label,
        total: result.rows.length,
        located: locatedCount,
        color: source.color
      };

      if (result.error) {
        errors.push(
          source.label + ' : ' + result.error
        );
      }
    });

    if (
      getActiveOrganizationId() !== expectedOrgId
    ) {
      return {
        features: [],
        sourceStats: {},
        errors: [],
        cancelled: true
      };
    }

    return {
      features: features,
      sourceStats: sourceStats,
      errors: errors,
      cancelled: false
    };
  }

  /* =================================================
     10. STATISTIQUES
     ================================================= */

  function mapStat(label, value) {
    const box = document.createElement('div');

    box.className = 'umeal-map-stat';

    const title = document.createElement('small');
    title.textContent = label;

    const number = document.createElement('strong');
    number.textContent = String(value);

    box.append(title, number);

    return box;
  }

  /* =================================================
     11. FICHE POPUP
     ================================================= */

  function createFeaturePopup(feature) {
    const wrapper = document.createElement('div');

    wrapper.className = 'umeal-map-popup';

    const title = document.createElement('strong');
    title.textContent = safeValue(feature.title);

    const source = document.createElement('div');

    source.className = 'umeal-map-popup-line';
    source.textContent = 'Source : ' + feature.sourceLabel;

    const code = document.createElement('div');

    code.className = 'umeal-map-popup-line';
    code.textContent = 'Code : ' + safeValue(feature.code);

    const region = document.createElement('div');

    region.className = 'umeal-map-popup-line';
    region.textContent = 'Région : ' +
      safeValue(feature.region);

    const prefecture = document.createElement('div');

    prefecture.className = 'umeal-map-popup-line';
    prefecture.textContent = 'Préfecture : ' +
      safeValue(feature.prefecture);

    const locality = document.createElement('div');

    locality.className = 'umeal-map-popup-line';
    locality.textContent = 'Localité : ' +
      safeValue(feature.locality || feature.location);

    const date = document.createElement('div');

    date.className = 'umeal-map-popup-line';
    date.textContent = 'Date : ' +
      safeValue(feature.date);

    const status = document.createElement('span');

    status.className = 'umeal-map-popup-status';
    status.textContent = feature.statusLabel;

    status.style.backgroundColor =
      getStatusColor(feature.status);

    wrapper.append(
      title,
      source,
      code,
      region,
      prefecture,
      locality,
      date,
      status
    );

    return wrapper;
  }

  /* =================================================
     12. MARQUEURS
     ================================================= */

  function createFeatureIcon(L, feature) {
    const marker = document.createElement('div');

    marker.className = 'umeal-map-marker';

    const statusColor = STATUS_COLORS[feature.status];

    marker.style.backgroundColor =
      statusColor || feature.sourceColor;

    const center = document.createElement('span');

    marker.appendChild(center);

    return L.divIcon({
      className: '',
      html: marker.outerHTML,
      iconSize: [30, 38],
      iconAnchor: [15, 36],
      popupAnchor: [0, -34]
    });
  }

  /* =================================================
     13. LÉGENDE
     ================================================= */

  function createLegendItem(label, color) {
    const item = document.createElement('span');

    item.className = 'umeal-map-legend-item';

    const dot = document.createElement('span');

    dot.className = 'umeal-map-legend-dot';
    dot.style.backgroundColor = color;

    const text = document.createElement('span');
    text.textContent = label;

    item.append(dot, text);

    return item;
  }

  function createLegend(container) {
    const legend = document.createElement('div');

    legend.className = 'umeal-map-legend';

    SOURCE_DEFINITIONS.forEach(function (source) {
      legend.appendChild(
        createLegendItem(
          source.label,
          source.color
        )
      );
    });

    container.appendChild(legend);
  }

  /* =================================================
     14. FILTRES
     ================================================= */

  function buildSelectFilter(labelText, ariaLabel, options) {
    const wrapper = document.createElement('div');

    wrapper.className = 'umeal-map-filter';

    const label = document.createElement('label');
    label.textContent = labelText;

    const select = document.createElement('select');

    select.setAttribute('aria-label', ariaLabel);

    options.forEach(function (item) {
      const option = document.createElement('option');

      option.value = item.value;
      option.textContent = item.label;

      select.appendChild(option);
    });

    wrapper.append(label, select);

    return {
      wrapper: wrapper,
      select: select
    };
  }

  function buildSourceFilter() {
    const options = [
      {
        value: '',
        label: 'Toutes les sources'
      }
    ];

    SOURCE_DEFINITIONS.forEach(function (source) {
      options.push({
        value: source.key,
        label: source.label
      });
    });

    return buildSelectFilter(
      'Filtrer par source',
      'Filtrer les données par source',
      options
    );
  }

  function buildStatusFilter(features) {
    const statuses = Array.from(
      new Set(
        features.map(function (feature) {
          return feature.status;
        })
      )
    ).sort();

    const options = [
      {
        value: '',
        label: 'Tous les statuts'
      }
    ];

    statuses.forEach(function (status) {
      options.push({
        value: status,
        label: getStatusLabel(status)
      });
    });

    return buildSelectFilter(
      'Filtrer par statut',
      'Filtrer les données par statut',
      options
    );
  }

  /* =================================================
     15. OUTILS DE CARTE
     ================================================= */

  function fitMapToMarkers(map, markerLayer) {
    const layers = markerLayer.getLayers();

    if (layers.length > 0) {
      map.fitBounds(
        markerLayer.getBounds().pad(0.20),
        {
          maxZoom: 10
        }
      );
    } else {
      map.setView(RCA_CENTER, MAP_ZOOM);
    }
  }

  function removeMapInstance(map) {
    if (!map) {
      return;
    }

    try {
      map.remove();
    } catch (error) {
      console.warn(
        'U-MEAL PRO : nettoyage de la carte.',
        error
      );
    }

    if (activeMap === map) {
      activeMap = null;
    }
  }

  function removeActiveMap() {
    if (!activeMap) {
      return;
    }

    removeMapInstance(activeMap);
  }

  /* =================================================
     16. CONSTRUCTION DE LA CARTE
     ================================================= */

  async function renderInteractiveMap(
    container,
    features,
    sourceFilter,
    statusFilter,
    resultCount,
    fitButton,
    renderToken,
    organizationId
  ) {
    loadMapStyles();
    installMapStyles();

    const mapContainer = document.createElement('div');

    mapContainer.className = 'umeal-map-container';

    mapContainer.id =
      'umeal-map-' + (++mapSequence);

    container.appendChild(mapContainer);

    let initializationSequence = 0;
    let initializedMap = null;

    async function initializeMap() {
      const attemptId = ++initializationSequence;

      if (
        !isValidRender(
          renderToken,
          organizationId,
          mapContainer
        )
      ) {
        return;
      }

      mapContainer.innerHTML = '';

      const loadingMessage = document.createElement('div');

      loadingMessage.style.padding = '20px';
      loadingMessage.style.textAlign = 'center';
      loadingMessage.style.color = COLORS.green;

      loadingMessage.textContent =
        'Chargement de la carte interactive...';

      mapContainer.appendChild(loadingMessage);

      let createdMap = null;

      try {
        const L = await loadLeaflet();

        /*
         * Vérifie que cette tentative est toujours
         * la dernière demande d'initialisation.
         */
        if (
          attemptId !== initializationSequence ||
          !isValidRender(
            renderToken,
            organizationId,
            mapContainer
          )
        ) {
          return;
        }

        if (initializedMap) {
          removeMapInstance(initializedMap);
          initializedMap = null;
        }

        if (
          activeMap &&
          activeMap.getContainer &&
          activeMap.getContainer() === mapContainer
        ) {
          removeActiveMap();
        }

        mapContainer.innerHTML = '';

        createdMap = L.map(mapContainer, {
          center: RCA_CENTER,
          zoom: MAP_ZOOM,
          minZoom: 4,
          maxZoom: 18,
          scrollWheelZoom: true
        });

        /*
         * Une autre initialisation peut avoir commencé
         * pendant la création de la carte.
         */
        if (
          attemptId !== initializationSequence ||
          !isValidRender(
            renderToken,
            organizationId,
            mapContainer
          )
        ) {
          removeMapInstance(createdMap);
          return;
        }

        activeMap = createdMap;
        initializedMap = createdMap;

        const map = createdMap;

        L.tileLayer(
          'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
          {
            maxZoom: 19,
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>'
          }
        ).addTo(map);

        const markerLayer =
          L.featureGroup().addTo(map);

        function isMapCurrent() {
          return Boolean(
            attemptId === initializationSequence &&
            initializedMap === map &&
            activeMap === map &&
            isValidRender(
              renderToken,
              organizationId,
              mapContainer
            )
          );
        }

        function getVisibleFeatures() {
          const selectedSource = sourceFilter.value;
          const selectedStatus = statusFilter.value;

          return features.filter(function (feature) {
            if (
              selectedSource &&
              feature.sourceKey !== selectedSource
            ) {
              return false;
            }

            if (
              selectedStatus &&
              feature.status !== selectedStatus
            ) {
              return false;
            }

            return true;
          });
        }

        function updateMarkers() {
          if (!isMapCurrent()) {
            return;
          }

          markerLayer.clearLayers();

          const visibleFeatures = getVisibleFeatures();

          visibleFeatures.forEach(function (feature) {
            const marker = L.marker(
              feature.coordinates,
              {
                icon: createFeatureIcon(L, feature),
                title: safeValue(feature.title),
                alt: feature.sourceLabel + ' : ' +
                  safeValue(feature.title)
              }
            );

            marker.bindPopup(
              createFeaturePopup(feature)
            );

            marker.addTo(markerLayer);
          });

          resultCount.textContent =
            visibleFeatures.length +
            ' élément(s) affiché(s) sur la carte';

          fitButton.disabled =
            visibleFeatures.length === 0;

          fitMapToMarkers(map, markerLayer);
        }

        sourceFilter.addEventListener(
          'change',
          updateMarkers
        );

        statusFilter.addEventListener(
          'change',
          updateMarkers
        );

        fitButton.addEventListener(
          'click',
          function () {
            if (!isMapCurrent()) {
              return;
            }

            fitMapToMarkers(map, markerLayer);
          }
        );

        updateMarkers();

        requestAnimationFrame(function () {
          if (isMapCurrent()) {
            map.invalidateSize();
          }
        });

      } catch (error) {
        console.error(
          'U-MEAL PRO - Cartographie :',
          error
        );

        if (
          attemptId !== initializationSequence ||
          !isValidRender(
            renderToken,
            organizationId,
            mapContainer
          )
        ) {
          removeMapInstance(createdMap);
          return;
        }

        if (createdMap) {
          removeMapInstance(createdMap);
        }

        if (initializedMap === createdMap) {
          initializedMap = null;
        }

        mapContainer.innerHTML = '';

        const errorBox = document.createElement('div');

        errorBox.className = 'umeal-map-error';

        const message = document.createElement('p');

        message.textContent =
          'La carte interactive ne peut pas être chargée. ' +
          'Vérifiez votre connexion Internet puis réessayez.';

        const retryButton =
          document.createElement('button');

        retryButton.type = 'button';
        retryButton.className = 'umeal-map-button';
        retryButton.textContent = 'Réessayer';

        retryButton.addEventListener(
          'click',
          function () {
            if (
              !isValidRender(
                renderToken,
                organizationId,
                mapContainer
              )
            ) {
              return;
            }

            retryButton.disabled = true;
            retryButton.textContent =
              'Nouvelle tentative...';

            initializeMap();
          }
        );

        errorBox.append(message, retryButton);

        mapContainer.appendChild(errorBox);
      }
    }

    await initializeMap();
  }

  /* =================================================
     17. STATISTIQUES PAR SOURCE
     ================================================= */

  function createSourceStatistics(sourceStats) {
    const wrapper = document.createElement('div');

    wrapper.className = 'umeal-map-note';

    const title = document.createElement('strong');

    title.textContent =
      'Disponibilité des données géographiques';

    wrapper.appendChild(title);

    const list = document.createElement('div');

    list.style.marginTop = '8px';

    SOURCE_DEFINITIONS.forEach(function (source) {
      const stats = sourceStats[source.key];

      const line = document.createElement('div');

      line.textContent = source.label + ' : ' +
        (stats ? stats.located : 0) +
        ' position(s) GPS sur ' +
        (stats ? stats.total : 0) +
        ' enregistrement(s)';

      list.appendChild(line);
    });

    wrapper.appendChild(list);

    return wrapper;
  }

  /* =================================================
     18. MODULE CARTOGRAPHIE
     ================================================= */

  UM.pages.cartographie = {
    title: 'Cartographie',

    async render(container) {
      const renderToken = ++activeMapToken;

      removeActiveMap();

      container.innerHTML = '';

      loadMapStyles();
      installMapStyles();

      const heading = document.createElement('div');

      heading.className = 'page-heading';

      const title = document.createElement('h2');

      title.textContent =
        'Cartographie des interventions';

      const description = document.createElement('p');

      description.textContent =
        'Visualisation géographique des projets, bénéficiaires, activités, groupements, missions, distributions et enregistrements de votre organisation.';

      heading.append(title, description);

      container.appendChild(heading);

      const loading = document.createElement('div');

      loading.className = 'card';

      loading.textContent =
        'Chargement des données géographiques...';

      container.appendChild(loading);

      try {
        const organization = getActiveOrganization();

        const organizationId = organization
          ? normalizeId(organization.id)
          : null;

        if (!organizationId) {
          loading.textContent =
            'Sélectionnez une organisation pour consulter sa cartographie.';

          return;
        }

        const result = await loadAllSources(organizationId);

        if (
          !isValidRender(
            renderToken,
            organizationId,
            loading
          )
        ) {
          return;
        }

        if (result.cancelled) {
          loading.textContent =
            'Le chargement a été interrompu car l’organisation active a changé.';

          return;
        }

        loading.remove();

        const features = result.features;
        const sourceStats = result.sourceStats;

        const totalRecords = Object.keys(sourceStats)
          .reduce(function (total, key) {
            return total + sourceStats[key].total;
          }, 0);

        const summary = document.createElement('div');

        summary.className = 'umeal-map-summary';

        summary.append(
          mapStat(
            'Sources consultées',
            Object.keys(sourceStats).length
          ),

          mapStat(
            'Enregistrements accessibles',
            totalRecords
          ),

          mapStat(
            'Positions GPS valides',
            features.length
          ),

          mapStat(
            'Données sans GPS exploitable',
            Math.max(0, totalRecords - features.length)
          )
        );

        container.appendChild(summary);

        const panel = document.createElement('section');

        panel.className = 'umeal-map-panel';

        const mapTitle = document.createElement('h3');

        mapTitle.textContent =
          'Carte interactive des interventions';

        panel.appendChild(mapTitle);

        const note = document.createElement('div');

        note.className = 'umeal-map-note';

        if (features.length > 0) {
          note.textContent =
            features.length +
            ' élément(s) possèdent des coordonnées GPS valides. ' +
            'Les marqueurs représentent uniquement les positions réellement enregistrées dans les sources accessibles.';
        } else {
          note.textContent =
            'Aucune position GPS exploitable n’a été trouvée dans les sources consultées. ' +
            'La carte sera centrée sur la République centrafricaine. ' +
            'Aucune position fictive ne sera affichée.';
        }

        panel.appendChild(note);

        panel.appendChild(
          createSourceStatistics(sourceStats)
        );

        const toolbar = document.createElement('div');

        toolbar.className = 'umeal-map-toolbar';

        const sourceFilter = buildSourceFilter();

        const statusFilter = buildStatusFilter(features);

        const fitButton =
          document.createElement('button');

        fitButton.type = 'button';
        fitButton.className = 'umeal-map-button';

        fitButton.textContent =
          'Recentrer la carte';

        fitButton.disabled = features.length === 0;

        const resultCount =
          document.createElement('span');

        resultCount.className =
          'umeal-map-result-count';

        resultCount.textContent =
          features.length +
          ' élément(s) géolocalisé(s)';

        toolbar.append(
          sourceFilter.wrapper,
          statusFilter.wrapper,
          fitButton,
          resultCount
        );

        panel.appendChild(toolbar);

        createLegend(panel);

        container.appendChild(panel);

        const mapSection =
          document.createElement('section');

        mapSection.className =
          'umeal-map-wrapper';

        container.appendChild(mapSection);

        if (result.errors.length > 0) {
          const warning = document.createElement('div');

          warning.className = 'umeal-map-source-status';

          warning.textContent =
            'Certaines sources n’ont pas pu être consultées : ' +
            result.errors.join(' | ');

          container.appendChild(warning);
        }

        await renderInteractiveMap(
          mapSection,
          features,
          sourceFilter.select,
          statusFilter.select,
          resultCount,
          fitButton,
          renderToken,
          organizationId
        );

        if (
          !isValidRender(
            renderToken,
            organizationId,
            container
          )
        ) {
          return;
        }

        const source = document.createElement('small');

        source.style.display = 'block';
        source.style.marginTop = '10px';
        source.style.color = '#777777';

        source.textContent =
          'Fond cartographique : OpenStreetMap. ' +
          'Données : magasins accessibles dans U-MEAL PRO pour l’organisation active. ' +
          'Les données sans organisation identifiable ou sans coordonnées GPS valides sont exclues.';

        container.appendChild(source);

        console.info(
          'U-MEAL PRO : cartographie multi-sources v' +
          VERSION +
          ' chargée.'
        );

      } catch (error) {
        console.error(
          'U-MEAL PRO - Erreur cartographique :',
          error
        );

        /*
         * Ne jamais afficher une erreur provenant
         * d'un ancien chargement dans une nouvelle page.
         */
        if (
          !loading.isConnected ||
          renderToken !== activeMapToken
        ) {
          return;
        }

        const currentOrganizationId =
          getActiveOrganizationId();

        if (
          !currentOrganizationId ||
          currentOrganizationId !==
            normalizeId(
              getActiveOrganizationId()
            )
        ) {
          loading.className = 'umeal-map-error';

          loading.textContent =
            'L’organisation active a changé. Rechargez la cartographie.';

          return;
        }

        loading.className = 'umeal-map-error';

        loading.innerHTML = '';

        const message = document.createElement('p');

        message.textContent =
          'Impossible de charger les données cartographiques. ' +
          'Vérifiez l’organisation active et réessayez.';

        const retryButton =
          document.createElement('button');

        retryButton.type = 'button';
        retryButton.className = 'umeal-map-button';
        retryButton.textContent = 'Recharger les données';

        retryButton.addEventListener(
          'click',
          function () {
            if (
              !loading.isConnected ||
              renderToken !== activeMapToken
            ) {
              return;
            }

            UM.pages.cartographie.render(container);
          }
        );

        loading.append(message, retryButton);
      }
    }
  };

  console.log(
    'U-MEAL PRO : module cartographique multi-sources v' +
    VERSION +
    ' préparé.'
  );

})();
