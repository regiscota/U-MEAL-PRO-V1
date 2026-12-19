
/* =========================================================
   U-MEAL PRO
   TABLEAU DE BORD PROFESSIONNEL MEAL
   Version 1.1
   Compatible avec core.js 7.0
   Compatible avec pages.js 5.0

   NOUVEAUTES :
   - Emblème MEAL en haut à droite de l'accueil
   - Affichage pendant le chargement et après chargement
   - Adaptation ordinateur et téléphone
   - Conservation des fonctions existantes
   ========================================================= */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM || !UM.pages) {
    throw new Error(
      'U-MEAL PRO : pages.js doit être chargé avant dashboard.js.'
    );
  }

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

  const STYLE_ID = 'umeal-dashboard-style-v1';

  const EMBLEM_PATH = './icon-512.png';

  let dashboardData = {
    projects: [],
    beneficiaries: [],
    activities: [],
    indicators: []
  };

  let activeFilters = {
    project: 'all',
    region: 'all',
    from: '',
    to: ''
  };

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
      } else if (key.startsWith('on') && typeof value === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (value !== null && value !== undefined) {
        node.setAttribute(key, String(value));
      }
    });

    (children || []).forEach(child => {
      if (child instanceof Node) {
        node.appendChild(child);
      } else if (child !== null && child !== undefined) {
        node.appendChild(document.createTextNode(String(child)));
      }
    });

    return node;
  }

  function text(value, fallback) {
    if (value === null || value === undefined || value === '') {
      return fallback || 'Non renseigné';
    }

    return String(value);
  }

  function number(value) {
    return new Intl.NumberFormat('fr-FR').format(value || 0);
  }

  function dateValue(row) {
    return (
      row.start_date ||
      row.startDate ||
      row.created_at ||
      row.createdAt ||
      ''
    );
  }

  function rowOrganizationId(row) {
    return row.organization_id || row.orgId || null;
  }

  function rowProjectId(row) {
    return row.project_id || row.projectId || null;
  }

  function rowRegion(row) {
    return row.region || row.prefecture || row.locality || '';
  }

  function belongsToOrganization(row, organizationId) {
    return !organizationId ||
      rowOrganizationId(row) === organizationId;
  }

  function formatDate(value) {
    if (!value) return 'Date non renseignée';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Date non renseignée';
    }

    return new Intl.DateTimeFormat('fr-FR').format(date);
  }

  function uniqueValues(values) {
    return [...new Set(
      values
        .filter(Boolean)
        .map(value => String(value).trim())
        .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, 'fr'));
  }

  /* =====================================================
     2. IDENTITE VISUELLE DU TABLEAU DE BORD
     ===================================================== */

  function addStyles() {
    if (document.getElementById(STYLE_ID)) return;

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

      .um-dash-header-brand {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 12px;
        flex-shrink: 0;
        margin-left: auto;
      }

      .um-dash-meal-emblem {
        display: block;
        width: 82px;
        height: 82px;
        max-width: 100%;
        object-fit: contain;
        object-position: center;
        flex-shrink: 0;
      }

      .um-dash-version {
        display: inline-block;
        background: #EAF2EA;
        color: ${COLORS.green};
        border-radius: 20px;
        padding: 7px 12px;
        font-size: 11px;
        font-weight: 700;
        white-space: nowrap;
      }

      .um-dash-filters {
        display: grid;
        grid-template-columns: repeat(4, minmax(140px, 1fr)) auto;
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

      .um-dash-badge {
        display: inline-block;
        border-radius: 20px;
        padding: 5px 8px;
        font-size: 10px;
        font-weight: 700;
        background: #EDF2ED;
        color: ${COLORS.green};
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

        .um-dash-header-brand {
          gap: 7px;
        }

        .um-dash-meal-emblem {
          width: 64px;
          height: 64px;
        }

        .um-dash-version {
          font-size: 9px;
          padding: 6px 8px;
        }

        .um-dash-kpi {
          padding: 13px;
        }

        .um-dash-kpi-value {
          font-size: 24px;
        }
      }

      @media (max-width: 380px) {
        .um-dash-header-brand {
          width: 100%;
          justify-content: flex-end;
        }
      }
    `;

    document.head.appendChild(style);
  }

  /* =====================================================
     3. EMBLEME MEAL DE L'ACCUEIL
     ===================================================== */

  function makeDashboardBrand() {
    const emblem = element(
      'img',
      {
        className: 'um-dash-meal-emblem',
        src: EMBLEM_PATH,
        alt: 'Emblème U-MEAL PRO : Suivi, Évaluation, Redevabilité et Apprentissage',
        width: '82',
        height: '82',
        loading: 'eager',
        decoding: 'async'
      }
    );

    emblem.addEventListener('error', () => {
      console.error(
        'U-MEAL PRO : impossible de charger l’emblème MEAL :',
        EMBLEM_PATH
      );

      emblem.style.display = 'none';
    });

    return element(
      'div',
      { className: 'um-dash-header-brand' },
      [
        emblem,
        element(
          'span',
          { className: 'um-dash-version' },
          ['DASHBOARD V1.1']
        )
      ]
    );
  }

  /* =====================================================
     4. CHARGEMENT DES DONNEES
     ===================================================== */

  async function loadStore(store, organizationId) {
    try {
      const rows = await UM.all(store);

      return (rows || []).filter(row =>
        belongsToOrganization(row, organizationId)
      );

    } catch (error) {
      console.error(
        'U-MEAL PRO : erreur de lecture ' + store,
        error
      );

      return null;
    }
  }

  async function loadDashboardData() {
    const organization = UM.organization();

    if (!organization || !organization.id) {
      throw new Error(
        'Aucune organisation active. Sélectionnez une organisation.'
      );
    }

    const organizationId = organization.id;

    const results = await Promise.all([
      loadStore('projects', organizationId),
      loadStore('beneficiaries', organizationId),
      loadStore('activities', organizationId),
      loadStore('indicators', organizationId)
    ]);

    const stores = [
      'projects',
      'beneficiaries',
      'activities',
      'indicators'
    ];

    const errors = [];

    stores.forEach((store, index) => {
      if (results[index] === null) {
        errors.push(store);
      }
    });

    dashboardData = {
      projects: results[0] || [],
      beneficiaries: results[1] || [],
      activities: results[2] || [],
      indicators: results[3] || []
    };

    return {
      organization,
      errors
    };
  }

  /* =====================================================
     5. FILTRAGE DES DONNEES
     ===================================================== */

  function matchesFilters(row, options) {
    const projectId = rowProjectId(row);
    const region = rowRegion(row);

    if (
      activeFilters.project !== 'all' &&
      projectId !== activeFilters.project
    ) {
      return false;
    }

    if (
      activeFilters.region !== 'all' &&
      region !== activeFilters.region
    ) {
      return false;
    }

    if (activeFilters.from || activeFilters.to) {
      const rawDate = dateValue(row);

      if (!rawDate) return false;

      const date = new Date(rawDate);

      if (Number.isNaN(date.getTime())) return false;

      if (
        activeFilters.from &&
        date < new Date(activeFilters.from + 'T00:00:00')
      ) {
        return false;
      }

      if (
        activeFilters.to &&
        date > new Date(activeFilters.to + 'T23:59:59')
      ) {
        return false;
      }
    }

    if (options && options.ignoreProject) {
      return true;
    }

    return true;
  }

  function filteredData() {
    return {
      projects: dashboardData.projects.filter(row =>
        matchesFilters(row)
      ),

      beneficiaries: dashboardData.beneficiaries.filter(row =>
        matchesFilters(row)
      ),

      activities: dashboardData.activities.filter(row =>
        matchesFilters(row)
      ),

      indicators: dashboardData.indicators.filter(row =>
        matchesFilters(row)
      )
    };
  }

  /* =====================================================
     6. ELEMENTS VISUELS
     ===================================================== */

  function panel(title, content) {
    return element(
      'section',
      { className: 'um-dash-panel' },
      [element('h3', {}, [title]), content]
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
    const box = element(
      'article',
      {
        className: 'um-dash-kpi',
        style: '--kpi-color:' + color
      },
      [
        element('div', { className: 'um-dash-kpi-label' }, [
          symbol + ' ' + label
        ]),
        element('strong', { className: 'um-dash-kpi-value' }, [
          number(value)
        ]),
        element('div', { className: 'um-dash-kpi-note' }, [
          note
        ])
      ]
    );

    return box;
  }

  function countBy(rows, key) {
    const counts = {};

    rows.forEach(row => {
      const value = text(row[key], 'Non renseigné');

      counts[value] = (counts[value] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
  }

  function createBarChart(items, color) {
    if (!items.length) {
      return emptyChart('Aucune donnée disponible pour ce graphique.');
    }

    const width = 600;
    const rowHeight = 43;
    const height = Math.max(100, items.length * rowHeight + 15);
    const max = Math.max(1, ...items.map(item => item.value));

    const svg = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'svg'
    );

    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Graphique en barres');

    items.slice(0, 9).forEach((item, index) => {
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

      value.setAttribute('x', String(205 + barWidth));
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

  function createDonutChart(items) {
    const valid = items.filter(item => item.value > 0);

    if (!valid.length) {
      return emptyChart('Aucune donnée disponible pour ce graphique.');
    }

    const total = valid.reduce((sum, item) => sum + item.value, 0);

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
    svg.setAttribute('aria-label', 'Graphique circulaire');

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
            text(item.label) + ' : ' + number(item.value)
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
     7. FILTRES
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

      if (item.value === selected) {
        option.selected = true;
      }

      select.appendChild(option);
    });

    const wrapper = element(
      'div',
      { className: 'um-dash-field' },
      [
        element('label', {}, [label]),
        select
      ]
    );

    return { wrapper, input: select };
  }

  function renderFilters(data, refresh) {
    const projectOptions = [
      { value: 'all', label: 'Tous les projets' },
      ...dashboardData.projects.map(project => ({
        value: project.id,
        label: text(project.name || project.code)
      }))
    ];

    const regions = uniqueValues([
      ...data.beneficiaries.map(rowRegion),
      ...data.activities.map(rowRegion),
      ...data.projects.map(rowRegion)
    ]);

    const regionOptions = [
      { value: 'all', label: 'Toutes les zones' },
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
          activeFilters = {
            project: 'all',
            region: 'all',
            from: '',
            to: ''
          };

          refresh();
        }
      },
      ['Réinitialiser']
    );

    [project.input, region.input, from, to].forEach(input => {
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
     8. TABLEAUX ET COUVERTURE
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
        { colspan: String(headers.length) },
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
      ...data.activities.map(rowRegion)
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
     9. RACCOURCIS
     ===================================================== */

  function makeShortcuts() {
    const items = [
      ['▰', 'Projets', 'projets'],
      ['♙', 'Bénéficiaires', 'beneficiaires'],
      ['▦', 'Activités', 'activites'],
      ['▥', 'Indicateurs', 'indicateurs'],
      ['⌖', 'Cartographie', 'cartographie'],
      ['⇧', 'Import Kobo / ODK', 'importation'],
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
              } else if (typeof UM.toast === 'function') {
                UM.toast(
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
     10. RENDU DU TABLEAU DE BORD
     ===================================================== */

  async function renderDashboard(container) {
    addStyles();

    container.replaceChildren();

    const root = element(
      'div',
      { className: 'um-dash' }
    );

    container.appendChild(root);

    /* En-tête initial avec emblème MEAL */

    root.appendChild(
      element(
        'div',
        { className: 'um-dash-header' },
        [
          element(
            'div',
            {},
            [
              element('h2', {}, ['Tableau de bord MEAL']),
              element(
                'p',
                {},
                [
                  'Vue stratégique des projets, bénéficiaires, activités et indicateurs.'
                ]
              )
            ]
          ),
          makeDashboardBrand()
        ]
      )
    );

    root.appendChild(
      element(
        'div',
        { className: 'um-dash-empty' },
        ['Chargement des données de votre organisation...']
      )
    );

    try {
      const result = await loadDashboardData();

      root.replaceChildren();

      const organization = result.organization;

      /* En-tête définitif avec emblème MEAL */

      root.appendChild(
        element(
          'div',
          { className: 'um-dash-header' },
          [
            element(
              'div',
              {},
              [
                element('h2', {}, ['Tableau de bord MEAL']),
                element(
                  'p',
                  {},
                  [
                    text(organization.name),
                    ' — Vue générale de votre organisation.'
                  ]
                )
              ]
            ),
            makeDashboardBrand()
          ]
        )
      );

      const notice = element(
        'div',
        { className: 'um-dash-notice' },
        [
          'Les chiffres affichés correspondent aux enregistrements accessibles. ',
          'Ils ne constituent pas encore des résultats de performance validés.'
        ]
      );

      if (result.errors.length) {
        notice.appendChild(
          element(
            'p',
            {},
            [
              'Attention : lecture indisponible pour : ',
              result.errors.join(', '),
              '. Les compteurs correspondants peuvent être incomplets.'
            ]
          )
        );
      }

      root.appendChild(notice);

      const data = filteredData();

      const refresh = () => {
        renderDashboard(container);
      };

      root.appendChild(
        renderFilters(data, refresh)
      );

      root.appendChild(
        element(
          'div',
          { className: 'um-dash-kpis' },
          [
            makeKpi(
              'Projets',
              data.projects.length,
              'Enregistrements accessibles',
              COLORS.green,
              '▰'
            ),
            makeKpi(
              'Bénéficiaires',
              data.beneficiaries.length,
              'Enregistrements accessibles',
              COLORS.brown,
              '♙'
            ),
            makeKpi(
              'Activités',
              data.activities.length,
              'Enregistrements accessibles',
              COLORS.burgundy,
              '▦'
            ),
            makeKpi(
              'Indicateurs',
              data.indicators.length,
              'Indicateurs enregistrés',
              COLORS.blue,
              '▥'
            )
          ]
        )
      );

      root.appendChild(
        element(
          'div',
          { className: 'um-dash-grid' },
          [
            panel(
              'Projets par statut',
              createDonutChart(
                countBy(data.projects, 'status')
              )
            ),
            panel(
              'Bénéficiaires par sexe',
              createDonutChart(
                countBy(data.beneficiaries, 'sex')
              )
            ),
            panel(
              'Activités par statut',
              createBarChart(
                countBy(data.activities, 'status'),
                COLORS.burgundy
              )
            ),
            panel(
              'Indicateurs par type',
              createBarChart(
                countBy(data.indicators, 'indicator_type'),
                COLORS.blue
              )
            )
          ]
        )
      );

      root.appendChild(
        element(
          'div',
          { className: 'um-dash-grid' },
          [
            panel(
              'Couverture géographique renseignée',
              makeCoverage(data)
            ),
            panel(
              'Projets de l’organisation',
              makeTable(
                ['Projet', 'Code', 'Statut'],
                data.projects.slice(0, 8).map(project => [
                  text(project.name),
                  text(project.code),
                  text(project.status)
                ])
              )
            )
          ]
        )
      );

      const recentActivities = [...data.activities]
        .sort((a, b) =>
          new Date(dateValue(b) || 0) -
          new Date(dateValue(a) || 0)
        )
        .slice(0, 8);

      root.appendChild(
        panel(
          'Activités récentes',
          makeTable(
            ['Activité', 'Zone', 'Date', 'Statut'],
            recentActivities.map(activity => [
              text(activity.title),
              text(rowRegion(activity)),
              formatDate(dateValue(activity)),
              text(activity.status)
            ])
          )
        )
      );

      root.appendChild(
        element(
          'section',
          { className: 'um-dash-panel' },
          [
            element('h3', {}, ['Accès rapide aux modules']),
            makeShortcuts()
          ]
        )
      );

      root.appendChild(
        element(
          'div',
          { className: 'um-dash-footer' },
          [
            'U-MEAL PRO — Système MEAL universel | ',
            'Version ',
            text(UM.VERSION, '7.0.0'),
            ' | Données de l’organisation active'
          ]
        )
      );

    } catch (error) {
      console.error(
        'U-MEAL PRO : erreur dashboard',
        error
      );

      root.replaceChildren(
        element(
          'div',
          { className: 'um-dash-empty' },
          [
            element('h3', {}, ['Tableau de bord indisponible']),
            element('p', {}, [
              text(error.message, 'Impossible de charger les données.')
            ]),
            element(
              'button',
              {
                type: 'button',
                className: 'um-dash-reset',
                onclick: () => renderDashboard(container)
              },
              ['Réessayer']
            )
          ]
        )
      );
    }
  }

  /* =====================================================
     11. REMPLACEMENT DE LA PAGE ACCUEIL
     ===================================================== */

  UM.pages.accueil = {
    title: 'Accueil',

    async render(container) {
      await renderDashboard(container);
    }
  };

  console.info(
    'U-MEAL PRO : tableau de bord MEAL version 1.1 chargé.'
  );

})();
