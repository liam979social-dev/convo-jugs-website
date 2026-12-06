import { logout, getUser, onAuthChange } from 'https://esm.sh/@netlify/identity@2.0.1?bundle';
import { mountOrders } from './owner-orders.js';
import { imageFields, mountPhotos, ownerPhotoUrl } from './owner-photos.js';
import { fieldsEditor, mountFields } from './owner-fields.js';
const status = message => { document.getElementById('status').textContent = message; };
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function api(path, options = {}) {
  await getUser(); // Refresh the browser session before using the protected API.
  const response = await fetch(path, { ...options, cache: 'no-store' });
  if (response.status === 401) { location.replace('/owner-login.html'); throw new Error('Please sign in again.'); }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Unable to save. Please try again.');
  return data;
}
mountOrders(api);
document.getElementById('logout').addEventListener('click', async () => {
  try { await logout(); location.replace('/owner-login.html'); }
  catch { status('Unable to sign out. Please try again.'); }
});
onAuthChange(event => { if (event === 'logout') location.replace('/owner-login.html'); });
async function loadVisitors() {
  const visitorTotal = document.getElementById('visitor-total');
  try {
    const { total } = await api('/api/owner/visitors');
    visitorTotal.textContent = new Intl.NumberFormat().format(total);
  } catch {
    visitorTotal.textContent = 'Visitor count unavailable';
  }
}
loadVisitors();

async function load() {
  try {
    const products = await api('/api/owner/products');
    const container = document.getElementById('products');
    container.innerHTML = products.map(p => `<form class="panel product" data-id="${p.id}"><div><img src="${esc(ownerPhotoUrl(p.image))}" alt="${esc(p.name)}" loading="lazy"><p>${esc((Array.isArray(p.colors) ? p.colors : ['Black', 'White']).join(' / '))}</p></div><div><h2>${esc(p.name)}</h2><div class="columns"><div><label for="name-${p.id}">Product name</label><input id="name-${p.id}" name="name" value="${esc(p.name)}" maxlength="100" required></div><div><label for="price-${p.id}">Price (NZD)</label><input id="price-${p.id}" name="price" type="number" min="0.01" max="10000" step="0.01" value="${p.price}" required></div></div>${imageFields(p.id)}${fieldsEditor(p.id)}<label class="check"><input name="visible" type="checkbox" ${p.hidden ? '' : 'checked'}>Visible in shop</label><div class="actions"><button type="submit">Save product</button></div><p class="status" role="status"></p></div></form>`).join('');
    container.querySelectorAll('form[data-id]').forEach((form, index) => {
      const product = products[index];
      const photos = mountPhotos(form, product.gallery ?? [product.image]);
      const customFields = mountFields(form, product.fields, { desc: product.desc, sizes: Array.isArray(product.sizes) ? product.sizes : ['S', 'M', 'L', 'XL'], colors: Array.isArray(product.colors) ? product.colors : ['Black', 'White'] });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const button = form.querySelector('[type=submit]'), message = form.querySelector('.status');
        const data = new FormData(form);
        button.disabled = true; photos.setBusy(true); customFields.setBusy(true); message.textContent = 'Saving…';
        try {
          const details = customFields.details();
          const gallery = await photos.upload(api, message);
          const fields = await customFields.collect(api, message);
          message.textContent = 'Saving…';
          const saved = await api('/api/owner/products/' + form.dataset.id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: Number(form.dataset.id), name: data.get('name'), price: Number(data.get('price')), gallery, ...details, fields, hidden: !data.has('visible') }) });
          form.querySelector('h2').textContent = saved.name;
          const cover = form.querySelector('img');
          cover.src = ownerPhotoUrl(saved.image); cover.alt = saved.name;
          cover.nextElementSibling.textContent = (saved.colors ?? ['Black', 'White']).join(' / ');
          photos.showSaved(); customFields.showSaved(saved.fields);
          message.textContent = saved.hidden ? 'Draft saved. This product is not visible in the shop.' : 'Saved. Your shop is updated.';
        } catch (error) { message.textContent = error.message; }
        finally { button.disabled = false; photos.setBusy(false); customFields.setBusy(false); }
      });
    });
    status('');
  } catch (error) { status(error.message); }
}
load();

