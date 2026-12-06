import { ownerPhotoUrl } from './owner-photos.js';

const TYPES = { text: 'Text box', select: 'Dropdown menu', question: 'Question', photo: 'Photo selector', number: 'Number' };
// The boxes offered when building a product. Photo selector and number boxes saved earlier still work.
const ADDABLE = { text: 'Text box', select: 'Dropdown menu', question: 'Question + answer box' };
const DETAILS = { desc: 'Description', sizes: 'Sizes', colors: 'Colours' };
const maxBytes = 5 * 1024 * 1024;
const fileTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const extensionTypes = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
let uid = 0;
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => (byte % 36).toString(36)).join('');

const detailBox = (id, key) => {
  const control = key === 'desc'
    ? `<label for="${key}-${id}">Description shown in the shop</label><textarea id="${key}-${id}" maxlength="2000"></textarea>`
    : `<label for="${key}-${id}">${DETAILS[key]}, separated by commas</label><input id="${key}-${id}" maxlength="400" placeholder="${key === 'sizes' ? 'S, M, L, XL' : 'Black, White'}">`;
  return `<li class="field-card" data-detail="${key}" hidden><div class="field-head"><h3>${DETAILS[key]}</h3><div class="photo-controls"><button type="button" class="secondary" data-remove-detail="${key}" aria-label="Remove ${DETAILS[key]}">Remove</button></div></div>${control}</li>`;
};

export const fieldsEditor = (id = 'new') => `<fieldset class="fields-editor">
  <legend>Add boxes</legend>
  <p class="image-hint">Add as many boxes as you need. A text box lets customers describe what they want, a dropdown menu gives them choices, and a question box asks something with a space to answer.</p>
  <ol class="field-list detail-list">${Object.keys(DETAILS).map(key => detailBox(id, key)).join('')}</ol>
  <ol class="field-list"></ol>
  <div class="field-add" role="group" aria-label="Add a box for customers">${Object.entries(ADDABLE).map(([type, label]) => `<button type="button" data-add-field="${type}">+ ${label}</button>`).join('')}</div>
  <div class="field-add detail-add" role="group" aria-label="Add product details">${Object.entries(DETAILS).map(([key, label]) => `<button type="button" class="secondary" data-add-detail="${key}">+ ${label}</button>`).join('')}</div>
  <p class="fields-status image-hint" role="status"></p>
</fieldset>`;

function blank(type) {
  const field = { id: newId(), type, label: '', required: true };
  if (type === 'select') field.optionsText = '';
  if (type === 'photo') field.options = [];
  if (type === 'text') Object.assign(field, { label: 'Describe what you want', placeholder: '', maxLength: 500 });
  if (type === 'question') Object.assign(field, { placeholder: '', maxLength: 200 });
  if (type === 'number') Object.assign(field, { placeholder: '', min: '', max: '', wholeNumber: true });
  return field;
}

function load(fields) {
  return (fields ?? []).map(field => {
    const copy = { ...field };
    if (field.type === 'select') copy.optionsText = field.options.map(option => option.label).join('\n');
    if (field.type === 'photo') copy.options = field.options.map(option => ({ ...option }));
    if (field.type === 'number') Object.assign(copy, { min: field.min ?? '', max: field.max ?? '' });
    return copy;
  });
}

const commaList = text => [...new Set(text.split(',').map(item => item.trim()).filter(Boolean))];

