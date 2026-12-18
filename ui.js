
/* =====================================================
   U-MEAL PRO
   MOTEUR D'INTERFACE UTILISATEUR
   Version 3.0
   FORMULAIRES + MODALES + TABLEAUX + NOTIFICATIONS
   ===================================================== */

(function () {
  'use strict';

  const UM = window.UM;

  if (!UM) {
    throw new Error(
      'Le moteur central core.js doit être chargé avant ui.js.'
    );
  }

  /* =====================================================
     1. CREATION DES ELEMENTS HTML
     ===================================================== */

  UM.h = function (tag, attributes, ...children) {
    const element = document.createElement(tag);

    if (attributes) {
      Object.entries(attributes).forEach(([key, value]) => {
        if (value === null || value === undefined) return;

        if (key.startsWith('on') && typeof value === 'function') {
          element.addEventListener(
            key.slice(2).toLowerCase(),
            value
          );

        } else if (key === 'className') {
          element.className = value;

        } else if (key === 'dataset') {
          Object.assign(element.dataset, value);

        } else if (key === 'style' && typeof value === 'object') {
          Object.assign(element.style, value);

        } else if (key === 'textContent') {
          element.textContent = value;

        } else if (key === 'htmlFor') {
          element.htmlFor = value;

        } else if (key in element && key !== 'list') {
          try {
            element[key] = value;
          } catch (error) {
            element.setAttribute(key, String(value));
          }

        } else {
          element.setAttribute(key, String(value));
        }
      });
    }

    function append(child) {
      if (
        child === null ||
        child === undefined ||
        child === false
      ) {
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

      element.appendChild(
        document.createTextNode(String(child))
      );
    }

    children.forEach(append);

    return element;
  };

  /* =====================================================
     2. RACCOURCIS GLOBAUX
     ===================================================== */

  window.h = UM.h;

  window.btn = function (label, action, className = '') {
    return UM.h('button', {
      type: 'button',
      className: ('btn ' + className).trim(),
      onclick: typeof action === 'function' ? action : null
    }, label);
  };

  /* =====================================================
     3. GESTION CENTRALISEE DES ERREURS
     ===================================================== */

  window.run = function (callback) {
    return async function (event) {
      try {
        if (event) {
          event.preventDefault();
        }

        if (typeof callback !== 'function') {
          throw new Error('Action non définie.');
        }

        return await callback(event);

      } catch (error) {
        console.error('U-MEAL PRO :', error);

        UM.toast(
          error.message || 'Une erreur est survenue.',
          'error'
        );

        return null;
      }
    };
  };

  /* =====================================================
     4. NOTIFICATIONS
     ===================================================== */

  UM.toast = function (message, type = 'success') {
    let container = document.getElementById(
      'umeal-toast-container'
    );

    if (!container) {
      container = UM.h('div', {
        id: 'umeal-toast-container',
        'aria-live': 'polite',
        'aria-atomic': 'true'
      });

      document.body.appendChild(container);
    }

    const allowedTypes = [
      'success',
      'error',
      'warning',
      'info'
    ];

    const safeType = allowedTypes.includes(type)
      ? type
      : 'info';

    const toast = UM.h('div', {
      className: 'toast ' + safeType,
      role: 'status'
    }, String(message || ''));

    container.appendChild(toast);

    const timeout = window.setTimeout(function () {
      toast.remove();
    }, 4000);

    toast.addEventListener('click', function () {
      window.clearTimeout(timeout);
      toast.remove();
    });

    return toast;
  };

  /* =====================================================
     5. FENETRE MODALE
     ===================================================== */

  UM.modal = function (title, content, options = {}) {
    const backdrop = UM.h('div', {
      className: 'modal-backdrop'
    });

    const box = UM.h('div', {
      className: 'modal',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': String(title || 'Fenêtre')
    });

    const closeButton = UM.h('button', {
      type: 'button',
      className: 'btn secondary',
      'aria-label': 'Fermer la fenêtre',
      onclick: close
    }, 'Fermer');

    const header = UM.h('div', {
      className: 'modal-header'
    },
      UM.h('h3', null, title),
      closeButton
    );

    const body = UM.h('div', {
      className: 'modal-body'
    }, content);

    box.append(header, body);
    backdrop.appendChild(box);
    document.body.appendChild(backdrop);

    let closed = false;
    const previousFocus = document.activeElement;

    function close() {
      if (closed) return;

      closed = true;
      backdrop.remove();

      document.removeEventListener(
        'keydown',
        handleKeydown
      );

      if (
        previousFocus &&
        typeof previousFocus.focus === 'function' &&
        document.contains(previousFocus)
      ) {
        previousFocus.focus();
      }

      if (typeof options.onClose === 'function') {
        options.onClose();
      }
    }

    function handleKeydown(event) {
      if (event.key === 'Escape') {
        if (options.closeOnEscape !== false) {
          close();
        }
      }

      if (event.key === 'Tab') {
        const focusable = box.querySelectorAll(
          'button:not([disabled]),' +
          'input:not([disabled]),' +
          'select:not([disabled]),' +
          'textarea:not([disabled]),' +
          'a[href]'
        );

        if (!focusable.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (
          event.shiftKey &&
          document.activeElement === first
        ) {
          event.preventDefault();
          last.focus();

        } else if (
          !event.shiftKey &&
          document.activeElement === last
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    backdrop.addEventListener('click', function (event) {
      if (
        event.target === backdrop &&
        options.closeOnBackdrop !== false
      ) {
        close();
      }
    });

    document.addEventListener(
      'keydown',
      handleKeydown
    );

    window.setTimeout(function () {
      closeButton.focus();
    }, 0);

    return {
      element: backdrop,
      box,
      body,
      close
    };
  };

  /* =====================================================
     6. BOITE DE CONFIRMATION
     ===================================================== */

  UM.confirm = function (message) {
    return new Promise(resolve => {
      let completed = false;

      const cancelButton = window.btn(
        'Annuler',
        finishCancel,
        'secondary'
      );

      const confirmButton = window.btn(
        'Confirmer',
        finishConfirm,
        'primary'
      );

      const content = UM.h('div', null,
        UM.h('p', null, message),
        UM.h('div', {
          className: 'bar'
        },
          cancelButton,
          confirmButton
        )
      );

      const modal = UM.modal(
        'Confirmation',
        content,
        {
          onClose: function () {
            if (!completed) {
              completed = true;
              resolve(false);
            }
          }
        }
      );

      function finishCancel() {
        if (completed) return;

        completed = true;
        modal.close();
        resolve(false);
      }

      function finishConfirm() {
        if (completed) return;

        completed = true;
        modal.close();
        resolve(true);
      }
    });
  };

  /* =====================================================
     7. CONSTRUCTION DES FORMULAIRES
     ===================================================== */

  UM.buildForm = function (fields = [], values = {}) {
    const form = UM.h('form', {
      className: 'umeal-form',
      autocomplete: 'off',
      novalidate: false
    });

    fields.forEach(function (field, index) {
      if (!field || !field.name) {
        throw new Error(
          'Chaque champ doit posséder un nom valide.'
        );
      }

      const wrapper = UM.h('div', {
        className: 'form-field'
      });

      const inputId = field.id ||
        'umeal-field-' + field.name + '-' + index;

      const label = UM.h('label', {
        htmlFor: inputId
      }, field.label || field.name);

      if (field.required) {
        label.appendChild(
          UM.h('span', {
            className: 'required',
            'aria-hidden': 'true'
          }, ' *')
        );
      }

      wrapper.appendChild(label);

      const value = field.value !== undefined
        ? field.value
        : (
            values[field.name] !== undefined
              ? values[field.name]
              : ''
          );

      const commonAttributes = {
        id: inputId,
        name: field.name,
        required: !!field.required,
        disabled: !!field.disabled,
        placeholder: field.placeholder || ''
      };

      if (field.type === 'textarea') {
        const attributes = Object.assign(
          {},
          commonAttributes,
          {
            rows: field.rows || 4,
            maxLength: field.maxLength
          }
        );

        const input = UM.h(
          'textarea',
          attributes,
          value
        );

        wrapper.appendChild(input);

      } else if (
        field.type === 'select' ||
        field.type === 'multiselect'
      ) {
        const multiple = field.type === 'multiselect';

        const input = UM.h('select', Object.assign(
          {},
          commonAttributes,
          {
            multiple: multiple
          }
        ));

        if (!multiple) {
          input.appendChild(
            UM.h('option', {
              value: '',
              disabled: !!field.required,
              selected: value === ''
            }, '-- Sélectionner --')
          );
        }

        const selectedValues = Array.isArray(value)
          ? value.map(String)
          : [String(value)];

        (field.options || []).forEach(function (option) {
          const optionValue =
            typeof option === 'object'
              ? option.value
              : option;

          const optionLabel =
            typeof option === 'object'
              ? option.label
              : option;

          input.appendChild(
            UM.h('option', {
              value: optionValue,
              selected: selectedValues.includes(
                String(optionValue)
              )
            }, optionLabel)
          );
        });

        wrapper.appendChild(input);

      } else if (field.type === 'checkbox') {
        const input = UM.h('input', {
          id: inputId,
          name: field.name,
          type: 'checkbox',
          checked: value === true || value === 'true',
          required: !!field.required,
          disabled: !!field.disabled
        });

        wrapper.appendChild(input);

      } else if (field.type === 'radio') {
        const radioGroup = UM.h('div', {
          className: 'radio-group'
        });

        (field.options || []).forEach(function (option, optionIndex) {
          const optionValue =
            typeof option === 'object'
              ? option.value
              : option;

          const optionLabel =
            typeof option === 'object'
              ? option.label
              : option;

          const radioId = inputId + '-' + optionIndex;

          const radio = UM.h('input', {
            type: 'radio',
            id: radioId,
            name: field.name,
            value: optionValue,
            checked: String(value) === String(optionValue),
            required: !!field.required,
            disabled: !!field.disabled
          });

          radioGroup.appendChild(
            UM.h('div', {
              className: 'radio-option'
            },
              radio,
              UM.h('label', {
                htmlFor: radioId
              }, optionLabel)
            )
          );
        });

        wrapper.appendChild(radioGroup);

      } else {
        const inputType = field.type || 'text';

        const attributes = Object.assign(
          {},
          commonAttributes,
          {
            type: inputType,
            value: inputType === 'file' ? '' : value,
            accept: field.accept || '',
            min: field.min,
            max: field.max,
            step: field.step,
            minLength: field.minLength,
            maxLength: field.maxLength,
            multiple: !!field.multiple,
            autocomplete: field.autocomplete
          }
        );

        const input = UM.h('input', attributes);

        wrapper.appendChild(input);
      }

      if (field.help) {
        wrapper.appendChild(
          UM.h('small', {
            className: 'form-help'
          }, field.help)
        );
      }

      form.appendChild(wrapper);
    });

    return form;
  };

  /* =====================================================
     8. EXTRACTION DES DONNEES DU FORMULAIRE
     ===================================================== */

  UM.getFormData = function (form, fields = []) {
    const data = {};

    fields.forEach(function (field) {
      if (!field || !field.name) return;

      const elements = form.elements.namedItem(field.name);

      if (!elements) return;

      if (
        elements instanceof RadioNodeList ||
        (
          typeof RadioNodeList !== 'undefined' &&
          elements instanceof RadioNodeList
        )
      ) {
        const checked = Array.from(elements).find(
          element => element.checked
        );

        data[field.name] = checked
          ? checked.value
          : '';

        return;
      }

      const input = elements;

      if (input.type === 'file') {
        data[field.name] = input.multiple
          ? Array.from(input.files || [])
          : (input.files[0] || null);

      } else if (input.type === 'checkbox') {
        data[field.name] = input.checked;

      } else if (input.multiple) {
        data[field.name] = Array.from(
          input.selectedOptions
        ).map(option => option.value);

      } else if (input.type === 'number') {
        data[field.name] = input.value === ''
          ? ''
          : Number(input.value);

      } else if (input.type === 'date' ||
                 input.type === 'time' ||
                 input.type === 'datetime-local') {
        data[field.name] = input.value;

      } else {
        data[field.name] = input.value;
      }
    });

    return data;
  };

  /* =====================================================
     9. FENETRE DE FORMULAIRE
     ===================================================== */

  UM.formModal = function (
    title,
    fields,
    callback,
    initialValues = {}
  ) {
    const form = UM.buildForm(
      fields,
      initialValues
    );

    const submit = window.btn(
      'Enregistrer',
      null,
      'primary'
    );

    const cancel = window.btn(
      'Annuler',
      null,
      'secondary'
    );

    const actions = UM.h('div', {
      className: 'bar'
    }, cancel, submit);

    form.appendChild(actions);

    const modal = UM.modal(
      title,
      form
    );

    cancel.addEventListener('click', function () {
      modal.close();
    });

    let submitting = false;

    async function submitForm(event) {
      if (event) {
        event.preventDefault();
      }

      if (submitting) return;

      if (!form.reportValidity()) {
        return;
      }

      if (typeof callback !== 'function') {
        UM.toast(
          'Aucune fonction d’enregistrement définie.',
          'error'
        );
        return;
      }

      const data = UM.getFormData(form, fields);

      try {
        submitting = true;
        submit.disabled = true;
        submit.textContent = 'Enregistrement...';

        await callback(data);

        UM.toast(
          'Enregistrement effectué.',
          'success'
        );

        modal.close();

      } catch (error) {
        console.error(
          'U-MEAL PRO - formulaire :',
          error
        );

        UM.toast(
          error.message || 'Enregistrement impossible.',
          'error'
        );

      } finally {
        submitting = false;
        submit.disabled = false;
        submit.textContent = 'Enregistrer';
      }
    }

    submit.addEventListener(
      'click',
      submitForm
    );

    form.addEventListener(
      'submit',
      submitForm
    );

    return modal;
  };

  /* =====================================================
     10. TABLEAUX DE DONNEES
     ===================================================== */

  UM.table = function (
    columns = [],
    rows = [],
    options = {}
  ) {
    const wrapper = UM.h('div', {
      className: 'table-container'
    });

    const originalRows = Array.isArray(rows)
      ? rows.slice()
      : [];

    let displayedRows = originalRows.slice();

    const table = UM.h('table');
    const head = UM.h('thead');
    const body = UM.h('tbody');

    const search = options.search
      ? UM.h('input', {
          type: 'search',
          className: 'table-search',
          placeholder: options.searchPlaceholder ||
            'Rechercher...',
          'aria-label': 'Rechercher dans le tableau',
          oninput: function (event) {
            const query = event.target.value
              .trim()
              .toLowerCase();

            displayedRows = originalRows.filter(
              function (row) {
                return columns.some(function (column) {
                  let value = column.render
                    ? column.render(row)
                    : row[column.key];

                  if (value instanceof Node) {
                    value = value.textContent || '';
                  }

                  return String(value ?? '')
                    .toLowerCase()
                    .includes(query);
                });
              }
            );

            renderTable();
          }
        })
      : null;

    function renderTable() {
      body.replaceChildren();

      displayedRows.forEach(function (row) {
        const tr = UM.h('tr');

        columns.forEach(function (column) {
          const value = typeof column.render === 'function'
            ? column.render(row)
            : row[column.key];

          const td = UM.h('td', {
            className: column.className || '',
            style: column.align
              ? { textAlign: column.align }
              : null
          }, value);

          tr.appendChild(td);
        });

        body.appendChild(tr);
      });

      if (!displayedRows.length) {
        body.appendChild(
          UM.h('tr', null,
            UM.h('td', {
              colSpan: Math.max(columns.length, 1),
              className: 'empty-table'
            },
              options.emptyMessage ||
              'Aucune donnée disponible.'
            )
          )
        );
      }
    }

    columns.forEach(function (column) {
      head.appendChild(
        UM.h('th', {
          className: column.className || '',
          style: column.align
            ? { textAlign: column.align }
            : null
        }, column.label || '')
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

  /* =====================================================
     11. BADGES
     ===================================================== */

  UM.badge = function (label, type = '') {
    const allowedTypes = [
      'success',
      'danger',
      'warning',
      'info',
      'primary',
      'secondary'
    ];

    const safeType = allowedTypes.includes(type)
      ? type
      : '';

    return UM.h('span', {
      className: ('badge ' + safeType).trim()
    }, label);
  };

  /* =====================================================
     12. LECTURE DES FICHIERS
     ===================================================== */

  UM.readFileDataURL = function (file) {
    return new Promise(function (resolve, reject) {
      if (!(file instanceof Blob)) {
        reject(
          new Error('Le fichier fourni est invalide.')
        );
        return;
      }

      const reader = new FileReader();

      reader.onload = function () {
        resolve(reader.result);
      };

      reader.onerror = function () {
        reject(
          reader.error ||
          new Error('Impossible de lire le fichier.')
        );
      };

      reader.onabort = function () {
        reject(
          new Error('Lecture du fichier interrompue.')
        );
      };

      reader.readAsDataURL(file);
    });
  };

  /* =====================================================
     13. FIN DU MOTEUR D'INTERFACE
     ===================================================== */

  console.log(
    'U-MEAL PRO : interface utilisateur version ' +
    '3.0 chargée.'
  );

})();
