/* =========================================================
   U-MEAL PRO
   MOTEUR DES PAGES
   Version 5.2 - RECUPERATION ET CORRECTION

   Compatible avec :
   - core.js 7.1
   - ui.js 3.0
   - dashboard.js 1.3

   Modules :
   - Organisations

   IMPORTANT :
   Le tableau de bord Accueil est enregistré par dashboard.js.
   ========================================================= */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    console.error(
      'U-MEAL PRO : le moteur central core.js est indisponible.'
    );
    return;
  }

  if (!UM.h || !UM.table || !UM.formModal) {
    console.error(
      'U-MEAL PRO : le moteur ui.js doit être chargé avant pages.js.'
    );
    return;
  }

  // Préserver le registre existant.
  UM.pages = UM.pages || {};

  const P = UM.pages;
  const h = UM.h;

  const COLORS = {
    green: '#356B35',
    brown: '#79502F',
    burgundy: '#713C45',
    white: '#FFFFFF',
    border: '#E4EAE4',
    light: '#F4F7F4',
    text: '#29352D',
    muted: '#718071'
  };

  /* =====================================================
     1. OUTILS GENERAUX
     ===================================================== */

  function isSuperAdmin() {
    return (
      typeof UM.isSuper === 'function' &&
      UM.isSuper()
    );
  }

  function currentOrg() {
    return typeof UM.organization === 'function'
      ? UM.organization()
      : null;
  }

  function refreshPage() {
    window.location.reload();
  }

  function showMessage(message, type) {
    return h(
      'div',
      {
        className: type === 'error'
          ? 'card application-error'
          : 'card',
        style: {
          padding: '15px',
          margin: '12px 0',
          borderRadius: '9px',
          border: '1px solid ' + COLORS.border,
          color: COLORS.text
        }
      },
      message
    );
  }

  function makeHeading(title, description) {
    return h(
      'div',
      {
        className: 'page-heading',
        style: {
          marginBottom: '20px'
        }
      },
      h(
        'h2',
        {
          style: {
            color: COLORS.green,
            marginBottom: '7px'
          }
        },
        title
      ),
      h(
        'p',
        {
          style: {
            color: COLORS.muted,
            lineHeight: '1.5'
          }
        },
        description
      )
    );
  }

  function makeStat(label, value, color) {
    return h(
      'div',
      {
        className: 'card',
        style: {
          flex: '1',
          minWidth: '140px',
          padding: '16px',
          borderRadius: '10px',
          border: '1px solid ' + COLORS.border,
          background: COLORS.white
        }
      },
      h(
        'div',
        {
          style: {
            fontSize: '25px',
            fontWeight: '800',
            color: color || COLORS.green
          }
        },
        String(value)
      ),
      h(
        'div',
        {
          style: {
            fontSize: '12px',
            color: COLORS.muted,
            marginTop: '5px'
          }
        },
        label
      )
    );
  }

  function makeButton(label, callback, type) {
    const button = h(
      'button',
      {
        type: 'button',
        className: 'btn ' + (type || 'secondary')
      },
      label
    );

    button.addEventListener('click', async function () {
      button.disabled = true;

      try {
        await callback();
      } catch (error) {
        console.error(
          'U-MEAL PRO - action organisation :',
          error
        );

        UM.toast(
          error.message || 'Une erreur est survenue.',
          'error'
        );
      } finally {
        button.disabled = false;
      }
    });

    return button;
  }

  function notify(message, type) {
    if (typeof UM.toast === 'function') {
      UM.toast(message, type || 'success');
    }
  }

  /* =====================================================
     2. CHAMPS DU FORMULAIRE ORGANISATION
     ===================================================== */

  function organizationFields(row) {
    row = row || {};

    return [
      {
        name: 'name',
        label: 'Nom de l’organisation',
        required: true,
        value: row.name || ''
      },
      {
        name: 'code',
        label: 'Code de l’organisation',
        value: row.code || ''
      },
      {
        name: 'description',
        label: 'Description',
        type: 'textarea',
        value: row.description || ''
      },
      {
        name: 'email',
        label: 'Adresse e-mail',
        type: 'email',
        value: row.email || ''
      },
      {
        name: 'phone',
        label: 'Téléphone',
        value: row.phone || ''
      },
      {
        name: 'address',
        label: 'Adresse physique',
        type: 'textarea',
        value: row.address || ''
      },
      {
        name: 'country',
        label: 'Pays',
        value: row.country || ''
      },
      {
        name: 'website',
        label: 'Site web',
        value: row.website || ''
      }
    ];
  }

  function organizationPayload(data) {
    const name = String(data.name || '').trim();

    if (!name) {
      throw new Error(
        'Le nom de l’organisation est obligatoire.'
      );
    }

    return {
      name: name,
      code: String(data.code || '').trim() || null,
      description:
        String(data.description || '').trim() || null,
      email:
        String(data.email || '').trim() || null,
      phone:
        String(data.phone || '').trim() || null,
      address:
        String(data.address || '').trim() || null,
      country:
        String(data.country || '').trim() || null,
      website:
        String(data.website || '').trim() || null
    };
  }

  /* =====================================================
     3. CONNEXION ET LECTURE SUPABASE
     ===================================================== */

  function getSupabase() {
    if (typeof UM.getSupabase !== 'function') {
      throw new Error(
        'Le moteur Supabase est indisponible.'
      );
    }

    const supabase = UM.getSupabase();

    if (!supabase) {
      throw new Error(
        'Connexion Supabase indisponible.'
      );
    }

    return supabase;
  }

  async function loadOrganizationsFromSupabase() {
    const supabase = getSupabase();

    const result = await supabase
      .from('organizations')
      .select('*')
      .order('name', {
        ascending: true
      });

    if (result.error) {
      throw result.error;
    }

    return result.data || [];
  }

  /* =====================================================
     4. VERIFICATION DES DOUBLONS
     ===================================================== */

  async function checkDuplicateOrganization(name, excludedId) {
    const supabase = getSupabase();

    let query = supabase
      .from('organizations')
      .select('id')
      .ilike('name', name);

    if (excludedId) {
      query = query.neq('id', excludedId);
    }

    const result = await query;

    if (result.error) {
      throw result.error;
    }

    if (result.data && result.data.length > 0) {
      throw new Error(
        'Une organisation portant déjà ce nom existe.'
      );
    }
  }

  /* =====================================================
     5. JOURNALISATION
     ===================================================== */

  async function logOrganizationAction(action, organizationId) {
    if (typeof UM.log !== 'function') {
      return;
    }

    try {
      await UM.log(action, {
        organization_id: organizationId
      });
    } catch (error) {
      console.warn(
        'Journalisation locale indisponible :',
        error
      );
    }
  }

  /* =====================================================
     6. CREATION ORGANISATION
     ===================================================== */

  async function createOrganization(data) {
    if (!isSuperAdmin()) {
      throw new Error(
        'Seul le Super Administrateur peut créer une organisation.'
      );
    }

    const supabase = getSupabase();
    const payload = organizationPayload(data);

    await checkDuplicateOrganization(payload.name);

    const result = await supabase
      .from('organizations')
      .insert({
        ...payload,
        active: true
      })
      .select()
      .single();

    if (result.error) {
      throw result.error;
    }

    await logOrganizationAction(
      'CREATE_ORGANIZATION',
      result.data.id
    );

    if (typeof UM.loadProfile === 'function') {
      await UM.loadProfile();
    }

    notify('Organisation créée avec succès.');

    refreshPage();
  }

  /* =====================================================
     7. MODIFICATION ORGANISATION
     ===================================================== */

  async function updateOrganization(row, data) {
    if (!isSuperAdmin()) {
      throw new Error(
        'Seul le Super Administrateur peut modifier une organisation.'
      );
    }

    if (!row || !row.id) {
      throw new Error('Organisation introuvable.');
    }

    const supabase = getSupabase();
    const payload = organizationPayload(data);

    await checkDuplicateOrganization(
      payload.name,
      row.id
    );

    const result = await supabase
      .from('organizations')
      .update(payload)
      .eq('id', row.id);

    if (result.error) {
      throw result.error;
    }

    await logOrganizationAction(
      'UPDATE_ORGANIZATION',
      row.id
    );

    if (typeof UM.loadProfile === 'function') {
      await UM.loadProfile();
    }

    notify('Organisation modifiée avec succès.');

    refreshPage();
  }

  /* =====================================================
     8. ACTIVATION ET DESACTIVATION
     ===================================================== */

  async function setOrganizationActive(row, active) {
    if (!isSuperAdmin()) {
      throw new Error(
        'Seul le Super Administrateur peut modifier le statut.'
      );
    }

    if (!row || !row.id) {
      throw new Error('Organisation introuvable.');
    }

    const supabase = getSupabase();

    const result = await supabase
      .from('organizations')
      .update({
        active: Boolean(active)
      })
      .eq('id', row.id);

    if (result.error) {
      throw result.error;
    }

    await logOrganizationAction(
      active
        ? 'ACTIVATE_ORGANIZATION'
        : 'DEACTIVATE_ORGANIZATION',
      row.id
    );

    if (typeof UM.loadProfile === 'function') {
      await UM.loadProfile();
    }

    notify(
      active
        ? 'Organisation activée.'
        : 'Organisation désactivée.'
    );

    refreshPage();
  }

  /* =====================================================
     9. SELECTION ORGANISATION
     ===================================================== */

  async function selectOrganization(row) {
    if (!row || !row.id) {
      throw new Error('Organisation introuvable.');
    }

    if (!row.active) {
      throw new Error(
        'Cette organisation est inactive.'
      );
    }

    if (typeof UM.switchOrg !== 'function') {
      throw new Error(
        'La fonction de sélection d’organisation est indisponible.'
      );
    }

    await UM.switchOrg(row.id);

    notify('Organisation sélectionnée.');

    refreshPage();
  }

  /* =====================================================
     10. PAGE ORGANISATIONS
     ===================================================== */

  P.organisations = {
    title: 'Organisations',

    async render(container) {
      container.replaceChildren();

      container.appendChild(
        makeHeading(
          'Gestion des organisations',
          'Administration générale, création, modification et gestion des organisations.'
        )
      );

      if (!isSuperAdmin()) {
        container.appendChild(
          showMessage(
            'Seul le Super Administrateur peut gérer les organisations.'
          )
        );

        return;
      }

      let rows = [];

      try {
        rows = await loadOrganizationsFromSupabase();
      } catch (error) {
        console.error(
          'U-MEAL PRO - chargement organisations :',
          error
        );

        container.appendChild(
          showMessage(
            'Impossible de charger les organisations : ' +
            (error.message || 'Erreur Supabase.'),
            'error'
          )
        );

        return;
      }

      const activeCount = rows.filter(
        row => row.active === true
      ).length;

      const inactiveCount = rows.length - activeCount;

      /* STATISTIQUES */

      container.appendChild(
        h(
          'div',
          {
            className: 'cards',
            style: {
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              marginBottom: '18px'
            }
          },
          makeStat(
            'Total organisations',
            rows.length,
            COLORS.green
          ),
          makeStat(
            'Organisations actives',
            activeCount,
            COLORS.brown
          ),
          makeStat(
            'Organisations inactives',
            inactiveCount,
            COLORS.burgundy
          )
        )
      );

      /* ACTIONS */

      const addButton = makeButton(
        '+ Ajouter une organisation',
        async function () {
          UM.formModal(
            'Créer une organisation',
            organizationFields(),
            createOrganization
          );
        },
        'primary'
      );

      const refreshButton = makeButton(
        'Actualiser la liste',
        async function () {
          refreshPage();
        },
        'secondary'
      );

      container.appendChild(
        h(
          'section',
          {
            className: 'card',
            style: {
              padding: '17px',
              marginBottom: '18px',
              borderRadius: '10px'
            }
          },
          h(
            'h3',
            {
              style: {
                color: COLORS.green,
                marginTop: '0'
              }
            },
            'Administration des organisations'
          ),
          h(
            'p',
            null,
            'Créez et gérez les organisations enregistrées dans Supabase.'
          ),
          h(
            'div',
            {
              className: 'bar',
              style: {
                display: 'flex',
                flexWrap: 'wrap',
                gap: '8px'
              }
            },
            addButton,
            refreshButton
          )
        )
      );

      /* TABLEAU */

      const activeOrg = currentOrg();

      const columns = [
        {
          label: 'Nom',
          key: 'name'
        },
        {
          label: 'Code',
          key: 'code'
        },
        {
          label: 'Pays',
          key: 'country'
        },
        {
          label: 'État',
          render: function (row) {
            return UM.badge(
              row.active ? 'Active' : 'Inactive',
              row.active ? 'success' : 'warning'
            );
          }
        },
        {
          label: 'Sélection',
          render: function (row) {
            const selected =
              activeOrg &&
              activeOrg.id === row.id;

            if (!row.active) {
              return 'Organisation inactive';
            }

            if (selected) {
              return UM.badge(
                'Organisation active',
                'success'
              );
            }

            return makeButton(
              'Sélectionner',
              async function () {
                await selectOrganization(row);
              },
              'secondary'
            );
          }
        },
        {
          label: 'Actions',
          render: function (row) {
            const editButton = makeButton(
              'Modifier',
              async function () {
                UM.formModal(
                  'Modifier une organisation',
                  organizationFields(row),
                  function (data) {
                    return updateOrganization(row, data);
                  }
                );
              },
              'secondary'
            );

            const statusButton = row.active
              ? makeButton(
                  'Désactiver',
                  async function () {
                    const confirmed = await UM.confirm(
                      'Désactiver cette organisation ? Elle ne sera plus proposée comme organisation active.'
                    );

                    if (!confirmed) return;

                    await setOrganizationActive(
                      row,
                      false
                    );
                  },
                  'danger'
                )
              : makeButton(
                  'Activer',
                  async function () {
                    await setOrganizationActive(
                      row,
                      true
                    );
                  },
                  'primary'
                );

            return h(
              'div',
              {
                className: 'actions',
                style: {
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '5px'
                }
              },
              editButton,
              statusButton
            );
          }
        }
      ];

      container.appendChild(
        h(
          'section',
          {
            className: 'card',
            style: {
              padding: '15px',
              borderRadius: '10px'
            }
          },
          h(
            'h3',
            {
              style: {
                color: COLORS.green,
                marginTop: '0'
              }
            },
            'Organisations enregistrées'
          ),
          UM.table(
            columns,
            rows,
            {
              search: true,
              searchPlaceholder: 'Rechercher une organisation...',
              emptyMessage: 'Aucune organisation enregistrée.'
            }
          )
        )
      );
    }
  };

  console.info(
    'U-MEAL PRO : moteur de la page Organisations chargé.'
  );

})();
