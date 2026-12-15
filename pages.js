/* U-MEAL PRO – pages de la phase 1 */
(function () {
  'use strict';
  const UM = window.UM, h = UM.h;
  const P = UM.pages = {};
  const refresh = () => UM.route();
  const noOrg = () => h('div', { class: 'card warn' }, h('p', null, "Aucune organisation sélectionnée. Créez d'abord une organisation (menu « Organisations »)."));
  const btn = (label, onclick, cls, extra) => h('button', Object.assign({ type: 'button', class: 'btn ' + (cls || ''), onclick }, extra || {}), label);
  const run = fn => async (...a) => { try { await fn(...a); } catch (e) { UM.fail(e); } };

  // ===================== ACCUEIL =====================
  P.accueil = { title: 'Accueil', show: () => true, async render(c) {
    const org = UM.orgId() ? await UM.raw.get('orgs', UM.orgId()) : null;
    c.append(h('h2', null, 'Bienvenue, ' + UM.user().name));
    if (!org) c.append(noOrg());
    else {
      const [users, sectors, mods, fields] = await Promise.all([UM.list('users'), UM.list('sectors'), UM.raw.all('modules'), UM.list('fields')]);
      const modOn = mods.filter(m => m.orgId === org.id && m.enabled).length;
      const lb = await UM.raw.get('meta', 'lastBackup');
      const days = lb ? Math.floor((Date.now() - new Date(lb.at)) / 86400000) : null;
      c.append(h('div', { class: 'cards' },
        card('Organisation', org.name, org.code + (org.demo ? ' · DÉMONSTRATION' : '')), card('Utilisateurs actifs', users.filter(u => u.active !== false).length),
        card('Secteurs actifs', sectors.length), card('Modules activés', modOn + ' / ' + UM.MODULES.length), card('Champs personnalisés', fields.length)));
      c.append(h('div', { class: 'card ' + (days === null || days > 7 ? 'warn' : '') }, h('b', null, 'Sauvegarde : '),
        days === null ? "aucune sauvegarde exportée. Exportez-en une depuis « Sauvegardes » pour protéger vos données." : 'dernier export il y a ' + days + ' jour(s).'));
    }
    if (UM.isSuper()) c.append(h('div', { class: 'card' }, h('p', null, "Pour tester la souplesse du logiciel, créez une organisation de démonstration (fictive, 8 secteurs avec leurs champs propres)."),
      btn('Créer l\'organisation de démonstration', run(async () => { if (await UM.confirm('Créer une organisation fictive de démonstration ? Un point de restauration sera enregistré avant.')) { const o = await UM.createDemoOrg(); await UM.switchOrg(o.id); UM.toast('Organisation de démonstration créée'); refresh(); } }))));
    c.append(h('h3', null, 'Plan de développement'), UM.table([{ label: 'Phase', key: 0 }, { label: 'Contenu', render: r => h('span', null, h('b', null, r[1]), ' – ', r[2]) }, { label: 'État', render: r => UM.badge(r[3], r[3] === 'livrée' ? 'ok' : r[3] === 'partielle' ? 'mid' : '') }], UM.PHASES));
    function card(t, v, s) { return h('div', { class: 'stat' }, h('small', null, t), h('b', null, v), s ? h('small', null, s) : null); }
  } };

  // ===================== ORGANISATIONS =====================
  const orgFields = (o) => [
    { name: 'name', label: 'Nom officiel', required: true, value: o.name }, { name: 'acronym', label: 'Sigle', value: o.acronym },
    { name: 'country', label: 'Pays', value: o.country }, { name: 'address', label: 'Adresse', value: o.address },
    { name: 'domain', label: "Domaine d'intervention", value: o.domain }, { name: 'phone', label: 'Téléphone', value: o.phone },
    { name: 'email', label: 'Courriel', type: 'email', value: o.email }, { name: 'head', label: 'Responsable', value: o.head },
    { name: 'partners', label: 'Partenaires', type: 'textarea', value: o.partners }, { name: 'admin', label: 'Informations administratives', type: 'textarea', value: o.admin },
    { name: 'logo', label: 'Logo (image, 300 Ko max)', type: 'file', accept: 'image/*' }];
  async function saveOrg(id, v) {
    const d = Object.assign({}, v); delete d.logo;
    if (v.logo) { if (v.logo.size > 307200) throw new Error('Logo trop volumineux (300 Ko max).'); d.logoData = await UM.readFileDataURL(v.logo); }
    if (id) { d.id = id; await UM.save('orgs', d); } else await UM.createOrg(d);
  }
  P.organisations = { title: 'Organisations', show: () => UM.can('m1', 1), async render(c) {
    const showArch = !!P._orgArch;
    const rows = await UM.list('orgs', { archived: showArch });
    c.append(h('h2', null, 'Organisations'));
    const bar = h('div', { class: 'bar' });
    if (UM.isSuper()) bar.append(btn('+ Nouvelle organisation', () => UM.formModal('Nouvelle organisation', orgFields({}), async v => { await saveOrg(null, v); UM.toast('Organisation créée avec sa configuration par défaut'); refresh(); }), 'primary'));
    bar.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: showArch, onchange: e => { P._orgArch = e.target.checked; refresh(); } }), ' Afficher les archivées'));
    c.append(bar, UM.table([{ label: 'Code', key: 'code' }, { label: 'Nom', key: 'name' }, { label: 'Sigle', key: 'acronym' }, { label: 'Pays', key: 'country' }, { label: 'Responsable', key: 'head' },
      { label: 'Actions', render: o => h('span', { class: 'acts' },
        UM.can('m1', 2) ? btn('Modifier', () => UM.formModal('Modifier l\'organisation', orgFields(o), async v => { await saveOrg(o.id, v); UM.toast('Enregistré'); refresh(); })) : null,
        UM.isSuper() && !o.archived ? btn('Travailler ici', run(async () => { await UM.switchOrg(o.id); UM.toast('Organisation active : ' + o.name); UM.route(true); })) : null,
        UM.isSuper() ? btn(o.archived ? 'Restaurer' : 'Archiver', run(async () => {
          if (!o.archived && !(await UM.confirm('Archiver « ' + o.name + ' » ? Rien n\'est supprimé ; elle pourra être restaurée.'))) return;
          if (!o.archived) await UM.snapshot('Avant archivage de ' + o.name);
          await UM.archive('orgs', o.id, !o.archived); refresh(); })) : null) }], rows, { search: true }));
  } };

  // ===================== UTILISATEURS =====================
  P.utilisateurs = { title: 'Utilisateurs', show: () => UM.can('m2', 1), async render(c) {
    const users = await UM.list('users', { all: true });
    const orgs = await UM.raw.all('orgs'); const orgName = id => (orgs.find(o => o.id === id) || {}).name || '(toutes)';
    const roleOpts = UM.ROLES.filter(r => UM.isSuper() || r[0] !== 'super_admin');
    const orgOpts = orgs.filter(o => !o.archived).map(o => [o.id, o.name]);
    c.append(h('h2', null, 'Utilisateurs'));
    c.append(h('p', { class: 'hint' }, 'Mode local : les comptes sont enregistrés sur cet appareil. Voir « Aide » pour les limites de sécurité.'));
    if (UM.can('m2', 2)) c.append(h('div', { class: 'bar' }, btn('+ Nouvel utilisateur', () => UM.formModal('Nouvel utilisateur', [
      { name: 'name', label: 'Nom complet', required: true }, { name: 'email', label: 'Identifiant (courriel ou nom)', required: true },
      { name: 'role', label: 'Profil', type: 'select', options: roleOpts, value: 'lecteur' },
      UM.isSuper() ? { name: 'orgId', label: 'Organisation', type: 'select', options: orgOpts, value: UM.orgId() } : null,
      { name: 'password', label: 'Mot de passe provisoire', type: 'password', required: true, help: '8 caractères minimum, avec lettres et chiffres.' }].filter(Boolean),
      async v => { await UM.createUser(v); UM.toast('Utilisateur créé'); refresh(); }), 'primary')));
    c.append(UM.table([{ label: 'Nom', key: 'name' }, { label: 'Identifiant', key: 'email' }, { label: 'Profil', text: u => UM.roleLabel(u.role) },
      { label: 'Organisation', text: u => u.role === 'super_admin' ? '(toutes)' : orgName(u.orgId) },
      { label: 'Statut', render: u => UM.badge(u.active === false ? 'Désactivé' : 'Actif', u.active === false ? 'bad' : 'ok') },
      { label: 'Actions', render: u => !UM.can('m2', 2) ? '' : h('span', { class: 'acts' },
        btn('Modifier', () => UM.formModal('Modifier ' + u.name, [{ name: 'name', label: 'Nom complet', required: true, value: u.name },
          { name: 'role', label: 'Profil', type: 'select', options: roleOpts, value: u.role }], async v => {
          if (u.role === 'super_admin' && v.role !== 'super_admin' && !(await ensureAnotherSuper(u.id))) throw new Error('Il doit rester au moins un super administrateur actif.');
          if (u.id === UM.user().id && v.role !== u.role) throw new Error('Vous ne pouvez pas modifier votre propre profil.');
          if (v.role === 'super_admin' && !UM.isSuper()) throw new Error('Accès refusé');
          await UM.save('users', { id: u.id, name: v.name, role: v.role, orgId: v.role === 'super_admin' ? null : (u.orgId || UM.orgId()) }, { action: 'modification' }); UM.toast('Enregistré'); refresh(); })),
        btn('Mot de passe', () => UM.formModal('Réinitialiser le mot de passe de ' + u.name, [{ name: 'pw', label: 'Nouveau mot de passe provisoire', type: 'password', required: true }],
          async v => { await UM.resetPassword(u.id, v.pw); UM.toast('Mot de passe réinitialisé'); })),
        u.id !== UM.user().id ? btn(u.active === false ? 'Activer' : 'Désactiver', run(async () => { await UM.setUserActive(u.id, u.active === false); refresh(); })) : null) }], users, { search: true }));
    async function ensureAnotherSuper(id) { return (await UM.raw.all('users')).some(x => x.role === 'super_admin' && x.active !== false && x.id !== id); }
  } };

  // ===================== DROITS D'ACCÈS =====================
  P.droits = { title: "Droits d'accès", show: () => UM.isAdmin(), async render(c) {
    c.append(h('h2', null, "Droits d'accès par profil"));
    if (!UM.orgId()) return c.append(noOrg());
    c.append(h('p', { class: 'hint' }, 'Pour chaque profil et chaque famille de modules : Aucun accès, Lecture, ou Écriture. Le super administrateur a toujours tous les droits.'));
    const roles = UM.ROLES.filter(r => r[0] !== 'super_admin' && (UM.isSuper() || r[0] !== 'admin_org' || true));
    const cats = Object.keys(UM.CATS); const recs = {};
    for (const r of roles) { const rec = await UM.raw.get('perms', UM.orgId() + ':' + r[0]); recs[r[0]] = Object.assign({}, UM.DEFAULT_PERMS[r[0]], rec ? rec.levels : {}); }
    const sels = {};
    const tbl = h('table', { class: 'matrix' }, h('thead', null, h('tr', null, h('th', null, 'Profil'), cats.map(k => h('th', { title: UM.CATS[k] }, UM.CATS[k])))),
      h('tbody', null, roles.map(r => h('tr', null, h('td', null, r[1]), cats.map(k => {
        const s = h('select', { 'data-role': r[0], 'data-cat': k, value: String(recs[r[0]][k]), disabled: r[0] === 'admin_org' && k === 'ORG' && false },
          h('option', { value: '0' }, 'Aucun'), h('option', { value: '1' }, 'Lecture'), h('option', { value: '2' }, 'Écriture'));
        sels[r[0] + '|' + k] = s; return h('td', null, s); })))));
    c.append(h('div', { class: 'tablewrap' }, tbl));
    c.append(h('div', { class: 'bar' }, btn('Enregistrer les droits', run(async () => {
      for (const r of roles) { const levels = {}; cats.forEach(k => levels[k] = Number(sels[r[0] + '|' + k].value));
        await UM.save('perms', { id: UM.orgId() + ':' + r[0], role: r[0], levels }, { action: 'modification des droits' }); }
      await UM.loadPerms(); UM.toast('Droits enregistrés'); }), 'primary'),
      btn('Rétablir les valeurs par défaut', run(async () => {
        if (!(await UM.confirm('Rétablir les droits par défaut pour cette organisation ? Un point de restauration sera créé avant.'))) return;
        await UM.snapshot('Avant réinitialisation des droits');
        for (const r of roles) await UM.save('perms', { id: UM.orgId() + ':' + r[0], role: r[0], levels: Object.assign({}, UM.DEFAULT_PERMS[r[0]]) }, { action: 'réinitialisation des droits' });
        await UM.loadPerms(); UM.toast('Droits par défaut rétablis'); refresh(); }))));
  } };

  // ===================== SECTEURS =====================
  P.secteurs = { title: 'Secteurs', show: () => UM.can('m3', 1), async render(c) {
    c.append(h('h2', null, "Secteurs d'intervention"));
    if (!UM.orgId()) return c.append(noOrg());
    const showArch = !!P._secArch; const rows = await UM.list('sectors', { archived: showArch }); rows.sort((a, b) => (a.order || 0) - (b.order || 0));
    const bar = h('div', { class: 'bar' });
    if (UM.can('m3', 2)) bar.append(btn('+ Ajouter un secteur', () => UM.formModal('Nouveau secteur', [{ name: 'name', label: 'Nom du secteur', required: true }, { name: 'description', label: 'Description', type: 'textarea' }],
      async v => { if ((await UM.list('sectors', { all: true })).some(s => s.name.toLowerCase() === v.name.toLowerCase())) throw new Error('Ce secteur existe déjà.'); await UM.save('sectors', { name: v.name, description: v.description, order: 999 }); refresh(); }), 'primary'));
    bar.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: showArch, onchange: e => { P._secArch = e.target.checked; refresh(); } }), ' Afficher les secteurs archivés'));
    c.append(bar, UM.table([{ label: 'Secteur', key: 'name' }, { label: 'Description', key: 'description' }, { label: 'Origine', text: s => s.builtin ? 'Par défaut' : 'Ajouté' },
      { label: 'Actions', render: s => !UM.can('m3', 2) ? '' : h('span', { class: 'acts' },
        btn('Modifier', () => UM.formModal('Modifier le secteur', [{ name: 'name', label: 'Nom', required: true, value: s.name }, { name: 'description', label: 'Description', type: 'textarea', value: s.description }], async v => { await UM.save('sectors', { id: s.id, name: v.name, description: v.description }); refresh(); })),
        btn(s.archived ? 'Restaurer' : 'Archiver', run(async () => { await UM.archive('sectors', s.id, !s.archived); refresh(); }))) }], rows, { search: true }));
  } };

  // ===================== RÉFÉRENTIELS =====================
  P.referentiels = { title: 'Listes de référence', show: () => UM.can('m3', 1), async render(c) {
    c.append(h('h2', null, 'Listes de référence configurables'));
    if (!UM.orgId()) return c.append(noOrg());
    const kind = P._refKind || 'typeProjet';
    c.append(h('div', { class: 'tabs' }, Object.keys(UM.REF_KINDS).map(k => h('button', { type: 'button', class: 'tab' + (k === kind ? ' on' : ''), onclick: () => { P._refKind = k; refresh(); } }, UM.REF_KINDS[k]))));
    const rows = (await UM.list('refs', { archived: false })).filter(r => r.kind === kind).sort((a, b) => (a.order || 0) - (b.order || 0));
    if (UM.can('m3', 2)) c.append(h('div', { class: 'bar' }, btn('+ Ajouter à « ' + UM.REF_KINDS[kind] + ' »', () => UM.formModal('Nouvel élément', [{ name: 'label', label: 'Libellé', required: true }], async v => {
      if (rows.some(r => r.label.toLowerCase() === v.label.toLowerCase())) throw new Error('Cet élément existe déjà.'); await UM.save('refs', { kind, label: v.label, order: 999 }); refresh(); }), 'primary')));
    c.append(UM.table([{ label: 'Libellé', key: 'label' }, { label: 'Actions', render: r => !UM.can('m3', 2) ? '' : h('span', { class: 'acts' },
      btn('Modifier', () => UM.formModal('Modifier', [{ name: 'label', label: 'Libellé', required: true, value: r.label }], async v => { await UM.save('refs', { id: r.id, label: v.label }); refresh(); })),
      btn('Archiver', run(async () => { await UM.archive('refs', r.id, true); refresh(); }))) }], rows, { search: true }));
  } };

  // ===================== CHAMPS PERSONNALISÉS =====================
  function fieldDef(sectors, f) {
    return [{ name: 'entity', label: 'Formulaire concerné', type: 'select', options: Object.entries(UM.ENTITIES), value: f.entity || P._fEntity || 'projet' },
      { name: 'label', label: 'Libellé du champ', required: true, value: f.label },
      { name: 'type', label: 'Type', type: 'select', options: Object.entries(UM.FIELD_TYPES), value: f.type || 'texte' },
      { name: 'options', label: 'Choix (un par ligne, pour les listes)', type: 'textarea', value: (f.options || []).join('\n') },
      { name: 'required', label: 'Obligatoire', type: 'checkbox', value: f.required },
      { name: 'sectorIds', label: 'Secteurs concernés (aucun coché = tous)', type: 'multi', options: sectors.map(s => [s.id, s.name]), value: f.sectorIds || [] },
      { name: 'help', label: 'Aide à la saisie', value: f.help }];
  }
  P.champs = { title: 'Champs personnalisés', show: () => UM.can('m3', 1), async render(c) {
    c.append(h('h2', null, 'Champs personnalisés et aperçu des formulaires'));
    if (!UM.orgId()) return c.append(noOrg());
    const sectors = (await UM.list('sectors')).sort((a, b) => (a.order || 0) - (b.order || 0));
    const entity = P._fEntity || 'projet';
    c.append(h('div', { class: 'bar' }, h('label', null, 'Formulaire : '), h('select', { value: entity, onchange: e => { P._fEntity = e.target.value; refresh(); } }, Object.entries(UM.ENTITIES).map(o => h('option', { value: o[0] }, o[1])))));
    const all = await UM.list('fields'); const rows = all.filter(f => f.entity === entity).sort((a, b) => (a.order || 0) - (b.order || 0));
    const sname = id => (sectors.find(s => s.id === id) || {}).name;
    const save = (id) => async v => {
      const key = UM.slug(v.label); if (!key) throw new Error('Libellé invalide');
      if (all.some(f => f.entity === v.entity && f.key === key && f.id !== id)) throw new Error('Un champ de ce nom existe déjà dans ce formulaire.');
      const opts = (v.options || '').split('\n').map(x => x.trim()).filter(Boolean);
      if ((v.type === 'liste' || v.type === 'multi') && !opts.length) throw new Error('Indiquez au moins un choix pour une liste.');
      await UM.save('fields', { id, entity: v.entity, label: v.label, key, type: v.type, options: opts, required: v.required, sectorIds: v.sectorIds, help: v.help, order: id ? undefined : 999 }); refresh(); };
    if (UM.can('m3', 2)) c.append(h('div', { class: 'bar' }, btn('+ Nouveau champ', () => UM.formModal('Nouveau champ personnalisé', fieldDef(sectors, { entity }), save(null)), 'primary')));
    c.append(UM.table([{ label: 'Champ', key: 'label' }, { label: 'Type', text: f => UM.FIELD_TYPES[f.type] }, { label: 'Obligatoire', text: f => f.required ? 'Oui' : '' },
      { label: 'Secteurs', text: f => (f.sectorIds && f.sectorIds.length) ? f.sectorIds.map(sname).filter(Boolean).join(', ') : 'Tous' },
      { label: 'Actions', render: f => !UM.can('m3', 2) ? '' : h('span', { class: 'acts' }, btn('Modifier', () => UM.formModal('Modifier le champ', fieldDef(sectors, f), save(f.id))),
        btn('Archiver', run(async () => { await UM.archive('fields', f.id, true); refresh(); }))) }], rows, { empty: 'Aucun champ personnalisé pour ce formulaire' }));
    // aperçu
    c.append(h('h3', null, 'Aperçu du formulaire selon le secteur'));
    const sel = h('select', { id: 'pv-sector' }, h('option', { value: '' }, '— Aucun secteur —'), sectors.map(s => h('option', { value: s.id }, s.name)));
    const zone = h('div', { id: 'pv-zone', class: 'card' });
    const draw = () => {
      const sid = sel.value; const flds = rows.filter(f => !f.sectorIds || !f.sectorIds.length || (sid && f.sectorIds.includes(sid)));
      zone.replaceChildren();
      if (!flds.length) { zone.append(h('p', { class: 'hint' }, 'Aucun champ personnalisé pour ce secteur dans ce formulaire.')); return; }
      const fb = UM.buildForm(flds.map(f => ({ name: f.key, label: f.label, required: f.required, help: f.help,
        type: f.type === 'texte' ? 'text' : f.type === 'textelong' ? 'textarea' : f.type === 'nombre' ? 'number' : f.type === 'date' ? 'date' : f.type === 'liste' ? 'select' : f.type === 'multi' ? 'multi' : 'checkbox',
        options: (f.options || []).map(o => [o, o]), allowEmpty: true })));
      const out = h('pre', { id: 'pv-out', class: 'out' });
      zone.append(fb.form, btn('Valider (aperçu, rien n\'est enregistré)', () => { const e = fb.validate(); out.textContent = e ? '❌ ' + e : '✔ Valide : ' + JSON.stringify(fb.get(), null, 1); }), out);
    };
    sel.addEventListener('change', draw); c.append(h('div', { class: 'bar' }, h('label', null, 'Secteur du projet : '), sel), zone); draw();
  } };

  // ===================== MODULES =====================
  P.modules = { title: 'Modules', show: () => UM.can('m3', 1), async render(c) {
    c.append(h('h2', null, 'Activation des modules'));
    if (!UM.orgId()) return c.append(noOrg());
    c.append(h('p', { class: 'hint' }, "Chaque organisation active les modules utiles. Les modules marqués « à venir » seront développés dans les phases suivantes ; leur activation est mémorisée dès maintenant."));
    const recs = (await UM.raw.all('modules')).filter(m => m.orgId === UM.orgId()); const on = k => { const r = recs.find(x => x.key === k); return r ? r.enabled : true; };
    c.append(UM.table([{ label: 'N°', text: m => m[0].slice(1) }, { label: 'Module', key: 1 }, { label: 'Famille', text: m => UM.CATS[m[2]] }, { label: 'Disponibilité', render: m => UM.badge(m[4] ? 'Disponible' : 'à venir (phase ' + m[3] + ')', m[4] ? 'ok' : '') },
      { label: 'Activé', render: m => h('input', { type: 'checkbox', 'aria-label': 'Activer ' + m[1], checked: on(m[0]), disabled: !UM.can('m3', 2), onchange: run(async e => { await UM.save('modules', { id: UM.orgId() + ':' + m[0], key: m[0], enabled: e.target.checked }); UM.toast('Enregistré'); }) }) }], UM.MODULES));
  } };

  // ===================== SAUVEGARDES =====================
  P.sauvegardes = { title: 'Sauvegardes', show: () => UM.isAdmin(), async render(c) {
    c.append(h('h2', null, 'Sauvegardes et restauration'));
    c.append(h('div', { class: 'card' }, h('h3', null, 'Exporter'),
      h('p', { class: 'hint' }, 'Le fichier contient les comptes (mots de passe protégés par hachage) : conservez-le en lieu sûr. Une phrase secrète le chiffre (recommandé).')));
    const scopeSel = UM.isSuper() ? h('select', { id: 'bk-scope' }, h('option', { value: 'all' }, 'Toutes les organisations'), UM.orgId() ? h('option', { value: UM.orgId() }, 'Organisation active seulement') : null) : null;
    const pass = h('input', { type: 'password', id: 'bk-pass', placeholder: 'Phrase secrète (facultative)', autocomplete: 'new-password' });
    c.lastChild.append(h('div', { class: 'bar' }, scopeSel, pass, btn('Exporter la sauvegarde', run(async () => {
      const txt = await UM.exportData({ scope: scopeSel ? scopeSel.value : UM.orgId(), passphrase: pass.value || null });
      UM.downloadText('U-MEAL-PRO_sauvegarde_' + new Date().toISOString().slice(0, 10) + '.json', txt); UM.toast('Sauvegarde exportée'); }), 'primary')));
    // import
    const file = h('input', { type: 'file', accept: '.json,application/json', id: 'bk-file' }); const ipass = h('input', { type: 'password', id: 'bk-ipass', placeholder: 'Phrase secrète (si chiffrée)', autocomplete: 'off' });
    const info = h('div', { id: 'bk-info' });
    let parsed = null;
    const imp = h('div', { class: 'card' }, h('h3', null, 'Importer / restaurer'), h('div', { class: 'bar' }, file, ipass, btn('Analyser le fichier', run(async () => {
      if (!file.files[0]) throw new Error('Choisissez un fichier.');
      parsed = await UM.inspectBackup(await UM.readFileText(file.files[0]), ipass.value || null);
      info.replaceChildren(h('p', null, 'Sauvegarde du ', UM.fmtDate(parsed.env.createdAt), ' — portée : ', parsed.env.scope === 'all' ? 'toutes les organisations' : 'une organisation'),
        h('p', null, Object.entries(parsed.counts).map(([k, n]) => k + ' : ' + n).join(' · ')),
        h('p', { class: 'hint' }, "« Fusionner » ajoute ce qui manque et met à jour ce qui est plus récent ; en cas de modification des deux côtés, la version locale est conservée et signalée. Rien n'est supprimé."),
        btn('Fusionner', run(async () => { const r = await UM.applyBackup(parsed, 'merge'); report(r); }), 'primary'),
        UM.isSuper() && parsed.env.scope === 'all' ? btn('Restaurer (remplace tout)', () => UM.formModal('Restauration complète', [{ name: 'confirm', label: 'Tapez RESTAURER pour confirmer', required: true, help: 'Un point de restauration est créé automatiquement avant.' }],
          async v => { const r = await UM.applyBackup(parsed, 'replace', { confirm: v.confirm }); if (r.relogin) { await UM.logout(); location.reload(); } else { report(r); } }), 'danger') : null);
    }))), info);
    function report(r) { info.replaceChildren(h('div', { class: 'card ok' }, h('p', null, 'Terminé : ' + r.added + ' ajouté(s), ' + r.updated + ' mis à jour, ' + r.kept + ' identiques, ' + r.conflicts.length + ' conflit(s) (version locale conservée).'),
      r.conflicts.length ? h('ul', null, r.conflicts.slice(0, 30).map(x => h('li', null, x.store + ' : ' + x.label))) : null)); UM.toast('Import terminé'); }
    c.append(imp);
    if (UM.isSuper()) {
      const snaps = (await UM.raw.all('snapshots')).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      c.append(h('div', { class: 'card' }, h('h3', null, 'Points de restauration (sur cet appareil)'),
        h('div', { class: 'bar' }, btn('Créer un point de restauration maintenant', run(async () => { await UM.snapshot('Point manuel'); UM.toast('Point créé'); refresh(); }), 'primary')),
        UM.table([{ label: 'Date', text: s => UM.fmtDate(s.createdAt) }, { label: 'Motif', key: 'reason' }, { label: 'Par', key: 'by' }, { label: 'Taille', text: s => Math.round(s.size / 1024) + ' Ko' },
          { label: 'Actions', render: s => h('span', { class: 'acts' }, btn('Restaurer', () => UM.formModal('Restaurer ce point', [{ name: 'confirm', label: 'Tapez RESTAURER pour confirmer', required: true }],
            async v => { const r = await UM.restoreSnapshot(s.id); UM.toast('Point restauré'); if (r.relogin) { await UM.logout(); location.reload(); } else refresh(); })),
            btn('Supprimer', run(async () => { if (await UM.confirm('Supprimer définitivement ce point de restauration ?', 'Supprimer')) { await UM.deleteSnapshot(s.id); refresh(); } }))) }], snaps, { empty: 'Aucun point de restauration' })));
    }
  } };

  // ===================== JOURNAL =====================
  P.journal = { title: 'Journal', show: () => UM.isAdmin() || UM.user().role === 'auditeur', async render(c) {
    c.append(h('h2', null, 'Journal des modifications'));
    const rows = (await UM.list('audit')).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 1000);
    c.append(h('div', { class: 'bar' }, btn('Exporter en CSV', () => {
      const esc = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
      UM.downloadText('journal.csv', '﻿' + 'Date;Utilisateur;Action;Objet;Détails\n' + rows.map(r => [r.at, r.userName, r.action, r.entity, r.details ? JSON.stringify(r.details) : ''].map(esc).join(';')).join('\n'), 'text/csv'); })),
      UM.table([{ label: 'Date', text: r => UM.fmtDate(r.at) }, { label: 'Utilisateur', key: 'userName' }, { label: 'Action', key: 'action' }, { label: 'Objet', key: 'entity' },
        { label: 'Détails', text: r => r.details ? JSON.stringify(r.details).slice(0, 200) : '' }], rows, { search: true, empty: 'Journal vide' }));
  } };

  // ===================== AIDE =====================
  P.aide = { title: 'Aide', show: () => true, async render(c) {
    const tip = (t, d) => h('div', { class: 'card' }, h('h3', null, t), h('p', null, d));
    c.append(h('h2', null, "Aide et limites de la version " + UM.version));
    c.append(tip('Où sont mes données ?', "Dans la base locale de ce navigateur (IndexedDB), sur cet appareil. Rien n'est envoyé sur Internet. Faites des sauvegardes régulières (menu Sauvegardes) : si vous videz les données du navigateur ou changez d'appareil, seules vos sauvegardes permettent de tout retrouver."));
    c.append(tip('Sécurité : ce que le mode local garantit… et ne garantit pas', "Les mots de passe sont stockés sous forme hachée (PBKDF2). Les droits d'accès masquent et bloquent les actions dans l'application. Mais une personne qui contrôle l'appareil et ses outils de développement peut lire la base locale : le mode local n'offre pas la sécurité d'un serveur. Pour un travail à plusieurs en même temps avec une vraie séparation des accès, une synchronisation distante sera ajoutée plus tard (facultative)."));
    c.append(tip('Aucune suppression', "Les éléments sont archivés, jamais effacés ; ils se restaurent. Un point de restauration est créé automatiquement avant les opérations importantes (import complet, archivage d'une organisation, réinitialisation des droits)."));
    c.append(tip('Hors connexion', "Après la première ouverture avec Internet, l'application s'installe et fonctionne sans connexion (Chrome Android : menu ⋮ > « Installer l'application » ; Windows : icône d'installation dans la barre d'adresse)."));
    c.append(tip('Mot de passe perdu', "Un administrateur réinitialise votre mot de passe. Si le dernier super administrateur perd son accès, la seule récupération est de recharger une sauvegarde sur une installation neuve."));
  } };
})();
