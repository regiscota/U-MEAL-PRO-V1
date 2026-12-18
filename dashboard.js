/* =========================================================
   U-MEAL PRO
   TABLEAU DE BORD MEAL PROFESSIONNEL
   Version 1.0
   Compatible core.js 7.0
   Compatible ui.js 3.0
   Compatible pages.js 5.0
   ========================================================= */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM || !UM.pages || !UM.h) {
    throw new Error(
      'U-MEAL PRO : le moteur et les pages doivent être chargés avant dashboard.js.'
    );
  }

  const h = UM.h;

  const COLORS = {
    green: '#356B35',
    brown: '#79502F',
    burgundy: '#713C45',
    white: '#FFFFFF',
    background: '#F3F6F5',
    text: '#263532',
    muted: '#71817C',
    border: '#DCE5E1'
  };

  const STYLE_ID = 'umeal-dashboard-v1-style';

  // =====================================================
  // 1. STYLES DU TABLEAU DE BORD
  // =====================================================

  function installStyles() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');

    style.id = STYLE_ID;

    style.textContent = `
      .um-dash {
        display: flex;
        flex-direction: column;
        gap: 22px;
        width: 100%;
      }

      .um-dash-hero {
        padding: 28px;
        border-radius: 18px;
        background: linear-gradient(125deg, #356B35, #244D2A);
        color: white;
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 18px;
        box-shadow: 0 8px 25px rgba(53,107,53,.16);
      }

      .um-dash-hero h2,
      .um-dash-hero p,
      .um-dash-hero small {
        color: white;
      }

      .um-dash-hero h2 {
        margin: 0 0 8px;
        font-size: clamp(22px, 3vw, 30px);
      }

      .um-dash-hero p {
        margin: 0;
        opacity: .92;
      }

      .um-dash-hero small {
        opacity: .8;
      }

      .um-dash-hero-badge {
        padding: 12px 17px;
        border: 1px solid rgba(255,255,255,.35);
        border-radius: 12px;
        background: rgba(255,255,255,.12);
      }

      .um-dash-filters {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
        gap: 12px;
        padding: 18px;
        background: white;
        border: 1px solid #DCE5E1;
        border-radius: 14px;
      }

      .um-dash-filter {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      .um-dash-filter label {
        font-size: 12px;
        font-weight: 700;
        color: #71817C;
      }

      .um-dash-filter select,
      .um-dash-filter input {
        width: 100%;
        min-height: 40px;
        border: 1px solid #DCE5E1;
        border-radius: 8px;
        padding: 8px 10px;
        background: white;
        color: #263532;
      }

      .um-dash-section-title {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 13px;
      }

      .um-dash-section-title h3 {
        margin: 0;
        font-size: 17px;
      }

      .um-dash-section-title small {
        color: #71817C;
      }

      .um-dash-kpis {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
        gap: 15px;
      }

      .um-dash-kpi {
        background: white;
        border: 1px solid #DCE5E1;
        border-radius: 14px;
        padding: 18px;
        min-height: 125px;
        box-shadow: 0 3px 12px rgba(0,0,0,.035);
        transition: transform .2s ease, box-shadow .2s ease;
      }

      .um-dash-kpi:hover {
        transform: translateY(-3px);
        box-shadow: 0 8px 20px rgba(0,0,0,.08);
      }

      .um-dash-kpi-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
      }

      .um-dash-kpi-icon {
        width: 40px;
        height: 40px;
        border-radius: 11px;
        display: grid;
        place-items: center;
        font-size: 21px;
        background: #EDF4ED;
      }

      .um-dash-kpi:nth-child(3n+2) .um-dash-kpi-icon {
        background: #F4EEE8;
      }

      .um-dash-kpi:nth-child(3n) .um-dash-kpi-icon {
        background: #F5ECEE;
      }

      .um-dash-kpi-label {
        display: block;
        margin-top: 13px;
        font-size: 12px;
        color: #71817C;
        font-weight: 600;
      }

      .um-dash-kpi-value {
        display: block;
        font-size: 27px;
        font-weight: 800;
        color: #263532;
        margin-top: 3px;
        overflow-wrap: anywhere;
      }

      .um-dash-kpi-description {
        display: block;
        margin-top: 4px;
        color: #71817C;
        font-size: 11px;
      }

      .um-dash-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 17px;
      }

      .um-dash-panel {
        background: white;
        border: 1px solid #DCE5E1;
        border-radius: 14px;
        padding: 19px;
        min-width: 0;
      }

      .um-dash-panel.full {
        grid-column: 1 / -1;
      }

      .um-dash-panel h3 {
        font-size: 16px;
        margin: 0 0 15px;
      }

      .um-dash-chart {
        display: flex;
        flex-direction: column;
        gap: 13px;
      }

      .um-dash-chart-row {
        display: grid;
        grid-template-columns: minmax(85px, 145px) 1fr 45px;
        align-items: center;
        gap: 10px;
      }

      .um-dash-chart-label {
        font-size: 12px;
        color: #52625C;
        overflow-wrap: anywhere;
      }

      .um-dash-chart-track {
        height: 12px;
        background: #EDF1EF;
        border-radius: 20px;
        overflow: hidden;
      }

      .um-dash-chart-bar {
        height: 100%;
        border-radius: 20px;
        background: #356B35;
        min-width: 0;
        transition: width .3s ease;
      }

      .um-dash-chart-value {
        text-align: right;
        font-size: 12px;
        font-weight: 700;
      }

      .um-dash-donut-wrap {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 24px;
      }

      .um-dash-donut {
        width: 145px;
        height: 145px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        position: relative;
        flex-shrink: 0;
      }

      .um-dash-donut::after {
        content: '';
        position: absolute;
        inset: 25px;
        border-radius: 50%;
        background: white;
      }

      .um-dash-donut-center {
        position: relative;
        z-index: 1;
        text-align: center;
      }

      .um-dash-donut-center strong {
        display: block;
        font-size: 23px;
      }

      .um-dash-donut-center small {
        font-size: 10px;
        color: #71817C;
      }

      .um-dash-legend {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      .um-dash-legend-item {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 12px;
      }

      .um-dash-legend-dot {
        width: 11px;
        height: 11px;
        border-radius: 50%;
        flex-shrink: 0;
      }

      .um-dash-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      .um-dash-list-item {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        padding: 11px 0;
        border-bottom: 1px solid #EDF1EF;
      }

      .um-dash-list-item:last-child {
        border-bottom: 0;
      }

      .um-dash-list-item strong {
        display: block;
        font-size: 13px;
        overflow-wrap: anywhere;
      }

      .um-dash-list-item small {
        color: #71817C;
        font-size: 11px;
      }

      .um-dash-tag {
        display: inline-block;
        border-radius: 20px;
        padding: 4px 9px;
        background: #EDF4ED;
        color: #356B35;
        font-size: 10px;
        font-weight: 700;
        white-space: nowrap;
      }

      .um-dash-shortcuts {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
        gap: 11px;
      }

      .um-dash-shortcut {
        border: 1px solid #DCE5E1;
        background: white;
        border-radius: 12px;
        padding: 15px;
        text-align: left;
        color: #263532;
        display: flex;
        align-items: center;
        gap: 11px;
        min-height: 62px;
        cursor: pointer;
        transition: background .2s ease, border .2s ease;
      }

      .um-dash-shortcut:hover {
        background: #F3F6F5;
        border-color: #356B35;
      }

      .um-dash-shortcut-icon {
        font-size: 21px;
      }

      .um-dash-geo {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
        gap: 10px;
      }

      .um-dash-geo-item {
        padding: 13px;
        border-radius: 10px;
        background: #F3F6F5;
      }

      .um-dash-geo-item strong {
        display: block;
        font-size: 21px;
      }

      .um-dash-geo-item small {
        color: #71817C;
      }

      .um-dash-notice {
        border-left: 4px solid #79502F;
        padding: 13px 15px;
        background: #F7F3EF;
        border-radius: 7px;
        color: #5D4938;
        font-size: 12px;
      }

      .um-dash-empty {
        padding: 18px;
        text-align: center;
        color: #71817C;
        background: #F8FAF9;
        border-radius: 9px;
        font-size: 13px;
      }

      .um-dash-footer {
        padding: 15px;
        border-radius: 12px;
        background: #FFFFFF;
        border: 1px solid #DCE5E1;
        color: #71817C;
        font-size: 11px;
        text-align: center;
      }

      @media (max-width: 760px) {
        .um-dash-grid {
          grid-template-columns: 1fr;
        }

        .um-dash-panel.full {
          grid-column: auto;
        }

        .um-dash-hero {
          padding: 20px;
        }

        .um-dash-chart-row {
          grid-template-columns: 90px 1fr 35px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // =====================================================
  // 2. OUTILS GENERAUX
  // =====================================================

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
    const result = Number(value);
    return Number.isFinite(result) ? result : 0;
  }

  function formatNumber(value) {
    return number(value).toLocaleString('fr-FR');
  }

  function formatMoney(value, currency) {
    return number(value).toLocaleString('fr-FR', {
      maximumFractionDigits: 0
    }) + ' ' + (currency || 'XAF');
  }

  function getOrgId() {
    const org = UM.organization();
    return org && org.id ? org.id : null;
  }

  function belongsToOrg(row, orgId) {
    return (
      row &&
      (
        row.orgId === orgId ||
        row.organization_id === orgId
      )
    );
  }

  async function loadStore(store, orgId) {
    const rows = await UM.all(store);

    return (rows || []).filter(row =>
      belongsToOrg(row, orgId)
    );
  }

  function getField(row, names) {
    for (const name of names) {
      if (
        row &&
        row[name] !== undefined &&
        row[name] !== null &&
        row[name] !== ''
      ) {
        return row[name];
      }
    }

    return null;
  }

  function getProjectId(row) {
    return getField(row, [
      'projectId',
      'project_id'
    ]);
  }

  function getRegion(row) {
    return getField(row, [
      'region',
      'prefecture',
      'subPrefecture',
      'sub_prefecture',
      'locality'
    ]);
  }

  function getDate(row) {
    return getField(row, [
      'startDate',
      'start_date',
      'date',
      'createdAt',
      'created_at'
    ]);
  }

  function statusLabel(status) {
    const values = {
      draft: 'Brouillon',
      planned: 'Planifié',
      ongoing: 'En cours',
      active: 'Actif',
      completed: 'Terminé',
      closed: 'Clôturé',
      cancelled: 'Annulé',
      pending: 'En attente',
      approved: 'Validé',
      rejected: 'Rejeté'
    };

    return values[String(status || '').toLowerCase()] ||
      text(status);
  }

  function makeSectionTitle(title, subtitle) {
    return h(
      'div',
      { className: 'um-dash-section-title' },
      h('h3', null, title),
      subtitle ? h('small', null, subtitle) : null
    );
  }

  function makePanel(title, content, full) {
    return h(
      'section',
      {
        className: 'um-dash-panel' + (full ? ' full' : '')
      },
      h('h3', null, title),
      content
    );
  }

  function makeEmpty(message) {
    return h(
      'div',
      { className: 'um-dash-empty' },
      message
    );
  }

  // =====================================================
  // 3. FILTRES
  // =====================================================

  function uniqueRegions(records) {
    const values = new Set();

    records.forEach(row => {
      const region = getRegion(row);
      if (region) values.add(String(region));
    });

    return Array.from(values).sort((a, b) =>
      a.localeCompare(b, 'fr')
    );
  }

  function makeSelect(label, options, selectedValue) {
    const select = h(
      'select',
      { 'aria-label': label }
    );

    options.forEach(item => {
      select.appendChild(
        h(
          'option',
          {
            value: item.value,
            selected: item.value === selectedValue
          },
          item.label
        )
      );
    });

    const wrapper = h(
      'div',
      { className: 'um-dash-filter' },
      h('label', null, label),
      select
    );

    return {
      wrapper,
      input: select
    };
  }

  function filterByDate(rows, from, to) {
    if (!from && !to) return rows;

    return rows.filter(row => {
      const rawDate = getDate(row);

      if (!rawDate) return true;

      const date = String(rawDate).slice(0, 10);

      if (from && date < from) return false;
      if (to && date > to) return false;

      return true;
    });
  }

  function applyFilters(data, filters) {
    let projects = data.projects.slice();
    let beneficiaries = data.beneficiaries.slice();
    let activities = data.activities.slice();
    let indicators = data.indicators.slice();

    if (filters.project) {
      projects = projects.filter(row =>
        row.id === filters.project
      );

      beneficiaries = beneficiaries.filter(row =>
        getProjectId(row) === filters.project
      );

      activities = activities.filter(row =>
        getProjectId(row) === filters.project
      );

      indicators = indicators.filter(row =>
        getProjectId(row) === filters.project
      );
    }

    if (filters.region) {
      const matchesRegion = row =>
        String(getRegion(row) || '') === filters.region;

      projects = projects.filter(matchesRegion);
      beneficiaries = beneficiaries.filter(matchesRegion);
      activities = activities.filter(matchesRegion);
    }

    projects = filterByDate(projects, filters.from, filters.to);
    beneficiaries = filterByDate(beneficiaries, filters.from, filters.to);
    activities = filterByDate(activities, filters.from, filters.to);
    indicators = filterByDate(indicators, filters.from, filters.to);

    return {
      projects,
      beneficiaries,
      activities,
      indicators
    };
  }

  // =====================================================
  // 4. CARTES KPI
  // =====================================================

  function makeKpi(icon, label, value, description) {
    return h(
      'article',
      { className: 'um-dash-kpi' },
      h(
        'div',
        { className: 'um-dash-kpi-top' },
        h('span', { className: 'um-dash-kpi-icon' }, icon)
      ),
      h('span', { className: 'um-dash-kpi-label' }, label),
      h('strong', { className: 'um-dash-kpi-value' }, value),
      h(
        'small',
        { className: 'um-dash-kpi-description' },
        description || ''
      )
    );
  }

  function countActiveProjects(projects) {
    return projects.filter(row => {
      const status = String(row.status || '').toLowerCase();

      return [
        'ongoing',
        'active',
        'in_progress',
        'en_cours'
      ].includes(status);
    }).length;
  }

  function sumBudget(projects) {
    return projects.reduce((total, row) => {
      return total + number(
        getField(row, [
          'budget',
          'budgetAmount',
          'budget_amount'
        ])
      );
    }, 0);
  }

  function getCurrency(projects) {
    const currencies = projects
      .map(row => row.currency)
      .filter(Boolean);

    return currencies.length
      ? currencies[0]
      : 'XAF';
  }

  // =====================================================
  // 5. GRAPHIQUES EN BARRES
  // =====================================================

  function countBy(rows, keyNames) {
    const counts = {};

    rows.forEach(row => {
      const value = getField(row, keyNames) || 'Non renseigné';
      counts[String(value)] = (counts[String(value)] || 0) + 1;
    });

    return counts;
  }

  function makeBarChart(items, colors) {
    const entries = Object.entries(items || {});

    if (!entries.length) {
      return makeEmpty('Aucune donnée disponible pour ce graphique.');
    }

    const maximum = Math.max(
      1,
      ...entries.map(item => number(item[1]))
    );

    const chart = h(
      'div',
      { className: 'um-dash-chart' }
    );

    entries.forEach(([label, value], index) => {
      const width = Math.max(
        0,
        Math.min(100, number(value) / maximum * 100)
      );

      const color = colors
        ? colors[index % colors.length]
        : COLORS.green;

      chart.appendChild(
        h(
          'div',
          { className: 'um-dash-chart-row' },
          h(
            'span',
            { className: 'um-dash-chart-label' },
            statusLabel(label)
          ),
          h(
            'div',
            { className: 'um-dash-chart-track' },
            h(
              'div',
              {
                className: 'um-dash-chart-bar',
                style: {
                  width: width + '%',
                  background: color
                }
              }
            )
          ),
          h(
            'strong',
            { className: 'um-dash-chart-value' },
            formatNumber(value)
          )
        )
      );
    });

    return chart;
  }

  // =====================================================
  // 6. GRAPHIQUE CIRCULAIRE
  // =====================================================

  function makeDonutChart(items) {
    const entries = Object.entries(items || {})
      .filter(item => number(item[1]) > 0);

    const total = entries.reduce(
      (sum, item) => sum + number(item[1]),
      0
    );

    if (!total) {
      return makeEmpty('Aucune donnée disponible pour ce graphique.');
    }

    const colors = [
      COLORS.green,
      COLORS.brown,
      COLORS.burgundy,
      '#8BA98A',
      '#B89B7D'
    ];

    let current = 0;

    const segments = entries.map((item, index) => {
      const start = current;
      current += number(item[1]) / total * 100;

      return colors[index % colors.length] +
        ' ' + start + '% ' + current + '%';
    });

    const donut = h(
      'div',
      {
        className: 'um-dash-donut',
        style: {
          background: 'conic-gradient(' + segments.join(',') + ')'
        }
      },
      h(
        'div',
        { className: 'um-dash-donut-center' },
        h('strong', null, formatNumber(total)),
        h('small', null, 'Enregistrements')
      )
    );

    const legend = h(
      'div',
      { className: 'um-dash-legend' }
    );

    entries.forEach((item, index) => {
      legend.appendChild(
        h(
          'div',
          { className: 'um-dash-legend-item' },
          h(
            'span',
            {
              className: 'um-dash-legend-dot',
              style: {
                background: colors[index % colors.length]
              }
            }
          ),
          h(
            'span',
            null,
            statusLabel(item[0]) + ' : ' +
            formatNumber(item[1])
          )
        )
      );
    });

    return h(
      'div',
      { className: 'um-dash-donut-wrap' },
      donut,
      legend
    );
  }

  // =====================================================
  // 7. COUVERTURE GEOGRAPHIQUE
  // =====================================================

  function makeGeographyPanel(data) {
    const records = [
      ...data.projects,
      ...data.activities,
      ...data.beneficiaries
    ];

    const regions = {};

    records.forEach(row => {
      const value = getRegion(row);

      if (value) {
        regions[value] = (regions[value] || 0) + 1;
      }
    });

    const entries = Object.entries(regions)
      .sort((a, b) => b[1] - a[1]);

    if (!entries.length) {
      return makeEmpty(
        'Aucune localisation administrative n’est encore renseignée.'
      );
    }

    const container = h(
      'div',
      { className: 'um-dash-geo' }
    );

    entries.slice(0, 8).forEach(([name, count]) => {
      container.appendChild(
        h(
          'div',
          { className: 'um-dash-geo-item' },
          h('strong', null, formatNumber(count)),
          h('small', null, name)
        )
      );
    });

    return container;
  }

  // =====================================================
  // 8. LISTES RECENTES
  // =====================================================

  function sortRecent(rows) {
    return rows.slice().sort((a, b) => {
      const dateA = getDate(a) || '';
      const dateB = getDate(b) || '';

      return String(dateB).localeCompare(String(dateA));
    });
  }

  function makeRecentActivities(rows) {
    const recent = sortRecent(rows).slice(0, 5);

    if (!recent.length) {
      return makeEmpty('Aucune activité enregistrée.');
    }

    const list = h(
      'div',
      { className: 'um-dash-list' }
    );

    recent.forEach(row => {
      list.appendChild(
        h(
          'div',
          { className: 'um-dash-list-item' },
          h(
            'div',
            null,
            h(
              'strong',
              null,
              text(row.name || row.title, 'Activité sans titre')
            ),
            h(
              'small',
              null,
              text(row.locality || row.region, 'Zone non renseignée')
            )
          ),
          h(
            'span',
            { className: 'um-dash-tag' },
            statusLabel(row.status)
          )
        )
      );
    });

    return list;
  }

  function makeRecentProjects(rows) {
    const recent = sortRecent(rows).slice(0, 5);

    if (!recent.length) {
      return makeEmpty('Aucun projet disponible.');
    }

    const list = h(
      'div',
      { className: 'um-dash-list' }
    );

    recent.forEach(row => {
      list.appendChild(
        h(
          'div',
          { className: 'um-dash-list-item' },
          h(
            'div',
            null,
            h('strong', null, text(row.name)),
            h(
              'small',
              null,
              text(row.code) + ' · ' +
              text(row.sector, 'Secteur non renseigné')
            )
          ),
          h(
            'span',
            { className: 'um-dash-tag' },
            statusLabel(row.status)
          )
        )
      );
    });

    return list;
  }

  // =====================================================
  // 9. RACCOURCIS
  // =====================================================

  function makeShortcut(icon, label, page) {
    return h(
      'button',
      {
        type: 'button',
        className: 'um-dash-shortcut',
        onclick: function () {
          UM.navigate(page);
        }
      },
      h(
        'span',
        { className: 'um-dash-shortcut-icon' },
        icon
      ),
      h('strong', null, label)
    );
  }

  // =====================================================
  // 10. CONSTRUCTION DU TABLEAU DE BORD
  // =====================================================

  UM.pages.accueil = {
    title: 'Accueil',

    async render(container) {
      installStyles();

      const org = UM.organization();

      if (!org || !org.id) {
        container.replaceChildren(
          h(
            'div',
            { className: 'um-dash-empty' },
            'Sélectionnez une organisation pour consulter le tableau de bord.'
          )
        );

        return;
      }

      const root = h(
        'div',
        { className: 'um-dash' }
      );

      container.replaceChildren(root);

      root.appendChild(
        h(
          'div',
          { className: 'um-dash-empty' },
          'Chargement des données du tableau de bord...'
        )
      );

      try {
        const [
          projects,
          beneficiaries,
          activities,
          indicators
        ] = await Promise.all([
          loadStore('projects', org.id),
          loadStore('beneficiaries', org.id),
          loadStore('activities', org.id),
          loadStore('indicators', org.id)
        ]);

        const data = {
          projects,
          beneficiaries,
          activities,
          indicators
        };

        const user = UM.user() || {};

        const filterBox = h(
          'div',
          { className: 'um-dash-filters' }
        );

        const projectOptions = [
          { value: '', label: 'Tous les projets' },
          ...projects.map(row => ({
            value: row.id,
            label: row.name || row.code || row.id
          }))
        ];

        const regions = uniqueRegions([
          ...projects,
          ...beneficiaries,
          ...activities
        ]);

        const regionOptions = [
          { value: '', label: 'Toutes les zones' },
          ...regions.map(value => ({
            value,
            label: value
          }))
        ];

        const projectFilter = makeSelect(
          'Projet',
          projectOptions,
          ''
        );

        const regionFilter = makeSelect(
          'Zone géographique',
          regionOptions,
          ''
        );

        const fromFilter = h(
          'div',
          { className: 'um-dash-filter' },
          h('label', null, 'Date de début'),
          h('input', {
            type: 'date',
            'aria-label': 'Date de début'
          })
        );

        const toFilter = h(
          'div',
          { className: 'um-dash-filter' },
          h('label', null, 'Date de fin'),
          h('input', {
            type: 'date',
            'aria-label': 'Date de fin'
          })
        );

        const resetButton = h(
          'button',
          {
            type: 'button',
            className: 'btn secondary',
            onclick: function () {
              projectFilter.input.value = '';
              regionFilter.input.value = '';
              fromFilter.querySelector('input').value = '';
              toFilter.querySelector('input').value = '';
              renderData();
            }
          },
          'Réinitialiser les filtres'
        );

        filterBox.append(
          projectFilter.wrapper,
          regionFilter.wrapper,
          fromFilter,
          toFilter,
          resetButton
        );

        root.replaceChildren(
          h(
            'header',
            { className: 'um-dash-hero' },
            h(
              'div',
              null,
              h(
                'h2',
                null,
                'Tableau de bord MEAL'
              ),
              h(
                'p',
                null,
                'Pilotage, suivi-évaluation, redevabilité et apprentissage.'
              ),
              h(
                'small',
                null,
                'Organisation : ' + text(org.name)
              )
            ),
            h(
              'div',
              { className: 'um-dash-hero-badge' },
              h('strong', null, text(user.full_name || user.email)),
              h(
                'br'
              ),
              h(
                'small',
                null,
                text(user.global_role || user.platform_role)
              )
            )
          ),
          filterBox
        );

        const content = h(
          'div',
          { className: 'um-dash-content' }
        );

        root.appendChild(content);

        function renderData() {
          const filtered = applyFilters(data, {
            project: projectFilter.input.value,
            region: regionFilter.input.value,
            from: fromFilter.querySelector('input').value,
            to: toFilter.querySelector('input').value
          });

          content.replaceChildren();

          const currency = getCurrency(filtered.projects);
          const budget = sumBudget(filtered.projects);

          const female = filtered.beneficiaries.filter(row =>
            String(row.sex || '').toLowerCase() === 'female'
          ).length;

          const male = filtered.beneficiaries.filter(row =>
            String(row.sex || '').toLowerCase() === 'male'
          ).length;

          const activeProjects = countActiveProjects(
            filtered.projects
          );

          const completedActivities =
            filtered.activities.filter(row =>
              ['completed', 'done', 'finished']
                .includes(String(row.status || '').toLowerCase())
            ).length;

          const kpis = h(
            'div',
            { className: 'um-dash-kpis' },
            makeKpi(
              '▣',
              'Projets',
              formatNumber(filtered.projects.length),
              activeProjects + ' projet(s) actif(s)'
            ),
            makeKpi(
              '♙',
              'Bénéficiaires',
              formatNumber(filtered.beneficiaries.length),
              female + ' femmes · ' + male + ' hommes'
            ),
            makeKpi(
              '▦',
              'Activités',
              formatNumber(filtered.activities.length),
              completedActivities + ' activité(s) terminée(s)'
            ),
            makeKpi(
              '▥',
              'Indicateurs',
              formatNumber(filtered.indicators.length),
              'Indicateurs enregistrés'
            ),
            makeKpi(
              '◈',
              'Budget prévisionnel',
              formatMoney(budget, currency),
              'Somme des budgets des projets filtrés'
            )
          );

          content.appendChild(
            makeSectionTitle(
              'Indicateurs clés',
              'Données accessibles pour l’organisation active'
            )
          );

          content.appendChild(kpis);

          const charts = h(
            'div',
            { className: 'um-dash-grid' }
          );

          charts.append(
            makePanel(
              'Projets par statut',
              makeBarChart(
                countBy(filtered.projects, ['status']),
                [COLORS.green, COLORS.brown, COLORS.burgundy]
              )
            ),
            makePanel(
              'Bénéficiaires par sexe',
              makeDonutChart({
                Femmes: female,
                Hommes: male,
                'Autres / non renseigné':
                  filtered.beneficiaries.length - female - male
              })
            ),
            makePanel(
              'Activités par statut',
              makeBarChart(
                countBy(filtered.activities, ['status']),
                [COLORS.green, COLORS.brown, COLORS.burgundy]
              )
            ),
            makePanel(
              'Indicateurs par statut',
              makeBarChart(
                countBy(filtered.indicators, ['status']),
                [COLORS.green, COLORS.brown, COLORS.burgundy]
              )
            )
          );

          content.appendChild(
            makeSectionTitle(
              'Analyse des données',
              'Graphiques recalculés selon les filtres sélectionnés'
            )
          );

          content.appendChild(charts);

          const recent = h(
            'div',
            { className: 'um-dash-grid' },
            makePanel(
              'Projets',
              makeRecentProjects(filtered.projects)
            ),
            makePanel(
              'Activités récentes',
              makeRecentActivities(filtered.activities)
            )
          );

          content.appendChild(
            makeSectionTitle(
              'Suivi opérationnel',
              'Enregistrements disponibles'
            )
          );

          content.appendChild(recent);

          const geography = h(
            'div',
            { className: 'um-dash-grid' },
            makePanel(
              'Couverture géographique',
              makeGeographyPanel(filtered)
            ),
            makePanel(
              'Cartographie interactive',
              h(
                'div',
                null,
                h(
                  'p',
                  null,
                  'Le tableau de bord présente les localités réellement renseignées.'
                ),
                h(
                  'p',
                  null,
                  'La carte interactive, les coordonnées GPS et les couches administratives seront connectées dans le module Cartographie.'
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'btn primary',
                    onclick: function () {
                      UM.navigate('cartographie');
                    }
                  },
                  'Ouvrir la cartographie'
                )
              )
            )
          );

          content.appendChild(
            makeSectionTitle(
              'Zones d’intervention',
              'Localisations présentes dans les enregistrements'
            )
          );

          content.appendChild(geography);

          const media = h(
            'div',
            { className: 'um-dash-grid' },
            makePanel(
              'Médiathèque et documents',
              h(
                'div',
                null,
                h(
                  'p',
                  null,
                  'Espace prévu pour les photos, vidéos, documents PDF, Word, Excel, PowerPoint et fichiers audio.'
                ),
                h(
                  'p',
                  null,
                  'Le stockage privé Supabase Storage sera relié aux métadonnées et aux permissions.'
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'btn secondary',
                    onclick: function () {
                      UM.navigate('mediatheque');
                    }
                  },
                  'Ouvrir la médiathèque'
                )
              )
            ),
            makePanel(
              'Publications et actualités',
              h(
                'div',
                null,
                h(
                  'p',
                  null,
                  'Espace prévu pour les actualités, résultats, événements et histoires de changement.'
                ),
                h(
                  'p',
                  null,
                  'Les témoignages et images de bénéficiaires devront respecter les règles de consentement.'
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'btn secondary',
                    onclick: function () {
                      UM.navigate('publications');
                    }
                  },
                  'Ouvrir les publications'
                )
              )
            )
          );

          content.appendChild(
            makeSectionTitle(
              'Documents et communication',
              'Espaces documentaires de la plateforme'
            )
          );

          content.appendChild(media);

          const validation = makePanel(
            'Validation et qualité des données',
            h(
              'div',
              null,
              h(
                'div',
                { className: 'um-dash-notice' },
                'Le module de validation structurée des données n’est pas encore connecté aux tables actuelles. Les nombres affichés représentent des enregistrements accessibles, et non des résultats officiellement validés.'
              ),
              h(
                'p',
                null,
                'Les taux de réalisation, les valeurs atteintes, les écarts aux cibles et les résultats validés seront calculés après connexion du dispositif de collecte et de validation.'
              )
            ),
            true
          );

          content.appendChild(
            makeSectionTitle(
              'Qualité et validation',
              'Transparence sur le statut des informations'
            )
          );

          content.appendChild(
            h(
              'div',
              { className: 'um-dash-grid' },
              validation,
              makePanel(
                'Rapports et évaluations',
                h(
                  'div',
                  null,
                  h(
                    'p',
                    null,
                    'Les rapports, évaluations et documents de suivi seront affichés ici lorsqu’ils seront enregistrés dans leurs modules respectifs.'
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'btn secondary',
                      onclick: function () {
                        UM.navigate('rapports');
                      }
                    },
                    'Consulter les rapports'
                  )
                )
              )
            )
          );

          content.appendChild(
            makeSectionTitle(
              'Accès rapide',
              'Accéder directement aux principaux modules'
            )
          );

          content.appendChild(
            h(
              'div',
              { className: 'um-dash-shortcuts' },
              makeShortcut('▰', 'Projets', 'projets'),
              makeShortcut('♙', 'Bénéficiaires', 'beneficiaires'),
              makeShortcut('▦', 'Activités', 'activites'),
              makeShortcut('▥', 'Indicateurs', 'indicateurs'),
              makeShortcut('⌖', 'Cartographie', 'cartographie'),
              makeShortcut('▧', 'Médiathèque', 'mediatheque'),
              makeShortcut('▤', 'Publications', 'publications'),
              makeShortcut('▤', 'Rapports', 'rapports'),
              makeShortcut('◉', 'Redevabilité', 'redevabilite'),
              makeShortcut('▱', 'Apprentissage', 'apprentissage')
            )
          );

          content.appendChild(
            h(
              'div',
              { className: 'um-dash-footer' },
              'U-MEAL PRO · Tableau de bord MEAL · Version ' +
              text(UM.VERSION, '7.0.0') +
              ' · Données de l’organisation active'
            )
          );
        }

        [
          projectFilter.input,
          regionFilter.input,
          fromFilter.querySelector('input'),
          toFilter.querySelector('input')
        ].forEach(input => {
          input.addEventListener('change', renderData);
        });

        renderData();

      } catch (error) {
        console.error(
          'U-MEAL PRO - Tableau de bord :',
          error
        );

        root.replaceChildren(
          h(
            'div',
            {
              className: 'um-dash-empty',
              role: 'alert'
            },
            'Impossible de charger les données du tableau de bord : ' +
            text(error.message)
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'btn secondary',
              onclick: function () {
                UM.refresh();
              }
            },
            'Réessayer'
          )
        );
      }
    }
  };

  console.info(
    'U-MEAL PRO : tableau de bord MEAL version 1.0 chargé.'
  );

})();
