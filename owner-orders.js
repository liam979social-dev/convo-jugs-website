import { ownerPhotoUrl } from './owner-photos.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const date = value => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

function orderCard(order, statuses) {
  const customer = order.customer;
  const address = [customer.address1, customer.address2, [customer.city, customer.region, customer.postcode].filter(Boolean).join(' '), customer.country];
  const money = cents => new Intl.NumberFormat('en-NZ', { style: 'currency', currency: order.currency, currencyDisplay: 'code' }).format(cents / 100);
  return `<details class="panel owner-order">
    <summary><strong>${esc(order.orderNumber)}</strong><span>${esc(customer.name)}</span><span>${money(order.totalCents)}</span><span class="badge order-badge">${esc(order.statusLabel)}</span></summary>
    <p class="note">Created ${esc(date(order.createdAt))} · Updated <time>${esc(date(order.updatedAt))}</time></p>
    <div class="columns order-details">
      <div><h3>Customer & delivery</h3><p><strong>${esc(customer.name)}</strong><br>${esc(order.email)}${customer.phone ? '<br>' + esc(customer.phone) : ''}</p><p>${address.filter(Boolean).map(esc).join('<br>')}</p>${customer.notes ? `<p class="order-notes"><strong>Order notes:</strong> ${esc(customer.notes)}</p>` : ''}</div>
      <div><h3>Items & total</h3><ul>${order.items.map(item => `<li>${esc(item.name)}${[item.color, item.size].filter(Boolean).length ? ' · ' + esc([item.color, item.size].filter(Boolean).join(' / ')) : ''} · ${money(item.priceCents)}${item.options?.length ? `<ul class="order-options">${item.options.map(option => `<li>${option.image ? `<img src="${esc(ownerPhotoUrl(option.image))}" alt="">` : ''}${esc(option.label)}: <strong>${esc(option.value)}</strong></li>`).join('')}</ul>` : ''}</li>`).join('')}</ul><p>Subtotal: ${money(order.subtotalCents)}<br>Discount: ${money(order.discountCents)}${order.discountCode ? ` (${esc(order.discountCode)})` : ''}<br><strong>Total: ${money(order.totalCents)}</strong></p></div>
    </div>
    <form data-order="${esc(order.orderNumber)}" method="post">
      <div class="columns">
        <label>Status<select name="status">${Object.entries(statuses).map(([value, label]) => `<option value="${esc(value)}"${value === order.status ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select></label>
        <label>Carrier<input name="carrier" value="${esc(order.carrier)}" maxlength="100"></label>
        <label>Tracking number<input name="trackingNumber" value="${esc(order.trackingNumber)}" maxlength="120"></label>
        <label>Tracking link (HTTPS)<input name="trackingUrl" type="url" value="${esc(order.trackingUrl)}" maxlength="1000"></label>
      </div>
      <div class="actions"><button type="submit">Save order</button></div><p class="status" role="status"></p>
    </form>
  </details>`;
}

export function mountOrders(api) {
  const section = document.createElement('section');
  section.id = 'orders';
  section.className = 'section owner-orders';
  section.innerHTML = `<div class="intro"><h1>Orders.</h1><p>Review customer details, manage fulfillment, and share tracking updates.</p></div>
    <p class="note">New orders await payment verification. Match the order number with the PayPal invoice, confirm the amount and delivery address, then update the order before shipping.</p>
    <div class="actions"><a class="button secondary" href="https://www.paypal.com/myaccount/activities" target="_blank" rel="noopener noreferrer">Open PayPal transactions ↗</a><button type="button" class="secondary" data-refresh>Refresh orders</button></div>
    <p data-message class="status" role="status"></p><div data-list></div>
    <div class="actions"><button type="button" data-prev class="secondary" hidden>Previous page</button><button type="button" data-next class="secondary" hidden>Next page</button></div>`;
  document.getElementById('collection').before(section);
  document.querySelector('main > .note')?.remove();
  document.querySelector('main > a[href="https://www.paypal.com/myaccount/activities"]')?.remove();
  const tab = document.createElement('a');
  tab.href = '#orders';
  tab.textContent = 'Orders';
  document.querySelector('.tabs').prepend(tab);

  const list = section.querySelector('[data-list]');
  const message = section.querySelector('[data-message]');
  const refresh = section.querySelector('[data-refresh]');
  const previous = section.querySelector('[data-prev]');
  const next = section.querySelector('[data-next]');
  const offsets = [0];
  let nextOffset = null;

  async function load(offset, direction = 0) {
    refresh.disabled = previous.disabled = next.disabled = true;
    message.textContent = 'Loading orders…';
    try {
      const data = await api(`/api/owner/orders?offset=${offset}`);
      if (direction > 0) offsets.push(offset);
      if (direction < 0) offsets.pop();
      nextOffset = data.nextOffset;
      list.innerHTML = data.orders.map(order => orderCard(order, data.statuses)).join('');
      message.textContent = data.orders.length ? `Page ${offsets.length} · ${data.orders.length} ${data.orders.length === 1 ? 'order' : 'orders'}` : 'No orders on this page.';
      previous.hidden = offsets.length < 2;
      next.hidden = nextOffset === null;
    } catch (error) {
      message.textContent = error.message;
    } finally {
      refresh.disabled = previous.disabled = next.disabled = false;
    }
  }

  list.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target;
    const feedback = form.querySelector('[role="status"]');
    const button = form.querySelector('button');
    button.disabled = true;
    feedback.textContent = 'Saving…';
    try {
      const saved = await api('/api/owner/orders/' + form.dataset.order, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      const card = form.closest('details');
      card.querySelector('.order-badge').textContent = saved.statusLabel;
      card.querySelector('time').textContent = date(saved.updatedAt);
      feedback.textContent = 'Saved. Customers can now see the update.';
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  refresh.addEventListener('click', () => load(offsets.at(-1)));
  previous.addEventListener('click', () => load(offsets.at(-2), -1));
  next.addEventListener('click', () => load(nextOffset, 1));
  load(0);
}