const newProduct = document.getElementById('new-product');
let newPhotos, newFields;
document.getElementById('add-product').addEventListener('click', () => {
  newProduct.hidden = false;
  if (!newProduct.firstElementChild) newProduct.innerHTML = `<form class="panel" id="create-product"><h2>Add a product</h2><p>Start with a name, price and photo, then add any boxes you need. Untick visibility to save a draft.</p><div class="columns"><div><label for="new-name">Product name</label><input id="new-name" name="name" maxlength="100" required></div><div><label for="new-price">Price (NZD)</label><input id="new-price" name="price" type="number" min="0.01" max="10000" step="0.01" required></div></div>${imageFields('new')}${fieldsEditor('new')}<label class="check"><input name="visible" type="checkbox" checked>Visible in shop</label><div class="actions"><button type="submit">Add product</button><button type="button" class="secondary" id="cancel-product">Cancel</button></div><p role="status" class="status"></p></form>`;
  newPhotos ??= mountPhotos(newProduct);
  newFields ??= mountFields(newProduct);
  document.getElementById('new-name').focus();
});
newProduct.addEventListener('click', event => { if (event.target.id === 'cancel-product') newProduct.hidden = true; });
newProduct.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target, button = form.querySelector('[type=submit]'), message = form.querySelector('.status'), cancel = document.getElementById('cancel-product');
  const data = new FormData(form);
  button.disabled = true; cancel.disabled = true; newPhotos.setBusy(true); newFields.setBusy(true); message.textContent = 'Adding product…';
  try {
    const details = newFields.details();
    const gallery = await newPhotos.upload(api, message);
    const fields = await newFields.collect(api, message);
    message.textContent = 'Adding product…';
    const product = await api('/api/owner/products', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: data.get('name'), price: Number(data.get('price')), gallery, ...details, fields, hidden: !data.has('visible') }) });
    form.reset(); newPhotos.clear(); newFields.clear(); message.textContent = ''; newProduct.hidden = true;
    await load(); status(product.hidden ? 'Product added as a draft.' : 'Product added. Your shop is updated.');
    document.getElementById('add-product').focus();
  } catch (error) { message.textContent = error.message; }
  finally { button.disabled = false; cancel.disabled = false; newPhotos.setBusy(false); newFields.setBusy(false); }
});


