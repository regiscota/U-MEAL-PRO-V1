/* U-MEAL PRO – démarrage, connexion, navigation */
(function () {
  'use strict';
  const UM = window.UM, h = UM.h;
  const root = () => document.getElementById('app');
  const ORDER = ['accueil', 'organisations', 'utilisateurs', 'droits', 'secteurs', 'referentiels', 'champs', 'modules', 'sauvegardes', 'journal', 'aide'];
  let idle = null;

  function authView(setup) {
    const name = h('input', { id: 'f-name', autocomplete: 'off' }), email = h('input', { id: 'f-id', autocomplete: 'username' }), pw = h('input', { id: 'f-pw', type: 'password', autocomplete: setup ? 'new-password' : 'current-password' });
    const pw2 = h('input', { id: 'f-pw2', type: 'password', autocomplete: 'new-password' });
    const err = h('div', { class: 'err', id: 'f-err', role: 'alert' });
    const submit = async () => {
      err.textContent = '';
      try {
        if (setup) { if (pw.value !== pw2.value) throw new Error('Les deux mots de passe sont différents.'); await UM.setup({ name: name.value, email: email.value, password: pw.value }); }
        else await UM.login(email.value, pw.value);
        start();
      } catch (e) { err.textContent = e.message; }
    };
    const card = h('div', { class: 'auth' }, h('div', { class: 'brand' }, h('img', { src: 'icons/icon-192.png', alt: '', width: 56, height: 56 }), h('h1', null, 'U-MEAL PRO'), h('p', null, 'Universal MEAL & Project Manager')),
      setup ? h('p', { class: 'hint' }, "Première utilisation : créez le compte du super administrateur. Il pourra créer les organisations et les autres comptes.") : null,
      setup ? h('div', { class: 'row' }, h('label', { for: 'f-name' }, 'Nom complet'), name) : null,
      h('div', { class: 'row' }, h('label', { for: 'f-id' }, 'Identifiant'), email),
      h('div', { class: 'row' }, h('label', { for: 'f-pw' }, 'Mot de passe'), pw),
      setup ? h('div', { class: 'row' }, h('label', { for: 'f-pw2' }, 'Confirmer le mot de passe'), pw2, h('small', null, '8 caractères minimum, avec lettres et chiffres.')) : null,
      err, h('button', { class: 'btn primary', id: 'f-go', type: 'button', onclick: submit }, setup ? 'Créer le compte et entrer' : 'Se connecter'),
      h('p', { class: 'hint' }, 'Données enregistrées sur cet appareil uniquement.'));
    card.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    root().replaceChildren(card);
  }

  function mustChangeView() {
    const o = h('input', { id: 'c-old', type: 'password' }), n = h('input', { id: 'c-new', type: 'password' }), err = h('div', { class: 'err', role: 'alert' });
    root().replaceChildren(h('div', { class: 'auth' }, h('h2', null, 'Choisissez votre mot de passe'), h('p', { class: 'hint' }, 'Votre mot de passe est provisoire : définissez-en un nouveau.'),
      h('div', { class: 'row' }, h('label', null, 'Mot de passe actuel'), o), h('div', { class: 'row' }, h('label', null, 'Nouveau mot de passe'), n), err,
      h('button', { class: 'btn primary', type: 'button', id: 'c-go', onclick: async () => { try { await UM.changeOwnPassword(o.value, n.value); start(); } catch (e) { err.textContent = e.message; } } }, 'Enregistrer')));
  }

  function resetIdle() { clearTimeout(idle); if (!UM.user()) return; idle = setTimeout(async () => { await UM.logout(); UM.toast('Session fermée après 30 minutes d\'inactivité', 'err'); start(); }, 30 * 60 * 1000); }
  ['click', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, resetIdle, { passive: true }));

  function currentKey() { const k = (location.hash || '').replace('#/', ''); return UM.pages[k] && UM.pages[k].show() ? k : 'accueil'; }

  UM.route = async function (full) {
    if (!UM.user()) return;
    if (full || !document.getElementById('main')) await shell();
    const key = currentKey(); const page = UM.pages[key];
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.k === key));
    const main = document.getElementById('main'); main.replaceChildren();
    try { await page.render(main); } catch (e) { UM.fail(e); main.append(h('div', { class: 'card warn' }, 'Erreur : ' + e.message)); }
    main.focus(); window.scrollTo(0, 0);
  };

  async function shell() {
    const orgs = (await UM.raw.all('orgs')).filter(o => !o.archived);
    const org = orgs.find(o => o.id === UM.orgId());
    const orgSel = UM.isSuper() ? h('select', { id: 'org-switch', 'aria-label': 'Organisation active', onchange: async e => { await UM.switchOrg(e.target.value || null); UM.route(true); } },
      h('option', { value: '' }, '— aucune —'), orgs.map(o => h('option', { value: o.id, selected: o.id === UM.orgId() }, o.name.length > 40 ? o.name.slice(0, 40) + '…' : o.name))) : h('span', { class: 'orgname' }, org ? org.name : '');
    if (UM.isSuper() && UM.orgId()) orgSel.value = UM.orgId();
    const nav = h('nav', { id: 'nav', 'aria-label': 'Menu' }, ORDER.filter(k => UM.pages[k].show()).map(k => h('a', { href: '#/' + k, 'data-k': k, onclick: () => document.body.classList.remove('menu') }, UM.pages[k].title)));
    const net = h('span', { id: 'net', class: navigator.onLine ? 'on' : 'off' }, navigator.onLine ? 'en ligne' : 'hors connexion');
    const hdr = h('header', null, h('button', { class: 'burger', type: 'button', 'aria-label': 'Menu', onclick: () => document.body.classList.toggle('menu') }, '☰'), h('b', { class: 'logo' }, 'U-MEAL PRO'), orgSel, net,
      h('span', { class: 'who' }, UM.user().name + ' · ' + UM.roleLabel(UM.user().role)),
      h('button', { class: 'btn', id: 'logout', type: 'button', onclick: async () => { await UM.logout(); start(); } }, 'Déconnexion'));
    root().replaceChildren(hdr, h('div', { class: 'layout' }, nav, h('main', { id: 'main', tabindex: '-1' })));
  }
  window.addEventListener('online', () => { const n = document.getElementById('net'); if (n) { n.className = 'on'; n.textContent = 'en ligne'; } });
  window.addEventListener('offline', () => { const n = document.getElementById('net'); if (n) { n.className = 'off'; n.textContent = 'hors connexion'; } });
  window.addEventListener('hashchange', () => UM.route());

  async function start() {
    clearTimeout(idle);
    if (!UM.user()) { authView(await UM.needsSetup()); return; }
    if (UM.user().mustChange) { mustChangeView(); return; }
    resetIdle();
    await UM.route(true);
  }

  async function boot() {
    try {
      if (!window.crypto || !crypto.subtle) throw new Error("Ce navigateur ne permet pas le chiffrement (ouvrez l'application en HTTPS ou en local).");
      if (!window.indexedDB) throw new Error('Stockage local indisponible dans ce navigateur (mode privé ?).');
      await UM.open();
      await UM.restoreSession();
      await start();
    } catch (e) { root().replaceChildren(h('div', { class: 'auth' }, h('h2', null, 'Démarrage impossible'), h('p', { class: 'err' }, e.message))); }
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* hors connexion non disponible dans ce contexte */ });
  }
  document.addEventListener('DOMContentLoaded', boot);
})();
