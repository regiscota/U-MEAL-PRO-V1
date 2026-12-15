/* =====================================================
   U-MEAL PRO
   MOTEUR D'INTERFACE UTILISATEUR
   Version 2.0
   ===================================================== */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    throw new Error('Le moteur central core.js doit être chargé avant ui.js.');
  }

  /* =========================================
     CREATION DES ELEMENTS HTML
     ========================================= */

  UM.h = function (tag, attributes, ...children) {
    const element = document.createElement(tag);

    if (attributes) {
      Object.entries(attributes).forEach(([key, value]) => {
        if (value === null || value === undefined) return;

        if (key.startsWith('on') && typeof value === 'function') {
          element.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (key === 'className') {
          element.className = value;
        } else if (key === 'dataset') {
          Object.assign(element.dataset, value);
        } else if (key === 'style' && typeof value === 'object') {
          Object.assign(element.style, value);
        } else if (key in element && key !== 'list') {
          try {
            element[key] = value;
          } catch {
            element.setAttribute(key, value);
          }
        } else {
          element.setAttribute(key, value);
        }
      });
    }

    function append(child) {
      if (child === null || child === undefined || child === false) {
        return;
      }

      if (Array.isArray(child)) {
        child.forEach(append);
        return;
      }

      if (child instanceof Node) {
        element.appendChild(child);
        return;
      }

      element.appendChild(document.createTextNode(String(child)));
    }

    children.forEach(append);

    return element;
  };

  /* =========================================
     RACCOURCIS
     ========================================= */

  window.h = UM.h;

  window.btn = function (label, action, className = '') {
    return UM.h('button', {
      type: 'button',
      className: ('btn ' + className).trim(),
      onclick: action
    }, label);
  };

  /* =========================================
     GESTION DES ERREURS
     ========================================= */

  window.run = function (callback) {
    return async function (event) {
      try {
        if (event) event.preventDefault();
        await callback(event);
      } catch (error) {
        console.error('U-MEAL PRO :', error);
        UM.toast(error.message || 'Une erreur est survenue.', 'error');
      }
    };
  };

  /* =========================================
     NOTIFICATIONS
     ========================================= */

  UM.toast = function (message, type = 'success') {
    let container = document.getElementById('umeal-toast-container');

    if (!container) {
      container = UM.h('div', {
        id: 'umeal-toast-container'
      });

      document.body.appendChild(container);
    }

    const toast = UM.h('div', {
      className: 'toast ' + type,
      role: 'status'
    }, message);

    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 4000);
  };

  /* =========================================
     FENETRE MODALE
     ========================================= */

  UM.modal = function (title, content, options = {}) {
    const backdrop = UM.h('div', {
      className: 'modal-backdrop'
    });

    const box = UM.h('div', {
      className: 'modal',
      role: 'dialog',
      'aria-modal': 'true'
    });

    const header = UM.h('div', {
      className: 'modal-header'
    },
      UM.h('h3', null, title),
      UM.h('button', {
        type: 'button',
        className: 'btn secondary',
        onclick: close
      }, 'Fermer')
    );

    const body = UM.h('div', {
      className: 'modal-body'
    }, content);

    box.append(header, body);
    backdrop.appendChild(box);
    document.body.appendChild(backdrop);

    function close() {
      backdrop.remove();
      if (typeof options.onClose === 'function') {
        options.onClose();
      }
    }

    backdrop.addEventListener('click', event => {
      if (event.target === backdrop) close();
    });

    return {
      element: backdrop,
      close,
      body
    };
  };

  /* =========================================
     CONFIRMATION
     ========================================= */

  UM.confirm = function (message) {
    return new Promise(resolve => {
      const content = UM.h('div', null,
        UM.h('p', null, message),
        UM.h('div', { className: 'bar' },
          window.btn('Annuler', () => {
            modal.close();
            resolve(false);
          }, 'secondary'),
          window.btn('Confirmer', () => {
            modal.close();
            resolve(true);
          }, 'primary')
        )
      );

      const modal = UM.modal('Confirmation', content);
    });
  };

  /* =========================================
     CONSTRUCTION DES FORMULAIRES
     ========================================= */

  UM.buildForm = function (fields = [], values = {}) {
    const form = UM.h('form', {
      className: 'umeal-form'
    });

    fields.forEach(field => {
      const wrapper = UM.h('div', {
        className: 'form-field'
      });

      const label = UM.h('label', null, field.label || field.name);

      if (field.required) {
        label.appendChild(UM.h('span', {
          className: 'required'
        }, ' *'));
      }

      wrapper.appendChild(label);

      const value = field.value !== undefined
        ? field.value
        : values[field.name] ?? '';

      let input;

      if (field.type === 'textarea') {
        input = UM.h('textarea', {
          name: field.name,
          required: !!field.required,
          placeholder: field.placeholder || ''
        }, value);

      } else if (field.type === 'select' || field.type === 'multiselect') {
        input = UM.h('select', {
          name: field.name,
          required: !!field.required,
          multiple: field.type === 'multiselect'
        });

        if (field.type !== 'multiselect') {
          input.appendChild(UM.h('option', {
            value: ''
          }, '-- Sélectionner --'));
        }

        (field.options || []).forEach(option => {
          const optionValue = typeof option === 'object'
            ? option.value
            : option;

          const optionLabel = typeof option === 'object'
            ? option.label
            : option;

          input.appendChild(UM.h('option', {
            value: optionValue,
            selected: Array.isArray(value)
              ? value.includes(optionValue)
              : value === optionValue
          }, optionLabel));
        });

      } else {
        input = UM.h('input', {
          type: field.type || 'text',
          name: field.name,
          value: field.type === 'file' ? '' : value,
          required: !!field.required,
          placeholder: field.placeholder || '',
          accept: field.accept || '',
          min: field.min,
          max: field.max
        });
      }

      wrapper.appendChild(input);
      form.appendChild(wrapper);
    });

    return form;
  };

  /* =========================================
     FENETRE DE FORMULAIRE
     ========================================= */

  UM.formModal = function (title, fields, callback, initialValues = {}) {
    const form = UM.buildForm(fields, initialValues);

    const submit = window.btn('Enregistrer', null, 'primary');

    const cancel = window.btn('Annuler', () => {
      modal.close();
    }, 'secondary');

    const actions = UM.h('div', {
      className: 'bar'
    }, cancel, submit);

    form.appendChild(actions);

    const modal = UM.modal(title, form);

    submit.addEventListener('click', async () => {
      if (!form.reportValidity()) return;

      const data = {};

      fields.forEach(field => {
        const input = form.elements.namedItem(field.name);

        if (!input) return;

        if (input.type === 'file') {
          data[field.name] = input.files[0] || null;
        } else if (input.multiple) {
          data[field.name] = Array.from(input.selectedOptions)
            .map(option => option.value);
        } else if (input.type === 'number') {
          data[field.name] = input.value === ''
            ? ''
            : Number(input.value);
        } else {
          data[field.name] = input.value;
        }
      });

      try {
        submit.disabled = true;
        await callback(data);
        modal.close();
      } catch (error) {
        UM.toast(error.message || 'Enregistrement impossible.', 'error');
      } finally {
        submit.disabled = false;
      }
    });

    return modal;
  };

  /* =========================================
     TABLEAUX DE DONNEES
     ========================================= */

  UM.table = function (columns = [], rows = [], options = {}) {
    const wrapper = UM.h('div', {
      className: 'table-container'
    });

    let displayedRows = rows.slice();

    const search = options.search
      ? UM.h('input', {
          type: 'search',
          placeholder: 'Rechercher...',
          oninput: event => {
            const query = event.target.value.toLowerCase();

            displayedRows = rows.filter(row =>
              columns.some(column => {
                const value = column.render
                  ? column.render(row)
                  : row[column.key];

                return String(value ?? '')
                  .toLowerCase()
                  .includes(query);
              })
            );

            renderTable();
          }
        })
      : null;

    const table = UM.h('table');
    const head = UM.h('thead');
    const body = UM.h('tbody');

    function renderTable() {
      body.replaceChildren();

      displayedRows.forEach(row => {
        const tr = UM.h('tr');

        columns.forEach(column => {
          const value = column.render
            ? column.render(row)
            : row[column.key];

          tr.appendChild(UM.h('td', null, value));
        });

        body.appendChild(tr);
      });

      if (!displayedRows.length) {
        body.appendChild(
          UM.h('tr', null,
            UM.h('td', {
              colSpan: columns.length
            }, 'Aucune donnée disponible.')
          )
        );
      }
    }

    columns.forEach(column => {
      head.appendChild(
        UM.h('th', null, column.label || '')
      );
    });

    table.append(head, body);

    wrapper.append(
      ...(search ? [search] : []),
      table
    );

    renderTable();

    return wrapper;
  };

  /* =========================================
     BADGES
     ========================================= */

  UM.badge = function (label, type = '') {
    return UM.h('span', {
      className: ('badge ' + type).trim()
    }, label);
  };

  /* =========================================
     LECTURE DES FICHIERS
     ========================================= */

  UM.readFileDataURL = function (file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);

      reader.readAsDataURL(file);
    });
  };

  console.log('U-MEAL PRO : interface chargée.');

})();