export function mountFields(form, initial = [], initialDetails = {}) {
  const editor = form.querySelector('.fields-editor');
  const list = editor.querySelector('.field-list:not(.detail-list)');
  const detailCard = key => editor.querySelector(`[data-detail="${key}"]`);
  const detailControl = key => detailCard(key).querySelector('input, textarea');
  function showDetail(key, shown, value = '') {
    detailCard(key).hidden = !shown;
    editor.querySelector(`[data-add-detail="${key}"]`).hidden = shown;
    detailControl(key).value = value;
  }
  function setDetails(details = {}) {
    showDetail('desc', Boolean(details.desc), details.desc ?? '');
    for (const key of ['sizes', 'colors']) showDetail(key, Boolean(details[key]?.length), (details[key] ?? []).join(', '));
  }
  setDetails(initialDetails);
  editor.querySelector('.detail-add').addEventListener('click', event => {
    const key = event.target.closest('[data-add-detail]')?.dataset.addDetail;
    if (!key) return;
    showDetail(key, true);
    detailControl(key).focus();
  });
  editor.querySelector('.detail-list').addEventListener('click', event => {
    const key = event.target.closest('[data-remove-detail]')?.dataset.removeDetail;
    if (!key) return;
    showDetail(key, false);
    status.textContent = `${DETAILS[key]} removed. Save to keep this change.`;
    editor.querySelector(`[data-add-detail="${key}"]`).focus();
  });
  const status = editor.querySelector('.fields-status');
  const fields = load(initial);

  const input = (labelText, attributes, onInput) => {
    const wrap = document.createElement('div');
    const id = `cf-${++uid}`;
    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = labelText;
    const control = document.createElement(attributes.tag ?? 'input');
    delete attributes.tag;
    Object.assign(control, attributes, { id });
    control.addEventListener('input', () => onInput(control.value));
    wrap.append(label, control);
    return wrap;
  };
  const checkbox = (labelText, checked, onChange) => {
    const label = document.createElement('label');
    label.className = 'check';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = checked;
    box.addEventListener('change', () => onChange(box.checked));
    label.append(box, labelText);
    return label;
  };
  const button = (text, description, handler) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'secondary';
    element.textContent = text;
    if (description) element.setAttribute('aria-label', description);
    element.addEventListener('click', handler);
    return element;
  };

  function photoOptions(field, name) {
    const box = document.createElement('div');
    box.className = 'photo-option-editor';
    const grid = document.createElement('ol');
    grid.className = 'photo-grid';
    grid.setAttribute('aria-label', `${name} options`);
    field.options.forEach((option, index) => {
      const item = document.createElement('li');
      const image = document.createElement('img');
      image.alt = '';
      image.src = option.preview ?? ownerPhotoUrl(option.image);
      const nameInput = input('Option name', { value: option.label, maxLength: 60, required: true }, value => { option.label = value; });
      const controls = document.createElement('div');
      controls.className = 'photo-controls';
      controls.append(button('Remove', `Remove option ${index + 1}`, () => {
        if (option.preview) URL.revokeObjectURL(option.preview);
        field.options.splice(index, 1);
        render();
      }));
      item.append(image, nameInput, controls);
      grid.append(item);
    });
    const pickerId = `cf-${++uid}`;
    const pickerLabel = document.createElement('label');
    pickerLabel.htmlFor = pickerId;
    pickerLabel.textContent = 'Add option photos';
    const picker = document.createElement('input');
    Object.assign(picker, { id: pickerId, type: 'file', multiple: true, accept: 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp' });
    picker.addEventListener('change', () => {
      const problems = new Set();
      for (const file of picker.files) {
        const type = file.type || extensionTypes[file.name.split('.').pop().toLowerCase()];
        if (!fileTypes.has(type)) { problems.add('Choose JPG, PNG or WebP photos.'); continue; }
        if (!file.size || file.size > maxBytes) { problems.add(`${file.name} must be a nonempty photo no larger than 5 MB.`); continue; }
        field.options.push({ label: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 60), file, type, preview: URL.createObjectURL(file) });
      }
      status.textContent = [...problems, 'Name each option, then save to upload.'].join(' ');
      render();
    });
    const linkRow = document.createElement('div');
    linkRow.className = 'photo-link-row';
    const link = document.createElement('input');
    Object.assign(link, { type: 'text', inputMode: 'url', maxLength: 2000, placeholder: 'Or paste an HTTPS image link' });
    link.setAttribute('aria-label', 'HTTPS image link for a new option');
    const addLink = () => {
      try {
        const url = new URL(link.value.trim());
        if (url.protocol !== 'https:' || url.username || url.password) throw new Error();
        field.options.push({ label: '', image: url.href });
        render();
      } catch { status.textContent = 'Enter a public HTTPS image link.'; }
    };
    link.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); addLink(); } });
    linkRow.append(link, button('Add link', null, addLink));
    box.append(grid, pickerLabel, picker, linkRow);
    return box;
  }

  function render() {
    list.replaceChildren(...fields.map((field, index) => {
      const item = document.createElement('li');
      item.className = 'field-card';
      const head = document.createElement('div');
      head.className = 'field-head';
      const title = document.createElement('h3');
      const name = `${TYPES[field.type]} ${index + 1}`;
      title.textContent = name;
      const controls = document.createElement('div');
      controls.className = 'photo-controls';
      if (index) controls.append(button('Move up', `Move ${name} up`, () => { fields.splice(index - 1, 0, ...fields.splice(index, 1)); render(); }));
      if (index < fields.length - 1) controls.append(button('Move down', `Move ${name} down`, () => { fields.splice(index + 1, 0, ...fields.splice(index, 1)); render(); }));
      controls.append(button('Remove', `Remove ${name}`, () => {
        if (!confirm(`Remove ${field.label || name}?`)) return;
        fields.splice(index, 1);
        status.textContent = 'Field removed. Save to keep this change.';
        render();
      }));
      head.append(title, controls);
      const settings = document.createElement('div');
      settings.className = 'columns';
      const question = field.type === 'question';
      settings.append(input(question ? 'Your question' : 'Title shown to customers', { value: field.label, maxLength: question ? 200 : 60, required: true, placeholder: { select: 'Choose finish', photo: 'Choose design', text: 'Describe what you want', question: 'What name should we print?', number: 'Quantity' }[field.type] }, value => { field.label = value; }));
      const required = document.createElement('div');
      required.append(checkbox('Required', field.required, value => { field.required = value; }));
      settings.append(required);
      item.append(head, settings);
      if (field.type === 'select') {
        item.append(input('Options, one per line', { tag: 'textarea', value: field.optionsText, placeholder: 'Chrome\nHolographic', rows: 4 }, value => { field.optionsText = value; }));
      } else if (field.type === 'photo') {
        item.append(photoOptions(field, name));
      } else {
        const extra = document.createElement('div');
        extra.className = 'columns';
        extra.append(input(field.type === 'question' ? 'Hint inside the answer box (optional)' : 'Hint inside the box (optional)', { value: field.placeholder ?? '', maxLength: 80 }, value => { field.placeholder = value; }));
        if (field.type === 'text' || field.type === 'question') extra.append(input('Character limit', { type: 'number', min: 1, max: 1000, step: 1, value: field.maxLength ?? 100 }, value => { field.maxLength = value; }));
        item.append(extra);
        if (field.type === 'number') {
          const range = document.createElement('div');
          range.className = 'columns';
          range.append(input('Minimum (optional)', { type: 'number', step: 'any', value: field.min }, value => { field.min = value; }),
            input('Maximum (optional)', { type: 'number', step: 'any', value: field.max }, value => { field.max = value; }));
          item.append(range, checkbox('Whole numbers only', field.wholeNumber, value => { field.wholeNumber = value; }));
        }
      }
      return item;
    }));
  }

  editor.querySelector('.field-add').addEventListener('click', event => {
    const type = event.target.closest('[data-add-field]')?.dataset.addField;
    if (!type) return;
    fields.push(blank(type));
    status.textContent = `${TYPES[type]} added. Save to show it in the shop.`;
    render();
    list.lastElementChild.querySelector('input').focus();
  });
  render();

  return {
    setBusy(busy) { editor.disabled = busy; },
    // Description, sizes and colours. A removed box is saved as empty.
    details() {
      const shown = key => !detailCard(key).hidden;
      const details = { desc: shown('desc') ? detailControl('desc').value.trim() : '' };
      for (const key of ['sizes', 'colors']) {
        details[key] = shown(key) ? commaList(detailControl(key).value) : [];
        if (shown(key) && !details[key].length) throw new Error(`Add at least one ${key === 'sizes' ? 'size' : 'colour'}, or remove the ${DETAILS[key]} box.`);
      }
      return details;
    },
    setDetails,
    clear() {
      setDetails();
      for (const field of fields.splice(0)) for (const option of field.options ?? []) if (option.preview) URL.revokeObjectURL(option.preview);
      status.textContent = '';
      render();
    },
    showSaved(saved) {
      for (const field of fields) for (const option of field.options ?? []) if (option.preview) URL.revokeObjectURL(option.preview);
      fields.splice(0, fields.length, ...load(saved));
      status.textContent = '';
      render();
    },
    // Upload new option photos, then return the field definitions for the API.
    async collect(api, message) {
      for (const [index, field] of fields.entries()) {
        const name = field.label.trim() || `${TYPES[field.type]} ${index + 1}`;
        if (!field.label.trim()) throw new Error(field.type === 'question' ? `Write the question for ${name}.` : `Give ${name} a title.`);
        if (field.type === 'select' && !field.optionsText.split('\n').some(line => line.trim())) throw new Error(`Add at least one option to ${name}.`);
        if (field.type === 'photo') {
          if (!field.options.length) throw new Error(`Add at least one photo option to ${name}.`);
          if (field.options.some(option => !option.label.trim())) throw new Error(`Name every photo option in ${name}.`);
        }
      }
      const pending = fields.flatMap(field => field.options?.filter?.(option => option.file) ?? []);
      for (const [index, option] of pending.entries()) {
        message.textContent = `Uploading option photo ${index + 1} of ${pending.length}…`;
        const { url } = await api('/api/owner/product-photos', { method: 'POST', headers: { 'Content-Type': option.type }, body: option.file });
        option.image = url;
        delete option.file;
      }
      return fields.map(field => {
        const base = { id: field.id, type: field.type, label: field.label.trim(), required: field.required };
        if (field.type === 'select') return { ...base, options: [...new Set(field.optionsText.split('\n').map(line => line.trim()).filter(Boolean))].map(label => ({ label })) };
        if (field.type === 'photo') return { ...base, options: field.options.map(option => ({ label: option.label.trim(), image: option.image })) };
        if (field.type === 'text' || field.type === 'question') return { ...base, placeholder: field.placeholder ?? '', maxLength: Number(field.maxLength) || 100 };
        return { ...base, placeholder: field.placeholder ?? '', min: field.min === '' ? null : Number(field.min), max: field.max === '' ? null : Number(field.max), wholeNumber: field.wholeNumber };
      });
    },
  };
}
