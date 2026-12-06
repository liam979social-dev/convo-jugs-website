const maxPhotos = 8;
const maxBytes = 5 * 1024 * 1024;
const fileTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const extensionTypes = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export const ownerPhotoUrl = url => url.startsWith('/api/product-photos/') ? url.replace('/api/', '/api/owner/') : url;

export const imageFields = id => `<fieldset class="photo-editor">
  <legend>Product photos</legend>
  <label for="photos-${id}">Choose photos from your device</label>
  <input id="photos-${id}" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" multiple aria-describedby="photo-help-${id}">
  <p class="image-hint" id="photo-help-${id}">Up to 8 photos · JPG, PNG or WebP · 5 MB each. Photos appear in the shop when you save a visible product.</p>
  <p class="photo-status image-hint" role="status"></p>
  <ol class="photo-grid" aria-label="Product photo gallery"></ol>
  <details class="photo-links"><summary>Use a public image link instead</summary>
    <label for="photo-link-${id}">HTTPS image link</label>
    <div class="photo-link-row"><input id="photo-link-${id}" type="text" inputmode="url" maxlength="2000" placeholder="https://…"><button class="secondary" type="button" data-add-link>Add link</button></div>
  </details>
</fieldset>`;

export function mountPhotos(form, gallery = []) {
  const editor = form.querySelector('.photo-editor');
  const picker = editor.querySelector('[type=file]');
  const status = editor.querySelector('[role=status]');
  const grid = editor.querySelector('ol');
  const linkInput = editor.querySelector('[inputmode=url]');
  const photos = gallery.map(url => ({ url }));

  function render() {
    grid.replaceChildren(...photos.map((photo, index) => {
      const item = document.createElement('li');
      const image = document.createElement('img');
      image.alt = '';
      image.src = photo.preview ?? ownerPhotoUrl(photo.url);
      image.loading = 'lazy';
      const caption = document.createElement('span');
      caption.textContent = index === 0 ? 'Cover photo' : `Photo ${index + 1}`;
      const controls = document.createElement('div');
      controls.className = 'photo-controls';
      const action = (label, description, handler) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'secondary';
        button.textContent = label;
        button.setAttribute('aria-label', description);
        button.addEventListener('click', handler);
        controls.append(button);
      };
      if (index) action('Set cover', `Set photo ${index + 1} as cover`, () => {
        photos.unshift(...photos.splice(index, 1));
        render();
        grid.querySelector('button').focus();
      });
      action('Remove', `Remove ${caption.textContent.toLowerCase()}`, () => {
        if (photo.preview) URL.revokeObjectURL(photo.preview);
        photos.splice(index, 1);
        status.textContent = 'Photo removed. Save to keep this change.';
        render();
        picker.focus();
      });
      item.append(image, caption, controls);
      return item;
    }));
  }

  picker.addEventListener('change', () => {
    const messages = new Set();
    let added = 0;
    for (const file of picker.files) {
      if (photos.length >= maxPhotos) { messages.add('Only 8 photos fit. Remove one to add more.'); break; }
      const type = file.type || extensionTypes[file.name.split('.').pop().toLowerCase()];
      if (!fileTypes.has(type)) { messages.add('Choose JPG, PNG or WebP photos.'); continue; }
      if (!file.size || file.size > maxBytes) { messages.add(`${file.name} must be a nonempty photo no larger than 5 MB.`); continue; }
      photos.push({ file, type, preview: URL.createObjectURL(file) });
      added++;
    }
    picker.value = '';
    status.textContent = [...messages, ...(added ? [`${added} selected. Save to upload.`] : [])].join(' ');
    render();
  });

  function addLink() {
    const url = linkInput.value.trim();
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error();
    } catch { status.textContent = 'Enter a public HTTPS image link.'; return; }
    if (photos.length >= maxPhotos) { status.textContent = 'Only 8 photos fit. Remove one to add more.'; return; }
    if (photos.some(photo => photo.url === url)) { status.textContent = 'That photo is already in the gallery.'; return; }
    photos.push({ url });
    linkInput.value = '';
    status.textContent = 'Image link added. Save to keep this change.';
    render();
  }
  editor.querySelector('[data-add-link]').addEventListener('click', addLink);
  linkInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); addLink(); }
  });
  render();

  return {
    setBusy(busy) { editor.disabled = busy; },
    showSaved() {
      for (const photo of photos) {
        if (!photo.preview) continue;
        URL.revokeObjectURL(photo.preview);
        delete photo.preview;
      }
      render();
    },
    clear() {
      for (const photo of photos.splice(0)) if (photo.preview) URL.revokeObjectURL(photo.preview);
      status.textContent = '';
      render();
    },
    async upload(api, message) {
      if (!photos.length) throw new Error('Choose at least one product photo.');
      const pending = photos.filter(photo => photo.file);
      for (const [index, photo] of pending.entries()) {
        message.textContent = `Uploading photo ${index + 1} of ${pending.length}…`;
        const { url } = await api('/api/owner/product-photos', { method: 'POST', headers: { 'Content-Type': photo.type }, body: photo.file });
        photo.url = url;
        delete photo.file;
      }
      status.textContent = '';
      return photos.map(photo => photo.url);
    },
  };
}
