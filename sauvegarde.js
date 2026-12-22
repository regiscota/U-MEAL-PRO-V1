
/* =========================================================
   U-MEAL PRO
   MODULE SAUVEGARDES
   Version 1.0.0
   EXPORTATION ET RESTAURATION JSON
   Compatible core.js V7.3.0
   ========================================================= */

(function () {
  'use strict';

  const UM = window.UM = window.UM || {};

  const VERSION = '1.0.0';

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function getFileName() {
    const organization = UM.organization();

    const name = organization && organization.name
      ? organization.name
      : 'organisation';

    const safeName = name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');

    const date = new Date().toISOString()
      .slice(0, 10);

    return 'UMEAL_PRO_SAUVEGARDE_' +
      (safeName || 'organisation') +
      '_' + date + '.json';
  }

  async function exportBackup(button, message) {
    button.disabled = true;
    button.textContent = 'Préparation de la sauvegarde...';
    message.textContent = '';

    try {
      const data = await UM.exportData();

      const json = JSON.stringify(data, null, 2);

      const blob = new Blob(
        [json],
        { type: 'application/json;charset=utf-8' }
      );

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = getFileName();

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);

      message.textContent =
        'Sauvegarde générée. Vérifiez le dossier Téléchargements de votre appareil.';

      message.style.color = '#356B35';

    } catch (error) {
      message.textContent = UM.errorMessage(error);
      message.style.color = '#713C45';

    } finally {
      button.disabled = false;
      button.textContent = 'Télécharger une sauvegarde';
    }
  }

  async function importBackup(file, message, details) {
    message.textContent = '';
    details.innerHTML = '';

    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.json')) {
      message.textContent =
        'Veuillez sélectionner un fichier de sauvegarde JSON.';
      message.style.color = '#713C45';
      return;
    }

    try {
      const content = await file.text();
      const data = JSON.parse(content);

      if (!data || data.application !== 'U-MEAL PRO' ||
          !data.stores || typeof data.stores !== 'object') {
        throw new Error(
          'Ce fichier ne correspond pas à une sauvegarde U-MEAL PRO valide.'
        );
      }

      const organization = UM.organization();

      if (!organization) {
        throw new Error('Aucune organisation active.');
      }

      if (data.organization_id !== organization.id) {
        throw new Error(
          'Cette sauvegarde appartient à une autre organisation. Restauration refusée.'
        );
      }

      const confirmed = window.confirm(
        'Confirmer la restauration de cette sauvegarde ?\n\n' +
        'Organisation : ' + organization.name + '\n' +
        'Date de sauvegarde : ' +
        (data.exported_at || 'Non précisée') + '\n\n' +
        'Les données seront importées ou mises à jour. ' +
        'Les données existantes ne seront pas supprimées.'
      );

      if (!confirmed) {
        message.textContent = 'Restauration annulée.';
        message.style.color = '#79502F';
        return;
      }

      message.textContent = 'Restauration en cours...';
      message.style.color = '#79502F';

      const result = await UM.importData(data);

      message.textContent =
        'Restauration terminée : ' +
        result.imported + ' donnée(s) importée(s), ' +
        result.skipped + ' ignorée(s), ' +
        result.errors.length + ' erreur(s).';

      message.style.color =
        result.errors.length > 0 ? '#79502F' : '#356B35';

      if (result.errors.length > 0) {
        details.innerHTML =
          '<h4>Informations sur les erreurs</h4>' +
          result.errors.slice(0, 30).map(function (item) {
            return '<p><strong>' +
              escapeHTML(item.store) +
              '</strong> — ' +
              escapeHTML(item.id || '') +
              '<br>' +
              escapeHTML(item.message) +
              '</p>';
          }).join('');
      }

    } catch (error) {
      message.textContent = UM.errorMessage(error);
      message.style.color = '#713C45';
    }
  }

  function render(container) {
    if (!container) return;

    const organization = UM.organization();

    if (!UM.isAuthenticated() || !organization) {
      container.innerHTML =
        '<div class="um-card">' +
          '<h2>Sauvegardes</h2>' +
          '<p>Connectez-vous et sélectionnez une organisation pour accéder aux sauvegardes.</p>' +
        '</div>';
      return;
    }

    container.innerHTML = `
      <section class="um-card" style="padding:24px;">
        <div style="margin-bottom:24px;">
          <h2 style="color:#356B35;margin:0 0 8px;">
            Sauvegardes et restauration
          </h2>
          <p style="color:#666;margin:0;">
            Protégez les données de votre organisation.
          </p>
          <p style="margin-top:12px;">
            <strong>Organisation active :</strong>
            ${escapeHTML(organization.name)}
          </p>
        </div>

        <div style="
          border:1px solid #ddd;
          border-radius:12px;
          padding:20px;
          margin-bottom:20px;
        ">
          <h3 style="color:#356B35;margin-top:0;">
            Exporter une sauvegarde
          </h3>

          <p>
            Générer un fichier JSON contenant les données
            accessibles de l'organisation active.
          </p>

          <button
            type="button"
            id="um-backup-export"
            style="
              background:#356B35;
              color:white;
              border:0;
              border-radius:8px;
              padding:12px 18px;
              cursor:pointer;
            "
          >
            Télécharger une sauvegarde
          </button>
        </div>

        <div style="
          border:1px solid #ddd;
          border-radius:12px;
          padding:20px;
        ">
          <h3 style="color:#79502F;margin-top:0;">
            Restaurer une sauvegarde
          </h3>

          <p>
            Sélectionner un fichier JSON précédemment exporté
            depuis cette organisation.
          </p>

          <input
            type="file"
            id="um-backup-file"
            accept=".json,application/json"
            style="display:block;margin:15px 0;"
          >

          <p style="font-size:13px;color:#79502F;">
            Attention : la restauration ajoute ou met à jour
            les données. Elle ne supprime pas les données existantes.
            Les médias et fichiers de la médiathèque ne sont pas inclus.
          </p>

          <div
            id="um-backup-message"
            role="status"
            style="margin-top:15px;font-weight:600;"
          ></div>

          <div
            id="um-backup-details"
            style="margin-top:12px;font-size:13px;"
          ></div>
        </div>
      </section>
    `;

    const exportButton =
      container.querySelector('#um-backup-export');

    const fileInput =
      container.querySelector('#um-backup-file');

    const message =
      container.querySelector('#um-backup-message');

    const details =
      container.querySelector('#um-backup-details');

    exportButton.addEventListener('click', function () {
      exportBackup(exportButton, message);
    });

    fileInput.addEventListener('change', function () {
      const file = fileInput.files && fileInput.files[0];

      importBackup(file, message, details);

      fileInput.value = '';
    });
  }

  UM.pages = UM.pages || {};

  UM.pages.sauvegardes = {
    title: 'Sauvegardes',
    version: VERSION,
    render: render
  };

})();
