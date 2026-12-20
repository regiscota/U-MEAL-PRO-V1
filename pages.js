

  // ==================================================
  // 3. ORGANISATIONS
  // Version corrigée : gestion Supabase
  // ==================================================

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

  async function loadOrganizationsFromSupabase() {
    const supabase = UM.getSupabase();

    if (!supabase) {
      throw new Error(
        'Connexion Supabase indisponible.'
      );
    }

    const { data, error } = await supabase
      .from('organizations')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      throw error;
    }

    return data || [];
  }

  async function createOrganization(data) {
    if (!isSuperAdmin()) {
      throw new Error(
        'Seul le Super Administrateur peut créer une organisation.'
      );
    }

    const supabase = UM.getSupabase();

    if (!supabase) {
      throw new Error('Connexion Supabase indisponible.');
    }

    const payload = organizationPayload(data);

    const { data: existing, error: searchError } =
      await supabase
        .from('organizations')
        .select('id')
        .ilike('name', payload.name);

    if (searchError) {
      throw searchError;
    }

    if (existing && existing.length) {
      throw new Error(
        'Une organisation portant déjà ce nom existe.'
      );
    }

    const currentUser = UM.user();

    const { data: created, error } = await supabase
      .from('organizations')
      .insert({
        ...payload,
        created_by: currentUser ? currentUser.id : null,
        active: true
      })
      .select()
      .single();

    if (error) {
      throw error;
    }

    if (typeof UM.log === 'function') {
      await UM.log(
        'CREATE_ORGANIZATION',
        created.id
      );
    }

    UM.toast(
      'Organisation créée avec succès dans Supabase.'
    );

    if (typeof UM.loadProfile === 'function') {
      await UM.loadProfile();
    }

    refreshPage();
  }

  async function updateOrganization(row, data) {
    if (!isSuperAdmin()) {
      throw new Error(
        'Seul le Super Administrateur peut modifier une organisation.'
      );
    }

    if (!row || !row.id) {
      throw new Error('Organisation introuvable.');
    }

    const supabase = UM.getSupabase();

    if (!supabase) {
      throw new Error('Connexion Supabase indisponible.');
    }

    const payload = organizationPayload(data);

    const { data: existing, error: searchError } =
      await supabase
        .from('organizations')
        .select('id')
        .ilike('name', payload.name)
        .neq('id', row.id);

    if (searchError) {
      throw searchError;
    }

    if (existing && existing.length) {
      throw new Error(
        'Une autre organisation porte déjà ce nom.'
      );
    }

    const { error } = await supabase
      .from('organizations')
      .update({
        ...payload,
        updated_at: new Date().toISOString()
      })
      .eq('id', row.id);

    if (error) {
      throw error;
    }

    if (typeof UM.log === 'function') {
      await UM.log(
        'UPDATE_ORGANIZATION',
        row.id
      );
    }

    UM.toast('Organisation modifiée avec succès.');

    if (typeof UM.loadProfile === 'function') {
      await UM.loadProfile();
    }

    refreshPage();
  }

  async function setOrganizationActive(row, active) {
    if (!isSuperAdmin()) {
      throw new Error(
        'Seul le Super Administrateur peut modifier le statut d’une organisation.'
      );
    }

    if (!row || !row.id) {
      throw new Error('Organisation introuvable.');
    }

    const supabase = UM.getSupabase();

    if (!supabase) {
      throw new Error('Connexion Supabase indisponible.');
    }

    const { error } = await supabase
      .from('organizations')
      .update({
        active: Boolean(active),
        updated_at: new Date().toISOString()
      })
      .eq('id', row.id);

    if (error) {
      throw error;
    }

    if (typeof UM.log === 'function') {
      await UM.log(
        active
          ? 'ACTIVATE_ORGANIZATION'
          : 'DEACTIVATE_ORGANIZATION',
        row.id
      );
    }

    UM.toast(
      active
        ? 'Organisation activée.'
        : 'Organisation désactivée.'
    );

    if (typeof UM.loadProfile === 'function') {
      await UM.loadProfile();
    }

    refreshPage();
  }

  P.organisations = {
    title: 'Organisations',

    async render(c) {
      c.append(
        heading(
          'Organisations',
          'Administration générale, création, modification et gestion des organisations.'
        )
      );

      if (!isSuperAdmin()) {
        c.append(
          emptyMessage(
            'Seul le Super Administrateur peut gérer les organisations.'
          )
        );

        return;
      }

      let rows = [];

      try {
        rows = await loadOrganizationsFromSupabase();
      } catch (error) {
        c.append(
          emptyMessage(
            'Impossible de charger les organisations : ' +
            (error.message || 'Erreur Supabase.')
          )
        );

        return;
      }

      const activeOrg = currentOrg();

      const activeCount = rows.filter(
        row => row.active === true
      ).length;

      const inactiveCount = rows.length - activeCount;

      c.append(
        h(
          'div',
          { className: 'cards' },
          stat('Total organisations', rows.length),
          stat('Organisations actives', activeCount),
          stat('Organisations inactives', inactiveCount)
        )
      );

      c.append(
        card(
          'Gestion des organisations',
          h(
            'div',
            null,
            h(
              'p',
              null,
              'Créez et gérez les organisations enregistrées dans la base Supabase.'
            ),
            btn(
              '+ Ajouter une organisation',
              () => {
                showForm(
                  'Créer une organisation',
                  organizationFields(),
                  async data => {
                    await createOrganization(data);
                  }
                );
              },
              'primary'
            ),
            h(
              'div',
              { style: { marginTop: '10px' } },
              actionButton(
                'Actualiser la liste',
                async () => {
                  if (typeof UM.loadProfile === 'function') {
                    await UM.loadProfile();
                  }

                  refreshPage();
                }
              )
            )
          )
        )
      );

      c.append(
        UM.table(
          [
            {
              label: 'Nom',
              key: 'name'
            },
            {
              label: 'Code',
              key: 'code'
            },
            {
              label: 'État',
              render: row => UM.badge(
                row.active ? 'Active' : 'Inactive',
                row.active ? 'ok' : 'mid'
              )
            },
            {
              label: 'Sélection',
              render: row => {
                const selected =
                  activeOrg &&
                  activeOrg.id === row.id;

                if (!row.active) {
                  return 'Organisation inactive';
                }

                return selected
                  ? UM.badge(
                      'Organisation active',
                      'ok'
                    )
                  : actionButton(
                      'Sélectionner',
                      async () => {
                        await UM.switchOrg(row.id);

                        UM.toast(
                          'Organisation sélectionnée.'
                        );

                        refreshPage();
                      },
                      'secondary'
                    );
              }
            },
            {
              label: 'Actions',
              render: row => h(
                'div',
                { className: 'actions' },

                actionButton(
                  'Modifier',
                  async () => {
                    showForm(
                      'Modifier une organisation',
                      organizationFields(row),
                      async data => {
                        await updateOrganization(row, data);
                      }
                    );
                  },
                  'secondary'
                ),

                row.active
                  ? actionButton(
                      'Désactiver',
                      async () => {
                        if (
                          !confirmDelete(
                            'Désactiver cette organisation ? Elle ne sera plus proposée comme organisation active.'
                          )
                        ) {
                          return;
                        }

                        await setOrganizationActive(
                          row,
                          false
                        );
                      },
                      'danger'
                    )
                  : actionButton(
                      'Activer',
                      async () => {
                        await setOrganizationActive(
                          row,
                          true
                        );
                      },
                      'primary'
                    )
              )
            }
          ],
          rows,
          { search: true }
        )
      );
    }
  };