// ---- Promo codes ----
const money = cents => 'NZ$' + (cents / 100).toFixed(2);
const when = value => value ? new Date(value).toLocaleString('en-NZ', { dateStyle: 'medium', timeStyle: 'short' }) : '';
const promoForm = document.getElementById('promo-form');
const kindSelect = document.getElementById('promo-kind'), amountInput = document.getElementById('promo-amount');
kindSelect.addEventListener('change', () => {
  const percent = kindSelect.value === 'percent';
  document.getElementById('promo-amount-label').textContent = percent ? 'Percentage (%)' : 'Amount off (NZD)';
  Object.assign(amountInput, percent ? { min: 1, max: 90, step: 1 } : { min: 0.01, max: 10000, step: 0.01 });
  amountInput.toggleAttribute('list', percent); if (percent) amountInput.setAttribute('list', 'percent-presets');
  document.getElementById('percent-chips').hidden = !percent;
});
document.getElementById('percent-chips').addEventListener('click', event => { if (event.target.dataset.percent) amountInput.value = event.target.dataset.percent; });
function promoState(p) {
  const now = Date.now();
  if (!p.active) return ['Inactive', 'off'];
  if (p.expiresAt && new Date(p.expiresAt) <= now) return ['Expired', 'warn'];
  if (p.startsAt && new Date(p.startsAt) > now) return ['Scheduled', 'warn'];
  if (p.maxUses && p.uses >= p.maxUses) return ['Used up', 'warn'];
  return ['Live', 'live'];
}
async function loadPromos() {
  const statusEl = document.getElementById('promo-status');
  try {
    const promos = await api('/api/owner/promos');
    document.getElementById('promo-list').innerHTML = promos.length ? promos.map(p => {
      const [state, cls] = promoState(p);
      const details = [p.kind === 'percent' ? `${p.amount}% off` : `${money(p.amount)} off`, p.minSubtotalCents ? `min. spend ${money(p.minSubtotalCents)}` : 'no minimum spend'];
      const dates = [p.startsAt ? 'Starts ' + when(p.startsAt) : 'Starts immediately', p.expiresAt ? 'expires ' + when(p.expiresAt) : 'no expiry'];
      return `<div class="panel promo" data-id="${p.id}"><div><h2>${esc(p.code)}<span class="badge ${cls}">${state}</span></h2><p>${esc(details.join(' · '))}</p><p>${esc(dates.join(' · '))}</p><p><b>Used ${p.uses}${p.maxUses ? ' of ' + p.maxUses : ''} time${p.uses === 1 && !p.maxUses ? '' : 's'}</b></p></div><div class="actions"><button type="button" class="secondary" data-action="toggle" data-active="${!p.active}">${p.active ? 'Deactivate' : 'Activate'}</button><button type="button" class="secondary" data-action="delete">Delete</button></div></div>`;
    }).join('') : '<p>No promo codes yet. Create your first one above.</p>';
    statusEl.textContent = '';
  } catch (error) { statusEl.textContent = error.message; }
}
promoForm.addEventListener('submit', async event => {
  event.preventDefault();
  const data = new FormData(promoForm), message = document.getElementById('promo-form-status'), button = promoForm.querySelector('[type=submit]');
  const iso = name => data.get(name) ? new Date(data.get(name)).toISOString() : null;
  button.disabled = true; message.textContent = 'Creating…';
  try {
    const promo = await api('/api/owner/promos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: data.get('code').trim().toUpperCase(), kind: data.get('kind'), amount: Number(data.get('amount')), minSubtotal: data.get('minSubtotal') ? Number(data.get('minSubtotal')) : 0, startsAt: iso('startsAt'), expiresAt: iso('expiresAt'), maxUses: data.get('maxUses') ? Number(data.get('maxUses')) : null, active: data.has('active') }) });
    promoForm.reset(); kindSelect.dispatchEvent(new Event('change'));
    message.textContent = `${promo.code} created.`; await loadPromos();
  } catch (error) { message.textContent = error.message; }
  finally { button.disabled = false; }
});
document.getElementById('promo-list').addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]'); if (!button) return;
  const card = button.closest('[data-id]'), code = card.querySelector('h2').firstChild.textContent, statusEl = document.getElementById('promo-status');
  try {
    if (button.dataset.action === 'delete') {
      if (!confirm(`Delete ${code}? Customers will no longer be able to use it.`)) return;
      await api('/api/owner/promos/' + card.dataset.id, { method: 'DELETE' });
      statusEl.textContent = `${code} deleted.`;
    } else {
      const active = button.dataset.active === 'true';
      await api('/api/owner/promos/' + card.dataset.id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active }) });
      statusEl.textContent = `${code} ${active ? 'activated' : 'deactivated'}.`;
    }
    const message = statusEl.textContent; await loadPromos(); statusEl.textContent = message;
  } catch (error) { statusEl.textContent = error.message; }
});
loadPromos();

// ---- Subscribers ----
let subscriberRows = [];
async function loadSubscribers() {
  const statusEl = document.getElementById('subscriber-status');
  try {
    subscriberRows = await api('/api/owner/subscribers');
    document.getElementById('subscribers').innerHTML = subscriberRows.length
      ? `<div class="subscriber-list">${subscriberRows.map(row => `<p>${esc(row.email)} <span>· ${esc(row.discountCode || "CONVOCO")}</span><br><span class="meta">Joined ${esc(when(row.createdAt))} · Marketing: ${row.marketingConsent ? 'yes' : row.unsubscribedAt ? 'unsubscribed ' + esc(when(row.unsubscribedAt)) : 'no'} · Welcome code ${row.redeemedAt ? 'used ' + esc(when(row.redeemedAt)) : row.codeEmailedAt ? 'emailed, not used' : 'not yet emailed'}</span></p>`).join('')}</div>`
      : '<p>No subscribers yet.</p>';
    const consenting = subscriberRows.filter(row => row.marketingConsent).length;
    statusEl.textContent = `${subscriberRows.length} sign-up${subscriberRows.length === 1 ? '' : 's'} · ${consenting} opted in to marketing`;
  } catch (error) { statusEl.textContent = error.message; }
}
document.getElementById('export-subscribers').addEventListener('click', () => {
  // Only customers who opted in (and haven't unsubscribed) are exported for marketing use.
  const rows = subscriberRows.filter(row => row.marketingConsent);
  const csv = ['Email,Joined,Consented', ...rows.map(row => [row.email, row.createdAt, row.consentAt].map(value => `"${String(value ?? '').replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`).join(','))].join('\n');
  const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); link.download = 'convo-jugs-marketing-list.csv'; link.click(); URL.revokeObjectURL(link.href);
});
loadSubscribers();
