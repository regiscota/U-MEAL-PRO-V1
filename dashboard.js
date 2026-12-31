


/* =========================================================
   U-MEAL PRO V1
   TABLEAU DE BORD PROFESSIONNEL MEAL
   VERSION 1.4.1

   Compatible :
   - core.js 7.3.7+
   - app.js 3.4.1+
   - pages.js 5.1+
   - Supabase Auth / PostgreSQL

   CORRECTIONS V1.4.1 :
   - Suppression de la dépendance inexistante UM.all()
   - Lecture directe et sécurisée via Supabase
   - Filtrage organisationnel côté serveur
   - Pagination des résultats
   - Protection contre les changements d'organisation
   - Protection contre les chargements concurrents
   - Conservation des KPI, graphiques, tableaux et raccourcis
   - Conservation des filtres et de la couverture géographique
   - Correction de la gestion des erreurs de lecture
   - Actualisation des données depuis Supabase
   - Adaptation ordinateur et téléphone
   ========================================================= */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM || !UM.pages) {
    throw new Error(
      'U-MEAL PRO : pages.js doit être chargé avant dashboard.js.'
    );
  }

  const VERSION = '1.4.1';
  const PAGE_SIZE = 1000;

  const COLORS = {
    green: '#356B35',
    brown: '#79502F',
    burgundy: '#713C45',
    white: '#FFFFFF',
    light: '#F4F7F4',
    border: '#E4EAE4',
    text: '#29352D',
    muted: '#718071',
    blue: '#3976A8',
    orange: '#C18436'
  };

  const STYLE_ID = 'umeal-dashboard-style-v141';

  const STORES = [
    'projects',
    'beneficiaries',
    'activities',
    'indicators'
  ];

  let dashboardData = {
    projects: [],
    beneficiaries: [],
    activities: [],
    indicators: []
  };

  let dashboardLoadErrors = [];

  let dashboardOrganizationId = null;
  let dashboardOrganization = null;

  let activeFilters = {
    project: 'all',
    region: 'all',
    from: '',
    to: ''
  };

  let renderToken = 0;
  let loadSequence = 0;

  /* =====================================================
     1. OUTILS GENERAUX
     ===================================================== */

  function element(tag, attributes, children) {
    const node = document.createElement(tag);

    Object.entries(attributes || {}).forEach(([key, value]) => {
      if (key === 'className') {
        node.className = value;

      } else if (key === 'textContent') {
        node.textContent = value;

      } else if (
        key.startsWith('on') &&
        typeof value === 'function'
      ) {
        node.addEventListener(
          key.slice(2).toLowerCase(),
          value
        );

      } else if (
        value !== null &&
        value !== undefined
      ) {
        node.setAttribute(key, String(value));
      }
    });

    (children || []).forEach(child => {
      if (child instanceof Node) {
        node.appendChild(child);

      } else if (
        child !== null &&
        child !== undefined
      ) {
        node.appendChild(
          document.createTextNode(String(child))
        );
      }
    });

    return node;
  }

  function text(value, fallback) {
    if (
      value === null ||
      value === undefined ||
      value === ''
    ) {
      return fallback || 'Non renseigné';
    }

    return String(value);
  }

  function number(value) {
    return new Intl.NumberFormat('fr-FR').format(
      Number(value) || 0
    );
  }

  function normalizeId(value) {
    if (
      value === null ||
      value === undefined ||
      value === ''
    ) {
      return null;
    }

    return String(value).trim();
  }

  function sameId(a, b) {
    const first = normalizeId(a);
    const second = normalizeId(b);

    return (
      first !== null &&
      second !== null &&
      first === second
    );
  }

  function getActiveOrganization() {
    if (typeof UM.organization !== 'function') {
      return null;
    }

    try {
      return UM.organization() || null;

    } catch (error) {
      console.error(
        'U-MEAL PRO : impossible de récupérer l’organisation active.',
        error
      );

      return null;
    }
  }

  function getActiveOrganizationId() {
    const organization = getActiveOrganization();

    return organization
      ? normalizeId(organization.id)
      : null;
  }

  function isSameActiveOrganization(organizationId) {
    return sameId(
      getActiveOrganizationId(),
      organizationId
    );
  }

  function getSupabaseClient() {
    const candidates = [
      () => typeof UM.getClient === 'function'
        ? UM.getClient()
        : null,

      () => typeof UM.getSupabase === 'function'
        ? UM.getSupabase()
        : null,

      () => typeof UM.supabase === 'function'
        ? UM.supabase()
        : UM.supabase
    ];

    for (const getCandidate of candidates) {
      try {
        const client = getCandidate();

        if (
          client &&
          typeof client.from === 'function'
        ) {
          return client;
        }

      } catch (error) {
        console.warn(
          'U-MEAL PRO : client Supabase indisponible via une méthode.',
          error
        );
      }
    }

    throw new Error(
      'Client Supabase indisponible. Vérifiez core.js et la connexion.'
    );
  }

  function dateValue(row) {
    return (
      row.start_date ||
      row.startDate ||
      row.activity_date ||
      row.activityDate ||
      row.measurement_date ||
      row.date ||
      row.created_at ||
      row.createdAt ||
      ''
    );
  }

  function rowOrganizationId(row) {
    if (!row || typeof row !== 'object') {
      return null;
    }

    return (
      row.organization_id ??
      row.organizationId ??
      row.orgId ??
      null
    );
  }

  function rowProjectId(row) {
    if (!row || typeof row !== 'object') {
      return null;
    }

    return (
      row.project_id ??
      row.projectId ??
      null
    );
  }

  function rowRegion(row) {
    return (
      row.region ||
      row.prefecture ||
      row.sub_prefecture ||
      row.locality ||
      row.localite ||
      ''
    );
  }

  function belongsToOrganization(row, organizationId) {
    return sameId(
      rowOrganizationId(row),
      organizationId
    );
  }

  function formatDate(value) {
    if (!value) {
      return 'Date non renseignée';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Date non renseignée';
    }

    return new Intl.DateTimeFormat('fr-FR').format(date);
  }

  function uniqueValues(values) {
    return [...new Set(
      values
        .filter(value =>
          value !== null &&
          value !== undefined &&
          value !== ''
        )
        .map(value => String(value).trim())
        .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, 'fr'));
  }

  function resetFilters() {
    activeFilters = {
      project: 'all',
      region: 'all',
      from: '',
      to: ''
    };
  }

  function clearDashboardCache() {
    dashboardData = {
      projects: [],
      beneficiaries: [],
      activities: [],
      indicators: []
    };

    dashboardLoadErrors = [];

    dashboardOrganizationId = null;
    dashboardOrganization = null;

    resetFilters();
  }

  function getDateFilterError() {
    if (
      activeFilters.from &&
      activeFilters.to &&
      activeFilters.from > activeFilters.to
    ) {
      return 'La date de début doit être antérieure ou égale à la date de fin.';
    }

    return '';
  }

  function notify(message, type) {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type || 'warning');
    } else {
      console.warn('U-MEAL PRO : ' + message);
    }
  }

  /* =====================================================
     2. IDENTITE VISUELLE
     ===================================================== */

  function addStyles() {
    if (document.getElementById(STYLE_ID)) {
      return;
    }

    const style = document.createElement('style');
    style.id = STYLE_ID;

    style.textContent = `
      .um-dash {
        color: ${COLORS.text};
        width: 100%;
      }

      .um-dash * {
        box-sizing: border-box;
      }

      .um-dash-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 22px;
      }

      .um-dash-header h2 {
        color: ${COLORS.green};
        margin: 0 0 7px;
        font-size: 25px;
      }

      .um-dash-header p {
        color: ${COLORS.muted};
        margin: 0;
        line-height: 1.6;
      }

      .um-dash-filters {
        display: grid;
        grid-template-columns:
          repeat(4, minmax(140px, 1fr)) auto;
        gap: 12px;
        background: ${COLORS.white};
        border: 1px solid ${COLORS.border};
        border-radius: 13px;
        padding: 16px;
        margin-bottom: 20px;
      }

      .um-dash-field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
      }

      .um-dash-field label {
        font-size: 11px;
        font-weight: 700;
        color: ${COLORS.muted};
      }

      .um-dash-field select,
      .um-dash-field input {
        width: 100%;
        min-width: 0;
        padding: 10px;
        border: 1px solid ${COLORS.border};
        border-radius: 8px;
        background: #FFFFFF;
        color: ${COLORS.text};
        font-size: 12px;
      }

      .um-dash-field select:focus,
      .um-dash-field input:focus {
        outline: 2px solid rgba(53,107,53,.18);
        border-color: ${COLORS.green};
      }

      .um-dash-reset {
        align-self: end;
        border: 0;
        border-radius: 8px;
        background: ${COLORS.green};
        color: white;
        padding: 11px 14px;
        cursor: pointer;
        font-size: 12px;
        font-weight: 700;
      }

      .um-dash-reset:hover {
        background: #285428;
      }

      .um-dash-kpis {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 14px;
        margin-bottom: 20px;
      }

      .um-dash-kpi {
        background: ${COLORS.white};
        border: 1px solid ${COLORS.border};
        border-radius: 13px;
        padding: 17px;
        position: relative;
        overflow: hidden;
        min-width: 0;
      }

      .um-dash-kpi::before {
        content: '';
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 4px;
        background: var(--kpi-color);
      }

      .um-dash-kpi-label {
        color: ${COLORS.muted};
        font-size: 12px;
        font-weight: 600;
      }

      .um-dash-kpi-value {
        display: block;
        margin: 11px 0 5px;
        font-size: 29px;
        font-weight: 800;
        color: var(--kpi-color);
      }

      .um-dash-kpi-note {
        color: ${COLORS.muted};
        font-size: 10px;
      }

      .um-dash-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
        margin-bottom: 18px;
      }

      .um-dash-panel {
        background: ${COLORS.white};
        border: 1px solid ${COLORS.border};
        border-radius: 13px;
        padding: 18px;
        min-width: 0;
        margin-bottom: 18px;
      }

      .um-dash-grid .um-dash-panel {
        margin-bottom: 0;
      }

      .um-dash-panel h3 {
        margin: 0 0 15px;
        font-size: 14px;
        color: ${COLORS.green};
      }

      .um-dash-chart {
        width: 100%;
        min-height: 120px;
      }

      .um-dash-chart svg {
        width: 100%;
        height: auto;
        overflow: visible;
      }

      .um-dash-empty {
        padding: 20px 10px;
        text-align: center;
        color: ${COLORS.muted};
        font-size: 12px;
        line-height: 1.6;
        background: ${COLORS.light};
        border-radius: 8px;
      }

      .um-dash-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin-top: 12px;
      }

      .um-dash-legend-item {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 11px;
        color: ${COLORS.muted};
      }

      .um-dash-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        display: inline-block;
        flex-shrink: 0;
      }

      .um-dash-table-wrap {
        overflow-x: auto;
      }

      .um-dash-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12px;
      }

      .um-dash-table th,
      .um-dash-table td {
        padding: 11px 9px;
        text-align: left;
        border-bottom: 1px solid ${COLORS.border};
        white-space: nowrap;
      }

      .um-dash-table th {
        color: ${COLORS.muted};
        font-size: 10px;
        text-transform: uppercase;
      }

      .um-dash-shortcuts {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
      }

      .um-dash-shortcut {
        border: 1px solid ${COLORS.border};
        border-radius: 10px;
        background: ${COLORS.white};
        color: ${COLORS.green};
        padding: 14px 9px;
        text-align: center;
        cursor: pointer;
        font-size: 11px;
        font-weight: 700;
      }

      .um-dash-shortcut:hover {
        background: #EDF4ED;
      }

      .um-dash-shortcut span {
        display: block;
        font-size: 21px;
        margin-bottom: 7px;
      }

      .um-dash-notice {
        background: #F8F5EC;
        border: 1px solid #E8DDC1;
        border-radius: 10px;
        padding: 13px;
        color: #725A2E;
        font-size: 11px;
        line-height: 1.7;
        margin-bottom: 18px;
      }

      .um-dash-notice p {
        margin: 6px 0 0;
      }

      .um-dash-notice-error {
        background: #FFF1F0;
        border-color: #E7B7B3;
        color: #913D35;
      }

      .um-dash-coverage {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      .um-dash-location {
        padding: 8px 11px;
        border-radius: 20px;
        background: #EDF4ED;
        color: ${COLORS.green};
        font-size: 11px;
        font-weight: 600;
      }

      .um-dash-footer {
        text-align: center;
        color: ${COLORS.muted};
        font-size: 10px;
        margin: 20px 0 8px;
      }

      @media (max-width: 850px) {
        .um-dash-filters {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .um-dash-kpis {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      @media (max-width: 600px) {
        .um-dash-grid {
          grid-template-columns: 1fr;
        }

        .um-dash-shortcuts {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .um-dash-header {
          align-items: center;
          gap: 12px;
        }

        .um-dash-header h2 {
          font-size: 21px;
        }

        .um-dash-kpi {
          padding: 13px;
        }

        .um-dash-kpi-value {
          font-size: 24px;
        }

        .um-dash-filters {
          grid-template-columns: 1fr;
        }
      }
    `;

    document.head.appendChild(style);
  }

  /* =====================================================
     3. CHARGEMENT SECURISE SUPABASE
     ===================================================== */

  async function loadStore(store, organizationId) {
    const client = getSupabaseClient();

    const rows = [];
    let start = 0;

    while (true) {
      let query = client
        .from(store)
        .select('*')
        .eq('organization_id', organizationId)
        .range(start, start + PAGE_SIZE - 1);

      const { data, error } = await query;

      if (error) {
        throw new Error(
          'Lecture de ' + store + ' impossible : ' +
          (error.message || 'Erreur Supabase.')
        );
      }

      const page = Array.isArray(data) ? data : [];

      /*
       * Vérification supplémentaire côté client.
       * Aucune donnée d'une autre organisation
       * ne peut intégrer le tableau de bord.
       */

      page.forEach(row => {
        if (
          belongsToOrganization(row, organizationId)
        ) {
          rows.push(row);
        }
      });

      if (page.length < PAGE_SIZE) {
        break;
      }

      start += PAGE_SIZE;
    }

    return rows;
  }

  async function loadDashboardData() {
    const organization = getActiveOrganization();

    const organizationId = organization
      ? normalizeId(organization.id)
      : null;

    if (!organizationId) {
      clearDashboardCache();

      throw new Error(
        'Aucune organisation active. Sélectionnez une organisation.'
      );
    }

    if (
      dashboardOrganizationId &&
      !sameId(
        dashboardOrganizationId,
        organizationId
      )
    ) {
      clearDashboardCache();
    }

    const currentLoad = ++loadSequence;

    const results = await Promise.allSettled(
      STORES.map(store =>
        loadStore(store, organizationId)
      )
    );

    if (currentLoad !== loadSequence) {
      return null;
    }

    if (!isSameActiveOrganization(organizationId)) {
      clearDashboardCache();

      throw new Error(
        'L’organisation active a changé pendant le chargement. Veuillez actualiser le tableau de bord.'
      );
    }

    dashboardLoadErrors = [];

    const loaded = {};

    STORES.forEach((store, index) => {
      const result = results[index];

      if (result.status === 'fulfilled') {
        loaded[store] = result.value;
      } else {
        loaded[store] = [];
        dashboardLoadErrors.push(store);

        console.error(
          'U-MEAL PRO : erreur de chargement ' + store,
          result.reason
        );
      }
    });

    dashboardData = {
      projects: loaded.projects,
      beneficiaries: loaded.beneficiaries,
      activities: loaded.activities,
      indicators: loaded.indicators
    };

    dashboardOrganizationId = organizationId;
    dashboardOrganization = organization;

    return organization;
  }

  /* =====================================================
     4. FILTRAGE DES DONNEES
     ===================================================== */

  function isInsideDateRange(row) {
    if (!activeFilters.from && !activeFilters.to) {
      return true;
    }

    const rawDate = dateValue(row);

    if (!rawDate) {
      return false;
    }

    const date = new Date(rawDate);

    if (Number.isNaN(date.getTime())) {
      return false;
    }

    if (activeFilters.from) {
      const start = new Date(
        activeFilters.from + 'T00:00:00'
      );

      if (
        Number.isNaN(start.getTime()) ||
        date < start
      ) {
        return false;
      }
    }

    if (activeFilters.to) {
      const end = new Date(
        activeFilters.to + 'T23:59:59.999'
      );

      if (
        Number.isNaN(end.getTime()) ||
        date > end
      ) {
        return false;
      }
    }

    return true;
  }

  function matchesCommonFilters(row) {
    if (
      activeFilters.region !== 'all' &&
      String(rowRegion(row)).trim() !==
        String(activeFilters.region).trim()
    ) {
      return false;
    }

    return isInsideDateRange(row);
  }

  function matchesProjectFilter(row) {
    if (activeFilters.project === 'all') {
      return true;
    }

    return sameId(
      rowProjectId(row),
      activeFilters.project
    );
  }

  function filteredData() {
    const projects = dashboardData.projects.filter(project => {
      if (
        activeFilters.project !== 'all' &&
        !sameId(
          project.id,
          activeFilters.project
        )
      ) {
        return false;
      }

      return matchesCommonFilters(project);
    });

    const beneficiaries =
      dashboardData.beneficiaries.filter(row =>
        matchesProjectFilter(row) &&
        matchesCommonFilters(row)
      );

    const activities =
      dashboardData.activities.filter(row =>
        matchesProjectFilter(row) &&
        matchesCommonFilters(row)
      );

    const indicators =
      dashboardData.indicators.filter(row =>
        matchesProjectFilter(row) &&
        matchesCommonFilters(row)
      );

    return {
      projects,
      beneficiaries,
      activities,
      indicators
    };
  }

  /* =====================================================
     5. ELEMENTS VISUELS
     ===================================================== */

  function panel(title, content) {
    return element(
      'section',
      { className: 'um-dash-panel' },
      [
        element('h3', {}, [title]),
        content
      ]
    );
  }

  function emptyChart(message) {
    return element(
      'div',
      { className: 'um-dash-empty' },
      [message]
    );
  }

  function makeKpi(label, value, note, color, symbol) {
    return element(
      'article',
      {
        className: 'um-dash-kpi',
        style: '--kpi-color:' + color
      },
      [
        element(
          'div',
          { className: 'um-dash-kpi-label' },
          [symbol + ' ' + label]
        ),

        element(
          'strong',
          { className: 'um-dash-kpi-value' },
          [number(value)]
        ),

        element(
          'div',
          { className: 'um-dash-kpi-note' },
          [note]
        )
      ]
    );
  }

  function countBy(rows, key) {
    const counts = {};

    rows.forEach(row => {
      const value = text(row[key], 'Non renseigné');

      counts[value] = (counts[value] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([label, value]) => ({
        label,
        value
      }))
      .sort((a, b) => b.value - a.value);
  }

  /* =====================================================
     6. GRAPHIQUE EN BARRES
     ===================================================== */

  function createBarChart(items, color) {
    if (!items.length) {
      return emptyChart(
        'Aucune donnée disponible pour ce graphique.'
      );
    }

    const visibleItems = items.slice(0, 9);
    const width = 600;
    const rowHeight = 43;

    const height = Math.max(
      100,
      visibleItems.length * rowHeight + 15
    );

    const max = Math.max(
      1,
      ...visibleItems.map(item => item.value)
    );

    const svg = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'svg'
    );

    svg.setAttribute(
      'viewBox',
      `0 0 ${width} ${height}`
    );

    svg.setAttribute('role', 'img');
    svg.setAttribute(
      'aria-label',
      'Graphique en barres'
    );

    visibleItems.forEach((item, index) => {
      const y = index * rowHeight + 9;
      const barWidth = (item.value / max) * 365;

      const label = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'text'
      );

      label.setAttribute('x', '0');
      label.setAttribute('y', String(y + 16));
      label.setAttribute('font-size', '12');
      label.setAttribute('fill', COLORS.text);

      label.textContent =
        item.label.length > 23
          ? item.label.slice(0, 20) + '...'
          : item.label;

      const bar = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'rect'
      );

      bar.setAttribute('x', '195');
      bar.setAttribute('y', String(y));
      bar.setAttribute('width', String(barWidth));
      bar.setAttribute('height', '23');
      bar.setAttribute('rx', '5');
      bar.setAttribute('fill', color);

      const value = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'text'
      );

      value.setAttribute(
        'x',
        String(Math.min(570, 205 + barWidth))
      );

      value.setAttribute('y', String(y + 16));
      value.setAttribute('font-size', '12');
      value.setAttribute('font-weight', '700');
      value.setAttribute('fill', COLORS.text);

      value.textContent = number(item.value);

      svg.append(label, bar, value);
    });

    return element(
      'div',
      { className: 'um-dash-chart' },
      [svg]
    );
  }

  /* =====================================================
     7. GRAPHIQUE CIRCULAIRE
     ===================================================== */

  function createDonutChart(items) {
    const valid = items.filter(
      item => item.value > 0
    );

    if (!valid.length) {
      return emptyChart(
        'Aucune donnée disponible pour ce graphique.'
      );
    }

    const total = valid.reduce(
      (sum, item) => sum + item.value,
      0
    );

    const palette = [
      COLORS.green,
      COLORS.brown,
      COLORS.burgundy,
      COLORS.blue,
      COLORS.orange
    ];

    const svg = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'svg'
    );

    svg.setAttribute('viewBox', '0 0 220 180');
    svg.setAttribute('role', 'img');

    svg.setAttribute(
      'aria-label',
      'Graphique circulaire'
    );

    let offset = 0;

    valid.forEach((item, index) => {
      const percentage = item.value / total;
      const circumference = 2 * Math.PI * 57;
      const dash = percentage * circumference;

      const circle = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'circle'
      );

      circle.setAttribute('cx', '90');
      circle.setAttribute('cy', '85');
      circle.setAttribute('r', '57');
      circle.setAttribute('fill', 'none');

      circle.setAttribute(
        'stroke',
        palette[index % palette.length]
      );

      circle.setAttribute('stroke-width', '22');

      circle.setAttribute(
        'stroke-dasharray',
        `${dash} ${circumference - dash}`
      );

      circle.setAttribute(
        'stroke-dashoffset',
        String(-offset)
      );

      circle.setAttribute(
        'transform',
        'rotate(-90 90 85)'
      );

      svg.appendChild(circle);
      offset += dash;
    });

    const center = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'text'
    );

    center.setAttribute('x', '90');
    center.setAttribute('y', '90');
    center.setAttribute('text-anchor', 'middle');
    center.setAttribute('font-size', '21');
    center.setAttribute('font-weight', '800');
    center.setAttribute('fill', COLORS.green);
    center.textContent = number(total);

    svg.appendChild(center);

    const legend = element(
      'div',
      { className: 'um-dash-legend' }
    );

    valid.forEach((item, index) => {
      legend.appendChild(
        element(
          'div',
          { className: 'um-dash-legend-item' },
          [
            element(
              'span',
              {
                className: 'um-dash-dot',
                style:
                  'background:' +
                  palette[index % palette.length]
              }
            ),

            text(item.label) +
              ' : ' +
              number(item.value)
          ]
        )
      );
    });

    return element(
      'div',
      { className: 'um-dash-chart' },
      [svg, legend]
    );
  }

  /* =====================================================
     8. FILTRES
     ===================================================== */

  function makeSelect(label, name, values, selected) {
    const select = element(
      'select',
      { name }
    );

    values.forEach(item => {
      const option = element(
        'option',
        { value: item.value },
        [item.label]
      );

      if (
        String(item.value) === String(selected)
      ) {
        option.selected = true;
      }

      select.appendChild(option);
    });

    return {
      wrapper: element(
        'div',
        { className: 'um-dash-field' },
        [
          element('label', {}, [label]),
          select
        ]
      ),

      input: select
    };
  }

  function renderFilters(refresh) {
    const projectOptions = [
      {
        value: 'all',
        label: 'Tous les projets'
      },

      ...dashboardData.projects.map(project => ({
        value: project.id,
        label: text(
          project.name || project.code,
          'Projet sans nom'
        )
      }))
    ];

    const regions = uniqueValues([
      ...dashboardData.beneficiaries.map(rowRegion),
      ...dashboardData.activities.map(rowRegion),
      ...dashboardData.projects.map(rowRegion),
      ...dashboardData.indicators.map(rowRegion)
    ]);

    const regionOptions = [
      {
        value: 'all',
        label: 'Toutes les zones'
      },

      ...regions.map(region => ({
        value: region,
        label: region
      }))
    ];

    const project = makeSelect(
      'Projet',
      'project',
      projectOptions,
      activeFilters.project
    );

    const region = makeSelect(
      'Zone géographique',
      'region',
      regionOptions,
      activeFilters.region
    );

    const from = element(
      'input',
      {
        type: 'date',
        name: 'from',
        value: activeFilters.from,
        'aria-label': 'Date de début'
      }
    );

    const to = element(
      'input',
      {
        type: 'date',
        name: 'to',
        value: activeFilters.to,
        'aria-label': 'Date de fin'
      }
    );

    const fromWrapper = element(
      'div',
      { className: 'um-dash-field' },
      [
        element('label', {}, ['Du']),
        from
      ]
    );

    const toWrapper = element(
      'div',
      { className: 'um-dash-field' },
      [
        element('label', {}, ['Au']),
        to
      ]
    );

    const reset = element(
      'button',
      {
        type: 'button',
        className: 'um-dash-reset',
        onclick: () => {
          resetFilters();
          refresh();
        }
      },
      ['Réinitialiser']
    );

    [
      project.input,
      region.input,
      from,
      to
    ].forEach(input => {
      input.addEventListener('change', () => {
        activeFilters.project = project.input.value;
        activeFilters.region = region.input.value;
        activeFilters.from = from.value;
        activeFilters.to = to.value;

        refresh();
      });
    });

    return element(
      'div',
      { className: 'um-dash-filters' },
      [
        project.wrapper,
        region.wrapper,
        fromWrapper,
        toWrapper,
        reset
      ]
    );
  }

  /* =====================================================
     9. TABLEAUX ET COUVERTURE
     ===================================================== */

  function makeTable(headers, rows) {
    const table = element(
      'table',
      { className: 'um-dash-table' }
    );

    const thead = element('thead');
    const headerRow = element('tr');

    headers.forEach(label => {
      headerRow.appendChild(
        element('th', {}, [label])
      );
    });

    thead.appendChild(headerRow);

    const tbody = element('tbody');

    if (!rows.length) {
      const row = element('tr');

      const cell = element(
        'td',
        {
          colspan: String(headers.length)
        },
        ['Aucun enregistrement disponible.']
      );

      row.appendChild(cell);
      tbody.appendChild(row);

    } else {
      rows.forEach(values => {
        const row = element('tr');

        values.forEach(value => {
          row.appendChild(
            element('td', {}, [value])
          );
        });

        tbody.appendChild(row);
      });
    }

    table.append(thead, tbody);

    return element(
      'div',
      { className: 'um-dash-table-wrap' },
      [table]
    );
  }

  function makeCoverage(data) {
    const locations = uniqueValues([
      ...data.projects.map(rowRegion),
      ...data.beneficiaries.map(rowRegion),
      ...data.activities.map(rowRegion),
      ...data.indicators.map(rowRegion)
    ]);

    if (!locations.length) {
      return emptyChart(
        'Les zones apparaîtront ici lorsque les données géographiques seront renseignées.'
      );
    }

    const container = element(
      'div',
      { className: 'um-dash-coverage' }
    );

    locations.forEach(location => {
      container.appendChild(
        element(
          'span',
          { className: 'um-dash-location' },
          [location]
        )
      );
    });

    return container;
  }

  /* =====================================================
     10. RACCOURCIS DE NAVIGATION
     ===================================================== */

  function makeShortcuts() {
    const items = [
      ['▰', 'Projets', 'projets'],
      ['♙', 'Bénéficiaires', 'beneficiaires'],
      ['▦', 'Activités', 'activites'],
      ['▥', 'Indicateurs', 'indicateurs'],
      ['⌖', 'Cartographie', 'cartographie'],
      ['⇧', 'Importation universelle', 'importation'],
      ['▤', 'Rapports', 'rapports'],
      ['◉', 'Redevabilité', 'redevabilite']
    ];

    const container = element(
      'div',
      { className: 'um-dash-shortcuts' }
    );

    items.forEach(([icon, label, page]) => {
      container.appendChild(
        element(
          'button',
          {
            type: 'button',
            className: 'um-dash-shortcut',

            onclick: () => {
              if (
                UM.pages &&
                UM.pages[page] &&
                typeof UM.navigate === 'function'
              ) {
                UM.navigate(page);

              } else {
                notify(
                  'Ce module n’est pas encore disponible.',
                  'warning'
                );
              }
            }
          },
          [
            element('span', {}, [icon]),
            label
          ]
        )
      );
    });

    return container;
  }

  /* =====================================================
     11. CONSTRUCTION DU TABLEAU DE BORD
     ===================================================== */

  async function renderDashboard(container, useCache) {
    addStyles();

    const currentToken = ++renderToken;

    container.replaceChildren();

    const root = element(
      'div',
      { className: 'um-dash' }
    );

    container.appendChild(root);

    root.appendChild(
      element(
        'div',
        { className: 'um-dash-header' },
        [
          element(
            'div',
            {},
            [
              element(
                'h2',
                {},
                ['Tableau de bord MEAL']
              ),

              element(
                'p',
                {},
                [
                  'Vue stratégique des projets, bénéficiaires, activités et indicateurs.'
                ]
              )
            ]
          )
        ]
      )
    );

    root.appendChild(
      element(
        'div',
        { className: 'um-dash-empty' },
        [
          useCache
            ? 'Actualisation des résultats...'
            : 'Chargement des données de votre organisation...'
        ]
      )
    );

    try {
      let organization;

      const currentOrganization = getActiveOrganization();

      const currentOrganizationId = currentOrganization
        ? normalizeId(currentOrganization.id)
        : null;

      if (!currentOrganizationId) {
        clearDashboardCache();

        throw new Error(
          'Aucune organisation active. Sélectionnez une organisation.'
        );
      }

      const cacheIsValid = (
        useCache &&
        sameId(
          dashboardOrganizationId,
          currentOrganizationId
        ) &&
        dashboardOrganization !== null
      );

      if (cacheIsValid) {
        organization = currentOrganization;

      } else {
        if (
          dashboardOrganizationId &&
          !sameId(
            dashboardOrganizationId,
            currentOrganizationId
          )
        ) {
          clearDashboardCache();
        }

        organization = await loadDashboardData();

        if (!organization) {
          return;
        }
      }

      if (
        currentToken !== renderToken ||
        !root.isConnected
      ) {
        return;
      }

      if (
        !isSameActiveOrganization(
          currentOrganizationId
        ) ||
        !sameId(
          dashboardOrganizationId,
          currentOrganizationId
        )
      ) {
        clearDashboardCache();

        throw new Error(
          'L’organisation active a changé. Veuillez actualiser le tableau de bord.'
        );
      }

      if (
        activeFilters.project !== 'all' &&
        !dashboardData.projects.some(project =>
          sameId(
            project.id,
            activeFilters.project
          )
        )
      ) {
        activeFilters.project = 'all';
      }

      const refresh = () => {
        if (
          !isSameActiveOrganization(
            dashboardOrganizationId
          )
        ) {
          clearDashboardCache();
          renderDashboard(container, false);
          return;
        }

        renderDashboard(container, true);
      };

      const dateError = getDateFilterError();

      const filtered = dateError
        ? {
            projects: [],
            beneficiaries: [],
            activities: [],
            indicators: []
          }
        : filteredData();

      root.replaceChildren();

      root.appendChild(
        element(
          'div',
          { className: 'um-dash-header' },
          [
            element(
              'div',
              {},
              [
                element(
                  'h2',
                  {},
                  ['Tableau de bord MEAL']
                ),

                element(
                  'p',
                  {},
                  [
                    text(organization.name),
                    ' — Vue générale de votre organisation.'
                  ]
                )
              ]
            )
          ]
        )
      );

      const notice = element(
        'div',
        { className: 'um-dash-notice' },
        [
          'Les chiffres affichés correspondent aux enregistrements accessibles. ',
          'Ils ne représentent pas nécessairement des bénéficiaires uniques ',
          'ou des résultats de performance validés.'
        ]
      );

      if (dashboardLoadErrors.length) {
        notice.appendChild(
          element(
            'p',
            {},
            [
              'Attention : lecture indisponible pour : ',
              dashboardLoadErrors.join(', '),
              '. Les résultats correspondants peuvent être incomplets.'
            ]
          )
        );
      }

      root.appendChild(notice);

      root.appendChild(
        renderFilters(refresh)
      );

      if (dateError) {
        root.appendChild(
          element(
            'div',
            {
              className:
                'um-dash-notice um-dash-notice-error'
            },
            [dateError]
          )
        );
      }

      /* KPI */

      root.appendChild(
        element(
          'div',
          { className: 'um-dash-kpis' },
          [
            makeKpi(
              'Projets',
              filtered.projects.length,
              'Projets correspondant aux filtres',
              COLORS.green,
              '▰'
            ),

            makeKpi(
              'Bénéficiaires',
              filtered.beneficiaries.length,
              'Enregistrements de bénéficiaires',
              COLORS.brown,
              '♙'
            ),

            makeKpi(
              'Activités',
              filtered.activities.length,
              'Enregistrements d’activités',
              COLORS.burgundy,
              '▦'
            ),

            makeKpi(
              'Indicateurs',
              filtered.indicators.length,
              'Enregistrements d’indicateurs',
              COLORS.blue,
              '▥'
            )
          ]
        )
      );

      /* GRAPHIQUES */

      root.appendChild(
        element(
          'div',
          { className: 'um-dash-grid' },
          [
            panel(
              'Projets par statut',
              createDonutChart(
                countBy(filtered.projects, 'status')
              )
            ),

            panel(
              'Bénéficiaires par sexe',
              createDonutChart(
                countBy(filtered.beneficiaries, 'sex')
              )
            ),

            panel(
              'Activités par statut',
              createBarChart(
                countBy(filtered.activities, 'status'),
                COLORS.burgundy
              )
            ),

            panel(
              'Indicateurs par type',
              createBarChart(
                countBy(filtered.indicators, 'indicator_type'),
                COLORS.blue
              )
            )
          ]
        )
      );

      /* COUVERTURE ET PROJETS */

      root.appendChild(
        element(
          'div',
          { className: 'um-dash-grid' },
          [
            panel(
              'Couverture géographique renseignée',
              makeCoverage(filtered)
            ),

            panel(
              'Projets de l’organisation',
              makeTable(
                ['Projet', 'Code', 'Statut'],

                filtered.projects.slice(0, 8).map(project => [
                  text(project.name),
                  text(project.code),
                  text(project.status)
                ])
              )
            )
          ]
        )
      );

      /* ACTIVITES RECENTES */

      const recentActivities = [
        ...filtered.activities
      ]
        .sort((a, b) => {
          const dateA = new Date(
            dateValue(a) || 0
          ).getTime();

          const dateB = new Date(
            dateValue(b) || 0
          ).getTime();

          return dateB - dateA;
        })
        .slice(0, 8);

      root.appendChild(
        panel(
          'Activités récentes',

          makeTable(
            ['Activité', 'Zone', 'Date', 'Statut'],

            recentActivities.map(activity => [
              text(activity.title || activity.name),
              text(rowRegion(activity)),
              formatDate(dateValue(activity)),
              text(activity.status)
            ])
          )
        )
      );

      /* RACCOURCIS */

      root.appendChild(
        element(
          'section',
          { className: 'um-dash-panel' },
          [
            element(
              'h3',
              {},
              ['Accès rapide aux modules']
            ),

            makeShortcuts()
          ]
        )
      );

      /* PIED DE PAGE */

      root.appendChild(
        element(
          'div',
          { className: 'um-dash-footer' },
          [
            'U-MEAL PRO — Système MEAL universel | ',
            'Données de l’organisation active'
          ]
        )
      );

    } catch (error) {
      console.error(
        'U-MEAL PRO : erreur dashboard',
        error
      );

      if (
        currentToken !== renderToken ||
        !root.isConnected
      ) {
        return;
      }

      root.replaceChildren(
        element(
          'div',
          { className: 'um-dash-empty' },
          [
            element(
              'h3',
              {},
              ['Tableau de bord indisponible']
            ),

            element(
              'p',
              {},
              [
                text(
                  error.message,
                  'Impossible de charger les données.'
                )
              ]
            ),

            element(
              'button',
              {
                type: 'button',
                className: 'um-dash-reset',

                onclick: () => {
                  clearDashboardCache();
                  renderDashboard(container, false);
                }
              },
              ['Réessayer']
            )
          ]
        )
      );
    }
  }

  /* =====================================================
     12. REMPLACEMENT DE LA PAGE ACCUEIL
     ===================================================== */

  UM.pages.accueil = {
    title: 'Accueil',

    async render(container) {
      await renderDashboard(container, false);
    }
  };

  /*
   * API publique limitée au tableau de bord.
   * Permet à d'autres modules de demander une actualisation.
   */

  UM.modules = UM.modules || {};

  UM.modules.dashboard = {
    version: VERSION,

    refresh(container) {
      if (!container) {
        clearDashboardCache();
        return;
      }

      clearDashboardCache();
      return renderDashboard(container, false);
    },

    clearCache() {
      clearDashboardCache();
      renderToken++;
      loadSequence++;
    },

    getOrganizationId() {
      return dashboardOrganizationId;
    }
  };

  console.info(
    'U-MEAL PRO : tableau de bord MEAL version ' +
    VERSION +
    ' chargé.'
  );

})();
