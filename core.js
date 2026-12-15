/* U-MEAL PRO – noyau : base locale (IndexedDB), session, droits, journal, sauvegardes */
(function () {
  'use strict';
  const UM = window.UM = window.UM || {};
  UM.version = '1.0.0';
  UM.session = null;

  const STORES = ['orgs', 'users', 'sectors', 'refs', 'fields', 'modules', 'perms', 'audit', 'snapshots', 'meta'];
  const ORG_SCOPED = ['users', 'sectors', 'refs', 'fields', 'modules', 'perms', 'audit'];
  const STORE_MODULE = { orgs: 'm1', users: 'm2', sectors: 'm3', refs: 'm3', fields: 'm3', modules: 'm3' };
  UM.STORES = STORES;
  let _db = null;

  // ---------- utilitaires ----------
  UM.uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
  UM.now = () => new Date().toISOString();
  UM.slug = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const enc = new TextEncoder(), dec = new TextDecoder();
  function b64e(buf) { const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
  function b64d(b) { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  UM.b64e = b64e; UM.b64d = b64d;
  async function sha256hex(str) { const h = await crypto.subtle.digest('SHA-256', enc.encode(str)); return Array.from(new Uint8Array(h)).map(x => x.toString(16).padStart(2, '0')).join(''); }

  // ---------- base locale ----------
  UM.open = (name) => new Promise((res, rej) => {
    const rq = indexedDB.open(name || UM.dbName || 'umeal_pro', 1);
    rq.onupgradeneeded = e => {
      const db = e.target.result;
      STORES.forEach(s => { if (!db.objectStoreNames.contains(s)) { const st = db.createObjectStore(s, { keyPath: 'id' }); if (s !== 'meta') st.createIndex('orgId', 'orgId'); } });
    };
    rq.onsuccess = () => { _db = rq.result; res(_db); };
    rq.onerror = () => rej(rq.error);
  });
  const rq2p = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const os = (s, m) => _db.transaction(s, m || 'readonly').objectStore(s);
  UM.raw = {
    all: s => rq2p(os(s).getAll()), get: (s, id) => rq2p(os(s).get(id)), put: (s, o) => rq2p(os(s, 'readwrite').put(o)),
    count: s => rq2p(os(s).count()), clear: s => rq2p(os(s, 'readwrite').clear()),
    del: (s, id) => rq2p(os(s, 'readwrite').delete(id)),
    putMany: (s, arr) => new Promise((res, rej) => { const t = _db.transaction(s, 'readwrite'); const st = t.objectStore(s); arr.forEach(o => st.put(o)); t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); })
  };

  // ---------- session et droits ----------
  UM.user = () => UM.session && UM.session.user;
  UM.orgId = () => UM.session ? UM.session.orgId : null;
  UM.isSuper = () => !!UM.user() && UM.user().role === 'super_admin';
  UM.isAdmin = () => !!UM.user() && ['super_admin', 'admin_org'].includes(UM.user().role);
  UM.loadPerms = async () => {
    const u = UM.user(); if (!u) return;
    if (u.role === 'super_admin') { UM.session.perm = null; return; }
    const base = Object.assign({}, UM.DEFAULT_PERMS[u.role] || {});
    const rec = await UM.raw.get('perms', UM.session.orgId + ':' + u.role);
    UM.session.perm = Object.assign(base, rec ? rec.levels : {});
  };
  UM.level = mod => {
    if (!UM.user()) return 0;
    if (UM.isSuper()) return 2;
    const cat = UM.moduleCat(mod);
    return (UM.session.perm && UM.session.perm[cat]) || 0;
  };
  UM.can = (mod, need) => UM.level(mod) >= (need || 1);

  // ---------- journal ----------
  UM.audit = async (action, entity, entityId, details, orgId) => {
    const u = UM.user();
    await UM.raw.put('audit', { id: UM.uid(), at: UM.now(), userId: u ? u.id : null, userName: u ? u.name : '(système)',
      orgId: orgId !== undefined ? orgId : (UM.orgId() || null), action, entity, entityId: entityId || null, details: details || null });
  };

  // ---------- compteurs / identifiants automatiques ----------
  UM.nextCode = async (prefix) => {
    const rec = (await UM.raw.get('meta', 'counters')) || { id: 'counters', values: {} };
    rec.values[prefix] = (rec.values[prefix] || 0) + 1;
    await UM.raw.put('meta', rec);
    return prefix + '-' + String(rec.values[prefix]).padStart(4, '0');
  };

  // ---------- enregistrement (jamais de suppression définitive) ----------
  const SECRET = ['passwordHash', 'salt', 'iter'];
  UM.save = async (store, obj, opts) => {
    opts = opts || {};
    if (!opts.system) {
      if (!UM.user()) throw new Error('Non connecté');
      const mod = STORE_MODULE[store];
      if (mod && !UM.can(mod, 2)) throw new Error("Accès refusé : droit d'écriture requis");
      if (store === 'perms' && !UM.isAdmin()) throw new Error('Accès refusé : réservé aux administrateurs');
      if (store === 'orgs' && !UM.isSuper() && (!obj.id || obj.id !== UM.orgId())) throw new Error('Seul le super administrateur peut créer une organisation');
    }
    const old = obj.id ? await UM.raw.get(store, obj.id) : null;
    const rec = Object.assign({}, old || {}, obj);
    if (!rec.id) rec.id = UM.uid();
    if (ORG_SCOPED.includes(store)) {
      if (!opts.system && !UM.isSuper()) {
        if (old && old.orgId !== UM.orgId()) throw new Error('Accès refusé : donnée d\'une autre organisation');
        rec.orgId = UM.orgId();
      } else if (rec.orgId === undefined) rec.orgId = UM.orgId();
    }
    const t = UM.now(), u = UM.user();
    if (!old) { rec.createdAt = t; rec.createdBy = u ? u.id : null; }
    rec.updatedAt = t; rec.updatedBy = u ? u.id : null;
    const changes = {};
    if (old) Object.keys(rec).forEach(k => {
      if (['updatedAt', 'updatedBy'].includes(k)) return;
      if (JSON.stringify(rec[k]) !== JSON.stringify(old[k])) changes[k] = SECRET.includes(k) ? '(modifié)' : { de: old[k], vers: rec[k] };
    });
    await UM.raw.put(store, rec);
    if (!opts.noAudit && store !== 'audit') await UM.audit(old ? (opts.action || 'modification') : (opts.action || 'création'), store, rec.id, old ? changes : { libellé: rec.name || rec.label || rec.key || rec.id }, rec.orgId !== undefined ? rec.orgId : undefined);
    return rec;
  };
  UM.archive = async (store, id, flag) => {
    flag = flag !== false;
    return UM.save(store, { id, archived: flag, archivedAt: flag ? UM.now() : null }, { action: flag ? 'archivage' : 'restauration' });
  };
  UM.list = async (store, o) => {
    o = o || {};
    let arr = await UM.raw.all(store);
    if (store === 'orgs') { if (!UM.isSuper()) arr = arr.filter(x => x.id === UM.orgId()); }
    else if (store === 'users') { if (!UM.isSuper()) arr = arr.filter(x => x.orgId === UM.orgId()); }
    else if (store === 'audit') { if (!UM.isSuper()) arr = arr.filter(x => x.orgId === UM.orgId()); }
    else if (ORG_SCOPED.includes(store)) arr = arr.filter(x => x.orgId === UM.orgId());
    if (!o.all && store !== 'audit') arr = arr.filter(x => !!x.archived === !!o.archived);
    return arr;
  };

  // ---------- authentification (locale) ----------
  async function hashPw(pw, saltB64, iter) {
    const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64d(saltB64), iterations: iter }, key, 256);
    return b64e(bits);
  }
  UM.PW_ITER = 150000;
  UM.checkPassword = pw => (!pw || pw.length < 8) ? 'Le mot de passe doit contenir au moins 8 caractères.' : (/\d/.test(pw) && /[a-zA-Z]/.test(pw) ? null : 'Le mot de passe doit contenir au moins une lettre et un chiffre.');
  async function pwFields(pw) {
    const err = UM.checkPassword(pw); if (err) throw new Error(err);
    const salt = b64e(crypto.getRandomValues(new Uint8Array(16)));
    return { salt, iter: UM.PW_ITER, passwordHash: await hashPw(pw, salt, UM.PW_ITER) };
  }
  UM.needsSetup = async () => (await UM.raw.count('users')) === 0;
  UM.setup = async ({ name, email, password }) => {
    if (!(await UM.needsSetup())) throw new Error('Déjà configuré');
    if (!name || !email) throw new Error('Nom et identifiant obligatoires');
    const rec = Object.assign({ id: UM.uid(), name: name.trim(), email: email.trim().toLowerCase(), role: 'super_admin', orgId: null, active: true,
      createdAt: UM.now(), updatedAt: UM.now() }, await pwFields(password));
    await UM.raw.put('users', rec);
    UM.session = { user: rec, orgId: null, perm: null };
    await UM.audit('création', 'users', rec.id, { libellé: rec.name + ' (super administrateur initial)' }, null);
    sessionStorage.setItem('um_sess', JSON.stringify({ userId: rec.id, orgId: null }));
    return rec;
  };
  const LOCK_KEY = 'um_lock';
  function lockInfo(id) { try { const all = JSON.parse(localStorage.getItem(LOCK_KEY) || '{}'); return all[id] || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } }
  function setLock(id, v) { try { const all = JSON.parse(localStorage.getItem(LOCK_KEY) || '{}'); if (v) all[id] = v; else delete all[id]; localStorage.setItem(LOCK_KEY, JSON.stringify(all)); } catch (e) { /* stockage indisponible */ } }
  UM.login = async (ident, pw) => {
    ident = String(ident || '').trim().toLowerCase();
    const li = lockInfo(ident);
    if (li.until > Date.now()) throw new Error('Trop de tentatives. Réessayez dans ' + Math.ceil((li.until - Date.now()) / 1000) + ' s.');
    const u = (await UM.raw.all('users')).find(x => x.email === ident);
    let ok = false;
    if (u && u.active !== false && !u.archived) ok = (await hashPw(pw || '', u.salt, u.iter)) === u.passwordHash;
    if (!ok) {
      const n = li.n + 1; setLock(ident, { n: n >= 5 ? 0 : n, until: n >= 5 ? Date.now() + 60000 : 0 });
      throw new Error(n >= 5 ? 'Trop de tentatives. Compte bloqué 1 minute.' : 'Identifiant ou mot de passe incorrect.');
    }
    setLock(ident, null);
    let orgId = u.orgId;
    if (u.role === 'super_admin') { const orgs = (await UM.raw.all('orgs')).filter(o => !o.archived); orgId = orgs.length ? orgs[0].id : null; }
    UM.session = { user: u, orgId, perm: null };
    await UM.loadPerms();
    sessionStorage.setItem('um_sess', JSON.stringify({ userId: u.id, orgId }));
    await UM.audit('connexion', 'users', u.id, null);
    return u;
  };
  UM.restoreSession = async () => {
    try {
      const s = JSON.parse(sessionStorage.getItem('um_sess') || 'null'); if (!s) return false;
      const u = await UM.raw.get('users', s.userId); if (!u || u.active === false || u.archived) return false;
      UM.session = { user: u, orgId: u.role === 'super_admin' ? s.orgId : u.orgId, perm: null };
      await UM.loadPerms(); return true;
    } catch (e) { return false; }
  };
  UM.logout = async () => { if (UM.user()) await UM.audit('déconnexion', 'users', UM.user().id, null); UM.session = null; sessionStorage.removeItem('um_sess'); };
  UM.switchOrg = async id => {
    if (!UM.isSuper()) throw new Error('Réservé au super administrateur');
    UM.session.orgId = id; sessionStorage.setItem('um_sess', JSON.stringify({ userId: UM.user().id, orgId: id })); await UM.loadPerms();
  };
  UM.createUser = async d => {
    if (!UM.can('m2', 2)) throw new Error("Accès refusé : droit d'écriture requis");
    const email = String(d.email || '').trim().toLowerCase();
    if (!d.name || !email) throw new Error('Nom et identifiant obligatoires');
    if ((await UM.raw.all('users')).some(u => u.email === email)) throw new Error('Cet identifiant existe déjà.');
    if (d.role === 'super_admin' && !UM.isSuper()) throw new Error('Seul le super administrateur peut créer un super administrateur');
    const orgId = d.role === 'super_admin' ? null : (UM.isSuper() ? d.orgId : UM.orgId());
    if (d.role !== 'super_admin' && !orgId) throw new Error('Choisissez une organisation');
    return UM.save('users', Object.assign({ name: d.name.trim(), email, role: d.role, orgId, active: true, mustChange: true }, await pwFields(d.password)));
  };
  UM.resetPassword = async (userId, pw) => {
    if (!UM.can('m2', 2)) throw new Error("Accès refusé");
    const t = await UM.raw.get('users', userId);
    if (!t) throw new Error('Utilisateur introuvable');
    if (t.role === 'super_admin' && !UM.isSuper()) throw new Error('Accès refusé');
    if (!UM.isSuper() && t.orgId !== UM.orgId()) throw new Error("Accès refusé : autre organisation");
    return UM.save('users', Object.assign({ id: userId, mustChange: true }, await pwFields(pw)), { action: 'réinitialisation du mot de passe' });
  };
  UM.changeOwnPassword = async (oldPw, newPw) => {
    const u = await UM.raw.get('users', UM.user().id);
    if ((await hashPw(oldPw || '', u.salt, u.iter)) !== u.passwordHash) throw new Error('Mot de passe actuel incorrect.');
    const r = await UM.save('users', Object.assign({ id: u.id, mustChange: false }, await pwFields(newPw)), { action: 'changement de mot de passe', system: true });
    UM.session.user = r; return r;
  };
  UM.setUserActive = async (id, active) => {
    if (!UM.can('m2', 2)) throw new Error('Accès refusé');
    const t = await UM.raw.get('users', id);
    if (!t) throw new Error('Utilisateur introuvable');
    if (id === UM.user().id) throw new Error('Vous ne pouvez pas désactiver votre propre compte.');
    if (t.role === 'super_admin') {
      if (!UM.isSuper()) throw new Error('Accès refusé');
      const others = (await UM.raw.all('users')).filter(u => u.role === 'super_admin' && u.active !== false && u.id !== id);
      if (!active && !others.length) throw new Error('Il doit rester au moins un super administrateur actif.');
    }
    return UM.save('users', { id, active }, { action: active ? 'activation' : 'désactivation' });
  };

  // ---------- organisations et configuration par défaut ----------
  UM.seedOrgConfig = async orgId => {
    const t = UM.now(), by = UM.user() ? UM.user().id : null;
    const mk = o => Object.assign({ id: UM.uid(), orgId, createdAt: t, updatedAt: t, createdBy: by }, o);
    await UM.raw.putMany('sectors', UM.SECTORS.map((n, i) => mk({ name: n, order: i, builtin: true })));
    const refs = []; Object.keys(UM.REF_DEFAULTS).forEach(k => UM.REF_DEFAULTS[k].forEach((l, i) => refs.push(mk({ kind: k, label: l, order: i }))));
    await UM.raw.putMany('refs', refs);
    await UM.raw.putMany('modules', UM.MODULES.map(m => Object.assign(mk({ key: m[0], enabled: true }), { id: orgId + ':' + m[0] })));
  };
  UM.createOrg = async d => {
    if (!UM.isSuper()) throw new Error('Seul le super administrateur peut créer une organisation');
    if (!d.name || !d.name.trim()) throw new Error("Le nom officiel est obligatoire");
    const code = await UM.nextCode('ORG');
    const org = await UM.save('orgs', Object.assign({}, d, { name: d.name.trim(), code }));
    await UM.seedOrgConfig(org.id);
    await UM.audit('configuration par défaut', 'orgs', org.id, { secteurs: UM.SECTORS.length, modules: UM.MODULES.length }, org.id);
    return org;
  };
  UM.createDemoOrg = async () => {
    if (!UM.isSuper()) throw new Error('Réservé au super administrateur');
    await UM.snapshot('Avant création de l\'organisation de démonstration');
    const org = await UM.createOrg({ name: 'DÉMO – Organisation fictive (EXEMPLE – NE PAS UTILISER COMME RÉSULTAT RÉEL)', acronym: 'DEMO', country: 'Pays fictif', demo: true });
    const sectors = await UM.raw.all('sectors');
    const t = UM.now(), arr = [];
    Object.keys(UM.DEMO_FIELDS).forEach(sn => {
      const sec = sectors.find(s => s.orgId === org.id && s.name === sn); if (!sec) return;
      UM.DEMO_FIELDS[sn].forEach((f, i) => arr.push({ id: UM.uid(), orgId: org.id, entity: 'projet', sectorIds: [sec.id], label: f[0], key: UM.slug(f[0]), type: f[1], options: f[2] || [], required: false, order: i, createdAt: t, updatedAt: t }));
    });
    await UM.raw.putMany('fields', arr);
    await UM.audit('données de démonstration', 'orgs', org.id, { champs: arr.length }, org.id);
    return org;
  };

  // ---------- sauvegardes ----------
  const DATA_STORES = ['orgs', 'users', 'sectors', 'refs', 'fields', 'modules', 'perms', 'audit', 'meta'];
  async function collect(scope) {
    const stores = {};
    for (const s of DATA_STORES) {
      let arr = await UM.raw.all(s);
      if (scope !== 'all') {
        if (s === 'orgs') arr = arr.filter(x => x.id === scope);
        else if (s === 'meta') arr = [];
        else arr = arr.filter(x => x.orgId === scope);
      }
      stores[s] = arr;
    }
    return stores;
  }
  UM.snapshot = async reason => {
    const stores = await collect('all');
    const payload = JSON.stringify(stores);
    const rec = { id: UM.uid(), createdAt: UM.now(), reason: reason || 'Point de restauration manuel', by: UM.user() ? UM.user().name : '(système)', size: payload.length, payload };
    await UM.raw.put('snapshots', rec);
    await UM.audit('point de restauration', 'snapshots', rec.id, { motif: rec.reason }, null);
    return rec;
  };
  UM.exportData = async ({ scope, passphrase }) => {
    if (!UM.isAdmin()) throw new Error('Réservé aux administrateurs');
    scope = scope || UM.orgId();
    if (scope === 'all' && !UM.isSuper()) throw new Error('Seul le super administrateur peut exporter toutes les organisations');
    if (scope !== 'all' && !UM.isSuper() && scope !== UM.orgId()) throw new Error('Accès refusé');
    const stores = await collect(scope);
    const payload = JSON.stringify({ stores });
    const env = { app: 'U-MEAL PRO', format: 1, appVersion: UM.version, createdAt: UM.now(), scope, counts: {}, checksum: await sha256hex(payload) };
    Object.keys(stores).forEach(k => env.counts[k] = stores[k].length);
    if (passphrase) {
      const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
      const key = await deriveKey(passphrase, salt);
      const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(payload));
      Object.assign(env, { encrypted: true, salt: b64e(salt), iv: b64e(iv), data: b64e(ct) });
    } else { env.encrypted = false; env.payload = payload; }
    await UM.raw.put('meta', { id: 'lastBackup', at: UM.now(), scope });
    await UM.audit('export de sauvegarde', 'backup', null, { portée: scope === 'all' ? 'toutes les organisations' : 'organisation', chiffrée: !!passphrase });
    return JSON.stringify(env);
  };
  async function deriveKey(pass, salt) {
    const km = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 200000 }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  UM.inspectBackup = async (text, passphrase) => {
    let env; try { env = JSON.parse(text); } catch (e) { throw new Error("Fichier illisible : ce n'est pas une sauvegarde U-MEAL PRO."); }
    if (!env || env.app !== 'U-MEAL PRO' || env.format !== 1) throw new Error("Fichier non reconnu : ce n'est pas une sauvegarde U-MEAL PRO (format 1).");
    let payload;
    if (env.encrypted) {
      if (!passphrase) throw new Error('Cette sauvegarde est chiffrée : saisissez la phrase secrète.');
      try { payload = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(env.iv) }, await deriveKey(passphrase, b64d(env.salt)), b64d(env.data))); }
      catch (e) { throw new Error('Phrase secrète incorrecte ou fichier altéré.'); }
    } else payload = env.payload;
    if ((await sha256hex(payload)) !== env.checksum) throw new Error('Sauvegarde corrompue : la somme de contrôle ne correspond pas. Rien n\'a été importé.');
    const stores = JSON.parse(payload).stores;
    for (const k of Object.keys(stores)) if (!DATA_STORES.includes(k)) throw new Error('Sauvegarde invalide : tiroir inconnu « ' + k + ' ».');
    const u = UM.user();
    if (!UM.isSuper()) {
      if (env.scope !== UM.orgId()) throw new Error("Cette sauvegarde ne correspond pas à votre organisation.");
      for (const k of Object.keys(stores)) for (const r of stores[k]) {
        if (k === 'orgs' ? r.id !== u.orgId : (k !== 'meta' && r.orgId !== u.orgId)) throw new Error('Sauvegarde refusée : elle contient des données d\'une autre organisation.');
        if (k === 'users' && r.role === 'super_admin') throw new Error('Sauvegarde refusée : elle contient un super administrateur.');
      }
    }
    const counts = {}; Object.keys(stores).forEach(k => counts[k] = stores[k].length);
    return { env, stores, counts };
  };
  UM.applyBackup = async (parsed, mode, extra) => {
    if (!UM.isAdmin()) throw new Error('Réservé aux administrateurs');
    const { env, stores } = parsed; const rep = { added: 0, updated: 0, conflicts: [], kept: 0, relogin: false };
    if (mode === 'replace') {
      if (!UM.isSuper()) throw new Error('La restauration complète est réservée au super administrateur.');
      if (env.scope !== 'all') throw new Error('La restauration complète exige une sauvegarde de toutes les organisations. Utilisez « Fusionner » pour une sauvegarde d\'organisation.');
      if (!extra || extra.confirm !== 'RESTAURER') throw new Error('Confirmation manquante : tapez RESTAURER.');
      await UM.snapshot('Avant restauration complète');
      for (const s of DATA_STORES) { await UM.raw.clear(s); if (stores[s] && stores[s].length) await UM.raw.putMany(s, stores[s]); rep.added += (stores[s] || []).length; }
      await UM.audit('restauration complète', 'backup', null, { sauvegarde: env.createdAt }, null);
      if (!(await UM.raw.get('users', UM.user().id))) rep.relogin = true; else { UM.session.user = await UM.raw.get('users', UM.user().id); await UM.loadPerms(); }
      return rep;
    }
    for (const s of DATA_STORES) {
      if (s === 'meta') continue;
      const incoming = stores[s] || []; const toPut = [];
      for (const r of incoming) {
        const local = await UM.raw.get(s, r.id);
        if (!local) { toPut.push(r); rep.added++; }
        else if ((r.updatedAt || r.at || '') > (local.updatedAt || local.at || '')) { toPut.push(r); rep.updated++; }
        else if (JSON.stringify(r) !== JSON.stringify(local)) { rep.conflicts.push({ store: s, id: r.id, label: local.name || local.label || local.key || r.id }); }
        else rep.kept++;
      }
      if (toPut.length) await UM.raw.putMany(s, toPut);
    }
    await UM.audit('import fusionné', 'backup', null, { ajoutés: rep.added, misÀJour: rep.updated, conflits: rep.conflicts.length }, UM.orgId());
    return rep;
  };
  UM.restoreSnapshot = async id => {
    if (!UM.isSuper()) throw new Error('Réservé au super administrateur');
    const sn = await UM.raw.get('snapshots', id); if (!sn) throw new Error('Point introuvable');
    const stores = JSON.parse(sn.payload);
    return UM.applyBackup({ env: { scope: 'all', createdAt: sn.createdAt }, stores }, 'replace', { confirm: 'RESTAURER' });
  };
  UM.deleteSnapshot = async id => {
    if (!UM.isSuper()) throw new Error('Réservé au super administrateur');
    await UM.raw.del('snapshots', id); await UM.audit('suppression d\'un point de restauration', 'snapshots', id, null, null);
  };
})();
