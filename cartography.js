
/* =====================================================
   U-MEAL PRO
   CARTOGRAPHIE INTERACTIVE
   Version 2.0
   Leaflet + OpenStreetMap
   Marqueurs différenciés par statut
   Filtres + fiches projets + statistiques
   Isolation des données par organisation
   ===================================================== */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM || !UM.pages) {
    throw new Error(
      'U-MEAL PRO : pages.js doit être chargé avant cartography.js.'
    );
  }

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

  const STATUS_COLORS = {
    ongoing: COLORS.green,
    active: COLORS.green,
    en_cours: COLORS.green,
    completed: COLORS.blue,
    finished: COLORS.blue,
    termine: COLORS.blue,
    terminated: COLORS.blue,
    planned: COLORS.brown,
    planned_project: COLORS.brown,
    planned_status: COLORS.brown,
    suspended: COLORS.burgundy,
    cancelled: COLORS.grey,
    canceled: COLORS.grey,
    unknown: COLORS.grey
  };

  let leafletPromise = null;
  let activeMap = null;
  let activeMapToken = 0;

  /* =================================================
     1. CHARGEMENT DES STYLES LEAFLET
     ================================================= */

  function loadMapStyles() {
    if (
      document.querySelector(
        'link[data-umeal-leaflet="true"]'
      )
    ) {
      return;
    }

    const link = document.createElement('link');

    link.rel = 'stylesheet';
    link.href = LEAFLET_CSS;
    link.dataset.umealLeaflet = 'true';

    document.head.appendChild(link);
  }

  /* =================================================
     2. CHARGEMENT DE LEAFLET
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

      if (script) {
        if (script.dataset.umealLoaded === 'true' && window.L) {
          resolve(window.L);
          return;
        }

        script.addEventListener(
          'load',
          function () {
            if (window.L) {
              script.dataset.umealLoaded = 'true';
              resolve(window.L);
            } else {
              leafletPromise = null;
              reject(
                new Error('La bibliothèque Leaflet est indisponible.')
              );
            }
          },
          { once: true }
        );

        script.addEventListener(
          'error',
          function () {
            leafletPromise = null;
            reject(
              new Error('Impossible de charger Leaflet.')
            );
          },
          { once: true }
        );

        return;
      }

      script = document.createElement('script');

      script.src = LEAFLET_JS;
      script.async = true;
      script.dataset.umealLeaflet = 'true';

      script.onload = function () {
        if (window.L) {
          script.dataset.umealLoaded = 'true';
          resolve(window.L);
        } else {
          leafletPromise = null;
          reject(
            new Error('Leaflet n’a pas pu être initialisé.')
          );
        }
      };

      script.onerror = function () {
        leafletPromise = null;
        reject(
          new Error(
            'Échec du chargement de Leaflet. Vérifiez Internet.'
          )
        );
      };

      document.head.appendChild(script);
    });

    return leafletPromise;
  }

  /* =================================================
     3. STYLES DU MODULE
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
          repeat(auto-fit, minmax(150px, 1fr));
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
        min-width: 210px;
        flex: 1;
      }

      .umeal-map-filter label {
        color: #555555;
        font-size: 12px;
        font-weight: 600;
      }

      .umeal-map-filter select {
        width: 100%;
        min-height: 40px;
        padding: 8px 10px;
        border: 1px solid #D8E0D7;
        border-radius: 8px;
        background: #FFFFFF;
        color: #333333;
      }

      .umeal-map-button {
        min-height: 40px;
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

      .umeal-map-project-popup {
        min-width: 210px;
        line-height: 1.6;
      }

      .umeal-map-project-popup strong {
        color: #356B35;
        font-size: 14px;
      }

      .umeal-map-popup-line {
        margin-top: 3px;
        font-size: 12px;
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

      .umeal-project-marker {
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

      .umeal-project-marker span {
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
     4. OUTILS DE DONNÉES
     ================================================= */

  function safeValue(value) {
    if (
      value === null ||
      value === undefined ||
      value === ''
    ) {
      return 'Non renseigné';
    }

    return String(value);
  }

  function normalizeText(value) {
    return String(value || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\s-]+/g, '_');
  }

  function getProjectStatus(project) {
    return normalizeText(
      project.status ||
      project.statut ||
      project.project_status ||
      'unknown'
    );
  }

  function getStatusLabel(status) {
    const labels = {
      ongoing: 'En cours',
      active: 'Actif',
      en_cours: 'En cours',
      completed: 'Terminé',
      finished: 'Terminé',
      termine: 'Terminé',
      terminated: 'Clôturé',
      planned: 'Planifié',
      planned_project: 'Planifié',
      planned_status: 'Planifié',
      suspended: 'Suspendu',
      cancelled: 'Annulé',
      canceled: 'Annulé',
      unknown: 'Non renseigné'
    };

    return labels[status] || safeValue(status);
  }

  function getStatusColor(status) {
    return STATUS_COLORS[status] || COLORS.grey;
  }

  function getCoordinates(project) {
    const rawLatitude =
      project.latitude ??
      project.lat;

    const rawLongitude =
      project.longitude ??
      project.lng ??
      project.lon;

    if (
      rawLatitude === null ||
      rawLatitude === undefined ||
      rawLatitude === '' ||
      rawLongitude === null ||
      rawLongitude === undefined ||
      rawLongitude === ''
    ) {
      return null;
    }

    const latitude = Number(rawLatitude);
    const longitude = Number(rawLongitude);

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return null;
    }

    if (
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return null;
    }

    return [latitude, longitude];
  }

  function belongsToOrganization(project, orgId) {
    return (
      project.organization_id === orgId ||
      project.organizationId === orgId ||
      project.orgId === orgId
    );
  }

  async function loadProjects() {
    const organization =
      typeof UM.organization === 'function'
        ? UM.organization()
        : null;

    if (!organization || !organization.id) {
      return [];
    }

    const rows = await UM.all('projects');

    return (rows || []).filter(function (project) {
      return belongsToOrganization(
        project,
        organization.id
      );
    });
  }

  /* =================================================
     5. STATISTIQUES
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
     6. FICHE POPUP DU PROJET
     ================================================= */

  function createProjectPopup(project) {
    const wrapper = document.createElement('div');
    wrapper.className = 'umeal-map-project-popup';

    const title = document.createElement('strong');
    title.textContent = safeValue(project.name);

    const code = document.createElement('div');
    code.className = 'umeal-map-popup-line';
    code.textContent =
      'Code : ' + safeValue(project.code);

    const region = document.createElement('div');
    region.className = 'umeal-map-popup-line';
    region.textContent =
      'Région : ' + safeValue(project.region);

    const prefecture = document.createElement('div');
    prefecture.className = 'umeal-map-popup-line';
    prefecture.textContent =
      'Préfecture : ' + safeValue(project.prefecture);

    const locality = document.createElement('div');
    locality.className = 'umeal-map-popup-line';
    locality.textContent =
      'Localité : ' +
      safeValue(
        project.locality ||
        project.localite ||
        project.location
      );

    const status = getProjectStatus(project);

    const statusBadge = document.createElement('span');
    statusBadge.className = 'umeal-map-popup-status';
    statusBadge.textContent = getStatusLabel(status);
    statusBadge.style.backgroundColor =
      getStatusColor(status);

    wrapper.append(
      title,
      code,
      region,
      prefecture,
      locality,
      statusBadge
    );

    return wrapper;
  }

  /* =================================================
     7. MARQUEURS PERSONNALISÉS
     ================================================= */

  function createProjectIcon(L, project) {
    const status = getProjectStatus(project);
    const color = getStatusColor(status);

    return L.divIcon({
      className: '',
      html:
        '<div class="umeal-project-marker" style="background-color:' +
        color +
        '"><span></span></div>',
      iconSize: [30, 38],
      iconAnchor: [15, 36],
      popupAnchor: [0, -34]
    });
  }

  /* =================================================
     8. LÉGENDE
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

    legend.append(
      createLegendItem('En cours / Actif', COLORS.green),
      createLegendItem('Terminé', COLORS.blue),
      createLegendItem('Planifié', COLORS.brown),
      createLegendItem('Suspendu', COLORS.burgundy),
      createLegendItem('Autre statut', COLORS.grey)
    );

    container.appendChild(legend);
  }

  /* =================================================
     9. CONSTRUCTION DE LA CARTE
     ================================================= */

  async function renderInteractiveMap(
    container,
    projects,
    filterSelect,
    resultCount,
    fitButton
  ) {
    loadMapStyles();
    installMapStyles();

    const token = ++activeMapToken;

    const mapContainer = document.createElement('div');
    mapContainer.className = 'umeal-map-container';
    mapContainer.id = 'umeal-map-' + token;

    container.appendChild(mapContainer);

    try {
      const L = await loadLeaflet();

      if (
        !mapContainer.isConnected ||
        token !== activeMapToken
      ) {
        return;
      }

      if (activeMap) {
        activeMap.remove();
        activeMap = null;
      }

      const map = L.map(mapContainer, {
        center: RCA_CENTER,
        zoom: MAP_ZOOM,
        minZoom: 4,
        maxZoom: 18,
        scrollWheelZoom: true
      });

      activeMap = map;

      L.tileLayer(
        'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>'
        }
      ).addTo(map);

      const markerLayer = L.featureGroup().addTo(map);

      function getVisibleProjects() {
        const selectedStatus = filterSelect.value;

        return projects.filter(function (project) {
          if (!getCoordinates(project)) {
            return false;
          }

          if (
            selectedStatus &&
            getProjectStatus(project) !== selectedStatus
          ) {
            return false;
          }

          return true;
        });
      }

      function updateMarkers() {
        markerLayer.clearLayers();

        const visibleProjects = getVisibleProjects();

        visibleProjects.forEach(function (project) {
          const coordinates = getCoordinates(project);

          if (!coordinates) {
            return;
          }

          const marker = L.marker(coordinates, {
            icon: createProjectIcon(L, project),
            title: safeValue(project.name),
            alt: 'Projet : ' + safeValue(project.name)
          });

          marker.bindPopup(
            createProjectPopup(project)
          );

          marker.addTo(markerLayer);
        });

        resultCount.textContent =
          visibleProjects.length +
          ' projet(s) affiché(s) sur la carte';

        if (visibleProjects.length > 0) {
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

      filterSelect.addEventListener(
        'change',
        updateMarkers
      );

      fitButton.addEventListener(
        'click',
        function () {
          if (markerLayer.getLayers().length > 0) {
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
      );

      updateMarkers();

      setTimeout(function () {
        if (
          mapContainer.isConnected &&
          token === activeMapToken
        ) {
          map.invalidateSize();
        }
      }, 250);

    } catch (error) {
      console.error(
        'U-MEAL PRO - Cartographie :',
        error
      );

      if (!mapContainer.isConnected) {
        return;
      }

      mapContainer.innerHTML = '';

      const message = document.createElement('div');
      message.className = 'umeal-map-error';
      message.textContent =
        'La carte interactive ne peut pas être chargée. ' +
        'Vérifiez votre connexion Internet et réessayez.';

      mapContainer.appendChild(message);
    }
  }

  /* =================================================
     10. FILTRES
     ================================================= */

  function buildStatusFilter(projects) {
    const wrapper = document.createElement('div');
    wrapper.className = 'umeal-map-filter';

    const label = document.createElement('label');
    label.textContent = 'Filtrer les projets par statut';

    const select = document.createElement('select');

    const allOption = document.createElement('option');
    allOption.value = '';
    allOption.textContent = 'Tous les statuts';

    select.appendChild(allOption);

    const statuses = Array.from(
      new Set(projects.map(getProjectStatus))
    ).sort();

    statuses.forEach(function (status) {
      const option = document.createElement('option');
      option.value = status;
      option.textContent = getStatusLabel(status);
      select.appendChild(option);
    });

    wrapper.append(label, select);

    return {
      wrapper: wrapper,
      select: select
    };
  }

  /* =================================================
     11. MODULE CARTOGRAPHIE
     ================================================= */

  const originalPage = UM.pages.cartographie;

  UM.pages.cartographie = {
    title: 'Cartographie',

    async render(container) {
      activeMapToken++;

      if (activeMap) {
        activeMap.remove();
        activeMap = null;
      }

      container.innerHTML = '';

      installMapStyles();

      const heading = document.createElement('div');
      heading.className = 'page-heading';

      const title = document.createElement('h2');
      title.textContent = 'Cartographie des interventions';

      const description = document.createElement('p');
      description.textContent =
        'Visualisation géographique et suivi des projets de votre organisation.';

      heading.append(title, description);
      container.appendChild(heading);

      const loading = document.createElement('div');
      loading.className = 'card';
      loading.textContent =
        'Chargement des données géographiques...';

      container.appendChild(loading);

      try {
        const organization =
          typeof UM.organization === 'function'
            ? UM.organization()
            : null;

        if (!organization || !organization.id) {
          loading.textContent =
            'Sélectionnez une organisation pour consulter sa cartographie.';
          return;
        }

        const projects = await loadProjects();

        if (!loading.isConnected) {
          return;
        }

        loading.remove();

        const locatedProjects = projects.filter(function (project) {
          return getCoordinates(project) !== null;
        });

        const summary = document.createElement('div');
        summary.className = 'umeal-map-summary';

        summary.append(
          mapStat('Total des projets', projects.length),
          mapStat('Projets géolocalisés', locatedProjects.length),
          mapStat(
            'Projets sans coordonnées',
            projects.length - locatedProjects.length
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

        if (locatedProjects.length > 0) {
          note.textContent =
            locatedProjects.length +
            ' projet(s) possèdent des coordonnées GPS valides. ' +
            'Les marqueurs représentent uniquement les positions enregistrées.';
        } else {
          note.textContent =
            'Aucun projet ne possède actuellement de coordonnées GPS exploitables. ' +
            'La carte sera centrée sur la République centrafricaine. ' +
            'Aucune position fictive ne sera affichée.';
        }

        panel.appendChild(note);

        const toolbar = document.createElement('div');
        toolbar.className = 'umeal-map-toolbar';

        const filter = buildStatusFilter(projects);

        const fitButton = document.createElement('button');
        fitButton.type = 'button';
        fitButton.className = 'umeal-map-button';
        fitButton.textContent = 'Recentrer la carte';
        fitButton.disabled = locatedProjects.length === 0;

        const resultCount = document.createElement('span');
        resultCount.className = 'umeal-map-result-count';
        resultCount.textContent =
          locatedProjects.length +
          ' projet(s) géolocalisé(s)';

        toolbar.append(
          filter.wrapper,
          fitButton,
          resultCount
        );

        panel.appendChild(toolbar);

        createLegend(panel);

        container.appendChild(panel);

        const mapSection = document.createElement('section');
        mapSection.className = 'umeal-map-wrapper';

        container.appendChild(mapSection);

        await renderInteractiveMap(
          mapSection,
          projects,
          filter.select,
          resultCount,
          fitButton
        );

        const source = document.createElement('small');
        source.style.display = 'block';
        source.style.marginTop = '10px';
        source.style.color = '#777777';

        source.textContent =
          'Fond cartographique : OpenStreetMap. ' +
          'Données : projets de l’organisation active dans U-MEAL PRO.';

        container.appendChild(source);

        if (originalPage) {
          console.info(
            'U-MEAL PRO : cartographie interactive v2.0 chargée.'
          );
        }

      } catch (error) {
        console.error(
          'U-MEAL PRO - Erreur cartographique :',
          error
        );

        if (loading.isConnected) {
          loading.className = 'umeal-map-error';
          loading.textContent =
            'Impossible de charger les données cartographiques. ' +
            'Vérifiez les données de l’organisation et réessayez.';
        }
      }
    }
  };

  console.log(
    'U-MEAL PRO : module cartographique v2.0 préparé.'
  );

})();
