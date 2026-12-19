/* =====================================================
   U-MEAL PRO
   CARTOGRAPHIE INTERACTIVE
   Version 1.0
   Leaflet + OpenStreetMap
   Projets géolocalisés
   ===================================================== */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM || !UM.pages) {
    throw new Error(
      'U-MEAL PRO : pages.js doit être chargé avant cartography.js.'
    );
  }

  const h = UM.h;

  const LEAFLET_JS =
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';

  const LEAFLET_CSS =
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';

  const RCA_CENTER = [6.6111, 20.9394];

  const MAP_ZOOM = 6;

  let leafletPromise = null;
  let activeMap = null;

  /* =================================================
     1. CHARGEMENT DES STYLES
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

    leafletPromise = new Promise(
      function (resolve, reject) {

        const existing = document.querySelector(
          'script[data-umeal-leaflet="true"]'
        );

        if (existing) {
          existing.addEventListener(
            'load',
            function () {
              if (window.L) {
                resolve(window.L);
              } else {
                reject(
                  new Error(
                    'La bibliothèque Leaflet est indisponible.'
                  )
                );
              }
            },
            { once: true }
          );

          existing.addEventListener(
            'error',
            function () {
              leafletPromise = null;

              reject(
                new Error(
                  'Impossible de charger Leaflet.'
                )
              );
            },
            { once: true }
          );

          return;
        }

        const script = document.createElement('script');

        script.src = LEAFLET_JS;
        script.async = true;
        script.dataset.umealLeaflet = 'true';

        script.onload = function () {
          if (window.L) {
            resolve(window.L);
          } else {
            leafletPromise = null;

            reject(
              new Error(
                'Leaflet n’a pas pu être initialisé.'
              )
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
      }
    );

    return leafletPromise;
  }


  /* =================================================
     3. STYLES DE LA CARTOGRAPHIE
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

      .umeal-map-container {
        width: 100%;
        height: 480px;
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
        margin-top: 13px;
        font-size: 12px;
        color: #555555;
      }

      .umeal-map-dot {
        display: inline-block;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        margin-right: 5px;
        background: #356B35;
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
        min-width: 180px;
        line-height: 1.6;
      }

      .umeal-map-project-popup strong {
        color: #356B35;
      }

      @media (max-width: 600px) {
        .umeal-map-container {
          height: 390px;
          min-height: 300px;
        }

        .umeal-map-panel {
          padding: 10px;
        }
      }
    `;

    document.head.appendChild(style);
  }


  /* =================================================
     4. OUTILS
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


  function getCoordinates(project) {
    const latitude = Number(
      project.latitude ??
      project.lat
    );

    const longitude = Number(
      project.longitude ??
      project.lng ??
      project.lon
    );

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

    // Les coordonnées nulles ou vides ne sont pas
    // interprétées comme des positions GPS.
    if (
      project.latitude === null ||
      project.latitude === undefined ||
      project.latitude === '' ||
      project.longitude === null ||
      project.longitude === undefined ||
      project.longitude === ''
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

    return (rows || []).filter(
      project =>
        belongsToOrganization(
          project,
          organization.id
        )
    );
  }


  /* =================================================
     5. CONSTRUCTION DES CARTES KPI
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
     6. CONTENU DES POPUPS
     ================================================= */

  function createProjectPopup(project) {
    const wrapper = document.createElement('div');

    wrapper.className =
      'umeal-map-project-popup';

    const title = document.createElement('strong');
    title.textContent = safeValue(project.name);

    const code = document.createElement('div');
    code.textContent =
      'Code : ' + safeValue(project.code);

    const status = document.createElement('div');
    status.textContent =
      'Statut : ' + safeValue(project.status);

    const region = document.createElement('div');
    region.textContent =
      'Région : ' + safeValue(project.region);

    const prefecture = document.createElement('div');
    prefecture.textContent =
      'Préfecture : ' + safeValue(project.prefecture);

    wrapper.append(
      title,
      code,
      status,
      region,
      prefecture
    );

    return wrapper;
  }


  /* =================================================
     7. INITIALISATION DE LA CARTE
     ================================================= */

  async function renderInteractiveMap(container, projects) {
    loadMapStyles();
    installMapStyles();

    const coordinatesProjects = projects
      .map(project => ({
        project,
        coordinates: getCoordinates(project)
      }))
      .filter(item => item.coordinates !== null);

    const mapContainer = document.createElement('div');

    mapContainer.className =
      'umeal-map-container';

    mapContainer.id =
      'umeal-map-' + Date.now();

    container.appendChild(mapContainer);

    try {
      const L = await loadLeaflet();

      // Vérifier que la page est toujours affichée.
      if (!mapContainer.isConnected) {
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

      const markers = [];

      coordinatesProjects.forEach(item => {
        const marker = L.marker(
          item.coordinates
        );

        marker.bindPopup(
          createProjectPopup(item.project)
        );

        marker.addTo(map);

        markers.push(marker);
      });

      if (markers.length > 0) {
        const group = L.featureGroup(markers);

        map.fitBounds(
          group.getBounds().pad(0.25),
          {
            maxZoom: 9
          }
        );
      }

      setTimeout(function () {
        if (mapContainer.isConnected) {
          map.invalidateSize();
        }
      }, 250);

    } catch (error) {
      console.error(
        'U-MEAL PRO - Cartographie :',
        error
      );

      mapContainer.innerHTML = '';

      const message = document.createElement('div');

      message.className =
        'umeal-map-error';

      message.textContent =
        'La carte interactive ne peut pas être chargée. ' +
        'Vérifiez votre connexion Internet et réessayez.';

      mapContainer.appendChild(message);
    }
  }


  /* =================================================
     8. MODULE CARTOGRAPHIE
     ================================================= */

  const originalPage = UM.pages.cartographie;

  UM.pages.cartographie = {
    title: 'Cartographie',

    async render(container) {

      if (activeMap) {
        activeMap.remove();
        activeMap = null;
      }

      container.innerHTML = '';

      const title = document.createElement('div');

      title.className = 'page-heading';

      const heading = document.createElement('h2');

      heading.textContent =
        'Cartographie des interventions';

      const description =
        document.createElement('p');

      description.textContent =
        'Visualisation géographique des projets de votre organisation.';

      title.append(heading, description);

      container.appendChild(title);

      installMapStyles();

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

        const locatedProjects = projects.filter(
          project => getCoordinates(project) !== null
        );

        const summary =
          document.createElement('div');

        summary.className =
          'umeal-map-summary';

        summary.append(
          mapStat(
            'Projets',
            projects.length
          ),
          mapStat(
            'Projets géolocalisés',
            locatedProjects.length
          ),
          mapStat(
            'Projets sans coordonnées',
            projects.length - locatedProjects.length
          )
        );

        container.appendChild(summary);

        const panel =
          document.createElement('section');

        panel.className =
          'umeal-map-panel';

        const mapTitle =
          document.createElement('h3');

        mapTitle.textContent =
          'Carte interactive de la République centrafricaine';

        panel.appendChild(mapTitle);

        const note =
          document.createElement('div');

        note.className =
          'umeal-map-note';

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

        const legend =
          document.createElement('div');

        legend.className =
          'umeal-map-legend';

        const legendItem =
          document.createElement('span');

        const dot =
          document.createElement('span');

        dot.className =
          'umeal-map-dot';

        legendItem.append(
          dot,
          document.createTextNode(
            'Projet enregistré'
          )
        );

        legend.appendChild(legendItem);

        panel.appendChild(legend);

        container.appendChild(panel);

        const mapSection =
          document.createElement('section');

        mapSection.className =
          'umeal-map-wrapper';

        container.appendChild(mapSection);

        await renderInteractiveMap(
          mapSection,
          projects
        );

        const source =
          document.createElement('small');

        source.style.display = 'block';
        source.style.marginTop = '10px';
        source.style.color = '#777777';

        source.textContent =
          'Fond cartographique : OpenStreetMap. ' +
          'Données des projets : organisation active dans U-MEAL PRO.';

        container.appendChild(source);

        if (originalPage) {
          console.info(
            'U-MEAL PRO : cartographie interactive v1.0 chargée.'
          );
        }

      } catch (error) {
        console.error(error);

        loading.className =
          'umeal-map-error';

        loading.textContent =
          'Impossible de charger les données cartographiques. ' +
          'Vérifiez votre connexion et réessayez.';
      }
    }
  };


  console.log(
    'U-MEAL PRO : module cartographique v1.0 préparé.'
  );

})();
