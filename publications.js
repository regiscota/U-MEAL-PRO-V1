/* ============================================================
   U-MEAL PRO
   MODULE PUBLICATIONS ET COMMUNICATION
   VERSION 1.0.0

   Fonctionnalités :
   - Tableau de bord
   - Actualités
   - Activités
   - Événements
   - Résultats
   - Témoignages
   - Histoires de changement
   - Reportages photo et vidéo
   - Création et modification
   - Circuit de validation
   - Publication et archivage
   - Recherche et filtres
   - Stockage local temporaire

   Compatible :
   - core.js
   - ui.js
   - pages.js
   - app.js

   Médiathèque :
   - Interface UM.mediaLibrary préservée
   - Aucune modification de mediatheque.js

   IMPORTANT :
   Version locale en attente de validation
   du schéma Supabase publications.
   ============================================================ */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error(
      'U-MEAL PRO : le noyau UM est indisponible.'
    );
    return;
  }

  const VERSION = '1.0.0';

  const COLORS = {
    green: '#356B35',
    brown: '#79502F',
    burgundy: '#713C45',
    white: '#FFFFFF',
    light: '#F4F7F4',
    border: '#E4EAE4',
    text: '#29352D',
    muted: '#718071',
    blue: '#2875A7',
    orange: '#C27A25',
    red: '#B74646'
  };

  const TYPES = [
    {
      key: 'news',
      label: 'Actualité',
      icon: '▤'
    },
    {
      key: 'activity',
      label: 'Activité',
      icon: '▦'
    },
    {
      key: 'event',
      label: 'Événement',
      icon: '◷'
    },
    {
      key: 'result',
      label: 'Résultat',
      icon: '✓'
    },
    {
      key: 'testimonial',
      label: 'Témoignage',
      icon: '❝'
    },
    {
      key: 'success_story',
      label: 'Histoire de changement',
      icon: '★'
    },
    {
      key: 'photo_report',
      label: 'Reportage photo',
      icon: '▧'
    },
    {
      key: 'video_report',
      label: 'Reportage vidéo',
      icon: '▶'
    }
  ];

  const STATUSES = [
    {
      key: 'draft',
      label: 'Brouillon',
      color: COLORS.muted
    },
    {
      key: 'submitted',
      label: 'Soumis pour validation',
      color: COLORS.blue
    },
    {
      key: 'approved',
      label: 'Validé',
      color: COLORS.green
    },
    {
      key: 'published',
      label: 'Publié',
      color: COLORS.brown
    },
    {
      key: 'archived',
      label: 'Archivé',
      color: COLORS.burgundy
    }
  ];

  const STORAGE_PREFIX = 'umeal_publications_v1_';

  let root = null;
  let publications = [];
  let currentFilter = 'all';
  let searchText = '';
  let editingId = null;

  /* ============================================================
     1. OUTILS GÉNÉRAUX
     ============================================================ */

  function escapeHTML(value) {
    return String(value ?? '').replace(
      /[&<>"']/g,
      function (character) {
        return {
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#039;'
        }[character];
      }
    );
  }

  function getOrganizationId() {
    if (typeof UM.requireOrganization === 'function') {
      try {
        const organization = UM.requireOrganization();

        if (typeof organization === 'string') {
          return organization;
        }

        if (organization && organization.id) {
          return organization.id;
        }
      } catch (error) {
        // Recherche complémentaire.
      }
    }

    if (typeof UM.organization === 'function') {
      const organization = UM.organization();

      if (organization && organization.id) {
        return organization.id;
      }
    }

    return (
      UM.state?.organizationId ||
      UM.state?.activeOrganizationId ||
      UM.state?.organization?.id ||
      UM.state?.activeOrganization?.id ||
      null
    );
  }

  function getOrganizationName() {
    if (typeof UM.organization === 'function') {
      const organization = UM.organization();

      if (organization) {
        return organization.name ||
          'Organisation active';
      }
    }

    return 'Organisation active';
  }

  function getUserName() {
    const profile = UM.state?.profile || {};

    return (
      profile.full_name ||
      profile.name ||
      profile.email ||
      'Utilisateur'
    );
  }

  function notify(message, type) {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type || 'success');
    } else {
      window.alert(message);
    }
  }

  function generateId() {
    if (
      window.crypto &&
      typeof window.crypto.randomUUID === 'function'
    ) {
      return window.crypto.randomUUID();
    }

    return (
      'PUB-' +
      Date.now() +
      '-' +
      Math.random().toString(36).substring(2, 9)
    );
  }

  function formatDate(value) {
    if (!value) return 'Non renseignée';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Non renseignée';
    }

    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  }

  function getType(key) {
    return TYPES.find(item => item.key === key) ||
      TYPES[0];
  }

  function getStatus(key) {
    return STATUSES.find(item => item.key === key) ||
      STATUSES[0];
  }

  function getStorageKey() {
    const organizationId = getOrganizationId();

    return STORAGE_PREFIX +
      (organizationId || 'sans-organisation');
  }

  /* ============================================================
     2. STOCKAGE LOCAL
     ============================================================ */

  function loadLocalPublications() {
    try {
      const stored = localStorage.getItem(
        getStorageKey()
      );

      publications = stored
        ? JSON.parse(stored)
        : [];

      if (!Array.isArray(publications)) {
        publications = [];
      }
    } catch (error) {
      publications = [];

      notify(
        'Impossible de lire les publications locales.',
        'error'
      );
    }
  }

  function saveLocalPublications() {
    try {
      localStorage.setItem(
        getStorageKey(),
        JSON.stringify(publications)
      );

      return true;
    } catch (error) {
      notify(
        'Stockage local indisponible ou saturé.',
        'error'
      );

      return false;
    }
  }

  /* ============================================================
     3. STYLES
     ============================================================ */

  function styles() {
    return `
      <style>
        .um-pub {
          color: ${COLORS.text};
          width: 100%;
        }

        .um-pub *,
        .um-pub *::before,
        .um-pub *::after {
          box-sizing: border-box;
        }

        .um-pub-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 15px;
          margin-bottom: 22px;
        }

        .um-pub-header h2 {
          margin: 0 0 6px;
          color: ${COLORS.green};
          font-size: 25px;
        }

        .um-pub-header p {
          color: ${COLORS.muted};
          margin: 0;
          line-height: 1.5;
        }

        .um-pub-actions {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .um-pub-btn {
          border: 0;
          border-radius: 8px;
          padding: 10px 15px;
          cursor: pointer;
          font-weight: 700;
          font-size: 13px;
          min-height: 40px;
        }

        .um-pub-primary {
          background: ${COLORS.green};
          color: white;
        }

        .um-pub-secondary {
          background: ${COLORS.light};
          color: ${COLORS.text};
          border: 1px solid ${COLORS.border};
        }

        .um-pub-danger {
          background: #FCEEEE;
          color: ${COLORS.red};
          border: 1px solid #F0D0D0;
        }

        .um-pub-stats {
          display: grid;
          grid-template-columns:
            repeat(auto-fit, minmax(145px, 1fr));
          gap: 12px;
          margin-bottom: 22px;
        }

        .um-pub-stat {
          background: white;
          border: 1px solid ${COLORS.border};
          border-radius: 11px;
          padding: 16px;
          box-shadow: 0 2px 7px rgba(0,0,0,.035);
        }

        .um-pub-stat-value {
          font-size: 27px;
          font-weight: 800;
          color: ${COLORS.green};
        }

        .um-pub-stat-label {
          font-size: 12px;
          color: ${COLORS.muted};
          margin-top: 5px;
        }

        .um-pub-card {
          background: white;
          border: 1px solid ${COLORS.border};
          border-radius: 11px;
          padding: 17px;
          margin-bottom: 17px;
        }

        .um-pub-card h3 {
          margin: 0 0 14px;
          font-size: 16px;
          color: ${COLORS.green};
        }

        .um-pub-toolbar {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
          margin-bottom: 15px;
        }

        .um-pub-toolbar input,
        .um-pub-toolbar select {
          min-height: 42px;
          padding: 9px 12px;
          border: 1px solid ${COLORS.border};
          border-radius: 8px;
          background: white;
          flex: 1;
          min-width: 150px;
        }

        .um-pub-list {
          display: grid;
          grid-template-columns:
            repeat(auto-fit, minmax(250px, 1fr));
          gap: 13px;
        }

        .um-pub-item {
          border: 1px solid ${COLORS.border};
          border-radius: 10px;
          padding: 15px;
          background: white;
          min-width: 0;
        }

        .um-pub-item h4 {
          margin: 10px 0 7px;
          font-size: 16px;
          color: ${COLORS.text};
          overflow-wrap: anywhere;
        }

        .um-pub-item p {
          color: ${COLORS.muted};
          font-size: 13px;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .um-pub-tag {
          display: inline-block;
          padding: 5px 9px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 700;
          background: ${COLORS.light};
          color: ${COLORS.green};
          margin-right: 4px;
          margin-bottom: 4px;
        }

        .um-pub-status {
          display: inline-block;
          padding: 5px 9px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 700;
          background: ${COLORS.light};
        }

        .um-pub-item-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 12px;
        }

        .um-pub-item-actions button {
          padding: 7px 9px;
          font-size: 11px;
          border-radius: 6px;
        }

        .um-pub-empty {
          text-align: center;
          padding: 35px 15px;
          color: ${COLORS.muted};
          border: 1px dashed ${COLORS.border};
          border-radius: 10px;
        }

        .um-pub-form-overlay {
          position: fixed;
          inset: 0;
          z-index: 99999;
          background: rgba(0,0,0,.58);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 15px;
          overflow-y: auto;
        }

        .um-pub-form {
          background: white;
          width: 100%;
          max-width: 680px;
          max-height: 95vh;
          overflow-y: auto;
          border-radius: 13px;
          padding: 22px;
          box-shadow: 0 10px 35px rgba(0,0,0,.2);
        }

        .um-pub-form h3 {
          color: ${COLORS.green};
          margin: 0 0 18px;
        }

        .um-pub-fields {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 13px;
        }

        .um-pub-field {
          min-width: 0;
        }

        .um-pub-field.full {
          grid-column: 1 / -1;
        }

        .um-pub-field label {
          display: block;
          font-size: 12px;
          font-weight: 700;
          margin-bottom: 6px;
        }

        .um-pub-field input,
        .um-pub-field textarea,
        .um-pub-field select {
          width: 100%;
          min-height: 42px;
          border: 1px solid ${COLORS.border};
          border-radius: 7px;
          padding: 10px;
          font: inherit;
          background: white;
        }

        .um-pub-field textarea {
          min-height: 110px;
          resize: vertical;
        }

        .um-pub-form-footer {
          display: flex;
          gap: 9px;
          justify-content: flex-end;
          flex-wrap: wrap;
          margin-top: 20px;
        }

        .um-pub-notice {
          padding: 12px;
          border-radius: 8px;
          background: #FFF7E8;
          border: 1px solid #EAD7A8;
          color: #77551F;
          font-size: 12px;
          line-height: 1.5;
          margin-bottom: 15px;
        }

        @media(max-width:600px) {
          .um-pub-header {
            align-items: flex-start;
          }

          .um-pub-header h2 {
            font-size: 21px;
          }

          .um-pub-actions {
            width: 100%;
          }

          .um-pub-actions button {
            flex: 1;
          }

          .um-pub-fields {
            grid-template-columns: 1fr;
          }

          .um-pub-field.full {
            grid-column: auto;
          }

          .um-pub-form {
            padding: 16px;
          }

          .um-pub-list {
            grid-template-columns: 1fr;
          }
        }
      </style>
    `;
  }

  /* ============================================================
     4. STATISTIQUES
     ============================================================ */

  function getStatistics() {
    return {
      total: publications.length,

      drafts: publications.filter(
        item => item.status === 'draft'
      ).length,

      submitted: publications.filter(
        item => item.status === 'submitted'
      ).length,

      approved: publications.filter(
        item => item.status === 'approved'
      ).length,

      published: publications.filter(
        item => item.status === 'published'
      ).length,

      archived: publications.filter(
        item => item.status === 'archived'
      ).length
    };
  }

  function renderStats() {
    const stats = getStatistics();

    const items = [
      {
        label: 'Total publications',
        value: stats.total,
        color: COLORS.green
      },
      {
        label: 'Brouillons',
        value: stats.drafts,
        color: COLORS.muted
      },
      {
        label: 'En validation',
        value: stats.submitted,
        color: COLORS.blue
      },
      {
        label: 'Validées',
        value: stats.approved,
        color: COLORS.green
      },
      {
        label: 'Publiées',
        value: stats.published,
        color: COLORS.brown
      },
      {
        label: 'Archivées',
        value: stats.archived,
        color: COLORS.burgundy
      }
    ];

    return `
      <div class="um-pub-stats">
        ${items.map(item => `
          <div class="um-pub-stat">
            <div
              class="um-pub-stat-value"
              style="color:${item.color}"
            >
              ${item.value}
            </div>

            <div class="um-pub-stat-label">
              ${item.label}
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  /* ============================================================
     5. LISTE DES PUBLICATIONS
     ============================================================ */

  function getFilteredPublications() {
    return publications.filter(item => {
      const matchesStatus =
        currentFilter === 'all' ||
        item.status === currentFilter;

      const text = [
        item.title,
        item.content,
        item.category,
        item.project,
        item.author
      ].join(' ').toLowerCase();

      const matchesSearch =
        !searchText ||
        text.includes(searchText.toLowerCase());

      return matchesStatus && matchesSearch;
    });
  }

  function renderPublicationCard(item) {
    const type = getType(item.category);
    const status = getStatus(item.status);

    return `
      <article class="um-pub-item">

        <span class="um-pub-tag">
          ${type.icon}
          ${escapeHTML(type.label)}
        </span>

        <span
          class="um-pub-status"
          style="color:${status.color}"
        >
          ${escapeHTML(status.label)}
        </span>

        <h4>
          ${escapeHTML(item.title)}
        </h4>

        <p>
          ${escapeHTML(
            String(item.content || '').substring(0, 180)
          )}
          ${String(item.content || '').length > 180 ? '…' : ''}
        </p>

        <p>
          <strong>Projet :</strong>
          ${escapeHTML(item.project || 'Non associé')}
        </p>

        <p>
          <strong>Auteur :</strong>
          ${escapeHTML(item.author || 'Utilisateur')}
        </p>

        <p>
          <strong>Date :</strong>
          ${formatDate(item.created_at)}
        </p>

        <div class="um-pub-item-actions">

          <button
            class="um-pub-btn um-pub-secondary"
            data-action="edit"
            data-id="${escapeHTML(item.id)}"
          >
            Modifier
          </button>

          ${item.status === 'draft' ? `
            <button
              class="um-pub-btn um-pub-secondary"
              data-action="submit"
              data-id="${escapeHTML(item.id)}"
            >
              Soumettre
            </button>
          ` : ''}

          ${item.status === 'submitted' ? `
            <button
              class="um-pub-btn um-pub-primary"
              data-action="approve"
              data-id="${escapeHTML(item.id)}"
            >
              Valider
            </button>
          ` : ''}

          ${item.status === 'approved' ? `
            <button
              class="um-pub-btn um-pub-primary"
              data-action="publish"
              data-id="${escapeHTML(item.id)}"
            >
              Publier
            </button>
          ` : ''}

          ${item.status !== 'archived' ? `
            <button
              class="um-pub-btn um-pub-danger"
              data-action="archive"
              data-id="${escapeHTML(item.id)}"
            >
              Archiver
            </button>
          ` : ''}

          ${item.status === 'archived' ? `
            <button
              class="um-pub-btn um-pub-secondary"
              data-action="restore"
              data-id="${escapeHTML(item.id)}"
            >
              Restaurer
            </button>
          ` : ''}

          <button
            class="um-pub-btn um-pub-danger"
            data-action="delete"
            data-id="${escapeHTML(item.id)}"
          >
            Supprimer
          </button>

        </div>

      </article>
    `;
  }

  function renderList() {
    const filtered = getFilteredPublications();

    if (!filtered.length) {
      return `
        <div class="um-pub-empty">
          <div style="font-size:32px">▤</div>

          <strong>
            Aucune publication trouvée.
          </strong>

          <p>
            Créez une nouvelle publication
            pour commencer.
          </p>
        </div>
      `;
    }

    return `
      <div class="um-pub-list">
        ${filtered.map(renderPublicationCard).join('')}
      </div>
    `;
  }

  /* ============================================================
     6. FORMULAIRE
     ============================================================ */

  function renderTypeOptions(selected) {
    return TYPES.map(item => `
      <option
        value="${item.key}"
        ${selected === item.key ? 'selected' : ''}
      >
        ${escapeHTML(item.label)}
      </option>
    `).join('');
  }

  function openForm(item) {
    editingId = item ? item.id : null;

    const current = item || {
      title: '',
      category: 'news',
      content: '',
      summary: '',
      project: '',
      location: '',
      publication_date: '',
      media_reference: ''
    };

    const overlay = document.createElement('div');

    overlay.className = 'um-pub-form-overlay';

    overlay.innerHTML = `
      <form class="um-pub-form" id="umPubForm">

        <h3>
          ${item ? 'Modifier la publication' : 'Nouvelle publication'}
        </h3>

        <div class="um-pub-notice">
          Les données de cette version sont conservées
          localement sur cet appareil. La synchronisation
          Supabase sera activée après vérification de la
          structure de la table publications.
        </div>

        <div class="um-pub-fields">

          <div class="um-pub-field full">
            <label for="umPubTitle">
              Titre de la publication *
            </label>

            <input
              id="umPubTitle"
              name="title"
              type="text"
              required
              maxlength="200"
              value="${escapeHTML(current.title)}"
              placeholder="Saisir le titre..."
            >
          </div>

          <div class="um-pub-field">
            <label for="umPubCategory">
              Catégorie *
            </label>

            <select
              id="umPubCategory"
              name="category"
              required
            >
              ${renderTypeOptions(current.category)}
            </select>
          </div>

          <div class="um-pub-field">
            <label for="umPubProject">
              Projet associé
            </label>

            <input
              id="umPubProject"
              name="project"
              type="text"
              value="${escapeHTML(current.project)}"
              placeholder="Nom du projet"
            >
          </div>

          <div class="um-pub-field full">
            <label for="umPubSummary">
              Résumé
            </label>

            <textarea
              id="umPubSummary"
              name="summary"
              maxlength="500"
              placeholder="Résumé de la publication..."
            >${escapeHTML(current.summary)}</textarea>
          </div>

          <div class="um-pub-field full">
            <label for="umPubContent">
              Contenu de la publication *
            </label>

            <textarea
              id="umPubContent"
              name="content"
              required
              placeholder="Rédigez votre publication..."
            >${escapeHTML(current.content)}</textarea>
          </div>

          <div class="um-pub-field">
            <label for="umPubLocation">
              Lieu
            </label>

            <input
              id="umPubLocation"
              name="location"
              type="text"
              value="${escapeHTML(current.location)}"
              placeholder="Ville, localité..."
            >
          </div>

          <div class="um-pub-field">
            <label for="umPubDate">
              Date de publication prévue
            </label>

            <input
              id="umPubDate"
              name="publication_date"
              type="date"
              value="${escapeHTML(current.publication_date)}"
            >
          </div>

          <div class="um-pub-field full">
            <label for="umPubMedia">
              Référence du média dans la Médiathèque
            </label>

            <input
              id="umPubMedia"
              name="media_reference"
              type="text"
              value="${escapeHTML(current.media_reference)}"
              placeholder="Référence du fichier (facultatif)"
            >

            <small style="color:${COLORS.muted}">
              Le rattachement automatique des fichiers
              sera intégré dans la prochaine étape.
            </small>
          </div>

        </div>

        <div class="um-pub-form-footer">

          <button
            type="button"
            class="um-pub-btn um-pub-secondary"
            data-form-action="cancel"
          >
            Annuler
          </button>

          <button
            type="submit"
            class="um-pub-btn um-pub-primary"
          >
            Enregistrer
          </button>

        </div>

      </form>
    `;

    document.body.appendChild(overlay);

    overlay.addEventListener('click', function (event) {
      if (
        event.target === overlay ||
        event.target.closest('[data-form-action="cancel"]')
      ) {
        overlay.remove();
      }
    });

    const form = overlay.querySelector('#umPubForm');

    form.addEventListener('submit', function (event) {
      event.preventDefault();

      const data = new FormData(form);

      const title = String(
        data.get('title') || ''
      ).trim();

      const content = String(
        data.get('content') || ''
      ).trim();

      if (!title || !content) {
        notify(
          'Le titre et le contenu sont obligatoires.',
          'error'
        );
        return;
      }

      const now = new Date().toISOString();

      const payload = {
        id: editingId || generateId(),

        organization_id: getOrganizationId(),

        organization_name: getOrganizationName(),

        title: title,

        category: String(
          data.get('category') || 'news'
        ),

        summary: String(
          data.get('summary') || ''
        ).trim(),

        content: content,

        project: String(
          data.get('project') || ''
        ).trim(),

        location: String(
          data.get('location') || ''
        ).trim(),

        publication_date: String(
          data.get('publication_date') || ''
        ),

        media_reference: String(
          data.get('media_reference') || ''
        ).trim(),

        author: item
          ? item.author
          : getUserName(),

        created_at: item
          ? item.created_at
          : now,

        updated_at: now,

        status: item
          ? item.status
          : 'draft'
      };

      if (editingId) {
        const index = publications.findIndex(
          publication => publication.id === editingId
        );

        if (index >= 0) {
          publications[index] = {
            ...publications[index],
            ...payload
          };
        }
      } else {
        publications.unshift(payload);
      }

      if (saveLocalPublications()) {
        overlay.remove();

        editingId = null;

        render();

        notify(
          'Publication enregistrée localement.',
          'success'
        );
      }
    });
  }

  /* ============================================================
     7. GESTION DU CIRCUIT DE VALIDATION
     ============================================================ */

  function updateStatus(id, status) {
    const item = publications.find(
      publication => publication.id === id
    );

    if (!item) {
      notify('Publication introuvable.', 'error');
      return;
    }

    const transitions = {
      draft: ['submitted'],
      submitted: ['approved', 'draft'],
      approved: ['published', 'draft'],
      published: ['archived'],
      archived: ['draft']
    };

    if (
      !transitions[item.status] ||
      !transitions[item.status].includes(status)
    ) {
      notify(
        'Cette transition de statut n’est pas autorisée.',
        'error'
      );
      return;
    }

    item.status = status;
    item.updated_at = new Date().toISOString();

    if (status === 'published') {
      item.published_at = new Date().toISOString();
    }

    if (status === 'approved') {
      item.approved_at = new Date().toISOString();
      item.approved_by = getUserName();
    }

    if (status === 'archived') {
      item.archived_at = new Date().toISOString();
    }

    if (saveLocalPublications()) {
      render();

      notify(
        'Statut de la publication mis à jour.',
        'success'
      );
    }
  }

  function deletePublication(id) {
    const item = publications.find(
      publication => publication.id === id
    );

    if (!item) return;

    const confirmed = window.confirm(
      'Voulez-vous vraiment supprimer cette publication ?'
    );

    if (!confirmed) return;

    publications = publications.filter(
      publication => publication.id !== id
    );

    if (saveLocalPublications()) {
      render();

      notify(
        'Publication supprimée du stockage local.',
        'success'
      );
    }
  }

  /* ============================================================
     8. ÉVÉNEMENTS
     ============================================================ */

  function handleActions(event) {
    const button = event.target.closest('[data-action]');

    if (!button) return;

    const action = button.dataset.action;
    const id = button.dataset.id;

    const item = publications.find(
      publication => publication.id === id
    );

    if (!item) return;

    switch (action) {
      case 'edit':
        openForm(item);
        break;

      case 'submit':
        updateStatus(id, 'submitted');
        break;

      case 'approve':
        updateStatus(id, 'approved');
        break;

      case 'publish':
        updateStatus(id, 'published');
        break;

      case 'archive':
        updateStatus(id, 'archived');
        break;

      case 'restore':
        updateStatus(id, 'draft');
        break;

      case 'delete':
        deletePublication(id);
        break;
    }
  }

  /* ============================================================
     9. INTERFACE PRINCIPALE
     ============================================================ */

  function buildInterface() {
    return `
      ${styles()}

      <section class="um-pub">

        <header class="um-pub-header">

          <div>
            <h2>
              ▤ Publications et communication
            </h2>

            <p>
              Gestion des actualités, résultats,
              témoignages et histoires de changement.
            </p>
          </div>

          <div class="um-pub-actions">

            <button
              class="um-pub-btn um-pub-secondary"
              data-main-action="refresh"
            >
              ↻ Actualiser
            </button>

            <button
              class="um-pub-btn um-pub-primary"
              data-main-action="create"
            >
              + Nouvelle publication
            </button>

          </div>

        </header>

        <div class="um-pub-notice">
          Mode de préparation : les publications de cette
          version sont conservées localement sur cet appareil.
          La synchronisation Supabase sera activée après
          vérification de la structure de la base de données.
        </div>

        ${renderStats()}

        <div class="um-pub-card">

          <h3>
            Gestion des publications
          </h3>

          <div class="um-pub-toolbar">

            <input
              type="search"
              id="umPubSearch"
              placeholder="Rechercher une publication..."
              value="${escapeHTML(searchText)}"
            >

            <select id="umPubFilter">

              <option value="all">
                Tous les statuts
              </option>

              ${STATUSES.map(status => `
                <option
                  value="${status.key}"
                  ${currentFilter === status.key ? 'selected' : ''}
                >
                  ${escapeHTML(status.label)}
                </option>
              `).join('')}

            </select>

          </div>

          <div id="umPubList">
            ${renderList()}
          </div>

        </div>

        <div class="um-pub-card">

          <h3>
            Catégories de publication
          </h3>

          <div class="um-pub-list">

            ${TYPES.map(type => `
              <div class="um-pub-item">

                <div style="
                  font-size:24px;
                  color:${COLORS.green};
                ">
                  ${type.icon}
                </div>

                <strong>
                  ${escapeHTML(type.label)}
                </strong>

                <p>
                  ${publications.filter(
                    item => item.category === type.key
                  ).length}
                  publication(s)
                </p>

              </div>
            `).join('')}

          </div>

        </div>

        <div class="um-pub-card">

          <h3>
            Circuit de publication
          </h3>

          <div style="
            display:flex;
            flex-wrap:wrap;
            gap:9px;
            align-items:center;
          ">

            ${STATUSES.map((status, index) => `
              <span class="um-pub-tag"
                style="
                  color:${status.color};
                  padding:9px 12px;
                "
              >
                ${index + 1}. ${escapeHTML(status.label)}
              </span>

              ${index < STATUSES.length - 1
                ? '<span style="color:#999">→</span>'
                : ''
              }

            `).join('')}

          </div>

        </div>

        <div style="
          text-align:center;
          padding:12px;
          color:${COLORS.muted};
          font-size:11px;
        ">
          U-MEAL PRO — Publications et communication
          | Version ${VERSION}
        </div>

      </section>
    `;
  }

  /* ============================================================
     10. RENDU ET RAFRAÎCHISSEMENT
     ============================================================ */

  function render() {
    if (!root) return;

    root.innerHTML = buildInterface();
  }

  function bindEvents(container) {
    container.addEventListener('click', function (event) {
      const mainButton = event.target.closest(
        '[data-main-action]'
      );

      if (mainButton) {
        const action = mainButton.dataset.mainAction;

        if (action === 'create') {
          openForm(null);
          return;
        }

        if (action === 'refresh') {
          loadLocalPublications();
          render();

          notify(
            'Liste des publications actualisée.',
            'success'
          );

          return;
        }
      }

      handleActions(event);
    });

    container.addEventListener('input', function (event) {
      if (event.target.id === 'umPubSearch') {
        searchText = event.target.value;

        const list = container.querySelector('#umPubList');

        if (list) {
          list.innerHTML = renderList();
        }
      }
    });

    container.addEventListener('change', function (event) {
      if (event.target.id === 'umPubFilter') {
        currentFilter = event.target.value;

        const list = container.querySelector('#umPubList');

        if (list) {
          list.innerHTML = renderList();
        }
      }
    });
  }

  /* ============================================================
     11. ENREGISTREMENT DU MODULE
     ============================================================ */

  function renderPublications(container) {
    loadLocalPublications();

    root = container;

    if (!root || root.nodeType !== 1) {
      return buildInterface();
    }

    root.innerHTML = buildInterface();

    if (!root.dataset.umPublicationsEvents) {
      bindEvents(root);

      root.dataset.umPublicationsEvents = 'true';
    }

    return root;
  }

  UM.pages = UM.pages || {};

  UM.pages.publications = renderPublications;

  /* ============================================================
     12. API DU MODULE
     ============================================================ */

  UM.publications = {
    version: VERSION,

    getAll: function () {
      return [...publications];
    },

    getStatistics: getStatistics,

    refresh: function () {
      loadLocalPublications();
      render();
    },

    getTypes: function () {
      return [...TYPES];
    },

    getStatuses: function () {
      return [...STATUSES];
    },

    isLocalVersion: true
  };

  console.info(
    'U-MEAL PRO Publications v' +
    VERSION +
    ' initialisé.'
  );

})();
