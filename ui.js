/* U-MEAL PRO – aides d'interface (aucune donnée n'est insérée via innerHTML : protection contre l'injection) */
(function () {
  'use strict';
  const UM = window.UM = window.UM || {};
  const h = UM.h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    let val;
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value') val = v;
      else if (['checked', 'selected', 'disabled', 'required', 'multiple', 'readonly'].includes(k)) e[k] = !!v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat(Infinity).forEach(c => { if (c == null || c === false) return; e.append(c.nodeType ? c : document.createTextNode(String(c))); });
    if (val !== undefined) e.value = val;
    return e;
  };
  UM.fmtDate = s => { if (!s) return ''; const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }); };

  UM.toast = (msg, kind) => {
    let box = document.getElementById('toasts');
    if (!box) { box = h('div', { id: 'toasts', 'aria-live': 'polite' }); document.body.append(box); }
    const t = h('div', { class: 'toast ' + (kind || 'ok') }, msg); box.append(t);
    setTimeout(() => t.remove(), kind === 'err' ? 7000 : 3500);
  };
  UM.fail = e => { console.error(e); UM.toast((e && e.message) || String(e), 'err'); };

  UM.modal = (title, body, buttons) => {
    const ov = h('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true' });
    const close = () => ov.remove();
    const box = h('div', { class: 'modal' }, h('h3', null, title), h('div', { class: 'mbody' }, body),
      h('div', { class: 'mfoot' }, (buttons || [{ label: 'Fermer' }]).map(b => h('button', { class: 'btn ' + (b.cls || ''), type: 'button',
        onclick: async ev => { if (b.onclick) { try { const r = await b.onclick(ev, close); if (r === false) return; } catch (e) { UM.fail(e); return; } } close(); } }, b.label))));
    ov.append(box); document.body.append(ov);
    const first = box.querySelector('input,select,textarea,button'); if (first) first.focus();
    return { close, box };
  };
  UM.confirm = (msg, okLabel) => new Promise(res => {
    UM.modal('Confirmation', h('p', null, msg), [{ label: 'Annuler', onclick: () => res(false) }, { label: okLabel || 'Confirmer', cls: 'primary', onclick: () => res(true) }]);
  });

  // fabrique de formulaires : fields = [{name,label,type,options:[[v,l]],required,value,help,placeholder}]
  UM.buildForm = (fields) => {
    const inputs = {};
    const form = h('div', { class: 'form' });
    fields.forEach(f => {
      let inp;
      const t = f.type || 'text';
      if (t === 'textarea') inp = h('textarea', { rows: 3, value: f.value || '', placeholder: f.placeholder });
      else if (t === 'select') inp = h('select', { value: f.value == null ? '' : f.value }, f.allowEmpty ? h('option', { value: '' }, '—') : null, (f.options || []).map(o => h('option', { value: o[0] }, o[1])));
      else if (t === 'checkbox') inp = h('input', { type: 'checkbox', checked: !!f.value });
      else if (t === 'multi') {
        const sel = new Set(f.value || []);
        inp = h('div', { class: 'multi' }, (f.options || []).map(o => h('label', { class: 'chk' }, h('input', { type: 'checkbox', value: o[0], checked: sel.has(o[0]) }), ' ' + o[1])));
      } else if (t === 'file') inp = h('input', { type: 'file', accept: f.accept });
      else inp = h('input', { type: t, value: f.value == null ? '' : f.value, placeholder: f.placeholder, autocomplete: t === 'password' ? 'new-password' : 'off' });
      if (f.disabled) inp.disabled = true;
      inputs[f.name] = { el: inp, f };
      form.append(h('div', { class: 'row' }, h('label', null, f.label + (f.required ? ' *' : '')), inp, f.help ? h('small', null, f.help) : null));
    });
    const get = () => {
      const v = {};
      for (const [n, { el, f }] of Object.entries(inputs)) {
        const t = f.type || 'text';
        if (t === 'checkbox') v[n] = el.checked;
        else if (t === 'multi') v[n] = Array.from(el.querySelectorAll('input:checked')).map(i => i.value);
        else if (t === 'file') v[n] = el.files && el.files[0];
        else if (t === 'number') v[n] = el.value === '' ? null : Number(el.value);
        else v[n] = (typeof el.value === 'string' ? el.value.trim() : el.value);
      }
      return v;
    };
    const validate = () => {
      const v = get();
      for (const f of fields) {
        if (f.required && (v[f.name] == null || v[f.name] === '' || (Array.isArray(v[f.name]) && !v[f.name].length))) return 'Champ obligatoire : ' + f.label;
      }
      return null;
    };
    return { form, get, validate };
  };
  UM.formModal = (title, fields, onSubmit, okLabel) => {
    const fb = UM.buildForm(fields);
    return UM.modal(title, fb.form, [{ label: 'Annuler' }, { label: okLabel || 'Enregistrer', cls: 'primary', onclick: async (ev, close) => {
      const err = fb.validate(); if (err) { UM.toast(err, 'err'); return false; }
      await onSubmit(fb.get()); } }]);
  };

  UM.table = (cols, rows, opts) => {
    opts = opts || {};
    const wrap = h('div', { class: 'tablewrap' });
    const filter = opts.search ? h('input', { type: 'search', class: 'search', placeholder: 'Rechercher…', 'aria-label': 'Rechercher' }) : null;
    const tbl = h('table');
    const draw = () => {
      const q = filter ? filter.value.toLowerCase() : '';
      const shown = rows.filter(r => !q || cols.some(c => String(c.text ? c.text(r) : (r[c.key] == null ? '' : r[c.key])).toLowerCase().includes(q)));
      tbl.replaceChildren(h('thead', null, h('tr', null, cols.map(c => h('th', null, c.label)))),
        h('tbody', null, shown.length ? shown.map(r => h('tr', { class: r.archived ? 'archived' : '' }, cols.map(c => h('td', { 'data-label': c.label }, c.render ? c.render(r) : (c.text ? c.text(r) : (r[c.key] == null ? '' : r[c.key])))))) :
          h('tr', null, h('td', { colspan: cols.length, class: 'empty' }, opts.empty || 'Aucun élément'))));
    };
    if (filter) { filter.addEventListener('input', draw); wrap.append(filter); }
    draw(); wrap.append(tbl); return wrap;
  };
  UM.badge = (txt, cls) => h('span', { class: 'badge ' + (cls || '') }, txt);
  UM.downloadText = (name, text, mime) => {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: mime || 'application/json' })), download: name });
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  UM.readFileText = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsText(f); });
  UM.readFileDataURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
})();
